/**
 * Kinetic Comparison Table - Inspector.
 *
 * Order (PLAN §5.3): Quick Presets · the selected column / row · Layout · Prices &
 * billing · Visitor features · Mobile · Style · Visibility. Settings this edition
 * does not offer are kept as saved and named in one neutral notice (D-CT4); there
 * are no locked controls. Every structural write goes through layer/ct-ops.js.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	MediaUpload,
	MediaUploadCheck,
	PanelColorSettings,
} from '@wordpress/block-editor';
import {
	BaseControl,
	Button,
	PanelBody,
	RadioControl,
	RangeControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import {
	InspectorNote,
	InspectorNotice,
	
	ProNote,
	
} from '../../components/InspectorUX';
import { KineticVisibilityControls } from '../../components/VisibilityControls';
import * as L from './layer/ct-layer';
import * as O from './layer/ct-ops';
import {
	EDITION,
	autoText,
	effective,
	toShownColor,
	toStoredColor,
	whyText,
	separators,
} from './shared';

const N40 = { __next40pxDefaultSize: true, __nextHasNoMarginBottom: true };
const NMB = { __nextHasNoMarginBottom: true };

/**
 * A text field with a draft: commits on blur or Enter, and re-syncs on any outside
 * write (undo, redo), so a stale draft is never written back (defect #12).
 *
 * @param {Object}   props
 * @param {string}   props.value    Stored value as shown.
 * @param {Function} props.onCommit Receives the typed text.
 */
function DraftText( { value, onCommit, ...rest } ) {
	const [ v, setV ] = useState( value || '' );
	const dirty = useRef( false );
	useEffect( () => {
		setV( value || '' );
		dirty.current = false;
	}, [ value ] );
	const commit = () => {
		if ( dirty.current ) {
			dirty.current = false;
			onCommit( v );
		}
	};
	return (
		<TextControl
			{ ...N40 }
			{ ...rest }
			value={ v }
			onChange={ ( x ) => {
				dirty.current = true;
				setV( x );
			} }
			onBlur={ commit }
			onKeyDown={ ( e ) => {
				if ( e.key === 'Enter' ) {
					commit();
				}
			} }
		/>
	);
}

/**
 * Corner radius / border width: unset means the look's own value. The control
 * remounts when it returns to unset, so it never keeps showing 0 (defect #13).
 *
 * @param {Object}           props
 * @param {string}           props.label     Control label.
 * @param {number|undefined} props.value     Stored value; undefined = the look's.
 * @param {number}           props.max       Upper bound.
 * @param {Function}         props.onChange  Receives a number or undefined.
 * @param {string}           props.className Extra class.
 */
function OverrideRange( { label, value, max, onChange, className } ) {
	const unset = typeof value !== 'number';
	return (
		<RangeControl
			{ ...N40 }
			key={ unset ? 'unset' : 'set' }
			className={ className }
			label={ label }
			help={ unset ? __( 'Look default', 'kinetichub' ) : '' }
			value={ unset ? undefined : value }
			min={ 0 }
			max={ max }
			allowReset
			resetFallbackValue={ undefined }
			onChange={ ( v ) =>
				onChange( typeof v === 'number' ? v : undefined )
			}
		/>
	);
}

const ActionRow = ( { children } ) => (
	<div className="khct-actions">{ children }</div>
);

function ColumnPanel( {
	a,
	col,
	colIndex,
	shownCount,
	variants,
	setAttributes,
	run,
	op,
	ctx,
} ) {
	const set = ( fields ) =>
		setAttributes( O.updateColumn( a, col.id, fields ).patch );
	const sep = separators( a );
	const name =
		L.collapse( col.name ) || __( 'Untitled column', 'kinetichub' );
	return (
		<PanelBody
			/* translators: %s: column name. */
			title={ sprintf( __( '🧱 Column: %s', 'kinetichub' ), name ) }
			className="khct-colpanel"
			initialOpen
		>
			<p className="khct-panel-help">
				{ __(
					'Settings for the selected column. Select another column heading in the block to switch.',
					'kinetichub'
				) }
			</p>
			<TextControl
				{ ...N40 }
				label={ __( 'Badge', 'kinetichub' ) }
				help={ __(
					'A short label such as “Most popular”. A recommended column without one says “Recommended”.',
					'kinetichub'
				) }
				value={ col.badge || '' }
				onChange={ ( badge ) => set( { badge } ) }
			/>
			<TextareaControl
				{ ...NMB }
				label={ __( 'Short description', 'kinetichub' ) }
				value={ col.description || '' }
				onChange={ ( description ) => set( { description } ) }
				rows={ 2 }
			/>
			<ToggleControl
				{ ...NMB }
				label={ __( 'Recommended', 'kinetichub' ) }
				help={ __(
					'Highlights this column with a visible badge, never by colour alone.',
					'kinetichub'
				) }
				checked={ !! col.recommended }
				onChange={ ( recommended ) =>
					run( O.updateColumn( a, col.id, { recommended } ) )
				}
			/>
			<BaseControl
				{ ...NMB }
				label={ __( 'Image', 'kinetichub' ) }
				id={ 'khct-media-' + col.id }
			>
				<MediaUploadCheck>
					<MediaUpload
						allowedTypes={ [ 'image' ] }
						value={ col.mediaId || undefined }
						onSelect={ ( m ) =>
							run(
								O.updateColumn( a, col.id, {
									mediaId: m.id,
									mediaUrl:
										( m.sizes &&
											m.sizes.medium &&
											m.sizes.medium.url ) ||
										m.url ||
										'',
									mediaAlt: '',
								} )
							)
						}
						render={ ( { open } ) => (
							<div className="khct-media">
								{ col.mediaUrl ? (
									<img
										src={ col.mediaUrl }
										alt=""
										className="khct-media__thumb"
									/>
								) : null }
								<Button
									variant="secondary"
									onClick={ open }
									__next40pxDefaultSize
								>
									{ col.mediaId
										? __( 'Replace image', 'kinetichub' )
										: __( 'Choose image', 'kinetichub' ) }
								</Button>
								{ col.mediaId ? (
									<Button
										variant="tertiary"
										isDestructive
										onClick={ () =>
											run(
												O.updateColumn( a, col.id, {
													mediaId: 0,
													mediaUrl: '',
													mediaAlt: '',
												} )
											)
										}
										__next40pxDefaultSize
									>
										{ __( 'Remove image', 'kinetichub' ) }
									</Button>
								) : null }
							</div>
						) }
					/>
				</MediaUploadCheck>
			</BaseControl>
			{ col.mediaId ? (
				<TextControl
					{ ...N40 }
					label={ __( 'Alternative text', 'kinetichub' ) }
					help={ __(
						'Leave empty to use the image’s own alternative text from the Media Library.',
						'kinetichub'
					) }
					value={ col.mediaAlt || '' }
					onChange={ ( mediaAlt ) => set( { mediaAlt } ) }
				/>
			) : null }
			<h3 className="khct-subhead">{ __( 'Button', 'kinetichub' ) }</h3>
			<TextControl
				{ ...N40 }
				label={ __( 'Button text', 'kinetichub' ) }
				value={ col.ctaText || '' }
				onChange={ ( ctaText ) => set( { ctaText } ) }
				help={ __(
					'Without text, no button is shown for this column.',
					'kinetichub'
				) }
			/>
			<TextControl
				{ ...N40 }
				type="url"
				label={ __( 'Button link', 'kinetichub' ) }
				value={ col.ctaUrl || '' }
				onChange={ ( ctaUrl ) => set( { ctaUrl } ) }
			/>
			<ToggleControl
				{ ...NMB }
				label={ __( 'Open in a new tab', 'kinetichub' ) }
				checked={ !! col.ctaNewTab }
				onChange={ ( ctaNewTab ) =>
					run( O.updateColumn( a, col.id, { ctaNewTab } ) )
				}
			/>
			<ToggleControl
				{ ...NMB }
				label={ __( 'Mark as nofollow', 'kinetichub' ) }
				checked={ !! col.ctaNofollow }
				onChange={ ( ctaNofollow ) =>
					run( O.updateColumn( a, col.id, { ctaNofollow } ) )
				}
			/>
			<ToggleControl
				{ ...NMB }
				label={ __( 'Mark as sponsored', 'kinetichub' ) }
				checked={ !! col.ctaSponsored }
				onChange={ ( ctaSponsored ) =>
					run( O.updateColumn( a, col.id, { ctaSponsored } ) )
				}
			/>
			{ variants.length > 0 && (
				<h3 className="khct-subhead">
					{ __( 'Prices', 'kinetichub' ) }
				</h3>
			) }
			{ variants.map( ( v ) => {
				const p = L.priceFor( col, v.id ) || {};
				const shown = L.isDecimal( p.amount )
					? L.formatNumber( p.amount, sep.dec, sep.tho )
					: p.text || '';
				const s = a.savingsBadge
					? L.savings( { variants }, col, v.id )
					: null;
				let priceLabel = __( 'Price', 'kinetichub' );
				/* translators: %d: number of months. */
				const totalFormat = _n(
					'Total for %d month',
					'Total for %d months',
					v.months,
					'kinetichub'
				);
				if ( v.months > 1 ) {
					priceLabel =
						v.basis === 'month'
							? __( 'Monthly equivalent', 'kinetichub' )
							: sprintf( totalFormat, v.months );
				}
				return (
					<fieldset
						key={ v.id }
						className="khct-price"
						data-variant={ v.id }
					>
						<legend>
							{ L.collapse( v.label ) ||
								__( 'Price variant', 'kinetichub' ) }
						</legend>
						<DraftText
							label={ priceLabel }
							value={ shown }
							help={
								s && s.pct
									? sprintf(
											/* translators: %d: percentage. */ __(
												'Savings badge: save %d%%.',
												'kinetichub'
											),
											s.pct
									  )
									: __(
											'A number, or text such as “Custom quote”.',
											'kinetichub'
									  )
							}
							onCommit={ ( raw ) => {
								const amount = L.parseNumber(
									raw,
									sep.dec,
									sep.tho
								);
								run(
									O.updatePrice(
										a,
										col.id,
										v.id,
										amount === null
											? { amount: '', text: raw }
											: { amount, text: '' }
									)
								);
							} }
						/>
						<TextControl
							{ ...N40 }
							label={ __(
								'Price suffix (optional)',
								'kinetichub'
							) }
							help={
								v.suffix
									? sprintf(
											/* translators: %s: the variant's default suffix. */ __(
												'Empty uses “%s”.',
												'kinetichub'
											),
											v.suffix
									  )
									: ''
							}
							value={ p.suffix || '' }
							onChange={ ( suffix ) =>
								setAttributes(
									O.updatePrice( a, col.id, v.id, { suffix } )
										.patch
								)
							}
						/>
						<TextControl
							{ ...N40 }
							label={ __(
								'Price note (optional)',
								'kinetichub'
							) }
							value={ p.note || '' }
							onChange={ ( note ) =>
								setAttributes(
									O.updatePrice( a, col.id, v.id, { note } )
										.patch
								)
							}
						/>
						<TextControl
							{ ...N40 }
							label={ __(
								'Button text for this price (optional)',
								'kinetichub'
							) }
							value={ p.ctaText || '' }
							onChange={ ( ctaText ) =>
								setAttributes(
									O.updatePrice( a, col.id, v.id, {
										ctaText,
									} ).patch
								)
							}
						/>
						<TextControl
							{ ...N40 }
							type="url"
							label={ __(
								'Button link for this price (optional)',
								'kinetichub'
							) }
							value={ p.ctaUrl || '' }
							onChange={ ( ctaUrl ) =>
								setAttributes(
									O.updatePrice( a, col.id, v.id, { ctaUrl } )
										.patch
								)
							}
						/>
					</fieldset>
				);
			} ) }
			<ActionRow>
				<Button
					size="small"
					variant="secondary"
					disabled={ colIndex === 0 }
					onClick={ () => op( O.moveColumn, col.id, -1, ctx ) }
				>
					{ __( 'Move left', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					disabled={ colIndex >= shownCount - 1 }
					onClick={ () => op( O.moveColumn, col.id, 1, ctx ) }
				>
					{ __( 'Move right', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					disabled={ ( a.columns || [] ).length >= ctx.colCap }
					onClick={ () => op( O.duplicateColumn, col.id, ctx ) }
				>
					{ __( 'Duplicate', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					isDestructive
					onClick={ () => op( O.deleteColumn, col.id, ctx ) }
				>
					{ __( 'Delete column', 'kinetichub' ) }
				</Button>
			</ActionRow>
		</PanelBody>
	);
}

function RowPanel( {
	a,
	row,
	rowIndex,
	activeCell,
	setAttributes,
	run,
	op,
	ctx,
} ) {
	const name =
		L.collapse( row.label ) ||
		( row.kind === 'group'
			? __( 'Group heading', 'kinetichub' )
			: __( 'Untitled feature', 'kinetichub' ) );
	const why = activeCell ? L.normalizeCell( row, activeCell ).why : '';
	const last = ( a.rows || [] ).length - 1;
	return (
		<PanelBody
			title={
				row.kind === 'group'
					? /* translators: %s: group heading. */
					  sprintf( __( '📂 Group: %s', 'kinetichub' ), name )
					: /* translators: %s: feature name. */
					  sprintf( __( '📋 Row: %s', 'kinetichub' ), name )
			}
			className="khct-rowpanel"
			initialOpen
		>
			{ row.kind !== 'group' && (
				<>
					<SelectControl
						{ ...N40 }
						label={ __( 'Value type', 'kinetichub' ) }
						value={ row.valueType || 'status' }
						onChange={ ( valueType ) =>
							run( O.updateRow( a, row.id, { valueType } ) )
						}
						options={ [
							{
								value: 'status',
								label: __(
									'Included / not included',
									'kinetichub'
								),
							},
							{
								value: 'number',
								label: __( 'Number', 'kinetichub' ),
							},
							{
								value: 'text',
								label: __( 'Text', 'kinetichub' ),
							},
						] }
						help={ __(
							'Sets the values offered in each cell. Stored values are never converted.',
							'kinetichub'
						) }
					/>
					{ row.valueType === 'number' && (
						<>
							<TextControl
								{ ...N40 }
								label={ __( 'Unit', 'kinetichub' ) }
								help={ __(
									'One unit for the whole row, such as GB or h. Values are never converted.',
									'kinetichub'
								) }
								value={ row.unit || '' }
								onChange={ ( unit ) =>
									setAttributes(
										O.updateRow( a, row.id, { unit } ).patch
									)
								}
							/>
							<SelectControl
								{ ...N40 }
								label={ __(
									'Better values are',
									'kinetichub'
								) }
								value={ row.direction || 'none' }
								onChange={ ( direction ) =>
									run(
										O.updateRow( a, row.id, { direction } )
									)
								}
								options={ [
									{
										value: 'none',
										label: __( 'Not ranked', 'kinetichub' ),
									},
									{
										value: 'higher',
										label: __( 'Higher', 'kinetichub' ),
									},
									{
										value: 'lower',
										label: __( 'Lower', 'kinetichub' ),
									},
								] }
							/>
						</>
					) }
					{ why && whyText( why ) ? (
						<InspectorNotice status="info">
							{ whyText( why ) }
						</InspectorNotice>
					) : null }
					<TextareaControl
						{ ...NMB }
						label={ __( 'Feature note (optional)', 'kinetichub' ) }
						help={ __(
							'Visitors open it from a small info button next to the feature.',
							'kinetichub'
						) }
						value={ row.note || '' }
						onChange={ ( note ) =>
							setAttributes(
								O.updateRow( a, row.id, { note } ).patch
							)
						}
						rows={ 2 }
					/>
				</>
			) }
			<ActionRow>
				<Button
					size="small"
					variant="secondary"
					disabled={ rowIndex === 0 }
					onClick={ () => op( O.moveRow, row.id, -1 ) }
				>
					{ __( 'Move up', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					disabled={ rowIndex >= last }
					onClick={ () => op( O.moveRow, row.id, 1 ) }
				>
					{ __( 'Move down', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					onClick={ () => op( O.duplicateRow, row.id, ctx ) }
				>
					{ __( 'Duplicate', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					onClick={ () =>
						op(
							O.setRowKind,
							row.id,
							row.kind === 'group' ? 'feature' : 'group'
						)
					}
				>
					{ row.kind === 'group'
						? __( 'Make feature row', 'kinetichub' )
						: __( 'Make group heading', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					isDestructive
					onClick={ () => op( O.deleteRow, row.id ) }
				>
					{ __( 'Delete row', 'kinetichub' ) }
				</Button>
			</ActionRow>
		</PanelBody>
	);
}

function VariantEditor( { a, v, i, count, setAttributes, run, op, ctx } ) {
	/* translators: %d: variant number. */
	const variantFormat = __( 'Variant %d name', 'kinetichub' );
	/* translators: %d: number of months. */
	const billedFormat = _n(
		'The total billed every %d month',
		'The total billed every %d months',
		v.months || 0,
		'kinetichub'
	);
	return (
		<div className="khct-variant" data-variant={ v.id }>
			<TextControl
				{ ...N40 }
				label={ sprintf( variantFormat, i + 1 ) }
				help={
					i === 0
						? __(
								'For example Monthly, Yearly, or 1 site.',
								'kinetichub'
						  )
						: ''
				}
				value={ v.label || '' }
				onChange={ ( label ) =>
					setAttributes( O.updateVariant( a, v.id, { label } ).patch )
				}
			/>
			<SelectControl
				{ ...N40 }
				label={ __( 'Billing period', 'kinetichub' ) }
				value={ String( v.months || 0 ) }
				onChange={ ( m ) =>
					run(
						O.updateVariant( a, v.id, {
							months: parseInt( m, 10 ),
						} )
					)
				}
				options={ [
					{
						value: '0',
						label: __(
							'Not a billing period (sites, seats…)',
							'kinetichub'
						),
					},
					{ value: '1', label: __( '1 month', 'kinetichub' ) },
					{ value: '3', label: __( '3 months', 'kinetichub' ) },
					{ value: '6', label: __( '6 months', 'kinetichub' ) },
					{ value: '12', label: __( '12 months', 'kinetichub' ) },
					{ value: '24', label: __( '24 months', 'kinetichub' ) },
					{ value: '36', label: __( '36 months', 'kinetichub' ) },
				] }
			/>
			{ v.months > 1 && (
				<RadioControl
					className="khct-basis"
					label={ __(
						'Prices for this variant are entered as',
						'kinetichub'
					) }
					selected={ v.basis || 'total' }
					onChange={ ( basis ) =>
						run( O.updateVariant( a, v.id, { basis } ) )
					}
					options={ [
						/* translators: %d: number of months. */
						{
							value: 'total',
							label: sprintf( billedFormat, v.months ),
						},
						{
							value: 'month',
							label: __(
								'A monthly equivalent, billed for the whole period',
								'kinetichub'
							),
						},
					] }
				/>
			) }
			<TextControl
				{ ...N40 }
				label={ __( 'Price suffix', 'kinetichub' ) }
				help={ __(
					'Shown after numeric prices, such as “/ month”.',
					'kinetichub'
				) }
				value={ v.suffix || '' }
				onChange={ ( suffix ) =>
					setAttributes(
						O.updateVariant( a, v.id, { suffix } ).patch
					)
				}
			/>
			<ActionRow>
				<Button
					size="small"
					variant="secondary"
					disabled={ i === 0 }
					onClick={ () => op( O.moveVariant, v.id, -1, ctx ) }
				>
					{ __( 'Move up', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					disabled={ i >= count - 1 }
					onClick={ () => op( O.moveVariant, v.id, 1, ctx ) }
				>
					{ __( 'Move down', 'kinetichub' ) }
				</Button>
				<Button
					size="small"
					variant="secondary"
					isDestructive
					disabled={ ( a.variants || [] ).length <= 1 }
					onClick={ () => op( O.deleteVariant, v.id, ctx ) }
				>
					{ __( 'Delete variant', 'kinetichub' ) }
				</Button>
			</ActionRow>
		</div>
	);
}

/**
 * @param {Object} props
 */
export default function CtInspector( props ) {
	const {
		a,
		setAttributes,
		run,
		op,
		ctx,
		cols,
		variants,
		sel,
		palette,
		presetPanel,
		onOpenTsv,
	} = props;
	const e = effective( a );
	const auto = L.autoMobile(
		{ ...a, columns: cols },
		cols.map( ( c ) => c.id ),
		EDITION.pro
	);
	const selCol =
		sel && sel.c && sel.c[ 0 ] !== '@'
			? cols.find( ( c ) => c.id === sel.c )
			: null;
	const rows = a.rows || [];
	const selRowIndex =
		sel && sel.r && sel.r[ 0 ] !== '@'
			? rows.findIndex( ( r ) => r.id === sel.r )
			: -1;
	const selRow = selRowIndex >= 0 ? rows[ selRowIndex ] : null;
	const activeCell =
		selRow && selCol ? L.findCell( selRow, selCol.id ) : null;
	const colour = ( key ) => ( {
		value: toShownColor( a[ key ], palette ),
		onChange: ( v ) =>
			setAttributes( { [ key ]: toStoredColor( v, palette ) } ),
	} );
	const presentationOptions = [
		{ value: 'table', label: __( 'Comparison Table', 'kinetichub' ) },
		{ value: 'cards', label: __( 'Pricing Cards', 'kinetichub' ) },
		{ value: 'ladder', label: __( 'Upgrade Ladder', 'kinetichub' ) },
	];
	const mobileOptions = [
		{ value: 'auto', label: __( 'Auto', 'kinetichub' ) },
		{ value: 'scroll', label: __( 'Scroll sideways', 'kinetichub' ) },
		{ value: 'stack', label: __( 'Stack as cards', 'kinetichub' ) },
		{ value: 'focus', label: __( 'Focus one column', 'kinetichub' ) },
	];
	const hoverOptions = [
		{ value: 'none', label: __( 'None', 'kinetichub' ) },
		{ value: 'row', label: __( 'Row', 'kinetichub' ) },
	];
	const transitionOptions = [
		{ value: 'none', label: __( 'None', 'kinetichub' ) },
		{ value: 'fade', label: __( 'Fade', 'kinetichub' ) },
	];
	let duelPair = null;
	

	let layoutPro = null;
	let billingPro = null;
	let visitorPro = null;
	let mobilePro = null;
	
	layoutPro = (
		<ProNote
			text={ __( 'Product Duel, and up to 8 columns.', 'kinetichub' ) }
		/>
	);
	billingPro = (
		<ProNote
			text={ __(
				'Up to 5 price variants, and the Slide and Blur price transitions.',
				'kinetichub'
			) }
		/>
	);
	visitorPro = (
		<ProNote
			text={ __(
				'Column spotlight, marks for the best values, collapsible groups, and visitors choosing which columns to compare.',
				'kinetichub'
			) }
		/>
	);
	mobilePro = (
		<ProNote
			text={ __(
				'Compare two columns side by side on narrow screens.',
				'kinetichub'
			) }
		/>
	);
	

	let visitorProControls = null;
	

	const variantCount = ( a.variants || [] ).length;
	return (
		<>
			{ presetPanel }
			{ ! selCol && (
				<PanelBody
					title={ __( '🧱 Column', 'kinetichub' ) }
					className="khct-colpanel khct-colpanel--empty"
					initialOpen={ ! selRow }
				>
					<p className="khct-panel-help">
						{ __(
							'Select a column heading directly in the block to configure its settings here: badge, description, media, recommendation and order. In Preview, click a plan.',
							'kinetichub'
						) }
					</p>
				</PanelBody>
			) }
			{ selCol && (
				<ColumnPanel
					a={ a }
					col={ selCol }
					colIndex={ cols.indexOf( selCol ) }
					shownCount={ cols.length }
					variants={ variants }
					setAttributes={ setAttributes }
					run={ run }
					op={ op }
					ctx={ ctx }
				/>
			) }
			{ selRow && (
				<RowPanel
					a={ a }
					row={ selRow }
					rowIndex={ selRowIndex }
					activeCell={ activeCell }
					setAttributes={ setAttributes }
					run={ run }
					op={ op }
					ctx={ ctx }
				/>
			) }
			<PanelBody
				title={ __( '🗂️ Layout', 'kinetichub' ) }
				initialOpen={ ! selCol && ! selRow }
			>
				<SelectControl
					{ ...N40 }
					label={ __( 'Presentation', 'kinetichub' ) }
					value={ e.presentation }
					options={ presentationOptions }
					onChange={ ( presentation ) =>
						run( { patch: { presentation } } )
					}
					help={ __(
						'The same content, drawn as a table, as pricing cards or as an upgrade ladder. A look never changes it.',
						'kinetichub'
					) }
				/>
				<ToggleControl
					{ ...NMB }
					label={ __( 'Columns are ordered tiers', 'kinetichub' ) }
					help={ __(
						'Turn on when the columns go from the smallest plan to the largest. The Upgrade Ladder needs it.',
						'kinetichub'
					) }
					checked={ !! a.tiersOrdered }
					onChange={ ( tiersOrdered ) =>
						setAttributes( { tiersOrdered } )
					}
				/>
				{ e.presentation === 'ladder' && ! a.tiersOrdered && (
					<InspectorNotice status="info">
						{ __(
							'The Upgrade Ladder needs ordered tiers. Until you turn that on, the site shows the Comparison Table.',
							'kinetichub'
						) }
					</InspectorNotice>
				) }
				{ duelPair }
				<TextControl
					{ ...N40 }
					label={ __( 'Table caption', 'kinetichub' ) }
					help={ __(
						'Names the comparison for screen readers, such as “Plans compared”.',
						'kinetichub'
					) }
					value={ a.caption || '' }
					onChange={ ( caption ) => setAttributes( { caption } ) }
				/>
				<ToggleControl
					{ ...NMB }
					label={ __( 'Show the caption', 'kinetichub' ) }
					checked={ !! a.captionVisible }
					onChange={ ( captionVisible ) =>
						setAttributes( { captionVisible } )
					}
				/>
				<BaseControl
					{ ...NMB }
					id="khct-tsv-open"
					label={ __( 'Table content', 'kinetichub' ) }
					help={
						sprintf(
							/* translators: %d: number of columns. */
							_n(
								'%d column,',
								'%d columns,',
								cols.length,
								'kinetichub'
							),
							cols.length
						) +
						' ' +
						sprintf(
							/* translators: %d: number of rows. */
							_n(
								'%d row.',
								'%d rows.',
								rows.length,
								'kinetichub'
							),
							rows.length
						)
					}
				>
					<Button
						variant="secondary"
						className="khct-open-tsv"
						onClick={ onOpenTsv }
						__next40pxDefaultSize
					>
						{ __( 'Paste from a spreadsheet…', 'kinetichub' ) }
					</Button>
				</BaseControl>
				{ layoutPro }
			</PanelBody>

			<PanelBody
				title={ __( '💳 Prices & billing', 'kinetichub' ) }
				initialOpen={ false }
			>
				<InspectorNote
					text={ __(
						'Each variant is one set of prices visitors can switch between, such as Monthly and Yearly.',
						'kinetichub'
					) }
				/>
				{ variants.map( ( v, i ) => (
					<VariantEditor
						key={ v.id }
						a={ a }
						v={ v }
						i={ i }
						count={ variants.length }
						setAttributes={ setAttributes }
						run={ run }
						op={ op }
						ctx={ ctx }
					/>
				) ) }
				<Button
					variant="secondary"
					disabled={ variantCount >= ctx.variantCap }
					onClick={ () =>
						op(
							O.insertVariant,
							__( 'New variant', 'kinetichub' ),
							ctx
						)
					}
					__next40pxDefaultSize
				>
					{ __( 'Add price variant', 'kinetichub' ) }
				</Button>
				{ variantCount >= ctx.variantCap && (
					<p className="components-base-control__help khct-cap">
						{ sprintf(
							/* translators: %d: the most price variants this edition shows. */
							__(
								'This edition shows up to %d price variants.',
								'kinetichub'
							),
							ctx.variantCap
						) }
					</p>
				) }
				{ variants.length > 1 && (
					<SelectControl
						{ ...N40 }
						label={ __( 'Shown first', 'kinetichub' ) }
						value={
							variants.some( ( v ) => v.id === a.defaultVariant )
								? a.defaultVariant
								: variants[ 0 ].id
						}
						options={ variants.map( ( v ) => ( {
							value: v.id,
							label: L.collapse( v.label ) || v.id,
						} ) ) }
						onChange={ ( defaultVariant ) =>
							run( { patch: { defaultVariant } } )
						}
						help={ __(
							'The prices visitors see first, and the only ones shown without JavaScript.',
							'kinetichub'
						) }
					/>
				) }
				<ToggleControl
					{ ...NMB }
					label={ __( 'Show savings', 'kinetichub' ) }
					help={ __(
						'Compares each longer billing period with the shortest one, rounded down. Only for variants with a billing period and numeric prices.',
						'kinetichub'
					) }
					checked={ !! a.savingsBadge }
					onChange={ ( savingsBadge ) =>
						setAttributes( { savingsBadge } )
					}
				/>
				<div className="components-base-control khct-seg">
					<p className="khct-seg__label" aria-hidden="true">
						{ __( 'Price transition', 'kinetichub' ) }
					</p>
					<div
						className="khct-seg__buttons"
						role="group"
						aria-label={ __( 'Price transition', 'kinetichub' ) }
					>
						{ transitionOptions.map( ( o ) => (
							<Button
								key={ o.value }
								variant={
									e.priceTransition === o.value
										? 'primary'
										: 'secondary'
								}
								aria-pressed={ e.priceTransition === o.value }
								data-transition={ o.value }
								onClick={ () =>
									setAttributes( {
										priceTransition: o.value,
									} )
								}
							>
								{ o.label }
							</Button>
						) ) }
					</div>
					<p className="components-base-control__help">
						{ variants.length > 1
							? __(
									'How prices change when visitors switch variants. Reduced-motion settings always turn it off.',
									'kinetichub'
							  )
							: __(
									'Plays when visitors switch between price variants: add a second variant above to use it. Reduced-motion settings always turn it off.',
									'kinetichub'
							  ) }
					</p>
				</div>
				{ billingPro }
				<h3 className="khct-subhead">
					{ __( 'Currency and numbers', 'kinetichub' ) }
				</h3>
				<TextControl
					{ ...N40 }
					label={ __( 'Currency symbol', 'kinetichub' ) }
					value={
						a.currencySymbol === undefined ? '$' : a.currencySymbol
					}
					onChange={ ( currencySymbol ) =>
						setAttributes( { currencySymbol } )
					}
				/>
				<SelectControl
					{ ...N40 }
					label={ __( 'Symbol position', 'kinetichub' ) }
					value={ a.currencyPosition || 'before' }
					options={ [
						{
							value: 'before',
							label: __( 'Before the amount ($9)', 'kinetichub' ),
						},
						{
							value: 'after',
							label: __( 'After the amount (9 €)', 'kinetichub' ),
						},
					] }
					onChange={ ( currencyPosition ) =>
						setAttributes( { currencyPosition } )
					}
				/>
				<SelectControl
					{ ...N40 }
					label={ __( 'Decimal separator', 'kinetichub' ) }
					value={ a.decimalSeparator || '.' }
					options={ [
						{
							value: '.',
							label: __( 'Point (9.50)', 'kinetichub' ),
						},
						{
							value: ',',
							label: __( 'Comma (9,50)', 'kinetichub' ),
						},
					] }
					onChange={ ( decimalSeparator ) =>
						setAttributes( { decimalSeparator } )
					}
				/>
				<SelectControl
					{ ...N40 }
					label={ __( 'Thousands separator', 'kinetichub' ) }
					value={
						a.thousandsSeparator === undefined
							? ','
							: a.thousandsSeparator
					}
					options={ [
						{
							value: ',',
							label: __( 'Comma (1,000)', 'kinetichub' ),
						},
						{
							value: '.',
							label: __( 'Point (1.000)', 'kinetichub' ),
						},
						{
							value: ' ',
							label: __( 'Space (1 000)', 'kinetichub' ),
						},
						{ value: '', label: __( 'None (1000)', 'kinetichub' ) },
					] }
					onChange={ ( thousandsSeparator ) =>
						setAttributes( { thousandsSeparator } )
					}
					help={ __(
						'Also used for numbers in the rows.',
						'kinetichub'
					) }
				/>
			</PanelBody>

			<PanelBody
				title={ __( '✨ Visitor features', 'kinetichub' ) }
				initialOpen={ false }
			>
				<ToggleControl
					{ ...NMB }
					label={ __(
						'“Show differences only” button',
						'kinetichub'
					) }
					help={ __(
						'Lets visitors hide the rows where every column is the same.',
						'kinetichub'
					) }
					checked={ !! a.differencesToggle }
					onChange={ ( differencesToggle ) =>
						setAttributes( { differencesToggle } )
					}
				/>
				<ToggleControl
					{ ...NMB }
					label={ __(
						'Repeat prices and buttons at the end',
						'kinetichub'
					) }
					checked={ !! a.closingRow }
					onChange={ ( closingRow ) =>
						setAttributes( { closingRow } )
					}
				/>
				<SelectControl
					{ ...N40 }
					label={ __( 'Hover focus', 'kinetichub' ) }
					value={ e.hoverFocus }
					options={ hoverOptions }
					onChange={ ( hoverFocus ) =>
						setAttributes( { hoverFocus } )
					}
					help={ __(
						'Tints the row under the pointer or keyboard focus. Text is never dimmed.',
						'kinetichub'
					) }
				/>
				{ visitorProControls }
				{ visitorPro }
			</PanelBody>

			<PanelBody
				title={ __( '📱 Mobile', 'kinetichub' ) }
				initialOpen={ false }
			>
				<SelectControl
					{ ...N40 }
					label={ __( 'Narrow layout', 'kinetichub' ) }
					value={ e.mobileMode }
					options={ mobileOptions }
					onChange={ ( mobileMode ) =>
						setAttributes( { mobileMode } )
					}
					help={
						e.mobileMode === 'auto'
							? autoText( auto )
							: __(
									'Chosen from the width of the block, so it also works inside columns.',
									'kinetichub'
							  )
					}
				/>
				{ mobilePro }
			</PanelBody>

			<PanelBody
				title={ __( '🎨 Style', 'kinetichub' ) }
				initialOpen={ false }
				className="khct-stylepanel"
			>
				<InspectorNote
					text={ __(
						'Empty or reset settings follow the look. Choosing a look resets them. The border colour applies with a border width.',
						'kinetichub'
					) }
				/>
				<PanelColorSettings
					title={ __( 'Colours', 'kinetichub' ) }
					initialOpen
					colorSettings={ [
						{
							...colour( 'accentColor' ),
							label: __( 'Accent', 'kinetichub' ),
						},
						{
							...colour( 'surfaceColor' ),
							label: __( 'Surface', 'kinetichub' ),
						},
						{
							...colour( 'borderColor' ),
							label: __( 'Border', 'kinetichub' ),
						},
					] }
				/>
				<SelectControl
					{ ...N40 }
					label={ __( 'Density', 'kinetichub' ) }
					value={
						a.density === 'compact' ? 'compact' : 'comfortable'
					}
					options={ [
						{
							value: 'comfortable',
							label: __( 'Comfortable', 'kinetichub' ),
						},
						{
							value: 'compact',
							label: __( 'Compact', 'kinetichub' ),
						},
					] }
					onChange={ ( density ) => setAttributes( { density } ) }
				/>
				<OverrideRange
					className="khct-radius"
					label={ __( 'Corner radius', 'kinetichub' ) }
					value={ a.radius }
					max={ 48 }
					onChange={ ( radius ) => setAttributes( { radius } ) }
				/>
				<OverrideRange
					className="khct-bw"
					label={ __( 'Border width', 'kinetichub' ) }
					value={ a.borderWidth }
					max={ 8 }
					onChange={ ( borderWidth ) =>
						setAttributes( { borderWidth } )
					}
				/>
				<SelectControl
					{ ...N40 }
					className="khct-shadow"
					label={ __( 'Shadow', 'kinetichub' ) }
					value={ a.shadow || '' }
					options={ [
						{
							value: '',
							label: __( 'Look default', 'kinetichub' ),
						},
						{ value: 'none', label: __( 'None', 'kinetichub' ) },
						{ value: 'soft', label: __( 'Soft', 'kinetichub' ) },
						{
							value: 'lifted',
							label: __( 'Lifted', 'kinetichub' ),
						},
						{ value: 'crisp', label: __( 'Crisp', 'kinetichub' ) },
					] }
					onChange={ ( shadow ) => setAttributes( { shadow } ) }
				/>
				<SelectControl
					{ ...N40 }
					className="khct-type"
					label={ __( 'Display type', 'kinetichub' ) }
					help={ __(
						'The typeface of column names and prices.',
						'kinetichub'
					) }
					value={ a.displayType || '' }
					options={ [
						{
							value: '',
							label: __( 'Look default', 'kinetichub' ),
						},
						{
							value: 'theme',
							label: __( 'Theme heading font', 'kinetichub' ),
						},
						{ value: 'serif', label: __( 'Serif', 'kinetichub' ) },
						{
							value: 'sans',
							label: __( 'Sans-serif', 'kinetichub' ),
						},
					] }
					onChange={ ( displayType ) =>
						setAttributes( { displayType } )
					}
				/>
			</PanelBody>

			<KineticVisibilityControls
				attributes={ a }
				setAttributes={ setAttributes }
			/>
		</>
	);
}
