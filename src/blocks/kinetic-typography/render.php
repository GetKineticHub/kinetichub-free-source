<?php
/**
 * Kinetic Typography - Server Render Logic
 * Version: 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'kinetichub_ty_validate_color_strict' ) ) {
	function kinetichub_ty_validate_color_strict( $color, $default = 'transparent' ) {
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

		if ( preg_match( '/^hsla?\(\s*(360|3[0-5]\d|[12]\d{2}|\d\d?)\s*,\s*(100|[1-9]\d?|0)%\s*,\s*(100|[1-9]\d?|0)%\s*(?:,\s*(0|0?\.\d+|1(\.0+)?)\s*)?\)$/', $color ) ) {
			return $color;
		}

		if ( preg_match( '/^var\(--[a-zA-Z0-9_-]+\)$/', $color ) ) {
			return $color;
		}

		return $default;
	}
}



if ( ! function_exists( 'kinetichub_ty_accent_flags' ) ) {
	/**
	 * Marks which words of each line carry the Accent format.
	 *
	 * The HTML API available from WordPress 6.2 is the Tag Processor, which
	 * walks tags only: text nodes (next_token()) arrived in 6.5. So the content
	 * is cut into tags and text here, and the Tag Processor is used only to read
	 * each span's class list. Words are found exactly as the legacy path finds
	 * them -- tags out, entities decoded, split on whitespace -- and a word is
	 * accented when any part of it sits inside an accent span. That is what
	 * snaps a partial selection to the whole word. Span state carries across
	 * <br>, because a phrase may run over a line break.
	 *
	 * Each word gets 0, or the number of the accent run it belongs to (its
	 * first one, if it touches two). A run is a stretch of accent spans with no
	 * unaccented text between them, so two accents applied separately stay two
	 * decorations with the gap the editor shows, while spans that merely touch
	 * (as editing can leave them) stay one.
	 *
	 * Returns one list of run numbers per line, or null whenever the words
	 * found here do not line up one-to-one with the legacy word list; the block
	 * then renders exactly as it did before the format existed.
	 *
	 * The Rotate format is read by the same walk with its own class: run 1 is
	 * then the rotating slot.
	 *
	 * @param string[] $lines       Content split on <br>.
	 * @param array[]  $lines_words The legacy word list of each line.
	 * @param string   $class_name  The format's span class.
	 * @return array[]|null
	 */
	function kinetichub_ty_accent_flags( $lines, $lines_words, $class_name = 'kh-ty-accent' ) {
		if ( ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
			return null;
		}

		$stack = array();
		$depth = 0;
		$runs  = 0;
		$gap   = true;
		$all   = array();

		foreach ( $lines as $line_index => $line ) {
			// The same script/style removal wp_strip_all_tags() performs.
			$line  = preg_replace( '@<(script|style)[^>]*?>.*?</\\1>@si', '', (string) $line );
			$parts = preg_split( '/(<[^>]*>)/', (string) $line, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY );

			if ( ! is_array( $parts ) ) {
				return null;
			}

			$flags   = array();
			$in_word = false;
			$accent  = 0;

			foreach ( $parts as $part ) {
				if ( '<' === $part[0] && '>' === substr( $part, -1 ) ) {
					if ( preg_match( '#^</\s*span[\s>]#i', $part ) ) {
						if ( $stack ) {
							$depth -= array_pop( $stack );
						}
					} elseif ( preg_match( '#^<span[\s>/]#i', $part ) && '/>' !== substr( $part, -2 ) ) {
						$tag     = new WP_HTML_Tag_Processor( $part );
						$class   = $tag->next_tag() ? $tag->get_attribute( 'class' ) : null;
						$is      = is_string( $class ) && in_array( $class_name, preg_split( '/\s+/', trim( $class ) ), true ) ? 1 : 0;
						$stack[] = $is;

						if ( $is && 0 === $depth && $gap ) {
							++$runs;
							$gap = false;
						}

						$depth += $is;
					}
					continue;
				}

				if ( 0 === $depth ) {
					$gap = true;
				}

				$pieces = preg_split( '/(\s+)/u', wp_specialchars_decode( $part, ENT_QUOTES ), -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY );

				if ( ! is_array( $pieces ) ) {
					return null;
				}

				foreach ( $pieces as $piece ) {
					if ( 1 === preg_match( '/^\s+$/u', $piece ) ) {
						if ( $in_word ) {
							$flags[] = $accent;
							$in_word = false;
							$accent  = 0;
						}
					} else {
						$in_word = true;

						if ( 0 === $accent && $depth > 0 ) {
							$accent = $runs;
						}
					}
				}
			}

			if ( $in_word ) {
				$flags[] = $accent;
			}

			if ( ! isset( $lines_words[ $line_index ] ) || count( $flags ) !== count( $lines_words[ $line_index ] ) ) {
				return null;
			}

			$all[ $line_index ] = $flags;
		}

		return $all;
	}
}

$kh_ty_raw_content = isset( $attributes['content'] ) ? (string) $attributes['content'] : '';

if ( '' === trim( wp_strip_all_tags( $kh_ty_raw_content ) ) ) {
	return;
}

$kh_ty_allowed_tags = array( 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div', 'span' );
$kh_ty_tag_name     = isset( $attributes['tagName'] ) && in_array( (string) $attributes['tagName'], $kh_ty_allowed_tags, true )
	? (string) $attributes['tagName']
	: 'h2';

$kh_ty_anim_list = array( 'reveal', 'blur', 'pop' );


$kh_ty_animation_type = isset( $attributes['animationType'] ) && in_array( (string) $attributes['animationType'], $kh_ty_anim_list, true )
	? (string) $attributes['animationType']
	: 'reveal';

$kh_ty_split_type = isset( $attributes['splitType'] ) && in_array( (string) $attributes['splitType'], array( 'chars', 'words' ), true )
	? (string) $attributes['splitType']
	: 'chars';

$kh_ty_trigger_list = array( 'scroll' );


$kh_ty_trigger = isset( $attributes['trigger'] ) && in_array( (string) $attributes['trigger'], $kh_ty_trigger_list, true )
	? (string) $attributes['trigger']
	: 'scroll';

$kh_ty_direction = isset( $attributes['direction'] ) && in_array( (string) $attributes['direction'], array( 'up', 'down', 'left', 'right' ), true )
	? (string) $attributes['direction']
	: 'up';

$kh_ty_easing_key = isset( $attributes['easing'] ) && in_array( (string) $attributes['easing'], array( 'smooth', 'bouncy', 'snappy' ), true )
	? (string) $attributes['easing']
	: 'smooth';

$kh_ty_easing_map = array(
	'smooth' => 'cubic-bezier(0.23, 1, 0.32, 1)',
	'bouncy' => 'cubic-bezier(0.68, -0.6, 0.32, 1.6)',
	'snappy' => 'cubic-bezier(0.25, 1, 0.5, 1)',
);

$kh_ty_easing = $kh_ty_easing_map[ $kh_ty_easing_key ];

$kh_ty_speed       = max( 0.1, min( 10.0, (float) ( $attributes['speed'] ?? 0.6 ) ) );
$kh_ty_stagger     = max( 0.0, min( 2.0, (float) ( $attributes['stagger'] ?? 0.05 ) ) );
$kh_ty_threshold   = max( 0.0, min( 1.0, (float) ( $attributes['threshold'] ?? 0.2 ) ) );
$kh_ty_perspective = max( 100, min( 5000, (int) ( $attributes['perspective'] ?? 1000 ) ) );
$kh_ty_outline_w   = max( 0, min( 20, (int) ( $attributes['outlineWidth'] ?? 1 ) ) );

$kh_ty_custom_font_size        = isset( $attributes['customFontSize'] ) ? max( 0, min( 300, (int) $attributes['customFontSize'] ) ) : null;
$kh_ty_custom_font_size_mobile = isset( $attributes['customFontSizeMobile'] ) ? max( 0, min( 200, (int) $attributes['customFontSizeMobile'] ) ) : null;
$kh_ty_custom_line_height      = isset( $attributes['customLineHeight'] ) ? max( 0.5, min( 5.0, (float) $attributes['customLineHeight'] ) ) : null;
$kh_ty_custom_line_height_mob  = isset( $attributes['customLineHeightMobile'] ) ? max( 0.5, min( 5.0, (float) $attributes['customLineHeightMobile'] ) ) : null;

$kh_ty_is_reverse          = ! empty( $attributes['reverseOrder'] );
$kh_ty_use_outline         = ! empty( $attributes['useOutline'] );
$kh_ty_hover_glitch        = false;
$kh_ty_floor_reflection    = false;
$kh_ty_aurora_backlight    = false;
$kh_ty_infinite_levitation = false;
$kh_ty_highlight_sweep     = false;
$kh_ty_use_gradient        = false;
$kh_ty_use_glow            = false;
$kh_ty_blend_mode          = 'normal';
$kh_ty_is_random           = false;
$kh_ty_iterations          = '1';
$kh_ty_reset_on_leave      = false;
$kh_ty_trigger_always      = false;
$kh_ty_text_align_mob      = '';



/*
 * The auto-downgrade to word splitting is a guard on how much markup this
 * template emits, so it measures the raw stripped text and nothing else.
 */
$kh_ty_stripped_text = wp_strip_all_tags( $kh_ty_raw_content );

if ( mb_strlen( $kh_ty_stripped_text ) > 500 && 'chars' === $kh_ty_split_type ) {
	$kh_ty_split_type = 'words';
}

$kh_ty_native_font_size_preset = ! empty( $attributes['fontSize'] ) ? sanitize_html_class( $attributes['fontSize'] ) : null;
$kh_ty_native_font_size_custom = ! empty( $attributes['style']['typography']['fontSize'] ) ? (string) $attributes['style']['typography']['fontSize'] : null;
$kh_ty_native_line_height      = ! empty( $attributes['style']['typography']['lineHeight'] ) ? (string) $attributes['style']['typography']['lineHeight'] : null;
$kh_ty_has_native_typo         = ! empty( $kh_ty_native_font_size_preset ) || ! empty( $kh_ty_native_font_size_custom ) || ! empty( $kh_ty_native_line_height );

$kh_ty_lines = preg_split( '/<br\s*\/?>/i', $kh_ty_raw_content );
$kh_ty_lines = is_array( $kh_ty_lines ) ? $kh_ty_lines : array( $kh_ty_raw_content );

/*
 * One semantic pass over the content, reused by the item count, the visual
 * spans and the screen-reader text, so the three can never disagree.
 *
 * Splitting on <br> first is what makes the accessible text correct. Handing
 * the whole string to wp_strip_all_tags() instead deletes the break outright
 * and welds the words either side of it together ("Alpha<br>Beta" read out as
 * "AlphaBeta"); the break is a real word boundary, so it has to become one.
 * All three written forms -- <br>, <br/> and <br /> -- match the pattern.
 *
 * Decoding runs once, here, and is not optional either: the stored content
 * holds entities, so "&amp;" without this step reaches esc_html() still
 * encoded and is escaped a second time into a literal "&amp;" on screen.
 * Every consumer below takes the decoded words and escapes them itself.
 */
$kh_ty_line_to_words = static function ( $kh_ty_line ) {
	$kh_ty_clean_line = wp_specialchars_decode( wp_strip_all_tags( $kh_ty_line ), ENT_QUOTES );
	$kh_ty_words      = preg_split( '/\s+/u', $kh_ty_clean_line, -1, PREG_SPLIT_NO_EMPTY );

	return is_array( $kh_ty_words ) ? $kh_ty_words : array();
};

$kh_ty_lines_words = array_map( $kh_ty_line_to_words, $kh_ty_lines );

/*
 * Accent Words. Content that carries no accent span never reaches the parser,
 * and a parse that finds no accented word is dropped, so such content keeps
 * the legacy output byte for byte: no wrapper, no class, no variable. The
 * words themselves always come from the legacy list above; the parser only
 * adds a flag per word.
 */
$kh_ty_accent_flags = null;
$kh_ty_has_accent   = false;

if ( false !== strpos( $kh_ty_raw_content, 'kh-ty-accent' ) ) {
	$kh_ty_accent_flags = kinetichub_ty_accent_flags( $kh_ty_lines, $kh_ty_lines_words );

	foreach ( (array) $kh_ty_accent_flags as $kh_ty_line_flags ) {
		if ( array_filter( $kh_ty_line_flags ) ) {
			$kh_ty_has_accent = true;
			break;
		}
	}

	if ( ! $kh_ty_has_accent ) {
		$kh_ty_accent_flags = null;
	}
}

/*
 * Rotating Words. The Rotate span marks one slot whose words are phrase 1;
 * the other phrases come from rotatingWords. Only the first marked run is a
 * slot, and it ends at the line it starts on. Without a slot or at least one
 * usable extra phrase, nothing below changes the output. An entrance that
 * replays itself forever (Loop Infinite on Scramble or Plexus) would reset the
 * rotation on every replay, so those blocks keep phrase 1 static.
 */
$kh_ty_rotate_style_list = array( 'slide', 'fade' );
$kh_ty_rotate_max        = 3;


$kh_ty_rot_line   = -1;
$kh_ty_rot_from   = 0;
$kh_ty_rot_to     = -1;
$kh_ty_rot_extras = array();

$kh_ty_rot_blocked = 'infinite' === $kh_ty_iterations && in_array( $kh_ty_animation_type, array( 'scramble', 'plexus' ), true );

if ( ! $kh_ty_rot_blocked && false !== strpos( $kh_ty_raw_content, 'kh-ty-rotate' ) && ! empty( $attributes['rotatingWords'] ) && is_array( $attributes['rotatingWords'] ) ) {
	// The edition's cap counts entries as saved, so FREE shows what its editor shows.
	foreach ( array_slice( array_values( $attributes['rotatingWords'] ), 0, $kh_ty_rotate_max - 1 ) as $kh_ty_phrase ) {
		$kh_ty_phrase = is_string( $kh_ty_phrase ) ? trim( (string) preg_replace( '/\s+/u', ' ', $kh_ty_phrase ) ) : '';

		if ( '' !== $kh_ty_phrase ) {
			$kh_ty_rot_extras[] = $kh_ty_phrase;
		}
	}

	$kh_ty_rotate_flags = $kh_ty_rot_extras ? kinetichub_ty_accent_flags( $kh_ty_lines, $kh_ty_lines_words, 'kh-ty-rotate' ) : null;

	foreach ( (array) $kh_ty_rotate_flags as $kh_ty_line_index => $kh_ty_line_flags ) {
		$kh_ty_first = array_search( 1, $kh_ty_line_flags, true );

		if ( false !== $kh_ty_first ) {
			$kh_ty_rot_line = $kh_ty_line_index;
			$kh_ty_rot_from = $kh_ty_first;
			$kh_ty_rot_to   = $kh_ty_first;

			while ( 1 === ( $kh_ty_line_flags[ $kh_ty_rot_to + 1 ] ?? 0 ) ) {
				++$kh_ty_rot_to;
			}
			break;
		}
	}
}

$kh_ty_has_rotate = $kh_ty_rot_line >= 0;

// Accent and Rotate never nest: words in the slot carry no accent.
if ( $kh_ty_has_rotate && null !== $kh_ty_accent_flags ) {
	for ( $kh_ty_i = $kh_ty_rot_from; $kh_ty_i <= $kh_ty_rot_to; $kh_ty_i++ ) {
		$kh_ty_accent_flags[ $kh_ty_rot_line ][ $kh_ty_i ] = 0;
	}

	$kh_ty_has_accent = false;

	foreach ( $kh_ty_accent_flags as $kh_ty_line_flags ) {
		if ( array_filter( $kh_ty_line_flags ) ) {
			$kh_ty_has_accent = true;
			break;
		}
	}

	if ( ! $kh_ty_has_accent ) {
		$kh_ty_accent_flags = null;
	}
}

// A transition this edition does not offer renders as Slide; the saved value is kept.
$kh_ty_rotate_style = isset( $attributes['rotateStyle'] ) && in_array( (string) $attributes['rotateStyle'], $kh_ty_rotate_style_list, true )
	? (string) $attributes['rotateStyle']
	: 'slide';

$kh_ty_rotate_interval = max( 1.0, min( 10.0, (float) ( $attributes['rotateInterval'] ?? 2.5 ) ) );
$kh_ty_rotate_loop     = ! empty( $attributes['rotateLoop'] );

$kh_ty_accent_style_list = array( 'color', 'underline' );


// A style this edition does not offer renders as Underline; the saved value is kept.
$kh_ty_accent_style = isset( $attributes['accentStyle'] ) && in_array( (string) $attributes['accentStyle'], $kh_ty_accent_style_list, true )
	? (string) $attributes['accentStyle']
	: 'underline';

$kh_ty_accent_animate    = 'color' !== $kh_ty_accent_style && ( ! isset( $attributes['accentAnimate'] ) || ! empty( $attributes['accentAnimate'] ) );
$kh_ty_accent_color      = kinetichub_ty_validate_color_strict( $attributes['accentColor'] ?? '', '' );
$kh_ty_accent_text_color = 'color' !== $kh_ty_accent_style ? kinetichub_ty_validate_color_strict( $attributes['accentTextColor'] ?? '', '' ) : '';

$kh_ty_all_words   = array();
$kh_ty_total_items = 0;

foreach ( $kh_ty_lines_words as $kh_ty_words ) {
	$kh_ty_all_words = array_merge( $kh_ty_all_words, $kh_ty_words );

	if ( 'words' === $kh_ty_split_type ) {
		$kh_ty_total_items += count( $kh_ty_words );
	} else {
		foreach ( $kh_ty_words as $kh_ty_word ) {
			$kh_ty_chars       = preg_split( '//u', $kh_ty_word, -1, PREG_SPLIT_NO_EMPTY );
			$kh_ty_chars       = is_array( $kh_ty_chars ) ? $kh_ty_chars : array();
			$kh_ty_total_items += count( $kh_ty_chars );
		}
	}
}

/*
 * The accessible text is the same words the eye gets, in the same order, joined
 * by the separator the visual markup uses between them -- a space between words
 * and across a <br>. Nothing is read out twice: the visual spans are all
 * aria-hidden, this span is the only thing exposed.
 */
$kh_ty_clean_text = implode( ' ', $kh_ty_all_words );

$kh_ty_max_delay_seconds = ( $kh_ty_total_items > 0 ) ? ( $kh_ty_total_items - 1 ) * $kh_ty_stagger : 0;

$kh_ty_css_vars = array(
	'--kh-ty-speed'     => "{$kh_ty_speed}s",
	'--kh-ty-stagger'   => "{$kh_ty_stagger}s",
	'--kh-ty-easing'    => $kh_ty_easing,
	'--kh-ty-persp'     => "{$kh_ty_perspective}px",
	'--kh-ty-outline-w' => "{$kh_ty_outline_w}px",
	'--kh-ty-max-delay' => "{$kh_ty_max_delay_seconds}s",
);

if ( $kh_ty_custom_font_size || $kh_ty_custom_font_size_mobile || $kh_ty_custom_line_height || $kh_ty_custom_line_height_mob ) {
	if ( $kh_ty_custom_font_size ) {
		$kh_ty_css_vars['--kh-ty-fs-desk'] = "{$kh_ty_custom_font_size}px";
	}
	if ( $kh_ty_custom_font_size_mobile ) {
		$kh_ty_css_vars['--kh-ty-fs-mob'] = "{$kh_ty_custom_font_size_mobile}px";
	}
	if ( $kh_ty_custom_line_height ) {
		$kh_ty_css_vars['--kh-ty-lh-desk'] = (string) $kh_ty_custom_line_height;
	}
	if ( $kh_ty_custom_line_height_mob ) {
		$kh_ty_css_vars['--kh-ty-lh-mob'] = (string) $kh_ty_custom_line_height_mob;
	}
}



if ( $kh_ty_has_accent ) {
	if ( '' !== $kh_ty_accent_color ) {
		$kh_ty_css_vars['--kh-ty-accent-c'] = $kh_ty_accent_color;
	}
	if ( '' !== $kh_ty_accent_text_color ) {
		$kh_ty_css_vars['--kh-ty-accent-text'] = $kh_ty_accent_text_color;
	}
}

$kh_ty_style_string = '';

foreach ( $kh_ty_css_vars as $kh_ty_key => $kh_ty_val ) {
	if ( preg_match( '/^--kh-ty-[a-z0-9-]+$/', $kh_ty_key ) ) {
		$kh_ty_style_string .= $kh_ty_key . ': ' . esc_attr( $kh_ty_val ) . '; ';
	}
}

$kh_ty_has_custom_typo = ! empty( $kh_ty_custom_font_size ) || ! empty( $kh_ty_custom_font_size_mobile ) || ! empty( $kh_ty_custom_line_height ) || ! empty( $kh_ty_custom_line_height_mob );

/*
 * Custom typography owns one PROPERTY at one BREAKPOINT, never both of either.
 *
 * The aggregate class below used to carry the CSS for font-size and
 * line-height together, so setting a custom size alone also declared
 * line-height against a custom property that was never defined -- the
 * declaration is invalid at computed-value time, resolves to unset, and the
 * theme's line-height is lost to a control the author never touched. One flag
 * per property per breakpoint keeps each declaration out of the stylesheet
 * until the value behind it actually exists; the untouched property simply has
 * no rule and stays exactly where it was.
 *
 * The breakpoint split matters for the same reason: the desktop rule is not
 * media-scoped, so a mobile-only value must not emit it.
 *
 * Mobile falling back to a desktop CUSTOM value needs no rule of its own --
 * the unscoped desktop declaration already applies at every width, and the
 * mobile rule (equal specificity, later in the file) only overrides it when a
 * mobile value was set.
 *
 * The native marker is INDEPENDENT of the custom one. WordPress typography is
 * applied to the wrapper, and `.kh-ty-text-content` is an h1/h2/... with its
 * own theme typography, so the native rule is what forwards a native value to
 * the inner element at all. Emitting it only when no custom control was
 * touched meant one custom property silently dropped the native value on the
 * OTHER property. Both markers are emitted on their own condition; the
 * stylesheet orders the native baseline before the custom overrides.
 *
 * Must stay identical to the editor's own class list.
 */
$kh_ty_classes = array(
	'kh-ty-master-typography',
	'kh-ty-safe-render',
	'kh-ty-ready',
	$kh_ty_has_native_typo ? 'kh-ty-has-native-typo' : '',
	$kh_ty_has_custom_typo ? 'kh-ty-has-custom-typo' : '',
	! empty( $kh_ty_custom_font_size ) ? 'kh-ty-has-custom-font-size' : '',
	! empty( $kh_ty_custom_font_size_mobile ) ? 'kh-ty-has-custom-font-size-mobile' : '',
	! empty( $kh_ty_custom_line_height ) ? 'kh-ty-has-custom-line-height' : '',
	! empty( $kh_ty_custom_line_height_mob ) ? 'kh-ty-has-custom-line-height-mobile' : '',
	"kh-ty-anim-{$kh_ty_animation_type}",
	"kh-ty-trig-{$kh_ty_trigger}",
	"kh-ty-split-{$kh_ty_split_type}",
	"kh-ty-dir-{$kh_ty_direction}",
	// Easing Mode travels as a class (style.scss): its cubic-bezier() value is
	// dropped from the wrapper style by safecss_filter_attr(). Smooth is the
	// stylesheet fallback and needs none, so those blocks are unchanged.
	'smooth' !== $kh_ty_easing_key ? "kh-ty-ease-{$kh_ty_easing_key}" : '',
	$kh_ty_use_outline ? 'kh-ty-has-outline' : '',
	$kh_ty_is_reverse ? 'kh-ty-rev' : '',
	$kh_ty_has_accent ? "kh-ty-accent-{$kh_ty_accent_style}" : '',
	$kh_ty_has_accent && $kh_ty_accent_animate ? 'kh-ty-accent-animate' : '',
	$kh_ty_has_accent && '' !== $kh_ty_accent_text_color ? 'kh-ty-has-accent-text' : '',
	$kh_ty_has_rotate ? 'kh-ty-has-rotate' : '',
	$kh_ty_has_rotate ? "kh-ty-rotate-{$kh_ty_rotate_style}" : '',
);



$kh_ty_classes = array_filter( array_map( 'sanitize_html_class', $kh_ty_classes ) );

$kh_ty_data_attrs = array(
	'class'          => implode( ' ', $kh_ty_classes ),
	'style'          => trim( $kh_ty_style_string ),
	'data-trigger'   => $kh_ty_trigger,
	'data-speed'     => (string) $kh_ty_speed,
	'data-threshold' => (string) $kh_ty_threshold,
	'data-anim-type' => $kh_ty_animation_type,
);

if ( $kh_ty_has_rotate ) {
	$kh_ty_data_attrs['data-rot-interval'] = (string) $kh_ty_rotate_interval;
	$kh_ty_data_attrs['data-rot-loop']     = $kh_ty_rotate_loop ? 'true' : 'false';
}



$kh_ty_wrapper_attrs     = get_block_wrapper_attributes( $kh_ty_data_attrs );
$kh_ty_html_spans        = '';
$kh_ty_global_item_count = 0;

foreach ( $kh_ty_lines_words as $kh_ty_line_index => $kh_ty_words ) {
	/*
	 * Each accent run gets one wrapper OUTSIDE the .kh-ty-word boxes
	 * (Reveal clips those), holding the spaces between them too, so the
	 * decoration is one continuous line. It never crosses a <br>. It carries
	 * no aria-hidden: the visual container already hides it, and every
	 * span[aria-hidden] rule in the stylesheet is an animation rule.
	 */
	$kh_ty_line_accent = $kh_ty_accent_flags[ $kh_ty_line_index ] ?? array();
	$kh_ty_accent_open = false;

	foreach ( $kh_ty_words as $kh_ty_word_index => $kh_ty_word ) {
		if ( '' === $kh_ty_word ) {
			continue;
		}

		/*
		 * The rotating slot is one inline grid whose phrases share a single
		 * cell, so it is always as large as its largest phrase and rotation
		 * never moves the text around it. Phrase 1 is split like any other
		 * words and plays the entrance; the others are plain text, hidden
		 * until view.js rotates them in. None of the slot's own spans carries
		 * aria-hidden (the span[aria-hidden] rules are animation rules); the
		 * visual container already hides them from assistive technology.
		 */
		$kh_ty_in_slot = $kh_ty_line_index === $kh_ty_rot_line && $kh_ty_word_index >= $kh_ty_rot_from && $kh_ty_word_index <= $kh_ty_rot_to;

		if ( $kh_ty_in_slot && $kh_ty_word_index === $kh_ty_rot_from ) {
			$kh_ty_html_spans .= '<span class="kh-ty-rot-slot"><span class="kh-ty-rot-phrase kh-ty-rot-first">';
		}

		if ( ! $kh_ty_accent_open && ! empty( $kh_ty_line_accent[ $kh_ty_word_index ] ) ) {
			$kh_ty_html_spans .= '<span class="kh-ty-accent">';
			$kh_ty_accent_open = true;
		}

		$kh_ty_html_spans .= '<span class="kh-ty-word" dir="auto">';

		if ( 'words' === $kh_ty_split_type ) {
			$kh_ty_delay_index = $kh_ty_is_reverse ? ( $kh_ty_total_items - 1 - $kh_ty_global_item_count ) : $kh_ty_global_item_count;

			

			$kh_ty_html_spans .= sprintf(
				'<span class="kh-ty-item" data-delay="%1$s" aria-hidden="true">%2$s</span>',
				esc_attr( sprintf( '%.4fs', $kh_ty_delay_index * $kh_ty_stagger ) ),
				esc_html( $kh_ty_word )
			);

			++$kh_ty_global_item_count;
		} else {
			$kh_ty_chars = preg_split( '//u', $kh_ty_word, -1, PREG_SPLIT_NO_EMPTY );
			$kh_ty_chars = is_array( $kh_ty_chars ) ? $kh_ty_chars : array();

			foreach ( $kh_ty_chars as $kh_ty_char ) {
				$kh_ty_delay_index = $kh_ty_is_reverse ? ( $kh_ty_total_items - 1 - $kh_ty_global_item_count ) : $kh_ty_global_item_count;

				

				$kh_ty_html_spans .= sprintf(
					'<span class="kh-ty-item" data-delay="%1$s" aria-hidden="true">%2$s</span>',
					esc_attr( sprintf( '%.4fs', $kh_ty_delay_index * $kh_ty_stagger ) ),
					esc_html( $kh_ty_char )
				);

				++$kh_ty_global_item_count;
			}
		}

		$kh_ty_html_spans .= '</span>';

		if ( $kh_ty_accent_open && ( $kh_ty_line_accent[ $kh_ty_word_index + 1 ] ?? 0 ) !== $kh_ty_line_accent[ $kh_ty_word_index ] ) {
			$kh_ty_html_spans .= '</span>';
			$kh_ty_accent_open = false;
		}

		if ( $kh_ty_in_slot && $kh_ty_word_index === $kh_ty_rot_to ) {
			$kh_ty_html_spans .= '</span>';

			foreach ( $kh_ty_rot_extras as $kh_ty_phrase ) {
				$kh_ty_html_spans .= '<span class="kh-ty-rot-phrase kh-ty-rot-extra" dir="auto"><span class="kh-ty-rot-text">' . esc_html( $kh_ty_phrase ) . '</span></span>';
			}

			$kh_ty_html_spans .= '</span>';
		}

		if ( $kh_ty_word_index < count( $kh_ty_words ) - 1 ) {
			$kh_ty_html_spans .= '&#32;';
		}
	}

	if ( $kh_ty_line_index < count( $kh_ty_lines_words ) - 1 ) {
		$kh_ty_html_spans .= '<br aria-hidden="true">';
	}
}

$kh_ty_inner_allowed_html = array(
	'span' => array(
		'class'       => true,
		'dir'         => true,
		'data-delay'  => true,
		'aria-hidden' => true,
	),
	'br' => array(
		'aria-hidden' => true,
	),
);

$kh_ty_allowed_output = array(
	'div' => array(
		'class'          => true,
		'id'             => true,
		'style'          => true,
		'data-trigger'   => true,
		'data-speed'     => true,
		'data-threshold' => true,
		'data-anim-type' => true,
	),
	'span' => array(
		'class'       => true,
		'dir'         => true,
		'data-delay'  => true,
		'aria-hidden' => true,
	),
	'br' => array(
		'aria-hidden' => true,
	),
	'h1' => array( 'class' => true, 'id' => true ),
	'h2' => array( 'class' => true, 'id' => true ),
	'h3' => array( 'class' => true, 'id' => true ),
	'h4' => array( 'class' => true, 'id' => true ),
	'h5' => array( 'class' => true, 'id' => true ),
	'h6' => array( 'class' => true, 'id' => true ),
	'p'  => array( 'class' => true ),
);

if ( $kh_ty_has_rotate ) {
	$kh_ty_allowed_output['div']['data-rot-interval'] = true;
	$kh_ty_allowed_output['div']['data-rot-loop']     = true;
	$kh_ty_allowed_output['button']                   = array(
		'type'              => true,
		'class'             => true,
		'aria-label'        => true,
		'data-label-pause'  => true,
		'data-label-resume' => true,
	);
}



/*
 * Pause/Resume for the rotation: its own small row at the block's inline-end
 * edge, outside the heading and outside the headline's line, so it never
 * moves the text or its alignment. The row sits below the headline, except
 * with Floor Reflection, which paints directly below the heading: there it
 * sits above. It stays invisible (its space kept, so showing it never shifts
 * the layout) until view.js starts a rotation; without JavaScript or with
 * reduced motion nothing rotates and it is never shown.
 */
$kh_ty_rot_toggle = '';

if ( $kh_ty_has_rotate ) {
	$kh_ty_rot_toggle = sprintf(
		'<button type="button" class="kh-ty-rot-toggle" aria-label="%1$s" data-label-pause="%1$s" data-label-resume="%2$s"></button>',
		esc_attr__( 'Pause rotating words', 'kinetichub' ),
		esc_attr__( 'Resume rotating words', 'kinetichub' )
	);
}

$kh_ty_rot_toggle_above = '' !== $kh_ty_rot_toggle && $kh_ty_floor_reflection;

ob_start();
?>
<div <?php echo wp_kses_data( $kh_ty_wrapper_attrs ); ?>>
<?php echo $kh_ty_rot_toggle_above ? wp_kses( $kh_ty_rot_toggle, $kh_ty_allowed_output ) : ''; ?>
	<div class="kh-ty-text-wrapper">
		

		<<?php echo esc_html( $kh_ty_tag_name ); ?> class="kh-ty-text-content">
			<span class="screen-reader-text kh-ty-screen-reader-text"><?php echo esc_html( $kh_ty_clean_text ); ?></span>
			<span class="kh-ty-visual-text" aria-hidden="true"><?php echo wp_kses( $kh_ty_html_spans, $kh_ty_inner_allowed_html ); ?></span>
		</<?php echo esc_html( $kh_ty_tag_name ); ?>>
	</div>
<?php echo $kh_ty_rot_toggle_above ? '' : wp_kses( $kh_ty_rot_toggle, $kh_ty_allowed_output ); ?>

	
</div>
<?php

$kh_ty_output = ob_get_clean();

if ( is_string( $kh_ty_output ) ) {
	$kh_ty_output = preg_replace( '/>\s+</', '><', trim( $kh_ty_output ) );
	$kh_ty_output = is_string( $kh_ty_output ) ? $kh_ty_output : '';
}

echo wp_kses( $kh_ty_output, $kh_ty_allowed_output );