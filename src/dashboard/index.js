/**
 * KineticHub dashboard, shared by both editions.
 *
 * Each edition's entry (src/admin/index.js for Pro, src/admin-free/index.js for Free,
 * selected at build time) passes an edition object with its own copy, links and
 * Account view. Nothing here asks at runtime which edition is installed.
 *
 * @typedef {Object} Edition
 * @property {string}   id              'pro' | 'free' (CSS modifier only).
 * @property {string}   label           Edition name, e.g. "Pro".
 * @property {string}   pill            Header pill text.
 * @property {string}   accountLabel    Fourth tab label.
 * @property {Function} AccountView     Fourth view ({ data, ctx }).
 * @property {string}   factNote        Overview "Edition" fact, supporting line.
 * @property {string}   factLink        Overview "Edition" fact, link text to the fourth view.
 * @property {Object}   support         { url, title, text } for the Learn panel.
 * @property {Function} [blockNote]     ( id ) => string|null, extra line on a Library card.
 * @property {Function} [OverviewExtra] Extra Overview section ({ data }).
 */
import domReady from '@wordpress/dom-ready';
import { createRoot } from '@wordpress/element';
import App from './App';
import { configureApi, readData } from './data';

export {
	ExternalLink,
	Icon,
	LinkRow,
	SmartLink,
	ViewHeader,
	fullName,
} from './ui';

/**
 * @param {Edition} edition
 */
export function mountDashboard( edition ) {
	domReady( () => {
		const root = document.getElementById( 'kinetichub-dashboard-root' );

		if ( ! root ) {
			return;
		}

		const data = readData();
		configureApi( data );
		createRoot( root ).render( <App data={ data } edition={ edition } /> );
	} );
}
