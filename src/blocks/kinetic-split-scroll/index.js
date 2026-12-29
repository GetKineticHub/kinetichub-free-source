/**
 * Kinetic Split Scroll - Editor Script
 * Version: 1.0.0
 */

import './style.scss';
import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, InspectorControls, InnerBlocks, MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { PanelBody, RangeControl, ToggleControl, ColorPalette, SelectControl, Button, Placeholder, TextControl, BaseControl } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';


import { KineticOverlayControls } from '../../components/OverlayControls';
import { KineticImageFitControls } from '../../components/ImageFitControls';

import { KineticEditorNotice } from '../../components/EditorNotice';

import { InspectorHelp, InspectorNote, InspectorNotice, labelWithHelp } from '../../components/InspectorUX';

import { ProNote } from '../../components/InspectorUX';


import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';
import { buildSections, shownMediaCount, mediaForSection, isStackable } from './sections';
import { PRESETS, presetBundle, presetShare, matchPreset } from './presets';

const BLOCKS_TEMPLATE = [
    ['core/spacer', { height: '50px' }],
    ['core/heading', { level: 2, content: 'Scroll to explore...' }],
    ['core/paragraph', { content: 'Add your descriptive content here. As the user scrolls through this text, the pinned media on the opposite side will stay in place.' }],
    ['core/spacer', { height: '100vh' }],
    ['core/heading', { level: 2, content: 'Next Section' }],
    ['core/paragraph', { content: 'If Smart Swap is enabled, the pinned image will crossfade to the next image in your gallery.' }],
    ['core/spacer', { height: '50vh' }]
];

/*
 * The content a new block starts with (1.3.0): one Group per section, each
 * named in List View, so the section-to-media mapping is visible from the
 * first insert. Blocks saved before 1.3.0 keep the content they have.
 */
const SECTION_TEMPLATE = [
    ['core/group', { metadata: { name: sprintf(/* translators: %d: section number. */ __('Section %d', 'kinetichub'), 1) } }, [
        ['core/heading', { level: 2, content: __('Pin the picture', 'kinetichub') }],
        ['core/paragraph', { content: __('Each Group in this column is one section. When it reaches the middle of the screen, the pinned media changes to the matching item in your gallery.', 'kinetichub') }],
    ]],
    ['core/group', { metadata: { name: sprintf(/* translators: %d: section number. */ __('Section %d', 'kinetichub'), 2) } }, [
        ['core/heading', { level: 2, content: __('Let the story scroll', 'kinetichub') }],
        ['core/paragraph', { content: __('Add blocks inside a Group to say more in its section, or duplicate a Group to add a section. Section Length sets how long each one holds the picture.', 'kinetichub') }],
    ]],
    ['core/group', { metadata: { name: sprintf(/* translators: %d: section number. */ __('Section %d', 'kinetichub'), 3) } }, [
        ['core/heading', { level: 2, content: __('Keep every step in sync', 'kinetichub') }],
        ['core/paragraph', { content: __('Section 3 shows Media 3. Add a caption to each media item to name what the reader is looking at.', 'kinetichub') }],
    ]],
];

const blockIcon = (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="3" y="4" width="8" height="16" rx="1" stroke="currentColor" strokeWidth="2"/>
        <rect x="13" y="4" width="8" height="16" rx="1" fill="currentColor" opacity="0.3"/>
        <path d="M15 8H19M15 12H19M15 16H17" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </svg>
);

const VIDEO_URL = /\.(mp4|m4v|webm|ogv|ogg|mov)(\?|#|$)/i;

// Mirrors render.php: the type recorded on add wins; older items fall back to the file extension.
const isVideoItem = (item, url) => {
    if (item && item.type === 'video') return true;
    if (item && item.type === 'image') return false;
    return !!(url && VIDEO_URL.test(url));
};

// RichText values and library captions may carry inline HTML; the inspector shows the words.
const plainText = (value) => String(value ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

const shorten = (text, max = 38) => (text.length > max ? `${text.slice(0, max - 1).trim()}…` : text);

// The item a media library pick is stored as.
const toMediaItem = (media) => {
    const item = {
        id: media.id,
        url: media.url,
        alt: media.alt || '',
        sizes: media.sizes || {},
        type: media.type === 'video' ? 'video' : 'image',
    };
    const caption = plainText(media.caption);

    if (caption) item.caption = caption;

    return item;
};

// "4" or "4-6": a run of 1-based numbers for the warnings.
const numberRange = (from, to) => (from === to ? String(from) : `${from}–${to}`);

/*
 * The section rule (sections.js) over the editor's block tree, so the mapping
 * shown here is the one the frontend follows.
 */
const TEXT_BLOCKS = ['core/paragraph', 'core/heading'];

const describeBlock = (block) => {
    let kind = 'item';

    if (block.name === 'core/group') kind = 'group';
    else if (block.name === 'core/spacer') kind = 'spacer';

    return {
        kind,
        hasContent: TEXT_BLOCKS.includes(block.name) ? plainText(block.attributes.content) !== '' : true,
    };
};

const findText = (blocks, names) => {
    for (const block of blocks) {
        if (names.includes(block.name)) {
            const text = plainText(block.attributes.content);
            if (text) return text;
        }

        const inner = findText(block.innerBlocks || [], names);
        if (inner) return inner;
    }

    return '';
};

const sectionLabel = (block) => {
    const named = block.attributes && block.attributes.metadata && block.attributes.metadata.name;
    const text = named || findText([block], ['core/heading']) || findText([block], ['core/paragraph']);

    return text ? shorten(plainText(text)) : __('(no text yet)', 'kinetichub');
};

const MediaThumb = ({ item, imageSize, size = 40 }) => {
    const url = item.sizes && item.sizes[imageSize] ? item.sizes[imageSize].url : item.url;

    return (
        <span aria-hidden="true" style={{ width: `${size}px`, height: `${size}px`, flex: 'none', borderRadius: '2px', overflow: 'hidden', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {isVideoItem(item, url) ? (
                <svg width={Math.round(size * 0.6)} height={Math.round(size * 0.6)} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line><line x1="2" y1="7" x2="7" y2="7"></line><line x1="2" y1="17" x2="7" y2="17"></line><line x1="17" y1="17" x2="22" y2="17"></line><line x1="17" y1="7" x2="22" y2="7"></line></svg>
            ) : (
                <img src={url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
            )}
        </span>
    );
};

const Chip = ({ children, tone = 'neutral' }) => (
    <span
        style={{
            display: 'inline-block',
            marginInlineStart: '6px',
            padding: '1px 6px',
            borderRadius: '999px',
            fontSize: '10px',
            lineHeight: '16px',
            whiteSpace: 'nowrap',
            background: tone === 'warn' ? '#fcf0e3' : '#e0f2fe',
            color: tone === 'warn' ? '#8a4b0f' : '#075985',
        }}
    >
        {children}
    </span>
);

/*
 * Quick Presets. The picker writes a preset's bundle (presets.js) in one undo
 * step and shows a preset as chosen only while the block still matches it, so
 * nothing about presets is saved. Each tile is a miniature of the split the
 * preset draws: the media share and shape, the caption, the indicator and
 * the reading column.
 */
const PRESET_LABELS = {
    classic: __('Classic', 'kinetichub'),
    editorial: __('Editorial', 'kinetichub'),
    'product-keynote': __('Product Keynote', 'kinetichub'),
    'process-steps': __('Process Steps', 'kinetichub'),
    
};

const PRESET_NOTES = {
    classic: __('The block\'s original look: an even split, a crossfade between media, the progress line and no caption.', 'kinetichub'),
    editorial: __('A magazine spread: the picture takes the larger column, the text fades up as it arrives, and a numbered caption names each picture. No progress indicator.', 'kinetichub'),
    'product-keynote': __('A launch page: an even split with the text fading up and each picture named in a solid label.', 'kinetichub'),
    'process-steps': __('Numbered steps: a narrow stage with a step counter, beside a wide column for the instructions.', 'kinetichub'),
};



const TILE_FRAMES = {
    default: { inset: '0', radius: '0' },
    floating: { inset: '12% 10%', radius: '4px' },
    arch: { inset: '6% 14% 0', radius: '999px 999px 0 0' },
    pill: { inset: '6% 20%', radius: '999px' },
};

const TILE_SHARE = { even: '48%', wide: '58%', narrow: '38%' };

const PresetTileArt = ({ bundle, share }) => {
    const dark = bundle.captionStyle === 'editorial';
    const ink = dark ? '#e5e7eb' : '#1f2937';
    const accent = '#10b981';
    const frame = TILE_FRAMES[bundle.mediaShape] || TILE_FRAMES.default;
    const showCounter = bundle.captionDisplay === 'counter' || bundle.captionDisplay === 'both';
    const showCaption = bundle.captionDisplay === 'caption' || bundle.captionDisplay === 'both';
    const focus = bundle.textEffect === 'focus';
    const pinW = TILE_SHARE[share] || TILE_SHARE.even;

    // The stage around a shaped frame: dark for a dark preset, a light panel otherwise.
    let stageBackground = 'transparent';
    if (dark) {
        stageBackground = '#0b0b0e';
    } else if (bundle.mediaShape && bundle.mediaShape !== 'default') {
        stageBackground = '#e4e4e7';
    }

    let captionBox = {};

    if (bundle.captionStyle === 'label') captionBox = { background: 'rgba(17,17,19,0.85)', padding: '1px 3px', borderRadius: '2px' };
    if (bundle.captionStyle === 'glass') captionBox = { background: 'rgba(255,255,255,0.28)', border: '1px solid rgba(255,255,255,0.45)', padding: '1px 3px', borderRadius: '3px' };

    return (
        <span
            aria-hidden="true"
            style={{
                position: 'relative',
                display: 'flex',
                width: '100%',
                aspectRatio: '16 / 9',
                borderRadius: '3px',
                overflow: 'hidden',
                background: dark ? '#141418' : '#f4f4f5',
            }}
        >
            <span style={{ position: 'relative', width: pinW, flex: 'none', background: stageBackground }}>
                <span
                    style={{
                        position: 'absolute',
                        inset: frame.inset,
                        borderRadius: frame.radius,
                        overflow: 'hidden',
                        boxShadow: bundle.mediaShape === 'floating' ? '0 3px 6px rgba(0,0,0,0.3)' : 'none',
                        // A warm landscape stand-in for a photograph.
                        background: 'linear-gradient(160deg, #fcd34d 0%, #f59e0b 30%, #b45309 55%, #365314 56%, #1e3a2a 100%)',
                    }}
                >
                    <span style={{ position: 'absolute', inset: 0, background: '#000', opacity: bundle.overlayOpacity || 0 }} />
                </span>
                {(showCounter || showCaption) && (
                    <span
                        style={{
                            position: 'absolute',
                            left: bundle.mediaShape === 'pill' ? '50%' : '10%',
                            bottom: bundle.mediaShape === 'pill' ? '20%' : '10%',
                            transform: bundle.mediaShape === 'pill' ? 'translateX(-50%)' : 'none',
                            display: 'flex',
                            flexDirection: bundle.captionStyle === 'editorial' ? 'column' : 'row',
                            alignItems: 'center',
                            gap: '2px',
                            ...captionBox,
                        }}
                    >
                        {showCounter && (
                            <span style={{ fontSize: bundle.captionStyle === 'editorial' ? '11px' : '5px', lineHeight: 1, fontWeight: bundle.captionStyle === 'editorial' ? 300 : 700, color: bundle.captionStyle === 'label' ? accent : '#ffffff' }}>01</span>
                        )}
                        {showCaption && <span style={{ display: 'block', width: '16px', height: '2px', borderRadius: '1px', background: '#ffffff' }} />}
                    </span>
                )}
                {bundle.indicatorType === 'line' && (
                    <span style={{ position: 'absolute', right: '6%', top: '30%', width: '2px', height: '40%', borderRadius: '1px', background: 'rgba(0,0,0,0.15)' }}>
                        <span style={{ display: 'block', width: '100%', height: '45%', background: accent }} />
                    </span>
                )}
                {bundle.indicatorType === 'dots' && (
                    <span style={{ position: 'absolute', right: '6%', top: '36%', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        {[0, 1, 2].map((dot) => <span key={dot} style={{ width: '3px', height: '3px', borderRadius: '50%', background: dot === 1 ? accent : 'rgba(255,255,255,0.7)' }} />)}
                    </span>
                )}
                {bundle.indicatorType === 'percentage' && (
                    <span style={{ position: 'absolute', right: '5%', top: '44%', fontSize: '5px', fontWeight: 800, color: accent }}>42%</span>
                )}
            </span>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px', padding: '0 9%' }}>
                {['70%', '92%', '60%'].map((width, row) => (
                    <span
                        key={row}
                        style={{
                            display: 'block',
                            width,
                            height: row === 0 ? '5px' : '3px',
                            borderRadius: '2px',
                            background: ink,
                            opacity: focus && row !== 1 ? 0.25 : 1,
                            transform: bundle.textEffect === 'fade-up' && row === 2 ? 'translateY(2px)' : 'none',
                        }}
                    />
                ))}
            </span>
        </span>
    );
};

const QuickPresets = ({ attributes, setAttributes }) => {
    const { __unstableMarkLastChangeAsPersistent: markLastChangeAsPersistent } = useDispatch('core/block-editor');
    const current = matchPreset(attributes);

    // Its own undo step: earlier typing is closed first, and a next preset starts a new step.
    const markPersistent = () => {
        if (typeof markLastChangeAsPersistent === 'function') {
            markLastChangeAsPersistent();
        }
    };

    const apply = (key) => {
        markPersistent();
        setAttributes(presetBundle(key, attributes.pinnedSide));
        markPersistent();
    };

    let instruction = '';

    if (current && PRESETS[current].needs === 'captions' && !(attributes.mediaItems || []).some((item) => plainText(item && item.caption))) {
        instruction = __('This preset shows a caption for each picture. Add one to each media item in Media & Sections.', 'kinetichub');
    }

    if (current && PRESETS[current].needs === 'sections' && attributes.syncMode !== 'sections') {
        instruction = __('This preset is made for Section Sync, so each step keeps its own picture. Presets never change how the block follows its content: switch Media Sync to Sections in Media & Sections, with one Group per step.', 'kinetichub');
    }

    let help = __('Sets the media share, the text effect, the progress indicator, the overlay strength and the stage caption together, replacing whatever another preset set. Media, captions, content, Media Sync, Section Length, colours and the pinned side stay as they are. Undo reverts a preset in one step, and every setting stays editable afterwards.', 'kinetichub');
    

    return (
        <>
            <BaseControl.VisualLabel>
                {labelWithHelp(__('Preset', 'kinetichub'), help)}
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
                            padding: '5px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'stretch',
                            gap: '5px',
                            textAlign: 'left',
                            whiteSpace: 'normal',
                            border: '1px solid #ddd',
                            borderRadius: '4px',
                        }}
                    >
                        <PresetTileArt bundle={presetBundle(key, 'left')} share={presetShare(key)} />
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
                text={__('Four more presets - Arch Gallery, Cinematic Journey, Property Tour and Noir Luxury - that combine the media shapes, swap transitions, Ken Burns, parallax, focus text, dots and the Glass and Editorial Numerals captions.', 'kinetichub')}
            />
            
        </>
    );
};

const SECTION_LENGTH_OPTIONS = [
    { label: __('Auto (as long as its content)', 'kinetichub'), value: 'auto' },
    { label: __('Short (about half a screen)', 'kinetichub'), value: 'short' },
    { label: __('Screen (one screen each)', 'kinetichub'), value: 'screen' },
    { label: __('Tall (one and a half screens)', 'kinetichub'), value: 'tall' },
];

// Under Stack into Place the same setting spaces the arrivals; only Auto reads differently.
const STACK_LENGTH_OPTIONS = [
    { label: __('Auto (a little under a screen)', 'kinetichub'), value: 'auto' },
    ...SECTION_LENGTH_OPTIONS.slice(1),
];

registerBlockType(metadata.name, withInserterPreview(metadata.name, {
    icon: blockIcon,

    /*
     * A new block starts in Section Sync with one Group per section. The block
     * itself keeps Proportional as its default, so every block saved before
     * 1.3.0 - which stores no Media Sync value - stays exactly as it was.
     */
    variations: [
        {
            name: 'kinetichub-split-scroll-sections',
            title: metadata.title,
            description: metadata.description,
            keywords: metadata.keywords,
            icon: blockIcon,
            isDefault: true,
            scope: ['inserter'],
            attributes: { syncMode: 'sections', sectionLength: 'screen' },
            innerBlocks: SECTION_TEMPLATE,
        },
    ],

    edit: (props) => {
        const { attributes, setAttributes, isSelected, clientId } = props;
        const {
            pinnedSide, columnRatio, stickyOffset, stackOnMobile, enableStickyMobile,
            mediaItems, enableSmartSwap, imageSize, objectFit, objectPosition,
            indicatorType, accentColor, mediaShape, enableKenBurns,
            overlayTint, overlayOpacity, textEffect, align,
            pinnedBgColor, containerShadow, shadowStyle, shadowColor, hoverShadowColor,
            shadowSoftness, mobileShadowSoftness, shadowOpacity, hoverShadowOpacity,
            dotsInteractive, swapTransition, innerParallax, ambientGlow, ambientGlowColor, ambientGlowSpread,
            scrollBgMorphing, bgMorphStart, bgMorphEnd,
            syncMode, sectionLength, sectionLengthMobile, captionDisplay, captionStyle, arrival
        } = attributes;

        // Editor-only: which media the canvas shows. Never saved.
        const [previewIndex, setPreviewIndex] = useState(0);
        const [addNotice, setAddNotice] = useState('');

        const { selectBlock } = useDispatch('core/block-editor');
        const innerBlocks = useSelect((select) => select('core/block-editor').getBlocks(clientId), [clientId]);

        let maxMedia = 3;
        

        const isSectionSync = syncMode === 'sections';

        // What the frontend will do with this content: the sections it finds and
        // how many media it shows (render.php caps the gallery first).
        const { rule: sectionRule, sections } = buildSections(innerBlocks.map(describeBlock));
        const isStackArrival = isSectionSync && arrival === 'stack';
        const stackable = isStackable(innerBlocks, sections);
        const cappedCount = Math.min(mediaItems.length, maxMedia);
        const shownCount = isSectionSync ? shownMediaCount(cappedCount, sections.length) : cappedCount;
        const activePreview = Math.min(previewIndex, Math.max(0, mediaItems.length - 1));

        const onAddMedia = (selection) => {
            const picked = (Array.isArray(selection) ? selection : [selection]).filter(Boolean);
            const room = Math.max(0, maxMedia - mediaItems.length);
            const accepted = picked.slice(0, room).map(toMediaItem);

            if (accepted.length) {
                setAttributes({ mediaItems: [...mediaItems, ...accepted] });
            }

            setAddNotice(picked.length > accepted.length
                ? sprintf(
                    /* translators: 1: number of items added, 2: number selected, 3: gallery limit. */
                    __('Added %1$d of the %2$d items you selected: the gallery holds up to %3$d.', 'kinetichub'),
                    accepted.length,
                    picked.length,
                    maxMedia
                )
                : '');
        };

        const onReplaceMedia = (index, media) => {
            const replacement = toMediaItem(media);
            const previous = mediaItems[index] || {};

            // The caption describes the slot as much as the file; a written one stays.
            if (plainText(previous.caption)) replacement.caption = previous.caption;

            setAttributes({ mediaItems: mediaItems.map((item, i) => (i === index ? replacement : item)) });
        };

        const onCaptionChange = (index, value) => {
            setAttributes({ mediaItems: mediaItems.map((item, i) => (i === index ? { ...item, caption: value } : item)) });
        };

        const onRemoveMedia = (index) => {
            setAttributes({ mediaItems: mediaItems.filter((_, i) => i !== index) });
            if (previewIndex >= index && previewIndex > 0) setPreviewIndex(previewIndex - 1);
        };

        const onMoveMedia = (index, direction) => {
            const targetIndex = index + direction;

            if (targetIndex < 0 || targetIndex >= mediaItems.length) {
                return;
            }

            const newItems = [...mediaItems];
            [newItems[index], newItems[targetIndex]] = [newItems[targetIndex], newItems[index]];
            setAttributes({ mediaItems: newItems });

            if (previewIndex === index) setPreviewIndex(targetIndex);
            else if (previewIndex === targetIndex) setPreviewIndex(index);
        };

        const getMediaUrl = (item) => {
            if (item.sizes && item.sizes[imageSize]) {
                return item.sizes[imageSize].url;
            }
            return item.url;
        };

        let leftWidth = '50%'; let rightWidth = '50%';
        if (columnRatio === '40/60') { leftWidth = '40%'; rightWidth = '60%'; }
        if (columnRatio === '60/40') { leftWidth = '60%'; rightWidth = '40%'; }

        const pinnedWidth = pinnedSide === 'left' ? leftWidth : rightWidth;
        const scrollWidth = pinnedSide === 'left' ? rightWidth : leftWidth;

        const isPlaceholder = mediaItems.length === 0;

        // FREE-safe normalized values for editor classes and data attributes
        let editorTextEffect = ['none', 'fade-up'].includes(textEffect) ? textEffect : 'none';
        let editorCaptionStyle = ['minimal', 'label'].includes(captionStyle) ? captionStyle : 'minimal';
        let editorSwapTrans = 'fade';
        let editorKenBurns = false;
        let editorBgMorph = false;
        let editorShadowClass = '';
        let editorMediaShape = 'default';
        let editorParallax = false;
        let editorDotsInteractive = false;
        let editorAmbientGlow = false;
        let editorIndicatorType = ['line', 'none'].includes(indicatorType) ? indicatorType : 'line';

        

        // FREE-safe indicator options
        let editorIndicatorOptions = [
            {label: __('Vertical Line', 'kinetichub'), value: 'line'},
            {label: __('None', 'kinetichub'), value: 'none'}
        ];
        

        // FREE-safe text effect options
        let editorTextEffectOptions = [
            {label: __('None (Standard)', 'kinetichub'), value: 'none'},
            {label: __('Fade Up on Enter', 'kinetichub'), value: 'fade-up'}
        ];
        

        // FREE-safe caption style options
        let captionStyleOptions = [
            { label: __('Minimal', 'kinetichub'), value: 'minimal' },
            { label: __('Label', 'kinetichub'), value: 'label' },
        ];
        

        const cssVars = {
            '--kh-ss-pin-w': pinnedWidth,
            '--kh-ss-scroll-w': scrollWidth,
            '--kh-ss-offset': `${stickyOffset}px`,
            '--kh-ss-fit': objectFit,
            '--kh-ss-pos': objectPosition,
            '--kh-ss-tint': overlayTint,
            '--kh-ss-tint-op': overlayOpacity,
            '--kh-ss-accent': accentColor || 'var(--kh-accent, #10b981)',
            '--kh-ss-dir': pinnedSide === 'left' ? 'row' : 'row-reverse',
            '--kh-ss-mob-dir': stackOnMobile === 'media-first' ? 'column' : 'column-reverse',
            '--kh-ss-pin-bg': pinnedBgColor,
        };

        

        const showCounter = captionDisplay === 'counter' || captionDisplay === 'both';
        const showCaption = captionDisplay === 'caption' || captionDisplay === 'both';
        const hasStageCaption = (showCounter || showCaption) && !isPlaceholder;

        const standardClasses = `kh-ss-wrapper ${align ? `align${align}` : ''} ${editorKenBurns ? 'has-ken-burns' : ''} text-fx-${editorTextEffect} ${editorShadowClass} ${enableStickyMobile ? 'has-mobile-sticky' : ''} swap-trans-${editorSwapTrans} ${editorBgMorph ? 'has-bg-morph' : ''} ${isSectionSync ? 'is-section-sync' : ''} ${hasStageCaption ? 'has-stage-caption' : ''}`.replace(/\s+/g, ' ').trim();

        const blockProps = useBlockProps({
            className: isPlaceholder ? 'kh-ss-placeholder-wrapper' : standardClasses,
            style: isPlaceholder
                ? { ...cssVars, padding: '30px', border: '2px dashed #ccc', background: '#f9f9f9', borderRadius: '8px', maxWidth: '100%' }
                : cssVars,
            'data-shape': editorMediaShape,
            'data-offset': stickyOffset,
            'data-sticky-mobile': enableStickyMobile ? 'true' : 'false',
            'data-parallax': editorParallax ? 'true' : 'false',
            'data-dots-interactive': editorDotsInteractive ? 'true' : 'false',
            'data-bg-morph': editorBgMorph ? 'true' : 'false'
        });

        const addMediaButton = (variant, label) => (
            <MediaUploadCheck>
                <MediaUpload
                    onSelect={onAddMedia}
                    allowedTypes={['image', 'video']}
                    multiple
                    render={({ open }) => (
                        <Button
                            variant={variant}
                            onClick={open}
                            disabled={mediaItems.length >= maxMedia}
                            style={variant === 'secondary' ? { width: '100%', justifyContent: 'center' } : undefined}
                        >
                            {mediaItems.length >= maxMedia ? __('Gallery Full', 'kinetichub') : label}
                        </Button>
                    )}
                />
            </MediaUploadCheck>
        );

        if (isPlaceholder) {
            return (
                <div {...blockProps}>
                    <Placeholder
                        icon="layout"
                        label={__('Kinetic Split Scroll', 'kinetichub')}
                        instructions={__('Select or upload images/videos to initialize the split-screen layout. You can pick several at once.', 'kinetichub')}
                        className="kh-ss-editor-placeholder"
                    >
                        {addMediaButton('primary', __('Set Media Gallery', 'kinetichub'))}
                    </Placeholder>
                </div>
            );
        }

        const mediaStatus = (index) => {
            if (index >= maxMedia) {
                return <Chip tone="warn">{__('Not shown in this edition', 'kinetichub')}</Chip>;
            }
            if (isSectionSync && index >= shownCount) {
                return <Chip tone="warn">{__('No section', 'kinetichub')}</Chip>;
            }
            if (index === activePreview) {
                return <Chip>{__('In preview', 'kinetichub')}</Chip>;
            }
            return null;
        };

        const previewItem = mediaItems[activePreview] || {};
        const previewCaption = showCaption ? plainText(previewItem.caption) : '';
        const anyCaption = mediaItems.some((item) => plainText(item && item.caption));

        let mappingWarning = '';
        let mappingNote = '';

        if (isSectionSync) {
            if (!sections.length) {
                mappingWarning = __('No sections yet: add a Group to the content column for each section. Until then the first media stays on screen.', 'kinetichub');
            } else if (cappedCount > sections.length) {
                mappingWarning = sprintf(
                    /* translators: 1: media numbers such as "4" or "4–5", 2: number of sections. */
                    __('Media %1$s is not shown: the content column has %2$d sections. Add a section for each, or remove the media. Nothing has been deleted.', 'kinetichub'),
                    numberRange(sections.length + 1, cappedCount),
                    sections.length
                );
            }

            if (sections.length > cappedCount && cappedCount > 0) {
                mappingNote = sprintf(
                    /* translators: 1: section numbers such as "4" or "4–5", 2: the number of the last media item. */
                    __('Sections %1$s keep Media %2$d, the last item in the gallery.', 'kinetichub'),
                    numberRange(cappedCount + 1, sections.length),
                    cappedCount
                );
            }
        }

        let ruleNote = '';

        if (isSectionSync && sectionRule === 'spacers') {
            ruleNote = __('There are no Groups in the content column, so each run of blocks between Spacers is a section. Wrap each section in a Group to see and size it as one.', 'kinetichub');
        } else if (isSectionSync && sectionRule === 'blocks' && sections.length) {
            ruleNote = __('There are no Groups or Spacers in the content column, so every block is its own section. Wrap the blocks of each section in a Group to keep them together.', 'kinetichub');
        }

        return (
            <>
                <InspectorControls>
                    <PanelBody title={__('⚡ Quick Presets', 'kinetichub')} initialOpen={true}>
                        <QuickPresets attributes={attributes} setAttributes={setAttributes} />
                    </PanelBody>

                    <PanelBody title={__('🖼️ Media & Sections', 'kinetichub')} initialOpen={true}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                            <p style={{ margin: 0, fontWeight: 'bold' }}>{__('Gallery Items', 'kinetichub')}</p>
                            
                            <span style={{ fontSize: '10px', color: '#64748b' }}>{__('Max 3 items', 'kinetichub')}</span>
                            
                        </div>

                        <div style={{ marginBottom: '15px' }}>
                            {mediaItems.map((item, index) => (
                                <div key={item.id || index} style={{ marginBottom: '10px', background: '#f0f0f0', padding: '6px', borderRadius: '4px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <Button
                                            onClick={() => setPreviewIndex(index)}
                                            isPressed={index === activePreview}
                                            aria-label={sprintf(/* translators: %d: media number. */ __('Show media %d in the editor preview', 'kinetichub'), index + 1)}
                                            title={__('Show in the editor preview', 'kinetichub')}
                                            style={{ width: '44px', height: '44px', minWidth: '44px', padding: '2px', justifyContent: 'center' }}
                                        >
                                            <MediaThumb item={item} imageSize={imageSize} size={38} />
                                        </Button>
                                        <span style={{ flex: 1, minWidth: 0, fontSize: '11px', lineHeight: 1.6 }}>
                                            {__('Media', 'kinetichub')} {index + 1}
                                            {mediaStatus(index)}
                                        </span>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
                                            <Button
                                                isSmall
                                                icon="arrow-up-alt2"
                                                aria-label={__('Move media up', 'kinetichub')}
                                                title={__('Move media up', 'kinetichub')}
                                                disabled={index === 0}
                                                onClick={() => onMoveMedia(index, -1)}
                                            />
                                            <Button
                                                isSmall
                                                icon="arrow-down-alt2"
                                                aria-label={__('Move media down', 'kinetichub')}
                                                title={__('Move media down', 'kinetichub')}
                                                disabled={index === mediaItems.length - 1}
                                                onClick={() => onMoveMedia(index, 1)}
                                            />
                                            <MediaUploadCheck>
                                                <MediaUpload
                                                    onSelect={(media) => onReplaceMedia(index, media)}
                                                    allowedTypes={['image', 'video']}
                                                    value={item.id}
                                                    render={({ open }) => (
                                                        <Button
                                                            isSmall
                                                            icon="update"
                                                            aria-label={__('Replace media', 'kinetichub')}
                                                            title={__('Replace media', 'kinetichub')}
                                                            onClick={open}
                                                        />
                                                    )}
                                                />
                                            </MediaUploadCheck>
                                            <Button
                                                isDestructive
                                                isSmall
                                                icon="trash"
                                                aria-label={__('Remove media', 'kinetichub')}
                                                title={__('Remove media', 'kinetichub')}
                                                onClick={() => onRemoveMedia(index)}
                                            />
                                        </div>
                                    </div>
                                    <div style={{ marginTop: '6px' }}>
                                        <TextControl
                                            __nextHasNoMarginBottom
                                            label={sprintf(/* translators: %d: media number. */ __('Caption for media %d', 'kinetichub'), index + 1)}
                                            hideLabelFromVision
                                            placeholder={__('Caption (optional)', 'kinetichub')}
                                            value={item.caption || ''}
                                            onChange={(value) => onCaptionChange(index, value)}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>

                        {addMediaButton('secondary', __('+ Add Media', 'kinetichub'))}

                        {addNotice && (
                            <div style={{ marginTop: '12px' }}>
                                <InspectorNotice status="info">{addNotice}</InspectorNotice>
                            </div>
                        )}

                        {mediaItems.length > maxMedia && (
                            <div style={{ marginTop: '12px' }}>
                                <InspectorNote
                                    text={sprintf(
                                        /* translators: %d: gallery limit. */
                                        __('Only the first %d media items are shown. The others stay saved with the block.', 'kinetichub'),
                                        maxMedia
                                    )}
                                />
                            </div>
                        )}

                        <hr/>
                        <ToggleControl label={labelWithHelp(__('Smart Media Swap (Crossfade)', 'kinetichub'), __('The pinned media changes as the reader passes through the text column, one gallery item per section. With a single item there is nothing to swap to and the media simply stays put.', 'kinetichub'))} checked={enableSmartSwap} onChange={(v) => setAttributes({ enableSmartSwap: v })} />

                        <SelectControl
                            label={labelWithHelp(__('Media Sync', 'kinetichub'), __('How the media follows the text. Sections gives each section of the content column its own media: section 1 shows media 1, and the media changes when the next section reaches the middle of the screen. Proportional, the original behaviour, splits the scroll through the whole block evenly between the media, whatever the content.', 'kinetichub'))}
                            value={isSectionSync ? 'sections' : 'progress'}
                            options={[
                                { label: __('Sections (one media per section)', 'kinetichub'), value: 'sections' },
                                { label: __('Proportional (even split)', 'kinetichub'), value: 'progress' },
                            ]}
                            onChange={(v) => setAttributes({ syncMode: v })}
                        />

                        {isSectionSync && (
                            <>
                                <SelectControl
                                    label={labelWithHelp(__('Section Arrival', 'kinetichub'), __('How each section reaches the reader. Natural Scroll lets the text pass by as usual. Stack into Place docks each section just under the one before it, so the sections build up into a list beside the pinned media; the finished list and the media then scroll on together.', 'kinetichub'))}
                                    value={arrival === 'stack' ? 'stack' : 'natural'}
                                    options={[
                                        { label: __('Natural Scroll', 'kinetichub'), value: 'natural' },
                                        { label: __('Stack into Place', 'kinetichub'), value: 'stack' },
                                    ]}
                                    onChange={(v) => setAttributes({ arrival: v })}
                                />
                                {isStackArrival && sections.length > 0 && !stackable && (
                                    <InspectorNotice status="warning">
                                        {sectionRule === 'groups' && __('Stack into Place docks each Group as one piece, and the content column also has blocks outside the Groups. Move them into a Group or remove them; until then the sections scroll naturally.', 'kinetichub')}
                                        {sectionRule === 'spacers' && __('Stack into Place docks each section as one piece: wrap each section in a Group rather than separating them with Spacers. Until then the sections scroll naturally.', 'kinetichub')}
                                        {sectionRule === 'blocks' && __('Stack into Place docks each section as one piece, and the content column has an empty block. Remove it, or wrap each section in a Group; until then the sections scroll naturally.', 'kinetichub')}
                                    </InspectorNotice>
                                )}
                                {isStackArrival && (
                                    <InspectorNote text={__('Stack into Place runs on screens 769px and wider. On phones, and whenever the finished list would not fit on the screen, the sections scroll naturally instead.', 'kinetichub')} />
                                )}
                                <SelectControl
                                    label={isStackArrival
                                        ? labelWithHelp(__('Section Length', 'kinetichub'), __('With Stack into Place, how far the reader scrolls between one section docking and the next. Auto keeps the list moving, Short is quicker, Screen gives each section about one screen of scroll and Tall lingers longer.', 'kinetichub'))
                                        : labelWithHelp(__('Section Length', 'kinetichub'), __('The least height of each section, so a short one still holds its picture for a while. It applies to top-level Groups; sections split at Spacers keep the length their Spacers give them.', 'kinetichub'))}
                                    value={sectionLength}
                                    options={isStackArrival ? STACK_LENGTH_OPTIONS : SECTION_LENGTH_OPTIONS}
                                    onChange={(v) => setAttributes({ sectionLength: v })}
                                />
                                <SelectControl
                                    label={labelWithHelp(__('Section Length on Mobile', 'kinetichub'), __('The same at 768px and below, measured against the space under the media. It applies only with Sticky Media on Mobile; without it each media sits above its own section and sections keep their natural length.', 'kinetichub'))}
                                    value={sectionLengthMobile}
                                    options={SECTION_LENGTH_OPTIONS}
                                    onChange={(v) => setAttributes({ sectionLengthMobile: v })}
                                />

                                <BaseControl.VisualLabel>
                                    {labelWithHelp(__('Section Map', 'kinetichub'), __('The sections the frontend finds in the content column and the media each one shows. Choose a section to show its media in the editor preview; the arrow selects the section in the content column.', 'kinetichub'))}
                                </BaseControl.VisualLabel>

                                {sections.length > 0 && (
                                    <ol style={{ listStyle: 'none', margin: '8px 0 12px', padding: 0 }}>
                                        {sections.map((section, index) => {
                                            const mediaIndex = mediaForSection(index, shownCount);
                                            const mediaItem = mediaIndex >= 0 ? mediaItems[mediaIndex] : null;
                                            const anchorBlock = innerBlocks[section.anchor];

                                            return (
                                                <li key={anchorBlock ? anchorBlock.clientId : index} style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                                                    <Button
                                                        onClick={() => mediaIndex >= 0 && setPreviewIndex(mediaIndex)}
                                                        isPressed={mediaIndex === activePreview}
                                                        style={{ flex: 1, minWidth: 0, height: 'auto', padding: '4px 6px', gap: '8px', justifyContent: 'flex-start', textAlign: 'left' }}
                                                    >
                                                        <span style={{ flex: 1, minWidth: 0, fontSize: '11px', lineHeight: 1.35 }}>
                                                            <strong style={{ display: 'block' }}>
                                                                {sprintf(/* translators: %d: section number. */ __('Section %d', 'kinetichub'), index + 1)}
                                                            </strong>
                                                            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#50575e' }}>
                                                                {anchorBlock ? sectionLabel(anchorBlock) : ''}
                                                            </span>
                                                        </span>
                                                        {mediaItem && (
                                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 'none', fontSize: '11px' }}>
                                                                <span aria-hidden="true">→</span>
                                                                <MediaThumb item={mediaItem} imageSize={imageSize} size={28} />
                                                                <span>
                                                                    {sprintf(/* translators: %d: media number. */ __('Media %d', 'kinetichub'), mediaIndex + 1)}
                                                                </span>
                                                            </span>
                                                        )}
                                                    </Button>
                                                    {anchorBlock && (
                                                        <Button
                                                            isSmall
                                                            icon="editor-break"
                                                            aria-label={sprintf(/* translators: %d: section number. */ __('Select section %d in the content column', 'kinetichub'), index + 1)}
                                                            title={__('Select this section in the content column', 'kinetichub')}
                                                            onClick={() => selectBlock(anchorBlock.clientId)}
                                                        />
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ol>
                                )}

                                {mappingWarning && <InspectorNotice status="warning">{mappingWarning}</InspectorNotice>}
                                {mappingNote && <InspectorNote text={mappingNote} />}
                                {ruleNote && <InspectorNote text={ruleNote} />}
                            </>
                        )}
                    </PanelBody>

                    <PanelBody title={__('🏷️ Stage Caption', 'kinetichub')} initialOpen={false}>
                        <SelectControl
                            label={labelWithHelp(__('Show', 'kinetichub'), __('A counter and the caption of the media in view, over the pinned media. On phones without sticky media they sit under each picture instead. Screen readers read each media\'s caption with the media itself.', 'kinetichub'))}
                            value={captionDisplay}
                            options={[
                                { label: __('Nothing', 'kinetichub'), value: 'none' },
                                { label: __('Counter (01 / 03)', 'kinetichub'), value: 'counter' },
                                { label: __('Caption', 'kinetichub'), value: 'caption' },
                                { label: __('Counter and Caption', 'kinetichub'), value: 'both' },
                            ]}
                            onChange={(v) => setAttributes({ captionDisplay: v })}
                        />
                        {captionDisplay !== 'none' && (
                            <SelectControl
                                label={labelWithHelp(__('Caption Style', 'kinetichub'), __('Minimal sets the words straight on the picture with a soft shadow. Label puts them on a solid dark chip that stays readable on any picture.', 'kinetichub'))}
                                value={editorCaptionStyle}
                                options={captionStyleOptions}
                                onChange={(v) => setAttributes({ captionStyle: v })}
                            />
                        )}
                        {showCaption && !anyCaption && (
                            <InspectorNote text={__('No media has a caption yet. Write one under each item in Media & Sections.', 'kinetichub')} />
                        )}
                        
                        <ProNote
                            text={__('Two more caption styles: a frosted Glass panel, and Editorial Numerals - a large figure for the media in view with the caption tracked beneath it.', 'kinetichub')}
                        />
                        
                    </PanelBody>

                    <PanelBody title={__('📐 Layout Settings', 'kinetichub')} initialOpen={false}>
                        <SelectControl label={__('Pinned Side', 'kinetichub')} value={pinnedSide} options={[{label: __('Left', 'kinetichub'), value: 'left'}, {label: __('Right', 'kinetichub'), value: 'right'}]} onChange={(v) => setAttributes({ pinnedSide: v })} />
                        <SelectControl label={labelWithHelp(__('Column Ratio', 'kinetichub'), __('Widths of the two columns as left/right - always in that order, whichever side is pinned. 60/40 gives the left column the larger share.', 'kinetichub'))} value={columnRatio} options={[{label: '50/50', value: '50/50'}, {label: '40/60', value: '40/60'}, {label: '60/40', value: '60/40'}]} onChange={(v) => setAttributes({ columnRatio: v })} />
                        <SelectControl label={labelWithHelp(__('Mobile Stacking', 'kinetichub'), __('Which column comes first once the two stack, at 768px and below. It has no effect on the side-by-side desktop layout.', 'kinetichub'))} value={stackOnMobile} options={[{label: __('Media on Top', 'kinetichub'), value: 'media-first'}, {label: __('Text on Top', 'kinetichub'), value: 'text-first'}]} onChange={(v) => setAttributes({ stackOnMobile: v })} />

                        <RangeControl label={labelWithHelp(__('Sticky Top Offset (px)', 'kinetichub'), __('How far below the top of the viewport the pinned column comes to rest. Raise it to clear a fixed header that would otherwise cover the media.', 'kinetichub'))} value={stickyOffset} onChange={(v) => setAttributes({ stickyOffset: v })} min={0} max={200} />

                        <hr/>
                        <ToggleControl
                            label={labelWithHelp(__('Enable Sticky Media on Mobile', 'kinetichub'), __('Keeps the media pinned once the columns stack at 768px and below. Left off, the media scrolls away with the rest of the page, which suits short text.', 'kinetichub'))}
                            checked={enableStickyMobile}
                            onChange={(v) => setAttributes({ enableStickyMobile: v })}
                        />
                    </PanelBody>

                    <PanelBody title={__('📐 Pinned Media Design', 'kinetichub')} initialOpen={false}>
                        <SelectControl
                            label={labelWithHelp(__('Image Resolution', 'kinetichub'), __('Which registered size WordPress serves for each gallery image. The pinned media fills half the viewport, so Large is usually enough; Full sends the original file and is the slowest to load.', 'kinetichub'))}
                            value={imageSize}
                            options={[
                                {label: __('Full (Highest Quality)', 'kinetichub'), value: 'full'},
                                {label: __('Large (Optimized)', 'kinetichub'), value: 'large'},
                                {label: __('Medium (Faster)', 'kinetichub'), value: 'medium'}
                            ]}
                            onChange={(v) => setAttributes({ imageSize: v })}
                        />
                        <hr/>
                        
                        
                        <ProNote
                            text={__('The pinned media can be cut to a shape rather than filling the column - a floating card with its own shadow, an arch window or a tall pill - and given a slow Ken Burns zoom while the reader is stopped on it.', 'kinetichub')}
                        />
                        
                        <hr/>
                        <p style={{ marginBottom: '5px', fontSize: '12px', fontWeight: 'bold', display: 'flex', alignItems: 'center' }}>
                            {__('Pinned Area Background', 'kinetichub')}
                            <InspectorHelp
                                label={__('Pinned Area Background', 'kinetichub')}
                                text={__('Colour behind the pinned media. It shows wherever the media does not cover the column - around a shaped mask, or in the gaps left when Image Fit is set to Contain.', 'kinetichub')}
                            />
                        </p>
                        <ColorPalette value={pinnedBgColor} onChange={(v) => setAttributes({ pinnedBgColor: v })} enableAlpha={true} />
                    </PanelBody>

                    <KineticImageFitControls attributes={attributes} setAttributes={setAttributes} />

                    <KineticOverlayControls attributes={attributes} setAttributes={setAttributes} />

                    <PanelBody title={__('📜 Scroll Effects', 'kinetichub')} initialOpen={false}>
                        <SelectControl
                            label={labelWithHelp(__('Text Column Effect', 'kinetichub'), __('How the blocks in the scrolling column arrive. None leaves them static; Fade Up brings each one in as it enters the viewport.', 'kinetichub'))}
                            value={editorTextEffect}
                            options={editorTextEffectOptions}
                            onChange={(v) => setAttributes({ textEffect: v })}
                        />
                        
                        
                        <ProNote
                            text={__('A Highlight Focus text effect that dims every section but the one being read, wipe, circle and diagonal swap transitions in place of the crossfade, and an inner parallax on the image.', 'kinetichub')}
                        />
                        
                    </PanelBody>

                    <PanelBody title={__('📍 Progress Indicator', 'kinetichub')} initialOpen={false}>
                        <SelectControl
                            label={labelWithHelp(__('Indicator Style', 'kinetichub'), __('The scroll-progress marker beside the pinned media. Vertical Line fills as the reader moves through the section; None hides it. The indicator is hidden on screens 768px and under whatever this is set to.', 'kinetichub'))}
                            value={editorIndicatorType}
                            options={editorIndicatorOptions}
                            onChange={(v) => setAttributes({ indicatorType: v })}
                        />
                        
                        
                        <ProNote
                            text={__('Two more ways to show progress: pagination dots, one per gallery item, and a floating percentage readout. The dots can also be made clickable, so a reader can jump straight to a section.', 'kinetichub')}
                        />
                        
                        {indicatorType !== 'none' && (
                            <>
                                <p style={{ marginBottom: '5px', fontSize: '12px', fontWeight: 'bold', display: 'flex', alignItems: 'center' }}>
                                    {__('Accent Color', 'kinetichub')}
                                    <InspectorHelp
                                        label={__('Accent Color', 'kinetichub')}
                                        text={__('Colour of the progress indicator itself. Left empty it follows the theme accent KineticHub is using.', 'kinetichub')}
                                    />
                                </p>
                                <ColorPalette value={accentColor} onChange={(v) => setAttributes({ accentColor: v })} enableAlpha={true} />
                            </>
                        )}
                    </PanelBody>

                    
                    
                    <PanelBody title={__('✨ Smart Addons', 'kinetichub')} initialOpen={false}>
                        <ProNote
                            text={__('Extra atmosphere for the section: an ambient glow behind the pinned media, and a section background that morphs from one colour to another as the reader scrolls.', 'kinetichub')}
                        />
                    </PanelBody>
                    

                    
                    
                    <PanelBody title={__('📦 Custom Shadows', 'kinetichub')} initialOpen={false}>
                        <ProNote
                            text={__('Container shadows with their own colour, softness and opacity - including separate hover and mobile values - plus per-device visibility, so the whole block can be shown on desktop and hidden on phones.', 'kinetichub')}
                        />
                    </PanelBody>
                    

                </InspectorControls>

                <div {...blockProps}>
                    <div className="kh-ss-pinned-col">
                        
                        <div className="kh-ss-media-inner">
                            {mediaItems.map((item, index) => {
                                const url = getMediaUrl(item);
                                return (
                                <div key={item.id || index} className={`kh-ss-media-layer ${index === activePreview ? 'is-active' : ''}`} data-index={index}>
                                    {isVideoItem(item, url) ? (
                                        <video src={url} autoPlay loop muted playsInline style={{width: '100%', height: '100%', objectFit: objectFit, objectPosition: objectPosition}}></video>
                                    ) : (
                                        <img src={url} alt={item.alt || ''} />
                                    )}
                                </div>
                            )})}
                            <div className="kh-ss-overlay-tint" aria-hidden="true"></div>
                        </div>

                        {hasStageCaption && (showCounter || previewCaption) && (
                            <div className={`kh-ss-stage-caption kh-ss-caption-style-${editorCaptionStyle}`} aria-hidden="true">
                                <span className="kh-ss-caption-inner">
                                    {showCounter && (
                                        <span className="kh-ss-caption-count">
                                            <span className="kh-ss-caption-current">{String(activePreview + 1).padStart(2, '0')}</span>
                                            <span className="kh-ss-caption-sep">/</span>
                                            <span className="kh-ss-caption-total">{String(Math.max(1, shownCount)).padStart(2, '0')}</span>
                                        </span>
                                    )}
                                    {previewCaption && <span className="kh-ss-caption-text">{previewCaption}</span>}
                                </span>
                            </div>
                        )}

                        {editorIndicatorType !== 'none' && (
                            <div className={`kh-ss-indicator-wrap pos-${pinnedSide} ${editorIndicatorType === 'percentage' ? 'has-percentage' : ''} ${editorIndicatorType === 'dots' ? 'has-dots' : ''}`}>
                                {editorIndicatorType === 'line' && <div className="kh-ss-progress-line" aria-hidden="true"><div className="kh-ss-progress-fill"></div></div>}
                                {editorIndicatorType === 'dots' && mediaItems.slice(0, shownCount).map((_, i) => {
                                    const dotLabel = `${__('Go to section', 'kinetichub')} ${i + 1}`;
                                    return (
                                        <button
                                            key={i}
                                            type="button"
                                            className={`kh-ss-dot ${i === activePreview ? 'is-active' : ''}`}
                                            data-dot-index={i}
                                            aria-label={dotLabel}
                                            title={dotLabel}
                                            onClick={() => setPreviewIndex(i)}
                                        ></button>
                                    );
                                })}
                                {editorIndicatorType === 'percentage' && <div className="kh-ss-percentage">0%</div>}
                            </div>
                        )}

                        {/*
                          * The pinning, the crossfade between gallery items and the
                          * parallax are all driven by page scroll, and none of it runs
                          * in Gutenberg -- the editor shows the media chosen in the
                          * inspector (the first by default), standing still.
                          *
                          * Anchored inside the pinned column, which the editor
                          * stylesheet gives position: relative and a real 600px
                          * height, so the toast has a containing block with genuine
                          * height instead of the zero-height line an empty wrapper
                          * would give it. The indicator sits at top: 50%, so the
                          * bottom corner it settles into is clear of it.
                          *
                          * isPlaceholder is already false by the time this renders --
                          * that state returns earlier -- and is named anyway so the
                          * condition still reads correctly if that return ever moves.
                          */}
                        {isSelected && !isPlaceholder && (
                            <KineticEditorNotice message={isStackArrival
                                ? __('Stack into Place runs on the live frontend at 769px and wider, with the scroll-driven transitions and media motion.', 'kinetichub')
                                : __('Scroll-driven transitions and media motion run on the live frontend.', 'kinetichub')} />
                        )}
                    </div>

                    <div className="kh-ss-scroll-col">
                        <div style={{ padding: '10px', background: 'rgba(0,0,0,0.05)', borderRadius: '4px', marginBottom: '20px', fontSize: '12px', textAlign: 'center', fontWeight: 'bold' }}>
                            {isSectionSync
                                ? __('↓ Each Group below is one section ↓', 'kinetichub')
                                : __('↓ Drop Content Blocks Below ↓', 'kinetichub')}
                        </div>
                        <InnerBlocks template={isSectionSync ? SECTION_TEMPLATE : BLOCKS_TEMPLATE} />
                    </div>
                </div>
            </>
        );
    },
    save: () => <InnerBlocks.Content />
}));
