/**
 * Kinetic Comparison Table: the ONE comparison layer (JS port). M2 production candidate.
 *
 * PHP (ct-layer.php) is the source of truth for frontend output; this port drives the editor's
 * live previews. Both run the same JSON fixture suite (fixtures/comparison-table/m2/cases.json)
 * through harnesses/ct-runner, so they cannot drift. No edition logic lives here: callers pass
 * the column ids they render (FREE caps are applied by the caller).
 *
 * Parity rules (found in M2, each fixture-backed):
 * - Numbers are decimal STRINGS end to end. Keys, ranks and comparisons never go through floats.
 * - Text keys fold ASCII case only, and whitespace is an explicit set (JS \s and PCRE \s differ;
 *   mb_strtolower and toLowerCase differ for final sigma before PHP 8.3).
 * - Savings use exact integer arithmetic (BigInt here, 64-bit int in PHP) with the same digit cap.
 * - Reasons are codes, never English: both sides translate them.
 */

/* BigInt is an ES2020 built-in (every supported browser; Safari 14+). The lint environment predates it,
   so it is declared here rather than disabled. */
/* global BigInt */

const STATUS_ORDER = { no: 0, partial: 1, yes: 2 };
const DECIMAL_RE = /^-?\d+(\.\d+)?$/;
export const MAX_DECIMAL_LENGTH = 32;
/** Savings: scaled integer operands are capped at 15 digits so 100 * a * months fits a signed 64-bit int. */
export const SAVINGS_MAX_DIGITS = 15;
export const MAX_MONTHS = 36;

/* ------------------------------------------------------------------ text */

/**
 * Strip tags, map NBSP to space, collapse an explicit whitespace set, trim.
 * @param {string} s The input string.
 */
export function collapse( s ) {
	return String( s === null || s === undefined ? '' : s )
		.replace( /<[^>]*>/g, '' )
		.replace( /&nbsp;|&#160;|\u00A0/g, ' ' )
		.replace( /[ \t\n\r\f\v]+/g, ' ' )
		.trim();
}

/**
 * ASCII-only case fold (identical in PHP via strtr; Unicode case mapping differs between runtimes).
 * @param {string} s The input string.
 */
export function foldAscii( s ) {
	return s.replace( /[A-Z]/g, ( c ) =>
		String.fromCharCode( c.charCodeAt( 0 ) + 32 )
	);
}

export function textKey( s ) {
	return foldAscii( collapse( s ) );
}

/* --------------------------------------------------------------- numbers */

/**
 * A stored decimal: "-?digits(.digits)?", at most MAX_DECIMAL_LENGTH chars. Fraction digits are kept for display.
 * @param {*} s The value to test.
 */
export function isDecimal( s ) {
	return (
		typeof s === 'string' &&
		s.length <= MAX_DECIMAL_LENGTH &&
		DECIMAL_RE.test( s )
	);
}

/**
 * Parse author input into a stored decimal using the block's separators. Returns null when the
 * input is not a plain number (then it stays text). Leading zeros go, typed fraction digits stay.
 * @param {string} raw          What the author typed.
 * @param {string} decimalSep   Decimal separator, '.' or ','.
 * @param {string} thousandsSep Thousands separator: ',', '.', ' ' or ''.
 */
export function parseNumber( raw, decimalSep = '.', thousandsSep = ',' ) {
	let s = collapse( raw );
	if ( ! s ) {
		return null;
	}
	if ( thousandsSep === ' ' ) {
		s = s.split( '\u202f' ).join( ' ' );
	}
	const parts = s.split( decimalSep );
	if ( parts.length > 2 ) {
		return null;
	}
	let int = parts[ 0 ];
	const frac = parts.length === 2 ? parts[ 1 ] : undefined;
	if ( thousandsSep && int.indexOf( thousandsSep ) !== -1 ) {
		// a thousands separator is accepted only between groups of exactly three digits
		const groups = int.replace( /^-/, '' ).split( thousandsSep );
		if (
			! /^\d{1,3}$/.test( groups[ 0 ] ) ||
			groups.slice( 1 ).some( ( g ) => ! /^\d{3}$/.test( g ) )
		) {
			return null;
		}
		int = ( int[ 0 ] === '-' ? '-' : '' ) + groups.join( '' );
	}
	if (
		! /^-?\d+$/.test( int ) ||
		( frac !== undefined && ! /^\d+$/.test( frac ) )
	) {
		return null;
	}
	const neg = int[ 0 ] === '-';
	int = ( neg ? int.slice( 1 ) : int ).replace( /^0+(?=\d)/, '' );
	let out =
		( neg ? '-' : '' ) + int + ( frac !== undefined ? '.' + frac : '' );
	if ( /^-0(\.0+)?$/.test( out ) ) {
		out = out.slice( 1 );
	}
	return out.length <= MAX_DECIMAL_LENGTH ? out : null;
}

/**
 * Equality key of a stored decimal: no leading zeros, no trailing fraction zeros, no "-0".
 * @param {string} s A decimal string as typed.
 */
export function canonicalDecimal( s ) {
	if ( ! isDecimal( s ) ) {
		return null;
	}
	const neg = s[ 0 ] === '-';
	let [ int, frac = '' ] = ( neg ? s.slice( 1 ) : s ).split( '.' );
	int = int.replace( /^0+(?=\d)/, '' );
	frac = frac.replace( /0+$/, '' );
	const out = int + ( frac ? '.' + frac : '' );
	return neg && out !== '0' ? '-' + out : out;
}

/**
 * Exact comparison of two canonical decimals: -1, 0, 1.
 * @param {string} a A canonical decimal string.
 * @param {string} b A canonical decimal string.
 */
export function compareDecimal( a, b ) {
	const na = a[ 0 ] === '-';
	const nb = b[ 0 ] === '-';
	if ( na !== nb ) {
		return na ? -1 : 1;
	}
	const sign = na ? -1 : 1;
	const [ ai, af = '' ] = ( na ? a.slice( 1 ) : a ).split( '.' );
	const [ bi, bf = '' ] = ( nb ? b.slice( 1 ) : b ).split( '.' );
	if ( ai.length !== bi.length ) {
		return ( ai.length < bi.length ? -1 : 1 ) * sign;
	}
	if ( ai !== bi ) {
		return ( ai < bi ? -1 : 1 ) * sign;
	}
	const len = Math.max( af.length, bf.length );
	const fa = af.padEnd( len, '0' );
	const fb = bf.padEnd( len, '0' );
	if ( fa === fb ) {
		return 0;
	}
	return ( fa < fb ? -1 : 1 ) * sign;
}

/**
 * Display a stored decimal with the block's separators (exact string grouping, typed fraction kept).
 * @param {string} s            A decimal string.
 * @param {string} decimalSep   Decimal separator, '.' or ','.
 * @param {string} thousandsSep Thousands separator: ',', '.', ' ' or ''.
 */
export function formatNumber( s, decimalSep = '.', thousandsSep = ',' ) {
	if ( ! isDecimal( s ) ) {
		return String( s === null || s === undefined ? '' : s );
	}
	const neg = s[ 0 ] === '-';
	const [ int, frac ] = ( neg ? s.slice( 1 ) : s ).split( '.' );
	let grouped = int;
	if ( thousandsSep ) {
		grouped = '';
		for ( let i = 0; i < int.length; i++ ) {
			if ( i > 0 && ( int.length - i ) % 3 === 0 ) {
				grouped += thousandsSep;
			}
			grouped += int[ i ];
		}
	}
	return (
		( neg ? '-' : '' ) +
		grouped +
		( frac !== undefined ? decimalSep + frac : '' )
	);
}

/* ------------------------------------------------------------------ cells */

export function findCell( row, colId ) {
	const cells = Array.isArray( row && row.cells ) ? row.cells : [];
	for ( let i = 0; i < cells.length; i++ ) {
		if (
			cells[ i ] &&
			typeof cells[ i ] === 'object' &&
			cells[ i ].colId === colId
		) {
			return cells[ i ];
		}
	}
	return null;
}

/**
 * The single normalization step.
 * state: 'value' | 'unknown' | 'na'. key: equality key (null = unknown, never equal to anything).
 * rank: canonical decimal or 'inf' for ranked cells, else null. why: reason code or ''.
 * @param {Object}      row  A row (`{ id, kind, valueType, unit, direction, cells }`).
 * @param {Object|null} cell The row's cell for one column, or null when missing.
 */
export function normalizeCell( row, cell ) {
	const type = ( row && row.valueType ) || 'status';
	const dir = row && row.direction;
	const directed =
		type === 'number' && ( dir === 'higher' || dir === 'lower' );
	if ( ! cell || typeof cell !== 'object' || ! cell.kind ) {
		return {
			state: 'unknown',
			kind: 'unknown',
			key: null,
			rank: null,
			why: 'unspecified',
		};
	}
	const kind = cell.kind;
	if ( kind === 'na' ) {
		return { state: 'na', kind, key: 'na', rank: null, why: 'na' };
	}
	if ( kind === 'no' ) {
		return { state: 'value', kind, key: 'no', rank: null, why: '' };
	}
	if ( kind === 'yes' || kind === 'partial' ) {
		const note = textKey( cell.text );
		return {
			state: 'value',
			kind,
			key: kind + ( kind === 'partial' && note ? ':' + note : '' ),
			rank: null,
			why: type === 'number' ? 'out-of-type' : '',
		};
	}
	if ( kind === 'unlimited' ) {
		if ( type !== 'number' ) {
			return {
				state: 'value',
				kind,
				key: 'unlimited',
				rank: null,
				why: 'out-of-type',
			};
		}
		const ranked = dir === 'higher';
		let why = '';
		if ( ! ranked ) {
			why = directed ? 'unlimited-needs-higher' : 'no-direction';
		}
		return {
			state: 'value',
			kind,
			key: 'unlimited',
			rank: ranked ? 'inf' : null,
			why,
		};
	}
	if ( kind === 'number' ) {
		const c = canonicalDecimal( cell.num );
		if ( c === null ) {
			return {
				state: 'value',
				kind: 'text',
				key: 't:' + textKey( cell.num ),
				rank: null,
				why: 'not-a-number',
			};
		}
		if ( type !== 'number' ) {
			return {
				state: 'value',
				kind,
				key: 'n:' + c,
				rank: null,
				why: 'out-of-type',
			};
		}
		return {
			state: 'value',
			kind,
			key: 'n:' + c,
			rank: directed ? c : null,
			why: directed ? '' : 'no-direction',
		};
	}
	// text: also the escape hatch for other units, "Custom", ranges
	return {
		state: 'value',
		kind: 'text',
		key: 't:' + textKey( cell.text ),
		rank: null,
		why: type === 'number' ? 'text-in-number-row' : '',
	};
}

function cmpRank( a, b ) {
	if ( a === b ) {
		return 0;
	}
	if ( a === 'inf' ) {
		return 1;
	}
	if ( b === 'inf' ) {
		return -1;
	}
	return compareDecimal( a, b );
}

/**
 * Per-row annotation printed by render.php as data-k / data-r and read by the view script.
 * k: equality class index within the row (equal keys share it; unknown = null).
 * r: dense rank among ranked cells, 1 = best for the row's direction (null = not ranked).
 * @param {Object}   row    A row (`{ id, kind, valueType, unit, direction, cells }`).
 * @param {string[]} colIds The ids of the columns shown, in order.
 */
export function annotateRow( row, colIds ) {
	const n = colIds.map( ( id ) => normalizeCell( row, findCell( row, id ) ) );
	const classes = [];
	const k = n.map( ( c ) => {
		if ( c.key === null ) {
			return null;
		}
		let i = classes.indexOf( c.key );
		if ( i === -1 ) {
			classes.push( c.key );
			i = classes.length - 1;
		}
		return i;
	} );
	const distinct = [];
	n.forEach( ( c ) => {
		if (
			c.rank !== null &&
			! distinct.some( ( d ) => cmpRank( d, c.rank ) === 0 )
		) {
			distinct.push( c.rank );
		}
	} );
	const higher = row.direction === 'higher';
	distinct.sort( ( a, b ) => ( higher ? cmpRank( b, a ) : cmpRank( a, b ) ) );
	const r = n.map( ( c ) =>
		c.rank === null
			? null
			: distinct.findIndex( ( d ) => cmpRank( d, c.rank ) === 0 ) + 1
	);
	return { k, r };
}

export function annotate( data, colIds ) {
	return ( data.rows || [] )
		.filter( ( row ) => row && row.kind !== 'group' )
		.map( ( row ) => ( { id: row.id, ...annotateRow( row, colIds ) } ) );
}

/**
 * Show Differences Only: hide only when every compared column has a known value and all keys match.
 * @param {Object}   row    A row (`{ id, kind, valueType, unit, direction, cells }`).
 * @param {string[]} colIds The ids of the columns shown, in order.
 */
export function rowIsIdentical( row, colIds ) {
	if ( ! row || row.kind === 'group' || colIds.length < 2 ) {
		return false;
	}
	const { k } = annotateRow( row, colIds );
	return k.every( ( x ) => x === 0 );
}

/**
 * Leader Marks: ranked number rows only; a tie of every ranked value marks nothing.
 * @param {Object}   row    A row (`{ id, kind, valueType, unit, direction, cells }`).
 * @param {string[]} colIds The ids of the columns shown, in order.
 */
export function leaders( row, colIds ) {
	if (
		! row ||
		row.kind === 'group' ||
		row.valueType !== 'number' ||
		! ( row.direction === 'higher' || row.direction === 'lower' )
	) {
		return null;
	}
	const { r } = annotateRow( row, colIds );
	const ranked = colIds.filter( ( id, i ) => r[ i ] !== null );
	if ( ranked.length < 2 ) {
		return { leaders: [], tie: false, ranked, reason: 'fewer-than-two' };
	}
	const top = colIds.filter( ( id, i ) => r[ i ] === 1 );
	if ( top.length === ranked.length ) {
		return { leaders: [], tie: true, ranked, reason: 'all-equal' };
	}
	return { leaders: top, tie: top.length > 1, ranked, reason: '' };
}

/* ------------------------------------------------------------------ ladder */

/**
 * One row between two adjacent ordered tiers.
 * type: same | added | more | less | removed | changed | unclear | unspecified
 * Only same / added / more let a step claim "Everything in X, plus" (V1, V2).
 * @param {Object} row    A row (`{ id, kind, valueType, unit, direction, cells }`).
 * @param {string} fromId Id of the lower tier.
 * @param {string} toId   Id of the next tier up.
 */
export function step( row, fromId, toId ) {
	const a = normalizeCell( row, findCell( row, fromId ) );
	const b = normalizeCell( row, findCell( row, toId ) );
	if ( a.key === null || b.key === null ) {
		return {
			type: 'unspecified',
			both: a.key === null && b.key === null,
			why: 'unspecified',
		};
	}
	if ( a.key === b.key ) {
		return { type: 'same', why: '' };
	}
	if ( a.kind === 'na' || b.kind === 'na' ) {
		return { type: 'unclear', why: 'na' };
	}
	const aNo = a.kind === 'no';
	const bNo = b.kind === 'no';
	if ( aNo && ! bNo ) {
		return { type: 'added', why: '' };
	}
	if ( ! aNo && bNo ) {
		return { type: 'removed', why: '' };
	}
	if ( a.why === 'out-of-type' || b.why === 'out-of-type' ) {
		return { type: 'unclear', why: 'out-of-type' };
	}
	if (
		STATUS_ORDER[ a.kind ] !== undefined &&
		STATUS_ORDER[ b.kind ] !== undefined
	) {
		if ( a.kind === b.kind ) {
			return { type: 'changed', why: 'note-changed' };
		}
		return {
			type:
				STATUS_ORDER[ b.kind ] > STATUS_ORDER[ a.kind ]
					? 'more'
					: 'less',
			why: '',
		};
	}
	if ( a.rank !== null && b.rank !== null ) {
		const c = cmpRank( b.rank, a.rank );
		const up = row.direction === 'higher' ? c > 0 : c < 0;
		return { type: up ? 'more' : 'less', why: '' };
	}
	if ( ( row.valueType || 'status' ) === 'number' ) {
		if (
			a.why === 'text-in-number-row' ||
			b.why === 'text-in-number-row' ||
			a.why === 'not-a-number' ||
			b.why === 'not-a-number'
		) {
			return { type: 'unclear', why: 'text-in-number-row' };
		}
		if (
			a.why === 'unlimited-needs-higher' ||
			b.why === 'unlimited-needs-higher'
		) {
			return { type: 'unclear', why: 'unlimited-needs-higher' };
		}
		return { type: 'changed', why: 'no-direction' };
	}
	return { type: 'changed', why: '' };
}

const INHERITING = [ 'same', 'added', 'more' ];

/**
 * Upgrade Ladder over ordered tiers. The first tier lists what it includes; every later tier lists
 * its changes from the previous one. heading 'inherits' ("Everything in X, plus") only when every
 * change is added or more; otherwise 'changes' ("Changes from X") with a caveat:
 * 'partial' (something is less, removed, changed or cannot be compared) or 'unspecified'.
 * @param {Object}   data   Block data (attributes or a subset with the fields used).
 * @param {string[]} colIds The ids of the columns shown, in order.
 */
export function ladder( data, colIds ) {
	const features = ( data.rows || [] ).filter(
		( r ) => r && r.kind !== 'group'
	);
	return colIds.map( ( id, i ) => {
		if ( i === 0 ) {
			const base = features.filter( ( r ) => {
				const v = normalizeCell( r, findCell( r, id ) );
				return v.state === 'value' && v.kind !== 'no';
			} );
			return { colId: id, first: true, base: base.map( ( r ) => r.id ) };
		}
		const prev = colIds[ i - 1 ];
		const groups = {
			added: [],
			more: [],
			changed: [],
			less: [],
			removed: [],
			unspecified: [],
		};
		let blockers = 0;
		let unspecifiedOnly = true;
		features.forEach( ( r ) => {
			const s = step( r, prev, id );
			if ( s.type === 'same' ) {
				return;
			}
			const g = s.type === 'unclear' ? 'changed' : s.type;
			groups[ g ].push( r.id );
			if ( INHERITING.indexOf( s.type ) === -1 ) {
				blockers++;
				if ( s.type !== 'unspecified' ) {
					unspecifiedOnly = false;
				}
			}
		} );
		const inherits = blockers === 0;
		let caveat = null;
		if ( ! inherits ) {
			caveat = unspecifiedOnly ? 'unspecified' : 'partial';
		}
		return {
			colId: id,
			prevId: prev,
			groups,
			heading: inherits ? 'inherits' : 'changes',
			caveat,
		};
	} );
}

/* ----------------------------------------------------------------- savings */

export function priceFor( col, variantId ) {
	const prices = Array.isArray( col && col.prices ) ? col.prices : [];
	return (
		prices.find(
			( p ) => p && typeof p === 'object' && p.variantId === variantId
		) || null
	);
}

function scaled( a, b ) {
	const [ ai, af = '' ] = a.split( '.' );
	const [ bi, bf = '' ] = b.split( '.' );
	const len = Math.max( af.length, bf.length );
	const x = ( ai + af.padEnd( len, '0' ) ).replace( /^0+(?=\d)/, '' );
	const y = ( bi + bf.padEnd( len, '0' ) ).replace( /^0+(?=\d)/, '' );
	return [ x, y ];
}

/**
 * Savings Badge for one column and variant (V3, V8). Computed only between billing periods
 * (months 1..36) against the SHORTEST shorter period, from plain positive prices. A variant's
 * `basis` says what its amount means: 'total' = the price billed for the whole period,
 * 'month' = a displayed monthly equivalent. Exact integer math, rounded DOWN.
 * @param {Object} data      Block data (attributes or a subset with the fields used).
 * @param {Object} col       A column.
 * @param {string} variantId A variant id.
 */
export function savings( data, col, variantId ) {
	const variants = Array.isArray( data.variants ) ? data.variants : [];
	const months = ( v ) => {
		let m = v ? v.months : 0;
		if ( typeof m === 'string' ) {
			m = /^\d+$/.test( m ) ? parseInt( m, 10 ) : 0;
		} // same rule as PHP: digits only
		return typeof m === 'number' &&
			Number.isInteger( m ) &&
			m >= 1 &&
			m <= MAX_MONTHS
			? m
			: 0;
	};
	const v = variants.find( ( x ) => x && x.id === variantId );
	if ( ! v || ! months( v ) ) {
		return { pct: null, versusId: null, why: 'not-a-period' };
	}
	const shorter = variants
		.filter(
			( x ) =>
				x && x.id !== v.id && months( x ) && months( x ) < months( v )
		)
		.sort( ( x, y ) => months( x ) - months( y ) );
	if ( ! shorter.length ) {
		return { pct: null, versusId: null, why: 'no-shorter-period' };
	}
	const base = shorter[ 0 ];
	const p = canonicalDecimal( ( priceFor( col, v.id ) || {} ).amount );
	const q = canonicalDecimal( ( priceFor( col, base.id ) || {} ).amount );
	if (
		p === null ||
		q === null ||
		p[ 0 ] === '-' ||
		q[ 0 ] === '-' ||
		p === '0' ||
		q === '0'
	) {
		return { pct: null, versusId: base.id, why: 'not-a-price' };
	}
	const [ pn, qn ] = scaled( p, q );
	if ( pn.length > SAVINGS_MAX_DIGITS || qn.length > SAVINGS_MAX_DIGITS ) {
		return { pct: null, versusId: base.id, why: 'too-large' };
	}
	// per-month value = amount / d, d = months for 'total', 1 for 'month'
	const pd = BigInt( v.basis === 'month' ? 1 : months( v ) );
	const qd = BigInt( base.basis === 'month' ? 1 : months( base ) );
	const P = BigInt( pn );
	const Q = BigInt( qn );
	const num = 100n * ( pd * Q - P * qd );
	const den = pd * Q;
	if ( num <= 0n ) {
		return { pct: null, versusId: base.id, why: 'no-saving' };
	}
	const pct = Number( num / den ); // BigInt division truncates; num > 0 so this is floor
	if ( pct < 1 ) {
		return { pct: null, versusId: base.id, why: 'no-saving' };
	}
	return { pct, versusId: base.id, why: '' };
}

/* ------------------------------------------------------------- auto mobile */

export function autoMobile( data, colIds, pro ) {
	if ( colIds.length <= 2 ) {
		return { mode: 'table', why: 'two-columns' };
	}
	const features = ( data.rows || [] ).filter(
		( r ) => r && r.kind !== 'group'
	);
	const hasPrices = ( data.columns || [] ).some( ( c ) =>
		( c.prices || [] ).some( ( p ) => p && ( p.amount || p.text ) )
	);
	let longest = 0;
	features.forEach( ( r ) =>
		colIds.forEach( ( id ) => {
			const c = findCell( r, id );
			if ( c ) {
				longest = Math.max(
					longest,
					Array.from( collapse( c.text || c.num ) ).length
				);
			} // code points, as mb_strlen
		} )
	);
	const numberRows = features.filter(
		( r ) => r.valueType === 'number'
	).length;
	if ( hasPrices && data.tiersOrdered ) {
		return { mode: 'focus', why: 'priced-tiers' };
	}
	if ( pro && ! data.tiersOrdered ) {
		return { mode: 'compare', why: 'unordered-products' };
	}
	if (
		( features.length && numberRows * 5 >= features.length * 2 ) ||
		longest > 24
	) {
		return { mode: 'scroll', why: 'value-heavy' };
	}
	return { mode: 'stack', why: 'short-status' };
}
