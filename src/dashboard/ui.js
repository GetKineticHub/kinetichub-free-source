/**
 * Small shared primitives for the dashboard and the edition views.
 */
import { __ } from '@wordpress/i18n';

// "Kinetic Marquee" from "Marquee"; titles that already carry the prefix are kept.
export const fullName = ( title ) =>
	/^kinetic\s/i.test( title ) ? title : `Kinetic ${ title }`;

export function ExternalLink( { href, className, children, ...rest } ) {
	return (
		<a
			href={ href }
			className={ className }
			target="_blank"
			rel="noopener noreferrer"
			{ ...rest }
		>
			{ children }
			<span className="khd-sr">
				{ __( '(opens in a new tab)', 'kinetichub' ) }
			</span>
		</a>
	);
}

// A link that may be internal (same tab) or external (new tab, announced).
export function SmartLink( { href, external, children, ...rest } ) {
	return external ? (
		<ExternalLink href={ href } { ...rest }>
			{ children }
		</ExternalLink>
	) : (
		<a href={ href } { ...rest }>
			{ children }
		</a>
	);
}

const PATHS = {
	book: (
		<path d="M4 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H4zM20 5h-4a2 2 0 0 0-2 2v11" />
	),
	grid: (
		<>
			<rect x="4" y="4" width="7" height="7" rx="2" />
			<rect x="13" y="4" width="7" height="7" rx="2" />
			<rect x="4" y="13" width="7" height="7" rx="2" />
			<rect x="13" y="13" width="7" height="7" rx="2" />
		</>
	),
	chat: (
		<path d="M5 17V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H9l-4 3z" />
	),
	access: (
		<>
			<circle cx="12" cy="5" r="1.8" />
			<path d="M5 9l7 1.5L19 9M12 10.5V15m0 0l-3 5m3-5l3 5" />
		</>
	),
	user: (
		<>
			<circle cx="12" cy="8" r="3.5" />
			<path d="M5 20a7 7 0 0 1 14 0" />
		</>
	),
	key: (
		<>
			<circle cx="8" cy="14" r="4" />
			<path d="M11 11l8-8m-3 3l3 3m-6 0l2 2" />
		</>
	),
	compare: <path d="M4 6h16M4 12h16M4 18h16M12 4v16" />,
};

export function Icon( { name } ) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			{ PATHS[ name ] || null }
		</svg>
	);
}

// One row of a "learn" list: icon, title, line of text, arrow.
export function LinkRow( { href, external = true, icon, title, text } ) {
	return (
		<SmartLink href={ href } external={ external } className="khd-linkrow">
			<span className="khd-linkrow__icon">
				<Icon name={ icon } />
			</span>
			<span className="khd-linkrow__body">
				<span className="khd-linkrow__title">{ title }</span>
				{ text && <span className="khd-linkrow__text">{ text }</span> }
			</span>
			<span className="khd-linkrow__arrow" aria-hidden="true">
				→
			</span>
		</SmartLink>
	);
}

// Page heading shared by every view; the h1 receives focus on in-app navigation.
export function ViewHeader( { id, eyebrow, title, lead, aside } ) {
	return (
		<div className="khd-viewhd">
			<div>
				{ eyebrow && <p className="khd-eyebrow">{ eyebrow }</p> }
				<h1
					id={ id }
					className="khd-serif khd-viewhd__title"
					tabIndex={ -1 }
				>
					{ title }
				</h1>
				{ lead && <p className="khd-viewhd__lead">{ lead }</p> }
			</div>
			{ aside }
		</div>
	);
}
