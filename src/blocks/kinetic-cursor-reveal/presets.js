/**
 * Kinetic Cursor Reveal - Quick Presets
 *
 * A preset is a starting point, not a mode: applying one writes a coherent
 * bundle of the block's ordinary design attributes, and every one of them
 * stays editable afterwards. Nothing records which preset was used; the
 * editor recognises one only while the block's settings still equal its
 * bundle.
 *
 * Every bundle writes the same set of settings -- PRESET_BASE plus the
 * preset's own values over it -- so switching from one preset to another
 * never leaves an effect of the first behind. Settings outside that set are
 * never touched: the items themselves (titles, subtitles, meta, media, links
 * and the resting flag), open-in-new-tab, the badge text, every font size
 * including the hover size (it is stored in pixels, so a fixed value would
 * break custom sizes), every colour, the media layer and offsets, the touch
 * interaction mode, the Resting Preview switch, shadows, entrance,
 * visibility and the block's own spacing and border settings.
 *
 * Presets and bundle keys between fs_premium_only markers are removed at
 * compile time from a build that does not offer them, so a preset there
 * writes only settings that build offers and leaves any other saved value as
 * it was.
 *
 * Editor only; no WordPress imports.
 */

// The preset-controlled settings at their block defaults: the base every preset styles from.
export const PRESET_BASE = {
    itemGap: 50,
    showItemBorder: true,
    subtitleSize: 13,
    subtitleSpacing: 3,
    mediaWidth: 350,
    mediaRatio: '4/5',
    revealMask: 'fade',
    hoverFilter: 'none',
    showIndex: false,
    
};

/*
 * Each preset: what its look depends on that a preset never adds by itself
 * (null; 'meta' for a year or category on the items; 'dark' for a dark
 * section behind the block), which the editor points out, and the values it
 * sets over PRESET_BASE.
 */
export const PRESETS = {
    // The block's own defaults: the original look, and the way back to it.
    classic: {
        needs: null,
        values: {},
    },
    // A tight numbered index with a small landscape preview, made for a category or year per row.
    'agency-index': {
        needs: 'meta',
        values: {
            itemGap: 24,
            showItemBorder: true,
            subtitleSize: 11,
            subtitleSpacing: 2,
            mediaWidth: 300,
            mediaRatio: '16/9',
            revealMask: 'fade',
            showIndex: true,
            
        },
    },
    // A numbered contents page: airy rows and a portrait preview that rises like a page turn.
    'editorial-contents': {
        needs: null,
        values: {
            itemGap: 36,
            subtitleSize: 11,
            subtitleSpacing: 4,
            mediaWidth: 280,
            mediaRatio: '4/5',
            revealMask: 'curtain',
            showIndex: true,
            
        },
    },
    
};

// The full bundle a preset writes.
export const presetBundle = (key) => ({ ...PRESET_BASE, ...PRESETS[key].values });

const sameValue = (a, b) => {
    if (typeof b === 'number') {
        return typeof a === 'number' && Math.abs(a - b) < 1e-6;
    }

    return a === b;
};

// The preset whose bundle the block's settings still equal, or ''.
export const matchPreset = (attributes) => Object.keys(PRESETS).find((key) => {
    const bundle = presetBundle(key);

    return Object.keys(bundle).every((name) => sameValue(attributes[name], bundle[name]));
}) || '';
