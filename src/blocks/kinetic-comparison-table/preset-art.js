/**
 * Kinetic Comparison Table - look tile art.
 *
 * Each tile is a mini render of the block's own frontend markup (the classes
 * render.php prints) with its own stylesheet (PresetMiniRender), in the
 * presentation the block uses: Table, Pricing Cards, Upgrade Ladder or Product
 * Duel. So a tile shows what choosing the look does to THIS block, as the site
 * draws it (a look resets the Style overrides, so none apply here). Static
 * sample text; nothing is translated because the tile is aria-hidden decoration.
 * Buttons are spans: tile art holds no focusable element.
 */
import { PresetMiniRender } from '../../components/PresetPicker';
import { effective, rootProps } from './shared';

const W = 800;
const H = 444;

const PLANS = [
	{ name: 'Starter', price: '$9' },
	{ name: 'Team', price: '$29', rec: true },
	{ name: 'Business', price: '$79' },
];
const FEATURES = [
	[ 'Projects', '3', '25', 'Unlimited' ],
	[ 'Daily backups', 'yes', 'yes', 'yes' ],
	[ 'Priority support', 'no', 'yes', 'yes' ],
];

const Mark = ( { v } ) =>
	v === 'yes' || v === 'no' ? (
		<span className={ 'kh-ct__ic kh-ct__ic--' + v } />
	) : (
		v
	);

const Price = ( { p } ) => (
	<span className="kh-ct__stack1">
		<span className="kh-ct__price" data-vi="0">
			<span className="kh-ct__amount">{ p.price }</span>{ ' ' }
			<span className="kh-ct__suffix">/mo</span>
		</span>
	</span>
);

const Cta = ( { p } ) => (
	<span className="kh-ct__stack1">
		<span className="kh-ct__cta">
			{ p.rec ? 'Start free trial' : 'Choose ' + p.name }
		</span>
	</span>
);

const Badge = ( { as: Tag = 'p' } ) => (
	<Tag className="kh-ct__badge">Most popular</Tag>
);

const Line = ( { f, i } ) => {
	const v = f[ i + 1 ];
	const mark = v === 'yes' || v === 'no';
	return (
		<li data-v={ mark ? v : 'val' }>
			<span
				className={ 'kh-ct__fic kh-ct__fic--' + ( mark ? v : 'val' ) }
			/>
			<span className="kh-ct__label">{ f[ 0 ] }</span>
			{ ! mark && <span className="kh-ct__fval">{ v }</span> }
		</li>
	);
};

const Cards = () => (
	<ul className="kh-ct__cards is-cards">
		{ PLANS.map( ( p, i ) => (
			<li
				key={ p.name }
				className={ 'kh-ct__card' + ( p.rec ? ' is-rec' : '' ) }
				data-c={ i }
			>
				<p className="kh-ct__name">{ p.name }</p>
				{ p.rec && <Badge /> }
				<p className="kh-ct__pricebox">
					<Price p={ p } />
				</p>
				<p className="kh-ct__ctabox">
					<Cta p={ p } />
				</p>
				<ul className="kh-ct__flist">
					{ FEATURES.map( ( f ) => (
						<Line key={ f[ 0 ] } f={ f } i={ i } />
					) ) }
				</ul>
			</li>
		) ) }
	</ul>
);

const Ladder = () => (
	<ol className="kh-ct__ladder">
		{ PLANS.map( ( p, i ) => (
			<li
				key={ p.name }
				className={ 'kh-ct__tier' + ( p.rec ? ' is-rec' : '' ) }
				data-c={ i }
			>
				<p className="kh-ct__name">{ p.name }</p>
				{ p.rec && <Badge /> }
				<p className="kh-ct__pricebox">
					<Price p={ p } />
				</p>
				<p className="kh-ct__ctabox">
					<Cta p={ p } />
				</p>
				{ i === 0 ? (
					<>
						<p className="kh-ct__step">Includes</p>
						<ul className="kh-ct__flist">
							{ FEATURES.slice( 0, 2 ).map( ( f ) => (
								<Line key={ f[ 0 ] } f={ f } i={ i } />
							) ) }
						</ul>
					</>
				) : (
					<>
						<p className="kh-ct__step" data-heading="inherits">
							{ 'Everything in ' +
								PLANS[ i - 1 ].name +
								', plus' }
						</p>
						<ul className="kh-ct__chg kh-ct__chg--more">
							<li>
								<span className="kh-ct__chgtag">More</span>{ ' ' }
								{ 'Projects: ' + FEATURES[ 0 ][ i + 1 ] }
							</li>
						</ul>
					</>
				) }
			</li>
		) ) }
	</ol>
);

const Table = ( { plans } ) => (
	<div className="kh-ct__scroll">
		<table className="kh-ct__table">
			<thead>
				<tr className="kh-ct__h-id">
					<td />
					{ plans.map( ( p, i ) => (
						<th
							key={ p.name }
							scope="col"
							data-c={ i }
							className={ p.rec ? 'is-rec' : '' }
						>
							<span className="kh-ct__name">{ p.name }</span>
							{ p.rec && <Badge as="span" /> }
						</th>
					) ) }
				</tr>
				<tr className="kh-ct__h-price">
					<th scope="row" />
					{ plans.map( ( p, i ) => (
						<td
							key={ p.name }
							data-c={ i }
							className={ p.rec ? 'is-rec' : '' }
						>
							<Price p={ p } />
						</td>
					) ) }
				</tr>
				<tr className="kh-ct__h-cta">
					<th scope="row" />
					{ plans.map( ( p, i ) => (
						<td
							key={ p.name }
							data-c={ i }
							className={ p.rec ? 'is-rec' : '' }
						>
							<Cta p={ p } />
						</td>
					) ) }
				</tr>
			</thead>
			<tbody>
				{ FEATURES.map( ( f ) => (
					<tr key={ f[ 0 ] } data-row={ f[ 0 ] }>
						<th scope="row">
							<span className="kh-ct__label">{ f[ 0 ] }</span>
						</th>
						{ plans.map( ( p, i ) => (
							<td
								key={ p.name }
								data-c={ i }
								className={ p.rec ? 'is-rec' : '' }
							>
								<Mark v={ f[ PLANS.indexOf( p ) + 1 ] } />
							</td>
						) ) }
					</tr>
				) ) }
			</tbody>
		</table>
	</div>
);

/**
 * @param {Object} props
 * @param {Object} props.attributes The block as it would be with the look applied.
 */
export const PresetArt = ( { attributes } ) => {
	const root = rootProps( attributes );
	const p = effective( attributes ).presentation;
	const duel = p === 'duel';
	const plans = duel ? PLANS.slice( 1 ) : PLANS;
	let body = <Table plans={ plans } />;
	if ( p === 'cards' ) {
		body = <Cards />;
	} else if ( p === 'ladder' ) {
		body = <Ladder />;
	}
	return (
		<PresetMiniRender
			width={ W }
			height={ H }
			// own text colour: a pressed tile turns the button text white, the stage stays white
			style={ { padding: '10px', color: '#1e1e1e' } }
			background="#ffffff"
		>
			<div
				className={ root.className }
				style={ root.style }
				data-vi="0"
				data-vs={ duel ? '1' : undefined }
			>
				<div
					className="kh-ct__inner"
					data-n={ plans.length }
					data-w={ plans.length }
				>
					{ body }
				</div>
			</div>
		</PresetMiniRender>
	);
};
