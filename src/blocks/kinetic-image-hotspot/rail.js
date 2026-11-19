/**
 * Kinetic Image Hotspot - Mobile Card Rail geometry
 *
 * Shared by the view script and the editor preview, so both read the rail
 * the same way. The rail is a row of cards in a horizontal scroll container
 * that snaps each card's inline-start edge to its own (style.scss); nothing
 * here positions anything. These helpers only measure where the cards are
 * and scroll one of them to its resting place.
 *
 * Everything is measured on screen along the inline axis, so the same code
 * serves left-to-right and right-to-left pages: in a right-to-left rail the
 * first card sits at the right and scrollLeft runs negative, which only the
 * final scroll call needs to know.
 *
 * Nothing here listens to anything. The callers measure once when a scroll
 * has come to rest, or when they move the rail themselves.
 */

// How long the rail must be still, in ms, to count as resting where `scrollend` is not available.
export const RAIL_SETTLE = 120;

const isRtl = (track) => track.ownerDocument.defaultView.getComputedStyle(track).direction === 'rtl';

/**
 * How far a card's inline-start edge is from the start of the rail's
 * visible area, in px, positive towards the end. The card the rail rests on
 * is at 0; the last card of a rail that cannot scroll it any further rests a
 * little after 0 (the next card's peek it no longer needs).
 *
 * @param {HTMLElement} track The scroll container.
 * @param {HTMLElement} card  One of its cards.
 * @param {boolean}     rtl   Whether the rail runs right to left.
 * @return {number} Offset in px.
 */
export const cardOffset = (track, card, rtl = isRtl(track)) => {
    const port = track.getBoundingClientRect();
    const rect = card.getBoundingClientRect();

    return rtl ? port.right - track.clientLeft - rect.right : rect.left - (port.left + track.clientLeft);
};

/**
 * The card the rail is resting on: the one whose start edge is nearest the
 * start of the visible area. A tie keeps the earlier card.
 *
 * @param {HTMLElement}        track The scroll container.
 * @param {Array<HTMLElement>} cards Its cards, in order.
 * @return {number} The card's index, or -1 for an empty rail.
 */
export const nearestCard = (track, cards) => {
    const rtl = isRtl(track);
    let best = -1;
    let distance = Infinity;

    cards.forEach((card, index) => {
        const offset = Math.abs(cardOffset(track, card, rtl));

        if (offset < distance - 0.5) {
            best = index;
            distance = offset;
        }
    });

    return best;
};

/**
 * Scroll the rail so this card rests at its start. The browser clamps the
 * position, so the last cards stop where the rail ends. An engine that does
 * not know the `instant` behaviour gets the position set directly.
 *
 * @param {HTMLElement} track    The scroll container.
 * @param {HTMLElement} card     The card to bring to rest.
 * @param {string}      behavior 'smooth' or 'instant'.
 * @return {boolean} Whether the rail had to move.
 */
export const scrollToCard = (track, card, behavior) => {
    const rtl = isRtl(track);
    const offset = cardOffset(track, card, rtl);

    if (Math.abs(offset) < 0.5) {
        return false;
    }

    const left = track.scrollLeft + (rtl ? -offset : offset);

    try {
        track.scrollTo({ left, behavior });
    } catch (error) {
        track.scrollLeft = left;
    }

    return true;
};
