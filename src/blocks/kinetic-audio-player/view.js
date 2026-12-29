/**
 * Kinetic Audio Player Pro - Frontend Engine
 * Version: 1.0.0
 
 */
document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const players = document.querySelectorAll('.kh-ap-button');
    if (players.length === 0) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.khApPlayers = window.khApPlayers || [];
    window.khApActiveAudioElement = null;

    let isGlobalTrackerActive = false;
    let globalAbortController = null;
    let domObserver = null;
    const instances = new Map();

    /*
     * Media Session (1.4.0): the lock-screen / headset / OS media controls. One
     * page has one session, so it belongs to one player at a time: the one that
     * last started playing (playback is exclusive, see stopAllOtherPlayers). Every
     * handler is bound to that owner and checks it is still the owner, so a
     * stale handler can never drive another player or a removed one.
     */
    const mediaSession = ('mediaSession' in navigator && typeof window.MediaMetadata === 'function') ? navigator.mediaSession : null;
    let sessionOwner = null;
    const SESSION_ACTIONS = ['play', 'pause', 'seekto'];
    

    const releaseSession = (owner) => {
        if (!mediaSession || sessionOwner !== owner) return;
        sessionOwner = null;
        SESSION_ACTIONS.forEach((action) => {
            try { mediaSession.setActionHandler(action, null); } catch (e) {}
        });
        try { mediaSession.metadata = null; } catch (e) {}
        try { mediaSession.playbackState = 'none'; } catch (e) {}
    };

    const cleanupBlock = (wrapper) => {
        wrapper._kh_ap_isDestroyed = true; 

        if (instances.has(wrapper)) {
            const playerInstance = instances.get(wrapper);
            
            if (playerInstance.audio) {
                playerInstance.audio.pause();
                playerInstance.audio.removeAttribute('src');
                playerInstance.audio.load();
            }

            if (playerInstance.abortController) {
                playerInstance.abortController.abort();
            }

            if (playerInstance.observer) {
                playerInstance.observer.disconnect();
            }

            if (playerInstance.rafId) {
                cancelAnimationFrame(playerInstance.rafId);
            }

            

            releaseSession(playerInstance);

            window.khApPlayers = window.khApPlayers.filter(p => p.id !== playerInstance.id);
            if (window.khApActiveAudioElement === playerInstance.audio) {
                window.khApActiveAudioElement = null;
            }

            instances.delete(wrapper);
        }

        wrapper.classList.remove('kh-ready');

        if (window.khApPlayers.length === 0 && globalAbortController) {
            globalAbortController.abort();
            globalAbortController = null;
            isGlobalTrackerActive = false;
            if (domObserver) {
                domObserver.disconnect();
                domObserver = null;
            }
        }
    };

    const initEntrance = (wrapper) => {
        if (wrapper.classList.contains('kh-ready')) return;
        wrapper.classList.add('kh-ready');

        const entranceObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('kh-animated');
                    entranceObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.15 });

        if (wrapper.hasAttribute('data-entrance')) {
            entranceObserver.observe(wrapper);
        } else {
            wrapper.style.opacity = 1;
        }
    };

    const formatTime = (seconds) => {
        if (isNaN(seconds) || !isFinite(seconds)) return "00:00";
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const initGlobalTrackers = () => {
        if (!isGlobalTrackerActive) {
            globalAbortController = new AbortController();
            const { signal: globalSignal } = globalAbortController;

            document.addEventListener('visibilitychange', () => {
                if (document.hidden) {
                    
                } else {
                    
                }
            }, { signal: globalSignal });

            /*
             * Kinetic Switcher (SW1 contract): `kh-switcher:change` bubbles from the
             * Switcher after every real change, once the panels have their new
             * hidden state. The Switcher pauses <audio>/<video> elements in a panel
             * it hides, but this player's Audio is not in the page, so each player
             * checks whether it now sits in a hidden panel (nested Switchers
             * included) and pauses itself. Nothing ever resumes on reveal.
             */
            document.addEventListener('kh-switcher:change', () => {
                window.khApPlayers.forEach(p => { if (p.pauseIfHidden) p.pauseIfHidden(); });
            }, { signal: globalSignal });

            

            isGlobalTrackerActive = true;
        }
        startDomObserver();
    };

    let ajaxTimer;
    const startDomObserver = () => {
        if (domObserver) return;
        domObserver = new MutationObserver(handleDomMutations);
        domObserver.observe(document.body, { childList: true, subtree: true });
    };
    const handleDomMutations = (mutations) => {
        let shouldInit = false;
        mutations.forEach(m => {
            if (m.removedNodes.length) {
                m.removedNodes.forEach(node => {
                    if (node.nodeType === 1) {
                        if (node.classList && node.classList.contains('kh-ap-wrapper')) {
                            cleanupBlock(node);
                        } else if (node.querySelectorAll) {
                            node.querySelectorAll('.kh-ap-wrapper').forEach(cleanupBlock);
                        }
                    }
                });
            }
            if (m.addedNodes.length) {
                m.addedNodes.forEach(node => {
                    if (node.nodeType === 1 && (node.classList?.contains('kh-ap-button') || node.querySelector?.('.kh-ap-button'))) {
                        shouldInit = true;
                    }
                });
            }
        });

        if (shouldInit) {
            clearTimeout(ajaxTimer);
            ajaxTimer = setTimeout(() => {
                document.querySelectorAll('.kh-ap-button').forEach(btn => {
                    const wrapper = btn.closest('.kh-ap-wrapper');

                    // A button with no wrapper ancestor is a legitimate lifecycle state, not
                    // an error: the PRO sticky/floating engine appends the button straight to
                    // document.body, which this observer sees as an added node and rescans.
                    // The old code called .classList on the null closest() result and threw,
                    // aborting the whole forEach and any valid candidate after it. Such a
                    // button already owns a live playerInstance, so skipping it is also the
                    // correct outcome - re-initialising would strip its sticky classes and
                    // build a second Audio, listener set and instance for the same player.
                    if (!wrapper) return;

                    // Already initialised (including a sticky button just returned to its
                    // wrapper): cleanupBlock is what clears kh-ready, so a genuinely
                    // destroyed-and-reinserted block still re-initialises below.
                    if (wrapper.classList.contains('kh-ready')) return;

                    initPlayer(btn);
                });
            }, 150);
        }
    };

    const initPlayer = (btn) => {
        btn.classList.remove('kh-ap-editor-preview');
        
        
        const wrapper = btn.closest('.kh-ap-wrapper');
        const audioSrc = btn.dataset.audio;
        if (!audioSrc || !wrapper) return;

        wrapper._kh_ap_isDestroyed = false;
        initEntrance(wrapper);
        initGlobalTrackers();

        const localAbort = new AbortController();
        const { signal } = localAbort;

        const audio = new Audio();
        audio.preload = btn.dataset.preload || 'metadata';
        audio.src = audioSrc;

        const generateId = () => window.crypto && crypto.randomUUID ? crypto.randomUUID().split('-')[0] : Math.random().toString(36).substr(2, 9);
        /*
         * render.php already publishes the unique id as data-block-id, so read that first.
         * The old class regex scanned "kh-ap-wrapper kh-ap-<uid>" left to right and always
         * matched kh-ap-wrapper, so every player on the page resolved to the same identity:
         * Engine subscribe/unsubscribe keys, the PRO magnet key and the PRO Remember
         * Position localStorage key all collided across instances. The class fallback is
         * kept for markup rendered before this fix, but it now skips the kh-ap-wrapper
         * token explicitly. Value format is unchanged: the full "kh-ap-<uid>" string.
         */
        const datasetBlockId = (wrapper.dataset.blockId || '').trim();
        const classBlockId = (wrapper.className.match(/\bkh-ap-(?!wrapper\b)[a-zA-Z0-9_-]+/) || [])[0];
        const blockId = datasetBlockId || classBlockId || `kh-ap-${generateId()}`;
        
        let config = {
            timeMode: btn.dataset.timemode,
            isCompact: btn.dataset.compact === 'true',
            hasSeekbar: btn.classList.contains('has-seekbar'),
            allowVisuals: !prefersReducedMotion
        };

        

        const playerInstance = { 
            id: blockId, 
            audio, 
            btn, 
            wrapper, 
            config,
            abortController: localAbort,
            rafId: null,
            observer: null
        };
        
        window.khApPlayers.push(playerInstance);
        instances.set(wrapper, playerInstance);

        /*
         * A player with a transcript (1.4.0) sits in a slot of its own: the
         * transcript under it can be long and open, and the slot -- not the whole
         * block -- is what scrolls out of view and what keeps the player's place
         * while a PRO sticky/floating player is detached. Players without a
         * transcript keep the original wrapper-based behaviour exactly.
         */
        let slot = null;
        if (wrapper.classList.contains('has-transcript')) {
            slot = wrapper.querySelector(':scope > .kh-ap-slot');
            if (!slot) {
                slot = document.createElement('div');
                slot.className = 'kh-ap-slot';
                wrapper.insertBefore(slot, btn.parentNode === wrapper ? btn : wrapper.firstChild);
            }
            if (btn.parentNode !== slot) slot.appendChild(btn);
        }
        const home = slot || wrapper;
        playerInstance.home = home;

        // In a panel a Kinetic Switcher has hidden (or inside any hidden ancestor).
        const isHidden = () => !!wrapper.closest('[hidden]');

        if (!config.allowVisuals) {
            
            const visualizer = btn.querySelector('.kh-ap-visualizer');
            if (visualizer) visualizer.style.display = 'none';
        }

        const onAudioError = () => {
            if (wrapper._kh_ap_isDestroyed) return;
            btn.classList.add('is-error');
            const title = btn.querySelector('.kh-ap-title');
            if (title) title.textContent = 'Audio Unavailable';
            const playIcon = btn.querySelector('.kh-ap-play');
            if (playIcon) playIcon.style.opacity = '0.3';
        };
        audio.addEventListener('error', onAudioError, { signal });

        

        // Architecture Fix: Instant time display initialization
        audio.addEventListener('loadedmetadata', () => {
            if (!wrapper._kh_ap_isDestroyed) updateVisuals();
        }, { signal });

        // The play button's name is the action it performs now. Every playback path -
        // this button, the seek bar, another player taking over, the track ending -
        // arrives here through the audio element's own events, so the name cannot drift
        // from the state. Labels come from render.php (translated); markup without them
        // (stale cached HTML) keeps whatever name it was rendered with.
        const playTrigger = btn.querySelector('.kh-ap-absolute-trigger');
        const syncPlayLabel = (playing) => {
            if (!playTrigger) return;
            const label = playTrigger.getAttribute(playing ? 'data-label-pause' : 'data-label-play');
            if (label) playTrigger.setAttribute('aria-label', label);
        };

        const updateUIState = (playing) => {
            if (wrapper._kh_ap_isDestroyed) return;
            syncPlayLabel(playing);
            if (playing) {
                btn.classList.add('is-playing');
                const playBtn = btn.querySelector('.kh-ap-play');
                const pauseBtn = btn.querySelector('.kh-ap-pause');
                if(playBtn) playBtn.style.display = 'none';
                if(pauseBtn) pauseBtn.style.display = 'block';
            } else {
                btn.classList.remove('is-playing');
                const playBtn = btn.querySelector('.kh-ap-play');
                const pauseBtn = btn.querySelector('.kh-ap-pause');
                if(playBtn) playBtn.style.display = 'block';
                if(pauseBtn) pauseBtn.style.display = 'none';
            }
        };

        let isIntersecting = true;
        let initialLoadDelay = true; 
        setTimeout(() => { initialLoadDelay = false; }, 800);

        /* PRO: Sticky/Floating Engine */
        let checkStickyState = () => {};
        
        playerInstance.checkStickyState = checkStickyState;

        const stopAllOtherPlayers = () => {
            window.khApPlayers.forEach(p => {
                if (p.audio !== audio) {
                    if (!p.audio.paused) p.audio.pause();
                    
                }
            });
        };

        const progressFill = btn.querySelector('.kh-ap-progress-fill');
        const circleFill = btn.querySelector('.kh-ap-progress-circle-fill');
        const timeDisplay = btn.querySelector('.kh-ap-time-display');
        const seekLayer = btn.querySelector('.kh-ap-seek-layer');

        const updateVisuals = () => {
            if (wrapper._kh_ap_isDestroyed) return;
            if (audio.paused && !btn.classList.contains('is-playing') && audio.currentTime !== 0 && !audio.readyState) return;

            if (isFinite(audio.duration) && audio.duration > 0) {
                const percent = audio.currentTime / audio.duration;
                
                if (!config.isCompact && progressFill) {
                    progressFill.style.transform = `scaleX(${percent})`;
                } else if (config.isCompact && circleFill) {
                    const circumference = 2 * Math.PI * 48; 
                    circleFill.style.strokeDashoffset = circumference - (percent * circumference);
                }

                if (timeDisplay && config.timeMode !== 'none') {
                    if (config.timeMode === 'elapsed') timeDisplay.textContent = formatTime(audio.currentTime);
                    if (config.timeMode === 'remaining') timeDisplay.textContent = '-' + formatTime(audio.duration - audio.currentTime);
                    if (config.timeMode === 'total') timeDisplay.textContent = formatTime(audio.duration);
                }

                if (seekLayer) {
                    seekLayer.setAttribute('aria-valuenow', Math.round(percent * 100));
                    seekLayer.setAttribute('aria-valuetext', formatTime(audio.currentTime));
                }
            }
        };

        const playTrack = async () => {
            // Never from a hidden Switcher panel: nothing there can be seen or
            // controlled, and a stale lock-screen Play must not restart it.
            if (audio.error || wrapper._kh_ap_isDestroyed || isHidden()) return;
            stopAllOtherPlayers();
            window.khApActiveAudioElement = audio; 
            try { 
                await audio.play(); 
                // Its panel was hidden while play() was still pending.
                if (isHidden() && !audio.paused) audio.pause();
            } catch (err) { 
                updateUIState(false); 
            }
        };

        /*
         * Progress fill/ring, the time read-out and the seek slider's ARIA state are
         * functional playback feedback, not decorative motion, so this loop has to keep
         * running under prefers-reduced-motion. It used to go through
         * window.kinetichub.Engine, whose subscribe() is a deliberate no-op while complex
         * motion is disabled (reduced motion, or Enable Mobile Motion off on a touch
         * device). The callback was simply never registered and the local fallback below
         * was only reachable when the Engine object was absent entirely, so the progress
         * bar, the clock and aria-valuenow froze for the whole track.
         *
         * A block-local rAF costs nothing here: playback is exclusive - stopAllOtherPlayers
         * pauses every other instance on play - so at most one of these loops ever runs.
         * The PRO magnet loop further down deliberately stays on the Engine: that motion IS
         * decorative and must remain suppressed under reduced motion.
         */
        const motorTick = () => {
            if (wrapper._kh_ap_isDestroyed) {
                playerInstance.rafId = null;
                return;
            }

            updateVisuals();

            if (audio.paused) {
                playerInstance.rafId = null;
                return;
            }

            playerInstance.rafId = requestAnimationFrame(motorTick);
        };

        const startMotor = () => {
            // rafId is the single source of truth for "a motor is already running", so
            // repeat calls (play + checkStickyState + the IntersectionObserver all reach
            // here) cannot stack a second loop.
            if (playerInstance.rafId || wrapper._kh_ap_isDestroyed) return;
            motorTick();
        };

        const stopMotor = () => {
            if (playerInstance.rafId) {
                cancelAnimationFrame(playerInstance.rafId);
                playerInstance.rafId = null;
            }
        };

        const onAudioPause = () => {
            updateUIState(false);
            checkStickyState();
            stopMotor();
            setSessionState('paused');
            
        };

        const onAudioPlay = () => { 
            updateUIState(true); 
            checkStickyState();
            startMotor();
            claimSession();
        };

        const onAudioEnded = () => {
            updateUIState(false);
            // Explicit cancellation: 'ended' does not reliably fire 'pause', and the final
            // zeroed values are written by hand just below - the motor must not tick again
            // afterwards and overwrite them.
            stopMotor();
            audio.currentTime = 0;
            
            if (!config.isCompact && progressFill) progressFill.style.transform = 'scaleX(0)';
            else if (config.isCompact && circleFill) circleFill.style.strokeDashoffset = 2 * Math.PI * 48;
            
            if (timeDisplay && config.timeMode !== 'none') timeDisplay.textContent = "00:00";
            setSessionState('paused');

            
            checkStickyState();
        };

        audio.addEventListener('pause', onAudioPause, { signal });
        audio.addEventListener('play', onAudioPlay, { signal });
        audio.addEventListener('seeked', updateVisuals, { signal });
        audio.addEventListener('ended', onAudioEnded, { signal });
        ['loadedmetadata', 'seeked', 'ratechange'].forEach(type => audio.addEventListener(type, setSessionPosition, { signal }));

        const absTrigger = btn.querySelector('.kh-ap-absolute-trigger');
        const onTriggerClick = (e) => {
            e.preventDefault(); e.stopImmediatePropagation(); 
            if (audio.paused) playTrack(); else audio.pause();
        };
        if (absTrigger) {
            absTrigger.addEventListener('click', onTriggerClick, { signal });
        }

        

        const handleSeek = (e) => {
            if (e.cancelable) e.preventDefault(); 
            e.stopPropagation();
            
            if (!isFinite(audio.duration) || audio.duration <= 0) return;

            const rect = btn.getBoundingClientRect();
            const clientX = e.clientX || (e.touches ? e.touches[0].clientX : 0);
            const clientY = e.clientY || (e.touches ? e.touches[0].clientY : 0);

            if (config.isCompact) {
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                const angle = Math.atan2(clientY - cy, clientX - cx);
                let deg = (angle * 180 / Math.PI) + 90;
                if (deg < 0) deg += 360;
                audio.currentTime = (deg / 360) * audio.duration;
            } else {
                const clickX = clientX - rect.left;
                audio.currentTime = (clickX / rect.width) * audio.duration;
            }
            
            updateVisuals();
            if (audio.paused) playTrack();
        };

        const onSeekKeyDown = (e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
                updateVisuals();
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                audio.currentTime = Math.max(0, audio.currentTime - 5);
                updateVisuals();
            }
        };

        if (seekLayer) {
            seekLayer.addEventListener('click', handleSeek, { signal });
            seekLayer.addEventListener('touchstart', handleSeek, { passive: false, signal });
            seekLayer.addEventListener('keydown', onSeekKeyDown, { signal });
        }

        

        /* Seeking is the author's call: off with the seekbar, and (PRO) on touch-size screens if they say so. */
        let seekAllowed = () => config.hasSeekbar;
        

        // Polite announcements for the speed and skip buttons (render.php prints the region when either is on).
        const srStatus = btn.querySelector('.kh-ap-sr-status');
        let announceTimer = 0;
        const announce = (message) => {
            if (!srStatus || !message) return;
            clearTimeout(announceTimer);
            srStatus.textContent = '';
            // A fresh text node after a beat, so the same message twice is still read.
            announceTimer = setTimeout(() => { if (!wrapper._kh_ap_isDestroyed) srStatus.textContent = message; }, 60);
        };
        const positionText = (t) => {
            const pattern = srStatus && srStatus.getAttribute('data-label-position');
            return pattern ? pattern.replace('%s', formatTime(t)) : formatTime(t);
        };

        const seekBy = (delta) => {
            if (!seekAllowed() || !isFinite(audio.duration) || audio.duration <= 0) return;
            const target = Math.min(audio.duration, Math.max(0, audio.currentTime + delta));
            if (target === audio.currentTime) return;
            audio.currentTime = target;
            updateVisuals();
            announce(positionText(target));
        };

        /* Media Session: this player's half (see releaseSession). */
        const sessionText = (selector, data) => {
            if (config.isCompact) return (btn.getAttribute(data) || '').trim();
            const el = btn.querySelector(selector);
            return el ? el.textContent.trim() : '';
        };
        const setSessionState = (state) => {
            if (!mediaSession || sessionOwner !== playerInstance) return;
            try { mediaSession.playbackState = state; } catch (e) {}
            setSessionPosition();
        };
        function setSessionPosition() {
            if (!mediaSession || sessionOwner !== playerInstance || typeof mediaSession.setPositionState !== 'function') return;
            if (!isFinite(audio.duration) || audio.duration <= 0) return;
            try {
                mediaSession.setPositionState({
                    duration: audio.duration,
                    playbackRate: audio.playbackRate > 0 ? audio.playbackRate : 1,
                    position: Math.min(audio.duration, Math.max(0, audio.currentTime)),
                });
            } catch (e) {}
        }
        const setHandler = (action, handler) => {
            // A browser that does not know an action throws: skip that action only.
            try { mediaSession.setActionHandler(action, handler); } catch (e) {}
        };
        const own = (fn) => (details) => {
            if (sessionOwner !== playerInstance || wrapper._kh_ap_isDestroyed) return;
            fn(details || {});
        };
        const claimSession = () => {
            if (!mediaSession) return;
            sessionOwner = playerInstance;
            const cover = btn.querySelector('.kh-ap-cover-img');
            const metadata = {
                title: sessionText('.kh-ap-title', 'data-ms-title'),
                artist: sessionText('.kh-ap-subtitle', 'data-ms-artist'),
            };
            if (cover && cover.src) metadata.artwork = [{ src: cover.src }];
            try { mediaSession.metadata = new window.MediaMetadata(metadata); } catch (e) {}

            SESSION_ACTIONS.forEach(action => setHandler(action, null));
            setHandler('play', own(() => playTrack()));
            setHandler('pause', own(() => audio.pause()));
            if (seekAllowed()) {
                setHandler('seekto', own((details) => {
                    if (!seekAllowed() || !isFinite(audio.duration) || typeof details.seekTime !== 'number' || !isFinite(details.seekTime)) return;
                    const t = Math.min(audio.duration, Math.max(0, details.seekTime));
                    if (details.fastSeek && typeof audio.fastSeek === 'function') audio.fastSeek(t); else audio.currentTime = t;
                    updateVisuals();
                }));
            }
            
            setSessionState('playing');
        };

        /* Kinetic Switcher: called after every switch (see initGlobalTrackers). */
        playerInstance.pauseIfHidden = () => {
            if (wrapper._kh_ap_isDestroyed || !isHidden()) return;
            if (!audio.paused) audio.pause();
            
            // The OS controls would otherwise keep offering a player nobody can see.
            releaseSession(playerInstance);
        };

        /* Playback speed (1.4.0, FREE): 1x, 1.25x, 1.5x, 2x, then 1x again. */
        const speedBtn = btn.querySelector('.kh-ap-speed-btn');
        if (speedBtn) {
            const RATES = [1, 1.25, 1.5, 2];
            const speedValue = speedBtn.querySelector('.kh-ap-speed-value');
            const speedPattern = speedBtn.getAttribute('data-label-speed') || '%s';
            const rateText = (rate) => `${rate}×`;
            const syncSpeed = () => {
                if (wrapper._kh_ap_isDestroyed) return;
                const text = rateText(audio.playbackRate);
                if (speedValue) speedValue.textContent = text;
                speedBtn.setAttribute('aria-label', speedPattern.replace('%s', text));
            };
            speedBtn.addEventListener('click', (e) => {
                e.preventDefault(); e.stopPropagation();
                const at = RATES.findIndex(r => Math.abs(r - audio.playbackRate) < 0.01);
                const next = RATES[(at + 1) % RATES.length];
                // defaultPlaybackRate too: a reload of the source keeps the chosen speed.
                audio.defaultPlaybackRate = next;
                audio.playbackRate = next;
                announce(speedPattern.replace('%s', rateText(next)));
            }, { signal });
            audio.addEventListener('ratechange', syncSpeed, { signal });
        }

        

        const volSlider = btn.querySelector('.kh-ap-vol-slider');
        const volBtn = btn.querySelector('.kh-ap-vol-btn');
        const onVolBtnClick = (e) => {
            e.stopPropagation();
            if (audio.volume > 0) { 
                audio.dataset.savedVol = audio.volume; 
                audio.volume = 0; 
                volSlider.value = 0; 
            } else { 
                audio.volume = audio.dataset.savedVol || 1; 
                volSlider.value = audio.volume * 100; 
            }
        };
        const onVolSliderInput = (e) => { 
            e.stopPropagation(); 
            audio.volume = e.target.value / 100; 
        };
        const stopPropagation = (e) => e.stopPropagation();

        if (volSlider && volBtn) {
            volBtn.addEventListener('click', onVolBtnClick, { signal });
            volSlider.addEventListener('input', onVolSliderInput, { signal });
            volSlider.addEventListener('click', stopPropagation, { signal });
        }

        // Mute is a toggle with a fixed name, so its state is aria-pressed. Silence can
        // come from the button or from dragging the slider to 0, and both end in a
        // volumechange, so the state follows the audio element rather than the click.
        if (volBtn) {
            const syncMuteState = () => {
                if (wrapper._kh_ap_isDestroyed) return;
                volBtn.setAttribute('aria-pressed', (audio.muted || audio.volume === 0) ? 'true' : 'false');
            };
            audio.addEventListener('volumechange', syncMuteState, { signal });
        }

        // Architecture Fix: Keep motor running if sticky and playing
        const observer = new IntersectionObserver((entries) => {
            isIntersecting = entries[0].isIntersecting;
            
            checkStickyState();
            
            let shouldRunMotor = !audio.paused && isIntersecting;
            

            if (shouldRunMotor) {
                startMotor();
            } else {
                stopMotor();
            }
        }, { threshold: 0 });
        
        playerInstance.observer = observer;
        setTimeout(() => { observer.observe(home); }, 100);
    };

    players.forEach(initPlayer);

    startDomObserver();
});