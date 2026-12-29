<?php
/**
 * Switcher Panel - server render (Content Mode).
 *
 * Reached only when the pre_render_block gate (includes/kinetichub-switcher.php)
 * lets a Content Mode panel render normally; Media Mode panels, misplaced panels
 * and panels beyond the cap are answered by the gate itself. $content holds the
 * panel's rendered inner blocks.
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

if ( ! function_exists( 'kinetichub_sw_render_panel' ) ) {
	return;
}

$kh_swp_mode = isset( $block->context['kinetichub/switcher-mode'] ) && 'content' === $block->context['kinetichub/switcher-mode'] ? 'content' : 'media';

echo kinetichub_sw_render_panel( $attributes, 'content' === $kh_swp_mode ? $content : '', $kh_swp_mode ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside; $content is rendered blocks.
