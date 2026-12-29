/**
 * Kinetic Before/After - Quick Preset labels, notes and tile art (1.4.0 M7).
 *
 * Every tile is the comparison's real markup (the classes and custom
 * properties render.php prints), styled by the block's own stylesheet and
 * drawn through the shared PresetMiniRender over a small stand-in page. The
 * two photographs are local gradient panes: there is no image anywhere in a
 * tile, nothing is requested and nothing is focusable (spans only).
 *
 * Tile-only adjustments, none of which changes the preset's look:
 *  - the divider is drawn at 50% (the start position is the author's: a
 *    preset never sets it), and the block is sized to the tile, keeping the
 *    preset's crop ratio; "Auto" is drawn at 3:2, the shape of a typical
 *    photograph;
 *  - the cursor badge is shown where a pointer would hold it (on one line), and the glass
 *    pulse is drawn at its visible end state (the tile holds every animation
 *    still, and the glass halo starts each loop fully transparent);
 *  - hover zoom, hover-to-slide, inertia, snap, hold-to-peek and the intro
 *    are behaviours: the notes describe them, the tile cannot show them.
 */
import { __ } from '@wordpress/i18n';
import { PresetMiniRender } from '../../components/PresetPicker';

const W = 400;
const H = 250;
const BLOCK_H = 196;
const BLOCK_MAX_W = 356;

export const presetLabels = () => ( {
	'clean-compare': __( 'Clean Compare', 'kinetichub' ),
	'renovation-reveal': __( 'Renovation Reveal', 'kinetichub' ),
	'website-redesign': __( 'Website Redesign', 'kinetichub' ),
	'treatment-results': __( 'Treatment Results', 'kinetichub' ),
	
} );

/** What each preset is for, shown while it is chosen. */
export const presetNotes = () => ( {
	'clean-compare': __( 'A 16:9 crop, a plain white divider and the classic arrow handle on a soft shadow: a neutral comparison that suits almost any pair of photos.', 'kinetichub' ),
	'renovation-reveal': __( 'A 4:3 crop with a glowing amber divider and handle, and a gentle zoom while the pointer is over the photos: kitchens, bathrooms, gardens and other trade work.', 'kinetichub' ),
	'website-redesign': __( 'A 16:9 crop sized for screenshots, a dark handle on a divider that fades out at both ends, and no shadow, so the comparison sits flat in a case study.', 'kinetichub' ),
	'treatment-results': __( 'A square crop lifted on a floating shadow, with the Before and After labels kept on screen while the divider moves: salons, clinics, dental and fitness results.', 'kinetichub' ),
	
} );

/*
 * Stand-in photographs: layered CSS gradients. The before pane is in muted
 * colour, so a grayscale before filter still reads in the tile.
 */
const PANES = {
	room: {
		before: 'linear-gradient(180deg, transparent 0 66%, #6f5a43 66% 100%), linear-gradient(90deg, transparent 0 58%, #8fa1ad 58% 82%, transparent 82%) 0 18% / 100% 34% no-repeat, radial-gradient(circle at 30% 40%, rgba(80,60,40,0.35) 0 12%, transparent 13%), #b9a27f',
		after: 'linear-gradient(180deg, transparent 0 66%, #b7793d 66% 100%), linear-gradient(90deg, transparent 0 58%, #7dd3fc 58% 82%, transparent 82%) 0 18% / 100% 34% no-repeat, radial-gradient(circle at 24% 58%, #22c55e 0 9%, transparent 10%), #f1f5f9',
	},
	site: {
		before: 'linear-gradient(180deg, #4b5563 0 14%, transparent 14%), linear-gradient(90deg, transparent 0 8%, #9ca3af 8% 60%, transparent 60%) 0 26% / 100% 8% no-repeat, linear-gradient(90deg, transparent 0 8%, #d1d5db 8% 88%, transparent 88%) 0 42% / 100% 30% no-repeat, linear-gradient(90deg, transparent 0 8%, #2563eb 8% 26%, transparent 26%) 0 82% / 100% 7% no-repeat, #e5e7eb',
		after: 'linear-gradient(180deg, rgba(255,255,255,0.08) 0 12%, transparent 12%), linear-gradient(90deg, transparent 0 10%, #f8fafc 10% 52%, transparent 52%) 0 34% / 100% 10% no-repeat, linear-gradient(90deg, transparent 0 10%, rgba(248,250,252,0.55) 10% 44%, transparent 44%) 0 52% / 100% 5% no-repeat, linear-gradient(90deg, transparent 0 10%, #a78bfa 10% 30%, transparent 30%) 0 70% / 100% 9% no-repeat, linear-gradient(135deg, #1e1b4b 0%, #4c1d95 60%, #be185d 100%)',
	},
	studio: {
		before: 'radial-gradient(circle at 50% 46%, #a8957e 0 22%, transparent 23%), radial-gradient(ellipse at 50% 100%, #8a8072 0 30%, transparent 31%), #9c9488',
		after: 'radial-gradient(circle at 44% 38%, rgba(255,255,255,0.7) 0 5%, transparent 6%), radial-gradient(circle at 50% 46%, #fb7185 0 22%, transparent 23%), radial-gradient(ellipse at 50% 100%, #334155 0 30%, transparent 31%), radial-gradient(circle at 50% 40%, #fde68a 0%, #f59e0b 70%)',
	},
};

/* The stand-in page each preset is shown on. */
const SCENES = {
	'clean-compare': { page: '#f1f5f9', pane: 'room' },
	'renovation-reveal': { page: '#fafaf9', pane: 'room' },
	'website-redesign': { page: '#ffffff', pane: 'site' },
	'treatment-results': { page: '#fdf2f8', pane: 'studio' },
	
};

const RATIOS = { '16/9': 16 / 9, '4/3': 4 / 3, '1/1': 1, '3/4': 3 / 4 };

const filterOf = ( name, blur ) => ( {
	grayscale: 'grayscale(100%)',
	sepia: 'sepia(100%)',
	blur: `blur(${ blur || 4 }px)`,
	invert: 'invert(100%)',
	contrast: 'contrast(150%)',
}[ name ] || 'none' );

const Chevrons = ( { vertical } ) => (
	<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={ { transform: vertical ? 'rotate(90deg)' : 'none' } }>
		<polyline points="9 18 3 12 9 6" />
		<polyline points="15 18 21 12 15 6" />
	</svg>
);

/**
 * @param {Object} props
 * @param {string} props.presetKey  The preset the tile shows.
 * @param {Object} props.attributes The block as it would be after the preset.
 */
export const PresetArt = ( { presetKey, attributes: a } ) => {
	const scene = SCENES[ presetKey ] || SCENES[ 'clean-compare' ];
	const panes = PANES[ scene.pane ];
	const offset = 50;

	// FREE reads the FREE settings only; PRO overrides them, exactly as render.php does.
	let orientation = 'horizontal';
	let transition = 'slide';
	let handleStyle = 'classic';
	let pulse = 'none';
	let beforeFilter = 'none';
	let labelColor = '#ffffff';
	let labelBg = 'rgba(0,0,0,0.5)';
	let slant = 15;
	let badge = false;
	let reverse = false;
	let afterOverlayOpacity = 0;
	
	if ( 'color' === a.afterFilter ) {
		afterOverlayOpacity = Math.max( 0, Math.min( 1, a.afterOverlayOpacity ?? 0.4 ) );
	}
	const isHoriz = 'horizontal' === orientation;

	const ratio = RATIOS[ a.aspectRatio ] || 3 / 2;
	const blockW = Math.round( Math.min( BLOCK_MAX_W, BLOCK_H * ratio ) );

	const containerClasses = [
		'kh-ba-container',
		`kh-ba-${ orientation }`,
		`kh-ba-trans-${ transition }`,
		`kh-ba-handle-${ handleStyle }`,
		`kh-ba-divider-${ a.dividerStyle || 'solid' }`,
		a.hoverZoom ? 'has-hover-zoom' : '',
		a.containerShadow ? `has-shadow shadow-${ a.shadowStyle || 'soft' }` : '',
		badge ? 'has-cursor-badge' : '',
	].filter( Boolean ).join( ' ' );

	const containerStyle = {
		display: 'block',
		width: `${ blockW }px`,
		'--kh-ba-handle': a.handleColor || '#ffffff',
		'--kh-ba-icon-c': a.handleIconColor || '#333333',
		'--kh-ba-label-c': labelColor,
		'--kh-ba-label-bg': labelBg,
		'--kh-ba-overlay-c': '#000000',
		'--kh-ba-overlay-o': 0,
		'--kh-ba-a-overlay-c': a.afterOverlayColor || '#000000',
		'--kh-ba-a-overlay-o': afterOverlayOpacity,
		'--kh-ba-slant': `${ slant }deg`,
	};

	// The before layer's clip, as render.php prints it (Reverse Reveal is the author's: kept as stored).
	let layerStyle = { clipPath: reverse ? `inset(0 0 0 ${ offset }%)` : `inset(0 ${ 100 - offset }% 0 0)` };
	if ( 'fade' === transition ) {
		layerStyle = { clipPath: 'none', opacity: reverse ? offset / 100 : ( 100 - offset ) / 100 };
	} else if ( 'diagonal' === transition && isHoriz ) {
		layerStyle = { clipPath: reverse
			? `polygon(calc(${ offset }% + ${ slant }%) 0, 100% 0, 100% 100%, calc(${ offset }% - ${ slant }%) 100%)`
			: `polygon(0 0, calc(${ offset }% + ${ slant }%) 0, calc(${ offset }% - ${ slant }%) 100%, 0 100%)` };
	} else if ( ! isHoriz ) {
		layerStyle = { clipPath: reverse ? `inset(${ offset }% 0 0 0)` : `inset(0 0 ${ 100 - offset }% 0)` };
	}

	const showLabels = false !== a.showLabels;
	const beforeLabel = a.beforeLabel || __( 'Before', 'kinetichub' );
	const afterLabel = a.afterLabel || __( 'After', 'kinetichub' );
	const pane = ( background ) => <span style={ { display: 'block', width: '100%', height: '100%', background } } />;

	return (
		<PresetMiniRender width={ W } height={ H } background={ scene.page }>
			<span style={ { display: 'flex', alignItems: 'center', justifyContent: 'center', width: `${ W }px`, height: `${ H }px` } }>
				<span className={ containerClasses } style={ containerStyle } data-reverse={ reverse ? 'true' : 'false' }>
					<span className={ `kh-ba-inner has-aspect-ratio${ badge ? ' is-hovering' : '' }` } style={ { display: 'grid', aspectRatio: String( ratio ) } }>
						<span className="kh-ba-layer kh-ba-after">
							<span className="kh-ba-img-wrap" style={ { filter: filterOf( a.afterFilter, a.afterBlurIntensity ) } }>{ pane( panes.after ) }</span>
							<span className="kh-ba-overlay kh-ba-overlay-after" />
							{ showLabels && <span className="kh-ba-label kh-ba-label-after">{ afterLabel }</span> }
						</span>
						<span className="kh-ba-layer kh-ba-before" style={ layerStyle }>
							<span className="kh-ba-img-wrap" style={ { filter: filterOf( beforeFilter, a.blurIntensity ) } }>{ pane( panes.before ) }</span>
							<span className="kh-ba-overlay kh-ba-overlay-before" />
							{ showLabels && <span className="kh-ba-label kh-ba-label-before">{ beforeLabel }</span> }
						</span>
						{ badge && (
							<span className="kh-ba-cursor-badge" style={ { left: '70%', top: '30%', whiteSpace: 'nowrap' } }>{ a.cursorBadgeText || __( 'Compare', 'kinetichub' ) }</span>
						) }
						<span className="kh-ba-handle" style={ isHoriz ? { left: `${ offset }%`, top: 0 } : { left: 0, top: `${ offset }%` } }>
							<span className={ `kh-ba-circle pulse-${ pulse }` }>
								{ 'glass' === pulse && (
									<span style={ { position: 'absolute', inset: '-20px', background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', borderRadius: 'inherit', zIndex: -1 } } />
								) }
								{ 'classic' === handleStyle && <Chevrons vertical={ ! isHoriz } /> }
								{ 'text' === handleStyle && <span className="kh-ba-handle-text">{ __( 'Drag', 'kinetichub' ) }</span> }
							</span>
						</span>
					</span>
				</span>
			</span>
		</PresetMiniRender>
	);
};
