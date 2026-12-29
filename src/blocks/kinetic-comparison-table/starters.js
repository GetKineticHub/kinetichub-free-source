/**
 * Kinetic Comparison Table - content starters (REVIEW §7, PLAN §A.2).
 *
 * A starter is a one-time content scaffold. It fills an EMPTY table once, as one
 * undo step, with sample content, a matching look, a presentation and visitor
 * features, and never acts again (layer/ct-ops.js applyStarter refuses a table
 * that has content). Opening a block never applies one: the author chooses.
 *
 * - Strings are translatable; the sample names are fictional.
 * - No starter carries an image (mediaId 0, no URL): the author adds their own.
 * - The ids below are local to the starter; applyStarter generates real ids.
 * - Leader Marks stay off in the pricing starters (they belong to product
 *   comparisons, REVIEW §5). Product Showdown (PRO) reuses Product Comparison's
 *   products (REVIEW §7) as a Duel, with a genuine tie and an unpublished value.
 */
import { __, sprintf } from '@wordpress/i18n';

const price = ( variantId, amount, extra = {} ) => ( {
	variantId,
	amount: /^\d+(\.\d+)?$/.test( amount ) ? amount : '',
	text: /^\d+(\.\d+)?$/.test( amount ) ? '' : amount,
	suffix: '',
	note: '',
	ctaUrl: '',
	ctaText: '',
	...extra,
} );

const column = ( id, name, fields = {} ) => ( {
	id,
	name,
	badge: '',
	description: '',
	recommended: false,
	mediaId: 0,
	mediaUrl: '',
	mediaAlt: '',
	ctaText: '',
	ctaUrl: '',
	ctaNewTab: false,
	ctaNofollow: false,
	ctaSponsored: false,
	prices: [],
	...fields,
} );

const cell = ( colId, value ) => {
	if ( value === undefined || value === null ) {
		return null; // missing = Not specified
	}
	if ( [ 'yes', 'no', 'na', 'unlimited' ].includes( value ) ) {
		return { colId, kind: value, num: '', text: '' };
	}
	if ( typeof value === 'number' ) {
		return { colId, kind: 'number', num: String( value ), text: '' };
	}
	if ( typeof value === 'object' && value.partial !== undefined ) {
		return { colId, kind: 'partial', num: '', text: value.partial };
	}
	return { colId, kind: 'text', num: '', text: value };
};

const row = ( id, label, colIds, values, fields = {} ) => ( {
	id,
	kind: 'feature',
	label,
	note: '',
	valueType: 'status',
	unit: '',
	direction: 'none',
	cells: colIds.map( ( c, i ) => cell( c, values[ i ] ) ).filter( Boolean ),
	...fields,
} );

const group = ( id, label ) => ( {
	id,
	kind: 'group',
	label,
	note: '',
	valueType: 'status',
	unit: '',
	direction: 'none',
	cells: [],
} );

const monthlyYearly = () => [
	{
		id: 'm',
		label: __( 'Monthly', 'kinetichub' ),
		months: 1,
		basis: 'total',
		suffix: __( '/ month', 'kinetichub' ),
	},
	{
		id: 'y',
		label: __( 'Yearly', 'kinetichub' ),
		months: 12,
		basis: 'total',
		suffix: __( '/ year', 'kinetichub' ),
	},
];

const saasPricing = () => {
	const ids = [ 'a', 'b', 'c' ];
	return {
		variants: monthlyYearly(),
		columns: [
			column( 'a', __( 'Starter', 'kinetichub' ), {
				description: __(
					'For individuals getting started.',
					'kinetichub'
				),
				ctaText: __( 'Start free trial', 'kinetichub' ),
				prices: [ price( 'm', '12' ), price( 'y', '115' ) ],
			} ),
			column( 'b', __( 'Growth', 'kinetichub' ), {
				description: __( 'For growing teams.', 'kinetichub' ),
				recommended: true,
				badge: __( 'Most popular', 'kinetichub' ),
				ctaText: __( 'Choose Growth', 'kinetichub' ),
				prices: [
					price( 'm', '29' ),
					price( 'y', '278', {
						note: __( 'Two months free', 'kinetichub' ),
					} ),
				],
			} ),
			column( 'c', __( 'Scale', 'kinetichub' ), {
				description: __( 'For larger organisations.', 'kinetichub' ),
				ctaText: __( 'Talk to sales', 'kinetichub' ),
				prices: [ price( 'm', '79' ), price( 'y', '758' ) ],
			} ),
		],
		rows: [
			group( 'g1', __( 'Essentials', 'kinetichub' ) ),
			row(
				'r1',
				__( 'Team members', 'kinetichub' ),
				ids,
				[ 3, 10, 'unlimited' ],
				{
					valueType: 'number',
					direction: 'higher',
				}
			),
			row(
				'r2',
				__( 'Projects', 'kinetichub' ),
				ids,
				[ 5, 'unlimited', 'unlimited' ],
				{
					valueType: 'number',
					direction: 'higher',
				}
			),
			row( 'r3', __( 'Storage', 'kinetichub' ), ids, [ 10, 100, 1000 ], {
				valueType: 'number',
				unit: __( 'GB', 'kinetichub' ),
				direction: 'higher',
			} ),
			group( 'g2', __( 'Support', 'kinetichub' ) ),
			row( 'r4', __( 'Email support', 'kinetichub' ), ids, [
				'yes',
				'yes',
				'yes',
			] ),
			row(
				'r5',
				__( 'Priority support', 'kinetichub' ),
				ids,
				[ 'no', 'yes', 'yes' ],
				{
					note: __(
						'Replies within four business hours.',
						'kinetichub'
					),
				}
			),
			row( 'r6', __( 'Single sign-on', 'kinetichub' ), ids, [
				'no',
				{ partial: __( 'Add-on', 'kinetichub' ) },
				'yes',
			] ),
			row( 'r7', __( 'Dedicated account manager', 'kinetichub' ), ids, [
				'no',
				'no',
				'yes',
			] ),
		],
		settings: {
			presentation: 'cards',
			look: 'clean',
			mobileMode: 'focus',
			tiersOrdered: true,
			savingsBadge: true,
			caption: __( 'Plans compared', 'kinetichub' ),
		},
	};
};

const freeVsPro = () => {
	const ids = [ 'a', 'b' ];
	return {
		variants: [
			{
				id: 'y',
				label: __( 'Yearly', 'kinetichub' ),
				months: 12,
				basis: 'total',
				suffix: __( '/ year', 'kinetichub' ),
			},
		],
		columns: [
			column( 'a', __( 'Free', 'kinetichub' ), {
				ctaText: __( 'Get started', 'kinetichub' ),
				prices: [ price( 'y', __( 'Free', 'kinetichub' ) ) ],
			} ),
			column( 'b', __( 'Pro', 'kinetichub' ), {
				recommended: true,
				ctaText: __( 'Get Pro', 'kinetichub' ),
				prices: [ price( 'y', '49' ) ],
			} ),
		],
		rows: [
			row( 'r1', __( 'Core features', 'kinetichub' ), ids, [
				'yes',
				'yes',
			] ),
			row( 'r2', __( 'Regular updates', 'kinetichub' ), ids, [
				'yes',
				'yes',
			] ),
			row( 'r3', __( 'Sites', 'kinetichub' ), ids, [ 1, 'unlimited' ], {
				valueType: 'number',
				direction: 'higher',
			} ),
			row( 'r4', __( 'Premium templates', 'kinetichub' ), ids, [
				'no',
				'yes',
			] ),
			row( 'r5', __( 'Advanced analytics', 'kinetichub' ), ids, [
				{ partial: __( 'Basic reports', 'kinetichub' ) },
				'yes',
			] ),
			row(
				'r6',
				__( 'Priority support', 'kinetichub' ),
				ids,
				[ 'no', 'yes' ],
				{
					note: __(
						'Email replies within one business day.',
						'kinetichub'
					),
				}
			),
			row( 'r7', __( 'Remove branding', 'kinetichub' ), ids, [
				'no',
				'yes',
			] ),
		],
		settings: {
			presentation: 'table',
			look: 'split-contrast',
			mobileMode: 'auto',
			differencesToggle: true,
			caption: __( 'Free and Pro compared', 'kinetichub' ),
		},
	};
};

const agencyPackages = () => {
	const ids = [ 'a', 'b', 'c' ];
	const book = __( 'Book a call', 'kinetichub' );
	const variants = [
		{
			id: 'p',
			label: __( 'Per project', 'kinetichub' ),
			months: 0,
			basis: 'total',
			suffix: __( '/ project', 'kinetichub' ),
		},
	];
	return {
		variants,
		columns: [
			column( 'a', __( 'Launch', 'kinetichub' ), {
				description: __( 'A focused site, ready fast.', 'kinetichub' ),
				ctaText: book,
				prices: [ price( 'p', '2500' ) ],
			} ),
			column( 'b', __( 'Grow', 'kinetichub' ), {
				description: __(
					'Design and content that scale.',
					'kinetichub'
				),
				recommended: true,
				ctaText: book,
				prices: [ price( 'p', '6000' ) ],
			} ),
			column( 'c', __( 'Partner', 'kinetichub' ), {
				description: __(
					'An ongoing team at your side.',
					'kinetichub'
				),
				ctaText: book,
				prices: [ price( 'p', __( 'Custom quote', 'kinetichub' ) ) ],
			} ),
		],
		rows: [
			row(
				'r1',
				__( 'Timeline', 'kinetichub' ),
				ids,
				[
					__( 'About 2 weeks', 'kinetichub' ),
					__( 'About 6 weeks', 'kinetichub' ),
					__( 'Ongoing', 'kinetichub' ),
				],
				{ valueType: 'text' }
			),
			row(
				'r2',
				__( 'Strategy', 'kinetichub' ),
				ids,
				[
					__( 'One-hour kickoff', 'kinetichub' ),
					__( 'Half-day workshop', 'kinetichub' ),
					__( 'Quarterly workshops', 'kinetichub' ),
				],
				{ valueType: 'text' }
			),
			row(
				'r3',
				__( 'Design', 'kinetichub' ),
				ids,
				[
					__( 'Refined template', 'kinetichub' ),
					__( 'Custom design', 'kinetichub' ),
					__( 'Full design system', 'kinetichub' ),
				],
				{ valueType: 'text' }
			),
			row(
				'r4',
				__( 'Copywriting', 'kinetichub' ),
				ids,
				[
					__( 'Home page', 'kinetichub' ),
					__( 'Up to 10 pages', 'kinetichub' ),
					__( 'Every page', 'kinetichub' ),
				],
				{ valueType: 'text' }
			),
			row(
				'r5',
				__( 'Support after launch', 'kinetichub' ),
				ids,
				[
					__( '30 days', 'kinetichub' ),
					__( '90 days', 'kinetichub' ),
					__( 'Dedicated team', 'kinetichub' ),
				],
				{ valueType: 'text' }
			),
		],
		settings: {
			presentation: 'cards',
			look: 'editorial-minimal',
			mobileMode: 'stack',
			caption: __( 'Agency packages', 'kinetichub' ),
		},
	};
};

const hostingPlans = () => {
	const ids = [ 'a', 'b', 'c' ];
	return {
		variants: monthlyYearly(),
		columns: [
			column( 'a', __( 'Basic', 'kinetichub' ), {
				ctaText: __( 'Choose Basic', 'kinetichub' ),
				prices: [ price( 'm', '4' ), price( 'y', '36' ) ],
			} ),
			column( 'b', __( 'Plus', 'kinetichub' ), {
				recommended: true,
				ctaText: __( 'Choose Plus', 'kinetichub' ),
				prices: [ price( 'm', '9' ), price( 'y', '84' ) ],
			} ),
			column( 'c', __( 'Business', 'kinetichub' ), {
				ctaText: __( 'Choose Business', 'kinetichub' ),
				prices: [ price( 'm', '19' ), price( 'y', '180' ) ],
			} ),
		],
		rows: [
			row(
				'r1',
				__( 'Websites', 'kinetichub' ),
				ids,
				[ 1, 10, 'unlimited' ],
				{
					valueType: 'number',
					direction: 'higher',
				}
			),
			row( 'r2', __( 'Storage', 'kinetichub' ), ids, [ 10, 50, 200 ], {
				valueType: 'number',
				unit: __( 'GB', 'kinetichub' ),
				direction: 'higher',
			} ),
			row(
				'r3',
				__( 'Email accounts', 'kinetichub' ),
				ids,
				[ 1, 10, 50 ],
				{
					valueType: 'number',
					direction: 'higher',
				}
			),
			row( 'r4', __( 'Daily backups', 'kinetichub' ), ids, [
				'no',
				'yes',
				'yes',
			] ),
			row( 'r5', __( 'Free domain for a year', 'kinetichub' ), ids, [
				'no',
				'yes',
				'yes',
			] ),
			row( 'r6', __( 'Staging site', 'kinetichub' ), ids, [
				'no',
				'no',
				'yes',
			] ),
			row(
				'r7',
				__( 'Drag-and-drop site builder', 'kinetichub' ),
				ids,
				[ 'yes', 'yes', 'no' ],
				{
					note: __(
						'Business plans use the full developer tools instead.',
						'kinetichub'
					),
				}
			),
		],
		settings: {
			presentation: 'ladder',
			look: 'spec-sheet',
			density: 'compact',
			mobileMode: 'auto',
			tiersOrdered: true,
			savingsBadge: true,
			caption: __( 'Hosting plans', 'kinetichub' ),
		},
	};
};

const productComparison = () => {
	const ids = [ 'a', 'b', 'c' ];
	const variants = [
		{
			id: 'p',
			label: __( 'Price', 'kinetichub' ),
			months: 0,
			basis: 'total',
			suffix: '',
		},
	];
	return {
		variants,
		columns: [
			column( 'a', __( 'Aria One', 'kinetichub' ), {
				ctaText: __( 'View Aria One', 'kinetichub' ),
				prices: [ price( 'p', '129' ) ],
			} ),
			column( 'b', __( 'Aria Pro', 'kinetichub' ), {
				ctaText: __( 'View Aria Pro', 'kinetichub' ),
				prices: [ price( 'p', '199' ) ],
			} ),
			column( 'c', __( 'Nimbus X', 'kinetichub' ), {
				ctaText: __( 'View Nimbus X', 'kinetichub' ),
				prices: [ price( 'p', '179' ) ],
			} ),
		],
		rows: [
			group( 'g1', __( 'Sound', 'kinetichub' ) ),
			row( 'r1', __( 'Active noise cancelling', 'kinetichub' ), ids, [
				'no',
				'yes',
				'yes',
			] ),
			row( 'r2', __( 'Driver size', 'kinetichub' ), ids, [ 40, 40, 30 ], {
				valueType: 'number',
				unit: __( 'mm', 'kinetichub' ),
			} ),
			row( 'r3', __( 'Spatial audio', 'kinetichub' ), ids, [
				'no',
				'yes',
				{ partial: __( 'Selected apps', 'kinetichub' ) },
			] ),
			group( 'g2', __( 'Battery and comfort', 'kinetichub' ) ),
			row(
				'r4',
				__( 'Battery life', 'kinetichub' ),
				ids,
				[ 30, 40, 24 ],
				{
					valueType: 'number',
					unit: __( 'h', 'kinetichub' ),
					direction: 'higher',
				}
			),
			row(
				'r5',
				__( 'Full charge time', 'kinetichub' ),
				ids,
				[ 2, 1.5, undefined ],
				{
					valueType: 'number',
					unit: __( 'h', 'kinetichub' ),
					direction: 'lower',
					note: __( 'Not published for Nimbus X.', 'kinetichub' ),
				}
			),
			row( 'r6', __( 'Weight', 'kinetichub' ), ids, [ 250, 265, 240 ], {
				valueType: 'number',
				unit: __( 'g', 'kinetichub' ),
				direction: 'lower',
			} ),
			row(
				'r7',
				__( 'Water resistance', 'kinetichub' ),
				ids,
				[
					__( 'IPX4', 'kinetichub' ),
					__( 'IPX4', 'kinetichub' ),
					undefined,
				],
				{ valueType: 'text' }
			),
			row( 'r8', __( 'Two devices at once', 'kinetichub' ), ids, [
				'yes',
				'yes',
				'no',
			] ),
		],
		settings: {
			presentation: 'table',
			look: 'spec-sheet',
			mobileMode: 'scroll',
			differencesToggle: true,
			hoverFocus: 'row',
			caption: __( 'Headphones compared', 'kinetichub' ),
		},
	};
};



const empty = () => {
	const ids = [ 'a', 'b', 'c' ];
	return {
		variants: [
			{
				id: 'p',
				label: __( 'Price', 'kinetichub' ),
				months: 0,
				basis: 'total',
				suffix: '',
			},
		],
		columns: ids.map( ( id, i ) =>
			column(
				id,
				/* translators: %d: column number. */
				sprintf( __( 'Option %d', 'kinetichub' ), i + 1 ),
				{ prices: [ price( 'p', '' ) ] }
			)
		),
		rows: [ 1, 2, 3, 4 ].map( ( n ) =>
			row(
				'r' + n,
				/* translators: %d: row number. */
				sprintf( __( 'Feature %d', 'kinetichub' ), n ),
				ids,
				[]
			)
		),
		settings: {
			presentation: 'table',
			look: 'clean',
			mobileMode: 'auto',
			caption: '',
		},
	};
};

/**
 * The starters this edition offers, in display order. Built on demand so the
 * strings are translated in the current locale.
 *
 * @return {Object[]} `{ key, label, description, build }` entries.
 */
export const starterList = () => {
	const list = [
		{
			key: 'saas',
			label: __( 'SaaS Pricing', 'kinetichub' ),
			description: __(
				'Three plans as pricing cards, monthly and yearly prices, savings.',
				'kinetichub'
			),
			build: saasPricing,
		},
		{
			key: 'free-vs-pro',
			label: __( 'Free vs Pro', 'kinetichub' ),
			description: __(
				'Two editions side by side, with “show differences only”.',
				'kinetichub'
			),
			build: freeVsPro,
		},
		{
			key: 'agency',
			label: __( 'Agency Packages', 'kinetichub' ),
			description: __(
				'Service packages as cards with descriptive rows.',
				'kinetichub'
			),
			build: agencyPackages,
		},
		{
			key: 'hosting',
			label: __( 'Hosting Plans', 'kinetichub' ),
			description: __(
				'An upgrade ladder that spells out what changes between tiers.',
				'kinetichub'
			),
			build: hostingPlans,
		},
		{
			key: 'product',
			label: __( 'Product Comparison', 'kinetichub' ),
			description: __(
				'Products compared on specs, units and features.',
				'kinetichub'
			),
			build: productComparison,
		},
		{
			key: 'empty',
			label: __( 'Empty table', 'kinetichub' ),
			description: __(
				'Three columns and four rows to fill in yourself.',
				'kinetichub'
			),
			build: empty,
		},
	];
	
	return list;
};
