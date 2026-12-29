/**
 * Kinetic Audio Player Pro - Editor Script
 * Version: 1.0.0
 
 */

import './style.scss';
import { registerBlockType } from '@wordpress/blocks';
import { useBlockProps, InspectorControls, RichText, MediaPlaceholder, MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { PanelBody, RangeControl, ToggleControl, ColorPalette, SelectControl, Button, TextControl } from '@wordpress/components';
import { useEffect, useState, useRef } from '@wordpress/element';
import { dispatch, resolveSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';
import { PresetPicker } from '../../components/PresetPicker';
import { presetModel } from './presets';
import { PresetArt, presetLabels, presetNotes, isTransparentColor } from './preset-art';

import { KineticEntranceControls } from '../../components/EntranceControls';
import { KineticVisibilityControls } from '../../components/VisibilityControls';
import { KineticShadowControls } from '../../components/ShadowControls';
import { KineticEditorNotice } from '../../components/EditorNotice';
import { InspectorNote, labelWithHelp } from '../../components/InspectorUX';

import { ProNote } from '../../components/InspectorUX';


const generateId = () => window.crypto && crypto.randomUUID ? crypto.randomUUID().split('-')[0] : Math.random().toString(36).substr(2, 9);

/*
 * Real editor preview (1.4.0). One editor preview plays at a time, across every
 * Audio Player on the page: starting one pauses the one that was playing.
 */
let activePreview = null;

const formatTime = (seconds) => {
    if (isNaN(seconds) || !isFinite(seconds)) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
};

const SPEEDS = [1, 1.25, 1.5, 2];

/*
 * ID3 auto-fill (1.4.0). WordPress reads an audio file's tags when it is
 * uploaded and keeps them in the attachment metadata (REST media_details):
 * title and artist come from ID3v1/ID3v2 tags, so MP3 files and ID3-tagged
 * WAV/AIFF. A title is only ever the tag's title, never the file name.
 */
const DEFAULT_TITLE = metadata.attributes.text.default;
const plainText = (html) => {
    if (typeof html !== 'string' || !html) return '';
    const el = document.createElement('textarea');
    el.innerHTML = html.replace(/<[^>]*>/g, '');
    return el.value.replace(/\s+/g, ' ').trim();
};
const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// The untouched block default counts as empty (D-M6-1); anything the author typed does not.
const isEmptyTitle = (value) => { const t = plainText(value); return '' === t || DEFAULT_TITLE === t; };
const isEmptyText = (value) => '' === plainText(value);
const tagsOf = (details) => ({
    title: details && typeof details.title === 'string' ? plainText(details.title) : '',
    artist: details && typeof details.artist === 'string' ? plainText(details.artist) : '',
});

registerBlockType(metadata.name, withInserterPreview(metadata.name, {
    icon: (
        <svg aria-hidden="true" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path fill="currentColor" d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
        </svg>
    ),
    edit: (props) => {
        const { attributes, setAttributes, clientId, isSelected } = props;
        const { 
            blockId, audioUrl, text, subtitle, coverUrl, coverId, transcript, showSpeed, showSkip, playerLayout, 
            compactSize, stickyBehavior, stickyPosition, stickyStyle, preloadStrategy,
            showWaveform, waveformStyle, enableSeekbar, disableMobileSeek, 
            allowDownload, enableVolume, timeDisplayMode, glowStyle, magneticHover,
            rememberPosition, pauseOnTabSwitch, bgColor, textColor, accentColor, 
            progressColor, borderRadius, paddingV, paddingH, align,
            containerShadow, shadowStyle
        } = attributes;

        const prevClientIdRef = useRef(clientId);

        /*
         * Real preview. The Audio object exists only once the block is selected
         * (then it reads the duration: preload "metadata") or played; an
         * unselected block requests nothing. It never plays by itself: play()
         * is only ever called from the play button. It pauses when the block is
         * deselected or another preview starts, and it is released (source
         * dropped, listeners removed) when the source changes or the block goes.
         */
        const previewRef = useRef(null);
        const [preview, setPreview] = useState({ playing: false, time: 0, duration: NaN, rate: 1 });

        const releasePreview = () => {
            const p = previewRef.current;
            if (!p) return;
            previewRef.current = null;
            p.abort.abort();
            p.audio.pause();
            p.audio.removeAttribute('src');
            p.audio.load();
            if (activePreview === p.audio) activePreview = null;
        };

        const getPreview = () => {
            if (previewRef.current) return previewRef.current.audio;
            if (!audioUrl) return null;
            const audio = new window.Audio();
            const abort = new AbortController();
            const opts = { signal: abort.signal };
            const sync = () => setPreview({ playing: !audio.paused, time: audio.currentTime, duration: audio.duration, rate: audio.playbackRate });
            ['play', 'pause', 'timeupdate', 'loadedmetadata', 'durationchange', 'ratechange', 'seeked'].forEach((type) => audio.addEventListener(type, sync, opts));
            audio.addEventListener('ended', () => { audio.currentTime = 0; sync(); }, opts);
            audio.preload = 'metadata';
            audio.src = audioUrl;
            previewRef.current = { audio, abort };
            return audio;
        };

        // Source change: drop the old preview; a selected block reads the new duration.
        useEffect(() => {
            setPreview({ playing: false, time: 0, duration: NaN, rate: 1 });
            if (isSelected && audioUrl) getPreview();
            return releasePreview;
        // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [audioUrl]);

        // Selection: reading the duration on select, pausing on deselect (D-M6-4).
        useEffect(() => {
            if (isSelected) {
                if (audioUrl) getPreview();
            } else if (previewRef.current) {
                previewRef.current.audio.pause();
            }
        // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [isSelected]);

        const togglePreview = (e) => {
            e.preventDefault(); e.stopPropagation();
            const audio = getPreview();
            if (!audio) return;
            if (!audio.paused) { audio.pause(); return; }
            if (activePreview && activePreview !== audio) activePreview.pause();
            activePreview = audio;
            const played = audio.play();
            if (played && typeof played.catch === 'function') played.catch(() => {});
        };

        const cyclePreviewSpeed = (e) => {
            e.preventDefault(); e.stopPropagation();
            const audio = getPreview();
            if (!audio) return;
            const at = SPEEDS.findIndex((r) => Math.abs(r - audio.playbackRate) < 0.01);
            audio.defaultPlaybackRate = SPEEDS[(at + 1) % SPEEDS.length];
            audio.playbackRate = audio.defaultPlaybackRate;
        };

        const skipPreview = (delta) => (e) => {
            e.preventDefault(); e.stopPropagation();
            const audio = previewRef.current && previewRef.current.audio;
            if (!audio || !isFinite(audio.duration) || audio.duration <= 0) return;
            audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + delta));
        };

        /*
         * Choosing an audio file. When the attachment carries ID3 title/artist
         * tags, empty fields take them in the same change as the file itself
         * (one undo step). Uploads already return the tags; a file picked from
         * the library is read once from the REST API first. A late response is
         * ignored when the source was changed or removed meanwhile, and never
         * replaces anything typed while it was pending.
         */
        const attrsRef = useRef(attributes);
        attrsRef.current = attributes;
        const mountedRef = useRef(true);
        useEffect(() => () => { mountedRef.current = false; }, []);
        const sourceRequestRef = useRef(0);

        const fillPatch = (tags, startText, startSubtitle) => {
            const now = attrsRef.current;
            const patch = {};
            if (tags.title && isEmptyTitle(now.text) && now.text === startText) patch.text = escapeText(tags.title);
            if (tags.artist && isEmptyText(now.subtitle) && now.subtitle === startSubtitle) patch.subtitle = escapeText(tags.artist);
            return patch;
        };

        const announceFill = (patch) => {
            if (!patch.text && !patch.subtitle) return;
            dispatch('core/notices').createNotice('info', __('Title and artist filled in from the audio file’s tags.', 'kinetichub'), { type: 'snackbar', isDismissible: true, id: 'kh-ap-id3-fill' });
        };

        const onSelectAudio = (media) => {
            const isAudio = media && media.url && (media.type === 'audio' || /^audio\//.test(media.mime_type || media.mime || ''));
            if (!isAudio) return;
            const request = ++sourceRequestRef.current;
            const startText = attrsRef.current.text;
            const startSubtitle = attrsRef.current.subtitle;
            const wantsTags = isEmptyTitle(startText) || isEmptyText(startSubtitle);

            if (!media.id || !wantsTags || media.url.indexOf('blob:') === 0) {
                setAttributes({ audioUrl: media.url });
                return;
            }

            if (media.media_details && typeof media.media_details === 'object') {
                const patch = fillPatch(tagsOf(media.media_details), startText, startSubtitle);
                setAttributes({ audioUrl: media.url, ...patch });
                announceFill(patch);
                return;
            }

            // Library pick: one REST read, applied together with the file, or
            // after 2.5 s the file alone (a slow answer then fills separately).
            let applied = false;
            const applyFile = (patch) => {
                applied = true;
                setAttributes({ audioUrl: media.url, ...patch });
                announceFill(patch);
            };
            const timer = setTimeout(() => {
                if (!applied && mountedRef.current && request === sourceRequestRef.current) applyFile({});
            }, 2500);
            Promise.resolve()
                .then(() => resolveSelect('core').getEntityRecord('postType', 'attachment', media.id))
                .then((record) => {
                    clearTimeout(timer);
                    if (!mountedRef.current || request !== sourceRequestRef.current) return;
                    const patch = fillPatch(tagsOf(record && record.media_details), startText, startSubtitle);
                    if (!applied) {
                        applyFile(patch);
                    } else if (attrsRef.current.audioUrl === media.url && (patch.text || patch.subtitle)) {
                        setAttributes(patch);
                        announceFill(patch);
                    }
                })
                .catch(() => {
                    clearTimeout(timer);
                    if (!applied && mountedRef.current && request === sourceRequestRef.current) applyFile({});
                });
        };

        const setSourceUrl = (value) => {
            sourceRequestRef.current++;
            setAttributes({ audioUrl: value });
        };

        // Technical Note: Required for localStorage "Remember Playback" functionality
        useEffect(() => {
            const isDuplicated = prevClientIdRef.current !== clientId;
            if (!blockId || isDuplicated) {
                setAttributes({ blockId: `kh-ap-${generateId()}` });
                prevClientIdRef.current = clientId;
            }
        }, [blockId, clientId, setAttributes]);

        const isCompact = playerLayout === 'compact';
        
        const dynamicStyles = {
            '--kh-ap-bg': bgColor || '#111111',
            '--kh-ap-text': textColor || '#ffffff',
            '--kh-ap-accent': accentColor || 'var(--kh-accent, #10b981)',
            '--kh-ap-progress': enableSeekbar ? (progressColor || 'rgba(255,255,255,0.15)') : 'transparent',
            '--kh-ap-br': isCompact ? '50%' : (borderRadius || 50) + 'px',
            '--kh-ap-pad-v': isCompact ? '0px' : (paddingV || 16) + 'px',
            '--kh-ap-pad-h': isCompact ? '0px' : (paddingH || 32) + 'px',
            '--kh-ap-width': isCompact ? `${compactSize || 160}px` : 'auto',
            '--kh-ap-height': isCompact ? `${compactSize || 160}px` : 'auto',
            '--kh-ap-jc': isCompact ? 'center' : 'flex-start',
        };

        const blockProps = useBlockProps({
            className: `kh-ap-wrapper ${blockId}`,
            style: { display: 'flex', flexWrap: 'wrap', justifyContent: align || 'center', alignItems: 'center', width: '100%' }
        });

        const isPlaying = preview.playing;
        const progress = isFinite(preview.duration) && preview.duration > 0 ? Math.min(1, preview.time / preview.duration) : 0;
        let previewTime = formatTime(preview.time);
        if ('remaining' === timeDisplayMode) previewTime = '-' + formatTime(isFinite(preview.duration) ? preview.duration - preview.time : NaN);
        if ('total' === timeDisplayMode) previewTime = formatTime(preview.duration);

        /*
         * Quick Presets (presets.js): one undo step, every setting editable
         * afterwards, the current preset derived from the settings. A preset
         * never writes the audio, title, artist, cover or transcript, nor how
         * the listener may use the player.
         */
        let presetHelp = __('A preset sets how the player looks: bar or circle and its size, colors, corners and padding, the time display, the waveform and the shadow. Every setting stays editable. It never changes your audio, title, artist, cover or transcript, the listening options (preload, seeking, volume, speed buttons) or the alignment and visibility.', 'kinetichub');
        
        let presetProNote = null;
        
        presetProNote = (
            <ProNote
                text={__('Four more presets: Neon Track, Studio Glass, Lesson Dock and Portfolio Disc.', 'kinetichub')}
            />
        );
        

        let skipShown = false;
        

        let editorGlowClass = '';
        

        let editorWaveformStyle = 'default';
        

        let showEditorTools = !isCompact && enableVolume;
        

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
                            proNote={presetProNote}
                        />
                    </PanelBody>

                    <PanelBody title={__('🎧 Audio Source & Media', 'kinetichub')} initialOpen={true}>
                        {!audioUrl ? (
                            <MediaPlaceholder 
                                accept="audio/*" 
                                allowedTypes={['audio']} 
                                multiple={false}
                                labels={{
                                    title: __('Audio Source', 'kinetichub'),
                                    instructions: __('Upload an audio file or pick one from the library.', 'kinetichub')
                                }}
                                onSelect={onSelectAudio} 
                            />
                        ) : (
                            <div style={{ marginBottom: '15px' }}>
                                <TextControl label={__('Audio URL', 'kinetichub')} value={audioUrl} onChange={setSourceUrl} />
                                <Button variant="secondary" isDestructive onClick={() => setSourceUrl('')} style={{ width: '100%', justifyContent: 'center' }}>
                                    {__('Remove Audio', 'kinetichub')}
                                </Button>
                            </div>
                        )}
                        <hr/>
                        <MediaUploadCheck>
                            <MediaUpload onSelect={(media) => setAttributes({ coverUrl: media.url, coverId: media.id || 0 })} allowedTypes={['image']} value={coverId || undefined} render={({ open }) => (
                                <Button variant="secondary" onClick={open} style={{ width: '100%', justifyContent: 'center' }}>
                                    {coverUrl ? __('Change Cover Image', 'kinetichub') : __('Add Cover Image', 'kinetichub')}
                                </Button>
                            )} />
                        </MediaUploadCheck>
                        {coverUrl && (
                            <Button variant="link" isDestructive onClick={() => setAttributes({ coverUrl: '', coverId: 0 })} style={{ marginTop: '5px' }}>
                                {__('Remove Image', 'kinetichub')}
                            </Button>
                        )}
                        
                        <div style={{ marginTop: '20px' }}>
                            <SelectControl 
                                label={labelWithHelp(__('Preload Strategy', 'kinetichub'), __('How much of the file the browser fetches before anyone presses play. Metadata Only reads just the duration and keeps the page light. Auto downloads the whole track up front. None waits until play is pressed.', 'kinetichub'))}
                                value={preloadStrategy} 
                                options={[
                                    {label: __('Metadata Only (Recommended)', 'kinetichub'), value: 'metadata'}, 
                                    {label: __('Auto (Load full file)', 'kinetichub'), value: 'auto'}, 
                                    {label: __('None (Do not load)', 'kinetichub'), value: 'none'}
                                ]} 
                                onChange={(v) => setAttributes({ preloadStrategy: v })} 
                            />
                        </div>
                    </PanelBody>

                    <PanelBody title={__('⚙️ Layout & Sticky Behavior', 'kinetichub')} initialOpen={false}>
                        <SelectControl label={labelWithHelp(__('Player Style', 'kinetichub'), __('Standard is a horizontal bar carrying the cover, title, artist and controls. Compact is a circular button showing the cover and play control only — it has no title, time display or volume slider.', 'kinetichub'))} value={playerLayout} options={[{label: __('Standard (Extended)', 'kinetichub'), value: 'extended'}, {label: __('Compact (Circle)', 'kinetichub'), value: 'compact'}]} onChange={(v) => setAttributes({ playerLayout: v })} />
                        {isCompact && <RangeControl label={labelWithHelp(__('Circle Size (px)', 'kinetichub'), __('Diameter of the circular player.', 'kinetichub'))} value={compactSize} onChange={(v) => setAttributes({ compactSize: v })} min={60} max={300} step={5} />}
                        <SelectControl label={labelWithHelp(__('Block Alignment', 'kinetichub'), __('Where the player sits inside the width it is given.', 'kinetichub'))} value={align} options={[{label: __('Left', 'kinetichub'), value: 'flex-start'}, {label: __('Center', 'kinetichub'), value: 'center'}, {label: __('Right', 'kinetichub'), value: 'flex-end'}]} onChange={(v) => setAttributes({ align: v })} />
                        
                        

                        
                        {/* Exactly the seat the sticky controls take in PRO, and
                          * the whole of what this panel gains there -- placement
                          * and shape are settings of the same capability, so one
                          * note covers the group. */}
                        <hr/>
                        <ProNote
                            text={__('Sticky playback, so the player detaches and stays on screen once it scrolls away — pinned to the top or floating in a corner, on the side and in the shape you choose, with a close button for the listener.', 'kinetichub')}
                        />
                        
                        
                        {!isCompact && <SelectControl label={labelWithHelp(__('Time Display Mode', 'kinetichub'), __('Which figure the player prints beside the controls: time played so far, time left, or the full length of the track.', 'kinetichub'))} value={timeDisplayMode} options={[{label: __('Hidden', 'kinetichub'), value: 'none'}, {label: __('Elapsed Time', 'kinetichub'), value: 'elapsed'}, {label: __('Remaining Time', 'kinetichub'), value: 'remaining'}, {label: __('Total Duration', 'kinetichub'), value: 'total'}]} onChange={(v) => setAttributes({ timeDisplayMode: v })} />}
                    </PanelBody>

                    <PanelBody title={__('🎨 Colors & Styling', 'kinetichub')} initialOpen={false}>
                        <p style={{fontSize: '11px'}}>{__('Player Background', 'kinetichub')}</p>
                        <ColorPalette value={bgColor} onChange={(v) => setAttributes({ bgColor: v })} enableAlpha={true} />
                        <p style={{fontSize: '11px', marginTop:'5px'}}>{__('Text & Icon Color', 'kinetichub')}</p>
                        <ColorPalette value={textColor} onChange={(v) => setAttributes({ textColor: v })} enableAlpha={true} />
                        <p style={{fontSize: '11px', marginTop:'5px'}}>{__('Accent Color', 'kinetichub')}</p>
                        <ColorPalette value={accentColor} onChange={(v) => setAttributes({ accentColor: v })} enableAlpha={true} />
                        <p style={{fontSize: '11px', marginTop:'5px'}}>{__('Progress Background', 'kinetichub')}</p>
                        <ColorPalette value={progressColor} onChange={(v) => setAttributes({ progressColor: v })} enableAlpha={true} />
                        <hr/>
                        {!isCompact && (
                            <>
                                <RangeControl label={labelWithHelp(__('Border Radius', 'kinetichub'), __('Rounds the corners of the player. 50 gives a fully rounded bar.', 'kinetichub'))} value={borderRadius} onChange={(v) => setAttributes({ borderRadius: v })} min={0} max={50} />
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px' }}>
                                    <RangeControl label={labelWithHelp(__('Inner V-Padding', 'kinetichub'), __('Space above and below the contents, inside the player.', 'kinetichub'))} value={paddingV} onChange={(v) => setAttributes({ paddingV: v })} min={5} max={40} />
                                    <RangeControl label={labelWithHelp(__('Inner H-Padding', 'kinetichub'), __('Space to the left and right of the contents, inside the player.', 'kinetichub'))} value={paddingH} onChange={(v) => setAttributes({ paddingH: v })} min={10} max={60} />
                                </div>
                            </>
                        )}
                    </PanelBody>

                    <PanelBody title={__('🧠 Engine & Advanced', 'kinetichub')} initialOpen={false}>
                        

                        
                        {/* The seat the two appearance controls take in PRO, at the
                          * top of this panel. The waveform bar shapes named here are
                          * chosen a few controls further down, under the toggle that
                          * switches the bars on -- one note rather than a second one
                          * hidden behind a toggle FREE may never turn on. */}
                        <ProNote
                            text={__('Motion and light on the player itself — a magnetic pull toward the cursor, three glow styles that breathe while the track plays, and square or rounded shapes for the waveform bars.', 'kinetichub')}
                        />
                        <hr/>
                        
                        
                        <ToggleControl label={labelWithHelp(__('Show Animated Waveform', 'kinetichub'), __('Four decorative bars beside the controls. They rise and fall on a fixed loop while the track is playing and rest flat when it is paused. The motion is illustrative — it does not read the audio, so it will not match what is actually being heard.', 'kinetichub'))} checked={showWaveform} onChange={(v) => setAttributes({ showWaveform: v })} />
                        {showWaveform && (
                            <>
                                
                            </>
                        )}
                        
                        <ToggleControl label={labelWithHelp(__('Enable Interactive Seekbar', 'kinetichub'), __('Lets the listener click or drag along the progress track to jump to any point. Switched off, the progress track still fills as the audio plays but cannot be moved.', 'kinetichub'))} checked={enableSeekbar} onChange={(v) => setAttributes({ enableSeekbar: v })} />
                        {enableSeekbar && (
                            <>
                                
                            </>
                        )}

                        
                        
                        {!isCompact && (
                            <>
                                <ToggleControl label={labelWithHelp(__('Show Volume Control', 'kinetichub'), __('Adds a speaker button and slider to the player. Not available on the compact circular layout.', 'kinetichub'))} checked={enableVolume} onChange={(v) => setAttributes({ enableVolume: v })} />
                                
                                <ToggleControl
                                    label={labelWithHelp(__('Show Speed Control', 'kinetichub'), __('Adds a button that cycles the playback speed: 1×, 1.25×, 1.5× and 2×, then back to 1×. The voice keeps its pitch. Not available on the compact circular layout.', 'kinetichub'))}
                                    checked={!!showSpeed}
                                    onChange={(v) => setAttributes({ showSpeed: v })}
                                />
                                
                            </>
                        )}

                        
                        {/* The second group in this panel: everything PRO adds to how
                          * the player BEHAVES, as opposed to how it looks, which the
                          * note at the top of the panel covers. Last in the panel in
                          * both editions, where these controls end in PRO. */}
                        <ProNote
                            text={__('Listening behaviour — Back 15 / Forward 30 skip buttons, resume the track where the listener left off, stop it when they switch browser tabs, offer the file as a download, and keep the progress track read-only on touch screens.', 'kinetichub')}
                        />
                        
                    </PanelBody>

                    <PanelBody title={__('📦 Shadow & Depth', 'kinetichub')} initialOpen={false}>
                        <KineticShadowControls attributes={attributes} setAttributes={setAttributes} />
                    </PanelBody>

                    <KineticEntranceControls attributes={attributes} setAttributes={setAttributes} />

                    <KineticVisibilityControls attributes={attributes} setAttributes={setAttributes} />
                </InspectorControls>

                <div {...blockProps}>
                    {/* data-compact as render.php prints it: the compact layout rules (centred play
                      * control, icon size, waveform under it) all key on this attribute. */}
                    <div className={`kh-ap-button kh-ap-editor-preview ${isCompact ? 'is-compact' : 'is-extended'} ${isPlaying ? 'is-playing' : ''} ${editorGlowClass} ${enableSeekbar ? 'has-seekbar' : ''} ${containerShadow ? `has-shadow shadow-${shadowStyle}` : ''} ${isTransparentColor(bgColor) ? 'is-transparent' : ''}`} data-compact={isCompact ? 'true' : 'false'} style={dynamicStyles}>
                        
                        {!isCompact && (
                            <div className="kh-ap-progress-container" aria-hidden="true">
                                <div className="kh-ap-progress-fill" style={{ transform: `scaleX(${progress})` }}></div>
                            </div>
                        )}
                        
                        {isCompact && enableSeekbar && (
                            <svg className="kh-ap-progress-circle-svg" aria-hidden="true" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="48" fill="none" stroke="var(--kh-ap-progress)" strokeWidth="4" opacity="0.3" />
                                <circle className="kh-ap-progress-circle-fill" cx="50" cy="50" r="48" fill="none" stroke="var(--kh-ap-accent)" strokeWidth="4" style={{ strokeDashoffset: 2 * Math.PI * 48 * (1 - progress) }} />
                            </svg>
                        )}
                        <span className="kh-ap-play-pause-trigger">
                            <button type="button" className="kh-ap-absolute-trigger" onClick={togglePreview} disabled={!audioUrl} aria-label={isPlaying ? __('Pause audio', 'kinetichub') : __('Play audio', 'kinetichub')}></button>
                            {coverUrl ? <img src={coverUrl} className="kh-ap-cover-img" alt="" /> : (
                                <span className="kh-ap-icon-main">
                                    {isPlaying ? <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg> : <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>}
                                </span>
                            )}
                        </span>
                        {!isCompact && (
                            <span className="kh-ap-text-wrapper">
                                <RichText tagName="span" className="kh-ap-title" value={text} onChange={(v) => setAttributes({ text: v })} placeholder={__('Song Title', 'kinetichub')} onClick={(e) => e.stopPropagation()} />
                                <RichText tagName="span" className="kh-ap-subtitle" value={subtitle} onChange={(v) => setAttributes({ subtitle: v })} placeholder={__('Artist Name', 'kinetichub')} onClick={(e) => e.stopPropagation()} />
                            </span>
                        )}
                        {timeDisplayMode !== 'none' && !isCompact && <span className="kh-ap-time-display">{previewTime}</span>}
                        {showWaveform && (
                            <div className={`kh-ap-visualizer is-style-${editorWaveformStyle}`} aria-hidden="true">
                                <div className="kh-ap-bar"></div><div className="kh-ap-bar"></div><div className="kh-ap-bar"></div><div className="kh-ap-bar"></div>
                            </div>
                        )}
                        {(showEditorTools || (!isCompact && (showSpeed || skipShown))) && (
                            <div className="kh-ap-tools">
                                
                                {showSpeed && (
                                    <button type="button" className="kh-ap-tool-btn kh-ap-speed-btn" onClick={cyclePreviewSpeed} aria-label={sprintf(/* translators: %s: the current playback rate, for example 1.5×. */ __('Playback speed: %s', 'kinetichub'), `${preview.rate}×`)}><span className="kh-ap-speed-value" aria-hidden="true">{`${preview.rate}×`}</span></button>
                                )}
                                {enableVolume && (
                                    <div className="kh-ap-vol-wrapper">
                                        <button className="kh-ap-tool-btn kh-ap-vol-btn" onClick={(e) => e.preventDefault()}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg></button>
                                        <input type="range" className="kh-ap-vol-slider" min="0" max="100" defaultValue="100" readOnly />
                                    </div>
                                )}
                                
                            </div>
                        )}
                    </div>
                    {/*
                      * The toast is absolutely positioned, and .kh-ap-wrapper -- the
                      * nearest positioned ancestor -- is exactly the height of the
                      * player row, so anchored there it lands on top of the volume
                      * slider and the time display.
                      *
                      * This lane is a full-width second flex line beneath the player,
                      * which is what the wrapper's flex-wrap is for. It has real flow
                      * height of its own, it leaves the player's own alignment
                      * untouched, and the toast now measures its width against the
                      * whole block rather than against a compact circular player.
                      *
                      * Editor only: the frontend markup comes from render.php, which
                      * never emits this element.
                      */}
                    {/*
                      * The transcript (1.4.0): one RichText, inline formats and line
                      * breaks, shown under the player. On the page it is a closed
                      * "Transcript" disclosure that opens on click or Enter.
                      */}
                    {(isSelected || !isEmptyText(transcript)) && (
                        <div className="kh-ap-transcript is-editing" style={{ flex: '0 0 100%' }}>
                            <span className="kh-ap-transcript__summary" aria-hidden="true">{__('Transcript', 'kinetichub')}</span>
                            <RichText
                                tagName="div"
                                className="kh-ap-transcript__body"
                                value={transcript}
                                onChange={(v) => setAttributes({ transcript: v })}
                                placeholder={__('Add a transcript (optional). It appears under the player in a “Transcript” section visitors can open.', 'kinetichub')}
                                aria-label={__('Transcript', 'kinetichub')}
                                allowedFormats={['core/bold', 'core/italic', 'core/link', 'core/code', 'core/strikethrough', 'core/subscript', 'core/superscript', 'core/text-color']}
                            />
                        </div>
                    )}
                    {isSelected && (
                        <div style={{ flex: '0 0 100%', position: 'relative', minHeight: '52px' }}>
                            <KineticEditorNotice message={__('Motion effects and sticky placement run on the live frontend.', 'kinetichub')} />
                        </div>
                    )}
                </div>
            </>
        );
    },
    save: () => null 
}));