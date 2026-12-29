/**
 * Kinetic Image Hotspot - Editor Script
 *
 * The canvas draws the frontend DOM (render.php) from the same model
 * (hotspot-model.js), so what the author arranges is what visitors get. The
 * block owns its content (no InnerBlocks); every field is plain text edited
 * with core controls in the Inspector.
 *
 * Authoring on the canvas:
 *
 * - Add hotspot (toolbar or Inspector) arms a one-shot placement: the next
 *   click on the image creates a hotspot there, selects it and focuses its
 *   Title field. Escape, a click on an existing marker, or deselecting the
 *   block disarms it, so a click can never create a hotspot by accident.
 * - Markers drag with pointer capture: no window or document listener, and
 *   the moving marker is updated through its own custom properties, so the
 *   block does not re-render per pointer move. Coordinates are committed to
 *   the block once, on release, as one undo step. A press that moves less
 *   than 4px is a click (select), never a drag.
 * - A focused marker moves with the arrow keys (Shift for larger steps) and
 *   is removed with Delete or Backspace, so keyboard-only authors can do
 *   everything the pointer can.
 *
 * Undo: every structural change (add, move, drag, duplicate, delete,
 * reorder, marker settings) is its own undo step. Typing in a text field
 * follows Gutenberg's normal merging.
 *
 * Smart Addons preview on the canvas from the same classes the published
 * page gets: the effects of an open callout show on the selected hotspot's
 * preview, and Discovery Pulse replays on demand. Turning one on may select
 * a hotspot to show it; it never writes anything but its own setting.
 *
 * The selected hotspot's preview is the real callout: its Callout style
 * overrides, and (PRO) its badge, image, button and layout, drawn with the
 * markup render.php prints. A part that is not shown on the page yet (a
 * button without a link) shows faded, as an untitled hotspot does.
 *
 * The selected hotspot's panel ends with "Hotspot link" (hotspot-link.js):
 * Copy hotspot link puts the published address of that hotspot on the
 * clipboard, once it is sure the page would open exactly that hotspot.
 *
 * Mobile Card Rail (Presentation panel): while the block is under 540px on
 * the canvas (the Mobile preview, a narrow column) it shows the row of
 * cards the page shows, with the selected hotspot's card selected and
 * brought into view. A click on a card, Previous / Next, or swiping the row
 * selects that hotspot; the row is a preview, hidden from assistive
 * technology like the callout, and the Inspector stays the editing surface.
 *
 * Linked Legend (Presentation panel): the canvas shows the list render.php
 * prints under the image -- at every width, or with Show on narrow screens
 * off only while the block is 540px or wider -- with the selected hotspot's
 * entry marked. A click on an entry selects that hotspot. Like the rail it is a
 * preview, hidden from assistive technology; the Hotspots panel's list is
 * the keyboard way to the same choice.
 *
 * Guided Tour (Presentation panel): the canvas shows the bar render.php
 * prints under the image -- Start tour while no shown hotspot is selected,
 * otherwise the selected hotspot's step ("Step 2 of 6") with Previous / Next
 * and End tour, or Finish on the last step. Its buttons select hotspots, so
 * the author can walk the tour; like the legend it is a preview, hidden from
 * assistive technology. The steps are the Hotspots list's order; there is
 * nothing else to set.
 *
 * Annotated Mode (Presentation panel, PRO): the canvas shows the labels and
 * leader lines render.php prints, laid out by the page's own code
 * (annotate.js) after every render, with the selected hotspot's label
 * marked; a click on a label selects that hotspot. The panel says when the
 * canvas is too narrow for the labels or they do not fit beside the image,
 * which is when visitors see the numbered markers instead. The marker style
 * controls and Focus Camera wait while it is on; their settings are kept.
 *
 * Image stage (Image panel): Image fit, Aspect ratio, Aspect ratio on narrow
 * screens and, for Cover, Focal point. The canvas draws the stage with the
 * page's classes and custom properties (resolveStage()), so the crop and
 * every marker on it are what the page shows; the focal point is previewed
 * while it is dragged. Placing, dragging and nudging keep a marker inside
 * the part of the image the shape on screen shows, so it never disappears
 * under the pointer. A hotspot a shape crops away has no marker there;
 * selected, its callout previews under the image, as the page docks it,
 * and the Image panel says which hotspots are hidden and how visitors can
 * still open them.
 *
 * Icon markers (Markers panel): Icon is one more marker style; the block's
 * icon is picked from the whitelist in icons.js (a pressed button per icon),
 * and a hotspot drawn as an Icon can pick its own in its panel.
 *
 * Marker labels (the hotspot's panel): Marker label and, once there is one,
 * Label subtitle. The canvas draws them inside the markers as the page does
 * (resolveMarker()), so a click on a label selects its hotspot like a click
 * on the marker; Label style in the Markers panel is block-wide.
 *
 * Block versus hotspot settings: under each block-wide marker control the
 * Markers panel counts the hotspots with their own value ("N hotspots use
 * custom settings and won't be affected."); in a hotspot's panel each own
 * value is marked Custom, with "Use Block Default (X)" beside it, which
 * removes just that value. There is no reset for every hotspot at once.
 */

import './style.scss';
import { registerBlockType } from '@wordpress/blocks';
import {
    useBlockProps,
    InspectorControls,
    BlockControls,
    MediaPlaceholder,
    MediaReplaceFlow,
    MediaUpload,
    MediaUploadCheck,
    PanelColorSettings,
    store as blockEditorStore,
} from '@wordpress/block-editor';
import {
    PanelBody,
    Button,
    ToolbarButton,
    TextControl,
    TextareaControl,
    ToggleControl,
    SelectControl,
    RangeControl,
    ColorPalette,
    FocalPointPicker,
    Flex,
} from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { chevronDown, chevronUp, copy, mapMarker, plus, trash } from '@wordpress/icons';

import {
    InspectorHelp,
    InspectorNote,
    InspectorNotice,
    labelWithHelp,
    
    ProNote,
    
} from '../../components/InspectorUX';
import {
    PRESETS,
    PRESET_DEFAULTS,
    MARKER_TYPES,
    MARKER_SIZES,
    ICON_NAMES,
    LABEL_STYLES,
    ACTIVE_STYLES,
    CALLOUT_WIDTHS,
    DISCOVERY_INTENSITIES,
    CALLOUT_RADIUS_MAX,
    PRESET_CALLOUT,
    
    IMAGE_FITS,
    STAGE_RATIOS,
    DEFAULT_STAGE_RATIO,
    NARROW_ORIGINAL,
    clampPercent,
    contrastColor,
    contrastRatio,
    collectIds,
    createId,
    cropState,
    ensureIds,
    formatIndex,
    getNumbers,
    isRenderable,
    legendLabel,
    normalizeHotspots,
    normalizeImage,
    patchItem,
    resolveCallout,
    resolveDesign,
    resolveLabels,
    resolveMarker,
    resolveStage,
    toParagraphs,
} from './hotspot-model';
import { MARKER_ICONS } from './icons';
import { frameToImage, imageToFrame, visibleBounds } from './geometry';
import HotspotLink from './hotspot-link';
import { RAIL_SETTLE, nearestCard, scrollToCard } from './rail';
import {
    COMPACT_BELOW,
    placeCallout,
    applyPlacement,
    clearPlacement,
    
} from './placement';

import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';

const PRESET_LABELS = {
    'clean-editorial': __('Clean Editorial', 'kinetichub'),
    'dark-glass': __('Dark Glass', 'kinetichub'),
    'product-features': __('Product Features', 'kinetichub'),
    technical: __('Technical Callouts', 'kinetichub'),
    
};

const PRESET_NOTES = {
    'clean-editorial': __('A white card with quiet typography and a soft shadow; light markers with an ink centre.', 'kinetichub'),
    'dark-glass': __('A dark, translucent card over the photograph; glass markers that turn solid and glow when opened.', 'kinetichub'),
    'product-features': __('A rounded white card with a numbered accent tag; numbered teal markers that grow when opened.', 'kinetichub'),
    technical: __('A crisp bordered card with a monospaced heading and index; square orange plus markers.', 'kinetichub'),
    
};

const INTENSITY_LABELS = {
    subtle: __('Subtle', 'kinetichub'),
    standard: __('Standard', 'kinetichub'),
};

// Image stage (Image panel). Shape names follow the core Image block's aspect ratio list.
const FIT_LABELS = {
    natural: __('Natural (whole image)', 'kinetichub'),
    cover: __('Cover (fill and crop)', 'kinetichub'),
    contain: __('Contain (fit inside)', 'kinetichub'),
};

const FIT_HELP = {
    natural: __('The whole image at its own shape; the block is as tall as the image. Choose Cover or Contain to give it a fixed shape.', 'kinetichub'),
    cover: __('The image fills the shape below and the parts that do not fit are cropped. Hotspots stay on their spot in the photo; one in a cropped-away part has its marker hidden.', 'kinetichub'),
    contain: __('The whole image fits inside the shape below, with empty space where the shapes differ. Every hotspot stays visible.', 'kinetichub'),
};

const RATIO_LABELS = {
    '21:9': __('Cinematic - 21:9', 'kinetichub'),
    '16:9': __('Wide - 16:9', 'kinetichub'),
    '3:2': __('Classic - 3:2', 'kinetichub'),
    '4:3': __('Standard - 4:3', 'kinetichub'),
    '1:1': __('Square - 1:1', 'kinetichub'),
    '4:5': __('Portrait - 4:5', 'kinetichub'),
    '3:4': __('Standard portrait - 3:4', 'kinetichub'),
    '2:3': __('Classic portrait - 2:3', 'kinetichub'),
};



// Presets that draw the callout link from their text colour, so a Text override carries it (style.scss).
const TEXT_DRAWN_LINK = ['clean-editorial', 'dark-glass'];

// Below this, small text is hard to read (WCAG AA).
const MIN_CONTRAST = 4.5;

/*
 * Discovery Pulse timing, for the editor's replay. Mirrors DISCOVERY_* in
 * view.js and the stagger in style.scss.
 */
const DISCOVERY_STEP = 140;
const DISCOVERY_MAX_STEPS = 11;
const DISCOVERY_RUN = { subtle: 800, standard: 1000 };

// A thin rule between the addons in the Smart Addons panel.
const ADDON_DIVIDER = { margin: '20px 0 16px', borderTop: '1px solid #e0e0e0' };

/**
 * An addon's own settings, shown only while it is on, set in under its
 * toggle so they read as belonging to it.
 *
 * @param {Object} props
 * @param {*}      props.children Controls.
 */
const AddonSettings = ({ children }) => (
    <div style={{ marginTop: '16px', paddingInlineStart: '12px', borderInlineStart: '2px solid #e0e0e0' }}>
        {children}
    </div>
);

const MARKER_LABELS = {
    dot: __('Dot', 'kinetichub'),
    pulse: __('Pulse', 'kinetichub'),
    number: __('Number', 'kinetichub'),
    plus: __('Plus', 'kinetichub'),
    info: __('Info', 'kinetichub'),
    icon: __('Icon', 'kinetichub'),
};

// The Icon marker's glyphs (icons.js), named for what they are used for.
const ICON_LABELS = {
    pin: __('Location pin', 'kinetichub'),
    home: __('Home', 'kinetichub'),
    tag: __('Price tag', 'kinetichub'),
    star: __('Star', 'kinetichub'),
    heart: __('Heart', 'kinetichub'),
    camera: __('Camera', 'kinetichub'),
    food: __('Food and drink', 'kinetichub'),
    bed: __('Bed', 'kinetichub'),
    car: __('Car', 'kinetichub'),
    leaf: __('Leaf', 'kinetichub'),
    bolt: __('Lightning bolt', 'kinetichub'),
    gear: __('Gear', 'kinetichub'),
};

const LABEL_STYLE_LABELS = {
    floating: __('Floating', 'kinetichub'),
    minimal: __('Minimal', 'kinetichub'),
    outline: __('Outline', 'kinetichub'),
};

const SIZE_LABELS = {
    small: __('Small', 'kinetichub'),
    medium: __('Medium', 'kinetichub'),
    large: __('Large', 'kinetichub'),
};

const ACTIVE_LABELS = {
    halo: __('Halo', 'kinetichub'),
    grow: __('Grow', 'kinetichub'),
    invert: __('Invert', 'kinetichub'),
};

const WIDTH_LABELS = {
    narrow: __('Narrow', 'kinetichub'),
    standard: __('Standard', 'kinetichub'),
    wide: __('Wide', 'kinetichub'),
};

// Marker colours that hold up on photographs; any other colour is one click away in the picker.
const MARKER_COLORS = [
    { name: __('Ink', 'kinetichub'), color: '#111827' },
    { name: __('White', 'kinetichub'), color: '#ffffff' },
    { name: __('Teal', 'kinetichub'), color: '#0f766e' },
    { name: __('Indigo', 'kinetichub'), color: '#4f46e5' },
    { name: __('Orange', 'kinetichub'), color: '#c2410c' },
    { name: __('Rose', 'kinetichub'), color: '#e11d48' },
    { name: __('Amber', 'kinetichub'), color: '#f59e0b' },
];

// Smallest pointer travel, in px, that turns a press on a marker into a drag.
const DRAG_THRESHOLD = 4;

// Arrow-key steps, in percent of the image.
const NUDGE = 0.5;
const NUDGE_LARGE = 5;

const optionsFrom = (values, labels) => values.map((value) => ({ value, label: labels[value] }));

/**
 * The glyph inside a marker face. Mirrors kinetichub_hs_marker_glyph().
 *
 * @param {Object} props
 * @param {string} props.type   Marker type.
 * @param {number} props.number The hotspot's number, when it has one.
 * @param {string} props.icon   An Icon marker's glyph (icons.js).
 */
const MarkerGlyph = ({ type, number, icon }) => {
    if (type === 'icon') {
        return <IconSvg name={icon} className="kh-hs-glyph kh-hs-icon" />;
    }

    if (type === 'number') {
        return number ? <span className="kh-hs-marker-number">{number}</span> : null;
    }

    if (type === 'plus') {
        return (
            <svg className="kh-hs-glyph" viewBox="0 0 16 16" focusable="false">
                <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
        );
    }

    if (type === 'info') {
        return (
            <svg className="kh-hs-glyph" viewBox="0 0 16 16" focusable="false">
                <circle cx="8" cy="3.9" r="1.45" fill="currentColor" />
                <path d="M8 7.2v5.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
        );
    }

    return null;
};

/**
 * One whitelisted icon (icons.js) as the page prints it: an unknown name
 * draws the default, as kinetichub_hs_marker_glyph() does.
 *
 * @param {Object} props
 * @param {string} props.name      Icon name.
 * @param {string} props.className Class.
 * @param {number} props.size      Size in px, for the Inspector's swatches.
 */
const IconSvg = ({ name, className, size }) => (
    <svg className={className} viewBox="0 0 24 24" focusable="false" width={size} height={size} aria-hidden={size ? 'true' : undefined}>
        <path fill="currentColor" fillRule="evenodd" d={MARKER_ICONS[name] || MARKER_ICONS[ICON_NAMES[0]]} />
    </svg>
);

// The label style every control label uses, for the ones drawn by hand.
const CONTROL_LABEL_STYLE = { margin: '0 0 8px', fontSize: '11px', fontWeight: 500, textTransform: 'uppercase', display: 'flex', alignItems: 'center', flexWrap: 'wrap' };

/**
 * Marks a hotspot's own setting in its panel: the block's setting does not
 * reach it until it is reset ("Use Block Default").
 */
const CustomBadge = () => (
    <span
        style={{
            marginInlineStart: '6px',
            padding: '1px 5px',
            borderRadius: '2px',
            background: 'var(--wp-admin-theme-color, #3858e9)',
            color: '#fff',
            fontSize: '10px',
            fontWeight: 600,
            lineHeight: 1.4,
            letterSpacing: '0.02em',
            textTransform: 'uppercase',
        }}
    >
        {__('Custom', 'kinetichub')}
    </span>
);

/**
 * A control's label with the Custom badge while the hotspot has its own value.
 *
 * @param {string}  label    Label.
 * @param {boolean} isCustom Whether the hotspot sets its own value.
 * @return {*} Label.
 */
const customLabel = (label, isCustom) => (isCustom ? <>{label}<CustomBadge /></> : label);

/**
 * The explicit way back from a hotspot's own setting to the block's: it
 * removes the hotspot's value, so the block's setting reaches it again.
 *
 * @param {Object}   props
 * @param {string}   props.value    What the block uses, by name.
 * @param {Function} props.onClick  Reset.
 * @param {boolean}  props.disabled Disabled.
 */
const UseBlockDefault = ({ value, onClick, disabled }) => (
    <Button variant="link" onClick={onClick} disabled={disabled} style={{ marginTop: '8px', fontSize: '12px' }}>
        {sprintf(
            /* translators: %s: the block's own setting, such as Dot or Medium. */
            __('Use Block Default (%s)', 'kinetichub'),
            value
        )}
    </Button>
);

/**
 * Under a block-wide marker control: how many hotspots set their own value
 * for it, so a change here will not reach them. Nothing while none does.
 *
 * @param {Object} props
 * @param {number} props.count Hotspots with their own value.
 */
const OverrideNote = ({ count }) => (count > 0 ? (
    <p style={{ margin: '8px 0 0', fontSize: '12px', fontStyle: 'italic', color: '#64748b', lineHeight: 1.5 }}>
        {sprintf(
            /* translators: %d: number of hotspots with their own value for this setting. */
            _n('%d hotspot uses custom settings and won\'t be affected.', '%d hotspots use custom settings and won\'t be affected.', count, 'kinetichub'),
            count
        )}
    </p>
) : null);

/**
 * The Icon marker's glyph choice: one pressed button per whitelisted icon,
 * each named by its label (also its tooltip).
 *
 * @param {Object}   props
 * @param {*}        props.label    Group label.
 * @param {string}   props.name     The label as text, for the help's name.
 * @param {string}   props.help     Help text, in a "?" beside the label.
 * @param {string}   props.value    The chosen icon, or '' for none.
 * @param {Function} props.onChange Called with an icon name.
 * @param {boolean}  props.disabled Disabled.
 */
const IconPicker = ({ label, name, help, value, onChange, disabled }) => {
    const id = useInstanceId(IconPicker, 'kh-hs-icon-picker');

    return (
        <div>
            <p id={id} style={CONTROL_LABEL_STYLE}>
                {label}
                {help && <InspectorHelp label={name} text={help} />}
            </p>
            <div role="group" aria-labelledby={id} style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '4px' }}>
                {ICON_NAMES.map((icon) => (
                    <Button
                        key={icon}
                        label={ICON_LABELS[icon]}
                        showTooltip
                        isPressed={value === icon}
                        disabled={disabled}
                        onClick={() => onChange(icon)}
                        style={{ justifyContent: 'center', minWidth: 0, height: '36px', padding: 0 }}
                    >
                        <IconSvg name={icon} size={20} />
                    </Button>
                ))}
            </div>
        </div>
    );
};

/**
 * A label for a colour control, with its help, styled like the other
 * control labels (a ColorPalette has no label of its own).
 *
 * @param {Object}  props
 * @param {string}  props.label    Label.
 * @param {string}  props.help     Help text.
 * @param {boolean} props.isCustom Shows the Custom tag: a hotspot's own colour.
 */
const ColorLabel = ({ label, help, isCustom = false }) => (
    <p style={{ margin: '0 0 8px', fontSize: '11px', fontWeight: 500, textTransform: 'uppercase', display: 'flex', alignItems: 'center' }}>
        {label}
        <InspectorHelp label={label} text={help} />
        {isCustom && <CustomBadge />}
    </p>
);

// The arrow a text link and a button end with. Mirrors the SVG in render.php.
const LinkArrow = () => (
    <svg className="kh-hs-link-arrow" viewBox="0 0 16 16" focusable="false">
        <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

// The rail's Previous / Next chevrons. Mirrors kinetichub_hs_rail() in render.php.
const RAIL_CHEVRONS = { prev: 'M10 3.5 5.5 8l4.5 4.5', next: 'M6 3.5l4.5 4.5L6 12.5' };

const RailChevron = ({ path }) => (
    <svg viewBox="0 0 16 16" focusable="false">
        <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

// The Guided Tour's play badge and Finish check. Mirrors kinetichub_hs_tour() in render.php.
const TourPlay = () => (
    <svg viewBox="0 0 16 16" focusable="false">
        <path d="M5.5 3.8v8.4L12 8z" fill="currentColor" />
    </svg>
);

const TourCheck = () => (
    <svg viewBox="0 0 16 16" focusable="false">
        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

/**
 * The selected hotspot's callout, drawn as render.php draws it. A preview:
 * it ignores the pointer (so it never blocks a marker behind it) and is
 * hidden from assistive technology -- the Inspector is the editing surface.
 *
 * Rich content (PRO) sits where render.php prints it: the image before the
 * body (Media top, Media side), first in it (Classic) or after the text
 * (Editorial); the badge in an eyebrow row with the index; the button in an
 * actions row ahead of any text link.
 *
 * As a Mobile Card Rail card (`card`) it is the same content without the
 * close button or a position of its own, in the row render.php prints, and
 * a click on it selects its hotspot; the row around it is what is hidden
 * from assistive technology.
 *
 * @param {Object}   props
 * @param {Object}   props.hotspot    Normalized hotspot.
 * @param {Object}   props.design     resolveDesign() result.
 * @param {number}   props.position   Its 1-based position in the list.
 * @param {number}   props.number     Its published number, if it is shown.
 * @param {Object}   props.calloutRef Ref for placement (or, for a card, for the rail).
 * @param {boolean}  props.card       Drawn as a rail card.
 * @param {boolean}  props.isCurrent  The selected card.
 * @param {Function} props.onSelect   A card's click.
 */
const CalloutPreview = ({ hotspot, design, position, number, calloutRef, card = false, isCurrent = false, onSelect }) => {
    const paragraphs = toParagraphs(hotspot.description);
    const title = hotspot.title.trim();
    const callout = resolveCallout(hotspot, design);
    const index = <span className="kh-hs-callout-index">{formatIndex(number || position)}</span>;

    const link = hotspot.url ? (
        <span className="kh-hs-callout-link">
            {hotspot.linkText.trim() || __('Learn more', 'kinetichub')}
            <LinkArrow />
        </span>
    ) : null;

    // The image's three possible places: before the body, first in it, after the text.
    let mediaBefore = null;
    let mediaFirst = null;
    let mediaAfter = null;
    let eyebrow = index;
    let actions = link;

    

    // A card lends its marker's own colour to its selected edge, as render.php does.
    let cardStyle;

    if (card && hotspot.color) {
        cardStyle = { '--kh-hs-cap': hotspot.color };
    }

    return (
        // A card is also a way to pick its hotspot with the pointer; the Inspector list is the keyboard way.
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
        <div
            ref={calloutRef}
            className={card ? `${callout.className} kh-hs-card${isCurrent ? ' is-current' : ''}` : callout.className}
            style={card ? cardStyle : { '--kh-hs-x': `${hotspot.x}%`, '--kh-hs-y': `${hotspot.y}%` }}
            aria-hidden={card ? undefined : 'true'}
            onClick={card ? onSelect : undefined}
        >
            {mediaBefore}
            <div className="kh-hs-callout-body">
                {mediaFirst}
                {eyebrow}
                <p className={`kh-hs-callout-title${title ? '' : ' is-placeholder'}`}>
                    {title || __('Untitled hotspot', 'kinetichub')}
                </p>
                {paragraphs.length > 0 ? (
                    <div className="kh-hs-callout-text">
                        {paragraphs.map((lines, paragraphIndex) => (
                            <p key={paragraphIndex}>
                                {lines.map((line, lineIndex) => (
                                    <Fragment key={lineIndex}>
                                        {lineIndex > 0 && <br />}
                                        {line}
                                    </Fragment>
                                ))}
                            </p>
                        ))}
                    </div>
                ) : (
                    <div className="kh-hs-callout-text is-placeholder">
                        <p>{__('Add a description in the block settings.', 'kinetichub')}</p>
                    </div>
                )}
                {mediaAfter}
                {actions}
            </div>
            {!card && (
                <span className="kh-hs-callout-close">
                    <svg viewBox="0 0 16 16" focusable="false">
                        <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                </span>
            )}
        </div>
    );
};

const Edit = ({ attributes, setAttributes, isSelected, clientId }) => {
    const image = normalizeImage(attributes.image);
    const rawList = useMemo(() => (Array.isArray(attributes.hotspots) ? attributes.hotspots : []), [attributes.hotspots]);
    const hotspots = useMemo(() => normalizeHotspots(rawList), [rawList]);
    const numbers = useMemo(() => getNumbers(hotspots), [hotspots]);
    const design = resolveDesign(attributes);

    const [selectedKey, setSelectedKey] = useState(null);
    const [isAdding, setIsAdding] = useState(false);
    const [draggingKey, setDraggingKey] = useState(null);
    const [blockWidth, setBlockWidth] = useState(0);
    // Bumped when the image loads, so an open preview is placed against its real height.
    const [, setImageTick] = useState(0);
    const [focusTitleKey, setFocusTitleKey] = useState(null);
    const [focusMarkerKey, setFocusMarkerKey] = useState(null);
    // Discovery Pulse replaying on the canvas.
    const [discovering, setDiscovering] = useState(false);
    // The focal point while its picker is being dragged: the canvas follows it before it is stored.
    const [focalDraft, setFocalDraft] = useState(null);

    const rootRef = useRef(null);
    const stageRef = useRef(null);
    const mediaRef = useRef(null);
    const calloutRef = useRef(null);
    const titleFieldRef = useRef(null);
    const markerRefs = useRef(new Map());
    const dragRef = useRef(null);
    const discoveryTimer = useRef(0);

    

    // Mobile Card Rail preview: the row, its cards by hotspot key, and the wait for it to come to rest.
    const railTrackRef = useRef(null);
    const cardRefs = useRef(new Map());
    const railTimer = useRef(0);

    const instanceId = useInstanceId(Edit);
    const instructionsId = `kh-hs-instructions-${instanceId}`;
    const isCompact = blockWidth > 0 && blockWidth < COMPACT_BELOW;

    const selectedIndex = hotspots.findIndex((hotspot) => hotspot.key === selectedKey);
    const selected = selectedIndex >= 0 ? hotspots[selectedIndex] : null;
    const showPreview = !!(isSelected && selected && !draggingKey);

    /*
     * The rail shows on a compact canvas: the hotspots the page shows, plus
     * the selected one while it is still being written (as a faded card in
     * its place), so a new hotspot is seen as it takes shape.
     */
    const railHotspots = design.cardRail && isCompact
        ? hotspots.filter((hotspot) => isRenderable(hotspot) || (isSelected && hotspot.key === selectedKey))
        : [];
    const railShown = railHotspots.length > 0;
    const railIndex = Math.max(0, railHotspots.findIndex((hotspot) => hotspot.key === selectedKey));

    // The Linked Legend lists exactly the hotspots the page shows, at every width.
    const legendHotspots = design.legend ? hotspots.filter(isRenderable) : [];
    const untitledCount = legendHotspots.filter((hotspot) => !hotspot.title.trim()).length;

    /*
     * Guided Tour preview: the bar render.php prints, at rest while no shown
     * hotspot is selected, otherwise on the selected hotspot's step -- the
     * steps are exactly the hotspots the page shows, in list order.
     */
    const tourSteps = design.tour ? hotspots.filter(isRenderable) : [];
    const tourIndex = showPreview ? tourSteps.findIndex((hotspot) => hotspot.key === selectedKey) : -1;
    const tourLast = tourIndex === tourSteps.length - 1;
    const tourRef = useRef(null);

    const { __unstableMarkLastChangeAsPersistent: markLastChangeAsPersistent } = useDispatch(blockEditorStore);

    const imageId = image ? image.id : 0;
    // The 'postType', 'attachment' entity replaces getMedia() (deprecated in WP 6.9) and exists back to WP 6.2.
    const libraryMedia = useSelect(
        (select) => (imageId ? select(coreStore).getEntityRecord('postType', 'attachment', imageId, { context: 'view' }) : null),
        [imageId]
    );
    const libraryAlt = libraryMedia && typeof libraryMedia.alt_text === 'string' ? libraryMedia.alt_text : '';

    const altText = image ? image.altOverride.trim() || libraryAlt : '';

    /*
     * Image stage. The image's natural size is the attachment's full size,
     * as the page prints it (kinetichub_hs_image_size()), or the stored one
     * until the Media Library answers or when the attachment is gone.
     */
    const libraryDetails = libraryMedia && libraryMedia.media_details ? libraryMedia.media_details : {};
    const hasLibrarySize = Number(libraryDetails.width) > 0 && Number(libraryDetails.height) > 0;
    const storedSize = image ? [image.width, image.height] : [0, 0];
    const [imageWidth, imageHeight] = hasLibrarySize ? [Number(libraryDetails.width), Number(libraryDetails.height)] : storedSize;
    const stage = resolveStage(focalDraft ? { ...attributes, focalPoint: focalDraft } : attributes, imageWidth, imageHeight);
    const fitValue = IMAGE_FITS.includes(attributes.imageFit) ? attributes.imageFit : 'natural';
    const ratioValue = Object.prototype.hasOwnProperty.call(STAGE_RATIOS, attributes.stageRatio) ? attributes.stageRatio : DEFAULT_STAGE_RATIO;
    const narrowValue = attributes.stageRatioNarrow === NARROW_ORIGINAL || (Object.prototype.hasOwnProperty.call(STAGE_RATIOS, attributes.stageRatioNarrow) && attributes.stageRatioNarrow !== ratioValue)
        ? attributes.stageRatioNarrow
        : '';

    /*
     * Where the image sits in the box it is drawn in (geometry.js): the
     * plane of the shape on the canvas now -- the narrow one while the
     * block is under 540px wide, as the stylesheet's container query
     * decides. A Natural block's plane is the box itself, so the pointer
     * maths below map points exactly as they always did.
     */
    const plane = isCompact ? stage.narrowPlane : stage.plane;

    // Marker labels: the root classes while a hotspot shows one (on the canvas, one still being written too).
    const labelClasses = resolveLabels(hotspots, design);

    // A Natural stage that answers to the 540px line (narrow-screen legend or marker size, labels) gets the image's width, as on the page.
    const narrowStageStyle = (design.narrowAware || labelClasses.length > 0) && !stage.staged && imageWidth > 0 ? { '--kh-hs-iw': `${imageWidth}px` } : {};

    // What the canvas adds to the design's root classes and style (labels; PRO: Annotated Mode).
    const canvasClasses = [...labelClasses];
    const canvasStyle = {};

    // The marker style controls, which wait while every marker is numbered (PRO: Annotated Mode, resolveMarker()).
    const markerLock = { disabled: false, help: undefined, hotspotHelp: undefined, labelHelp: undefined, labelStyleHelp: undefined };

    

    /*
     * A point placed or moved on the canvas lands where the author put it:
     * inside the part of the image the frame shows in the shape on screen
     * (all of it, unless Cover crops), rounded to the stored step without
     * rounding out of view -- a marker dropped on the crop's edge must not
     * end up cropped away. For the whole image this is clampPercent().
     */
    const keepInView = (x, y) => {
        const view = visibleBounds(plane).image;
        const inside = (value, low, high) => Math.min(Math.floor(high * 10) / 10, Math.max(Math.ceil(low * 10) / 10, clampPercent(value)));

        return { x: inside(x, view.left, view.right), y: inside(y, view.top, view.bottom) };
    };

    // The shown hotspots each shape crops away, in list order.
    const croppedWide = stage.staged ? hotspots.filter((hotspot) => isRenderable(hotspot) && cropState(hotspot, stage).wide) : [];
    const croppedNarrow = stage.staged ? hotspots.filter((hotspot) => isRenderable(hotspot) && cropState(hotspot, stage).narrow) : [];

    /*
     * The crop note under the stage settings: which hotspots each shape
     * hides, and for each shape whether visitors can still open them. The
     * Linked Legend reaches them at every width. The Mobile Card Rail only
     * shows while the block is under 540px wide, so it covers the narrow
     * shape and never the wide one. A legend set not to show on narrow
     * screens covers only the wide one. The note is a warning only while
     * some hidden hotspot cannot be reached at a width; otherwise it is
     * information.
     */
    const cropNames = (list) => list.map((hotspot) => `${numbers.get(hotspot.key)}. ${legendLabel(hotspot)}`).join(', ');
    const sameCrop = croppedWide.length === croppedNarrow.length && croppedWide.every((hotspot, index) => hotspot === croppedNarrow[index]);
    const legendEverywhere = design.legend && design.legendNarrow;
    const wideStranded = croppedWide.length > 0 && !design.legend && !design.tour;
    const narrowStranded = croppedNarrow.length > 0 && !legendEverywhere && !design.cardRail && !design.tour;
    const cropLines = [];

    // What visitors can do about the hotspots a shape hides, said once per shape.
    const wideAccess = () => {
        if (design.legend) {
            return __('On wider screens the Linked Legend still opens them.', 'kinetichub');
        }

        if (design.tour) {
            return __('On wider screens the Guided Tour still opens them.', 'kinetichub');
        }

        return design.cardRail
            ? __('Visitors cannot open them on wider screens: the Mobile Card Rail only appears while the block is under 540px wide.', 'kinetichub')
            : __('Visitors cannot open them on wider screens.', 'kinetichub');
    };
    const narrowAccess = () => {
        if (design.cardRail) {
            return __('On narrow screens each still has its card in the Mobile Card Rail.', 'kinetichub');
        }

        if (design.tour) {
            return __('On narrow screens the Guided Tour still opens them.', 'kinetichub');
        }

        return design.legend
            ? __('Visitors cannot open them on narrow screens, where the Linked Legend is not shown.', 'kinetichub')
            : __('Visitors cannot open them on narrow screens.', 'kinetichub');
    };

    if (croppedWide.length && sameCrop) {
        /* translators: %s: the hotspots the crop hides, such as "2. Sink, 4. Tap". */
        cropLines.push(sprintf(__('Hidden by the crop: %s.', 'kinetichub'), cropNames(croppedWide)));

        if (!design.legend && !design.cardRail && !design.tour) {
            cropLines.push(__('Visitors cannot open them at any width.', 'kinetichub'));
        } else if (!design.legend && !design.cardRail) {
            cropLines.push(__('Visitors can still open them from the Guided Tour; the callout then shows under the image.', 'kinetichub'));
        } else if (!legendEverywhere) {
            cropLines.push(wideAccess(), narrowAccess());
        }
    } else {
        if (croppedWide.length) {
            /* translators: %s: the hotspots the crop hides, such as "2. Sink, 4. Tap". */
            cropLines.push(sprintf(__('Hidden by the crop on wider screens: %s.', 'kinetichub'), cropNames(croppedWide)));

            if (!legendEverywhere) {
                cropLines.push(wideAccess());
            }
        }

        if (croppedNarrow.length) {
            /* translators: %s: the hotspots the crop hides, such as "2. Sink, 4. Tap". */
            cropLines.push(sprintf(__('Hidden by the crop on narrow screens: %s.', 'kinetichub'), cropNames(croppedNarrow)));

            if (!legendEverywhere) {
                cropLines.push(narrowAccess());
            }
        }
    }

    if (cropLines.length && legendEverywhere) {
        cropLines.push(__('Visitors can still open them from the Linked Legend; the callout then shows under the image.', 'kinetichub'));
    }

    if (wideStranded) {
        cropLines.push(__('To change this, move the focal point, choose another aspect ratio, or turn on the Linked Legend under Presentation.', 'kinetichub'));
    } else if (narrowStranded) {
        cropLines.push(design.legend
            ? __('To change this, show the Linked Legend on narrow screens, turn on the Mobile Card Rail, or choose another aspect ratio for narrow screens.', 'kinetichub')
            : __('To change this, move the focal point, choose another aspect ratio for narrow screens, or turn on the Linked Legend or the Mobile Card Rail under Presentation.', 'kinetichub'));
    }

    /*
     * Writing hotspots. `structural` changes get an undo step of their own:
     * the change before is closed first (so trailing typing is not folded
     * into this step) and the next one starts fresh.
     */
    const markPersistent = () => {
        if (typeof markLastChangeAsPersistent === 'function') {
            markLastChangeAsPersistent();
        }
    };

    const writeHotspots = (next, structural) => {
        if (structural) {
            markPersistent();
        }

        setAttributes({ hotspots: ensureIds(next) });

        if (structural) {
            markPersistent();
        }
    };

    const updateHotspot = (key, patch, structural = false) => {
        const target = hotspots.find((hotspot) => hotspot.key === key);

        if (!target) {
            return;
        }

        const next = [...rawList];
        next[target.index] = patchItem(rawList[target.index], patch);
        writeHotspots(next, structural);
    };

    const addHotspot = (x, y) => {
        const id = createId(collectIds(rawList));

        writeHotspots([...rawList, { id, x: clampPercent(x), y: clampPercent(y) }], true);
        setSelectedKey(id);
        setIsAdding(false);
        setFocusTitleKey(id);
    };

    const duplicateHotspot = (key) => {
        const target = hotspots.find((hotspot) => hotspot.key === key);

        if (!target) {
            return;
        }

        // Offset the copy so it does not sit exactly on the original, staying on the image.
        const id = createId(collectIds(rawList));
        const copyItem = {
            ...rawList[target.index],
            id,
            x: clampPercent(target.x <= 94 ? target.x + 4 : target.x - 4),
            y: clampPercent(target.y <= 94 ? target.y + 4 : target.y - 4),
        };
        const next = [...rawList];
        next.splice(target.index + 1, 0, copyItem);

        writeHotspots(next, true);
        setSelectedKey(id);
    };

    const removeHotspot = (key) => {
        const position = hotspots.findIndex((hotspot) => hotspot.key === key);

        if (position < 0) {
            return;
        }

        const neighbour = hotspots[position + 1] || hotspots[position - 1] || null;

        writeHotspots(rawList.filter((item, index) => index !== hotspots[position].index), true);
        setSelectedKey(neighbour ? neighbour.key : null);
    };

    const moveHotspot = (key, direction) => {
        const position = hotspots.findIndex((hotspot) => hotspot.key === key);
        const swapWith = hotspots[position + direction];

        if (position < 0 || !swapWith) {
            return;
        }

        const next = [...rawList];
        next[hotspots[position].index] = rawList[swapWith.index];
        next[swapWith.index] = rawList[hotspots[position].index];
        writeHotspots(next, true);
    };

    /*
     * Image.
     */
    const onSelectImage = (media) => {
        if (!media || !media.id || !media.url) {
            return;
        }

        const details = media.media_details || {};
        const width = Number(media.width || details.width) || 0;
        const height = Number(media.height || details.height) || 0;
        const next = { id: media.id, url: media.url };

        if (width > 0 && height > 0) {
            next.width = width;
            next.height = height;
        }

        /*
         * A replacement image keeps every hotspot; alternative text written for the old picture does not carry over.
         * A new block -- its first image -- starts with compact markers on narrow screens. A block saved without
         * the setting keeps the desktop size there, as it always did.
         */
        const firstImage = !attributes.image && attributes.markerSizeNarrow === undefined;

        setAttributes(firstImage ? { image: next, markerSizeNarrow: 'auto' } : { image: next });
    };

    const setAltOverride = (value) => {
        const next = { ...attributes.image };

        if (value) {
            next.altOverride = value;
        } else {
            delete next.altOverride;
        }

        setAttributes({ image: next });
    };

    const removeImage = () => {
        setIsAdding(false);
        setSelectedKey(null);
        setAttributes({ image: undefined });
    };

    /*
     * Callout style. Each override is one attribute, stored only while set;
     * clearing it hands that part back to the preset.
     */
    const presetCallout = PRESET_CALLOUT[design.preset] || PRESET_CALLOUT['clean-editorial'];
    const styleOverrides = ['calloutBgColor', 'calloutTextColor', 'calloutTitleColor', 'calloutAccentColor', 'calloutBorderColor'];
    const hasStyleOverride = styleOverrides.some((attribute) => !!design.callout[attribute]) || design.callout.radius !== null;

    const resetCalloutStyle = () => {
        const cleared = { calloutRadius: undefined };

        styleOverrides.forEach((attribute) => {
            cleared[attribute] = undefined;
        });

        setAttributes(cleared);
    };

    /*
     * The first colour pair, among those an override touches, whose contrast
     * is too low for small text. Glass presets are judged on the solid card
     * they show without a photograph; a colour that cannot be judged (not an
     * opaque hex colour) is skipped.
     */
    const contrastIssue = (() => {
        const style = design.callout;

        if (!style.calloutBgColor && !style.calloutTextColor && !style.calloutTitleColor && !style.calloutAccentColor) {
            return null;
        }

        const background = style.calloutBgColor || presetCallout.bg;
        const linkFromText = TEXT_DRAWN_LINK.includes(design.preset) ? style.calloutTextColor : '';
        const pairs = [
            [__('Text', 'kinetichub'), style.calloutTextColor || presetCallout.text, style.calloutTextColor],
            [__('Title', 'kinetichub'), style.calloutTitleColor || style.calloutTextColor || presetCallout.title, style.calloutTitleColor || style.calloutTextColor],
            [__('Accent', 'kinetichub'), style.calloutAccentColor || linkFromText || presetCallout.accent, style.calloutAccentColor || linkFromText],
        ];

        let issue = null;

        pairs.some(([label, color, isOverride]) => {
            const ratio = isOverride || style.calloutBgColor ? contrastRatio(color, background) : 0;

            if (ratio && ratio < MIN_CONTRAST) {
                issue = { label, ratio };
            }

            return !!issue;
        });

        return issue;
    })();

    // What each colour reaches, for the note under the colours.
    let accentHelp = __('Text colours the description, and the title unless Title is set. Accent colours the link and the number tag.', 'kinetichub');

    

    

    /*
     * Smart Addons. Turning on an addon that shows on an open callout opens
     * one on the canvas -- the first hotspot that is shown -- so its effect
     * is visible at once. That is editor state only; the setting is the one
     * thing written.
     */
    const setAddon = (attribute, value, showsOnOpen) => {
        setAttributes({ [attribute]: value });

        if (value && showsOnOpen && !selected && hotspots.length) {
            setSelectedKey((hotspots.find(isRenderable) || hotspots[0]).key);
        }
    };

    // Play Discovery Pulse on the canvas, from the start even if it is already playing.
    const playDiscovery = () => {
        const root = rootRef.current;
        const view = root ? root.ownerDocument.defaultView : null;

        if (!root || !view) {
            return;
        }

        const run = DISCOVERY_RUN[design.addons.discoveryIntensity] || DISCOVERY_RUN.subtle;
        const steps = Math.min(Math.max(hotspots.length - 1, 0), DISCOVERY_MAX_STEPS);

        view.clearTimeout(discoveryTimer.current);

        if (discovering) {
            // The class is already on: take it off for one style flush so every marker starts over.
            root.classList.remove('is-discovering');
            root.getBoundingClientRect();
            root.classList.add('is-discovering');
        } else {
            setDiscovering(true);
        }

        discoveryTimer.current = view.setTimeout(() => setDiscovering(false), steps * DISCOVERY_STEP + run + 60);
    };

    /*
     * Canvas interaction.
     */
    const onMediaClick = (event) => {
        if (!isAdding) {
            setSelectedKey(null);

            return;
        }

        const box = mediaRef.current ? mediaRef.current.getBoundingClientRect() : null;

        if (!box || !box.width || !box.height) {
            return;
        }

        const point = frameToImage(plane, ((event.clientX - box.left) / box.width) * 100, ((event.clientY - box.top) / box.height) * 100);
        const at = keepInView(point.x, point.y);

        addHotspot(at.x, at.y);
    };

    const onMarkerPointerDown = (event, hotspot) => {
        if (event.button !== 0) {
            return;
        }

        setIsAdding(false);
        setSelectedKey(hotspot.key);

        const box = mediaRef.current ? mediaRef.current.getBoundingClientRect() : null;

        if (!box || !box.width || !box.height) {
            return;
        }

        const marker = event.currentTarget;
        const at = imageToFrame(plane, hotspot.x, hotspot.y);

        dragRef.current = {
            key: hotspot.key,
            marker,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            // Where on the marker it was grabbed, so it does not jump to centre under the pointer.
            grabX: event.clientX - (box.left + (at.x / 100) * box.width),
            grabY: event.clientY - (box.top + (at.y / 100) * box.height),
            box,
            origin: { x: hotspot.x, y: hotspot.y },
            last: null,
            moved: false,
        };

        if (typeof marker.setPointerCapture === 'function') {
            marker.setPointerCapture(event.pointerId);
        }
    };

    const onMarkerPointerMove = (event) => {
        const drag = dragRef.current;

        if (!drag || drag.pointerId !== event.pointerId) {
            return;
        }

        if (!drag.moved) {
            if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) {
                return;
            }

            drag.moved = true;
            setDraggingKey(drag.key);
        }

        const point = frameToImage(
            plane,
            ((event.clientX - drag.grabX - drag.box.left) / drag.box.width) * 100,
            ((event.clientY - drag.grabY - drag.box.top) / drag.box.height) * 100
        );
        const { x, y } = keepInView(point.x, point.y);

        drag.last = { x, y };
        drag.marker.style.setProperty('--kh-hs-x', `${x}%`);
        drag.marker.style.setProperty('--kh-hs-y', `${y}%`);
    };

    const endDrag = (event, commit) => {
        const drag = dragRef.current;

        if (!drag || drag.pointerId !== event.pointerId) {
            return;
        }

        dragRef.current = null;

        if (typeof drag.marker.hasPointerCapture === 'function' && drag.marker.hasPointerCapture(event.pointerId)) {
            drag.marker.releasePointerCapture(event.pointerId);
        }

        if (!drag.moved) {
            return;
        }

        setDraggingKey(null);

        if (commit && drag.last && (drag.last.x !== drag.origin.x || drag.last.y !== drag.origin.y)) {
            updateHotspot(drag.key, drag.last, true);

            return;
        }

        drag.marker.style.setProperty('--kh-hs-x', `${drag.origin.x}%`);
        drag.marker.style.setProperty('--kh-hs-y', `${drag.origin.y}%`);
    };

    /*
     * Keys on a focused marker. Bound natively on the stage (see the effect
     * below), not as a React prop: in the iframed canvas React listens at the
     * iframe body, so the editor's own arrow-key and Delete handling -- bound
     * on elements between the body and this block -- would see the key first,
     * move focus off the marker, and on Delete remove whole blocks.
     */
    const onMarkerKeyDown = (event) => {
        const marker = event.target && typeof event.target.closest === 'function' ? event.target.closest('.kh-hs-marker') : null;
        const hotspot = marker ? hotspots.find((item) => item.key === marker.getAttribute('data-kh-hs-key')) : null;

        if (!hotspot) {
            return;
        }

        const step = event.shiftKey ? NUDGE_LARGE : NUDGE;
        const moves = {
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
            ArrowUp: [0, -step],
            ArrowDown: [0, step],
        };

        if (moves[event.key]) {
            event.preventDefault();
            event.stopPropagation();
            setSelectedKey(hotspot.key);
            // A marker that would step into the cropped-away part stops at the edge, so it never vanishes under focus.
            updateHotspot(hotspot.key, keepInView(hotspot.x + moves[event.key][0], hotspot.y + moves[event.key][1]), true);

            return;
        }

        if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault();
            event.stopPropagation();

            // Focus moves to the hotspot that takes the selection, so pressing Delete again removes that one, not the block.
            const position = hotspots.indexOf(hotspot);
            const neighbour = hotspots[position + 1] || hotspots[position - 1] || null;

            removeHotspot(hotspot.key);

            if (neighbour) {
                setFocusMarkerKey(neighbour.key);
            } else if (rootRef.current) {
                rootRef.current.focus();
            }
        }
    };

    const keyHandlerRef = useRef(onMarkerKeyDown);
    keyHandlerRef.current = onMarkerKeyDown;

    /*
     * Effects.
     */

    // A selection that no longer exists (undo, removal) is dropped.
    useEffect(() => {
        if (selectedKey && !selected) {
            setSelectedKey(null);
        }
    }, [selectedKey, selected]);

    // Placement mode never outlives the block's selection.
    useEffect(() => {
        if (!isSelected) {
            setIsAdding(false);
        }
    }, [isSelected]);

    // Escape cancels placement, wherever focus is (canvas or toolbar). Listening only while placing.
    useEffect(() => {
        if (!isAdding) {
            return undefined;
        }

        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                setIsAdding(false);
            }
        };

        const documents = new Set([document]);

        if (rootRef.current) {
            documents.add(rootRef.current.ownerDocument);
        }

        documents.forEach((doc) => doc.addEventListener('keydown', onKeyDown, true));

        return () => documents.forEach((doc) => doc.removeEventListener('keydown', onKeyDown, true));
    }, [isAdding]);

    // The block's width decides anchored vs compact, and re-places an open preview.
    const hasImage = !!image;

    // Marker keys, below the editor's own key handling (see onMarkerKeyDown).
    useEffect(() => {
        const stageNode = stageRef.current;

        if (!stageNode) {
            return undefined;
        }

        const onKeyDown = (event) => keyHandlerRef.current(event);

        stageNode.addEventListener('keydown', onKeyDown);

        return () => stageNode.removeEventListener('keydown', onKeyDown);
    }, [hasImage]);

    // After a keyboard removal, focus follows the selection to the neighbouring marker.
    useEffect(() => {
        if (!focusMarkerKey) {
            return;
        }

        const marker = markerRefs.current.get(focusMarkerKey);

        if (marker) {
            marker.focus();
        }

        setFocusMarkerKey(null);
    }, [focusMarkerKey]);

    useEffect(() => {
        const node = rootRef.current;
        const view = node ? node.ownerDocument.defaultView : null;

        if (!node || !view || typeof view.ResizeObserver !== 'function') {
            return undefined;
        }

        const observer = new view.ResizeObserver(([entry]) => {
            setBlockWidth(Math.round(entry.contentRect.width));
        });

        observer.observe(node);

        return () => observer.disconnect();
    }, [hasImage]);

    // A newly placed hotspot opens straight into its Title field.
    useEffect(() => {
        if (!focusTitleKey || focusTitleKey !== selectedKey) {
            return;
        }

        const input = titleFieldRef.current ? titleFieldRef.current.querySelector('input') : null;

        if (input) {
            input.focus();
        }

        setFocusTitleKey(null);
    }, [focusTitleKey, selectedKey]);

    // A Discovery Pulse replay never outlives the block.
    useEffect(() => () => {
        const root = rootRef.current;
        const view = root ? root.ownerDocument.defaultView : window;

        view.clearTimeout(discoveryTimer.current);
    }, []);

    // Place the preview after every render: content edits change its size. One read, one write.
    useLayoutEffect(() => {
        const callout = calloutRef.current;

        

        if (!callout || !showPreview) {
            return;
        }

        const marker = markerRefs.current.get(selected.key);
        let result = null;

        if (!isCompact) {
            if (!marker || !mediaRef.current) {
                return;
            }

            const args = { media: mediaRef.current, marker, callout, x: selected.x, y: selected.y };

            

            // The Guided Tour bar is kept clear, as on the page.
            const floor = tourRef.current ? tourRef.current.getBoundingClientRect().top : 0;

            if (floor > 0) {
                args.floor = floor;
            }

            result = placeCallout(args);
        }

        // Docked (compact), or a marker that is not displayed: nothing to place from.
        if (!result) {
            clearPlacement(callout);

            

            return;
        }

        applyPlacement(callout, result);

        
    });

    

    // The rail follows the selection: the selected hotspot's card comes to rest in the row.
    useLayoutEffect(() => {
        const track = railTrackRef.current;
        const card = selectedKey ? cardRefs.current.get(selectedKey) : null;

        if (!railShown || !track || !card) {
            return;
        }

        const view = track.ownerDocument.defaultView;
        const still = !!view && typeof view.matchMedia === 'function' && view.matchMedia('(prefers-reduced-motion: reduce)').matches;

        scrollToCard(track, card, still ? 'instant' : 'smooth');
    }, [selectedKey, railShown]);

    /*
     * And the selection follows the rail: once a swipe or scroll of the row
     * comes to rest on another card, that hotspot is selected. Resting on
     * the selected card, where the effect above sends the row, changes
     * nothing.
     */
    const railSettleRef = useRef(null);

    railSettleRef.current = () => {
        const track = railTrackRef.current;
        const cards = railHotspots.map((hotspot) => cardRefs.current.get(hotspot.key));

        if (!track || cards.some((card) => !card)) {
            return;
        }

        const hotspot = railHotspots[nearestCard(track, cards)];

        if (hotspot && hotspot.key !== selectedKey) {
            setSelectedKey(hotspot.key);
        }
    };

    useEffect(() => {
        const track = railTrackRef.current;
        const view = track ? track.ownerDocument.defaultView : null;

        if (!track || !view) {
            return undefined;
        }

        const settle = () => railSettleRef.current();
        const wait = () => {
            view.clearTimeout(railTimer.current);
            railTimer.current = view.setTimeout(settle, RAIL_SETTLE);
        };
        const type = 'onscrollend' in view ? 'scrollend' : 'scroll';
        const listener = type === 'scrollend' ? settle : wait;

        track.addEventListener(type, listener, { passive: true });

        return () => {
            view.clearTimeout(railTimer.current);
            track.removeEventListener(type, listener, { passive: true });
        };
    }, [railShown]);

    // A card or legend entry picked on the canvas, or Previous / Next: select that hotspot (and stop placing a new one).
    const selectFromPreview = (key) => {
        setIsAdding(false);
        setSelectedKey(key);
    };

    const stepRail = (step) => {
        const target = railHotspots[Math.min(railHotspots.length - 1, Math.max(0, railIndex + step))];

        if (target && target.key !== selectedKey) {
            selectFromPreview(target.key);
        }
    };

    // The tour preview's Previous / Next walk the steps as the page does.
    const stepTour = (step) => {
        const target = tourSteps[Math.min(tourSteps.length - 1, Math.max(0, tourIndex + step))];

        if (target && target.key !== selectedKey) {
            selectFromPreview(target.key);
        }
    };

    const blockProps = useBlockProps({
        ref: rootRef,
        className: image
            ? [
                ...design.classNames,
                stage.className,
                'is-editor',
                isAdding ? 'is-adding' : '',
                isCompact ? 'is-compact' : '',
                draggingKey ? 'is-dragging-any' : '',
                showPreview ? 'has-open' : '',
                tourIndex >= 0 ? 'is-touring' : '',
                discovering ? 'is-discovering' : '',
                ...canvasClasses,
            ].filter(Boolean).join(' ')
            : 'kh-hs-placeholder',
        style: image ? canvasStyle : undefined,
    });

    const renderableCount = numbers.size;
    const draftCount = hotspots.length - renderableCount;

    /*
     * Inspector.
     */
    const hotspotLabel = (hotspot) => hotspot.title.trim()
        || toParagraphs(hotspot.description).flat().find(Boolean)
        || __('Untitled hotspot', 'kinetichub');

    const markerStyleValue = MARKER_TYPES.includes(attributes.markerStyle) ? attributes.markerStyle : '';
    const activeStyleValue = ACTIVE_STYLES.includes(attributes.activeStyle) ? attributes.activeStyle : '';
    const presetDefaults = PRESET_DEFAULTS[design.preset];

    /*
     * Block versus hotspot settings. A hotspot's own marker style, icon, size
     * or colour wins over the block's, so a change in the Markers panel
     * does not reach it; the panel says how many each control misses, and
     * the hotspot's panel marks its own values (Custom) with a way back
     * (Use Block Default). An icon counts only where the marker draws one.
     */
    const blockMarkerColor = design.markerColor || PRESET_CALLOUT[design.preset].accent;
    const colorName = (color) => {
        const match = MARKER_COLORS.find((entry) => entry.color.toLowerCase() === String(color).toLowerCase());

        return match ? match.name : color;
    };
    const drawsIcon = (hotspot) => (hotspot.marker || design.markerStyle) === 'icon';
    const overrides = {
        marker: hotspots.filter((hotspot) => hotspot.marker).length,
        icon: hotspots.filter((hotspot) => hotspot.icon && drawsIcon(hotspot)).length,
        size: hotspots.filter((hotspot) => hotspot.size).length,
        color: hotspots.filter((hotspot) => hotspot.color).length,
    };
    const hasOwnMarker = (hotspot) => !!(hotspot.marker || hotspot.size || hotspot.color || (hotspot.icon && drawsIcon(hotspot)));

    // Whether an addon on this block only shows while a callout is open.
    let showsOnOpen = design.addons.focus;

    

    const inspector = (
        <InspectorControls>
            <PanelBody title={__('🖼️ Image', 'kinetichub')} initialOpen={!image || hotspots.length === 0}>
                {image ? (
                    <>
                        <MediaUploadCheck>
                            <Flex justify="flex-start" gap={2} style={{ marginBottom: '16px' }}>
                                <MediaUpload
                                    onSelect={onSelectImage}
                                    allowedTypes={['image']}
                                    value={image.id || undefined}
                                    render={({ open }) => (
                                        <Button variant="secondary" onClick={open} __next40pxDefaultSize>
                                            {__('Replace image', 'kinetichub')}
                                        </Button>
                                    )}
                                />
                                <Button variant="tertiary" isDestructive onClick={removeImage} __next40pxDefaultSize>
                                    {__('Remove image', 'kinetichub')}
                                </Button>
                            </Flex>
                        </MediaUploadCheck>

                        <TextareaControl
                            label={labelWithHelp(
                                __('Alternative text', 'kinetichub'),
                                __('Describe the picture as a whole, for visitors who cannot see it. Each hotspot\'s title and description are read separately, so they need not be repeated here. Leave this empty to use the alternative text saved with the image in the Media Library.', 'kinetichub')
                            )}
                            value={image.altOverride}
                            placeholder={libraryAlt}
                            onChange={setAltOverride}
                            rows={3}
                            __nextHasNoMarginBottom
                        />
                        {!altText && (
                            <div style={{ marginTop: '12px' }}>
                                <InspectorNotice>
                                    {__('This image has no alternative text yet. Add a short description so visitors using a screen reader know what the hotspots point at.', 'kinetichub')}
                                </InspectorNotice>
                            </div>
                        )}

                        <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e0e0e0' }}>
                            <SelectControl
                                label={labelWithHelp(
                                    __('Image fit', 'kinetichub'),
                                    __('How the image fills the block. Natural shows all of it at its own shape. Cover and Contain give the image area a fixed shape: useful for a row of blocks of one height, or a tall photo that should not fill the screen. Hotspots always stay on their spot in the photo, on the canvas and on the page.', 'kinetichub')
                                )}
                                value={fitValue}
                                options={optionsFrom(IMAGE_FITS, FIT_LABELS)}
                                help={FIT_HELP[fitValue]}
                                onChange={(value) => setAttributes({ imageFit: value })}
                                __next40pxDefaultSize
                                __nextHasNoMarginBottom
                            />
                            {fitValue !== 'natural' && (
                                <>
                                    <div style={{ height: '16px' }} />
                                    <SelectControl
                                        label={labelWithHelp(
                                            __('Aspect ratio', 'kinetichub'),
                                            __('The shape of the image area, width to height. It stays the same at every screen width, so what is cropped does not change as the page resizes.', 'kinetichub')
                                        )}
                                        value={ratioValue}
                                        options={optionsFrom(Object.keys(STAGE_RATIOS), RATIO_LABELS)}
                                        onChange={(value) => setAttributes({ stageRatio: value })}
                                        __next40pxDefaultSize
                                        __nextHasNoMarginBottom
                                    />
                                    <div style={{ height: '16px' }} />
                                    <SelectControl
                                        label={labelWithHelp(
                                            __('Aspect ratio on narrow screens', 'kinetichub'),
                                            __('Used while the block is under 540px wide: on phones and in narrow columns. Wide shapes get short on a phone; a taller shape, or the whole image, often reads better there.', 'kinetichub')
                                        )}
                                        value={narrowValue}
                                        options={[
                                            {
                                                value: '',
                                                /* translators: %s: the aspect ratio chosen for wider screens, such as 16:9. */
                                                label: sprintf(__('Same as above (%s)', 'kinetichub'), ratioValue),
                                            },
                                            { value: NARROW_ORIGINAL, label: __('Whole image (its own shape)', 'kinetichub') },
                                            ...optionsFrom(Object.keys(STAGE_RATIOS).filter((key) => key !== ratioValue), RATIO_LABELS),
                                        ]}
                                        onChange={(value) => setAttributes({ stageRatioNarrow: value })}
                                        __next40pxDefaultSize
                                        __nextHasNoMarginBottom
                                    />
                                    {narrowValue !== '' && !isCompact && (
                                        <div style={{ marginTop: '12px' }}>
                                            <InspectorNote text={__('The canvas shows the wider shape. To see the narrow one, preview the post at Mobile size or place the block in a narrow column.', 'kinetichub')} />
                                        </div>
                                    )}
                                </>
                            )}
                            {fitValue === 'cover' && stage.staged && (
                                <div style={{ marginTop: '16px' }}>
                                    <FocalPointPicker
                                        label={labelWithHelp(
                                            __('Focal point', 'kinetichub'),
                                            __('The part of the photo kept in view when the shape crops it. Click or drag on the preview. Hotspots do not move with it: they stay on their spot in the photo, and the crop decides which ones are shown.', 'kinetichub')
                                        )}
                                        url={image.url}
                                        value={stage.focal || { x: 0.5, y: 0.5 }}
                                        onDrag={(value) => setFocalDraft(value)}
                                        onChange={(value) => {
                                            setFocalDraft(null);
                                            setAttributes({ focalPoint: value });
                                        }}
                                        __nextHasNoMarginBottom
                                    />
                                </div>
                            )}
                            {fitValue !== 'natural' && !stage.staged && (
                                <div style={{ marginTop: '12px' }}>
                                    <InspectorNotice>
                                        {__('The size of this image is not known, so it is shown whole. Choose it again from the Media Library to use Cover or Contain.', 'kinetichub')}
                                    </InspectorNotice>
                                </div>
                            )}
                            {cropLines.length > 0 && (
                                <div style={{ marginTop: '12px' }}>
                                    <InspectorNotice status={wideStranded || narrowStranded ? 'warning' : 'info'}>{cropLines.join(' ')}</InspectorNotice>
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <InspectorNote text={hotspots.length
                        ? sprintf(
                            /* translators: %d: number of hotspots. */
                            __('Choose an image on the canvas. The %d hotspots already placed are kept and will appear on it.', 'kinetichub'),
                            hotspots.length
                        )
                        : __('Choose an image on the canvas to start placing hotspots.', 'kinetichub')}
                    />
                )}
            </PanelBody>

            <PanelBody title={__('📍 Hotspots', 'kinetichub')} initialOpen>
                <Flex justify="flex-start" gap={2} wrap>
                    <Button
                        variant={isAdding ? 'primary' : 'secondary'}
                        icon={plus}
                        isPressed={isAdding}
                        disabled={!image}
                        onClick={() => setIsAdding(!isAdding)}
                        __next40pxDefaultSize
                    >
                        {isAdding ? __('Cancel placing', 'kinetichub') : __('Add hotspot', 'kinetichub')}
                    </Button>
                    <Button variant="tertiary" disabled={!image} onClick={() => addHotspot(50, 50)} __next40pxDefaultSize>
                        {__('Add at center', 'kinetichub')}
                    </Button>
                </Flex>

                <div style={{ marginTop: '12px' }}>
                    {isAdding ? (
                        <InspectorNote text={__('Click the image on the canvas where the hotspot belongs. Escape cancels.', 'kinetichub')} />
                    ) : (
                        <InspectorNote text={__('Drag a marker to move it, or select it and use the arrow keys (Shift for bigger steps). The list order is the order keyboard and screen reader users meet the hotspots.', 'kinetichub')} />
                    )}
                </div>

                {hotspots.length > 0 && (
                    <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0, display: 'grid', gap: '4px' }}>
                        {hotspots.map((hotspot) => {
                            const number = numbers.get(hotspot.key);
                            const isCurrent = hotspot.key === selectedKey;
                            const cropped = number ? cropState(hotspot, stage) : { wide: false, narrow: false };
                            let croppedNote = '';

                            if (cropped.wide && cropped.narrow) {
                                croppedNote = __('(hidden by the crop)', 'kinetichub');
                            } else if (cropped.wide) {
                                croppedNote = __('(hidden by the crop on wider screens)', 'kinetichub');
                            } else if (cropped.narrow) {
                                croppedNote = __('(hidden by the crop on narrow screens)', 'kinetichub');
                            }

                            return (
                                <li key={hotspot.key} style={{ margin: 0 }}>
                                    <Button
                                        variant={isCurrent ? 'primary' : 'secondary'}
                                        isPressed={isCurrent}
                                        onClick={() => setSelectedKey(isCurrent ? null : hotspot.key)}
                                        style={{ width: '100%', justifyContent: 'flex-start', gap: '8px', height: 'auto', minHeight: '36px', textAlign: 'start', whiteSpace: 'normal' }}
                                    >
                                        <span
                                            aria-hidden="true"
                                            style={{ flex: 'none', minWidth: '22px', fontVariantNumeric: 'tabular-nums', fontWeight: 600, opacity: number ? 1 : 0.6 }}
                                        >
                                            {number ? `${number}.` : '–'}
                                        </span>
                                        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {hotspotLabel(hotspot)}
                                            {!number && (
                                                <span style={{ opacity: 0.7 }}>
                                                    {' '}
                                                    {__('(not shown yet)', 'kinetichub')}
                                                </span>
                                            )}
                                            {croppedNote && (
                                                <span style={{ opacity: 0.7 }}>
                                                    {' '}
                                                    {croppedNote}
                                                </span>
                                            )}
                                            {hasOwnMarker(hotspot) && (
                                                <span style={{ opacity: 0.7 }}>
                                                    {' '}
                                                    {__('(custom marker)', 'kinetichub')}
                                                </span>
                                            )}
                                        </span>
                                    </Button>
                                </li>
                            );
                        })}
                    </ul>
                )}

                {draftCount > 0 && (
                    <InspectorNotice>
                        {sprintf(
                            /* translators: %d: number of hotspots without content. */
                            __('%d hotspot(s) have no title or description yet, so they are not shown on the published page.', 'kinetichub'),
                            draftCount
                        )}
                    </InspectorNotice>
                )}
            </PanelBody>

            {selected && (
                <PanelBody
                    key={selected.key}
                    title={sprintf(
                        /* translators: 1: position of the hotspot in the list, 2: number of hotspots. */
                        __('✏️ Hotspot %1$d of %2$d', 'kinetichub'),
                        selectedIndex + 1,
                        hotspots.length
                    )}
                    initialOpen
                >
                    <Flex justify="flex-start" gap={1} style={{ marginBottom: '16px' }}>
                        <Button icon={chevronUp} label={__('Move up', 'kinetichub')} disabled={selectedIndex === 0} onClick={() => moveHotspot(selected.key, -1)} size="compact" />
                        <Button icon={chevronDown} label={__('Move down', 'kinetichub')} disabled={selectedIndex === hotspots.length - 1} onClick={() => moveHotspot(selected.key, 1)} size="compact" />
                        <Button icon={copy} label={__('Duplicate', 'kinetichub')} onClick={() => duplicateHotspot(selected.key)} size="compact" />
                        <Button icon={trash} label={__('Delete', 'kinetichub')} isDestructive onClick={() => removeHotspot(selected.key)} size="compact" />
                    </Flex>

                    <div ref={titleFieldRef}>
                        <TextControl
                            label={__('Title', 'kinetichub')}
                            value={selected.title}
                            onChange={(value) => updateHotspot(selected.key, { title: value })}
                            __next40pxDefaultSize
                            __nextHasNoMarginBottom
                        />
                    </div>
                    <div style={{ height: '16px' }} />
                    <TextareaControl
                        label={__('Description', 'kinetichub')}
                        help={__('Plain text. A blank line starts a new paragraph.', 'kinetichub')}
                        value={selected.description}
                        onChange={(value) => updateHotspot(selected.key, { description: value })}
                        rows={4}
                        __nextHasNoMarginBottom
                    />
                    <div style={{ height: '16px' }} />
                    <TextControl
                        label={__('Link URL', 'kinetichub')}
                        type="url"
                        value={selected.url}
                        placeholder="https://"
                        help={__('Optional. Shown as a text link under the description.', 'kinetichub')}
                        onChange={(value) => updateHotspot(selected.key, { url: value.trim() })}
                        __next40pxDefaultSize
                        __nextHasNoMarginBottom
                    />
                    {selected.url && (
                        <>
                            <div style={{ height: '16px' }} />
                            <TextControl
                                label={__('Link text', 'kinetichub')}
                                value={selected.linkText}
                                placeholder={__('Learn more', 'kinetichub')}
                                onChange={(value) => updateHotspot(selected.key, { linkText: value })}
                                __next40pxDefaultSize
                                __nextHasNoMarginBottom
                            />
                            <div style={{ height: '16px' }} />
                            <ToggleControl
                                label={__('Open in a new tab', 'kinetichub')}
                                checked={selected.newTab}
                                onChange={(value) => updateHotspot(selected.key, { newTab: !!value }, true)}
                                __nextHasNoMarginBottom
                            />
                        </>
                    )}

                    <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e0e0e0' }}>
                        <SelectControl
                            label={customLabel(__('Marker', 'kinetichub'), !!selected.marker)}
                            help={markerLock.hotspotHelp}
                            disabled={markerLock.disabled}
                            value={selected.marker}
                            options={[
                                {
                                    value: '',
                                    /* translators: %s: the name of the option the whole block uses for this setting (a marker style, marker size, button style or callout layout). */
                                    label: sprintf(__('Block default (%s)', 'kinetichub'), MARKER_LABELS[design.markerStyle]),
                                },
                                ...optionsFrom(MARKER_TYPES, MARKER_LABELS),
                            ]}
                            onChange={(value) => updateHotspot(selected.key, { marker: value }, true)}
                            __next40pxDefaultSize
                            __nextHasNoMarginBottom
                        />
                        {selected.marker && (
                            <UseBlockDefault
                                value={MARKER_LABELS[design.markerStyle]}
                                disabled={markerLock.disabled}
                                onClick={() => updateHotspot(selected.key, { marker: '' }, true)}
                            />
                        )}
                        {(selected.marker || design.markerStyle) === 'icon' && (
                            <>
                                <div style={{ height: '16px' }} />
                                <IconPicker
                                    label={customLabel(__('Icon', 'kinetichub'), !!selected.icon)}
                                    name={__('Icon', 'kinetichub')}
                                    value={selected.icon}
                                    disabled={markerLock.disabled}
                                    onChange={(icon) => updateHotspot(selected.key, { icon }, true)}
                                />
                                {selected.icon ? (
                                    <UseBlockDefault
                                        value={ICON_LABELS[design.markerIcon]}
                                        disabled={markerLock.disabled}
                                        onClick={() => updateHotspot(selected.key, { icon: '' }, true)}
                                    />
                                ) : (
                                    <p style={{ margin: '8px 0 0', fontSize: '12px', fontStyle: 'italic', color: '#64748b' }}>
                                        {sprintf(
                                            /* translators: %s: the icon the whole block uses, such as Location pin. */
                                            __('Uses the block\'s icon (%s). Choose one to give this hotspot its own.', 'kinetichub'),
                                            ICON_LABELS[design.markerIcon]
                                        )}
                                    </p>
                                )}
                            </>
                        )}
                        <div style={{ height: '16px' }} />
                        <SelectControl
                            label={customLabel(__('Marker size', 'kinetichub'), !!selected.size)}
                            value={selected.size}
                            options={[
                                {
                                    value: '',
                                    /* translators: %s: the name of the option the whole block uses for this setting (a marker style, marker size, button style or callout layout). */
                                    label: sprintf(__('Block default (%s)', 'kinetichub'), SIZE_LABELS[design.markerSize]),
                                },
                                ...optionsFrom(MARKER_SIZES, SIZE_LABELS),
                            ]}
                            onChange={(value) => updateHotspot(selected.key, { size: value }, true)}
                            __next40pxDefaultSize
                            __nextHasNoMarginBottom
                        />
                        {selected.size && (
                            <UseBlockDefault
                                value={SIZE_LABELS[design.markerSize]}
                                onClick={() => updateHotspot(selected.key, { size: '' }, true)}
                            />
                        )}
                        <div style={{ height: '16px' }} />
                        <ColorLabel
                            label={__('Marker color', 'kinetichub')}
                            help={__('A colour for this marker only. Clear it to use the block\'s marker colour.', 'kinetichub')}
                            isCustom={!!selected.color}
                        />
                        <ColorPalette
                            colors={MARKER_COLORS}
                            value={selected.color || undefined}
                            onChange={(value) => updateHotspot(selected.key, { color: value || '' })}
                            clearable
                        />
                        {selected.color && (
                            <UseBlockDefault
                                value={colorName(blockMarkerColor)}
                                onClick={() => updateHotspot(selected.key, { color: '' }, true)}
                            />
                        )}
                    </div>

                    <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e0e0e0' }}>
                        <TextControl
                            label={labelWithHelp(
                                __('Marker label', 'kinetichub'),
                                __('A short name shown beside the marker on the image, such as a place, a room or a product: what a pin says on a map. It opens the callout, as the marker does. While the block is under 540px wide (phones, narrow columns) labels are not shown, and the callouts and cards name each hotspot instead.', 'kinetichub')
                            )}
                            help={markerLock.labelHelp || __('Optional. A few words read best.', 'kinetichub')}
                            value={selected.label}
                            onChange={(value) => updateHotspot(selected.key, { label: value })}
                            __next40pxDefaultSize
                            __nextHasNoMarginBottom
                        />
                        {(selected.label.trim() || selected.labelSub) && (
                            <>
                                <div style={{ height: '16px' }} />
                                <TextControl
                                    label={__('Label subtitle', 'kinetichub')}
                                    help={__('Optional second line under the label: an address, opening hours or a brief detail.', 'kinetichub')}
                                    value={selected.labelSub}
                                    onChange={(value) => updateHotspot(selected.key, { labelSub: value })}
                                    __next40pxDefaultSize
                                    __nextHasNoMarginBottom
                                />
                            </>
                        )}
                    </div>

                    <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e0e0e0' }}>
                        <RangeControl
                            label={__('Horizontal position (%)', 'kinetichub')}
                            value={selected.x}
                            min={0}
                            max={100}
                            step={0.1}
                            onChange={(value) => updateHotspot(selected.key, { x: clampPercent(value, selected.x) })}
                            __next40pxDefaultSize
                            __nextHasNoMarginBottom
                        />
                        <div style={{ height: '16px' }} />
                        <RangeControl
                            label={__('Vertical position (%)', 'kinetichub')}
                            value={selected.y}
                            min={0}
                            max={100}
                            step={0.1}
                            onChange={(value) => updateHotspot(selected.key, { y: clampPercent(value, selected.y) })}
                            __next40pxDefaultSize
                            __nextHasNoMarginBottom
                        />
                    </div>

                    <HotspotLink clientId={clientId} hotspot={selected} hasImage={!!image} setAttributes={setAttributes} />

                    
                    {/* The seat the Rich callout panel takes in PRO, right under this one. */}
                    <div style={{ marginTop: '16px' }}>
                        <ProNote text={__('Rich callouts: give any hotspot a badge such as NEW or STEP 01, its own picture and a button, so its callout can show a product or a room and send visitors on to buy, book or read more.', 'kinetichub')} />
                    </div>
                    
                </PanelBody>
            )}

            

            <PanelBody title={__('🎨 Presentation', 'kinetichub')} initialOpen={false}>
                <SelectControl
                    label={labelWithHelp(
                        __('Preset', 'kinetichub'),
                        __('Restyles the callouts and the markers\' treatment together. A preset never changes the image, the hotspots or their text, and any marker setting chosen below stays in place.', 'kinetichub')
                    )}
                    value={design.preset}
                    options={optionsFrom(PRESETS, PRESET_LABELS)}
                    onChange={(value) => setAttributes({ preset: value })}
                    __next40pxDefaultSize
                    __nextHasNoMarginBottom
                />
                <div style={{ marginTop: '12px' }}>
                    <InspectorNote text={PRESET_NOTES[design.preset]} />
                </div>
                
                <ProNote text={__('The Cinematic Glass preset: smoked glass with a champagne-lit edge and glowing markers that lock on with a fine ring, for photography-led and premium pages.', 'kinetichub')} />
                
                <SelectControl
                    label={labelWithHelp(
                        __('Callout width', 'kinetichub'),
                        __('How wide a callout is when it floats beside its marker. On a narrow block or a phone the callout becomes a full-width card under the image instead.', 'kinetichub')
                    )}
                    value={design.calloutWidth}
                    options={optionsFrom(CALLOUT_WIDTHS, WIDTH_LABELS)}
                    onChange={(value) => setAttributes({ calloutWidth: value })}
                    __next40pxDefaultSize
                    __nextHasNoMarginBottom
                />
                <div style={{ height: '16px' }} />
                <ToggleControl
                    label={labelWithHelp(
                        __('Mobile Card Rail', 'kinetichub'),
                        __('On phones and in narrow columns (a block under 540px wide), every hotspot gets a card in a row under the image, one card at a time with the next one peeking in. Visitors swipe through the cards or use Previous and Next. Choosing a marker brings its card into view, and the card in view selects its marker, so the two always match. Wider blocks keep their callouts beside the markers.', 'kinetichub')
                    )}
                    help={__('Swipeable cards under the image on narrow screens.', 'kinetichub')}
                    checked={design.cardRail}
                    onChange={(value) => setAttributes({ cardRail: !!value })}
                    __nextHasNoMarginBottom
                />
                {design.cardRail && !isCompact && (
                    <div style={{ marginTop: '12px' }}>
                        <InspectorNote text={__('The rail appears while the block is under 540px wide. To see it here, preview the post at Mobile size or place the block in a narrow column.', 'kinetichub')} />
                    </div>
                )}
                <div style={{ height: '16px' }} />
                <ToggleControl
                    label={labelWithHelp(
                        __('Linked Legend', 'kinetichub'),
                        __('Lists every hotspot under the image, numbered in the order visitors meet them and named by its title. Choosing an entry opens that hotspot exactly as its marker does, and the open hotspot\'s entry stays marked however it was opened: from its marker, a Mobile Card Rail card or a hotspot link. Pointing at an entry highlights its marker on the image. It shows together with the Mobile Card Rail, and at every width unless Show on narrow screens is off.', 'kinetichub')
                    )}
                    help={__('A clickable list of the hotspots under the image.', 'kinetichub')}
                    checked={design.legend}
                    onChange={(value) => setAttributes({ legend: !!value })}
                    __nextHasNoMarginBottom
                />
                {untitledCount > 0 && (
                    <div style={{ marginTop: '12px' }}>
                        <InspectorNote text={sprintf(
                            /* translators: %d: number of hotspots without a title. */
                            _n(
                                '%d hotspot has no title, so the legend lists it by the start of its description.',
                                '%d hotspots have no title, so the legend lists them by the start of their descriptions.',
                                untitledCount,
                                'kinetichub'
                            ),
                            untitledCount
                        )}
                        />
                    </div>
                )}
                {design.legend && (
                    <>
                        <div style={{ height: '16px' }} />
                        <ToggleControl
                            label={__('Show on narrow screens', 'kinetichub')}
                            help={design.legendNarrow
                                ? __('The legend also shows while the block is under 540px wide (phones and narrow columns).', 'kinetichub')
                                : __('Hidden while the block is under 540px wide (phones and narrow columns); wider blocks keep it. Markers, the Mobile Card Rail and hotspot links work as before.', 'kinetichub')}
                            checked={design.legendNarrow}
                            onChange={(value) => setAttributes({ legendNarrow: !!value })}
                            __nextHasNoMarginBottom
                        />
                        {!design.legendNarrow && !design.cardRail && !design.tour && croppedNarrow.length > 0 && (
                            <div style={{ marginTop: '12px' }}>
                                <InspectorNotice>
                                    {sprintf(
                                        /* translators: %s: the hotspots the crop hides on narrow screens, such as "2. Sink, 4. Tap". */
                                        __('On narrow screens the crop hides %s, and without the legend there visitors cannot open them. Show the legend on narrow screens, turn on the Mobile Card Rail, or choose another aspect ratio for narrow screens.', 'kinetichub'),
                                        cropNames(croppedNarrow)
                                    )}
                                </InspectorNotice>
                            </div>
                        )}
                    </>
                )}
                <div style={{ height: '16px' }} />
                <ToggleControl
                    label={labelWithHelp(
                        __('Guided Tour', 'kinetichub'),
                        __('Adds a Start tour button under the image. Visitors then step through the hotspots one at a time, in the order of the Hotspots list, with Previous and Next, and finish or end the tour whenever they like. Each step opens its hotspot exactly as its marker does: its callout, or its card in the Mobile Card Rail. Choosing a marker, legend entry or card during the tour moves the tour to that hotspot. The tour never starts by itself, and a hotspot link opens its hotspot without starting it.', 'kinetichub')
                    )}
                    help={__('A Start tour button that walks visitors through the hotspots.', 'kinetichub')}
                    checked={design.tour}
                    onChange={(value) => setAttributes({ tour: !!value })}
                    __nextHasNoMarginBottom
                />
                {design.tour && (
                    <div style={{ marginTop: '12px' }}>
                        <InspectorNote text={tourSteps.length === 0
                            ? __('The tour appears once a hotspot has a title or a description.', 'kinetichub')
                            : sprintf(
                                /* translators: %d: number of steps in the tour. */
                                _n(
                                    'The tour has %d step, in the order of the Hotspots list. Move a hotspot up or down there to change its step.',
                                    'The tour has %d steps, in the order of the Hotspots list. Move a hotspot up or down there to change its step.',
                                    tourSteps.length,
                                    'kinetichub'
                                ),
                                tourSteps.length
                            )}
                        />
                    </div>
                )}
                
                {/* The seat Annotated Mode and the callout layout and button style take in PRO. */}
                <div style={{ marginTop: '16px' }}>
                    <ProNote text={__('Annotated Mode labels every hotspot beside the image with fine leader lines, so a diagram or floor plan reads at a glance without a click. Four callout layouts, including a picture across the top of the card and an editorial feature, with Solid, Outline or Text buttons.', 'kinetichub')} />
                </div>
                
                
            </PanelBody>

            <PanelBody title={__('🖌️ Callout style', 'kinetichub')} initialOpen={false}>
                <InspectorNote text={__('Starts from the preset. A colour or radius set here replaces only that part of its design; clear it to hand that part back to the preset.', 'kinetichub')} />
                <PanelColorSettings
                    title={__('Callout colors', 'kinetichub')}
                    __experimentalIsRenderedInSidebar
                    enableAlpha
                    colorSettings={[
                        {
                            label: __('Background', 'kinetichub'),
                            value: design.callout.calloutBgColor || undefined,
                            onChange: (value) => setAttributes({ calloutBgColor: value || undefined }),
                        },
                        {
                            label: __('Text', 'kinetichub'),
                            value: design.callout.calloutTextColor || undefined,
                            onChange: (value) => setAttributes({ calloutTextColor: value || undefined }),
                        },
                        {
                            label: __('Title', 'kinetichub'),
                            value: design.callout.calloutTitleColor || undefined,
                            onChange: (value) => setAttributes({ calloutTitleColor: value || undefined }),
                        },
                        {
                            label: __('Accent', 'kinetichub'),
                            value: design.callout.calloutAccentColor || undefined,
                            onChange: (value) => setAttributes({ calloutAccentColor: value || undefined }),
                        },
                        {
                            label: __('Border', 'kinetichub'),
                            value: design.callout.calloutBorderColor || undefined,
                            onChange: (value) => setAttributes({ calloutBorderColor: value || undefined }),
                        },
                    ]}
                />
                <div style={{ margin: '12px 0 16px' }}>
                    <InspectorNote text={accentHelp} />
                </div>
                <RangeControl
                    label={__('Corner radius (px)', 'kinetichub')}
                    help={design.callout.radius === null
                        ? sprintf(
                            /* translators: %d: the preset's corner radius in px. */
                            __('Following the preset (%dpx).', 'kinetichub'),
                            presetCallout.radius
                        )
                        : __('Reset to follow the preset again.', 'kinetichub')}
                    value={design.callout.radius === null ? undefined : design.callout.radius}
                    initialPosition={presetCallout.radius}
                    min={0}
                    max={CALLOUT_RADIUS_MAX}
                    allowReset
                    onChange={(value) => setAttributes({ calloutRadius: typeof value === 'number' ? value : undefined })}
                    __next40pxDefaultSize
                    __nextHasNoMarginBottom
                />
                {contrastIssue && (
                    <div style={{ marginTop: '16px' }}>
                        <InspectorNotice>
                            {sprintf(
                                /* translators: 1: a colour's name (Text, Title or Accent), 2: a contrast ratio such as 2.8. */
                                __('%1$s on this background has a contrast of %2$s:1, below the 4.5:1 small text needs to stay readable. Choose a lighter or darker colour.', 'kinetichub'),
                                contrastIssue.label,
                                contrastIssue.ratio.toFixed(1)
                            )}
                        </InspectorNotice>
                    </div>
                )}
                {hasStyleOverride && (
                    <Button variant="tertiary" onClick={resetCalloutStyle} style={{ marginTop: '12px' }} __next40pxDefaultSize>
                        {__('Reset to the preset\'s style', 'kinetichub')}
                    </Button>
                )}
            </PanelBody>

            <PanelBody title={__('🔘 Markers', 'kinetichub')} initialOpen={false}>
                <SelectControl
                    label={labelWithHelp(
                        __('Marker style', 'kinetichub'),
                        __('Dot is a quiet point. Pulse adds a soft ring that ripples outward to invite a click; it stops on an open marker and stays still for visitors who ask for reduced motion. Number counts the hotspots in list order. Plus makes a quarter turn when opened. Info shows an "i". Icon shows a symbol you choose below, such as a location pin, a price tag or a bed.', 'kinetichub')
                    )}
                    help={markerLock.help}
                    value={markerStyleValue}
                    disabled={markerLock.disabled}
                    options={[
                        {
                            value: '',
                            /* translators: %s: the name of the option the current preset uses for this setting (a marker style or an active treatment). */
                            label: sprintf(__('Preset default (%s)', 'kinetichub'), MARKER_LABELS[presetDefaults.marker]),
                        },
                        ...optionsFrom(MARKER_TYPES, MARKER_LABELS),
                    ]}
                    onChange={(value) => setAttributes({ markerStyle: value || undefined })}
                    __next40pxDefaultSize
                    __nextHasNoMarginBottom
                />
                {!markerLock.disabled && <OverrideNote count={overrides.marker} />}
                {(design.markerStyle === 'icon' || hotspots.some(drawsIcon)) && (
                    <>
                        <div style={{ height: '16px' }} />
                        <IconPicker
                            label={__('Icon', 'kinetichub')}
                            name={__('Icon', 'kinetichub')}
                            help={__('The symbol every Icon marker shows. A single hotspot can choose its own in its panel.', 'kinetichub')}
                            value={design.markerIcon}
                            disabled={markerLock.disabled}
                            onChange={(icon) => setAttributes({ markerIcon: icon })}
                        />
                        {!markerLock.disabled && <OverrideNote count={overrides.icon} />}
                    </>
                )}
                <div style={{ height: '16px' }} />
                <ColorLabel
                    label={__('Marker color', 'kinetichub')}
                    help={__('The accent of every marker: the centre of a Dot or Pulse, the fill of a Number, Plus, Info or Icon badge. Clear it to use the preset\'s colour. A single hotspot can still have its own.', 'kinetichub')}
                />
                <ColorPalette
                    colors={MARKER_COLORS}
                    value={design.markerColor || undefined}
                    onChange={(value) => setAttributes({ markerColor: value || undefined })}
                    clearable
                />
                <OverrideNote count={overrides.color} />
                <div style={{ height: '16px' }} />
                <SelectControl
                    label={__('Marker size', 'kinetichub')}
                    help={__('However small the marker looks, the area that responds to a tap is at least 44px across. Right at the image\'s left or right edge it narrows to the marker itself, so it never sticks out of the picture.', 'kinetichub')}
                    value={design.markerSize}
                    options={optionsFrom(MARKER_SIZES, SIZE_LABELS)}
                    onChange={(value) => setAttributes({ markerSize: value })}
                    __next40pxDefaultSize
                    __nextHasNoMarginBottom
                />
                <OverrideNote count={overrides.size} />
                <div style={{ height: '16px' }} />
                <SelectControl
                    label={__('Marker size on narrow screens', 'kinetichub')}
                    help={design.markerSizeNarrow === 'auto'
                        ? __('While the block is under 540px wide (phones and narrow columns), Medium and Large markers are drawn at a compact 30px, so a small image stays visible. Small markers keep their size. Numbers, icons, colours and the 44px tap area stay as they are.', 'kinetichub')
                        : __('Markers keep the size above at every width.', 'kinetichub')}
                    value={design.markerSizeNarrow}
                    options={[
                        { value: 'auto', label: __('Auto (compact)', 'kinetichub') },
                        { value: '', label: __('Same as desktop', 'kinetichub') },
                    ]}
                    onChange={(value) => setAttributes({ markerSizeNarrow: value || undefined })}
                    __next40pxDefaultSize
                    __nextHasNoMarginBottom
                />
                <div style={{ height: '16px' }} />
                <SelectControl
                    label={labelWithHelp(
                        __('Active state', 'kinetichub'),
                        __('How the marker of the open callout stands out. Halo rings it in its own colour, Grow enlarges it, Invert swaps its colours.', 'kinetichub')
                    )}
                    value={activeStyleValue}
                    options={[
                        {
                            value: '',
                            /* translators: %s: the name of the option the current preset uses for this setting (a marker style or an active treatment). */
                            label: sprintf(__('Preset default (%s)', 'kinetichub'), ACTIVE_LABELS[presetDefaults.active]),
                        },
                        ...optionsFrom(ACTIVE_STYLES, ACTIVE_LABELS),
                    ]}
                    onChange={(value) => setAttributes({ activeStyle: value || undefined })}
                    __next40pxDefaultSize
                    __nextHasNoMarginBottom
                />
                <div style={{ height: '16px' }} />
                <SelectControl
                    label={labelWithHelp(
                        __('Label style', 'kinetichub'),
                        __('How marker labels look: Floating is a small card in the callout\'s colours, pointing at its marker. Outline is a flatter plate edged in the marker\'s colour. Minimal is just the words, with a soft shadow to keep them readable on the photo. A hotspot gets a label in its own panel (Marker label).', 'kinetichub')
                    )}
                    help={markerLock.labelStyleHelp || (labelClasses.length
                        ? undefined
                        : __('No hotspot has a marker label yet. Add one in a hotspot\'s panel to show its name beside the marker.', 'kinetichub'))}
                    value={design.labelStyle}
                    options={optionsFrom(LABEL_STYLES, LABEL_STYLE_LABELS)}
                    onChange={(value) => setAttributes({ labelStyle: value })}
                    __next40pxDefaultSize
                    __nextHasNoMarginBottom
                />
            </PanelBody>

            <PanelBody title={__('✨ Smart Addons', 'kinetichub')} initialOpen={false}>
                <ToggleControl
                    label={labelWithHelp(
                        __('Active Focus', 'kinetichub'),
                        __('Makes the open hotspot the clear centre of attention. Its marker keeps its Active state (Halo, Grow or Invert) and gains a fine ring that settles in around it.', 'kinetichub')
                    )}
                    checked={design.addons.focus}
                    onChange={(value) => setAddon('activeFocus', !!value, true)}
                    __nextHasNoMarginBottom
                />
                {design.addons.focus && (
                    <AddonSettings>
                        <ToggleControl
                            label={__('Soften other markers', 'kinetichub')}
                            help={__('While a callout is open the other markers step back a little. They stay visible and clickable, and return to full strength under the pointer or keyboard focus.', 'kinetichub')}
                            checked={design.addons.focusSoften}
                            onChange={(value) => setAttributes({ focusSoften: !!value })}
                            __nextHasNoMarginBottom
                        />
                    </AddonSettings>
                )}

                <div style={ADDON_DIVIDER} />

                <ToggleControl
                    label={labelWithHelp(
                        __('Discovery Pulse', 'kinetichub'),
                        __('When the image first comes into view, each marker gives one short pulse in turn, so visitors see what there is to explore. It plays once, never opens a callout, and is skipped for visitors who ask for reduced motion.', 'kinetichub')
                    )}
                    checked={design.addons.discovery}
                    onChange={(value) => {
                        setAttributes({ discoveryPulse: !!value });

                        if (value) {
                            playDiscovery();
                        }
                    }}
                    __nextHasNoMarginBottom
                />
                {design.addons.discovery && (
                    <AddonSettings>
                        <SelectControl
                            label={__('Intensity', 'kinetichub')}
                            value={design.addons.discoveryIntensity}
                            options={optionsFrom(DISCOVERY_INTENSITIES, INTENSITY_LABELS)}
                            onChange={(value) => {
                                setAttributes({ discoveryIntensity: value });
                                playDiscovery();
                            }}
                            __next40pxDefaultSize
                            __nextHasNoMarginBottom
                        />
                        <div style={{ height: '8px' }} />
                        <Button variant="secondary" size="compact" disabled={!hotspots.length} onClick={playDiscovery}>
                            {__('Replay on the canvas', 'kinetichub')}
                        </Button>
                    </AddonSettings>
                )}

                
                {/* The seat the three PRO addons take, after the same divider. */}
                <div style={ADDON_DIVIDER} />
                <ProNote text={__('Focus Camera glides in to frame each hotspot as it opens and turns the Guided Tour into a cinematic walk-through. Reactive Spotlight dims the photograph around the open hotspot, and Connector Draw draws a fine line from the marker to its callout.', 'kinetichub')} />
                

                

                {showsOnOpen && !selected && hotspots.length > 0 && (
                    <div style={{ marginTop: '16px' }}>
                        <InspectorNote text={__('Select a hotspot to see these effects on its open callout.', 'kinetichub')} />
                    </div>
                )}
            </PanelBody>
        </InspectorControls>
    );

    if (!image) {
        return (
            <>
                {inspector}
                <div {...blockProps}>
                    <MediaPlaceholder
                        icon={mapMarker}
                        labels={{
                            title: __('Kinetic Image Hotspot', 'kinetichub'),
                            instructions: __('Choose an image, then place hotspots on it to explain what it shows.', 'kinetichub'),
                        }}
                        onSelect={onSelectImage}
                        accept="image/*"
                        allowedTypes={['image']}
                    />
                </div>
            </>
        );
    }

    let hint = '';

    if (isSelected && isAdding) {
        hint = __('Click the image to place the hotspot. Escape cancels.', 'kinetichub');
    } else if (isSelected && hotspots.length === 0) {
        hint = __('Choose “Add hotspot” in the toolbar, then click the image.', 'kinetichub');
    }

    return (
        <>
            <BlockControls group="block">
                <ToolbarButton icon={mapMarker} isPressed={isAdding} onClick={() => setIsAdding(!isAdding)}>
                    {__('Add hotspot', 'kinetichub')}
                </ToolbarButton>
            </BlockControls>
            <BlockControls group="other">
                <MediaReplaceFlow
                    mediaId={image.id || undefined}
                    mediaURL={image.url}
                    allowedTypes={['image']}
                    accept="image/*"
                    onSelect={onSelectImage}
                    name={__('Replace', 'kinetichub')}
                />
            </BlockControls>

            {inspector}

            <div {...blockProps}>
                <div className="kh-hs-stage" style={{ ...design.stageStyle, ...stage.style, ...narrowStageStyle }} ref={stageRef}>
                    {/* Clicks here only place a hotspot while placing; the markers carry the keyboard interaction. */}
                    { /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
                    <div className="kh-hs-media" ref={mediaRef} onClick={onMediaClick}>
                        <img
                            className="kh-hs-img"
                            src={image.url}
                            alt={altText}
                            width={image.width || undefined}
                            height={image.height || undefined}
                            draggable={false}
                            onLoad={() => setImageTick((tick) => tick + 1)}
                        />
                        
                    </div>

                    

                    {hotspots.map((hotspot, order) => {
                        const marker = resolveMarker(hotspot, design, order, stage);
                        const number = numbers.get(hotspot.key);
                        const isCurrent = isSelected && hotspot.key === selectedKey;
                        let name = hotspot.title.trim() || __('Untitled hotspot', 'kinetichub');

                        // A labelled marker's name starts with the words it shows, as on the page.
                        if (marker.label && marker.label.text.toLowerCase() !== hotspot.title.trim().toLowerCase()) {
                            name = marker.label.text;

                            if (hotspot.title.trim()) {
                                /* translators: 1: a marker's label (and the line under it), 2: the title of what it opens. */
                                name = sprintf(__('%1$s: %2$s', 'kinetichub'), marker.label.text, hotspot.title.trim());
                            }
                        }

                        return (
                            <Fragment key={hotspot.key}>
                                <button
                                    type="button"
                                    ref={(node) => {
                                        if (node) {
                                            markerRefs.current.set(hotspot.key, node);
                                        } else {
                                            markerRefs.current.delete(hotspot.key);
                                        }
                                    }}
                                    className={[
                                        marker.className,
                                        isCurrent ? 'is-active is-selected' : '',
                                        number ? '' : 'is-empty',
                                        draggingKey === hotspot.key ? 'is-dragging' : '',
                                    ].filter(Boolean).join(' ')}
                                    style={marker.style}
                                    aria-pressed={isCurrent}
                                    aria-label={sprintf(
                                        /* translators: 1: position of the hotspot in the list, 2: its title. */
                                        __('Hotspot %1$d: %2$s', 'kinetichub'),
                                        order + 1,
                                        name
                                    )}
                                    aria-describedby={instructionsId}
                                    onPointerDown={(event) => onMarkerPointerDown(event, hotspot)}
                                    onPointerMove={onMarkerPointerMove}
                                    onPointerUp={(event) => endDrag(event, true)}
                                    onPointerCancel={(event) => endDrag(event, false)}
                                    onLostPointerCapture={(event) => endDrag(event, false)}
                                    onClick={() => setSelectedKey(hotspot.key)}
                                    data-kh-hs-key={hotspot.key}
                                >
                                    <span className="kh-hs-marker-face" aria-hidden="true">
                                        <MarkerGlyph type={marker.type} number={number} icon={marker.icon} />
                                    </span>
                                    {marker.label && (
                                        <span className="kh-hs-marker-label" aria-hidden="true">
                                            <span className="kh-hs-marker-label-text">{marker.label.text}</span>
                                            {marker.label.sub && <span className="kh-hs-marker-label-sub">{marker.label.sub}</span>}
                                        </span>
                                    )}
                                </button>
                                {showPreview && hotspot.key === selectedKey && !railShown && (
                                    <CalloutPreview
                                        hotspot={hotspot}
                                        design={design}
                                        position={order + 1}
                                        number={number}
                                        calloutRef={calloutRef}
                                    />
                                )}
                            </Fragment>
                        );
                    })}

                    {/*
                      * Guided Tour bar, as render.php prints it, at rest or on the selected
                      * hotspot's step; a preview, so hidden from assistive technology. Its
                      * buttons select hotspots (pointer only, like the cards: the Hotspots
                      * panel's list is the keyboard way).
                      */}
                    {tourSteps.length > 0 && (
                        <div
                            className="kh-hs-tour"
                            aria-hidden="true"
                            ref={tourRef}
                            style={{ '--kh-hs-tour-n': tourSteps.length, '--kh-hs-tour-i': tourIndex + 1 }}
                        >
                            {tourIndex < 0 ? (
                                // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                                <span className="kh-hs-tour-start" onClick={() => selectFromPreview(tourSteps[0].key)}>
                                    <span className="kh-hs-tour-icon"><TourPlay /></span>
                                    <span className="kh-hs-tour-label">{__('Start tour', 'kinetichub')}</span>
                                    {' '}
                                    <span className="kh-hs-tour-total">
                                        {sprintf(
                                            /* translators: %d: how many steps the tour has. */
                                            _n('%d step', '%d steps', tourSteps.length, 'kinetichub'),
                                            tourSteps.length
                                        )}
                                    </span>
                                </span>
                            ) : (
                                <div className="kh-hs-tour-nav">
                                    <p className="kh-hs-tour-status">
                                        {sprintf(
                                            /* translators: 1: the step the visitor is on, 2: how many steps the tour has. */
                                            __('Step %1$d of %2$d', 'kinetichub'),
                                            tourIndex + 1,
                                            tourSteps.length
                                        )}
                                    </p>
                                    <span className="kh-hs-tour-progress" />
                                    <div className="kh-hs-tour-controls">
                                        {!tourLast && (
                                            // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                                            <span className="kh-hs-tour-end" onClick={() => setSelectedKey(null)}>{__('End tour', 'kinetichub')}</span>
                                        )}
                                        { /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
                                        <span
                                            className="kh-hs-tour-btn kh-hs-tour-prev"
                                            aria-disabled={tourIndex === 0 ? 'true' : 'false'}
                                            onClick={() => stepTour(-1)}
                                        >
                                            <RailChevron path={RAIL_CHEVRONS.prev} />
                                        </span>
                                        {tourLast ? (
                                            // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                                            <span className="kh-hs-tour-finish" onClick={() => setSelectedKey(null)}>
                                                <TourCheck />
                                                <span>{__('Finish', 'kinetichub')}</span>
                                            </span>
                                        ) : (
                                            // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                                            <span className="kh-hs-tour-btn kh-hs-tour-next" onClick={() => stepTour(1)}>
                                                <RailChevron path={RAIL_CHEVRONS.next} />
                                            </span>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Mobile Card Rail, as render.php prints it; a preview, so hidden from assistive technology. */}
                    {railShown && (
                        <div className="kh-hs-rail" aria-hidden="true">
                            <div className="kh-hs-rail-frame">
                                <ul className="kh-hs-rail-track" ref={railTrackRef}>
                                    {railHotspots.map((hotspot) => (
                                        <li className="kh-hs-rail-item" key={hotspot.key}>
                                            <CalloutPreview
                                                card
                                                hotspot={hotspot}
                                                design={design}
                                                position={hotspots.indexOf(hotspot) + 1}
                                                number={numbers.get(hotspot.key)}
                                                isCurrent={showPreview && hotspot.key === selectedKey}
                                                onSelect={() => selectFromPreview(hotspot.key)}
                                                calloutRef={(node) => {
                                                    if (node) {
                                                        cardRefs.current.set(hotspot.key, node);
                                                    } else {
                                                        cardRefs.current.delete(hotspot.key);
                                                    }
                                                }}
                                            />
                                        </li>
                                    ))}
                                </ul>
                                {railHotspots.length > 1 && (
                                    <div className="kh-hs-rail-bar" style={{ '--kh-hs-rail-n': railHotspots.length, '--kh-hs-rail-i': railIndex }}>
                                        <p className="kh-hs-rail-count">
                                            <span className="kh-hs-rail-now">{formatIndex(railIndex + 1)}</span>
                                            <span className="kh-hs-rail-total">{` / ${formatIndex(railHotspots.length)}`}</span>
                                        </p>
                                        <span className="kh-hs-rail-progress" />
                                        <div className="kh-hs-rail-nav">
                                            {['prev', 'next'].map((direction) => (
                                                // Pointer only, like the cards: the Inspector list is the keyboard way.
                                                // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                                                <span
                                                    key={direction}
                                                    className={`kh-hs-rail-btn kh-hs-rail-${direction}`}
                                                    aria-disabled={(direction === 'prev' ? railIndex === 0 : railIndex === railHotspots.length - 1) ? 'true' : 'false'}
                                                    onClick={() => stepRail(direction === 'prev' ? -1 : 1)}
                                                >
                                                    <RailChevron path={RAIL_CHEVRONS[direction]} />
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Linked Legend, as render.php prints it; a preview, so hidden from assistive technology. */}
                    {legendHotspots.length > 0 && (
                        <ul className="kh-hs-legend" aria-hidden="true">
                            {legendHotspots.map((hotspot) => (
                                <li className="kh-hs-legend-item" key={hotspot.key}>
                                    {/* Pointer only, like the cards: the Hotspots panel's list is the keyboard way. */}
                                    { /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
                                    <span
                                        className={`kh-hs-legend-btn${showPreview && hotspot.key === selectedKey ? ' is-active' : ''}`}
                                        style={hotspot.color ? { '--kh-hs-accent': hotspot.color, '--kh-hs-on-accent': contrastColor(hotspot.color) } : undefined}
                                        onClick={() => selectFromPreview(hotspot.key)}
                                    >
                                        <span className="kh-hs-legend-num">{numbers.get(hotspot.key)}</span>
                                        <span className="kh-hs-legend-label">{legendLabel(hotspot)}</span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}

                    {hint && <div className="kh-hs-editor-hint">{hint}</div>}
                </div>
                <p id={instructionsId} className="kh-hs-sr">
                    {__('Drag to move, or use the arrow keys. Delete removes the hotspot.', 'kinetichub')}
                </p>
            </div>
        </>
    );
};

registerBlockType(metadata.name, withInserterPreview(metadata.name, {
    edit: Edit,
    save: () => null,
}));
