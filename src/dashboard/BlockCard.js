/**
 * One block in the Library grid or the Overview's featured row.
 */
import { __, sprintf } from '@wordpress/i18n';
import Preview from './preview';
import { ExternalLink, fullName } from './ui';

export const isNewIn = ( since, version ) => {
	const minor = ( v ) => String( v ).split( '.' ).slice( 0, 2 ).join( '.' );
	return !! since && !! version && minor( since ) === minor( version );
};

export default function BlockCard( {
	block,
	categoryLabel,
	version,
	note,
	enabled,
	onToggle,
	manage = false,
	switchable = true,
	headingLevel = 3,
} ) {
	const Heading = `h${ headingLevel }`;
	const name = fullName( block.title );
	const off = manage && ! enabled;
	let state = null;

	if ( manage ) {
		if ( ! block.toggle ) {
			state = __( 'Always available', 'kinetichub' );
		} else {
			state = enabled
				? __( 'Enabled', 'kinetichub' )
				: __( 'Disabled', 'kinetichub' );
		}
	}

	return (
		<article className={ `khd-card ${ off ? 'is-off' : '' }`.trim() }>
			{ isNewIn( block.since, version ) && (
				<span className="khd-tag khd-card__new">
					{ __( 'New', 'kinetichub' ) }
				</span>
			) }
			<Preview block={ block } />
			<div className="khd-card__body">
				<div className="khd-card__top">
					<Heading className="khd-card__title">
						{ categoryLabel && <small>{ categoryLabel }</small> }
						{ block.title }
					</Heading>
					{ manage && block.toggle && (
						<button
							type="button"
							className="khd-switch"
							role="switch"
							aria-checked={ enabled }
							disabled={ ! switchable }
							aria-label={ sprintf(
								/* translators: %s: block name, e.g. "Kinetic Marquee". */
								__( 'Enable %s', 'kinetichub' ),
								name
							) }
							onClick={ () => onToggle( block.id, ! enabled ) }
						>
							<span />
						</button>
					) }
				</div>
				{ block.description && (
					<p className="khd-card__desc">{ block.description }</p>
				) }
				{ note && <p className="khd-card__note">{ note }</p> }
				{ ( block.docs || block.demo || state ) && (
					<div className="khd-card__foot">
						{ block.docs && (
							<ExternalLink
								href={ block.docs }
								aria-label={ sprintf(
									/* translators: %s: block name. */
									__(
										'%s documentation (opens in a new tab)',
										'kinetichub'
									),
									name
								) }
							>
								{ __( 'Docs', 'kinetichub' ) }
							</ExternalLink>
						) }
						{ block.demo && (
							<ExternalLink
								href={ block.demo }
								aria-label={ sprintf(
									/* translators: %s: block name. */
									__(
										'%s live demo (opens in a new tab)',
										'kinetichub'
									),
									name
								) }
							>
								{ __( 'Demo', 'kinetichub' ) }
								<span aria-hidden="true"> ↗</span>
							</ExternalLink>
						) }
						{ state && (
							<span className="khd-card__state">{ state }</span>
						) }
					</div>
				) }
			</div>
		</article>
	);
}
