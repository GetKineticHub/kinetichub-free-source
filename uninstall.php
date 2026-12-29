<?php
/**
 * Uninstall cleanup for kinetichub.
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

/*
 * Keep uninstall conservative:
 * - remove only plugin-owned options/transients;
 * - do not touch posts, reusable blocks, uploaded media, or third-party data.
 */

delete_option( 'kinetichub_version' );
delete_option( 'kinetichub_settings' );
delete_option( 'kinetichub_admin_notice_dismissed' );
delete_option( 'kinetichub_review_first_seen' );
delete_option( 'kinetichub_review_block_used' );

delete_site_option( 'kinetichub_version' );
delete_site_option( 'kinetichub_settings' );
delete_site_option( 'kinetichub_admin_notice_dismissed' );
delete_site_option( 'kinetichub_review_first_seen' );
delete_site_option( 'kinetichub_review_block_used' );

/*
 * kinetichub_global_settings (accent colour, Block Availability and the other dashboard
 * settings) is shared by every KineticHub edition. While another edition's main file is
 * still installed, active or not, that edition keeps using the option, so it stays. It is
 * removed with the last installed edition. The other editions' uninstall cleanup checks
 * the same three folders.
 */
$kinetichub_keep_shared_settings = false;

foreach ( array( 'kinetichub', 'kinetichub-premium', 'kinetichub-suite' ) as $kinetichub_edition_folder ) {
	$kinetichub_edition_basename = $kinetichub_edition_folder . '/kinetichub.php';

	if ( WP_UNINSTALL_PLUGIN !== $kinetichub_edition_basename && is_file( WP_PLUGIN_DIR . '/' . $kinetichub_edition_basename ) ) {
		$kinetichub_keep_shared_settings = true;
		break;
	}
}

if ( ! $kinetichub_keep_shared_settings ) {
	delete_option( 'kinetichub_global_settings' );
	delete_site_option( 'kinetichub_global_settings' );
}

global $wpdb;

if ( isset( $wpdb ) && $wpdb instanceof wpdb ) {
	$wpdb->query(
		$wpdb->prepare(
			"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s",
			$wpdb->esc_like( '_transient_kinetichub_' ) . '%'
		)
	);

	$wpdb->query(
		$wpdb->prepare(
			"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s",
			$wpdb->esc_like( '_transient_timeout_kinetichub_' ) . '%'
		)
	);

	if ( is_multisite() ) {
		$wpdb->query(
			$wpdb->prepare(
				"DELETE FROM {$wpdb->sitemeta} WHERE meta_key LIKE %s",
				$wpdb->esc_like( '_site_transient_kinetichub_' ) . '%'
			)
		);

		$wpdb->query(
			$wpdb->prepare(
				"DELETE FROM {$wpdb->sitemeta} WHERE meta_key LIKE %s",
				$wpdb->esc_like( '_site_transient_timeout_kinetichub_' ) . '%'
			)
		);
	}
}