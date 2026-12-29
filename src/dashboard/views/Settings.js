/**
 * Global Settings.
 *
 * Shows only the settings that change something today: the default accent color.
 * The other stored settings (glass intensity, global lerp, performance mode, mobile
 * motion, asset optimization) are no longer displayed and never sent; the server keeps
 * them as stored (includes/kinetichub-settings.php), so hiding them changes neither their values nor any
 * behaviour. Saving sends only the changed values (data.js), and the server merges them.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { isHexColor } from '../data';
import { ViewHeader } from '../ui';

const SWATCHES = [
	{
		value: '#10b981',
		label: __( 'Emerald (KineticHub default)', 'kinetichub' ),
	},
	{ value: '#7054D6', label: __( 'Violet', 'kinetichub' ) },
	{ value: '#18181B', label: __( 'Graphite', 'kinetichub' ) },
	{ value: '#2563EB', label: __( 'Blue', 'kinetichub' ) },
	{ value: '#D9480F', label: __( 'Orange', 'kinetichub' ) },
	{ value: '#C2255C', label: __( 'Raspberry', 'kinetichub' ) },
];

// Black or white text, whichever reads better on the given color.
const inkOn = ( hex ) => {
	const six = toSix( hex ).slice( 1 );
	const [ r, g, b ] = [ 0, 2, 4 ].map( ( i ) => {
		const c = parseInt( six.slice( i, i + 2 ), 16 ) / 255;
		return c <= 0.03928
			? c / 12.92
			: Math.pow( ( c + 0.055 ) / 1.055, 2.4 );
	} );
	const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	return ( lum + 0.05 ) / 0.05 > 1.05 / ( lum + 0.05 ) ? '#18181b' : '#fff';
};

const same = ( a, b ) =>
	String( a ).toLowerCase() === String( b ).toLowerCase();
const toSix = ( hex ) =>
	4 === hex.length
		? `#${ hex[ 1 ] }${ hex[ 1 ] }${ hex[ 2 ] }${ hex[ 2 ] }${ hex[ 3 ] }${ hex[ 3 ] }`
		: hex;

function copyText( text ) {
	if ( window.isSecureContext && window.navigator.clipboard ) {
		return window.navigator.clipboard.writeText( text );
	}

	return new Promise( ( resolve, reject ) => {
		const area = document.createElement( 'textarea' );
		area.value = text;
		area.setAttribute( 'readonly', '' );
		area.className = 'khd-offscreen';
		document.body.appendChild( area );
		area.select();

		let ok = false;
		try {
			ok = document.execCommand( 'copy' );
		} catch ( e ) {
			ok = false;
		}

		area.remove();
		if ( ok ) {
			resolve();
		} else {
			reject( new Error( 'copy' ) );
		}
	} );
}

function SystemInfo( { data, edition, ctx } ) {
	const [ status, setStatus ] = useState( '' );
	const timer = useRef( 0 );
	const { system, blocks, version } = data;

	useEffect( () => () => window.clearTimeout( timer.current ), [] );

	const rows = [
		[
			__( 'KineticHub', 'kinetichub' ),
			`${ version } (${ edition.label })`,
		],
		[ __( 'WordPress', 'kinetichub' ), system.wordpress ],
		[ __( 'PHP', 'kinetichub' ), system.php ],
		[ __( 'Theme', 'kinetichub' ), system.theme ],
		[
			__( 'Requires', 'kinetichub' ),
			system.requiresWp
				? `WordPress ${ system.requiresWp }, PHP ${ system.requiresPhp }`
				: '',
		],
	].filter( ( row ) => row[ 1 ] );

	const copy = () => {
		const enabled = blocks
			.filter( ( b ) => ctx.isEnabled( b ) )
			.map( ( b ) => b.name );
		const text = [
			...rows.map( ( [ k, v ] ) => `${ k }: ${ v }` ),
			`${ __( 'Blocks in the inserter', 'kinetichub' ) } (${ enabled.length }/${
				blocks.length
			}): ${ enabled.join( ', ' ) }`,
		].join( '\n' );

		copyText( text ).then(
			() => setStatus( __( 'System information copied.', 'kinetichub' ) ),
			() =>
				setStatus(
					__(
						'Copy failed. Select the details above and copy them manually.',
						'kinetichub'
					)
				)
		);
		window.clearTimeout( timer.current );
		timer.current = window.setTimeout( () => setStatus( '' ), 4000 );
	};

	return (
		<>
			<dl className="khd-kv">
				{ rows.map( ( [ k, v ] ) => (
					<div key={ k }>
						<dt>{ k }</dt>
						<dd>{ v }</dd>
					</div>
				) ) }
			</dl>
			<div className="khd-row-actions">
				<button
					type="button"
					className="khd-btn khd-btn--small"
					onClick={ copy }
				>
					{ __( 'Copy system info', 'kinetichub' ) }
				</button>
				<span role="status" className="khd-muted">
					{ status }
				</span>
			</div>
		</>
	);
}

export default function Settings( { data, edition, ctx } ) {
	const accent = ctx.accent;
	const [ text, setText ] = useState( accent );
	const ready = 'ready' === ctx.loadState;
	const valid = isHexColor( text.trim() );
	const enabledCount = data.blocks.filter( ( b ) =>
		ctx.isEnabled( b )
	).length;

	useEffect( () => {
		setText( ( current ) =>
			same( current.trim(), accent ) ? current : accent
		);
	}, [ accent ] );

	const onText = ( event ) => {
		const value = event.target.value;
		setText( value );
		if ( isHexColor( value.trim() ) ) {
			ctx.setAccent( value.trim() );
		}
	};

	return (
		<>
			<ViewHeader
				id="khd-h-settings"
				title={ __( 'Global Settings', 'kinetichub' ) }
				lead={ __(
					'Site-wide defaults for KineticHub blocks. Each block can still set its own colors in the editor.',
					'kinetichub'
				) }
			/>

			{ 'error' === ctx.loadState && (
				<p className="khd-alert" role="alert">
					{ __(
						'Your saved settings could not be loaded, so nothing can be saved right now. Reload the page to try again.',
						'kinetichub'
					) }
				</p>
			) }

			<div className="khd-form">
				<section className="khd-frow" aria-labelledby="khd-accent-h">
					<div>
						<h2 id="khd-accent-h">
							{ __( 'Default accent color', 'kinetichub' ) }
						</h2>
						<p>
							{ __(
								'Used where a block’s color is left at the KineticHub default, for example in Magnetic Button, Typography and Audio Player. A color chosen on an individual block always takes priority.',
								'kinetichub'
							) }
						</p>
					</div>
					<fieldset className="khd-field" disabled={ ! ready }>
						<legend className="khd-sr">
							{ __( 'Default accent color', 'kinetichub' ) }
						</legend>
						<div className="khd-swatches">
							{ SWATCHES.map( ( swatch ) => (
								<label
									key={ swatch.value }
									htmlFor={ `khd-swatch-${ swatch.value.slice(
										1
									) }` }
									style={ { '--khd-c': swatch.value } }
									title={ swatch.label }
								>
									<input
										id={ `khd-swatch-${ swatch.value.slice(
											1
										) }` }
										type="radio"
										name="khd-accent"
										value={ swatch.value }
										checked={ same( accent, swatch.value ) }
										onChange={ () =>
											ctx.setAccent( swatch.value )
										}
									/>
									<span className="khd-sr">
										{ swatch.label }
									</span>
								</label>
							) ) }
						</div>
						<div className="khd-hexrow">
							<label className="khd-hexlabel" htmlFor="khd-hex">
								{ __( 'Hex value', 'kinetichub' ) }
							</label>
							<input
								id="khd-hex"
								className="khd-hex"
								value={ text }
								onChange={ onText }
								onBlur={ () => ! valid && setText( accent ) }
								spellCheck="false"
								autoComplete="off"
								maxLength={ 7 }
								aria-invalid={ ! valid }
								aria-describedby={
									valid ? undefined : 'khd-hex-error'
								}
							/>
							<input
								type="color"
								className="khd-colorpick"
								value={ toSix(
									isHexColor( accent ) ? accent : '#10b981'
								) }
								onChange={ ( event ) =>
									ctx.setAccent( event.target.value )
								}
								aria-label={ __(
									'Pick a custom color',
									'kinetichub'
								) }
							/>
							<span
								className="khd-accent-sample"
								style={ {
									'--khd-c': accent,
									'--khd-on-c': inkOn( accent ),
								} }
								aria-hidden="true"
							>
								{ __( 'Aa', 'kinetichub' ) }
							</span>
						</div>
						{ ! valid && (
							<p id="khd-hex-error" className="khd-error">
								{ __(
									'Enter a hex color such as #10b981 or #fff.',
									'kinetichub'
								) }
							</p>
						) }
					</fieldset>
				</section>

				<section className="khd-frow" aria-labelledby="khd-lib-h">
					<div>
						<h2 id="khd-lib-h">
							{ __( 'Block Availability', 'kinetichub' ) }
						</h2>
						<p>
							{ __(
								'Choose which blocks appear in the block inserter.',
								'kinetichub'
							) }
						</p>
					</div>
					<div>
						<button
							type="button"
							className="khd-btn khd-btn--small"
							onClick={ () => ctx.go( 'library' ) }
						>
							{ sprintf(
								/* translators: 1: blocks available in the block inserter, 2: installed blocks. */
								__(
									'Manage blocks (%1$d of %2$d in the inserter)',
									'kinetichub'
								),
								enabledCount,
								data.blocks.length
							) }
						</button>
					</div>
				</section>

				<section className="khd-frow" aria-labelledby="khd-sys-h">
					<div>
						<h2 id="khd-sys-h">
							{ __( 'System information', 'kinetichub' ) }
						</h2>
						<p>
							{ __(
								'Useful when you ask for support. Copying keeps it on this computer; nothing is sent anywhere.',
								'kinetichub'
							) }
						</p>
					</div>
					<div>
						<SystemInfo
							data={ data }
							edition={ edition }
							ctx={ ctx }
						/>
					</div>
				</section>
			</div>
		</>
	);
}
