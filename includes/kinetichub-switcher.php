<?php
/**
 * Kinetic Switcher: server helpers and the panel rendering gate.
 *
 * Loaded by the plugin entry point when kinetichub/switcher is registered, so the
 * pre_render_block gate exists before any switcher renders (a parent's render.php
 * runs only after its panels have rendered). Shared by both render.php files.
 *
 * Edition separation is build-time only: the paid build widens the lists inside
 * fs_premium_only regions, which FREE packaging removes. Nothing here reads a
 * runtime edition flag and nothing rewrites saved content.
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'kinetichub_sw_panel_cap' ) ) {

	/**
	 * Panels this build shows per switcher. Panels beyond it are kept in the saved
	 * content and simply not rendered. Mirrors PANEL_CAP in model.js.
	 *
	 * @return int
	 */
	function kinetichub_sw_panel_cap() {
		$cap = 4;

		

		return $cap;
	}

	/**
	 * Values this build renders, per attribute; the first entry is the default.
	 * Mirrors ALLOWED in model.js.
	 *
	 * @return array<string, string[]>
	 */
	function kinetichub_sw_allowed() {
		$allowed = array(
			'selectorStyle'    => array( 'tabs', 'segmented', 'cards' ),
			'selectorPosition' => array( 'top', 'bottom', 'left', 'right' ),
			'selectorAlign'    => array( 'start', 'center', 'stretch' ),
			'activation'       => array( 'click', 'hover' ),
			'transition'       => array( 'fade', 'instant' ),
			'indicator'        => array( 'standard' ),
			'heightMode'       => array( 'auto', 'tallest' ),
			'captionPlacement' => array( 'below', 'overlay', 'none' ),
			'mediaRatio'       => array( '16/9', '16/10', '3/2', '4/3', '1/1', '4/5', '21/9' ),
			'mediaFit'         => array( 'cover', 'contain' ),
			'radius'           => array( 'soft', 'none', 'square', 'round' ),
			'panelSurface'     => array( 'none', 'card', 'outline', 'elevated' ),
			'mobileLayout'     => array( 'scroll', 'wrap' ),
			'mobilePosition'   => array( 'top', 'bottom' ),
		);

		

		return $allowed;
	}

	/**
	 * Stored values of the complete FREE/PRO matrix that this build does not render,
	 * and the value rendered instead. Mirrors FALLBACKS in model.js.
	 *
	 * @return array<string, array<string, string>>
	 */
	function kinetichub_sw_fallbacks() {
		$fallbacks = array(
			'selectorStyle' => array(
				'thumbs'    => 'cards',
				'glass'     => 'segmented',
				'editorial' => 'tabs',
				'overlay'   => 'tabs',
			),
			'activation'    => array( 'preview' => 'click' ),
			'transition'    => array(
				'slide' => 'fade',
				'blur'  => 'fade',
				'scale' => 'fade',
			),
			'indicator'     => array( 'glide' => 'standard' ),
			'panelSurface'  => array( 'glow' => 'elevated' ),
		);

		// Showcase Frame wraps the image stage: in Content Mode it waits, kept, for Media Mode.
		

		return $fallbacks;
	}

	/**
	 * The stage surface actually drawn. Card is a Content Mode surface (one box per
	 * panel) and has never drawn anything in Media Mode: a stored Media Mode Card keeps
	 * rendering as before (nothing) and comes back in Content Mode. Mirrors surfaceOf()
	 * in model.js.
	 *
	 * @param array  $attrs Switcher attributes (defaults applied).
	 * @param string $mode  'media' or 'content'.
	 * @return string
	 */
	function kinetichub_sw_surface( $attrs, $mode ) {
		$surface = kinetichub_sw_value( $attrs, 'panelSurface' );

		return 'content' !== $mode && 'card' === $surface ? 'none' : $surface;
	}

	/**
	 * The value this build renders for one switcher attribute.
	 *
	 * @param array  $attrs Switcher attributes (defaults applied).
	 * @param string $key   Attribute name.
	 * @return string
	 */
	function kinetichub_sw_value( $attrs, $key ) {
		$allowed = kinetichub_sw_allowed();
		$value   = isset( $attrs[ $key ] ) && is_string( $attrs[ $key ] ) ? $attrs[ $key ] : '';

		

		if ( in_array( $value, $allowed[ $key ], true ) ) {
			return $value;
		}

		$fallbacks = kinetichub_sw_fallbacks();
		if ( isset( $fallbacks[ $key ][ $value ] ) && in_array( $fallbacks[ $key ][ $value ], $allowed[ $key ], true ) ) {
			return $fallbacks[ $key ][ $value ];
		}

		return $allowed[ $key ][0];
	}

	

	/**
	 * A YouTube embed URL inside a switcher panel, with the player's postMessage API
	 * enabled, so the runtime can pause the video when its panel is hidden. Adds only
	 * enablejsapi=1: every existing parameter, the privacy-enhanced domain and any
	 * fragment stay exactly as written, and a URL that already sets enablejsapi (to any
	 * value) is left alone. Anything that is not an https YouTube /embed/ URL returns
	 * null and is not touched. Vimeo players accept pause messages without a change.
	 *
	 * @param mixed $src An iframe src (or lazy data-src) attribute value.
	 * @return string|null The new URL, or null to leave the attribute unchanged.
	 */
	function kinetichub_sw_embed_src( $src ) {
		if ( ! is_string( $src ) || false !== stripos( $src, 'enablejsapi=' ) ) {
			return null;
		}

		$parts = wp_parse_url( $src );
		if (
			! is_array( $parts )
			|| ! isset( $parts['scheme'], $parts['host'], $parts['path'] )
			|| 'https' !== strtolower( $parts['scheme'] )
			|| ! preg_match( '/^(www\.)?youtube(-nocookie)?\.com$/i', $parts['host'] )
			|| 0 !== strpos( $parts['path'], '/embed/' )
		) {
			return null;
		}

		$hash = strpos( $src, '#' );
		$base = false === $hash ? $src : substr( $src, 0, $hash );
		$tail = false === $hash ? '' : substr( $src, $hash );
		$join = '&';
		if ( false === strpos( $base, '?' ) ) {
			$join = '?';
		} elseif ( in_array( substr( $base, -1 ), array( '?', '&' ), true ) ) {
			$join = '';
		}

		return $base . $join . 'enablejsapi=1' . $tail;
	}

	/**
	 * Tab icon whitelist: outline glyphs on a 24px grid, stroked with currentColor.
	 * Mirrors TAB_ICONS in icons.js, path for path.
	 *
	 * @return array<string, string>
	 */
	function kinetichub_sw_icons() {
		return array(
			'signal'  => '<path d="M4 18v-2M8 18v-5M12 18V9M16 18V6M20 18V3"/>',
			'layers'  => '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
			'wave'    => '<path d="M2 12c2.5-5 5-5 7.5 0s5 5 7.5 0 3.5-3 5-1"/>',
			'gauge'   => '<path d="M12 14 16 9"/><path d="M3.5 17a9 9 0 1 1 17 0"/>',
			'chart'   => '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
			'compass' => '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
			'pen'     => '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
			'code'    => '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
			'rocket'  => '<path d="M5 15c-1.5 1.5-2 4-2 6 2 0 4.5-.5 6-2"/><path d="M9 15 15 9"/><path d="M14 4c3.5-.5 6 0 6 0s.5 2.5 0 6l-7 7-6-6 7-7Z"/>',
			'box'     => '<path d="m3 7 9-4 9 4v10l-9 4-9-4V7Z"/><path d="m3 7 9 4 9-4M12 11v10"/>',
			'truck'   => '<path d="M2 6h12v10H2zM14 10h4l4 4v2h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
			'leaf'    => '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19 13 11"/>',
			'sparkle' => '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
		);
	}

	/**
	 * The rendered panels of one switcher, from its PARSED inner blocks: only direct
	 * switcher-panel children, in order, capped by edition. Ids are the stored
	 * panelIds; a missing one becomes p<index> and a repeated one (pasted twice,
	 * imported) is suffixed, as the last line of defence behind the editor.
	 *
	 * The gate and the parent render both call this, so they always agree on which
	 * panels render and which one opens first.
	 *
	 * @param array  $inner_blocks Parsed inner blocks of the switcher.
	 * @param string $default_id   The switcher's defaultPanel attribute.
	 * @return array{ids: string[], attrs: array[], active: int}
	 */
	function kinetichub_sw_panels( $inner_blocks, $default_id ) {
		$cap   = kinetichub_sw_panel_cap();
		$ids   = array();
		$attrs = array();
		$seen  = array();

		foreach ( (array) $inner_blocks as $parsed ) {
			if ( ! isset( $parsed['blockName'] ) || 'kinetichub/switcher-panel' !== $parsed['blockName'] ) {
				continue;
			}
			if ( count( $ids ) >= $cap ) {
				break;
			}

			$i     = count( $ids );
			$a     = isset( $parsed['attrs'] ) && is_array( $parsed['attrs'] ) ? $parsed['attrs'] : array();
			$id    = isset( $a['panelId'] ) && is_string( $a['panelId'] ) ? sanitize_key( $a['panelId'] ) : '';
			$id    = '' !== $id ? $id : 'p' . $i;
			$base  = $id;
			$extra = 2;
			while ( isset( $seen[ $id ] ) ) {
				$id = $base . '-' . $extra;
				++$extra;
			}

			$seen[ $id ] = true;
			$ids[]       = $id;
			$attrs[]     = $a;
		}

		$default_id = is_string( $default_id ) ? sanitize_key( $default_id ) : '';
		$active     = '' !== $default_id ? array_search( $default_id, $ids, true ) : false;

		return array(
			'ids'    => $ids,
			'attrs'  => $attrs,
			'active' => false === $active ? 0 : (int) $active,
		);
	}

	/**
	 * One panel's markup. The parent assigns ids, ARIA, selection and visibility
	 * afterwards through the HTML API, matching on data-khsw-panel.
	 *
	 * @param array  $a            Panel attributes (defaults applied).
	 * @param string $content      Rendered inner blocks (Content Mode).
	 * @param string $mode         'media' or 'content'.
	 * @param array  $parent_attrs Switcher attributes (Media Mode captions).
	 * @param bool   $is_active    Whether this panel opens first (image loading).
	 * @return string
	 */
	function kinetichub_sw_render_panel( $a, $content, $mode, $parent_attrs = array(), $is_active = false ) {
		$label = isset( $a['label'] ) && is_string( $a['label'] ) ? $a['label'] : '';

		if ( 'media' === $mode ) {
			$img   = '';
			$alt   = isset( $a['mediaAlt'] ) && is_string( $a['mediaAlt'] ) ? $a['mediaAlt'] : '';
			$style = '';
			if ( isset( $a['mediaFocal']['x'], $a['mediaFocal']['y'] ) ) {
				$style = sprintf(
					'--sw-pos:%s%% %s%%',
					round( 100 * max( 0, min( 1, (float) $a['mediaFocal']['x'] ) ), 2 ),
					round( 100 * max( 0, min( 1, (float) $a['mediaFocal']['y'] ) ), 2 )
				);
			}

			$media_id = isset( $a['mediaId'] ) ? (int) $a['mediaId'] : 0;
			if ( $media_id && wp_attachment_is_image( $media_id ) ) {
				$img_attrs = array(
					'alt'      => $alt,
					'decoding' => 'async',
					'sizes'    => '(max-width: 1240px) 100vw, 1240px',
				);
				if ( '' !== $style ) {
					$img_attrs['style'] = $style;
				}
				// Panels other than the first one shown stay lazy: they are stacked out of
				// sight, and the runtime warms them on tab hover or focus.
				if ( ! $is_active ) {
					$img_attrs['loading']       = 'lazy';
					$img_attrs['fetchpriority'] = 'low';
				}
				$img = wp_get_attachment_image( $media_id, 'full', false, $img_attrs );
			} elseif ( ! empty( $a['mediaUrl'] ) && is_string( $a['mediaUrl'] ) ) {
				$img = sprintf(
					'<img src="%1$s" alt="%2$s" decoding="async"%3$s%4$s>',
					esc_url( $a['mediaUrl'] ),
					esc_attr( $alt ),
					$is_active ? '' : ' loading="lazy" fetchpriority="low"',
					'' !== $style ? ' style="' . esc_attr( $style ) . '"' : ''
				);
			}

			$caption   = '';
			$placement = kinetichub_sw_value( $parent_attrs, 'captionPlacement' );
			$title     = isset( $a['title'] ) && is_string( $a['title'] ) ? $a['title'] : '';
			$text      = isset( $a['text'] ) && is_string( $a['text'] ) ? $a['text'] : '';
			if ( 'none' !== $placement && ( '' !== $title || '' !== $text ) ) {
				$caption = '<figcaption class="kh-sw__caption">'
					. ( '' !== $title ? '<p class="kh-sw__title">' . wp_kses_post( $title ) . '</p>' : '' )
					. ( '' !== $text ? '<p class="kh-sw__text">' . wp_kses_post( $text ) . '</p>' : '' )
					. '</figcaption>';
			}

			$inner = '<figure class="kh-sw__figure"><div class="kh-sw__media">' . $img . '</div>' . $caption . '</figure>';
		} else {
			$inner = $content;
		}

		return sprintf(
			'<div class="kh-sw__panel" role="tabpanel" tabindex="0" data-khsw-panel="%1$s"><strong class="kh-sw__nojs-title">%2$s</strong>%3$s</div>',
			esc_attr( isset( $a['panelId'] ) && is_string( $a['panelId'] ) ? sanitize_key( $a['panelId'] ) : '' ),
			wp_kses_post( $label ),
			$inner
		);
	}

	/**
	 * Per-request render state of the switchers being rendered, keyed by the parent
	 * WP_Block object: their panel list (computed once) and the index of the next
	 * panel the gate will see.
	 *
	 * @param WP_Block $switcher The switcher.
	 * @param string   $op       'get' (state), 'take' (array{int, array}: this panel's
	 *                           index and the panel list, then advance) or 'forget'.
	 * @return array|null
	 */
	function kinetichub_sw_state( $switcher, $op = 'get' ) {
		static $state = array();

		$key = spl_object_id( $switcher );
		if ( 'forget' === $op ) {
			unset( $state[ $key ] );
			return null;
		}
		if ( ! isset( $state[ $key ] ) ) {
			$state[ $key ] = array(
				'next'   => 0,
				'panels' => kinetichub_sw_panels(
					isset( $switcher->parsed_block['innerBlocks'] ) ? $switcher->parsed_block['innerBlocks'] : array(),
					isset( $switcher->attributes['defaultPanel'] ) ? $switcher->attributes['defaultPanel'] : ''
				),
			);
		}
		if ( 'take' === $op ) {
			$index = $state[ $key ]['next'];
			++$state[ $key ]['next'];
			return array( $index, $state[ $key ]['panels'] );
		}

		return $state[ $key ];
	}

	/**
	 * The child-rendering gate. WP_Block::render() applies pre_render_block to every
	 * inner block with its parent, so this works for switchers at any depth.
	 *
	 * - Only kinetichub/switcher-panel and the children of kinetichub/switcher are
	 *   touched; every other block returns $pre unchanged.
	 * - A panel that is not a direct child of a switcher (possible through 'ancestor',
	 *   e.g. pasted into a Group inside a Content panel) renders nothing.
	 * - Anything other than a panel directly inside a switcher renders nothing.
	 * - Panels beyond the cap render nothing, so their inner blocks never run.
	 * - Media Mode panels render their figure from attributes; their inner blocks
	 *   never run, so blocks that exist only in the hidden mode output and enqueue
	 *   nothing.
	 * - Content Mode panels return null and render normally (panel render.php).
	 *
	 * @param string|null   $pre          Short-circuit value.
	 * @param array         $parsed       The block being rendered, parsed.
	 * @param WP_Block|null $parent_block Its parent block, if any.
	 * @return string|null
	 */
	function kinetichub_sw_gate( $pre, $parsed, $parent_block = null ) {
		$name      = isset( $parsed['blockName'] ) ? $parsed['blockName'] : '';
		$in_switch = $parent_block instanceof WP_Block && 'kinetichub/switcher' === $parent_block->name;

		if ( ! $in_switch ) {
			return 'kinetichub/switcher-panel' === $name ? '' : $pre;
		}
		if ( 'kinetichub/switcher-panel' !== $name ) {
			return '';
		}

		list( $index, $panels ) = kinetichub_sw_state( $parent_block, 'take' );

		if ( $index >= count( $panels['ids'] ) ) {
			return '';
		}

		$mode = isset( $parent_block->attributes['mode'] ) && 'content' === $parent_block->attributes['mode'] ? 'content' : 'media';
		if ( 'content' === $mode ) {
			return null;
		}

		$type  = WP_Block_Type_Registry::get_instance()->get_registered( 'kinetichub/switcher-panel' );
		$attrs = isset( $parsed['attrs'] ) && is_array( $parsed['attrs'] ) ? $parsed['attrs'] : array();
		if ( $type ) {
			$attrs = $type->prepare_attributes_for_render( $attrs );
		}

		return kinetichub_sw_render_panel( $attrs, '', 'media', $parent_block->attributes, $index === $panels['active'] );
	}

	/**
	 * The no-JavaScript fallback, printed once per page that renders a switcher:
	 * every rendered panel stacked with its title, the selector and position counter hidden. Block themes
	 * render content before wp_head (head); classic themes after it (footer). The
	 * same rules also apply through @media (scripting: none), a script-load failure
	 * (html.kh-sw-failed) and a start-up exception (.kh-sw--static) in index.css.
	 *
	 * @return void
	 */
	function kinetichub_sw_print_noscript_fallback() {
		static $printed = false;

		if ( $printed ) {
			return;
		}
		$printed = true;

		echo '<noscript><style id="kinetichub-switcher-noscript">.kh-sw .kh-sw__rail{display:none!important}.kh-sw .kh-sw__layout{display:block!important}.kh-sw .kh-sw__stage{display:flex!important;flex-direction:column;gap:2.25em;height:auto!important}.kh-sw .kh-sw__panel{display:block!important;content-visibility:visible!important;visibility:visible!important;opacity:1!important;transform:none!important;filter:none!important;position:static!important}.kh-sw .kh-sw__nojs-title{display:block!important}.kh-sw .kh-sw__pos,.kh-sw .kh-sw__stage::after{display:none!important}</style></noscript>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- fixed CSS string.
	}

	/**
	 * Schedule the no-JS fallback once (called by render.php).
	 *
	 * @return void
	 */
	function kinetichub_sw_schedule_noscript_fallback() {
		if ( ! has_action( 'wp_head', 'kinetichub_sw_print_noscript_fallback' ) && ! has_action( 'wp_footer', 'kinetichub_sw_print_noscript_fallback' ) ) {
			add_action( did_action( 'wp_head' ) ? 'wp_footer' : 'wp_head', 'kinetichub_sw_print_noscript_fallback' );
		}
	}

	/**
	 * Script-load failure fallback: if the view script cannot load (blocked, 404,
	 * network error), mark the document so index.css shows every panel stacked,
	 * exactly as without JavaScript. Touches only this block's own script tag.
	 *
	 * @param string $tag    The script tag.
	 * @param string $handle The script handle.
	 * @return string
	 */
	function kinetichub_sw_script_onerror( $tag, $handle ) {
		if ( 'kinetichub-switcher-view-script' !== $handle || false !== strpos( $tag, 'onerror=' ) ) {
			return $tag;
		}

		return preg_replace(
			'/<script(?=[^>]*\ssrc=)/',
			'<script onerror="document.documentElement.classList.add(\'kh-sw-failed\')"',
			$tag,
			1
		);
	}

	add_filter( 'pre_render_block', 'kinetichub_sw_gate', 10, 3 );
	add_filter( 'script_loader_tag', 'kinetichub_sw_script_onerror', 10, 2 );
}
