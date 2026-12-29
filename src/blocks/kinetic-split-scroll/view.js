/**
 * Kinetic Split Scroll - Frontend Physics Engine
 * Version: 1.0.0
  (Global GC, Live Layout Reads & Anti-Zombie RAF)
 */
import { buildSections, shownMediaCount, mediaForSection, isStackable } from './sections';

(function() {
    'use strict';

    const VIEWPORT_OBSERVER_MARGIN = '100px 0px';
    // Enough steps that a clone scrolling past produces ratio changes to compare,
    // without turning an intersection observer into a scroll listener.
    const CLONE_RELEVANCE_THRESHOLDS = [0, 0.25, 0.5, 0.75, 1];
    const FADE_UP_MARGIN = '0px 0px -10% 0px';
    
    const INIT_DELAY_MS = 150;
    
    // Stage Caption: the entrance of a new caption when the media changes.
    const CAPTION_IN_MS = 450;

    // Stack into Place (1.4.0), as shares of the reading area: the most a finished
    // stack may fill before it falls back to natural scrolling, the scroll between
    // one section docking and the next for each Section Length, and the rest the
    // finished stack takes before it lets go. Docked sections keep the gap they
    // have in the column, never less than the floor below (px, from the share).
    const STACK_FIT = 0.92;
    const STACK_SPACING = { auto: 0.8, short: 0.6, screen: 1, tall: 1.5 };
    const STACK_HOLD = 0.5;
    const STACK_GAP_SHARE = 0.03;
    const STACK_GAP_MIN = 16;
    const STACK_GAP_MAX = 32;
    const STACK_SECTION_PROPS = ['--kh-ss-dock', '--kh-ss-lead', '--kh-ss-tail'];

    let isMobile = window.matchMedia('(max-width: 768px)').matches;
    let viewportHeight = window.innerHeight;

    // One retained query, one mutable current value. The stylesheet re-evaluates
    // prefers-reduced-motion the moment the preference changes, so a boolean captured
    // once at script start drifts out of step with the CSS that hides the motion
    // control - which left a video looping behind a button nobody could reach. Every
    // consumer below reads this variable rather than a copy taken at binding time.
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = reducedMotionQuery.matches;

    const blockGeometries = new Map();
    let globalAbortController = null;

    // What a scrolling-column child is, for the section rule and the mobile
    // inline media alike. Unchanged from the 1.2.0 mobile grouping.
    const isSpacerBlock = (child) => !!(child.classList && child.classList.contains('wp-block-spacer'));

    const hasSectionContent = (child) => {
        const hasReadableContent = child.textContent && child.textContent.trim().length > 0;
        const hasInteractiveOrMedia = !!child.querySelector('img, video, picture, button, a, .wp-block-button');
        return hasReadableContent || hasInteractiveOrMedia;
    };

    const describeChild = (child) => {
        let kind = 'item';

        if (child.classList && child.classList.contains('wp-block-group')) {
            kind = 'group';
        } else if (isSpacerBlock(child)) {
            kind = 'spacer';
        }

        return { kind, hasContent: hasSectionContent(child) };
    };

    const padNumber = (value) => String(value).padStart(2, '0');

    // Keyboard focus only. A link clicked with the mouse keeps focus too, and
    // must not pin the media to its section once the reader scrolls on.
    const isKeyboardFocus = (element) => {
        try {
            return element.matches(':focus-visible');
        } catch (error) {
            return false;
        }
    };

    // Technical Note: Centralized Garbage Collection for detached DOM nodes
    const cleanupBlock = (wrapper) => {
        wrapper._kh_ss_isDestroyed = true; 

        if (wrapper._kh_ss_animFrameId) {
            cancelAnimationFrame(wrapper._kh_ss_animFrameId);
            wrapper._kh_ss_animFrameId = null;
        }
        if (wrapper._kh_ss_observers) {
            wrapper._kh_ss_observers.forEach(obs => obs.disconnect());
            wrapper._kh_ss_observers = [];
        }
                if (wrapper._kh_ss_cleanupCallbacks) {
            wrapper._kh_ss_cleanupCallbacks.forEach((callback) => callback());
            wrapper._kh_ss_cleanupCallbacks = [];
        }

        // Owns listeners bound straight onto this block's own elements. Those
        // elements survive a removal still carrying their handlers, so a node
        // taken out and put back would gain a second set on every re-init.
        // Aborting drops them all; nulling keeps a second cleanup a no-op.
        if (wrapper._kh_ss_localAbort) {
            wrapper._kh_ss_localAbort.abort();
            wrapper._kh_ss_localAbort = null;
        }

        if (wrapper._kh_ss_RemoveMobileMediaClones) {
            wrapper._kh_ss_RemoveMobileMediaClones();
            wrapper._kh_ss_RemoveMobileMediaClones = null;
        }
        blockGeometries.delete(wrapper);
        wrapper.classList.remove('js-ready');

        // Technical Note: Release global window listeners if no split-scroll blocks remain on the page
        if (blockGeometries.size === 0 && globalAbortController) {
            globalAbortController.abort();
            globalAbortController = null;
        }
    };

    const initBlock = (wrapper) => {
        if (wrapper.classList.contains('js-ready')) return;
        wrapper.classList.add('js-ready'); 

        wrapper._kh_ss_observers = [];
        wrapper._kh_ss_isDestroyed = false;
        wrapper._kh_ss_cleanupCallbacks = [];
        wrapper._kh_ss_localAbort = new AbortController();

        const scrollCol = wrapper.querySelector('.kh-ss-scroll-col');
        if (!scrollCol) return;

        const pinnedCol = wrapper.querySelector('.kh-ss-pinned-col');
        const mediaInner = wrapper.querySelector('.kh-ss-media-inner');
        const mediaLayers = wrapper.querySelectorAll('.kh-ss-media-layer');
        const progressFill = wrapper.querySelector('.kh-ss-progress-fill');
        
        
        const textNodes = Array.from(scrollCol.children);
        const enableStickyMobile = wrapper.dataset.stickyMobile === 'true';

        // -----------------------------------------------------------------
        // Section Sync (1.3.0). Opt-in: a block without the class keeps the
        // proportional split it was saved with, untouched.
        //
        // Sections come from sections.js, the rule the editor's mapping list
        // uses too. The scrolling column is server-rendered and only ever gains
        // this instance's own mobile clones, so it is read once.
        // -----------------------------------------------------------------
        const isSectionSync = wrapper.classList.contains('is-section-sync');

        const getContentChildren = () => Array.from(scrollCol.children)
            .filter((child) => !child.classList.contains('kh-ss-mobile-media-clone'));

        let sectionCache = null;

        const getSections = () => {
            if (!sectionCache) {
                const children = getContentChildren();
                const { sections } = buildSections(children.map(describeChild));

                sectionCache = sections.map((section) => ({
                    anchor: children[section.anchor],
                    members: section.members.map((index) => children[index]),
                }));
            }

            return sectionCache;
        };

        // How many media the reader can reach. Section Sync shows one per
        // section and never the surplus; proportional shows them all.
        const shownCount = isSectionSync
            ? shownMediaCount(mediaLayers.length, getSections().length)
            : mediaLayers.length;

        if (isSectionSync) {
            // Not shown, never removed: the media stays in the saved block and
            // returns as soon as a section is added for it.
            mediaLayers.forEach((layer, index) => {
                if (index >= shownCount) layer.hidden = true;
            });
        }

        // -----------------------------------------------------------------
        // Stage Caption (1.3.0). The stage is aria-hidden and shows the active
        // media's caption; each layer carries its own screen-reader copy.
        // -----------------------------------------------------------------
        const stageCaption = pinnedCol ? pinnedCol.querySelector(':scope > .kh-ss-stage-caption') : null;
        const captionDisplay = stageCaption ? (stageCaption.dataset.display || '') : '';
        const captionInner = stageCaption ? stageCaption.querySelector('.kh-ss-caption-inner') : null;
        const captionCurrent = stageCaption ? stageCaption.querySelector('.kh-ss-caption-current') : null;
        const captionTotal = stageCaption ? stageCaption.querySelector('.kh-ss-caption-total') : null;
        const captionText = stageCaption ? stageCaption.querySelector('.kh-ss-caption-text') : null;
        let lastCaptionIndex = 0;

        const getLayerCaption = (index) => {
            const node = mediaLayers[index] ? mediaLayers[index].querySelector('.kh-ss-layer-caption') : null;
            return node ? node.textContent.trim() : '';
        };

        if (captionTotal) captionTotal.textContent = padNumber(Math.max(1, shownCount));

        const updateStageCaption = (index) => {
            if (!stageCaption || index < 0) return;

            if (captionCurrent) captionCurrent.textContent = padNumber(index + 1);

            let isEmpty = !captionCurrent;

            if (captionText) {
                const text = getLayerCaption(index);
                if (captionText.textContent !== text) captionText.textContent = text;
                captionText.classList.toggle('is-empty', !text);
                isEmpty = isEmpty && !text;
            }

            stageCaption.classList.toggle('is-empty', isEmpty);

            if (index !== lastCaptionIndex && !prefersReducedMotion && captionInner && typeof captionInner.animate === 'function') {
                captionInner.animate(
                    [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
                    { duration: CAPTION_IN_MS, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' }
                );
            }

            lastCaptionIndex = index;
        };

        // Visible text under each inline media on non-sticky mobile, where the
        // pinned stage (and its screen-reader copies) is hidden.
        const buildCloneCaption = (index) => {
            if (!stageCaption) return null;

            const showCounter = captionDisplay === 'counter' || captionDisplay === 'both';
            const text = captionDisplay === 'caption' || captionDisplay === 'both' ? getLayerCaption(index) : '';

            if (!showCounter && !text) return null;

            const caption = document.createElement('p');
            caption.className = 'kh-ss-clone-caption';

            if (showCounter) {
                const count = document.createElement('span');
                count.className = 'kh-ss-caption-count';
                count.setAttribute('aria-hidden', 'true');
                count.textContent = `${padNumber(index + 1)} / ${padNumber(Math.max(1, shownCount))}`;
                caption.appendChild(count);
            }

            if (text) {
                const textNode = document.createElement('span');
                textNode.className = 'kh-ss-caption-text';
                textNode.textContent = text;
                caption.appendChild(textNode);
            }

            return caption;
        };

        // The change listener below lives exactly as long as an instance does. With
        // every block gone there is nothing left to hear a preference change, so a
        // block initialised later reads the preference again rather than trusting the
        // value the module captured at script start. Ahead of every RM-dependent
        // decision this instance is about to make.
        prefersReducedMotion = reducedMotionQuery.matches;

        // -----------------------------------------------------------------
        // Continuous decorative motion: B5-30 video, B5-31 Ken Burns.
        //
        // One owner per instance, and it owns ONLY motion that starts by
        // itself. Smart Swap, progress, percentage, dots, the scroll engine
        // and sticky behaviour are functional state and are deliberately not
        // reachable from anything below - pausing motion is not pausing the
        // block.
        //
        // Fail-closed: nothing starts until this instance has found its
        // button and registered a handler on it. A script that never runs, or
        // cached markup whose control was stripped, therefore leaves a static
        // block rather than motion nobody can stop.
        // -----------------------------------------------------------------
        const claimsMotionControl = wrapper.classList.contains('kh-ss-has-motion-control');
        const motionControl = claimsMotionControl ? wrapper.querySelector('.kh-ss-motion-control') : null;
        const motionToggle = claimsMotionControl ? wrapper.querySelector('.kh-ss-motion-toggle') : null;
        const motionPauseLabel = motionToggle ? (motionToggle.dataset.labelPause || motionToggle.getAttribute('aria-label') || '') : '';
        const motionResumeLabel = motionToggle ? (motionToggle.dataset.labelResume || motionPauseLabel) : '';

        let motionControlReady = false;
        let userPausedMotion = false;

        // Inline-mobile clone relevance. All three live and die with this instance;
        // nothing about the current clone is shared between blocks.
        let cloneObserver = null;
        let currentCloneWrap = null;
        const cloneIntersectionRatios = new Map();

        // Strictly this block's own media. Author content in the scroll column
        // may legitimately carry its own <video> with its own controls, and this
        // control must never start or stop that. The closest() test also keeps a
        // nested block's media out of an outer block's set.
        const getInstanceVideos = () => Array.from(
            wrapper.querySelectorAll('.kh-ss-media-layer video, .kh-ss-mobile-media-clone video')
        ).filter((video) => video.closest('.kh-ss-wrapper') === wrapper);

        // Which presentation is on screen. The class is written by the mobile inline
        // sync below and is the only thing deciding whether the pinned column or the
        // inline clones are the media the reader actually sees.
        const isInlineMobilePresentation = () => wrapper.classList.contains('has-mobile-inline-media');

        // Ownership is the whole set; playable is the part of it presented right now.
        // Everything outside this subset is motion the reader cannot see, which is
        // exactly what must never be started.
        const getCurrentPlayableVideos = () => {
            if (isInlineMobilePresentation()) {
                // Fail-closed: until the relevance observer has named a clone there is
                // no current media here, so nothing is playable.
                if (!currentCloneWrap || !wrapper.contains(currentCloneWrap)) return [];

                const cloneVideo = currentCloneWrap.querySelector('video');
                return cloneVideo ? [cloneVideo] : [];
            }

            return Array.from(
                wrapper.querySelectorAll('.kh-ss-media-layer.is-active video')
            ).filter((video) => video.closest('.kh-ss-wrapper') === wrapper);
        };

        // What the button is for. A video later in the list is not motion the reader
        // is looking at, and the indicator glow is deliberately not a term here - it
        // must never be the reason a control appears.
        const hasCurrentRelevantMotion = () => {
            if (getCurrentPlayableVideos().length > 0) return true;

            

            return false;
        };

        const isMotionPaused = () => !motionControlReady || userPausedMotion || prefersReducedMotion;

        // Every term the start decision rested on, re-read at resolution. A play()
        // request outlives the state that issued it: the layer can go inactive, a
        // resize can take the clone out of the document, the instance can be torn
        // down. Any of those and this exact element must not be left running.
        const isStillPlayable = (video) => {
            if (wrapper._kh_ss_isDestroyed) return false;
            if (!wrapper.contains(video)) return false;
            if (video.closest('.kh-ss-wrapper') !== wrapper) return false;
            if (isMotionPaused()) return false;
            return getCurrentPlayableVideos().indexOf(video) !== -1;
        };

        const startPlayback = (video) => {
            const playRequest = video.play();
            if (!playRequest || typeof playRequest.then !== 'function') return;

            playRequest.then(() => {
                if (!isStillPlayable(video)) video.pause();
            }).catch(() => {
                // Autoplay policy refusal, or a pause() that interrupted this
                // request. Neither is a plugin error; neither is retried.
            });
        };

        // The button is pre-rendered by render.php as a capability and is never
        // created or destroyed here. Native hidden withdraws it from sight, pointer,
        // tab order and the accessibility tree in one move - but only because the
        // stylesheet restores display:none against this container own display:flex.
        const setControlAvailability = (relevant) => {
            if (!motionControl) return;

            if (relevant) {
                motionControl.removeAttribute('hidden');
                return;
            }

            if (motionControl.hasAttribute('hidden')) return;

            // Hiding a container that holds focus drops the caret to <body> and loses
            // the reader place in the document. Hand focus to the section first;
            // tabindex -1 keeps the wrapper reachable programmatically without adding
            // a Tab stop of its own.
            if (motionControl.contains(document.activeElement)) {
                if (!wrapper.hasAttribute('tabindex')) wrapper.setAttribute('tabindex', '-1');

                try {
                    wrapper.focus({ preventScroll: true });
                } catch (error) {
                    wrapper.focus();
                }
            }

            motionControl.setAttribute('hidden', '');
        };

        const reconcileMotion = () => {
            if (!claimsMotionControl || wrapper._kh_ss_isDestroyed) return;

            const ownedVideos = getInstanceVideos();
            const currentPlayableVideos = getCurrentPlayableVideos();
            const relevant = hasCurrentRelevantMotion();
            const paused = isMotionPaused();

            // Unconditional, and ahead of every other decision: media that is not the
            // media on screen never plays, whatever the control says.
            ownedVideos.forEach((video) => {
                if (currentPlayableVideos.indexOf(video) === -1) video.pause();
            });

            currentPlayableVideos.forEach((video) => {
                if (paused) video.pause();
                else startPlayback(video);
            });

            setControlAvailability(relevant);

            // Only while a control is actually offered. Left applied behind a hidden
            // button it would freeze the indicator glow with no way to release it -
            // the trapped-motion shape this batch exists to prevent. The intent is
            // kept in userPausedMotion, which nothing here writes.
            wrapper.classList.toggle('kh-ss-motion-paused', relevant && paused);

            

            if (motionToggle) {
                motionToggle.setAttribute('aria-pressed', paused ? 'true' : 'false');
                motionToggle.setAttribute('aria-label', paused ? motionResumeLabel : motionPauseLabel);
            }
        };

        if (claimsMotionControl && motionToggle) {
            motionToggle.addEventListener('click', () => {
                // The only writer of user intent. Nothing else clears it, so a
                // pause survives hover, focus, scroll, media swaps and the mobile
                // clone rebuild.
                userPausedMotion = !userPausedMotion;
                reconcileMotion();
            }, { signal: wrapper._kh_ss_localAbort.signal });

            // Only now. The button exists and its handler is registered, so the
            // readiness class means "this control works", not "view.js ran".
            motionControlReady = true;
            wrapper.classList.add('kh-ss-motion-control-ready');
        }

        reconcileMotion();

        // Bounded to this instance. The shared assignment is idempotent across
        // instances, and each handler then reconciles only its own closure, so two
        // blocks on one page settle independently. userPausedMotion is deliberately
        // untouched: a preference changing is not the user withdrawing a pause they
        // made by hand, and it must still hold when the preference goes back off.
        const reducedMotionChangeHandler = (event) => {
            prefersReducedMotion = event.matches;
            reconcileMotion();
        };

        reducedMotionQuery.addEventListener('change', reducedMotionChangeHandler);
        wrapper._kh_ss_cleanupCallbacks.push(() => {
            reducedMotionQuery.removeEventListener('change', reducedMotionChangeHandler);
        });

                const removeMobileMediaClones = () => {
            Array.from(scrollCol.children)
                .filter((child) => child.classList && child.classList.contains('kh-ss-mobile-media-clone'))
                .forEach((child) => child.remove());
        };

        // -----------------------------------------------------------------
        // Inline-mobile clone relevance.
        //
        // Non-sticky mobile halts the scroll engine, so nothing that already
        // exists knows which clone the reader is on - progress, active index and
        // Smart Swap are all frozen in this mode. One observer per instance
        // supplies that single missing fact and nothing else: it never touches
        // playback, it names the current clone and hands back to the reconciler.
        // -----------------------------------------------------------------
        const getMobileCloneWraps = () => Array.from(
            scrollCol.querySelectorAll('.kh-ss-mobile-media-clone')
        ).filter((clone) => clone.closest('.kh-ss-wrapper') === wrapper);

        const pickCurrentCloneWrap = () => {
            const candidates = [];

            cloneIntersectionRatios.forEach((ratio, clone) => {
                if (ratio > 0 && wrapper.contains(clone)) candidates.push({ clone: clone, ratio: ratio });
            });

            if (!candidates.length) return null;

            // Adjacent clones routinely intersect together, so the one that is
            // showing has to be decided rather than assumed. Most visible first,
            // then nearest the middle of the viewport, then document order - every
            // step total, so one scroll position always names one clone.
            const viewportCentre = (window.innerHeight || 0) / 2;
            const cloneOrder = getMobileCloneWraps();

            candidates.forEach((candidate) => {
                const rect = candidate.clone.getBoundingClientRect();
                candidate.distance = Math.abs((rect.top + rect.bottom) / 2 - viewportCentre);
                candidate.index = parseInt(candidate.clone.dataset.index, 10);
                if (isNaN(candidate.index)) candidate.index = Number.MAX_SAFE_INTEGER;
                candidate.order = cloneOrder.indexOf(candidate.clone);
            });

            candidates.sort((a, b) => {
                if (Math.abs(a.ratio - b.ratio) > 0.01) return b.ratio - a.ratio;
                if (Math.abs(a.distance - b.distance) > 1) return a.distance - b.distance;
                if (a.index !== b.index) return a.index - b.index;
                return a.order - b.order;
            });

            return candidates[0].clone;
        };

        const ensureCloneObserver = () => {
            // Null, not the existing handle. Teardown has already disconnected it,
            // and returning it would let a late caller observe nodes on a dead
            // observer - reviving exactly the lifecycle cleanup just ended.
            if (wrapper._kh_ss_isDestroyed) return null;

            if (cloneObserver || !('IntersectionObserver' in window)) return cloneObserver;

            cloneObserver = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    cloneIntersectionRatios.set(
                        entry.target,
                        entry.isIntersecting ? entry.intersectionRatio : 0
                    );
                });

                const nextCloneWrap = pickCurrentCloneWrap();
                if (nextCloneWrap === currentCloneWrap) return;

                // State only. Starting or stopping media from inside an observer
                // would make this a second playback owner; there is exactly one.
                currentCloneWrap = nextCloneWrap;
                reconcileMotion();
            }, { threshold: CLONE_RELEVANCE_THRESHOLDS });

            // Registered where instance teardown already disconnects observers.
            wrapper._kh_ss_observers.push(cloneObserver);

            return cloneObserver;
        };

        const observeMobileClones = () => {
            if (wrapper._kh_ss_isDestroyed) return;

            const observer = ensureCloneObserver();
            if (!observer) return;

            getMobileCloneWraps().forEach((clone) => observer.observe(clone));
        };

        // Pause through the reconciler, then remove. Dropping a playing clone out of
        // the document and trusting the engine to stop it is exactly the assumption
        // this refuses to make - so relevance is cleared first, while the old nodes
        // are still attached, which is what makes the one owner pause them.
        const retireMobileMediaClones = () => {
            if (currentCloneWrap) {
                currentCloneWrap = null;
                reconcileMotion();
            }

            if (cloneObserver) cloneObserver.disconnect();
            cloneIntersectionRatios.clear();

            removeMobileMediaClones();
        };

        const syncMobileInlineMedia = () => {
            // Ahead of everything: a destroyed instance rebuilds nothing, touches no
            // presentation class and leaves the pinned column exactly as teardown
            // left it. Cleanup has already removed the clones, so there is also
            // nothing left to retire.
            if (wrapper._kh_ss_isDestroyed) return;

            retireMobileMediaClones();

            const isInlineMobile = window.matchMedia('(max-width: 768px)').matches;

            if (!isInlineMobile || enableStickyMobile || !mediaLayers.length) {
                wrapper.classList.remove('has-mobile-inline-media');

                if (pinnedCol) {
                    pinnedCol.style.removeProperty('display');
                }

                return;
            }

            let groups;

            if (isSectionSync) {
                // The same sections the desktop engine follows, so each media
                // sits beside the section it is shown for there.
                groups = getSections().map((section) => section.members);
            } else {
                // Proportional (1.2.0) grouping, unchanged.
                const contentItems = getContentChildren();

                const sectionGroups = [];
                let currentGroup = [];

                contentItems.forEach((child) => {
                    if (isSpacerBlock(child)) {
                        if (currentGroup.length) {
                            sectionGroups.push(currentGroup);
                            currentGroup = [];
                        }

                        return;
                    }

                    if (hasSectionContent(child)) {
                        currentGroup.push(child);
                    }
                });

                if (currentGroup.length) {
                    sectionGroups.push(currentGroup);
                }

                const fallbackItems = contentItems.filter((child) => {
                    return !isSpacerBlock(child) && hasSectionContent(child);
                });

                groups = sectionGroups.length ? sectionGroups : fallbackItems.map((item) => [item]);
            }

            if (!groups.length) {
                wrapper.classList.remove('has-mobile-inline-media');

                if (pinnedCol) {
                    pinnedCol.style.removeProperty('display');
                }

                return;
            }

            wrapper.classList.add('has-mobile-inline-media');

            if (pinnedCol) {
                pinnedCol.style.display = 'none';
            }


            const mobileDirection = getComputedStyle(wrapper).getPropertyValue('--kh-ss-mob-dir').trim();
            const insertBeforeTarget = mobileDirection !== 'column-reverse';

            mediaLayers.forEach((layer, index) => {
                // Section Sync never shows surplus media, here or on desktop.
                if (isSectionSync && index >= shownCount) {
                    return;
                }

                const sourceMedia = layer.querySelector('img, video');

                if (!sourceMedia) {
                    return;
                }

                // Presentation lives in the stylesheet (it used to be written
                // here as inline styles too, which is why the rounded corners
                // never clipped). The frame clips the media to its corners or
                // shape and carries the overlay tint; the stage around it is the
                // pinned-background panel a shaped frame sits on. The caption is
                // outside that panel, on the page's own background, so it keeps
                // the theme's text colour readable.
                const cloneWrap = document.createElement('div');
                cloneWrap.className = 'kh-ss-mobile-media-clone';
                cloneWrap.dataset.index = String(index);

                const cloneStage = document.createElement('div');
                cloneStage.className = 'kh-ss-clone-stage';

                const cloneFrame = document.createElement('div');
                cloneFrame.className = 'kh-ss-clone-frame';

                const mediaClone = sourceMedia.cloneNode(true);

                mediaClone.classList.add('kh-ss-mobile-media');
                mediaClone.removeAttribute('style');
                mediaClone.removeAttribute('width');
                mediaClone.removeAttribute('height');

                if (mediaClone.tagName === 'VIDEO') {
                    mediaClone.muted = true;
                    mediaClone.loop = true;
                    mediaClone.playsInline = true;
                    // Never self-starting. A clone is reconciled by the same
                    // per-instance motion owner as the media it was cloned
                    // from, so a rebuild cannot resurrect motion the user
                    // paused. Assigning false also drops the attribute.
                    mediaClone.autoplay = false;
                    mediaClone.controls = false;
                }

                cloneFrame.appendChild(mediaClone);
                cloneStage.appendChild(cloneFrame);
                cloneWrap.appendChild(cloneStage);

                const cloneCaption = buildCloneCaption(index);
                if (cloneCaption) cloneWrap.appendChild(cloneCaption);

                const targetIndex = Math.min(index, groups.length - 1);
                const targetGroup = groups[targetIndex];

                if (!targetGroup || !targetGroup.length) {
                    return;
                }

                const firstTarget = targetGroup[0];
                const lastTarget = targetGroup[targetGroup.length - 1];

                if (insertBeforeTarget) {
                    scrollCol.insertBefore(cloneWrap, firstTarget);
                } else {
                    lastTarget.insertAdjacentElement('afterend', cloneWrap);
                }
            });

            // Rebuilt clones carry no relevance at all; the observer names one on its
            // first callback and the reconciler acts then. Until it does, nothing
            // here is current, so nothing plays.
            observeMobileClones();
        };

        wrapper._kh_ss_RemoveMobileMediaClones = removeMobileMediaClones;

        // Clones are rebuilt wholesale, so the fresh <video> nodes carry no play
        // state of their own. Handing straight back to the one owner is what keeps
        // a user pause - or reduced motion - true across a resize.
        const syncMobileInlineMediaAndReconcile = () => {
            if (wrapper._kh_ss_isDestroyed) return;

            syncMobileInlineMedia();
            reconcileMotion();
        };

        // Owned by this instance so teardown can cancel it. Removing the listener
        // does not withdraw a frame that is already queued, and that callback would
        // otherwise run after cleanup and rebuild clones and an observer for a block
        // that no longer exists.
        let mobileInlineMediaRafId = null;

        const mobileInlineMediaResizeHandler = () => {
            if (wrapper._kh_ss_isDestroyed) return;

            // One pending frame at a time. A resize burst collapses into the single
            // sync that the last event would have produced anyway.
            if (mobileInlineMediaRafId !== null) return;

            mobileInlineMediaRafId = window.requestAnimationFrame(() => {
                // Cleared first: the slot must be free even if the sync below throws,
                // or no later resize could ever queue another frame.
                mobileInlineMediaRafId = null;

                if (wrapper._kh_ss_isDestroyed) return;

                syncMobileInlineMediaAndReconcile();
            });
        };

        window.addEventListener('resize', mobileInlineMediaResizeHandler, { passive: true });
        wrapper._kh_ss_cleanupCallbacks.push(() => {
            window.removeEventListener('resize', mobileInlineMediaResizeHandler);

            if (mobileInlineMediaRafId !== null) {
                cancelAnimationFrame(mobileInlineMediaRafId);
                mobileInlineMediaRafId = null;
            }
        });

        syncMobileInlineMediaAndReconcile();
        
        const enableSmartSwap = scrollCol.dataset.smartswap === 'true';
        const textEffect = scrollCol.dataset.texteffect;
        const mediaCount = parseInt(scrollCol.dataset.mediacount) || 0;
        const stickyOffset = parseInt(wrapper.dataset.offset) || 0;
        
        // Smart Addons State Extraction
        

        // Set whenever something other than scrolling may have moved the block:
        // a resize of the block itself, a viewport resize, a focus change. The
        // next frame then recomputes even though the block's position on screen
        // reads the same.
        let needsUpdate = true;

        // Position is no longer cached here. A cached page offset went stale
        // whenever content above the block changed height - a late image, a
        // cookie banner, an accordion - and the media then followed the wrong
        // scroll position for good (D2). The render loop reads the block's rect
        // live instead; this observer only registers the instance and marks a
        // change in its own size.
        const resizeObserver = new ResizeObserver(() => {
            try {
                const rect = wrapper.getBoundingClientRect();
                blockGeometries.set(wrapper, {
                    absoluteTop: window.scrollY + rect.top,
                    height: rect.height
                });
                needsUpdate = true;
            } catch (error) {
                console.error('ResizeObserver error:', error);
            }
        });
        resizeObserver.observe(wrapper);
        wrapper._kh_ss_observers.push(resizeObserver);

        // The reading area: the part of the viewport where the text column is
        // seen. Beside the pinned media on desktop it starts at the sticky
        // offset; under sticky mobile media it starts where that media ends.
        // A section becomes active when its top crosses the middle of it.
        const getReadingArea = () => {
            const height = window.innerHeight;
            let top = stickyOffset;

            if (isMobile && enableStickyMobile && pinnedCol) {
                top = Math.max(0, Math.min(height, pinnedCol.getBoundingClientRect().bottom));
            }

            return { top, bottom: height, line: top + (height - top) / 2 };
        };

        // -----------------------------------------------------------------
        // Stack into Place (1.4.0). Opt-in and Section Sync only: render.php
        // adds has-arrival-stack, and nothing below runs without it.
        //
        // Each section docks just under the ones already there, by native sticky
        // positioning and nothing else. A layout pass writes a slot and two margins
        // per section; it runs on init, resize, a section changing size and font
        // load, never per scroll frame. With A the reading area, S the scroll
        // between arrivals and dock(k) the slot of section k:
        //
        //   top           = dock(k)
        //   margin-top    = dock(0) for the first; dock(k) + S - A after it
        //   margin-bottom = A - dock(k) - height(k)
        //
        // so section k docks after k x S of scroll, and every margin box ends A
        // below the top of the reading area: the finished stack lets go on the
        // very frame the pinned media does, whatever S is. A pseudo-element
        // after the last section holds the finished stack before that.
        //
        // Natural flow, Section Length included, whenever it cannot work: below
        // 769px, a stack taller than STACK_FIT of the reading area, content that
        // is not one box per section, or a block that is not rendered at all.
        // data-stack names the state, for authors and for testing.
        // -----------------------------------------------------------------
        const isArrivalStack = isSectionSync && wrapper.classList.contains('has-arrival-stack');
        let stackModel = null;
        let stackKey = '';
        let stackRafId = null;

        const stackSpacingShare = () => {
            const length = ['short', 'screen', 'tall'].find((name) => wrapper.classList.contains(`sec-len-${name}`));
            return STACK_SPACING[length || 'auto'];
        };

        // Server-rendered and only ever gaining this instance's mobile clones, so
        // the shape of the column is read once.
        let stackShapeOk = null;
        const hasStackableShape = () => {
            if (stackShapeOk === null) {
                const children = getContentChildren();
                stackShapeOk = isStackable(children, buildSections(children.map(describeChild)).sections);
            }
            return stackShapeOk;
        };

        const clearStack = (state) => {
            wrapper.classList.remove('is-stack-on');
            wrapper.style.removeProperty('--kh-ss-hold');
            getSections().forEach((section) => {
                STACK_SECTION_PROPS.forEach((name) => section.anchor.style.removeProperty(name));
            });
            stackModel = null;
            stackKey = state;
            wrapper.dataset.stack = state;
            needsUpdate = true;
        };

        const layoutStack = () => {
            if (!isArrivalStack || wrapper._kh_ss_isDestroyed) return;

            if (window.matchMedia('(max-width: 768px)').matches) return clearStack('narrow');
            if (!hasStackableShape()) return clearStack('structure');
            if (!wrapper.getClientRects().length) return clearStack('hidden');

            const sections = getSections();
            const area = Math.max(1, window.innerHeight - stickyOffset);
            // Read before the measuring pass below takes the class off.
            // eslint-disable-next-line @wordpress/no-unused-vars-before-return
            const wasOn = wrapper.classList.contains('is-stack-on');

            // Natural heights and gaps: our own lengths off, Section Length
            // neutralised, all within this task so nothing is ever painted so.
            // offsetTop ignores transforms, so a Fade Up lift does not count. The
            // column keeps at least its current height meanwhile: a page that
            // got shorter for one forced layout could clamp the reader's scroll
            // position, and that would not come back with the stack.
            scrollCol.style.setProperty('--kh-ss-measure-h', `${scrollCol.getBoundingClientRect().height}px`);
            wrapper.classList.remove('is-stack-on');
            wrapper.classList.add('is-stack-measuring');
            const heights = sections.map((section) => section.anchor.getBoundingClientRect().height);
            const naturalGaps = sections.map((section, index) => {
                if (index === 0) return 0;
                const previous = sections[index - 1].anchor;
                return section.anchor.offsetTop - (previous.offsetTop + previous.offsetHeight);
            });
            wrapper.classList.remove('is-stack-measuring');
            scrollCol.style.removeProperty('--kh-ss-measure-h');

            const minGap = Math.round(Math.min(STACK_GAP_MAX, Math.max(STACK_GAP_MIN, area * STACK_GAP_SHARE)));
            const gaps = naturalGaps.map((gap, index) => (index === 0 ? 0 : Math.max(minGap, Math.round(gap))));
            const total = heights.reduce((sum, height) => sum + height, 0) + gaps.reduce((sum, gap) => sum + gap, 0);

            // Fit guard: a stack the reader could not see whole scrolls naturally.
            if (total > area * STACK_FIT) return clearStack('too-tall');

            const spacing = Math.max(1, Math.round(area * stackSpacingShare()));
            const key = [area, spacing, heights.map((height) => height.toFixed(1)).join(','), gaps.join(',')].join('|');

            if (wasOn && key === stackKey) {
                wrapper.classList.add('is-stack-on');
                return;
            }

            // The finished stack sits in the middle of the reading area.
            let dock = Math.round((area - total) / 2);
            const docks = sections.map((section, index) => {
                dock += gaps[index];
                const slot = Math.round(dock);
                dock = slot + heights[index];
                return slot;
            });

            sections.forEach((section, index) => {
                const style = section.anchor.style;
                style.setProperty('--kh-ss-dock', `${docks[index]}px`);
                style.setProperty('--kh-ss-lead', `${index === 0 ? docks[index] : docks[index] + spacing - area}px`);
                style.setProperty('--kh-ss-tail', `${(area - docks[index] - heights[index]).toFixed(2)}px`);
            });
            wrapper.style.setProperty('--kh-ss-hold', `${Math.round(area * STACK_HOLD)}px`);
            wrapper.classList.add('is-stack-on');
            wrapper.dataset.stack = 'on';

            stackModel = { spacing };
            stackKey = key;
            needsUpdate = true;
        };

        // One pending pass at a time; a burst of resizes or a run of late images
        // collapses into the single pass the last of them would have produced.
        const scheduleStackLayout = () => {
            if (!isArrivalStack || wrapper._kh_ss_isDestroyed || stackRafId !== null) return;

            stackRafId = window.requestAnimationFrame(() => {
                stackRafId = null;
                layoutStack();
            });
        };

        if (isArrivalStack) {
            layoutStack();

            window.addEventListener('resize', scheduleStackLayout, { passive: true });

            // A late image or font inside a section changes its height, and so
            // every slot below it. The margins written here never resize a
            // section, so this cannot feed itself.
            const stackSizeObserver = new ResizeObserver(scheduleStackLayout);
            getSections().forEach((section) => stackSizeObserver.observe(section.anchor));
            wrapper._kh_ss_observers.push(stackSizeObserver);

            if (document.fonts && document.fonts.ready) {
                document.fonts.ready.then(scheduleStackLayout).catch(() => {});
            }

            wrapper._kh_ss_cleanupCallbacks.push(() => {
                window.removeEventListener('resize', scheduleStackLayout);

                if (stackRafId !== null) {
                    cancelAnimationFrame(stackRafId);
                    stackRafId = null;
                }

                // A block taken out and put back starts from its natural column.
                clearStack('');
                delete wrapper.dataset.stack;
            });
        }

        // Which section is active, from positions read this frame only, so the
        // answer depends on where things are and never on how the reader got
        // there: fast, reversed or resized scrolling all land on the same index.
        const pickSectionIndex = (wrapperRect) => {
            const sections = getSections();
            if (!sections.length) return -1;

            const area = getReadingArea();
            let index = 0;

            if (stackModel) {
                // A stacking section is active once it has docked, not when it
                // crosses the middle line on its way there. Section k docks after
                // k arrivals of column travel, read from the column itself: it
                // never moves on its own, so a Fade Up lift still in flight on a
                // section can neither delay nor hide its arrival.
                const travel = area.top - scrollCol.getBoundingClientRect().top;
                index = Math.max(0, Math.min(sections.length - 1, Math.floor((travel + 1) / stackModel.spacing)));
            } else {
                for (let i = 0; i < sections.length; i++) {
                    if (sections[i].anchor.getBoundingClientRect().top <= area.line) index = i;
                    else break;
                }
            }

            // Once the block's end is on screen the pin is releasing, so a last
            // section too short to reach the line still gets its media.
            if (wrapperRect.bottom <= area.bottom + 1) index = sections.length - 1;

            // A keyboard user's focus wins while the focused element is in the
            // reading area: tabbing into a section shows that section's media
            // without the page being scrolled to make it so.
            const focused = document.activeElement;

            if (focused && focused !== scrollCol && scrollCol.contains(focused) && isKeyboardFocus(focused)) {
                const focusRect = focused.getBoundingClientRect();

                if (focusRect.bottom > area.top && focusRect.top < area.bottom) {
                    const focusIndex = sections.findIndex((section) => section.members.some((member) => member.contains(focused)));
                    if (focusIndex !== -1) index = focusIndex;
                }
            }

            return index;
        };

        if (isSectionSync) {
            const focusSignal = wrapper._kh_ss_localAbort.signal;
            const onFocusChange = () => { needsUpdate = true; };

            scrollCol.addEventListener('focusin', onFocusChange, { signal: focusSignal });
            scrollCol.addEventListener('focusout', onFocusChange, { signal: focusSignal });
        }

        

        // --- Fade-Up Entrance Observer (FREE feature) ---
        if (textEffect === 'fade-up' && !prefersReducedMotion) {
            const fadeObserver = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                    } else {
                        entry.target.classList.remove('is-visible');
                    }
                });
            }, { rootMargin: FADE_UP_MARGIN });
            
            textNodes.forEach(node => fadeObserver.observe(node));
            wrapper._kh_ss_observers.push(fadeObserver); 
        }

        

        // Viewport eligibility and engine ownership are two different truths. The
        // master observer below owns this one and nothing else writes it, so a
        // resize can tell a block that is merely halted for mobile apart from one
        // that is genuinely off screen - isEngineRunning alone cannot say which.
        let isInViewport = false;
        let isEngineRunning = false;
        let lastActiveIndex = -1;
        
        let lastTop = NaN; // FIX: CPU Drain tracking
        let lastHeight = NaN;

        // One media change, whichever mode chose it: layers, dots, caption, then
        // the motion owner reacts.
        const applyActiveIndex = (activeIndex) => {
            if (activeIndex === lastActiveIndex) return;

            mediaLayers.forEach((layer, index) => {
                if (index === activeIndex) layer.classList.add('is-active');
                else layer.classList.remove('is-active');
            });

            
            lastActiveIndex = activeIndex;

            updateStageCaption(activeIndex);

            // Functional state is settled above and stays untouched by what
            // follows. The motion owner only reacts to it - no playback call
            // belongs in this block.
            reconcileMotion();
        };

        // Technical Note: 60FPS RAF Engine reading the block's position live each frame
        const renderLoop = () => {
            if (wrapper._kh_ss_isDestroyed) return;

            if (isMobile && !enableStickyMobile) {
                isEngineRunning = false;
                return;
            }

            // Every read comes first, ahead of the style writes below, so a frame
            // never forces a second layout.
            const rect = wrapper.getBoundingClientRect();

            // The viewport height is read live too, not only on resize events:
            // progress divides by it, and a value left behind by a resize the
            // listener saw at an intermediate size would hold every later frame
            // a little off. Shared, so every instance sees the fresh value.
            const liveViewportHeight = window.innerHeight;
            if (liveViewportHeight !== viewportHeight) {
                viewportHeight = liveViewportHeight;
                needsUpdate = true;
            }

            // FIX: Prevent CPU Drain - Halt calculations while nothing has moved.
            if (!needsUpdate && rect.top === lastTop && rect.height === lastHeight) {
                if (isEngineRunning) wrapper._kh_ss_animFrameId = requestAnimationFrame(renderLoop);
                return;
            }
            needsUpdate = false;
            lastTop = rect.top;
            lastHeight = rect.height;

            const sectionIndex = isSectionSync ? pickSectionIndex(rect) : -1;

            const currentTop = rect.top;
            const scrollStart = currentTop - stickyOffset;

            // FIX: Division by Zero Safeguard
            const scrollDistance = Math.max(0, rect.height - viewportHeight);
            let rawProgress = scrollDistance > 0 ? (0 - scrollStart) / scrollDistance : 1;
            const progress = Math.max(0, Math.min(1, rawProgress));

            

            if (progressFill) progressFill.style.transform = `scaleY(${progress})`;
            
            

            // Reduced Motion must not reach this gate. Which media matches the
            // section being read is functional state, not decoration; only the
            // trip between them is decorative, and the stylesheet makes that
            // instant under reduced motion.
            if (isSectionSync) {
                

                if (shownCount > 1 && enableSmartSwap && sectionIndex !== -1) {
                    applyActiveIndex(mediaForSection(sectionIndex, shownCount));
                }
            } else if (mediaCount > 1 && enableSmartSwap) {
                let activeIndex = Math.floor(progress * mediaCount);
                activeIndex = Math.min(mediaCount - 1, activeIndex);

                applyActiveIndex(activeIndex);
            }

            if (isEngineRunning) {
                wrapper._kh_ss_animFrameId = requestAnimationFrame(renderLoop);
            }
        };

        if ('IntersectionObserver' in window) {
            const masterObserver = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        isInViewport = true;
                        if (!isEngineRunning) {
                            isEngineRunning = true;
                            renderLoop(); 
                        }
                    } else {
                        isInViewport = false;
                        isEngineRunning = false;
                        if (wrapper._kh_ss_animFrameId) {
                            cancelAnimationFrame(wrapper._kh_ss_animFrameId);
                            wrapper._kh_ss_animFrameId = null;
                        }
                    }
                });
            }, { rootMargin: VIEWPORT_OBSERVER_MARGIN, threshold: 0 });

            masterObserver.observe(wrapper);
            wrapper._kh_ss_observers.push(masterObserver); 
        } else {
            // No observer to own eligibility here, so it is unconditional - the same
            // declaration this branch already makes about the engine itself.
            isInViewport = true;
            isEngineRunning = true;
            renderLoop();
        }

        const engineResizeHandler = () => {
            // Viewport height can move while the block's rect does not, and
            // renderLoop short-circuits on an unchanged rect. Flag the next frame
            // to recompute; the loop stays the only thing that calculates. (B5-16)
            needsUpdate = true;

            // The observer only fires when intersection changes, and crossing the
            // mobile breakpoint does not change it. A block that halted for
            // non-sticky mobile while on screen therefore has no other event coming
            // and would stay dead. Viewport truth still belongs to the observer -
            // this only asks whether the mode we are now in should be running. (B5-12)
            const shouldRun = isInViewport && !(isMobile && !enableStickyMobile);

            if (shouldRun && !isEngineRunning) {
                isEngineRunning = true;
                wrapper._kh_ss_animFrameId = requestAnimationFrame(renderLoop);
            }
        };

        window.addEventListener('resize', engineResizeHandler, { passive: true });
        wrapper._kh_ss_cleanupCallbacks.push(() => {
            window.removeEventListener('resize', engineResizeHandler);
        });
    };

    const initAll = () => {
        const blocks = document.querySelectorAll('.kh-ss-wrapper:not(.js-ready)');
        if (blocks.length > 0) {
            if (!globalAbortController) {
                globalAbortController = new AbortController();
                const { signal } = globalAbortController;
                
                window.addEventListener('resize', () => {
                    isMobile = window.matchMedia('(max-width: 768px)').matches;
                    viewportHeight = window.innerHeight;
                }, { passive: true, signal });
            }
            blocks.forEach(initBlock);
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => { setTimeout(initAll, INIT_DELAY_MS); });
    } else {
        setTimeout(initAll, INIT_DELAY_MS);
    }

    let ajaxTimer;
    const domObserver = new MutationObserver((mutations) => {
        let shouldInit = false;
        mutations.forEach(m => {
            if (m.removedNodes.length) {
                m.removedNodes.forEach(node => {
                    if (node.nodeType === 1) {
                        if (node.classList && node.classList.contains('kh-ss-wrapper')) {
                            cleanupBlock(node);
                        } else if (node.querySelectorAll) {
                            node.querySelectorAll('.kh-ss-wrapper').forEach(cleanupBlock);
                        }
                    }
                });
            }

            if (m.addedNodes.length) {
                m.addedNodes.forEach(node => {
                    if (node.nodeType === 1 && (node.classList?.contains('kh-ss-wrapper') || node.querySelector?.('.kh-ss-wrapper'))) {
                        shouldInit = true;
                    }
                });
            }
        });
        if (shouldInit) {
            clearTimeout(ajaxTimer);
            ajaxTimer = setTimeout(initAll, INIT_DELAY_MS);
        }
    });
    domObserver.observe(document.body, { childList: true, subtree: true });

})();