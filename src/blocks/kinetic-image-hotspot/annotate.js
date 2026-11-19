/**
 * Kinetic Image Hotspot - Annotated Mode (PRO)
 *
 * Shared by the editor preview and the frontend runtime, so the labels land
 * in the same places in both.
 *
 * A block with Annotated Mode on prints, besides its markers, a label for
 * every marker the wide shape shows -- in a gutter left or right of the
 * image, on the side its point is on -- and one SVG holding a leader line
 * per label (render.php, kinetichub_hs_annotations()). The stylesheet
 * (ANNOTATED MODE) opens the gutters while the block is wide enough and
 * draws everything; this file only says where each label sits in its
 * gutter and what line joins it to its marker.
 *
 * The layout, per side:
 *
 * - Labels are taken in the order of their markers down the image (ties:
 *   left to right, then the order they were printed in), so the order is
 *   the same on every run.
 * - Each label wants to sit level with its marker. Labels that would
 *   overlap are pushed apart as a group, the group resting as near its
 *   markers as it can: among every arrangement that keeps the order, the
 *   gap and the image's height, this is the one that moves the labels
 *   least (stackLabels()).
 * - A leader runs level from its marker to the image's edge, then across
 *   the strip between the image and the labels to its label. Level lines
 *   never cross each other, and since both ends of the strip keep the same
 *   order, the slanted parts never cross either. (Two markers level with
 *   each other on one side share a stretch of line; nothing can avoid that.)
 *
 * When the labels of a side do not fit in the image's height, nothing is
 * written and the caller falls back to the block's ordinary presentation.
 *
 * It reads layout once and writes once, when asked: on load, when the block
 * is resized, when fonts arrive. Nothing here runs while idle, and there is
 * no observer, listener or timer of its own.
 *
 * Every coordinate is physical, in px from the stage's top-left corner, so
 * a right-to-left page gets the same picture (see PICTURE COORDINATES in
 * style.scss).
 */

// Least space between two labels of one side, in px.
export const ANNOTATE_GAP = 4;

// Between a label and the start of its line; the level run that leaves the label; between the line's end and the marker's face. In px.
const PORT = 4;
const STUB = 8;
const CLEARANCE = 5;

const tenth = (value) => Math.round(value * 10) / 10;

/**
 * Where a side's labels go, down an extent they must stay inside.
 *
 * Each label asks for a position (`want`, its top) and has a `size` (its
 * height); they are given in the order they must keep. Labels that fit as
 * asked stay there. Labels that would overlap, or leave the extent, form a
 * group that is placed as one: at the mean of where its labels wanted to
 * be -- the least total (squared) move -- kept inside the extent. A group
 * that then touches the one before it joins it, and so on.
 *
 * @param {Array<{want: number, size: number}>} labels In order, top to bottom.
 * @param {number}                              extent The height they must fit in.
 * @param {number}                              gap    Least space between two labels.
 * @return {Array<number>|null} Each label's top, or null when they cannot all fit.
 */
export const stackLabels = (labels, extent, gap = ANNOTATE_GAP) => {
    const needed = labels.reduce((sum, label) => sum + label.size, 0) + gap * Math.max(0, labels.length - 1);

    if (needed > extent + 0.5) {
        return null;
    }

    const inside = (top, size) => Math.max(0, Math.min(extent - size, top));
    const groups = [];

    labels.forEach((label, index) => {
        // `sum` adds up where each label of the group would put the group's top.
        let group = { first: index, size: label.size, sum: label.want, count: 1, top: inside(label.want, label.size) };

        while (groups.length) {
            const before = groups[groups.length - 1];

            if (before.top + before.size + gap <= group.top) {
                break;
            }

            const offset = before.size + gap;
            const size = offset + group.size;
            const sum = before.sum + group.sum - group.count * offset;
            const count = before.count + group.count;

            groups.pop();
            group = { first: before.first, size, sum, count, top: inside(sum / count, size) };
        }

        groups.push(group);
    });

    const tops = [];

    groups.forEach((group) => {
        let top = group.top;

        for (let index = group.first; index < group.first + group.count; index++) {
            tops[index] = top;
            top += labels[index].size + gap;
        }
    });

    return tops;
};

/**
 * A leader line, as an SVG path: from its label, level for a short stub,
 * across to the image's edge at the marker's height, then level to just
 * outside the marker's face. A marker at the image's very edge is reached
 * straight from the stub.
 *
 * @param {Object}  args       Where the line starts and ends, px.
 * @param {boolean} args.left  The label is in the left gutter.
 * @param {number}  args.near  X of the label's edge facing the image.
 * @param {number}  args.level Y of the label's middle.
 * @param {number}  args.edge  X of the image's edge on that side.
 * @param {number}  args.x     X of the marker's point.
 * @param {number}  args.y     Y of the marker's point.
 * @param {number}  args.reach From the marker's point to where the line stops.
 * @return {string} Path data.
 */
export const leaderPath = ({ left, near, level, edge, x, y, reach }) => {
    const way = left ? 1 : -1;
    const start = near + way * PORT;
    const stub = start + way * STUB;
    // Along the line's own direction: the image's edge, or the line's end when the marker overhangs it.
    const ahead = (a, b) => (left ? Math.min(a, b) : Math.max(a, b));
    const behind = (a, b) => (left ? Math.max(a, b) : Math.min(a, b));
    const end = x - way * reach;
    const elbow = behind(stub + way * 2, ahead(edge, end));
    const last = behind(elbow, end);

    return `M${tenth(start)} ${tenth(level)}H${tenth(stub)}L${tenth(elbow)} ${tenth(y)}H${tenth(last)}`;
};

/**
 * The parts of a stage's annotations, tied to their markers: each label
 * names its marker by position (`data-kh-hs-ann`), and its leader carries
 * the same number.
 *
 * @param {HTMLElement}        stage   The stage.
 * @param {Array<HTMLElement>} markers The markers those positions count.
 * @return {Object|null} { stage, lines, sides, items: [{ label, leader, marker, left }] },
 *                       or null for a stage without annotations.
 */
export const collectAnnotations = (stage, markers) => {
    const children = Array.from(stage.children);
    const lines = children.find((child) => child.classList.contains('kh-hs-ann-lines'));
    const sides = children.filter((child) => child.classList.contains('kh-hs-ann-side'));

    if (!lines || !sides.length) {
        return null;
    }

    const leaders = new Map();

    lines.querySelectorAll('.kh-hs-ann-leader').forEach((leader) => leaders.set(leader.getAttribute('data-kh-hs-ann'), leader));

    const items = [];

    sides.forEach((side) => {
        const left = side.classList.contains('kh-hs-ann-side--left');

        side.querySelectorAll('.kh-hs-ann-label').forEach((label) => {
            const position = label.getAttribute('data-kh-hs-ann');
            const marker = markers[Number(position)];
            const leader = leaders.get(position);

            if (marker && leader) {
                items.push({ label, leader, marker, left });
            }
        });
    });

    return items.length ? { stage, lines, sides, items } : null;
};

/**
 * Lay the annotations out for the stage as it is now: one read of layout,
 * then one write.
 *
 * @param {Object}      parts collectAnnotations() result.
 * @param {HTMLElement} media The image box.
 * @return {string} 'idle' when the gutters are not displayed (a narrow block: nothing to lay
 *                  out), 'off' when a side's labels do not fit beside the image (nothing was
 *                  written: the caller falls back), 'ready' when every label and line is placed.
 */
export const layoutAnnotations = (parts, media) => {
    if (!parts.sides[0].getClientRects().length) {
        return 'idle';
    }

    const box = media.getBoundingClientRect();

    if (box.height < 1 || box.width < 1) {
        return 'idle';
    }

    // Read.
    const rows = parts.items.map((item, order) => {
        const row = { item, order, shown: item.marker.getClientRects().length > 0 };

        if (row.shown) {
            const point = item.marker.getBoundingClientRect();
            // The label's box: as tall as its text, and the same edge for every label of a side.
            const rect = item.label.getBoundingClientRect();
            const face = item.marker.querySelector('.kh-hs-marker-face') || item.marker;

            row.x = point.left + point.width / 2;
            row.y = point.top + point.height / 2;
            row.reach = face.offsetWidth / 2 + CLEARANCE;
            row.size = rect.height;
            row.near = item.left ? rect.right : rect.left;
        }

        return row;
    });

    // Place: each side by itself, in the order of its markers down the image.
    for (const left of [true, false]) {
        const side = rows
            .filter((row) => row.shown && row.item.left === left)
            .sort((a, b) => a.y - b.y || a.x - b.x || a.order - b.order);
        const tops = stackLabels(side.map((row) => ({ want: row.y - box.top - row.size / 2, size: row.size })), box.height);

        if (!tops) {
            return 'off';
        }

        side.forEach((row, index) => {
            row.top = box.top + tops[index];
        });
    }

    // The boxes the positions are written in: the stage (labels) and the lines' SVG -- still read before any write.
    const origin = parts.stage.getBoundingClientRect();
    const canvas = parts.lines.getBoundingClientRect();

    // Write.
    rows.forEach((row) => {
        const { label, leader, left } = row.item;

        label.hidden = !row.shown;

        if (!row.shown) {
            leader.setAttribute('hidden', '');

            return;
        }

        const top = `${tenth(row.top - origin.top)}px`;
        const path = leaderPath({
            left,
            near: row.near - canvas.left,
            level: row.top + row.size / 2 - canvas.top,
            edge: (left ? box.left : box.right) - canvas.left,
            x: row.x - canvas.left,
            y: row.y - canvas.top,
            reach: row.reach,
        });

        if (label.style.getPropertyValue('--kh-hs-ann-y') !== top) {
            label.style.setProperty('--kh-hs-ann-y', top);
        }

        leader.removeAttribute('hidden');

        Array.from(leader.children).forEach((line) => {
            if (line.getAttribute('d') !== path) {
                line.setAttribute('d', path);
            }
        });
    });

    return 'ready';
};
