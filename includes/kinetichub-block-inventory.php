<?php
/**
 * KineticHub block inventory: the single authoritative list of the plugin's blocks.
 *
 * Block registration, settings validation, Block Availability and the dashboard all read
 * this file; no other file lists the blocks. Each entry describes a block, never a licence
 * or a site state:
 *   id            stable identifier; also the build folder (build/blocks/<id>), the
 *                 activeBlocks settings key and the preview asset base name
 *   name          registered block name (must match the block.json "name")
 *   title         display name (short; the registered title adds "Kinetic")
 *   description   short, utility-focused description
 *   category      dashboard category id (see kinetichub_block_categories())
 *   docs, demo    documentation and live demo pages ('' when none exists yet)
 *   availability  'toggle' = Block Availability is managed in the settings (activeBlocks);
 *                 'always' = always available in the inserter, never managed. Every public
 *                 block is 'toggle' (owner decision, 2026-12-27): the check below fails on an
 *                 available 'always' entry.
 *   children      internal child blocks, build folder => block name; registered with the
 *                 parent and never listed publicly. The parent is registered only when every
 *                 child build exists.
 *   include       server helpers to load before the block is registered (path relative to
 *                 the plugin root), or ''
 *   since         first release that shipped the block
 *   status        'available' (built and registered), or 'planned' (not built: never
 *                 registered, validated or shown)
 *
 * Block Availability (1.4.0) decides only whether a block is offered for insertion. Every
 * available block is ALWAYS registered, so content that already uses it keeps rendering,
 * loading its assets and staying editable; an unavailable block is registered with
 * supports.inserter = false (see kinetichub_register_blocks()).
 *
 * `npm run check:block-inventory` (scripts/check-block-inventory.js) checks this file against
 * block.json files, build folders and the main plugin files.
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'kinetichub_block_categories' ) ) {
	/**
	 * Dashboard block categories, in display order.
	 *
	 * @return array<string, string> Category id => label.
	 */
	function kinetichub_block_categories() {
		return array(
			'backgrounds' => __( 'Heroes & Backgrounds', 'kinetichub' ),
			'interaction' => __( 'Interaction', 'kinetichub' ),
			'scroll'      => __( 'Scroll & Motion', 'kinetichub' ),
			'content'     => __( 'Content & Media', 'kinetichub' ),
		);
	}
}

if ( ! function_exists( 'kinetichub_block_inventory' ) ) {
	/**
	 * The public block inventory, keyed by id, in alphabetical order of id.
	 *
	 * @return array<string, array> Inventory entries.
	 */
	function kinetichub_block_inventory() {
		$site = 'https://getkinetichub.com/';

		$entries = array(
			array(
				'id'          => 'kinetic-ambient-aura',
				'name'        => 'kinetichub/ambient-aura',
				'title'       => __( 'Ambient Aura', 'kinetichub' ),
				'description' => __( 'Soft ambient glows that give any section atmosphere.', 'kinetichub' ),
				'category'    => 'backgrounds',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-audio-player',
				'name'        => 'kinetichub/audio-player',
				'title'       => __( 'Audio Player', 'kinetichub' ),
				'description' => __( 'A refined player for podcasts, music and voice notes.', 'kinetichub' ),
				'category'    => 'content',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-before-after',
				'name'        => 'kinetichub/before-after',
				'title'       => __( 'Before/After', 'kinetichub' ),
				'description' => __( 'Reveal transformations with a smooth comparison slider.', 'kinetichub' ),
				'category'    => 'interaction',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-box',
				'name'        => 'kinetichub/kinetic-box',
				'title'       => __( 'Kinetic Box', 'kinetichub' ),
				'description' => __( 'Structured containers with motion-ready layouts and hover interactions.', 'kinetichub' ),
				'category'    => 'content',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-comparison-table',
				'name'        => 'kinetichub/comparison-table',
				'title'       => __( 'Comparison Table', 'kinetichub' ),
				'description' => __( 'Clear plan and feature comparisons that help visitors decide.', 'kinetichub' ),
				'category'    => 'content',
				'since'       => '1.4.0',
				'include'     => 'includes/kinetichub-comparison-table.php',
			),
			array(
				'id'          => 'kinetic-cursor-reveal',
				'name'        => 'kinetichub/cursor-reveal',
				'title'       => __( 'Cursor Reveal', 'kinetichub' ),
				'description' => __( 'An interactive list that reveals images as the cursor moves.', 'kinetichub' ),
				'category'    => 'interaction',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-hero-mesh',
				'name'        => 'kinetichub/hero-mesh',
				'title'       => __( 'Hero Mesh', 'kinetichub' ),
				'description' => __( 'Animated generative backgrounds for bold hero sections.', 'kinetichub' ),
				'category'    => 'backgrounds',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-image-hero',
				'name'        => 'kinetichub/image-hero',
				'title'       => __( 'Image Hero', 'kinetichub' ),
				'description' => __( 'Art-directed photographic heroes with layered image compositions.', 'kinetichub' ),
				'category'    => 'backgrounds',
				'since'       => '1.2.0',
			),
			array(
				'id'          => 'kinetic-image-hotspot',
				'name'        => 'kinetichub/image-hotspot',
				'title'       => __( 'Image Hotspot', 'kinetichub' ),
				'description' => __( 'Annotated images with callouts, guided tours and linked legends.', 'kinetichub' ),
				'category'    => 'interaction',
				'since'       => '1.3.0',
			),
			array(
				'id'          => 'kinetic-magnetic-button',
				'name'        => 'kinetichub/magnetic-button',
				'title'       => __( 'Magnetic Button', 'kinetichub' ),
				'description' => __( 'Calls to action that respond to the pointer.', 'kinetichub' ),
				'category'    => 'interaction',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-marquee',
				'name'        => 'kinetichub/marquee',
				'title'       => __( 'Marquee', 'kinetichub' ),
				'description' => __( 'Seamless scrolling bands of logos and images.', 'kinetichub' ),
				'category'    => 'scroll',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-scroll-divider',
				'name'        => 'kinetichub/scroll-divider',
				'title'       => __( 'Scroll Divider', 'kinetichub' ),
				'description' => __( 'Section transitions that draw in as the reader scrolls.', 'kinetichub' ),
				'category'    => 'scroll',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-scroll-progress',
				'name'        => 'kinetichub/scroll-progress',
				'title'       => __( 'Scroll Progress', 'kinetichub' ),
				'description' => __( 'Show readers exactly where they are on the page.', 'kinetichub' ),
				'category'    => 'scroll',
				'since'       => '1.1.0',
			),
			array(
				'id'          => 'kinetic-split-scroll',
				'name'        => 'kinetichub/split-scroll',
				'title'       => __( 'Split Scroll', 'kinetichub' ),
				'description' => __( 'Pinned storytelling with media and text side by side.', 'kinetichub' ),
				'category'    => 'scroll',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-switcher',
				'name'        => 'kinetichub/switcher',
				'title'       => __( 'Switcher', 'kinetichub' ),
				'description' => __( 'Switch between images or rich content with accessible tabs and cards.', 'kinetichub' ),
				'category'    => 'interaction',
				'since'       => '1.4.0',
				'children'    => array( 'kinetic-switcher-panel' => 'kinetichub/switcher-panel' ),
				'include'     => 'includes/kinetichub-switcher.php',
			),
			array(
				'id'          => 'kinetic-typography',
				'name'        => 'kinetichub/typography',
				'title'       => __( 'Typography', 'kinetichub' ),
				'description' => __( 'Headlines with accent words, rotating words and reveals.', 'kinetichub' ),
				'category'    => 'content',
				'since'       => '1.0.0',
			),
			array(
				'id'          => 'kinetic-video-modal',
				'name'        => 'kinetichub/video-modal',
				'title'       => __( 'Video Modal', 'kinetichub' ),
				'description' => __( 'Poster-first video that opens in a focused lightbox.', 'kinetichub' ),
				'category'    => 'content',
				'since'       => '1.0.0',
			),
		);

		$inventory = array();

		foreach ( $entries as $entry ) {
			$id = $entry['id'];

			// Every released block has a documentation page and a live demo page on the
			// product site; an entry sets '' explicitly while those pages do not exist.
			$inventory[ $id ] = array_merge(
				array(
					'availability' => 'toggle',
					'children'     => array(),
					'include'      => '',
					'status'       => 'available',
					'docs'         => $site . 'docs/' . $id . '/',
					'demo'         => $site . 'blocks/' . $id . '/',
				),
				$entry
			);
		}

		return $inventory;
	}
}

if ( ! function_exists( 'kinetichub_managed_block_ids' ) ) {
	/**
	 * Ids of the blocks whose Block Availability the settings manage: built ('available')
	 * entries with availability 'toggle': every public block. Internal children (the
	 * Switcher Panel) and planned blocks are never managed.
	 *
	 * @return string[] Inventory ids, in inventory order.
	 */
	function kinetichub_managed_block_ids() {
		$ids = array();

		foreach ( kinetichub_block_inventory() as $id => $entry ) {
			if ( 'available' === $entry['status'] && 'toggle' === $entry['availability'] ) {
				$ids[] = $id;
			}
		}

		return $ids;
	}
}

if ( ! function_exists( 'kinetichub_block_is_available' ) ) {
	/**
	 * Effective Block Availability of a managed block: available unless the stored
	 * activeBlocks map holds exactly false for it. A missing key means available (the
	 * default); it is never written into the stored option just to express that default.
	 *
	 * @param mixed  $active_blocks Stored activeBlocks value (array or anything else).
	 * @param string $id            Inventory id.
	 * @return bool
	 */
	function kinetichub_block_is_available( $active_blocks, $id ) {
		return ! is_array( $active_blocks ) || ! isset( $active_blocks[ $id ] ) || false !== $active_blocks[ $id ];
	}
}

if ( ! function_exists( 'kinetichub_register_blocks' ) ) {
	/**
	 * Registers every built block of the inventory, from build/blocks/<id>.
	 *
	 * Every available block is registered whatever its Block Availability, so saved content
	 * keeps its server rendering, assets, attributes and editor support. A managed block that
	 * is not available is registered with supports.inserter = false: WordPress then leaves it
	 * out of the inserters, and nothing else about the block changes. Children are never
	 * hidden: the Switcher Panel keeps its own block.json supports whatever the Switcher's
	 * Block Availability, so an existing Switcher can still add, duplicate and edit panels.
	 *
	 * Conditions match the registration of 1.3.0/1.4.0 M3b: the managed blocks first, then
	 * any always-available ones (none since every public block is managed, so blocks now
	 * register in inventory order); a block is skipped when its block.json (or a child's)
	 * is missing; an entry's server helpers load just before it registers.
	 *
	 * @param string $plugin_path   Plugin directory path with trailing slash.
	 * @param mixed  $active_blocks Stored activeBlocks value.
	 * @return string[] Names of the blocks registered with supports.inserter = false.
	 */
	function kinetichub_register_blocks( $plugin_path, $active_blocks ) {
		$build     = $plugin_path . 'build/blocks/';
		$inventory = kinetichub_block_inventory();
		$hidden    = array();

		foreach ( $inventory as $id => $entry ) {
			if ( 'available' === $entry['status'] && 'toggle' === $entry['availability'] && ! kinetichub_block_is_available( $active_blocks, $id ) ) {
				$hidden[ $entry['name'] ] = true;
			}
		}

		$hide_from_inserter = static function ( $metadata ) use ( $hidden ) {
			if ( is_array( $metadata ) && isset( $metadata['name'] ) && isset( $hidden[ $metadata['name'] ] ) ) {
				$supports             = isset( $metadata['supports'] ) && is_array( $metadata['supports'] ) ? $metadata['supports'] : array();
				$supports['inserter'] = false;
				$metadata['supports'] = $supports;
			}

			return $metadata;
		};

		add_filter( 'block_type_metadata', $hide_from_inserter );

		foreach ( array( 'toggle', 'always' ) as $availability ) {
			foreach ( $inventory as $id => $entry ) {
				if ( 'available' !== $entry['status'] || $availability !== $entry['availability'] ) {
					continue;
				}

				$path = $build . $id;
				$ok   = is_dir( $path ) && file_exists( $path . '/block.json' );

				foreach ( array_keys( $entry['children'] ) as $child ) {
					$ok = $ok && file_exists( $build . $child . '/block.json' );
				}

				if ( ! $ok ) {
					continue;
				}

				if ( '' !== $entry['include'] ) {
					require_once $plugin_path . $entry['include'];
				}

				register_block_type( $path );

				foreach ( array_keys( $entry['children'] ) as $child ) {
					register_block_type( $build . $child );
				}
			}
		}

		remove_filter( 'block_type_metadata', $hide_from_inserter );

		// A block's own patterns (1.4.0: build/blocks/<id>/patterns.php) load after every
		// block is registered, and only for a block that is registered and offered in the
		// inserter. Block registration above is unchanged by this.
		$registry = WP_Block_Type_Registry::get_instance();
		foreach ( $inventory as $id => $entry ) {
			if ( 'available' !== $entry['status'] || isset( $hidden[ $entry['name'] ] ) || ! $registry->is_registered( $entry['name'] ) ) {
				continue;
			}

			if ( file_exists( $build . $id . '/patterns.php' ) ) {
				require_once $build . $id . '/patterns.php';
			}
		}

		return array_keys( $hidden );
	}
}
