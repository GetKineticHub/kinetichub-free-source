/**
 * Block Library: every installed block, with search and filters, and Block Availability.
 *
 * Block Availability decides which blocks the block inserter offers. A disabled block
 * stays registered: content that already uses it keeps rendering and stays editable
 * (kinetichub_register_blocks()). Changes, single or bulk, stay pending until Save.
 * Enable all / Disable all act on every managed block, never only on the blocks the
 * current search or filters show. Every public block is managed (internal children never are).
 */
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import BlockCard from '../BlockCard';
import { ViewHeader } from '../ui';

/**
 * Confirmation before disabling every managed block: a native modal <dialog> (focus is
 * kept inside, Escape cancels, focus returns to the button that opened it). Cancel has the
 * initial focus.
 *
 * @param {Object}   props
 * @param {boolean}  props.open      Whether the dialog is shown.
 * @param {number}   props.count     Managed blocks that will be disabled.
 * @param {Function} props.onConfirm Confirm handler.
 * @param {Function} props.onCancel  Cancel handler (also Escape).
 */
function ConfirmDisableAll( { open, count, onConfirm, onCancel } ) {
	const ref = useRef( null );
	const cancelRef = useRef( null );

	useEffect( () => {
		const dialog = ref.current;
		if ( ! dialog ) {
			return;
		}
		if ( open && ! dialog.open ) {
			if ( typeof dialog.showModal === 'function' ) {
				dialog.showModal();
			} else {
				dialog.setAttribute( 'open', '' );
			}
			if ( cancelRef.current ) {
				cancelRef.current.focus();
			}
		} else if ( ! open && dialog.open ) {
			dialog.close();
		}
	}, [ open ] );

	return (
		<dialog
			ref={ ref }
			className="khd-dialog"
			aria-labelledby="khd-dialog-title"
			aria-describedby="khd-dialog-desc"
			onCancel={ ( event ) => {
				event.preventDefault();
				onCancel();
			} }
		>
			<h2 id="khd-dialog-title">
				{ __( 'Disable all blocks in the inserter?', 'kinetichub' ) }
			</h2>
			<p id="khd-dialog-desc">
				{ sprintf(
					/* translators: %d: number of blocks with an availability setting. */
					_n(
						'%d block will no longer appear in the block inserter. Blocks already on your pages remain available for editing and continue to render. The Switcher stays available. Nothing changes until you save.',
						'%d blocks will no longer appear in the block inserter. Blocks already on your pages remain available for editing and continue to render. The Switcher stays available. Nothing changes until you save.',
						count,
						'kinetichub'
					),
					count
				) }
			</p>
			<div className="khd-dialog__actions">
				<button
					type="button"
					ref={ cancelRef }
					className="khd-btn khd-btn--small"
					onClick={ onCancel }
				>
					{ __( 'Cancel', 'kinetichub' ) }
				</button>
				<button
					type="button"
					className="khd-btn khd-btn--small khd-btn--primary"
					onClick={ onConfirm }
				>
					{ __( 'Disable all', 'kinetichub' ) }
				</button>
			</div>
		</dialog>
	);
}

const norm = ( value ) =>
	String( value )
		.toLowerCase()
		.normalize( 'NFD' )
		.replace( /[\u0300-\u036f]/g, '' );

const Chip = ( { value, current, onSelect, children } ) => (
	<button
		type="button"
		className="khd-chip"
		aria-pressed={ value === current }
		onClick={ () => onSelect( value ) }
	>
		{ children }
	</button>
);

export default function Library( { data, edition, ctx } ) {
	const { blocks, categories, version } = data;
	const [ category, setCategory ] = useState( 'all' );
	const [ state, setState ] = useState( 'all' );
	const [ query, setQuery ] = useState( '' );
	const [ confirming, setConfirming ] = useState( false );
	const disableAllRef = useRef( null );
	const installed = blocks.length;
	// Available in the inserter: managed blocks that are enabled (+ any always-available block).
	const enabledCount = blocks.filter( ( b ) => ctx.isEnabled( b ) ).length;
	const managed = ctx.managed;
	const managedOn = managed.filter( ( b ) => ctx.isEnabled( b ) ).length;
	const ready = 'ready' === ctx.loadState;

	const enableAll = () => {
		ctx.setAllBlocks( true );
		ctx.announce(
			sprintf(
				/* translators: %d: number of blocks with an availability setting. */
				_n(
					'%d block set to Enabled. Save to apply.',
					'All %d blocks set to Enabled. Save to apply.',
					managed.length,
					'kinetichub'
				),
				managed.length
			)
		);
	};
	const confirmDisableAll = () => {
		setConfirming( false );
		ctx.setAllBlocks( false );
		ctx.announce(
			sprintf(
				/* translators: %d: number of blocks with an availability setting. */
				_n(
					'%d block set to Disabled. Save to apply.',
					'All %d blocks set to Disabled. Save to apply.',
					managed.length,
					'kinetichub'
				),
				managed.length
			)
		);
		if ( disableAllRef.current ) {
			disableAllRef.current.focus();
		}
	};
	const cancelDisableAll = () => {
		setConfirming( false );
		if ( disableAllRef.current ) {
			disableAllRef.current.focus();
		}
	};

	const shown = useMemo( () => {
		const q = norm( query.trim() );

		return blocks.filter( ( block ) => {
			if ( 'all' !== category && block.category !== category ) {
				return false;
			}

			const on = ctx.isEnabled( block );

			if (
				( 'enabled' === state && ! on ) ||
				( 'disabled' === state && on )
			) {
				return false;
			}

			if ( ! q ) {
				return true;
			}

			return [
				block.title,
				`kinetic ${ block.title }`,
				block.description,
				ctx.categoryLabel( block.category ),
			].some( ( text ) => norm( text ).includes( q ) );
		} );
	}, [ blocks, category, state, query, ctx ] );

	const filtered =
		'all' !== category || 'all' !== state || '' !== query.trim();
	const reset = () => {
		setCategory( 'all' );
		setState( 'all' );
		setQuery( '' );
	};

	return (
		<>
			<ViewHeader
				id="khd-h-library"
				title={ __( 'Block Library', 'kinetichub' ) }
				lead={ __(
					'Every KineticHub block installed on this site. Open the docs or a live demo, and choose which blocks the block inserter offers.',
					'kinetichub'
				) }
				aside={
					<div className="khd-counter">
						<b>
							{ enabledCount }/{ installed }
						</b>
						<span>{ __( 'in the inserter', 'kinetichub' ) }</span>
					</div>
				}
			/>

			<section className="khd-note" aria-labelledby="khd-avail-h">
				<div className="khd-note__text">
					<h2 id="khd-avail-h">
						{ __( 'Block Availability', 'kinetichub' ) }
					</h2>
					<p>
						{ __(
							'Choose which KineticHub blocks appear in the block inserter. Existing blocks on your pages remain available for editing and continue to render.',
							'kinetichub'
						) }
					</p>
				</div>
				<div
					className="khd-bulk"
					role="group"
					aria-labelledby="khd-bulk-label"
				>
					<span id="khd-bulk-label" className="khd-bulk__label">
						{ sprintf(
							/* translators: %d: number of blocks with an availability setting. */
							_n(
								'All %d block with an availability setting',
								'All %d blocks with an availability setting',
								managed.length,
								'kinetichub'
							),
							managed.length
						) }
					</span>
					<button
						type="button"
						className="khd-btn khd-btn--small"
						aria-disabled={ ! ready || managedOn === managed.length }
						onClick={ () =>
							ready && managedOn < managed.length && enableAll()
						}
					>
						{ __( 'Enable all', 'kinetichub' ) }
					</button>
					<button
						type="button"
						ref={ disableAllRef }
						className="khd-btn khd-btn--small"
						aria-disabled={ ! ready || 0 === managedOn }
						aria-haspopup="dialog"
						onClick={ () =>
							ready && managedOn > 0 && setConfirming( true )
						}
					>
						{ __( 'Disable all', 'kinetichub' ) }
					</button>
				</div>
				{ ctx.loadState !== 'ready' && (
					<p className="khd-note__warn">
						{ 'error' === ctx.loadState
							? __(
									'Your saved settings could not be loaded, so Block Availability cannot be changed. Reload the page to try again.',
									'kinetichub'
							  )
							: __(
									'Loading your saved settings…',
									'kinetichub'
							  ) }
					</p>
				) }
			</section>

			<div className="khd-toolbar">
				<div className="khd-search">
					<label htmlFor="khd-search" className="khd-sr">
						{ __( 'Search blocks', 'kinetichub' ) }
					</label>
					<input
						id="khd-search"
						type="search"
						value={ query }
						placeholder={ __( 'Search blocks', 'kinetichub' ) }
						autoComplete="off"
						onChange={ ( event ) => setQuery( event.target.value ) }
					/>
				</div>
				<div
					className="khd-chips"
					role="group"
					aria-label={ __( 'Category', 'kinetichub' ) }
				>
					<Chip
						value="all"
						current={ category }
						onSelect={ setCategory }
					>
						{ __( 'All', 'kinetichub' ) }
					</Chip>
					{ categories.map( ( c ) => (
						<Chip
							key={ c.id }
							value={ c.id }
							current={ category }
							onSelect={ setCategory }
						>
							{ c.label }
						</Chip>
					) ) }
				</div>
				<div
					className="khd-chips khd-chips--state"
					role="group"
					aria-label={ __( 'Status', 'kinetichub' ) }
				>
					<Chip value="all" current={ state } onSelect={ setState }>
						{ __( 'Any status', 'kinetichub' ) }
					</Chip>
					<Chip
						value="enabled"
						current={ state }
						onSelect={ setState }
					>
						{ __( 'Enabled', 'kinetichub' ) }
					</Chip>
					<Chip
						value="disabled"
						current={ state }
						onSelect={ setState }
					>
						{ __( 'Disabled', 'kinetichub' ) }
					</Chip>
				</div>
			</div>

			<p className="khd-results" role="status">
				{ filtered
					? sprintf(
							/* translators: 1: blocks shown, 2: blocks installed. */
							_n(
								'Showing %1$d of %2$d block',
								'Showing %1$d of %2$d blocks',
								installed,
								'kinetichub'
							),
							shown.length,
							installed
					  )
					: sprintf(
							/* translators: %d: blocks installed. */
							_n(
								'%d block',
								'%d blocks',
								installed,
								'kinetichub'
							),
							installed
					  ) }
				{ filtered && (
					<button
						type="button"
						className="khd-link"
						onClick={ reset }
					>
						{ __( 'Clear filters', 'kinetichub' ) }
					</button>
				) }
			</p>

			{ shown.length > 0 ? (
				<div className="khd-grid">
					{ shown.map( ( block ) => (
						<BlockCard
							key={ block.id }
							block={ block }
							categoryLabel={ ctx.categoryLabel(
								block.category
							) }
							version={ version }
							note={
								edition.blockNote
									? edition.blockNote( block.id )
									: null
							}
							enabled={ ctx.isEnabled( block ) }
							onToggle={ ctx.toggleBlock }
							manage
							switchable={ 'ready' === ctx.loadState }
							headingLevel={ 2 }
						/>
					) ) }
				</div>
			) : (
				<div className="khd-empty">
					<p>
						{ __( 'No blocks match these filters.', 'kinetichub' ) }
					</p>
					<button
						type="button"
						className="khd-btn khd-btn--small"
						onClick={ reset }
					>
						{ __( 'Clear filters', 'kinetichub' ) }
					</button>
				</div>
			) }

			<ConfirmDisableAll
				open={ confirming }
				count={ managed.length }
				onConfirm={ confirmDisableAll }
				onCancel={ cancelDisableAll }
			/>
		</>
	);
}
