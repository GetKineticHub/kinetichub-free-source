/**
 * Kinetic Audio Player - Visual Quick Presets (1.4.0 M6).
 *
 * Built on the shared preset model (components/PresetModel.js). A preset sets
 * how the player looks and where it sits: the layout (bar or circle) and its
 * size, the colours, corner radius and padding, the time read-out, the
 * waveform bars and the container shadow, and in PRO the sticky / floating
 * placement and its shape, the glow, the bar shape and the magnetic hover.
 * Every setting stays editable afterwards and nothing records which preset was
 * used.
 *
 * It never writes what the author decided about the content or about how the
 * listener may use the player (PROTECTED, enforced by the model and its
 * contract test): the audio file, title, artist, cover and transcript; the
 * preload strategy, remember position, pause on tab switch, download, seeking
 * (seekbar and mobile seek), volume, and whether the speed and skip buttons
 * are shown; the block alignment, device visibility and entrance animation.
 *
 * Edition separation is build-time, as everywhere: the PRO presets and the
 * PRO-only base settings are not part of the FREE build, so a FREE preset
 * never writes a PRO-only setting and a stored PRO value stays stored.
 */
import { createPresetModel } from '../../components/PresetModel';

export const PROTECTED = [
	'audioUrl',
	'text',
	'subtitle',
	'coverUrl',
	'coverId',
	'transcript',
	'blockId',
	'preloadStrategy',
	'rememberPosition',
	'pauseOnTabSwitch',
	'allowDownload',
	'enableSeekbar',
	'disableMobileSeek',
	'enableVolume',
	'showSpeed',
	'showSkip',
	'align',
	'hideOnMobile',
	'hideOnDesktop',
	'entranceAnimation',
	'entranceDelay',
];

export const PRESET_BASE = {
	playerLayout: 'extended',
	compactSize: 160,
	timeDisplayMode: 'elapsed',
	showWaveform: true,
	bgColor: '#111111',
	textColor: '#ffffff',
	accentColor: '#10b981',
	progressColor: 'rgba(255,255,255,0.15)',
	borderRadius: 50,
	paddingV: 16,
	paddingH: 32,
	containerShadow: false,
	shadowStyle: 'soft',
	
};

export const PRESETS = {
	'podcast-bar': {
		values: {
			bgColor: '#0f172a',
			textColor: '#f8fafc',
			accentColor: '#f59e0b',
			progressColor: 'rgba(245,158,11,0.18)',
			borderRadius: 14,
			paddingV: 18,
			paddingH: 24,
			timeDisplayMode: 'remaining',
			containerShadow: true,
			shadowStyle: 'elegant',
		},
	},
	'article-narration': {
		values: {
			bgColor: '#f1f5f9',
			textColor: '#0f172a',
			accentColor: '#1d4ed8',
			progressColor: 'rgba(29,78,216,0.12)',
			borderRadius: 8,
			paddingV: 12,
			paddingH: 20,
			timeDisplayMode: 'total',
			showWaveform: false,
		},
	},
	'voice-note': {
		values: {
			playerLayout: 'compact',
			compactSize: 96,
			bgColor: '#052e16',
			textColor: '#f0fdf4',
			accentColor: '#22c55e',
			progressColor: 'rgba(34,197,94,0.35)',
			containerShadow: true,
			shadowStyle: 'soft',
		},
	},
	'minimal-line': {
		values: {
			bgColor: 'rgba(0,0,0,0)',
			textColor: 'currentColor',
			accentColor: '#64748b',
			progressColor: '#64748b',
			borderRadius: 0,
			paddingV: 8,
			paddingH: 10,
			showWaveform: false,
		},
	},
	
};

export const presetModel = createPresetModel( {
	base: PRESET_BASE,
	presets: PRESETS,
	protectedKeys: PROTECTED,
} );
