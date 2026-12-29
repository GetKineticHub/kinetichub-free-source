<?php
/**
 * Kinetic Marquee - block patterns (1.4.0).
 *
 * Loaded by kinetichub_register_blocks() right after the block is registered, and
 * only while Kinetic Marquee is offered in the inserter: a pattern for a block an
 * administrator has hidden would put that block back on the page through the side
 * door. Nothing here touches the block itself, and saved content never depends on it.
 *
 * Logo River: two ordinary Marquee blocks in the Trusted By look, the second running
 * the other way (Reverse Direction). No engine change and no shared state between the
 * rows - each is a complete marquee with its own pause control. The rows start empty:
 * the author adds their own logos, so no image ships with the plugin.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( function_exists( 'register_block_pattern' ) && class_exists( 'WP_Block_Patterns_Registry' ) && ! WP_Block_Patterns_Registry::get_instance()->is_registered( 'kinetichub/marquee-logo-river' ) ) {
	register_block_pattern(
		'kinetichub/marquee-logo-river',
		array(
			'title'         => __( 'Logo River (two rows)', 'kinetichub' ),
			'description'   => __( 'Two Kinetic Marquee rows of logos moving in opposite directions. Add your logos to each row.', 'kinetichub' ),
			'categories'    => array( 'gallery' ),
			'keywords'      => array( 'logos', 'marquee', 'clients', 'partners', 'trusted by', 'logo river' ),
			'viewportWidth' => 1280,
			'content'       => '<!-- wp:group {"align":"full","layout":{"type":"constrained"}} -->
<div class="wp-block-group alignfull"><!-- wp:kinetichub/marquee {"itemHeight":56,"speed":45,"liftEffect":false,"showFrame":false} /-->

<!-- wp:kinetichub/marquee {"itemHeight":56,"speed":45,"liftEffect":false,"showFrame":false,"reverseDirection":true} /--></div>
<!-- /wp:group -->',
		)
	);
}
