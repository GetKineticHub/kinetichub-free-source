/**
 * Kinetic Switcher - tab icons.
 *
 * A whitelist of thirteen outline glyphs on a 24px grid, stroked with
 * currentColor (the approved CF-SW0 set). No icon library, font or
 * author-supplied SVG: a stored name that is not a key here renders no icon.
 *
 * Mirrors kinetichub_sw_icons() in includes/kinetichub-switcher.php, path for
 * path; change both together.
 */
import { __ } from '@wordpress/i18n';

export const TAB_ICONS = {
	signal: '<path d="M4 18v-2M8 18v-5M12 18V9M16 18V6M20 18V3"/>',
	layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
	wave: '<path d="M2 12c2.5-5 5-5 7.5 0s5 5 7.5 0 3.5-3 5-1"/>',
	gauge: '<path d="M12 14 16 9"/><path d="M3.5 17a9 9 0 1 1 17 0"/>',
	chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
	compass:
		'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
	pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
	code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
	rocket: '<path d="M5 15c-1.5 1.5-2 4-2 6 2 0 4.5-.5 6-2"/><path d="M9 15 15 9"/><path d="M14 4c3.5-.5 6 0 6 0s.5 2.5 0 6l-7 7-6-6 7-7Z"/>',
	box: '<path d="m3 7 9-4 9 4v10l-9 4-9-4V7Z"/><path d="m3 7 9 4 9-4M12 11v10"/>',
	truck: '<path d="M2 6h12v10H2zM14 10h4l4 4v2h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
	leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19 13 11"/>',
	sparkle:
		'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
};

export const iconLabels = () => ( {
	signal: __( 'Signal', 'kinetichub' ),
	layers: __( 'Layers', 'kinetichub' ),
	wave: __( 'Wave', 'kinetichub' ),
	gauge: __( 'Gauge', 'kinetichub' ),
	chart: __( 'Chart', 'kinetichub' ),
	compass: __( 'Compass', 'kinetichub' ),
	pen: __( 'Pen', 'kinetichub' ),
	code: __( 'Code', 'kinetichub' ),
	rocket: __( 'Rocket', 'kinetichub' ),
	box: __( 'Box', 'kinetichub' ),
	truck: __( 'Truck', 'kinetichub' ),
	leaf: __( 'Leaf', 'kinetichub' ),
	sparkle: __( 'Sparkle', 'kinetichub' ),
} );

/**
 * The glyph as an inline SVG element. The markup comes only from TAB_ICONS
 * (static, authored here), never from block attributes.
 *
 * @param {Object} props
 * @param {string} props.name A TAB_ICONS key.
 * @return {Element|null} The SVG, or null for an unknown name.
 */
export const TabIcon = ( { name } ) =>
	TAB_ICONS[ name ] ? (
		<svg
			viewBox="0 0 24 24"
			focusable="false"
			aria-hidden="true"
			dangerouslySetInnerHTML={ { __html: TAB_ICONS[ name ] } }
		/>
	) : null;
