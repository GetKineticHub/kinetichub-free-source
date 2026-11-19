/**
 * Kinetic Image Hotspot - Focus Camera (PRO)
 *
 * Pure functions: no DOM, no state. view.js uses them to frame the open
 * hotspot; style.scss FOCUS CAMERA draws the result.
 *
 * The camera is one more similarity transform in frame space (percent of
 * the frame, origin top-left; geometry.js has the spaces): a frame point q
 * is drawn at
 *
 *   q' = z * q + t
 *
 * with z >= 1 the zoom and t = (tx, ty) the translation, in frame percent.
 * Neutral is { z: 1, tx: 0, ty: 0 }, an exact identity. Because it is a
 * similarity, the camera applied to an image plane P is just another plane,
 *
 *   P' = { z * P.x + tx, z * P.y + ty, z * P.width, z * P.height }
 *
 * so every function in geometry.js works on P' unchanged: where a hotspot is
 * drawn, whether it is out of the frame, what the frame shows.
 *
 * Framing a hotspot (u, v) at zoom z, at the frame point c (the middle of
 * the part of the frame on screen):
 *
 *   f = imageToFrame(P, u, v)
 *   per axis: lo = 100 - z * (P.start + P.size), hi = -z * P.start
 *   axis the zoomed plane covers (z * P.size >= 100):
 *     t = clamp(c - z * f, lo, hi)          -- never uncovers the frame
 *   axis it does not cover (Contain's empty bands):
 *     t = 50 - z * (P.start + P.size / 2)   -- stays centred in its band
 *
 * The hotspot is always inside the frame afterwards, a hotspot the resting
 * crop hides included; no empty area is ever added; and since view.js moves
 * z and t with one easing, every point travels a straight line, so a point
 * inside the frame at both ends is inside it all the way.
 *
 * Resolution: a zoomed photograph is drawn larger, so it needs a larger
 * file. cameraZoom() never zooms past one image pixel per CSS pixel of the
 * largest file the image offers (below CAMERA_MIN_ZOOM it does not zoom at
 * all: a pan is all that is left), and sharperCandidate() picks, once, a
 * larger file from the image's own srcset when the one it has would look
 * soft.
 */

