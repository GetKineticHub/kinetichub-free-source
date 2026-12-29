/**
 * Built-in block illustrations: static CSS drawings shown when a block ships no
 * poster image (assets/previews/<id>-poster.*). They are decorative, never animate,
 * and request nothing over the network.
 */

const Photo = () => <i className="khd-art__photo" />;
const Repeat = ( { count, children } ) =>
	Array.from( { length: count }, ( _, i ) => (
		<span key={ i }>{ children }</span>
	) );

const DRAWINGS = {
	'ambient-aura': () => (
		<>
			<i />
			<i />
			<i />
		</>
	),
	'audio-player': () => (
		<div className="khd-art__player">
			<b />
			{ Array.from( { length: 16 }, ( _, i ) => (
				<i key={ i } />
			) ) }
		</div>
	),
	'before-after': () => (
		<>
			<Photo />
			<i className="khd-art__photo khd-art__after" />
			<i className="khd-art__handle" />
		</>
	),
	box: () => (
		<>
			<i />
			<i />
		</>
	),
	'cursor-reveal': () => (
		<div className="khd-art__lens">
			<Photo />
		</div>
	),
	'hero-mesh': () => (
		<svg viewBox="0 0 160 100" focusable="false">
			<path
				d="M18 30L52 16L88 38L128 20L148 54L112 72L72 84L34 64ZM52 16L72 84M88 38L112 72M88 38L34 64M128 20L112 72M52 16L34 64"
				fill="none"
				stroke="currentColor"
				strokeOpacity=".35"
				strokeWidth=".7"
			/>
			<g fill="currentColor">
				<circle cx="18" cy="30" r="1.6" />
				<circle cx="52" cy="16" r="2.2" />
				<circle cx="88" cy="38" r="2.8" />
				<circle cx="128" cy="20" r="1.8" />
				<circle cx="148" cy="54" r="2" />
				<circle cx="112" cy="72" r="2.4" />
				<circle cx="72" cy="84" r="1.6" />
				<circle cx="34" cy="64" r="2" />
			</g>
		</svg>
	),
	'image-hero': () => (
		<>
			<Photo />
			<div className="khd-art__text">
				<i />
				<i />
				<b />
			</div>
		</>
	),
	'image-hotspot': () => (
		<>
			<Photo />
			<i className="khd-art__dot" style={ { left: '28%', top: '56%' } } />
			<i className="khd-art__dot" style={ { left: '62%', top: '38%' } } />
			<i className="khd-art__dot" style={ { left: '78%', top: '70%' } } />
			<div className="khd-art__callout">
				<i />
				<i />
			</div>
		</>
	),
	'magnetic-button': () => (
		<>
			<b className="khd-art__button">
				<i />
			</b>
			<i className="khd-art__cursor" />
		</>
	),
	marquee: () => (
		<>
			<div className="khd-art__row">
				<Repeat count={ 2 }>Motion · Craft · Detail · </Repeat>
			</div>
			<div className="khd-art__row khd-art__row--outline">
				<Repeat count={ 2 }>Interactive · Blocks · </Repeat>
			</div>
		</>
	),
	'scroll-divider': () => (
		<>
			<i className="khd-art__top" />
			<svg
				viewBox="0 0 160 40"
				preserveAspectRatio="none"
				focusable="false"
			>
				<path d="M0 0H160V14C120 40 40 -6 0 22Z" fill="currentColor" />
			</svg>
			<i className="khd-art__badge" />
		</>
	),
	'scroll-progress': () => (
		<>
			<i className="khd-art__bar" />
			<div className="khd-art__doc">
				<b />
				<i />
				<i />
				<i />
				<i />
				<i />
			</div>
		</>
	),
	'split-scroll': () => (
		<>
			<div className="khd-art__copy">
				<b />
				<i />
				<i />
				<i />
			</div>
			<div className="khd-art__media">
				<div className="khd-art__stack">
					<Photo />
					<Photo />
				</div>
			</div>
		</>
	),
	switcher: () => (
		<>
			<div className="khd-art__tabs">
				<i />
				<i />
				<i />
				<b />
			</div>
			<div className="khd-art__panel">
				<Photo />
			</div>
		</>
	),
	typography: () => (
		<p>
			Make it <em>move</em>.
		</p>
	),
	'video-modal': () => (
		<>
			<Photo />
			<i className="khd-art__play" />
		</>
	),
};

export const artKey = ( id ) => String( id ).replace( /^kinetic-/, '' );

export default function Art( { id, className = '' } ) {
	const key = artKey( id );
	const Drawing = DRAWINGS[ key ];

	return (
		<div
			className={ `khd-art khd-art--${
				Drawing ? key : 'blank'
			} ${ className }`.trim() }
			aria-hidden="true"
		>
			{ Drawing ? <Drawing /> : null }
		</div>
	);
}
