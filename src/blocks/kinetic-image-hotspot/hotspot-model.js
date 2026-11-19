/**
 * Kinetic Image Hotspot - Model
 *
 * The editor's copy of every decision render.php makes, so the canvas draws
 * the same classes and custom properties the frontend does. Each function
 * names its PHP twin; change both together.
 *
 * Storage rules (shared with render.php):
 *
 * - `hotspots` is an array of plain objects. Every item carries a stable `id`
 *   that never depends on its position, and `x` / `y` as percentages of the
 *   image, 0-100. Pixel positions are never stored.
 * - Optional per-hotspot fields (marker, color, size, url, linkText, newTab)
 *   are stored only when set; an absent field inherits the block setting.
 * - Reading never rewrites anything. The editor only writes in response to an
 *   author's action, and then changes only the hotspot that action touched,
 *   keeping any field it does not know about -- a value saved by a newer or
 *   larger edition survives an edit here.
 *
 * Presets are a stored style key, not a bundle of attributes: switching one
 * restyles the callouts and the markers' treatment and never rewrites
 * another setting. A marker setting left unset follows the preset; a set one
 * wins over it. New presets (FREE or PRO) are one entry in PRESET_DEFAULTS
 * here, one in kinetichub_hs_options() in render.php, and one token block in
 * style.scss -- a PRO-only preset goes inside fs_premium_only markers in the
 * first two.
 *
 * Smart Addons are block attributes, each off until the author turns it on,
 * so a block saved before they existed renders exactly as it did. Each one
 * adds a root class (and, where it needs one, a custom property); the
 * stylesheet and the view script do the rest. An addon only one edition
 * offers is resolved inside fs_premium_only markers here and in render.php.
 * Its attributes stay declared in block.json for both editions, so a block
 * edited in the other edition keeps them.
 *
 * Callout style overrides follow the same rule as marker settings: each is
 * unset until the author picks one, and an unset one leaves the preset's own
 * value in place. They travel as custom properties on the stage that the
 * stylesheet reads with the preset token as the fallback, so a block that
 * sets none renders exactly as before.
 *
 * Rich callout content (badge, image, button, layout) is stored per hotspot,
 * each field only when set, and read only inside fs_premium_only markers. An
 * edition that does not read a field still keeps it, by the rule above.
 *
 * Mobile Card Rail is one FREE block attribute, off by default: it adds a
 * root class and, below 540px, a row of cards drawn from the same callout
 * content. No hotspot field is added for it.
 *
 * Linked Legend is one FREE block attribute too, off by default: it adds a
 * list of the shown hotspots under the image, named from their titles
 * (legendLabel()). It adds no root class and no hotspot field.
 *
 * Guided Tour is one FREE block attribute too, off by default: it adds a
 * root class (kh-hs-guided-tour) and a tour bar under the image whose steps
 * are the shown hotspots in list order. It adds no hotspot field and no
 * tour content of its own.
 *
 * Narrow blocks are two FREE block attributes, unset by default:
 * legendNarrow false hides the legend under 540px (kh-hs-legend-wide), and
 * markerSizeNarrow 'auto' draws markers compact there
 * (kh-hs-markers-compact). Each adds its class only when set; no hotspot
 * field changes.
 *
 * Image stage is four FREE block attributes (imageFit, stageRatio,
 * stageRatioNarrow, focalPoint). Natural fit, the default, adds nothing;
 * Cover or Contain add a root class and the stage's shape properties
 * (resolveStage()), and mark the markers a crop hides (cropState()). No
 * hotspot field changes: positions stay percentages of the whole image.
 *
 * Focus Camera is one PRO Smart Addon attribute (focusCamera), off by
 * default: it adds kh-hs-camera and turns Reactive Spotlight's classes off
 * while it is on, without touching the Spotlight's stored settings. The
 * canvas stays the full, unmoved image: the camera itself runs on the page
 * (view.js).
 *
 * Annotated Mode is one PRO presentation attribute (annotated), off by
 * default: it adds kh-hs-annotated, numbers every marker (resolveMarker())
 * and labels the shown ones beside the image (resolveAnnotations()). While
 * it is on the Focus Camera is off, its stored setting untouched. No hotspot
 * field changes.
 *
 * Icon markers are one more marker type (FREE), 'icon': its glyph is one of
 * the internal whitelist in icons.js, the block's markerIcon (unset: the
 * first, Pin) unless a hotspot stores its own `icon`. A name the whitelist
 * does not know reads as unset. Blocks that never pick Icon print exactly
 * what they always did.
 *
 * Marker labels (FREE) are two optional hotspot fields, `label` and
 * `labelSub`, each stored only when set: a hotspot with a label shows it
 * beside its marker, on the side of the frame with more room, in the
 * block's labelStyle (unset: Floating). The label is part of the marker
 * button, so it opens what the marker opens and adds no selection of its
 * own. A block with a shown label gets two root classes
 * (resolveLabels()); one without any prints exactly what it always did.
 * Annotated Mode (PRO) shows no marker labels: its own labels sit in the
 * gutters, and the stored ones wait.
 *
 * Editor only; no WordPress imports.
 */

import {
    NATURAL_PLANE,
    aspectRatio,
    imagePlane,
    imageToFrame,
    isOffCrop,
} from './geometry';
import { ICON_NAMES, DEFAULT_MARKER_ICON } from './icons';

export const DEFAULT_PRESET = 'clean-editorial';

// Each preset's marker style and active treatment, used while the block's own are unset.
export const PRESET_DEFAULTS = {
    'clean-editorial': { marker: 'dot', active: 'halo' },
    'dark-glass': { marker: 'pulse', active: 'invert' },
    'product-features': { marker: 'number', active: 'grow' },
    technical: { marker: 'plus', active: 'invert' },
    
};

/*
 * A stored preset this build does not offer reads as its nearest relative,
 * never as the plain default. Inert where the preset is offered. Mirrors
 * kinetichub_hs_options()['fallbacks'].
 */
export const PRESET_FALLBACKS = {
    'cinematic-glass': 'dark-glass',
};

export const PRESETS = Object.keys(PRESET_DEFAULTS);
export const MARKER_TYPES = ['dot', 'pulse', 'number', 'plus', 'info', 'icon'];
export { ICON_NAMES, DEFAULT_MARKER_ICON };

// Marker label styles. The first entry is the default.
export const LABEL_STYLES = ['floating', 'minimal', 'outline'];
export const MARKER_SIZES = ['small', 'medium', 'large'];
export const ACTIVE_STYLES = ['halo', 'grow', 'invert'];
export const CALLOUT_WIDTHS = ['narrow', 'standard', 'wide'];

export const DEFAULT_MARKER_SIZE = 'medium';
export const DEFAULT_CALLOUT_WIDTH = 'standard';

// Smart Addon choices. The first entry of each list is its default.
export const DISCOVERY_INTENSITIES = ['subtle', 'standard'];


/*
 * Callout style overrides: attribute -> the custom property it sets on the
 * stage. Mirrors kinetichub_hs_callout_style() in render.php.
 */
export const CALLOUT_COLOR_PROPERTIES = {
    calloutBgColor: '--kh-hs-c-bg',
    calloutTextColor: '--kh-hs-c-text',
    calloutTitleColor: '--kh-hs-c-title',
    calloutAccentColor: '--kh-hs-c-accent',
    calloutBorderColor: '--kh-hs-c-line',
};

export const CALLOUT_RADIUS_MAX = 32;

/*
 * Each preset's own callout colours and corner radius, for the editor: the
 * radius slider starts at the preset's value, and the contrast note compares
 * an override with the colour it sits on. Glass presets list the opaque
 * card they show without a photograph behind them. Mirrors the token blocks
 * in style.scss.
 */
export const PRESET_CALLOUT = {
    'clean-editorial': { bg: '#ffffff', text: '#4b5563', title: '#111827', accent: '#111827', radius: 10 },
    'dark-glass': { bg: '#141821', text: '#b7bbc3', title: '#f5f7fb', accent: '#ffffff', radius: 14 },
    'product-features': { bg: '#ffffff', text: '#475569', title: '#0f172a', accent: '#0f766e', radius: 16 },
    technical: { bg: '#ffffff', text: '#334155', title: '#0f172a', accent: '#c2410c', radius: 4 },
    
};

const pick = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);

/*
 * Image stage. `imageFit` 'natural' (the default) shows the whole image at
 * its own shape, exactly as every block did before the setting existed.
 * 'cover' and 'contain' draw it in a frame of a chosen shape: each shape is
 * width : height, listed from widest to tallest. Mirrors
 * kinetichub_hs_stage_ratios() in render.php.
 */
export const IMAGE_FITS = ['natural', 'cover', 'contain'];
export const STAGE_RATIOS = {
    '21:9': [21, 9],
    '16:9': [16, 9],
    '3:2': [3, 2],
    '4:3': [4, 3],
    '1:1': [1, 1],
    '4:5': [4, 5],
    '3:4': [3, 4],
    '2:3': [2, 3],
};
export const DEFAULT_STAGE_RATIO = '16:9';
// The narrow-layout shape that shows the whole image at its own shape.
export const NARROW_ORIGINAL = 'original';

// Coordinates are kept to one decimal: 0.1% of a 2560px image is 2.5px.
const COORDINATE_STEP = 10;

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const isPlainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

const toText = (value) => (typeof value === 'string' ? value : '');

/**
 * A coordinate as stored: a finite number clamped to 0-100 and rounded to
 * one decimal. Mirrors kinetichub_hs_clamp_percent().
 *
 * @param {*}      value    Raw coordinate.
 * @param {number} fallback Used when the value is not numeric.
 * @return {number} Percentage.
 */
export const clampPercent = (value, fallback = 50) => {
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

    if (typeof number !== 'number' || !Number.isFinite(number)) {
        return fallback;
    }

    return Math.round(Math.min(100, Math.max(0, number)) * COORDINATE_STEP) / COORDINATE_STEP;
};

// The same patterns as kinetichub_hs_validate_color(), character for character.
const CHANNEL = '(25[0-5]|2[0-4]\\d|1\\d{1,2}|\\d\\d?)';
const ALPHA = '(?:,\\s*(0|0?\\.\\d+|1(\\.0+)?)\\s*)?';
const COLOR_PATTERNS = [
    /^#([A-Fa-f0-9]{3}){1,2}([A-Fa-f0-9]{2})?$/,
    new RegExp(`^rgba?\\(\\s*${CHANNEL}\\s*,\\s*${CHANNEL}\\s*,\\s*${CHANNEL}\\s*${ALPHA}\\)$`),
    new RegExp(`^hsla?\\(\\s*(\\d+)\\s*,\\s*(\\d+)%\\s*,\\s*(\\d+)%\\s*${ALPHA}\\)$`),
    /^var\(--[A-Za-z0-9_-]+\)$/,
];

/**
 * Strict colour validation: hex, rgb(a), hsl(a) or a var() reference.
 * Mirrors kinetichub_hs_validate_color().
 *
 * @param {*} color Raw colour.
 * @return {string} The colour, or '' when it is not one of those forms.
 */
export const validateColor = (color) => {
    const value = toText(color).trim();

    if (COLOR_PATTERNS.some((pattern) => pattern.test(value))) {
        return value;
    }

    return '';
};

/**
 * The glyph colour for a marker filled with `color`: near-black on light
 * colours, white otherwise. Only hex colours can be read; anything else
 * gets white. Mirrors kinetichub_hs_contrast_color().
 *
 * @param {string} color Validated colour.
 * @return {string} '#111827' or '#ffffff'.
 */
export const contrastColor = (color) => {
    const match = /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})([A-Fa-f0-9]{2})?$/.exec(color || '');

    if (!match) {
        return '#ffffff';
    }

    let hex = match[1];

    if (hex.length === 3) {
        hex = hex.split('').map((char) => char + char).join('');
    }

    const channel = (offset) => {
        const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;

        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };

    const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);

    // Contrast against white vs against #111827 (luminance 0.0119).
    const withWhite = 1.05 / (luminance + 0.05);
    const withInk = (luminance + 0.05) / 0.0619;

    return withInk > withWhite ? '#111827' : '#ffffff';
};

/**
 * The WCAG contrast ratio of two opaque hex colours, or 0 when either is not
 * one (rgb(), hsl(), a variable or a translucent colour cannot be judged
 * without knowing what is behind it). Editor only: it drives a note.
 *
 * @param {string} first  Colour.
 * @param {string} second Colour.
 * @return {number} Ratio, 1-21, or 0.
 */
export const contrastRatio = (first, second) => {
    const luminance = (color) => {
        const match = /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.exec(color || '');

        if (!match) {
            return -1;
        }

        const hex = match[1].length === 3 ? match[1].split('').map((char) => char + char).join('') : match[1];
        const channel = (offset) => {
            const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;

            return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        };

        return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
    };

    const a = luminance(first);
    const b = luminance(second);

    if (a < 0 || b < 0) {
        return 0;
    }

    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

/**
 * A stored callout corner radius: a whole number of px, 0 to
 * CALLOUT_RADIUS_MAX, or null when unset or not a number. Mirrors
 * kinetichub_hs_callout_style().
 *
 * @param {*} value Stored attribute.
 * @return {number|null} Radius.
 */
export const clampRadius = (value) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return null;
    }

    return Math.round(Math.min(CALLOUT_RADIUS_MAX, Math.max(0, value)));
};

export const isValidId = (id) => typeof id === 'string' && ID_PATTERN.test(id);

/**
 * A new hotspot ID, unique among `taken`.
 *
 * @param {Set<string>} taken IDs already in use.
 * @return {string} ID such as "hs-k3x9q2".
 */
export const createId = (taken) => {
    const random = () => {
        const cryptoApi = typeof window !== 'undefined' ? window.crypto : null;

        if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
            const bytes = new Uint32Array(1);
            cryptoApi.getRandomValues(bytes);

            return bytes[0].toString(36);
        }

        return Math.floor(Math.random() * 0xffffffff).toString(36);
    };

    let id = `hs-${random().slice(0, 6)}`;

    while (taken.has(id)) {
        id = `hs-${random().slice(0, 6)}`;
    }

    return id;
};

const toPositiveInt = (value) => {
    const number = typeof value === 'string' ? parseInt(value, 10) : value;

    return Number.isInteger(number) && number > 0 ? number : 0;
};

/**
 * The stored image as both sides read it, or null when there is none.
 * Mirrors the image section of render.php.
 *
 * `altOverride` is alternative text written for this use; empty (or only
 * spaces) leaves the Media Library's own alt text in use. It is kept as
 * typed -- the field that edits it shows this value, and a trimmed one
 * would swallow each space as it is typed -- and trimmed where it is used,
 * as render.php does.
 *
 * Used for the block's image and for a callout's (PRO).
 *
 * @param {*} image Stored attribute.
 * @return {Object|null} Image.
 */
export const normalizeImage = (image) => {
    if (!isPlainObject(image)) {
        return null;
    }

    const id = toPositiveInt(image.id);
    const url = toText(image.url).trim();

    if (!id && !url) {
        return null;
    }

    return {
        id,
        url,
        width: toPositiveInt(image.width),
        height: toPositiveInt(image.height),
        altOverride: toText(image.altOverride),
    };
};

/**
 * One stored hotspot as both sides read it. Mirrors kinetichub_hs_normalize_hotspots().
 *
 * @param {Object} raw Stored item.
 * @return {Object} Normalized hotspot (without `key`).
 */
const normalizeHotspot = (raw) => {
    const marker = toText(raw.marker);
    const size = toText(raw.size);
    const icon = toText(raw.icon);

    const hotspot = {
        id: isValidId(raw.id) ? raw.id : '',
        x: clampPercent(raw.x),
        y: clampPercent(raw.y),
        title: toText(raw.title),
        description: toText(raw.description),
        url: toText(raw.url).trim(),
        linkText: toText(raw.linkText),
        newTab: raw.newTab === true,
        marker: MARKER_TYPES.includes(marker) ? marker : '',
        color: validateColor(raw.color),
        size: MARKER_SIZES.includes(size) ? size : '',
        icon: ICON_NAMES.includes(icon) ? icon : '',
        // Marker label: kept as typed, trimmed where it is shown (as the Inspector edits it).
        label: toText(raw.label),
        labelSub: toText(raw.labelSub),
    };

    /*
     * Rich callout content. Text is kept as typed (trimmed where it is
     * printed), so the Inspector never eats a space mid-word. An empty
     * choice means "follow the block".
     */
    

    return hotspot;
};

/**
 * Every stored hotspot that is an object, normalized, each with a `key`
 * unique within the list: its ID, or -- for an item with a missing or
 * repeated ID, which only hand-edited content can have -- the ID plus its
 * position. `index` is the item's position in the stored array, so a key
 * always finds the raw item it came from.
 *
 * @param {*} hotspots Stored attribute.
 * @return {Array<Object>} Normalized hotspots.
 */
export const normalizeHotspots = (hotspots) => {
    if (!Array.isArray(hotspots)) {
        return [];
    }

    const seen = new Set();
    const list = [];

    hotspots.forEach((raw, index) => {
        if (!isPlainObject(raw)) {
            return;
        }

        const hotspot = normalizeHotspot(raw);
        let key = hotspot.id;

        if (!key || seen.has(key)) {
            key = `${key || 'hs'}~${index}`;
        }

        seen.add(key);
        list.push({ ...hotspot, key, index });
    });

    return list;
};

/**
 * Whether a hotspot is shown on the site: it needs a title or a description.
 * Mirrors the filter in render.php.
 *
 * @param {Object} hotspot Normalized hotspot.
 * @return {boolean} Renderable.
 */
export const isRenderable = (hotspot) => hotspot.title.trim() !== '' || hotspot.description.trim() !== '';

/**
 * The number each renderable hotspot shows, in list order: 1, 2, 3...
 * Hotspots that are not rendered get no number, so the editor counts
 * exactly as the published page does.
 *
 * @param {Array<Object>} hotspots Normalized hotspots.
 * @return {Map<string, number>} Key to number.
 */
export const getNumbers = (hotspots) => {
    const numbers = new Map();
    let count = 0;

    hotspots.forEach((hotspot) => {
        if (isRenderable(hotspot)) {
            count += 1;
            numbers.set(hotspot.key, count);
        }
    });

    return numbers;
};

export const formatIndex = (number) => String(number).padStart(2, '0');

// The longest description start, in characters, a legend entry shows for a hotspot without a title.
export const LEGEND_EXCERPT = 60;

// White space as PHP's trim() knows it, so both sides cut a description the same way.
const trimLine = (text) => text.replace(/^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g, '');

/**
 * What a Linked Legend entry says: the hotspot's title, or for a hotspot
 * shown by its description alone, the description's first line -- cut at
 * a word before LEGEND_EXCERPT characters, with an ellipsis, when longer.
 * Mirrors kinetichub_hs_legend_label() in render.php.
 *
 * @param {Object} hotspot Normalized, renderable hotspot.
 * @return {string} Entry text.
 */
export const legendLabel = (hotspot) => {
    const title = hotspot.title.trim();

    if (title) {
        return title;
    }

    const line = toText(hotspot.description).replace(/\r\n?/g, '\n').split('\n').map(trimLine).find((text) => text !== '') || '';
    const chars = Array.from(line.replace(/[ \t\f\x0B]+/g, ' '));

    if (chars.length <= LEGEND_EXCERPT) {
        return chars.join('');
    }

    // One character further shows whether the cut falls at the end of a word.
    const space = chars.slice(0, LEGEND_EXCERPT + 1).lastIndexOf(' ');
    const cut = chars.slice(0, space >= LEGEND_EXCERPT / 2 ? space : LEGEND_EXCERPT);

    return `${cut.join('').replace(/[ ,;:.-]+$/, '')}…`;
};

/**
 * The block-level design: effective values, root classes and the stage's
 * custom properties. Mirrors the design section of render.php.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} Design.
 */
export const resolveDesign = (attributes) => {
    let preset = DEFAULT_PRESET;

    if (PRESETS.includes(attributes.preset)) {
        preset = attributes.preset;
    } else if (PRESETS.includes(PRESET_FALLBACKS[attributes.preset])) {
        preset = PRESET_FALLBACKS[attributes.preset];
    }

    const defaults = PRESET_DEFAULTS[preset];
    const markerStyle = MARKER_TYPES.includes(attributes.markerStyle) ? attributes.markerStyle : defaults.marker;
    const markerSize = MARKER_SIZES.includes(attributes.markerSize) ? attributes.markerSize : DEFAULT_MARKER_SIZE;
    const activeStyle = ACTIVE_STYLES.includes(attributes.activeStyle) ? attributes.activeStyle : defaults.active;
    const calloutWidth = CALLOUT_WIDTHS.includes(attributes.calloutWidth) ? attributes.calloutWidth : DEFAULT_CALLOUT_WIDTH;
    const markerColor = validateColor(attributes.markerColor);
    // Icon markers' glyph and marker labels' style; each matters only once a marker uses it.
    const markerIcon = ICON_NAMES.includes(attributes.markerIcon) ? attributes.markerIcon : DEFAULT_MARKER_ICON;
    const labelStyle = pick(attributes.labelStyle, LABEL_STYLES);

    const stageStyle = {};

    if (markerColor) {
        stageStyle['--kh-hs-accent'] = markerColor;
        stageStyle['--kh-hs-on-accent'] = contrastColor(markerColor);
    }

    /*
     * Callout style overrides, after the marker colour. Mirrors
     * kinetichub_hs_callout_style(): each set colour becomes its custom
     * property, and three get a companion the stylesheet needs -- a
     * readable colour on the accent, a hover tint for the close button
     * from the text colour, and (PRO) a readable colour on the text colour.
     */
    const callout = { radius: clampRadius(attributes.calloutRadius) };

    Object.keys(CALLOUT_COLOR_PROPERTIES).forEach((attribute) => {
        const color = validateColor(attributes[attribute]);

        callout[attribute] = color;

        if (color) {
            stageStyle[CALLOUT_COLOR_PROPERTIES[attribute]] = color;
        }
    });

    if (callout.calloutTextColor) {
        stageStyle['--kh-hs-c-hover'] = `color-mix(in srgb, ${callout.calloutTextColor} 12%, transparent)`;

        
    }

    if (callout.calloutAccentColor) {
        stageStyle['--kh-hs-c-on-accent'] = contrastColor(callout.calloutAccentColor);
    }

    if (callout.radius !== null) {
        stageStyle['--kh-hs-c-radius'] = `${callout.radius}px`;
    }

    const classNames = [
        'kh-hs',
        `kh-hs-preset-${preset}`,
        `kh-hs-active-${activeStyle}`,
        `kh-hs-size-${markerSize}`,
        `kh-hs-callout-${calloutWidth}`,
    ];

    /*
     * Smart Addons. Mirrors the addon section of render.php. Each class is
     * appended only while its addon is on, so a block without addons keeps
     * exactly the classes it always had.
     */
    const addons = {
        focus: attributes.activeFocus === true,
        focusSoften: attributes.focusSoften !== false,
        discovery: attributes.discoveryPulse === true,
        discoveryIntensity: pick(attributes.discoveryIntensity, DISCOVERY_INTENSITIES),
    };

    if (addons.focus) {
        classNames.push('kh-hs-focus');

        if (addons.focusSoften) {
            classNames.push('kh-hs-focus-soft');
        }
    }

    if (addons.discovery) {
        classNames.push('kh-hs-discover', `kh-hs-discover-${addons.discoveryIntensity}`);
    }

    

    /*
     * Mobile Card Rail (FREE): off until turned on, its class after every
     * addon's. Mirrors the rail section of render.php.
     */
    const cardRail = attributes.cardRail === true;

    if (cardRail) {
        classNames.push('kh-hs-card-rail');
    }

    /*
     * Guided Tour (FREE): off until turned on, its class right after the
     * rail's. Mirrors the tour section of render.php.
     */
    const tour = attributes.tour === true;

    if (tour) {
        classNames.push('kh-hs-guided-tour');
    }

    /*
     * Linked Legend (FREE): off until turned on. It adds no class; the list
     * it prints is its own element. Mirrors the legend section of render.php.
     */
    const legend = attributes.legend === true;

    /*
     * Narrow blocks (FREE), under 540px of block width: a legend shown only
     * on wider blocks, and compact markers. Each appends a class only when
     * set. Mirrors the narrow-blocks section of render.php.
     */
    const legendNarrow = attributes.legendNarrow !== false;
    const markerSizeNarrow = attributes.markerSizeNarrow === 'auto' ? 'auto' : '';

    if (legend && !legendNarrow) {
        classNames.push('kh-hs-legend-wide');
    }

    if (markerSizeNarrow === 'auto') {
        classNames.push('kh-hs-markers-compact');
    }

    return {
        preset,
        markerStyle,
        markerIcon,
        labelStyle,
        markerSize,
        activeStyle,
        calloutWidth,
        cardRail,
        tour,
        legend,
        legendNarrow,
        markerSizeNarrow,
        // Whether the block answers to the 540px line even when Natural (render.php writes --kh-hs-iw then).
        narrowAware: (legend && !legendNarrow) || markerSizeNarrow === 'auto',
        markerColor,
        addons,
        callout,
        classNames,
        stageStyle,
    };
};

// A 0-1 fraction as the stage's custom properties write it: at most four decimals, no trailing zero.
const formatUnit = (value) => String(Number(value.toFixed(4)));

const hasRatio = (key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(STAGE_RATIOS, key);

/**
 * A stored focal point, { x, y } as fractions 0-1 (what FocalPointPicker
 * gives): each coordinate clamped, a missing or non-numeric one the centre.
 * An object with neither coordinate is none. Mirrors kinetichub_hs_stage()
 * in render.php.
 *
 * @param {*} value Stored attribute.
 * @return {Object|null} { x, y }, or null when none is stored.
 */
const normalizeFocal = (value) => {
    const has = (key) => Object.prototype.hasOwnProperty.call(value, key);

    if (!isPlainObject(value) || (!has('x') && !has('y'))) {
        return null;
    }

    const unit = (number) => (typeof number === 'number' && Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 0.5);

    return { x: unit(value.x), y: unit(value.y) };
};

/**
 * The image stage. Mirrors kinetichub_hs_stage() in render.php.
 *
 * Natural (the default, an unknown fit, or an image whose size is not
 * known) changes nothing: no class, no custom property, the natural plane.
 *
 * Cover and Contain draw the image in a frame of the chosen shape (a ratio,
 * so the crop is the same at every width), optionally a second shape while
 * the block is under 540px wide: another ratio, or 'original' -- the
 * image's own shape, which shows all of it. The stylesheet does the drawing
 * from custom properties on the stage (--kh-hs-ir, the image's shape, and
 * --kh-hs-iw, its width -- the width the block asks for where its container
 * shrinks to fit, as a Natural image does; --kh-hs-ratio and
 * --kh-hs-ratio-n, the frame's) and, for Cover, the focal point. `plane` and `narrowPlane` are the same geometry in numbers
 * (geometry.js), for the editor's pointer maths and the crop check.
 *
 * @param {Object} attributes  Block attributes.
 * @param {number} imageWidth  The image's natural width.
 * @param {number} imageHeight The image's natural height.
 * @return {Object} { fit, staged, className, style, plane, narrowPlane, focal }.
 */
export const resolveStage = (attributes, imageWidth, imageHeight) => {
    const fit = pick(attributes.imageFit, IMAGE_FITS);
    const imageRatio = aspectRatio(imageWidth, imageHeight);

    if (fit === 'natural' || !imageRatio) {
        return { fit: 'natural', staged: false, className: '', style: {}, plane: NATURAL_PLANE, narrowPlane: NATURAL_PLANE, focal: null };
    }

    const ratio = hasRatio(attributes.stageRatio) ? attributes.stageRatio : DEFAULT_STAGE_RATIO;
    const [width, height] = STAGE_RATIOS[ratio];
    const frameRatio = width / height;
    const style = {
        '--kh-hs-ir': `${imageWidth} / ${imageHeight}`,
        '--kh-hs-iw': `${imageWidth}px`,
        '--kh-hs-ratio': `${width} / ${height}`,
    };
    let narrowRatio = frameRatio;

    // A narrow shape is written only when it differs from the wide one.
    if (attributes.stageRatioNarrow === NARROW_ORIGINAL) {
        narrowRatio = imageRatio;
        style['--kh-hs-ratio-n'] = style['--kh-hs-ir'];
    } else if (hasRatio(attributes.stageRatioNarrow) && attributes.stageRatioNarrow !== ratio) {
        const [narrowWidth, narrowHeight] = STAGE_RATIOS[attributes.stageRatioNarrow];

        narrowRatio = narrowWidth / narrowHeight;
        style['--kh-hs-ratio-n'] = `${narrowWidth} / ${narrowHeight}`;
    }

    // The focal point only steers a crop; Contain always centres the image.
    const focal = fit === 'cover' ? normalizeFocal(attributes.focalPoint) : null;
    const focalPercent = focal ? { x: focal.x * 100, y: focal.y * 100 } : null;

    if (focal) {
        style['--kh-hs-focal-x'] = formatUnit(focal.x);
        style['--kh-hs-focal-y'] = formatUnit(focal.y);
    }

    return {
        fit,
        staged: true,
        className: `kh-hs-fit-${fit}`,
        style,
        plane: imagePlane({ fit, imageRatio, frameRatio, focal: focalPercent }),
        narrowPlane: imagePlane({ fit, imageRatio, frameRatio: narrowRatio, focal: focalPercent }),
        focal,
    };
};

/**
 * Which of a hotspot's two shapes crop it away: 'wide' (the block is 540px
 * or wider), 'narrow' (under 540px), both, or neither. Its marker is not
 * shown in a shape that crops it. Mirrors the crop check in render.php.
 *
 * @param {Object} hotspot Normalized hotspot.
 * @param {Object} stage   resolveStage() result.
 * @return {{wide: boolean, narrow: boolean}} Cropped in each shape.
 */
export const cropState = (hotspot, stage) => ({
    wide: stage.staged && isOffCrop(stage.plane, hotspot.x, hotspot.y),
    narrow: stage.staged && isOffCrop(stage.narrowPlane, hotspot.x, hotspot.y),
});

/**
 * One callout's layout and classes. Mirrors the callout section of the
 * hotspot loop in render.php.
 *
 * Without rich content a callout is exactly the Classic card it always was.
 * An image-led layout (Media top, Media side) without an image reads as
 * Classic; Editorial stands without one. The layout class is written only
 * for a layout other than Classic, or for Classic with an image (its
 * thumbnail), so a callout with neither keeps its old markup.
 *
 * @param {Object} hotspot Normalized hotspot.
 * @param {Object} design  resolveDesign() result.
 * @return {Object} { layout, hasMedia, hasBadge, hasCta, ctaStyle, className }.
 */
export const resolveCallout = (hotspot, design) => {
    const result = {
        layout: 'classic',
        hasMedia: false,
        hasBadge: false,
        hasCta: false,
        ctaStyle: '',
        className: 'kh-hs-callout',
    };

    

    return result;
};





/**
 * A hotspot's marker label as the marker shows it: the trimmed label and
 * subtitle, or null when it shows none -- no label (a subtitle alone shows
 * nothing), or a block in Annotated Mode (PRO), whose labels are its own.
 * Mirrors the label section of the marker loop in render.php.
 *
 * @param {Object} hotspot Normalized hotspot.
 * @param {Object} design  resolveDesign() result.
 * @return {Object|null} { text, sub }.
 */
export const markerLabel = (hotspot, design) => {
    

    const text = hotspot.label.trim();

    return text ? { text, sub: hotspot.labelSub.trim() } : null;
};

/**
 * The root classes for marker labels: kh-hs-labels and the style's class
 * when at least one of `hotspots` shows a label, none otherwise. Mirrors
 * render.php, which passes the shown hotspots (the editor passes every one,
 * as it draws the ones still being written too).
 *
 * @param {Array<Object>} hotspots Normalized hotspots.
 * @param {Object}        design   resolveDesign() result.
 * @return {Array<string>} Classes.
 */
export const resolveLabels = (hotspots, design) => (hotspots.some((hotspot) => markerLabel(hotspot, design))
    ? ['kh-hs-labels', `kh-hs-labels-${design.labelStyle}`]
    : []);

/**
 * One marker's effective type, classes and inline custom properties.
 * Mirrors the marker loop in render.php.
 *
 * A marker its image stage crops away in a shape carries is-off-crop (wide)
 * and / or is-off-crop-narrow; the stylesheet hides it in that shape.
 *
 * An Icon marker's `icon` is the hotspot's own, else the block's. A marker
 * with a label (markerLabel()) carries has-label, and is-label-left when
 * its point is drawn in the right half of the wide shape's frame, so the
 * label takes the side with more room.
 *
 * @param {Object} hotspot Normalized hotspot.
 * @param {Object} design  resolveDesign() result.
 * @param {number} order   Zero-based position among rendered markers (pulse stagger).
 * @param {Object} [stage] resolveStage() result; omitted, nothing is cropped.
 * @return {Object} Marker.
 */
export const resolveMarker = (hotspot, design, order, stage = null) => {
    let type = hotspot.marker || design.markerStyle;

    

    const label = markerLabel(hotspot, design);
    const labelLeft = !!label && imageToFrame(stage ? stage.plane : NATURAL_PLANE, hotspot.x, hotspot.y).x > 50;
    const cropped = stage ? cropState(hotspot, stage) : { wide: false, narrow: false };
    const style = {
        '--kh-hs-x': `${hotspot.x}%`,
        '--kh-hs-y': `${hotspot.y}%`,
        '--kh-hs-i': order,
    };

    if (hotspot.color) {
        style['--kh-hs-accent'] = hotspot.color;
        style['--kh-hs-on-accent'] = contrastColor(hotspot.color);
    }

    return {
        type,
        icon: hotspot.icon || design.markerIcon,
        label,
        className: [
            'kh-hs-marker',
            `kh-hs-marker--${type}`,
            hotspot.size ? `is-size-${hotspot.size}` : '',
            cropped.wide ? 'is-off-crop' : '',
            cropped.narrow ? 'is-off-crop-narrow' : '',
            label ? 'has-label' : '',
            labelLeft ? 'is-label-left' : '',
        ].filter(Boolean).join(' '),
        style,
    };
};

/**
 * A description split as render.php prints it: paragraphs on blank lines,
 * line breaks inside them.
 *
 * @param {string} text Plain-text description.
 * @return {Array<Array<string>>} Paragraphs of lines.
 */
export const toParagraphs = (text) => toText(text)
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.split('\n').map((line) => line.trim()))
    .filter((lines) => lines.some((line) => line !== ''));

/*
 * Editing. Each helper takes the stored array and returns a new one,
 * touching only the items the action is about.
 */

// Optional fields that are removed rather than stored when cleared.
const isEmptyValue = (value) => value === undefined || value === null || value === '' || value === false;

/**
 * The stored item with `patch` applied; a cleared optional field is removed.
 *
 * @param {Object} raw   Stored item.
 * @param {Object} patch Fields to set.
 * @return {Object} New item.
 */
export const patchItem = (raw, patch) => {
    const next = { ...raw };

    Object.keys(patch).forEach((field) => {
        if (isEmptyValue(patch[field]) && field !== 'x' && field !== 'y') {
            delete next[field];
        } else {
            next[field] = patch[field];
        }
    });

    return next;
};

/**
 * Give every object item a valid, unique ID, leaving items that already
 * have one untouched. Runs only on an author's edit, never on load.
 *
 * @param {Array} raw Stored array.
 * @return {Array} Array with IDs.
 */
export const ensureIds = (raw) => {
    const taken = new Set();
    const needsId = [];

    raw.forEach((item, index) => {
        if (!isPlainObject(item)) {
            return;
        }

        if (isValidId(item.id) && !taken.has(item.id)) {
            taken.add(item.id);
        } else {
            needsId.push(index);
        }
    });

    if (!needsId.length) {
        return raw;
    }

    const next = [...raw];

    needsId.forEach((index) => {
        const id = createId(taken);
        taken.add(id);
        next[index] = { ...next[index], id };
    });

    return next;
};

/**
 * Every ID in the stored array, for creating a new unique one.
 *
 * @param {Array} raw Stored array.
 * @return {Set<string>} IDs.
 */
export const collectIds = (raw) => new Set(
    (Array.isArray(raw) ? raw : []).filter((item) => isPlainObject(item) && isValidId(item.id)).map((item) => item.id)
);
