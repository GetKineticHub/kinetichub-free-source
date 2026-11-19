/**
 * Kinetic Image Hotspot - Callout Placement
 *
 * Shared by the editor preview and the frontend runtime, so a callout lands
 * in the same place in both.
 *
 * Two layouts, chosen by the block's own width rather than the viewport's:
 *
 * - Anchored (block at least COMPACT_BELOW wide): the open callout floats
 *   beside its marker. The stylesheet puts it at the marker's percentage
 *   position; placeCallout() picks a side and an offset, and the result is
 *   written as two custom properties. Nothing else moves.
 * - Compact (narrower): the stylesheet docks the open callout as a card in
 *   the normal flow below the image, so there is nothing to place.
 *
 * Placement runs only when a callout opens, when its content changes in the
 * editor, or when the block is resized while one is open. It reads layout
 * once and writes once; nothing here runs while idle.
 *
 * Everything is placed from one point, the open marker's, as markerAnchor()
 * measures it on screen. The callout and the connector therefore stay with
 * the marker wherever it is drawn, without this file knowing how it got
 * there (see geometry.js for how image points map onto the frame).
 */

// Below this block width the open callout docks under the image instead of floating.
export const COMPACT_BELOW = 540;

// Space between the marker's edge and the callout, and between the callout and a boundary.
export const GAP = 10;
const EDGE = 8;

// Tried in this order; the first one that fits wins.
const PLACEMENTS = ['top', 'bottom', 'right', 'left'];

const clamp = (value, min, max) => (max < min ? min : Math.min(max, Math.max(min, value)));

// How far a rectangle sticks out of a boundary, summed over its four sides.
const overflow = (rect, bounds) => Math.max(0, bounds.left - rect.left)
    + Math.max(0, rect.left + rect.width - bounds.right)
    + Math.max(0, bounds.top - rect.top)
    + Math.max(0, rect.top + rect.height - bounds.bottom);

// Layout rounds boxes to 1/64px: a measured centre this close (px) to the stored point is that point.
const ANCHOR_TOLERANCE = 0.1;

/**
 * Where a marker's point is, in px from the image box's top-left corner:
 * the point its callout and connector are placed from.
 *
 * The marker is measured rather than worked out from its percentages. The
 * stylesheet centres the marker's box on its point and never transforms
 * that box (only the face inside it), so the box's centre on screen is the
 * point, however it got there: from the stored percentages, as for every
 * block today, or projected onto a cropped or moving photograph later. The
 * stylesheet anchors the callout at the same point; whatever repositions a
 * marker must reposition its callout the same way.
 *
 * Layout rounds the measured box to 1/64px. While its centre agrees with
 * the stored percentages to within ANCHOR_TOLERANCE, the exact percentage
 * point is returned instead, so a marker drawn where its percentages put it
 * is placed exactly as it always was.
 *
 * @param {DOMRect}     box    The image box's client rect.
 * @param {HTMLElement} marker The marker.
 * @param {number}      x      Stored X, 0-100.
 * @param {number}      y      Stored Y, 0-100.
 * @return {{x: number, y: number}|null} The point, or null for a marker that is not displayed.
 */
export const markerAnchor = (box, marker, x, y) => {
    if (!marker.getClientRects().length) {
        return null;
    }

    const rect = marker.getBoundingClientRect();
    const stored = { x: (x / 100) * box.width, y: (y / 100) * box.height };
    const measured = { x: rect.left + rect.width / 2 - box.left, y: rect.top + rect.height / 2 - box.top };

    return Math.abs(measured.x - stored.x) <= ANCHOR_TOLERANCE && Math.abs(measured.y - stored.y) <= ANCHOR_TOLERANCE
        ? stored
        : measured;
};

/**
 * Choose where an open, anchored callout goes.
 *
 * The callout prefers to stay over the image; when it cannot, it may leave
 * the image but should stay inside the visible viewport. Each side is tried
 * with the callout slid along the marker's edge to keep it inside those
 * bounds, and the side that sticks out least wins (viewport overflow weighs
 * four times image overflow; a tie keeps the earlier side).
 *
 * @param {Object}      args
 * @param {HTMLElement} args.media   The image box the percentages refer to.
 * @param {HTMLElement} args.marker  The open marker.
 * @param {HTMLElement} args.callout The open callout (rendered, not hidden).
 * @param {number}      args.x       Marker X, 0-100 (as stored).
 * @param {number}      args.y       Marker Y, 0-100 (as stored).
 * @param {number}      args.gap     Space between the marker's edge and the callout.
 * @param {number}      args.floor   Client y the callout should stay above, like the
 *                                   viewport's bottom: the top of controls under the
 *                                   image (the Guided Tour bar), or over it when the
 *                                   bar floats. None by default.
 * @param {Object|null} args.at      The marker's point, px from the image box's top-left,
 *                                   when that is not where the marker is drawn now: where
 *                                   the Focus Camera (PRO) is taking it. Measured by default.
 * @return {Object|null} { placement, tx, ty, width, height, anchor }: the side, the offset from
 *                       the marker point in px, the callout's size, and the markerAnchor() point
 *                       it was placed from. Null for a marker that is not displayed.
 */
export const placeCallout = ({ media, marker, callout, x, y, gap = GAP, floor = Infinity, at = null }) => {
    const view = media.ownerDocument.defaultView;
    const root = media.ownerDocument.documentElement;
    const box = media.getBoundingClientRect();
    const anchor = at || markerAnchor(box, marker, x, y);

    if (!anchor) {
        return null;
    }

    const width = callout.offsetWidth;
    const height = callout.offsetHeight;
    const face = marker.querySelector('.kh-hs-marker-face') || marker;
    const reach = face.offsetWidth / 2 + gap;

    const px = box.left + anchor.x;
    const py = box.top + anchor.y;

    const viewport = {
        left: EDGE,
        top: EDGE,
        right: root.clientWidth - EDGE,
        bottom: Math.min(view.innerHeight, floor) - EDGE,
    };
    const image = {
        left: Math.max(box.left, 0) + EDGE,
        top: Math.max(box.top, 0) + EDGE,
        right: Math.min(box.right, root.clientWidth) - EDGE,
        bottom: Math.min(box.bottom, view.innerHeight, floor) - EDGE,
    };

    // Slide within the image when the callout fits across it, otherwise within the viewport.
    const across = width <= image.right - image.left ? image : viewport;
    const along = height <= image.bottom - image.top ? image : viewport;

    let best = null;

    PLACEMENTS.forEach((placement) => {
        const rect = { width, height, left: 0, top: 0 };

        if (placement === 'top' || placement === 'bottom') {
            rect.left = clamp(px - width / 2, across.left, across.right - width);
            rect.top = placement === 'top' ? py - reach - height : py + reach;
        } else {
            rect.top = clamp(py - height / 2, along.top, along.bottom - height);
            rect.left = placement === 'left' ? px - reach - width : px + reach;
        }

        const score = overflow(rect, viewport) * 4 + overflow(rect, image);

        if (!best || score < best.score) {
            best = { placement, score, rect };
        }
    });

    return {
        placement: best.placement,
        tx: Math.round(best.rect.left - px),
        ty: Math.round(best.rect.top - py),
        width,
        height,
        anchor,
    };
};

/**
 * Write a placement onto the callout.
 *
 * @param {HTMLElement} callout Callout element.
 * @param {Object}      result  placeCallout() result.
 */
export const applyPlacement = (callout, result) => {
    callout.style.setProperty('--kh-hs-tx', `${result.tx}px`);
    callout.style.setProperty('--kh-hs-ty', `${result.ty}px`);
    callout.setAttribute('data-placement', result.placement);
};

/**
 * Remove a placement (compact layout, or a closed callout).
 *
 * @param {HTMLElement} callout Callout element.
 */
export const clearPlacement = (callout) => {
    callout.style.removeProperty('--kh-hs-tx');
    callout.style.removeProperty('--kh-hs-ty');
    callout.removeAttribute('data-placement');
};

/**
 * Read a marker's percentage position from its inline custom properties.
 *
 * @param {HTMLElement} marker Marker element.
 * @return {{x: number, y: number}} Position, 0-100.
 */
export const readPosition = (marker) => ({
    x: parseFloat(marker.style.getPropertyValue('--kh-hs-x')) || 0,
    y: parseFloat(marker.style.getPropertyValue('--kh-hs-y')) || 0,
});


