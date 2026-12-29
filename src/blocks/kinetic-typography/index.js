/**
 * Kinetic Typography - Editor Interface
 * Version: 1.0.0
 */

import './style.scss';
import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, RichText, RichTextToolbarButton, InspectorControls, ColorPalette } from '@wordpress/block-editor';
import { registerFormatType, applyFormat, removeFormat, create, toHTMLString } from '@wordpress/rich-text';
import { useSelect, useDispatch, dispatch } from '@wordpress/data';
import { useMemo, cloneElement } from '@wordpress/element';
import {
    PanelBody,
    SelectControl,
    RangeControl,
    ToggleControl,
    TextControl,
    BaseControl,
    Button,
    __experimentalDivider as Divider
} from '@wordpress/components';
import { plus, trash } from '@wordpress/icons';
import { __, sprintf } from '@wordpress/i18n';

import { InspectorNotice, InspectorNote, labelWithHelp } from '../../components/InspectorUX';

import { ProNote } from '../../components/InspectorUX';



import { KineticEditorNotice } from '../../components/EditorNotice';

import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';
import { PRESETS, presetBundle, matchPreset } from './presets';

/*
 * Accent Words: an inline format stored as <span class="kh-ty-accent"> in the
 * content. render.php turns each run of accented words into one wrapper drawn
 * outside the animated word boxes; here the span is styled statically.
 */
const ACCENT_FORMAT = 'kinetichub/accent';

const isSpaceChar = (char) => /\s/.test(char);

// Trim the selection's outer whitespace, then grow it to whole words. A caret alone selects its word.
const snapToWords = (text, start, end) => {
    let from = Math.min(start, end);
    let to = Math.max(start, end);

    while (from < to && isSpaceChar(text[from])) {
        from++;
    }
    while (to > from && isSpaceChar(text[to - 1])) {
        to--;
    }
    while (from > 0 && !isSpaceChar(text[from - 1])) {
        from--;
    }
    while (to < text.length && !isSpaceChar(text[to])) {
        to++;
    }

    return [from, to];
};

/*
 * Accent colours picked from the palette are stored as the preset variable,
 * not the swatch's raw value. Palettes may hold values the frontend cannot
 * carry -- Twenty Twenty-Five's accent-6 is a color-mix(), and core's style
 * sanitizer also drops rgb()/hsl() inside custom properties -- while a preset
 * var() survives it and follows the theme. The picker is shown the raw value
 * again so its swatch stays selected. Custom picks are hex already.
 */
const PRESET_COLOR = /^var\(--wp--preset--color--([a-z0-9-]+)\)$/;

const toStoredColor = (value, palette) => {
    const swatch = value ? palette.find((entry) => entry.color === value) : null;

    return swatch && /^[a-z0-9-]+$/.test(swatch.slug || '') ? `var(--wp--preset--color--${swatch.slug})` : value;
};

const toShownColor = (value, palette) => {
    const preset = value ? PRESET_COLOR.exec(value) : null;
    const swatch = preset ? palette.find((entry) => entry.slug === preset[1]) : null;

    return swatch ? swatch.color : value;
};

const accentIcon = (
    <svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
        <path d="M7.5 15L12 4l4.5 11M9.1 11.2h5.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 19.25h14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
);

/*
 * Rotating Words: an inline format stored as <span class="kh-ty-rotate">. Its
 * words are phrase 1 of the block's single rotating slot; the other phrases
 * live in the rotatingWords attribute. The editor shows phrase 1 statically.
 */
const ROTATE_FORMAT = 'kinetichub/rotate';

// Formats register editor-wide; their buttons only belong to this block's text.
const useInTypography = () => useSelect((select) => {
    const store = select('core/block-editor');
    const clientId = store.getSelectedBlockClientId();

    return !!clientId && store.getBlockName(clientId) === metadata.name;
}, []);

const hasFormatIn = (value, type, from, to) => {
    for (let i = from; i < to; i++) {
        const formats = value.formats[i];

        if (formats && formats.some((format) => format.type === type)) {
            return true;
        }
    }

    return false;
};

const formatNotice = (message) => {
    dispatch('core/notices').createNotice('info', message, {
        type: 'snackbar',
        id: 'kinetichub-typography-format'
    });
};

const OVERLAP_MESSAGE = () => __('Accent and Rotate can’t share words. Remove the other format from these words first, or select different words.', 'kinetichub');

const AccentToolbarButton = ({ isActive, value, onChange }) => {
    const inTypography = useInTypography();

    if (!inTypography) {
        return null;
    }

    const toggle = () => {
        const { text, start, end } = value;

        if (typeof start !== 'number' || typeof end !== 'number') {
            return;
        }

        // A caret inside an accent removes that whole accented run.
        if (isActive && start === end) {
            onChange(removeFormat(value, ACCENT_FORMAT));
            return;
        }

        const [from, to] = snapToWords(text, start, end);

        if (from === to) {
            return;
        }

        if (!isActive && hasFormatIn(value, ROTATE_FORMAT, from, to)) {
            formatNotice(OVERLAP_MESSAGE());
            return;
        }

        onChange(isActive
            ? removeFormat(value, ACCENT_FORMAT, from, to)
            : applyFormat(value, { type: ACCENT_FORMAT }, from, to));
    };

    return (
        <RichTextToolbarButton
            name="unknown"
            icon={accentIcon}
            title={__('Accent', 'kinetichub')}
            onClick={toggle}
            isActive={isActive}
        />
    );
};

registerFormatType(ACCENT_FORMAT, {
    title: __('Accent', 'kinetichub'),
    tagName: 'span',
    className: 'kh-ty-accent',
    edit: AccentToolbarButton
});

const rotateIcon = (
    <svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
        <path d="M5.2 10A7 7 0 0 1 17.6 6.4M18.8 14a7 7 0 0 1-12.4 3.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M18.2 2.9v3.9h-3.9M5.8 21.1v-3.9h3.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9 12h6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
);

const RotateToolbarButton = ({ isActive, value, onChange }) => {
    const inTypography = useInTypography();

    if (!inTypography) {
        return null;
    }

    const toggle = () => {
        const { text, start, end } = value;

        if (typeof start !== 'number' || typeof end !== 'number') {
            return;
        }

        // There is one slot: Rotate inside it removes the slot.
        if (isActive) {
            onChange(removeFormat(value, ROTATE_FORMAT, 0, text.length));
            return;
        }

        let [from, to] = snapToWords(text, start, end);
        const lineEnd = text.indexOf('\n', from);

        // A slot stays on the line it starts on.
        if (lineEnd !== -1 && lineEnd < to) {
            to = lineEnd;

            while (to > from && isSpaceChar(text[to - 1])) {
                to--;
            }
        }

        if (from === to) {
            return;
        }

        if (hasFormatIn(value, ACCENT_FORMAT, from, to)) {
            formatNotice(OVERLAP_MESSAGE());
            return;
        }

        const moved = hasFormatIn(value, ROTATE_FORMAT, 0, text.length);

        onChange(applyFormat(removeFormat(value, ROTATE_FORMAT, 0, text.length), { type: ROTATE_FORMAT }, from, to));

        if (moved) {
            formatNotice(__('A block has one rotating slot, so it moved to this selection.', 'kinetichub'));
        }
    };

    return (
        <RichTextToolbarButton
            name="unknown"
            icon={rotateIcon}
            title={__('Rotate', 'kinetichub')}
            onClick={toggle}
            isActive={isActive}
        />
    );
};

registerFormatType(ROTATE_FORMAT, {
    title: __('Rotate', 'kinetichub'),
    tagName: 'span',
    className: 'kh-ty-rotate',
    edit: RotateToolbarButton
});

/*
 * Quick Presets. The picker writes a preset's bundle (presets.js) in one
 * undo step and shows a preset as chosen only while the block still matches
 * it, so nothing about presets is saved. The samples are editor-only inline
 * styles, drawn in the block's own default accent and glow colours.
 */
const PRESET_LABELS = {
    'clean-reveal': __('Clean Reveal', 'kinetichub'),
    'soft-focus': __('Soft Focus', 'kinetichub'),
    'underlined-hero': __('Underlined Hero', 'kinetichub'),
    'rotating-headline': __('Rotating Headline', 'kinetichub'),
    
};

const PRESET_NOTES = {
    'clean-reveal': __('Whole words rise out of a mask, one after another. Calm and legible: the safe choice for most headlines.', 'kinetichub'),
    'soft-focus': __('Words drift into focus from a soft blur. A quiet entrance for editorial pages and calmer sections.', 'kinetichub'),
    'underlined-hero': __('Letters slide up crisply, then an underline draws itself beneath the accented words.', 'kinetichub'),
    'rotating-headline': __('Words rise into place, then the rotating slot slides through its phrases for as long as the headline is on screen.', 'kinetichub'),
    
};

const PRESET_SAMPLES = {
    'clean-reveal': { fontWeight: 600 },
    'soft-focus': { fontWeight: 400, opacity: 0.6, textShadow: '0 0 3px currentColor' },
    'underlined-hero': { fontWeight: 600, textDecoration: 'underline', textDecorationThickness: '2px', textUnderlineOffset: '3px' },
    'rotating-headline': { fontWeight: 600 },
    
};

const QuickPresets = ({ attributes, setAttributes, hasAccent, rotateSlot, hasPhrases }) => {
    const { __unstableMarkLastChangeAsPersistent: markLastChangeAsPersistent } = useDispatch('core/block-editor');
    const current = matchPreset(attributes);
    const needs = current ? PRESETS[current].needs : null;

    // Its own undo step: earlier typing is closed first, and a next preset starts a new step.
    const markPersistent = () => {
        if (typeof markLastChangeAsPersistent === 'function') {
            markLastChangeAsPersistent();
        }
    };

    const apply = (key) => {
        markPersistent();
        setAttributes(presetBundle(key));
        markPersistent();
    };

    let instruction = '';

    if (needs === 'accent' && !hasAccent) {
        instruction = __('Now select the words to emphasise, then click Accent in the block toolbar.', 'kinetichub');
    } else if (needs === 'rotate' && !rotateSlot) {
        instruction = __('Now select the word that should change, click Rotate in the block toolbar, and add its other phrases under Rotating Words.', 'kinetichub');
    } else if (needs === 'rotate' && !hasPhrases) {
        instruction = __('Now add the phrases it rotates to under Rotating Words.', 'kinetichub');
    }

    return (
        <>
            <BaseControl.VisualLabel>
                {labelWithHelp(__('Preset', 'kinetichub'), __('Sets the animation, the effects and the accent and rotation styles together, replacing whatever another preset set. Your text and its formats, the rotating phrases, the heading tag, typography, responsive sizes, visibility and every colour you chose stay as they are. Undo reverts a preset in one step, and every setting stays editable afterwards.', 'kinetichub'))}
            </BaseControl.VisualLabel>

            <div
                role="group"
                aria-label={__('Quick presets', 'kinetichub')}
                style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px', margin: '8px 0 12px' }}
            >
                {Object.keys(PRESETS).map((key) => (
                    <Button
                        key={key}
                        isPressed={current === key}
                        onClick={() => apply(key)}
                        style={{
                            height: 'auto',
                            minHeight: '44px',
                            padding: '6px 8px',
                            gap: '8px',
                            justifyContent: 'flex-start',
                            textAlign: 'left',
                            whiteSpace: 'normal',
                            border: '1px solid #ddd',
                            borderRadius: '4px',
                        }}
                    >
                        <span aria-hidden="true" style={{ flex: '0 0 34px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span style={{ fontSize: '17px', lineHeight: 1.2, ...PRESET_SAMPLES[key] }}>Aa</span>
                            {PRESETS[key].needs === 'rotate' && cloneElement(rotateIcon, { width: 12, height: 12, style: { marginLeft: '1px', alignSelf: 'flex-start' } })}
                        </span>
                        <span style={{ fontSize: '12px', lineHeight: 1.3 }}>
                            {PRESET_LABELS[key]}
                        </span>
                    </Button>
                ))}
            </div>

            {current && <InspectorNote text={PRESET_NOTES[current]} />}

            {instruction && (
                <InspectorNotice status="info">
                    {instruction}
                </InspectorNotice>
            )}

            
            <ProNote
                text={__('More presets that combine the extra animation styles and visual effects.', 'kinetichub')}
            />
            
        </>
    );
};

registerBlockType(metadata.name, withInserterPreview(metadata.name, {
    icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M5 7H19M12 7V19M8 11L12 15L16 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M12 7V3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 2"/>
        </svg>
    ),

    edit: ({ attributes, setAttributes, isSelected }) => {
        const {
            content,
            tagName,
            animationType,
            speed,
            stagger,
            splitType,
            threshold,
            trigger,
            direction,
            easing,
            reverseOrder,
            useOutline,
            outlineWidth,
            perspective,
            customFontSize,
            customFontSizeMobile,
            customLineHeight,
            customLineHeightMobile,
            fontSize,
            style,
            accentStyle,
            accentColor,
            accentTextColor,
            accentAnimate,
            rotatingWords,
            rotateStyle,
            rotateInterval,
            rotateLoop,
            
        } = attributes;

        const hasNativeTypo = !!(fontSize || style?.typography?.fontSize || style?.typography?.lineHeight);
        const hasCustomTypo = !!(customFontSize || customFontSizeMobile || customLineHeight || customLineHeightMobile);

        const freeAnimationTypes = ['reveal', 'blur', 'pop'];
        let editorAnimationType = freeAnimationTypes.includes(animationType) ? animationType : 'reveal';
        let editorTrigger = 'scroll';
        let editorShowsDirectionControl = true;
        let editorSupportsTriggerControl = true;

        

        const resetCustomFont = () => {
            const resetAttributes = {
                customFontSize: undefined,
                customFontSizeMobile: undefined,
                customLineHeight: undefined,
                customLineHeightMobile: undefined
            };

            

            setAttributes(resetAttributes);
        };

        /*
         * Mirrors render.php: the accent classes and variables exist only while
         * at least one non-space character carries the format, and a style this
         * edition does not offer shows as Underline without touching the saved
         * value.
         */
        const hasAccent = useMemo(() => {
            const html = content ? String(content) : '';

            if (!html.includes('kh-ty-accent')) {
                return false;
            }

            const record = create({ html });

            return record.formats.some((formats, index) => !!formats
                && formats.some((format) => format.type === ACCENT_FORMAT)
                && !isSpaceChar(record.text[index]));
        }, [content]);

        const palette = useSelect((select) => select('core/block-editor').getSettings().colors || [], []);

        const accentStyles = ['color', 'underline'];
        
        const editorAccentStyle = accentStyles.includes(accentStyle) ? accentStyle : 'underline';
        const accentDraws = editorAccentStyle !== 'color' && accentAnimate !== false;
        const accentTextValue = editorAccentStyle !== 'color' ? (accentTextColor || '') : '';

        /*
         * Rotating Words: phrase 1 is the first marked run (render.php also
         * uses only the first, cut at its line). Phrases are capped per
         * edition by position, as render.php caps them; entries beyond the
         * cap stay saved and untouched.
         */
        const rotateSlot = useMemo(() => {
            const html = content ? String(content) : '';

            if (!html.includes('kh-ty-rotate')) {
                return null;
            }

            const record = create({ html });
            const marked = (i) => !!record.formats[i] && record.formats[i].some((format) => format.type === ROTATE_FORMAT);
            let first = -1;
            let runs = 0;

            for (let i = 0; i < record.text.length; i++) {
                if (marked(i) && (i === 0 || !marked(i - 1))) {
                    runs++;
                }

                if (first === -1 && marked(i) && !isSpaceChar(record.text[i])) {
                    first = i;
                }
            }

            if (first === -1) {
                return null;
            }

            let last = first;

            while (last < record.text.length && marked(last) && record.text[last] !== '\n') {
                last++;
            }

            return { phrase: record.text.slice(first, last).trim(), runs };
        }, [content]);

        let rotateMax = 3;
        const rotateStyles = ['slide', 'fade'];
        
        const editorRotateStyle = rotateStyles.includes(rotateStyle) ? rotateStyle : 'slide';
        const savedPhrases = Array.isArray(rotatingWords) ? rotatingWords : [];
        const shownPhrases = savedPhrases.slice(0, rotateMax - 1);
        const keptPhrases = savedPhrases.length - shownPhrases.length;
        const hasPhrases = shownPhrases.some((phrase) => typeof phrase === 'string' && phrase.trim() !== '');

        const setPhrase = (index, value) => {
            const next = savedPhrases.slice();
            next[index] = value;
            setAttributes({ rotatingWords: next });
        };

        const removePhrase = (index) => {
            const next = savedPhrases.slice();
            next.splice(index, 1);
            setAttributes({ rotatingWords: next });
        };

        const addPhrase = () => {
            const next = savedPhrases.slice();
            next.splice(shownPhrases.length, 0, '');
            setAttributes({ rotatingWords: next });
        };

        const removeSlot = () => {
            const record = create({ html: String(content || '') });
            setAttributes({ content: toHTMLString({ value: removeFormat(record, ROTATE_FORMAT, 0, record.text.length) }) });
        };

        const cssVars = {
            '--kh-ty-outline-w': `${outlineWidth}px`
        };

        if (hasAccent && accentColor) {
            cssVars['--kh-ty-accent-c'] = accentColor;
        }

        if (hasAccent && accentTextValue) {
            cssVars['--kh-ty-accent-text'] = accentTextValue;
        }

        

        if (hasCustomTypo) {
            if (customFontSize) cssVars['--kh-ty-fs-desk'] = `${customFontSize}px`;
            if (customFontSizeMobile) cssVars['--kh-ty-fs-mob'] = `${customFontSizeMobile}px`;
            if (customLineHeight) cssVars['--kh-ty-lh-desk'] = customLineHeight;
            if (customLineHeightMobile) cssVars['--kh-ty-lh-mob'] = customLineHeightMobile;
        }

        /*
         * Custom typography owns one PROPERTY at one BREAKPOINT, never both of
         * either. The aggregate class used to carry the CSS for font-size and
         * line-height together, so a custom size alone also declared
         * line-height against a custom property that was never set -- invalid
         * at computed-value time, resolved to unset, and the theme's
         * line-height was lost to a control nobody touched. A flag per
         * property per breakpoint keeps each declaration out of the stylesheet
         * until its value exists.
         *
         * The native marker is INDEPENDENT of the custom one. WordPress
         * typography lands on the wrapper, and `.kh-ty-text-content` is an
         * h1/h2/... carrying its own theme typography, so the native rule is
         * what forwards a native value to the inner element at all. Emitting
         * it only when no custom control was touched meant one custom
         * property silently dropped the native value on the OTHER property.
         * Both markers are emitted on their own condition; the stylesheet
         * orders the native baseline before the custom overrides.
         *
         * Must stay identical to the class list render.php builds, or the
         * editor and the frontend disagree about who owns the property.
         */
        const classes = [
            'kh-ty-editor-preview',
            'kh-ty-master-typography',
            hasNativeTypo ? 'kh-ty-has-native-typo' : '',
            hasCustomTypo ? 'kh-ty-has-custom-typo' : '',
            customFontSize ? 'kh-ty-has-custom-font-size' : '',
            customFontSizeMobile ? 'kh-ty-has-custom-font-size-mobile' : '',
            customLineHeight ? 'kh-ty-has-custom-line-height' : '',
            customLineHeightMobile ? 'kh-ty-has-custom-line-height-mobile' : '',
            `kh-ty-anim-${editorAnimationType}`,
            useOutline ? 'kh-ty-has-outline' : '',
            hasAccent ? `kh-ty-accent-${editorAccentStyle}` : '',
            hasAccent && accentDraws ? 'kh-ty-accent-animate' : '',
            hasAccent && accentTextValue ? 'kh-ty-has-accent-text' : '',
            
        ].filter(Boolean).join(' ');

        const blockProps = useBlockProps({ className: classes, style: cssVars });

        return (
            <>
                <InspectorControls>
                    <PanelBody title={__('⚡ Quick Presets', 'kinetichub')} initialOpen={true}>
                        <QuickPresets
                            attributes={attributes}
                            setAttributes={setAttributes}
                            hasAccent={hasAccent}
                            rotateSlot={rotateSlot}
                            hasPhrases={hasPhrases}
                        />
                    </PanelBody>

                    <PanelBody title={__('⚙️ Animation Main Settings', 'kinetichub')} initialOpen={true}>
                        <SelectControl
                            label={labelWithHelp(__('Animation Style', 'kinetichub'), __('Reveal slides each piece out from behind a mask, Blur In brings it in out of focus, and Pop In scales it up. Whether a piece is a letter or a whole word is set by Split Strategy, under Content & Mechanics.', 'kinetichub'))}
                            value={editorAnimationType}
                            options={[
                                { label: __('Reveal (Masked)', 'kinetichub'), value: 'reveal' },
                                { label: __('Blur In', 'kinetichub'), value: 'blur' },
                                { label: __('Pop In', 'kinetichub'), value: 'pop' },
                                
                            ]}
                            onChange={(value) => setAttributes({ animationType: value })}
                        />

                        
                        {/* Directly under the style list, which is the one place
                          * an author asks what else this control could be. */}
                        <ProNote
                            text={__('Seven more animation styles: Bounce Drop, 3D Flip, Skew Shift, Matrix Scramble, Cyber Node Focus, a Continuous Pulse that keeps breathing after it arrives, and a Plexus Network that draws a canvas of connected nodes over the letters.', 'kinetichub')}
                        />
                        

                        {editorShowsDirectionControl && (
                            <SelectControl
                                label={labelWithHelp(__('Movement Direction', 'kinetichub'), __('Which way each piece travels as it arrives.', 'kinetichub'))}
                                value={direction}
                                options={[
                                    { label: __('Move Upwards', 'kinetichub'), value: 'up' },
                                    { label: __('Move Downwards', 'kinetichub'), value: 'down' },
                                    { label: __('From Left', 'kinetichub'), value: 'left' },
                                    { label: __('From Right', 'kinetichub'), value: 'right' }
                                ]}
                                onChange={(value) => setAttributes({ direction: value })}
                            />
                        )}

                        <RangeControl
                            label={labelWithHelp(__('Duration / Speed (s)', 'kinetichub'), __('How long one piece takes to finish, in seconds. This is per piece — the whole line takes longer, because each piece starts after the last by the stagger delay.', 'kinetichub'))}
                            value={speed}
                            onChange={(value) => setAttributes({ speed: value })}
                            min={0.1}
                            max={3}
                            step={0.1}
                        />

                        <RangeControl
                            label={labelWithHelp(__('Stagger Delay (s)', 'kinetichub'), __('Seconds between one piece starting and the next. At 0 the whole line moves as one; on long text a large value can take many seconds to finish.', 'kinetichub'))}
                            value={stagger}
                            onChange={(value) => setAttributes({ stagger: value })}
                            min={0}
                            max={0.5}
                            step={0.01}
                        />

                        <SelectControl
                            label={labelWithHelp(__('Easing Mode', 'kinetichub'), __('The acceleration curve. Smooth eases in and out, Bouncy overshoots and settles back, Snappy starts fast and decelerates hard.', 'kinetichub'))}
                            value={easing}
                            options={[
                                { label: __('Smooth (Default)', 'kinetichub'), value: 'smooth' },
                                { label: __('Bouncy', 'kinetichub'), value: 'bouncy' },
                                { label: __('Snappy', 'kinetichub'), value: 'snappy' }
                            ]}
                            onChange={(value) => setAttributes({ easing: value })}
                        />

                        {editorSupportsTriggerControl && (
                            <SelectControl
                                label={labelWithHelp(__('Activation Trigger', 'kinetichub'), __('When the animation runs. On Scroll plays it once the block reaches the Viewport Trigger Point below.', 'kinetichub'))}
                                value={editorTrigger}
                                options={[
                                    { label: __('On Scroll (Entrance)', 'kinetichub'), value: 'scroll' },
                                    
                                ]}
                                onChange={(value) => setAttributes({ trigger: value })}
                            />
                        )}

                        {editorTrigger === 'scroll' && (
                            <>
                                <RangeControl
                                    label={labelWithHelp(__('Viewport Trigger Point', 'kinetichub'), __('How much of the block must be on screen before it starts. 0.2 = starts when 20% visible. 0.8 = starts when almost fully visible.', 'kinetichub'))}
                                    value={threshold}
                                    onChange={(value) => setAttributes({ threshold: value })}
                                    min={0}
                                    max={1}
                                    step={0.1}
                                />

                                
                            </>
                        )}

                        

                        
                        {/* The end of the trigger group, where the hover and
                          * replay controls sit in PRO. Timing behaviour that
                          * lives in Content & Mechanics is named here too --
                          * it answers the same question about when and how
                          * often the text moves. */}
                        <ProNote
                            text={__('Start on hover instead of on scroll, replay when the cursor leaves, and repeat every time the text scrolls back into view — plus randomised per-letter timing and an infinite loop.', 'kinetichub')}
                        />
                        
                    </PanelBody>

                    

                    

                    <PanelBody title={__('📱 Responsive Typography', 'kinetichub')} initialOpen={false}>
                        <div className="kh-ty-custom-font-control">
                            <BaseControl help={__('Use the reset button below to revert to native theme sizes.', 'kinetichub')}>
                                <RangeControl label={__('Desktop Font Size (px)', 'kinetichub')} value={customFontSize || 0} onChange={(value) => setAttributes({ customFontSize: value })} min={12} max={200} />
                                <RangeControl label={__('Mobile Font Size (px)', 'kinetichub')} value={customFontSizeMobile || 0} onChange={(value) => setAttributes({ customFontSizeMobile: value })} min={12} max={100} />
                                <RangeControl label={__('Desktop Line Height', 'kinetichub')} value={customLineHeight || 0} onChange={(value) => setAttributes({ customLineHeight: value })} min={0.8} max={3} step={0.1} />
                                <RangeControl label={__('Mobile Line Height', 'kinetichub')} value={customLineHeightMobile || 0} onChange={(value) => setAttributes({ customLineHeightMobile: value })} min={0.8} max={3} step={0.1} />

                                

                                {(hasCustomTypo
                                    
                                ) && (
                                    <Button variant="link" className="is-destructive" onClick={resetCustomFont}>
                                        {__('Reset responsive sizes', 'kinetichub')}
                                    </Button>
                                )}
                            </BaseControl>
                        </div>
                    </PanelBody>

                    <PanelBody title={__('🎨 Visual Styles', 'kinetichub')} initialOpen={false}>
                        
                        {/* The exact seat of the blend, gradient and glow
                          * controls PRO opens this panel with. */}
                        <ProNote
                            text={__('Text gradients at any angle, a neon glow in a colour you pick, optical blend modes that let the text react to whatever sits behind it, an adjustable 3D perspective for the 3D styles, and a mobile-only alignment override.', 'kinetichub')}
                        />
                        
                        

                        <ToggleControl label={labelWithHelp(__('Enable Outline Mode', 'kinetichub'), __('Draws the letters as an outline with a transparent fill, using the current text colour.', 'kinetichub'))} checked={useOutline} onChange={(value) => setAttributes({ useOutline: value })} />

                        {useOutline && (
                            <RangeControl label={__('Stroke Width (px)', 'kinetichub')} value={outlineWidth} onChange={(value) => setAttributes({ outlineWidth: value })} min={1} max={10} />
                        )}

                        

                        
                        {/* Last thing in the last styling panel, and the seat of
                          * the 3D perspective control. The Visual Addons panel
                          * PRO adds sits just above this one, so this is the
                          * nearest place FREE can learn it exists. */}
                        <ProNote
                            text={__('A Visual Addons panel as well: a highlight sweep drawn behind the text once it lands, an aurora backlight glowing behind the block, infinite levitation, a hover glitch, and a mirrored floor reflection.', 'kinetichub')}
                        />
                        
                    </PanelBody>

                    <PanelBody title={__('🖍️ Accent Words', 'kinetichub')} initialOpen={false}>
                        <InspectorNote
                            text={__('Select a word or phrase in the text, then click Accent in the block toolbar.', 'kinetichub')}
                        />
                        {!hasAccent && (
                            <InspectorNote
                                text={__('Selections snap to whole words; click Accent again to remove it.', 'kinetichub')}
                            />
                        )}
                        <SelectControl
                            label={labelWithHelp(__('Accent Style', 'kinetichub'), __('How accented words stand out. One style applies to every accented phrase in this block.', 'kinetichub'))}
                            value={editorAccentStyle}
                            options={[
                                { label: __('Color Only', 'kinetichub'), value: 'color' },
                                { label: __('Underline', 'kinetichub'), value: 'underline' },
                                
                            ]}
                            onChange={(value) => setAttributes({ accentStyle: value })}
                        />
                        <p>{editorAccentStyle === 'color' ? __('Accent Color', 'kinetichub') : __('Decoration Color', 'kinetichub')}</p>
                        <ColorPalette value={toShownColor(accentColor, palette)} onChange={(value) => setAttributes({ accentColor: toStoredColor(value, palette) })} enableAlpha={true} />
                        {editorAccentStyle !== 'color' && (
                            <>
                                <p>{__('Accented Text Color', 'kinetichub')}</p>
                                <ColorPalette value={toShownColor(accentTextColor, palette)} onChange={(value) => setAttributes({ accentTextColor: toStoredColor(value, palette) })} enableAlpha={true} />
                                <ToggleControl
                                    label={labelWithHelp(__('Draw-in Animation', 'kinetichub'), __('Draws the decoration across each phrase once the text has animated in. Visitors who prefer reduced motion see it already drawn.', 'kinetichub'))}
                                    checked={accentAnimate !== false}
                                    onChange={(value) => setAttributes({ accentAnimate: value })}
                                />
                            </>
                        )}
                    </PanelBody>

                    <PanelBody title={__('🔄 Rotating Words', 'kinetichub')} initialOpen={false}>
                        <InspectorNote
                            text={__('Select a word or phrase in the text, then click Rotate in the block toolbar. The selected text becomes the first phrase; add the phrases it rotates to below. One slot per block, and it can’t share words with an accent.', 'kinetichub')}
                        />

                        

                        {rotateSlot && (
                            <>
                                <p className="kh-ty-rot-first-phrase">
                                    <span>{__('Phrase 1 (from the text)', 'kinetichub')}</span>
                                    <strong>{rotateSlot.phrase}</strong>
                                </p>

                                {rotateSlot.runs > 1 && (
                                    <InspectorNotice>
                                        {__('Only the first rotating slot is used. Click Rotate inside the others to remove them.', 'kinetichub')}
                                    </InspectorNotice>
                                )}

                                {shownPhrases.map((phrase, index) => (
                                    <div className="kh-ty-rot-row" key={index}>
                                        <TextControl
                                            label={sprintf(
                                                /* translators: %d: phrase number. */
                                                __('Phrase %d', 'kinetichub'),
                                                index + 2
                                            )}
                                            value={typeof phrase === 'string' ? phrase : ''}
                                            onChange={(value) => setPhrase(index, value)}
                                        />
                                        <Button
                                            icon={trash}
                                            label={sprintf(
                                                /* translators: %d: phrase number. */
                                                __('Remove phrase %d', 'kinetichub'),
                                                index + 2
                                            )}
                                            onClick={() => removePhrase(index)}
                                        />
                                    </div>
                                ))}

                                <Button
                                    className="kh-ty-rot-add"
                                    variant="secondary"
                                    icon={plus}
                                    onClick={addPhrase}
                                    disabled={shownPhrases.length >= rotateMax - 1}
                                    __experimentalIsFocusable
                                >
                                    {__('Add phrase', 'kinetichub')}
                                </Button>

                                <InspectorNote
                                    text={sprintf(
                                        /* translators: 1: phrases in use, 2: maximum phrases. */
                                        __('%1$d of %2$d phrases. Empty phrases are skipped.', 'kinetichub'),
                                        1 + shownPhrases.length,
                                        rotateMax
                                    )}
                                />

                                <InspectorNote
                                    text={__('The slot keeps the space of its longest phrase, so the text around it never jumps. Phrases of similar length look best mid-sentence.', 'kinetichub')}
                                />

                                {keptPhrases > 0 && (
                                    <InspectorNote
                                        text={sprintf(
                                            /* translators: %d: number of phrases. */
                                            __('%d more saved phrases are kept, but not shown in this edition.', 'kinetichub'),
                                            keptPhrases
                                        )}
                                    />
                                )}

                                
                                <ProNote
                                    text={__('Up to 8 phrases per slot, plus Blur and Flip transitions.', 'kinetichub')}
                                />
                                

                                <SelectControl
                                    label={labelWithHelp(__('Transition', 'kinetichub'), __('How each phrase replaces the one before it.', 'kinetichub'))}
                                    value={editorRotateStyle}
                                    options={[
                                        { label: __('Slide', 'kinetichub'), value: 'slide' },
                                        { label: __('Fade', 'kinetichub'), value: 'fade' },
                                        
                                    ]}
                                    onChange={(value) => setAttributes({ rotateStyle: value })}
                                />

                                <RangeControl
                                    label={labelWithHelp(__('Time per Phrase (s)', 'kinetichub'), __('How long each phrase stays before the next one rotates in. Rotation starts once the entrance animation has finished.', 'kinetichub'))}
                                    value={rotateInterval}
                                    onChange={(value) => setAttributes({ rotateInterval: value })}
                                    min={1}
                                    max={10}
                                    step={0.5}
                                />

                                <ToggleControl
                                    label={labelWithHelp(__('Loop Continuously', 'kinetichub'), __('Off: the phrases play through once and settle back on the first. On: they keep rotating while the headline is on screen.', 'kinetichub'))}
                                    checked={!!rotateLoop}
                                    onChange={(value) => setAttributes({ rotateLoop: value })}
                                />

                                <InspectorNote
                                    text={__('Visitors get a small Pause button beside the headline while it rotates. With reduced motion, or without JavaScript, the first phrase is shown on its own.', 'kinetichub')}
                                />

                                <Button variant="link" isDestructive onClick={removeSlot}>
                                    {__('Remove rotating slot', 'kinetichub')}
                                </Button>
                            </>
                        )}
                    </PanelBody>

                    <PanelBody title={__('⚙️ Content & Mechanics', 'kinetichub')} initialOpen={false}>
                        <SelectControl
                            label={labelWithHelp(__('Split Strategy', 'kinetichub'), __('Whether each letter or each whole word animates as one piece. Characters give a finer effect but create far more elements — text longer than 500 characters is split by word regardless.', 'kinetichub'))}
                            value={splitType}
                            options={[
                                { label: __('Characters', 'kinetichub'), value: 'chars' },
                                { label: __('Words', 'kinetichub'), value: 'words' }
                            ]}
                            onChange={(value) => setAttributes({ splitType: value })}
                        />

                        {/*
                          * Was a second canvas toast, which was the wrong mechanism
                          * twice over: it announced itself into the same role="status"
                          * region as the frontend-only notice beside it, and it hid
                          * itself on the next click even though the condition it
                          * describes is still true afterwards.
                          *
                          * It is a fault in the current configuration, so it is a
                          * Notice, and it belongs against the control that causes it.
                          * The trigger is unchanged; isSelected is redundant inside
                          * InspectorControls, which only mount for the selected
                          * block, and is kept so the condition stays verbatim.
                          */}
                        {isSelected && content && content.length > 500 && splitType === 'chars' && (
                            <InspectorNotice>
                                {__('Text is long. The frontend renderer may use word-based splitting for better performance.', 'kinetichub')}
                            </InspectorNotice>
                        )}

                        <SelectControl
                            label={__('HTML Heading Tag', 'kinetichub')}
                            value={tagName}
                            options={[
                                { label: 'H1', value: 'h1' },
                                { label: 'H2', value: 'h2' },
                                { label: 'H3', value: 'h3' },
                                { label: 'H4', value: 'h4' },
                                { label: __('Paragraph', 'kinetichub'), value: 'p' },
                                { label: 'Div', value: 'div' }
                            ]}
                            onChange={(value) => setAttributes({ tagName: value })}
                        />

                        {['h1', 'h2', 'h3'].includes(tagName) && (
                            <InspectorNotice>
                                {__('For SEO-critical headings, avoid per-letter animation. Use this effect for hero or decorative text.', 'kinetichub')}
                            </InspectorNotice>
                        )}

                        <ToggleControl label={labelWithHelp(__('Reverse Animation Order', 'kinetichub'), __('Starts the stagger from the last piece and works backwards.', 'kinetichub'))} checked={reverseOrder} onChange={(value) => setAttributes({ reverseOrder: value })} />

                        
                    </PanelBody>

                    
                </InspectorControls>

                <div {...blockProps}>
                    {!content && (
                        <div className="kh-ty-empty-placeholder">
                            <strong>{__('Kinetic Typography Block', 'kinetichub')}</strong><br/>
                            <small>{__('Enter text below to start.', 'kinetichub')}</small>
                        </div>
                    )}

                    <div className="kh-ty-text-wrapper">
                        

                        <RichText
                            tagName={tagName}
                            value={content}
                            onChange={(value) => setAttributes({ content: value })}
                            placeholder={__('Type your animated headline...', 'kinetichub')}
                            className="kh-ty-text-content"
                            allowedFormats={[ACCENT_FORMAT, ROTATE_FORMAT]}
                        />
                    </div>

                    {/*
                      * .kh-ty-editor-notice-wrap used to be here and held nothing but
                      * the absolutely positioned toast, so it had no height of its own
                      * and the toast was measuring bottom: 12px from a zero-height
                      * line.
                      *
                      * .kh-ty-master-typography is position: relative and would be a
                      * valid owner, but a headline is frequently a single line and the
                      * toast would then sit on the text being edited. A lane below the
                      * text is the smallest thing that is both a real containing block
                      * and out of the way.
                      *
                      * Editor only: render.php emits no such element, which is also
                      * why the old class could be dropped from style.scss outright.
                      */}
                    {isSelected && (
                        <div style={{ position: 'relative', width: '100%', minHeight: '52px', marginTop: '15px', zIndex: 99 }}>
                            <KineticEditorNotice message={__('Text animations and generative effects run on the live frontend.', 'kinetichub')} />
                        </div>
                    )}
                </div>
            </>
        );
    },

    save: () => null
}));