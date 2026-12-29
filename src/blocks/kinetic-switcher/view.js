/**
 * Kinetic Switcher - frontend runtime.
 *
 * Event-driven only: no animation loop, no global state, one instance per
 * .kh-sw root. The server already paints the default panel, so the page is
 * complete before this runs; this script only adds interaction.
 *
 * - WAI-ARIA APG Tabs with automatic activation and a roving tabindex.
 * - Activation: click (always; also touch, pen and keyboard) or hover. Hover
 *   acts only for a resting mouse on a fine-pointer device, and never takes a
 *   panel away from a visitor who is using it (focus inside, playing media, a
 *   text selection).
 * - Leaving panels: media paused, focus rescued to the selected tab.
 * - Height: "tallest" (panels stacked in one cell, no layout shift) or "auto"
 *   (the stage eases to the new panel's height; hidden="until-found" keeps
 *   hidden text findable where supported).
 * - Fires a bubbling kh-switcher:change event; with data-notify="resize" it also
 *   dispatches a window resize so embedded widgets re-measure.
 * - If start-up throws, the block falls back to every panel stacked
 *   (.kh-sw--static), exactly as without JavaScript.
 */
import { khRoving } from './roving';

( function () {
	'use strict';

	const mq = ( q ) =>
		window.matchMedia ? window.matchMedia( q ) : { matches: false };
	const fine = mq( '(hover: hover) and (pointer: fine)' );
	const reduced = mq( '(prefers-reduced-motion: reduce)' );
	const INTENT = 110; // ms the pointer must rest on a tab before hover acts.
	
	const untilFound = 'onbeforematch' in document.documentElement;
	const started = new WeakSet();

	const init = ( root ) => {
		const rail = root.querySelector( '.kh-sw__rail' );
		const stage = root.querySelector( '.kh-sw__stage' );
		if ( ! rail || ! stage ) {
			return;
		}
		const tabs = Array.from( rail.querySelectorAll( '[role="tab"]' ) );
		const panels = tabs.map( ( t ) =>
			document.getElementById( t.getAttribute( 'aria-controls' ) )
		);
		if ( ! tabs.length || panels.some( ( p ) => ! p ) ) {
			throw new Error( 'kh-switcher: tab without panel' );
		}
		const hover = root.dataset.activation === 'hover';
		const auto = root.classList.contains( 'kh-sw--h-auto' );
		const findable = auto && untilFound;
		const rtl = () => window.getComputedStyle( root ).direction === 'rtl';
		const dur = () =>
			reduced.matches
				? 0
				: parseFloat(
						window
							.getComputedStyle( root )
							.getPropertyValue( '--sw-dur' )
				  ) || 0;
		let shown = Math.max(
			0,
			tabs.findIndex(
				( t ) => t.getAttribute( 'aria-selected' ) === 'true'
			)
		);
		// The position counter (decorative, aria-hidden) follows the panel on screen.
		const posAt = stage.querySelector(
			':scope > .kh-sw__pos > .kh-sw__pos-at'
		);
		// Only a frame that finished loading its current address holds a player
		// that can take a command. Loads after start-up are seen here; a frame
		// that loaded earlier left a resource timing entry (WebKit drops the
		// #fragment from its name). Probing a cross-origin frame instead, e.g.
		// reading contentDocument, logs an error in Safari.
		const loaded = new WeakMap();
		root.addEventListener(
			'load',
			( e ) =>
				e.target.tagName === 'IFRAME' &&
				loaded.set( e.target, e.target.src ),
			true
		);
		const ready = ( f ) =>
			loaded.has( f )
				? loaded.get( f ) === f.src
				: performance.getEntriesByName( f.src ).length +
						performance.getEntriesByName( f.src.split( '#' )[ 0 ] )
							.length >
				  0;
		let timer = 0;
		let leaveTimer = 0;
		let sizeTimer = 0;

		const hide = ( p, off ) => {
			let state = false;
			if ( off ) {
				state = findable ? 'until-found' : true;
			}
			p.hidden = state;
			// Inert text is unfindable too: until-found panels rely on content-visibility.
			p.inert = off && ! findable;
		};
		const media = ( p ) => p.querySelectorAll( 'video,audio' );
		/*
		 * Pause YouTube and Vimeo players in a panel being hidden, by the players'
		 * own postMessage commands (render.php enables the YouTube API). Exact
		 * https hosts and embed paths only, and the target origin is always the
		 * player's own: never '*'. A frame that has not finished loading its
		 * current address (lazy, or still navigating) has no player to pause.
		 * Nothing resumes when the panel comes back.
		 */
		const embeds = ( p ) =>
			p.querySelectorAll( 'iframe' ).forEach( ( f ) => {
				let u;
				try {
					u = new URL( f.src );
				} catch ( err ) {
					return;
				}
				const yt = /^(www\.)?youtube(-nocookie)?\.com$/.test(
					u.hostname
				);
				if (
					u.protocol !== 'https:' ||
					! ready( f ) ||
					! ( yt
						? u.pathname.indexOf( '/embed/' ) === 0
						: u.hostname === 'player.vimeo.com' &&
						  u.pathname.indexOf( '/video/' ) === 0 )
				) {
					return;
				}
				f.contentWindow.postMessage(
					yt
						? '{"event":"command","func":"pauseVideo","args":""}'
						: '{"method":"pause"}',
					u.origin
				);
			} );
		// The visitor is using the shown panel: hover must not take it away.
		const busy = () => {
			const p = panels[ shown ];
			const a = p.ownerDocument.activeElement;
			if ( a && a !== p && p.contains( a ) ) {
				return true;
			}
			if ( Array.from( media( p ) ).some( ( m ) => ! m.paused ) ) {
				return true;
			}
			const s = p.ownerDocument.defaultView.getSelection();
			return !! ( s && ! s.isCollapsed && p.contains( s.anchorNode ) );
		};
		// Fetch a panel's lazy images on intent, before the click lands.
		const warm = ( i ) =>
			panels[ i ]
				.querySelectorAll( 'img[loading="lazy"]' )
				.forEach( ( img ) => {
					img.loading = 'eager';
				} );

		let setCurrent = () => {};
		
		const show = ( i, focus ) => {
			clearTimeout( timer );
			
			if ( i === shown ) {
				if ( focus ) {
					tabs[ i ].focus();
				}
				return;
			}
			const prev = shown;
			
			const h0 = auto && dur() ? stage.offsetHeight : 0;
			shown = i;
			if ( posAt ) {
				posAt.textContent = ( i < 9 ? '0' : '' ) + ( i + 1 );
			}
			tabs.forEach( ( t, k ) =>
				t.setAttribute( 'aria-selected', k === i ? 'true' : 'false' )
			);
			setCurrent( i );
			media( panels[ prev ] ).forEach( ( m ) => m.pause() );
			embeds( panels[ prev ] );
			const rescue = panels[ prev ].contains(
				panels[ prev ].ownerDocument.activeElement
			);
			panels.forEach( ( p, k ) => {
				p.classList.toggle( 'is-active', k === i );
				p.classList.toggle( 'is-leaving', k === prev );
				hide( p, k !== i );
			} );
			clearTimeout( leaveTimer );
			leaveTimer = setTimeout(
				() => panels[ prev ].classList.remove( 'is-leaving' ),
				dur()
			);
			if ( h0 ) {
				const h1 = stage.offsetHeight;
				if ( h1 !== h0 ) {
					stage.style.height = h0 + 'px';
					stage.classList.add( 'is-sizing' );
					// eslint-disable-next-line no-unused-expressions
					stage.offsetHeight; // Commit the start height before easing.
					stage.style.height = h1 + 'px';
					clearTimeout( sizeTimer );
					sizeTimer = setTimeout( () => {
						stage.style.height = '';
						stage.classList.remove( 'is-sizing' );
					}, dur() + 40 );
				}
			}
			
			if ( focus || rescue ) {
				tabs[ i ].focus();
			}
			if ( root.dataset.notify === 'resize' ) {
				window.dispatchEvent( new Event( 'resize' ) );
			}
			root.dispatchEvent(
				new CustomEvent( 'kh-switcher:change', {
					bubbles: true,
					detail: { index: i, panel: panels[ i ] },
				} )
			);
		};

		setCurrent = khRoving( rail, tabs, {
			rtl,
			onSelect: ( i ) => show( i, true ),
		} );
		tabs.forEach( ( t, i ) => {
			t.addEventListener( 'click', () => show( i ) );
			t.addEventListener( 'focus', () => warm( i ) );
		} );
		panels.forEach( ( p, i ) =>
			p.addEventListener( 'beforematch', () => show( i ) )
		);
		const tabAt = ( e ) =>
			tabs.indexOf(
				e.target.closest && e.target.closest( '[role="tab"]' )
			);
		rail.addEventListener( 'pointerover', ( e ) => {
			const i = tabAt( e );
			if ( i < 0 ) {
				return;
			}
			warm( i );
			if ( ! hover || e.pointerType !== 'mouse' || ! fine.matches ) {
				return;
			}
			clearTimeout( timer );
			if ( i !== shown ) {
				timer = setTimeout( () => {
					if ( ! busy() ) {
						show( i );
					}
				}, INTENT );
			}
		} );
		if ( hover ) {
			rail.addEventListener( 'pointerout', ( e ) => {
				const t =
					e.target.closest && e.target.closest( '[role="tab"]' );
				if ( t && ! t.contains( e.relatedTarget ) ) {
					clearTimeout( timer );
				}
			} );
		}

		

		// Normalise the server state (it already paints the default panel).
		setCurrent( shown );
		panels.forEach( ( p, k ) => {
			p.classList.toggle( 'is-active', k === shown );
			hide( p, k !== shown );
		} );
		// A default panel past the visible part of a scrolling selector row: scroll
		// the row (never the page, never focus) to centre its tab. Only when the
		// selected tab is not the first one, which always shows. Measured at start-up
		// and once more when web fonts are ready (a font swap moves the tabs), unless
		// the row was scrolled in between. No timer, nothing recurring.
		if ( shown && rail.scrollWidth > rail.clientWidth ) {
			const reveal = () => {
				const r = rail.getBoundingClientRect();
				const t = tabs[ shown ].getBoundingClientRect();
				if ( t.left < r.left || t.right > r.right ) {
					rail.scrollLeft +=
						t.left + t.width / 2 - r.left - r.width / 2;
				}
				return rail.scrollLeft;
			};
			const at0 = reveal();
			if ( document.fonts ) {
				document.fonts.ready.then(
					() => rail.scrollLeft === at0 && reveal()
				);
			}
		}
		
		window.requestAnimationFrame( () =>
			window.requestAnimationFrame( () =>
				root.classList.add( 'is-ready' )
			)
		);
	};

	const boot = () =>
		document.querySelectorAll( '.kh-sw' ).forEach( ( root ) => {
			if ( started.has( root ) ) {
				return;
			}
			started.add( root );
			try {
				init( root );
			} catch ( err ) {
				root.classList.add( 'kh-sw--static' );
			}
		} );

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', boot );
	} else {
		boot();
	}
} )();
