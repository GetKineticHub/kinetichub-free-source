/**
 * Kinetic Scroll Divider - Quick Preset labels, notes and tile art (1.4.0 M5).
 *
 * Every tile is the block's real rendering: the classes, custom properties
 * and markup come from getPresentation() / DividerInner (presentation.js), the
 * same code that draws the canvas preview, and the block's own stylesheet
 * styles them. They are drawn through the shared PresetMiniRender over a small
 * stand-in section (a background and bars for text) chosen per preset.
 *
 * Tile-only adjustments, none of which changes the divider's look:
 *  - the spacing, device-visibility, mobile and reduced-motion classes are
 *    left out (they size the block for the page, or switch on the editor
 *    window's width, not the tile's);
 *  - a label preset shows a short stand-in word, at 9px with a 6px gap and a
 *    5px badge padding so it stays on one line in the small stage: the tile shows
 *    what the preset is for whatever the divider's own label is (the preset
 *    itself never writes text; the picker asks for it);
 *  - a scroll-scrubbed line is drawn part of the way, at the progress a
 *    reader would see mid-scroll.
 *  - a line is drawn at least 1.6px thick: the stage is shown at about two
 *    thirds of its size, so a 1px hairline would fall below one screen pixel,
 *    and Firefox snaps such a line away (a centre split or a double rule
 *    would lose a line).
 *
 * Nothing is requested and nothing in a tile is focusable.
 */
import { __ } from '@wordpress/i18n';
import { PresetMiniRender } from '../../components/PresetPicker';
import { getPresentation, DividerInner } from './presentation';

const W = 160;
const H = 100;

export const presetLabels = () => ( {
	'editorial-rule': __( 'Editorial Rule', 'kinetichub' ),
	'section-ornament': __( 'Section Ornament', 'kinetichub' ),
	'chapter-label': __( 'Chapter Label', 'kinetichub' ),
	'neon-pulse': __( 'Neon Pulse', 'kinetichub' ),
	'double-rule': __( 'Double Rule', 'kinetichub' ),
	
} );

/** What each preset is for, shown while it is chosen. */
export const presetNotes = () => ( {
	'editorial-rule': __( 'A quiet 1 px hairline that fades in: separates the parts of an article or a blog post without drawing attention to itself.', 'kinetichub' ),
	'section-ornament': __( 'A short fine line around a small diamond, drawn out from the center: an elegant pause between sections for weddings, hotels and restaurants.', 'kinetichub' ),
	'chapter-label': __( 'A dotted line around a small uppercase label: names the next part of a guide, a manual or a long page. The label takes your text color.', 'kinetichub' ),
	'neon-pulse': __( 'A bold emerald line with a neon glow, drawn out from the center: the KineticHub signature for tech, gaming and launch pages.', 'kinetichub' ),
	'double-rule': __( 'Two fine parallel rules at 60% width: a classic editorial and menu divider that frames what follows.', 'kinetichub' ),
	
} );

/*
 * The stand-in section each preset is shown on: background, text colour,
 * whether its text is centred, and the stand-in label for label presets.
 */
const SCENES = {
	'editorial-rule': { background: '#ffffff', color: '#1f2937' },
	'section-ornament': { background: '#f7f1e8', color: '#3f3428', centred: true },
	'chapter-label': { background: '#f1f5f9', color: '#0f172a', label: () => __( 'Chapter 2', 'kinetichub' ) },
	'neon-pulse': { background: '#0b1020', color: '#e2e8f0', centred: true },
	'double-rule': { background: '#fbf7ef', color: '#292524', centred: true },
	
};

const bar = ( width, opacity, height, centred ) => (
	<span
		style={ {
			display: 'block',
			width,
			height,
			marginTop: '6px',
			marginInline: centred ? 'auto' : 0,
			borderRadius: '2px',
			background: 'currentcolor',
			opacity,
		} }
	/>
);

const HIDDEN_IN_TILE = /^(vis|mob|rm|space)-/;

/**
 * @param {Object} props
 * @param {string} props.presetKey  The preset the tile shows.
 * @param {Object} props.attributes The block as it would be after the preset.
 */
export const PresetArt = ( { presetKey, attributes } ) => {
	const scene = SCENES[ presetKey ] || SCENES[ 'editorial-rule' ];
	const shown = { ...attributes };

	// A label preset always shows a short stand-in label: the divider's own label
	// can be any length.
	const isLabel = 'text' === shown.centerMode;
	if ( isLabel ) {
		shown.centerText = scene.label ? scene.label() : __( 'Chapter', 'kinetichub' );
	}

	const presentation = getPresentation( shown );
	const style = { ...presentation.style, paddingBlock: '10px' };

	// In the 160px stage each line half keeps its 24px minimum, so the label is set
	// smaller, closer and (on a badge) with less side padding to stay on one line.
	if ( isLabel ) {
		style[ '--kh-div-center-size' ] = '9px';
		style[ '--kh-div-center-gap' ] = '6px';
		style[ '--kh-div-badge-pad' ] = '5px';
	}

	// The stage is scaled to about 0.7: keep every line at least one screen pixel.
	if ( parseFloat( style[ '--kh-div-h' ] ) < 1.6 ) {
		style[ '--kh-div-h' ] = '1.6px';
	}

	if ( 'scrub' === presentation.scrollTether ) {
		style[ '--kh-div-progress' ] = 0.62;
	}

	return (
		<PresetMiniRender width={ W } height={ H } background="#e5e7eb">
			<span
				style={ {
					position: 'relative',
					display: 'block',
					boxSizing: 'border-box',
					width: `${ W }px`,
					height: `${ H }px`,
					padding: '10px 14px',
					overflow: 'hidden',
					background: scene.background,
					color: scene.color,
				} }
			>
				{ bar( '58%', 0.9, '8px', scene.centred ) }
				{ bar( '84%', 0.45, '4px', scene.centred ) }
				<div className={ presentation.classes.filter( ( c ) => ! HIDDEN_IN_TILE.test( c ) ).join( ' ' ) } style={ style }>
					<DividerInner presentation={ presentation } />
				</div>
				{ bar( '78%', 0.45, '4px', scene.centred ) }
				{ bar( '62%', 0.45, '4px', scene.centred ) }
			</span>
		</PresetMiniRender>
	);
};
