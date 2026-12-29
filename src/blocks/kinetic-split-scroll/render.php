<?php
/**
 * Kinetic Split Scroll - Server Render Logic
 * Version: 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

if ( ! function_exists( 'kinetichub_ss_validate_color_strict' ) ) {
    function kinetichub_ss_validate_color_strict( $color, $default = 'transparent' ) {
        $color = is_string( $color ) ? trim( $color ) : '';
        if ( '' === $color ) return $default;
        if ( preg_match( '/^#([A-Fa-f0-9]{3}){1,2}([A-Fa-f0-9]{2})?$/', $color ) ) return $color;
        if ( preg_match( '/^rgba?\(\s*(25[0-5]|2[0-4]\d|1\d{1,2}|\d\d?)\s*,\s*(25[0-5]|2[0-4]\d|1\d{1,2}|\d\d?)\s*,\s*(25[0-5]|2[0-4]\d|1\d{1,2}|\d\d?)\s*(?:,\s*(0|0?\.\d+|1(\.0+)?)\s*)?\)$/', $color ) ) return $color;
        if ( preg_match( '/^hsla?\(\s*(\d+)\s*,\s*(\d+%)\s*,\s*(\d+%)\s*(?:,\s*(0|0?\.\d+|1(\.0+)?)\s*)?\)$/', $color ) ) return $color;
        if ( preg_match( '/^var\(--[a-zA-Z0-9_-]+\)$/', $color ) ) return $color;
        return $default;
    }
}

if ( ! function_exists( 'kinetichub_ss_get_media_url' ) ) {
    function kinetichub_ss_get_media_url( $item, $image_size ) {
        $kh_ss_item = is_array( $item ) ? $item : array();
        if ( isset( $kh_ss_item['sizes'][ $image_size ]['url'] ) ) {
            return (string) $kh_ss_item['sizes'][ $image_size ]['url'];
        }
        return ! empty( $kh_ss_item['url'] ) ? (string) $kh_ss_item['url'] : '';
    }
}

if ( ! function_exists( 'kinetichub_ss_is_video_item' ) ) {
    /*
     * One answer to "is this item a video", for the markup and for the motion
     * control alike. The type recorded when the item was added wins; items
     * saved before 1.3.0 carry none, so the attachment's own MIME type decides
     * next, and only an item with neither falls back to the file extension -
     * read from the URL path, so a query string no longer hides an .mp4, and
     * covering the video formats WordPress uploads (iPhone .mov included).
     */
    function kinetichub_ss_is_video_item( $item, $url ) {
        $kh_ss_item = is_array( $item ) ? $item : array();
        $kh_ss_type = isset( $kh_ss_item['type'] ) ? (string) $kh_ss_item['type'] : '';

        if ( 'video' === $kh_ss_type ) {
            return true;
        }
        if ( 'image' === $kh_ss_type ) {
            return false;
        }

        $kh_ss_id = isset( $kh_ss_item['id'] ) ? absint( $kh_ss_item['id'] ) : 0;
        if ( $kh_ss_id ) {
            $kh_ss_mime = (string) get_post_mime_type( $kh_ss_id );
            if ( 0 === strpos( $kh_ss_mime, 'video/' ) ) {
                return true;
            }
            if ( 0 === strpos( $kh_ss_mime, 'image/' ) ) {
                return false;
            }
        }

        $kh_ss_path = (string) wp_parse_url( (string) $url, PHP_URL_PATH );
        return (bool) preg_match( '/\.(mp4|m4v|webm|ogv|ogg|mov)$/i', $kh_ss_path );
    }
}

if ( ! function_exists( 'kinetichub_ss_get_media_alt' ) ) {
    /*
     * The block has no alt field of its own; the alt it stored was a copy of
     * the Media Library's, taken when the item was added. The library's
     * current alt therefore comes first, so a later fix there reaches the
     * page, then that stored copy. With neither the image is decorative and
     * renders alt="" - never a placeholder word a screen reader would read
     * out as if it described the picture.
     */
    function kinetichub_ss_get_media_alt( $item ) {
        $kh_ss_item = is_array( $item ) ? $item : array();
        $kh_ss_id   = isset( $kh_ss_item['id'] ) ? absint( $kh_ss_item['id'] ) : 0;

        if ( $kh_ss_id ) {
            $kh_ss_library_alt = get_post_meta( $kh_ss_id, '_wp_attachment_image_alt', true );
            if ( is_string( $kh_ss_library_alt ) && '' !== trim( $kh_ss_library_alt ) ) {
                return sanitize_text_field( $kh_ss_library_alt );
            }
        }

        return ! empty( $kh_ss_item['alt'] ) && is_string( $kh_ss_item['alt'] ) ? sanitize_text_field( $kh_ss_item['alt'] ) : '';
    }
}

if ( ! function_exists( 'kinetichub_ss_render_media_tag' ) ) {
    function kinetichub_ss_render_media_tag( $url, $alt, $loading, $is_video ) {
        $kh_ss_safe_url = esc_url( $url );
        $kh_ss_safe_alt = esc_attr( $alt );
        if ( $is_video ) {
            /*
             * No autoplay attribute by design. Markup having been parsed is not proof
             * that a working pause control exists, so playback is started by view.js
             * only once this instance has proven its control. Without JS, or with the
             * control missing, the video stays static instead of moving uncontrollably.
             */
            return sprintf( '<video src="%1$s" loop muted playsinline aria-hidden="true"></video>', $kh_ss_safe_url );
        }
        return sprintf( '<img src="%1$s" alt="%2$s" loading="%3$s" decoding="async" />', $kh_ss_safe_url, $kh_ss_safe_alt, esc_attr( $loading ) );
    }
}

$kh_ss_raw_content = isset( $content ) ? (string) $content : '';
$kh_ss_media_items = ! empty( $attributes['mediaItems'] ) && is_array( $attributes['mediaItems'] ) ? $attributes['mediaItems'] : array();

if ( empty( $kh_ss_media_items ) && '' === trim( wp_strip_all_tags( $kh_ss_raw_content ) ) ) {
    return;
}

$kh_ss_align_list       = array( 'full', 'wide', 'center', 'left', 'right', '' );
$kh_ss_raw_align        = $attributes['align'] ?? '';
$kh_ss_align            = in_array( $kh_ss_raw_align, $kh_ss_align_list, true ) ? $kh_ss_raw_align : '';

$kh_ss_pinned_side_list = array( 'left', 'right' );
$kh_ss_pinned_side      = in_array( $attributes['pinnedSide'] ?? '', $kh_ss_pinned_side_list, true ) ? $attributes['pinnedSide'] : 'left';

$kh_ss_col_ratio_list   = array( '50/50', '40/60', '60/40' );
$kh_ss_column_ratio     = in_array( $attributes['columnRatio'] ?? '', $kh_ss_col_ratio_list, true ) ? $attributes['columnRatio'] : '50/50';

$kh_ss_stack_list       = array( 'media-first', 'text-first' );
$kh_ss_stack_on_mobile  = in_array( $attributes['stackOnMobile'] ?? '', $kh_ss_stack_list, true ) ? $attributes['stackOnMobile'] : 'media-first';

$kh_ss_image_size_list  = array( 'full', 'large', 'medium' );
$kh_ss_image_size       = in_array( $attributes['imageSize'] ?? '', $kh_ss_image_size_list, true ) ? $attributes['imageSize'] : 'large';

$kh_ss_fit_list         = array( 'cover', 'contain', 'fill' );
$kh_ss_object_fit       = in_array( $attributes['objectFit'] ?? '', $kh_ss_fit_list, true ) ? $attributes['objectFit'] : 'cover';

$kh_ss_pos_list         = array( 'center', 'top', 'bottom', 'left', 'right' );
$kh_ss_object_position  = in_array( $attributes['objectPosition'] ?? '', $kh_ss_pos_list, true ) ? $attributes['objectPosition'] : 'center';

// FREE: indicator limited to line/none
$kh_ss_indicator_list   = array( 'line', 'none' );

$kh_ss_indicator_type   = in_array( $attributes['indicatorType'] ?? '', $kh_ss_indicator_list, true ) ? $attributes['indicatorType'] : 'line';

// FREE: media shape always default
$kh_ss_media_shape = 'default';


// FREE: text effect limited to none/fade-up
$kh_ss_text_fx_list     = array( 'none', 'fade-up' );

$kh_ss_text_effect      = in_array( $attributes['textEffect'] ?? '', $kh_ss_text_fx_list, true ) ? $attributes['textEffect'] : 'none';

// FREE: swap transition always fade
$kh_ss_swap_transition = 'fade';


// FREE: shadow style always soft
$kh_ss_shadow_style = 'soft';


$kh_ss_sticky_offset    = max( 0, min( 200, (int) ( $attributes['stickyOffset'] ?? 0 ) ) );
$kh_ss_overlay_opacity  = max( 0.0, min( 1.0, (float) ( $attributes['overlayOpacity'] ?? 0 ) ) );

$kh_ss_pinned_bg_color = kinetichub_ss_validate_color_strict( $attributes['pinnedBgColor'] ?? '', 'transparent' );
$kh_ss_accent_color    = kinetichub_ss_validate_color_strict( $attributes['accentColor'] ?? '', 'var(--kh-accent, #10b981)' );
$kh_ss_overlay_tint    = kinetichub_ss_validate_color_strict( $attributes['overlayTint'] ?? '', '#000000' );

$kh_ss_enable_sticky_mob = ! empty( $attributes['enableStickyMobile'] );
$kh_ss_enable_smart_swap = ! empty( $attributes['enableSmartSwap'] );
$kh_ss_enable_snap       = ! empty( $attributes['enableSnap'] );

// Section Sync (1.3.0). Proportional stays the default, so every block saved
// before it keeps the even split it always had.
$kh_ss_section_sync = 'sections' === ( $attributes['syncMode'] ?? '' );

$kh_ss_section_len_list    = array( 'auto', 'short', 'screen', 'tall' );
$kh_ss_section_len         = in_array( $attributes['sectionLength'] ?? '', $kh_ss_section_len_list, true ) ? $attributes['sectionLength'] : 'auto';
$kh_ss_section_len_mobile  = in_array( $attributes['sectionLengthMobile'] ?? '', $kh_ss_section_len_list, true ) ? $attributes['sectionLengthMobile'] : 'auto';

// Section Arrival (1.4.0). Natural stays the default and adds nothing, so every
// block saved before it renders exactly as it did. Stack into Place belongs to
// Section Sync; under Proportional the stored value is kept and ignored.
$kh_ss_arrival_stack = $kh_ss_section_sync && 'stack' === ( $attributes['arrival'] ?? '' );

// Stage Caption (1.3.0). Off unless chosen.
$kh_ss_caption_display_list = array( 'none', 'counter', 'caption', 'both' );
$kh_ss_caption_display      = in_array( $attributes['captionDisplay'] ?? '', $kh_ss_caption_display_list, true ) ? $attributes['captionDisplay'] : 'none';

// FREE: caption style limited to minimal/label
$kh_ss_caption_style_list = array( 'minimal', 'label' );

$kh_ss_caption_style = in_array( $attributes['captionStyle'] ?? '', $kh_ss_caption_style_list, true ) ? $attributes['captionStyle'] : 'minimal';

$kh_ss_show_counter = in_array( $kh_ss_caption_display, array( 'counter', 'both' ), true );
$kh_ss_show_caption = in_array( $kh_ss_caption_display, array( 'caption', 'both' ), true );

// FREE defaults for PRO-only booleans
$kh_ss_dots_interactive  = false;
$kh_ss_inner_parallax    = false;
$kh_ss_ambient_glow      = false;
$kh_ss_bg_morphing       = false;
$kh_ss_enable_ken_burns  = false;
$kh_ss_hide_mobile       = false;
$kh_ss_hide_desktop      = false;
$kh_ss_container_shadow  = false;

// FREE defaults for PRO-only color/number values
$kh_ss_glow_color      = 'rgba(16, 185, 129, 0.6)';
$kh_ss_glow_spread     = 40;
$kh_ss_bg_morph_start  = 'transparent';
$kh_ss_bg_morph_end    = 'transparent';
$kh_ss_shadow_color           = '';
$kh_ss_hover_shadow_color     = '';
$kh_ss_shadow_softness        = '';
$kh_ss_mobile_shadow_softness = '';
$kh_ss_shadow_opacity         = '';
$kh_ss_hover_shadow_opacity   = '';



$kh_ss_max_items = 3;


$kh_ss_left_width  = '50%';
$kh_ss_right_width = '50%';

if ( '40/60' === $kh_ss_column_ratio ) {
    $kh_ss_left_width  = '40%';
    $kh_ss_right_width = '60%';
} elseif ( '60/40' === $kh_ss_column_ratio ) {
    $kh_ss_left_width  = '60%';
    $kh_ss_right_width = '40%';
}

$kh_ss_pinned_width = ( 'left' === $kh_ss_pinned_side ) ? $kh_ss_left_width : $kh_ss_right_width;
$kh_ss_scroll_width = ( 'left' === $kh_ss_pinned_side ) ? $kh_ss_right_width : $kh_ss_left_width;

$kh_ss_media_items = array_slice( $kh_ss_media_items, 0, $kh_ss_max_items );
$kh_ss_media_items = array_map( static function ( $item ) { return is_array( $item ) ? $item : (array) $item; }, $kh_ss_media_items );

/*
 * A motion control is emitted only for an instance that can actually produce
 * automatic continuous motion. Video presence is decided by the renderer's own
 * definition - the same extension test kinetichub_ss_render_media_tag() applies -
 * so the markup and the control can never disagree about what is a video.
 */
$kh_ss_has_video = false;

foreach ( $kh_ss_media_items as $kh_ss_probe_item ) {
    if ( kinetichub_ss_is_video_item( $kh_ss_probe_item, kinetichub_ss_get_media_url( $kh_ss_probe_item, $kh_ss_image_size ) ) ) {
        $kh_ss_has_video = true;
        break;
    }
}

$kh_ss_has_motion_control = $kh_ss_has_video;



$kh_ss_css_vars = sprintf(
    '--kh-ss-pin-w: %1$s; --kh-ss-scroll-w: %2$s; --kh-ss-offset: %3$dpx; --kh-ss-fit: %4$s; --kh-ss-pos: %5$s; --kh-ss-tint: %6$s; --kh-ss-tint-op: %7$s; --kh-ss-accent: %8$s; --kh-ss-dir: %9$s; --kh-ss-mob-dir: %10$s; --kh-ss-pin-bg: %11$s;',
    $kh_ss_pinned_width,
    $kh_ss_scroll_width,
    $kh_ss_sticky_offset,
    $kh_ss_object_fit,
    $kh_ss_object_position,
    $kh_ss_overlay_tint,
    (string) $kh_ss_overlay_opacity,
    $kh_ss_accent_color,
    ( 'left' === $kh_ss_pinned_side ) ? 'row' : 'row-reverse',
    ( 'media-first' === $kh_ss_stack_on_mobile ) ? 'column' : 'column-reverse',
    $kh_ss_pinned_bg_color
);



$kh_ss_classes = array_filter(
    array(
        'kh-ss-wrapper',
        'full' === $kh_ss_align ? 'alignfull' : '',
        'wide' === $kh_ss_align ? 'alignwide' : '',
        'text-fx-' . $kh_ss_text_effect,
        'swap-trans-' . $kh_ss_swap_transition,
        $kh_ss_enable_snap ? 'has-scroll-snap' : '',
        $kh_ss_enable_sticky_mob ? 'has-mobile-sticky' : '',
        $kh_ss_has_motion_control ? 'kh-ss-has-motion-control' : '',
    )
);

if ( $kh_ss_section_sync ) {
    $kh_ss_classes[] = 'is-section-sync';
    if ( 'auto' !== $kh_ss_section_len ) {
        $kh_ss_classes[] = 'sec-len-' . $kh_ss_section_len;
    }
    if ( 'auto' !== $kh_ss_section_len_mobile ) {
        $kh_ss_classes[] = 'sec-len-mob-' . $kh_ss_section_len_mobile;
    }
    if ( $kh_ss_arrival_stack ) {
        $kh_ss_classes[] = 'has-arrival-stack';
    }
}

$kh_ss_stage_caption      = ( $kh_ss_show_counter || $kh_ss_show_caption ) && ! empty( $kh_ss_media_items );
$kh_ss_stage_caption_html = '';

if ( $kh_ss_stage_caption ) {
    $kh_ss_classes[] = 'has-stage-caption';

    // The first media is the one on screen before the runtime takes over.
    $kh_ss_first_caption = $kh_ss_show_caption && isset( $kh_ss_media_items[0]['caption'] ) && is_string( $kh_ss_media_items[0]['caption'] )
        ? sanitize_text_field( $kh_ss_media_items[0]['caption'] )
        : '';

    $kh_ss_stage_class = 'kh-ss-stage-caption kh-ss-caption-style-' . $kh_ss_caption_style;
    if ( ! $kh_ss_show_counter && '' === $kh_ss_first_caption ) {
        $kh_ss_stage_class .= ' is-empty';
    }

    $kh_ss_stage_caption_html = sprintf(
        '<div class="%1$s" data-display="%2$s" aria-hidden="true"><span class="kh-ss-caption-inner">',
        esc_attr( $kh_ss_stage_class ),
        esc_attr( $kh_ss_caption_display )
    );

    if ( $kh_ss_show_counter ) {
        $kh_ss_stage_caption_html .= sprintf(
            '<span class="kh-ss-caption-count"><span class="kh-ss-caption-current">01</span><span class="kh-ss-caption-sep">/</span><span class="kh-ss-caption-total">%s</span></span>',
            esc_html( str_pad( (string) count( $kh_ss_media_items ), 2, '0', STR_PAD_LEFT ) )
        );
    }

    if ( $kh_ss_show_caption ) {
        $kh_ss_stage_caption_html .= sprintf(
            '<span class="kh-ss-caption-text%1$s">%2$s</span>',
            '' === $kh_ss_first_caption ? ' is-empty' : '',
            esc_html( $kh_ss_first_caption )
        );
    }

    $kh_ss_stage_caption_html .= '</span></div>';
}



$kh_ss_wrapper_attrs = get_block_wrapper_attributes(
    array(
        'class'                 => implode( ' ', $kh_ss_classes ),
        'style'                 => $kh_ss_css_vars,
        'data-shape'            => $kh_ss_media_shape,
        'data-offset'           => (string) $kh_ss_sticky_offset,
        'data-sticky-mobile'    => $kh_ss_enable_sticky_mob ? 'true' : 'false',
        'data-parallax'         => $kh_ss_inner_parallax ? 'true' : 'false',
        'data-dots-interactive' => $kh_ss_dots_interactive ? 'true' : 'false',
        'data-bg-morph'         => $kh_ss_bg_morphing ? 'true' : 'false',
        'role'                  => 'region',
        'aria-label'            => __( 'Scrollable Media Section', 'kinetichub' ),
    )
);

$kh_ss_indicator_class = 'kh-ss-indicator-wrap pos-' . sanitize_html_class( $kh_ss_pinned_side );
if ( 'percentage' === $kh_ss_indicator_type ) {
    $kh_ss_indicator_class .= ' has-percentage';
}
if ( 'dots' === $kh_ss_indicator_type ) {
    $kh_ss_indicator_class .= ' has-dots';
}

$kh_ss_allowed_media_tags = array(
    'img'   => array( 'src' => true, 'alt' => true, 'loading' => true, 'decoding' => true ),
    'video' => array( 'src' => true, 'loop' => true, 'muted' => true, 'playsinline' => true, 'aria-hidden' => true ),
);
?>

<div <?php echo $kh_ss_wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
    <?php if ( $kh_ss_has_motion_control ) : ?>
        <?php
        /*
         * One control per instance, placed as a direct child of the wrapper rather
         * than inside .kh-ss-pinned-col - non-sticky mobile hides that column and the
         * sole control has to stay reachable there too. Both labels are rendered here
         * so the runtime swaps between translated strings.
         */
        ?>
        <div class="kh-ss-motion-control pos-<?php echo esc_attr( sanitize_html_class( $kh_ss_pinned_side ) ); ?>">
            <button
                type="button"
                class="kh-ss-motion-toggle"
                aria-pressed="false"
                aria-label="<?php echo esc_attr__( 'Pause section motion', 'kinetichub' ); ?>"
                data-label-pause="<?php echo esc_attr__( 'Pause section motion', 'kinetichub' ); ?>"
                data-label-resume="<?php echo esc_attr__( 'Resume section motion', 'kinetichub' ); ?>"
            >
                <svg class="kh-ss-motion-glyph kh-ss-motion-glyph-pause" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect></svg>
                <svg class="kh-ss-motion-glyph kh-ss-motion-glyph-play" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10-6.5a1 1 0 0 0 0-1.7l-10-6.5A1 1 0 0 0 8 5.5Z"></path></svg>
            </button>
        </div>
    <?php endif; ?>

    <div class="kh-ss-pinned-col">
        

        <div class="kh-ss-media-inner">
            <?php foreach ( $kh_ss_media_items as $kh_ss_index => $kh_ss_item ) : ?>
                <?php
                $kh_ss_safe_alt  = kinetichub_ss_get_media_alt( $kh_ss_item );
                $kh_ss_media_url = kinetichub_ss_get_media_url( $kh_ss_item, $kh_ss_image_size );
                $kh_ss_caption   = $kh_ss_show_caption && isset( $kh_ss_item['caption'] ) && is_string( $kh_ss_item['caption'] ) ? sanitize_text_field( $kh_ss_item['caption'] ) : '';
                ?>
                <div class="kh-ss-media-layer <?php echo esc_attr( 0 === $kh_ss_index ? 'is-active' : '' ); ?>" data-index="<?php echo esc_attr( $kh_ss_index ); ?>">
                    <?php
                    echo wp_kses(
                        kinetichub_ss_render_media_tag(
                            $kh_ss_media_url,
                            $kh_ss_safe_alt,
                            0 === $kh_ss_index ? 'eager' : 'lazy',
                            kinetichub_ss_is_video_item( $kh_ss_item, $kh_ss_media_url )
                        ),
                        $kh_ss_allowed_media_tags
                    );

                    /*
                     * The caption a reader sees is drawn by the stage caption, which is
                     * aria-hidden because it shows one caption at a time. This copy is the
                     * one assistive technology reads, kept with its own media. Echoed from
                     * inside this block so a layer without one is byte-identical to 1.2.0.
                     */
                    if ( '' !== $kh_ss_caption ) {
                        echo '<span class="kh-ss-sr-only kh-ss-layer-caption">' . esc_html( $kh_ss_caption ) . '</span>';
                    }
                    ?>
                </div>
            <?php endforeach; ?>
            <div class="kh-ss-overlay-tint" aria-hidden="true"></div>
        </div>

        <?php
        // Built above from escaped parts; empty unless Stage Caption is on, so the
        // markup of a block without it is byte-identical to 1.2.0.
        echo $kh_ss_stage_caption_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        if ( 'none' !== $kh_ss_indicator_type && count( $kh_ss_media_items ) > 0 ) :
            ?>
            <div class="<?php echo esc_attr( $kh_ss_indicator_class ); ?>">
                <?php if ( 'line' === $kh_ss_indicator_type ) : ?>
                    <div class="kh-ss-progress-line" aria-hidden="true"><div class="kh-ss-progress-fill"></div></div>
                <?php endif; ?>
                
            </div>
        <?php endif; ?>
    </div>

    <div
        class="kh-ss-scroll-col"
        data-smartswap="<?php echo esc_attr( $kh_ss_enable_smart_swap ? 'true' : 'false' ); ?>"
        data-texteffect="<?php echo esc_attr( $kh_ss_text_effect ); ?>"
        data-mediacount="<?php echo esc_attr( count( $kh_ss_media_items ) ); ?>"
    >
        <?php echo $kh_ss_raw_content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Rendered InnerBlocks markup must be preserved; individual blocks are responsible for escaping their output. ?>
    </div>
</div>
