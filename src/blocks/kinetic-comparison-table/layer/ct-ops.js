/**
 * Kinetic Comparison Table: pure structural operations (editor). M2 production candidate.
 *
 * Every operation takes the current attributes and an edition context { colCap, variantCap, rng }
 * and returns either { patch } (the attributes to set, as ONE setAttributes call = one undo step)
 * or { refused: '<code>' }. Rules (V7):
 * - Columns past colCap and variants past variantCap are HIDDEN in that edition. No operation
 *   reads, rewrites, reorders or drops a hidden column, its cells, a hidden variant or its prices.
 * - Only `columns`, `rows`, `variants` and `defaultVariant` are ever written. PRO-only attributes
 *   (duelDefault, leaderMarks, ...) are never written here; dangling ids are ignored at render.
 * - IDs are generated once and never re-keyed; cells are keyed by colId, prices by variantId.
 * - A group row keeps its cells, so converting it back to a feature restores the values.
 */

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function newId( prefix, taken, rng = Math.random ) {
	for (;;) {
		let s = '';
		for ( let i = 0; i < 6; i++ ) {
			s += ID_CHARS[ Math.floor( rng() * ID_CHARS.length ) ];
		}
		const id = prefix + '-' + s;
		if ( ! taken.has( id ) ) {
			return id;
		}
	}
}

const arr = ( x ) => ( Array.isArray( x ) ? x : [] );
const allIds = ( a ) =>
	new Set(
		[ ...arr( a.columns ), ...arr( a.rows ), ...arr( a.variants ) ].map(
			( x ) => x && x.id
		)
	);
const visibleCount = ( list, cap ) => Math.min( arr( list ).length, cap );

export const EMPTY_PRICE = {
	amount: '',
	text: '',
	suffix: '',
	note: '',
	ctaUrl: '',
	ctaText: '',
};

export function emptyColumn( id, name, visibleVariants ) {
	return {
		id,
		name,
		badge: '',
		description: '',
		recommended: false,
		mediaId: 0,
		mediaUrl: '',
		mediaAlt: '',
		ctaText: '',
		ctaUrl: '',
		ctaNewTab: false,
		ctaNofollow: false,
		ctaSponsored: false,
		prices: visibleVariants.map( ( v ) => ( {
			variantId: v.id,
			...EMPTY_PRICE,
		} ) ),
	};
}

export function emptyRow( id, kind = 'feature' ) {
	return {
		id,
		kind,
		label: '',
		note: '',
		valueType: 'status',
		unit: '',
		direction: 'none',
		cells: [],
	};
}

/* ------------------------------------------------------------------- rows (never capped) */

export function insertRow( a, index, kind, ctx ) {
	const rows = arr( a.rows ).slice();
	rows.splice(
		Math.max( 0, Math.min( index, rows.length ) ),
		0,
		emptyRow(
			newId( kind === 'group' ? 'g' : 'r', allIds( a ), ctx.rng ),
			kind
		)
	);
	return { patch: { rows } };
}

export function duplicateRow( a, rowId, ctx ) {
	const rows = arr( a.rows ).slice();
	const i = rows.findIndex( ( r ) => r.id === rowId );
	if ( i < 0 ) {
		return { refused: 'not-found' };
	}
	const copy = JSON.parse( JSON.stringify( rows[ i ] ) ); // every cell, hidden columns included
	copy.id = newId( copy.kind === 'group' ? 'g' : 'r', allIds( a ), ctx.rng );
	rows.splice( i + 1, 0, copy );
	return { patch: { rows } };
}

export function moveRow( a, rowId, delta ) {
	const rows = arr( a.rows ).slice();
	const i = rows.findIndex( ( r ) => r.id === rowId );
	const j = i + delta;
	if ( i < 0 || j < 0 || j >= rows.length ) {
		return { refused: 'out-of-range' };
	}
	const [ r ] = rows.splice( i, 1 );
	rows.splice( j, 0, r );
	return { patch: { rows } };
}

export function deleteRow( a, rowId ) {
	const rows = arr( a.rows );
	if ( ! rows.some( ( r ) => r.id === rowId ) ) {
		return { refused: 'not-found' };
	}
	return { patch: { rows: rows.filter( ( r ) => r.id !== rowId ) } };
}

/**
 * Feature <-> group. Cells are kept on the row either way (ignored while it is a group).
 * @param {Object} a     Current block attributes.
 * @param {string} rowId Row id.
 * @param {string} kind  'feature' or 'group'.
 */
export function setRowKind( a, rowId, kind ) {
	const rows = arr( a.rows ).map( ( r ) =>
		r.id === rowId ? { ...r, kind } : r
	);
	return { patch: { rows } };
}

export function updateRow( a, rowId, fields ) {
	const rows = arr( a.rows ).map( ( r ) =>
		r.id === rowId ? { ...r, ...fields, id: r.id, cells: r.cells } : r
	);
	return { patch: { rows } };
}

/**
 * Set one cell; every other cell of the row (hidden columns included) stays as stored.
 * @param {Object} a      Current block attributes.
 * @param {string} rowId  Row id.
 * @param {string} colId  Column id.
 * @param {Object} fields Fields to set.
 */
export function updateCell( a, rowId, colId, fields ) {
	const rows = arr( a.rows ).map( ( r ) => {
		if ( r.id !== rowId ) {
			return r;
		}
		const cells = arr( r.cells ).slice();
		const i = cells.findIndex( ( c ) => c && c.colId === colId );
		const next = {
			colId,
			kind: 'yes',
			num: '',
			text: '',
			...( i >= 0 ? cells[ i ] : {} ),
			...fields,
		};
		next.colId = colId; // pinned after the spreads; the key keeps its first position
		if ( i >= 0 ) {
			cells[ i ] = next;
		} else {
			cells.push( next );
		}
		return { ...r, cells };
	} );
	return { patch: { rows } };
}

/* ------------------------------------------------------------------- columns (capped) */

export function insertColumn( a, index, name, ctx ) {
	const cols = arr( a.columns );
	if ( cols.length >= ctx.colCap ) {
		return { refused: 'column-cap' };
	}
	const vis = arr( a.variants ).slice( 0, ctx.variantCap );
	const next = cols.slice();
	next.splice(
		Math.max( 0, Math.min( index, cols.length ) ),
		0,
		emptyColumn( newId( 'c', allIds( a ), ctx.rng ), name, vis )
	);
	return { patch: { columns: next } };
}

export function duplicateColumn( a, colId, ctx ) {
	const cols = arr( a.columns );
	const i = cols.slice( 0, ctx.colCap ).findIndex( ( c ) => c.id === colId );
	if ( i < 0 ) {
		return { refused: 'not-visible' };
	}
	if ( cols.length >= ctx.colCap ) {
		return { refused: 'column-cap' };
	}
	const id = newId( 'c', allIds( a ), ctx.rng );
	const copy = { ...JSON.parse( JSON.stringify( cols[ i ] ) ), id };
	const next = cols.slice();
	next.splice( i + 1, 0, copy );
	const rows = arr( a.rows ).map( ( r ) => {
		const c = arr( r.cells ).find( ( x ) => x && x.colId === colId );
		return c ? { ...r, cells: [ ...r.cells, { ...c, colId: id } ] } : r;
	} );
	return { patch: { columns: next, rows } };
}

/**
 * Move within the visible range only: a hidden column keeps its place.
 * @param {Object} a     Current block attributes.
 * @param {string} colId Column id.
 * @param {number} delta -1 to move up / left, 1 to move down / right.
 * @param {Object} ctx   Edition context `{ colCap, variantCap, rng }`.
 */
export function moveColumn( a, colId, delta, ctx ) {
	const cols = arr( a.columns ).slice();
	const vis = visibleCount( cols, ctx.colCap );
	const i = cols.findIndex( ( c ) => c.id === colId );
	const j = i + delta;
	if ( i < 0 || i >= vis || j < 0 || j >= vis ) {
		return { refused: 'out-of-range' };
	}
	const [ c ] = cols.splice( i, 1 );
	cols.splice( j, 0, c );
	return { patch: { columns: cols } };
}

/**
 * Delete a visible column and its own cells. Hidden columns move up by position (FREE shows the first colCap).
 * @param {Object} a     Current block attributes.
 * @param {string} colId Column id.
 * @param {Object} ctx   Edition context `{ colCap, variantCap, rng }`.
 */
export function deleteColumn( a, colId, ctx ) {
	const cols = arr( a.columns );
	if ( ! cols.slice( 0, ctx.colCap ).some( ( c ) => c.id === colId ) ) {
		return { refused: 'not-visible' };
	}
	return {
		patch: {
			columns: cols.filter( ( c ) => c.id !== colId ),
			rows: arr( a.rows ).map( ( r ) =>
				arr( r.cells ).some( ( c ) => c && c.colId === colId )
					? {
							...r,
							cells: r.cells.filter(
								( c ) => ! c || c.colId !== colId
							),
					  }
					: r
			),
		},
	};
}

export function updateColumn( a, colId, fields ) {
	return {
		patch: {
			columns: arr( a.columns ).map( ( c ) =>
				c.id === colId
					? { ...c, ...fields, id: c.id, prices: c.prices }
					: c
			),
		},
	};
}

/**
 * Set one price; the column's other prices (hidden variants included) stay as stored.
 * @param {Object} a         Current block attributes.
 * @param {string} colId     Column id.
 * @param {string} variantId A variant id.
 * @param {Object} fields    Fields to set.
 */
export function updatePrice( a, colId, variantId, fields ) {
	return {
		patch: {
			columns: arr( a.columns ).map( ( c ) => {
				if ( c.id !== colId ) {
					return c;
				}
				const prices = arr( c.prices ).slice();
				const i = prices.findIndex(
					( p ) => p && p.variantId === variantId
				);
				const next = {
					variantId,
					...EMPTY_PRICE,
					...( i >= 0 ? prices[ i ] : {} ),
					...fields,
				};
				next.variantId = variantId; // pinned after the spreads; the key keeps its first position
				if ( i >= 0 ) {
					prices[ i ] = next;
				} else {
					prices.push( next );
				}
				return { ...c, prices };
			} ),
		},
	};
}

/* ------------------------------------------------------------------ variants (capped) */

export function insertVariant( a, label, ctx ) {
	const vs = arr( a.variants );
	if ( vs.length >= ctx.variantCap ) {
		return { refused: 'variant-cap' };
	}
	return {
		patch: {
			variants: [
				...vs,
				{
					id: newId( 'v', allIds( a ), ctx.rng ),
					label,
					months: 0,
					basis: 'total',
					suffix: '',
				},
			],
		},
	};
}

/**
 * Delete a visible variant and its prices in EVERY column (hidden columns too: the variant is gone).
 * @param {Object} a         Current block attributes.
 * @param {string} variantId A variant id.
 * @param {Object} ctx       Edition context `{ colCap, variantCap, rng }`.
 */
export function deleteVariant( a, variantId, ctx ) {
	const vs = arr( a.variants );
	if ( ! vs.slice( 0, ctx.variantCap ).some( ( v ) => v.id === variantId ) ) {
		return { refused: 'not-visible' };
	}
	if ( vs.length <= 1 ) {
		return { refused: 'last-variant' };
	}
	const variants = vs.filter( ( v ) => v.id !== variantId );
	const patch = {
		variants,
		columns: arr( a.columns ).map( ( c ) =>
			arr( c.prices ).some( ( p ) => p && p.variantId === variantId )
				? {
						...c,
						prices: c.prices.filter(
							( p ) => ! p || p.variantId !== variantId
						),
				  }
				: c
		),
	};
	if ( a.defaultVariant === variantId ) {
		patch.defaultVariant = variants[ 0 ].id;
	}
	return { patch };
}

export function moveVariant( a, variantId, delta, ctx ) {
	const vs = arr( a.variants ).slice();
	const vis = visibleCount( vs, ctx.variantCap );
	const i = vs.findIndex( ( v ) => v.id === variantId );
	const j = i + delta;
	if ( i < 0 || i >= vis || j < 0 || j >= vis ) {
		return { refused: 'out-of-range' };
	}
	const [ v ] = vs.splice( i, 1 );
	vs.splice( j, 0, v );
	return { patch: { variants: vs } };
}

export function updateVariant( a, variantId, fields ) {
	return {
		patch: {
			variants: arr( a.variants ).map( ( v ) =>
				v.id === variantId ? { ...v, ...fields, id: v.id } : v
			),
		},
	};
}

/* ------------------------------------------------------------------ starters */

/**
 * Starters act once, from the setup placeholder: refused on a block that has content.
 * @param {Object} a       Current block attributes.
 * @param {Object} starter Starter definition `{ variants, columns, rows, settings }`.
 * @param {Object} ctx     Edition context `{ colCap, variantCap, rng }`.
 */
export function applyStarter( a, starter, ctx ) {
	if ( arr( a.columns ).length || arr( a.rows ).length ) {
		return { refused: 'not-empty' };
	}
	const taken = new Set();
	const map = {};
	const id = ( prefix, old ) => {
		if ( ! map[ old ] ) {
			map[ old ] = newId( prefix, taken, ctx.rng );
			taken.add( map[ old ] );
		}
		return map[ old ];
	};
	const variants = starter.variants
		.slice( 0, ctx.variantCap )
		.map( ( v ) => ( { ...v, id: id( 'v', v.id ) } ) );
	const columns = starter.columns.slice( 0, ctx.colCap ).map( ( c ) => ( {
		...c,
		id: id( 'c', c.id ),
		prices: arr( c.prices )
			.filter( ( p ) => map[ p.variantId ] )
			.map( ( p ) => ( { ...p, variantId: map[ p.variantId ] } ) ),
	} ) );
	const rows = starter.rows.map( ( r ) => ( {
		...r,
		id: id( r.kind === 'group' ? 'g' : 'r', r.id ),
		cells: arr( r.cells )
			.filter( ( c ) => map[ c.colId ] )
			.map( ( c ) => ( { ...c, colId: map[ c.colId ] } ) ),
	} ) );
	return {
		patch: {
			...starter.settings,
			variants,
			defaultVariant: variants[ 0 ] ? variants[ 0 ].id : '',
			columns,
			rows,
		},
	};
}
