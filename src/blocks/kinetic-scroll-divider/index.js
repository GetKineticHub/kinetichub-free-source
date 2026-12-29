/**
 * Kinetic Scroll Divider - Editor Interface
 * Version: 1.0.2
 */

import './style.scss';
import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import { PanelBody, RangeControl, SelectControl, ColorPalette, ToggleControl, GradientPicker, TextControl } from '@wordpress/components';
import { __, isRTL } from '@wordpress/i18n';
import { InspectorNote, labelWithHelp } from '../../components/InspectorUX';

import { ProNote } from '../../components/InspectorUX';

import { PresetPicker } from '../../components/PresetPicker';
import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';
import { getPresentation, DividerInner, centerIconOptions } from './presentation';
import { presetModel } from './presets';
import { PresetArt, presetLabels, presetNotes } from './preset-art';

const dividerIcon = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 12H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 4V8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 16V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;

/*
 * Draw Animation options, labelled by what the line actually does. The stored values
 * are unchanged: 'draw-right' grows from the line's start edge (transform-origin left
 * in the LTR sheet) and 'draw-left' from its end edge, and the generated RTL sheet
 * mirrors both origins. So in a left-to-right site draw-right starts at the left, and
 * in a right-to-left site it starts at the right. The 1.3.0 labels were the wrong way
 * round in LTR; only the labels change, never a saved divider.
 */
const drawOptions = () => {
    const fromStart = isRTL() ? __('Draw from Right', 'kinetichub') : __('Draw from Left', 'kinetichub');
    const fromEnd = isRTL() ? __('Draw from Left', 'kinetichub') : __('Draw from Right', 'kinetichub');
    return [
        { label: __('Draw from Center', 'kinetichub'), value: 'draw-center' },
        { label: fromStart, value: 'draw-right' },
        { label: fromEnd, value: 'draw-left' },
        { label: __('Fade In', 'kinetichub'), value: 'fade-in' },
    ];
};

registerBlockType(metadata.name, withInserterPreview(metadata.name, {
    icon: dividerIcon,
    edit: (props) => {
        const { attributes, setAttributes, isSelected } = props;
        const {
            lineColor, lineOpacity, thickness, widthPercent, duration,
            alignment, borderStyle, animStyle, visibility, spacingPreset,
            glowEffect, glowIntensity,
            maxWidthPx, triggerOffset, mobileBehavior, mobileWidthPercent,
            reducedMotionBehavior, glowColorMode, staticOnMobile,
            lineType, gradientColor, scrollTether, easingMode, opacityCurve,
            centerMode, centerIcon, centerIconSize, centerText, centerTextSize,
            centerTextUppercase, centerColor, centerGap,
            centerBadgeColor, centerBadgePadding, centerBadgeRadius
        } = attributes;

        /*
         * What the canvas draws comes from presentation.js, shared with the
         * preset tiles: the classes and custom properties render.php prints,
         * with the PRO values read only in the PRO build.
         */
        const presentation = getPresentation(attributes);
        const trimmedCenterText = presentation.centerText;
        const editorLineType = presentation.lineType;
        let showBorderStyle = true;
        
        const editorScrollTether = presentation.scrollTether;
        const editorCenterBadge = presentation.centerBadge;

        const blockProps = useBlockProps({
            className: [...presentation.classes, isSelected ? 'is-selected-in-editor' : ''].filter(Boolean).join(' '),
            style: presentation.style
        });

        /*
         * Quick Presets (presets.js): one undo step, every setting editable
         * afterwards, the current preset derived from the settings. A preset
         * never writes the label text, alignment, spacing, device visibility,
         * mobile or reduced-motion settings or the trigger offset; a label
         * preset on a divider without text asks for it here instead.
         */
        const presetInstruction = 'text' === presetModel.needs(presetModel.match(attributes)) && '' === trimmedCenterText
            ? __('This preset shows a label. Type it in Center Element → Label; until then the divider shows its plain line.', 'kinetichub')
            : null;
        let presetHelp = __('A preset sets the divider’s look: line color, thickness, width and style, the draw animation, glow and center element. Every setting stays editable. It never changes your label text, alignment, vertical spacing or device visibility.', 'kinetichub');
        
        let presetProNote = null;
        
        presetProNote = (
            <ProNote
                text={__('Five more presets: Gradient Horizon, Reading Progress, Luxury Gold, Badge Chapter and Ocean Wave.', 'kinetichub')}
            />
        );
        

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
                            help={presetHelp}
                            renderArt={({ key, attributes: next }) => <PresetArt presetKey={key} attributes={next} />}
                            instruction={presetInstruction}
                            proNote={presetProNote}
                        />
                    </PanelBody>

                    <PanelBody title={__('🎨 Styling & Geometry', 'kinetichub')} initialOpen={true}>
                        
                        

                        {editorLineType !== 'gradient' && (
                            <div style={{ marginBottom: '15px' }}>
                                <p style={{ fontWeight: 'bold', marginTop: 0, marginBottom: '10px' }}>{__('Line Color', 'kinetichub')}</p>
                                <ColorPalette 
                                    value={lineColor} 
                                    onChange={(v) => setAttributes({ lineColor: v || '#10b981' })} 
                                />
                            </div>
                        )}
                        
                        <RangeControl label={__('Line Opacity', 'kinetichub')} value={lineOpacity} onChange={(v) => setAttributes({ lineOpacity: v })} min={0.1} max={1} step={0.1} />
                        <RangeControl label={__('Thickness (px)', 'kinetichub')} value={thickness} onChange={(v) => setAttributes({ thickness: v })} min={1} max={20} />
                        <RangeControl label={__('Width (%)', 'kinetichub')} value={widthPercent} onChange={(v) => setAttributes({ widthPercent: v })} min={10} max={100} />
                        
                        
                        
                        {/* The seat the width cap takes in PRO. The gradient it names is
                          * chosen at the top of the same panel, so both halves of what PRO
                          * adds to the line itself are found in one place. */}
                        <ProNote
                            text={__('Gradient line colors, Wave and Zigzag line shapes, and a maximum width in pixels that stops the divider growing past a set size on wide screens.', 'kinetichub')}
                        />
                        

                        <SelectControl 
                            label={labelWithHelp(__('Vertical Spacing', 'kinetichub'), __('A quick preset. For precise control use the native Padding option in the block sidebar — it overrides this preset.', 'kinetichub'))}
                            value={spacingPreset || 'normal'} 
                            options={[
                                { label: __('Tight', 'kinetichub'), value: 'tight' }, 
                                { label: __('Normal', 'kinetichub'), value: 'normal' }, 
                                { label: __('Spacious', 'kinetichub'), value: 'spacious' }
                            ]} 
                            onChange={(v) => setAttributes({ spacingPreset: v })} 
                        />
                        <SelectControl label={__('Alignment', 'kinetichub')} value={alignment} options={[{ label: __('Left', 'kinetichub'), value: 'left' }, { label: __('Center', 'kinetichub'), value: 'center' }, { label: __('Right', 'kinetichub'), value: 'right' }]} onChange={(v) => setAttributes({ alignment: v })} />
                        
                        {showBorderStyle && (
                            <SelectControl label={labelWithHelp(__('Border Style', 'kinetichub'), __('Double draws two parallel rules, each as thick as Thickness.', 'kinetichub'))} value={borderStyle} options={[{ label: __('Solid', 'kinetichub'), value: 'solid' }, { label: __('Dashed', 'kinetichub'), value: 'dashed' }, { label: __('Dotted', 'kinetichub'), value: 'dotted' }, { label: __('Double', 'kinetichub'), value: 'double' }]} onChange={(v) => setAttributes({ borderStyle: v })} />
                        )}
                        
                    </PanelBody>

                    <PanelBody title={__('💠 Center Element', 'kinetichub')} initialOpen={false}>
                        <SelectControl
                            label={labelWithHelp(__('Center Element', 'kinetichub'), __('Breaks the line in the middle with a small icon or a short label, and the line draws around it. None keeps the plain divider.', 'kinetichub'))}
                            value={['icon', 'text'].includes(centerMode) ? centerMode : 'none'}
                            options={[
                                { label: __('None', 'kinetichub'), value: 'none' },
                                { label: __('Icon', 'kinetichub'), value: 'icon' },
                                { label: __('Text', 'kinetichub'), value: 'text' }
                            ]}
                            onChange={(v) => setAttributes(
                                // Start a text center with a word, so choosing Text shows something at once.
                                v === 'text' && trimmedCenterText === ''
                                    ? { centerMode: v, centerText: __('Section', 'kinetichub') }
                                    : { centerMode: v }
                            )}
                        />

                        {centerMode === 'icon' && (
                            <>
                                <SelectControl
                                    label={__('Icon', 'kinetichub')}
                                    value={centerIcon}
                                    options={centerIconOptions()}
                                    onChange={(v) => setAttributes({ centerIcon: v })}
                                />
                                <RangeControl label={__('Icon Size (px)', 'kinetichub')} value={centerIconSize} onChange={(v) => setAttributes({ centerIconSize: v })} min={12} max={64} />
                            </>
                        )}

                        {centerMode === 'text' && (
                            <>
                                <TextControl
                                    label={__('Label', 'kinetichub')}
                                    help={__('A word or two reads best. Left empty, the divider shows its plain line.', 'kinetichub')}
                                    value={centerText}
                                    onChange={(v) => setAttributes({ centerText: v })}
                                />
                                <RangeControl label={__('Text Size (px)', 'kinetichub')} value={centerTextSize} onChange={(v) => setAttributes({ centerTextSize: v })} min={11} max={40} />
                                <ToggleControl label={__('Uppercase Letters', 'kinetichub')} checked={!!centerTextUppercase} onChange={(v) => setAttributes({ centerTextUppercase: v })} />
                            </>
                        )}

                        {(centerMode === 'icon' || centerMode === 'text') && (
                            <>
                                <div style={{ marginBottom: '15px' }}>
                                    <p style={{ fontWeight: 'bold', marginTop: 0, marginBottom: '10px' }}>{centerMode === 'icon' ? __('Icon Color', 'kinetichub') : __('Text Color', 'kinetichub')}</p>
                                    <ColorPalette
                                        value={centerColor}
                                        onChange={(v) => setAttributes({ centerColor: v || '' })}
                                    />
                                </div>
                                {!centerColor && (
                                    <InspectorNote
                                        text={centerMode === 'icon' && editorLineType !== 'gradient'
                                            ? __('Unset, the icon uses the line color.', 'kinetichub')
                                            : __('Unset, it uses the text color of the page.', 'kinetichub')}
                                    />
                                )}
                                <RangeControl
                                    label={labelWithHelp(__('Gap (px)', 'kinetichub'), __('The space between the center element and the line on each side.', 'kinetichub'))}
                                    value={centerGap}
                                    onChange={(v) => setAttributes({ centerGap: v })}
                                    min={0}
                                    max={64}
                                />

                                
                                
                                {/* Only once a center element is chosen, where the badge
                                  * controls would be: they style that element and nothing else. */}
                                <ProNote
                                    text={__('A badge behind the center element: a soft tinted fill or an outline ring, with its own color, padding and corner radius.', 'kinetichub')}
                                />
                                
                            </>
                        )}
                    </PanelBody>

                    <PanelBody title={__('🎬 Scroll Animation', 'kinetichub')} initialOpen={false}>
                        

                        <SelectControl label={labelWithHelp(__('Draw Animation', 'kinetichub'), __('The editor shows the finished line; the draw itself plays on the live frontend.', 'kinetichub'))} value={animStyle} options={drawOptions()} onChange={(v) => setAttributes({ animStyle: v })} />
                        
                        {editorScrollTether !== 'scrub' && (
                            <RangeControl label={__('Animation Duration (s)', 'kinetichub')} value={duration} onChange={(v) => setAttributes({ duration: v })} min={0.2} max={4} step={0.1} />
                        )}
                        
                        
                        
                        {/* Last in the panel either way: the easing, curve and offset
                          * controls sit here, and the engine mode they follow is the first
                          * thing this panel asks in PRO. */}
                        <ProNote
                            text={__('Scroll-tethered scrubbing that ties the draw to the scrollbar, easing and opacity curves, and a trigger offset that moves where the animation starts.', 'kinetichub')}
                        />
                        
                    </PanelBody>

                    <PanelBody title={__('✨ Glow Effects', 'kinetichub')} initialOpen={false}>
                        <ToggleControl label={__('Enable Neon Glow', 'kinetichub')} checked={glowEffect} onChange={(v) => setAttributes({ glowEffect: v })} />
                        {glowEffect && (
                            <>
                                
                                
                                {/* Only once the glow is switched on, where its two premium
                                  * controls would be. No stand-in control: a select offering the
                                  * value it already holds cannot do anything. */}
                                <ProNote
                                    text={__('Medium and High glow intensity, plus glow color modes — a white tint, or a soft mix with the line color.', 'kinetichub')}
                                />
                                
                            </>
                        )}
                    </PanelBody>

                    <PanelBody title={__('📱 Visibility & Mobile', 'kinetichub')} initialOpen={false}>
                        <SelectControl 
                            label={__('Device Visibility', 'kinetichub')} 
                            value={visibility} 
                            options={[
                                { label: __('All Devices', 'kinetichub'), value: 'all' },
                                { label: __('Desktop Only', 'kinetichub'), value: 'desktop' },
                                { label: __('Mobile Only', 'kinetichub'), value: 'mobile' }
                            ]} 
                            onChange={(v) => setAttributes({ visibility: v })} 
                        />

                        
                        
                        {/* After Device Visibility, which FREE keeps: everything PRO adds
                          * here is the same question asked on a smaller screen. */}
                        <ProNote
                            text={__('Mobile handling for the divider — thinner, shorter or hidden on small screens — a static mobile version with no draw animation, and control over what visitors who prefer reduced motion see.', 'kinetichub')}
                        />
                        
                    </PanelBody>
                </InspectorControls>

                <div {...blockProps} style={{...blockProps.style, minHeight: '40px'}}>
                    <DividerInner presentation={presentation} selected={isSelected} />
                </div>
            </>
        );
    },
    save: () => null
}));
