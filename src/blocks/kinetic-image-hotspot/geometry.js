/**
 * Kinetic Image Hotspot - Image Geometry
 *
 * Pure functions that relate the stored hotspot coordinates to the box the
 * photograph is drawn in. No DOM, no WordPress, no state: the same input
 * always gives the same output. render.php has a twin of each function the
 * server needs (kinetichub_hs_aspect_ratio(), _image_plane(),
 * _image_to_frame(), _is_off_crop()), written operation for operation in the
 * same order, so both sides compute the same doubles.
 *
 * Coordinate spaces
 *
 * - Image space is what is stored. A hotspot's `x` / `y` are percentages of
 *   the whole natural image, 0-100, measured from its top-left corner with
 *   y pointing down. They are physical: a right-to-left page never flips
 *   them.
 * - Frame space is the box the block draws the photograph in (.kh-hs-media);
 *   markers, callouts and the connector are laid out over it. Positions are
 *   percentages of the frame, 0-100, from its top-left corner. A frame
 *   percentage times the frame's size in px is a px offset from that corner,
 *   which is what placement.js works in.
 * - The image plane joins the two: the rectangle the whole image covers, in
 *   frame percentages, { x, y, width, height }. It may be larger than the
 *   frame (cover crops) or smaller (contain leaves empty bands).
 *
 * Fits
 *
 * - natural: the frame takes the image's own shape, so the plane is the
 *   frame itself, { 0, 0, 100, 100 }, and a frame point is the image point.
 *   It is the Image fit setting's default (hotspot-model.js resolveStage(),
 *   render.php kinetichub_hs_stage(); style.scss IMAGE STAGE draws the
 *   other two with the same maths).
 * - cover: the image is scaled until it fills the frame. The axis on which
 *   the image is relatively longer overflows and is cropped.
 * - contain: the image is scaled until it fits inside the frame. The axis on
 *   which the image is relatively shorter leaves empty space.
 *
 * With R = image width / height and F = frame width / height, the plane's
 * size in frame percentages is:
 *
 *   cover,   R > F:   width 100 * R / F,  height 100
 *   cover,   R <= F:  width 100,          height 100 * F / R
 *   contain, R > F:   width 100,          height 100 * F / R
 *   contain, R <= F:  width 100 * R / F,  height 100
 *
 * Focal point: an image point, in image percentages (0-100, default 50/50),
 * that shares out the leftover space the way CSS object-position does --
 * the focal point's position within the image becomes its position within
 * the frame, so it is always in view:
 *
 *   plane.x = (100 - plane.width) * focal.x / 100
 *   plane.y = (100 - plane.height) * focal.y / 100
 *
 * (negative for a cropped axis, positive for an empty band). WordPress'
 * FocalPointPicker stores fractions (0-1); multiply them by 100 first.
 *
 * Projection: image point (x, y) is drawn at frame point
 *
 *   (plane.x + x * plane.width / 100, plane.y + y * plane.height / 100)
 *
 * and frameToImage() is its inverse. For the natural plane both are exact
 * identities, bit for bit, so code routed through them computes what it
 * computed before.
 *
 * Visible bounds: the window of the image a frame shows (cover shows part
 * of it, natural and contain all of it), and where in the frame the image
 * is drawn (contain draws it inside empty bands).
 *
 * Off-crop: an image point whose frame point lies outside the frame, which
 * only cover can produce. A point on the frame's edge is in view, and
 * EDGE_TOLERANCE absorbs arithmetic noise, so an edge marker is never
 * dropped by rounding.
 *
 * Ratios are width / height, so a frame of one shape crops identically at
 * every width -- what lets the server decide off-crop markers without
 * knowing how wide the page is. A ratio that is not a positive finite
 * number is unknown; with either ratio unknown (or an unknown fit) the plane
 * is natural, so a missing image size can never hide a marker.
 */

export const NATURAL_PLANE = Object.freeze({ x: 0, y: 0, width: 100, height: 100 });

// In frame percentages: how far past an edge a point may compute and still count as on it.
export const EDGE_TOLERANCE = 1e-9;

const isRatio = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;

// A focal coordinate: a finite number clamped to 0-100, otherwise the centre.
const focalPercent = (value) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 50);

/**
 * Width divided by height: an image's natural shape, or a frame's.
 *
 * @param {number} width  Width (any unit).
 * @param {number} height Height (same unit).
 * @return {number} The ratio, or 0 when either is not a positive finite number.
 */
export const aspectRatio = (width, height) => (isRatio(width) && isRatio(height) ? width / height : 0);

/**
 * Where the whole image sits in its frame.
 *
 * @param {Object} [args]
 * @param {string} [args.fit]        'natural' (default), 'cover' or 'contain'.
 * @param {number} [args.imageRatio] Natural image width / height.
 * @param {number} [args.frameRatio] Frame width / height.
 * @param {Object} [args.focal]      { x, y } in image percentages; 50/50 by default.
 * @return {{x: number, y: number, width: number, height: number}} The plane, in frame percentages.
 */
export const imagePlane = ({ fit = 'natural', imageRatio = 0, frameRatio = 0, focal = null } = {}) => {
    if ((fit !== 'cover' && fit !== 'contain') || !isRatio(imageRatio) || !isRatio(frameRatio)) {
        return NATURAL_PLANE;
    }

    // Cover fills the frame's width when the image is relatively taller; contain when it is relatively wider.
    const fillsWidth = fit === 'cover' ? imageRatio <= frameRatio : imageRatio > frameRatio;
    const width = fillsWidth ? 100 : 100 * imageRatio / frameRatio;
    const height = fillsWidth ? 100 * frameRatio / imageRatio : 100;
    const focalX = focalPercent(focal ? focal.x : undefined);
    const focalY = focalPercent(focal ? focal.y : undefined);

    return {
        x: (100 - width) * (focalX / 100),
        y: (100 - height) * (focalY / 100),
        width,
        height,
    };
};

/**
 * Where an image point is drawn in the frame.
 *
 * @param {Object} plane imagePlane() result.
 * @param {number} x     Image X, percent.
 * @param {number} y     Image Y, percent.
 * @return {{x: number, y: number}} Frame point, percent (outside 0-100 when cropped away).
 */
export const imageToFrame = (plane, x, y) => ({
    x: plane.x + x * (plane.width / 100),
    y: plane.y + y * (plane.height / 100),
});

/**
 * The image point drawn at a frame point: the inverse of imageToFrame().
 *
 * @param {Object} plane imagePlane() result.
 * @param {number} x     Frame X, percent.
 * @param {number} y     Frame Y, percent.
 * @return {{x: number, y: number}} Image point, percent (outside 0-100 over an empty band).
 */
export const frameToImage = (plane, x, y) => ({
    x: (x - plane.x) / (plane.width / 100),
    y: (y - plane.y) / (plane.height / 100),
});

/**
 * What the frame shows of the image, and where.
 *
 * @param {Object} plane imagePlane() result.
 * @return {{image: Object, frame: Object}} Each a { left, top, right, bottom } box:
 *         `image` in image percentages (the visible window of the image),
 *         `frame` in frame percentages (where that window is drawn).
 */
export const visibleBounds = (plane) => {
    const start = frameToImage(plane, 0, 0);
    const end = frameToImage(plane, 100, 100);

    return {
        image: {
            left: Math.max(0, start.x),
            top: Math.max(0, start.y),
            right: Math.min(100, end.x),
            bottom: Math.min(100, end.y),
        },
        frame: {
            left: Math.max(0, plane.x),
            top: Math.max(0, plane.y),
            right: Math.min(100, plane.x + plane.width),
            bottom: Math.min(100, plane.y + plane.height),
        },
    };
};

/**
 * Whether an image point is cropped out of the frame.
 *
 * @param {Object} plane imagePlane() result.
 * @param {number} x     Image X, percent.
 * @param {number} y     Image Y, percent.
 * @return {boolean} True when its frame point lies outside the frame.
 */
export const isOffCrop = (plane, x, y) => {
    const point = imageToFrame(plane, x, y);

    return point.x < -EDGE_TOLERANCE
        || point.x > 100 + EDGE_TOLERANCE
        || point.y < -EDGE_TOLERANCE
        || point.y > 100 + EDGE_TOLERANCE;
};
