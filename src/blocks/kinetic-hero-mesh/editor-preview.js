/**
 * Kinetic Hero Mesh - live editor preview (1.4.0 M9b; G-HM D-HM1-D-HM3).
 *
 * Plexus (FREE), Gradient and Aurora (PRO) draw live in the editor with the same engine as the
 * frontend (engine.js), reading the same data-* attributes from the block wrapper. Liquid and
 * Refractive keep the 1.3.0 image and notice: no WebGL context is ever created in the editor.
 *
 * Editor-only limits (D-HM2; never applied to the frontend):
 *  - only the selected hero (or the one holding the selection) animates, and for 6 s after it
 *    is deselected or edited; one loop at a time; every other hero holds a still frame;
 *  - device pixel ratio 1; at most 60 Plexus nodes (40 in the mobile preview, as on phones);
 *  - paused while scrolled out of the editor canvas;
 *  - reduced motion: one still frame, never a loop;
 *  - never blank: a frame is drawn at mount and after every resize or change while held.
 */
import { useEffect, useRef } from '@wordpress/element';
import { mount } from './engine';

const SETTLE_MS = 6000;
const LIMITS = { dprCap: 1, densityCap: 60, allowWebGL: false };
const instances = new Map(); // clientId -> state
let order = 0;
let settleTimer = null;

/* Who may animate: the most recently active hero that wants to, and only one. */
const arbitrate = () => {
	const now = Date.now();
	const wanting = [ ...instances.values() ]
		.filter( ( s ) => s.ctrl && ! s.ctrl.inert && ! s.reduced && s.visible && ( s.active || now < s.until ) )
		.sort( ( a, b ) => b.stamp - a.stamp );
	const allowed = wanting[ 0 ];
	instances.forEach( ( s ) => {
		if ( ! s.ctrl || s.ctrl.inert ) return;
		if ( s === allowed ) s.ctrl.start();
		else if ( s.ctrl.running ) s.ctrl.stop(); // the last frame stays on the canvas
	} );
};
const schedule = () => {
	clearTimeout( settleTimer );
	arbitrate();
	const next = Math.min( ...[ ...instances.values() ].map( ( s ) => ( s.until > Date.now() ? s.until : Infinity ) ) );
	if ( next !== Infinity ) settleTimer = setTimeout( schedule, next - Date.now() + 20 );
};

const teardown = ( s ) => {
	if ( s.io ) { s.io.disconnect(); s.io = null; }
	if ( s.ro ) { s.ro.disconnect(); s.ro = null; }
	if ( s.ctrl ) { s.ctrl.destroy(); s.ctrl = null; }
};

const start = ( s ) => {
	teardown( s );
	const wrapper = s.wrapperRef.current;
	const canvas = s.canvasRef.current;
	if ( ! wrapper || ! canvas ) return;
	const win = canvas.ownerDocument.defaultView;
	s.ctrl = mount( wrapper, canvas, { win, sizeEl: canvas.parentElement, ...LIMITS } );
	if ( s.ctrl.inert ) return;
	s.reduced = win.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
	if ( s.reduced ) s.ctrl.still = true;
	s.mobile = win.innerWidth <= 768; // the engine reads the mobile caps once, at mount
	s.ro = new win.ResizeObserver( ( entries ) => {
		if ( ! s.ctrl ) return;
		if ( ( win.innerWidth <= 768 ) !== s.mobile ) {
			// The device preview crossed the phone breakpoint: remount with the caps a visitor gets.
			start( s );
			schedule();
			return;
		}
		const b = entries[ 0 ] && entries[ 0 ].borderBoxSize && entries[ 0 ].borderBoxSize[ 0 ];
		s.ctrl.sync( b ? { width: b.inlineSize, height: b.blockSize } : undefined ); // untransformed (H-6)
		if ( ! s.ctrl.running ) s.ctrl.renderStatic( 1 ); // a resized canvas is cleared
	} );
	s.io = new win.IntersectionObserver( ( entries ) => {
		entries.forEach( ( e ) => {
			s.visible = e.isIntersecting;
			if ( s.ctrl ) s.ctrl.setVisible( e.isIntersecting );
		} );
		schedule();
	}, { rootMargin: '50px 0px' } );
	s.ro.observe( canvas.parentElement );
	s.io.observe( wrapper );
	s.ctrl.sync();
	s.ctrl.renderStatic( 1 );
};

/**
 * Drive the live preview of one hero from its edit().
 *
 * @param {Object} props
 * @param {string} props.clientId   Block client id.
 * @param {Object} props.wrapperRef Ref of the block wrapper (carries data-*).
 * @param {Object} props.canvasRef  Ref of the preview canvas (null when the mode has none).
 * @param {string} props.mountKey   Changes when the engine must be rebuilt (mode, image, canvas).
 * @param {string} props.engineSig  Changes when a live engine setting changes.
 * @param {boolean} props.active    The hero or one of its inner blocks is selected.
 */
export function useHeroMeshPreview( { clientId, wrapperRef, canvasRef, mountKey, engineSig, active } ) {
	const first = useRef( true );
	const wasActive = useRef( false );

	// Mount and unmount (and rebuild when the mode, image or canvas element changes).
	useEffect( () => {
		const s = { clientId, wrapperRef, canvasRef, ctrl: null, visible: false, active: false, until: 0, stamp: ++order };
		instances.set( clientId, s );
		start( s );
		schedule();
		return () => {
			teardown( s );
			instances.delete( clientId );
			schedule();
		};
	}, [ clientId, mountKey ] ); // eslint-disable-line react-hooks/exhaustive-deps

	// Live setting changes: the wrapper's data-* are already committed; the engine re-reads them.
	useEffect( () => {
		if ( first.current ) {
			first.current = false;
			return;
		}
		const s = instances.get( clientId );
		if ( ! s || ! s.ctrl ) return;
		s.ctrl.update();
		if ( ! s.ctrl.running ) s.ctrl.renderStatic( 1 );
		s.until = Date.now() + SETTLE_MS;
		s.stamp = ++order;
		schedule();
	}, [ engineSig ] ); // eslint-disable-line react-hooks/exhaustive-deps

	// Selection: animate while selected, then settle.
	useEffect( () => {
		const s = instances.get( clientId );
		if ( ! s ) return;
		s.active = active;
		if ( active ) s.stamp = ++order;
		else if ( wasActive.current ) s.until = Date.now() + SETTLE_MS;
		wasActive.current = active;
		schedule();
	}, [ active, clientId ] );
}
