/**
 * KineticHub Free dashboard entry.
 *
 * Free-specific copy, links and the Edition view; everything else is the shared
 * dashboard in src/dashboard/. The Free build (scripts/build-free.js) copies this file
 * over src/admin/index.js in its staging copy.
 *
 * Discovery of the Pro edition stays restrained: one Overview section, a one-line note
 * on every Library card with verified Pro additions of that block, and a single
 * destination (Compare editions). Nothing in the Free edition is locked or reduced.
 */
import './admin.scss';
import { __, sprintf } from '@wordpress/i18n';
import {
	ExternalLink,
	LinkRow,
	ViewHeader,
	mountDashboard,
} from '../dashboard';

const SITE = 'https://getkinetichub.com/';
const COMPARE_URL = `${ SITE }docs/kinetichub-free-vs-pro/`;
const FORUM_URL = 'https://wordpress.org/support/plugin/kinetichub/';

// One short line per public block (owner decision 2026-12-27: every Library card). Each
// names two or three PRO-only capabilities of that block, verified against the PRO-only
// code that the Free build removes, and ends with "and more": it is never the full list.
const PRO_NOTES = {
	'kinetic-ambient-aura': __(
		'Paper and animated grain textures, blend modes and more.',
		'kinetichub'
	),
	'kinetic-audio-player': __(
		'Sticky and floating players, glow styles and more.',
		'kinetichub'
	),
	'kinetic-before-after': __(
		'Diagonal and fade transitions, image filters and more.',
		'kinetichub'
	),
	'kinetic-box': __(
		'Frosted glass, 3D tilt, spotlight glow and more.',
		'kinetichub'
	),
	'kinetic-comparison-table': __(
		'Up to eight columns, product duels, spotlights and more.',
		'kinetichub'
	),
	'kinetic-cursor-reveal': __(
		'Text reveal styles, media frames, blend modes and more.',
		'kinetichub'
	),
	'kinetic-hero-mesh': __(
		'Liquid, Refractive and Aurora backgrounds and more.',
		'kinetichub'
	),
	'kinetic-image-hero': __(
		'Stacked and collage layouts, depth motion and more.',
		'kinetichub'
	),
	'kinetic-image-hotspot': __(
		'Rich callouts, Focus Camera, Annotated Mode and more.',
		'kinetichub'
	),
	'kinetic-magnetic-button': __(
		'Hover effects, entrance animations and more.',
		'kinetichub'
	),
	'kinetic-marquee': __(
		'Outline text, accent items, shadows and more.',
		'kinetichub'
	),
	'kinetic-scroll-divider': __(
		'Wave and zigzag lines, gradients, scroll scrubbing and more.',
		'kinetichub'
	),
	'kinetic-scroll-progress': __(
		'Floating ring, segmented bar, milestone navigation and more.',
		'kinetichub'
	),
	'kinetic-split-scroll': __(
		'Shaped media, swap transitions, progress styles and more.',
		'kinetichub'
	),
	'kinetic-switcher': __(
		'Thumbnail and glass navigation, Detail Zoom and more.',
		'kinetichub'
	),
	'kinetic-typography': __(
		'Text effects, marker accents, particle motion and more.',
		'kinetichub'
	),
	'kinetic-video-modal': __(
		'Motion Poster previews, entrance animations and more.',
		'kinetichub'
	),
};

function blockNote( id ) {
	if ( ! PRO_NOTES[ id ] ) {
		return null;
	}

	return (
		<>
			<b>{ __( 'Pro adds', 'kinetichub' ) }</b> { PRO_NOTES[ id ] }
		</>
	);
}

function OverviewExtra() {
	return (
		<section className="khd-sec khd-prohint" aria-labelledby="khd-pro-h">
			<div>
				<h2 id="khd-pro-h" className="khd-eyebrow">
					{ __( 'KineticHub Pro', 'kinetichub' ) }
				</h2>
				<p>
					{ __(
						'For projects that need more: extra Switcher presentations, Image Hotspot Focus Camera and Annotated Mode, Video Modal Motion Posters and more. Your free blocks and content stay exactly as they are.',
						'kinetichub'
					) }
				</p>
			</div>
			<ExternalLink className="khd-btn" href={ COMPARE_URL }>
				{ __( 'Compare editions', 'kinetichub' ) }
			</ExternalLink>
		</section>
	);
}

function EditionView( { data } ) {
	const count = data.blocks.length;

	return (
		<>
			<ViewHeader
				id="khd-h-account"
				eyebrow={ __( 'Edition', 'kinetichub' ) }
				title={ __( 'KineticHub Free.', 'kinetichub' ) }
				lead={ __(
					'Every block in this library is included in the free edition. No account or license is needed.',
					'kinetichub'
				) }
			/>
			<div className="khd-two">
				<section className="khd-panel" aria-labelledby="khd-ed-h">
					<h2 id="khd-ed-h" className="khd-panel__title">
						{ __( 'This site', 'kinetichub' ) }
					</h2>
					<dl className="khd-kv">
						<div>
							<dt>{ __( 'Installed edition', 'kinetichub' ) }</dt>
							<dd>
								{ sprintf(
									/* translators: %s: plugin version. */
									__( 'KineticHub Free %s', 'kinetichub' ),
									data.version
								) }
							</dd>
						</div>
						<div>
							<dt>{ __( 'Blocks', 'kinetichub' ) }</dt>
							<dd>
								{ sprintf(
									/* translators: %d: number of installed blocks. */
									__(
										'%d installed, all included',
										'kinetichub'
									),
									count
								) }
							</dd>
						</div>
						<div>
							<dt>{ __( 'Updates', 'kinetichub' ) }</dt>
							<dd>
								{ __(
									'From the Plugins screen, like any plugin',
									'kinetichub'
								) }
							</dd>
						</div>
					</dl>
				</section>
				<section
					className="khd-panel khd-learn"
					aria-labelledby="khd-help-h"
				>
					<h2 id="khd-help-h" className="khd-panel__title">
						{ __( 'Need a hand?', 'kinetichub' ) }
					</h2>
					<LinkRow
						href={ FORUM_URL }
						icon="chat"
						title={ __( 'Support forum', 'kinetichub' ) }
						text={ __(
							'Ask in the WordPress.org support forum.',
							'kinetichub'
						) }
					/>
					{ data.links.docs && (
						<LinkRow
							href={ data.links.docs }
							icon="book"
							title={ __( 'Documentation', 'kinetichub' ) }
							text={ __(
								'Guides for every block.',
								'kinetichub'
							) }
						/>
					) }
					<LinkRow
						href={ COMPARE_URL }
						icon="compare"
						title={ __( 'Compare editions', 'kinetichub' ) }
						text={ __(
							'What KineticHub Pro adds, side by side.',
							'kinetichub'
						) }
					/>
				</section>
			</div>
		</>
	);
}

mountDashboard( {
	id: 'free',
	label: __( 'Free', 'kinetichub' ),
	pill: __( 'Free edition', 'kinetichub' ),
	accountLabel: __( 'Edition', 'kinetichub' ),
	AccountView: EditionView,
	factNote: __( 'Every block in the library is included.', 'kinetichub' ),
	factLink: __( 'About this edition', 'kinetichub' ),
	support: {
		url: FORUM_URL,
		title: __( 'Support', 'kinetichub' ),
		text: __( 'Ask in the WordPress.org support forum.', 'kinetichub' ),
	},
	blockNote,
	OverviewExtra,
} );
