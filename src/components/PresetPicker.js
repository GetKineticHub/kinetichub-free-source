/**
 * Kinetic Preset Picker (Global Component)
 * Version: 1.4.0
 *
 * The shared Visual Quick Presets panel: a grid of preset tiles, the derived
 * current state, the note for the chosen preset, a block's "needs"
 * instruction and its FREE-only ProNote. The data half -- bundles, matching,
 * content protection -- is PresetModel.js; a block builds its model there and
 * hands it to this component.
 *
 * It reproduces the card pickers Typography, Video Modal, Cursor Reveal and
 * Split Scroll shipped in 1.3.0 (same tile, same pressed state, same note and
 * notice language), so old and new panels look the same side by side. Those
 * four keep their own copies: they are deliberately not migrated (PLAN 1.4.0
 * section 1.1). What this version adds:
 *
 *  - A state chip beside the label: the chosen preset's name, "Custom" once
 *    any preset-controlled setting is changed by hand, or "Default" while
 *    every one of them is still at its block default (a block nobody has
 *    styled yet is not "custom"). It is the group's description, so a screen
 *    reader hears it on entering the tiles.
 *
 *  - Tiles that fit the sidebar: two columns at the default width, more as the
 *    sidebar widens or becomes the full-width mobile panel.
 *
 *  - Two kinds of tile art, both local and both from real rendering:
 *    PresetMiniRender draws the block's own markup, with its own stylesheet,
 *    scaled into the tile and held still; PresetThumbnail shows a small WebP
 *    captured from the real frontend and bundled with the block (for scenes
 *    CSS cannot draw, such as canvas or WebGL). Neither makes a network
 *    request outside the plugin.
 *
 * Undo: applying a preset is exactly one undo step (usePresetApply below).
 *
 * Edition safety lives in the calling block, as everywhere else: PRO presets
 * sit in PRO-only regions of its presets.js (so the FREE model simply has
 * fewer keys), its PRO tile art and labels sit in PRO-only regions next to
 * them, and the ProNote is created inside a FREE-only region and passed
 * in as `proNote`. This component carries no markers and reads no edition:
 * there are no locked tiles and no disabled controls, ever.
 *
 * Editor only. Inline styles, as in InspectorUX.js: block stylesheets are
 * shared with the frontend, where none of this exists. The one exception is a
 * short scoped rule that holds mini-render tiles still, which needs
 * descendant selectors an inline style cannot express.
 */

import { BaseControl, Button } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { InspectorNote, InspectorNotice, labelWithHelp } from './InspectorUX';

export { createPresetModel } from './PresetModel';

/**
 * Apply an attribute patch as exactly one undo step.
 *
 * The block editor merges consecutive attribute changes into one undo level
 * while they look like continuous typing. Marking the last change persistent
 * BEFORE the write closes whatever the author was doing (typing a heading, say),
 * so undoing the preset never also undoes their text; marking it again AFTER
 * closes the preset's own level, so a second preset, or the next keystroke,
 * starts a new one. The 1.3.0 pickers do the same.
 *
 * `__unstableMarkLastChangeAsPersistent` has been in core/block-editor since
 * WordPress 5.x. If a release ever drops it, the fallback is the editor's
 * ordinary coalescing: the preset still applies and still undoes, at worst
 * together with an adjacent change. No data can be lost either way.
 *
 * @param {Function} setAttributes The block's setAttributes.
 * @return {Function} apply(patch).
 */
export const usePresetApply = (setAttributes) => {
    const { __unstableMarkLastChangeAsPersistent: markLastChangeAsPersistent } = useDispatch('core/block-editor');

    return useCallback(
        (patch) => {
            const markPersistent = () => {
                if (typeof markLastChangeAsPersistent === 'function') {
                    markLastChangeAsPersistent();
                }
            };

            markPersistent();
            setAttributes(patch);
            markPersistent();
        },
        [markLastChangeAsPersistent, setAttributes]
    );
};

// The tile width the sidebar gives at its default size, used until a mini-render has measured its own.
const DEFAULT_TILE_WIDTH = 117;

// Anything a reader could tab to or operate. Tile art is a picture of the block, never a working copy.
const INTERACTIVE = 'a[href], button, input, select, textarea, iframe, video[controls], audio[controls], [tabindex], [contenteditable]';

/*
 * Mini-render tiles show the block as it rests. Animations are paused far past
 * their end, so a finite entrance shows its final frame and a loop its first;
 * transitions are off. Scoped to the stage, so nothing else in the sidebar is
 * affected.
 *
 * The stage also ignores the pointer, so a click anywhere on a tile reaches
 * the tile's button. That rule lives here and not in the stage's inline style
 * on purpose: the FREE build's compliance scan (scripts/build-free.js,
 * FORBIDDEN_PATTERNS) rejects an inline `pointerEvents` "none" anywhere in a
 * bundle, because that is how a disabled PRO panel would be written, and this
 * component ships inside FREE editor bundles. Tile art is a picture, not a
 * gated control; the stage is `inert` as well.
 */
const MINI_RENDER_CSS =
    '.kh-preset-mini__stage{pointer-events:none}' +
    '.kh-preset-mini__stage,.kh-preset-mini__stage *,.kh-preset-mini__stage *::before,.kh-preset-mini__stage *::after{' +
    'animation-delay:-60s!important;animation-play-state:paused!important;transition:none!important;caret-color:transparent!important}';

/**
 * Live mini-render tile art: the block's own markup, with its own stylesheet,
 * drawn at a design size and scaled into the tile.
 *
 * The block passes markup that uses its real frontend classes (and its CSS
 * custom properties as inline style), with neutral local stand-in content:
 * SVG shapes for logos, gradient panes for photographs, short neutral words.
 * The block's frontend stylesheet is already loaded in the editor document,
 * so the tile is styled by the same rules as the page.
 *
 * Rules for the markup a block passes:
 *  - spans and plain elements only: no links, buttons, inputs, iframes or
 *    focusable elements (the stage is also made inert, and a console warning
 *    names any that slip in);
 *  - the settled state: add whatever "is visible / is ready" class the view
 *    script would add, because no view script runs here;
 *  - no viewport units: in the sidebar they measure the editor window, not
 *    the tile. Override them inline.
 *
 * @param {Object} props
 * @param {number} props.width      Design width in CSS px (the stage is laid out at this size).
 * @param {number} props.height     Design height in CSS px; the tile keeps this ratio.
 * @param {string} props.className  Classes for the stage (e.g. the block's root classes).
 * @param {Object} props.style      Inline style for the stage (e.g. the block's custom properties).
 * @param {string} props.background Tile background behind the stage.
 * @param {*}      props.children   The markup.
 */
export const PresetMiniRender = ({ width = 480, height = 270, className = '', style = {}, background = '#f4f4f5', children }) => {
    const frameRef = useRef(null);
    const stageRef = useRef(null);
    const [scale, setScale] = useState(DEFAULT_TILE_WIDTH / width);

    useEffect(() => {
        const frame = frameRef.current;
        const stage = stageRef.current;

        if (!frame || !stage) {
            return undefined;
        }

        // Set by hand: React 18 and 19 disagree on how a boolean `inert` prop is written.
        stage.setAttribute('inert', '');

        if (stage.querySelector(INTERACTIVE)) {
            // eslint-disable-next-line no-console
            console.warn('KineticHub PresetMiniRender: tile art must not contain links, buttons, form fields or other focusable elements.');
        }

        const measure = () => {
            const tileWidth = frame.clientWidth;

            if (tileWidth > 0) {
                setScale(tileWidth / width);
            }
        };

        measure();

        if (typeof window === 'undefined' || typeof window.ResizeObserver !== 'function') {
            return undefined;
        }

        const observer = new window.ResizeObserver(measure);

        observer.observe(frame);

        return () => observer.disconnect();
    }, [width]);

    return (
        <span
            ref={frameRef}
            className="kh-preset-mini"
            aria-hidden="true"
            style={{
                position: 'relative',
                display: 'block',
                width: '100%',
                aspectRatio: `${width} / ${height}`,
                overflow: 'hidden',
                borderRadius: '3px',
                background,
                contain: 'layout paint',
            }}
        >
            <span
                ref={stageRef}
                className={`kh-preset-mini__stage ${className}`.trim()}
                style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    display: 'block',
                    width: `${width}px`,
                    height: `${height}px`,
                    transform: `scale(${scale})`,
                    transformOrigin: '0 0',
                    ...style,
                }}
            >
                {children}
            </span>
        </span>
    );
};

/**
 * Captured-thumbnail tile art: a small WebP rendered from the real frontend
 * by the QA thumbnail pipeline and bundled with the block.
 *
 * The block imports the file (`import thumb from './preset-thumbs/x.webp'`);
 * the build copies it next to the block's script and the import becomes its
 * URL, so the image is served from the plugin and nothing is fetched from
 * anywhere else. Thumbnails of PRO presets are imported inside PRO-only regions,
 * so the FREE build never contains them. Budget: at most 12 KB each and
 * 150 KB in all (npm run check:block-assets).
 *
 * Loaded eagerly, not lazily: the files are a few KB and are requested only
 * when the block's Inspector renders, and a lazy tile below the sidebar's
 * visible area would stay blank until scrolled to, then pop in.
 *
 * While the image loads, and if it ever fails, the tile shows a flat
 * background of the same shape, never a broken-image icon.
 *
 * @param {Object} props
 * @param {string} props.src        Imported image URL.
 * @param {number} props.width      Aspect width (pixels of the file are fine).
 * @param {number} props.height     Aspect height.
 * @param {string} props.background Placeholder colour, ideally the scene's dominant one.
 */
export const PresetThumbnail = ({ src, width = 16, height = 9, background = '#e5e7eb' }) => {
    const [failed, setFailed] = useState(false);

    return (
        <span
            className="kh-preset-thumb"
            aria-hidden="true"
            style={{
                position: 'relative',
                display: 'block',
                width: '100%',
                aspectRatio: `${width} / ${height}`,
                overflow: 'hidden',
                borderRadius: '3px',
                background,
            }}
        >
            {src && !failed && (
                <img
                    src={src}
                    alt=""
                    width={width}
                    height={height}
                    decoding="async"
                    draggable={false}
                    onError={() => setFailed(true)}
                    style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', objectFit: 'cover' }}
                />
            )}
        </span>
    );
};

/**
 * The Quick Presets panel content.
 *
 * @param {Object}   props
 * @param {Object}   props.model         The block's model (createPresetModel).
 * @param {Object}   props.attributes    The block's attributes.
 * @param {Function} props.setAttributes The block's setAttributes.
 * @param {Object}   props.labels        key -> translated tile label.
 * @param {Object}   props.notes         key -> translated note shown while that preset is chosen.
 * @param {string}   props.help          What a preset sets and what it never touches (the "?" text).
 * @param {string}   props.label         Visible label; "Preset" by default.
 * @param {Function} props.renderArt     ({ key, bundle, attributes }) -> tile art; `attributes` is
 *                                       the block as it would be after applying the preset.
 * @param {Function} props.renderBadge   key -> small inline mark after a tile label (optional).
 * @param {*}        props.instruction   What the chosen preset still needs from the author, or empty.
 * @param {*}        props.proNote       The block's ProNote, created inside a FREE-only region.
 * @param {number}   props.minTileWidth  Narrowest tile before the grid drops a column.
 * @param {Function} props.onApply       Called with the key after a preset is applied (optional).
 */
export const PresetPicker = ({
    model,
    attributes,
    setAttributes,
    labels = {},
    notes = {},
    help = '',
    label,
    renderArt,
    renderBadge,
    instruction,
    proNote,
    minTileWidth = 112,
    onApply,
}) => {
    const apply = usePresetApply(setAttributes);
    const stateId = useInstanceId(PresetPicker, 'kh-preset-picker-state');
    const current = model.match(attributes);
    const visibleLabel = label || __('Preset', 'kinetichub');

    let state = 'custom';
    let stateText = __('Custom', 'kinetichub');

    if (current) {
        state = 'preset';
        stateText = labels[current] || current;
    } else if (model.matchesBase(attributes)) {
        state = 'default';
        stateText = __('Default', 'kinetichub');
    }

    const choose = (key) => {
        apply(model.bundle(key, attributes));

        if (typeof onApply === 'function') {
            onApply(key);
        }
    };

    return (
        <div className="kh-preset-picker" data-kh-preset-state={state}>
            <style>{MINI_RENDER_CSS}</style>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <BaseControl.VisualLabel>
                    {help ? labelWithHelp(visibleLabel, help) : visibleLabel}
                </BaseControl.VisualLabel>

                {/*
                 * Neutral on purpose: the chip reports, it is not a control, so it
                 * never borrows the admin accent a pressed tile already uses.
                 * #1e1e1e on #f0f0f0 is 15.3:1.
                 */}
                <span
                    id={stateId}
                    className="kh-preset-picker__state"
                    style={{
                        flex: '0 1 auto',
                        minWidth: 0,
                        maxWidth: '60%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        padding: '0 8px',
                        borderRadius: '9px',
                        background: '#f0f0f0',
                        color: '#1e1e1e',
                        fontSize: '11px',
                        lineHeight: '18px',
                        fontWeight: 500,
                    }}
                >
                    {stateText}
                </span>
            </div>

            <div
                role="group"
                aria-label={__('Quick presets', 'kinetichub')}
                aria-describedby={stateId}
                className="kh-preset-picker__grid"
                style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(auto-fill, minmax(min(${minTileWidth}px, 100%), 1fr))`,
                    gap: '6px',
                    margin: '8px 0 12px',
                }}
            >
                {model.keys.map((key) => {
                    const bundle = model.bundle(key, attributes);
                    const art = typeof renderArt === 'function' ? renderArt({ key, bundle, attributes: { ...attributes, ...bundle } }) : null;

                    return (
                        <Button
                            key={key}
                            className="kh-preset-picker__tile"
                            data-kh-preset={key}
                            isPressed={current === key}
                            onClick={() => choose(key)}
                            style={{
                                height: 'auto',
                                minHeight: '44px',
                                padding: art ? '5px' : '6px 8px',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'stretch',
                                justifyContent: art ? 'flex-start' : 'center',
                                gap: '5px',
                                // `start`, not `left`: the label follows the reading direction in RTL.
                                textAlign: 'start',
                                whiteSpace: 'normal',
                                border: '1px solid #ddd',
                                borderRadius: '4px',
                            }}
                        >
                            {art && (
                                <span aria-hidden="true" style={{ display: 'block', position: 'relative' }}>
                                    {art}
                                </span>
                            )}
                            <span style={{ display: 'block', fontSize: '12px', lineHeight: 1.3, overflowWrap: 'anywhere' }}>
                                {labels[key] || key}
                                {typeof renderBadge === 'function' && renderBadge(key)}
                            </span>
                        </Button>
                    );
                })}
            </div>

            {current && notes[current] && <InspectorNote text={notes[current]} />}

            {instruction && (
                <InspectorNotice status="info">
                    {instruction}
                </InspectorNotice>
            )}

            {proNote || null}
        </div>
    );
};

export default PresetPicker;
