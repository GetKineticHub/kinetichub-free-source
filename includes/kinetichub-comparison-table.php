<?php
/**
 * Kinetic Comparison Table: the ONE comparison layer (PHP, source of truth). M2 production candidate.
 *
 * Mirror of ct-layer.js; both run fixtures/comparison-table/m2/cases.json through
 * harnesses/ct-runner. No WordPress calls and no edition logic: render.php applies FREE caps
 * and passes the column ids it renders. Every function is function_exists-guarded.
 *
 * Parity rules: decimal strings end to end; ASCII-only case folding; explicit whitespace set;
 * exact integer savings with the same digit cap; reason codes, never English.
 *
 * @package KineticHub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! defined( 'KINETICHUB_CT_MAX_DECIMAL_LENGTH' ) ) {
	define( 'KINETICHUB_CT_MAX_DECIMAL_LENGTH', 32 );
	define( 'KINETICHUB_CT_SAVINGS_MAX_DIGITS', 15 );
	define( 'KINETICHUB_CT_MAX_MONTHS', 36 );
}

if ( ! function_exists( 'kinetichub_ct_collapse' ) ) {
	/**
	 * Strip tags, NBSP to space, collapse an explicit whitespace set, trim.
	 *
	 * @param mixed $s Text.
	 * @return string
	 */
	function kinetichub_ct_collapse( $s ) {
		$s = null === $s ? '' : (string) $s;
		$s = preg_replace( '/<[^>]*>/', '', $s );
		$s = str_replace( array( '&nbsp;', '&#160;', "\xC2\xA0" ), ' ', $s );
		$s = preg_replace( '/[ \t\n\r\f\v]+/', ' ', $s );
		return trim( $s, " \t\n\r\f\v" );
	}

	/**
	 * Equality key of a text value: collapsed, ASCII-only case folding.
	 *
	 * @param mixed $s Text.
	 * @return string
	 */
	function kinetichub_ct_text_key( $s ) {
		return strtr( kinetichub_ct_collapse( $s ), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz' );
	}

	/**
	 * Whether a value is a stored decimal string (digits, optional sign and fraction).
	 *
	 * @param mixed $s Value.
	 * @return bool
	 */
	function kinetichub_ct_is_decimal( $s ) {
		return is_string( $s ) && strlen( $s ) <= KINETICHUB_CT_MAX_DECIMAL_LENGTH && 1 === preg_match( '/^-?\d+(\.\d+)?$/D', $s );
	}

	/**
	 * Parse author input into a stored decimal (null = not a plain number; it stays text).
	 *
	 * @param mixed  $raw           Author input.
	 * @param string $decimal_sep   Decimal separator.
	 * @param string $thousands_sep Thousands separator (groups of exactly 3 digits).
	 * @return string|null
	 */
	function kinetichub_ct_parse_number( $raw, $decimal_sep = '.', $thousands_sep = ',' ) {
		$s = kinetichub_ct_collapse( $raw );
		if ( '' === $s ) {
			return null;
		}
		if ( ' ' === $thousands_sep ) {
			$s = str_replace( "\xE2\x80\xAF", ' ', $s );
		}
		$parts = explode( $decimal_sep, $s );
		if ( count( $parts ) > 2 ) {
			return null;
		}
		$int  = $parts[0];
		$frac = 2 === count( $parts ) ? $parts[1] : null;
		if ( '' !== (string) $thousands_sep && false !== strpos( $int, $thousands_sep ) ) {
			$groups = explode( $thousands_sep, ltrim( $int, '-' ) === $int ? $int : substr( $int, 1 ) );
			if ( 1 !== preg_match( '/^\d{1,3}$/D', $groups[0] ) ) {
				return null;
			}
			foreach ( array_slice( $groups, 1 ) as $g ) {
				if ( 1 !== preg_match( '/^\d{3}$/D', $g ) ) {
					return null;
				}
			}
			$int = ( '-' === $int[0] ? '-' : '' ) . implode( '', $groups );
		}
		if ( 1 !== preg_match( '/^-?\d+$/D', $int ) || ( null !== $frac && 1 !== preg_match( '/^\d+$/D', $frac ) ) ) {
			return null;
		}
		$neg = '-' === $int[0];
		$int = preg_replace( '/^0+(?=\d)/', '', $neg ? substr( $int, 1 ) : $int );
		$out = ( $neg ? '-' : '' ) . $int . ( null !== $frac ? '.' . $frac : '' );
		if ( 1 === preg_match( '/^-0(\.0+)?$/D', $out ) ) {
			$out = substr( $out, 1 );
		}
		return strlen( $out ) <= KINETICHUB_CT_MAX_DECIMAL_LENGTH ? $out : null;
	}

	/**
	 * Canonical form of a stored decimal (no leading or trailing zeros, no negative zero).
	 *
	 * @param string $s Stored decimal.
	 * @return string
	 */
	function kinetichub_ct_canonical_decimal( $s ) {
		if ( ! kinetichub_ct_is_decimal( $s ) ) {
			return null;
		}
		$neg   = '-' === $s[0];
		$parts = explode( '.', $neg ? substr( $s, 1 ) : $s );
		$int   = preg_replace( '/^0+(?=\d)/', '', $parts[0] );
		$frac  = isset( $parts[1] ) ? rtrim( $parts[1], '0' ) : '';
		$out   = $int . ( '' !== $frac ? '.' . $frac : '' );
		return ( $neg && '0' !== $out ) ? '-' . $out : $out;
	}

	/**
	 * Compare two stored decimals exactly, as strings.
	 *
	 * @param string $a First decimal.
	 * @param string $b Second decimal.
	 * @return int -1, 0 or 1
	 */
	function kinetichub_ct_compare_decimal( $a, $b ) {
		$na = '-' === $a[0];
		$nb = '-' === $b[0];
		if ( $na !== $nb ) {
			return $na ? -1 : 1;
		}
		$sign = $na ? -1 : 1;
		$pa   = explode( '.', $na ? substr( $a, 1 ) : $a );
		$pb   = explode( '.', $nb ? substr( $b, 1 ) : $b );
		if ( strlen( $pa[0] ) !== strlen( $pb[0] ) ) {
			return ( strlen( $pa[0] ) < strlen( $pb[0] ) ? -1 : 1 ) * $sign;
		}
		if ( $pa[0] !== $pb[0] ) {
			return ( strcmp( $pa[0], $pb[0] ) < 0 ? -1 : 1 ) * $sign;
		}
		$fa  = isset( $pa[1] ) ? $pa[1] : '';
		$fb  = isset( $pb[1] ) ? $pb[1] : '';
		$len = max( strlen( $fa ), strlen( $fb ) );
		$fa  = str_pad( $fa, $len, '0' );
		$fb  = str_pad( $fb, $len, '0' );
		if ( $fa === $fb ) {
			return 0;
		}
		return ( strcmp( $fa, $fb ) < 0 ? -1 : 1 ) * $sign;
	}

	/**
	 * Format a stored decimal for display with the block's separators.
	 *
	 * @param string $s             Stored decimal.
	 * @param string $decimal_sep   Decimal separator.
	 * @param string $thousands_sep Thousands separator.
	 * @return string
	 */
	function kinetichub_ct_format_number( $s, $decimal_sep = '.', $thousands_sep = ',' ) {
		if ( ! kinetichub_ct_is_decimal( $s ) ) {
			return null === $s ? '' : (string) $s;
		}
		$neg     = '-' === $s[0];
		$parts   = explode( '.', $neg ? substr( $s, 1 ) : $s );
		$int     = $parts[0];
		$grouped = $int;
		if ( '' !== (string) $thousands_sep ) {
			$grouped = '';
			$len     = strlen( $int );
			for ( $i = 0; $i < $len; $i++ ) {
				if ( $i > 0 && 0 === ( $len - $i ) % 3 ) {
					$grouped .= $thousands_sep;
				}
				$grouped .= $int[ $i ];
			}
		}
		return ( $neg ? '-' : '' ) . $grouped . ( isset( $parts[1] ) ? $decimal_sep . $parts[1] : '' );
	}

	/**
	 * The cell of a row for a column id.
	 *
	 * @param array  $row    Row.
	 * @param string $col_id Column id.
	 * @return array|null
	 */
	function kinetichub_ct_find_cell( $row, $col_id ) {
		$cells = ( is_array( $row ) && isset( $row['cells'] ) && is_array( $row['cells'] ) ) ? $row['cells'] : array();
		foreach ( $cells as $c ) {
			if ( is_array( $c ) && isset( $c['colId'] ) && $c['colId'] === $col_id ) {
				return $c;
			}
		}
		return null;
	}

	/**
	 * Build a normalized cell result.
	 *
	 * @param string      $state value, na or unknown.
	 * @param string      $kind  Normalized kind.
	 * @param string|null $key   Equality key.
	 * @param string|null $rank  Rank value.
	 * @param string      $why   Reason code.
	 * @return array
	 */
	function kinetichub_ct_cell_result( $state, $kind, $key, $rank, $why ) {
		return array(
			'state' => $state,
			'kind'  => $kind,
			'key'   => $key,
			'rank'  => $rank,
			'why'   => $why,
		);
	}

	/**
	 * The single normalization step (see ct-layer.js normalizeCell).
	 *
	 * @param array      $row  Row.
	 * @param array|null $cell Cell.
	 * @return array
	 */
	function kinetichub_ct_normalize_cell( $row, $cell ) {
		$type     = ( is_array( $row ) && ! empty( $row['valueType'] ) ) ? $row['valueType'] : 'status';
		$dir      = ( is_array( $row ) && isset( $row['direction'] ) ) ? $row['direction'] : '';
		$directed = 'number' === $type && ( 'higher' === $dir || 'lower' === $dir );
		if ( ! is_array( $cell ) || empty( $cell['kind'] ) ) {
			return kinetichub_ct_cell_result( 'unknown', 'unknown', null, null, 'unspecified' );
		}
		$kind = $cell['kind'];
		$text = isset( $cell['text'] ) ? $cell['text'] : '';
		if ( 'na' === $kind ) {
			return kinetichub_ct_cell_result( 'na', 'na', 'na', null, 'na' );
		}
		if ( 'no' === $kind ) {
			return kinetichub_ct_cell_result( 'value', 'no', 'no', null, '' );
		}
		if ( 'yes' === $kind || 'partial' === $kind ) {
			$note = kinetichub_ct_text_key( $text );
			return kinetichub_ct_cell_result( 'value', $kind, $kind . ( ( 'partial' === $kind && '' !== $note ) ? ':' . $note : '' ), null, 'number' === $type ? 'out-of-type' : '' );
		}
		if ( 'unlimited' === $kind ) {
			if ( 'number' !== $type ) {
				return kinetichub_ct_cell_result( 'value', 'unlimited', 'unlimited', null, 'out-of-type' );
			}
			$ranked = 'higher' === $dir;
			return kinetichub_ct_cell_result( 'value', 'unlimited', 'unlimited', $ranked ? 'inf' : null, $ranked ? '' : ( $directed ? 'unlimited-needs-higher' : 'no-direction' ) );
		}
		if ( 'number' === $kind ) {
			$num = isset( $cell['num'] ) ? $cell['num'] : null;
			$c   = kinetichub_ct_canonical_decimal( $num );
			if ( null === $c ) {
				return kinetichub_ct_cell_result( 'value', 'text', 't:' . kinetichub_ct_text_key( $num ), null, 'not-a-number' );
			}
			if ( 'number' !== $type ) {
				return kinetichub_ct_cell_result( 'value', 'number', 'n:' . $c, null, 'out-of-type' );
			}
			return kinetichub_ct_cell_result( 'value', 'number', 'n:' . $c, $directed ? $c : null, $directed ? '' : 'no-direction' );
		}
		return kinetichub_ct_cell_result( 'value', 'text', 't:' . kinetichub_ct_text_key( $text ), null, 'number' === $type ? 'text-in-number-row' : '' );
	}

	/**
	 * Compare two rank values for a row direction.
	 *
	 * @param array $a First rank.
	 * @param array $b Second rank.
	 * @return int
	 */
	function kinetichub_ct_cmp_rank( $a, $b ) {
		if ( $a === $b ) {
			return 0;
		}
		if ( 'inf' === $a ) {
			return 1;
		}
		if ( 'inf' === $b ) {
			return -1;
		}
		return kinetichub_ct_compare_decimal( $a, $b );
	}

	/**
	 * Per-row data-k (equality class) and data-r (dense rank, 1 = best).
	 *
	 * @param array    $row     Row.
	 * @param string[] $col_ids Shown column ids.
	 * @return array
	 */
	function kinetichub_ct_annotate_row( $row, $col_ids ) {
		$n = array();
		foreach ( $col_ids as $id ) {
			$n[] = kinetichub_ct_normalize_cell( $row, kinetichub_ct_find_cell( $row, $id ) );
		}
		$classes = array();
		$k       = array();
		foreach ( $n as $c ) {
			if ( null === $c['key'] ) {
				$k[] = null;
				continue;
			}
			$i = array_search( $c['key'], $classes, true );
			if ( false === $i ) {
				$classes[] = $c['key'];
				$i         = count( $classes ) - 1;
			}
			$k[] = $i;
		}
		$distinct = array();
		foreach ( $n as $c ) {
			if ( null === $c['rank'] ) {
				continue;
			}
			$seen = false;
			foreach ( $distinct as $d ) {
				if ( 0 === kinetichub_ct_cmp_rank( $d, $c['rank'] ) ) {
					$seen = true;
					break;
				}
			}
			if ( ! $seen ) {
				$distinct[] = $c['rank'];
			}
		}
		$higher = isset( $row['direction'] ) && 'higher' === $row['direction'];
		usort(
			$distinct,
			function ( $a, $b ) use ( $higher ) {
				return $higher ? kinetichub_ct_cmp_rank( $b, $a ) : kinetichub_ct_cmp_rank( $a, $b );
			}
		);
		$r = array();
		foreach ( $n as $c ) {
			if ( null === $c['rank'] ) {
				$r[] = null;
				continue;
			}
			foreach ( $distinct as $i => $d ) {
				if ( 0 === kinetichub_ct_cmp_rank( $d, $c['rank'] ) ) {
					$r[] = $i + 1;
					break;
				}
			}
		}
		return array(
			'k' => $k,
			'r' => $r,
		);
	}

	/**
	 * The feature rows of a dataset (group headings excluded).
	 *
	 * @param array $data Dataset with rows.
	 * @return array
	 */
	function kinetichub_ct_feature_rows( $data ) {
		$rows = ( isset( $data['rows'] ) && is_array( $data['rows'] ) ) ? $data['rows'] : array();
		return array_values(
			array_filter(
				$rows,
				function ( $r ) {
					return is_array( $r ) && ( ! isset( $r['kind'] ) || 'group' !== $r['kind'] );
				}
			)
		);
	}

	/**
	 * Annotate every feature row for the shown columns.
	 *
	 * @param array    $data    Dataset with rows.
	 * @param string[] $col_ids Shown column ids.
	 * @return array
	 */
	function kinetichub_ct_annotate( $data, $col_ids ) {
		$out = array();
		foreach ( kinetichub_ct_feature_rows( $data ) as $row ) {
			$a     = kinetichub_ct_annotate_row( $row, $col_ids );
			$out[] = array(
				'id' => isset( $row['id'] ) ? $row['id'] : '',
				'k'  => $a['k'],
				'r'  => $a['r'],
			);
		}
		return $out;
	}

	/**
	 * Whether every shown value of a row is known and equal (unknown is never equal).
	 *
	 * @param array    $row     Row.
	 * @param string[] $col_ids Shown column ids.
	 * @return bool
	 */
	function kinetichub_ct_row_is_identical( $row, $col_ids ) {
		if ( ! is_array( $row ) || ( isset( $row['kind'] ) && 'group' === $row['kind'] ) || count( $col_ids ) < 2 ) {
			return false;
		}
		$a = kinetichub_ct_annotate_row( $row, $col_ids );
		foreach ( $a['k'] as $x ) {
			if ( 0 !== $x ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Computed Leader Marks of a ranked row (ties are all leaders; an all-tie marks nothing).
	 *
	 * @param array    $row     Row.
	 * @param string[] $col_ids Shown column ids.
	 * @return array|null
	 */
	function kinetichub_ct_leaders( $row, $col_ids ) {
		$dir = isset( $row['direction'] ) ? $row['direction'] : '';
		if ( ! is_array( $row ) || ( isset( $row['kind'] ) && 'group' === $row['kind'] ) || ! isset( $row['valueType'] ) || 'number' !== $row['valueType'] || ! ( 'higher' === $dir || 'lower' === $dir ) ) {
			return null;
		}
		$a      = kinetichub_ct_annotate_row( $row, $col_ids );
		$ranked = array();
		$top    = array();
		foreach ( $col_ids as $i => $id ) {
			if ( null !== $a['r'][ $i ] ) {
				$ranked[] = $id;
				if ( 1 === $a['r'][ $i ] ) {
					$top[] = $id;
				}
			}
		}
		if ( count( $ranked ) < 2 ) {
			return array( 'leaders' => array(), 'tie' => false, 'ranked' => $ranked, 'reason' => 'fewer-than-two' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( count( $top ) === count( $ranked ) ) {
			return array( 'leaders' => array(), 'tie' => true, 'ranked' => $ranked, 'reason' => 'all-equal' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		return array( 'leaders' => $top, 'tie' => count( $top ) > 1, 'ranked' => $ranked, 'reason' => '' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
	}

	/**
	 * Classify the change of a row between two adjacent tiers.
	 *
	 * @param array  $row     Row.
	 * @param string $from_id Lower tier column id.
	 * @param string $to_id   Higher tier column id.
	 * @return array
	 */
	function kinetichub_ct_step( $row, $from_id, $to_id ) {
		$a      = kinetichub_ct_normalize_cell( $row, kinetichub_ct_find_cell( $row, $from_id ) );
		$b      = kinetichub_ct_normalize_cell( $row, kinetichub_ct_find_cell( $row, $to_id ) );
		$status = array(
			'no'      => 0,
			'partial' => 1,
			'yes'     => 2,
		);
		if ( null === $a['key'] || null === $b['key'] ) {
			return array( 'type' => 'unspecified', 'both' => null === $a['key'] && null === $b['key'], 'why' => 'unspecified' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( $a['key'] === $b['key'] ) {
			return array( 'type' => 'same', 'why' => '' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( 'na' === $a['kind'] || 'na' === $b['kind'] ) {
			return array( 'type' => 'unclear', 'why' => 'na' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		$a_no = 'no' === $a['kind'];
		$b_no = 'no' === $b['kind'];
		if ( $a_no && ! $b_no ) {
			return array( 'type' => 'added', 'why' => '' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( ! $a_no && $b_no ) {
			return array( 'type' => 'removed', 'why' => '' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( 'out-of-type' === $a['why'] || 'out-of-type' === $b['why'] ) {
			return array( 'type' => 'unclear', 'why' => 'out-of-type' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( isset( $status[ $a['kind'] ], $status[ $b['kind'] ] ) ) {
			if ( $a['kind'] === $b['kind'] ) {
				return array( 'type' => 'changed', 'why' => 'note-changed' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
			}
			return array( 'type' => $status[ $b['kind'] ] > $status[ $a['kind'] ] ? 'more' : 'less', 'why' => '' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( null !== $a['rank'] && null !== $b['rank'] ) {
			$c  = kinetichub_ct_cmp_rank( $b['rank'], $a['rank'] );
			$up = ( isset( $row['direction'] ) && 'higher' === $row['direction'] ) ? $c > 0 : $c < 0;
			return array( 'type' => $up ? 'more' : 'less', 'why' => '' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		$type = ! empty( $row['valueType'] ) ? $row['valueType'] : 'status';
		if ( 'number' === $type ) {
			$text = array( 'text-in-number-row', 'not-a-number' );
			if ( in_array( $a['why'], $text, true ) || in_array( $b['why'], $text, true ) ) {
				return array( 'type' => 'unclear', 'why' => 'text-in-number-row' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
			}
			if ( 'unlimited-needs-higher' === $a['why'] || 'unlimited-needs-higher' === $b['why'] ) {
				return array( 'type' => 'unclear', 'why' => 'unlimited-needs-higher' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
			}
			return array( 'type' => 'changed', 'why' => 'no-direction' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		return array( 'type' => 'changed', 'why' => '' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
	}

	/**
	 * Upgrade Ladder steps (honest headings: inheritance only when every change is safe).
	 *
	 * @param array    $data    Dataset with rows.
	 * @param string[] $col_ids Shown column ids, in tier order.
	 * @return array
	 */
	function kinetichub_ct_ladder( $data, $col_ids ) {
		$col_ids  = array_values( $col_ids );
		$features = kinetichub_ct_feature_rows( $data );
		$out      = array();
		foreach ( array_values( $col_ids ) as $i => $id ) {
			if ( 0 === $i ) {
				$base = array();
				foreach ( $features as $r ) {
					$v = kinetichub_ct_normalize_cell( $r, kinetichub_ct_find_cell( $r, $id ) );
					if ( 'value' === $v['state'] && 'no' !== $v['kind'] ) {
						$base[] = $r['id'];
					}
				}
				$out[] = array( 'colId' => $id, 'first' => true, 'base' => $base ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
				continue;
			}
			$prev             = $col_ids[ $i - 1 ];
			$groups           = array(
				'added'       => array(),
				'more'        => array(),
				'changed'     => array(),
				'less'        => array(),
				'removed'     => array(),
				'unspecified' => array(),
			);
			$blockers         = 0;
			$unspecified_only = true;
			foreach ( $features as $r ) {
				$s = kinetichub_ct_step( $r, $prev, $id );
				if ( 'same' === $s['type'] ) {
					continue;
				}
				$g              = 'unclear' === $s['type'] ? 'changed' : $s['type'];
				$groups[ $g ][] = $r['id'];
				if ( ! in_array( $s['type'], array( 'same', 'added', 'more' ), true ) ) {
					++$blockers;
					if ( 'unspecified' !== $s['type'] ) {
						$unspecified_only = false;
					}
				}
			}
			$inherits = 0 === $blockers;
			$out[]    = array(
				'colId'   => $id,
				'prevId'  => $prev,
				'groups'  => $groups,
				'heading' => $inherits ? 'inherits' : 'changes',
				'caveat'  => $inherits ? null : ( $unspecified_only ? 'unspecified' : 'partial' ),
			);
		}
		return $out;
	}

	/**
	 * The price entry of a column for a variant id.
	 *
	 * @param array  $col        Column.
	 * @param string $variant_id Variant id.
	 * @return array|null
	 */
	function kinetichub_ct_price_for( $col, $variant_id ) {
		$prices = ( is_array( $col ) && isset( $col['prices'] ) && is_array( $col['prices'] ) ) ? $col['prices'] : array();
		foreach ( $prices as $p ) {
			if ( is_array( $p ) && isset( $p['variantId'] ) && $p['variantId'] === $variant_id ) {
				return $p;
			}
		}
		return null;
	}

	/**
	 * JS truthiness for scalars from JSON: null, false, '' and 0 are empty; the string "0" is not.
	 *
	 * @param mixed $v Value.
	 * @return bool
	 */
	function kinetichub_ct_filled( $v ) {
		return ! ( null === $v || false === $v || '' === $v || 0 === $v || 0.0 === $v );
	}

	/**
	 * Billing months of a variant (integer 0-36), or null when invalid.
	 *
	 * @param mixed $v Months value.
	 * @return int|null
	 */
	function kinetichub_ct_months( $v ) {
		if ( ! is_array( $v ) || ! isset( $v['months'] ) ) {
			return 0;
		}
		$m = $v['months'];
		if ( is_string( $m ) && 1 === preg_match( '/^\d+$/D', $m ) ) {
			$m = (int) $m;
		}
		if ( is_float( $m ) && floor( $m ) === $m ) {
			$m = (int) $m;
		}
		return ( is_int( $m ) && $m >= 1 && $m <= KINETICHUB_CT_MAX_MONTHS ) ? $m : 0;
	}

	/**
	 * Savings Badge (V3, V8): exact 64-bit integer arithmetic, rounded down. See ct-layer.js savings().
	 *
	 * @param array  $data       Dataset with the shown variants.
	 * @param array  $col        Column.
	 * @param string $variant_id Variant id.
	 * @return array
	 */
	function kinetichub_ct_savings( $data, $col, $variant_id ) {
		$variants = ( isset( $data['variants'] ) && is_array( $data['variants'] ) ) ? $data['variants'] : array();
		$v        = null;
		foreach ( $variants as $x ) {
			if ( is_array( $x ) && isset( $x['id'] ) && $x['id'] === $variant_id ) {
				$v = $x;
				break;
			}
		}
		if ( ! $v || ! kinetichub_ct_months( $v ) ) {
			return array( 'pct' => null, 'versusId' => null, 'why' => 'not-a-period' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		$vm      = kinetichub_ct_months( $v );
		$shorter = array();
		foreach ( $variants as $x ) {
			if ( is_array( $x ) && isset( $x['id'] ) && $x['id'] !== $v['id'] && kinetichub_ct_months( $x ) && kinetichub_ct_months( $x ) < $vm ) {
				$shorter[] = $x;
			}
		}
		if ( ! $shorter ) {
			return array( 'pct' => null, 'versusId' => null, 'why' => 'no-shorter-period' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		usort(
			$shorter,
			function ( $x, $y ) {
				return kinetichub_ct_months( $x ) - kinetichub_ct_months( $y );
			}
		);
		$base = $shorter[0];
		$pp   = kinetichub_ct_price_for( $col, $v['id'] );
		$qp   = kinetichub_ct_price_for( $col, $base['id'] );
		$p    = kinetichub_ct_canonical_decimal( $pp && isset( $pp['amount'] ) ? $pp['amount'] : null );
		$q    = kinetichub_ct_canonical_decimal( $qp && isset( $qp['amount'] ) ? $qp['amount'] : null );
		if ( null === $p || null === $q || '-' === $p[0] || '-' === $q[0] || '0' === $p || '0' === $q ) {
			return array( 'pct' => null, 'versusId' => $base['id'], 'why' => 'not-a-price' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		$pa  = explode( '.', $p );
		$qa  = explode( '.', $q );
		$len = max( strlen( isset( $pa[1] ) ? $pa[1] : '' ), strlen( isset( $qa[1] ) ? $qa[1] : '' ) );
		$pn  = preg_replace( '/^0+(?=\d)/', '', $pa[0] . str_pad( isset( $pa[1] ) ? $pa[1] : '', $len, '0' ) );
		$qn  = preg_replace( '/^0+(?=\d)/', '', $qa[0] . str_pad( isset( $qa[1] ) ? $qa[1] : '', $len, '0' ) );
		if ( strlen( $pn ) > KINETICHUB_CT_SAVINGS_MAX_DIGITS || strlen( $qn ) > KINETICHUB_CT_SAVINGS_MAX_DIGITS || PHP_INT_SIZE < 8 ) {
			return array( 'pct' => null, 'versusId' => $base['id'], 'why' => 'too-large' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		$pd  = ( isset( $v['basis'] ) && 'month' === $v['basis'] ) ? 1 : $vm;
		$qd  = ( isset( $base['basis'] ) && 'month' === $base['basis'] ) ? 1 : kinetichub_ct_months( $base );
		$num = 100 * ( $pd * (int) $qn - (int) $pn * $qd );
		$den = $pd * (int) $qn;
		if ( $num <= 0 ) {
			return array( 'pct' => null, 'versusId' => $base['id'], 'why' => 'no-saving' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		$pct = intdiv( $num, $den );
		if ( $pct < 1 ) {
			return array( 'pct' => null, 'versusId' => $base['id'], 'why' => 'no-saving' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		return array( 'pct' => $pct, 'versusId' => $base['id'], 'why' => '' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
	}

	/**
	 * Mobile Auto: the structure-based mobile mode and its reason code.
	 *
	 * @param array    $data    Dataset.
	 * @param string[] $col_ids Shown column ids.
	 * @param bool     $pro     Whether PRO modes are available.
	 * @return array
	 */
	function kinetichub_ct_auto_mobile( $data, $col_ids, $pro ) {
		$features   = kinetichub_ct_feature_rows( $data );
		$has_prices = false;
		foreach ( ( isset( $data['columns'] ) && is_array( $data['columns'] ) ) ? $data['columns'] : array() as $c ) {
			foreach ( ( is_array( $c ) && isset( $c['prices'] ) && is_array( $c['prices'] ) ) ? $c['prices'] : array() as $p ) {
				if ( is_array( $p ) && ( kinetichub_ct_filled( isset( $p['amount'] ) ? $p['amount'] : null ) || kinetichub_ct_filled( isset( $p['text'] ) ? $p['text'] : null ) ) ) {
					$has_prices = true;
				}
			}
		}
		$longest = 0;
		$numbers = 0;
		foreach ( $features as $r ) {
			if ( isset( $r['valueType'] ) && 'number' === $r['valueType'] ) {
				++$numbers;
			}
			foreach ( $col_ids as $id ) {
				$c = kinetichub_ct_find_cell( $r, $id );
				if ( $c ) {
					$t       = kinetichub_ct_filled( isset( $c['text'] ) ? $c['text'] : null ) ? $c['text'] : ( isset( $c['num'] ) ? $c['num'] : '' );
					$longest = max( $longest, (int) preg_match_all( '/./su', kinetichub_ct_collapse( $t ) ) ); // Code points, no mbstring dependency.
				}
			}
		}
		if ( count( $col_ids ) <= 2 ) {
			return array( 'mode' => 'table', 'why' => 'two-columns' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( $has_prices && ! empty( $data['tiersOrdered'] ) ) {
			return array( 'mode' => 'focus', 'why' => 'priced-tiers' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( $pro && empty( $data['tiersOrdered'] ) ) {
			return array( 'mode' => 'compare', 'why' => 'unordered-products' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		if ( ( count( $features ) && $numbers * 5 >= count( $features ) * 2 ) || $longest > 24 ) {
			return array( 'mode' => 'scroll', 'why' => 'value-heavy' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
		}
		return array( 'mode' => 'stack', 'why' => 'short-status' ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing
	}
}
