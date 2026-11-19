/**
 * Kinetic Video Modal - Quick Presets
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
 * never touched: the video URL, the cover image and its auto-extract switch,
 * the aspect ratio, the playback mode and playback settings, the duration
 * badge and its text, the teaser badge text, the Motion Poster clip and its
 * trigger, the preload choice, the close-on-backdrop behaviour and every
 * accessibility label.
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
    buttonStyle: 'solid',
    buttonSize: 80,
    buttonColor: '#10b981',
    iconColor: '#ffffff',
    imageOverlayOpacity: 0.3,
    backdropStyle: 'glass-dark',
    showCloseButtonOutside: false,
    
};

/*
 * Each preset: what its look depends on that a preset never adds by itself
 * (null, or 'motion' for a Motion Poster clip), which the editor asks for
 * when the block does not have it yet, and the values it sets over
 * PRESET_BASE.
 */
export const PRESETS = {
    // The block's own defaults: the original look, and the way back to it.
    'classic-play': {
        needs: null,
        values: {},
    },
    'minimal-editorial': {
        needs: null,
        values: {
            buttonStyle: 'outline',
            buttonSize: 64,
            buttonColor: '#ffffff',
            iconColor: '#ffffff',
            imageOverlayOpacity: 0.1,
            backdropStyle: 'solid-light',
            showCloseButtonOutside: true,
        },
    },
    'bold-preview': {
        needs: null,
        values: {
            buttonSize: 120,
            buttonColor: '#ffffff',
            iconColor: '#0f172a',
            imageOverlayOpacity: 0.5,
            backdropStyle: 'solid-dark',
        },
    },
    
};

// The full bundle a preset writes.
export const presetBundle = (key) => ({ ...PRESET_BASE, ...PRESETS[key].values });

const sameValue = (a, b) => {
    if (typeof b === 'number') {
        return typeof a === 'number' && Math.abs(a - b) < 1e-6;
    }

    // Colours come back from the picker in whatever case the author typed.
    if (typeof a === 'string' && typeof b === 'string') {
        return a.toLowerCase() === b.toLowerCase();
    }

    return a === b;
};

// The preset whose bundle the block's settings still equal, or ''.
export const matchPreset = (attributes) => Object.keys(PRESETS).find((key) => {
    const bundle = presetBundle(key);

    return Object.keys(bundle).every((name) => sameValue(attributes[name], bundle[name]));
}) || '';
