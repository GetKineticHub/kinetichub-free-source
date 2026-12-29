/**
 * Kinetic Comparison Table - looks (Visual Quick Presets) on the shared preset model.
 *
 * A look is styling only (PLAN §A.2): it writes `look`, `accentColor`, `density`
 * and returns the Style overrides to the look's own design (D-CT2: they are in the
 * base, so choosing a look resets them in one undo step, and any override makes the
 * picker read Custom). It never changes the presentation, the content, the prices,
 * the feature data, the visitor features or Visibility: those keys are PROTECTED,
 * and the shared model's adopter contract test enforces it.
 *
 * PRO looks are not part of the FREE build, so it cannot write them. A PRO
 * look stored on a block is kept in FREE and shown as Clean (D-CT4). M10e: eight
 * looks, each with its own identity in every presentation (style.scss).
 */
import { __ } from '@wordpress/i18n';
import { createPresetModel } from '../../components/PresetModel';

export const LOOK_BASE = {
	look: 'clean',
	accentColor: '',
	density: 'comfortable',
	surfaceColor: '',
	radius: undefined,
	borderWidth: undefined,
	borderColor: '',
	shadow: '',
	displayType: '',
};

export const PROTECTED = [
	'schemaVersion',
	'presentation',
	'columns',
	'variants',
	'defaultVariant',
	'rows',
	'caption',
	'captionVisible',
	'currencySymbol',
	'currencyPosition',
	'decimalSeparator',
	'thousandsSeparator',
	'tiersOrdered',
	'duelDefault',
	'mobileMode',
	'differencesToggle',
	'savingsBadge',
	'closingRow',
	'hoverFocus',
	'leaderMarks',
	'collapsibleGroups',
	'priceTransition',
	'columnPicker',
	'hideOnMobile',
	'hideOnDesktop',
];

const LOOKS = {
	clean: { values: { look: 'clean' } },
	'split-contrast': { values: { look: 'split-contrast' } },
	'editorial-minimal': { values: { look: 'editorial-minimal' } },
	'spec-sheet': { values: { look: 'spec-sheet', density: 'compact' } },
	
};

export const PRESET_MODEL = createPresetModel( {
	base: LOOK_BASE,
	presets: LOOKS,
	protectedKeys: PROTECTED,
} );
export const presetModel = PRESET_MODEL;

/**
 * Tile labels.
 *
 * @return {Object} key -> translated label.
 */
export const presetLabels = () => {
	const labels = {
		clean: __( 'Clean', 'kinetichub' ),
		'split-contrast': __( 'Split Contrast', 'kinetichub' ),
		'editorial-minimal': __( 'Editorial Minimal', 'kinetichub' ),
		'spec-sheet': __( 'Spec Sheet', 'kinetichub' ),
	};
	
	return labels;
};

/**
 * The note shown while a look is chosen.
 *
 * @return {Object} key -> translated note.
 */
export const presetNotes = () => {
	const notes = {
		clean: __(
			'Soft panels in your theme’s colours, with an accent ring and glow on the recommended plan.',
			'kinetichub'
		),
		'split-contrast': __(
			'Two-tone: a contrasting header band, and the recommended plan as a solid accent panel.',
			'kinetichub'
		),
		'editorial-minimal': __(
			'Rules and serif type only, no boxes; buttons read as text links. Suits dark themes too.',
			'kinetichub'
		),
		'spec-sheet': __(
			'A compact datasheet: full grid lines, zebra rows and monospaced values.',
			'kinetichub'
		),
	};
	
	return notes;
};
