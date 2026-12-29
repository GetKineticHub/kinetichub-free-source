<?php
/**
 * KineticHub block previews: the files a block ships for its dashboard card and its
 * Inserter preview, shared by both editions.
 *
 * Files (M11a):
 *   assets/previews/<id>-poster.webp       static poster (also .jpg / .png)
 *   assets/previews/<id>.webp              animated preview, requested only on demand
 *   assets/previews/pro/<id>-poster.webp   optional override for the Pro package, when the
 *   assets/previews/pro/<id>.webp          block's preview shows a Pro capability
 *
 * Every file is used only if it exists in the installed package. The FREE package never
 * contains assets/previews/pro/, so each edition shows exactly the previews its own package
 * ships, and a preview never shows a capability that edition does not have.
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/kinetichub-block-inventory.php';

if ( ! function_exists( 'kinetichub_preview_assets' ) ) {
	/**
	 * Resolves the preview files a block ships in this package.
	 *
	 * A poster and its animation always come from the same folder: the override folder is
	 * used only when it holds the poster.
	 *
	 * @param string $id          Inventory id.
	 * @param string $plugin_path Plugin directory path with trailing slash.
	 * @param string $plugin_url  Plugin directory URL with trailing slash.
	 * @param string $version     Plugin version, used as cache buster.
	 * @return array{poster: string, animated: string} URLs, '' when absent.
	 */
	function kinetichub_preview_assets( $id, $plugin_path, $plugin_url, $version ) {
		foreach ( array( 'assets/previews/pro/', 'assets/previews/' ) as $dir ) {
			foreach ( array( 'webp', 'jpg', 'png' ) as $ext ) {
				$rel = $dir . $id . '-poster.' . $ext;

				if ( ! file_exists( $plugin_path . $rel ) ) {
					continue;
				}

				$found = array(
					'poster'   => add_query_arg( 'ver', $version, $plugin_url . $rel ),
					'animated' => '',
				);

				// An animation is offered only together with a poster, so nothing has to
				// download an animated file to show a resting state.
				$animated = $dir . $id . '.webp';
				if ( file_exists( $plugin_path . $animated ) ) {
					$found['animated'] = add_query_arg( 'ver', $version, $plugin_url . $animated );
				}

				return $found;
			}
		}

		return array(
			'poster'   => '',
			'animated' => '',
		);
	}
}

if ( ! function_exists( 'kinetichub_inserter_preview_data' ) ) {
	/**
	 * The Inserter preview files of every block built into this package, keyed by block name.
	 *
	 * @param string $plugin_path Plugin directory path with trailing slash.
	 * @param string $plugin_url  Plugin directory URL with trailing slash.
	 * @param string $version     Plugin version.
	 * @return array<string, array{poster: string, animated: string}>
	 */
	function kinetichub_inserter_preview_data( $plugin_path, $plugin_url, $version ) {
		$data = array();

		foreach ( kinetichub_block_inventory() as $id => $entry ) {
			if ( 'available' !== $entry['status'] || ! file_exists( $plugin_path . 'build/blocks/' . $id . '/block.json' ) ) {
				continue;
			}

			$files = kinetichub_preview_assets( $id, $plugin_path, $plugin_url, $version );
			if ( '' !== $files['poster'] ) {
				$data[ $entry['name'] ] = $files;
			}
		}

		return $data;
	}
}

if ( ! function_exists( 'kinetichub_enqueue_inserter_previews' ) ) {
	/**
	 * Gives the block editor the Inserter preview files (editor screens only).
	 *
	 * The data is a few URLs. The images themselves load only when the Inserter shows a
	 * block's preview, which core does on mouse hover.
	 */
	function kinetichub_enqueue_inserter_previews() {
		$data = kinetichub_inserter_preview_data( kinetichub_PATH, kinetichub_URL, kinetichub_VERSION );

		if ( empty( $data ) ) {
			return;
		}

		wp_register_script( 'kinetichub-inserter-previews', false, array(), kinetichub_VERSION, false );
		wp_enqueue_script( 'kinetichub-inserter-previews' );
		wp_add_inline_script(
			'kinetichub-inserter-previews',
			'window.kinetichubPreviews = ' . wp_json_encode( $data, JSON_UNESCAPED_SLASHES ) . ';'
		);
	}

	add_action( 'enqueue_block_editor_assets', 'kinetichub_enqueue_inserter_previews' );
}
