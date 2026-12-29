/**
 * Kinetic Comparison Table - editor helpers shared by the canvas and the Inspector.
 *
 * Edition context, the edition fallbacks render.php applies, the Style override
 * mirror (same validation and classes as render.php, so the canvas shows what the
 * site shows) and the translated reason texts of the comparison layer. Editor only.
 */
import { __, sprintf } from '@wordpress/i18n';

/*
 * Edition caps. FREE shows 4 columns and 2 price variants, PRO 8 and 5. Data past
 * the cap is kept and never written by FREE (V7): every write goes through
 * layer/ct-ops.js with this context.
 */
let caps = { colCap: 4, variantCap: 2, pro: false };

export const EDITION = caps;

/**
 * The context every structural operation takes.
 *
 * @return {Object} `{ colCap, variantCap, rng }`.
 */
export const opsContext = () => ( {
	colCap: EDITION.colCap,
	variantCap: EDITION.variantCap,
	rng: Math.random,
} );

const PRESENTATIONS = [ 'table', 'cards', 'ladder' ];
const MOBILE_MODES = [ 'auto', 'scroll', 'stack', 'focus' ];
const HOVER_MODES = [ 'none', 'row' ];
const TRANSITIONS = [ 'none', 'fade' ];
export const FREE_LOOKS = [
	'clean',
	'split-contrast',
	'editorial-minimal',
	'spec-sheet',
];
let looks = FREE_LOOKS;


/**
 * What this edition shows for the stored settings (mirrors render.php). Stored
 * values are never rewritten; a setting this edition does not offer is shown with
 * its fallback and kept as saved.
 *
 * @param {Object} a Block attributes.
 * @return {Object} The effective presentation, mobileMode, hoverFocus, priceTransition and look.
 */
export const effective = ( a ) => {
	let hoverFocus = HOVER_MODES.includes( a.hoverFocus )
		? a.hoverFocus
		: 'none';
	if (
		a.hoverFocus === 'row-column' &&
		! HOVER_MODES.includes( 'row-column' )
	) {
		hoverFocus = 'row'; // Column Spotlight falls back to Feature Focus.
	}
	let priceTransition = TRANSITIONS.includes( a.priceTransition )
		? a.priceTransition
		: 'fade';
	if ( a.priceTransition === 'none' ) {
		priceTransition = 'none';
	}
	return {
		presentation: PRESENTATIONS.includes( a.presentation )
			? a.presentation
			: 'table',
		mobileMode: MOBILE_MODES.includes( a.mobileMode )
			? a.mobileMode
			: 'auto',
		hoverFocus,
		priceTransition,
		look: looks.includes( a.look ) ? a.look : 'clean',
	};
};

/**
 * The names of stored settings this edition keeps but does not show (D-CT4). Empty
 * in PRO for every valid value.
 *
 * @param {Object} a Block attributes.
 * @return {string[]} Translated setting names.
 */
export const keptSettings = ( a ) => {
	const e = effective( a );
	const out = [];
	if ( a.presentation && a.presentation !== e.presentation ) {
		out.push( __( 'Presentation', 'kinetichub' ) );
	}
	if ( a.look && a.look !== e.look ) {
		out.push( __( 'Look', 'kinetichub' ) );
	}
	if ( a.mobileMode && a.mobileMode !== e.mobileMode ) {
		out.push( __( 'Narrow layout', 'kinetichub' ) );
	}
	if ( a.hoverFocus && a.hoverFocus !== e.hoverFocus ) {
		out.push( __( 'Hover focus', 'kinetichub' ) );
	}
	if ( a.priceTransition && a.priceTransition !== e.priceTransition ) {
		out.push( __( 'Price transition', 'kinetichub' ) );
	}
	if ( ! EDITION.pro ) {
		if ( a.leaderMarks ) {
			out.push( __( 'Mark best values', 'kinetichub' ) );
		}
		if ( a.collapsibleGroups ) {
			out.push( __( 'Collapsible groups', 'kinetichub' ) );
		}
		if ( a.columnPicker ) {
			out.push( __( 'Visitors choose columns', 'kinetichub' ) );
		}
	}
	return out;
};

/* D-CT2: the editor mirrors render.php's override emission (same validation, same classes). */
const HEX = /^#[0-9a-f]{3,8}$/i;
export const PRESET_COLOR = /^var\(--wp--preset--color--([a-z0-9-]+)\)$/;
const SOLID =
	/^(?:var\(|#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{3}[89a-f]|[0-9a-f]{6}[89a-f][0-9a-f])$)/i;

/**
 * A colour the frontend accepts: a hex value or a theme palette variable.
 *
 * @param {string} v Stored colour.
 * @return {string} The colour, or '' when render.php would drop it.
 */
export const ctColor = ( v ) => {
	const s = String( v || '' ).trim();
	return HEX.test( s ) || PRESET_COLOR.test( s ) ? s : '';
};

/**
 * Root classes and custom properties for the Style overrides, as render.php prints
 * them. Visibility classes are left out: the editor always shows the block.
 *
 * @param {Object} a Block attributes.
 * @return {Object} `{ style, cls }`.
 */
export const overrideProps = ( a ) => {
	const style = {};
	const cls = [];
	if ( ctColor( a.accentColor ) ) {
		style[ '--kh-ct-accent' ] = ctColor( a.accentColor );
	}
	if ( ctColor( a.surfaceColor ) ) {
		style[ '--kh-ct-o-surface' ] = ctColor( a.surfaceColor );
		cls.push( 'kh-ct--o-surface' );
		// opaque surface: the text colour is derived from it in CSS (F-M10b-1); translucent keeps the theme text
		if ( SOLID.test( ctColor( a.surfaceColor ) ) ) {
			cls.push( 'kh-ct--o-solid' );
			// accent = surface: accent marks are drawn in the surface's text colour (M10e)
			if (
				ctColor( a.accentColor ).toLowerCase() ===
				ctColor( a.surfaceColor ).toLowerCase()
			) {
				cls.push( 'kh-ct--o-same' );
			}
		}
	}
	if ( typeof a.radius === 'number' && Number.isFinite( a.radius ) ) {
		style[ '--kh-ct-o-radius' ] =
			Math.max( 0, Math.min( 48, Math.trunc( a.radius ) ) ) + 'px';
		cls.push( 'kh-ct--o-radius' );
	}
	if (
		typeof a.borderWidth === 'number' &&
		Number.isFinite( a.borderWidth )
	) {
		style[ '--kh-ct-o-bw' ] =
			Math.max( 0, Math.min( 8, Math.trunc( a.borderWidth ) ) ) + 'px';
		cls.push( 'kh-ct--o-border' );
		if ( ctColor( a.borderColor ) ) {
			style[ '--kh-ct-o-bc' ] = ctColor( a.borderColor );
		}
	}
	if ( [ 'none', 'soft', 'lifted', 'crisp' ].includes( a.shadow ) ) {
		cls.push( 'kh-ct--o-shadow-' + a.shadow );
	}
	if ( [ 'theme', 'serif', 'sans' ].includes( a.displayType ) ) {
		cls.push( 'kh-ct--o-type-' + a.displayType );
	}
	return { style, cls };
};

/**
 * The root class list render.php prints (look, presentation, mobile, hover,
 * transition, density), plus the overrides.
 *
 * @param {Object} a Block attributes.
 * @return {Object} `{ className, style }`.
 */
export const rootProps = ( a ) => {
	const e = effective( a );
	const ov = overrideProps( a );
	return {
		className: [
			'kh-ct',
			'kh-ct--look-' + e.look,
			'kh-ct--p-' + e.presentation,
			'kh-ct--h-' + e.hoverFocus,
			'kh-ct--t-' + e.priceTransition,
			'kh-ct--d-' +
				( a.density === 'compact' ? 'compact' : 'comfortable' ),
			...ov.cls,
		].join( ' ' ),
		style: ov.style,
	};
};

/**
 * A palette swatch is stored as its preset variable (it follows the theme and
 * survives core's style sanitizer); a custom colour stays hex. As Typography.
 *
 * @param {string} value   Colour from the picker.
 * @param {Array}  palette Editor colour palette.
 * @return {string} The value to store.
 */
export const toStoredColor = ( value, palette ) => {
	if ( ! value ) {
		return '';
	}
	const swatch = palette.find( ( entry ) => entry.color === value );
	return swatch && /^[a-z0-9-]+$/.test( swatch.slug || '' )
		? `var(--wp--preset--color--${ swatch.slug })`
		: value;
};

/**
 * The stored colour as the picker shows it (a preset variable resolves to its swatch).
 *
 * @param {string} value   Stored colour.
 * @param {Array}  palette Editor colour palette.
 * @return {string|undefined} The colour for the picker.
 */
export const toShownColor = ( value, palette ) => {
	const preset = value ? PRESET_COLOR.exec( value ) : null;
	const swatch = preset
		? palette.find( ( entry ) => entry.slug === preset[ 1 ] )
		: null;
	if ( swatch ) {
		return swatch.color;
	}
	return value || undefined;
};

/**
 * Number formatting with the block's separators (display only).
 *
 * @param {Object} a Block attributes.
 * @return {Object} `{ dec, tho }`.
 */
export const separators = ( a ) => ( {
	dec: a.decimalSeparator === ',' ? ',' : '.',
	tho: [ ',', '.', ' ', '' ].includes( a.thousandsSeparator )
		? a.thousandsSeparator
		: ',',
} );

/**
 * Why a value is not ranked or not treated as a number (layer reason codes).
 *
 * @param {string} code Reason code from normalizeCell.
 * @return {string} Translated explanation, or ''.
 */
export const whyText = ( code ) =>
	( {
		'text-in-number-row': __(
			'Text in a number row is shown as written and never ranked.',
			'kinetichub'
		),
		'not-a-number': __(
			'This is not a plain number, so it is kept as text.',
			'kinetichub'
		),
		'no-direction': __(
			'Choose whether higher or lower values are better to rank this row.',
			'kinetichub'
		),
		'out-of-type': __(
			'This value does not match the row type, so it is never ranked.',
			'kinetichub'
		),
		'unlimited-needs-higher': __(
			'Unlimited ranks only in a row where higher values are better.',
			'kinetichub'
		),
	} )[ code ] || '';

/**
 * Why Auto picked its narrow-screen layout (autoMobile reason codes).
 *
 * @param {Object} auto `{ mode, why }` from the layer.
 * @return {string} Translated sentence.
 */
export const autoText = ( auto ) => {
	const modes = {
		table: __( 'the full table', 'kinetichub' ),
		scroll: __( 'Scroll', 'kinetichub' ),
		stack: __( 'Stack', 'kinetichub' ),
		focus: __( 'Focus one', 'kinetichub' ),
		compare: __( 'Compare two', 'kinetichub' ),
	};
	const reasons = {
		'two-columns': __( 'two columns fit side by side', 'kinetichub' ),
		'priced-tiers': __( 'these are priced, ordered plans', 'kinetichub' ),
		'unordered-products': __(
			'these are products, not ordered plans',
			'kinetichub'
		),
		'value-heavy': __(
			'the rows hold numbers or longer text',
			'kinetichub'
		),
		'short-status': __(
			'the rows are short included / not included marks',
			'kinetichub'
		),
		default: __( 'it suits this table', 'kinetichub' ),
	};
	return sprintf(
		/* translators: 1: narrow-screen layout name, 2: the reason. */
		__( 'On narrow screens Auto uses %1$s, because %2$s.', 'kinetichub' ),
		modes[ auto.mode ] || auto.mode,
		reasons[ auto.why ] || reasons.default
	);
};

/**
 * Translated text for a structural operation the layer refused.
 *
 * @param {string} code Refusal code.
 * @return {string} Translated message.
 */
export const refusalText = ( code ) =>
	( {
		'column-cap': sprintf(
			/* translators: %d: the most columns this edition shows. */
			__(
				'This table already has %d columns, the most this edition shows.',
				'kinetichub'
			),
			EDITION.colCap
		),
		'variant-cap': sprintf(
			/* translators: %d: the most price variants this edition shows. */
			__(
				'This table already has %d price variants, the most this edition shows.',
				'kinetichub'
			),
			EDITION.variantCap
		),
		'out-of-range': __(
			'It cannot move further in that direction.',
			'kinetichub'
		),
		'last-variant': __(
			'A table keeps at least one price variant.',
			'kinetichub'
		),
		'not-empty': __( 'Starters only fill an empty table.', 'kinetichub' ),
		'not-visible': __(
			'That item is not shown in this edition, so it is left as saved.',
			'kinetichub'
		),
		'hidden-columns': __(
			'Replace is unavailable while some columns are kept but not shown in this edition. Use Update instead.',
			'kinetichub'
		),
	} )[ code ] || __( 'That change could not be made.', 'kinetichub' );
