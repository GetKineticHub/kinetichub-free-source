<?php
/**
 * Kinetic Image Hotspot - Server Render Logic
 *
 * One DOM structure for every preset and width; the editor canvas in
 * index.js draws the same classes and custom properties from
 * hotspot-model.js, which mirrors every decision made here:
 *
 *   div.kh-hs                        wrapper: preset, active-state, marker-size, callout-width
 *                                    and Smart Addon classes
 *     div.kh-hs-stage                grid; row 1 is the image, row 2 holds a docked (compact) callout
 *       div.kh-hs-media              the image box every percentage refers to
 *         img.kh-hs-img
 *       button.kh-hs-marker          one per hotspot, in list order, placed over the image cell
 *       div.kh-hs-callout[hidden]    that hotspot's callout, directly after its marker
 *       ...
 *       div.kh-hs-tour               Guided Tour only: Start tour, then Previous / Next / End
 *       div.kh-hs-rail               Mobile Card Rail only: every hotspot again, as a card
 *       ul.kh-hs-legend              Linked Legend only: a button per hotspot, last in the stage
 *
 * Optional callout parts are printed through output points on the existing
 * template lines (kinetichub_hs_callout_body()), each only when the hotspot
 * has that part, so a callout without them keeps its markup byte for byte.
 *
 * Mobile Card Rail (FREE, off by default): a block that turns it on also
 * prints a row of cards after the last callout, one per hotspot, built by
 * the same content builder as the callouts, so a card carries its hotspot's
 * content and style exactly. The stylesheet shows the row only while the
 * block is under 540px wide, and the view script then leaves the callouts
 * closed and selects cards instead; at any width one of the two is not
 * displayed at all, so it is neither announced nor reachable with the
 * keyboard. A block without the rail prints none of this.
 *
 * Linked Legend (FREE, off by default): a block that turns it on ends the
 * stage with a list of its shown hotspots, one button each, numbered as the
 * markers count them and named by their titles. The view script opens a
 * hotspot from its entry and marks the open hotspot's entry, through the
 * same open state the markers and cards use. The entries are only buttons:
 * the content stays in the callouts and cards. Without scripting the list
 * is not shown, as every callout is then listed under the image anyway. A
 * block without the legend prints none of this.
 *
 * Guided Tour (FREE, off by default): a block that turns it on prints a bar
 * after the last callout -- under the image on the page -- with a Start tour
 * button, and the Previous / Next / End controls the view script shows once
 * the tour starts. The steps are the shown hotspots in list order; the tour
 * opens each through the same open state markers, cards and entries use, so
 * it has no content or selection of its own. Without scripting the bar is
 * not shown. A block without the tour prints none of this.
 *
 * Image stage (FREE, Natural by default): Cover or Contain show the image
 * in a frame of a chosen shape (kinetichub_hs_stage()). The markup stays the
 * same; the wrapper gets a fit class, the stage the shapes as custom
 * properties, and the stylesheet draws the image and projects every marker
 * and callout onto it, so hotspots stay on their spot in the photograph. A
 * marker a shape crops away is marked (is-off-crop, is-off-crop-narrow) and
 * not displayed in that shape: it is neither seen, nor reachable with the
 * keyboard, nor able to widen the page. Its hotspot stays in the HTML, in a
 * Linked Legend and a Mobile Card Rail, and opens as a docked callout under
 * the image. A Natural block prints none of this.
 *
 * Icon markers (FREE): the Icon marker type draws one glyph from an internal
 * whitelist (kinetichub_hs_icons()) -- the hotspot's own icon, else the
 * block's markerIcon -- as inline SVG. No other SVG is ever printed.
 *
 * Marker labels (FREE): a shown hotspot with a label prints it, and its
 * optional subtitle, inside its marker button after the face, hidden from
 * assistive technology -- the marker's name starts with the same words --
 * so a click on a label is a click on its marker and there is nothing new
 * to select. The block gets kh-hs-labels and its label style's class; the
 * stylesheet places each label beside its marker and gives way to the
 * narrow layout under 540px. A block without labels prints none of this.
 *
 * Each callout follows its own marker in the source, so the reading and Tab
 * order is marker, then its content, then the next marker -- the disclosure
 * pattern. Markers and callouts are absolutely placed in the image's grid
 * cell, so `left` / `top` percentages measure the image itself however the
 * block is sized. Coordinates are stored as percentages and written as
 * custom properties; no pixel position exists anywhere.
 *
 * Everything is in the HTML: the image, every marker as a real <button>,
 * every title, description and link. Callouts start `hidden` and the view
 * script opens them; a visitor without scripting gets every callout shown as
 * a list under the image (style.scss, `scripting: none`).
 *
 * DOM IDs come from wp_unique_id() per render, so a duplicated block -- which
 * repeats every stored hotspot ID -- never repeats a DOM ID. A card's IDs end
 * in "-card", so they never repeat its callout's either.
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$attributes = isset( $attributes ) && is_array( $attributes ) ? $attributes : array();

if ( ! function_exists( 'kinetichub_hs_icons' ) ) {
	/**
	 * The Icon marker's whitelist: name => one compound path on a 24px grid,
	 * filled with currentColor (even-odd). Drawn for this block; a stored name
	 * that is not a key here reads as unset, so nothing else is ever printed.
	 * The first entry is the default. Mirrors MARKER_ICONS in icons.js, path
	 * for path.
	 *
	 * @return array
	 */
	function kinetichub_hs_icons() {
		return array(
			'pin'    => 'M12 22.6C12 22.6 4.4 15.7 4.4 9.7A7.6 7.6 0 0 1 19.6 9.7C19.6 15.7 12 22.6 12 22.6ZM12 6.8A2.9 2.9 0 1 0 12 12.6A2.9 2.9 0 1 0 12 6.8Z',
			'home'   => 'M12 2.6L1.8 11.4H4.6V21.2H9.8V15.4H14.2V21.2H19.4V11.4H22.2Z',
			'tag'    => 'M2.8 4.2A1.4 1.4 0 0 1 4.2 2.8H11.2L21.6 13.2L13.2 21.6L2.8 11.2ZM7.6 5.5A2.1 2.1 0 1 0 7.6 9.7A2.1 2.1 0 1 0 7.6 5.5Z',
			'star'   => 'M12 2.5L14.59 9.34L21.89 9.69L16.18 14.26L18.11 21.31L12 17.3L5.89 21.31L7.82 14.26L2.11 9.69L9.41 9.34Z',
			'heart'  => 'M12 21.2C12 21.2 2.2 15.2 2.2 8.7A5.2 5.2 0 0 1 12 6.2A5.2 5.2 0 0 1 21.8 8.7C21.8 15.2 12 21.2 12 21.2Z',
			'camera' => 'M2.2 8.6A2.1 2.1 0 0 1 4.3 6.5H7.4L9 3.8H15L16.6 6.5H19.7A2.1 2.1 0 0 1 21.8 8.6V18.1A2.1 2.1 0 0 1 19.7 20.2H4.3A2.1 2.1 0 0 1 2.2 18.1ZM12 8.7A4.6 4.6 0 1 0 12 17.9A4.6 4.6 0 1 0 12 8.7ZM12 10.8A2.5 2.5 0 1 0 12 15.8A2.5 2.5 0 1 0 12 10.8Z',
			'food'   => 'M3.8 2.4H5.6V8.1H6.9V2.4H8.7V8.1H10V2.4H11.8V9A3.6 3.6 0 0 1 8.8 12.6V21.6H6.8V12.6A3.6 3.6 0 0 1 3.8 9ZM19.6 2.4C16.6 3.1 14.6 6.7 14.6 11.1V14.6H17.2V21.6H19.6Z',
			'bed'    => 'M1.8 4.6H4.4V13.4H22.2V20.2H19.6V17.8H4.4V20.2H1.8ZM5.6 10.3A2 2 0 0 1 7.6 8.3H8.1A2 2 0 0 1 10.1 10.3V12.2H5.6ZM11.4 8.3H18.6A3.6 3.6 0 0 1 22.2 11.9V12.2H11.4Z',
			'car'    => 'M4.2 10.6L5.9 6.1A2.2 2.2 0 0 1 8 4.6H16A2.2 2.2 0 0 1 18.1 6.1L19.8 10.6A2.3 2.3 0 0 1 21.8 12.9V18H19.8V19.7A1.5 1.5 0 0 1 16.8 19.7V18H7.2V19.7A1.5 1.5 0 0 1 4.2 19.7V18H2.2V12.9A2.3 2.3 0 0 1 4.2 10.6ZM6.6 10.4L7.7 7.3A1 1 0 0 1 8.6 6.7H15.4A1 1 0 0 1 16.3 7.3L17.4 10.4ZM6.4 12.8A1.5 1.5 0 1 0 6.4 15.8A1.5 1.5 0 1 0 6.4 12.8ZM17.6 12.8A1.5 1.5 0 1 0 17.6 15.8A1.5 1.5 0 1 0 17.6 12.8Z',
			'leaf'   => 'M21 2.8C11.2 2.8 4.2 7.5 4.2 14.6C4.2 16.4 4.8 18 5.8 19.2L3.4 21.6L4.8 23L7.2 20.6C8.5 21.6 10.2 22.1 12 22.1C18.6 22.1 21 14.6 21 2.8ZM7.9 18.3C10.3 14.4 13 11.4 17 8.6L18 10C14.2 12.7 11.6 15.5 9.4 19.2Z',
			'bolt'   => 'M14 1.6L4.2 13.6H10.9L9.6 22.4L19.8 10H13.1Z',
			'gear'   => 'M8.71 5.37L9.74 2.05L14.26 2.05L15.29 5.37L14.37 4.99L17.44 3.37L20.63 6.56L19.01 9.63L18.63 8.71L21.95 9.74L21.95 14.26L18.63 15.29L19.01 14.37L20.63 17.44L17.44 20.63L14.37 19.01L15.29 18.63L14.26 21.95L9.74 21.95L8.71 18.63L9.63 19.01L6.56 20.63L3.37 17.44L4.99 14.37L5.37 15.29L2.05 14.26L2.05 9.74L5.37 8.71L4.99 9.63L3.37 6.56L6.56 3.37L9.63 4.99ZM12 8.7A3.3 3.3 0 1 0 12 15.3A3.3 3.3 0 1 0 12 8.7Z',
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_options' ) ) {
	/**
	 * The values this build offers. Mirrors the lists in hotspot-model.js.
	 *
	 * A preset is a style key: its entry names the marker style and active
	 * treatment used while the block's own are unset, and style.scss holds its
	 * tokens. A preset only one edition offers is added here (and in
	 * hotspot-model.js) inside that edition's build markers.
	 *
	 * @return array
	 */
	function kinetichub_hs_options() {
		return array(
			'presets'   => array(
				'clean-editorial'  => array(
					'marker' => 'dot',
					'active' => 'halo',
				),
				'dark-glass'       => array(
					'marker' => 'pulse',
					'active' => 'invert',
				),
				'product-features' => array(
					'marker' => 'number',
					'active' => 'grow',
				),
				'technical'        => array(
					'marker' => 'plus',
					'active' => 'invert',
				),
				
			),
			// A stored preset this build does not offer reads as its nearest relative. Inert where it is offered.
			'fallbacks' => array(
				'cinematic-glass' => 'dark-glass',
			),
			'markers'   => array( 'dot', 'pulse', 'number', 'plus', 'info', 'icon' ),
			// Icon markers' glyphs (kinetichub_hs_icons(), the first is the default) and marker label styles.
			'icons'     => array_keys( kinetichub_hs_icons() ),
			'labels'    => array( 'floating', 'minimal', 'outline' ),
			'sizes'     => array( 'small', 'medium', 'large' ),
			'active'    => array( 'halo', 'grow', 'invert' ),
			'widths'    => array( 'narrow', 'standard', 'wide' ),
			// Smart Addon choices; the first entry of each list is its default.
			'discovery' => array( 'subtle', 'standard' ),
			
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_pick' ) ) {
	/**
	 * A stored choice when the list offers it, otherwise the list's first
	 * (default) entry. Mirrors pick() in hotspot-model.js.
	 *
	 * @param mixed $value   Stored value.
	 * @param array $allowed Offered values, default first.
	 * @return string
	 */
	function kinetichub_hs_pick( $value, $allowed ) {
		return is_string( $value ) && in_array( $value, $allowed, true ) ? $value : $allowed[0];
	}
}

if ( ! function_exists( 'kinetichub_hs_validate_color' ) ) {
	/**
	 * Strict colour validation: hex, rgb(a), hsl(a) or a var() reference.
	 * Mirrors validateColor() in hotspot-model.js.
	 *
	 * @param mixed $color Raw colour.
	 * @return string The colour, or '' when it is not one of those forms.
	 */
	function kinetichub_hs_validate_color( $color ) {
		$color = is_string( $color ) ? trim( $color ) : '';

		if ( '' === $color ) {
			return '';
		}

		$channel = '(25[0-5]|2[0-4]\d|1\d{1,2}|\d\d?)';
		$alpha   = '(?:,\s*(0|0?\.\d+|1(\.0+)?)\s*)?';

		$patterns = array(
			'/^#([A-Fa-f0-9]{3}){1,2}([A-Fa-f0-9]{2})?$/',
			'/^rgba?\(\s*' . $channel . '\s*,\s*' . $channel . '\s*,\s*' . $channel . '\s*' . $alpha . '\)$/',
			'/^hsla?\(\s*(\d+)\s*,\s*(\d+)%\s*,\s*(\d+)%\s*' . $alpha . '\)$/',
			'/^var\(--[A-Za-z0-9_-]+\)$/',
		);

		foreach ( $patterns as $pattern ) {
			if ( preg_match( $pattern, $color ) ) {
				return $color;
			}
		}

		return '';
	}
}

if ( ! function_exists( 'kinetichub_hs_contrast_color' ) ) {
	/**
	 * The glyph colour for a marker filled with $color: near-black on light
	 * colours, white otherwise. Only hex can be read; anything else gets
	 * white. Mirrors contrastColor() in hotspot-model.js.
	 *
	 * @param string $color Validated colour.
	 * @return string
	 */
	function kinetichub_hs_contrast_color( $color ) {
		if ( ! preg_match( '/^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})([A-Fa-f0-9]{2})?$/', $color, $match ) ) {
			return '#ffffff';
		}

		$hex = $match[1];

		if ( 3 === strlen( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}

		$channels = array();

		foreach ( array( 0, 2, 4 ) as $offset ) {
			$value      = hexdec( substr( $hex, $offset, 2 ) ) / 255;
			$channels[] = $value <= 0.03928 ? $value / 12.92 : pow( ( $value + 0.055 ) / 1.055, 2.4 );
		}

		$luminance = 0.2126 * $channels[0] + 0.7152 * $channels[1] + 0.0722 * $channels[2];

		// Contrast against white vs against #111827 (luminance 0.0119).
		return ( $luminance + 0.05 ) / 0.0619 > 1.05 / ( $luminance + 0.05 ) ? '#111827' : '#ffffff';
	}
}

if ( ! function_exists( 'kinetichub_hs_clamp_percent' ) ) {
	/**
	 * A stored coordinate: clamped to 0..100 and rounded to one decimal.
	 * Mirrors clampPercent() in hotspot-model.js.
	 *
	 * @param mixed $value    Raw coordinate.
	 * @param float $fallback Used when the value is not numeric.
	 * @return float
	 */
	function kinetichub_hs_clamp_percent( $value, $fallback = 50.0 ) {
		if ( is_string( $value ) ) {
			$value = trim( $value );
		}

		if ( ! is_numeric( $value ) ) {
			return (float) $fallback;
		}

		return round( max( 0.0, min( 100.0, (float) $value ) ) * 10 ) / 10;
	}
}

if ( ! function_exists( 'kinetichub_hs_format_number' ) ) {
	/**
	 * A coordinate as the editor writes it: at most one decimal, no trailing zero.
	 *
	 * @param float $value Number.
	 * @return string
	 */
	function kinetichub_hs_format_number( $value ) {
		return rtrim( rtrim( number_format( (float) $value, 1, '.', '' ), '0' ), '.' );
	}
}

/*
 * Image geometry: where a stored image point is drawn in the box the image
 * is shown in. Mirrors geometry.js, which documents the coordinate spaces
 * and every rule; each function here repeats its twin's arithmetic in the
 * same order, so both compute the same values. The stylesheet draws the
 * image and places the markers; the server uses these only to decide which
 * markers a cropped image hides (kinetichub_hs_stage()).
 */
if ( ! function_exists( 'kinetichub_hs_aspect_ratio' ) ) {
	/**
	 * Width divided by height. Mirrors aspectRatio().
	 *
	 * @param mixed $width  Width.
	 * @param mixed $height Height.
	 * @return float The ratio, or 0 when either is not a positive finite number.
	 */
	function kinetichub_hs_aspect_ratio( $width, $height ) {
		$is_ratio = function ( $value ) {
			return ( is_int( $value ) || is_float( $value ) ) && is_finite( (float) $value ) && $value > 0;
		};

		return $is_ratio( $width ) && $is_ratio( $height ) ? (float) $width / (float) $height : 0.0;
	}
}

if ( ! function_exists( 'kinetichub_hs_image_plane' ) ) {
	/**
	 * Where the whole image sits in its frame, in frame percentages. Mirrors
	 * imagePlane(): natural (or an unknown ratio or fit) is the frame itself;
	 * cover fills the frame and crops, contain fits inside it; the focal
	 * point shares out the leftover space as CSS object-position does.
	 *
	 * @param string $fit         'natural', 'cover' or 'contain'.
	 * @param mixed  $image_ratio Natural image width / height.
	 * @param mixed  $frame_ratio Frame width / height.
	 * @param mixed  $focal_x     Focal point X, image percent (default 50).
	 * @param mixed  $focal_y     Focal point Y, image percent (default 50).
	 * @return array { x, y, width, height } as floats.
	 */
	function kinetichub_hs_image_plane( $fit, $image_ratio, $frame_ratio, $focal_x = 50, $focal_y = 50 ) {
		// A ratio over 1 is itself when it is a positive finite number, otherwise 0 (unknown).
		$image_ratio = kinetichub_hs_aspect_ratio( $image_ratio, 1 );
		$frame_ratio = kinetichub_hs_aspect_ratio( $frame_ratio, 1 );

		if ( ( 'cover' !== $fit && 'contain' !== $fit ) || 0.0 === $image_ratio || 0.0 === $frame_ratio ) {
			return array(
				'x'      => 0.0,
				'y'      => 0.0,
				'width'  => 100.0,
				'height' => 100.0,
			);
		}

		$focal = function ( $value ) {
			return ( is_int( $value ) || is_float( $value ) ) && is_finite( (float) $value ) ? max( 0.0, min( 100.0, (float) $value ) ) : 50.0;
		};

		$fills_width = 'cover' === $fit ? $image_ratio <= $frame_ratio : $image_ratio > $frame_ratio;
		$width       = $fills_width ? 100.0 : 100 * $image_ratio / $frame_ratio;
		$height      = $fills_width ? 100 * $frame_ratio / $image_ratio : 100.0;

		return array(
			'x'      => ( 100 - $width ) * ( $focal( $focal_x ) / 100 ),
			'y'      => ( 100 - $height ) * ( $focal( $focal_y ) / 100 ),
			'width'  => $width,
			'height' => $height,
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_image_to_frame' ) ) {
	/**
	 * Where an image point is drawn in the frame, in frame percentages
	 * (outside 0-100 when cropped away). Mirrors imageToFrame().
	 *
	 * @param array $plane kinetichub_hs_image_plane() result.
	 * @param float $x     Image X, percent.
	 * @param float $y     Image Y, percent.
	 * @return array { x, y } as floats.
	 */
	function kinetichub_hs_image_to_frame( $plane, $x, $y ) {
		return array(
			'x' => $plane['x'] + (float) $x * ( $plane['width'] / 100 ),
			'y' => $plane['y'] + (float) $y * ( $plane['height'] / 100 ),
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_is_off_crop' ) ) {
	/**
	 * Whether an image point is cropped out of the frame. A point on the
	 * frame's edge is in view. Mirrors isOffCrop() and its EDGE_TOLERANCE.
	 *
	 * @param array $plane kinetichub_hs_image_plane() result.
	 * @param float $x     Image X, percent.
	 * @param float $y     Image Y, percent.
	 * @return bool
	 */
	function kinetichub_hs_is_off_crop( $plane, $x, $y ) {
		$point     = kinetichub_hs_image_to_frame( $plane, $x, $y );
		$tolerance = 1e-9;

		return $point['x'] < -$tolerance
			|| $point['x'] > 100 + $tolerance
			|| $point['y'] < -$tolerance
			|| $point['y'] > 100 + $tolerance;
	}
}

if ( ! function_exists( 'kinetichub_hs_stage_ratios' ) ) {
	/**
	 * The frame shapes an image stage offers, width : height, from widest to
	 * tallest. Mirrors STAGE_RATIOS in hotspot-model.js.
	 *
	 * @return array Key => array( width, height ).
	 */
	function kinetichub_hs_stage_ratios() {
		return array(
			'21:9' => array( 21, 9 ),
			'16:9' => array( 16, 9 ),
			'3:2'  => array( 3, 2 ),
			'4:3'  => array( 4, 3 ),
			'1:1'  => array( 1, 1 ),
			'4:5'  => array( 4, 5 ),
			'3:4'  => array( 3, 4 ),
			'2:3'  => array( 2, 3 ),
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_image_size' ) ) {
	/**
	 * The natural size of the image the block shows: the attachment's full
	 * size, as wp_get_attachment_image() prints it, or the stored dimensions
	 * when the attachment is gone. Mirrors the image size the editor reads.
	 *
	 * @param array $image Normalized image.
	 * @return array array( width, height ); 0 where unknown.
	 */
	function kinetichub_hs_image_size( $image ) {
		if ( $image['id'] > 0 && wp_attachment_is_image( $image['id'] ) ) {
			$source = wp_get_attachment_image_src( $image['id'], 'full' );

			if ( is_array( $source ) && ! empty( $source[1] ) && ! empty( $source[2] ) ) {
				return array( absint( $source[1] ), absint( $source[2] ) );
			}
		}

		return array( $image['width'], $image['height'] );
	}
}

if ( ! function_exists( 'kinetichub_hs_stage' ) ) {
	/**
	 * The image stage. Mirrors resolveStage() in hotspot-model.js.
	 *
	 * Natural (the default, an unknown fit, or an image whose size is not
	 * known) changes nothing: no class, no custom property, the natural
	 * plane, so the block prints exactly what it always printed.
	 *
	 * Cover and Contain draw the image in a frame of the chosen shape -- a
	 * ratio, so the crop is the same at every width -- and optionally a
	 * second shape while the block is under 540px wide: another ratio, or
	 * 'original', the image's own shape, which shows all of it. The
	 * stylesheet draws it from custom properties on the stage: --kh-hs-ir
	 * (the image's shape), --kh-hs-iw (its width, which the block asks for
	 * where its container shrinks to fit, as a Natural image does),
	 * --kh-hs-ratio and --kh-hs-ratio-n (the frame's) and, for Cover, the
	 * focal point. The planes are the same geometry in
	 * numbers, which decide the markers each shape crops away.
	 *
	 * @param array $attributes   Block attributes.
	 * @param int   $image_width  The image's natural width.
	 * @param int   $image_height The image's natural height.
	 * @return array { staged, class, style (declarations), plane, plane_narrow }.
	 */
	function kinetichub_hs_stage( $attributes, $image_width, $image_height ) {
		$fit         = kinetichub_hs_pick( $attributes['imageFit'] ?? '', array( 'natural', 'cover', 'contain' ) );
		$image_ratio = kinetichub_hs_aspect_ratio( $image_width, $image_height );

		if ( 'natural' === $fit || 0.0 === $image_ratio ) {
			return array(
				'staged'       => false,
				'class'        => '',
				'style'        => array(),
				'plane'        => kinetichub_hs_image_plane( 'natural', 0, 0 ),
				'plane_narrow' => kinetichub_hs_image_plane( 'natural', 0, 0 ),
			);
		}

		$ratios       = kinetichub_hs_stage_ratios();
		$ratio        = isset( $attributes['stageRatio'] ) && is_string( $attributes['stageRatio'] ) && isset( $ratios[ $attributes['stageRatio'] ] ) ? $attributes['stageRatio'] : '16:9';
		$frame_ratio  = $ratios[ $ratio ][0] / $ratios[ $ratio ][1];
		$narrow_ratio = $frame_ratio;
		$image_shape  = sprintf( '%1$d / %2$d', $image_width, $image_height );
		$style        = array(
			'--kh-hs-ir: ' . $image_shape . ';',
			sprintf( '--kh-hs-iw: %dpx;', $image_width ),
			sprintf( '--kh-hs-ratio: %1$d / %2$d;', $ratios[ $ratio ][0], $ratios[ $ratio ][1] ),
		);
		$narrow       = isset( $attributes['stageRatioNarrow'] ) && is_string( $attributes['stageRatioNarrow'] ) ? $attributes['stageRatioNarrow'] : '';

		// A narrow shape is written only when it differs from the wide one.
		if ( 'original' === $narrow ) {
			$narrow_ratio = $image_ratio;
			$style[]      = '--kh-hs-ratio-n: ' . $image_shape . ';';
		} elseif ( isset( $ratios[ $narrow ] ) && $narrow !== $ratio ) {
			$narrow_ratio = $ratios[ $narrow ][0] / $ratios[ $narrow ][1];
			$style[]      = sprintf( '--kh-hs-ratio-n: %1$d / %2$d;', $ratios[ $narrow ][0], $ratios[ $narrow ][1] );
		}

		// The focal point (fractions 0-1, as FocalPointPicker stores it) only steers a crop; Contain always centres.
		$focal_x = 50;
		$focal_y = 50;
		$stored  = $attributes['focalPoint'] ?? null;

		if ( 'cover' === $fit && is_array( $stored ) && ( array_key_exists( 'x', $stored ) || array_key_exists( 'y', $stored ) ) ) {
			$unit = function ( $value ) {
				return ( is_int( $value ) || is_float( $value ) ) && is_finite( (float) $value ) ? max( 0.0, min( 1.0, (float) $value ) ) : 0.5;
			};
			$x    = $unit( $stored['x'] ?? null );
			$y    = $unit( $stored['y'] ?? null );

			$focal_x = $x * 100;
			$focal_y = $y * 100;
			$style[] = '--kh-hs-focal-x: ' . kinetichub_hs_format_unit( $x ) . ';';
			$style[] = '--kh-hs-focal-y: ' . kinetichub_hs_format_unit( $y ) . ';';
		}

		return array(
			'staged'       => true,
			'class'        => 'kh-hs-fit-' . $fit,
			'style'        => $style,
			'plane'        => kinetichub_hs_image_plane( $fit, $image_ratio, $frame_ratio, $focal_x, $focal_y ),
			'plane_narrow' => kinetichub_hs_image_plane( $fit, $image_ratio, $narrow_ratio, $focal_x, $focal_y ),
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_format_unit' ) ) {
	/**
	 * A 0-1 fraction as the stage's custom properties write it: at most four
	 * decimals, no trailing zero. Mirrors formatUnit() in hotspot-model.js.
	 *
	 * @param float $value Fraction.
	 * @return string
	 */
	function kinetichub_hs_format_unit( $value ) {
		return rtrim( rtrim( number_format( (float) $value, 4, '.', '' ), '0' ), '.' );
	}
}

if ( ! function_exists( 'kinetichub_hs_normalize_image' ) ) {
	/**
	 * A stored image -- the block's, or a callout's -- as the renderer reads
	 * it, or null when it has neither an attachment ID nor a URL. Mirrors
	 * normalizeImage() in hotspot-model.js.
	 *
	 * `alt` is alternative text written for this use; empty leaves the
	 * Media Library's own alt text in use.
	 *
	 * @param mixed $raw Stored image.
	 * @return array|null
	 */
	function kinetichub_hs_normalize_image( $raw ) {
		$raw   = is_array( $raw ) ? $raw : array();
		$image = array(
			'id'     => isset( $raw['id'] ) ? absint( $raw['id'] ) : 0,
			'url'    => isset( $raw['url'] ) && is_string( $raw['url'] ) ? esc_url_raw( trim( $raw['url'] ) ) : '',
			'width'  => isset( $raw['width'] ) ? absint( $raw['width'] ) : 0,
			'height' => isset( $raw['height'] ) ? absint( $raw['height'] ) : 0,
			'alt'    => isset( $raw['altOverride'] ) && is_string( $raw['altOverride'] ) ? trim( $raw['altOverride'] ) : '',
		);

		return $image['id'] > 0 || '' !== $image['url'] ? $image : null;
	}
}

if ( ! function_exists( 'kinetichub_hs_callout_style' ) ) {
	/**
	 * The callout style overrides as custom-property declarations for the
	 * stage. Each colour is set only when the author picked one; the
	 * stylesheet reads it with the preset's own token as the fallback, so an
	 * unset one leaves the preset in charge. The accent gets a readable
	 * colour to sit on it, and the text colour a hover tint for the close
	 * button. Mirrors resolveDesign() in hotspot-model.js.
	 *
	 * @param array $attributes Block attributes.
	 * @return array Declarations such as "--kh-hs-c-bg: #ffffff;".
	 */
	function kinetichub_hs_callout_style( $attributes ) {
		$properties   = array(
			'calloutBgColor'     => '--kh-hs-c-bg',
			'calloutTextColor'   => '--kh-hs-c-text',
			'calloutTitleColor'  => '--kh-hs-c-title',
			'calloutAccentColor' => '--kh-hs-c-accent',
			'calloutBorderColor' => '--kh-hs-c-line',
		);
		$colors       = array();
		$declarations = array();

		foreach ( $properties as $attribute => $property ) {
			$colors[ $attribute ] = kinetichub_hs_validate_color( $attributes[ $attribute ] ?? '' );

			if ( '' !== $colors[ $attribute ] ) {
				$declarations[] = $property . ': ' . $colors[ $attribute ] . ';';
			}
		}

		if ( '' !== $colors['calloutTextColor'] ) {
			$declarations[] = '--kh-hs-c-hover: color-mix(in srgb, ' . $colors['calloutTextColor'] . ' 12%, transparent);';

			
		}

		if ( '' !== $colors['calloutAccentColor'] ) {
			$declarations[] = '--kh-hs-c-on-accent: ' . kinetichub_hs_contrast_color( $colors['calloutAccentColor'] ) . ';';
		}

		// A whole number of px, 0-32. Only a stored number counts, as in clampRadius().
		$radius = $attributes['calloutRadius'] ?? null;

		if ( ( is_int( $radius ) || is_float( $radius ) ) && is_finite( (float) $radius ) ) {
			$declarations[] = sprintf( '--kh-hs-c-radius: %dpx;', (int) round( max( 0, min( 32, (float) $radius ) ) ) );
		}

		return $declarations;
	}
}

if ( ! function_exists( 'kinetichub_hs_normalize_hotspots' ) ) {
	/**
	 * Every stored hotspot that is an object, normalized. Mirrors
	 * normalizeHotspots() in hotspot-model.js.
	 *
	 * Each gets a `key` unique within the block -- its stored ID, or the ID
	 * plus its position where the ID is missing or repeated -- which the DOM
	 * IDs are built from.
	 *
	 * @param mixed $raw_hotspots Stored attribute.
	 * @param array $options      kinetichub_hs_options().
	 * @return array
	 */
	function kinetichub_hs_normalize_hotspots( $raw_hotspots, $options ) {
		$hotspots = array();

		if ( ! is_array( $raw_hotspots ) ) {
			return $hotspots;
		}

		$seen = array();

		foreach ( array_values( $raw_hotspots ) as $index => $raw ) {
			if ( ! is_array( $raw ) ) {
				continue;
			}

			$id = isset( $raw['id'] ) && is_string( $raw['id'] ) && preg_match( '/^[A-Za-z0-9_-]{1,64}$/', $raw['id'] ) ? $raw['id'] : '';

			$key    = $id;
			$suffix = 0;

			while ( '' === $key || isset( $seen[ $key ] ) ) {
				$key = ( '' !== $id ? $id : 'hs' ) . '-' . $index . ( $suffix > 0 ? '-' . $suffix : '' );
				++$suffix;
			}

			$seen[ $key ] = true;

			$marker = isset( $raw['marker'] ) && is_string( $raw['marker'] ) ? $raw['marker'] : '';
			$size   = isset( $raw['size'] ) && is_string( $raw['size'] ) ? $raw['size'] : '';
			$icon   = isset( $raw['icon'] ) && is_string( $raw['icon'] ) ? $raw['icon'] : '';
			$url    = isset( $raw['url'] ) && is_string( $raw['url'] ) ? esc_url_raw( trim( $raw['url'] ) ) : '';

			$hotspot = array(
				'id'          => $id,
				'key'         => $key,
				'x'           => kinetichub_hs_clamp_percent( $raw['x'] ?? null ),
				'y'           => kinetichub_hs_clamp_percent( $raw['y'] ?? null ),
				'title'       => isset( $raw['title'] ) && is_string( $raw['title'] ) ? trim( $raw['title'] ) : '',
				'description' => isset( $raw['description'] ) && is_string( $raw['description'] ) ? $raw['description'] : '',
				'url'         => $url,
				'link_text'   => isset( $raw['linkText'] ) && is_string( $raw['linkText'] ) ? trim( $raw['linkText'] ) : '',
				'new_tab'     => isset( $raw['newTab'] ) && true === $raw['newTab'],
				'marker'      => in_array( $marker, $options['markers'], true ) ? $marker : '',
				'color'       => kinetichub_hs_validate_color( $raw['color'] ?? '' ),
				'size'        => in_array( $size, $options['sizes'], true ) ? $size : '',
				'icon'        => in_array( $icon, $options['icons'], true ) ? $icon : '',
				'label'       => isset( $raw['label'] ) && is_string( $raw['label'] ) ? trim( $raw['label'] ) : '',
				'label_sub'   => isset( $raw['labelSub'] ) && is_string( $raw['labelSub'] ) ? trim( $raw['labelSub'] ) : '',
			);

			

			$hotspots[] = $hotspot;
		}

		return $hotspots;
	}
}

if ( ! function_exists( 'kinetichub_hs_description_html' ) ) {
	/**
	 * A plain-text description as HTML: paragraphs on blank lines, line
	 * breaks inside them, every line escaped. Mirrors toParagraphs() in
	 * hotspot-model.js.
	 *
	 * @param string $text Plain text.
	 * @return string
	 */
	function kinetichub_hs_description_html( $text ) {
		$text = trim( str_replace( array( "\r\n", "\r" ), "\n", $text ) );
		$html = '';

		foreach ( preg_split( '/\n\s*\n/', $text ) as $paragraph ) {
			$lines = array_map( 'trim', explode( "\n", $paragraph ) );

			if ( '' === implode( '', $lines ) ) {
				continue;
			}

			$html .= '<p>' . implode( '<br />', array_map( 'esc_html', $lines ) ) . '</p>';
		}

		return $html;
	}
}

if ( ! function_exists( 'kinetichub_hs_marker_glyph' ) ) {
	/**
	 * The glyph inside a marker face. Dot and Pulse are drawn by the
	 * stylesheet; the others carry a number or a small inline SVG, so there is
	 * no icon font or runtime. An Icon marker's path comes only from the
	 * whitelist (kinetichub_hs_icons()). Mirrors MarkerGlyph in index.js.
	 *
	 * @param string $type   Marker type.
	 * @param int    $number The hotspot's number.
	 * @param string $icon   An Icon marker's glyph: a kinetichub_hs_icons() key.
	 * @return string
	 */
	function kinetichub_hs_marker_glyph( $type, $number, $icon = '' ) {
		if ( 'icon' === $type ) {
			$icons = kinetichub_hs_icons();
			$path  = isset( $icons[ $icon ] ) ? $icons[ $icon ] : reset( $icons );

			return '<svg class="kh-hs-glyph kh-hs-icon" viewBox="0 0 24 24" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="' . esc_attr( $path ) . '" /></svg>';
		}

		if ( 'number' === $type ) {
			return '<span class="kh-hs-marker-number">' . esc_html( (string) $number ) . '</span>';
		}

		if ( 'plus' === $type ) {
			return '<svg class="kh-hs-glyph" viewBox="0 0 16 16" focusable="false"><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>';
		}

		if ( 'info' === $type ) {
			return '<svg class="kh-hs-glyph" viewBox="0 0 16 16" focusable="false"><circle cx="8" cy="3.9" r="1.45" fill="currentColor" /><path d="M8 7.2v5.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>';
		}

		return '';
	}
}

if ( ! function_exists( 'kinetichub_hs_render_image' ) ) {
	/**
	 * The <img>: from the attachment (srcset, sizes, dimensions and core's
	 * loading optimisation) or, when the attachment is gone, from the stored
	 * URL and dimensions.
	 *
	 * An empty alternative-text override leaves the attachment's own
	 * Media Library alt in place.
	 *
	 * @param array $image Normalized image.
	 * @return string
	 */
	function kinetichub_hs_render_image( $image ) {
		$image_attrs = array(
			'class'    => 'kh-hs-img',
			'decoding' => 'async',
		);

		if ( '' !== $image['alt'] ) {
			$image_attrs['alt'] = $image['alt'];
		}

		if ( $image['id'] > 0 && wp_attachment_is_image( $image['id'] ) ) {
			$image_html = wp_get_attachment_image( $image['id'], 'full', false, $image_attrs );

			if ( '' !== $image_html ) {
				return $image_html;
			}
		}

		if ( '' === $image['url'] ) {
			return '';
		}

		$dimensions = $image['width'] > 0 && $image['height'] > 0
			? sprintf( ' width="%1$d" height="%2$d"', $image['width'], $image['height'] )
			: '';

		return sprintf(
			'<img class="kh-hs-img" src="%1$s" alt="%2$s"%3$s loading="lazy" decoding="async" />',
			esc_url( $image['url'] ),
			esc_attr( $image['alt'] ),
			$dimensions
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_plane_sizes' ) ) {
	/**
	 * A Cover or Contain image's `sizes`, scaled to the plane it is drawn
	 * at. The <img> box is the plane (style.scss IMAGE STAGE): a Cover crop
	 * draws it wider than the frame, Contain narrower. Core's `sizes`
	 * describes the frame (100vw, at most the image's own width), so an
	 * image the page loads at once fetched a file sized for the frame -- a
	 * zoomed crop came out soft -- while the same block further down, lazy
	 * and `sizes="auto"`, fetched one sized for its plane.
	 *
	 * The plane's width is a fixed share of the frame's in each shape (the
	 * shapes are ratios), so it is core's 100vw times that share: the
	 * narrow shape's under 540px of viewport, where the block is surely
	 * narrow; the larger of the two up to 640px, where page gutters may make
	 * it either; the wide shape's above. A Cover share is rounded down and
	 * a Contain share up, to whole vw, so a plane within 1% of the frame
	 * keeps core's value. Only core's own value is replaced: a `sizes` a
	 * theme or plugin filtered stays as it is.
	 *
	 * @param string $image_html  kinetichub_hs_render_image() result.
	 * @param array  $stage       kinetichub_hs_stage() result.
	 * @param int    $image_width The image's natural width (what core's `sizes` names).
	 * @return string The <img>, its `sizes` scaled where that applies.
	 */
	function kinetichub_hs_plane_sizes( $image_html, $stage, $image_width ) {
		// Core's value, after the `auto, ` core adds to an image it lazy-loads outside post content.
		$core = sprintf( '/ sizes="(auto, )?\(max-width: %1$dpx\) 100vw, %1$dpx"/', $image_width );

		if ( ! $stage['staged'] || $image_width <= 0 || ! preg_match( $core, $image_html ) ) {
			return $image_html;
		}

		$share = function ( $plane ) {
			return (int) ( $plane['width'] > 100 ? floor( $plane['width'] ) : ceil( $plane['width'] ) );
		};

		$wide   = $share( $stage['plane'] );
		$narrow = $share( $stage['plane_narrow'] );

		if ( 100 === $wide && 100 === $narrow ) {
			return $image_html;
		}

		$sizes = array();

		if ( $narrow !== $wide ) {
			$sizes[] = sprintf( '(max-width: 539px) %dvw', $narrow );
			$sizes[] = sprintf( '(max-width: 639px) %dvw', max( $wide, $narrow ) );
		}

		$sizes[] = sprintf( '%dvw', $wide );

		return preg_replace( $core, ' sizes="${1}' . implode( ', ', $sizes ) . '"', $image_html, 1 );
	}
}



if ( ! function_exists( 'kinetichub_hs_callout_content' ) ) {
	/**
	 * One hotspot's content as a callout or a card shows it: its text, and
	 * the optional parts kinetichub_hs_callout_body() prints at its output
	 * points -- before the body, before and after the index, after the text,
	 * after the link. Without any part every one is empty and the content is
	 * printed exactly as before parts existed. Mirrors resolveCallout() in
	 * hotspot-model.js and CalloutPreview in index.js.
	 *
	 * A callout and its Mobile Card Rail card are built here from the same
	 * hotspot and differ only in the title's DOM ID (each its own) and in the
	 * picture's `sizes` (see kinetichub_hs_callout_image()).
	 *
	 * @param array  $hotspot  Normalized hotspot.
	 * @param int    $number   Its number among the shown hotspots.
	 * @param string $title_id DOM ID for its title.
	 * @param array  $design   The block's callout width; in PRO also its layout and button style.
	 * @param string $context  'callout' or 'card'.
	 * @return array
	 */
	function kinetichub_hs_callout_content( $hotspot, $number, $title_id, $design, $context = 'callout' ) {
		$content = array(
			'hotspot'      => $hotspot,
			'number'       => $number,
			'title_id'     => $title_id,
			'has_title'    => '' !== $hotspot['title'],
			'description'  => kinetichub_hs_description_html( $hotspot['description'] ),
			'link_text'    => '' !== $hotspot['link_text'] ? $hotspot['link_text'] : __( 'Learn more', 'kinetichub' ),
			// Read after the link text, so a new-tab link says so to screen reader users.
			'new_tab_note' => $hotspot['new_tab'] ? '<span class="kh-hs-sr"> ' . esc_html__( '(opens in a new tab)', 'kinetichub' ) . '</span>' : '',
			'class'        => 'kh-hs-callout',
			'media_outer'  => '',
			'before_index' => '',
			'after_index'  => '',
			'after_text'   => '',
			'after_link'   => '',
		);

		

		return $content;
	}
}

if ( ! function_exists( 'kinetichub_hs_callout_body' ) ) {
	/**
	 * The content's markup: an image-led layout's picture, then the body
	 * with its index, title, text and link, each optional part at its
	 * output point. The template is the one callouts have always printed,
	 * white space included, so a callout's markup is unchanged byte for
	 * byte; a card prints the same.
	 *
	 * @param array $content kinetichub_hs_callout_content() result.
	 * @return string
	 */
	function kinetichub_hs_callout_body( $content ) {
		$hotspot = $content['hotspot'];

		ob_start();
		echo $content['media_outer']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped parts built in kinetichub_hs_callout_content().
		?><div class="kh-hs-callout-body">
					<?php echo $content['before_index']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped parts built in kinetichub_hs_callout_content(). ?><span class="kh-hs-callout-index" aria-hidden="true"><?php echo esc_html( str_pad( (string) $content['number'], 2, '0', STR_PAD_LEFT ) ); ?></span>
					<?php echo $content['after_index']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped parts built in kinetichub_hs_callout_content(). ?><?php if ( $content['has_title'] ) : ?>
						<p class="kh-hs-callout-title" id="<?php echo esc_attr( $content['title_id'] ); ?>"><?php echo esc_html( $hotspot['title'] ); ?></p>
					<?php endif; ?>
					<?php if ( '' !== $content['description'] ) : ?>
						<div class="kh-hs-callout-text"><?php echo $content['description']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Every line escaped in kinetichub_hs_description_html(). ?></div>
					<?php endif; ?>
					<?php echo $content['after_text']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped parts built in kinetichub_hs_callout_content(). ?><?php if ( '' !== $hotspot['url'] ) : ?>
						<a
							class="kh-hs-callout-link"
							href="<?php echo esc_url( $hotspot['url'] ); ?>"
							<?php if ( $content['has_title'] ) : ?>
								aria-describedby="<?php echo esc_attr( $content['title_id'] ); ?>"
							<?php endif; ?>
							<?php if ( $hotspot['new_tab'] ) : ?>
								target="_blank" rel="noopener"
							<?php endif; ?>
						><?php echo esc_html( $content['link_text'] ); ?><svg class="kh-hs-link-arrow" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg><?php echo $content['new_tab_note']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built from esc_html__() in kinetichub_hs_callout_content(). ?></a>
					<?php endif; ?>
				<?php echo $content['after_link']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static markup. ?></div>
		<?php

		// The indentation before the closing tag above is not part of the markup.
		return rtrim( (string) ob_get_clean(), "\t" );
	}
}

if ( ! function_exists( 'kinetichub_hs_rail_card' ) ) {
	/**
	 * A Mobile Card Rail card: the hotspot's content as its callout shows
	 * it, in a group named by the title (or by the marker's name without
	 * one) and described by its place in the row ("2 of 5"). It has no close
	 * button: the row is always there, and Escape returns to the marker.
	 *
	 * A tabindex of -1 lets the view script move focus to the card a marker
	 * selects; it is never a Tab stop. A hotspot with its own marker colour
	 * lends it to the card's selected edge, so card and marker match.
	 *
	 * @param array  $content kinetichub_hs_callout_content() result, built with the card's IDs.
	 * @param string $card_id The card's DOM ID.
	 * @param string $name    The marker's accessible name.
	 * @param int    $total   How many cards the row holds.
	 * @return string
	 */
	function kinetichub_hs_rail_card( $content, $card_id, $name, $total ) {
		$position_id = $card_id . '-pos';
		$color       = $content['hotspot']['color'];

		return sprintf(
			'<div class="%1$s kh-hs-card" id="%2$s" role="group" %3$s aria-describedby="%4$s" tabindex="-1"%5$s><span class="kh-hs-sr" id="%4$s">%6$s</span>%7$s</div>',
			esc_attr( $content['class'] ),
			esc_attr( $card_id ),
			$content['has_title']
				? 'aria-labelledby="' . esc_attr( $content['title_id'] ) . '"'
				: 'aria-label="' . esc_attr( $name ) . '"',
			esc_attr( $position_id ),
			'' !== $color ? ' style="' . esc_attr( '--kh-hs-cap: ' . $color . ';' ) . '"' : '',
			/* translators: 1: the card's position in the row, 2: how many cards the row holds. */
			esc_html( sprintf( __( '%1$d of %2$d', 'kinetichub' ), $content['number'], $total ) ),
			kinetichub_hs_callout_body( $content )
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_rail' ) ) {
	/**
	 * The Mobile Card Rail: the cards as a list that scrolls sideways and
	 * snaps to each card, and under it, for more than one card, the card in
	 * view as "02 / 05", a fine position line, and Previous and Next
	 * buttons. The counter and the line are drawn for the eye only; the
	 * list (and each card's "2 of 5") says the same to assistive technology.
	 *
	 * The frame is displayed only while the block is under 540px wide
	 * (style.scss), so on a wider block none of this is announced or
	 * reachable with the keyboard. The list scrolls without scripting; the
	 * buttons are hidden without it.
	 *
	 * Printed at the end of the stage, after every callout, so the markers
	 * keep their place first in the reading and Tab order. Without cards
	 * (the rail is off) it is empty, and the stage ends exactly as before.
	 *
	 * @param array  $cards    kinetichub_hs_rail_card() results, in hotspot order.
	 * @param string $track_id DOM ID for the list.
	 * @return string
	 */
	function kinetichub_hs_rail( $cards, $track_id ) {
		if ( empty( $cards ) ) {
			return '';
		}

		$total = count( $cards );
		$items = '';

		foreach ( $cards as $card ) {
			$items .= '<li class="kh-hs-rail-item">' . $card . '</li>';
		}

		/*
		 * With more than one card the row always scrolls (each card is narrower
		 * than the row), so the list itself is a tab stop: keyboard users can
		 * reach it and move through it with the arrow keys (view.js), and the
		 * list keeps its name. One card never scrolls and stays out of the Tab
		 * order. The cards keep tabindex -1: a marker moves focus to its card.
		 */
		$html = sprintf(
			'<ul class="kh-hs-rail-track" id="%1$s" aria-label="%2$s"%4$s>%3$s</ul>',
			esc_attr( $track_id ),
			esc_attr__( 'Hotspot details', 'kinetichub' ),
			$items,
			$total > 1 ? ' tabindex="0"' : ''
		);

		if ( $total > 1 ) {
			$chevron = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="%s" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>';

			$html .= sprintf(
				'<div class="kh-hs-rail-bar" style="--kh-hs-rail-n: %1$d;"><p class="kh-hs-rail-count" aria-hidden="true"><span class="kh-hs-rail-now">01</span><span class="kh-hs-rail-total"> / %2$s</span></p><span class="kh-hs-rail-progress" aria-hidden="true"></span><div class="kh-hs-rail-nav"><button type="button" class="kh-hs-rail-btn kh-hs-rail-prev" aria-label="%3$s" aria-controls="%5$s" aria-disabled="true">%6$s</button><button type="button" class="kh-hs-rail-btn kh-hs-rail-next" aria-label="%4$s" aria-controls="%5$s">%7$s</button></div></div>',
				$total,
				esc_html( str_pad( (string) $total, 2, '0', STR_PAD_LEFT ) ),
				esc_attr__( 'Previous hotspot', 'kinetichub' ),
				esc_attr__( 'Next hotspot', 'kinetichub' ),
				esc_attr( $track_id ),
				sprintf( $chevron, 'M10 3.5 5.5 8l4.5 4.5' ),
				sprintf( $chevron, 'M6 3.5l4.5 4.5L6 12.5' )
			);
		}

		return '<div class="kh-hs-rail"><div class="kh-hs-rail-frame">' . $html . '</div></div>';
	}
}

if ( ! function_exists( 'kinetichub_hs_legend_label' ) ) {
	/**
	 * What a Linked Legend entry says: the hotspot's title, or for a hotspot
	 * shown by its description alone, the description's first line -- cut
	 * at a word before 60 characters, with an ellipsis, when longer. Mirrors
	 * legendLabel() in hotspot-model.js.
	 *
	 * @param array $hotspot Normalized, shown hotspot.
	 * @return string Plain text.
	 */
	function kinetichub_hs_legend_label( $hotspot ) {
		if ( '' !== $hotspot['title'] ) {
			return $hotspot['title'];
		}

		$limit = 60;
		$line  = '';

		foreach ( explode( "\n", str_replace( array( "\r\n", "\r" ), "\n", $hotspot['description'] ) ) as $text ) {
			$text = trim( $text );

			if ( '' !== $text ) {
				$line = $text;
				break;
			}
		}

		$line = (string) preg_replace( '/[ \t\f\x0B]+/', ' ', $line );

		if ( mb_strlen( $line, 'UTF-8' ) <= $limit ) {
			return $line;
		}

		// One character further shows whether the cut falls at the end of a word.
		$cut   = mb_substr( $line, 0, $limit + 1, 'UTF-8' );
		$space = strrpos( $cut, ' ' );

		// The space is one byte, so the cut there is always on a character boundary.
		if ( false !== $space && mb_strlen( substr( $cut, 0, $space ), 'UTF-8' ) >= $limit / 2 ) {
			$cut = substr( $cut, 0, $space );
		} else {
			$cut = mb_substr( $line, 0, $limit, 'UTF-8' );
		}

		return rtrim( $cut, ' ,;:.-' ) . "\u{2026}";
	}
}

if ( ! function_exists( 'kinetichub_hs_legend_entry' ) ) {
	/**
	 * One Linked Legend entry: a button showing the hotspot's number and its
	 * label. Its name is the label after the number, as a Number marker's
	 * is ("2. Tractor cab"). A hotspot with its own marker colour lends it
	 * to the number, so the entry and its marker match.
	 *
	 * The entry is tied to its marker by position (both are printed once per
	 * shown hotspot, in the same order), so it carries no ID of its own.
	 *
	 * @param array $hotspot Normalized, shown hotspot.
	 * @param int   $number  Its number among the shown hotspots.
	 * @return string
	 */
	function kinetichub_hs_legend_entry( $hotspot, $number ) {
		$label = kinetichub_hs_legend_label( $hotspot );
		$color = $hotspot['color'];

		return sprintf(
			'<li class="kh-hs-legend-item"><button type="button" class="kh-hs-legend-btn" aria-label="%1$s"%2$s><span class="kh-hs-legend-num" aria-hidden="true">%3$d</span><span class="kh-hs-legend-label">%4$s</span></button></li>',
			/* translators: 1: the hotspot's number, 2: its title. */
			esc_attr( sprintf( __( '%1$d. %2$s', 'kinetichub' ), $number, $label ) ),
			'' !== $color ? ' style="' . esc_attr( sprintf( '--kh-hs-accent: %1$s; --kh-hs-on-accent: %2$s;', $color, kinetichub_hs_contrast_color( $color ) ) ) . '"' : '',
			$number,
			esc_html( $label )
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_legend' ) ) {
	/**
	 * The Linked Legend: the entries as a list named "Hotspots". Printed
	 * last in the stage, after the callouts and any Mobile Card Rail, so the
	 * markers keep their place first in the reading and Tab order. Without
	 * entries (the legend is off) it is empty, and the stage ends exactly as
	 * before.
	 *
	 * @param array $entries kinetichub_hs_legend_entry() results, in hotspot order.
	 * @return string
	 */
	function kinetichub_hs_legend( $entries ) {
		if ( empty( $entries ) ) {
			return '';
		}

		return sprintf(
			'<ul class="kh-hs-legend" aria-label="%1$s">%2$s</ul>',
			esc_attr__( 'Hotspots', 'kinetichub' ),
			implode( '', $entries )
		);
	}
}

if ( ! function_exists( 'kinetichub_hs_tour' ) ) {
	/**
	 * The Guided Tour bar: a group named "Guided tour" holding a Start tour
	 * button, which also says how many steps the tour has, and the controls
	 * the view script shows in its place once the tour starts -- where the
	 * tour is ("Step 2 of 6") with a progress line, End tour, Previous and
	 * Next, and on the last step Finish instead of Next and End tour.
	 *
	 * Everything the script says is printed here, as templates on the bar
	 * (%1$d is the step, %2$d the number of steps, %3$s the step's title),
	 * so the script needs no translations of its own. A visually hidden live
	 * region announces each step the visitor moves to.
	 *
	 * Printed after every callout and before any Mobile Card Rail, so the
	 * markers keep their place first in the reading and Tab order and the
	 * bar sits right under the image, above whatever docks there. Without
	 * steps (the tour is off) it is empty, and the stage ends exactly as
	 * before. Without scripting the stylesheet does not show it.
	 *
	 * @param int $total How many steps: the shown hotspots, or 0 for no tour.
	 * @return string
	 */
	function kinetichub_hs_tour( $total ) {
		if ( $total < 1 ) {
			return '';
		}

		$chevron = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="%s" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>';

		/* translators: 1: the step the visitor is on, 2: how many steps the tour has. */
		$step = __( 'Step %1$d of %2$d', 'kinetichub' );

		return sprintf(
			'<div class="kh-hs-tour" role="group" aria-label="%1$s" style="--kh-hs-tour-n: %2$d;" data-kh-hs-step="%3$s" data-kh-hs-step-title="%4$s" data-kh-hs-done="%5$s" data-kh-hs-again="%6$s">'
				. '<button type="button" class="kh-hs-tour-start"><span class="kh-hs-tour-icon" aria-hidden="true"><svg viewBox="0 0 16 16" focusable="false"><path d="M5.5 3.8v8.4L12 8z" fill="currentColor" /></svg></span><span class="kh-hs-tour-label">%7$s</span> <span class="kh-hs-tour-total">%8$s</span></button>'
				. '<div class="kh-hs-tour-nav" hidden><p class="kh-hs-tour-status">%9$s</p><span class="kh-hs-tour-progress" aria-hidden="true"></span><div class="kh-hs-tour-controls">'
				. '<button type="button" class="kh-hs-tour-end">%10$s</button>'
				. '<button type="button" class="kh-hs-tour-btn kh-hs-tour-prev" aria-label="%11$s" aria-disabled="true">%12$s</button>'
				. '<button type="button" class="kh-hs-tour-btn kh-hs-tour-next" aria-label="%13$s">%14$s</button>'
				. '<button type="button" class="kh-hs-tour-finish" hidden><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg><span>%15$s</span></button>'
				. '</div></div><span class="kh-hs-sr kh-hs-tour-live" aria-live="polite" aria-atomic="true"></span></div>',
			esc_attr__( 'Guided tour', 'kinetichub' ),
			$total,
			esc_attr( $step ),
			/* translators: 1: the step the visitor is on, 2: how many steps the tour has, 3: that step's hotspot title. */
			esc_attr__( 'Step %1$d of %2$d: %3$s', 'kinetichub' ),
			esc_attr__( 'Tour complete.', 'kinetichub' ),
			esc_attr__( 'Restart tour', 'kinetichub' ),
			esc_html__( 'Start tour', 'kinetichub' ),
			/* translators: %d: how many steps the tour has. */
			esc_html( sprintf( _n( '%d step', '%d steps', $total, 'kinetichub' ), $total ) ),
			esc_html( sprintf( $step, 1, $total ) ),
			esc_html__( 'End tour', 'kinetichub' ),
			esc_attr__( 'Previous step', 'kinetichub' ),
			sprintf( $chevron, 'M10 3.5 5.5 8l4.5 4.5' ),
			esc_attr__( 'Next step', 'kinetichub' ),
			sprintf( $chevron, 'M6 3.5l4.5 4.5L6 12.5' ),
			esc_html__( 'Finish', 'kinetichub' )
		);
	}
}



/*
 * Image. Without a usable one the block renders nothing: the hotspots stay
 * stored and come back with the next image.
 */
$kh_hs_image      = kinetichub_hs_normalize_image( $attributes['image'] ?? null );
$kh_hs_image_html = null !== $kh_hs_image ? kinetichub_hs_render_image( $kh_hs_image ) : '';

if ( '' === $kh_hs_image_html ) {
	return;
}

/*
 * Design. Mirrors resolveDesign() in hotspot-model.js: the preset supplies
 * the marker style and active treatment until the block sets its own.
 */
$kh_hs_options    = kinetichub_hs_options();
$kh_hs_raw_preset = isset( $attributes['preset'] ) && is_string( $attributes['preset'] ) ? $attributes['preset'] : '';
$kh_hs_preset     = 'clean-editorial';

if ( isset( $kh_hs_options['presets'][ $kh_hs_raw_preset ] ) ) {
	$kh_hs_preset = $kh_hs_raw_preset;
} elseif ( isset( $kh_hs_options['fallbacks'][ $kh_hs_raw_preset ], $kh_hs_options['presets'][ $kh_hs_options['fallbacks'][ $kh_hs_raw_preset ] ] ) ) {
	$kh_hs_preset = $kh_hs_options['fallbacks'][ $kh_hs_raw_preset ];
}

$kh_hs_defaults = $kh_hs_options['presets'][ $kh_hs_preset ];

$kh_hs_marker_style  = in_array( $attributes['markerStyle'] ?? '', $kh_hs_options['markers'], true ) ? $attributes['markerStyle'] : $kh_hs_defaults['marker'];
$kh_hs_marker_size   = in_array( $attributes['markerSize'] ?? '', $kh_hs_options['sizes'], true ) ? $attributes['markerSize'] : 'medium';
$kh_hs_active_style  = in_array( $attributes['activeStyle'] ?? '', $kh_hs_options['active'], true ) ? $attributes['activeStyle'] : $kh_hs_defaults['active'];
$kh_hs_callout_width = in_array( $attributes['calloutWidth'] ?? '', $kh_hs_options['widths'], true ) ? $attributes['calloutWidth'] : 'standard';
$kh_hs_marker_color  = kinetichub_hs_validate_color( $attributes['markerColor'] ?? '' );
$kh_hs_marker_icon   = kinetichub_hs_pick( $attributes['markerIcon'] ?? '', $kh_hs_options['icons'] );

$kh_hs_classes = array(
	'kh-hs',
	'kh-hs-preset-' . $kh_hs_preset,
	'kh-hs-active-' . $kh_hs_active_style,
	'kh-hs-size-' . $kh_hs_marker_size,
	'kh-hs-callout-' . $kh_hs_callout_width,
);

/*
 * Smart Addons. Mirrors resolveDesign() in hotspot-model.js. Each is off
 * until turned on, and its classes are appended only then, so a block
 * without addons renders exactly as it did before they existed.
 */
if ( isset( $attributes['activeFocus'] ) && true === $attributes['activeFocus'] ) {
	$kh_hs_classes[] = 'kh-hs-focus';

	if ( ! isset( $attributes['focusSoften'] ) || false !== $attributes['focusSoften'] ) {
		$kh_hs_classes[] = 'kh-hs-focus-soft';
	}
}

if ( isset( $attributes['discoveryPulse'] ) && true === $attributes['discoveryPulse'] ) {
	$kh_hs_classes[] = 'kh-hs-discover';
	$kh_hs_classes[] = 'kh-hs-discover-' . kinetichub_hs_pick( $attributes['discoveryIntensity'] ?? '', $kh_hs_options['discovery'] );
}



/*
 * Mobile Card Rail (FREE). Off until turned on; its class is appended only
 * then, after every addon's, and the rail itself is printed after the last
 * callout. Mirrors resolveDesign() in hotspot-model.js.
 */
$kh_hs_card_rail = isset( $attributes['cardRail'] ) && true === $attributes['cardRail'];

if ( $kh_hs_card_rail ) {
	$kh_hs_classes[] = 'kh-hs-card-rail';
}

/*
 * Guided Tour (FREE). Off until turned on; its class is appended only then,
 * right after the rail's, and its bar is printed after the last callout.
 * Mirrors resolveDesign() in hotspot-model.js.
 */
$kh_hs_tour = isset( $attributes['tour'] ) && true === $attributes['tour'];

if ( $kh_hs_tour ) {
	$kh_hs_classes[] = 'kh-hs-guided-tour';
}

/*
 * Linked Legend (FREE). Off until turned on; it adds no class, only the
 * list printed at the end of the stage. Mirrors resolveDesign() in
 * hotspot-model.js.
 */
$kh_hs_legend = isset( $attributes['legend'] ) && true === $attributes['legend'];

/*
 * Narrow blocks (FREE), both under 540px of block width -- the line where
 * the narrow shape, the rail and docked callouts take over. A legend that
 * is not shown on narrow screens (legendNarrow false) and compact markers
 * there (markerSizeNarrow 'auto') each append a class, only when set, so
 * every block saved before they existed renders as it did. Mirrors
 * resolveDesign() in hotspot-model.js; style.scss NARROW BLOCKS draws them.
 */
$kh_hs_legend_wide     = $kh_hs_legend && isset( $attributes['legendNarrow'] ) && false === $attributes['legendNarrow'];
$kh_hs_markers_compact = isset( $attributes['markerSizeNarrow'] ) && 'auto' === $attributes['markerSizeNarrow'];

if ( $kh_hs_legend_wide ) {
	$kh_hs_classes[] = 'kh-hs-legend-wide';
}

if ( $kh_hs_markers_compact ) {
	$kh_hs_classes[] = 'kh-hs-markers-compact';
}

/*
 * Hotspots. Only one with a title or a description is shown -- a marker
 * must open something -- and numbers count the shown ones in list order,
 * exactly as the editor numbers them.
 */
$kh_hs_hotspots = array_values(
	array_filter(
		kinetichub_hs_normalize_hotspots( $attributes['hotspots'] ?? array(), $kh_hs_options ),
		function ( $hotspot ) {
			return '' !== $hotspot['title'] || '' !== trim( $hotspot['description'] );
		}
	)
);

/*
 * Marker labels (FREE). A shown hotspot with a label prints it inside its
 * marker; a block with at least one appends kh-hs-labels and its style's
 * class, right after the narrow-block classes, and -- like them -- answers
 * to the 540px line, under which the labels give way to the callouts' own
 * narrow layout. A block without labels prints exactly what it always did.
 * Mirrors resolveLabels() and markerLabel() in hotspot-model.js.
 */
$kh_hs_labels = true;



$kh_hs_has_label = false;

foreach ( $kh_hs_hotspots as $kh_hs_hotspot ) {
	$kh_hs_has_label = $kh_hs_has_label || '' !== $kh_hs_hotspot['label'];
}

$kh_hs_labels = $kh_hs_labels && $kh_hs_has_label;

if ( $kh_hs_labels ) {
	$kh_hs_classes[] = 'kh-hs-labels';
	$kh_hs_classes[] = 'kh-hs-labels-' . kinetichub_hs_pick( $attributes['labelStyle'] ?? '', $kh_hs_options['labels'] );
}

/*
 * Image stage (FREE). Natural fit, the default, adds nothing. Cover or
 * Contain append their class after every other, write the frame's shape on
 * the stage (below) and mark each marker a shape crops away. Mirrors
 * resolveStage() in hotspot-model.js.
 */
list( $kh_hs_image_width, $kh_hs_image_height ) = kinetichub_hs_image_size( $kh_hs_image );

$kh_hs_stage = kinetichub_hs_stage( $attributes, $kh_hs_image_width, $kh_hs_image_height );

$kh_hs_image_html = kinetichub_hs_plane_sizes( $kh_hs_image_html, $kh_hs_stage, $kh_hs_image_width );

// A Natural stage that answers to the 540px line asks for the image's width where it shrinks to fit, as a staged one does.
if ( ( $kh_hs_legend_wide || $kh_hs_markers_compact || $kh_hs_labels ) && ! $kh_hs_stage['staged'] && $kh_hs_image_width > 0 ) {
	$kh_hs_stage['style'][] = sprintf( '--kh-hs-iw: %dpx;', $kh_hs_image_width );
}

if ( '' !== $kh_hs_stage['class'] ) {
	$kh_hs_classes[] = $kh_hs_stage['class'];
}

/*
 * Colours are written on the stage, not the wrapper: get_block_wrapper_attributes()
 * runs safecss_filter_attr(), which drops rgb() and hsl() custom properties.
 * Every value here has passed the strict validator above.
 */
$kh_hs_stage_style = array();

if ( '' !== $kh_hs_marker_color ) {
	$kh_hs_stage_style[] = sprintf( '--kh-hs-accent: %1$s; --kh-hs-on-accent: %2$s;', $kh_hs_marker_color, kinetichub_hs_contrast_color( $kh_hs_marker_color ) );
}

// Callout style overrides follow the marker colour, the stage's shape follows them; none is written while unset.
$kh_hs_stage_style = implode( ' ', array_merge( $kh_hs_stage_style, kinetichub_hs_callout_style( $attributes ), $kh_hs_stage['style'] ) );

// What every callout's content is built with (kinetichub_hs_callout_content()).
$kh_hs_callout_design = array( 'width' => $kh_hs_callout_width );



$kh_hs_uid = wp_unique_id( 'kh-hs-' );

// Mobile Card Rail cards and Linked Legend entries, one per shown hotspot, collected by the hotspot loop.
$kh_hs_cards          = array();
$kh_hs_legend_entries = array();



$kh_hs_wrapper_args = array(
	'class'      => implode( ' ', $kh_hs_classes ),
	'data-kh-hs' => '',
);



// Core applies the anchor server-side only from WordPress 7.0; passing it here covers earlier versions too.
if ( isset( $attributes['anchor'] ) && is_string( $attributes['anchor'] ) && '' !== trim( $attributes['anchor'] ) ) {
	$kh_hs_wrapper_args['id'] = trim( $attributes['anchor'] );
}

$kh_hs_wrapper_attrs = get_block_wrapper_attributes( $kh_hs_wrapper_args );

/*
 * The view script is enqueued by a block that has something to open, not
 * declared in block.json: an image without hotspots loads no script.
 * Registered once, however many blocks the page holds.
 */
if ( ! empty( $kh_hs_hotspots ) ) {
	if ( ! wp_script_is( 'kinetichub-image-hotspot-view', 'registered' ) ) {
		$kh_hs_view_asset = file_exists( __DIR__ . '/view.asset.php' ) ? include __DIR__ . '/view.asset.php' : array();

		wp_register_script(
			'kinetichub-image-hotspot-view',
			plugins_url( 'view.js', __FILE__ ),
			$kh_hs_view_asset['dependencies'] ?? array(),
			$kh_hs_view_asset['version'] ?? false,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);
	}

	wp_enqueue_script( 'kinetichub-image-hotspot-view' );
}
?>
<div <?php echo $kh_hs_wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by get_block_wrapper_attributes. ?>>
	<div class="kh-hs-stage"<?php echo '' !== $kh_hs_stage_style ? ' style="' . esc_attr( $kh_hs_stage_style ) . '"' : ''; ?>>
		<div class="kh-hs-media">
			<?php
			echo $kh_hs_image_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Built by wp_get_attachment_image() or from escaped parts in kinetichub_hs_render_image().

			
			?>
		</div>
		<?php
		

		foreach ( $kh_hs_hotspots as $kh_hs_order => $kh_hs_hotspot ) :
			$kh_hs_number     = $kh_hs_order + 1;
			$kh_hs_type       = '' !== $kh_hs_hotspot['marker'] ? $kh_hs_hotspot['marker'] : $kh_hs_marker_style;
			$kh_hs_dom_id     = $kh_hs_uid . '-' . $kh_hs_hotspot['key'];
			$kh_hs_callout_id = $kh_hs_dom_id . '-callout';
			$kh_hs_title_id   = $kh_hs_dom_id . '-title';
			$kh_hs_has_title  = '' !== $kh_hs_hotspot['title'];

			

			$kh_hs_position = sprintf(
				'--kh-hs-x: %1$s%%; --kh-hs-y: %2$s%%;',
				kinetichub_hs_format_number( $kh_hs_hotspot['x'] ),
				kinetichub_hs_format_number( $kh_hs_hotspot['y'] )
			);

			$kh_hs_marker_css = $kh_hs_position . sprintf( ' --kh-hs-i: %d;', $kh_hs_order );

			if ( '' !== $kh_hs_hotspot['color'] ) {
				$kh_hs_marker_css .= sprintf( ' --kh-hs-accent: %1$s; --kh-hs-on-accent: %2$s;', $kh_hs_hotspot['color'], kinetichub_hs_contrast_color( $kh_hs_hotspot['color'] ) );
			}

			/*
			 * Marker label: shown with a label (a subtitle alone shows nothing),
			 * on the side of the frame with more room -- left of the marker for
			 * a point drawn in the right half of the wide shape (physical, as
			 * every picture coordinate is).
			 */
			$kh_hs_label      = $kh_hs_labels ? $kh_hs_hotspot['label'] : '';
			$kh_hs_label_left = '' !== $kh_hs_label && kinetichub_hs_image_to_frame( $kh_hs_stage['plane'], $kh_hs_hotspot['x'], $kh_hs_hotspot['y'] )['x'] > 50;

			// A marker a shape of the image stage crops away is hidden in that shape (style.scss).
			$kh_hs_marker_classes = array_filter(
				array(
					'kh-hs-marker',
					'kh-hs-marker--' . $kh_hs_type,
					'' !== $kh_hs_hotspot['size'] ? 'is-size-' . $kh_hs_hotspot['size'] : '',
					$kh_hs_stage['staged'] && kinetichub_hs_is_off_crop( $kh_hs_stage['plane'], $kh_hs_hotspot['x'], $kh_hs_hotspot['y'] ) ? 'is-off-crop' : '',
					$kh_hs_stage['staged'] && kinetichub_hs_is_off_crop( $kh_hs_stage['plane_narrow'], $kh_hs_hotspot['x'], $kh_hs_hotspot['y'] ) ? 'is-off-crop-narrow' : '',
					'' !== $kh_hs_label ? 'has-label' : '',
					$kh_hs_label_left ? 'is-label-left' : '',
				)
			);

			/*
			 * The marker's accessible name. A numbered marker leads with its
			 * number, so the name contains the label sighted users see.
			 */
			if ( ! $kh_hs_has_title ) {
				/* translators: %d: the hotspot's number. */
				$kh_hs_name = sprintf( __( 'Hotspot %d', 'kinetichub' ), $kh_hs_number );
			} elseif ( 'number' === $kh_hs_type ) {
				/* translators: 1: the hotspot's number, 2: its title. */
				$kh_hs_name = sprintf( __( '%1$d. %2$s', 'kinetichub' ), $kh_hs_number, $kh_hs_hotspot['title'] );
			} else {
				$kh_hs_name = $kh_hs_hotspot['title'];
			}

			/*
			 * A labelled marker's name starts with the words it shows (label in
			 * name), then the title where it says something else; the visible
			 * label itself is hidden from assistive technology, so nothing is
			 * read twice. A numbered marker still leads with its number. Only
			 * the marker's own name changes: its card and callout keep theirs.
			 */
			$kh_hs_marker_name = $kh_hs_name;
			$kh_hs_label_html  = '';

			if ( '' !== $kh_hs_label ) {
				$kh_hs_marker_name = $kh_hs_label;
				$kh_hs_label_html  = '<span class="kh-hs-marker-label-text">' . esc_html( $kh_hs_label ) . '</span>';

				if ( '' !== $kh_hs_hotspot['label_sub'] ) {
					/* translators: 1: a marker's label, 2: the line shown under it, such as an address. */
					$kh_hs_marker_name = sprintf( __( '%1$s, %2$s', 'kinetichub' ), $kh_hs_marker_name, $kh_hs_hotspot['label_sub'] );
					$kh_hs_label_html .= '<span class="kh-hs-marker-label-sub">' . esc_html( $kh_hs_hotspot['label_sub'] ) . '</span>';
				}

				$kh_hs_lower = function_exists( 'mb_strtolower' ) ? 'mb_strtolower' : 'strtolower';

				if ( $kh_hs_has_title && $kh_hs_lower( $kh_hs_hotspot['title'] ) !== $kh_hs_lower( $kh_hs_label ) ) {
					/* translators: 1: a marker's label (and the line under it), 2: the title of what it opens. */
					$kh_hs_marker_name = sprintf( __( '%1$s: %2$s', 'kinetichub' ), $kh_hs_marker_name, $kh_hs_hotspot['title'] );
				}

				if ( 'number' === $kh_hs_type ) {
					/* translators: 1: the hotspot's number, 2: its title. */
					$kh_hs_marker_name = sprintf( __( '%1$d. %2$s', 'kinetichub' ), $kh_hs_number, $kh_hs_marker_name );
				}

				$kh_hs_label_html = '<span class="kh-hs-marker-label" aria-hidden="true">' . $kh_hs_label_html . '</span>';
			}

			// The callout's content, and with the rail on the same content again as this hotspot's card, under its own IDs.
			$kh_hs_content = kinetichub_hs_callout_content( $kh_hs_hotspot, $kh_hs_number, $kh_hs_title_id, $kh_hs_callout_design );

			if ( $kh_hs_card_rail ) {
				$kh_hs_cards[] = kinetichub_hs_rail_card(
					kinetichub_hs_callout_content( $kh_hs_hotspot, $kh_hs_number, $kh_hs_dom_id . '-card-title', $kh_hs_callout_design, 'card' ),
					$kh_hs_dom_id . '-card',
					$kh_hs_name,
					count( $kh_hs_hotspots )
				);
			}

			if ( $kh_hs_legend ) {
				$kh_hs_legend_entries[] = kinetichub_hs_legend_entry( $kh_hs_hotspot, $kh_hs_number );
			}
			?>
			<button
				type="button"
				class="<?php echo esc_attr( implode( ' ', $kh_hs_marker_classes ) ); ?>"
				id="<?php echo esc_attr( $kh_hs_dom_id . '-marker' ); ?>"
				<?php if ( '' !== $kh_hs_hotspot['id'] ) : ?>
					data-kh-hs-id="<?php echo esc_attr( $kh_hs_hotspot['id'] ); ?>"
				<?php endif; ?>
				aria-expanded="false"
				aria-controls="<?php echo esc_attr( $kh_hs_callout_id ); ?>"
				style="<?php echo esc_attr( $kh_hs_marker_css ); ?>"
			>
				<span class="kh-hs-marker-face" aria-hidden="true"><?php echo kinetichub_hs_marker_glyph( $kh_hs_type, $kh_hs_number, '' !== $kh_hs_hotspot['icon'] ? $kh_hs_hotspot['icon'] : $kh_hs_marker_icon ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static SVG or an escaped number. ?></span>
				<?php echo $kh_hs_label_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped above. ?><span class="kh-hs-sr"><?php echo esc_html( $kh_hs_marker_name ); ?></span>
			</button>
			<div
				class="<?php echo esc_attr( $kh_hs_content['class'] ); ?>"
				id="<?php echo esc_attr( $kh_hs_callout_id ); ?>"
				role="group"
				<?php if ( $kh_hs_has_title ) : ?>
					aria-labelledby="<?php echo esc_attr( $kh_hs_title_id ); ?>"
				<?php else : ?>
					aria-label="<?php echo esc_attr( $kh_hs_name ); ?>"
				<?php endif; ?>
				style="<?php echo esc_attr( $kh_hs_position ); ?>"
				hidden
			>
				<?php echo kinetichub_hs_callout_body( $kh_hs_content ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in kinetichub_hs_callout_body(). ?>
				<button type="button" class="kh-hs-callout-close" aria-label="<?php echo esc_attr__( 'Close', 'kinetichub' ); ?>">
					<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
				</button>
			</div>
		<?php endforeach; ?>
	<?php echo kinetichub_hs_tour( $kh_hs_tour ? count( $kh_hs_hotspots ) : 0 ) . kinetichub_hs_rail( $kh_hs_cards, $kh_hs_uid . '-rail' ) . kinetichub_hs_legend( $kh_hs_legend_entries ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped in kinetichub_hs_tour(), kinetichub_hs_rail(), kinetichub_hs_rail_card() and kinetichub_hs_legend_entry(). ?></div>
</div>
