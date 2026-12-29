<?php
/**
 * Kinetic Comparison Table: server render (dynamic block; render.php is the only writer of markup).
 *
 * The PHP comparison layer (includes/kinetichub-comparison-table.php, loaded through the block
 * inventory before registration) is the source of truth: it prints data-k / data-r, and the editor's
 * JS port is kept byte-equal by the shared fixture suite (Desktop QA root, fixtures/comparison-table).
 *
 * Atomicity (V4): every variant's price, note, savings badge and CTA is in the DOM, stacked in one
 * grid cell and tagged data-vi="<index>". The active variant is ONE attribute on the root
 * (data-vi); static CSS hides the rest with visibility:hidden (no layout shift, out of the
 * accessibility tree and the tab order). Selection (Focus / Compare / Duel / column picker) is
 * also one root attribute (data-hide="1 3"), resolved by static per-index CSS.
 *
 * Without JavaScript (D-CT3): every column shows (the server never pre-hides one), only the default
 * variant is visible, the visitor controls stay hidden, Focus One falls back to Stack and Compare Two
 * to Scroll, and status colours follow currentColor. The view script (view.js, registered and enqueued
 * below only when this table needs it) reveals the controls and adds the visitor interactions; it never
 * writes to the post.
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'kinetichub_ct_annotate' ) ) {
	return; // the comparison layer is loaded with the block (inventory include); never render without it.
}

$khct_col_cap = 4;
$khct_var_cap = 2;
$khct_pro     = false;


$a        = $attributes;
$khct_arr = function ( $v ) {
	return is_array( $v ) ? array_values( array_filter( $v, 'is_array' ) ) : array();
};
$columns  = array_slice( $khct_arr( $a['columns'] ?? array() ), 0, $khct_col_cap );
$variants = array_slice( $khct_arr( $a['variants'] ?? array() ), 0, $khct_var_cap );
$rows     = $khct_arr( $a['rows'] ?? array() );
$col_ids  = array_column( $columns, 'id' );
$n        = count( $columns );
if ( ! $n ) {
	return;
}
$dec   = in_array( $a['decimalSeparator'] ?? '.', array( '.', ',' ), true ) ? $a['decimalSeparator'] : '.';
$tho   = in_array( $a['thousandsSeparator'] ?? ',', array( ',', '.', ' ', '' ), true ) ? $a['thousandsSeparator'] : ',';
$sym   = (string) ( $a['currencySymbol'] ?? '$' );
$after = 'after' === ( $a['currencyPosition'] ?? 'before' );

/* Edition fallbacks (REVIEW §3): FREE never reads a PRO value into its output. */
$presentation = in_array( $a['presentation'] ?? 'table', array( 'table', 'cards', 'ladder' ), true ) ? $a['presentation'] : 'table';
$mobile       = in_array( $a['mobileMode'] ?? 'auto', array( 'auto', 'scroll', 'stack', 'focus' ), true ) ? $a['mobileMode'] : 'auto';
$hover        = in_array( $a['hoverFocus'] ?? 'none', array( 'row', 'row-column' ), true ) ? 'row' : 'none'; // Spotlight falls back to Feature Focus.
$transition   = 'none' === ( $a['priceTransition'] ?? 'fade' ) ? 'none' : 'fade';
$look         = in_array( $a['look'] ?? 'clean', array( 'clean', 'split-contrast', 'editorial-minimal', 'spec-sheet' ), true ) ? $a['look'] : 'clean'; // a PRO look renders Clean in FREE (D-CT4).
$leaders_on   = false;
$collapsible  = false;
$picker       = false;
$duel_pair    = array();

if ( 'ladder' === $presentation && empty( $a['tiersOrdered'] ) ) {
	$presentation = 'table'; // The editor explains why.
}
$auto = kinetichub_ct_auto_mobile( array_merge( $a, array( 'columns' => $columns ) ), $col_ids, $khct_pro );
if ( 'auto' === $mobile ) {
	$mobile = $auto['mode'];
}
if ( count( $duel_pair ) < 2 ) {
	$duel_pair = array_slice( $col_ids, 0, 2 );
}

/*
 * The selection engine (M10d). $khct_pair: the pair selects (a Duel at every width, Compare Two at narrow
 * widths of a Table); $khct_pick: the visitor column picker (Table only); $khct_coll: collapsible groups.
 * All three stay off in FREE, which never prints their markup (REVIEW §3 fallbacks).
 */
$khct_pair = false;
$khct_pick = false;
$khct_coll = false;
$khct_pidx = array(); // Column indexes of the start pair, in column order.

$def_vi = 0;
foreach ( $variants as $i => $v ) {
	if ( ( $v['id'] ?? '' ) === ( $a['defaultVariant'] ?? '' ) ) {
		$def_vi = $i; // A default past the cap falls back to the first.
	}
}
$uid = wp_unique_id( 'kh-ct-' );
if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
	// Editor Preview (M10e): each block is rendered by its own request, where the counter starts again;
	// a random part keeps ids and radio groups of several previews in one editor document apart.
	$uid .= '-' . wp_rand( 1000, 999999 );
}
$kses = array(
	'strong' => array(),
	'em'     => array(),
	'b'      => array(),
	'i'      => array(),
	'a'      => array(
		'href'   => true,
		'target' => true,
		'rel'    => true,
	),
	'br'     => array(),
);
$rt   = function ( $s ) use ( $kses ) {
	return wp_kses( (string) $s, $kses );
};
$sr   = function ( $s ) {
	return '<span class="kh-ct__sr">' . esc_html( $s ) . '</span>';
};

/* ---- the comparison layer: one pass ---- */
$feature_rows = kinetichub_ct_feature_rows( array( 'rows' => $rows ) );
$ann          = array();
foreach ( kinetichub_ct_annotate( array( 'rows' => $rows ), $col_ids ) as $x ) {
	$ann[ $x['id'] ] = $x;
}
$leaders = array();
if ( $leaders_on ) {
	foreach ( $feature_rows as $r ) {
		$l = kinetichub_ct_leaders( $r, $col_ids );
		if ( $l && $l['leaders'] ) {
			$leaders[ $r['id'] ] = $l;
		}
	}
}

// ---- helpers ----

/*
 * Column media: only a real Media Library attachment renders (srcset + sizes, width/height from the
 * attachment, so no layout shift). A missing or deleted attachment renders nothing; mediaUrl is the
 * editor's cache and is never printed on its own. The author's alt text wins; without one WordPress
 * uses the attachment's own alt text (the plan name next to it is the accessible label either way).
 */
$media_html = function ( $col ) {
	$id = isset( $col['mediaId'] ) && is_numeric( $col['mediaId'] ) ? (int) $col['mediaId'] : 0;
	if ( $id <= 0 || ! wp_attachment_is_image( $id ) ) {
		return '';
	}
	$img_attr = array(
		'class'   => 'kh-ct__img',
		'loading' => 'lazy',
		'sizes'   => '(max-width: 480px) 40vw, 240px',
	);
	$alt      = trim( wp_strip_all_tags( (string) ( $col['mediaAlt'] ?? '' ) ) );
	if ( '' !== $alt ) {
		$img_attr['alt'] = $alt;
	}
	$img = wp_get_attachment_image( $id, 'medium', false, $img_attr );
	return '' !== $img ? '<span class="kh-ct__media">' . $img . '</span>' : '';
};
$price_html = function ( $col, $v, $vi ) use ( $sym, $after, $dec, $tho, $a, $rt, $variants ) {
	$p      = kinetichub_ct_price_for( $col, $v['id'] ?? '' );
	$amount = $p['amount'] ?? '';
	if ( kinetichub_ct_is_decimal( $amount ) ) {
		$num  = kinetichub_ct_format_number( $amount, $dec, $tho );
		$main = $after ? $num . ' ' . $sym : $sym . $num;
	} else {
		$main = (string) ( $p['text'] ?? '' );
	}
	$suffix = (string) ( ( $p['suffix'] ?? '' ) !== '' ? $p['suffix'] : ( $v['suffix'] ?? '' ) );
	$out    = '<span class="kh-ct__price" data-vi="' . (int) $vi . '"><span class="kh-ct__amount">' . esc_html( $main ) . '</span>';
	if ( '' !== $suffix && kinetichub_ct_is_decimal( $amount ) ) {
		$out .= ' <span class="kh-ct__suffix">' . esc_html( $suffix ) . '</span>';
	}
	if ( ! empty( $p['note'] ) ) {
		$out .= '<span class="kh-ct__pnote">' . $rt( $p['note'] ) . '</span>';
	}
	if ( ! empty( $a['savingsBadge'] ) ) {
		$s = kinetichub_ct_savings( array( 'variants' => $variants ), $col, $v['id'] ?? '' ); // Only the variants this edition shows.
		if ( null !== $s['pct'] ) {
			$vs = '';
			foreach ( $variants as $x ) {
				if ( is_array( $x ) && ( $x['id'] ?? '' ) === $s['versusId'] ) {
					$vs = $x['label'] ?? '';
				}
			}
			/* translators: 1: percentage, 2: the shorter billing period, e.g. "Monthly". */
			$out .= '<span class="kh-ct__save">' . esc_html( sprintf( __( 'Save %1$d%% compared with %2$s', 'kinetichub' ), $s['pct'], wp_strip_all_tags( $vs ) ) ) . '</span>';
		}
	}
	return $out . '</span>';
};
$cta_html   = function ( $col, $vi, $v ) use ( $sr, $columns ) {
	$p    = $v ? kinetichub_ct_price_for( $col, $v['id'] ?? '' ) : null;
	$url  = ! empty( $p['ctaUrl'] ) ? $p['ctaUrl'] : ( $col['ctaUrl'] ?? '' );
	$text = ! empty( $p['ctaText'] ) ? $p['ctaText'] : ( $col['ctaText'] ?? '' );
	if ( '' === trim( wp_strip_all_tags( (string) $text ) ) ) {
		return '';
	}
	$same = 0;
	foreach ( $columns as $c ) {
		$same += ( ( $c['ctaText'] ?? '' ) === ( $col['ctaText'] ?? '' ) ) ? 1 : 0;
	}
	$rel = array_filter( array( ! empty( $col['ctaNofollow'] ) ? 'nofollow' : '', ! empty( $col['ctaSponsored'] ) ? 'sponsored' : '', ! empty( $col['ctaNewTab'] ) ? 'noopener' : '' ) );
	$out = '<a class="kh-ct__cta"' . ( null !== $vi ? ' data-vi="' . (int) $vi . '"' : '' ) . ' href="' . esc_url( $url ? $url : '#' ) . '"' . ( $rel ? ' rel="' . esc_attr( implode( ' ', $rel ) ) . '"' : '' ) . ( ! empty( $col['ctaNewTab'] ) ? ' target="_blank"' : '' ) . '>' . esc_html( wp_strip_all_tags( (string) $text ) );
	if ( $same > 1 ) {
		/* translators: %s: plan name, keeps repeated button names unique. */
		$out .= $sr( sprintf( __( ': %s', 'kinetichub' ), wp_strip_all_tags( (string) ( $col['name'] ?? '' ) ) ) );
	}
	if ( ! empty( $col['ctaNewTab'] ) ) {
		$out .= $sr( __( '(opens in a new tab)', 'kinetichub' ) );
	}
	return $out . '</a>';
};
$khct_focus = 'focus' === $mobile && 'table' === $presentation;
$rec        = 0; // Focus One starts on the recommended column.
foreach ( $columns as $khct_i => $khct_c ) {
	$rec = ! empty( $khct_c['recommended'] ) && ! $rec ? $khct_i : $rec;
}
// Controls that show at every width (data-always) and the Focus One start column (data-fo, its cells
// data-f) let the stylesheet lay out the scripted state before the deferred view script runs (no layout shift, C14).
$khct_always = count( $variants ) > 1 || ( ! empty( $a['differencesToggle'] ) && 'ladder' !== $presentation );
// The PRO controls that show only at wide widths (data-bw) or only at narrow ones (data-bn), M10d.
$khct_bw = false;
$khct_bn = false;
// Wide only: a picker the narrow Focus One / Compare Two replace, the all-groups button above a narrow Stack.

$khct_bw = $khct_bw && ! $khct_always && ! $khct_bn;
$khct_bn = $khct_bn && ! $khct_always;

// The recommended column's table cells carry is-rec (M10e), so a look can style the whole column.
$khct_rc = function ( $i ) use ( $columns ) {
	return ! empty( $columns[ $i ]['recommended'] ) ? ' class="is-rec"' : '';
};
$khct_f  = function ( $i ) use ( $khct_focus, $rec, $khct_pair, $khct_pidx ) {
	return ( $khct_focus && $i === $rec ? ' data-f' : '' ) . ( $khct_pair && in_array( $i, $khct_pidx, true ) ? ' data-p' : '' );
};
/** CTAs: one link when every variant shares URL and text, else one stacked link per variant. */
$ctas      = function ( $col ) use ( $variants, $cta_html ) {
	$keys = array();
	foreach ( $variants as $v ) {
		$p      = kinetichub_ct_price_for( $col, $v['id'] ?? '' );
		$keys[] = ( $p['ctaUrl'] ?? '' ) . '|' . ( $p['ctaText'] ?? '' );
	}
	if ( count( array_unique( $keys ) ) <= 1 && '|' === ( $keys[0] ?? '|' ) ) {
		return '<span class="kh-ct__stack1">' . $cta_html( $col, null, null ) . '</span>';
	}
	$out = '<span class="kh-ct__stack1">';
	foreach ( $variants as $vi => $v ) {
		$out .= $cta_html( $col, $vi, $v );
	}
	return $out . '</span>';
};
$prices    = function ( $col ) use ( $variants, $price_html ) {
	$out = '<span class="kh-ct__stack1">';
	foreach ( $variants as $vi => $v ) {
		$out .= $price_html( $col, $v, $vi );
	}
	return $out . '</span>';
};
$cell_html = function ( $row, $col_id, $i ) use ( $rt, $sr, $dec, $tho, $ann, $leaders, $leaders_on, $khct_f, $khct_rc ) {
	$c    = kinetichub_ct_find_cell( $row, $col_id );
	$norm = kinetichub_ct_normalize_cell( $row, $c );
	$unit = (string) ( $row['unit'] ?? '' );
	switch ( $norm['state'] . ':' . ( $c['kind'] ?? '' ) ) {
		case 'value:yes':
			$body = '<span class="kh-ct__ic kh-ct__ic--yes" aria-hidden="true"></span>' . $sr( __( 'Included', 'kinetichub' ) );
			break;
		case 'value:no':
			$body = '<span class="kh-ct__ic kh-ct__ic--no" aria-hidden="true"></span>' . $sr( __( 'Not included', 'kinetichub' ) );
			break;
		case 'value:partial':
			$body = '<span class="kh-ct__ic kh-ct__ic--partial" aria-hidden="true"></span>' . $sr( __( 'Partly included', 'kinetichub' ) ) . ( '' !== trim( (string) ( $c['text'] ?? '' ) ) ? ' <span class="kh-ct__ctext">' . $rt( $c['text'] ) . '</span>' : '' );
			break;
		case 'value:unlimited':
			$body = esc_html__( 'Unlimited', 'kinetichub' );
			break;
		case 'value:number':
			if ( 'number' === $norm['kind'] ) {
				$sep  = ( '' === $unit || 0 === strpos( $unit, '%' ) || 0 === strpos( $unit, '°' ) ) ? '' : "\u{00A0}";
				$body = esc_html( kinetichub_ct_format_number( $c['num'], $dec, $tho ) . $sep . $unit );
				break;
			}
			$body = esc_html( (string) ( $c['num'] ?? '' ) );
			break;
		case 'na:na':
			$body = '<span aria-hidden="true">–</span>' . $sr( __( 'Not applicable', 'kinetichub' ) );
			break;
		case 'value:text':
			$body = $rt( $c['text'] ?? '' );
			break;
		default:
			$body = '<span class="kh-ct__unknown">' . esc_html__( 'Not specified', 'kinetichub' ) . '</span>';
	}
	$k    = $ann[ $row['id'] ]['k'][ $i ] ?? null;
	$r    = $ann[ $row['id'] ]['r'][ $i ] ?? null;
	$lead = '';
	if ( $leaders_on && null !== $r ) {
		$l    = $leaders[ $row['id'] ] ?? null;
		$is   = $l && in_array( $col_id, $l['leaders'], true );
		$lead = '<span class="kh-ct__lead"' . ( $is ? '' : ' hidden' ) . '>' . ( $is ? esc_html( $l['tie'] ? __( 'Tied best', 'kinetichub' ) : __( 'Best', 'kinetichub' ) ) : '' ) . '</span>';
	}
	return '<td data-c="' . (int) $i . '"' . ( null !== $k ? ' data-k="' . (int) $k . '"' : '' ) . ( null !== $r ? ' data-r="' . (int) $r . '"' : '' ) . $khct_rc( $i ) . $khct_f( $i ) . '>' . $body . $lead . '</td>';
};
// A feature note travels with its row into every presentation (table, Cards, the Stack / Focus copy):
// $scope keeps the ids unique when the same row is printed more than once.
$note_html  = function ( $row, $scope = '' ) use ( $rt, $uid ) {
	$out = '';
	if ( '' !== trim( wp_strip_all_tags( (string) ( $row['note'] ?? '' ) ) ) ) {
		$id = $uid . '-n-' . ( '' !== $scope ? sanitize_html_class( $scope ) . '-' : '' ) . sanitize_html_class( $row['id'] );
		/* translators: %s: feature name. */
		$out .= '<button type="button" class="kh-ct__note-btn" popovertarget="' . esc_attr( $id ) . '" aria-expanded="false" aria-controls="' . esc_attr( $id ) . '" aria-label="' . esc_attr( sprintf( __( 'About %s', 'kinetichub' ), wp_strip_all_tags( (string) $row['label'] ) ) ) . '"><span aria-hidden="true">i</span></button>';
		$out .= '<span class="kh-ct__note" id="' . esc_attr( $id ) . '" popover>' . $rt( $row['note'] ) . '</span>';
	}
	return $out;
};
$label_html = function ( $row ) use ( $rt, $note_html ) {
	return '<span class="kh-ct__label">' . $rt( $row['label'] ?? '' ) . '</span>' . $note_html( $row );
};
$value_text = function ( $row, $col_id ) use ( $dec, $tho ) {
	$c = kinetichub_ct_find_cell( $row, $col_id );
	if ( ! $c || empty( $c['kind'] ) ) {
		return __( 'Not specified', 'kinetichub' );
	}
	$map = array(
		'yes'       => __( 'Included', 'kinetichub' ),
		'no'        => __( 'Not included', 'kinetichub' ),
		'na'        => __( 'Not applicable', 'kinetichub' ),
		'unlimited' => __( 'Unlimited', 'kinetichub' ),
	);
	if ( isset( $map[ $c['kind'] ] ) ) {
		return $map[ $c['kind'] ];
	}
	if ( 'partial' === $c['kind'] ) {
		return trim( __( 'Partly included', 'kinetichub' ) . ' ' . wp_strip_all_tags( (string) ( $c['text'] ?? '' ) ) );
	}
	if ( 'number' === $c['kind'] && kinetichub_ct_is_decimal( $c['num'] ?? null ) ) {
		return kinetichub_ct_format_number( $c['num'], $dec, $tho ) . ( ( $row['unit'] ?? '' ) !== '' ? ' ' . $row['unit'] : '' );
	}
	return wp_strip_all_tags( (string) ( 'number' === $c['kind'] ? ( $c['num'] ?? '' ) : ( $c['text'] ?? '' ) ) );
};

/*
 * One feature line of a card or a ladder tier (M10e): a status mark and the label, or the label and its
 * value. The mark is decorative; the value is always in the text (visually hidden for a mark), so the
 * line reads "Email support: Included" to a screen reader as before. data-v styles the line.
 */
$fline = function ( $row, $col_id ) use ( $rt, $sr, $value_text ) {
	$c    = kinetichub_ct_find_cell( $row, $col_id );
	$kind = $c && ! empty( $c['kind'] ) ? $c['kind'] : '';
	$text = $value_text( $row, $col_id );
	$mark = in_array( $kind, array( 'yes', 'no', 'partial', 'na' ), true ) ? $kind : '';
	$v    = '' !== $mark ? $mark : ( '' === $kind ? 'unknown' : 'val' );
	$out  = '<span class="kh-ct__fic kh-ct__fic--' . esc_attr( '' !== $mark ? $mark : 'val' ) . '" aria-hidden="true"></span><span class="kh-ct__label">' . $rt( $row['label'] ?? '' ) . '</span>';
	if ( 'partial' === $mark && '' !== trim( wp_strip_all_tags( (string) ( $c['text'] ?? '' ) ) ) ) {
		$out .= $sr( ': ' . __( 'Partly included', 'kinetichub' ) ) . ' <span class="kh-ct__fval">' . $rt( $c['text'] ) . '</span>';
	} elseif ( '' !== $mark ) {
		$out .= $sr( ': ' . $text );
	} else {
		$out .= $sr( ':' ) . ' <span class="kh-ct__fval">' . esc_html( $text ) . '</span>';
	}
	return array( $v, $out );
};
$cards = function ( $extra_class ) use ( $columns, $rows, $prices, $ctas, $rt, $fline, $note_html, $media_html, $ann, $khct_pair, $khct_pidx ) {
	$out = '<ul class="kh-ct__cards ' . esc_attr( $extra_class ) . '">';
	foreach ( $columns as $i => $col ) {
		$out .= '<li class="kh-ct__card' . ( ! empty( $col['recommended'] ) ? ' is-rec' : '' ) . '" data-c="' . (int) $i . '"' . ( $khct_pair && in_array( $i, $khct_pidx, true ) ? ' data-p' : '' ) . '>' . $media_html( $col ) . '<p class="kh-ct__name">' . $rt( $col['name'] ?? '' ) . '</p>';
		// Each feature line carries its row id and this column's equality key, so Show Differences Only
		// works in Pricing Cards and in the Stack copy exactly as in the table (an unknown has no key).
		if ( ! empty( $col['recommended'] ) || ! empty( $col['badge'] ) ) {
			$out .= '<p class="kh-ct__badge">' . esc_html( ! empty( $col['badge'] ) ? wp_strip_all_tags( $col['badge'] ) : __( 'Recommended', 'kinetichub' ) ) . '</p>';
		}
		if ( ! empty( $col['description'] ) ) {
			$out .= '<p class="kh-ct__desc">' . $rt( $col['description'] ) . '</p>';
		}
		$out .= '<p class="kh-ct__pricebox">' . $prices( $col ) . '</p><p class="kh-ct__ctabox">' . $ctas( $col ) . '</p><ul class="kh-ct__flist">';
		foreach ( $rows as $r ) {
			if ( 'group' === ( $r['kind'] ?? '' ) ) {
				continue;
			}
			$k    = $ann[ $r['id'] ]['k'][ $i ] ?? null;
			$line = $fline( $r, $col['id'] );
			$out .= '<li data-row="' . esc_attr( $r['id'] ) . '"' . ( null !== $k ? ' data-k="' . (int) $k . '"' : '' ) . ' data-v="' . esc_attr( $line[0] ) . '">' . $line[1] . $note_html( $r, $extra_class . '-' . $i ) . '</li>';
		}
		$out .= '</ul></li>';
	}
	return $out . '</ul>';
};

// ---- root ----
$hide = ''; // never pre-hidden on the server: without JS, Duel / Compare / Focus show every column (REVIEW §4.8).

/*
 * The view script is registered by this file and enqueued only by a table that needs it (the Image
 * Hotspot pattern; no viewScript in block.json): a variant switch, the differences toggle, a feature note,
 * or a table whose label column sticks while it scrolls (Scroll, the two-column table, Focus One; the
 * sticky column needs the measured page surface, D-CT3). Pricing Cards, the Ladder and a Stack table
 * without any of these load no script. Registered once, however many tables the page holds.
 */
$khct_notes = false;
foreach ( $feature_rows as $r ) {
	$khct_notes = $khct_notes || '' !== trim( wp_strip_all_tags( (string) ( $r['note'] ?? '' ) ) );
}
$khct_table = in_array( $presentation, array( 'table', 'duel' ), true );
$khct_js    = count( $variants ) > 1
	|| ( ! empty( $a['differencesToggle'] ) && 'ladder' !== $presentation )
	|| ( $khct_notes && 'ladder' !== $presentation )
	|| ( $khct_table && 'stack' !== $mobile );
// The selection engine, Column Spotlight and the collapsible groups need the script in every phone mode.

if ( $khct_js ) {
	if ( ! wp_script_is( 'kinetichub-comparison-table-view', 'registered' ) ) {
		$khct_asset = file_exists( __DIR__ . '/view.asset.php' ) ? include __DIR__ . '/view.asset.php' : array();
		wp_register_script(
			'kinetichub-comparison-table-view',
			plugins_url( 'view.js', __FILE__ ),
			$khct_asset['dependencies'] ?? array(),
			$khct_asset['version'] ?? false,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);
	}
	wp_enqueue_script( 'kinetichub-comparison-table-view' );
}

/*
 * Container density threshold (REVIEW §9.9): the width below which the mobile mode applies grows with the
 * column count, and the content's weight shifts it by one step. Short status columns stay a table longer;
 * long names, prices or text (24+ characters, as the layer's value-heavy rule) go mobile earlier; Compact
 * density is one step lighter. The step
 * (data-w, 1-9) selects one static container query: 160 px per step + 120 px. Weight "m" keeps the
 * column count, so ordinary tables keep the thresholds of M10a.
 */
$khct_len = function ( $s ) {
	return (int) preg_match_all( '/./su', kinetichub_ct_collapse( wp_strip_all_tags( (string) $s ) ) );
};
$khct_cw  = 0;
foreach ( $columns as $col ) {
	$khct_cw = max( $khct_cw, (int) ceil( $khct_len( $col['name'] ?? '' ) * 1.1 ), (int) ceil( $khct_len( $col['ctaText'] ?? '' ) * 0.8 ) + 2 ); // a CTA wraps onto two lines.
	foreach ( $variants as $v ) {
		$p       = kinetichub_ct_price_for( $col, $v['id'] ?? '' );
		$main    = kinetichub_ct_is_decimal( $p['amount'] ?? '' ) ? $sym . kinetichub_ct_format_number( $p['amount'], $dec, $tho ) : (string) ( $p['text'] ?? '' );
		$khct_cw = max( $khct_cw, (int) ceil( $khct_len( $main ) * 1.6 ), (int) ceil( $khct_len( $p['ctaText'] ?? '' ) * 0.8 ) + 2 );
	}
	foreach ( $feature_rows as $r ) {
		$c = kinetichub_ct_find_cell( $r, $col['id'] ?? '' );
		if ( $c && in_array( $c['kind'] ?? '', array( 'text', 'number', 'partial' ), true ) ) {
			$khct_cw = max( $khct_cw, $khct_len( ( 'number' === $c['kind'] ? ( $c['num'] ?? '' ) . ' ' . ( $r['unit'] ?? '' ) : ( $c['text'] ?? '' ) ) ) + ( 'partial' === $c['kind'] ? 2 : 0 ) );
		} elseif ( $c && 'unlimited' === ( $c['kind'] ?? '' ) ) {
			$khct_cw = max( $khct_cw, $khct_len( __( 'Unlimited', 'kinetichub' ) ) );
		}
	}
}
$khct_step = $n + ( $khct_cw <= 11 ? -1 : ( $khct_cw >= 24 ? 1 : 0 ) ) - ( 'compact' === ( $a['density'] ?? '' ) ? 1 : 0 );
$khct_step = max( 1, min( 9, $khct_step ) );

/* Announcements, translated here: the view script carries no strings of its own. */
$khct_total = count( $feature_rows );
$khct_l10n  = array(
	/* translators: %s: the variant label, e.g. "Yearly". */
	'prices' => __( '%s prices shown', 'kinetichub' ),
	/* translators: 1: number of features shown, 2: total number of features. */
	'count'  => _n( '%1$d of %2$d feature shown', '%1$d of %2$d features shown', $khct_total, 'kinetichub' ),
	/* translators: %s: the plan name chosen in Focus One. */
	'shown'  => __( '%s shown', 'kinetichub' ),
	/* translators: %d: total number of features. */
	'all'    => sprintf( _n( 'All %d feature shown', 'All %d features shown', $khct_total, 'kinetichub' ), $khct_total ),
);


/*
 * D-CT2 reconciliation: Style overrides are compact scalars; unset = the look's own design. Only set,
 * valid values reach the markup (a colour is a hex or a theme palette var, safecss keeps both inside a
 * custom property; numbers are clamped). FREE: every override is FREE, so no edition fallback applies.
 */
$ct_color = function ( $v ) {
	$v = trim( (string) $v );
	return ( preg_match( '/^#[0-9a-f]{3,8}$/i', $v ) || preg_match( '/^var\(--wp--preset--color--[a-z0-9-]+\)$/', $v ) ) ? $v : '';
};
$ov_style = array();
$ov_class = array();
if ( '' !== $ct_color( $a['accentColor'] ?? '' ) ) {
	$ov_style[] = '--kh-ct-accent:' . $ct_color( $a['accentColor'] );
}
if ( '' !== $ct_color( $a['surfaceColor'] ?? '' ) ) {
	$ov_style[] = '--kh-ct-o-surface:' . $ct_color( $a['surfaceColor'] );
	$ov_class[] = 'kh-ct--o-surface';
	// An opaque surface (a palette colour, or a hex at least half opaque) gets a text colour derived from it in
	// CSS (F-M10b-1, M10e); a translucent one keeps the theme's text colour, which is what shows through it.
	if ( preg_match( '/^(?:var\(|#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{3}[89a-f]|[0-9a-f]{6}[89a-f][0-9a-f])$)/i', $ct_color( $a['surfaceColor'] ) ) ) {
		$ov_class[] = 'kh-ct--o-solid';
		// The accent equal to the surface (M10e): accent marks would vanish into it, so CSS draws them in the
		// surface's readable text colour instead (the same colour name is the same colour).
		if ( strtolower( $ct_color( $a['accentColor'] ?? '' ) ) === strtolower( $ct_color( $a['surfaceColor'] ) ) ) {
			$ov_class[] = 'kh-ct--o-same';
		}
	}
}
if ( isset( $a['radius'] ) && is_numeric( $a['radius'] ) ) {
	$ov_style[] = '--kh-ct-o-radius:' . max( 0, min( 48, (int) $a['radius'] ) ) . 'px';
	$ov_class[] = 'kh-ct--o-radius';
}
if ( isset( $a['borderWidth'] ) && is_numeric( $a['borderWidth'] ) ) {
	$ov_style[] = '--kh-ct-o-bw:' . max( 0, min( 8, (int) $a['borderWidth'] ) ) . 'px';
	$ov_class[] = 'kh-ct--o-border';
	if ( '' !== $ct_color( $a['borderColor'] ?? '' ) ) {
		$ov_style[] = '--kh-ct-o-bc:' . $ct_color( $a['borderColor'] );
	}
}
if ( in_array( $a['shadow'] ?? '', array( 'none', 'soft', 'lifted', 'crisp' ), true ) ) {
	$ov_class[] = 'kh-ct--o-shadow-' . $a['shadow'];
}
if ( in_array( $a['displayType'] ?? '', array( 'theme', 'serif', 'sans' ), true ) ) {
	$ov_class[] = 'kh-ct--o-type-' . $a['displayType'];
}
if ( ! empty( $a['hideOnMobile'] ) ) {
	$ov_class[] = 'kh-hide-mobile';
}
if ( ! empty( $a['hideOnDesktop'] ) ) {
	$ov_class[] = 'kh-hide-desktop';
}
$classes   = array( 'kh-ct', 'kh-ct--look-' . $look, 'kh-ct--p-' . $presentation, 'kh-ct--m-' . $mobile, 'kh-ct--h-' . $hover, 'kh-ct--t-' . $transition, 'kh-ct--d-' . ( 'compact' === ( $a['density'] ?? '' ) ? 'compact' : 'comfortable' ) );
$classes   = array_merge( $classes, $ov_class );
$wrapper   = get_block_wrapper_attributes(
	array(
		'class'         => implode( ' ', $classes ),
		'data-vi'       => (string) $def_vi,
		'data-hide'     => $hide,
		'data-auto'     => $auto['why'],
		'data-pair'     => implode( ' ', $duel_pair ),
		'data-vs'       => 'duel' === $presentation && $khct_pidx ? (string) max( $khct_pidx ) : null, // The later pair column carries the decorative VS label.
		'data-variants'  => wp_json_encode( array_map( function ( $v ) { return wp_strip_all_tags( (string) ( $v['label'] ?? '' ) ); }, $variants ) ), // phpcs:ignore
		'style'         => $ov_style ? implode( ';', $ov_style ) : null,
	)
);
$caption   = trim( wp_strip_all_tags( (string) ( $a['caption'] ?? '' ) ) );
$all_names = array_map( function ( $c ) { return wp_strip_all_tags( (string) ( $c['name'] ?? '' ) ); }, $columns ); // phpcs:ignore

?>
<div <?php echo $wrapper; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
<div class="kh-ct__inner" data-n="<?php echo (int) $n; ?>" data-w="<?php echo (int) $khct_step; ?>"<?php echo $khct_focus ? ' data-fo="' . (int) $rec . '"' : ''; ?><?php echo $khct_pair ? ' data-cp' : ''; ?>>
<div class="kh-ct__controls"<?php echo $khct_always ? ' data-always' : ''; ?><?php echo $khct_bw ? ' data-bw' : ''; ?><?php echo $khct_bn ? ' data-bn' : ''; ?> hidden>
	<?php if ( count( $variants ) > 1 ) : ?>
	<fieldset class="kh-ct__variants"><legend class="kh-ct__legend"><?php echo esc_html( array_reduce( $variants, function ( $all, $v ) { return $all && ! empty( $v['months'] ); }, true ) ? __( 'Billing period', 'kinetichub' ) : __( 'Options', 'kinetichub' ) ); // phpcs:ignore ?></legend>
		<?php foreach ( $variants as $vi => $v ) : ?>
		<label class="kh-ct__seg"><input type="radio" name="<?php echo esc_attr( $uid ); ?>-v" value="<?php echo (int) $vi; ?>"<?php checked( $vi, $def_vi ); ?>> <?php echo esc_html( wp_strip_all_tags( (string) ( $v['label'] ?? '' ) ) ); ?></label>
		<?php endforeach; ?>
	</fieldset>
	<?php endif; ?>
	<?php if ( ! empty( $a['differencesToggle'] ) && 'ladder' !== $presentation ) : ?>
	<button type="button" class="kh-ct__diff" aria-pressed="false"><?php esc_html_e( 'Show differences only', 'kinetichub' ); ?></button>
	<?php endif; ?>
	<?php if ( $khct_focus ) : ?>
	<fieldset class="kh-ct__focus"><legend class="kh-ct__legend"><?php esc_html_e( 'Show plan', 'kinetichub' ); ?></legend>
		<?php foreach ( $all_names as $i => $name ) : ?>
		<label class="kh-ct__seg"><input type="radio" name="<?php echo esc_attr( $uid ); ?>-f" value="<?php echo (int) $i; ?>"<?php checked( $i, $rec ); ?>> <?php echo esc_html( $name ); ?></label>
		<?php endforeach; ?>
	</fieldset>
	<?php endif; ?>
	
</div>
<p class="kh-ct__sr" aria-live="polite" data-live data-l10n="<?php echo esc_attr( wp_json_encode( $khct_l10n ) ); ?>"></p>
<?php if ( 'cards' === $presentation ) : ?>
	<?php echo $cards( 'is-cards' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
<?php elseif ( 'ladder' === $presentation ) : ?>
	<ol class="kh-ct__ladder">
	<?php
	$steps      = kinetichub_ct_ladder( array( 'rows' => $rows ), $col_ids );
	$step_names = array(
		'added'       => __( 'Added', 'kinetichub' ),
		'more'        => __( 'More', 'kinetichub' ),
		'changed'     => __( 'Changed', 'kinetichub' ),
		'less'        => __( 'Less', 'kinetichub' ),
		'removed'     => __( 'Removed', 'kinetichub' ),
		'unspecified' => __( 'Not specified', 'kinetichub' ),
	);
	$by_id      = array();
	foreach ( $feature_rows as $r ) {
		$by_id[ $r['id'] ] = $r;
	}
	foreach ( $steps as $i => $st ) :
		$col = $columns[ $i ];
		?>
		<li class="kh-ct__tier<?php echo ! empty( $col['recommended'] ) ? ' is-rec' : ''; ?>" data-c="<?php echo (int) $i; ?>">
			<?php echo $media_html( $col ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
			<p class="kh-ct__name"><?php echo $rt( $col['name'] ?? '' ); // phpcs:ignore ?></p>
		<?php if ( ! empty( $col['recommended'] ) || ! empty( $col['badge'] ) ) : ?>
			<p class="kh-ct__badge"><?php echo esc_html( ! empty( $col['badge'] ) ? wp_strip_all_tags( $col['badge'] ) : __( 'Recommended', 'kinetichub' ) ); ?></p>
		<?php endif; ?>
		<?php if ( ! empty( $col['description'] ) ) : ?>
			<p class="kh-ct__desc"><?php echo $rt( $col['description'] ); // phpcs:ignore ?></p>
		<?php endif; ?>
			<p class="kh-ct__pricebox"><?php echo $prices( $col ); // phpcs:ignore ?></p>
			<p class="kh-ct__ctabox"><?php echo $ctas( $col ); // phpcs:ignore ?></p>
			<?php if ( ! empty( $st['first'] ) ) : ?>
				<p class="kh-ct__step"><?php esc_html_e( 'Includes', 'kinetichub' ); ?></p>
				<ul class="kh-ct__flist">
				<?php
				foreach ( $st['base'] as $rid ) :
					$khct_line = $fline( $by_id[ $rid ], $col['id'] );
					?>
					<li data-v="<?php echo esc_attr( $khct_line[0] ); ?>"><?php echo $khct_line[1]; // phpcs:ignore ?></li>
				<?php endforeach; ?>
				</ul>
			<?php else : ?>
				<?php $prev = wp_strip_all_tags( (string) ( $columns[ $i - 1 ]['name'] ?? '' ) ); ?>
				<p class="kh-ct__step" data-heading="<?php echo esc_attr( $st['heading'] ); ?>">
					<?php
					/* translators: %s: the previous tier's name. */
					echo esc_html( sprintf( 'inherits' === $st['heading'] ? __( 'Everything in %s, plus', 'kinetichub' ) : __( 'Changes from %s', 'kinetichub' ), $prev ) );
					?>
				</p>
				<?php if ( $st['caveat'] ) : ?>
					<p class="kh-ct__caveat"><?php echo esc_html( 'unspecified' === $st['caveat'] ? __( 'Some features are not specified', 'kinetichub' ) : __( 'Not everything carries over', 'kinetichub' ) ); ?></p>
				<?php endif; ?>
				<?php foreach ( $st['groups'] as $g => $ids ) : ?>
					<?php if ( $ids ) : ?>
					<ul class="kh-ct__chg kh-ct__chg--<?php echo esc_attr( $g ); ?>">
						<?php foreach ( $ids as $rid ) : ?>
						<li><?php echo $sr( $step_names[ $g ] . ':' ) . '<span class="kh-ct__chgtag" aria-hidden="true">' . esc_html( $step_names[ $g ] ) . '</span> ' . $rt( $by_id[ $rid ]['label'] ?? '' ) . ': ' . esc_html( $value_text( $by_id[ $rid ], $col['id'] ) ); // phpcs:ignore ?></li>
						<?php endforeach; ?>
					</ul>
					<?php endif; ?>
				<?php endforeach; ?>
			<?php endif; ?>
		</li>
	<?php endforeach; ?>
	</ol>
<?php else : ?>
	<div class="kh-ct__scroll" role="region" tabindex="0" aria-labelledby="<?php echo esc_attr( $uid ); ?>-cap">
	<table class="kh-ct__table">
		<caption id="<?php echo esc_attr( $uid ); ?>-cap" class="<?php echo empty( $a['captionVisible'] ) ? 'kh-ct__sr' : 'kh-ct__caption'; ?>"><?php echo esc_html( $caption ? $caption : __( 'Comparison', 'kinetichub' ) ); ?></caption>
		<thead>
			<tr class="kh-ct__h-id"><td></td>
			<?php foreach ( $columns as $i => $col ) : ?>
				<th scope="col" data-c="<?php echo (int) $i; ?>" class="<?php echo ! empty( $col['recommended'] ) ? 'is-rec' : ''; ?>"<?php echo $khct_f( $i ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php echo $media_html( $col ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?><span class="kh-ct__name"><?php echo $rt( $col['name'] ?? '' ); // phpcs:ignore ?></span>
				<?php if ( ! empty( $col['recommended'] ) || ! empty( $col['badge'] ) ) : ?>
					<span class="kh-ct__badge"><?php echo esc_html( ! empty( $col['badge'] ) ? wp_strip_all_tags( $col['badge'] ) : __( 'Recommended', 'kinetichub' ) ); ?></span>
				<?php endif; ?>
				<?php if ( ! empty( $col['description'] ) ) : ?>
					<span class="kh-ct__desc"><?php echo $rt( $col['description'] ); // phpcs:ignore ?></span>
				<?php endif; ?>
				</th>
			<?php endforeach; ?>
			</tr>
			<tr class="kh-ct__h-price"><th scope="row"><span class="kh-ct__sr"><?php esc_html_e( 'Price', 'kinetichub' ); ?></span></th>
			<?php foreach ( $columns as $i => $col ) : ?>
				<td data-c="<?php echo (int) $i; ?>"<?php echo $khct_rc( $i ) . $khct_f( $i ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php echo $prices( $col ); // phpcs:ignore ?></td>
			<?php endforeach; ?>
			</tr>
			<tr class="kh-ct__h-cta"><th scope="row"><span class="kh-ct__sr"><?php esc_html_e( 'Choose', 'kinetichub' ); ?></span></th>
			<?php foreach ( $columns as $i => $col ) : ?>
				<td data-c="<?php echo (int) $i; ?>"<?php echo $khct_rc( $i ) . $khct_f( $i ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><?php echo $ctas( $col ); // phpcs:ignore ?></td>
			<?php endforeach; ?>
			</tr>
		</thead>
		<?php
		$open = false;
		$gi   = 0;
		foreach ( $rows as $r ) :
			if ( 'group' === ( $r['kind'] ?? '' ) ) :
				if ( $open ) {
					echo '</tbody>';
				}
				$open = true;
				++$gi;
				?>
				<tbody class="kh-ct__group" id="<?php echo esc_attr( $uid . '-g' . $gi ); ?>"><tr class="kh-ct__g"><th scope="rowgroup" colspan="<?php echo (int) ( $n + 1 ); ?>">
				<span class="kh-ct__glabel"<?php echo $khct_coll ? ' data-gc' : ''; ?>><?php echo $rt( $r['label'] ?? '' ); // phpcs:ignore ?></span>
				</th></tr>
				<?php
				continue;
			endif;
			if ( ! $open ) {
				echo '<tbody>';
				$open = true;
			}
			?>
			<tr data-row="<?php echo esc_attr( $r['id'] ); ?>"><th scope="row"><?php echo $label_html( $r ); // phpcs:ignore ?></th>
			<?php
			foreach ( $col_ids as $i => $cid ) {
				echo $cell_html( $r, $cid, $i ); // phpcs:ignore
			}
			?>
			</tr>
		<?php endforeach; ?>
		<?php echo $open ? '</tbody>' : ''; ?>
		<?php if ( ! empty( $a['closingRow'] ) ) : ?>
		<tfoot><tr><th scope="row"><span class="kh-ct__sr"><?php esc_html_e( 'Choose', 'kinetichub' ); ?></span></th>
			<?php foreach ( $columns as $i => $col ) : ?>
				<td data-c="<?php echo (int) $i; ?>"<?php echo $khct_rc( $i ) . $khct_f( $i ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>><span class="kh-ct__name"><?php echo $rt( $col['name'] ?? '' ); // phpcs:ignore ?></span><?php echo $prices( $col ) . $ctas( $col ); // phpcs:ignore ?></td>
			<?php endforeach; ?>
		</tr></tfoot>
		<?php endif; ?>
	</table>
	</div>
	<?php if ( 'stack' === $mobile || 'focus' === $mobile ) : ?>
		<?php echo $cards( 'is-stack' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	<?php endif; ?>
<?php endif; ?>
</div>
</div>
