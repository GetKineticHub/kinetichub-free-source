/**
 * Kinetic Switcher - Visual Quick Presets (1.4.0 SW3).
 *
 * The first production adopter of the shared preset model
 * (components/PresetModel.js). A preset writes presentation settings only:
 * never the mode, the panels or their ids, labels, images, captions, inner
 * blocks, the default panel, the selector name, the accent colour or the
 * native container styling (PROTECTED, enforced by the model and its contract
 * test).
 *
 * Bundles are the CF-SW0 approved set (G-SW), with the SW3 additions: Spec
 * Cards draws the Outline surface, Feature Strip shows the position counter,
 * Finish Picker the Elevated surface and Glass Stage the Stage Glow (PLAN
 * §H.3). Mode-aware: in Content Mode, presets that preview or switch on hover
 * select on click instead (hover never swaps reading content away), and
 * Editorial Index fades instead of sliding.
 *
 * Edition separation is build-time, as everywhere: the PRO presets and the
 * PRO-only base settings are not part of the FREE build, so a FREE preset never
 * writes a PRO-only setting and a stored PRO value stays stored.
 */
import { createPresetModel } from '../../components/PresetModel';

export const PROTECTED = [
	'mode',
	'defaultPanel',
	'ariaLabel',
	'accentColor',
	'showDescriptions',
	'showIcons',
	'mobileLayout',
	'mobilePosition',
	'mobileDescriptions',
	'heightMode',
	'resizeNotify',
	'zoomScale',
	'zoomFocal',
	'style',
];

export const PRESET_BASE = {
	selectorStyle: 'tabs',
	selectorPosition: 'top',
	selectorAlign: 'start',
	activation: 'click',
	transition: 'fade',
	captionPlacement: 'below',
	mediaRatio: '16/9',
	radius: 'soft',
	panelSurface: 'none',
	showPosition: false,
	
};

/**
 * In Content Mode a pointer-driven preset selects on click.
 *
 * @param {Object} values  The Media Mode bundle.
 * @param {Object} content Further Content Mode overrides.
 * @return {Function} The preset's values, per block attributes.
 */
const clickInContent =
	( values, content = {} ) =>
	( a ) =>
		a.mode === 'content'
			? { ...values, activation: 'click', ...content }
			: values;

export const PRESETS = {
	'clean-tabs': {
		values: {},
	},
	'pill-switch': {
		values: {
			selectorStyle: 'segmented',
			selectorAlign: 'center',
			mediaRatio: '16/10',
			radius: 'round',
			panelSurface: 'card',
		},
	},
	'spec-cards': {
		values: {
			selectorStyle: 'cards',
			selectorPosition: 'left',
			panelSurface: 'outline',
		},
	},
	'feature-strip': {
		values: clickInContent( {
			selectorStyle: 'cards',
			selectorPosition: 'bottom',
			selectorAlign: 'stretch',
			activation: 'hover',
			transition: 'instant',
			captionPlacement: 'overlay',
			mediaRatio: '21/9',
			radius: 'square',
			showPosition: true,
		} ),
	},
	
};

export const presetModel = createPresetModel( {
	base: PRESET_BASE,
	presets: PRESETS,
	protectedKeys: PROTECTED,
} );
