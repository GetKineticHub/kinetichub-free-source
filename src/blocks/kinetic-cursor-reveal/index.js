/**
 * Kinetic Cursor Reveal - Editor Script
 * Version: 1.0.0
 */

import './style.scss';
import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, InspectorControls, MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { PanelBody, RangeControl, SelectControl, ColorPalette, Button, TextControl, ToggleControl, Flex, FlexItem, BaseControl, __experimentalDivider as Divider } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';


import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';
import { PRESETS, presetBundle, matchPreset } from './presets';

import { InspectorHelp, InspectorNote, InspectorNotice, labelWithHelp } from '../../components/InspectorUX';
import { KineticEditorNotice } from '../../components/EditorNotice';

import { ProNote } from '../../components/InspectorUX';


const kineticCursorIcon = <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 6H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><path d="M4 12H12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><path d="M4 18H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><path d="M14.5 11L18.5 19L20 17.5L22 22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
const IconUp = <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>;
const IconDown = <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>;
const IconTrash = <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>;
const IconImage = <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>;

const generateId = () => window.crypto && crypto.randomUUID ? crypto.randomUUID().split('-')[0] : Math.random().toString(36).substr(2, 9);

const VIDEO_URL = /\.(mp4|webm|mov|ogg)(\?|$)/i;

// Item text may carry inline HTML (render.php runs it through wp_kses_post); the still preview shows the words.
const plainText = (value) => String(value || '').replace(/<[^>]*>/g, '').trim();

const itemHasTitle = (item) => !!(item && String(item.title || '').trim());
const itemHasMedia = (item) => !!(item && (String(item.mediaUrl || '').trim() || Number(item.mediaId) > 0));

/*
 * Mirrors render.php: an item renders only with a title and media, and only the
 * first maxItems such items render. Every item gets its status, and rendered
 * items their 1-based number (the index the frontend prints).
 */
const planItems = (items, maxItems) => {
    let shown = 0;

    return items.map((item) => {
        const hasTitle = itemHasTitle(item);
        const hasMedia = itemHasMedia(item);

        if (!hasTitle && !hasMedia) {
            return { shown: false, reason: 'both' };
        }

        if (!hasTitle || !hasMedia) {
            return { shown: false, reason: hasTitle ? 'media' : 'title' };
        }

        if (shown >= maxItems) {
            return { shown: false, reason: 'cap' };
        }

        shown += 1;

        return { shown: true, number: shown };
    });
};

const droppedMessage = (reason, maxItems) => {
    switch (reason) {
        case 'both':
            return __('Not shown on the page: add a title and media to this item.', 'kinetichub');
        case 'title':
            return __('Not shown on the page: add a title to this item.', 'kinetichub');
        case 'media':
            return __('Not shown on the page: add an image or video to this item.', 'kinetichub');
        default:
            return sprintf(
                /* translators: %d: the number of items the block shows. */
                __('Not shown on the page: only the first %d complete items are shown.', 'kinetichub'),
                maxItems
            );
    }
};

/*
 * Quick Presets. The picker writes a preset's bundle (presets.js) in one undo
 * step and shows a preset as chosen only while the block still matches it, so
 * nothing about presets is saved. Each tile is a miniature of the list the
 * preset draws: row spacing, dividers, numbers, the active row, and the
 * preview's size, shape, reveal and treatment.
 */
const PRESET_LABELS = {
    classic: __('Classic', 'kinetichub'),
    'agency-index': __('Agency Index', 'kinetichub'),
    'editorial-contents': __('Editorial Contents', 'kinetichub'),
    
};

const PRESET_NOTES = {
    classic: __('The block\'s original look: generous rows with dividers and a portrait preview that fades in beside the pointer.', 'kinetichub'),
    'agency-index': __('A tight numbered index with fine dividers, small tracked subtitles and a compact landscape preview. Made for a category or year in each item\'s Meta field, shown at the end of the row.', 'kinetichub'),
    'editorial-contents': __('A numbered contents page: airy rows, small widely tracked subtitles and a narrow portrait preview that rises in like a turning page.', 'kinetichub'),
};



// Mid-reveal outlines, so each tile hints at how its preview arrives.
const TILE_MASKS = {
    fade: 'none',
    circle: 'circle(62% at 50% 50%)',
    diagonal: 'polygon(0 0, 100% 0, 70% 100%, 0 100%)',
    curtain: 'inset(18% 0 0 0)',
};

const PresetTileArt = ({ bundle }) => {
    const [ratioW, ratioH] = String(bundle.mediaRatio).split('/').map(Number);
    const frameW = Math.round(bundle.mediaWidth / 12);
    const frameH = Math.round((frameW * (ratioH || 5)) / (ratioW || 4));
    const rowPad = Math.max(1, Math.round(bundle.itemGap / 12));
    const dark = bundle.titleBgType === 'vignette' || (bundle.blendMode && bundle.blendMode !== 'normal');
    const ink = dark ? '#e5e7eb' : '#1f2937';
    const widths = ['62%', '74%', '50%'];
    const polaroid = bundle.titleBgType === 'polaroid';

    return (
        <span
            aria-hidden="true"
            style={{
                position: 'relative',
                display: 'block',
                width: '100%',
                aspectRatio: '16 / 9',
                borderRadius: '3px',
                overflow: 'hidden',
                isolation: 'isolate',
                background: dark ? '#141418' : '#f4f4f5',
                padding: '4px 6px',
                boxSizing: 'border-box',
            }}
        >
            {widths.map((width, row) => {
                const active = row === 1;

                return (
                    <span
                        key={row}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: `${rowPad}px 0`,
                            borderBottom: bundle.showItemBorder && row < 2 ? `1px solid ${dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.14)'}` : '1px solid transparent',
                            opacity: bundle.enableDimming && !active ? 0.35 : 1,
                        }}
                    >
                        {bundle.showIndex && (
                            <span style={{ fontSize: '6px', lineHeight: 1, fontWeight: 600, color: active ? '#10b981' : ink, opacity: active ? 1 : 0.6 }}>
                                {`0${row + 1}`}
                            </span>
                        )}
                        <span
                            style={{
                                display: 'block',
                                width,
                                height: '4px',
                                borderRadius: '2px',
                                background: active ? '#10b981' : ink,
                                transform: active ? `translate(${bundle.textStyle === 'lift' ? '3px, -1px' : '3px, 0'})` : 'none',
                                boxShadow: active && bundle.textStyle === 'lift' ? '0 2px 2px rgba(0,0,0,0.25)' : 'none',
                            }}
                        />
                    </span>
                );
            })}
            <span
                style={{
                    position: 'absolute',
                    right: '9%',
                    top: '50%',
                    width: frameW,
                    height: frameH,
                    maxHeight: '86%',
                    transform: 'translateY(-50%)',
                    boxSizing: 'border-box',
                    borderRadius: polaroid ? '1px' : '3px',
                    padding: polaroid ? '2px 2px 6px' : 0,
                    background: polaroid ? '#ffffff' : 'transparent',
                    boxShadow: polaroid ? '0 2px 5px rgba(0,0,0,0.25)' : 'none',
                    mixBlendMode: dark && bundle.blendMode && bundle.blendMode !== 'normal' ? bundle.blendMode : 'normal',
                    clipPath: TILE_MASKS[bundle.revealMask] || 'none',
                }}
            >
                <span
                    style={{
                        display: 'block',
                        width: '100%',
                        height: '100%',
                        borderRadius: 'inherit',
                        // A warm landscape stand-in for a photograph.
                        background: 'linear-gradient(160deg, #fcd34d 0%, #f59e0b 30%, #b45309 55%, #365314 56%, #1e3a2a 100%)',
                        filter: bundle.hoverFilter === 'grayscale' ? 'grayscale(1) contrast(1.1)' : 'none',
                        boxShadow: bundle.titleBgType === 'vignette' ? 'inset 0 0 8px rgba(0,0,0,0.9)' : 'none',
                    }}
                />
                {bundle.cursorBadge && (
                    <span style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: '46%', height: '4px', borderRadius: '3px', background: '#10b981' }} />
                )}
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
        setAttributes(presetBundle(key));
        markPersistent();
    };

    let instruction = '';

    if (current && PRESETS[current].needs === 'meta' && !(attributes.items || []).some((item) => plainText(item && item.meta))) {
        instruction = __('This preset is made for the meta column. Add a category or year to each item\'s Meta field in List Items, for example "Branding · 2025".', 'kinetichub');
    }

    let help = __('Sets the row spacing and dividers, subtitle size and tracking, index numbers, and the preview\'s width, shape, reveal and filter together, replacing whatever another preset set. Items, colours, font sizes, touch behaviour and links stay as they are. Undo reverts a preset in one step, and every setting stays editable afterwards.', 'kinetichub');
    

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
                        <PresetTileArt bundle={presetBundle(key)} />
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
                text={__('More presets that combine the extra text reveals, media treatments, blend modes and pointer physics.', 'kinetichub')}
            />
            
        </>
    );
};

registerBlockType(metadata.name, withInserterPreview(metadata.name, {
    icon: kineticCursorIcon,
    edit: (props) => {
        const { attributes, setAttributes, clientId } = props;
        const {
            blockId, items, openInNewTab,
            fontSize, mobileFontSize,
            subtitleColor, subtitleSize, subtitleSpacing,
            mediaWidth, mediaRatio, revealMask, hoverFilter,
            itemGap, showItemBorder, itemBorderColor, showIndex,
            mobileBehavior,
            
        } = attributes;

        const prevClientIdRef = useRef(clientId);

        // Editor-only: which item the still preview shows in its active state. Never saved.
        const [previewIndex, setPreviewIndex] = useState(null);

        // Generate unique blockId on first mount
        useEffect(() => {
            if (!blockId || prevClientIdRef.current !== clientId) {
                setAttributes({ blockId: `kh-cr-${generateId()}` });
                prevClientIdRef.current = clientId;
            }
        }, [blockId, clientId, setAttributes]);

        // Ensure at least 2 items exist with defaults
        useEffect(() => {
            if (!items || items.length === 0) {
                setAttributes({
                    items: [
                        { title: 'Brand Identity', subtitle: 'Strategy & Logo', mediaUrl: '', url: '' },
                        { title: 'Web Experience', subtitle: 'FSE Development', mediaUrl: '', url: '' }
                    ]
                });
            }
        }, [items, setAttributes]);

        const safeItems = Array.isArray(items) ? items : [];

        let maxItems = 6;
        

        const plan = planItems(safeItems, maxItems);
        const shownIndexes = plan.map((entry, index) => (entry.shown ? index : -1)).filter((index) => index >= 0);
        const hasMeta = safeItems.some((item, index) => plan[index].shown && plainText(item.meta));

        // The item the Resting Preview would show (PRO): the flagged one, else the first shown.
        let restingIndex = -1;
        

        let activeIndex = -1;
        if (previewIndex !== null && plan[previewIndex] && plan[previewIndex].shown) {
            activeIndex = previewIndex;
        } else if (restingIndex >= 0) {
            activeIndex = restingIndex;
        } else if (shownIndexes.length) {
            activeIndex = shownIndexes[0];
        }

        const activeItem = activeIndex >= 0 ? safeItems[activeIndex] : null;
        const activeMediaId = activeItem ? Number(activeItem.mediaId) || 0 : 0;

        // A Media Library item previews from its large size rather than the full original.
        // The 'postType', 'attachment' entity replaces getMedia() (deprecated in WP 6.9) and exists back to WP 6.2.
        const activeMedia = useSelect(
            (select) => (activeMediaId ? select('core').getEntityRecord('postType', 'attachment', activeMediaId, { context: 'view' }) : null),
            [activeMediaId]
        );

        let activeMediaUrl = activeItem ? String(activeItem.mediaUrl || '') : '';
        const largeSize = activeMedia && activeMedia.media_details && activeMedia.media_details.sizes && activeMedia.media_details.sizes.large;
        if (largeSize && largeSize.source_url && activeMedia.media_type === 'image') {
            activeMediaUrl = largeSize.source_url;
        } else if (!activeMediaUrl && activeMedia && activeMedia.source_url) {
            activeMediaUrl = activeMedia.source_url;
        }

        // Same classes and custom properties as render.php, so the still preview is styled by the frontend CSS.
        const wrapperClasses = ['kh-cr-wrapper', 'is-editor-preview', blockId || ''];
        if (hasMeta) wrapperClasses.push('has-item-meta');
        if (showIndex) wrapperClasses.push('has-item-index');

        const scale = fontSize > 0 ? ((fontSize + 10) / fontSize).toFixed(3) : '1';
        const scaleMob = mobileFontSize > 0 ? (Math.max(10, mobileFontSize + 10) / mobileFontSize).toFixed(3) : '1';
        let editorStyle = {
            '--kh-cr-font-size': `${fontSize}px`,
            '--kh-cr-font-mob': `${mobileFontSize}px`,
            '--kh-cr-scale': scale,
            '--kh-cr-scale-mob': scaleMob,
            '--kh-cr-accent': 'var(--kh-accent, #10b981)',
            '--kh-cr-sub-color': subtitleColor || undefined,
            '--kh-cr-sub-size': `${subtitleSize}px`,
            '--kh-cr-sub-space': `${subtitleSpacing}px`,
            '--kh-cr-item-gap': `${itemGap ?? 50}px`,
            '--kh-cr-item-border-w': (showItemBorder !== false) ? '1px' : '0px',
            '--kh-cr-item-border-c': itemBorderColor || 'rgba(127,127,127,0.15)',
            '--kh-cr-media-w': `${Math.max(100, Math.min(1200, mediaWidth || 350))}px`,
            '--kh-cr-media-ratio': mediaRatio || '4/5',
            '--kh-cr-blend-mode': 'normal',
        };

        const frameClasses = ['kh-cr-floating-box', 'kh-cr-preview-frame', 'bg-none', `mask-${revealMask || 'fade'}`, `filter-${hoverFilter || 'none'}`, 'is-active'];
        

        

        const blockProps = useBlockProps({
            className: wrapperClasses.filter(Boolean).join(' '),
            style: editorStyle
        });

        // Item manipulation functions
        const updateItemFields = (index, fields) => {
            const newItems = [...safeItems];
            newItems[index] = { ...newItems[index], ...fields };
            setAttributes({ items: newItems });
        };

        const updateItem = (index, field, value) => updateItemFields(index, { [field]: value });

        const addItem = () => {
            if (safeItems.length >= maxItems) {
                return;
            }
            setAttributes({
                items: [...safeItems, { title: '', subtitle: '', mediaUrl: '', url: '' }]
            });
        };

        const deleteItem = (index) => {
            if (safeItems.length <= 1) return;
            const newItems = safeItems.filter((_, i) => i !== index);
            setAttributes({ items: newItems });
            setPreviewIndex(null);
        };

        const moveItem = (index, direction) => {
            const newItems = [...safeItems];
            const targetIndex = direction === 'up' ? index - 1 : index + 1;
            if (targetIndex < 0 || targetIndex >= newItems.length) return;
            [newItems[index], newItems[targetIndex]] = [newItems[targetIndex], newItems[index]];
            setAttributes({ items: newItems });
            if (previewIndex === index) setPreviewIndex(targetIndex);
            else if (previewIndex === targetIndex) setPreviewIndex(index);
        };

        

        const canAddMore = safeItems.length < maxItems;

        const previewOptions = shownIndexes.map((index) => ({
            label: `${plan[index].number}. ${plainText(safeItems[index].title).slice(0, 48)}`,
            value: String(index),
        }));

        const renderFrameMedia = () => {
            if (!activeItem) {
                return (
                    <div className="kh-cr-preview-empty">
                        {__('Give an item a title and media to preview its reveal.', 'kinetichub')}
                    </div>
                );
            }

            return (
                <div className="kh-cr-media-layer is-visible">
                    {VIDEO_URL.test(activeMediaUrl) ? (
                        <video src={activeMediaUrl} muted playsInline preload="metadata" />
                    ) : (
                        <img src={activeMediaUrl} alt="" />
                    )}
                </div>
            );
        };

        return (
            <>
                <InspectorControls>
                    <PanelBody title={__('⚡ Quick Presets', 'kinetichub')} initialOpen={true}>
                        <QuickPresets attributes={attributes} setAttributes={setAttributes} />
                    </PanelBody>

                    {/* ITEM EDITOR PANEL */}
                    <PanelBody title={__('📝 List Items', 'kinetichub')} initialOpen={true}>
                        <p style={{ fontSize: '13px', color: '#666', marginBottom: '15px' }}>
                            {__('Add and edit your list items with titles, subtitles, meta, media, and links.', 'kinetichub')}
                        </p>

                        {previewOptions.length > 1 && (
                            <SelectControl
                                label={labelWithHelp(__('Preview Item', 'kinetichub'), __('Editor only: which item the block preview draws in its hovered state, with its media in the frame beside the list. It is not saved and does not change the page.', 'kinetichub'))}
                                value={activeIndex >= 0 ? String(activeIndex) : ''}
                                options={previewOptions}
                                onChange={(v) => setPreviewIndex(Number(v))}
                            />
                        )}

                        {safeItems.map((item, index) => (
                            <div key={index} style={{
                                background: '#f8f9fa',
                                border: `1px solid ${plan[index].shown ? '#ddd' : '#f0b849'}`,
                                borderRadius: '8px',
                                padding: '15px',
                                marginBottom: '15px'
                            }}>
                                <Flex justify="space-between" align="center" style={{ marginBottom: '10px' }}>
                                    <FlexItem>
                                        <strong style={{ fontSize: '13px' }}>
                                            {sprintf(
                                                /* translators: %d: item position in the list. */
                                                __('Item %d', 'kinetichub'),
                                                index + 1
                                            )}
                                        </strong>
                                    </FlexItem>
                                    <FlexItem>
                                        <Flex gap={1}>
                                            {index > 0 && (
                                                <Button icon={IconUp} onClick={() => moveItem(index, 'up')} size="small" label={__('Move up', 'kinetichub')} />
                                            )}
                                            {index < safeItems.length - 1 && (
                                                <Button icon={IconDown} onClick={() => moveItem(index, 'down')} size="small" label={__('Move down', 'kinetichub')} />
                                            )}
                                            {safeItems.length > 1 && (
                                                <Button icon={IconTrash} onClick={() => deleteItem(index)} size="small" isDestructive label={__('Delete item', 'kinetichub')} />
                                            )}
                                        </Flex>
                                    </FlexItem>
                                </Flex>

                                {!plan[index].shown && (
                                    <InspectorNotice status="warning">
                                        {droppedMessage(plan[index].reason, maxItems)}
                                    </InspectorNotice>
                                )}

                                <TextControl label={__('Title', 'kinetichub')} value={item.title || ''} onChange={(v) => updateItem(index, 'title', v)} placeholder={__('Enter title...', 'kinetichub')} help={__('Main text shown for this item', 'kinetichub')} />
                                <TextControl label={__('Subtitle (Optional)', 'kinetichub')} value={item.subtitle || ''} onChange={(v) => updateItem(index, 'subtitle', v)} placeholder={__('Enter subtitle...', 'kinetichub')} help={__('Small text below title', 'kinetichub')} />
                                <TextControl label={__('Meta (Optional)', 'kinetichub')} value={item.meta || ''} onChange={(v) => updateItem(index, 'meta', v)} placeholder={__('Branding · 2025', 'kinetichub')} help={__('A category, year or client, shown at the end of the row (under the subtitle on small screens).', 'kinetichub')} />

                                <div style={{ marginBottom: '10px' }}>
                                    <label style={{ display: 'block', marginBottom: '5px', fontSize: '11px', fontWeight: '500', textTransform: 'uppercase' }}>
                                        {__('Media (Image/Video)', 'kinetichub')}
                                    </label>
                                    <MediaUploadCheck>
                                        <MediaUpload
                                            onSelect={(media) => {
                                                updateItemFields(index, { mediaId: media.id || 0, mediaUrl: media.url || '' });
                                                setPreviewIndex(index);
                                            }}
                                            allowedTypes={['image', 'video']}
                                            value={Number(item.mediaId) || undefined}
                                            render={({ open }) => (
                                                <div>
                                                    {item.mediaUrl ? (
                                                        <div style={{ position: 'relative', marginBottom: '10px' }}>
                                                            {VIDEO_URL.test(item.mediaUrl) ? (
                                                                <video src={item.mediaUrl} style={{ width: '100%', borderRadius: '4px', maxHeight: '150px', objectFit: 'cover' }} />
                                                            ) : (
                                                                <img src={item.mediaUrl} alt="" style={{ width: '100%', borderRadius: '4px', maxHeight: '150px', objectFit: 'cover' }} />
                                                            )}
                                                            <Button onClick={() => updateItemFields(index, { mediaId: 0, mediaUrl: '' })} isDestructive size="small" style={{ position: 'absolute', top: '5px', right: '5px', background: 'rgba(255,255,255,0.92)', border: '1px solid #cc1818', borderRadius: '4px', boxShadow: '0 1px 4px rgba(0,0,0,0.18)' }}>
                                                                {__('Remove', 'kinetichub')}
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <Button onClick={open} variant="secondary" icon={IconImage} style={{ width: '100%', justifyContent: 'center', padding: '40px 10px', border: '2px dashed #ddd' }}>
                                                            {__('Upload Media', 'kinetichub')}
                                                        </Button>
                                                    )}
                                                </div>
                                            )}
                                        />
                                    </MediaUploadCheck>
                                    <p style={{ fontSize: '11px', color: '#666', marginTop: '5px' }}>{__('Image or video that appears on hover', 'kinetichub')}</p>
                                </div>

                                <TextControl label={__('Link URL (Optional)', 'kinetichub')} value={item.url || ''} onChange={(v) => updateItem(index, 'url', v)} placeholder="https://" type="url" help={__('Where clicking this item should navigate', 'kinetichub')} />

                                
                            </div>
                        ))}

                        {canAddMore && (
                            <Button variant="primary" onClick={addItem} style={{ width: '100%', justifyContent: 'center' }}>
                                {__('+ Add New Item', 'kinetichub')}
                            </Button>
                        )}

                        
                        {!canAddMore && (
                            <ProNote
                                text={__('Six items is the cap here. Fifty are available, which is what a full portfolio or services index needs.', 'kinetichub')}
                            />
                        )}
                        

                        {safeItems.length > 0 && (
                            <>
                                <Divider style={{ margin: '20px 0' }} />
                                <ToggleControl label={__('Open Links in New Tab', 'kinetichub')} checked={openInNewTab} onChange={(v) => setAttributes({ openInNewTab: v })} help={__('Applies to all items with links', 'kinetichub')} />
                            </>
                        )}
                    </PanelBody>

                    <PanelBody title={__('✍️ Text Styling', 'kinetichub')} initialOpen={false}>
                        <RangeControl label={labelWithHelp(__('Font Size (Desktop)', 'kinetichub'), __('Resting size of the item titles in pixels, used above 768px. This block is usually set far larger than body copy - the list is the headline.', 'kinetichub'))} value={fontSize} onChange={(v) => setAttributes({ fontSize: v })} min={10} max={300} />
                        <RangeControl label={labelWithHelp(__('Font Size (Mobile)', 'kinetichub'), __('Title size in pixels at 768px and below, where the desktop size would usually break the line.', 'kinetichub'))} value={mobileFontSize} onChange={(v) => setAttributes({ mobileFontSize: v })} min={10} max={200} />
                        
                        
                        <ProNote
                            text={__('The titles themselves can react: outline-to-solid, blur-into-focus and lift reveals, a hover size the text grows to, dimming of every other row, and an accent colour for the active one.', 'kinetichub')}
                        />
                        
                    </PanelBody>

                    <PanelBody title={__('🏷️ Subtitle Styling', 'kinetichub')} initialOpen={false}>
                        <p style={{ fontWeight: 'bold', marginBottom: '10px' }}>{__('Subtitle Color', 'kinetichub')}</p>
                        <ColorPalette value={subtitleColor} onChange={(v) => setAttributes({ subtitleColor: v })} />
                        <p style={{ fontSize: '12px', color: '#757575', marginTop: '4px' }}>{__('With no colour chosen, the subtitle uses the text colour of the list, softened until its row is active.', 'kinetichub')}</p>
                        <RangeControl label={labelWithHelp(__('Subtitle Size', 'kinetichub'), __('Size of the small line under each title, in pixels. It is rendered in uppercase, which reads smaller than the same value in sentence case. Meta and index numbers use the same size, in a softened title colour.', 'kinetichub'))} value={subtitleSize} onChange={(v) => setAttributes({ subtitleSize: v })} min={8} max={100} />
                        <RangeControl label={labelWithHelp(__('Letter Spacing', 'kinetichub'), __('Extra space between the subtitle letters, in pixels. A little tracking is what makes small uppercase text legible. Meta uses half of it.', 'kinetichub'))} value={subtitleSpacing} onChange={(v) => setAttributes({ subtitleSpacing: v })} min={0} max={50} />
                    </PanelBody>

                    <PanelBody title={__('📐 List Layout', 'kinetichub')} initialOpen={false}>
                        <RangeControl
                            label={labelWithHelp(__('Item Vertical Spacing', 'kinetichub'), __('Padding above and below each row, in pixels. It sets how much of the page the list occupies and how far the pointer travels between items.', 'kinetichub'))}
                            value={itemGap ?? 50}
                            onChange={(v) => setAttributes({ itemGap: v })}
                            min={0}
                            max={100}
                            step={5}
                        />
                        <ToggleControl
                            label={labelWithHelp(__('Show Item Divider', 'kinetichub'), __('Draws a hairline under every row. With generous spacing the list often reads better without it.', 'kinetichub'))}
                            checked={showItemBorder !== false}
                            onChange={(v) => setAttributes({ showItemBorder: v })}
                        />
                        {(showItemBorder !== false) && (
                            <>
                                <p style={{ fontWeight: 'bold', marginTop: '12px', marginBottom: '5px' }}>
                                    {__('Divider Color', 'kinetichub')}
                                </p>
                                <ColorPalette
                                    value={itemBorderColor || undefined}
                                    onChange={(v) => setAttributes({ itemBorderColor: v || '' })}
                                    enableAlpha={true}
                                />
                            </>
                        )}
                        <ToggleControl
                            label={labelWithHelp(__('Show Index Numbers', 'kinetichub'), __('Numbers the rows 01, 02, 03 before each title, like a contents page. They count the items that are shown and are hidden from screen readers, which already announce list positions.', 'kinetichub'))}
                            checked={!!showIndex}
                            onChange={(v) => setAttributes({ showIndex: v })}
                        />
                    </PanelBody>

                    <PanelBody title={__('🎬 Media Settings', 'kinetichub')} initialOpen={false}>
                        <RangeControl label={labelWithHelp(__('Media Width', 'kinetichub'), __('Width of the floating preview in pixels, between 100 and 1200. Height is not set directly - it follows from this width and the aspect ratio below.', 'kinetichub'))} value={mediaWidth} onChange={(v) => setAttributes({ mediaWidth: v })} min={100} max={1200} />
                        <SelectControl label={labelWithHelp(__('Media Aspect Ratio', 'kinetichub'), __('Shape of the floating preview. Height comes from the width above at this ratio, so a tall ratio on a wide preview makes a large picture.', 'kinetichub'))} value={mediaRatio} options={[ { label: __('4:5 Portrait', 'kinetichub'), value: '4/5' }, { label: __('1:1 Square', 'kinetichub'), value: '1/1' }, { label: __('16:9 Landscape', 'kinetichub'), value: '16/9' }, { label: __('21:9 Ultrawide', 'kinetichub'), value: '21/9' } ]} onChange={(v) => setAttributes({ mediaRatio: v })} />
                        <SelectControl label={labelWithHelp(__('Reveal Mask', 'kinetichub'), __('How the preview arrives once a row is hovered: a plain fade, a circle opening out, a diagonal wipe, or a curtain.', 'kinetichub'))} value={revealMask} options={[ { label: __('Fade', 'kinetichub'), value: 'fade' }, { label: __('Circle Expand', 'kinetichub'), value: 'circle' }, { label: __('Diagonal Wipe', 'kinetichub'), value: 'diagonal' }, { label: __('Curtain', 'kinetichub'), value: 'curtain' } ]} onChange={(v) => setAttributes({ revealMask: v })} />
                        <SelectControl label={labelWithHelp(__('Hover Filter', 'kinetichub'), __('Grayscale to Color starts the preview desaturated and brings the colour up as it settles. None shows it as uploaded.', 'kinetichub'))} value={hoverFilter} options={[ { label: __('None', 'kinetichub'), value: 'none' }, { label: __('Grayscale to Color', 'kinetichub'), value: 'grayscale' } ]} onChange={(v) => setAttributes({ hoverFilter: v })} />
                        
                        
                        <ProNote
                            text={__('The floating preview can be styled and layered: glass, vignette, polaroid and glow treatments, optical blend modes that let the titles read through the image, a choice of painting it over or under the list, a film-grain overlay, and a Resting Preview that keeps one picture beside the list before anyone hovers.', 'kinetichub')}
                        />
                        
                    </PanelBody>

                    

                    <PanelBody title={__('📱 Mobile Behavior', 'kinetichub')} initialOpen={false}>
                        <InspectorNote
                            text={__('These settings apply to touch screens of every size, phones and tablets alike. Nothing here changes the hover behaviour with a mouse or trackpad.', 'kinetichub')}
                        />
                        <SelectControl label={labelWithHelp(__('Touch Device Interaction', 'kinetichub'), __('There is no hover on a touch screen, so the reveal needs another trigger. Tap to Reveal opens the preview centred on the first tap; tapping the row or the picture again follows the link, and the close button, Escape or a tap elsewhere closes it. Always Visible Stack lays every image out under its title, with videos playing silently only while on screen. Hide Media leaves the list as plain text.', 'kinetichub'))} value={mobileBehavior} options={[ { label: __('Tap to Reveal (Default)', 'kinetichub'), value: 'tap' }, { label: __('Always Visible Stack', 'kinetichub'), value: 'always' }, { label: __('Hide Media', 'kinetichub'), value: 'hide' } ]} onChange={(v) => setAttributes({ mobileBehavior: v })} />
                    </PanelBody>

                    
                    
                    <PanelBody title={__('⚡ Physics Engine', 'kinetichub')} initialOpen={false}>
                        <ProNote
                            text={__('How the preview follows the cursor becomes adjustable: the smoothing that makes it trail and glide, X and Y offsets from the pointer, a velocity tilt as it swings, a magnetic pull on the hovered title, and parallax inside the frame.', 'kinetichub')}
                        />
                    </PanelBody>
                    

                    
                </InspectorControls>

                {/*
                  * A still picture of the block drawn with its real frontend classes:
                  * the Preview Item in its hovered state and its media in a frame
                  * beside the list, with the preview's own treatment. Items that will
                  * not render are drawn as placeholders that say why. Nothing here
                  * follows the pointer; the motion runs on the frontend.
                  */}
                <div {...blockProps}>
                    <div className="kh-cr-editor-stage">
                        <div className={`kh-cr-list${activeItem ? ' has-active-item' : ''}`}>
                            {safeItems.map((item, index) => {
                                const entry = plan[index];

                                if (!entry.shown) {
                                    return (
                                        <div
                                            key={index}
                                            className="kh-cr-editor-dropped"
                                            style={{ padding: '14px 0', borderBottom: '1px dashed rgba(127,127,127,0.4)', display: 'flex', flexWrap: 'wrap', gap: '4px 12px', alignItems: 'baseline', fontSize: '13px', lineHeight: 1.4 }}
                                        >
                                            <span style={{ fontWeight: 600, opacity: 0.6 }}>
                                                {plainText(item.title) || sprintf(
                                                    /* translators: %d: item position in the list. */
                                                    __('Item %d', 'kinetichub'),
                                                    index + 1
                                                )}
                                            </span>
                                            <span style={{ padding: '2px 8px', borderRadius: '10px', background: '#fcf0d4', color: '#6b4b00', fontSize: '11px', fontWeight: 600 }}>
                                                {droppedMessage(entry.reason, maxItems)}
                                            </span>
                                        </div>
                                    );
                                }

                                return (
                                    <div key={index} className={`kh-cr-item${index === activeIndex ? ' is-active is-magnetic-active' : ''}`}>
                                        {showIndex && (
                                            <span className="kh-cr-index" aria-hidden="true">{String(entry.number).padStart(2, '0')}</span>
                                        )}
                                        <span className="kh-cr-title-wrapper">
                                            <span className="kh-cr-title">{plainText(item.title)}</span>
                                        </span>
                                        {plainText(item.subtitle) && (
                                            <span className="kh-cr-subtitle">{plainText(item.subtitle)}</span>
                                        )}
                                        {plainText(item.meta) && (
                                            <span className="kh-cr-meta">{plainText(item.meta)}</span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        <div className={frameClasses.join(' ')} aria-hidden="true">
                            {renderFrameMedia()}
                            
                        </div>
                    </div>

                    <KineticEditorNotice message={__('A still preview of the selected item. Hover, motion and touch behaviour run on the frontend.', 'kinetichub')} />
                </div>
            </>
        );
    },
    save: () => null,
}));
