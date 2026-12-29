/**
 * Kinetic Comparison Table - the in-canvas editing grid.
 *
 * One dataset is edited as a grid whatever the presentation (the site draws it as
 * a table, cards, a ladder or a duel from the same data). Performance and
 * keyboard design, validated at 8 columns x 60 rows in M2:
 *
 * - Editing mounts only in the active cell. Every other cell is a static button,
 *   so opening a large table mounts no editable at all.
 * - Rows are memoised and the operations keep untouched row objects by reference,
 *   so typing in one cell re-renders one row.
 * - Keyboard (roving focus, one tab stop): arrows move between cells, Home / End
 *   go to the row ends, Enter or F2 edits, Escape leaves editing, Alt + arrows move
 *   while editing. Keys are bound natively on the grid: the canvas iframe's React
 *   root sits below Gutenberg's own handlers.
 * - #12: number and price drafts re-sync on any outside write (undo, redo), and
 *   commit only when the author typed, so undo is never re-committed on blur.
 */
import { __, sprintf } from '@wordpress/i18n';
import { RichText } from '@wordpress/block-editor';
import { memo, useEffect, useRef, useState } from '@wordpress/element';
import * as L from './layer/ct-layer';
import { whyText } from './shared';

export const KINDS = {
	status: [ 'yes', 'partial', 'no', 'na', 'text', '' ],
	number: [ 'number', 'unlimited', 'no', 'na', 'text', '' ],
	text: [ 'text', 'yes', 'no', 'na', '' ],
};
const KIND_GLYPH = {
	yes: '✓',
	partial: '~',
	no: '✗',
	na: '–',
	text: 'T',
	number: '#',
	unlimited: '∞',
	'': '?',
};
export const kindLabel = ( k ) =>
	( {
		yes: __( 'Included', 'kinetichub' ),
		partial: __( 'Partly included', 'kinetichub' ),
		no: __( 'Not included', 'kinetichub' ),
		na: __( 'Not applicable', 'kinetichub' ),
		text: __( 'Text', 'kinetichub' ),
		number: __( 'Number', 'kinetichub' ),
		unlimited: __( 'Unlimited', 'kinetichub' ),
		'': __( 'Not specified', 'kinetichub' ),
	} )[ k ];

const TEXT_FORMATS = [ 'core/bold', 'core/italic', 'core/link' ];
const sr = ( text ) => <span className="kh-ct__sr">{ text }</span>;

/**
 * Formatted price (mirrors render.php), or the price text.
 *
 * @param {Object}      a       Block attributes (currency settings).
 * @param {Object}      col     The column.
 * @param {Object|null} variant The price variant shown.
 * @param {Object}      sep     `{ dec, tho }` separators.
 * @return {Object} `{ main, suffix }`.
 */
export const priceText = ( a, col, variant, sep ) => {
	const p = ( variant && L.priceFor( col, variant.id ) ) || {};
	if ( L.isDecimal( p.amount ) ) {
		const num = L.formatNumber( p.amount, sep.dec, sep.tho );
		const sym = a.currencySymbol === undefined ? '$' : a.currencySymbol;
		const main =
			a.currencyPosition === 'after' ? num + ' ' + sym : sym + num;
		const suffix = p.suffix || ( variant && variant.suffix ) || '';
		return { main, suffix };
	}
	return { main: p.text || '', suffix: '' };
};

function CellValue( { row, cell, sep } ) {
	const n = L.normalizeCell( row, cell );
	if ( n.state === 'unknown' ) {
		return (
			<span className="kh-ct__unknown">
				{ __( 'Not specified', 'kinetichub' ) }
			</span>
		);
	}
	switch ( cell.kind ) {
		case 'yes':
		case 'no':
			return (
				<>
					<span
						className={ 'kh-ct__ic kh-ct__ic--' + cell.kind }
						aria-hidden="true"
					/>
					{ sr( kindLabel( cell.kind ) ) }
				</>
			);
		case 'partial':
			return (
				<>
					<span
						className="kh-ct__ic kh-ct__ic--partial"
						aria-hidden="true"
					/>
					{ sr( kindLabel( 'partial' ) ) }
					{ cell.text ? (
						<>
							{ ' ' }
							<RichText.Content
								tagName="span"
								className="kh-ct__ctext"
								value={ cell.text }
							/>
						</>
					) : null }
				</>
			);
		case 'unlimited':
			return __( 'Unlimited', 'kinetichub' );
		case 'na':
			return (
				<>
					<span aria-hidden="true">–</span>
					{ sr( kindLabel( 'na' ) ) }
				</>
			);
		case 'number':
			if ( n.kind === 'number' ) {
				return (
					L.formatNumber( cell.num, sep.dec, sep.tho ) +
					( row.unit ? ' ' + row.unit : '' )
				);
			}
			return (
				<span className="khct-warn" title={ whyText( n.why ) }>
					{ cell.num }
					<span aria-hidden="true"> ⚠</span>
					{ sr( whyText( n.why ) ) }
				</span>
			);
		default:
			return (
				<RichText.Content tagName="span" value={ cell.text || '' } />
			);
	}
}

/**
 * A static cell: a button that holds the roving tab stop when it is the active cell.
 *
 * @param {Object}   props
 * @param {string}   props.r          Row key (a row id, or @name / @price / @cta).
 * @param {string}   props.c          Column key (a column id, or @label).
 * @param {boolean}  props.active     Whether this cell holds the tab stop.
 * @param {Function} props.onActivate (r, c, edit) => void.
 * @param {string}   props.label      Optional accessible name.
 * @param {*}        props.children   The static content.
 */
function CellButton( { r, c, active, onActivate, label, children } ) {
	return (
		<button
			type="button"
			className="khct-cell"
			data-r={ r }
			data-c={ c }
			tabIndex={ active ? 0 : -1 }
			aria-label={ label }
			onMouseDown={ ( e ) => {
				// A press edits at once (DEF-M10b-3): the cell left behind shrinks when its editor
				// closes, so waiting for the click would let the row move under the pointer.
				// Not moving focus here keeps the open editor until the new one mounts.
				if ( e.button !== 0 ) {
					return;
				}
				e.preventDefault();
				onActivate( r, c, true );
			} }
			onClick={ ( e ) => {
				e.preventDefault(); // a link inside a label or value never navigates the canvas
				if ( e.detail === 0 ) {
					onActivate( r, c, true ); // Enter or Space on the focused cell
				}
			} }
			onFocus={ () => onActivate( r, c, false ) }
		>
			{ children }
		</button>
	);
}

/**
 * Number entry with a draft (defect #12): the draft re-syncs whenever the stored
 * value changes from outside, and commits only after the author typed.
 *
 * @param {Object}   props
 * @param {string}   props.value       Stored value as shown.
 * @param {Function} props.onCommit    Receives the typed text.
 * @param {string}   props.label       Accessible name.
 * @param {string}   props.placeholder Placeholder.
 * @param {string}   props.className   Extra class.
 * @param {string}   props.inputMode   Virtual keyboard hint.
 */
export function DraftInput( {
	value,
	onCommit,
	label,
	placeholder,
	className,
	inputMode = 'decimal',
} ) {
	const [ v, setV ] = useState( value || '' );
	const dirty = useRef( false );
	const latest = useRef( { v, onCommit } );
	latest.current = { v, onCommit };
	useEffect( () => {
		setV( value || '' );
		dirty.current = false;
	}, [ value ] );
	// Moving with Alt + arrows, Escape or a click elsewhere removes the input without a blur
	// event: keep what the author typed (DEF-M10b-3). After an undo the draft re-synced above,
	// so nothing stale is committed (#12).
	useEffect(
		() => () => {
			if ( dirty.current ) {
				dirty.current = false;
				latest.current.onCommit( latest.current.v );
			}
		},
		[]
	);
	const commit = () => {
		if ( ! dirty.current ) {
			return;
		}
		dirty.current = false;
		onCommit( v );
	};
	return (
		<input
			className={ 'khct-input ' + ( className || '' ) }
			type="text"
			inputMode={ inputMode }
			aria-label={ label }
			value={ v }
			placeholder={ placeholder }
			onChange={ ( e ) => {
				dirty.current = true;
				setV( e.target.value );
			} }
			onBlur={ commit }
			onKeyDown={ ( e ) => {
				if ( e.key === 'Enter' ) {
					e.preventDefault();
					commit();
				}
			} }
		/>
	);
}

/*
 * The value-kind switch shown inside the cell being edited.
 */
function KindSwitch( { row, cell, onKind } ) {
	const kinds = KINDS[ row.valueType ] || KINDS.status;
	const current = cell && cell.kind ? cell.kind : '';
	return (
		<span
			className="khct-kinds"
			role="group"
			aria-label={ __( 'Value', 'kinetichub' ) }
		>
			{ kinds.map( ( k ) => (
				<button
					key={ k || 'unset' }
					type="button"
					className="khct-kind"
					aria-pressed={ current === k }
					aria-label={ kindLabel( k ) }
					title={ kindLabel( k ) }
					data-kind={ k }
					onClick={ () => onKind( k ) }
				>
					<span aria-hidden="true">{ KIND_GLYPH[ k ] }</span>
				</button>
			) ) }
		</span>
	);
}

function CellEditor( { row, cell, col, sep, on } ) {
	const kind = cell && cell.kind ? cell.kind : '';
	let body = null;
	if ( kind === 'number' ) {
		body = (
			<DraftInput
				className="khct-num"
				value={ cell.num || '' }
				label={ sprintf(
					/* translators: 1: feature name, 2: column name. */
					__( '%1$s for %2$s', 'kinetichub' ),
					L.collapse( row.label ),
					L.collapse( col.name )
				) }
				placeholder={ L.formatNumber( '1234.5', sep.dec, sep.tho ) }
				onCommit={ ( raw ) => on.number( row.id, col.id, raw ) }
			/>
		);
	} else if ( kind === 'text' || kind === 'partial' ) {
		body = (
			<RichText
				tagName="span"
				className="khct-rt"
				value={ cell.text || '' }
				onChange={ ( text ) => on.cell( row.id, col.id, { text } ) }
				allowedFormats={ TEXT_FORMATS }
				placeholder={
					kind === 'partial'
						? __( 'Detail (optional)', 'kinetichub' )
						: __( 'Value', 'kinetichub' )
				}
				aria-label={ sprintf(
					/* translators: 1: feature name, 2: column name. */
					__( '%1$s for %2$s', 'kinetichub' ),
					L.collapse( row.label ),
					L.collapse( col.name )
				) }
			/>
		);
	} else {
		body = <CellValue row={ row } cell={ cell } sep={ sep } />;
	}
	const n = L.normalizeCell( row, cell );
	return (
		<span className="khct-edit">
			<span className="khct-edit__value">{ body }</span>
			<KindSwitch
				row={ row }
				cell={ cell }
				onKind={ ( k ) => on.kind( row.id, col.id, k ) }
			/>
			{ n.why && whyText( n.why ) && kind === 'number' && (
				<span className="khct-why">{ whyText( n.why ) }</span>
			) }
		</span>
	);
}

/**
 * One body row. Memoised: it re-renders only when its row object, the shown
 * columns, its active cell or the separators change.
 */
export const BodyRow = memo( function BodyRow( {
	row,
	cols,
	activeCol,
	stopCol,
	editing,
	sep,
	lead,
	on,
} ) {
	const isActive = ( c ) => activeCol === c;
	// the roving tab stop: the active cell, or the grid's default stop while none is active
	const isStop = ( c ) => isActive( c ) || stopCol === c;
	if ( row.kind === 'group' ) {
		const editingLabel = isActive( '@label' ) && editing;
		return (
			<tr className="kh-ct__g" data-row={ row.id }>
				<th
					scope="rowgroup"
					colSpan={ cols.length + 1 }
					className={ isActive( '@label' ) ? 'is-active' : '' }
				>
					{ editingLabel ? (
						<RichText
							tagName="span"
							className="khct-rt"
							value={ row.label }
							onChange={ ( label ) => on.label( row.id, label ) }
							allowedFormats={ [] }
							placeholder={ __( 'Group heading', 'kinetichub' ) }
							aria-label={ __( 'Group heading', 'kinetichub' ) }
						/>
					) : (
						<CellButton
							r={ row.id }
							c="@label"
							active={ isStop( '@label' ) }
							onActivate={ on.activate }
						>
							<RichText.Content
								tagName="span"
								value={
									row.label ||
									__( 'Group heading', 'kinetichub' )
								}
							/>
						</CellButton>
					) }
				</th>
			</tr>
		);
	}
	return (
		<tr data-row={ row.id }>
			<th
				scope="row"
				className={ isActive( '@label' ) ? 'is-active' : '' }
			>
				{ isActive( '@label' ) && editing ? (
					<RichText
						tagName="span"
						className="khct-rt kh-ct__label"
						value={ row.label }
						onChange={ ( label ) => on.label( row.id, label ) }
						allowedFormats={ TEXT_FORMATS }
						placeholder={ __( 'Feature', 'kinetichub' ) }
						aria-label={ __( 'Feature name', 'kinetichub' ) }
					/>
				) : (
					<CellButton
						r={ row.id }
						c="@label"
						active={ isStop( '@label' ) }
						onActivate={ on.activate }
					>
						<span className="kh-ct__label">
							{ row.label ? (
								<RichText.Content
									tagName="span"
									value={ row.label }
								/>
							) : (
								<span className="khct-empty">
									{ __( 'Feature', 'kinetichub' ) }
								</span>
							) }
						</span>
						{ L.collapse( row.note ) && (
							<span
								className="khct-note-mark"
								title={ L.collapse( row.note ) }
							>
								<span aria-hidden="true">i</span>
								{ sr(
									__( 'Has a feature note', 'kinetichub' )
								) }
							</span>
						) }
					</CellButton>
				) }
			</th>
			{ cols.map( ( c ) => {
				const cell = L.findCell( row, c.id );
				const active = isActive( c.id );
				return (
					<td
						key={ c.id }
						data-col={ c.id }
						className={
							( active ? 'is-active ' : '' ) +
							( c.recommended ? 'is-rec' : '' )
						}
					>
						{ active && editing ? (
							<CellEditor
								row={ row }
								cell={ cell }
								col={ c }
								sep={ sep }
								on={ on }
							/>
						) : (
							<CellButton
								r={ row.id }
								c={ c.id }
								active={ active || stopCol === c.id }
								onActivate={ on.activate }
							>
								<CellValue
									row={ row }
									cell={ cell }
									sep={ sep }
								/>
							</CellButton>
						) }
						{ lead && lead.leaders.includes( c.id ) && (
							<span className="kh-ct__lead">
								{ lead.tie
									? __( 'Tied best', 'kinetichub' )
									: __( 'Best', 'kinetichub' ) }
							</span>
						) }
					</td>
				);
			} ) }
		</tr>
	);
} );

/**
 * The three header rows: identity (name, badge, media), price for the variant
 * being edited, and the button.
 *
 * @param {Object}      props
 * @param {Object}      props.a       Block attributes.
 * @param {Object[]}    props.cols    The columns shown.
 * @param {Object|null} props.variant The price variant being edited.
 * @param {Object}      props.sep     `{ dec, tho }` separators.
 * @param {Object}      props.savings colId -> `{ pct, versus }`.
 * @param {Object|null} props.active  The roving cell `{ r, c }`.
 * @param {Object|null} props.stop    The default tab stop `{ r, c }` while no cell is active.
 * @param {boolean}     props.editing Whether the active cell is being edited.
 * @param {Object}      props.on      Editing callbacks.
 */
export function HeaderRows( {
	a,
	cols,
	variant,
	sep,
	savings,
	active,
	stop,
	editing,
	on,
} ) {
	const isActive = ( r, c ) => active && active.r === r && active.c === c;
	const isStop = ( r, c ) =>
		isActive( r, c ) || ( !! stop && stop.r === r && stop.c === c );
	return (
		<thead>
			<tr className="kh-ct__h-id">
				<td className="khct-corner" />
				{ cols.map( ( c ) => (
					// eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a pointer shortcut: the name button inside is the keyboard path
					<th
						key={ c.id }
						scope="col"
						className={
							( c.recommended ? 'is-rec ' : '' ) +
							( isActive( '@name', c.id ) ? 'is-active' : '' )
						}
						onMouseDown={ ( e ) => {
							// M10e: anywhere in the heading (badge, description, media, padding) selects the
							// column, as its name does; only the name itself starts editing.
							// (only inside this heading: the editor's own containers above it are contenteditable)
							const own = e.target.closest(
								'.khct-cell, [contenteditable="true"]'
							);
							if (
								e.button !== 0 ||
								( own && e.currentTarget.contains( own ) )
							) {
								return;
							}
							const btn =
								e.currentTarget.querySelector( '.khct-cell' );
							if ( btn ) {
								e.preventDefault();
								btn.focus();
							}
						} }
					>
						{ c.mediaUrl ? (
							<span className="kh-ct__media">
								<img
									className="kh-ct__img"
									src={ c.mediaUrl }
									alt=""
								/>
							</span>
						) : null }
						{ isActive( '@name', c.id ) && editing ? (
							<RichText
								tagName="span"
								className="khct-rt kh-ct__name"
								value={ c.name }
								onChange={ ( name ) =>
									on.colName( c.id, name )
								}
								allowedFormats={ [] }
								placeholder={ __(
									'Column name',
									'kinetichub'
								) }
								aria-label={ __( 'Column name', 'kinetichub' ) }
							/>
						) : (
							<CellButton
								r="@name"
								c={ c.id }
								active={ isStop( '@name', c.id ) }
								onActivate={ on.activate }
							>
								<span className="kh-ct__name">
									{ c.name ? (
										<RichText.Content
											tagName="span"
											value={ c.name }
										/>
									) : (
										<span className="khct-empty">
											{ __(
												'Column name',
												'kinetichub'
											) }
										</span>
									) }
								</span>
							</CellButton>
						) }
						{ ( c.badge || c.recommended ) && (
							<span className="kh-ct__badge">
								{ c.badge || __( 'Recommended', 'kinetichub' ) }
							</span>
						) }
						{ c.description ? (
							<span className="kh-ct__desc">
								{ c.description }
							</span>
						) : null }
					</th>
				) ) }
			</tr>
			<tr className="kh-ct__h-price">
				<th scope="row" className="khct-rowhead">
					{ variant ? variant.label : __( 'Price', 'kinetichub' ) }
				</th>
				{ cols.map( ( c ) => {
					const p = priceText( a, c, variant, sep );
					const stored =
						( variant && L.priceFor( c, variant.id ) ) || {};
					const draft = L.isDecimal( stored.amount )
						? L.formatNumber( stored.amount, sep.dec, sep.tho )
						: stored.text || '';
					const s = savings[ c.id ];
					return (
						<td
							key={ c.id }
							className={
								( c.recommended ? 'is-rec ' : '' ) +
								( isActive( '@price', c.id )
									? 'is-active'
									: '' )
							}
						>
							{ isActive( '@price', c.id ) &&
							editing &&
							variant ? (
								<DraftInput
									className="khct-price-input"
									value={ draft }
									label={ sprintf(
										/* translators: 1: column name, 2: price variant label. */
										__(
											'Price of %1$s, %2$s',
											'kinetichub'
										),
										L.collapse( c.name ),
										L.collapse( variant.label )
									) }
									placeholder={ __(
										'Price or text',
										'kinetichub'
									) }
									inputMode="text"
									onCommit={ ( raw ) =>
										on.price( c.id, variant.id, raw )
									}
								/>
							) : (
								<CellButton
									r="@price"
									c={ c.id }
									active={ isStop( '@price', c.id ) }
									onActivate={ on.activate }
								>
									<span className="kh-ct__price">
										<span className="kh-ct__amount">
											{ p.main || (
												<span className="khct-empty">
													{ __(
														'Add price',
														'kinetichub'
													) }
												</span>
											) }
										</span>
										{ p.suffix ? (
											<span className="kh-ct__suffix">
												{ ' ' }
												{ p.suffix }
											</span>
										) : null }
									</span>
								</CellButton>
							) }
							{ s ? (
								<span className="kh-ct__save">
									{ sprintf(
										/* translators: 1: percentage, 2: the shorter billing period, e.g. "Monthly". */
										__(
											'Save %1$d%% compared with %2$s',
											'kinetichub'
										),
										s.pct,
										s.versus
									) }
								</span>
							) : null }
						</td>
					);
				} ) }
			</tr>
			<tr className="kh-ct__h-cta">
				<td className="khct-corner" />
				{ cols.map( ( c ) => {
					const p = ( variant && L.priceFor( c, variant.id ) ) || {};
					const text = p.ctaText || c.ctaText || '';
					return (
						<td
							key={ c.id }
							className={
								( c.recommended ? 'is-rec ' : '' ) +
								( isActive( '@cta', c.id ) ? 'is-active' : '' )
							}
						>
							{ isActive( '@cta', c.id ) && editing ? (
								<input
									className="khct-input khct-cta-input"
									type="text"
									aria-label={ sprintf(
										/* translators: %s: column name. */
										__( 'Button text of %s', 'kinetichub' ),
										L.collapse( c.name )
									) }
									value={ c.ctaText || '' }
									placeholder={ __(
										'Button text',
										'kinetichub'
									) }
									onChange={ ( e ) =>
										on.colField( c.id, {
											ctaText: e.target.value,
										} )
									}
								/>
							) : (
								<CellButton
									r="@cta"
									c={ c.id }
									active={ isStop( '@cta', c.id ) }
									onActivate={ on.activate }
								>
									{ text ? (
										<span className="kh-ct__cta">
											{ text }
										</span>
									) : (
										<span className="khct-empty">
											{ __(
												'Add button text',
												'kinetichub'
											) }
										</span>
									) }
								</CellButton>
							) }
						</td>
					);
				} ) }
			</tr>
		</thead>
	);
}

/**
 * Keyboard model for the grid (one tab stop, arrows, Enter / F2, Escape, Alt + arrows).
 *
 * @param {Object}   ref       The grid wrapper element ref.
 * @param {Function} getState  () => { active, editing, rowKeys, colKeys, groupRows }.
 * @param {Function} setActive (next, { edit, focus }) => void.
 * @param {Function} stopEdit  () => void.
 */
export function useGridKeys( ref, getState, setActive, stopEdit ) {
	useEffect( () => {
		const el = ref.current;
		if ( ! el ) {
			return undefined;
		}
		const onKey = ( e ) => {
			const s = getState();
			if ( ! s.active ) {
				return;
			}
			const inEditor = !! e.target.closest(
				'.khct-edit, .khct-rt, .khct-input'
			);
			if ( inEditor && e.key === 'Escape' ) {
				e.preventDefault();
				e.stopPropagation();
				stopEdit();
				return;
			}
			if (
				! inEditor &&
				e.key === 'F2' &&
				e.target.classList.contains( 'khct-cell' )
			) {
				e.preventDefault();
				setActive( s.active, { edit: true, focus: true } );
				return;
			}
			const arrow = /^Arrow(Up|Down|Left|Right)$/.exec( e.key );
			const navKey = arrow || e.key === 'Home' || e.key === 'End';
			if ( ! navKey ) {
				return;
			}
			if ( inEditor && ! e.altKey ) {
				return; // the caret moves inside the editable
			}
			if ( ! inEditor && ! e.target.classList.contains( 'khct-cell' ) ) {
				return;
			}
			let ri = s.rowKeys.indexOf( s.active.r );
			let ci = s.colKeys.indexOf( s.active.c );
			const isHeader = ( i ) =>
				s.rowKeys[ i ] && s.rowKeys[ i ][ 0 ] === '@';
			const minCol = ( i ) => ( isHeader( i ) ? 1 : 0 );
			if ( e.key === 'ArrowUp' ) {
				ri = Math.max( 0, ri - 1 );
			} else if ( e.key === 'ArrowDown' ) {
				ri = Math.min( s.rowKeys.length - 1, ri + 1 );
			} else if ( e.key === 'ArrowLeft' ) {
				ci -= 1;
			} else if ( e.key === 'ArrowRight' ) {
				ci += 1;
			} else if ( e.key === 'Home' ) {
				ci = 0;
			} else if ( e.key === 'End' ) {
				ci = s.colKeys.length - 1;
			}
			ci = Math.max( minCol( ri ), Math.min( s.colKeys.length - 1, ci ) );
			let c = s.colKeys[ ci ];
			if ( s.groupRows.has( s.rowKeys[ ri ] ) ) {
				c = '@label';
			}
			e.preventDefault();
			e.stopPropagation();
			setActive(
				{ r: s.rowKeys[ ri ], c },
				{ edit: inEditor, focus: true }
			);
		};
		el.addEventListener( 'keydown', onKey, true );
		return () => el.removeEventListener( 'keydown', onKey, true );
	} );
}
