/**
 * Kinetic Cursor Reveal - Frontend Physics Engine
 * Version: 1.0.0
 */
(function() {
    'use strict';

    let globalMouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    let isMouseTracking = false;
    let pointerRafId = null;
    let globalPointerController = null;
    let domObserver = null;
    const activeInstances = new Set();

    const isVideo = (url) => {
        return /\.(mp4|webm|mov|ogg)(\?|$)/i.test(url);
    };

    const MOBILE_ACTIONS = ['tap', 'always', 'hide'];

    /*
     * Plays a set of videos only while they are on screen. A display:none video never
     * intersects, so a stack or resting picture that CSS hides is never downloaded:
     * the markup ships preload="none" and nothing starts it until it is visible.
     * Returns the observer, or null when there is nothing to watch.
     */
    const playWhileVisible = (videos, canPlay) => {
        if (!videos.length || typeof IntersectionObserver === 'undefined') return null;

        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                const video = entry.target;
                video._kh_cr_onScreen = entry.isIntersecting;
                if (entry.isIntersecting && canPlay(video)) {
                    const attempt = video.play();
                    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
                } else if (!video.paused) {
                    video._kh_cr_autoPause = true;
                    video.pause();
                }
            });
        }, { threshold: 0.25 });

        videos.forEach((video) => observer.observe(video));
        return observer;
    };

    const cleanupBlock = (wrapper) => {
        wrapper._kh_cr_isDestroyed = true;

        if (wrapper._kh_cr_animFrameId) {
            cancelAnimationFrame(wrapper._kh_cr_animFrameId);
            wrapper._kh_cr_animFrameId = null;
        }

        if (wrapper._kh_cr_controller) {
            wrapper._kh_cr_controller.abort();
            wrapper._kh_cr_controller = null;
        }

        if (wrapper._kh_cr_videoObservers) {
            wrapper._kh_cr_videoObservers.forEach((observer) => observer.disconnect());
            wrapper._kh_cr_videoObservers = null;
        }

        

        // Pause any active videos before DOM restore
        if (wrapper._kh_cr_floatingBox) {
            wrapper._kh_cr_floatingBox.querySelectorAll('video').forEach(v => v.pause());
        }
        wrapper.querySelectorAll('video').forEach(v => v.pause());

        if (wrapper._kh_cr_floatingBox && wrapper._kh_cr_floatingBox.parentNode) {
            if (wrapper._kh_cr_floatingBox.parentNode !== wrapper) {
                wrapper.appendChild(wrapper._kh_cr_floatingBox);
            }
        }

        wrapper.classList.remove('kh-cr-ready');
        activeInstances.delete(wrapper);

        if (activeInstances.size === 0) {
            if (globalPointerController) {
                globalPointerController.abort();
                globalPointerController = null;
                isMouseTracking = false;
            }
            if (pointerRafId) {
                cancelAnimationFrame(pointerRafId);
                pointerRafId = null;
            }
        }
    };

    const initCursorReveals = () => {
        const wrappers = document.querySelectorAll('.kh-cr-wrapper:not(.is-editor-preview):not(.kh-cr-ready)');
        if (!wrappers.length) return;

        const isTouchDevice = window.matchMedia("(pointer: coarse)").matches;
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (!isTouchDevice && !isMouseTracking && !prefersReducedMotion) {
            globalPointerController = new AbortController();
            window.addEventListener('pointermove', (e) => {
                if (!pointerRafId) {
                    pointerRafId = requestAnimationFrame(() => {
                        globalMouse.x = e.pageX;
                        globalMouse.y = e.pageY;
                        pointerRafId = null;
                    });
                }
            }, { passive: true, signal: globalPointerController.signal });
            isMouseTracking = true;
        }

        

        wrappers.forEach(wrapper => {
            wrapper.classList.add('kh-cr-ready');
            wrapper._kh_cr_isDestroyed = false;
            activeInstances.add(wrapper);

            

            const blockId = wrapper.dataset.blockid;
            const floatingBox = document.querySelector(`.kh-cr-floating-box-${blockId}`);
            if (!floatingBox) return;

            wrapper._kh_cr_floatingBox = floatingBox;

            const controller = new AbortController();
            const signal = controller.signal;
            wrapper._kh_cr_controller = controller;
            wrapper._kh_cr_videoObservers = [];

            const list = wrapper.querySelector('.kh-cr-list');
            const items = wrapper.querySelectorAll('.kh-cr-item');
            const layer1 = floatingBox.querySelector('.kh-cr-layer-1');
            const layer2 = floatingBox.querySelector('.kh-cr-layer-2');
            const closeBtn = floatingBox.querySelector('.kh-cr-close-btn');

            // FREE defaults
            let lerpAmount = 0.08;
            let offsetX = 0;
            let offsetY = 0;
            let enableTilt = false;
            let enableMagnetic = false;
            let innerParallax = false;
            let mediaLayer = 'over';

            // Touch Device Interaction is offered in both editions since 1.3.0.
            const mobileAction = MOBILE_ACTIONS.includes(wrapper.dataset.mobileAction) ? wrapper.dataset.mobileAction : 'tap';

            

            /*
             * The active state. .is-active on the item and .has-active-item on its list
             * carry the same look as :hover (style.scss), so keyboard focus and taps get
             * the highlight, focus and dimming the mouse gets.
             */
            const setItemActive = (item) => {
                items.forEach((el) => {
                    if (el !== item) el.classList.remove('is-active');
                });
                item.classList.add('is-active');
                if (list) list.classList.add('has-active-item');
            };

            const clearItemActive = (item) => {
                item.classList.remove('is-active');
                if (list && !list.querySelector('.kh-cr-item.is-active')) {
                    list.classList.remove('has-active-item');
                }
            };

            // Enter / Space follow the item's link. Bound before any early return below,
            // so it works in every mode (reduced motion and the touch stack included).
            items.forEach(item => {
                item.addEventListener('keydown', (e) => {
                    if (wrapper._kh_cr_isDestroyed) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        const link = item.querySelector('a.kh-cr-link-overlay');
                        if (link) {
                            link.click();
                        }
                    }
                }, { signal });
            });

            /*
             * Static modes: no floating preview. Reduced motion (the stack shows every
             * item's media instead), and the touch 'always' stack and 'hide' modes. Items
             * still take the active look from keyboard focus.
             */
            if (prefersReducedMotion || (isTouchDevice && (mobileAction === 'hide' || mobileAction === 'always'))) {
                if (floatingBox.parentNode !== wrapper) {
                    wrapper.appendChild(floatingBox);
                }
                floatingBox.style.display = 'none';

                items.forEach(item => {
                    item.addEventListener('focusin', () => {
                        if (!wrapper._kh_cr_isDestroyed) setItemActive(item);
                    }, { signal });
                    item.addEventListener('focusout', (e) => {
                        if (wrapper._kh_cr_isDestroyed || item.contains(e.relatedTarget)) return;
                        clearItemActive(item);
                    }, { signal });
                });

                // The 'always' stack on a touch screen is the silent looping layer,
                // played only while each video is on screen. It keeps its native
                // controls: a loop that starts on its own must be possible to stop
                // (WCAG 2.2.2), and a video the reader paused stays paused - scrolling
                // it back into view does not restart it. Playing it again clears that.
                if (isTouchDevice && mobileAction === 'always' && !prefersReducedMotion) {
                    const stackVideos = Array.from(wrapper.querySelectorAll('.kh-cr-mobile-stack-media video'));
                    stackVideos.forEach((video) => {
                        video.loop = true;
                        video.muted = true;
                        video.playsInline = true;
                        video.addEventListener('pause', () => {
                            // The observer's own pause (scrolled away) is not the reader's.
                            if (video._kh_cr_autoPause) {
                                video._kh_cr_autoPause = false;
                                return;
                            }
                            if (video._kh_cr_onScreen && !document.hidden) {
                                video._kh_cr_userPaused = true;
                            }
                        }, { signal });
                        video.addEventListener('play', () => {
                            video._kh_cr_userPaused = false;
                        }, { signal });
                    });
                    const observer = playWhileVisible(stackVideos, (video) => !video._kh_cr_userPaused);
                    if (observer) wrapper._kh_cr_videoObservers.push(observer);
                }
                return;
            }

            if (mediaLayer === 'over' || isTouchDevice) {
                document.body.appendChild(floatingBox);
            }

            floatingBox.setAttribute('data-mobile-action', mobileAction);

            /*
             * On a touch screen in Tap mode the preview is a centred overlay with a close
             * button, so it is no longer pure decoration: expose the box (its media layers
             * and badge stay hidden) so the button is reachable and named.
             */
            const isTapOverlay = isTouchDevice && mobileAction === 'tap';
            if (isTapOverlay) {
                floatingBox.removeAttribute('aria-hidden');
                floatingBox.querySelectorAll('.kh-cr-media-layer, .kh-cr-cursor-badge').forEach((el) => {
                    el.setAttribute('aria-hidden', 'true');
                });
            }

            let pos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
            let rotation = 0;
            let isHovering = false;
            let activeLayer = 1;
            wrapper._kh_cr_animFrameId = null;
            let hoveredItem = null;
            // Escape hides the preview of the focused item until focus or the pointer leaves it.
            let dismissedItem = null;
            // Returning focus to the item after closing must not open its preview again.
            let suppressFocusReveal = false;

            

            const renderMediaToLayer = (url, layer, srcset) => {
                layer.textContent = '';
                if (!url) return;

                if (isVideo(url)) {
                    const video = document.createElement('video');
                    video.src = url;
                    video.autoplay = true;
                    video.loop = true;
                    video.muted = true;
                    video.playsInline = true;
                    layer.appendChild(video);
                } else {
                    const img = document.createElement('img');
                    if (srcset) {
                        // The box's layout width (transforms do not change it), plus the
                        // inner parallax overscan; the browser applies the pixel ratio.
                        const boxWidth = floatingBox.offsetWidth || 350;
                        img.sizes = `${Math.ceil(boxWidth * (innerParallax ? 1.15 : 1))}px`;
                        img.srcset = srcset;
                    }
                    img.src = url;
                    img.alt = '';
                    layer.appendChild(img);
                }
            };

            const hidePreview = () => {
                isHovering = false;
                floatingBox.classList.remove('is-active');
                wrapper.classList.remove('is-revealing');

                // Pause active videos
                const currentLayer = activeLayer === 1 ? layer1 : layer2;
                const activeVideo = currentLayer.querySelector('video');
                if (activeVideo) {
                    activeVideo.pause();
                }

                

                floatingBox.style.transform = '';
            };

            const endReveal = (item) => {
                if (wrapper._kh_cr_isDestroyed) return;
                hoveredItem = null;
                hidePreview();

                item.classList.remove('is-magnetic-active');
                clearItemActive(item);
                item.dataset.tapped = 'false';

                
            };

            // Close the open preview from the close button or Escape; focus that was in
            // the overlay goes back to the item it belongs to.
            const dismiss = () => {
                const item = hoveredItem;
                if (!item) return;
                const focusWasInBox = floatingBox.contains(floatingBox.ownerDocument.activeElement);
                endReveal(item);
                if (focusWasInBox) {
                    suppressFocusReveal = true;
                    item.focus({ preventScroll: true });
                    suppressFocusReveal = false;
                }
            };

            if (closeBtn) {
                closeBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    dismiss();
                }, { signal });
            }

            // Escape (WCAG 1.4.13): hide the preview without moving focus or the pointer.
            document.addEventListener('keydown', (e) => {
                if (wrapper._kh_cr_isDestroyed || e.key !== 'Escape' || !hoveredItem) return;
                if (isTapOverlay) {
                    dismiss();
                    return;
                }
                dismissedItem = hoveredItem;
                hidePreview();
            }, { signal });

            // A tap anywhere outside the overlay and this list closes it.
            if (isTapOverlay) {
                // The centred overlay often covers the row that opened it, so the picture
                // itself is the second tap: it follows that item's link, like the row does.
                floatingBox.addEventListener('click', (e) => {
                    if (wrapper._kh_cr_isDestroyed || !hoveredItem) return;
                    if (closeBtn && closeBtn.contains(e.target)) return;
                    const link = hoveredItem.querySelector('a.kh-cr-link-overlay');
                    if (link) link.click();
                }, { signal });

                document.addEventListener('pointerdown', (e) => {
                    if (wrapper._kh_cr_isDestroyed || !hoveredItem) return;
                    if (floatingBox.contains(e.target)) return;
                    // Taps on this block's items run the tap logic below instead.
                    const tappedItem = e.target && e.target.closest ? e.target.closest('.kh-cr-item') : null;
                    if (tappedItem && wrapper.contains(tappedItem)) return;
                    endReveal(hoveredItem);
                }, { signal, passive: true });
            }

            items.forEach(item => {
                item.addEventListener('focusin', () => {
                    if (wrapper._kh_cr_isDestroyed || suppressFocusReveal) return;
                    if (hoveredItem === item) return;
                    const rect = item.getBoundingClientRect();
                    globalMouse.x = rect.left + window.scrollX + (rect.width / 2);
                    globalMouse.y = rect.top + window.scrollY + (rect.height / 2);
                    triggerReveal(item);
                }, { signal });

                item.addEventListener('focusout', (e) => {
                    if (wrapper._kh_cr_isDestroyed) return;
                    // Focus moving inside the item, or into the open overlay's close button.
                    if (item.contains(e.relatedTarget) || floatingBox.contains(e.relatedTarget)) return;
                    // A tap on the open picture blurs the row's link before its click lands;
                    // taps elsewhere are handled by the pointerdown listener above.
                    if (isTapOverlay && !e.relatedTarget) return;
                    if (dismissedItem === item) dismissedItem = null;
                    if (hoveredItem === item || item.classList.contains('is-active')) endReveal(item);
                }, { signal });

                item.addEventListener('pointerenter', () => {
                    if (isTouchDevice || wrapper._kh_cr_isDestroyed) return;
                    triggerReveal(item);
                }, { signal });

                item.addEventListener('pointerleave', () => {
                    if (isTouchDevice || wrapper._kh_cr_isDestroyed) return;
                    if (dismissedItem === item) dismissedItem = null;
                    endReveal(item);
                }, { signal });

                if (isTapOverlay) {
                    const link = item.querySelector('a.kh-cr-link-overlay');
                    const handleTapLogic = (e) => {
                        if (wrapper._kh_cr_isDestroyed) return;
                        if (item.dataset.tapped !== 'true') {
                            e.preventDefault();
                            e.stopImmediatePropagation();

                            items.forEach(el => {
                                if (el !== item) el.dataset.tapped = 'false';
                            });

                            if (hoveredItem && hoveredItem !== item) endReveal(hoveredItem);

                            item.dataset.tapped = 'true';
                            triggerReveal(item);
                        } else if (!link) {
                            // No link to follow: a second tap closes the preview.
                            endReveal(item);
                        }
                    };

                    if (link) link.addEventListener('click', handleTapLogic, { signal });
                    else item.addEventListener('click', handleTapLogic, { signal });
                }
            });

            const triggerReveal = (item) => {
                if (wrapper._kh_cr_isDestroyed) return;
                if (dismissedItem === item) return;
                dismissedItem = null;

                if (hoveredItem && hoveredItem !== item) {
                    hoveredItem.classList.remove('is-magnetic-active');
                    
                }

                // Already showing this item (a tap fires focus and click): keep its media.
                const alreadyShowing = hoveredItem === item && isHovering;

                hoveredItem = item;
                item.classList.add('is-magnetic-active');
                setItemActive(item);

                if (!isHovering && !isTouchDevice) {
                    pos.x = globalMouse.x;
                    pos.y = globalMouse.y;
                }

                const newMediaUrl = item.dataset.media;

                if (newMediaUrl && !alreadyShowing) {
                    const nextLayer = activeLayer === 1 ? layer2 : layer1;
                    const currentLayer = activeLayer === 1 ? layer1 : layer2;

                    renderMediaToLayer(newMediaUrl, nextLayer, item.dataset.srcset || '');
                    nextLayer.classList.add('is-visible');
                    currentLayer.classList.remove('is-visible');

                    setTimeout(() => {
                        if (!wrapper._kh_cr_isDestroyed && !currentLayer.classList.contains('is-visible')) {
                            currentLayer.textContent = '';
                        }
                    }, 500);

                    activeLayer = activeLayer === 1 ? 2 : 1;
                }

                isHovering = true;
                floatingBox.classList.add('is-active');
                wrapper.classList.add('is-revealing');

                

                if (!wrapper._kh_cr_animFrameId && !isTouchDevice) animate();
            };

            const animate = () => {
                if (wrapper._kh_cr_isDestroyed) return;

                if (isHovering || Math.abs(globalMouse.x - pos.x) > 0.1 || Math.abs(globalMouse.y - pos.y) > 0.1) {

                    const diffX = globalMouse.x - pos.x;
                    const diffY = globalMouse.y - pos.y;

                    pos.x += diffX * lerpAmount;
                    pos.y += diffY * lerpAmount;

                    

                    const targetX = pos.x;
                    const targetY = pos.y;

                    // Page coordinate of the box's containing-block origin. 'over' moves the
                    // box to document.body, where the stylesheet makes it position: fixed, so
                    // its containing block is the viewport and its origin is the current scroll
                    // offset. 'under' leaves it an absolute child of the relatively positioned
                    // wrapper, so the origin is the wrapper's PADDING box (clientLeft/clientTop
                    // add the border widths that getBoundingClientRect, which reports the border
                    // box, includes). Everything below stays in page space for both modes; the
                    // origin is subtracted only at the transform write, so the clamp and the
                    // on-screen result are identical to before - only the containing block moved.
                    let originX = window.scrollX;
                    let originY = window.scrollY;

                    

                    const finalX = targetX + offsetX;
                    const finalY = targetY + offsetY;

                    // Viewport clamp (use clientWidth/clientHeight + scroll offset, not
                    // scrollWidth/scrollHeight, which grows to include any overflow the
                    // box itself is causing and stops clamping anything useful)
                    const boxW = floatingBox.offsetWidth || 350;
                    const boxH = floatingBox.offsetHeight || 400;

                    // rotate() is the last function in the transform below, so it spins the
                    // box around its own centre and the painted axis-aligned box is larger
                    // than the layout box. Clamping the layout half-extents let about half
                    // of that extra envelope past the viewport edge and grew scrollWidth.
                    // Derive the envelope from the layout size and the angle we are about to
                    // write, so the clamp never has to read back a transformed rect.
                    const rotationRad = rotation * Math.PI / 180;
                    const absCos = Math.abs(Math.cos(rotationRad));
                    const absSin = Math.abs(Math.sin(rotationRad));
                    const halfW = ((boxW * absCos) + (boxH * absSin)) / 2;
                    const halfH = ((boxW * absSin) + (boxH * absCos)) / 2;

                    const viewW = document.documentElement.clientWidth;
                    const viewH = document.documentElement.clientHeight;
                    const minX = window.scrollX + halfW;
                    const maxX = window.scrollX + viewW - halfW;
                    const minY = window.scrollY + halfH;
                    const maxY = window.scrollY + viewH - halfH;

                    // Envelope wider/taller than the viewport: centre it rather than let the
                    // bounds invert and pin the box hard against one edge.
                    const clampedX = minX > maxX
                        ? window.scrollX + (viewW / 2)
                        : Math.max(minX, Math.min(finalX, maxX));
                    const clampedY = minY > maxY
                        ? window.scrollY + (viewH / 2)
                        : Math.max(minY, Math.min(finalY, maxY));

                    // Page space -> containing-block space: viewport space for 'over', the
                    // wrapper's padding box for 'under'.
                    const transformX = clampedX - originX;
                    const transformY = clampedY - originY;

                    floatingBox.style.transform = `translate3d(${transformX}px, ${transformY}px, 0) translate(-50%, -50%) rotate(${rotation}deg)`;

                    

                    wrapper._kh_cr_animFrameId = requestAnimationFrame(animate);
                } else {
                    cancelAnimationFrame(wrapper._kh_cr_animFrameId);
                    wrapper._kh_cr_animFrameId = null;
                }
            };
        });
    };

    let ajaxTimer;

    const ensureDomObserver = () => {
        if (domObserver) return;
        domObserver = new MutationObserver((mutations) => {
            let shouldInit = false;

            mutations.forEach(m => {
                if (m.removedNodes.length) {
                    m.removedNodes.forEach(node => {
                        if (node.nodeType === 1) {
                            if (node.classList && node.classList.contains('kh-cr-wrapper')) {
                                cleanupBlock(node);
                            } else if (node.querySelectorAll) {
                                node.querySelectorAll('.kh-cr-wrapper').forEach(cleanupBlock);
                            }
                        }
                    });
                }

                if (m.addedNodes.length) {
                    m.addedNodes.forEach(node => {
                        if (node.nodeType === 1 && (node.classList?.contains('kh-cr-wrapper') || node.querySelector?.('.kh-cr-wrapper'))) {
                            shouldInit = true;
                        }
                    });
                }
            });

            if (shouldInit) {
                clearTimeout(ajaxTimer);
                ajaxTimer = setTimeout(initCursorReveals, 150);
            }
        });
        domObserver.observe(document.body, { childList: true, subtree: true });
    };

    const initCursorRevealsAndObserve = () => {
        initCursorReveals();
        ensureDomObserver();
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initCursorRevealsAndObserve);
    } else {
        initCursorRevealsAndObserve();
    }

})();
