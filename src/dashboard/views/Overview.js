/**
 * Overview: what KineticHub is, what is installed, where to go next.
 * Every number on this screen is counted from the installed package.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import Art from '../art';
import BlockCard from '../BlockCard';
import Preview from '../preview';
import { ExternalLink, LinkRow } from '../ui';

export default function Overview( { data, edition, ctx } ) {
	const { blocks, version, links, whatsNew } = data;
	const byId = ( id ) => blocks.find( ( b ) => b.id === id );
	const installed = blocks.length;
	const enabledCount = blocks.filter( ( b ) => ctx.isEnabled( b ) ).length;
	const showcase = data.showcase.map( byId ).filter( Boolean );
	const featured = data.featured.map( byId ).filter( Boolean );
	const Extra = edition.OverviewExtra;

	return (
		<>
			<section className="khd-intro" aria-labelledby="khd-h-overview">
				<div>
					<p className="khd-eyebrow">
						{ sprintf(
							/* translators: %s: plugin version. */
							__( 'KineticHub %s', 'kinetichub' ),
							version
						) }
					</p>
					<h1
						id="khd-h-overview"
						className="khd-serif khd-intro__title"
						tabIndex={ -1 }
					>
						{ __( 'Your creative toolkit.', 'kinetichub' ) }
					</h1>
					<p className="khd-intro__lead">
						{ sprintf(
							/* translators: %d: number of installed blocks. */
							_n(
								'%d block for heroes, storytelling, media and conversion, each ready to drop into the block editor.',
								'%d blocks for heroes, storytelling, media and conversion, each ready to drop into the block editor.',
								installed,
								'kinetichub'
							),
							installed
						) }
					</p>
					<div className="khd-actions">
						<button
							type="button"
							className="khd-btn khd-btn--primary"
							onClick={ () => ctx.go( 'library' ) }
						>
							{ __( 'Open Block Library', 'kinetichub' ) }
						</button>
						{ links.newPage && (
							<a className="khd-btn" href={ links.newPage }>
								{ __( 'Create a new page', 'kinetichub' ) }
							</a>
						) }
						{ links.docs && (
							<ExternalLink
								className="khd-btn"
								href={ links.docs }
							>
								{ __( 'Documentation', 'kinetichub' ) }
							</ExternalLink>
						) }
					</div>
				</div>
				{ showcase.length > 0 && (
					<div className="khd-collage" aria-hidden="true">
						{ showcase.map( ( block, i ) => (
							<Preview
								key={ block.id }
								block={ block }
								className={ `khd-collage__${ i + 1 }` }
								still
							/>
						) ) }
					</div>
				) }
			</section>

			<section
				className="khd-facts"
				aria-label={ __( 'At a glance', 'kinetichub' ) }
			>
				<div>
					<span className="khd-eyebrow">
						{ __( 'Installed', 'kinetichub' ) }
					</span>
					<b>
						{ sprintf(
							/* translators: %s: plugin version. */
							__( 'Version %s', 'kinetichub' ),
							version
						) }
					</b>
				</div>
				<div>
					<span className="khd-eyebrow">
						{ __( 'Edition', 'kinetichub' ) }
					</span>
					<b>{ edition.label }</b>
					{ edition.factNote && (
						<span className="khd-muted">{ edition.factNote }</span>
					) }
					<button
						type="button"
						className="khd-link"
						onClick={ () => ctx.go( 'account' ) }
					>
						{ edition.factLink }
					</button>
				</div>
				<div>
					<span className="khd-eyebrow">
						{ __( 'Block Library', 'kinetichub' ) }
					</span>
					<b>
						{ sprintf(
							/* translators: 1: blocks available in the block inserter, 2: installed blocks. */
							__( '%1$d of %2$d in the inserter', 'kinetichub' ),
							enabledCount,
							installed
						) }
					</b>
					<button
						type="button"
						className="khd-link"
						onClick={ () => ctx.go( 'library' ) }
					>
						{ __( 'Manage blocks', 'kinetichub' ) }
						<span aria-hidden="true"> →</span>
					</button>
				</div>
			</section>

			<div className="khd-sec khd-split">
				{ whatsNew.items.length > 0 && (
					<section
						className="khd-panel khd-news"
						aria-labelledby="khd-news-h"
					>
						<div className="khd-sechd">
							<h2 id="khd-news-h" className="khd-serif">
								{ sprintf(
									/* translators: %s: version number. */
									__( 'What’s new in %s', 'kinetichub' ),
									whatsNew.version
								) }
							</h2>
							{ whatsNew.url && (
								<ExternalLink
									className="khd-link"
									href={ whatsNew.url }
								>
									{ __( 'Release notes', 'kinetichub' ) }
								</ExternalLink>
							) }
						</div>
						<ol>
							{ whatsNew.items.map( ( item, i ) => (
								<li key={ item.title }>
									<span
										className="khd-news__no"
										aria-hidden="true"
									>
										{ String( i + 1 ).padStart( 2, '0' ) }
									</span>
									<div>
										<h3>{ item.title }</h3>
										{ item.text && <p>{ item.text }</p> }
									</div>
									{ item.block && (
										<Art
											id={ item.block }
											className="khd-news__art"
										/>
									) }
								</li>
							) ) }
						</ol>
					</section>
				) }
				<section
					className="khd-panel khd-learn"
					aria-labelledby="khd-learn-h"
				>
					<div className="khd-sechd">
						<h2 id="khd-learn-h" className="khd-serif">
							{ __( 'Learn', 'kinetichub' ) }
						</h2>
					</div>
					{ links.gettingStarted && (
						<LinkRow
							href={ links.gettingStarted }
							icon="book"
							title={ __( 'Getting started', 'kinetichub' ) }
							text={ __(
								'Add your first block and choose a preset.',
								'kinetichub'
							) }
						/>
					) }
					{ links.blockDocs && (
						<LinkRow
							href={ links.blockDocs }
							icon="grid"
							title={ __( 'Block documentation', 'kinetichub' ) }
							text={ __(
								'Settings and presets, block by block.',
								'kinetichub'
							) }
						/>
					) }
					{ links.accessibility && (
						<LinkRow
							href={ links.accessibility }
							icon="access"
							title={ __(
								'Reduced motion and accessibility',
								'kinetichub'
							) }
							text={ __(
								'How the blocks respect visitor preferences.',
								'kinetichub'
							) }
						/>
					) }
					<LinkRow
						href={ edition.support.url }
						icon="chat"
						title={ edition.support.title }
						text={ edition.support.text }
					/>
				</section>
			</div>

			{ featured.length > 0 && (
				<section className="khd-sec" aria-labelledby="khd-feat-h">
					<div className="khd-sechd">
						<div>
							<p className="khd-eyebrow">
								{ __( 'From the library', 'kinetichub' ) }
							</p>
							<h2 id="khd-feat-h" className="khd-serif">
								{ __(
									'Discover your next creation',
									'kinetichub'
								) }
							</h2>
						</div>
						<button
							type="button"
							className="khd-link"
							onClick={ () => ctx.go( 'library' ) }
						>
							{ __( 'Browse all blocks', 'kinetichub' ) }
							<span aria-hidden="true"> →</span>
						</button>
					</div>
					<div className="khd-feat">
						{ featured.map( ( block ) => (
							<BlockCard
								key={ block.id }
								block={ block }
								categoryLabel={ ctx.categoryLabel(
									block.category
								) }
								version={ version }
							/>
						) ) }
					</div>
				</section>
			) }

			{ Extra && <Extra data={ data } /> }
		</>
	);
}
