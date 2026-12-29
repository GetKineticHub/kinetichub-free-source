<?php
/**
 * KineticHub Global Settings: the stored option and its REST route, shared by both editions.
 *
 * Option `kinetichub_global_settings` (an array). Route `kinetichub/v1/settings`:
 *   GET   the dashboard settings as stored: only the fields listed in
 *         kinetichub_settings_fields() that exist in the option. Missing fields are not filled
 *         in (the dashboard applies the defaults), and nothing else is returned.
 *   POST  a partial update (merge on save). Only the fields sent are validated and changed;
 *         every other stored value is kept as stored, including fields this route never
 *         manages (licence data, values from other versions or editions). activeBlocks is
 *         merged per block. The option is written only when a value actually changes, and
 *         missing values are never written just to express a default.
 *
 * Validation (a request is applied completely or not at all; a rejected request writes
 * nothing): the body must be a JSON object; accentColor a #rgb/#rrggbb hex; activeBlocks an
 * object whose keys are managed inventory ids (kinetichub_managed_block_ids()) and whose
 * values are booleans; the hidden legacy fields keep their 1.3.0 rules. A value identical to
 * the stored one is accepted unchanged, so a client that sends back a complete stored copy
 * (the 1.4.0 M3b dashboard did) keeps working. Fields that are not dashboard settings are
 * ignored and never stored from a request.
 *
 * Permissions: a valid wp_rest nonce in X-WP-Nonce and the manage_options capability.
 *
 * @package kinetichub
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/kinetichub-block-inventory.php';

if ( ! defined( 'KINETICHUB_SETTINGS_OPTION' ) ) {
	define( 'KINETICHUB_SETTINGS_OPTION', 'kinetichub_global_settings' );
}

if ( ! function_exists( 'kinetichub_settings_fields' ) ) {
	/**
	 * The settings this route reads and writes, with their validation type. Glass Intensity,
	 * Global Lerp, Performance Mode, Enable Mobile Motion and Asset Optimization are no longer
	 * shown by the dashboard; they stay valid fields so their values and behaviour are kept.
	 *
	 * @return array<string, string> Field => type.
	 */
	function kinetichub_settings_fields() {
		return array(
			'accentColor'        => 'color',
			'activeBlocks'       => 'blocks',
			'performanceMode'    => 'mode',
			'globalLerp'         => 'lerp',
			'glassIntensity'     => 'glass',
			'enableMobileMotion' => 'bool',
			'assetOptimization'  => 'bool',
		);
	}
}

if ( ! function_exists( 'kinetichub_settings_defaults' ) ) {
	/**
	 * Effective defaults of the scalar fields: the value a missing field has. A request that
	 * sends exactly this value for a field the option does not hold changes nothing, so the
	 * default is never written into the option just to state it. (A missing activeBlocks
	 * entry means available; see kinetichub_block_is_available().)
	 *
	 * @return array<string, mixed>
	 */
	function kinetichub_settings_defaults() {
		return array(
			'accentColor'        => '#10b981',
			'performanceMode'    => 'balanced',
			'globalLerp'         => 0.08,
			'glassIntensity'     => 20,
			'enableMobileMotion' => true,
			'assetOptimization'  => true,
		);
	}
}

if ( ! function_exists( 'kinetichub_settings_stored' ) ) {
	/**
	 * The stored option as an array (anything else reads as empty).
	 *
	 * @return array
	 */
	function kinetichub_settings_stored() {
		$stored = get_option( KINETICHUB_SETTINGS_OPTION, array() );

		return is_array( $stored ) ? $stored : array();
	}
}

if ( ! function_exists( 'kinetichub_settings_public' ) ) {
	/**
	 * The dashboard view of a stored option: the managed fields that exist, as stored.
	 *
	 * @param array $stored Stored option.
	 * @return object JSON object (an empty option is {}, never []).
	 */
	function kinetichub_settings_public( $stored ) {
		$view = array();

		foreach ( array_keys( kinetichub_settings_fields() ) as $field ) {
			if ( ! array_key_exists( $field, $stored ) ) {
				continue;
			}

			if ( 'activeBlocks' === $field ) {
				if ( is_array( $stored[ $field ] ) ) {
					$view[ $field ] = (object) $stored[ $field ];
				}
				continue;
			}

			$view[ $field ] = $stored[ $field ];
		}

		return (object) $view;
	}
}

if ( ! function_exists( 'kinetichub_settings_bool' ) ) {
	/**
	 * Strict boolean parsing: true/false, 1/0, "1"/"0", "true"/"false".
	 *
	 * @param mixed $value Value.
	 * @return bool|null Null when the value is not a boolean.
	 */
	function kinetichub_settings_bool( $value ) {
		if ( is_bool( $value ) ) {
			return $value;
		}

		if ( in_array( $value, array( 1, '1', 'true' ), true ) ) {
			return true;
		}

		if ( in_array( $value, array( 0, '0', 'false' ), true ) ) {
			return false;
		}

		return null;
	}
}

if ( ! function_exists( 'kinetichub_settings_error' ) ) {
	/**
	 * A 400 validation error.
	 *
	 * @param string $field   Field name.
	 * @param string $message Message.
	 * @return WP_Error
	 */
	function kinetichub_settings_error( $field, $message ) {
		return new WP_Error(
			'kinetichub_invalid_settings',
			$message,
			array(
				'status' => 400,
				'field'  => $field,
			)
		);
	}
}

if ( ! function_exists( 'kinetichub_settings_merge' ) ) {
	/**
	 * Validates a partial update and merges it into the stored option.
	 *
	 * @param array $stored Stored option.
	 * @param mixed $params Decoded request body.
	 * @return array|WP_Error The option to store, or the reason the request was rejected.
	 */
	function kinetichub_settings_merge( $stored, $params ) {
		if ( ! is_array( $params ) || ( array() !== $params && array_keys( $params ) === range( 0, count( $params ) - 1 ) ) ) {
			return kinetichub_settings_error( '', __( 'The settings must be sent as a JSON object.', 'kinetichub' ) );
		}

		$fields   = kinetichub_settings_fields();
		$defaults = kinetichub_settings_defaults();
		$next     = $stored;

		foreach ( $params as $field => $value ) {
			if ( ! isset( $fields[ $field ] ) ) {
				// Not a dashboard setting: never stored from a request; a stored value stays as it is.
				continue;
			}

			// Sending back the stored value is not a change, whatever that value is.
			if ( 'activeBlocks' !== $field && array_key_exists( $field, $stored ) && $stored[ $field ] === $value ) {
				continue;
			}

			switch ( $fields[ $field ] ) {
				case 'color':
					if ( ! is_string( $value ) || ! preg_match( '/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/', $value ) ) {
						return kinetichub_settings_error( $field, __( 'The accent color must be a hex color such as #10b981.', 'kinetichub' ) );
					}
					$next[ $field ] = $value;
					break;

				case 'mode':
					if ( ! in_array( $value, array( 'balanced', 'eco', 'performance' ), true ) ) {
						return kinetichub_settings_error( $field, __( 'Invalid performance mode.', 'kinetichub' ) );
					}
					$next[ $field ] = $value;
					break;

				case 'lerp':
					if ( ! is_numeric( $value ) ) {
						return kinetichub_settings_error( $field, __( 'Invalid number.', 'kinetichub' ) );
					}
					$next[ $field ] = max( 0.01, min( 0.2, floatval( $value ) ) );
					break;

				case 'glass':
					if ( ! is_numeric( $value ) ) {
						return kinetichub_settings_error( $field, __( 'Invalid number.', 'kinetichub' ) );
					}
					$next[ $field ] = max( 0, min( 50, intval( $value ) ) );
					break;

				case 'bool':
					$bool = kinetichub_settings_bool( $value );
					if ( null === $bool ) {
						return kinetichub_settings_error( $field, __( 'Invalid on/off value.', 'kinetichub' ) );
					}
					$next[ $field ] = $bool;
					break;

				case 'blocks':
					// An empty JSON object can arrive decoded as an empty list.
					if ( ! is_array( $value ) || ( array() !== $value && array_keys( $value ) === range( 0, count( $value ) - 1 ) ) ) {
						return kinetichub_settings_error( $field, __( 'Block Availability must be sent as an object.', 'kinetichub' ) );
					}

					$managed = array_flip( kinetichub_managed_block_ids() );
					$current = isset( $stored['activeBlocks'] ) && is_array( $stored['activeBlocks'] ) ? $stored['activeBlocks'] : array();
					$blocks  = isset( $next['activeBlocks'] ) && is_array( $next['activeBlocks'] ) ? $next['activeBlocks'] : array();

					foreach ( $value as $id => $state ) {
						$id = (string) $id;

						// An echo of a stored entry (even for a block this version does not manage) is no change.
						if ( array_key_exists( $id, $current ) && $current[ $id ] === $state ) {
							continue;
						}

						if ( ! isset( $managed[ $id ] ) ) {
							return kinetichub_settings_error(
								$field,
								/* translators: %s: block identifier sent in the request. */
								sprintf( __( 'Unknown or unmanaged block: %s', 'kinetichub' ), sanitize_key( $id ) )
							);
						}

						$bool = kinetichub_settings_bool( $state );
						if ( null === $bool ) {
							return kinetichub_settings_error( $field, __( 'Block Availability values must be true or false.', 'kinetichub' ) );
						}

						// "Available" for a block without an entry is already the effective default.
						if ( true === $bool && ! array_key_exists( $id, $current ) ) {
							continue;
						}

						$blocks[ $id ] = $bool;
					}

					if ( $blocks !== $current ) {
						$next['activeBlocks'] = $blocks;
					}
					break;
			}

			// A scalar default sent for a field the option does not hold is not written.
			if ( 'activeBlocks' !== $field && ! array_key_exists( $field, $stored ) && array_key_exists( $field, $defaults ) ) {
				$same = 'color' === $fields[ $field ] ? strtolower( $next[ $field ] ) === $defaults[ $field ] : $next[ $field ] === $defaults[ $field ];
				if ( $same ) {
					unset( $next[ $field ] );
				}
			}
		}

		return $next;
	}
}

if ( ! function_exists( 'kinetichub_settings_rest_permission' ) ) {
	/**
	 * REST permission: a valid wp_rest nonce in X-WP-Nonce, and manage_options.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return bool|WP_Error
	 */
	function kinetichub_settings_rest_permission( $request ) {
		$nonce = $request->get_header( 'X-WP-Nonce' );

		if ( ! $nonce || ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			return new WP_Error(
				'rest_forbidden',
				esc_html__( 'Invalid or missing nonce.', 'kinetichub' ),
				array( 'status' => 403 )
			);
		}

		return current_user_can( 'manage_options' );
	}
}

if ( ! function_exists( 'kinetichub_settings_rest_get' ) ) {
	/**
	 * GET handler.
	 *
	 * @return WP_REST_Response
	 */
	function kinetichub_settings_rest_get() {
		return rest_ensure_response( kinetichub_settings_public( kinetichub_settings_stored() ) );
	}
}

if ( ! function_exists( 'kinetichub_settings_rest_save' ) ) {
	/**
	 * POST handler: merge, write only on change, and confirm the write from the database.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	function kinetichub_settings_rest_save( $request ) {
		global $wpdb;

		$raw    = get_option( KINETICHUB_SETTINGS_OPTION, null );
		$stored = is_array( $raw ) ? $raw : array();
		$next   = kinetichub_settings_merge( $stored, $request->get_json_params() );

		if ( is_wp_error( $next ) ) {
			return $next;
		}

		$changed = $next !== $stored;

		if ( $changed ) {
			update_option( KINETICHUB_SETTINGS_OPTION, $next );

			// update_option() returns false both for "unchanged" and for a failed write, so the
			// result is confirmed against the database row itself.
			$row = $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", KINETICHUB_SETTINGS_OPTION ) );

			if ( null === $row || maybe_unserialize( $row ) !== $next ) {
				wp_cache_delete( KINETICHUB_SETTINGS_OPTION, 'options' );
				wp_cache_delete( 'alloptions', 'options' );

				return new WP_Error(
					'kinetichub_settings_not_saved',
					__( 'The settings could not be written to the database. Nothing was changed.', 'kinetichub' ),
					array( 'status' => 500 )
				);
			}
		}

		return rest_ensure_response(
			array(
				'success'  => true,
				'changed'  => $changed,
				'settings' => kinetichub_settings_public( $changed ? $next : $stored ),
			)
		);
	}
}

if ( ! function_exists( 'kinetichub_settings_register_routes' ) ) {
	/**
	 * Registers kinetichub/v1/settings (GET + POST).
	 */
	function kinetichub_settings_register_routes() {
		register_rest_route(
			'kinetichub/v1',
			'/settings',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => 'kinetichub_settings_rest_get',
					'permission_callback' => 'kinetichub_settings_rest_permission',
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => 'kinetichub_settings_rest_save',
					'permission_callback' => 'kinetichub_settings_rest_permission',
				),
			)
		);
	}
}
