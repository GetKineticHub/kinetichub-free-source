// view.js
/**
 * Kinetic Typography - Frontend Engine
 * Version: 1.0.0
 */
(function() {
    'use strict';

    let globalObserver = null;
    const activeInstances = new Set();
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cleanupBlock = (block) => {
        if (!block) return;

        if (block._kh_ty_rot) {
            block._kh_ty_rot.destroy();
        }

        block._kh_ty_isDestroyed = true;

        if (block._kh_ty_timers) {
            block._kh_ty_timers.forEach(timer => {
                if (timer.type === 'rAF') cancelAnimationFrame(timer.id);
                if (timer.type === 'timeout') clearTimeout(timer.id);
            });
            block._kh_ty_timers = [];
        }

        if (block._kh_ty_observers) {
            block._kh_ty_observers.forEach(observer => observer.disconnect());
            block._kh_ty_observers = [];
        }

        

        activeInstances.delete(block);
        block.classList.remove('kh-ty-linked', 'kh-ty-active', 'kh-ty-anim-done');

        if (activeInstances.size === 0 && globalObserver) {
            globalObserver.disconnect();
            globalObserver = null;
        }
    };

    

    const startEffect = (block) => {
        if (!block || block._kh_ty_isDestroyed) return;

        

        block.classList.remove('kh-ty-active', 'kh-ty-anim-done');
        void block.offsetWidth;
        block.classList.add('kh-ty-active');

        if (prefersReducedMotion) {
            block.dataset.isAnimating = 'false';
            block.classList.add('kh-ty-anim-done');
            return;
        }

        block.dataset.isAnimating = 'true';

        if (block._kh_ty_timers) {
            block._kh_ty_timers.forEach(timer => {
                if (timer.type === 'rAF') cancelAnimationFrame(timer.id);
                if (timer.type === 'timeout') clearTimeout(timer.id);
            });
        }

        block._kh_ty_timers = [];

        const spans = block.querySelectorAll('.kh-ty-item');
        const speed = parseFloat(block.dataset.speed) || 0.6;
        let maxDelay = 0;

        

        spans.forEach(span => {
            let delayMs = 0;

            if (span.style.animationDelay) {
                delayMs = parseFloat(span.style.animationDelay) * 1000;
            }

            if (delayMs > maxDelay) maxDelay = delayMs;
        });

        const finishId = setTimeout(() => {
            block.dataset.isAnimating = 'false';
            block.classList.add('kh-ty-anim-done');

            
        }, maxDelay + (speed * 1000) + 150);

        block._kh_ty_timers.push({ type: 'timeout', id: finishId });
    };

    const getObserver = () => {
        if (!globalObserver) {
            const thresholds = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];

            globalObserver = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    const block = entry.target;
                    const requiredThreshold = parseFloat(block.dataset.threshold) || 0.2;
                    const isVisible = entry.isIntersecting;
                    const meetsThreshold = entry.intersectionRatio >= requiredThreshold;
                    const isHugeBlock = entry.boundingClientRect.height > window.innerHeight * 0.5;
                    const isScrolledPast = entry.boundingClientRect.top <= 0;

                    const triggerAlways = block.dataset.triggerAlways === 'true';

                    

                    if (isVisible && (meetsThreshold || isHugeBlock || isScrolledPast)) {
                        

                        if (!block.classList.contains('kh-ty-active')) {
                            

                            startEffect(block);
                            block._kh_ty_hasAnimated = true;
                        }

                        let shouldUnobserve = !triggerAlways;

                        

                        if (shouldUnobserve) {
                            globalObserver.unobserve(block);
                        }
                    }

                    
                });
            }, { threshold: thresholds });
        }

        return globalObserver;
    };

    /*
     * Rotating Words.
     *
     * The rotation never touches the entrance engines: it only reads the
     * block's classes. While an entrance is running (kh-ty-active without
     * kh-ty-anim-done) or a scroll block waits hidden (no kh-ty-active), phrase
     * 1 is shown and nothing is scheduled; every such reset arms one more cycle.
     * Once the entrance has finished -- or for a hover block that is resting
     * with its text shown -- phrases advance every interval while the block is
     * on screen, the document is visible and the visitor has not paused it.
     * A visitor's pause outlives every reset until they resume.
     *
     * Reduced motion never starts it, and without this script nothing rotates:
     * the stylesheet shows phrase 1 and keeps the toggle invisible either way.
     */
    const rotInstances = new Set();
    let rotObserver = null;
    let rotVisibilityBound = false;

    const rotStateOf = (block) => {
        if (block.classList.contains('kh-ty-active')) {
            return block.classList.contains('kh-ty-anim-done') ? 'settled' : 'entrance';
        }

        return block.classList.contains('kh-ty-trig-scroll') ? 'waiting' : 'settled';
    };

    const getRotObserver = () => {
        if (!rotObserver) {
            rotObserver = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    const rot = entry.target._kh_ty_rot;

                    if (rot) {
                        rot.visible = entry.isIntersecting;
                        rot.sync();
                    }
                });
            });
        }

        return rotObserver;
    };

    const initRotation = (block) => {
        if (prefersReducedMotion || block._kh_ty_rot || !('IntersectionObserver' in window)) return;

        const slot = block.querySelector('.kh-ty-rot-slot');
        const toggle = block.querySelector('.kh-ty-rot-toggle');

        if (!slot || !toggle) return;

        const phrases = Array.prototype.filter.call(slot.children, (el) => el.classList.contains('kh-ty-rot-phrase'));

        if (phrases.length < 2) return;

        const interval = Math.min(10, Math.max(1, parseFloat(block.dataset.rotInterval) || 2.5)) * 1000;
        const loop = block.dataset.rotLoop === 'true';
        const listeners = new AbortController();
        const rot = { index: 0, paused: false, done: false, visible: false, timer: 0, state: rotStateOf(block) };

        const show = (next, animate) => {
            if (!animate) {
                slot.classList.add('kh-ty-rot-instant');
                phrases.forEach((phrase, i) => {
                    phrase.classList.toggle('is-on', i === next);
                    phrase.classList.remove('is-out');
                });
                void slot.offsetWidth;
                slot.classList.remove('kh-ty-rot-instant');
            } else {
                const incoming = phrases[next];
                const outgoing = phrases[rot.index];

                // Park the incoming phrase at its entry position without a transition.
                incoming.classList.add('kh-ty-rot-instant');
                incoming.classList.remove('is-out');
                void incoming.offsetWidth;
                incoming.classList.remove('kh-ty-rot-instant');

                outgoing.classList.remove('is-on');
                outgoing.classList.add('is-out');
                incoming.classList.add('is-on');
            }

            rot.index = next;
        };

        const label = () => {
            const playing = !rot.paused && !rot.done;
            const text = playing ? toggle.dataset.labelPause : toggle.dataset.labelResume;

            toggle.classList.toggle('is-paused', !playing);

            if (text) {
                toggle.setAttribute('aria-label', text);
            }
        };

        const clear = () => {
            if (rot.timer) {
                clearTimeout(rot.timer);
                rot.timer = 0;
            }
        };

        const canRun = () => !rot.paused && !rot.done && rot.visible && !document.hidden && rot.state === 'settled' && block.isConnected;

        const tick = () => {
            rot.timer = 0;

            if (!canRun()) return;

            const next = (rot.index + 1) % phrases.length;

            show(next, true);

            // One cycle ends back on phrase 1.
            if (!loop && next === 0) {
                rot.done = true;
                label();
                return;
            }

            rot.sync();
        };

        rot.sync = () => {
            if (!canRun()) {
                clear();
            } else if (!rot.timer) {
                rot.timer = setTimeout(tick, interval);
            }
        };

        const onClass = () => {
            const state = rotStateOf(block);

            if (state === rot.state) return;

            rot.state = state;

            if (state !== 'settled') {
                clear();

                if (rot.index !== 0) {
                    show(0, false);
                }

                rot.done = false;
                label();
            }

            rot.sync();
        };

        const classWatch = new MutationObserver(onClass);

        toggle.addEventListener('click', () => {
            if (!rot.paused && !rot.done) {
                rot.paused = true;
            } else {
                rot.paused = false;
                rot.done = false;
            }

            label();
            clear();
            rot.sync();
        }, { signal: listeners.signal });

        // The hover trigger replays on focusin/focusout of the block; reaching the toggle must not.
        const contain = (event) => event.stopPropagation();

        toggle.addEventListener('focusin', contain, { signal: listeners.signal });
        toggle.addEventListener('focusout', contain, { signal: listeners.signal });

        rot.destroy = () => {
            clear();
            classWatch.disconnect();
            listeners.abort();
            getRotObserver().unobserve(block);
            rotInstances.delete(rot);
            show(0, false);
            block.classList.remove('kh-ty-rot-live');
            toggle.classList.remove('is-paused');

            if (toggle.dataset.labelPause) {
                toggle.setAttribute('aria-label', toggle.dataset.labelPause);
            }

            block._kh_ty_rot = null;
        };

        block._kh_ty_rot = rot;
        rotInstances.add(rot);
        show(0, false);
        label();
        block.classList.add('kh-ty-rot-live');
        classWatch.observe(block, { attributes: true, attributeFilter: ['class'] });
        getRotObserver().observe(block);

        if (!rotVisibilityBound) {
            rotVisibilityBound = true;
            document.addEventListener('visibilitychange', () => {
                rotInstances.forEach((instance) => instance.sync());
            });
        }
    };

    const initBlock = (block) => {
        if (!block || block.classList.contains('kh-ty-linked')) return;

        block.classList.add('kh-ty-linked');

        if (!block.classList.contains('kh-ty-ready')) {
            block.classList.add('kh-ty-ready');
        }

        block._kh_ty_isDestroyed = false;
        activeInstances.add(block);

        const spans = block.querySelectorAll('.kh-ty-item');

        spans.forEach(span => {
            const delay = span.getAttribute('data-delay');

            if (delay) {
                span.style.animationDelay = delay;
            }
        });

        initRotation(block);

        

        getObserver().observe(block);
    };

    const initAll = () => {
        document.querySelectorAll('.kh-ty-master-typography:not(.kh-ty-linked)').forEach(initBlock);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAll);
    } else {
        initAll();
    }

    const safeObserveDom = () => {
        if (!('MutationObserver' in window)) return;

        let debounceTimer;

        const domObserver = new MutationObserver((mutations) => {
            let shouldInit = false;

            for (let i = 0; i < mutations.length; i++) {
                const mutation = mutations[i];

                if (mutation.removedNodes && mutation.removedNodes.length) {
                    mutation.removedNodes.forEach((node) => {
                        if (node && node.nodeType === 1) {
                            if (node.classList && node.classList.contains('kh-ty-master-typography')) {
                                cleanupBlock(node);
                            } else if (node.querySelectorAll) {
                                const elements = node.querySelectorAll('.kh-ty-master-typography');

                                for (let j = 0; j < elements.length; j++) {
                                    cleanupBlock(elements[j]);
                                }
                            }
                        }
                    });
                }

                if (mutation.addedNodes && mutation.addedNodes.length && !shouldInit) {
                    for (let k = 0; k < mutation.addedNodes.length; k++) {
                        const node = mutation.addedNodes[k];

                        if (node && node.nodeType === 1) {
                            const hasClass = node.classList && node.classList.contains('kh-ty-master-typography');
                            const hasChild = node.querySelector && node.querySelector('.kh-ty-master-typography');

                            if (hasClass || hasChild) {
                                shouldInit = true;
                                break;
                            }
                        }
                    }
                }
            }

            if (shouldInit) {
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(initAll, 250);
            }
        });

        const startObserve = () => {
            if (!document.body) return;
            domObserver.observe(document.body, { childList: true, subtree: true, attributes: false, characterData: false });
        };

        startObserve();

        if (!document.body) {
            document.addEventListener('DOMContentLoaded', startObserve, { once: true });
        }
    };

    safeObserveDom();
})();