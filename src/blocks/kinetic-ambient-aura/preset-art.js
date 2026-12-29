/**
 * Kinetic Ambient Aura - Quick Preset labels, notes and tile art (1.4.0 M4c).
 *
 * Texture tiles are the block's own texture markup, classes and stylesheet
 * (the same classes render.php prints) drawn through the shared
 * PresetMiniRender over a small stand-in section: a coloured or gradient
 * background and bars for text. Animated grain shows its first frame (the
 * mini-render holds animations still). The wrapper leaves out the block's root
 * class on purpose: in the editor document that class turns the block into its
 * dashed canvas placeholder.
 *
 * The glow tile is drawn with the glow's own formula (a radial gradient in the
 * author's glow colour, at the glow's spread and softness) because the editor
 * hides the real glow layer everywhere in the editor document. Its strength is
 * raised so a 15% glow still reads at tile size.
 *
 * Nothing is requested and nothing in a tile is focusable.
 */
import { __ } from '@wordpress/i18n';
import { PresetMiniRender } from '../../components/PresetPicker';

const W = 240;
const H = 150;

export const presetLabels = () => ( {
	'ambient-glow': __( 'Ambient Glow', 'kinetichub' ),
	'cinematic-grain': __( 'Cinematic Grain', 'kinetichub' ),
	'minimal-noise': __( 'Minimal Noise', 'kinetichub' ),
	'dark-atmosphere': __( 'Dark Atmosphere', 'kinetichub' ),
	
} );

/** What each preset is for, shown while it is chosen. */
export const presetNotes = () => ( {
	'ambient-glow': __( 'A soft pool of light in your glow colour behind the page: the original Ambient Aura look. It shows on the live page, through sections that have no background colour of their own.', 'kinetichub' ),
	'cinematic-grain': __( 'Film Grain at medium strength: depth and tooth for heroes, photos and flat colour, on light and dark sections alike.', 'kinetichub' ),
	'minimal-noise': __( 'A barely-there Fine Noise: it smooths banding in gradients and flat colour without being noticed.', 'kinetichub' ),
	'dark-atmosphere': __( 'Dense Fine Noise for dark designs: a velvety, cinematic finish on near-black sections.', 'kinetichub' ),
	
} );

/* The stand-in section each preset is shown on: background and text colour. */
const SCENES = {
	'ambient-glow': [ '#0f172a', '#e2e8f0' ],
	'cinematic-grain': [ 'linear-gradient(150deg, #f59e0b 0%, #b45309 45%, #3b1d0b 100%)', '#fff7ed' ],
	'minimal-noise': [ '#f4f1ea', '#1f2937' ],
	'dark-atmosphere': [ 'linear-gradient(170deg, #1e293b 0%, #0b0f17 70%)', '#e5e7eb' ],
	
};

const bar = ( width, opacity, height ) => (
	<span
		style={ {
			display: 'block',
			width,
			height,
			marginTop: '9px',
			borderRadius: '3px',
			background: 'currentcolor',
			opacity,
		} }
	/>
);

const Copy = () => (
	<span style={ { position: 'absolute', left: '22px', right: '22px', top: '40px', display: 'block' } }>
		{ bar( '34%', 0.55, '6px' ) }
		{ bar( '82%', 0.95, '15px' ) }
		{ bar( '64%', 0.55, '7px' ) }
		{ bar( '52%', 0.55, '7px' ) }
	</span>
);

/**
 * @param {Object} props
 * @param {string} props.presetKey  The preset the tile shows.
 * @param {Object} props.attributes The block as it would be after the preset.
 */
export const PresetArt = ( { presetKey, attributes: a } ) => {
	const [ background, color ] = SCENES[ presetKey ] || SCENES[ 'minimal-noise' ];
	let layer;

	if ( 'texture' === a.effect ) {
		let blend = '';
		
		layer = (
			<span
				className={ `kh-aura-fx-texture kh-aura-scope-section kh-aura-tx-${ a.texture }${ blend }` }
				style={ { '--kh-aura-tx-i': a.textureIntensity } }
			>
				<span className="kh-aura-texture" style={ { display: 'block' } } />
			</span>
		);
	} else {
		const size = Math.round( ( ( a.spread || 800 ) * W ) / 900 );
		layer = (
			<span
				style={ {
					position: 'absolute',
					left: '50%',
					top: `${ -size * 0.32 }px`,
					width: `${ size }px`,
					height: `${ size }px`,
					transform: 'translateX(-50%)',
					opacity: Math.min( 0.75, ( a.opacity || 0.15 ) * 3.5 ),
					background: `radial-gradient(circle closest-side at center, ${ a.color || '#3b82f6' } 0%, transparent ${ a.falloff || 70 }%)`,
				} }
			/>
		);
	}

	return (
		<PresetMiniRender width={ W } height={ H } background="#e5e7eb">
			<span
				style={ {
					position: 'relative',
					display: 'block',
					width: `${ W }px`,
					height: `${ H }px`,
					overflow: 'hidden',
					background,
					color,
				} }
			>
				<Copy />
				{ layer }
			</span>
		</PresetMiniRender>
	);
};
