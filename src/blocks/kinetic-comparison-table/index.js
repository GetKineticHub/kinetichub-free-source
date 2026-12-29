/**
 * Kinetic Comparison Table - editor registration.
 *
 * Dynamic block: saved content is the block comment with its attributes, and
 * render.php builds the markup. edit.js is the in-canvas editor.
 */
import './style.scss';
import { registerBlockType } from '@wordpress/blocks';
import metadata from './block.json';
import { withInserterPreview } from '../../components/InserterPreview';
import ComparisonTableEdit from './edit';

const comparisonIcon = (
	<svg
		width="24"
		height="24"
		viewBox="0 0 24 24"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
		focusable="false"
	>
		<rect
			x="2.75"
			y="7.25"
			width="8"
			height="13"
			rx="2"
			stroke="currentColor"
			strokeWidth="1.5"
		/>
		<rect
			x="13.25"
			y="3.75"
			width="8"
			height="16.5"
			rx="2"
			stroke="currentColor"
			strokeWidth="1.5"
		/>
		<path
			d="M5.4 11.4l2.7 2.7M8.1 11.4l-2.7 2.7M5 17.25h3.5M15.5 16.75h3.5"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
		/>
		<path
			d="M15.4 10.6l1.5 1.5 2.7-3.1"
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
	icon: comparisonIcon,
	edit: ComparisonTableEdit,
	save: () => null,
}) );
