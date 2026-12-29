<?php
/**
 * Kinetic Switcher - server render.
 *
 * Tabs are built from the panel ATTRIBUTES (no rendering involved). The panels
 * arrive pre-rendered in $content through the pre_render_block gate
 * (includes/kinetichub-switcher.php); this callback assigns ids, ARIA, the
 * selected/hidden state and the default panel with the HTML API.
 *
 * Saved content is block comments only, so nothing printed here can invalidate
 * a saved switcher.
 *
 * @var array    $attributes
 * @var string   $content
 * @var WP_Block $block
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'kinetichub_sw_state' ) ) {
	return;
}

$kh_sw_state  = kinetichub_sw_state( $block );
$kh_sw_panels = $kh_sw_state['panels'];
kinetichub_sw_state( $block, 'forget' );

if ( ! $kh_sw_panels['ids'] ) {
	return;
}

kinetichub_sw_schedule_noscript_fallback();

$kh_sw_a        = $attributes;
$kh_sw_mode     = isset( $kh_sw_a['mode'] ) && 'content' === $kh_sw_a['mode'] ? 'content' : 'media';
$kh_sw_sel      = kinetichub_sw_value( $kh_sw_a, 'selectorStyle' );
$kh_sw_act      = kinetichub_sw_value( $kh_sw_a, 'activation' );
$kh_sw_pos      = kinetichub_sw_value( $kh_sw_a, 'selectorPosition' );
$kh_sw_active   = $kh_sw_panels['active'];
$kh_sw_ids      = $kh_sw_panels['ids'];
$kh_sw_show_dsc = ! empty( $kh_sw_a['showDescriptions'] );

// Hover-driven switches carry no "recent input" flag, so they always use the stacked
// stage (no height change, no layout shift). Media Mode is always stacked.
$kh_sw_height = ( 'media' === $kh_sw_mode || 'click' !== $kh_sw_act ) ? 'tallest' : kinetichub_sw_value( $kh_sw_a, 'heightMode' );

$kh_sw_classes = array(
	'kh-sw',
	'kh-sw--' . $kh_sw_mode,
	'kh-sw--sel-' . $kh_sw_sel,
	'kh-sw--pos-' . $kh_sw_pos,
	'kh-sw--tr-' . kinetichub_sw_value( $kh_sw_a, 'transition' ),
	'kh-sw--h-' . $kh_sw_height,
	'kh-sw--align-' . kinetichub_sw_value( $kh_sw_a, 'selectorAlign' ),
);
if ( 'media' === $kh_sw_mode ) {
	$kh_sw_classes[] = 'kh-sw--cap-' . kinetichub_sw_value( $kh_sw_a, 'captionPlacement' );
}
if ( ! $kh_sw_show_dsc ) {
	$kh_sw_classes[] = 'kh-sw--no-desc';
}
if ( empty( $kh_sw_a['mobileDescriptions'] ) ) {
	$kh_sw_classes[] = 'kh-sw--m-nodesc';
}
if ( 'wrap' === kinetichub_sw_value( $kh_sw_a, 'mobileLayout' ) ) {
	$kh_sw_classes[] = 'kh-sw--m-wrap';
}
if ( 'bottom' === kinetichub_sw_value( $kh_sw_a, 'mobilePosition' ) ) {
	$kh_sw_classes[] = 'kh-sw--m-bottom';
}
// Card boxes each Content Mode panel (and draws nothing in Media Mode); the other
// surfaces dress the persistent stage, so they never move or flicker on a switch.
$kh_sw_surface = kinetichub_sw_surface( $kh_sw_a, $kh_sw_mode );
if ( 'card' === $kh_sw_surface ) {
	$kh_sw_classes[] = 'kh-sw--panel-card';
} elseif ( 'none' !== $kh_sw_surface ) {
	$kh_sw_classes[] = 'kh-sw--surface-' . $kh_sw_surface;
}

$kh_sw_radius = array(
	'none'   => '0px',
	'square' => '4px',
	'soft'   => '14px',
	'round'  => '24px',
);
$kh_sw_style  = array(
	'--sw-ratio:' . str_replace( '/', ' / ', kinetichub_sw_value( $kh_sw_a, 'mediaRatio' ) ),
	'--sw-radius:' . $kh_sw_radius[ kinetichub_sw_value( $kh_sw_a, 'radius' ) ],
	'--sw-fit:' . kinetichub_sw_value( $kh_sw_a, 'mediaFit' ),
);

$kh_sw_accent = isset( $kh_sw_a['accentColor'] ) && is_string( $kh_sw_a['accentColor'] ) ? trim( $kh_sw_a['accentColor'] ) : '';
if ( preg_match( '/^#([0-9a-f]{3}|[0-9a-f]{6})$/i', $kh_sw_accent ) ) {
	$kh_sw_style[] = '--sw-accent:' . $kh_sw_accent;
	// Text on the accent (segmented thumb, card icon tile): whichever of white and
	// near-black has the higher contrast with this accent.
	$kh_sw_hex = ltrim( $kh_sw_accent, '#' );
	if ( 3 === strlen( $kh_sw_hex ) ) {
		$kh_sw_hex = $kh_sw_hex[0] . $kh_sw_hex[0] . $kh_sw_hex[1] . $kh_sw_hex[1] . $kh_sw_hex[2] . $kh_sw_hex[2];
	}
	$kh_sw_lum = 0;
	foreach ( array( 0.2126, 0.7152, 0.0722 ) as $kh_sw_i => $kh_sw_w ) {
		$kh_sw_c    = hexdec( substr( $kh_sw_hex, $kh_sw_i * 2, 2 ) ) / 255;
		$kh_sw_lum += $kh_sw_w * ( $kh_sw_c <= 0.04045 ? $kh_sw_c / 12.92 : pow( ( $kh_sw_c + 0.055 ) / 1.055, 2.4 ) );
	}
	// White wins when (1.05)/(L+0.05) >= (L+0.05)/(0.0074+0.05), i.e. L below ~0.183.
	if ( $kh_sw_lum > 0.183 ) {
		$kh_sw_style[] = '--sw-on-accent:#111318';
	}
} elseif ( preg_match( '/^var\(--wp--preset--color--[a-z0-9-]+\)$/i', $kh_sw_accent ) ) {
	$kh_sw_style[] = '--sw-accent:' . $kh_sw_accent;
}



// ---- Tabs ----
$kh_sw_uid   = wp_unique_id( 'khsw-' );
$kh_sw_icons = ! empty( $kh_sw_a['showIcons'] ) ? kinetichub_sw_icons() : array();
$kh_sw_tabs  = '';
foreach ( $kh_sw_panels['attrs'] as $kh_sw_i => $kh_sw_p ) {
	$kh_sw_id    = $kh_sw_ids[ $kh_sw_i ];
	$kh_sw_on    = $kh_sw_i === $kh_sw_active;
	$kh_sw_label = isset( $kh_sw_p['label'] ) && is_string( $kh_sw_p['label'] ) && '' !== trim( wp_strip_all_tags( $kh_sw_p['label'] ) )
		? $kh_sw_p['label']
		/* translators: %d: panel number. */
		: sprintf( __( 'Panel %d', 'kinetichub' ), $kh_sw_i + 1 );
	$kh_sw_desc = $kh_sw_show_dsc && isset( $kh_sw_p['description'] ) && is_string( $kh_sw_p['description'] ) ? trim( $kh_sw_p['description'] ) : '';
	$kh_sw_icon = isset( $kh_sw_p['icon'] ) && is_string( $kh_sw_p['icon'] ) && isset( $kh_sw_icons[ $kh_sw_p['icon'] ] )
		? '<span class="kh-sw__icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false">' . $kh_sw_icons[ $kh_sw_p['icon'] ] . '</svg></span>'
		: '';

	

	$kh_sw_tabs .= sprintf(
		'<button type="button" role="tab" class="kh-sw__tab" id="%1$s-t-%2$s" aria-controls="%1$s-p-%2$s" aria-selected="%3$s" tabindex="%4$s" aria-labelledby="%1$s-l-%2$s"%5$s>%6$s<span class="kh-sw__tab-text"><span class="kh-sw__label" id="%1$s-l-%2$s">%7$s</span>%8$s</span></button>',
		esc_attr( $kh_sw_uid ),
		esc_attr( $kh_sw_id ),
		$kh_sw_on ? 'true' : 'false',
		$kh_sw_on ? '0' : '-1',
		'' !== $kh_sw_desc ? sprintf( ' aria-describedby="%1$s-d-%2$s"', esc_attr( $kh_sw_uid ), esc_attr( $kh_sw_id ) ) : '',
		$kh_sw_icon, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- whitelisted static SVG.
		wp_kses_post( $kh_sw_label ),
		'' !== $kh_sw_desc ? sprintf( '<span class="kh-sw__desc" id="%1$s-d-%2$s">%3$s</span>', esc_attr( $kh_sw_uid ), esc_attr( $kh_sw_id ), wp_kses_post( $kh_sw_desc ) ) : ''
	);
}



// ---- Panels: wire this switcher's own pre-rendered panels, in order. ----
// Images and iframes inside a panel that is not shown first load lazily (unless their
// block already chose a loading behaviour), so hidden panels neither download up front
// nor use up core's "first images load eagerly" allowance. The runtime switches them
// to eager when their tab is hovered or focused. Panels of switchers nested inside a
// panel are already wired (no data-khsw-panel) and only inherit the outer state.
// YouTube embeds in any panel get the player API enabled (kinetichub_sw_embed_src), so
// the runtime can pause them when their panel is hidden.
$kh_sw_html   = new WP_HTML_Tag_Processor( $content );
$kh_sw_n      = 0;
$kh_sw_max    = count( $kh_sw_ids );
$kh_sw_hidden = false;
while ( $kh_sw_html->next_tag() ) {
	$kh_sw_tag = $kh_sw_html->get_tag();
	if ( 'IFRAME' === $kh_sw_tag && $kh_sw_n > 0 ) {
		foreach ( array( 'src', 'data-src' ) as $kh_sw_attr ) {
			$kh_sw_src = kinetichub_sw_embed_src( $kh_sw_html->get_attribute( $kh_sw_attr ) );
			if ( null !== $kh_sw_src ) {
				$kh_sw_html->set_attribute( $kh_sw_attr, $kh_sw_src );
			}
		}
	}
	if ( $kh_sw_hidden && ( 'IMG' === $kh_sw_tag || 'IFRAME' === $kh_sw_tag ) ) {
		if ( null === $kh_sw_html->get_attribute( 'loading' ) && 'high' !== $kh_sw_html->get_attribute( 'fetchpriority' ) ) {
			$kh_sw_html->set_attribute( 'loading', 'lazy' );
		}
		continue;
	}
	if ( $kh_sw_n >= $kh_sw_max || ! $kh_sw_html->has_class( 'kh-sw__panel' ) || null === $kh_sw_html->get_attribute( 'data-khsw-panel' ) ) {
		continue;
	}
	$kh_sw_hidden = $kh_sw_n !== $kh_sw_active;
	$kh_sw_id     = $kh_sw_ids[ $kh_sw_n ];
	$kh_sw_html->set_attribute( 'id', $kh_sw_uid . '-p-' . $kh_sw_id );
	$kh_sw_html->set_attribute( 'aria-labelledby', $kh_sw_uid . '-t-' . $kh_sw_id );
	$kh_sw_html->remove_attribute( 'data-khsw-panel' );
	if ( $kh_sw_n === $kh_sw_active ) {
		$kh_sw_html->add_class( 'is-active' );
	} else {
		$kh_sw_html->set_attribute( 'hidden', true );
	}
	++$kh_sw_n;
}

$kh_sw_stage = $kh_sw_html->get_updated_html();

// Position counter: decorative (the selected tab already says which panel is shown),
// so it is hidden from assistive technology. Counts the panels this build renders;
// with a single panel there is nothing to count. The runtime keeps the number current.
$kh_sw_count = count( $kh_sw_ids );
if ( ! empty( $kh_sw_a['showPosition'] ) && $kh_sw_count > 1 ) {
	$kh_sw_stage .= sprintf(
		'<span class="kh-sw__pos" aria-hidden="true"><span class="kh-sw__pos-at">%1$02d</span><span class="kh-sw__pos-of"> / %2$02d</span></span>',
		$kh_sw_active + 1,
		$kh_sw_count
	);
}



$kh_sw_wrapper_extra = array(
	'class'           => implode( ' ', $kh_sw_classes ),
	// Ends with ";": WordPress before the semicolon-aware wrapper merge (e.g. 6.6) joins the
	// support styles after this one with a bare space, which swallowed their first declaration.
	'style'           => implode( ';', $kh_sw_style ) . ';',
	'data-activation' => $kh_sw_act,
);
if ( ! empty( $kh_sw_a['resizeNotify'] ) ) {
	$kh_sw_wrapper_extra['data-notify'] = 'resize';
}

$kh_sw_name = isset( $kh_sw_a['ariaLabel'] ) && is_string( $kh_sw_a['ariaLabel'] ) && '' !== trim( $kh_sw_a['ariaLabel'] )
	? trim( $kh_sw_a['ariaLabel'] )
	: __( 'Switcher', 'kinetichub' );

printf(
	'<div %1$s><div class="kh-sw__layout"><div class="kh-sw__rail" role="tablist" aria-label="%2$s" aria-orientation="%3$s">%4$s</div><div class="kh-sw__stage">%5$s</div></div></div>',
	get_block_wrapper_attributes( $kh_sw_wrapper_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- core-escaped wrapper attributes.
	esc_attr( $kh_sw_name ),
	in_array( $kh_sw_pos, array( 'left', 'right' ), true ) ? 'vertical' : 'horizontal',
	$kh_sw_tabs, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	$kh_sw_stage // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered inner blocks.
);
