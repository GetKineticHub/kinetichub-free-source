/**
 * Inserter previews (1.4.0 M11a).
 *
 * The block Inserter shows a block's `example` when the pointer rests on the block
 * (core behaviour: mouse hover only; keyboard and touch users get no preview there,
 * for any block). This adds that `example` to a KineticHub block and, inside that
 * preview only, shows the block's preview file instead of its editor: a static poster,
 * or the short animation when the visitor allows motion. The files are the ones the
 * KineticHub dashboard shows, resolved per edition on the server
 * (includes/kinetichub-previews.php) and handed to the editor as
 * window.kinetichubPreviews.
 *
 * Gate. Core sets the editor setting isPreviewMode (WordPress 6.6: the
 * __unstableIsPreviewMode name) in every block preview, including pattern and
 * transform previews. So the file is shown only when the block ALSO carries the
 * example-only marker, which exists only in the block created from this `example`:
 * the class name below, or, for a block without custom class names, the same flag in
 * the core metadata attribute. A pattern or any saved block renders its own editor.
 * Nothing is stored: inserting a block never uses the example's attributes.
 *
 * Loading. The URLs are plain data. An image is requested only when core mounts the
 * preview, and core unmounts it when the pointer leaves, so at most one plays.
 */
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';

export const PREVIEW_CLASS = 'kh-inserter-preview';
const PREVIEW_FLAG = 'kinetichubInserterPreview';

const isExampleBlock = ( attributes ) => {
	if ( ! attributes ) {
		return false;
	}

	const className =
		typeof attributes.className === 'string' ? attributes.className : '';

	return (
		className.split( /\s+/ ).includes( PREVIEW_CLASS ) ||
		!! ( attributes.metadata && attributes.metadata[ PREVIEW_FLAG ] )
	);
};

const previewFiles = ( name ) => {
	const all =
		typeof window !== 'undefined' ? window.kinetichubPreviews : null;
	const files = all && all[ name ];

	return files && files.poster ? files : null;
};

function InserterPreviewImage( { files } ) {
	return (
		<figure className="kh-inserter-preview__figure" style={ { margin: 0 } }>
			<picture>
				{ files.animated && (
					<source
						media="(prefers-reduced-motion: reduce)"
						srcSet={ files.poster }
					/>
				) }
				<img
					src={ files.animated || files.poster }
					width={ 480 }
					height={ 300 }
					alt=""
					draggable="false"
					style={ {
						display: 'block',
						width: '100%',
						height: 'auto',
						maxWidth: 'none',
					} }
				/>
			</picture>
		</figure>
	);
}

/**
 * Adds the Inserter `example` to a block's settings and wraps its edit component.
 *
 * @param {string} name     Registered block name.
 * @param {Object} settings Block settings passed to registerBlockType.
 * @return {Object} The settings with `example` and the wrapped `edit`.
 */
export function withInserterPreview( name, settings ) {
	const Edit = settings.edit;

	function InserterPreviewEdit( props ) {
		const isPreview = useSelect( ( select ) => {
			const editorSettings = select( blockEditorStore ).getSettings();

			// WordPress 6.8+ always carries isPreviewMode; the old name is
			// read only when it is absent (6.6/6.7), as reading it on 6.8+
			// logs a deprecation notice.
			return !! ( 'isPreviewMode' in editorSettings
				? editorSettings.isPreviewMode
				: editorSettings.__unstableIsPreviewMode );
		}, [] );

		const files =
			isPreview && isExampleBlock( props.attributes )
				? previewFiles( name )
				: null;

		if ( files ) {
			return <InserterPreviewImage files={ files } />;
		}

		return <Edit { ...props } />;
	}

	return {
		...settings,
		example: {
			viewportWidth: 480,
			attributes: {
				className: PREVIEW_CLASS,
				metadata: { [ PREVIEW_FLAG ]: true },
			},
		},
		edit: InserterPreviewEdit,
	};
}
