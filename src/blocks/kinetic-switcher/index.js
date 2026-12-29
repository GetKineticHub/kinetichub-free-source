/**
 * Kinetic Switcher - editor registration.
 *
 * Registers the public kinetichub/switcher block and its internal
 * kinetichub/switcher-panel child (no editor script of its own). Both are
 * dynamic: saved content is block comments plus the panels' inner blocks, and
 * render.php builds the markup.
 */
import './style.scss';
import { registerBlockType } from '@wordpress/blocks';
import { InnerBlocks } from '@wordpress/block-editor';
import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';
import panelMetadata from '../kinetic-switcher-panel/block.json';
import SwitcherEdit from './edit';
import PanelEdit from './panel-edit';

const switcherIcon = (
	<svg
		width="24"
		height="24"
		viewBox="0 0 24 24"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
		focusable="false"
	>
		<rect x="3" y="3.5" width="6" height="3" rx="1.5" fill="currentColor" />
		<rect
			x="10.5"
			y="3.5"
			width="5"
			height="3"
			rx="1.5"
			stroke="currentColor"
			strokeWidth="1.25"
		/>
		<rect
			x="17"
			y="3.5"
			width="4"
			height="3"
			rx="1.5"
			stroke="currentColor"
			strokeWidth="1.25"
		/>
		<rect
			x="3"
			y="9"
			width="18"
			height="11.5"
			rx="2.5"
			stroke="currentColor"
			strokeWidth="1.5"
		/>
		<path
			d="M6.5 17l3.5-4 2.5 2.5 2-2 3 3.5"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
			strokeLinejoin="round"
		/>
	</svg>
);

// Block Availability: 'supports' comes from the server's definition of the block, which
// carries supports.inserter = false while the block is disabled (kinetichub_register_blocks()).
// Spreading the bundled block.json supports here would override it and keep a disabled block
// in the inserter.
const { supports: bundledSupports, ...blockMetadata } = metadata; // eslint-disable-line no-unused-vars

registerBlockType( metadata.name, withInserterPreview(metadata.name, {
	...blockMetadata,
	icon: switcherIcon,
	edit: SwitcherEdit,
	save: () => <InnerBlocks.Content />,
}) );

registerBlockType( panelMetadata.name, {
	...panelMetadata,
	icon: 'format-image',
	edit: PanelEdit,
	save: () => <InnerBlocks.Content />,
	/*
	 * List View and screen-reader name: the panel's label. Experimental API; where
	 * it is missing, List View falls back to the default name "Switcher Panel".
	 */
	__experimentalLabel: ( attrs, { context } = {} ) => {
		if ( context !== 'list-view' && context !== 'accessibility' ) {
			return undefined;
		}
		const label = ( attrs.label || '' ).replace( /<[^>]*>/g, '' ).trim();
		return label || undefined;
	},
} );
