/**
 * Kinetic Split Scroll - Quick Presets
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
 * never touched: the media and its captions, the content column, Media Sync
 * and Section Length (a preset never changes how the block follows its
 * content), the pinned side, sticky offset and mobile behaviour, image
 * resolution, fit and focal point, every colour (accent, tint, pinned
 * background, glow and morph), Smart Swap, the ambient glow and background
 * morph, shadows and visibility.
 *
 * The media share is written as a column ratio, which is stored left/right
 * whichever side is pinned, so a bundle is resolved against the block's
 * pinned side: "wide" media is the 60% column on either side.
 *
 * Presets and bundle keys between fs_premium_only markers are removed at
 * compile time from a build that does not offer them, so a preset there
 * writes only settings that build offers and leaves any other saved value as
 * it was.
 *
 * Editor only; no WordPress imports.
 */

const SHARE_RATIOS = {
    even: { left: '50/50', right: '50/50' },
    wide: { left: '60/40', right: '40/60' },
    narrow: { left: '40/60', right: '60/40' },
};

// The preset-controlled settings at their block defaults: the base every preset styles from.
export const PRESET_BASE = {
    mediaShare: 'even',
    indicatorType: 'line',
    textEffect: 'none',
    overlayOpacity: 0,
    captionDisplay: 'none',
    captionStyle: 'minimal',
    
};

/*
 * Each preset: what its look depends on that a preset never adds by itself
 * (null; 'captions' for a caption on the media; 'sections' for Section Sync;
 * 'dark' for a dark section behind the block), which the editor points out,
 * and the values it sets over PRESET_BASE.
 */
export const PRESETS = {
    // The block's own defaults: the original look, and the way back to it.
    classic: {
        needs: null,
        values: {},
    },
    // A magazine spread: a large picture, a quiet reading column and a numbered caption.
    editorial: {
        needs: 'captions',
        values: {
            mediaShare: 'wide',
            indicatorType: 'none',
            textEffect: 'fade-up',
            captionDisplay: 'both',
            captionStyle: 'minimal',
            
        },
    },
    // A launch page: the product on stage, each feature named in a label.
    'product-keynote': {
        needs: 'captions',
        values: {
            textEffect: 'fade-up',
            captionDisplay: 'caption',
            captionStyle: 'label',
            
        },
    },
    // Numbered steps: a step counter on a narrow stage and a wide column of instructions.
    'process-steps': {
        needs: 'sections',
        values: {
            mediaShare: 'narrow',
            captionDisplay: 'counter',
            captionStyle: 'label',
            
        },
    },
    
};

const ratioFor = (share, pinnedSide) => {
    const ratios = SHARE_RATIOS[share] || SHARE_RATIOS.even;

    return pinnedSide === 'right' ? ratios.right : ratios.left;
};

// The full bundle a preset writes, for a block pinned on the given side.
export const presetBundle = (key, pinnedSide = 'left') => {
    const { mediaShare, ...values } = { ...PRESET_BASE, ...PRESETS[key].values };

    return { ...values, columnRatio: ratioFor(mediaShare, pinnedSide) };
};

// The share a bundle gives the media, for the preset tiles.
export const presetShare = (key) => ({ ...PRESET_BASE, ...PRESETS[key].values }).mediaShare;

const sameValue = (a, b) => {
    if (typeof b === 'number') {
        return typeof a === 'number' && Math.abs(a - b) < 1e-6;
    }

    return a === b;
};

// The preset whose bundle the block's settings still equal, or ''.
export const matchPreset = (attributes) => Object.keys(PRESETS).find((key) => {
    const bundle = presetBundle(key, attributes.pinnedSide);

    return Object.keys(bundle).every((name) => sameValue(attributes[name], bundle[name]));
}) || '';
