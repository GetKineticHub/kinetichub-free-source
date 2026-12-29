/**
 * Kinetic Comparison Table: TSV paste (REVIEW §9.14). M2 production candidate, editor only.
 *
 * parseTSV(text)                 -> { header, rows, errors, warnings } (spreadsheet quoting supported)
 * planPaste(attrs, parsed, mode, ctx) -> a PREVIEW: what would change, plus { patch } or { refused }
 *
 * Rules:
 * - Plain text only. Caps: 100 KB, 200 data rows, 9 columns (1 label + 8 values). Over a cap is an
 *   error preview, never a partial silent import.
 * - Row 1 is the header: cell 1 is ignored, cells 2.. are column names matched (case-insensitive,
 *   collapsed) to the VISIBLE columns; unmatched names become new columns while the edition cap
 *   allows, the rest are not imported (notice).
 * - mode 'update' (default): rows are matched by label; matched rows get their cells for the
 *   pasted columns updated, unmatched labels are appended. Nothing else changes.
 * - mode 'replace': rebuilds every row. Refused while the block has hidden columns (FREE retention).
 * - Type is SUGGESTED for new rows only, from clean values: all status tokens -> status, all plain
 *   numbers (block separators) -> number. Values with units stay text: no unit inference.
 */
import { collapse, foldAscii, parseNumber } from './ct-layer';
import { newId, emptyColumn } from './ct-ops';

export const TSV_MAX_BYTES = 100 * 1024;
export const TSV_MAX_ROWS = 200;
export const TSV_MAX_COLS = 9;

const YES = [ '✓', '✔', 'yes', 'y', 'true', 'included' ];
const NO = [ '✗', '✘', '×', 'no', 'n', 'false', '-', '–', '—', 'not included' ];
const PARTIAL = [ '~', 'partial', 'limited' ];

/**
 * RFC 4180 style with TAB: quoted fields may hold tabs, newlines and "" escapes.
 * @param {string} text The pasted text.
 */
export function splitTSV( text ) {
	const rows = [];
	let row = [];
	let f = '';
	let q = false;
	for ( let i = 0; i < text.length; i++ ) {
		const ch = text[ i ];
		if ( q ) {
			if ( ch === '"' && text[ i + 1 ] === '"' ) {
				f += '"';
				i++;
			} else if ( ch === '"' ) {
				q = false;
			} else {
				f += ch;
			}
		} else if ( ch === '"' && f === '' ) {
			q = true;
		} else if ( ch === '\t' ) {
			row.push( f );
			f = '';
		} else if ( ch === '\n' || ch === '\r' ) {
			if ( ch === '\r' && text[ i + 1 ] === '\n' ) {
				i++;
			}
			row.push( f );
			rows.push( row );
			row = [];
			f = '';
		} else {
			f += ch;
		}
	}
	if ( q ) {
		return { rows, unterminated: true };
	}
	if ( f !== '' || row.length ) {
		row.push( f );
		rows.push( row );
	}
	return {
		rows: rows.filter( ( r ) => r.some( ( c ) => collapse( c ) !== '' ) ),
		unterminated: false,
	};
}

export function statusToken( v ) {
	const s = foldAscii( collapse( v ) );
	if ( YES.includes( s ) ) {
		return 'yes';
	}
	if ( NO.includes( s ) ) {
		return 'no';
	}
	if ( PARTIAL.includes( s ) ) {
		return 'partial';
	}
	return null;
}

export function parseTSV( text ) {
	const errors = [];
	const warnings = [];
	const bytes = new TextEncoder().encode( String( text || '' ) ).length;
	if ( bytes > TSV_MAX_BYTES ) {
		return {
			header: [],
			rows: [],
			errors: [ { code: 'too-large', bytes } ],
			warnings,
		};
	}
	const s = splitTSV( String( text || '' ) );
	if ( s.unterminated ) {
		errors.push( { code: 'unterminated-quote' } );
	}
	if ( s.rows.length < 2 ) {
		errors.push( { code: 'needs-header-and-rows' } );
	}
	if ( s.rows.length - 1 > TSV_MAX_ROWS ) {
		errors.push( { code: 'too-many-rows', rows: s.rows.length - 1 } );
	}
	const width = Math.max( 0, ...s.rows.map( ( r ) => r.length ) );
	if ( width > TSV_MAX_COLS ) {
		errors.push( { code: 'too-many-columns', columns: width } );
	}
	if ( ! s.rows.some( ( r ) => r.length > 1 ) ) {
		errors.push( { code: 'no-tabs' } );
	}
	if ( errors.length ) {
		return { header: [], rows: [], errors, warnings };
	}
	const header = s.rows[ 0 ].slice( 1 ).map( ( h ) => collapse( h ) );
	const rows = s.rows.slice( 1 ).map( ( r, i ) => {
		if ( r.length !== s.rows[ 0 ].length ) {
			warnings.push( { code: 'ragged-row', row: i + 2 } );
		}
		return {
			label: collapse( r[ 0 ] ),
			values: header.map( ( h, j ) =>
				r[ j + 1 ] === undefined ? '' : r[ j + 1 ]
			),
		};
	} );
	rows.forEach( ( r, i ) => {
		if ( ! r.label ) {
			warnings.push( { code: 'empty-label', row: i + 2 } );
		}
	} );
	return { header, rows, errors, warnings };
}

/**
 * Suggested type for a NEW row from its values (empty values ignored).
 * @param {string[]} values       The values of one pasted column.
 * @param {string}   decimalSep   Decimal separator, '.' or ','.
 * @param {string}   thousandsSep Thousands separator: ',', '.', ' ' or ''.
 */
export function suggestType( values, decimalSep, thousandsSep ) {
	const vals = values.filter( ( v ) => collapse( v ) !== '' );
	if ( ! vals.length ) {
		return 'status';
	}
	if ( vals.every( ( v ) => statusToken( v ) ) ) {
		return 'status';
	}
	if (
		vals.every(
			( v ) => parseNumber( v, decimalSep, thousandsSep ) !== null
		)
	) {
		return 'number';
	}
	return 'text';
}

/**
 * A cell from a pasted value for a row of the given type; '' -> null (stays Not specified).
 * @param {string} colId        Column id the cell belongs to.
 * @param {string} raw          The pasted value.
 * @param {string} valueType    The row's value type: 'status', 'number' or 'text'.
 * @param {string} decimalSep   Decimal separator, '.' or ','.
 * @param {string} thousandsSep Thousands separator: ',', '.', ' ' or ''.
 */
export function cellFrom( colId, raw, valueType, decimalSep, thousandsSep ) {
	const v = collapse( raw );
	if ( v === '' ) {
		return null;
	}
	const st = statusToken( v );
	if ( valueType === 'status' && st ) {
		return { colId, kind: st, num: '', text: '' };
	}
	if ( valueType === 'number' ) {
		const n = parseNumber( v, decimalSep, thousandsSep );
		if ( n !== null ) {
			return { colId, kind: 'number', num: n, text: '' };
		}
		if ( st === 'no' ) {
			return { colId, kind: 'no', num: '', text: '' };
		}
		if ( /^(unlimited|∞)$/.test( foldAscii( v ) ) ) {
			return { colId, kind: 'unlimited', num: '', text: '' };
		}
	}
	if ( valueType === 'status' && ! st ) {
		return { colId, kind: 'partial', num: '', text: v };
	} // a note is a partial
	return { colId, kind: 'text', num: '', text: v };
}

export function planPaste( a, parsed, mode, ctx ) {
	if ( parsed.errors && parsed.errors.length ) {
		return { refused: 'invalid', errors: parsed.errors };
	}
	const cols = Array.isArray( a.columns ) ? a.columns : [];
	const rowsIn = Array.isArray( a.rows ) ? a.rows : [];
	const hidden = cols.length > ctx.colCap;
	if ( mode === 'replace' && hidden ) {
		return { refused: 'hidden-columns' };
	}
	const dec = a.decimalSeparator || '.';
	const tho = a.thousandsSeparator === undefined ? ',' : a.thousandsSeparator;
	const taken = new Set(
		[ ...cols, ...rowsIn, ...( a.variants || [] ) ].map( ( x ) => x.id )
	);
	const visible = cols.slice( 0, ctx.colCap );
	const columns = cols.slice();
	const map = []; // pasted column j -> colId | null (not imported)
	const added = [];
	const skipped = [];
	// duplicate names (Duplicate column makes them) match in order: each visible column is used once
	const usedCols = new Set();
	parsed.header.forEach( ( name ) => {
		const hit = visible.find(
			( c ) =>
				! usedCols.has( c.id ) &&
				foldAscii( collapse( c.name ) ) === foldAscii( name )
		);
		if ( hit ) {
			usedCols.add( hit.id );
			return map.push( hit.id );
		}
		if ( columns.length < ctx.colCap ) {
			const id = newId( 'c', taken, ctx.rng );
			taken.add( id );
			const vis = ( a.variants || [] ).slice( 0, ctx.variantCap );
			columns.splice(
				Math.min( columns.length, ctx.colCap ),
				0,
				emptyColumn( id, name, vis )
			);
			added.push( name );
			return map.push( id );
		}
		skipped.push( name );
		map.push( null );
	} );
	// duplicate labels (Duplicate row makes them) match in order: first pasted -> first row, and so on
	const byLabel = new Map();
	rowsIn.forEach( ( r ) => {
		if ( r.kind !== 'group' && r.label ) {
			const k = foldAscii( collapse( r.label ) );
			if ( ! byLabel.has( k ) ) {
				byLabel.set( k, [] );
			}
			byLabel.get( k ).push( r.id );
		}
	} );
	let updated = 0;
	let appended = 0;
	let cellsSet = 0;
	const rows =
		mode === 'replace'
			? []
			: rowsIn.map( ( r ) => ( {
					...r,
					cells: Array.isArray( r.cells ) ? r.cells.slice() : [],
			  } ) );
	parsed.rows.forEach( ( pr ) => {
		const queue =
			mode === 'replace' ? null : byLabel.get( foldAscii( pr.label ) );
		const existingId = queue && queue.length ? queue.shift() : null;
		let row = existingId ? rows.find( ( r ) => r.id === existingId ) : null;
		if ( ! row ) {
			const id = newId( 'r', taken, ctx.rng );
			taken.add( id );
			row = {
				id,
				kind: 'feature',
				label: pr.label,
				note: '',
				valueType: suggestType( pr.values, dec, tho ),
				unit: '',
				direction: 'none',
				cells: [],
			};
			rows.push( row );
			appended++;
		} else {
			updated++;
		}
		pr.values.forEach( ( raw, j ) => {
			const colId = map[ j ];
			if ( ! colId ) {
				return;
			}
			const cell = cellFrom( colId, raw, row.valueType, dec, tho );
			if ( cell === null ) {
				return;
			} // empty pasted value never erases a stored one
			const i = row.cells.findIndex( ( c ) => c && c.colId === colId );
			if ( i >= 0 ) {
				row.cells[ i ] = cell;
			} else {
				row.cells.push( cell );
			}
			cellsSet++;
		} );
	} );
	return {
		patch: { columns, rows },
		summary: {
			mode,
			updated,
			appended,
			cellsSet,
			addedColumns: added,
			skippedColumns: skipped,
		},
	};
}
