/**
 * Kinetic Scroll Divider - editor presentation (1.4.0 M5).
 *
 * The class list, CSS custom properties and markup the editor draws for a
 * divider, mirroring render.php. The canvas preview (index.js) and the Quick
 * Preset tiles (preset-art.js) both use it, so a tile is the block's real
 * rendering, styled by the block's own stylesheet. Moved here unchanged from
 * index.js: the class order, the FREE values and the PRO overrides are the
 * ones the 1.3.0 editor used, and a straight line adds no new class.
 *
 * Edition separation is build-time, as everywhere: the PRO reads are
 * not part of the FREE build, so the FREE editor draws a stored PRO value the way
 * the FREE frontend renders it.
 */
import { __ } from '@wordpress/i18n';

/*
 * The curated center icons. kinetichub_sd_center_icon_svg() in render.php draws
 * the same shapes on the frontend, so keep the two lists in step.
 */
const CENTER_ICON_SHAPES = {
    diamond: <path d="M12 3 21 12 12 21 3 12Z" />,
    sparkle: <path d="M12 3c.6 4.8 4.2 8.4 9 9-4.8.6-8.4 4.2-9 9-.6-4.8-4.2-8.4-9-9 4.8-.6 8.4-4.2 9-9Z" />,
    star: <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />,
    dot: <circle cx="12" cy="12" r="4.5" fill="currentColor" />,
    heart: <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />,
    chevron: <polyline points="6 9 12 15 18 9" />,
    leaf: <><path d="M6 21c0-1 .2-2 .6-3" /><path d="M6.6 18C5 12 9 5 19 4c.5 9.5-5 15-12.4 14Z" /><path d="M6.6 18c2.4-4 5.4-7 9-9" /></>,
    asterisk: <path d="M12 4v16M5.07 8l13.86 8M5.07 16l13.86-8" />,
    ornament: <><path d="M12 9.5 14.5 12 12 14.5 9.5 12Z" /><path d="M9.5 12C6.5 12 4.5 10.2 4.5 8.6 4.5 7.4 5.6 6.8 6.6 7.4" /><path d="M9.5 12C6.5 12 4.5 13.8 4.5 15.4c0 1.2 1.1 1.8 2.1 1.2" /><path d="M14.5 12c3 0 5-1.8 5-3.4 0-1.2-1.1-1.8-2.1-1.2" /><path d="M14.5 12c3 0 5 1.8 5 3.4 0 1.2-1.1 1.8-2.1 1.2" /></>,
    'arrow-down-circle': <><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8.5 12.5 12 16l3.5-3.5" /></>,
};

/** The Icon select's options, in the order the Inspector lists them. */
export const centerIconOptions = () => [
    { label: __('Diamond', 'kinetichub'), value: 'diamond' },
    { label: __('Sparkle', 'kinetichub'), value: 'sparkle' },
    { label: __('Star', 'kinetichub'), value: 'star' },
    { label: __('Dot', 'kinetichub'), value: 'dot' },
    { label: __('Heart', 'kinetichub'), value: 'heart' },
    { label: __('Chevron Down', 'kinetichub'), value: 'chevron' },
    { label: __('Leaf', 'kinetichub'), value: 'leaf' },
    { label: __('Asterisk', 'kinetichub'), value: 'asterisk' },
    { label: __('Ornament', 'kinetichub'), value: 'ornament' },
    { label: __('Arrow Down (Circle)', 'kinetichub'), value: 'arrow-down-circle' },
];

export const renderCenterIcon = (icon) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {Object.prototype.hasOwnProperty.call(CENTER_ICON_SHAPES, icon) ? CENTER_ICON_SHAPES[icon] : CENTER_ICON_SHAPES.diamond}
    </svg>
);

// Same ranges and integer truncation as render.php, so the preview cannot drift from the frontend.
const clampPx = (value, min, max, fallback) => Math.trunc(Math.min(max, Math.max(min, Number.isFinite(value) ? value : fallback)));

/**
 * How the editor draws a divider with these attributes.
 *
 * @param {Object} attributes The block's attributes.
 * @return {Object} { classes, style, centerMode, centerText, centerIcon, lineType, scrollTether, centerBadge }
 *                  (+ the line shape in the PRO build):
 *                  `classes` already includes `is-animated` (the editor shows the finished line).
 */
export const getPresentation = (attributes) => {
    const {
        lineColor, lineOpacity, thickness, widthPercent, duration,
        alignment, borderStyle, animStyle, visibility, spacingPreset,
        glowEffect, glowIntensity,
        maxWidthPx, triggerOffset, mobileBehavior, mobileWidthPercent,
        reducedMotionBehavior, glowColorMode, staticOnMobile,
        lineType, gradientColor, scrollTether, easingMode, opacityCurve,
        centerMode, centerIcon, centerIconSize, centerText, centerTextSize,
        centerTextUppercase, centerColor, centerGap,
        centerBadge, centerBadgeColor, centerBadgePadding, centerBadgeRadius
    } = attributes;

    /* --- Center element: mirrors render.php, where a text center without text stays the plain divider --- */
    const trimmedCenterText = typeof centerText === 'string' ? centerText.trim() : '';
    let editorCenterMode = ['icon', 'text'].includes(centerMode) ? centerMode : 'none';
    if (editorCenterMode === 'text' && trimmedCenterText === '') {
        editorCenterMode = 'none';
    }
    const hasCenter = editorCenterMode !== 'none';
    let editorCenterBadge = 'none';

    /* --- MASTER-safe editor variable defaults (FREE values) --- */
    let editorLineType = 'solid';
    let editorOpacityCurve = 'soft';
    let editorScrollTether = 'trigger';
    let editorEasingMode = 'smooth';
    let editorGlowIntensity = 'low';
    let editorGlowColorMode = 'same';
    let editorMobileBehavior = 'same';
    let editorReducedMotionBehavior = 'static';
    let editorStaticOnMobile = false;
    let editorMaxWidthPx = 0;
    let editorTriggerOffset = 0;

    

    const cssVars = {
        '--kh-div-c': lineColor || '#10b981',
        '--kh-div-o': lineOpacity,
        '--kh-div-h': `${thickness}px`,
        '--kh-div-w': `${widthPercent}%`,
        '--kh-div-dur': `${duration}s`,
    };

    

    if (hasCenter) {
        cssVars['--kh-div-center-gap'] = `${clampPx(centerGap, 0, 64, 16)}px`;
        cssVars['--kh-div-center-size'] = editorCenterMode === 'icon'
            ? `${clampPx(centerIconSize, 12, 64, 20)}px`
            : `${clampPx(centerTextSize, 11, 40, 14)}px`;
        if (centerColor) {
            cssVars['--kh-div-center-c'] = centerColor;
        }

        
    }

    const classes = [
        'kh-scroll-divider-container',
        'is-animated',
        `align-${alignment}`,
        `anim-${animStyle}`,
        `style-${borderStyle}`,
        `space-${spacingPreset || 'normal'}`,
        `type-${editorLineType}`,
        `curve-${editorOpacityCurve}`,
        `vis-${visibility}`,
        `tether-${editorScrollTether}`,
        `easing-${editorEasingMode}`,
        glowEffect ? `has-glow glow-${editorGlowIntensity} glow-mode-${editorGlowColorMode}` : '',
        `mob-${editorMobileBehavior}`,
        editorStaticOnMobile ? 'mob-static' : '',
        `rm-${editorReducedMotionBehavior}`,
        hasCenter ? `has-center center-${editorCenterMode}` : '',
        hasCenter && editorCenterMode === 'text' && centerTextUppercase ? 'center-upper' : '',
        hasCenter && editorCenterBadge !== 'none' ? `center-badge-${editorCenterBadge}` : '',
    ].filter(Boolean);

    const result = {
        classes,
        style: cssVars,
        centerMode: editorCenterMode,
        centerText: trimmedCenterText,
        centerIcon,
        lineType: editorLineType,
        scrollTether: editorScrollTether,
        centerBadge: editorCenterBadge,
    };

    

    return result;

};

/**
 * The divider's inner markup, as render.php prints it.
 *
 * @param {Object}  props
 * @param {Object}  props.presentation getPresentation() result.
 * @param {boolean} props.selected     Selected in the editor: the plain track shows a dashed outline.
 */
export const DividerInner = ({ presentation, selected = false }) => (
    presentation.centerMode !== 'none' ? (
        <div className="kh-divider-split">
            <div className="kh-divider-track kh-divider-track-start">
                <div className="kh-divider-line"></div>
            </div>
            {presentation.centerMode === 'icon' ? (
                <span className="kh-divider-center kh-divider-center-icon">{renderCenterIcon(presentation.centerIcon)}</span>
            ) : (
                <span className="kh-divider-center kh-divider-center-text" dir="auto">{presentation.centerText}</span>
            )}
            <div className="kh-divider-track kh-divider-track-end">
                <div className="kh-divider-line"></div>
            </div>
        </div>
    ) : (
        <div className="kh-divider-track" style={{ border: selected ? '1px dashed #cbd5e1' : 'none' }}>
            <div className="kh-divider-line"></div>
        </div>
    )
);
