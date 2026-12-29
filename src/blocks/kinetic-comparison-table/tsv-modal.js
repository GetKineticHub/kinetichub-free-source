/**
 * Kinetic Comparison Table - "Paste from a spreadsheet" dialog (REVIEW §9.14).
 *
 * Plain text only, with a preview before anything changes. The plan comes from
 * layer/ct-tsv.js (caps 100 KB / 200 rows / 9 columns; types suggested only for
 * clean status and plain-number columns; units stay text; duplicate names match in
 * order). Applying is one undo step. "Replace all rows" needs a second, explicit
 * confirmation and is unavailable while columns are kept but not shown.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Button,
	Modal,
	Notice,
	RadioControl,
	TextareaControl,
	CheckboxControl,
} from '@wordpress/components';
import { useMemo, useState } from '@wordpress/element';
import * as T from './layer/ct-tsv';
import { refusalText } from './shared';

const errorText = ( e ) => {
	switch ( e.code ) {
		case 'too-large':
			return __( 'The pasted text is larger than 100 KB.', 'kinetichub' );
		case 'unterminated-quote':
			return __(
				'A quoted value is not closed. Copy the cells again from your spreadsheet.',
				'kinetichub'
			);
		case 'needs-header-and-rows':
			return __(
				'Paste at least two lines: a first row of column names, then one or more feature rows.',
				'kinetichub'
			);
		case 'too-many-rows':
			return __(
				'At most 200 rows can be pasted at once.',
				'kinetichub'
			);
		case 'too-many-columns':
			return __(
				'At most 9 columns can be pasted: the feature names plus 8 columns.',
				'kinetichub'
			);
		case 'no-tabs':
			return __(
				'No columns found. Copy the cells from a spreadsheet so they are separated by tabs.',
				'kinetichub'
			);
		default:
			return __( 'The pasted text could not be read.', 'kinetichub' );
	}
};

/**
 * @param {Object}   props
 * @param {Object}   props.attributes Current block attributes.
 * @param {string}   props.initial    Text captured from a paste, or ''.
 * @param {Object}   props.ctx        Edition context.
 * @param {Function} props.onApply    Receives the plan (one undo step).
 * @param {Function} props.onClose    Closes the dialog.
 */
export default function TsvModal( {
	attributes: a,
	initial,
	ctx,
	onApply,
	onClose,
} ) {
	const [ text, setText ] = useState( initial || '' );
	const [ mode, setMode ] = useState( 'update' );
	const [ confirmed, setConfirmed ] = useState( false );
	const parsed = useMemo(
		() => ( text ? T.parseTSV( text ) : null ),
		[ text ]
	);
	const hiddenCols = ( a.columns || [] ).length > ctx.colCap;
	const plan = useMemo(
		() =>
			parsed && ! parsed.errors.length
				? T.planPaste( a, parsed, mode, ctx )
				: null,
		[ a, parsed, mode, ctx ]
	);
	const replacing = mode === 'replace';
	const canApply = !! plan && !! plan.patch && ( ! replacing || confirmed );
	const s = plan && plan.summary;

	return (
		<Modal
			title={ __( 'Paste from a spreadsheet', 'kinetichub' ) }
			onRequestClose={ onClose }
			className="khct-tsv"
			size="medium"
		>
			<TextareaControl
				label={ __( 'Spreadsheet cells', 'kinetichub' ) }
				help={ __(
					'Copy the cells in your spreadsheet and paste them here. The first row holds the column names (the first cell can stay empty); each next row is a feature: its name, then one value per column.',
					'kinetichub'
				) }
				value={ text }
				onChange={ ( v ) => {
					setText( v );
					setConfirmed( false );
				} }
				rows={ 6 }
				className="khct-tsv__input"
				__nextHasNoMarginBottom
			/>
			<RadioControl
				label={ __( 'How to apply', 'kinetichub' ) }
				selected={ mode }
				onChange={ ( m ) => {
					setMode( m );
					setConfirmed( false );
				} }
				options={ [
					{
						value: 'update',
						label: __(
							'Update rows with the same name and add new ones',
							'kinetichub'
						),
					},
					{
						value: 'replace',
						label: hiddenCols
							? __(
									'Replace all rows (unavailable: some columns are kept but not shown in this edition)',
									'kinetichub'
							  )
							: __( 'Replace all rows', 'kinetichub' ),
					},
				] }
			/>
			{ parsed && parsed.errors.length > 0 && (
				<Notice
					status="error"
					isDismissible={ false }
					className="khct-tsv__errors"
				>
					{ parsed.errors.map( ( e ) => (
						<p key={ e.code }>{ errorText( e ) }</p>
					) ) }
				</Notice>
			) }
			{ plan && plan.refused && plan.refused !== 'invalid' && (
				<Notice
					status="warning"
					isDismissible={ false }
					className="khct-tsv__refused"
				>
					{ refusalText( plan.refused ) }
				</Notice>
			) }
			{ s && (
				<div
					className="khct-tsv__summary"
					data-summary={ JSON.stringify( s ) }
					aria-live="polite"
				>
					<p>
						{ [
							sprintf(
								/* translators: %d: rows updated. */
								_n(
									'%d row updated,',
									'%d rows updated,',
									s.updated,
									'kinetichub'
								),
								s.updated
							),
							sprintf(
								/* translators: %d: rows added. */
								_n(
									'%d added,',
									'%d added,',
									s.appended,
									'kinetichub'
								),
								s.appended
							),
							sprintf(
								/* translators: %d: cell values set. */
								_n(
									'%d value set.',
									'%d values set.',
									s.cellsSet,
									'kinetichub'
								),
								s.cellsSet
							),
						].join( ' ' ) }
						{ s.addedColumns.length > 0 &&
							' ' +
								sprintf(
									/* translators: %s: comma-separated column names. */
									_n(
										'New column: %s.',
										'New columns: %s.',
										s.addedColumns.length,
										'kinetichub'
									),
									s.addedColumns.join( ', ' )
								) }
					</p>
					{ s.skippedColumns.length > 0 && (
						<Notice status="warning" isDismissible={ false }>
							{ sprintf(
								/* translators: 1: comma-separated column names, 2: the most columns this edition shows. */
								__(
									'Not imported, because a table shows at most %2$d columns in this edition: %1$s.',
									'kinetichub'
								),
								s.skippedColumns.join( ', ' ),
								ctx.colCap
							) }
						</Notice>
					) }
				</div>
			) }
			{ parsed && ! parsed.errors.length && (
				<div className="khct-tsv__preview-wrap">
					<table className="khct-tsv__preview">
						<caption>
							{ __( 'Preview of the first rows', 'kinetichub' ) }
						</caption>
						<thead>
							<tr>
								<th scope="col">
									{ __( 'Feature', 'kinetichub' ) }
								</th>
								{ parsed.header.map( ( h, i ) => (
									<th key={ i } scope="col">
										{ h }
									</th>
								) ) }
							</tr>
						</thead>
						<tbody>
							{ parsed.rows.slice( 0, 6 ).map( ( r, i ) => (
								<tr key={ i }>
									<th scope="row">{ r.label }</th>
									{ r.values.map( ( v, j ) => (
										<td key={ j }>{ v }</td>
									) ) }
								</tr>
							) ) }
						</tbody>
					</table>
					{ parsed.rows.length > 6 && (
						<p className="khct-tsv__more">
							{ sprintf(
								/* translators: %d: number of rows not shown in the preview. */
								_n(
									'and %d more row',
									'and %d more rows',
									parsed.rows.length - 6,
									'kinetichub'
								),
								parsed.rows.length - 6
							) }
						</p>
					) }
				</div>
			) }
			{ replacing && plan && plan.patch && (
				<CheckboxControl
					className="khct-tsv__confirm"
					label={ __(
						'I understand that every current row is replaced by the pasted rows.',
						'kinetichub'
					) }
					checked={ confirmed }
					onChange={ setConfirmed }
					__nextHasNoMarginBottom
				/>
			) }
			<div className="khct-tsv__actions">
				<Button variant="tertiary" onClick={ onClose }>
					{ __( 'Cancel', 'kinetichub' ) }
				</Button>
				<Button
					variant="primary"
					className="khct-tsv__apply"
					disabled={ ! canApply }
					accessibleWhenDisabled
					onClick={ () => {
						onApply( plan );
						onClose();
					} }
				>
					{ replacing
						? __( 'Replace rows', 'kinetichub' )
						: __( 'Apply', 'kinetichub' ) }
				</Button>
			</div>
		</Modal>
	);
}
