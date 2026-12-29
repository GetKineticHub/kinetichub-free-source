/**
 * Kinetic Ambient Aura - Atmospheric Textures (editor), 1.4.0.
 *
 * Everything the Texture effect adds to the editor: the canvas preview props,
 * the placeholder label and the Inspector panels. The Glow effect never calls
 * into this module except for the shared Effect switch.
 *
 * Edition split is build-time only (fs markers), as in the rest of the block:
 * FREE offers Film Grain and Fine Noise and reads only `effect`, `texture`,
 * `textureScope` and `textureIntensity`. A PRO texture value saved in a post
 * is shown as Film Grain in FREE and is never rewritten unless the reader
 * picks another texture.
 */

import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
    BaseControl,
    Button,
    PanelBody,
    RangeControl
} from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';

import { InspectorNote, InspectorNotice, labelWithHelp, ProNote } from '../../components/InspectorUX';

const TEXTURES = [
    { value: 'grain', label: __('Film Grain', 'kinetichub') },
    { value: 'noise', label: __('Fine Noise', 'kinetichub') },
    
];

const imageIcon = <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5" /></svg>;

/**
 * The texture the current edition actually draws for a stored value.
 *
 * @param {string} texture Stored texture value.
 * @return {string} A texture this edition offers (Film Grain otherwise).
 */
const effectiveTexture = (texture) => (TEXTURES.some((t) => t.value === texture) ? texture : 'grain');

/**
 * @param {string} texture Stored texture value.
 * @return {string} Translated name of the texture this edition draws.
 */
export const textureLabel = (texture) => TEXTURES.find((t) => t.value === effectiveTexture(texture)).label;

/**
 * Editor state for the Texture effect: the wrapper class/style used by the
 * canvas preview, and whether a layer can be drawn (Custom needs an image).
 *
 * @param {Object} attributes Block attributes.
 * @return {Object} { className, style, hasLayer, media } (media: { media, resolved } in PRO)
 */
export const useTexturePreview = (attributes) => {
    const { texture, textureScope, textureIntensity } = attributes;
    const current = effectiveTexture(texture);
    const scope = 'page' === textureScope ? 'page' : 'section';
    const style = { '--kh-aura-tx-i': textureIntensity };
    let hasLayer = true;
    let media = null;
    let blendClass = '';

    

    return {
        className: `kh-ambient-aura kh-aura-fx-texture kh-aura-scope-${scope} kh-aura-tx-${current}${blendClass}`,
        style,
        hasLayer,
        media,
    };
};

/**
 * Two-way choice as a pair of pressed-state buttons (the Switcher's Mode
 * pattern): stable components only, no experimental API.
 *
 * @param {Object}   props
 * @param {*}        props.label    Visible label (may carry a help button).
 * @param {string}   props.value    Current value.
 * @param {Array}    props.options  [value, label] pairs.
 * @param {Function} props.onChange Called with the chosen value.
 * @param {string}   props.help     Help text under the buttons (optional).
 */
const Choice = ({ label, value, options, onChange, help }) => {
    const id = useInstanceId(Choice, 'kh-aura-choice');
    return (
        <BaseControl id={id} help={help} __nextHasNoMarginBottom>
            <span id={`${id}-label`} className="kh-aura-choice__label">{label}</span>
            <div className="kh-aura-choice" role="group" aria-labelledby={`${id}-label`}>
                {options.map(([v, text]) => (
                    <Button
                        key={v}
                        variant={value === v ? 'primary' : 'secondary'}
                        aria-pressed={value === v}
                        onClick={() => onChange(v)}
                        __next40pxDefaultSize
                    >
                        {text}
                    </Button>
                ))}
            </div>
        </BaseControl>
    );
};

/**
 * Glow | Texture, at the top of "Aura Appearance" in both modes.
 *
 * @param {Object}   props
 * @param {string}   props.effect        Stored effect.
 * @param {Function} props.setAttributes The block's setAttributes.
 */
export const EffectSwitch = ({ effect, setAttributes }) => (
    <Choice
        label={labelWithHelp(__('Effect', 'kinetichub'), __('Glow is a soft coloured light. Texture lays film grain, noise or paper over a section or the whole page.', 'kinetichub'))}
        value={'texture' === effect ? 'texture' : 'glow'}
        options={[['glow', __('Glow', 'kinetichub')], ['texture', __('Texture', 'kinetichub')]]}
        onChange={(v) => setAttributes({ effect: v })}
    />
);

const TextureTiles = ({ value, onChange, labelId }) => (
    <div className="kh-aura-tiles" role="group" aria-labelledby={labelId}>
        {TEXTURES.map((t) => (
            <Button
                key={t.value}
                className="kh-aura-tile"
                isPressed={value === t.value}
                onClick={() => onChange(t.value)}
            >
                {t.image ? (
                    <span className="kh-aura-tile__swatch kh-aura-tile__swatch--custom" aria-hidden="true">{imageIcon}</span>
                ) : (
                    <span className={`kh-aura-tile__swatch kh-aura-tx-${t.value}`} aria-hidden="true" />
                )}
                <span>{t.label}</span>
            </Button>
        ))}
    </div>
);

/**
 * Inspector content of the Texture effect, placed by index.js: the appearance
 * part goes inside "Aura Appearance" under the Effect switch, the rest as panels.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes The block's setAttributes.
 * @param {string}   props.clientId      Block client id.
 * @param {Object}   props.media         PRO: { media, resolved } for the custom image.
 */
export const TextureAppearance = ({ attributes, setAttributes, clientId, media }) => {
    const { texture, textureIntensity } = attributes;
    const current = effectiveTexture(texture);
    const labelId = `kh-aura-tiles-${clientId}`;

    return (
        <>
            <InspectorNote text={__('The texture is drawn on the canvas over the area it covers. It never takes clicks or moves your content.', 'kinetichub')} />
            <p id={labelId} style={{ margin: '0 0 8px', fontWeight: 'bold' }}>{__('Texture', 'kinetichub')}</p>
            <TextureTiles value={current} onChange={(v) => setAttributes({ texture: v })} labelId={labelId} />

            
            {current !== texture && (
                <InspectorNote text={__('This block was set up with a KineticHub PRO texture. That setting is kept as saved; here it is shown as Film Grain.', 'kinetichub')} />
            )}
            <ProNote text={__('Paper texture, animated film grain with a visitor pause option, your own texture image from the Media Library, and advanced blend modes.', 'kinetichub')} />
            

            

            <RangeControl
                label={labelWithHelp(__('Intensity', 'kinetichub'), __('How strongly the texture shows. Subtle values (20 to 50) suit sections with a lot of text.', 'kinetichub'))}
                value={textureIntensity}
                onChange={(v) => setAttributes({ textureIntensity: v ?? 40 })}
                min={1}
                max={100}
                step={1}
                __nextHasNoMarginBottom
            />
        </>
    );
};



/**
 * Section | Page, with the placement notices. Replaces "Positioning & Layout" for textures.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes The block's setAttributes.
 * @param {string}   props.clientId      Block client id.
 */
export const TextureCoverage = ({ attributes, setAttributes, clientId }) => {
    const scope = 'page' === attributes.textureScope ? 'page' : 'section';
    const { isRootLevel, pageTextures } = useSelect(
        (select) => {
            const be = select(blockEditorStore);
            let count = 0;
            for (const id of be.getClientIdsWithDescendants()) {
                if ('kinetichub/ambient-aura' !== be.getBlockName(id)) {
                    continue;
                }
                const a = be.getBlockAttributes(id) || {};
                if ('texture' === a.effect && 'page' === a.textureScope) {
                    count++;
                }
            }
            return { isRootLevel: !be.getBlockRootClientId(clientId), pageTextures: count };
        },
        [clientId]
    );

    return (
        <PanelBody title={__('📍 Coverage', 'kinetichub')} initialOpen={true}>
            <Choice
                label={__('Covers', 'kinetichub')}
                value={scope}
                options={[['section', __('Section', 'kinetichub')], ['page', __('Page', 'kinetichub')]]}
                onChange={(v) => setAttributes({ textureScope: v })}
                help={'page' === scope
                    ? __('The whole screen, staying in place while the page scrolls. Use one page texture per page.', 'kinetichub')
                    : __('The Group, Cover or column this block is placed in. Place it inside the section you want to texture.', 'kinetichub')}
            />
            <div style={{ height: '12px' }} />
            {'section' === scope && isRootLevel && (
                <InspectorNotice status="info">
                    {__('This block is not inside a Group, so the texture covers the whole content area of the post. At the top level of a site template it is not drawn. Place it inside a Group to texture one section.', 'kinetichub')}
                </InspectorNotice>
            )}
            {'page' === scope && pageTextures > 1 && (
                <InspectorNotice>
                    {__('Another Ambient Aura already textures this whole page. Page textures add up, so keep one.', 'kinetichub')}
                </InspectorNotice>
            )}
        </PanelBody>
    );
};


