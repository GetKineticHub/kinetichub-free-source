/**
 * Kinetic Before/After - Visual Quick Presets (1.4.0 M7).
 *
 * Built on the shared preset model (components/PresetModel.js), on the
 * block's existing attributes only: 1.4.0 adds no Before/After feature
 * (PLAN §B.2). A preset sets how the comparison looks and moves: the crop
 * ratio, the divider line, the handle colours, the container shadow, hover
 * zoom, the intro and whether the labels hide while dragging, and in PRO the
 * reveal (orientation, diagonal or fade), the handle shape and pulse, the
 * before-image treatment, the label colours, the mobile crop and the
 * interaction addons. Every setting stays editable afterwards and nothing
 * records which preset was used.
 *
 * It never writes what the author decided about the content (PROTECTED,
 * enforced by the model and its contract test): the two images and their alt
 * text, the label text and whether labels are shown, the cursor badge text,
 * the start position, the reverse direction, the after-image treatment
 * (filter, blur, colour wash), click to move, hide labels on mobile, the
 * full-width breakout, device visibility and the native border and spacing
 * styles (the block alignment is a support attribute no bundle can write).
 *
 * Colours with transparency are written as 8-digit hex (#rrggbbaa), never
 * rgba(): core's style sanitising drops an rgba() custom property from the
 * block wrapper, so an rgba label background would show in the editor and
 * fall back to the default on the page (pre-existing, recorded for 1.5.0).
 *
 * Edition separation is build-time, as everywhere: the PRO presets and the
 * PRO-only base settings are not part of the FREE build, so a FREE preset
 * never writes a PRO-only setting and a stored PRO value stays stored.
 */
import { createPresetModel } from '../../components/PresetModel';

export const PROTECTED = [
	'beforeImage',
	'afterImage',
	'beforeLabel',
	'afterLabel',
	'showLabels',
	'cursorBadgeText',
	'initialOffset',
	'reverseReveal',
	'afterFilter',
	'afterBlurIntensity',
	'afterOverlayColor',
	'afterOverlayOpacity',
	'clickToMove',
	'hideLabelsMobile',
	'forceFullWidth',
	'hideOnMobile',
	'hideOnDesktop',
	'style.border',
	'style.spacing',
];

export const PRESET_BASE = {
	aspectRatio: 'auto',
	dividerStyle: 'solid',
	handleColor: '#ffffff',
	handleIconColor: '#333333',
	containerShadow: true,
	shadowStyle: 'soft',
	hoverZoom: false,
	autoPlayIntro: true,
	hideLabelsOnMove: true,
	
};

export const PRESETS = {
	'clean-compare': {
		values: {
			aspectRatio: '16/9',
			handleIconColor: '#111827',
		},
	},
	'renovation-reveal': {
		values: {
			aspectRatio: '4/3',
			dividerStyle: 'neon',
			handleColor: '#f59e0b',
			handleIconColor: '#1c1917',
			hoverZoom: true,
		},
	},
	'website-redesign': {
		values: {
			aspectRatio: '16/9',
			dividerStyle: 'gradient',
			handleColor: '#0f172a',
			handleIconColor: '#ffffff',
			containerShadow: false,
		},
	},
	'treatment-results': {
		values: {
			aspectRatio: '1/1',
			handleIconColor: '#be185d',
			shadowStyle: 'float',
			hideLabelsOnMove: false,
		},
	},
	
};

export const presetModel = createPresetModel( {
	base: PRESET_BASE,
	presets: PRESETS,
	protectedKeys: PROTECTED,
} );
