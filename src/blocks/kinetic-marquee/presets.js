/**
 * Kinetic Marquee - Visual Quick Presets (1.4.0 M8).
 *
 * Built on the shared preset model (components/PresetModel.js). A preset sets
 * how the marquee looks and moves: speed, item height, card frames, edge fade,
 * hover lift and pause, the centre highlight, the still logo grid, and the text
 * size, weight, case and separators; in PRO also the spacing, frame shadow,
 * sibling blur, slow-down, grayscale and idle fading, the width cap, the
 * container shadow style, and outline and accent text. Every setting stays
 * editable afterwards and nothing records which preset was used.
 *
 * It never writes what the author decided about the content (PROTECTED,
 * enforced by the model and its contract test): the items themselves (images,
 * text, descriptions, links, attachment ids, their order and number), new-tab
 * links, the direction (the dual-row logo river relies on it), the mobile item
 * height and the progress rail side, the entrance, device visibility, the
 * container shadow colours, softness and opacity, and the block's own colours,
 * border, spacing and alignment.
 *
 * Logo Wall turns Auto Motion off; every other preset turns it back on, because
 * Auto Motion is part of the base like every other preset-controlled setting.
 *
 * Edition separation is build-time, as everywhere: the PRO presets and the
 * PRO-only base settings are not part of the FREE build, so a FREE preset never
 * writes a PRO-only setting and a stored PRO value stays stored.
 */
import { createPresetModel } from '../../components/PresetModel';

export const PROTECTED = [
	'images',
	'openInNewTab',
	'reverseDirection',
	'mobileItemHeight',
	'progressRailPosition',
	'entranceAnimation',
	'entranceDelay',
	'hideOnMobile',
	'hideOnDesktop',
	'shadowColor',
	'hoverShadowColor',
	'shadowSoftness',
	'mobileShadowSoftness',
	'shadowOpacity',
	'hoverShadowOpacity',
	'align',
	'style',
];
// The colour supports' own keys (backgroundColor, textColor, gradient, borderColor) are
// not block.json attributes, so they cannot be listed here; no bundle can write them
// either, because nothing outside the base is ever written.

export const PRESET_BASE = {
	autoMotion: true,
	staticLayout: 'row',
	speed: 30,
	itemHeight: 120,
	pauseOnHover: true,
	hoverSlowDown: false,
	edgeFade: true,
	liftEffect: true,
	showFrame: true,
	frameBg: '#ffffff',
	frameRadius: 12,
	highlightActiveCenter: false,
	siblingBlur: false,
	siblingBlurIntensity: 3,
	showProgressRail: false,
	showInteractionIndicator: false,
	textSize: 32,
	textWeight: '600',
	textTransform: 'none',
	separator: 'none',
	
};

export const PRESETS = {
	'trusted-by': {
		values: {
			showFrame: false,
			itemHeight: 56,
			speed: 45,
			liftEffect: false,
		},
	},
	'logo-cards': {
		values: {
			itemHeight: 110,
			frameRadius: 16,
			speed: 40,
		},
	},
	'spotlight-reel': {
		values: {
			frameBg: '#0f172a',
			frameRadius: 20,
			itemHeight: 160,
			speed: 70,
			highlightActiveCenter: true,
		},
	},
	'logo-wall': {
		values: {
			autoMotion: false,
			staticLayout: 'grid',
			showFrame: false,
			itemHeight: 64,
		},
	},
	'news-ticker': {
		needs: 'text',
		values: {
			showFrame: false,
			itemHeight: 40,
			speed: 25,
			liftEffect: false,
			textSize: 20,
			textWeight: '700',
			textTransform: 'uppercase',
			separator: 'dot',
		},
	},
	
};

export const presetModel = createPresetModel( {
	base: PRESET_BASE,
	presets: PRESETS,
	protectedKeys: PROTECTED,
} );
