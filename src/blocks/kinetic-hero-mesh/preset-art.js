/**
 * Kinetic Hero Mesh - preset tile art, labels and notes (1.4.0 M9b).
 *
 * Tile art is a small WebP captured from the real frontend render of each scene (PLAN §3.2:
 * canvas and WebGL scenes cannot be drawn by a CSS mini-render). The photo scenes use an
 * original abstract stand-in image, not a third-party photograph (D-M9b-6). PRO tiles and
 * their imports are not part of the FREE build, so the FREE bundle neither ships nor references them.
 */
import { __ } from '@wordpress/i18n';
import { PresetThumbnail } from '../../components/PresetPicker';

import thumbMidnightNetwork from './preset-thumbs/midnight-network.webp';
import thumbQuietCorporate from './preset-thumbs/quiet-corporate.webp';
import thumbPaperConstellation from './preset-thumbs/paper-constellation.webp';
import thumbSignalGrid from './preset-thumbs/signal-grid.webp';
import thumbPhotoScrim from './preset-thumbs/photo-scrim.webp';
import thumbDuotonePhoto from './preset-thumbs/duotone-photo.webp';


const THUMBS = {
	'midnight-network': [ thumbMidnightNetwork, '#0a1633' ],
	'quiet-corporate': [ thumbQuietCorporate, '#0b1220' ],
	'paper-constellation': [ thumbPaperConstellation, '#f8fafc' ],
	'signal-grid': [ thumbSignalGrid, '#050505' ],
	'photo-scrim': [ thumbPhotoScrim, '#3b2741' ],
	'duotone-photo': [ thumbDuotonePhoto, '#2e2457' ],
	
};

export const PresetArt = ( { presetKey } ) => {
	const [ src, background ] = THUMBS[ presetKey ] || [ '', '#e5e7eb' ];
	return <PresetThumbnail src={ src } width={ 16 } height={ 9 } background={ background } />;
};

export const presetLabels = () => ( {
	'midnight-network': __( 'Midnight Network', 'kinetichub' ),
	'quiet-corporate': __( 'Quiet Corporate', 'kinetichub' ),
	'paper-constellation': __( 'Paper Constellation', 'kinetichub' ),
	'signal-grid': __( 'Signal Grid', 'kinetichub' ),
	'photo-scrim': __( 'Photo Scrim', 'kinetichub' ),
	'duotone-photo': __( 'Duotone Photo', 'kinetichub' ),
	
} );

export const presetNotes = () => ( {
	'midnight-network': __( 'A navy network of soft white nodes that move away from the pointer. For software and technology launches.', 'kinetichub' ),
	'quiet-corporate': __( 'Sparse, slow hairline nodes on deep slate that ignore the pointer, with a side scrim behind the text. For consulting and finance.', 'kinetichub' ),
	'paper-constellation': __( 'A light page with slate nodes; the pointer draws constellation lines. Sets dark text on the hero.', 'kinetichub' ),
	'signal-grid': __( 'A dense green network on black that gathers around the pointer, with film grain. For developer tools and gaming.', 'kinetichub' ),
	'photo-scrim': __( 'Your image as a still background, darkened towards the bottom so a headline there stays readable.', 'kinetichub' ),
	'duotone-photo': __( 'Your image multiplied with a colour from your theme palette, for a duotone campaign look.', 'kinetichub' ),
	
} );
