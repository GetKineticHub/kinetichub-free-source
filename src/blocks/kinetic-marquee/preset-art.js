/**
 * Kinetic Marquee - Quick Preset labels, notes and tile art (1.4.0 M8).
 *
 * Every tile is the marquee's real markup (the classes and custom properties
 * render.php prints), styled by the block's own stylesheet and drawn through
 * the shared PresetMiniRender over a small stand-in page. The stand-in logos
 * and photographs are local SVG images written into the bundle as data: URLs:
 * nothing is requested, there is no link and nothing is focusable.
 *
 * Tile-only adjustments, none of which changes the preset's look:
 *  - the track is drawn at its first frame (js-anim-active, the class view.js
 *    adds when it takes over the motion, keeps the stylesheet's keyframes off);
 *  - the block is drawn 440 px wide on a 480 px stage, so a container shadow
 *    is not cut off by the tile edge;
 *  - with Active Center Highlight, the item nearest the middle is marked as
 *    view.js would mark it;
 *  - text presets show short stand-in words, logo presets stand-in logos, and
 *    the gallery presets stand-in photographs; the author's own items are
 *    never drawn in a tile;
 *  - pause or slow down on hover, sibling blur and the hover lift are
 *    behaviours: the notes describe them, a still tile cannot show them.
 */
import { __ } from '@wordpress/i18n';
import { PresetMiniRender } from '../../components/PresetPicker';

const W = 480;
const H = 300;
const BLOCK_W = 440;

export const presetLabels = () => ( {
	'trusted-by': __( 'Trusted By', 'kinetichub' ),
	'logo-cards': __( 'Logo Cards', 'kinetichub' ),
	'spotlight-reel': __( 'Spotlight Reel', 'kinetichub' ),
	'logo-wall': __( 'Logo Wall', 'kinetichub' ),
	'news-ticker': __( 'News Ticker', 'kinetichub' ),
	
} );

/** What each preset is for, shown while it is chosen. */
export const presetNotes = () => ( {
	'trusted-by': __( 'Small frameless logos drifting slowly between faded edges, stopping when the pointer rests on one: the client bar under a hero.', 'kinetichub' ),
	'logo-cards': __( 'Each logo on its own white rounded card with a soft shadow, lifting a little under the pointer: partners and sponsors.', 'kinetichub' ),
	'spotlight-reel': __( 'Large dark cards moving slowly, with the card passing through the middle enlarged: a portfolio or product reel.', 'kinetichub' ),
	'logo-wall': __( 'No motion: every logo wraps into centred rows, a still client wall that needs no pause control.', 'kinetichub' ),
	'news-ticker': __( 'Bold uppercase text items with dots between them, moving quickly and stopping under the pointer: announcements, offers or “as seen in”. Add text items for this preset.', 'kinetichub' ),
	
} );

const svgUrl = ( w, h, body ) => `data:image/svg+xml,${ encodeURIComponent( `<svg xmlns="http://www.w3.org/2000/svg" width="${ w }" height="${ h }" viewBox="0 0 ${ w } ${ h }">${ body }</svg>` ) }`;

/* Stand-in logos: a mark and a wordmark bar, in different proportions and colours. */
const LOGO_DEFS = [
	{ r: 2.6, color: '#2563eb', mark: 'circle' },
	{ r: 1, color: '#f97316', mark: 'square' },
	{ r: 3.1, color: '#16a34a', mark: 'triangle' },
	{ r: 2.1, color: '#7c3aed', mark: 'ring' },
	{ r: 1.5, color: '#dc2626', mark: 'circle' },
	{ r: 2.8, color: '#0891b2', mark: 'square' },
	{ r: 2.3, color: '#ca8a04', mark: 'ring' },
	{ r: 1.8, color: '#db2777', mark: 'triangle' },
];

const markOf = ( mark, color ) => ( {
	circle: `<circle cx="20" cy="20" r="13" fill="${ color }"/>`,
	square: `<rect x="8" y="8" width="24" height="24" rx="5" fill="${ color }"/>`,
	triangle: `<path d="M20 6 34 32H6Z" fill="${ color }"/>`,
	ring: `<circle cx="20" cy="20" r="11" fill="none" stroke="${ color }" stroke-width="6"/>`,
}[ mark ] );

const LOGOS = LOGO_DEFS.map( ( d ) => {
	const w = Math.round( 40 * d.r );
	const word = d.r > 1.3 ? `<rect x="42" y="14" width="${ w - 48 }" height="12" rx="6" fill="#1f2937" fill-opacity="0.82"/>` : '';
	return { r: w / 40, url: svgUrl( w, 40, markOf( d.mark, d.color ) + word ) };
} );

/* Stand-in photographs: sky, hills and a sun, 3:2. */
const PHOTO_DEFS = [
	[ '#93c5fd', '#1d4ed8', '#15803d', '#fde68a' ],
	[ '#fdba74', '#9a3412', '#78350f', '#fff7ed' ],
	[ '#c4b5fd', '#4c1d95', '#1e1b4b', '#fbcfe8' ],
	[ '#99f6e4', '#0f766e', '#134e4a', '#ecfeff' ],
	[ '#fecaca', '#b91c1c', '#7f1d1d', '#fef3c7' ],
];
const PHOTOS = PHOTO_DEFS.map( ( [ sky, hill, far, sun ], i ) => ( {
	r: 1.5,
	url: svgUrl( 60, 40, `<defs><linearGradient id="s${ i }" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ sky }"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs><rect width="60" height="40" fill="url(#s${ i })"/><circle cx="44" cy="13" r="6" fill="${ sun }"/><path d="M0 30 18 17 32 27 44 20 60 29V40H0Z" fill="${ far }"/><path d="M0 34 14 27 30 33 46 26 60 33V40H0Z" fill="${ hill }"/>` ),
} ) );

const WORDS = {
	'news-ticker': [ __( 'New release', 'kinetichub' ), __( 'Free shipping', 'kinetichub' ), __( 'Live event', 'kinetichub' ), __( 'Now open', 'kinetichub' ) ],
	
};

/* The stand-in page each preset is shown on, and what it carries. */
const SCENES = {
	'trusted-by': { page: '#ffffff', items: 'logos' },
	'logo-cards': { page: '#f1f5f9', items: 'logos' },
	'spotlight-reel': { page: '#e2e8f0', items: 'photos' },
	'logo-wall': { page: '#ffffff', items: 'logos' },
	'news-ticker': { page: '#fffbeb', items: 'words', color: '#1c1917' },
	
};

const SEPARATOR_GLYPHS = { dot: '•', slash: '/', star: '✦' };

/* Mirrors render.php: the darker or lighter text tone for a hex card colour. */
const frameTextColor = ( hex ) => {
	if ( typeof hex !== 'string' || ! /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test( hex ) ) {
		return '';
	}
	let h = hex.slice( 1 );
	if ( h.length === 3 ) {
		h = h.split( '' ).map( ( c ) => c + c ).join( '' );
	}
	const lum = ( rgb ) => {
		const c = rgb.map( ( v ) => {
			const s = v / 255;
			return s <= 0.03928 ? s / 12.92 : Math.pow( ( s + 0.055 ) / 1.055, 2.4 );
		} );
		return 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];
	};
	const bg = lum( [ parseInt( h.slice( 0, 2 ), 16 ), parseInt( h.slice( 2, 4 ), 16 ), parseInt( h.slice( 4, 6 ), 16 ) ] );
	const dark = lum( [ 15, 23, 42 ] );
	return ( bg + 0.05 ) / ( dark + 0.05 ) >= 1.05 / ( bg + 0.05 ) ? '#0f172a' : '#ffffff';
};

/**
 * @param {Object} props
 * @param {string} props.presetKey  The preset the tile shows.
 * @param {Object} props.attributes The block as it would be after the preset.
 */
export const PresetArt = ( { presetKey, attributes: a } ) => {
	const scene = SCENES[ presetKey ] || SCENES[ 'trusted-by' ];

	// FREE reads the FREE settings only; PRO overrides them, exactly as render.php does.
	let gap = 50;
	let maxW = 0;
	let grayscale = false;
	let idleOpacity = false;
	let frameShadow = 'soft';
	let containerShadow = false;
	let shadowStyle = 'soft';
	let outline = false;
	let accentN = 0;
	let accentColor = '#10b981';
	

	const words = 'words' === scene.items ? WORDS[ presetKey ] || WORDS[ 'news-ticker' ] : null;
	const media = 'photos' === scene.items ? PHOTOS : LOGOS;
	// The still grid wraps at the stage's 440 px exactly as the block would; its five most
	// compact stand-ins make two centred rows (3 + 2) that fit the 300 px stage.
	const originals = words || ( 'logo-wall' === presetKey ? [ 1, 4, 7, 3, 6 ].map( ( i ) => LOGOS[ i ] ) : media.slice( 0, 6 ) );
	const hasText = !! words;
	const moving = false !== a.autoMotion;
	const grid = ! moving && 'grid' === a.staticLayout;
	const frames = !! a.showFrame;
	const h = a.itemHeight || 120;
	const glyph = SEPARATOR_GLYPHS[ a.separator ] || '';

	// The track as render.php builds it: two passes of the originals are plenty for a
	// 440 px stage; a still marquee shows the originals once.
	const items = moving ? [ ...originals, ...originals ] : originals;

	// Active Center Highlight marks the item nearest the middle, as view.js does.
	let centre = -1;
	if ( a.highlightActiveCenter && moving && ! hasText ) {
		const inset = frames ? 32 : 0;
		let x = 0;
		let best = Infinity;
		items.forEach( ( item, i ) => {
			let w = Math.max( 1, h - inset ) * item.r;
			if ( maxW ) {
				w = Math.min( w, maxW );
			}
			w += frames ? 52 : 0;
			const d = Math.abs( x + w / 2 - BLOCK_W / 2 );
			if ( d < best ) {
				best = d;
				centre = i;
			}
			x += w + gap;
		} );
	}

	const containerClasses = [
		'kh-mq-marquee-container',
		'js-anim-active',
		moving ? '' : 'kh-mq-static',
		a.pauseOnHover ? 'is-pause-hover' : '',
		a.hoverSlowDown ? 'is-slow-hover' : '',
		a.liftEffect ? 'has-lift-effect' : '',
		frames ? 'has-frames' : '',
		a.highlightActiveCenter ? 'has-active-center-highlight' : '',
		a.siblingBlur ? 'has-sibling-blur' : '',
		grid ? 'kh-mq-static-grid' : '',
		hasText ? 'has-text-items' : '',
		hasText && 'uppercase' === a.textTransform ? 'has-text-uppercase' : '',
		glyph ? 'has-separator' : '',
		hasText && outline ? 'has-text-outline' : '',
		grayscale ? 'has-grayscale' : '',
		idleOpacity ? 'has-idle-opacity' : '',
		containerShadow ? `has-shadow shadow-${ shadowStyle }` : '',
	].filter( Boolean ).join( ' ' );

	const containerStyle = {
		display: 'block',
		width: `${ BLOCK_W }px`,
		color: scene.color,
		'--kh-mq-h': `${ h }px`,
		'--kh-mq-h-mob': `${ h }px`,
		'--kh-mq-gap': `${ gap }px`,
		'--kh-mq-frame-bg': a.frameBg || '#ffffff',
		'--kh-mq-frame-rad': `${ a.frameRadius ?? 12 }px`,
		'--kh-mq-max-w': maxW ? `${ maxW }px` : 'none',
		'--kh-mq-blur': `${ a.siblingBlurIntensity || 3 }px`,
	};
	if ( hasText ) {
		containerStyle[ '--kh-mq-text-size' ] = `${ a.textSize || 32 }px`;
		containerStyle[ '--kh-mq-text-weight' ] = a.textWeight || '600';
		const fg = frames ? frameTextColor( a.frameBg || '#ffffff' ) : '';
		if ( fg ) {
			containerStyle[ '--kh-mq-frame-fg' ] = fg;
		}
		if ( accentN ) {
			containerStyle[ '--kh-mq-accent' ] = accentColor;
		}
	}

	const frameCls = frames ? `kh-mq-marquee-frame shadow-${ frameShadow }` : '';

	return (
		<PresetMiniRender width={ W } height={ H } background={ scene.page }>
			<span style={ { display: 'flex', alignItems: 'center', justifyContent: 'center', width: `${ W }px`, height: `${ H }px` } }>
				<span className={ containerClasses } style={ containerStyle }>
					<span className={ `kh-mq-marquee-inner${ a.edgeFade ? ' has-edge-fade' : '' }` } style={ { display: 'flex' } }>
						<span className="kh-mq-marquee-track" style={ { display: 'flex' } }>
							<span className="kh-mq-marquee-group" style={ { display: 'flex' } }>
								{ items.map( ( item, i ) => {
									const origin = i % originals.length;
									const accent = hasText && accentN > 0 && ( origin + 1 ) % accentN === 0;
									const cls = [ 'kh-mq-marquee-item', hasText ? 'is-text' : '', accent ? 'is-accent' : '', i === centre ? 'is-center-active' : '' ].filter( Boolean ).join( ' ' );
									return (
										<span key={ i } className={ cls } style={ { display: 'flex' } }>
											<span className="kh-mq-marquee-item-inner" style={ { display: 'block' } }>
												{ /* The stylesheet gives this wrapper its height as `> div`; a tile is spans only, so the same height is set here. */ }
												<span className={ frameCls } style={ { display: frames ? 'flex' : 'block', height: hasText ? 'auto' : '100%' } }>
													{ hasText
														? <span className="kh-mq-text">{ item }</span>
														: <img src={ item.url } alt="" width={ Math.round( 40 * item.r ) } height={ 40 } draggable={ false } /> }
												</span>
											</span>
											{ glyph && <span className="kh-mq-sep">{ glyph }</span> }
										</span>
									);
								} ) }
							</span>
						</span>
					</span>
				</span>
			</span>
		</PresetMiniRender>
	);
};
