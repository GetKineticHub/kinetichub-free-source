/**
 * Kinetic Switcher - root classes for the editor canvas and the preset tile art.
 *
 * Mirrors the classes render.php puts on the frontend root, from the values
 * this build renders (model.js), so the canvas, every preset tile and the page
 * are styled by the same rules. Height, transition and activation classes are
 * left to the caller: the canvas always fits the panel being edited, and tile
 * art is still.
 */
import {
	effective,
	surfaceOf,
	
} from './model';

/**
 * @param {Object} a Block attributes.
 * @return {string[]} Root classes.
 */
export const rootClasses = ( a ) => {
	const mode = a.mode === 'content' ? 'content' : 'media';
	const sel = effective( a, 'selectorStyle' );
	const cls = [
		'kh-sw',
		'kh-sw--' + mode,
		'kh-sw--sel-' + sel,
		'kh-sw--pos-' + effective( a, 'selectorPosition' ),
		'kh-sw--align-' + effective( a, 'selectorAlign' ),
	];
	if ( mode === 'media' ) {
		cls.push( 'kh-sw--cap-' + effective( a, 'captionPlacement' ) );
	}
	if ( ! a.showDescriptions ) {
		cls.push( 'kh-sw--no-desc' );
	}
	if ( ! a.mobileDescriptions ) {
		cls.push( 'kh-sw--m-nodesc' );
	}
	if ( effective( a, 'mobileLayout' ) === 'wrap' ) {
		cls.push( 'kh-sw--m-wrap' );
	}
	if ( effective( a, 'mobilePosition' ) === 'bottom' ) {
		cls.push( 'kh-sw--m-bottom' );
	}
	const surface = surfaceOf( a );
	if ( surface === 'card' ) {
		cls.push( 'kh-sw--panel-card' );
	} else if ( surface !== 'none' ) {
		cls.push( 'kh-sw--surface-' + surface );
	}
	
	return cls;
};


