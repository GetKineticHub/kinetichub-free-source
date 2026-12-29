/**
 * Kinetic Hero Mesh - Editor Script
 *
 * 1.4.0 (M9b): live preview of the canvas engines (editor-preview.js, engine.js), the approved
 * Inspector hierarchy (PLAN §AI, D-M9b-1), Particle Shapes and the Plexus motion options,
 * Overlay Style, theme palette colours, Aurora custom colours, the optional visitor pause
 * control, and Visual Quick Presets. Every 1.3.0 attribute keeps its name, default and storage.
 */

import './style.scss';
import { registerBlockType, getBlockType } from '@wordpress/blocks';
import { useBlockProps, useInnerBlocksProps, InnerBlocks, InspectorControls, MediaUpload, MediaUploadCheck, MediaPlaceholder, ColorPalette } from '@wordpress/block-editor';
import { PanelBody, RangeControl, ToggleControl, SelectControl, Button, ResizableBox, BaseControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useRef } from '@wordpress/element';
import { __, sprintf, _n } from '@wordpress/i18n';

import { KineticEditorNotice } from '../../components/EditorNotice';
import { InspectorHelp, InspectorNote, labelWithHelp } from '../../components/InspectorUX';
import { PresetPicker } from '../../components/PresetPicker';

import { ProNote } from '../../components/InspectorUX';



import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';
import { useHeroMeshPreview } from './editor-preview';
import { presetModel } from './presets';
import { PresetArt, presetLabels, presetNotes } from './preset-art';
import { toStoredColor, toShownColor, luminance, setThemePalette } from './colors';

/* Engines and shapes this edition draws; anything else stored is kept and shown as render.php draws it. */
const MODES = [
    'plexus', 'classic',
    
];
const SHAPES = [
    'circle', 'square', 'triangle', 'diamond',
    
];
const MOVES = [ 'drift', 'rise', 'fall', 'sideways' ];
const OVERLAYS = [ 'solid', 'scrim-bottom', 'scrim-side', 'vignette' ];
const SIZES = [ 0, 1.5, 2.5, 4, 6 ];

/*
 * New heroes only (D-M9b-7): the text colour sits on the hero (the isDefault variation below),
 * and the template's children inherit it instead of each carrying its own white. A light
 * preset can then set dark text on the hero and every child follows. Existing heroes and their
 * children are never rewritten.
 */
const getDynamicTemplate = () => {
    const hasTypography = !!getBlockType('kinetichub/typography');
    const hasButton = !!getBlockType('kinetichub/magnetic-button');

    const typographyBlock = hasTypography ? 'kinetichub/typography' : 'core/heading';
    const paragraphBlock = hasTypography ? 'kinetichub/typography' : 'core/paragraph';
    const buttonBlock = hasButton ? 'kinetichub/magnetic-button' : 'core/button';

    return [
        [
            typographyBlock,
            {
                content: __('Design the Future', 'kinetichub'),
                tagName: 'h1',
                animationType: 'blur',
                speed: 1.3,
                stagger: 0.12,
                threshold: 0.4,
                triggerAlways: true,
                customFontSize: 52,
                customFontSizeMobile: 36,
                customLineHeight: 1.1,
                customLineHeightMobile: 1.2,
                textAlignMobile: 'center',
                style: { typography: { textAlign: 'center' } }
            }
        ],
        [
            paragraphBlock,
            {
                content: __('Hardware-accelerated generative layout containers built for extreme performance.', 'kinetichub'),
                tagName: 'p',
                animationType: 'reveal',
                speed: 1.0,
                stagger: 0.05,
                customFontSize: 18,
                customFontSizeMobile: 16,
                customLineHeight: 1.5,
                customLineHeightMobile: 1.4,
                textAlignMobile: 'center',
                style: { typography: { textAlign: 'center' } }
            }
        ],
        [
            buttonBlock,
            // F-1 (D-M9b-13): new heroes only. A darker green keeps the white label at 5.48:1
            // instead of 2.53:1 on the default accent; core/button keeps the theme's colours.
            hasButton
                ? { text: __('Explore Now', 'kinetichub'), align: 'center', bgColor: '#047857' }
                : { text: __('Explore Now', 'kinetichub'), align: 'center' }
        ]
    ];
};

const HELP_ENGINE = {
    plexus: __('Particles that drift and join up with lines when they come close. Previews live while the hero is selected.', 'kinetichub'),
    classic: __('Your image or the background colour, with no canvas at all. The lightest option on slower devices.', 'kinetichub'),
    
};

/** The colour a block's text is set to, as a hex value when it can be known. */
const textColorOf = (attributes, palette) => {
    if (attributes.style && attributes.style.color && attributes.style.color.text) {
        return toShownColor(attributes.style.color.text, palette);
    }
    if (attributes.textColor) {
        const swatch = palette.find((entry) => entry.slug === attributes.textColor);
        return swatch ? swatch.color : '';
    }
    return '';
};
const backgroundOf = (attributes, palette) => {
    if (attributes.style && attributes.style.color && attributes.style.color.background) {
        return toShownColor(attributes.style.color.background, palette);
    }
    if (attributes.backgroundColor) {
        const swatch = palette.find((entry) => entry.slug === attributes.backgroundColor);
        return swatch ? swatch.color : '';
    }
    return '';
};
const isLight = (hex) => {
    const l = luminance(hex);
    return l !== null && l > 0.6;
};

/** A labelled theme-palette colour picker that stores palette picks as preset variables. */
const PaletteColor = ({ label, help, value, onChange, palette }) => (
    <BaseControl __nextHasNoMarginBottom>
        <BaseControl.VisualLabel>{help ? labelWithHelp(label, help) : label}</BaseControl.VisualLabel>
        <ColorPalette
            value={toShownColor(value, palette)}
            onChange={(v) => onChange(toStoredColor(v, palette))}
            enableAlpha={true}
        />
    </BaseControl>
);

/**
 * The block's editor.
 *
 * @param {Object} props Block edit props.
 * @return {Element} The editor.
 */
const HeroMeshEdit = (props) => {
    const { attributes, setAttributes, isSelected, clientId } = props;
    const {
        bgMode, heroHeightDesktop, heroHeightMobile, contentAlign, mediaUrl,
        objectFit, objectPosition, overlayOpacity, overlayColor, blendMode, overlayStyle,
        
        plexusColor, plexusDensity, plexusDistance, plexusSpeed, plexusInteraction, plexusLineWidth,
        plexusShape, plexusParticleSize, plexusLines, plexusMovement,
        align, parallaxEffect, enableGrain, showPauseControl
    } = attributes;

    const wrapperRef = useRef(null);
    const canvasRef = useRef(null);

    const palette = useSelect((select) => select('core/block-editor').getSettings().colors || [], []);
    setThemePalette(palette); // Brand Aurora and Duotone Photo read it when a preset is applied or matched

    const innerSelected = useSelect((select) => select('core/block-editor').hasSelectedInnerBlock(clientId, true), [clientId]);

    // Resolve as render.php does (H-1): an engine or shape this edition does not draw is shown as it renders.
    const mode = MODES.includes(bgMode) ? bgMode : 'plexus';
    const shape = SHAPES.includes(plexusShape) ? plexusShape : 'circle';
    const move = MOVES.includes(plexusMovement) ? plexusMovement : 'drift';
    const overlayKind = OVERLAYS.includes(overlayStyle) ? overlayStyle : 'solid';
    const psize = Math.max(0, Math.min(12, parseFloat(plexusParticleSize) || 0));
    const linesOn = plexusLines !== false;

    const modesWithImage = [
        'classic',
        
    ];
    const imageModes = [
        ...modesWithImage,
        
    ];
    const isPlaceholder = !mediaUrl && modesWithImage.includes(mode);
    const moves = mode !== 'classic' || !!enableGrain;

    const hasNativeBg = attributes.backgroundColor || (attributes.style && attributes.style.color && attributes.style.color.background);
    let baseEditorColor = '';
    if (!hasNativeBg) {
        
        
        baseEditorColor = '#0f172a';
        
    }

    let finalEditorBackground = baseEditorColor;
    if (modesWithImage.includes(mode) && mediaUrl) {
        const bgSize = objectFit === 'fill' ? '100% 100%' : objectFit;
        finalEditorBackground = `url(${mediaUrl}) ${objectPosition}/${bgSize} no-repeat ${baseEditorColor}`;
    }

    const alignVertical = contentAlign === 'top' ? 'flex-start' : (contentAlign === 'bottom' ? 'flex-end' : 'center');
    const alignClass = align ? `align${align}` : '';

    // The data-* the engine reads, as render.php writes them (new ones only when not default).
    const data = {
        'data-mode': mode,
        'data-media': mediaUrl,
        'data-plexus-color': plexusColor || '#ffffff',
        'data-plexus-density': plexusDensity || 80,
        'data-plexus-dist': plexusDistance || 150,
        'data-plexus-speed': plexusSpeed || 1.0,
        'data-plexus-width': plexusLineWidth || 1.0,
        'data-plexus-int': plexusInteraction || 'repel',
        
    };
    if (shape !== 'circle') data['data-shape'] = shape;
    if (psize > 0) data['data-psize'] = String(psize);
    if (!linesOn) data['data-lines'] = 'false';
    if (move !== 'drift') data['data-move'] = move;
    

    const blockProps = useBlockProps({
        ref: wrapperRef,
        className: `kh-hm-hero-container kh-hm-editor-preview ${alignClass}`,
        style: { width: '100%', position: 'relative', '--kh-hm-desk-h': `${heroHeightDesktop}vh` },
        ...data,
    });

    const hasCanvas = mode !== 'classic';
    useHeroMeshPreview({
        clientId,
        wrapperRef,
        canvasRef,
        mountKey: [ mode, mediaUrl, data['data-use-img-mesh'] || '', hasCanvas ? 1 : 0 ].join('|'),
        engineSig: JSON.stringify(data),
        active: isSelected || innerSelected,
    });

    const innerBlocksProps = useInnerBlocksProps(
        {
            className: "kh-hm-inner-wrap",
            style: { width: '100%', display: 'flex', flexDirection: 'column' }
        },
        { template: getDynamicTemplate() }
    );

    // Light scene: children that carry their own light text colour become hard to read (never rewritten).
    const lightScene = isLight(backgroundOf(attributes, palette));
    const lightChildren = useSelect((select) => {
        if (!lightScene) return 0;
        const be = select('core/block-editor');
        return be.getClientIdsOfDescendants([ clientId ]).filter((id) => isLight(textColorOf(be.getBlockAttributes(id) || {}, palette))).length;
    }, [ clientId, lightScene, palette ]);

    const current = presetModel.match(attributes);
    const currentDef = current ? presetModel.presets[current] : null;
    const instructions = [];
    if (currentDef && currentDef.needsImage && !mediaUrl) {
        instructions.push(__('This scene is built around your image: add one in Background Engine.', 'kinetichub'));
    }
    if (lightChildren > 0) {
        instructions.push(sprintf(
            /* translators: %d: number of blocks inside the hero with their own light text colour. */
            _n(
                '%d block inside this hero has its own light text colour, which is hard to read on this light background. Change it in that block’s Styles tab.',
                '%d blocks inside this hero have their own light text colour, which is hard to read on this light background. Change it in each block’s Styles tab.',
                lightChildren,
                'kinetichub'
            ),
            lightChildren
        ));
    }

    let presetProNote = null;
    
    presetProNote = (
        <ProNote
            text={__('Six more scenes: Midnight Lava, Pastel Mesh, Northern Lights, Brand Aurora (colours from your theme), Liquid Lens and Crystal Showcase.', 'kinetichub')}
        />
    );
    

    const setImage = (m) => setAttributes({ mediaUrl: m.url, mediaId: m.id });

    const overlayInline = overlayKind === 'solid'
        ? { background: overlayColor }
        : { '--kh-hm-ov': overlayColor };

    const sizeOptions = SIZES.map((v) => ({
        value: String(v),
        label: [
            __('Auto', 'kinetichub'),
            __('Small', 'kinetichub'),
            __('Medium', 'kinetichub'),
            __('Large', 'kinetichub'),
            __('Extra Large', 'kinetichub'),
        ][SIZES.indexOf(v)],
    }));
    if (!SIZES.includes(psize)) {
        /* translators: %s: particle radius in pixels. */
        sizeOptions.push({ value: String(psize), label: sprintf(__('Custom (%s px)', 'kinetichub'), psize) });
    }

    
    const keptPro = [];
    if (bgMode && !MODES.includes(bgMode)) keptPro.push('engine');
    const keptShape = plexusShape && !SHAPES.includes(plexusShape);
    const keptEffects = !!(attributes.plexusRotation || attributes.plexusVariedSizes || attributes.plexusTwinkle);
    

    return (
        <>
            <InspectorControls>
                <PanelBody title={__('⚡ Quick Presets', 'kinetichub')} initialOpen={true}>
                    <PresetPicker
                        model={presetModel}
                        attributes={attributes}
                        setAttributes={setAttributes}
                        labels={presetLabels()}
                        notes={presetNotes()}
                        help={__('A preset sets the scene: the engine and its look, the overlay, film grain and the hero’s background and text colour. Every setting stays editable. It never changes your content, your image or how it is framed, the heights and alignment, spacing, typography, visibility or the pause control.', 'kinetichub')}
                        renderArt={({ key }) => <PresetArt presetKey={key} />}
                        instruction={instructions.length ? instructions.map((t, i) => <p key={i} style={{ margin: i ? '6px 0 0' : 0 }}>{t}</p>) : null}
                        proNote={presetProNote}
                    />
                </PanelBody>

                <PanelBody title={__('🎛️ Background Engine', 'kinetichub')} initialOpen={true}>
                    <SelectControl
                        label={labelWithHelp(__('Generative Engine Mode', 'kinetichub'), __('Plexus draws a live canvas of drifting nodes that join up with lines whenever they come close enough. Classic Static draws no canvas at all — the background is just your image or colour, which is the lightest option on slower devices.', 'kinetichub'))}
                        value={mode}
                        help={HELP_ENGINE[mode]}
                        options={[
                            { label: __('Neural Network (Plexus)', 'kinetichub'), value: 'plexus' },
                            { label: __('Classic Static', 'kinetichub'), value: 'classic' },
                            
                        ]}
                        onChange={(v) => setAttributes({ bgMode: v })}
                    />

                    
                    {keptPro.length > 0 && (
                        <InspectorNote text={__('This hero was set up with an engine this edition does not include. It is shown and published as Plexus; the original setting is kept.', 'kinetichub')} />
                    )}
                    <ProNote
                        text={__('Four more canvas engines: Gradient Mesh, animated blobs in three colours of your own; Aurora Silk, drifting fields of coloured light; and two WebGL engines that work on an image you upload — Liquid Displacement ripples it under the cursor, Refractive Lens refracts it through a crystal pattern.', 'kinetichub')}
                    />
                    

                    <InspectorNote text={__('The colour behind the scene is the hero’s background colour, in the Styles tab under Color.', 'kinetichub')} />

                    {imageModes.includes(mode) && (
                        <div style={{ marginTop: '15px', marginBottom: '15px', padding: '10px', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                            <p style={{ marginTop: 0, fontWeight: 'bold' }}>
                                {mode === 'gradient' ? __('Image to blend (optional)', 'kinetichub') : __('Source Image', 'kinetichub')}
                            </p>
                            <MediaUploadCheck>
                                <MediaUpload
                                    onSelect={setImage}
                                    allowedTypes={['image']}
                                    render={({ open }) => (
                                        <Button variant="secondary" onClick={open} style={{ width: '100%', justifyContent: 'center' }}>
                                            {mediaUrl ? __('Change Image', 'kinetichub') : __('Set Image', 'kinetichub')}
                                        </Button>
                                    )}
                                />
                            </MediaUploadCheck>
                            
                        </div>
                    )}

                    {mode === 'classic' && (
                        <>
                            <SelectControl
                                label={labelWithHelp(__('Image Fit', 'kinetichub'), __('Cover fills the hero and crops whatever does not fit. Contain shows the whole image and leaves the background colour around it. Fill stretches the image to the hero, so its proportions change.', 'kinetichub'))}
                                value={objectFit}
                                options={[
                                    { label: __('Cover', 'kinetichub'), value: 'cover' },
                                    { label: __('Contain', 'kinetichub'), value: 'contain' },
                                    { label: __('Fill', 'kinetichub'), value: 'fill' }
                                ]}
                                onChange={(v) => setAttributes({ objectFit: v })}
                            />
                            <SelectControl
                                label={labelWithHelp(__('Image Position', 'kinetichub'), __('Which part of the image stays in view when Cover crops it, and where the image sits when Contain leaves space around it. Fill ignores this.', 'kinetichub'))}
                                value={objectPosition}
                                options={[
                                    { label: __('Center', 'kinetichub'), value: 'center' },
                                    { label: __('Top', 'kinetichub'), value: 'top' },
                                    { label: __('Bottom', 'kinetichub'), value: 'bottom' },
                                    { label: __('Left', 'kinetichub'), value: 'left' },
                                    { label: __('Right', 'kinetichub'), value: 'right' }
                                ]}
                                onChange={(v) => setAttributes({ objectPosition: v })}
                            />
                            <ToggleControl
                                label={labelWithHelp(__('Enable Parallax Effect', 'kinetichub'), __('Pins the background image in place so the hero content scrolls over it. Applies to Classic Static only, and falls back to normal scrolling at 768px and below, where fixed backgrounds are unreliable.', 'kinetichub'))}
                                checked={parallaxEffect}
                                onChange={(v) => setAttributes({ parallaxEffect: v })}
                            />
                        </>
                    )}
                </PanelBody>

                {mode === 'plexus' && (
                    <PanelBody title={__('🌌 Plexus Particles', 'kinetichub')} initialOpen={true}>
                        <SelectControl
                            label={labelWithHelp(__('Particle Shape', 'kinetichub'), __('The shape of each node. Circle is the classic look. Shapes show best with a Particle Size of Medium or larger.', 'kinetichub'))}
                            value={shape}
                            options={[
                                { label: __('Circle', 'kinetichub'), value: 'circle' },
                                { label: __('Square', 'kinetichub'), value: 'square' },
                                { label: __('Triangle', 'kinetichub'), value: 'triangle' },
                                { label: __('Diamond', 'kinetichub'), value: 'diamond' },
                                
                            ]}
                            onChange={(v) => setAttributes({ plexusShape: v })}
                        />
                        <SelectControl
                            label={labelWithHelp(__('Particle Size', 'kinetichub'), __('Auto keeps the classic size, which grows with the line width. The others give every node a fixed size of its own.', 'kinetichub'))}
                            value={String(psize)}
                            options={sizeOptions}
                            onChange={(v) => setAttributes({ plexusParticleSize: parseFloat(v) || 0 })}
                        />
                        
                        
                        {(keptShape || keptEffects) && (
                            <InspectorNote text={__('This hero has particle settings this edition does not draw: Star and Mixed shapes show as circles, and Rotation, Varied Sizes and Twinkle are left out. The settings are kept.', 'kinetichub')} />
                        )}
                        <ProNote text={__('Star and Mixed shapes, Rotation, Varied Sizes and Twinkle.', 'kinetichub')} />
                        
                        <RangeControl label={labelWithHelp(__('Node Density', 'kinetichub'), __('How many nodes drift across the canvas. Capped at 40 on screens 768px and below, whatever you set here. The editor preview draws at most 60.', 'kinetichub'))} value={plexusDensity} onChange={(v) => setAttributes({ plexusDensity: v })} min={10} max={100} step={1} />
                        <PaletteColor
                            label={__('Network Color', 'kinetichub')}
                            value={plexusColor}
                            onChange={(v) => setAttributes({ plexusColor: v })}
                            palette={palette}
                        />
                    </PanelBody>
                )}

                {mode === 'plexus' && (
                    <PanelBody title={__('🔗 Plexus Network & Motion', 'kinetichub')} initialOpen={true}>
                        <ToggleControl
                            label={labelWithHelp(__('Connecting Lines', 'kinetichub'), __('Joins nodes that come close with a line that fades as they part. Off: only the nodes are drawn.', 'kinetichub'))}
                            checked={linesOn}
                            onChange={(v) => setAttributes({ plexusLines: v })}
                        />
                        {linesOn && (
                            <>
                                <RangeControl label={labelWithHelp(__('Connection Distance', 'kinetichub'), __('In pixels. Two nodes are joined by a line once they are closer than this, and the line fades as they drift apart. Large values mean many more lines to draw each frame.', 'kinetichub'))} value={plexusDistance} onChange={(v) => setAttributes({ plexusDistance: v })} min={20} max={200} step={1} />
                                <RangeControl label={labelWithHelp(__('Line Width', 'kinetichub'), __('Thickness of the connecting lines, in pixels.', 'kinetichub'))} value={plexusLineWidth} onChange={(v) => setAttributes({ plexusLineWidth: v })} min={0.5} max={3.0} step={0.5} />
                            </>
                        )}
                        <SelectControl
                            label={labelWithHelp(__('Movement Pattern', 'kinetichub'), __('Drift wanders in every direction, the classic look. Rise, Fall and Sideways carry every node the same way and bring it back in at the opposite edge.', 'kinetichub'))}
                            value={move}
                            options={[
                                { label: __('Drift', 'kinetichub'), value: 'drift' },
                                { label: __('Rise', 'kinetichub'), value: 'rise' },
                                { label: __('Fall', 'kinetichub'), value: 'fall' },
                                { label: __('Sideways', 'kinetichub'), value: 'sideways' },
                            ]}
                            onChange={(v) => setAttributes({ plexusMovement: v })}
                        />
                        <RangeControl label={labelWithHelp(__('Movement Speed', 'kinetichub'), __('How fast the nodes drift. It scales their starting velocity, so higher values also scatter them apart sooner.', 'kinetichub'))} value={plexusSpeed} onChange={(v) => setAttributes({ plexusSpeed: v })} min={0.1} max={3.0} step={0.1} />
                        <SelectControl
                            label={labelWithHelp(__('Cursor Interaction', 'kinetichub'), __('Repel pushes nodes away from the pointer within about 150px and Attract pulls them in from about 200px. Constellation leaves the nodes alone and instead draws lines from the pointer to the ones near it. None ignores the pointer, and is the cheapest.', 'kinetichub'))} value={plexusInteraction}
                            options={[ {label: __('Repel (Push)', 'kinetichub'), value: 'repel'}, {label: __('Attract (Pull)', 'kinetichub'), value: 'attract'}, {label: __('Constellation (Lines)', 'kinetichub'), value: 'constellation'}, {label: __('None', 'kinetichub'), value: 'none'} ]}
                            onChange={(v) => setAttributes({ plexusInteraction: v })}
                        />
                    </PanelBody>
                )}

                

                <PanelBody title={__('✨ Overlay & Readability', 'kinetichub')} initialOpen={false}>
                    <SelectControl
                        label={labelWithHelp(__('Overlay Style', 'kinetichub'), __('Solid tints the whole hero evenly. Bottom Scrim and Side Scrim deepen the tint only where text usually sits; Side Scrim covers the start of the line and becomes a bottom scrim at 768px and below. Vignette tints the edges and leaves the centre clear.', 'kinetichub'))}
                        value={overlayKind}
                        options={[
                            { label: __('Solid', 'kinetichub'), value: 'solid' },
                            { label: __('Bottom Scrim', 'kinetichub'), value: 'scrim-bottom' },
                            { label: __('Side Scrim', 'kinetichub'), value: 'scrim-side' },
                            { label: __('Vignette', 'kinetichub'), value: 'vignette' },
                        ]}
                        onChange={(v) => setAttributes({ overlayStyle: v })}
                    />
                    <p style={{ marginBottom: '5px', fontSize: '12px', fontWeight: 'bold', display: 'flex', alignItems: 'center' }}>
                        {__('Overlay Tint Color', 'kinetichub')}
                        <InspectorHelp
                            label={__('Overlay Tint Color', 'kinetichub')}
                            text={__('The colour laid over the background, behind your content. It stays invisible until Opacity Level is above 0.', 'kinetichub')}
                        />
                    </p>
                    <ColorPalette value={toShownColor(overlayColor, palette)} onChange={(v) => setAttributes({ overlayColor: toStoredColor(v, palette) })} enableAlpha={true} />
                    <RangeControl label={labelWithHelp(__('Opacity Level', 'kinetichub'), __('How strongly the tint covers the background. Raising it is the usual way to keep text readable over a busy image or a moving canvas.', 'kinetichub'))} value={overlayOpacity} onChange={(v) => setAttributes({ overlayOpacity: v })} min={0} max={1} step={0.1} />
                    <SelectControl
                        label={labelWithHelp(__('Overlay Blend Mode', 'kinetichub'), __('How the tint mixes with the background beneath it. Normal simply lays the colour on top; the others combine the two and cost more to render.', 'kinetichub'))} value={blendMode}
                        options={[ { label: __('Normal', 'kinetichub'), value: 'normal' }, { label: __('Multiply', 'kinetichub'), value: 'multiply' }, { label: __('Overlay', 'kinetichub'), value: 'overlay' }, { label: __('Screen', 'kinetichub'), value: 'screen' }, { label: __('Color Dodge', 'kinetichub'), value: 'color-dodge' }, { label: __('Difference', 'kinetichub'), value: 'difference' } ]}
                        onChange={(v) => setAttributes({ blendMode: v })}
                    />
                    <ToggleControl
                        label={labelWithHelp(__('Enable Film Grain Noise', 'kinetichub'), __('Lays a fine noise texture over the whole hero. The texture drifts slowly while the hero is on screen, and holds still for visitors who ask for reduced motion.', 'kinetichub'))}
                        checked={enableGrain}
                        onChange={(v) => setAttributes({ enableGrain: v })}
                    />
                </PanelBody>

                {moves && (
                    <PanelBody title={__('🎞️ Motion Accessibility', 'kinetichub')} initialOpen={false}>
                        <InspectorNote
                            text={mode === 'classic'
                                ? __('The film grain drifts continuously while the hero is on screen. Visitors whose device asks for reduced motion see it still.', 'kinetichub')
                                : __('The background moves continuously while the hero is on screen. Visitors whose device asks for reduced motion see a still scene instead.', 'kinetichub')}
                        />
                        <ToggleControl
                            label={__('Show pause control', 'kinetichub')}
                            help={showPauseControl
                                ? __('A small pause button sits in the corner of the hero on the live site. Visitors can stop the animation and start it again.', 'kinetichub')
                                : __('Off: visitors who do not use reduced motion have no way to stop the animation (WCAG 2.2.2 Pause, Stop, Hide).', 'kinetichub')}
                            checked={!!showPauseControl}
                            onChange={(v) => setAttributes({ showPauseControl: v })}
                            __nextHasNoMarginBottom
                        />
                    </PanelBody>
                )}

                <PanelBody title={__('📐 Layout', 'kinetichub')} initialOpen={false}>
                    <RangeControl label={labelWithHelp(__('Desktop Height (vh)', 'kinetichub'), __('A minimum height, as a percentage of the browser window: 100 is one full screen. Content taller than this pushes the hero further down.', 'kinetichub'))} value={heroHeightDesktop} onChange={(v) => setAttributes({ heroHeightDesktop: v })} min={20} max={200} />
                    <RangeControl label={labelWithHelp(__('Mobile Height (vh)', 'kinetichub'), __('The same minimum height, used at 768px and below.', 'kinetichub'))} value={heroHeightMobile} onChange={(v) => setAttributes({ heroHeightMobile: v })} min={20} max={200} />
                    <SelectControl
                        label={__('Vertical Alignment', 'kinetichub')} value={contentAlign}
                        options={[ { label: __('Top', 'kinetichub'), value: 'top' }, { label: __('Center', 'kinetichub'), value: 'center' }, { label: __('Bottom', 'kinetichub'), value: 'bottom' } ]}
                        onChange={(v) => setAttributes({ contentAlign: v })}
                    />

                    
                    {/* Last thing in the last panel FREE has, which is
                      * exactly where the PRO Visibility panel begins. */}
                    <ProNote
                        text={__('Per-device visibility, for hiding the whole hero at 768px and below or on desktop only — useful when a lighter block takes its place on small screens.', 'kinetichub')}
                    />
                    
                </PanelBody>

                
            </InspectorControls>

            <div {...blockProps}>
                <ResizableBox
                    className="kh-hm-resizable-wrap"
                    size={{ height: 'auto' }}
                    minHeight={`${heroHeightDesktop}vh`}
                    enable={{ top: false, right: false, bottom: true, left: false, topRight: false, bottomRight: false, bottomLeft: false, topLeft: false }}
                    onResizeStop={(event, direction, elt) => {
                        const newHeightVh = Math.round((elt.offsetHeight / window.innerHeight) * 100);
                        setAttributes({ heroHeightDesktop: newHeightVh });
                    }}
                    showHandle={isSelected}
                    style={{ width: '100%', position: 'relative', display: 'flex', flexDirection: 'column' }}
                >
                    <div style={{ background: finalEditorBackground, position: 'relative', overflow: 'hidden', height: '100%', minHeight: '100%', flexGrow: 1, display: 'flex', flexDirection: 'column' }}>

                        {hasCanvas && (
                            <canvas ref={canvasRef} className="kh-hm-canvas-engine" aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 0 }}></canvas>
                        )}

                        <div
                            className={`kh-hm-editor-overlay${overlayKind === 'solid' ? '' : ` kh-hm-overlay--${overlayKind}`}`}
                            style={{ ...overlayInline, opacity: overlayOpacity, mixBlendMode: blendMode, position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1, margin: 0, padding: 0 }}
                        ></div>

                        {isPlaceholder && (
                            <div style={{ position: 'absolute', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.85)', backdropFilter: 'blur(5px)' }}>
                                <div style={{ width: '90%', maxWidth: '400px', background: '#fff', border: '2px dashed #cbd5e1', padding: '30px', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}>
                                    <MediaPlaceholder
                                        icon="cover-image"
                                        labels={{ title: __('Upload Source Image', 'kinetichub'), instructions: __('Required for this engine mode.', 'kinetichub') }}
                                        onSelect={setImage}
                                        accept="image/*"
                                        allowedTypes={['image']}
                                    />
                                </div>
                            </div>
                        )}

                        <div className="kh-hm-content-layer" style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', flexGrow: 1, justifyContent: alignVertical, padding: '5% 10%', boxSizing: 'border-box', width: '100%' }}>
                            <div {...innerBlocksProps} />
                        </div>

                        {/*
                          * Plexus, Gradient and Aurora preview live (editor-preview.js),
                          * and Classic Static has no canvas, so only the two WebGL engines
                          * still differ from the live site: the editor shows their image.
                          * Held back while the media placeholder is up, which is the thing
                          * to read first and sits at z-index 50 over this corner anyway.
                          */}
                        

                    </div>
                </ResizableBox>
            </div>
        </>
    );
};

registerBlockType(metadata.name, withInserterPreview(metadata.name, {
    icon: 'cover-image',

    variations: [
        {
            name: 'kh-hm-default',
            title: metadata.title,
            description: metadata.description,
            isDefault: true,
            scope: [ 'inserter' ],
            attributes: { style: { color: { text: '#ffffff' } } },
        },
    ],

    edit: HeroMeshEdit,

    save: () => <InnerBlocks.Content />
}));
