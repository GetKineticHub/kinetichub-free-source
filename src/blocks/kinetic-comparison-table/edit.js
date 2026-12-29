/**
 * Kinetic Comparison Table - production editor (M10b).
 *
 * Content safety:
 * - Opening a block never writes. An empty block shows the starter cards and waits:
 *   a starter, a paste or "Empty table" is always the author's explicit choice.
 * - Every structural change goes through layer/ct-ops.js (V7: data past this
 *   edition's caps is kept and never rewritten) and is exactly one undo step:
 *   the last change is marked persistent before and after the write, so typing and
 *   an operation never merge.
 * - A look (Quick Presets) writes only the look keys; it never touches content,
 *   prices, feature data, the presentation or Visibility (presets.js PROTECTED).
 *
 * The canvas edits the one dataset as a grid (canvas.js); the Inspector holds
 * the settings (inspector.js). Preview (M10e) shows the block exactly as the
 * site draws it: render.php's own markup through the core block renderer, inert,
 * with the frontend stylesheet. It is a local view state: nothing is written.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	Disabled,
	PanelBody,
	Placeholder,
	ToolbarButton,
	ToolbarDropdownMenu,
	ToolbarGroup,
} from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import { speak } from '@wordpress/a11y';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import {
	InspectorNotice,
	
	ProNote,
	
} from '../../components/InspectorUX';
import { PresetPicker } from '../../components/PresetPicker';
import * as L from './layer/ct-layer';
import * as O from './layer/ct-ops';
import { BodyRow, HeaderRows, useGridKeys } from './canvas';
import CtInspector from './inspector';
import TsvModal from './tsv-modal';
import { starterList } from './starters';
import { presetModel, presetLabels, presetNotes } from './presets';
import { PresetArt } from './preset-art';
import { CANVAS_CSS, PANEL_CSS } from './editor-css';
import metadata from './block.json';
import {
	effective,
	keptSettings,
	opsContext,
	refusalText,
	rootProps,
	separators,
} from './shared';

const STARTER_ART = {
	saas: 'cards',
	'free-vs-pro': 'table',
	agency: 'cards',
	hosting: 'ladder',
	product: 'table',
	showdown: 'duel',
	empty: 'empty',
};
const HEADER_ROWS = [ '@name', '@price', '@cta' ];
// The block's own attributes: the block renderer refuses the support-added ones (anchor, align).
const OWN_ATTRS = Object.keys( metadata.attributes );
// A change to one of these switches the canvas to Preview, so the result shows at once.
const VISUAL_KEYS = [
	'presentation',
	'look',
	'accentColor',
	'density',
	'surfaceColor',
	'radius',
	'borderWidth',
	'borderColor',
	'shadow',
	'displayType',
	'tiersOrdered',
];

const presentationName = ( p ) =>
	( {
		table: __( 'Comparison Table', 'kinetichub' ),
		cards: __( 'Pricing Cards', 'kinetichub' ),
		ladder: __( 'Upgrade Ladder', 'kinetichub' ),
		duel: __( 'Product Duel', 'kinetichub' ),
	} )[ p ] || p;

export default function ComparisonTableEdit( {
	attributes: a,
	setAttributes,
	isSelected,
} ) {
	const { __unstableMarkLastChangeAsPersistent: markPersistent } =
		useDispatch( 'core/block-editor' );
	const palette = useSelect(
		( select ) => select( 'core/block-editor' ).getSettings().colors || [],
		[]
	);
	const aRef = useRef( a );
	aRef.current = a;
	const ctx = useMemo( opsContext, [] );
	const [ active, setActive ] = useState( null ); // { r, c }: the roving cell
	const [ editing, setEditing ] = useState( false );
	const [ editVariantId, setEditVariantId ] = useState( '' );
	const [ message, setMessage ] = useState( '' );
	const [ tsv, setTsv ] = useState( null );
	// Edit data (the grid) or Preview (the site's markup). Cards, Ladder and Duel open in Preview:
	// the grid does not look like them. A view state only; nothing is written.
	const [ view, setView ] = useState( () =>
		effective( a ).presentation === 'table' ? 'edit' : 'preview'
	);
	const gridRef = useRef();
	const previewRef = useRef();
	const pendingFocus = useRef( '' );
	const wasSelected = useRef( false );
	const visualSig = VISUAL_KEYS.map( ( k ) =>
		JSON.stringify( a[ k ] === undefined ? null : a[ k ] )
	).join( '|' );
	const lastSig = useRef( visualSig );
	useEffect( () => {
		if ( lastSig.current !== visualSig ) {
			lastSig.current = visualSig;
			setView( 'preview' );
		}
	}, [ visualSig ] );

	/** Apply one result of layer/ct-ops.js as exactly one undo step. */
	const run = useCallback(
		( res, announce ) => {
			if ( ! res || res.refused || ! res.patch ) {
				const text = refusalText( res ? res.refused : '' );
				setMessage( text );
				speak( text, 'assertive' );
				return false;
			}
			setMessage( '' );
			if ( typeof markPersistent === 'function' ) {
				markPersistent();
			}
			setAttributes( res.patch );
			if ( typeof markPersistent === 'function' ) {
				markPersistent();
			}
			if ( announce ) {
				speak( announce );
			}
			return true;
		},
		[ markPersistent, setAttributes ]
	);
	const op = ( fn, ...args ) => run( fn( aRef.current, ...args ) );
	const act = ( announce, fn, ...args ) =>
		run( fn( aRef.current, ...args ), announce );

	const allCols = Array.isArray( a.columns ) ? a.columns : [];
	const cols = useMemo(
		() =>
			( Array.isArray( a.columns ) ? a.columns : [] ).slice(
				0,
				ctx.colCap
			),
		[ a.columns, ctx.colCap ]
	);
	const allVariants = Array.isArray( a.variants ) ? a.variants : [];
	const variants = useMemo(
		() =>
			( Array.isArray( a.variants ) ? a.variants : [] ).slice(
				0,
				ctx.variantCap
			),
		[ a.variants, ctx.variantCap ]
	);
	const rows = Array.isArray( a.rows ) ? a.rows : [];
	const sep = separators( a );
	const sepRef = useRef( sep );
	if ( sepRef.current.dec !== sep.dec || sepRef.current.tho !== sep.tho ) {
		sepRef.current = sep; // a stable object keeps memoised rows from re-rendering
	}
	const editVariant =
		variants.find( ( v ) => v.id === editVariantId ) ||
		variants.find( ( v ) => v.id === a.defaultVariant ) ||
		variants[ 0 ] ||
		null;

	// Leave editing when the block is deselected; nothing is written.
	useEffect( () => {
		if ( ! isSelected ) {
			setEditing( false );
		}
	}, [ isSelected ] );

	// Focus follows the roving cell after keyboard moves and edit start / stop.
	useEffect( () => {
		const want = pendingFocus.current;
		const grid = gridRef.current;
		if ( ! want || ! grid || ! active ) {
			return;
		}
		pendingFocus.current = '';
		const doc = grid.ownerDocument;
		let el = null;
		if ( want === 'edit' ) {
			el = grid.querySelector(
				'.is-active [contenteditable="true"], .is-active input.khct-input, .is-active .khct-kind[aria-pressed="true"], .is-active .khct-kind'
			);
		}
		if ( ! el ) {
			el = grid.querySelector(
				`.khct-cell[data-r="${ active.r }"][data-c="${ active.c }"]`
			);
		}
		if ( el && doc.activeElement !== el ) {
			el.focus();
		}
	}, [ active, editing ] );

	const on = useMemo(
		() => ( {
			activate: ( r, c, edit ) => {
				setActive( ( prev ) =>
					prev && prev.r === r && prev.c === c ? prev : { r, c }
				);
				if ( edit ) {
					pendingFocus.current = 'edit';
					setEditing( true );
				} else {
					setEditing( false );
				}
			},
			label: ( rowId, label ) =>
				setAttributes(
					O.updateRow( aRef.current, rowId, { label } ).patch
				),
			cell: ( rowId, colId, fields ) =>
				setAttributes(
					O.updateCell( aRef.current, rowId, colId, fields ).patch
				),
			colName: ( colId, name ) =>
				setAttributes(
					O.updateColumn( aRef.current, colId, { name } ).patch
				),
			colField: ( colId, fields ) =>
				setAttributes(
					O.updateColumn( aRef.current, colId, fields ).patch
				),
			kind: ( rowId, colId, kind ) => {
				pendingFocus.current = 'edit';
				run( O.updateCell( aRef.current, rowId, colId, { kind } ) );
			},
			number: ( rowId, colId, raw ) => {
				const cur = aRef.current;
				const row = ( cur.rows || [] ).find( ( r ) => r.id === rowId );
				const stored = L.findCell( row, colId );
				const parsed = L.parseNumber(
					raw,
					separators( cur ).dec,
					separators( cur ).tho
				);
				const num = parsed === null ? raw.trim() : parsed;
				if ( stored && stored.num === num ) {
					return;
				}
				run(
					O.updateCell( cur, rowId, colId, { kind: 'number', num } )
				);
			},
			price: ( colId, variantId, raw ) => {
				const cur = aRef.current;
				const amount = L.parseNumber(
					raw,
					separators( cur ).dec,
					separators( cur ).tho
				);
				const fields =
					amount === null
						? { amount: '', text: raw.trim() }
						: { amount, text: '' };
				const col = ( cur.columns || [] ).find(
					( c ) => c.id === colId
				);
				const p = col ? L.priceFor( col, variantId ) || {} : {};
				if (
					( p.amount || '' ) === fields.amount &&
					( p.text || '' ) === fields.text
				) {
					return;
				}
				run( O.updatePrice( cur, colId, variantId, fields ) );
			},
		} ),
		[ run, setAttributes ]
	);

	const rowKeys = [ ...HEADER_ROWS, ...rows.map( ( r ) => r.id ) ];
	const colKeys = [ '@label', ...cols.map( ( c ) => c.id ) ];
	const groupRows = new Set(
		rows.filter( ( r ) => r.kind === 'group' ).map( ( r ) => r.id )
	);
	const stateRef = useRef();
	stateRef.current = { active, editing, rowKeys, colKeys, groupRows };
	useGridKeys(
		gridRef,
		() => stateRef.current,
		( next, { edit } ) => {
			pendingFocus.current = edit ? 'edit' : 'cell';
			setActive( next );
			setEditing( !! edit );
		},
		() => {
			pendingFocus.current = 'cell';
			setEditing( false );
		}
	);

	const root = rootProps( a );
	const hasData = allCols.length > 0 || rows.length > 0;
	const previewing = view === 'preview' && hasData;
	// In Preview the rendered markup brings its own .kh-ct root: the wrapper stays neutral
	// (no nested size container, no double look).
	const blockProps = useBlockProps(
		previewing
			? { className: 'khct-editor khct-editor--preview' }
			: {
					className: 'khct-editor ' + root.className,
					style: root.style,
			  }
	);
	const ssrAttributes = useMemo( () => {
		const out = {};
		OWN_ATTRS.forEach( ( k ) => {
			if ( a[ k ] !== undefined ) {
				out[ k ] = a[ k ];
			}
		} );
		return out;
	}, [ a ] );
	// Preview parity: the site's script marks Leader Marks over the columns a visitor sees (view.js `after`).
	// The Preview never runs that script, yet the pre-script CSS already shows the start pair of a Duel (and
	// of a narrow Compare Two), so the server's marks over every column would sit on hidden products. Mark
	// the leaders over the visible columns the same way: lowest server rank (data-r) among them; every
	// column when one or none is visible (D-M10c-1). Display only: nothing is written to the block.
	useEffect( () => {
		
	}, [ view, a.leaderMarks ] );
	/**
	 * Edit data at the plan under the pointer (a click in Preview of the selected block).
	 *
	 * @param {MouseEvent} ev The click on the preview.
	 */
	const openAt = ( ev ) => {
		const box = previewRef.current;
		if ( ! box || ! wasSelected.current ) {
			return;
		}
		let index = -1;
		box.querySelectorAll( '[data-c]' ).forEach( ( el ) => {
			const r = el.getBoundingClientRect();
			if (
				r.width &&
				ev.clientX >= r.left &&
				ev.clientX <= r.right &&
				ev.clientY >= r.top &&
				ev.clientY <= r.bottom
			) {
				index = Number( el.getAttribute( 'data-c' ) );
			}
		} );
		const col = cols[ index ];
		setView( 'edit' );
		if ( col ) {
			pendingFocus.current = 'cell';
			setEditing( false );
			setActive( { r: '@name', c: col.id } );
		}
	};
	const kept = keptSettings( a );
	const hiddenCols = allCols.length - cols.length;
	const hiddenVars = allVariants.length - variants.length;

	const presetPanel = (
		<PanelBody title={ __( '⚡ Quick Presets', 'kinetichub' ) } initialOpen>
			<PresetPicker
				model={ presetModel }
				attributes={ a }
				setAttributes={ setAttributes }
				label={ __( 'Look', 'kinetichub' ) }
				labels={ presetLabels() }
				notes={ presetNotes() }
				help={ __(
					'A look changes the styling only: colours, density and the Style settings. It never changes your columns, rows, prices, feature data, the presentation or Visibility.',
					'kinetichub'
				) }
				renderArt={ ( { attributes } ) => (
					<PresetArt attributes={ attributes } />
				) }
				instruction={
					kept.includes( __( 'Look', 'kinetichub' ) )
						? __(
								'This table was styled with a look this edition does not include. It is shown with Clean, and the original look stays saved.',
								'kinetichub'
						  )
						: null
				}
				proNote={ presetProNote() }
			/>
		</PanelBody>
	);

	const tsvModal =
		tsv !== null ? (
			<TsvModal
				attributes={ a }
				initial={ tsv }
				ctx={ ctx }
				onClose={ () => setTsv( null ) }
				onApply={ ( plan ) => {
					const s = plan.summary;
					run(
						plan,
						s
							? sprintf(
									/* translators: %d: rows updated or added by the paste. */
									_n(
										'Spreadsheet applied: %d row updated or added.',
										'Spreadsheet applied: %d rows updated or added.',
										s.updated + s.appended,
										'kinetichub'
									),
									s.updated + s.appended
							  )
							: ''
					);
				} }
			/>
		) : null;

	/* ---------------------------------------------------------------- empty block */
	if ( ! allCols.length && ! rows.length ) {
		/* translators: %s: starter name. */
		const addedFormat = __(
			'%s added. Everything stays editable.',
			'kinetichub'
		);
		return (
			<div { ...blockProps }>
				<style>{ CANVAS_CSS }</style>
				{ isSelected && (
					<InspectorControls>
						<style>{ PANEL_CSS }</style>
						<PanelBody
							title={ __( 'Getting started', 'kinetichub' ) }
						>
							<p>
								{ __(
									'Choose a starter in the block, paste cells from a spreadsheet, or start from an empty table. Nothing is added until you choose.',
									'kinetichub'
								) }
							</p>
						</PanelBody>
					</InspectorControls>
				) }
				<Placeholder
					className="khct-placeholder"
					label={ __( 'Kinetic Comparison Table', 'kinetichub' ) }
					instructions={ __(
						'Choose a starting point. A starter fills this empty table once, and everything stays editable.',
						'kinetichub'
					) }
				>
					<div className="khct-starters">
						{ starterList().map( ( s ) => (
							<Button
								key={ s.key }
								className="khct-starter"
								data-starter={ s.key }
								onClick={ () =>
									act(
										sprintf( addedFormat, s.label ),
										O.applyStarter,
										s.build(),
										ctx
									)
								}
							>
								<span
									className={
										'khct-starter__art khct-starter__art--' +
										STARTER_ART[ s.key ]
									}
									aria-hidden="true"
								>
									<i />
									<i />
									<i />
									<i />
								</span>
								<span className="khct-starter__name">
									{ s.label }
								</span>
								<span className="khct-starter__desc">
									{ s.description }
								</span>
							</Button>
						) ) }
					</div>
					<div className="khct-placeholder-actions">
						<Button
							variant="secondary"
							className="khct-open-tsv"
							onClick={ () => setTsv( '' ) }
						>
							{ __( 'Paste from a spreadsheet…', 'kinetichub' ) }
						</Button>
					</div>
				</Placeholder>
				{ tsvModal }
			</div>
		);
	}

	/* ---------------------------------------------------------------- table */
	const e = effective( a );
	const colIds = cols.map( ( c ) => c.id );
	const leaderMap = {};
	
	const savings = {};
	if ( a.savingsBadge && editVariant ) {
		cols.forEach( ( c ) => {
			const s = L.savings( { variants }, c, editVariant.id );
			if ( s && s.pct ) {
				const vs = variants.find( ( v ) => v.id === s.versusId );
				savings[ c.id ] = {
					pct: s.pct,
					versus: L.collapse( vs ? vs.label : '' ),
				};
			}
		} );
	}
	/* translators: %s: the previous tier. */
	const inheritsFormat = __( 'Everything in %s, plus', 'kinetichub' );
	/* translators: %s: the previous tier. */
	const changesFormat = __( 'Changes from %s', 'kinetichub' );
	const stepText = ( s, i ) => {
		if ( s.first ) {
			return __( 'the starting tier', 'kinetichub' );
		}
		const prev = L.collapse( cols[ i - 1 ].name );
		return s.heading === 'inherits'
			? sprintf( inheritsFormat, prev )
			: sprintf( changesFormat, prev );
	};
	const ladder =
		e.presentation === 'ladder' && a.tiersOrdered && cols.length > 1
			? L.ladder( { rows }, colIds )
			: null;
	const activeRowIndex = active
		? rows.findIndex( ( r ) => r.id === active.r )
		: -1;
	const activeRow = activeRowIndex >= 0 ? rows[ activeRowIndex ] : null;
	const activeColIndex = active
		? cols.findIndex( ( c ) => c.id === active.c )
		: -1;
	const activeCol = activeColIndex >= 0 ? cols[ activeColIndex ] : null;
	// One tab stop reaches the grid before any cell is active (DEF-M10b-2): the first column name.
	let stop = null;
	if ( ! active && cols.length ) {
		stop = { r: '@name', c: cols[ 0 ].id };
	} else if ( ! active && rows.length ) {
		stop = { r: rows[ 0 ].id, c: '@label' };
	}
	const atColCap = allCols.length >= ctx.colCap;
	const capNote = atColCap
		? ' ' +
		  sprintf(
				/* translators: %d: the most columns this edition shows. */
				__( '(this edition shows up to %d columns)', 'kinetichub' ),
				ctx.colCap
		  )
		: '';
	const insertRowAt = ( index, kind ) =>
		act(
			kind === 'group'
				? __( 'Group heading added.', 'kinetichub' )
				: __( 'Row added.', 'kinetichub' ),
			O.insertRow,
			index,
			kind,
			ctx
		);

	const viewSwitch = (
		<span
			className="khct-bar__group khct-view"
			role="group"
			aria-label={ __( 'Canvas view', 'kinetichub' ) }
		>
			<button
				type="button"
				className="khct-view__edit"
				aria-pressed={ ! previewing }
				onClick={ () => setView( 'edit' ) }
			>
				{ __( 'Edit data', 'kinetichub' ) }
			</button>
			<button
				type="button"
				className="khct-view__preview"
				aria-pressed={ previewing }
				onClick={ () => setView( 'preview' ) }
			>
				{ __( 'Preview', 'kinetichub' ) }
			</button>
		</span>
	);
	const onSite = (
		<span className="khct-bar__chip">
			{ sprintf(
				/* translators: %s: presentation name. */
				__( 'On the site: %s', 'kinetichub' ),
				presentationName(
					e.presentation === 'ladder' && ! a.tiersOrdered
						? 'table'
						: e.presentation
				)
			) }
		</span>
	);
	const viewToolbar = (
		<ToolbarGroup>
			<ToolbarButton
				icon="edit"
				label={ __( 'Edit data', 'kinetichub' ) }
				text={ __( 'Edit data', 'kinetichub' ) }
				isPressed={ ! previewing }
				onClick={ () => setView( 'edit' ) }
			/>
			<ToolbarButton
				icon="visibility"
				label={ __( 'Preview', 'kinetichub' ) }
				text={ __( 'Preview', 'kinetichub' ) }
				isPressed={ previewing }
				onClick={ () => setView( 'preview' ) }
			/>
		</ToolbarGroup>
	);
	const inspector = isSelected && (
		<InspectorControls>
			<style>{ PANEL_CSS }</style>
			{ kept.length > 0 && (
				<div className="khct-kept">
					<InspectorNotice status="info">
						{ sprintf(
							/* translators: %s: comma-separated setting names. */
							__(
								'This table has settings this edition does not show: %s. They stay saved, and the table is shown with this edition’s options.',
								'kinetichub'
							),
							kept.join( ', ' )
						) }
					</InspectorNotice>
				</div>
			) }
			<CtInspector
				a={ a }
				setAttributes={ setAttributes }
				run={ run }
				op={ op }
				ctx={ ctx }
				cols={ cols }
				variants={ variants }
				sel={ previewing ? null : active }
				palette={ palette }
				presetPanel={ presetPanel }
				onOpenTsv={ () => setTsv( '' ) }
			/>
		</InspectorControls>
	);

	/* ---------------------------------------------------------------- preview */
	if ( previewing ) {
		return (
			<div { ...blockProps }>
				<style>{ CANVAS_CSS }</style>
				<BlockControls>{ viewToolbar }</BlockControls>
				{ inspector }
				{ isSelected && (
					<div className="khct-bar">
						{ viewSwitch }
						{ onSite }
						<span className="khct-bar__meta">
							{ __(
								'As on the site. Click a plan to edit it.',
								'kinetichub'
							) }
						</span>
					</div>
				) }
				{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- pointer shortcut only; Edit data is in the toolbar and the bar */ }
				<div
					className="khct-preview"
					ref={ previewRef }
					onMouseDownCapture={ () =>
						( wasSelected.current = isSelected )
					}
					onClick={ openAt }
				>
					<Disabled>
						<ServerSideRender
							block={ metadata.name }
							attributes={ ssrAttributes }
							httpMethod="POST"
						/>
					</Disabled>
				</div>
				{ tsvModal }
			</div>
		);
	}

	return (
		<div { ...blockProps }>
			<style>{ CANVAS_CSS }</style>
			<BlockControls>
				{ viewToolbar }
				{ activeRow && (
					<ToolbarGroup>
						<ToolbarDropdownMenu
							icon="table-row-after"
							label={ __( 'Row options', 'kinetichub' ) }
							text={ __( 'Row', 'kinetichub' ) }
							controls={ [
								{
									title: __(
										'Insert row above',
										'kinetichub'
									),
									icon: 'table-row-before',
									onClick: () =>
										insertRowAt(
											activeRowIndex,
											'feature'
										),
								},
								{
									title: __(
										'Insert row below',
										'kinetichub'
									),
									icon: 'table-row-after',
									onClick: () =>
										insertRowAt(
											activeRowIndex + 1,
											'feature'
										),
								},
								{
									title: __(
										'Insert group heading above',
										'kinetichub'
									),
									icon: 'editor-insertmore',
									onClick: () =>
										insertRowAt( activeRowIndex, 'group' ),
								},
								{
									title: __( 'Duplicate row', 'kinetichub' ),
									icon: 'admin-page',
									onClick: () =>
										act(
											__(
												'Row duplicated.',
												'kinetichub'
											),
											O.duplicateRow,
											activeRow.id,
											ctx
										),
								},
								{
									title: __( 'Move row up', 'kinetichub' ),
									icon: 'arrow-up-alt2',
									isDisabled: activeRowIndex === 0,
									onClick: () =>
										act(
											__( 'Row moved up.', 'kinetichub' ),
											O.moveRow,
											activeRow.id,
											-1
										),
								},
								{
									title: __( 'Move row down', 'kinetichub' ),
									icon: 'arrow-down-alt2',
									isDisabled:
										activeRowIndex >= rows.length - 1,
									onClick: () =>
										act(
											__(
												'Row moved down.',
												'kinetichub'
											),
											O.moveRow,
											activeRow.id,
											1
										),
								},
								{
									title:
										activeRow.kind === 'group'
											? __(
													'Make feature row',
													'kinetichub'
											  )
											: __(
													'Make group heading',
													'kinetichub'
											  ),
									icon: 'editor-table',
									onClick: () => {
										setActive( {
											r: activeRow.id,
											c: '@label',
										} );
										act(
											'',
											O.setRowKind,
											activeRow.id,
											activeRow.kind === 'group'
												? 'feature'
												: 'group'
										);
									},
								},
								{
									title: __( 'Delete row', 'kinetichub' ),
									icon: 'trash',
									onClick: () => {
										setActive( null );
										setEditing( false );
										act(
											__( 'Row deleted.', 'kinetichub' ),
											O.deleteRow,
											activeRow.id
										);
									},
								},
							] }
						/>
					</ToolbarGroup>
				) }
				{ activeCol && (
					<ToolbarGroup>
						<ToolbarDropdownMenu
							icon="table-col-after"
							label={ __( 'Column options', 'kinetichub' ) }
							text={ __( 'Column', 'kinetichub' ) }
							controls={ [
								{
									title:
										__(
											'Insert column before',
											'kinetichub'
										) + capNote,
									icon: 'table-col-before',
									isDisabled: atColCap,
									onClick: () =>
										act(
											__( 'Column added.', 'kinetichub' ),
											O.insertColumn,
											allCols.indexOf( activeCol ),
											__( 'New column', 'kinetichub' ),
											ctx
										),
								},
								{
									title:
										__(
											'Insert column after',
											'kinetichub'
										) + capNote,
									icon: 'table-col-after',
									isDisabled: atColCap,
									onClick: () =>
										act(
											__( 'Column added.', 'kinetichub' ),
											O.insertColumn,
											allCols.indexOf( activeCol ) + 1,
											__( 'New column', 'kinetichub' ),
											ctx
										),
								},
								{
									title:
										__( 'Duplicate column', 'kinetichub' ) +
										capNote,
									icon: 'admin-page',
									isDisabled: atColCap,
									onClick: () =>
										act(
											__(
												'Column duplicated.',
												'kinetichub'
											),
											O.duplicateColumn,
											activeCol.id,
											ctx
										),
								},
								{
									title: __(
										'Move column left',
										'kinetichub'
									),
									icon: 'arrow-left-alt2',
									isDisabled: activeColIndex === 0,
									onClick: () =>
										act(
											__(
												'Column moved left.',
												'kinetichub'
											),
											O.moveColumn,
											activeCol.id,
											-1,
											ctx
										),
								},
								{
									title: __(
										'Move column right',
										'kinetichub'
									),
									icon: 'arrow-right-alt2',
									isDisabled:
										activeColIndex >= cols.length - 1,
									onClick: () =>
										act(
											__(
												'Column moved right.',
												'kinetichub'
											),
											O.moveColumn,
											activeCol.id,
											1,
											ctx
										),
								},
								{
									title: __( 'Delete column', 'kinetichub' ),
									icon: 'trash',
									onClick: () => {
										setActive( null );
										setEditing( false );
										act(
											__(
												'Column deleted.',
												'kinetichub'
											),
											O.deleteColumn,
											activeCol.id,
											ctx
										);
									},
								},
							] }
						/>
					</ToolbarGroup>
				) }
				<ToolbarGroup>
					<ToolbarButton
						icon="clipboard"
						label={ __( 'Paste from a spreadsheet', 'kinetichub' ) }
						onClick={ () => setTsv( '' ) }
					/>
				</ToolbarGroup>
			</BlockControls>
			{ inspector }
			{ ( hiddenCols > 0 || hiddenVars > 0 ) && (
				<p className="khct-notice khct-hidden-notice">
					{ [
						hiddenCols > 0 &&
							sprintf(
								/* translators: %d: number of columns. */
								_n(
									'%d column is kept but not shown in this edition.',
									'%d columns are kept but not shown in this edition.',
									hiddenCols,
									'kinetichub'
								),
								hiddenCols
							),
						hiddenVars > 0 &&
							sprintf(
								/* translators: %d: number of price variants. */
								_n(
									'%d price variant is kept but not shown in this edition.',
									'%d price variants are kept but not shown in this edition.',
									hiddenVars,
									'kinetichub'
								),
								hiddenVars
							),
					]
						.filter( Boolean )
						.join( ' ' ) }
				</p>
			) }
			{ message && (
				<p
					className="khct-notice khct-notice--warning khct-refused"
					role="status"
				>
					{ message }
				</p>
			) }
			<div className="khct-bar">
				{ viewSwitch }
				{ variants.length > 1 && (
					<span
						className="khct-bar__group"
						role="group"
						aria-label={ __( 'Prices being edited', 'kinetichub' ) }
					>
						<span className="khct-bar__label" aria-hidden="true">
							{ __( 'Editing prices for', 'kinetichub' ) }
						</span>
						{ variants.map( ( v ) => (
							<button
								key={ v.id }
								type="button"
								aria-pressed={
									editVariant && editVariant.id === v.id
								}
								data-variant={ v.id }
								onClick={ () => setEditVariantId( v.id ) }
							>
								{ L.collapse( v.label ) ||
									__( 'Untitled', 'kinetichub' ) }
							</button>
						) ) }
					</span>
				) }
				<span className="khct-bar__meta">
					{ sprintf(
						/* translators: 1: columns, 2: most columns in this edition. */
						__( '%1$d of %2$d columns', 'kinetichub' ),
						cols.length,
						ctx.colCap
					) +
						' · ' +
						sprintf(
							/* translators: %d: rows. */
							_n(
								'%d row',
								'%d rows',
								rows.length,
								'kinetichub'
							),
							rows.length
						) }
				</span>
				{ onSite }
				<span className="khct-bar__spacer" />
				<button
					type="button"
					className="khct-add-col"
					disabled={ atColCap }
					title={ atColCap ? refusalText( 'column-cap' ) : '' }
					onClick={ () =>
						act(
							__( 'Column added.', 'kinetichub' ),
							O.insertColumn,
							cols.length,
							__( 'New column', 'kinetichub' ),
							ctx
						)
					}
				>
					{ __( '+ Add column', 'kinetichub' ) }
				</button>
				<button
					type="button"
					className="khct-open-tsv"
					onClick={ () => setTsv( '' ) }
				>
					{ __( 'Paste from a spreadsheet…', 'kinetichub' ) }
				</button>
			</div>
			{ e.presentation === 'ladder' && ! a.tiersOrdered && (
				<p className="khct-notice">
					{ __(
						'The Upgrade Ladder needs ordered tiers (Layout settings). Until then the site shows the Comparison Table.',
						'kinetichub'
					) }
				</p>
			) }
			<div
				className="kh-ct__inner"
				data-n={ cols.length }
				data-selcol={ activeColIndex >= 0 ? activeColIndex : undefined }
				ref={ gridRef }
				onPasteCapture={ ( ev ) => {
					const text =
						ev.clipboardData &&
						ev.clipboardData.getData( 'text/plain' );
					if (
						text &&
						text.indexOf( '\t' ) !== -1 &&
						text.indexOf( '\n' ) !== -1
					) {
						ev.preventDefault();
						ev.stopPropagation();
						setEditing( false );
						setTsv( text );
					}
				} }
			>
				<div className="khct-scroll">
					<table
						className="kh-ct__table"
						aria-label={
							L.collapse( a.caption ) ||
							__( 'Comparison table', 'kinetichub' )
						}
					>
						{ a.captionVisible && a.caption ? (
							<caption className="kh-ct__caption">
								{ a.caption }
							</caption>
						) : null }
						<HeaderRows
							a={ a }
							cols={ cols }
							variant={ editVariant }
							sep={ sepRef.current }
							savings={ savings }
							active={ active }
							stop={ stop }
							editing={ editing }
							on={ on }
						/>
						<tbody>
							{ rows.map( ( r ) => (
								<BodyRow
									key={ r.id }
									row={ r }
									cols={ cols }
									activeCol={
										active && active.r === r.id
											? active.c
											: null
									}
									stopCol={
										stop && stop.r === r.id ? stop.c : null
									}
									editing={
										!! active &&
										active.r === r.id &&
										editing
									}
									sep={ sepRef.current }
									lead={ leaderMap[ r.id ] }
									on={ on }
								/>
							) ) }
						</tbody>
					</table>
				</div>
				<div className="khct-add">
					<button
						type="button"
						className="khct-add-row"
						onClick={ () => insertRowAt( rows.length, 'feature' ) }
					>
						{ __( '+ Add row', 'kinetichub' ) }
					</button>
					<button
						type="button"
						className="khct-add-group"
						onClick={ () => insertRowAt( rows.length, 'group' ) }
					>
						{ __( '+ Add group heading', 'kinetichub' ) }
					</button>
				</div>
				{ ladder && (
					<div className="khct-ladder">
						<h4>
							{ __( 'Upgrade Ladder preview', 'kinetichub' ) }
						</h4>
						<ol>
							{ ladder.map( ( s, i ) => (
								<li
									key={ s.colId }
									data-heading={ s.heading || 'first' }
								>
									<strong>
										{ L.collapse( cols[ i ].name ) }
									</strong>
									{ ': ' }
									{ stepText( s, i ) }
								</li>
							) ) }
						</ol>
					</div>
				) }
			</div>
			{ tsvModal }
		</div>
	);
}

/**
 * The FREE-only note under the looks.
 *
 * @return {*} ProNote, or null in PRO.
 */
function presetProNote() {
	let note = null;
	
	note = (
		<ProNote
			text={ __(
				'Four more looks: Cinematic Glass, Editorial Verdict, Showdown and Signature.',
				'kinetichub'
			) }
		/>
	);
	
	return note;
}
