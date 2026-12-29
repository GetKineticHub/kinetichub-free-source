/**
 * Kinetic Switcher - editor model.
 *
 * The values this build renders, and what a stored value it does not render
 * falls back to. Mirrors kinetichub_sw_allowed() / kinetichub_sw_fallbacks() /
 * kinetichub_sw_panel_cap() in includes/kinetichub-switcher.php; change both
 * together.
 *
 * Edition separation is build-time only: the paid build extends the lists
 * in PRO-only regions, which FREE packaging removes. Nothing here
 * reads a runtime edition flag, and nothing ever rewrites a stored value: a
 * value this build does not render is shown through its fallback and saved
 * back unchanged.
 */

export const PANEL_BLOCK = 'kinetichub/switcher-panel';
export const SWITCHER_BLOCK = 'kinetichub/switcher';

/*
 * The cap enforced through the switcher's dynamic allowedBlocks. At the cap the
 * list holds this sentinel instead of being empty: older useNestedSettingsUpdate
 * memoises with the array itself as the effect deps, and React compares deps
 * only up to the shorter length, so ['panel'] -> [] is never seen as a change.
 */
export const CAP_SENTINEL = 'kinetichub/switcher-cap-reached';

// eslint-disable-next-line prefer-const -- the paid build reassigns it below.
export let PANEL_CAP = 4;


/** Values this build renders, per attribute. The first entry is the default. */
export const ALLOWED = {
	selectorStyle: [ 'tabs', 'segmented', 'cards' ],
	selectorPosition: [ 'top', 'bottom', 'left', 'right' ],
	selectorAlign: [ 'start', 'center', 'stretch' ],
	activation: [ 'click', 'hover' ],
	transition: [ 'fade', 'instant' ],
	indicator: [ 'standard' ],
	heightMode: [ 'auto', 'tallest' ],
	captionPlacement: [ 'below', 'overlay', 'none' ],
	mediaRatio: [ '16/9', '16/10', '3/2', '4/3', '1/1', '4/5', '21/9' ],
	mediaFit: [ 'cover', 'contain' ],
	radius: [ 'soft', 'none', 'square', 'round' ],
	panelSurface: [ 'none', 'card', 'outline', 'elevated' ],
	mobileLayout: [ 'scroll', 'wrap' ],
	mobilePosition: [ 'top', 'bottom' ],
};


/*
 * Stored values of the complete FREE/PRO matrix (PLAN §B.4/§C) that this build
 * does not render, and the value it renders instead.
 */
export const FALLBACKS = {
	selectorStyle: {
		thumbs: 'cards',
		glass: 'segmented',
		editorial: 'tabs',
		overlay: 'tabs',
	},
	activation: { preview: 'click' },
	transition: { slide: 'fade', blur: 'fade', scale: 'fade' },
	indicator: { glide: 'standard' },
	panelSurface: { glow: 'elevated' },
};


/**
 * The value this build renders for an attribute.
 *
 * @param {Object} a   Block attributes.
 * @param {string} key Attribute name.
 * @return {string} The stored value if rendered here, else its fallback, else the default.
 */
export const effective = ( a, key ) => {
	const v = a[ key ];
	const list = ALLOWED[ key ];
	
	if ( ! list || list.includes( v ) ) {
		return v;
	}
	const fb = FALLBACKS[ key ] && FALLBACKS[ key ][ v ];
	return fb && list.includes( fb ) ? fb : list[ 0 ];
};

/**
 * True when the stored value is not rendered by this build (shown through a fallback).
 *
 * @param {Object} a   Block attributes.
 * @param {string} key Attribute name.
 * @return {boolean} Whether a fallback is shown.
 */
export const isFallback = ( a, key ) => effective( a, key ) !== a[ key ];

/**
 * Hover-driven switches carry no "recent input" flag, so a height change they
 * cause counts as layout shift: hover activation keeps the tallest panel's
 * height. Media Mode is always stacked.
 *
 * @param {Object} a Block attributes.
 * @return {'auto'|'tallest'} The height policy actually used.
 */
export const effectiveHeight = ( a ) => {
	if ( a.mode !== 'content' || effective( a, 'activation' ) !== 'click' ) {
		return 'tallest';
	}
	return effective( a, 'heightMode' );
};

/**
 * The stage surface actually drawn. Card is a Content Mode surface (one box per
 * panel) and has never drawn anything in Media Mode: a stored Media Mode Card
 * keeps rendering as before (nothing) and comes back in Content Mode.
 *
 * @param {Object} a Block attributes.
 * @return {string} 'none', 'card', 'outline', 'elevated' (or 'glow' where built).
 */
export const surfaceOf = ( a ) => {
	const s = effective( a, 'panelSurface' );
	return a.mode !== 'content' && s === 'card' ? 'none' : s;
};

const RADIUS = { none: '0px', square: '4px', soft: '14px', round: '24px' };
export const radiusValue = ( a ) => RADIUS[ effective( a, 'radius' ) ];
export const ratioValue = ( a ) =>
	effective( a, 'mediaRatio' ).replace( '/', ' / ' );

/**
 * A new, short, random panel id. Unique within its switcher is what matters:
 * the rendered DOM ids are prefixed per instance on the server.
 *
 * @param {Set<string>} [taken] Ids already in use.
 * @return {string} The id.
 */
export const newPanelId = ( taken = new Set() ) => {
	let id;
	do {
		id = 'p' + Math.random().toString( 36 ).slice( 2, 8 );
	} while ( taken.has( id ) );
	return id;
};

/**
 * Accent colours the server accepts: 3/6-digit hex or a theme palette custom property.
 *
 * @param {string} c Colour value.
 * @return {boolean} Whether render.php will print it.
 */
export const isSafeColor = ( c ) =>
	/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test( c ) ||
	/^var\(--wp--preset--color--[a-z0-9-]+\)$/i.test( c );
