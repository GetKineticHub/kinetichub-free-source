/**
 * Real-data adapters for the KineticHub dashboard.
 *
 * - readData(): the object localized by includes/kinetichub-dashboard.php.
 * - Settings: loaded from and saved to the existing /kinetichub/v1/settings route.
 *
 * Saving sends only what the user changed (includes/kinetichub-settings.php merges it into
 * the stored option): the accent color if it changed, and only the blocks whose
 * availability changed. Settings this dashboard does not show are never sent, so they
 * cannot be reset, and a change saved from another tab or session in the meantime is kept
 * unless the user changed that same value here. The server answers with the settings as
 * now stored. Nothing is sent before the stored option has been read.
 */
import apiFetch from '@wordpress/api-fetch';

const ROUTE = '/kinetichub/v1/settings';
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export const isPlainObject = ( value ) =>
	!! value && typeof value === 'object' && ! Array.isArray( value );

export const isHexColor = ( value ) =>
	typeof value === 'string' && HEX.test( value );

const str = ( value ) => ( typeof value === 'string' ? value : '' );

function normalizeBlock( raw ) {
	if ( ! isPlainObject( raw ) || ! str( raw.id ) || ! str( raw.title ) ) {
		return null;
	}

	const preview = isPlainObject( raw.preview ) ? raw.preview : {};

	return {
		id: raw.id,
		name: str( raw.name ),
		title: raw.title,
		description: str( raw.description ),
		category: str( raw.category ),
		docs: str( raw.docs ),
		demo: str( raw.demo ),
		since: str( raw.since ),
		toggle: raw.availability === 'toggle',
		enabled: raw.enabled !== false,
		registered: !! raw.registered,
		poster: str( preview.poster ),
		animated: str( preview.poster ) ? str( preview.animated ) : '',
	};
}

export function readData() {
	const d = isPlainObject( window.kinetichubDashboardData )
		? window.kinetichubDashboardData
		: {};
	const blocks = ( Array.isArray( d.blocks ) ? d.blocks : [] )
		.map( normalizeBlock )
		.filter( Boolean );
	const ids = new Set( blocks.map( ( b ) => b.id ) );
	const pick = ( list ) =>
		Array.isArray( list ) ? list.filter( ( id ) => ids.has( id ) ) : [];
	const whatsNew = isPlainObject( d.whatsNew ) ? d.whatsNew : {};

	return {
		version: str( d.version ),
		restUrl: str( d.restUrl ),
		nonce: str( d.nonce ),
		logo: str( d.logo ),
		blocks,
		categories: ( Array.isArray( d.categories )
			? d.categories
			: []
		).filter(
			( c ) => isPlainObject( c ) && str( c.id ) && str( c.label )
		),
		featured: pick( d.featured ),
		showcase: pick( d.showcase ),
		whatsNew: {
			version: str( whatsNew.version ),
			url: str( whatsNew.url ),
			items: ( Array.isArray( whatsNew.items )
				? whatsNew.items
				: []
			).filter( ( i ) => isPlainObject( i ) && str( i.title ) ),
		},
		links: isPlainObject( d.links ) ? d.links : {},
		system: isPlainObject( d.system ) ? d.system : {},
	};
}

let configured = false;

export function configureApi( data ) {
	if ( configured ) {
		return;
	}

	configured = true;

	if ( data.restUrl ) {
		apiFetch.use( apiFetch.createRootURLMiddleware( data.restUrl ) );
	}

	if ( data.nonce ) {
		apiFetch.use( apiFetch.createNonceMiddleware( data.nonce ) );
	}
}

/** The stored option as the server returns it; an empty option arrives as []. */
export function loadSettings() {
	return apiFetch( { path: ROUTE } ).then( ( response ) =>
		isPlainObject( response ) ? response : {}
	);
}

/**
 * The value a block toggle has in the stored option: enabled unless stored as false,
 * the same rule the server applies at registration.
 *
 * @param {Object} stored Option as returned by loadSettings().
 * @param {string} id     Inventory id.
 * @return {boolean} Whether the block is enabled in the stored option.
 */
export function storedEnabled( stored, id ) {
	const map =
		isPlainObject( stored ) && isPlainObject( stored.activeBlocks )
			? stored.activeBlocks
			: {};
	return (
		! Object.prototype.hasOwnProperty.call( map, id ) || map[ id ] !== false
	);
}

/**
 * Save payload: only the changed values (a partial update the server merges).
 *
 * @param {Object} changes { accentColor?: string, activeBlocks?: { [id]: boolean } }.
 * @return {Object} { accentColor?, activeBlocks? }; {} when nothing changed.
 */
export function buildPayload( changes ) {
	const payload = {};

	if ( typeof changes.accentColor === 'string' ) {
		payload.accentColor = changes.accentColor;
	}

	const toggles = isPlainObject( changes.activeBlocks )
		? changes.activeBlocks
		: {};

	if ( Object.keys( toggles ).length ) {
		payload.activeBlocks = { ...toggles };
	}

	return payload;
}

/**
 * Saves a partial update; resolves with the settings as now stored.
 *
 * @param {Object} payload Changed fields only (see buildPayload()).
 * @return {Promise<Object>} The stored dashboard settings.
 */
export function saveSettings( payload ) {
	return apiFetch( { path: ROUTE, method: 'POST', data: payload } ).then(
		( response ) =>
			isPlainObject( response ) && isPlainObject( response.settings )
				? response.settings
				: loadSettings()
	);
}
