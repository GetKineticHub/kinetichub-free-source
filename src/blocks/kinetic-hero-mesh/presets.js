/**
 * Kinetic Hero Mesh - Visual Quick Presets (1.4.0 M9b, PLAN §3.4).
 *
 * Built on the shared preset model (components/PresetModel.js). A preset sets the scene: the
 * engine and its look, the overlay, the grain, and the hero's own background and text colour
 * (light scenes need dark text). Every setting stays editable and nothing records which
 * preset was used.
 *
 * It never writes what the author placed or decided (PROTECTED, enforced by the model and its
 * contract test): the inner blocks (not an attribute), the image, the image framing, heights,
 * vertical alignment, alignment, spacing and typography, visibility, and the visitor pause
 * control (D-M9b-3). Child blocks are never rewritten; a light scene says so when a child
 * carries its own light colour (index.js).
 *
 * Brand Aurora and Duotone Photo take their colours from the active theme palette when they
 * are applied (colors.js, D-M9b-4); their values are a function of that palette.
 *
 * Edition separation is build-time: the PRO presets and the PRO-only base settings are
 * not part of the FREE build, so a FREE preset never writes a PRO-only setting and a stored PRO
 * value stays stored.
 */
import { createPresetModel } from '../../components/PresetModel';
import { getThemePalette, pickDuotoneColor } from './colors';

export const PROTECTED = [
	'mediaId',
	'mediaUrl',
	'objectFit',
	'objectPosition',
	'parallaxEffect',
	'heroHeightDesktop',
	'heroHeightMobile',
	'contentAlign',
	'align',
	'hideOnMobile',
	'hideOnDesktop',
	'showPauseControl',
	'style.spacing',
	'style.typography',
];

export const PRESET_BASE = {
	bgMode: 'plexus',
	plexusColor: '#ffffff',
	plexusDensity: 80,
	plexusDistance: 150,
	plexusSpeed: 1.0,
	plexusInteraction: 'repel',
	plexusLineWidth: 1.0,
	plexusShape: 'circle',
	plexusParticleSize: 0,
	plexusLines: true,
	plexusMovement: 'drift',
	overlayStyle: 'solid',
	overlayColor: '#000000',
	overlayOpacity: 0.3,
	blendMode: 'normal',
	enableGrain: false,
	backgroundColor: undefined,
	textColor: undefined,
	style: { color: { background: undefined, text: '#ffffff' } },
	
};

/* Light scenes: dark text on a light hero, no tint over the page colour. */
const LIGHT = ( background ) => ( { style: { color: { background, text: '#0f172a' } }, overlayOpacity: 0 } );

export const PRESETS = {
	'midnight-network': {
		values: {
			plexusColor: 'rgba(191,219,254,0.7)',
			plexusDensity: 70,
			plexusDistance: 140,
			plexusSpeed: 0.8,
			overlayOpacity: 0.2,
			style: { color: { background: '#0a1633', text: '#ffffff' } },
		},
	},
	'quiet-corporate': {
		values: {
			plexusColor: 'rgba(203,213,225,0.7)',
			plexusDensity: 30,
			plexusDistance: 120,
			plexusSpeed: 0.3,
			plexusLineWidth: 0.5,
			plexusInteraction: 'none',
			overlayStyle: 'scrim-side',
			overlayColor: '#0b1220',
			overlayOpacity: 0.85,
			style: { color: { background: '#0b1220', text: '#ffffff' } },
		},
	},
	'paper-constellation': {
		values: {
			plexusColor: 'rgba(15,23,42,0.35)',
			plexusDensity: 45,
			plexusInteraction: 'constellation',
			...LIGHT( '#f8fafc' ),
		},
		light: true,
	},
	'signal-grid': {
		values: {
			plexusColor: '#10b981',
			plexusDensity: 100,
			plexusDistance: 180,
			plexusInteraction: 'attract',
			enableGrain: true,
			overlayOpacity: 0.15,
			style: { color: { background: '#050505', text: '#ffffff' } },
		},
	},
	'photo-scrim': {
		values: { bgMode: 'classic', overlayStyle: 'scrim-bottom', overlayOpacity: 0.7 },
		needsImage: true,
	},
	'duotone-photo': {
		values: () => ( { bgMode: 'classic', overlayColor: pickDuotoneColor( getThemePalette() ), blendMode: 'multiply', overlayOpacity: 0.6 } ),
		needsImage: true,
	},
	
};

export const presetModel = createPresetModel( {
	base: PRESET_BASE,
	presets: PRESETS,
	protectedKeys: PROTECTED,
} );
