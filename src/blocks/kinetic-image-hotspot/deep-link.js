/**
 * Kinetic Image Hotspot - Deep links
 *
 * One link format, shared by the view script (which follows links) and the
 * editor (which copies them):
 *
 *   #hs-k3x9q2           the hotspot with this stored ID, when no other
 *                        marker on the page carries that ID
 *   #gallery/hs-k3x9q2   the hotspot with this stored ID inside the block
 *                        whose HTML anchor is "gallery"
 *
 * The stored hotspot ID is the identity. DOM IDs come from wp_unique_id()
 * and change from render to render, so they are never part of a link.
 * A hotspot ID cannot contain a slash, so the last slash in a fragment
 * separates the block anchor (which may contain one) from the ID.
 *
 * Resolution, the same in both places (view.js resolves against the page,
 * resolveFragment() below against the editor's blocks):
 *
 * 1. A fragment the browser would scroll to by itself -- the ID of an
 *    element, the name of an <a>, or "top" -- is an ordinary anchor and is
 *    left alone, so every existing in-page link keeps working.
 * 2. Scoped: exactly one element of the page has the anchor as its ID, it is
 *    an Image Hotspot block, and exactly one of its markers has the ID.
 * 3. Unscoped: exactly one marker on the page has the ID.
 *
 * Anything else -- an unknown, repeated or malformed target -- opens
 * nothing. A link never picks one of several candidates.
 */

export const SCOPE_SEPARATOR = '/';

// The IDs render.php prints as data-kh-hs-id. Same pattern as ID_PATTERN in hotspot-model.js.
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Whether a stored hotspot ID can be linked to (render.php prints it).
 *
 * @param {*} id Stored ID.
 * @return {boolean} Linkable.
 */
export const isLinkableId = (id) => typeof id === 'string' && ID_PATTERN.test(id);

/**
 * A hotspot's fragment as text: not encoded, without the "#".
 *
 * @param {string} id     Stored hotspot ID.
 * @param {string} anchor The block's HTML anchor, or '' for an unscoped link.
 * @return {string} Fragment text.
 */
export const fragmentText = (id, anchor = '') => (anchor ? `${anchor}${SCOPE_SEPARATOR}${id}` : id);

/**
 * A hotspot's fragment as it goes into a URL, without the "#". The anchor is
 * percent-encoded (it may hold any character but white space); the ID and
 * the separator never need it.
 *
 * @param {string} id     Stored hotspot ID.
 * @param {string} anchor The block's HTML anchor, or ''.
 * @return {string} Fragment.
 */
export const encodeFragment = (id, anchor = '') => fragmentText(id, anchor ? encodeURIComponent(anchor) : '');

/**
 * Split fragment text into the block anchor and the hotspot ID.
 *
 * @param {string} text Fragment text (decoded, without the "#").
 * @return {{anchor: string, id: string}|null} The parts, or null when the text cannot name a hotspot.
 */
const splitFragment = (text) => {
    const cut = text.lastIndexOf(SCOPE_SEPARATOR);
    const id = text.slice(cut + 1);
    const anchor = cut < 0 ? '' : text.slice(0, cut);

    return isLinkableId(id) && (cut < 0 || anchor !== '') ? { anchor, id } : null;
};

/**
 * Read a location hash as a hotspot link.
 *
 * The browser percent-encodes what it hands over, so the text is decoded
 * first; a malformed escape leaves the text as typed, which is also what the
 * browser falls back to when it looks for an element by fragment.
 *
 * @param {string} hash Location hash, with or without the "#".
 * @return {{raw: string, text: string, anchor: string, id: string}|null}
 *         The link, or null when the fragment cannot name a hotspot.
 */
export const parseFragment = (hash) => {
    const raw = String(hash || '').replace(/^#/, '');

    if (!raw) {
        return null;
    }

    let text = raw;

    try {
        text = decodeURIComponent(raw);
    } catch (error) {
        // Malformed escapes: read as typed.
    }

    const parts = splitFragment(text);

    return parts ? { raw, text, ...parts } : null;
};

/**
 * Whether a fragment is "top", which the browser scrolls to by itself.
 *
 * @param {string} text Fragment text.
 * @return {boolean} It is.
 */
export const isTopFragment = (text) => text.toLowerCase() === 'top';

/**
 * The resolution rules above, applied to a list of blocks instead of a
 * page: the editor uses it to know, before copying a link, whether the
 * published page would open the right hotspot with it.
 *
 * Each entry is one block: `anchor` is its HTML anchor ('' for none),
 * `hotspot` whether it is an Image Hotspot block, and `ids` the stored IDs
 * of the markers it renders (none for a block without an image, and only
 * hotspots with a title or description), repeats included.
 *
 * The result's `entry` is the block the link opens a hotspot in, or null;
 * `reason` then says why: 'invalid', 'native', 'anchor-missing',
 * 'anchor-repeated', 'anchor-not-hotspot', 'id-missing' or 'id-repeated'.
 *
 * @param {Array<Object>} entries Blocks.
 * @param {string}        text    Fragment text.
 * @return {Object} { entry, reason }.
 */
export const resolveFragment = (entries, text) => {
    const link = splitFragment(String(text));
    const fail = (reason) => ({ entry: null, reason });

    if (!link) {
        return fail('invalid');
    }

    if (isTopFragment(text) || entries.some((entry) => entry.anchor === text)) {
        return fail('native');
    }

    const count = (entry) => entry.ids.filter((id) => id === link.id).length;

    if (link.anchor) {
        const owners = entries.filter((entry) => entry.anchor === link.anchor);

        if (owners.length !== 1) {
            return fail(owners.length ? 'anchor-repeated' : 'anchor-missing');
        }

        if (!owners[0].hotspot) {
            return fail('anchor-not-hotspot');
        }

        const found = count(owners[0]);

        return found === 1 ? { entry: owners[0], reason: '' } : fail(found ? 'id-repeated' : 'id-missing');
    }

    const holders = entries.filter((entry) => count(entry) > 0);
    const found = holders.reduce((total, entry) => total + count(entry), 0);

    return found === 1 ? { entry: holders[0], reason: '' } : fail(found ? 'id-repeated' : 'id-missing');
};
