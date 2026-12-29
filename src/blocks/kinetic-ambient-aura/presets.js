/**
 * Kinetic Ambient Aura - Visual Quick Presets (1.4.0 M4c).
 *
 * Built on the shared preset model (components/PresetModel.js). A preset sets
 * the effect and its look: Glow or Texture, which texture, its intensity and
 * (PRO) its blend, or the glow's strength, reach and softness. Every setting
 * stays editable afterwards and nothing records which preset was used.
 *
 * It never writes what the author placed or chose for the page (PROTECTED,
 * enforced by the model and its contract test): the glow colour, where the
 * glow sits and its layer, mobile handling, the texture's coverage (Section or
 * Page), the custom texture image and its tile size, or the visitor pause
 * control. A custom image therefore survives any preset: choose Custom Texture
 * Image again and it is still there.
 *
 * Edition separation is build-time, as everywhere: the PRO presets and the
 * PRO-only base settings are not part of the FREE build, so a FREE preset never
 * writes a PRO-only setting and a stored PRO value stays stored.
 */
import { createPresetModel } from '../../components/PresetModel';

export const PROTECTED = [
	'color',
	'positionType',
	'offsetX',
	'offsetY',
	'zIndex',
	'mobileBehavior',
	'disableBlendMobile',
	'textureScope',
	'textureImageId',
	'textureSize',
	'showPauseControl',
];

export const PRESET_BASE = {
	effect: 'glow',
	opacity: 0.15,
	spread: 800,
	falloff: 70,
	texture: 'grain',
	textureIntensity: 40,
	
};

export const PRESETS = {
	'ambient-glow': {
		values: {},
	},
	'cinematic-grain': {
		values: { effect: 'texture', texture: 'grain', textureIntensity: 55 },
	},
	'minimal-noise': {
		values: { effect: 'texture', texture: 'noise', textureIntensity: 22 },
	},
	'dark-atmosphere': {
		values: { effect: 'texture', texture: 'noise', textureIntensity: 65 },
	},
	
};

export const presetModel = createPresetModel( {
	base: PRESET_BASE,
	presets: PRESETS,
	protectedKeys: PROTECTED,
} );
