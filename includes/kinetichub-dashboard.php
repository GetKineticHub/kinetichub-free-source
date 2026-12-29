<?php
/**
 * KineticHub dashboard: the data the admin app receives, shared by both editions.
 *
 * Loaded only on the KineticHub dashboard screen (enqueue_admin_assets), never on the
 * frontend. Everything here is static product data or a read of the current site; it
 * holds no licence data. Edition-specific copy and links live in the edition entry
 * scripts (src/admin/index.js, src/admin-free/index.js), chosen at build time.
 *
 * Preview assets: see includes/kinetichub-previews.php (the same files feed the Inserter).
 * Each file is used only if it exists in the installed package, so every edition shows
 * exactly the previews its own package ships. Without a poster the dashboard draws its
 * built-in illustration.
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/kinetichub-block-inventory.php';
require_once __DIR__ . '/kinetichub-previews.php';

if ( ! function_exists( 'kinetichub_dashboard_data' ) ) {
	/**
	 * Builds the dashboard data object.
	 *
	 * @param array $args {
	 *     Dashboard inputs.
	 *
	 *     @type string $version     Plugin version.
	 *     @type string $plugin_path Plugin directory path with trailing slash.
	 *     @type string $plugin_url  Plugin directory URL with trailing slash.
	 *     @type string $main_file   Absolute path of the main plugin file.
	 *     @type array  $settings    Stored kinetichub_global_settings (as read, not normalized).
	 * }
	 * @return array
	 */
	function kinetichub_dashboard_data( $args ) {
		$version     = (string) $args['version'];
		$plugin_path = (string) $args['plugin_path'];
		$plugin_url  = (string) $args['plugin_url'];
		$settings    = is_array( $args['settings'] ) ? $args['settings'] : array();
		$active      = isset( $settings['activeBlocks'] ) && is_array( $settings['activeBlocks'] ) ? $settings['activeBlocks'] : array();
		$registry    = WP_Block_Type_Registry::get_instance();
		$categories  = kinetichub_block_categories();
		$blocks      = array();

		foreach ( kinetichub_block_inventory() as $id => $entry ) {
			// Only blocks built into this package are listed: a planned block, or one whose
			// build is missing, never appears as installed.
			if ( 'available' !== $entry['status'] || ! file_exists( $plugin_path . 'build/blocks/' . $id . '/block.json' ) ) {
				continue;
			}

			$toggle = 'toggle' === $entry['availability'];

			$blocks[] = array(
				'id'           => $id,
				'name'         => $entry['name'],
				'title'        => $entry['title'],
				'description'  => $entry['description'],
				'category'     => isset( $categories[ $entry['category'] ] ) ? $entry['category'] : 'content',
				'docs'         => $entry['docs'],
				'demo'         => $entry['demo'],
				'since'        => $entry['since'],
				'availability' => $toggle ? 'toggle' : 'always',
				// Block Availability, the same rule registration applies (available unless stored
				// as false); every listed block is registered either way.
				'enabled'      => $toggle ? kinetichub_block_is_available( $active, $id ) : true,
				'registered'   => $registry->is_registered( $entry['name'] ),
				'preview'      => kinetichub_preview_assets( $id, $plugin_path, $plugin_url, $version ),
			);
		}

		$category_list = array();
		foreach ( $categories as $category_id => $label ) {
			$category_list[] = array(
				'id'    => $category_id,
				'label' => $label,
			);
		}

		$headers = get_file_data(
			(string) $args['main_file'],
			array(
				'requiresWp'  => 'Requires at least',
				'requiresPhp' => 'Requires PHP',
			)
		);

		$site = 'https://getkinetichub.com/';

		return array(
			'version'    => $version,
			'restUrl'    => esc_url_raw( rest_url() ),
			'nonce'      => wp_create_nonce( 'wp_rest' ),
			'logo'       => add_query_arg( 'ver', $version, $plugin_url . 'assets/brand/kinetichub-mark.webp' ),
			'blocks'     => $blocks,
			'categories' => $category_list,
			'featured'   => array( 'kinetic-image-hotspot', 'kinetic-switcher', 'kinetic-image-hero', 'kinetic-magnetic-button' ),
			'showcase'   => array( 'kinetic-image-hotspot', 'kinetic-switcher', 'kinetic-typography' ),
			// Highlights of the latest published release (product page and changelog). Updated
			// at release preparation; never lists unreleased work.
			'whatsNew'   => array(
				'version' => '1.4.0',
				'url'     => $site . 'kinetichub-1-4-0-release/',
				'items'   => array(
					array(
						'block' => 'kinetic-switcher',
						'title' => __( 'Two new blocks', 'kinetichub' ),
						'text'  => __( 'Comparison Table compares plans, products and prices with a Show differences only filter. Switcher swaps images or content panels with accessible tabs.', 'kinetichub' ),
					),
					array(
						'block' => 'kinetic-hero-mesh',
						'title' => __( 'Quick Presets in six more blocks', 'kinetichub' ),
						'text'  => __( 'Hero Mesh, Marquee, Before/After, Audio Player, Scroll Divider and Ambient Aura now start from visual preset cards.', 'kinetichub' ),
					),
					array(
						'block' => 'kinetic-split-scroll',
						'title' => __( 'More from your favourite blocks', 'kinetichub' ),
						'text'  => __( 'Split Scroll stacks sections into place, Ambient Aura adds film grain, Marquee scrolls text, and Audio Player adds playback speed and a transcript.', 'kinetichub' ),
					),
					array(
						'title' => __( 'A redesigned dashboard', 'kinetichub' ),
						'text'  => __( 'Browse every block with animated previews, here and in the block inserter, and hide blocks you do not use without affecting existing pages.', 'kinetichub' ),
					),
				),
			),
			'links'      => array(
				'docs'           => $site . 'docs/',
				'gettingStarted' => $site . 'docs/category/getting-started/',
				'blockDocs'      => $site . 'docs/category/blocks-library/',
				'accessibility'  => $site . 'docs/reduced-motion-and-accessibility/',
				'newPage'        => admin_url( 'post-new.php?post_type=page' ),
			),
			'system'     => array(
				'wordpress'   => get_bloginfo( 'version' ),
				'php'         => PHP_VERSION,
				'theme'       => wp_get_theme()->get( 'Name' ),
				'requiresWp'  => isset( $headers['requiresWp'] ) ? $headers['requiresWp'] : '',
				'requiresPhp' => isset( $headers['requiresPhp'] ) ? $headers['requiresPhp'] : '',
			),
		);
	}
}
