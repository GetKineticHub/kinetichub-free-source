<?php
/**
 * Kinetic Cursor Reveal - Server-Side Render Logic
 * Version: 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

if ( ! function_exists( 'kinetichub_cr_validate_color_strict' ) ) {
    function kinetichub_cr_validate_color_strict( $color, $default = 'transparent' ) {
        $color = is_string( $color ) ? trim( $color ) : '';

        if ( '' === $color ) {
            return $default;
        }

        if ( preg_match( '/^#([A-Fa-f0-9]{3}){1,2}([A-Fa-f0-9]{2})?$/', $color ) ) {
            return $color;
        }

        if ( preg_match( '/^rgba?\(\s*(25[0-5]|2[0-4]\d|1\d{1,2}|\d\d?)\s*,\s*(25[0-5]|2[0-4]\d|1\d{1,2}|\d\d?)\s*,\s*(25[0-5]|2[0-4]\d|1\d{1,2}|\d\d?)\s*(?:,\s*(0|0?\.\d+|1(\.0+)?)\s*)?\)$/', $color ) ) {
            return $color;
        }

        if ( preg_match( '/^hsla?\(\s*(\d+)\s*,\s*(\d+%)\s*,\s*(\d+%)\s*(?:,\s*(0|0?\.\d+|1(\.0+)?)\s*)?\)$/', $color ) ) {
            return $color;
        }

        if ( preg_match( '/^var\(--[a-zA-Z0-9_-]+\)$/', $color ) ) {
            return $color;
        }

        return $default;
    }
}

if ( ! function_exists( 'kinetichub_cr_resolve_media' ) ) {
    /**
     * An item's media: the Media Library attachment when the item stores a usable
     * mediaId (its current URL, and a srcset for images), otherwise the URL saved with
     * the item, exactly as before mediaId existed. A deleted attachment, or one that
     * is neither an image nor a video, falls back to the saved URL as well.
     *
     * @param array $item Raw item data.
     * @return array { url, id, srcset, width, height }
     */
    function kinetichub_cr_resolve_media( $item ) {
        $media = array(
            'url'    => ! empty( $item['mediaUrl'] ) && is_string( $item['mediaUrl'] ) ? esc_url_raw( trim( $item['mediaUrl'] ) ) : '',
            'id'     => 0,
            'srcset' => '',
            'width'  => 0,
            'height' => 0,
        );

        $id = isset( $item['mediaId'] ) && is_numeric( $item['mediaId'] ) ? absint( $item['mediaId'] ) : 0;

        if ( ! $id || 'attachment' !== get_post_type( $id ) ) {
            return $media;
        }

        $mime = (string) get_post_mime_type( $id );
        $url  = wp_get_attachment_url( $id );

        if ( ! $url || ( 0 !== strpos( $mime, 'image/' ) && 0 !== strpos( $mime, 'video/' ) ) ) {
            return $media;
        }

        $media['url'] = esc_url_raw( $url );
        $media['id']  = $id;

        if ( 0 === strpos( $mime, 'image/' ) ) {
            $full = wp_get_attachment_image_src( $id, 'full' );

            if ( $full ) {
                $media['width']  = (int) $full[1];
                $media['height'] = (int) $full[2];
            }

            $srcset = wp_get_attachment_image_srcset( $id, 'full' );
            $media['srcset'] = $srcset ? $srcset : '';
        }

        return $media;
    }
}

$kh_cr_block_id      = ! empty( $attributes['blockId'] ) ? sanitize_html_class( $attributes['blockId'] ) : wp_unique_id( 'kh-cr-' );
$kh_cr_items         = ! empty( $attributes['items'] ) && is_array( $attributes['items'] ) ? $attributes['items'] : array();
$kh_cr_open_new_tab  = ! empty( $attributes['openInNewTab'] );

// FREE defaults
$kh_cr_text_style       = 'solid';
$kh_cr_bg_type          = 'none';
$kh_cr_media_layer      = 'over';
$kh_cr_blend_mode       = 'normal';
$kh_cr_accent_color     = 'var(--kh-accent, #10b981)';

$kh_cr_enable_dimming   = false;
$kh_cr_enable_tilt      = false;
$kh_cr_enable_noise     = false;
$kh_cr_container_shadow = false;

$kh_cr_lerp_amount      = 0.08;
$kh_cr_offset_x         = 0;
$kh_cr_offset_y         = 0;

$kh_cr_max_items        = 6;

$kh_cr_media_ratio      = '4/5';
$kh_cr_reveal_mask      = 'fade';
$kh_cr_hover_filter     = 'none';
$kh_cr_shadow_style     = 'soft';
$kh_cr_entrance_anim    = 'none';

$kh_cr_font_size        = 40;
$kh_cr_mobile_font      = 30;

$kh_cr_sub_size         = 13;
$kh_cr_sub_space        = 3;
$kh_cr_media_width      = 350;
$kh_cr_entrance_delay   = 0;

// Empty = no colour chosen: the subtitle follows the list's text colour (style.scss).
$kh_cr_sub_color        = '';

$kh_cr_enable_magnetic  = false;
$kh_cr_cursor_badge     = false;
$kh_cr_badge_text       = 'View';
$kh_cr_inner_parallax   = false;
$kh_cr_hide_mobile      = false;
$kh_cr_hide_desktop     = false;

$kh_cr_media_ratio_list = array( '1/1', '4/5', '16/9', '21/9' );
$kh_cr_media_ratio      = in_array( $attributes['mediaRatio'] ?? '', $kh_cr_media_ratio_list, true ) ? $attributes['mediaRatio'] : '4/5';

$kh_cr_mask_list   = array( 'fade', 'circle', 'diagonal', 'curtain' );
$kh_cr_reveal_mask = in_array( $attributes['revealMask'] ?? '', $kh_cr_mask_list, true ) ? $attributes['revealMask'] : 'fade';

$kh_cr_filter_list  = array( 'none', 'grayscale' );
$kh_cr_hover_filter = in_array( $attributes['hoverFilter'] ?? '', $kh_cr_filter_list, true ) ? $attributes['hoverFilter'] : 'none';

$kh_cr_font_size   = max( 10, min( 300, (int) ( $attributes['fontSize'] ?? 40 ) ) );
$kh_cr_mobile_font = max( 10, min( 200, (int) ( $attributes['mobileFontSize'] ?? 30 ) ) );
$kh_cr_sub_size    = max( 8, min( 100, (int) ( $attributes['subtitleSize'] ?? 13 ) ) );
$kh_cr_sub_space   = max( 0, min( 50, (int) ( $attributes['subtitleSpacing'] ?? 3 ) ) );
$kh_cr_media_width = max( 100, min( 1200, (int) ( $attributes['mediaWidth'] ?? 350 ) ) );
$kh_cr_sub_color   = kinetichub_cr_validate_color_strict( $attributes['subtitleColor'] ?? '', '' );

$kh_cr_item_gap          = max( 0, min( 150, (int) ( $attributes['itemGap'] ?? 50 ) ) );
$kh_cr_show_item_border  = isset( $attributes['showItemBorder'] ) ? (bool) $attributes['showItemBorder'] : true;
$kh_cr_item_border_color = kinetichub_cr_validate_color_strict( $attributes['itemBorderColor'] ?? '', 'rgba(127,127,127,0.15)' );
$kh_cr_show_index        = ! empty( $attributes['showIndex'] );

/*
 * Touch Device Interaction is offered in both editions since 1.3.0. The stack video
 * markup no longer depends on it: every stacked video is rendered click-to-play with
 * preload="none", so a hidden stack never downloads a file, and view.js turns it into
 * the silent looping layer only where the 'always' stack is actually on screen.
 */
$kh_cr_mobile_behavior_list = array( 'tap', 'always', 'hide' );
$kh_cr_mobile_action        = in_array( $attributes['mobileBehavior'] ?? '', $kh_cr_mobile_behavior_list, true ) ? $attributes['mobileBehavior'] : 'tap';



if ( empty( $kh_cr_items ) ) {
    return;
}

$kh_cr_valid_items = array();
$kh_cr_count       = 0;

foreach ( $kh_cr_items as $kh_cr_item ) {
    if ( $kh_cr_count >= $kh_cr_max_items ) {
        break;
    }

    $kh_cr_item_data = (array) $kh_cr_item;
    $kh_cr_title     = ! empty( $kh_cr_item_data['title'] ) ? wp_kses_post( trim( $kh_cr_item_data['title'] ) ) : '';
    $kh_cr_subtitle  = ! empty( $kh_cr_item_data['subtitle'] ) ? wp_kses_post( trim( $kh_cr_item_data['subtitle'] ) ) : '';
    $kh_cr_media     = kinetichub_cr_resolve_media( $kh_cr_item_data );
    $kh_cr_url       = ! empty( $kh_cr_item_data['url'] ) ? esc_url_raw( trim( $kh_cr_item_data['url'] ) ) : '';
    $kh_cr_meta      = ! empty( $kh_cr_item_data['meta'] ) && is_string( $kh_cr_item_data['meta'] ) ? wp_kses_post( trim( $kh_cr_item_data['meta'] ) ) : '';

    if ( '' !== $kh_cr_title && '' !== $kh_cr_media['url'] ) {
        $kh_cr_valid_items[] = array(
            'title'    => $kh_cr_title,
            'subtitle' => $kh_cr_subtitle,
            'mediaUrl' => $kh_cr_media['url'],
            'url'      => $kh_cr_url,
            'meta'     => $kh_cr_meta,
            'resting'  => ! empty( $kh_cr_item_data['resting'] ),
            'mediaId'  => $kh_cr_media['id'],
            'srcset'   => $kh_cr_media['srcset'],
            'width'    => $kh_cr_media['width'],
            'height'   => $kh_cr_media['height'],
        );
        ++$kh_cr_count;
    }
}

if ( empty( $kh_cr_valid_items ) ) {
    return;
}

$kh_cr_has_meta = false;
foreach ( $kh_cr_valid_items as $kh_cr_item ) {
    if ( '' !== $kh_cr_item['meta'] ) {
        $kh_cr_has_meta = true;
        break;
    }
}

/*
 * Resting Preview (PRO): the flagged item, or the first rendered item when the flag
 * is missing or sits on an item that does not render. Its media goes in a reserved
 * column beside the list, so the column is sized before any image loads.
 */
$kh_cr_resting_item = null;


/*
 * Hover growth is carried as a pixel DELTA, not as one shared multiplier, so the title
 * grows by the same number of pixels on both breakpoints. Desktop 40 -> 50 is +10, so
 * mobile 30 -> 40 is +10 as well, instead of the desktop ratio landing on 37.5px.
 * FREE has no Hover Scale Size control, so its delta is the product default.
 */
$kh_cr_hover_delta = 10;


/*
 * Clamp both targets to the control's own 10px floor. Hover Scale Size may legitimately
 * sit below the base font (the help text says so), which makes the delta negative; the
 * floor stops a large negative delta collapsing the mobile title to a zero or negative
 * scale. PRO desktop is unaffected: font_size + (hover_font - font_size) == hover_font,
 * and hover_font is already clamped to >= 10 above.
 */
$kh_cr_hover_target  = max( 10, $kh_cr_font_size + $kh_cr_hover_delta );
$kh_cr_mobile_target = max( 10, $kh_cr_mobile_font + $kh_cr_hover_delta );

$kh_cr_scale_factor = $kh_cr_font_size > 0 ? number_format( $kh_cr_hover_target / $kh_cr_font_size, 3, '.', '' ) : '1';
$kh_cr_scale_mob    = $kh_cr_mobile_font > 0 ? number_format( $kh_cr_mobile_target / $kh_cr_mobile_font, 3, '.', '' ) : '1';

$kh_cr_wrapper_style_vars = sprintf(
    '--kh-cr-font-size: %1$dpx; --kh-cr-font-mob: %2$dpx; --kh-cr-scale: %3$s; --kh-cr-scale-mob: %8$s; --kh-cr-accent: %4$s; %5$s--kh-cr-sub-size: %6$dpx; --kh-cr-sub-space: %7$dpx;',
    $kh_cr_font_size,
    $kh_cr_mobile_font,
    $kh_cr_scale_factor,
    $kh_cr_accent_color,
    '' !== $kh_cr_sub_color ? '--kh-cr-sub-color: ' . $kh_cr_sub_color . '; ' : '',
    $kh_cr_sub_size,
    $kh_cr_sub_space,
    $kh_cr_scale_mob
);

$kh_cr_wrapper_style_vars .= sprintf(
    ' --kh-cr-item-gap: %1$dpx; --kh-cr-item-border-w: %2$s; --kh-cr-item-border-c: %3$s;',
    $kh_cr_item_gap,
    $kh_cr_show_item_border ? '1px' : '0px',
    $kh_cr_item_border_color
);



$kh_cr_box_style_vars = sprintf(
    '--kh-cr-media-w: %1$dpx; --kh-cr-media-ratio: %2$s; --kh-cr-media-z: %3$d; --kh-cr-blend-mode: %4$s;',
    $kh_cr_media_width,
    $kh_cr_media_ratio,
    ( 'over' === $kh_cr_media_layer ? 999999 : -1 ),
    $kh_cr_blend_mode
);

$kh_cr_classes = array_filter(
    array(
        'kh-cr-wrapper',
        $kh_cr_block_id,
    )
);

// Item Meta and index numbers switch the row to its grid layout only when in use.
if ( $kh_cr_has_meta ) {
    $kh_cr_classes[] = 'has-item-meta';
}
if ( $kh_cr_show_index ) {
    $kh_cr_classes[] = 'has-item-index';
}



$kh_cr_wrapper_attrs_array = array(
    'class'              => implode( ' ', $kh_cr_classes ),
    'style'              => $kh_cr_wrapper_style_vars,
    'data-blockid'       => $kh_cr_block_id,
    'data-mobile-action' => $kh_cr_mobile_action,
    'role'               => 'list',
    'aria-label'         => __( 'Interactive Portfolio List', 'kinetichub' ),
);



$kh_cr_wrapper_attrs = get_block_wrapper_attributes( $kh_cr_wrapper_attrs_array );

$kh_cr_box_classes = array(
    'kh-cr-floating-box',
    'bg-' . sanitize_html_class( $kh_cr_bg_type ),
    'kh-cr-floating-box-' . $kh_cr_block_id,
    'mask-' . sanitize_html_class( $kh_cr_reveal_mask ),
    'filter-' . sanitize_html_class( $kh_cr_hover_filter ),
);



/*
 * Resting Preview markup (PRO). Same treatment classes as the floating preview, minus
 * the mask: it is the at-rest picture, so Grayscale to Color shows it desaturated. The
 * image is lazy, so a column CSS hides (touch, narrow, reduced motion) never loads it.
 * A video gets no autoplay and preload="none" (a hidden autoplay or even "metadata"
 * video downloads in full in Firefox); view.js plays it only while it is on screen,
 * and a Media Library video's featured image is its poster.
 */
$kh_cr_resting_html = '';


?>

<div <?php echo $kh_cr_wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
    <div class="kh-cr-list">
        <?php foreach ( $kh_cr_valid_items as $kh_cr_index => $kh_cr_item ) : ?>
            <?php
            $kh_cr_safe_alt = wp_strip_all_tags( $kh_cr_item['title'] );

            // Responsive sources for Media Library images; URL-only items keep the plain image.
            $kh_cr_stack_img_attrs = '';
            if ( '' !== $kh_cr_item['srcset'] ) {
                $kh_cr_stack_img_attrs = sprintf( ' srcset="%s" sizes="auto, 100vw"', esc_attr( $kh_cr_item['srcset'] ) );
            }
            if ( $kh_cr_item['width'] && $kh_cr_item['height'] ) {
                $kh_cr_stack_img_attrs .= sprintf( ' width="%1$d" height="%2$d"', $kh_cr_item['width'], $kh_cr_item['height'] );
            }
            ?>
            <div
                class="kh-cr-item"
                data-media="<?php echo esc_url( $kh_cr_item['mediaUrl'] ); ?>"
                data-index="<?php echo esc_attr( $kh_cr_index ); ?>"
                <?php if ( '' !== $kh_cr_item['srcset'] ) : ?>data-srcset="<?php echo esc_attr( $kh_cr_item['srcset'] ); ?>" <?php endif; ?>data-tapped="false"
                tabindex="0"
                role="listitem"
            >
                <?php if ( ! empty( $kh_cr_item['url'] ) ) : ?>
                    <a
                        href="<?php echo esc_url( $kh_cr_item['url'] ); ?>"
                        <?php if ( $kh_cr_open_new_tab ) : ?>
                            target="_blank" rel="noopener noreferrer"
                        <?php else : ?>
                            target="_self"
                        <?php endif; ?>
                        class="kh-cr-link-overlay"
                        aria-label="<?php echo esc_attr( $kh_cr_safe_alt ); ?>"
                        tabindex="-1"
                    ></a>
                <?php endif; ?>

                <?php if ( $kh_cr_show_index ) : ?><span class="kh-cr-index" aria-hidden="true"><?php echo esc_html( sprintf( '%02d', $kh_cr_index + 1 ) ); ?></span>
                <?php endif; ?><span class="kh-cr-title-wrapper">
                    <span class="kh-cr-title"><?php echo wp_kses_post( $kh_cr_item['title'] ); ?></span>
                </span>

                <?php if ( ! empty( $kh_cr_item['subtitle'] ) ) : ?>
                    <span class="kh-cr-subtitle"><?php echo wp_kses_post( $kh_cr_item['subtitle'] ); ?></span>
                <?php endif; ?>

                <?php
                /*
                 * Static per-item media. CSS keeps it display:none by default, so this
                 * is inert during normal motion in both editions and is never exposed
                 * to assistive technology alongside the floating reveal box.
                 *
                 * It is rendered unconditionally because two separate CSS rules need
                 * it: the 'always' touch layout, and the reduced-motion fallback. The
                 * floating box is display:none under reduced motion, so this is what
                 * keeps the media reachable there.
                 *
                 * Videos are always click-to-play with preload="none": an autoplay
                 * video downloads in full even while display:none (Chrome, Firefox).
                 * view.js turns the 'always' stack into the silent looping layer only
                 * on touch screens, while on screen and without reduced motion.
                 */
                ?>
                <?php if ( '' !== $kh_cr_item['meta'] ) : ?><span class="kh-cr-meta"><?php echo wp_kses_post( $kh_cr_item['meta'] ); ?></span>
                <?php endif; ?><div class="kh-cr-mobile-stack-media">
                    <?php if ( preg_match( '/\.(mp4|webm|mov|ogg)(\?|$)/i', $kh_cr_item['mediaUrl'] ) ) : ?>
                        <video src="<?php echo esc_url( $kh_cr_item['mediaUrl'] ); ?>" controls muted playsinline preload="none"></video>
                    <?php else : ?>
                        <img src="<?php echo esc_url( $kh_cr_item['mediaUrl'] ); ?>" alt="<?php echo esc_attr( $kh_cr_safe_alt ); ?>" loading="lazy"<?php echo $kh_cr_stack_img_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above. ?> />
                    <?php endif; ?>
                </div>
            </div>
        <?php endforeach; ?>
    </div>

    <?php echo $kh_cr_resting_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped where built. ?><div class="<?php echo esc_attr( implode( ' ', $kh_cr_box_classes ) ); ?>" style="<?php echo esc_attr( $kh_cr_box_style_vars ); ?>" aria-hidden="true">
        <div class="kh-cr-media-layer kh-cr-layer-1"></div>
        <div class="kh-cr-media-layer kh-cr-layer-2"></div>

        

        <?php
        /*
         * A real button, shown only on the touch Tap to Reveal preview. The box is
         * aria-hidden for pointer users (decorative media); view.js lifts that on
         * touch screens in Tap mode, where this is the visible way to dismiss it.
         */
        ?>
        <button type="button" class="kh-cr-close-btn" aria-label="<?php esc_attr_e( 'Close preview', 'kinetichub' ); ?>">
            <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
        </button>
    </div>
</div>