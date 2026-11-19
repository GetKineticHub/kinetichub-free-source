/**
 * Kinetic Image Hotspot - "Hotspot link" (editor)
 *
 * The selected hotspot's Copy hotspot link action. The link is the post's
 * address plus a fragment in the format deep-link.js defines, and it is
 * offered only when the published page would open exactly this hotspot with
 * it. Before offering one, the same resolution rules the view script follows
 * run over the editor's blocks:
 *
 * - With a unique HTML anchor on the block, the link is scoped to it
 *   (#anchor/hs-id), so it survives the block being duplicated.
 * - Without one, an unscoped link (#hs-id) is offered only while no other
 *   rendered marker in the post has the same ID. A duplicated block repeats
 *   every ID, so it needs an anchor; "Add HTML anchor" sets a unique one,
 *   and only on a block that has none.
 * - A hotspot that is not shown (no title or description, no image, no
 *   stored ID) cannot be linked to, and the panel says why.
 *
 * The address is the saved permalink of a published (or private) post.
 * Drafts, autosaves and previews have no address that lasts, so they get
 * none -- only the fragment, which links on the same page can already use.
 * When the post has unsaved changes, the saved content is checked too, and
 * the confirmation says when the post must be updated for the link to
 * work. Copying never changes the block.
 */
import { parse as parseRaw } from '@wordpress/block-serialization-default-parser';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { getBlockAttributes, getBlockType } from '@wordpress/blocks';
import { Button, TextControl } from '@wordpress/components';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { link as linkIcon } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';

import { InspectorHelp, InspectorNote, InspectorNotice } from '../../components/InspectorUX';
import { encodeFragment, fragmentText, resolveFragment } from './deep-link';
import { isRenderable, normalizeHotspots, normalizeImage } from './hotspot-model';

const BLOCK_NAME = 'kinetichub/image-hotspot';

// The anchor "Add HTML anchor" starts from; a number is added while it is taken.
const ANCHOR_BASE = 'image-hotspot';

// Post statuses whose saved permalink is the address visitors use.
const LIVE_STATUSES = ['publish', 'private'];

const anchorOf = (attributes) => (typeof attributes.anchor === 'string' ? attributes.anchor.trim() : '');

/**
 * One block as resolveFragment() reads it. Mirrors render.php: a block
 * without an image renders nothing, and only a hotspot with a title or a
 * description and a valid stored ID gets a marker with data-kh-hs-id.
 *
 * @param {string}  name       Block name.
 * @param {Object}  attributes Block attributes.
 * @param {boolean} self       Whether it is the block being edited.
 * @return {Object} Entry.
 */
const toEntry = (name, attributes, self = false) => {
    const hotspot = name === BLOCK_NAME;

    return {
        anchor: anchorOf(attributes),
        hotspot,
        ids: hotspot && normalizeImage(attributes.image)
            ? normalizeHotspots(attributes.hotspots).filter(isRenderable).map((item) => item.id).filter(Boolean)
            : [],
        self,
    };
};

// Every block in the editor, including those of template parts and synced patterns shown in it.
const editorEntries = (select, clientId) => {
    const editor = select(blockEditorStore);

    return editor.getClientIdsWithDescendants().map((id) => toEntry(editor.getBlockName(id), editor.getBlockAttributes(id) || {}, id === clientId));
};

/**
 * Every block of saved post content, read without validating it (the
 * editor has done that once already, and logged what it found).
 *
 * @param {string} content Saved post content.
 * @return {Array<Object>} Entries.
 */
const savedEntries = (content) => {
    const entries = [];
    const walk = (blocks) => blocks.forEach((block) => {
        if (block.blockName && getBlockType(block.blockName)) {
            let attributes = block.attrs || {};

            try {
                attributes = getBlockAttributes(block.blockName, block.innerHTML || '', block.attrs || {}) || attributes;
            } catch (error) {
                // Keep the comment attributes.
            }

            entries.push(toEntry(block.blockName, attributes));
        }

        walk(block.innerBlocks || []);
    });

    walk(parseRaw(content || ''));

    return entries;
};

/**
 * Put text on the clipboard: the asynchronous Clipboard API where the page
 * may use it (a secure context), otherwise a selected, off-screen textarea
 * and the copy command. Focus goes back to where it was.
 *
 * @param {string} text Text.
 * @return {Promise<boolean>} Whether it was copied.
 */
const copyText = async (text) => {
    const { navigator: browser, document: doc } = window;

    if (window.isSecureContext && browser.clipboard && typeof browser.clipboard.writeText === 'function') {
        try {
            await browser.clipboard.writeText(text);

            return true;
        } catch (error) {
            // Denied: try the copy command.
        }
    }

    const field = doc.createElement('textarea');
    const active = doc.activeElement;
    let copied = false;

    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.top = '0';
    field.style.left = '0';
    field.style.opacity = '0';
    field.style.pointerEvents = 'none';
    doc.body.appendChild(field);
    field.select();

    try {
        copied = doc.execCommand('copy');
    } catch (error) {
        copied = false;
    }

    field.remove();

    if (active && typeof active.focus === 'function') {
        active.focus({ preventScroll: true });
    }

    return copied;
};

const SECTION = { marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e0e0e0' };
const LABEL = { margin: '0 0 8px', fontSize: '11px', fontWeight: 500, textTransform: 'uppercase', display: 'flex', alignItems: 'center' };
const FRAGMENT = {
    display: 'inline-block',
    maxWidth: '100%',
    marginTop: '6px',
    padding: '2px 6px',
    borderRadius: '2px',
    background: '#f0f0f0',
    color: '#1e1e1e',
    fontStyle: 'normal',
    fontSize: '12px',
    overflowWrap: 'anywhere',
    userSelect: 'all',
};

/**
 * The "Hotspot link" section of the selected hotspot's panel.
 *
 * @param {Object}   props
 * @param {string}   props.clientId      This block's client ID.
 * @param {Object}   props.hotspot       The selected hotspot, normalized.
 * @param {boolean}  props.hasImage      Whether the block has an image.
 * @param {Function} props.setAttributes The block's setAttributes.
 */
const HotspotLink = ({ clientId, hotspot, hasImage, setAttributes }) => {
    const registry = useRegistry();
    const { createSuccessNotice, createErrorNotice } = useDispatch(noticesStore);
    const [manualUrl, setManualUrl] = useState('');

    const id = hotspot.id;

    // Primitives only, so a change elsewhere in the post re-renders this only when the answer changes.
    const plan = useSelect((select) => {
        const entries = editorEntries(select, clientId);
        const self = entries.find((entry) => entry.self);
        const anchor = self ? self.anchor : '';

        if (!id) {
            return { anchor, reason: 'no-id' };
        }

        // Hand-edited content can repeat an ID inside one block; no anchor helps with that.
        if (self && self.ids.filter((item) => item === id).length > 1) {
            return { anchor, reason: 'id-repeated-here' };
        }

        const result = resolveFragment(entries, fragmentText(id, anchor));

        return {
            anchor,
            reason: result.entry && result.entry.self ? '' : result.reason || 'elsewhere',
        };
    }, [clientId, id]);

    // The post's saved, public address: none for a draft, a template, or outside the post editor.
    const page = useSelect((select) => {
        const editor = select('core/editor');
        const post = editor && typeof editor.getCurrentPost === 'function' ? editor.getCurrentPost() : null;

        if (!post || typeof post.link !== 'string' || !post.link) {
            return { link: '', live: false, dirty: false };
        }

        const type = select(coreStore).getPostType(post.type || editor.getCurrentPostType());

        return {
            link: type && type.viewable ? post.link : '',
            live: LIVE_STATUSES.includes(post.status),
            dirty: typeof editor.isEditedPostDirty === 'function' && editor.isEditedPostDirty(),
        };
    }, []);

    // Copied percent-encoded; shown as text, which a link typed with it also resolves to.
    const fragment = id ? `#${encodeFragment(id, plan.anchor)}` : '';
    const shown = id ? `#${fragmentText(id, plan.anchor)}` : '';
    const url = page.link ? `${page.link.split('#')[0]}${fragment}` : '';

    let blocked = '';

    if (!id) {
        blocked = __('This hotspot has no permanent ID yet, so it cannot be linked to. Edit any of its fields to give it one.', 'kinetichub');
    } else if (!hasImage) {
        blocked = __('Choose an image first. Without one the block is not shown, so a link could not open this hotspot.', 'kinetichub');
    } else if (!isRenderable(hotspot)) {
        blocked = __('Add a title or a description first. An empty hotspot is not shown on the page, so a link could not open it.', 'kinetichub');
    }

    // Would the saved (published) content open this hotspot with this link too?
    const savedResolves = () => {
        const editor = registry.select('core/editor');
        const post = editor && editor.getCurrentPost ? editor.getCurrentPost() : null;
        const content = post && post.content && typeof post.content === 'object' ? post.content.raw : post && post.content;
        const result = resolveFragment(savedEntries(typeof content === 'string' ? content : ''), fragmentText(id, plan.anchor));

        return !!result.entry;
    };

    const copy = async () => {
        if (await copyText(url)) {
            setManualUrl('');
            createSuccessNotice(
                !page.dirty || savedResolves()
                    ? __('Hotspot link copied.', 'kinetichub')
                    : __('Hotspot link copied. Update the post so the link opens this hotspot.', 'kinetichub'),
                { type: 'snackbar', id: 'kh-hs-link' }
            );

            return;
        }

        setManualUrl(url);
        createErrorNotice(__('The link could not be copied automatically. Select it below and copy it.', 'kinetichub'), { type: 'snackbar', id: 'kh-hs-link' });
    };

    // A unique HTML anchor for a block that has none.
    const addAnchor = () => {
        const taken = new Set(editorEntries(registry.select, clientId).map((entry) => entry.anchor).filter(Boolean));
        let anchor = ANCHOR_BASE;

        for (let number = 2; taken.has(anchor); number += 1) {
            anchor = `${ANCHOR_BASE}-${number}`;
        }

        setAttributes({ anchor });
    };

    let problem = null;

    if (!blocked && plan.reason) {
        // An anchor of its own scopes the link to this block, which settles exactly these two.
        const canAddAnchor = !plan.anchor && (plan.reason === 'id-repeated' || plan.reason === 'native');
        let message;

        if (plan.reason === 'id-repeated-here') {
            message = __('Two hotspots in this block have the same ID. Edit any hotspot in this block and the copy gets a new one.', 'kinetichub');
        } else if (plan.reason === 'id-repeated') {
            message = __('Another Image Hotspot block in this post has a hotspot with the same ID, usually because the block was duplicated. Give this block a unique HTML anchor so the link opens this one.', 'kinetichub');
        } else if (plan.reason === 'anchor-repeated') {
            message = sprintf(
                /* translators: %s: the block's HTML anchor. */
                __('Another block in this post also has the HTML anchor "%s". Change one of them (Advanced > HTML anchor) so the link can tell this block apart.', 'kinetichub'),
                plan.anchor
            );
        } else if (plan.reason === 'native') {
            message = sprintf(
                /* translators: %s: a link fragment, such as "hs-k3x9q2". */
                __('Another block uses "%s" as its HTML anchor, so the link would go to that block instead. Give this block a unique HTML anchor.', 'kinetichub'),
                shown.slice(1)
            );
        } else {
            message = __('A link to this hotspot cannot be made right now.', 'kinetichub');
        }

        problem = (
            <>
                <InspectorNotice>{message}</InspectorNotice>
                {canAddAnchor && (
                    <Button variant="secondary" onClick={addAnchor} __next40pxDefaultSize>
                        {__('Add HTML anchor', 'kinetichub')}
                    </Button>
                )}
            </>
        );
    }

    let note = null;

    if (!blocked && !problem) {
        let sentence;

        if (!url) {
            sentence = __('There is no page address to copy here. Links on a page that shows this block can point to:', 'kinetichub');
        } else if (!page.live) {
            sentence = __('Publish the post to copy a link to this hotspot. Links on the same page can already point to:', 'kinetichub');
        } else {
            sentence = __('Opens the page at this hotspot, with its callout open. Links on the same page can also point to:', 'kinetichub');
        }

        // The fragment on a line of its own, whole: a click selects all of it.
        note = (
            <>
                {sentence}
                <br />
                <code style={FRAGMENT}>{shown}</code>
            </>
        );
    }

    const label = __('Hotspot link', 'kinetichub');

    return (
        <div style={SECTION}>
            <p style={LABEL}>
                {label}
                <InspectorHelp
                    label={label}
                    text={__('A link that opens the page scrolled to this hotspot, with its callout open. It names the hotspot by its permanent ID, which never changes when you edit or move it. When the block has an HTML anchor (Advanced), the link names the block too, so it keeps working if the block is duplicated.', 'kinetichub')}
                />
            </p>

            {blocked && <InspectorNote text={blocked} />}
            {problem}

            {!blocked && !problem && (
                <>
                    {url && page.live && (
                        <div style={{ marginBottom: '12px' }}>
                            <Button variant="secondary" icon={linkIcon} onClick={copy} __next40pxDefaultSize>
                                {__('Copy hotspot link', 'kinetichub')}
                            </Button>
                        </div>
                    )}
                    <InspectorNote text={note} />
                    {manualUrl && (
                        <TextControl
                            label={__('Hotspot link', 'kinetichub')}
                            hideLabelFromVision
                            value={manualUrl}
                            readOnly
                            onFocus={(event) => event.target.select()}
                            onChange={() => {}}
                            __next40pxDefaultSize
                            __nextHasNoMarginBottom
                        />
                    )}
                </>
            )}
        </div>
    );
};

export default HotspotLink;
