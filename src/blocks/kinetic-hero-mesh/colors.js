/**
 * Kinetic Hero Mesh - colour helpers (editor only).
 *
 * Theme palette integration (PLAN 1.4.0 §1.5): a colour picked from the palette is stored as
 * its preset variable, var(--wp--preset--color--slug), not the swatch's raw value -- the
 * Kinetic Typography rule, copied here rather than shared so no common component changes.
 * The engine resolves the variable before drawing (engine.js canvasColor); CSS uses it as is.
 *
 * Adaptive theme colours (D-M9b-4): Brand Aurora and Duotone Photo take their colours from the
 * active theme's palette at the moment they are applied. Not blindly the first entries:
 * neutrals, near-black and near-white swatches are skipped, Aurora's three must be clearly
 * different hues, and anything missing comes from fixed fallbacks. The choice depends only on
 * the palette, so it is the same every time for a given theme, which keeps preset matching
 * reliable.
 */

export const PRESET_COLOR = /^var\(--wp--preset--color--([a-z0-9-]+)\)$/;

export const toStoredColor = ( value, palette ) => {
	const swatch = value ? palette.find( ( entry ) => entry.color === value ) : null;

	return swatch && /^[a-z0-9-]+$/.test( swatch.slug || '' ) ? `var(--wp--preset--color--${ swatch.slug })` : value;
};

export const toShownColor = ( value, palette ) => {
	const preset = value ? PRESET_COLOR.exec( value ) : null;
	const swatch = preset ? palette.find( ( entry ) => entry.slug === preset[ 1 ] ) : null;

	return swatch ? swatch.color : value;
};

/** [h 0..360, s 0..1, l 0..1] of a #rgb / #rrggbb colour, or null. */
export const hexToHsl = ( hex ) => {
	const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec( String( hex || '' ).trim() );
	if ( ! m ) return null;
	let h6 = m[ 1 ];
	if ( h6.length === 3 ) h6 = h6.split( '' ).map( ( c ) => c + c ).join( '' );
	const r = parseInt( h6.slice( 0, 2 ), 16 ) / 255;
	const g = parseInt( h6.slice( 2, 4 ), 16 ) / 255;
	const b = parseInt( h6.slice( 4, 6 ), 16 ) / 255;
	const max = Math.max( r, g, b );
	const min = Math.min( r, g, b );
	const l = ( max + min ) / 2;
	const d = max - min;
	if ( ! d ) return [ 0, 0, l ];
	const s = d / ( 1 - Math.abs( 2 * l - 1 ) );
	let h;
	if ( max === r ) h = ( ( g - b ) / d ) % 6;
	else if ( max === g ) h = ( b - r ) / d + 2;
	else h = ( r - g ) / d + 4;
	return [ ( h * 60 + 360 ) % 360, s, l ];
};

const hueGap = ( a, b ) => {
	const d = Math.abs( a - b ) % 360;
	return d > 180 ? 360 - d : d;
};

/** Relative luminance of a #rgb / #rrggbb colour (WCAG), or null. */
export const luminance = ( hex ) => {
	const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec( String( hex || '' ).trim() );
	if ( ! m ) return null;
	let h6 = m[ 1 ];
	if ( h6.length === 3 ) h6 = h6.split( '' ).map( ( c ) => c + c ).join( '' );
	const ch = [ 0, 2, 4 ].map( ( i ) => {
		const v = parseInt( h6.slice( i, i + 2 ), 16 ) / 255;
		return v <= 0.03928 ? v / 12.92 : Math.pow( ( v + 0.055 ) / 1.055, 2.4 );
	} );
	return 0.2126 * ch[ 0 ] + 0.7152 * ch[ 1 ] + 0.0722 * ch[ 2 ];
};

const asVar = ( entry ) => `var(--wp--preset--color--${ entry.slug })`;
const usable = ( palette ) => ( Array.isArray( palette ) ? palette : [] )
	.filter( ( e ) => e && /^[a-z0-9-]+$/.test( e.slug || '' ) )
	.map( ( e ) => ( { entry: e, hsl: hexToHsl( e.color ) } ) )
	.filter( ( x ) => x.hsl );

/* Fixed fallbacks (approved): Aurora's own 1.3.0 hues, sky / violet / pink. */
export const AURORA_FALLBACK = [ '#0ea5e9', '#8b5cf6', '#ec4899' ];
export const DUOTONE_FALLBACK = '#4338ca';

/**
 * Three distinct, luminous theme colours for Aurora (drawn with `screen` on a dark base, so
 * colours that are too dark vanish and near-white ones wash it out).
 *
 * @param {Array} palette Theme palette entries ({ slug, color }).
 * @return {string[]} Three stored colours (preset vars or fallback hex).
 */
export const pickAuroraColors = ( palette ) => {
	const picked = [];
	usable( palette )
		.filter( ( { hsl: [ , s, l ] } ) => s >= 0.35 && l >= 0.3 && l <= 0.78 )
		.forEach( ( x ) => {
			if ( picked.length < 3 && picked.every( ( p ) => hueGap( p.hue, x.hsl[ 0 ] ) >= 45 ) ) {
				picked.push( { value: asVar( x.entry ), hue: x.hsl[ 0 ] } );
			}
		} );
	AURORA_FALLBACK.forEach( ( hex ) => {
		const hue = hexToHsl( hex )[ 0 ];
		if ( picked.length < 3 && picked.every( ( p ) => hueGap( p.hue, hue ) >= 45 ) ) picked.push( { value: hex, hue } );
	} );
	AURORA_FALLBACK.forEach( ( hex ) => {
		if ( picked.length < 3 && ! picked.some( ( p ) => p.value === hex ) ) picked.push( { value: hex, hue: 0 } );
	} );
	return picked.slice( 0, 3 ).map( ( p ) => p.value );
};

/**
 * One theme colour for a multiply tint over a photograph: saturated and mid-dark, so the photo
 * keeps its detail and white text on it stays readable.
 *
 * @param {Array} palette Theme palette entries.
 * @return {string} Stored colour (preset var or the fallback hex).
 */
export const pickDuotoneColor = ( palette ) => {
	const hit = usable( palette ).find( ( { hsl: [ , s, l ] } ) => s >= 0.3 && l >= 0.18 && l <= 0.55 );
	return hit ? asVar( hit.entry ) : DUOTONE_FALLBACK;
};

/*
 * The theme palette the adaptive presets read. edit() sets it on every render, before the
 * preset picker computes bundles and the active preset, so both see the same palette.
 */
let themePalette = [];
export const setThemePalette = ( palette ) => {
	themePalette = Array.isArray( palette ) ? palette : [];
};
export const getThemePalette = () => themePalette;
