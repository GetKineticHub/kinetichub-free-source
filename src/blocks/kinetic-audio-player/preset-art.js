/**
 * Kinetic Audio Player - Quick Preset labels, notes and tile art (1.4.0 M6).
 *
 * Every tile is the player's real markup (the classes and custom properties
 * render.php prints), styled by the block's own stylesheet and drawn through
 * the shared PresetMiniRender over a small stand-in page. There is no audio
 * element and no image anywhere in a tile: nothing is requested, nothing
 * plays, nothing is focusable (spans only).
 *
 * Tile-only adjustments, none of which changes the preset's look:
 *  - the player is shown in its playing state at a fixed point (progress at
 *    about 40%, the waveform held still), so the glow and the bars are seen;
 *  - a sticky or floating preset is drawn where it would park on the page (a
 *    card in the bottom corner, a bar across the top), positioned inside the
 *    tile rather than with position: fixed, which would escape the tile;
 *  - Compact circles are drawn at 95% of their size so the large disc fits
 *    the stage, keeping the ratio between the small and large ones;
 *  - a cover is a local gradient pane (the cover itself is content: a preset
 *    never sets it).
 */
import { __ } from '@wordpress/i18n';
import { PresetMiniRender } from '../../components/PresetPicker';

// Design size: a real player bar (cover, title, time, waveform) needs about 400px to show on one line.
const W = 400;
const H = 227;


/** A fully transparent background, as render.php reads it (the player then sits flat: .is-transparent). */
export const isTransparentColor = ( color ) =>
	/^(transparent|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0*\.?0*\s*\)|#[0-9a-f]{3}0|#[0-9a-f]{6}00)$/i.test( String( color || '' ).trim() );

export const presetLabels = () => ( {
	'podcast-bar': __( 'Podcast Bar', 'kinetichub' ),
	'article-narration': __( 'Article Narration', 'kinetichub' ),
	'voice-note': __( 'Voice Note', 'kinetichub' ),
	'minimal-line': __( 'Minimal Line', 'kinetichub' ),
	
} );

/** What each preset is for, shown while it is chosen. */
export const presetNotes = () => ( {
	'podcast-bar': __( 'A dark slate bar with an amber accent, the time left in the episode and the waveform: made for podcast episodes and show pages.', 'kinetichub' ),
	'article-narration': __( 'A light, quiet bar with a blue accent and the total length, without the waveform: the “Listen to this article” player at the top of a post.', 'kinetichub' ),
	'voice-note': __( 'A 96 px circle with a green accent and the progress ring around it: voice messages, coaching notes and short demos.', 'kinetichub' ),
	'minimal-line': __( 'No background, square corners and a faint progress wash, in your theme’s text color: an editorial player that sits in the text column like a line of type.', 'kinetichub' ),
	
} );

/* The stand-in page each preset is shown on. */
const SCENES = {
	'podcast-bar': { background: '#e2e8f0', color: '#0f172a' },
	'article-narration': { background: '#ffffff', color: '#0f172a' },
	'voice-note': { background: '#f0fdf4', color: '#14532d' },
	'minimal-line': { background: '#fafaf9', color: '#1c1917' },
	
};

const COVER = 'linear-gradient(135deg, #fb7185 0%, #a855f7 55%, #1e3a8a 100%)';

const bar = ( width, opacity, height ) => (
	<span style={ { display: 'block', width, height, marginTop: '7px', borderRadius: '3px', background: 'currentcolor', opacity } } />
);

const PauseIcon = () => (
	<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></svg>
);

/**
 * The player's frontend markup for a set of attributes, in its playing state.
 *
 * @param {Object}  a          Attributes (after the preset).
 * @param {Object}  extraStyle Placement overrides for the tile.
 * @param {boolean} withCover  Draw a stand-in cover.
 */
const Player = ( { a, extraStyle = {}, withCover = false } ) => {
	const compact = 'compact' === a.playerLayout;
	const size = Math.round( ( a.compactSize || 160 ) * 0.95 );
	const style = {
		'--kh-ap-bg': a.bgColor || '#111111',
		'--kh-ap-text': a.textColor || '#ffffff',
		'--kh-ap-accent': a.accentColor || '#10b981',
		'--kh-ap-progress': false === a.enableSeekbar ? 'transparent' : a.progressColor || 'rgba(255,255,255,0.15)',
		'--kh-ap-br': compact ? '50%' : `${ a.borderRadius ?? 50 }px`,
		'--kh-ap-pad-v': compact ? '0px' : `${ a.paddingV ?? 16 }px`,
		'--kh-ap-pad-h': compact ? '0px' : `${ a.paddingH ?? 32 }px`,
		'--kh-ap-width': compact ? `${ size }px` : 'auto',
		'--kh-ap-height': compact ? `${ size }px` : 'auto',
		'--kh-ap-jc': compact ? 'center' : 'flex-start',
		...extraStyle,
	};
	let glow = '';
	
	let wave = 'default';
	
	const classes = [
		'kh-ap-button',
		compact ? 'is-compact' : 'is-extended',
		'has-seekbar',
		'is-playing',
		a.containerShadow ? `has-shadow shadow-${ a.shadowStyle || 'soft' }` : '',
		isTransparentColor( a.bgColor ) ? 'is-transparent' : '',
		glow,
	].filter( Boolean ).join( ' ' );
	const time = { remaining: '-18:42', total: '24:05', elapsed: '05:23' }[ a.timeDisplayMode ];
	const circumference = 2 * Math.PI * 48;

	return (
		<span className={ classes } data-compact={ compact ? 'true' : 'false' } data-magnetic="false" style={ style }>
			{ ! compact && (
				<span className="kh-ap-progress-container">
					<span className="kh-ap-progress-fill" style={ { transform: 'scaleX(0.42)' } } />
				</span>
			) }
			{ compact && (
				<svg className="kh-ap-progress-circle-svg" viewBox="0 0 100 100" aria-hidden="true">
					<circle cx="50" cy="50" r="48" fill="none" stroke="var(--kh-ap-progress)" strokeWidth="4" opacity="0.3" />
					<circle className="kh-ap-progress-circle-fill" cx="50" cy="50" r="48" fill="none" stroke="var(--kh-ap-accent)" strokeWidth="4" style={ { strokeDashoffset: circumference * 0.58 } } />
				</svg>
			) }
			<span className="kh-ap-play-pause-trigger">
				{ withCover ? (
					<span className="kh-ap-cover-img" style={ { background: COVER } } />
				) : (
					<span className="kh-ap-icon-main"><PauseIcon /></span>
				) }
			</span>
			{ ! compact && (
				<span className="kh-ap-text-wrapper">
					<span className="kh-ap-title">{ __( 'Episode 12', 'kinetichub' ) }</span>
					<span className="kh-ap-subtitle">{ __( 'Studio Notes', 'kinetichub' ) }</span>
				</span>
			) }
			{ ! compact && time && <span className="kh-ap-time-display">{ time }</span> }
			{ false !== a.showWaveform && (
				<span className={ `kh-ap-visualizer is-style-${ wave }` }>
					<span className="kh-ap-bar" /><span className="kh-ap-bar" /><span className="kh-ap-bar" /><span className="kh-ap-bar" />
				</span>
			) }
		</span>
	);
};

/**
 * @param {Object} props
 * @param {string} props.presetKey  The preset the tile shows.
 * @param {Object} props.attributes The block as it would be after the preset.
 */
export const PresetArt = ( { presetKey, attributes } ) => {
	const scene = SCENES[ presetKey ] || SCENES[ 'podcast-bar' ];
	const page = {
		position: 'relative',
		display: 'block',
		boxSizing: 'border-box',
		width: `${ W }px`,
		height: `${ H }px`,
		padding: '20px 30px',
		overflow: 'hidden',
		background: scene.background,
		color: scene.color,
	};
	const centred = { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' };

	let content;
	if ( 'floating' === scene.place ) {
		// Parked in the bottom-right corner as frosted glass (render: .is-floating.is-sticky-style-custom).
		content = (
			<>
				{ bar( '62%', 0.9, '12px' ) }
				{ bar( '88%', 0.45, '6px' ) }
				{ bar( '80%', 0.45, '6px' ) }
				{ bar( '70%', 0.45, '6px' ) }
				<span style={ { position: 'absolute', right: '14px', bottom: '14px' } }>
					<Player
						a={ { ...attributes, timeDisplayMode: 'none' } }
						extraStyle={ {
							borderRadius: '16px',
							backgroundColor: 'color-mix(in srgb, var(--kh-ap-bg) 70%, transparent)',
							border: '1px solid color-mix(in srgb, var(--kh-ap-text) 12%, transparent)',
							backdropFilter: 'blur(16px) saturate(180%)',
						} }
					/>
				</span>
			</>
		);
	} else if ( 'top' === scene.place ) {
		// Docked across the top of the window (render: .is-sticky-top.is-sticky-style-box).
		content = (
			<>
				<span style={ { position: 'absolute', top: 0, left: 0, right: 0, display: 'flex' } }>
					<Player a={ attributes } extraStyle={ { width: '100%', borderRadius: 0, paddingInline: '5%' } } />
				</span>
				<span style={ { display: 'block', height: '90px' } } />
				{ bar( '56%', 0.9, '10px' ) }
				{ bar( '90%', 0.45, '6px' ) }
				{ bar( '84%', 0.45, '6px' ) }
			</>
		);
	} else if ( 'compact' === attributes.playerLayout ) {
		content = (
			<span style={ { ...centred, height: '100%' } }>
				<Player a={ attributes } withCover={ !! scene.cover } />
			</span>
		);
	} else {
		content = (
			<>
				{ bar( '52%', 0.9, '12px' ) }
				<span style={ { display: 'block', height: '30px' } } />
				<span style={ centred }><Player a={ attributes } /></span>
				<span style={ { display: 'block', height: '24px' } } />
				{ bar( '86%', 0.45, '7px' ) }
				{ bar( '74%', 0.45, '6px' ) }
			</>
		);
	}

	return (
		<PresetMiniRender width={ W } height={ H } background="#e5e7eb">
			<span style={ page }>{ content }</span>
		</PresetMiniRender>
	);
};
