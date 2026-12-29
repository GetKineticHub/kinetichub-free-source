/**
 * Switcher Panel - editor.
 *
 * Every panel keeps both its image attributes and its inner blocks, whatever
 * the switcher's mode: the inner blocks stay in the block tree in Media Mode
 * (only hidden), so they serialise unchanged, and the image attributes stay in
 * Content Mode. Switching mode never adds, removes or rewrites content.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InnerBlocks,
	InspectorControls,
	RichText,
	MediaUpload,
	MediaUploadCheck,
	MediaPlaceholder,
	Warning,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	PanelBody,
	Button,
	TextControl,
	TextareaControl,
	ToggleControl,
	FocalPointPicker,
	BaseControl,
} from '@wordpress/components';
import { getBlockTypes } from '@wordpress/blocks';
import { useSelect, useDispatch } from '@wordpress/data';
import { InspectorNote } from '../../components/InspectorUX';
import { PANEL_BLOCK, SWITCHER_BLOCK, PANEL_CAP, effective } from './model';
import { TAB_ICONS, iconLabels, TabIcon } from './icons';

/*
 * Blocks a panel accepts: everything except another switcher or a loose panel
 * (no nested switchers in 1.4.0). Computed on first use, after every block type
 * is registered.
 */
let allowedInPanel = null;
const panelAllowed = () => {
	if ( ! allowedInPanel ) {
		allowedInPanel = getBlockTypes()
			.map( ( b ) => b.name )
			.filter( ( n ) => n !== SWITCHER_BLOCK && n !== PANEL_BLOCK );
	}
	return allowedInPanel;
};

export default function PanelEdit( {
	attributes: a,
	setAttributes,
	clientId,
	context,
} ) {
	const mode =
		context[ 'kinetichub/switcher-mode' ] === 'content'
			? 'content'
			: 'media';
	const { index, rootId, parentAttrs, misplaced } = useSelect(
		( select ) => {
			const be = select( blockEditorStore );
			const root = be.getBlockRootClientId( clientId );
			return {
				index: be.getBlockIndex( clientId ),
				rootId: root,
				parentAttrs: root ? be.getBlockAttributes( root ) || {} : {},
				misplaced: be.getBlockName( root ) !== SWITCHER_BLOCK,
			};
		},
		[ clientId ]
	);
	const { removeBlock, updateBlockAttributes } =
		useDispatch( blockEditorStore );
	const kept = ! misplaced && index >= PANEL_CAP;
	const blockProps = useBlockProps( {
		className:
			'kh-sw__panel is-active khsw-panel' + ( kept ? ' is-kept' : '' ),
	} );

	/*
	 * Always called (hook order) so the panel's block list keeps its settings;
	 * its children are rendered only in Content Mode. In Media Mode they stay in
	 * the block store and serialise unchanged (CF-SW0 retention M -> C -> M). No
	 * `template`: it would fill every EMPTY panel with starter blocks the moment
	 * the switcher enters Content Mode, so Media -> Content -> Media would add
	 * blocks to saved content. New panels receive starter blocks when created.
	 */
	const inner = useInnerBlocksProps(
		mode === 'content' && ! misplaced
			? blockProps
			: { className: 'khsw-hidden-inner' },
		{
			templateLock: false,
			allowedBlocks: panelAllowed(),
			renderAppender:
				mode === 'content' ? InnerBlocks.ButtonBlockAppender : false,
		}
	);

	const isDefault =
		! misplaced &&
		( parentAttrs.defaultPanel
			? parentAttrs.defaultPanel === a.panelId
			: index === 0 );
	const labels = iconLabels();
	const pickMedia = ( m ) =>
		setAttributes( {
			mediaId: m.id,
			mediaUrl: m.url,
			mediaAlt: m.alt || '',
			mediaFocal: undefined,
		} );

	const keptNote = kept ? (
		<p className="khsw-kept-note">
			{ sprintf(
				/* translators: 1: panel number, 2: maximum number of panels. */
				__(
					'Panel %1$d is kept in your content but not shown on your site (up to %2$d panels are shown).',
					'kinetichub'
				),
				index + 1,
				PANEL_CAP
			) }
		</p>
	) : null;

	const inspector = (
		<InspectorControls>
			<PanelBody title={ __( 'Tab', 'kinetichub' ) } initialOpen>
				<TextControl
					label={ __( 'Label', 'kinetichub' ) }
					value={ a.label }
					onChange={ ( v ) => setAttributes( { label: v } ) }
					__next40pxDefaultSize
				/>
				<TextareaControl
					label={ __( 'Description', 'kinetichub' ) }
					help={ __(
						'Shown by Feature Cards and side tabs, and read by screen readers.',
						'kinetichub'
					) }
					value={ a.description }
					onChange={ ( v ) => setAttributes( { description: v } ) }
					rows={ 2 }
				/>
				<BaseControl
					label={ __( 'Icon', 'kinetichub' ) }
					id={ 'khsw-icon-' + clientId }
				>
					<div
						className="khsw-icons"
						role="group"
						aria-label={ __( 'Icon', 'kinetichub' ) }
					>
						<Button
							className="khsw-icons__item"
							isPressed={ ! a.icon }
							onClick={ () => setAttributes( { icon: '' } ) }
							label={ __( 'No icon', 'kinetichub' ) }
							showTooltip
						>
							<span aria-hidden="true">–</span>
						</Button>
						{ Object.keys( TAB_ICONS ).map( ( name ) => (
							<Button
								key={ name }
								className="khsw-icons__item"
								isPressed={ a.icon === name }
								onClick={ () =>
									setAttributes( { icon: name } )
								}
								label={ labels[ name ] }
								showTooltip
							>
								<TabIcon name={ name } />
							</Button>
						) ) }
					</div>
				</BaseControl>
				{ ! parentAttrs.showIcons && a.icon ? (
					<InspectorNote
						text={ __(
							'Icons are turned off for this switcher (Selector settings).',
							'kinetichub'
						) }
					/>
				) : null }
				{ ! misplaced && ! kept ? (
					<ToggleControl
						label={ __( 'Open this panel first', 'kinetichub' ) }
						checked={ isDefault }
						disabled={ isDefault && ! parentAttrs.defaultPanel }
						onChange={ ( v ) =>
							updateBlockAttributes( rootId, {
								defaultPanel: v ? a.panelId : '',
							} )
						}
					/>
				) : null }
			</PanelBody>
			
			{ mode === 'media' ? (
				<PanelBody title={ __( 'Image', 'kinetichub' ) } initialOpen>
					<MediaUploadCheck>
						<MediaUpload
							allowedTypes={ [ 'image' ] }
							value={ a.mediaId }
							onSelect={ pickMedia }
							render={ ( { open } ) => (
								<Button
									variant="secondary"
									onClick={ open }
									__next40pxDefaultSize
								>
									{ a.mediaUrl
										? __( 'Replace image', 'kinetichub' )
										: __( 'Choose image', 'kinetichub' ) }
								</Button>
							) }
						/>
					</MediaUploadCheck>
					{ a.mediaUrl ? (
						<Button
							variant="link"
							isDestructive
							className="khsw-remove-media"
							onClick={ () =>
								setAttributes( {
									mediaId: undefined,
									mediaUrl: '',
									mediaAlt: '',
									mediaFocal: undefined,
								} )
							}
						>
							{ __( 'Remove image', 'kinetichub' ) }
						</Button>
					) : null }
					<TextareaControl
						label={ __( 'Alternative text', 'kinetichub' ) }
						help={ __(
							'Describe what the image shows. Leave empty only if it is decorative.',
							'kinetichub'
						) }
						value={ a.mediaAlt }
						onChange={ ( v ) => setAttributes( { mediaAlt: v } ) }
						rows={ 2 }
					/>
					{ a.mediaUrl &&
					effective( parentAttrs, 'mediaFit' ) === 'cover' ? (
						<FocalPointPicker
							label={ __( 'Focal point', 'kinetichub' ) }
							url={ a.mediaUrl }
							value={ a.mediaFocal || { x: 0.5, y: 0.5 } }
							onChange={ ( v ) =>
								setAttributes( { mediaFocal: v } )
							}
						/>
					) : null }
					<TextControl
						label={ __( 'Caption title', 'kinetichub' ) }
						value={ a.title }
						onChange={ ( v ) => setAttributes( { title: v } ) }
						__next40pxDefaultSize
					/>
					<TextareaControl
						label={ __( 'Caption text', 'kinetichub' ) }
						value={ a.text }
						onChange={ ( v ) => setAttributes( { text: v } ) }
						rows={ 3 }
					/>
				</PanelBody>
			) : null }
		</InspectorControls>
	);

	if ( misplaced ) {
		// Possible only through 'ancestor' (e.g. pasted into a Group inside a panel).
		// Never rendered on the site; its content stays in the block tree.
		return (
			<div { ...blockProps } data-khsw-misplaced="1">
				<Warning
					actions={ [
						<Button
							key="remove"
							variant="secondary"
							onClick={ () => removeBlock( clientId ) }
						>
							{ __( 'Remove panel', 'kinetichub' ) }
						</Button>,
					] }
				>
					{ __(
						'A switcher panel only works directly inside a Kinetic Switcher, so it is not shown on your site here. Move it into a switcher or remove it.',
						'kinetichub'
					) }
				</Warning>
				<div className="khsw-hidden-inner">{ inner.children }</div>
			</div>
		);
	}

	if ( mode === 'content' ) {
		return (
			<>
				{ inspector }
				<div { ...inner }>
					{ keptNote }
					{ inner.children }
				</div>
			</>
		);
	}

	const caption = effective( parentAttrs, 'captionPlacement' );
	return (
		<>
			{ inspector }
			<div { ...blockProps }>
				{ keptNote }
				{ ! a.mediaUrl ? (
					<MediaPlaceholder
						icon="format-image"
						labels={ {
							title: a.label || __( 'Panel image', 'kinetichub' ),
							instructions: __(
								'Upload or choose the image for this panel.',
								'kinetichub'
							),
						} }
						allowedTypes={ [ 'image' ] }
						onSelect={ pickMedia }
					/>
				) : (
					<figure className="kh-sw__figure">
						<div className="kh-sw__media">
							<img
								src={ a.mediaUrl }
								alt={ a.mediaAlt }
								style={
									a.mediaFocal
										? {
												'--sw-pos': `${
													a.mediaFocal.x * 100
												}% ${ a.mediaFocal.y * 100 }%`,
										  }
										: undefined
								}
							/>
						</div>
						{ caption !== 'none' ? (
							<figcaption className="kh-sw__caption">
								<RichText
									tagName="p"
									className="kh-sw__title"
									value={ a.title }
									allowedFormats={ [] }
									placeholder={ __(
										'Caption title',
										'kinetichub'
									) }
									onChange={ ( v ) =>
										setAttributes( { title: v } )
									}
								/>
								<RichText
									tagName="p"
									className="kh-sw__text"
									value={ a.text }
									allowedFormats={ [
										'core/bold',
										'core/italic',
									] }
									placeholder={ __(
										'Caption text',
										'kinetichub'
									) }
									onChange={ ( v ) =>
										setAttributes( { text: v } )
									}
								/>
							</figcaption>
						) : null }
					</figure>
				) }
			</div>
		</>
	);
}
