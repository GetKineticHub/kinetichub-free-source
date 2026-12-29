/**
 * Kinetic Comparison Table: visitor interactions.
 *
 * Enqueued by render.php only for a table that needs it (no viewScript in block.json). It never
 * re-implements the comparison layer: the server prints data-k (equality class) on every cell and
 * every Cards / Stack feature line, and this script only compares those keys. Nothing here writes
 * to the post or calls the server; every state lives in attributes on the block root, so each
 * visitor action is one DOM write that static CSS resolves:
 *   data-vi   the active variant (prices, notes, savings badges and CTAs switch together: V4)
 *   data-hide the column indexes the selection hides (one root attribute, per-index CSS): Focus One,
 *             and in PRO the Duel / Compare Two pair and the visitor column picker (one engine)
 *   data-spot the spotlighted column (PRO Column Spotlight), data-vs the column with the VS label (PRO Duel)
 * Narrow or wide comes from the container query (--kh-ct-narrow, set per density step in CSS).
 * Without this script the table is complete (D-CT3): every column, the default variant, inline notes.
 *
 * Strings are translated by render.php (data-l10n on the live region).
 */

const MOTION = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const LEAVE_MS = 230; // the Reveal collapse in style.scss: .08 s fade, then .15 s collapse after .07 s
const BACK_MS = 750;
const timers = new WeakMap();
const syncs = new WeakMap();

/**
 * Fill %s / %d / %1$d placeholders in a server-translated string.
 *
 * @param {string} s    Template.
 * @param {...*}   args Values in order.
 * @return {string} The text.
 */
const fmt = ( s, ...args ) => {
	let i = 0;
	return String( s || '' ).replace( /%(\d)?\$?[ds]/g, ( m, p ) =>
		String( args[ p ? +p - 1 : i++ ] )
	);
};

/**
 * Whether an element takes part in the page (not display: none, not visibility: hidden).
 *
 * @param {Element} el Element.
 * @return {boolean} Visible.
 */
const shown = ( el ) =>
	el.getClientRects().length > 0 &&
	window.getComputedStyle( el ).visibility !== 'hidden';

/**
 * A computed colour as [r, g, b, a] (0-255, alpha 0-1), or null when the syntax is not sRGB.
 *
 * @param {string} c Computed colour.
 * @return {number[]|null} Channels.
 */
function rgba( c ) {
	let m = /^rgba?\(([^)]+)\)$/.exec( c );
	if ( m ) {
		const v = m[ 1 ]
			.split( /[\s,/]+/ )
			.filter( Boolean )
			.map( parseFloat );
		return [ v[ 0 ], v[ 1 ], v[ 2 ], v.length > 3 ? v[ 3 ] : 1 ];
	}
	m = /^color\(srgb ([^)]+)\)$/.exec( c );
	if ( m ) {
		const v = m[ 1 ]
			.split( /[\s/]+/ )
			.filter( Boolean )
			.map( parseFloat );
		return [
			v[ 0 ] * 255,
			v[ 1 ] * 255,
			v[ 2 ] * 255,
			v.length > 3 ? v[ 3 ] : 1,
		];
	}
	return null;
}

/**
 * The opaque colour behind an element: the background colours of its ancestors, composited from
 * the first opaque one up to the element (a translucent panel over the page is blended, not
 * skipped). A background image (a gradient) cannot be measured: then a look-provided
 * --kh-ct-sticky colour is used, else null (the label column then scrolls, the no-JS behaviour).
 * A theme's "base" preset is not necessarily the page background (M2 defect #8), so this reads
 * what is painted.
 *
 * @param {Element} start The element whose backdrop is wanted.
 * @return {string|null} An opaque CSS colour.
 */
function surfaceOf( start ) {
	const layers = [];
	for ( let el = start; el; el = el.parentElement ) {
		const cs = window.getComputedStyle( el );
		if ( cs.backgroundImage !== 'none' ) {
			const own = cs.getPropertyValue( '--kh-ct-sticky' ).trim();
			if ( ! own ) {
				return null;
			}
			layers.push( own );
			break;
		}
		const c = cs.backgroundColor;
		const v = rgba( c );
		if ( v && v[ 3 ] === 0 ) {
			continue;
		}
		layers.push( c );
		if ( ! v || v[ 3 ] >= 0.999 ) {
			break; // opaque (or a colour syntax that is not sRGB: used as painted)
		}
	}
	let base = layers.pop();
	if ( base === undefined || ( rgba( base ) && rgba( base )[ 3 ] < 0.999 ) ) {
		// nothing opaque up the tree: the canvas (white, or the dark canvas of a dark colour scheme)
		if ( base !== undefined ) {
			layers.push( base );
		}
		const probe = document.createElement( 'i' );
		probe.style.cssText = 'position:absolute;background:Canvas';
		document.body.appendChild( probe );
		base = window.getComputedStyle( probe ).backgroundColor;
		probe.remove();
	}
	let out = rgba( base );
	if ( ! out ) {
		return layers.length ? null : base;
	}
	while ( layers.length ) {
		const v = rgba( layers.pop() );
		if ( ! v ) {
			return null;
		}
		out = out.map( ( x, i ) =>
			i < 3 ? v[ i ] * v[ 3 ] + x * ( 1 - v[ 3 ] ) : 1
		);
	}
	return `rgb(${ out
		.slice( 0, 3 )
		.map( ( x ) => Math.round( x ) )
		.join( ' ' ) })`;
}

/**
 * Hide or show a feature row / feature line; with motion, a leaving row collapses first and a
 * returning one flashes once (Difference Reveal).
 *
 * @param {Element} el      Row (tr) or feature line (li).
 * @param {boolean} hide    Target state.
 * @param {boolean} animate Visitor action and motion allowed.
 */
function reveal( el, hide, animate ) {
	clearTimeout( timers.get( el ) );
	const leaving = el.classList.contains( 'is-leaving' );
	if ( hide ) {
		if ( el.hidden || ( leaving && animate ) ) {
			return;
		}
		el.classList.remove( 'is-back' );
		if ( ! animate ) {
			el.classList.remove( 'is-leaving' );
			el.hidden = true;
			return;
		}
		el.classList.add( 'is-leaving' );
		timers.set(
			el,
			setTimeout( () => {
				el.classList.remove( 'is-leaving' );
				el.hidden = true;
			}, LEAVE_MS )
		);
		return;
	}
	const back = el.hidden || leaving;
	el.classList.remove( 'is-leaving' );
	el.hidden = false;
	if ( back && animate ) {
		el.classList.add( 'is-back' );
		timers.set(
			el,
			setTimeout( () => el.classList.remove( 'is-back' ), BACK_MS )
		);
	}
}

/**
 * Wire one table. Every instance keeps its own state; nothing is shared but the observers.
 *
 * @param {HTMLElement} root The block root (.kh-ct).
 */
function init( root ) {
	const inner = root.querySelector( '.kh-ct__inner' );
	if ( root.dataset.ready || ! inner ) {
		return;
	}
	root.dataset.ready = '1';
	const n = +inner.dataset.n || 0;
	const all = [ ...Array( n ).keys() ];
	const controls = root.querySelector( '.kh-ct__controls' );
	const live = root.querySelector( '[data-live]' );
	const scroll = root.querySelector( '.kh-ct__scroll' );
	const diffBtn = root.querySelector( '.kh-ct__diff' );
	const focusRadios = [ ...root.querySelectorAll( '.kh-ct__focus input' ) ];
	const mode = ( /\bkh-ct--m-(\w+)/.exec( root.className ) || [] )[ 1 ];
	let l10n = {};
	let labels = [];
	try {
		l10n = JSON.parse( live.dataset.l10n || '{}' );
		labels = JSON.parse( root.dataset.variants || '[]' );
	} catch ( e ) {
		// malformed data: announcements stay empty, every interaction still works
	}
	const native = Object.prototype.hasOwnProperty.call(
		window.HTMLElement.prototype,
		'popover'
	);
	// the last focused control of this table: a breakpoint that hides it may already have moved
	// document focus to the body (focus fixup), so the active element alone cannot tell
	let lastFocus = null;
	root.addEventListener( 'focusin', ( e ) => ( lastFocus = e.target ) );
	root.addEventListener( 'focusout', ( e ) => {
		if ( e.relatedTarget && ! root.contains( e.relatedTarget ) ) {
			lastFocus = null;
		}
	} );

	const say = ( s ) => {
		live.textContent = '';
		window.requestAnimationFrame( () => ( live.textContent = s ) );
	};

	/* ---------- surface measurement: the sticky label column (#8) ---------- */
	const applySurface = ( bg ) => {
		root.classList.toggle( 'has-surface', !! bg );
		if ( bg ) {
			inner.style.setProperty( '--kh-ct-surface', bg );
		}
	};
	const measure = () => applySurface( surfaceOf( scroll || inner ) );
	// read now, write with the first sync: every style read of the first pass happens before any write,
	// so the table is styled and laid out once (C16: a write between reads re-lays the whole table)
	const firstSurface = surfaceOf( scroll || inner );

	/* ---------- feature rows: every copy (table row, Cards / Stack line) with its keys ---------- */
	const rows = new Map();
	root.querySelectorAll( '[data-row]' ).forEach( ( el ) => {
		const id = el.dataset.row;
		const r = rows.get( id ) || { els: [], keys: [] };
		rows.set( id, r );
		r.els.push( el );
		const cells =
			el.tagName === 'TR'
				? [ ...el.querySelectorAll( 'td[data-c]' ) ].map( ( td ) => [
						td,
						td,
				  ] )
				: [ [ el.closest( '[data-c]' ), el ] ];
		cells.forEach( ( [ c, k ] ) => {
			if ( c ) {
				r.keys[ +c.dataset.c ] =
					k.dataset.k === undefined ? null : k.dataset.k;
			}
		} );
	} );

	/* ---------- variants (V4): one attribute write ---------- */
	root.querySelectorAll( '.kh-ct__variants input' ).forEach( ( input ) => {
		// a browser that restores form state (reload, back) may have checked another variant
		if ( input.checked && root.dataset.vi !== input.value ) {
			root.dataset.vi = input.value;
		}
		input.addEventListener( 'change', () => {
			root.dataset.vi = input.value;
			say( fmt( l10n.prices, labels[ +input.value ] || '' ) );
		} );
	} );

	/* ---------- Show Differences Only + Difference Reveal ---------- */
	let diffOn = false;
	let vis = all;
	/**
	 * Whether a feature row has the same known value in every compared column (an unknown never
	 * equals anything).
	 *
	 * @param {Object}   r   Row entry (keys per column index).
	 * @param {number[]} set Compared column indexes.
	 * @return {boolean} Identical.
	 */
	const same = ( r, set ) =>
		set.length > 1 &&
		set.every(
			( i ) =>
				r.keys[ i ] !== null &&
				r.keys[ i ] !== undefined &&
				r.keys[ i ] === r.keys[ set[ 0 ] ]
		);
	/**
	 * Apply the differences filter over the columns being compared: the visible ones, or every
	 * column when only one is visible (Focus One shows where that plan differs from the others).
	 * An unknown value never equals anything, so a row with one is never hidden.
	 *
	 * @param {boolean} animate Visitor action.
	 * @return {number} Feature rows shown.
	 */
	const differences = ( animate ) => {
		const set = vis.length > 1 ? vis : all;
		let count = 0;
		rows.forEach( ( r ) => {
			const hide = diffOn && same( r, set );
			r.els.forEach( ( el ) =>
				reveal( el, hide, animate && ! MOTION.matches )
			);
			count += hide ? 0 : 1;
		} );
		root.querySelectorAll( 'tbody' ).forEach( ( tb ) => {
			const g = tb.querySelector( '.kh-ct__g' );
			const own = [ ...tb.querySelectorAll( 'tr[data-row]' ) ];
			if ( g && own.length ) {
				g.hidden = own.every(
					( tr ) => tr.hidden || tr.classList.contains( 'is-leaving' )
				);
			}
		} );
		return count;
	};
	if ( diffBtn ) {
		diffBtn.addEventListener( 'click', () => {
			diffOn = ! diffOn;
			diffBtn.setAttribute( 'aria-pressed', String( diffOn ) );
			const count = differences( true );
			say( diffOn ? fmt( l10n.count, count, rows.size ) : l10n.all );
		} );
	}

	/* ---------- PRO: the pair, the column picker and Leader Marks (one selection engine) ---------- */
	let pick = () => null; // the PRO selection at this width, or null
	let after = () => {}; // what follows a new selection: Leader Marks, the VS label
	let rescue = []; // focus targets when a breakpoint hides the focused control
	

	/* ---------- the visible-columns sync: Focus One, the PRO selection, group spans, controls, focus ---------- */
	let last = '';
	const sync = ( force ) => {
		const narrow =
			window
				.getComputedStyle( inner )
				.getPropertyValue( '--kh-ct-narrow' )
				.trim() === '1';
		let sel = null;
		if ( narrow && mode === 'focus' && focusRadios.length ) {
			const on =
				focusRadios.find( ( r ) => r.checked ) || focusRadios[ 0 ];
			sel = [ +on.value ];
		} else {
			sel = pick( narrow );
		}
		const key = ( sel ? sel.join( ' ' ) : '*' ) + ( narrow ? 'n' : 'w' );
		if ( key === last && ! force ) {
			return; // a resize that changes nothing does no work
		}
		last = key;
		const controlsShown =
			controls &&
			[ ...controls.children ].some(
				( el ) => window.getComputedStyle( el ).display !== 'none'
			);
		const doc = root.ownerDocument.activeElement;
		const active =
			lastFocus &&
			( doc === lastFocus || ! doc || doc === root.ownerDocument.body )
				? lastFocus
				: null;
		root.classList.toggle( 'is-narrow', narrow );
		vis = sel || all;
		const hide = all.filter( ( i ) => ! vis.includes( i ) ).join( ' ' );
		if ( root.dataset.hide !== hide ) {
			root.dataset.hide = hide;
		}
		root.querySelectorAll( 'th[scope=rowgroup]' ).forEach( ( th ) => {
			if ( th.colSpan !== vis.length + 1 ) {
				th.colSpan = vis.length + 1;
			}
		} );
		differences( false );
		after( vis.length > 1 ? vis : all ); // one shown column compares with all (D-M10c-1)
		if ( controls && controls.hidden === controlsShown ) {
			controls.hidden = ! controlsShown;
		}
		// a note left open on a hidden column or row would float alone: close it
		root.querySelectorAll( '.kh-ct__note' ).forEach( ( note ) => {
			const btn = root.querySelector(
				`[aria-controls="${ window.CSS.escape( note.id ) }"]`
			);
			if (
				native &&
				btn &&
				note.matches( ':popover-open' ) &&
				! shown( btn )
			) {
				note.hidePopover();
			}
		} );
		// crossing a breakpoint must not strand keyboard focus inside hidden content
		if ( active && ! shown( active ) ) {
			const to = [
				focusRadios.find( ( r ) => r.checked ),
				...rescue,
				scroll,
				diffBtn,
			].find( ( el ) => el && shown( el ) );
			if ( to ) {
				to.focus( { preventScroll: true } );
			}
		}
	};
	focusRadios.forEach( ( r ) =>
		r.addEventListener( 'change', () => {
			sync( true );
			say( fmt( l10n.shown, r.parentElement.textContent.trim() ) );
		} )
	);
	syncs.set( root, sync );
	sync( true );
	root.classList.add( 'is-js' );
	applySurface( firstSurface );
	// where the stylesheet could not lay out the scripted state in advance (no scripting media feature),
	// .is-js may have just shown a control: the observer's first callback syncs again on a clean layout
	last = '';
	if ( typeof window.ResizeObserver !== 'function' ) {
		sync( true );
	}

	/* ---------- feature notes (V6): native popover, else a disclosure ---------- */
	root.querySelectorAll( '.kh-ct__note-btn' ).forEach( ( btn ) => {
		const note = root.querySelector(
			'#' + window.CSS.escape( btn.getAttribute( 'aria-controls' ) )
		);
		if ( ! note ) {
			return;
		}
		if ( ! native ) {
			root.classList.add( 'no-popover' );
			btn.removeAttribute( 'popovertarget' );
			note.removeAttribute( 'popover' );
			note.hidden = true;
			const set = ( open ) => {
				note.hidden = ! open;
				btn.setAttribute( 'aria-expanded', String( open ) );
			};
			btn.addEventListener( 'click', () => set( note.hidden ) );
			btn.addEventListener( 'keydown', ( e ) => {
				if ( e.key === 'Escape' && ! note.hidden ) {
					set( false );
				}
			} );
			return;
		}
		// below the button, clamped to the viewport; above it when there is no room below
		const place = () => {
			const r = btn.getBoundingClientRect();
			const w = note.offsetWidth;
			const h = note.offsetHeight;
			const x = Math.max(
				8,
				Math.min(
					r.left + r.width / 2 - w / 2,
					document.documentElement.clientWidth - w - 8
				)
			);
			const below = r.bottom + 6;
			const y =
				below + h > window.innerHeight - 8 && r.top - 6 - h >= 8
					? r.top - 6 - h
					: below;
			Object.assign( note.style, {
				inset: 'auto',
				margin: '0',
				left: x + 'px',
				top: y + 'px',
			} );
		};
		let raf = 0;
		const follow = () => {
			window.cancelAnimationFrame( raf );
			raf = window.requestAnimationFrame( place );
		};
		note.addEventListener( 'toggle', ( e ) => {
			const open = e.newState === 'open';
			btn.setAttribute( 'aria-expanded', String( open ) );
			// the note follows its button while open (#5: closing on scroll lost it on touch and on focus scroll)
			const on = open ? 'addEventListener' : 'removeEventListener';
			window[ on ]( 'scroll', follow, { passive: true, capture: true } );
			window[ on ]( 'resize', follow, { passive: true } );
			if ( open ) {
				place();
			}
		} );
	} );

	

	// a theme that switches its colour scheme repaints the page: measure the surface again
	window
		.matchMedia( '(prefers-color-scheme: dark)' )
		.addEventListener( 'change', measure );
}

const ro =
	typeof window.ResizeObserver === 'function'
		? new window.ResizeObserver( ( entries ) =>
				entries.forEach( ( e ) => {
					const s = syncs.get( e.target );
					if ( s ) {
						s( false );
					}
				} )
		  )
		: null;

const boot = () =>
	document.querySelectorAll( '.kh-ct' ).forEach( ( root ) => {
		init( root );
		if ( ro && syncs.has( root ) ) {
			ro.observe( root );
		}
	} );

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', boot );
} else {
	boot();
}
