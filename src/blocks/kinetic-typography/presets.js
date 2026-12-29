/**
 * Kinetic Typography - Quick Presets
 *
 * A preset is a starting point, not a mode: applying one writes a coherent
 * bundle of the block's ordinary attributes, and every one of them stays
 * editable afterwards. Nothing records which preset was used; the editor
 * recognises one only while the block's settings still equal its bundle.
 *
 * Every bundle writes the same set of settings -- PRESET_BASE plus the
 * preset's own values over it -- so switching from one preset to another
 * never leaves an effect of the first behind. Settings outside that set are
 * never touched: the content and its Accent / Rotate formats, the rotating
 * phrases, the heading tag, the theme and custom typography, the responsive
 * sizes and mobile alignment, visibility, the trigger point, every colour
 * (text, background, accent, gradient, glow, highlight, aurora, plexus), and
 * the Pulse and Plexus engine settings.
 *
 * Presets and bundle keys in PRO-only regions are removed at
 * compile time from a build that does not offer them, so a preset there
 * writes only settings that build offers and leaves any other saved value as
 * it was.
 *
 * Editor only; no WordPress imports.
 */

// The preset-controlled settings at their block defaults: the base every preset styles from.
export const PRESET_BASE = {
    animationType: 'reveal',
    direction: 'up',
    splitType: 'chars',
    speed: 0.6,
    stagger: 0.05,
    easing: 'smooth',
    reverseOrder: false,
    trigger: 'scroll',
    useOutline: false,
    outlineWidth: 1,
    accentStyle: 'underline',
    accentAnimate: true,
    rotateStyle: 'slide',
    rotateInterval: 2.5,
    rotateLoop: false,
    
};

/*
 * Each preset: the format its look depends on (null, 'accent' or 'rotate'),
 * which the editor asks for when the text does not carry it yet, and the
 * values it sets over PRESET_BASE.
 */
export const PRESETS = {
    'clean-reveal': {
        needs: null,
        values: {
            splitType: 'words',
            speed: 0.9,
            stagger: 0.08,
        },
    },
    'soft-focus': {
        needs: null,
        values: {
            animationType: 'blur',
            splitType: 'words',
            speed: 1.1,
            stagger: 0.12,
        },
    },
    'underlined-hero': {
        needs: 'accent',
        values: {
            speed: 0.7,
            stagger: 0.03,
            easing: 'snappy',
            accentStyle: 'underline',
            accentAnimate: true,
        },
    },
    'rotating-headline': {
        needs: 'rotate',
        values: {
            splitType: 'words',
            speed: 0.8,
            stagger: 0.07,
            easing: 'snappy',
            rotateStyle: 'slide',
            rotateInterval: 2.2,
            rotateLoop: true,
        },
    },
    
};

// The full bundle a preset writes.
export const presetBundle = (key) => ({ ...PRESET_BASE, ...PRESETS[key].values });

const sameValue = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-6 : a === b);

// The preset whose bundle the block's settings still equal, or ''.
export const matchPreset = (attributes) => Object.keys(PRESETS).find((key) => {
    const bundle = presetBundle(key);

    return Object.keys(bundle).every((name) => sameValue(attributes[name], bundle[name]));
}) || '';
