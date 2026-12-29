/**
 * Kinetic Switcher - Quick Preset tile art.
 *
 * Each tile is the switcher's own frontend markup, classes and stylesheet
 * (rootClasses mirrors render.php), drawn through the shared PresetMiniRender
 * at 720 px wide, wider than the 680 px narrow-container breakpoint, so the
 * tile shows the desktop layout. Neutral local stand-ins only: gradient panes
 * for photographs, coloured swatches for thumbnails, bars for text. No image is
 * requested, nothing in it is focusable or interactive, and the settled state is
 * drawn directly (no runtime runs here).
 */
import { __, sprintf } from '@wordpress/i18n';
import { PresetMiniRender } from '../../components/PresetPicker';
import {
	rootClasses,
	
} from './classes';
import { effective, radiusValue, ratioValue, isSafeColor } from './model';
import { TabIcon } from './icons';

const ICONS = [ 'layers', 'gauge', 'leaf', 'sparkle' ];
const PANE =
	'linear-gradient(160deg, #2c4a5e 0%, #6f97ad 46%, #d8c6a2 78%, #8a6b4a 100%)';
const SWATCHES = [ '#3d6b47', '#b3372b', '#2b4f9e', '#4a4d55' ];

const bar = ( width, opacity = 0.32, height = '0.62em' ) => (
	<span
		style={ {
			display: 'block',
			width,
			height,
			margin: '0.45em 0',
			borderRadius: '4px',
			background: 'currentcolor',
			opacity,
		} }
	/>
);

/**
 * @param {Object} props
 * @param {Object} props.attributes The block as it would be after the preset.
 */
export const PresetArt = ( { attributes: a } ) => {
	const mode = a.mode === 'content' ? 'content' : 'media';
	const sel = effective( a, 'selectorStyle' );
	const count = 4;
	const style = {
		'--sw-ratio': ratioValue( a ),
		'--sw-radius': radiusValue( a ),
		'--sw-fit': 'cover',
	};
	if ( a.accentColor && isSafeColor( a.accentColor ) ) {
		style[ '--sw-accent' ] = a.accentColor;
	}
	let frame = 'none';
	
	const showDesc = !! a.showDescriptions;

	const tabs = [];
	for ( let i = 0; i < count; i++ ) {
		let thumb = null;
		
		tabs.push(
			<span
				key={ i }
				className="kh-sw__tab"
				aria-selected={ i === 0 ? 'true' : 'false' }
			>
				{ thumb }
				{ a.showIcons ? (
					<span className="kh-sw__icon">
						<TabIcon name={ ICONS[ i ] } />
					</span>
				) : null }
				<span className="kh-sw__tab-text">
					<span className="kh-sw__label">
						{
							/* translators: %d: panel number. */
							sprintf( __( 'Panel %d', 'kinetichub' ), i + 1 )
						}
					</span>
					{ showDesc ? (
						<span className="kh-sw__desc">
							<span className="kh-sw__desc-in">
								{ bar( '82%', 0.28, '0.5em' ) }
							</span>
						</span>
					) : null }
				</span>
			</span>
		);
	}

	const panel =
		mode === 'media' ? (
			<figure className="kh-sw__figure">
				<div className="kh-sw__media">
					<span
						style={ {
							position: 'absolute',
							inset: 0,
							background: PANE,
						} }
					/>
				</div>
				{ effective( a, 'captionPlacement' ) !== 'none' ? (
					<figcaption className="kh-sw__caption">
						<p className="kh-sw__title">
							{
								/* translators: %d: panel number. */
								sprintf( __( 'Panel %d', 'kinetichub' ), 1 )
							}
						</p>
						{ bar( '58%', 0.3 ) }
					</figcaption>
				) : null }
			</figure>
		) : (
			<>
				{ bar( '46%', 0.85, '1.1em' ) }
				{ bar( '92%' ) }
				{ bar( '86%' ) }
				{ bar( '64%' ) }
			</>
		);

	return (
		<PresetMiniRender width={ 720 } height={ 450 } background="#f4f4f5">
			<div
				className={ rootClasses( a )
					.concat( 'kh-sw--h-tallest', 'kh-sw--tr-instant' )
					.join( ' ' ) }
				style={ style }
			>
				<div className="kh-sw__layout">
					<div className="kh-sw__rail">{ tabs }</div>
					<div className="kh-sw__stage">
						{ frame !== 'none' ? (
							<span className="kh-sw__chrome" />
						) : null }
						<div className="kh-sw__panel is-active">{ panel }</div>
						{ a.showPosition ? (
							<span className="kh-sw__pos">
								<span className="kh-sw__pos-at">01</span>
								<span className="kh-sw__pos-of">
									{ ' / 0' + count }
								</span>
							</span>
						) : null }
					</div>
				</div>
			</div>
		</PresetMiniRender>
	);
};
