/**
 * Kinetic Scroll Divider - Visual Quick Presets (1.4.0 M5).
 *
 * Built on the shared preset model (components/PresetModel.js). A preset sets
 * the divider's look: line color, opacity, thickness, width and style, its
 * draw animation, glow and center element, and in PRO the gradient, line
 * shape, scroll engine, timing curves and badge. Every setting stays editable
 * afterwards and nothing records which preset was used.
 *
 * It never writes what the author decided for the page (PROTECTED, enforced
 * by the model and its contract test): the label text, the alignment and the
 * vertical spacing, device visibility, mobile handling, reduced-motion
 * behaviour and the trigger offset. A label preset on a divider without text
 * asks for the text instead of inventing it.
 *
 * Edition separation is build-time, as everywhere: the PRO presets and the
 * PRO-only base settings are not part of the FREE build, so a FREE preset
 * never writes a PRO-only setting and a stored PRO value stays stored.
 */
import { createPresetModel } from '../../components/PresetModel';

export const PROTECTED = [
	'centerText',
	'alignment',
	'spacingPreset',
	'visibility',
	'mobileBehavior',
	'mobileWidthPercent',
	'staticOnMobile',
	'reducedMotionBehavior',
	'triggerOffset',
];

export const PRESET_BASE = {
	lineColor: '#10b981',
	lineOpacity: 1,
	thickness: 2,
	widthPercent: 100,
	borderStyle: 'solid',
	animStyle: 'draw-center',
	duration: 1.2,
	glowEffect: true,
	centerMode: 'none',
	centerIcon: 'diamond',
	centerIconSize: 20,
	centerTextSize: 14,
	centerTextUppercase: false,
	centerColor: '',
	centerGap: 16,
	
};

export const PRESETS = {
	'editorial-rule': {
		values: { lineColor: '#94a3b8', lineOpacity: 0.7, thickness: 1, animStyle: 'fade-in', glowEffect: false },
	},
	'section-ornament': {
		values: { lineColor: '#a1866f', thickness: 1, widthPercent: 40, duration: 1.4, glowEffect: false, centerMode: 'icon', centerIcon: 'diamond', centerIconSize: 14, centerGap: 14 },
	},
	'chapter-label': {
		needs: 'text',
		values: { lineColor: '#64748b', thickness: 3, borderStyle: 'dotted', glowEffect: false, centerMode: 'text', centerTextSize: 12, centerTextUppercase: true, centerGap: 20 },
	},
	'neon-pulse': {
		values: { thickness: 3 },
	},
	'double-rule': {
		values: { lineColor: '#475569', thickness: 1, widthPercent: 60, borderStyle: 'double', glowEffect: false },
	},
	
};

export const presetModel = createPresetModel( {
	base: PRESET_BASE,
	presets: PRESETS,
	protectedKeys: PROTECTED,
} );
