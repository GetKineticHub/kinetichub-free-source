/**
 * Kinetic Hero Mesh - frontend driver (1.4.0)
 *
 * The engines live in engine.js (one controller per hero). This file decides when they run,
 * with the 1.3.0 policy: one shared ResizeObserver and IntersectionObserver (rootMargin 50px),
 * `js-ready` / `is-visible` classes (is-visible also drives the film grain), Classic observed
 * for the grain only, and a MutationObserver that cleans up removed heroes and starts added ones.
 *
 * 1.4.0 (PLAN §F.2, §C.4, §AI):
 *  - Reduced motion: a representative still scene of the 2D engines instead of a hidden canvas.
 *    WebGL engines create no context; the hero's background image is their still. The
 *    preference is followed live: a change re-initialises every hero.
 *  - Optional visitor pause (author opt-in, off by default): holds the current frame and the
 *    grain; Resume continues. The button exists only when the author turned it on.
 *  - A hero mounted at zero size (a hidden Switcher panel) seeds on its first real size, and a
 *    hidden hero draws nothing (its IntersectionObserver entry is not intersecting).
 */
import { mount } from './engine';

( function () {
	'use strict';

	let ro = null;
	let io = null;
	let mo = null;
	const live = new Map(); // hero -> controller (null: nothing to drive)
	const mq = window.matchMedia ? window.matchMedia( '(prefers-reduced-motion: reduce)' ) : { matches: false };

	const cleanup = ( hero ) => {
		const c = live.get( hero );
		if ( ro ) ro.unobserve( hero );
		if ( io ) io.unobserve( hero );
		if ( c ) c.destroy();
		live.delete( hero );
		if ( hero._khHmPause ) {
			hero._khHmPause.abort();
			hero._khHmPause = null;
		}
		hero.classList.remove( 'js-ready', 'is-visible', 'is-paused', 'kh-hm-control-ready' );
		if ( live.size === 0 ) {
			if ( ro ) { ro.disconnect(); ro = null; }
			if ( io ) { io.disconnect(); io = null; }
		}
	};

	const isPaused = ( hero ) => hero.classList.contains( 'is-paused' );

	/* The optional visitor pause control (rendered by render.php only when the author enabled it). */
	const wirePause = ( hero, ctrl ) => {
		const btn = hero.querySelector( ':scope > .kh-hm-pause-toggle' );
		if ( ! btn ) return;
		const moves = ( ctrl && ! ctrl.inert ) || hero.classList.contains( 'has-grain' );
		if ( mq.matches || ! moves ) return; // nothing moves: no control to offer
		const ac = new AbortController();
		hero._khHmPause = ac;
		hero.classList.add( 'kh-hm-control-ready' );
		btn.addEventListener( 'click', () => {
			const pause = ! isPaused( hero );
			hero.classList.toggle( 'is-paused', pause );
			btn.setAttribute( 'aria-pressed', pause ? 'true' : 'false' );
			const c = live.get( hero );
			if ( ! c ) return;
			if ( pause ) c.stop(); // the last frame stays on the canvas
			else c.start();
		}, { signal: ac.signal } );
	};

	const init = () => {
		const heroes = document.querySelectorAll( '.kh-hm-hero-container:not(.js-ready)' );
		if ( ! heroes.length ) return;
		const reduced = mq.matches;

		if ( ! ro ) {
			ro = new window.ResizeObserver( ( entries ) => entries.forEach( ( e ) => {
				const c = live.get( e.target );
				if ( ! c ) return;
				const b = e.borderBoxSize && e.borderBoxSize[ 0 ];
				c.sync( b ? { width: b.inlineSize, height: b.blockSize } : undefined );
				// A resized canvas is cleared: redraw the still (reduced motion) or the held frame (paused).
				if ( c.still || ( isPaused( e.target ) && ! c.running ) ) c.renderStatic( 1 );
			} ) );
		}
		if ( ! io ) {
			io = new window.IntersectionObserver( ( entries ) => entries.forEach( ( e ) => {
				const hero = e.target;
				const c = live.get( hero );
				if ( e.isIntersecting ) {
					hero.classList.add( 'is-visible' );
					if ( c ) {
						c.setVisible( true );
						c.sync();
						if ( ! isPaused( hero ) ) c.start();
					}
				} else {
					hero.classList.remove( 'is-visible' );
					if ( c ) c.setVisible( false );
				}
			} ), { rootMargin: '50px 0px' } );
		}

		heroes.forEach( ( hero ) => {
			hero.classList.add( 'js-ready' );
			const canvas = hero.querySelector( '.kh-hm-canvas-engine' );
			const mode = hero.dataset.mode;
			const ctrl = mount( hero, canvas, { win: window, styleCanvas: true, allowWebGL: ! reduced } );

			if ( reduced ) {
				// A still scene, never a loop. WebGL modes stay hidden: the background image shows.
				if ( ctrl.inert ) {
					if ( canvas ) canvas.style.display = 'none';
					live.set( hero, null );
					ctrl.destroy();
					return;
				}
				ctrl.still = true;
				live.set( hero, ctrl );
				ro.observe( hero );
				ctrl.sync();
				ctrl.renderStatic( 1 );
				return;
			}

			live.set( hero, ctrl.inert ? null : ctrl );
			if ( ctrl.inert ) ctrl.destroy();
			else ro.observe( hero );
			if ( mode === 'classic' || ! ctrl.inert ) io.observe( hero );
			wirePause( hero, ctrl.inert ? null : ctrl );
		} );
	};

	/* Reduced motion followed live: start again from scratch under the new preference. */
	const onPreference = () => {
		[ ...document.querySelectorAll( '.kh-hm-hero-container.js-ready' ) ].forEach( ( hero ) => {
			cleanup( hero );
			const canvas = hero.querySelector( '.kh-hm-canvas-engine' );
			if ( canvas ) canvas.style.display = '';
		} );
		init();
	};
	if ( mq.addEventListener ) mq.addEventListener( 'change', onPreference );
	else if ( mq.addListener ) mq.addListener( onPreference );

	let ajaxTimer;
	const watch = () => {
		if ( mo ) return;
		mo = new window.MutationObserver( ( mutations ) => {
			let add = false;
			mutations.forEach( ( m ) => {
				m.removedNodes.forEach( ( node ) => {
					if ( node.nodeType !== 1 ) return;
					if ( node.classList && node.classList.contains( 'kh-hm-hero-container' ) ) cleanup( node );
					else if ( node.querySelectorAll ) node.querySelectorAll( '.kh-hm-hero-container' ).forEach( cleanup );
				} );
				m.addedNodes.forEach( ( node ) => {
					if ( node.nodeType === 1 && ( node.classList?.contains( 'kh-hm-hero-container' ) || node.querySelector?.( '.kh-hm-hero-container' ) ) ) add = true;
				} );
			} );
			if ( add ) {
				clearTimeout( ajaxTimer );
				ajaxTimer = setTimeout( init, 150 );
			}
		} );
		mo.observe( document.body, { childList: true, subtree: true } );
	};

	const start = () => {
		init();
		watch();
	};
	if ( document.readyState === 'loading' ) document.addEventListener( 'DOMContentLoaded', start );
	else start();
} )();
