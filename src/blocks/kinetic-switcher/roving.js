/**
 * Roving-focus helper for tab-like controls.
 *
 * Shares only keyboard mechanics: roving tabindex, arrows that respect
 * orientation and RTL, Home/End, automatic or manual activation. No roles,
 * state or transitions. Bundled into the view script (no global script).
 *
 * Kept local to the Kinetic Switcher, its first consumer; it moves to a shared
 * module when a second block (Comparison Table) adopts it.
 *
 * @param {HTMLElement}   list                   Element that receives keydown (the tablist).
 * @param {HTMLElement[]} items                  The controls, in DOM order.
 * @param {Object}        o                      Options.
 * @param {Function}      o.onSelect             ( index, event ) => void, on arrow/Home/End in automatic mode.
 * @param {Function}      [o.rtl]                () => boolean, read at key time.
 * @param {string}        [o.orientation='both'] 'horizontal' | 'vertical' | 'both'.
 * @param {boolean}       [o.manual=false]       Arrows move focus only; Enter/Space select.
 * @return {Function} setCurrent( index ): updates tabindex after any selection change.
 */
export function khRoving( list, items, o ) {
	const setCurrent = ( index ) =>
		items.forEach( ( el, i ) => {
			el.tabIndex = i === index ? 0 : -1;
		} );

	list.addEventListener( 'keydown', ( e ) => {
		if ( e.altKey || e.ctrlKey || e.metaKey ) {
			return;
		}
		const i = items.indexOf( e.target );
		if ( i < 0 ) {
			return;
		}
		const n = items.length;
		const ori = o.orientation || 'both';
		const back = o.rtl && o.rtl() ? 1 : -1;
		const step = {
			ArrowRight: ori !== 'vertical' ? -back : 0,
			ArrowLeft: ori !== 'vertical' ? back : 0,
			ArrowDown: ori !== 'horizontal' ? 1 : 0,
			ArrowUp: ori !== 'horizontal' ? -1 : 0,
		}[ e.key ];
		let t = -1;
		if ( e.key === 'Home' ) {
			t = 0;
		} else if ( e.key === 'End' ) {
			t = n - 1;
		} else if ( step ) {
			t = ( i + step + n ) % n;
		}
		if ( t < 0 ) {
			return;
		}
		e.preventDefault();
		if ( o.manual ) {
			setCurrent( t );
			items[ t ].focus();
		} else {
			o.onSelect( t, e );
		}
	} );

	return setCurrent;
}
