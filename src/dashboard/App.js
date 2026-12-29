/**
 * Dashboard shell: header, the four views, and the settings state they share.
 *
 * Navigation is a WAI-ARIA tab list. The active view is mirrored in the URL as
 * &tab=<view> (history.replaceState, no reload) so a view can be linked directly.
 *
 * Pending changes live in `draft` until Save; Discard drops them. The save bar sits in a
 * dock directly under the header (sticky with it), not at the bottom of the window, so a
 * floating control from another plugin or theme (scroll-to-top buttons, chat or cookie
 * widgets live in the bottom corners) can never cover Save or Discard.
 */
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	buildPayload,
	isHexColor,
	loadSettings,
	saveSettings,
	storedEnabled,
} from './data';
import { stopAllPreviews } from './preview';
import Overview from './views/Overview';
import Library from './views/Library';
import Settings from './views/Settings';

const ROUTES = [ 'overview', 'library', 'settings', 'account' ];
const ALIASES = {
	blocks: 'library',
	suite: 'library',
	license: 'account',
	licence: 'account',
	edition: 'account',
};
const DEFAULT_ACCENT = '#10b981';

function routeFromUrl() {
	const tab =
		new window.URLSearchParams( window.location.search ).get( 'tab' ) || '';
	const key = tab.toLowerCase();
	const route = ALIASES[ key ] || key;
	return ROUTES.includes( route ) ? route : 'overview';
}

function writeRoute( route ) {
	try {
		const url = new window.URL( window.location.href );
		if ( 'overview' === route ) {
			url.searchParams.delete( 'tab' );
		} else {
			url.searchParams.set( 'tab', route );
		}
		window.history.replaceState( window.history.state, '', url.toString() );
	} catch ( e ) {
		// Navigation still works without the URL update.
	}
}

const sameColor = ( a, b ) =>
	String( a ).toLowerCase() === String( b ).toLowerCase();

// Above 860px the header is one row: brand, tabs, version. When the tab labels would
// run into the version (long translations at intermediate widths), the header switches
// to the stacked layout used on narrow screens (data-stacked, style.scss). The tabs may
// use the spacing before the version, as English does at 1024px, but never cross it.
// The fit is always measured on the one-row layout, so it cannot flip back and forth.
function fitMast( mast ) {
	const inner = mast.firstElementChild;
	const [ brand, tabs, meta ] = inner ? Array.from( inner.children ) : [];
	const narrow = window.matchMedia( '(max-width: 860px)' ).matches;

	mast.removeAttribute( 'data-stacked' );
	if ( narrow || ! brand || ! tabs || ! meta ) {
		return;
	}

	const style = window.getComputedStyle( inner );
	const needed =
		( parseFloat( style.paddingLeft ) || 0 ) +
		brand.offsetWidth +
		( parseFloat( style.columnGap ) || 0 ) +
		tabs.scrollWidth +
		meta.scrollWidth +
		( parseFloat( style.paddingRight ) || 0 );

	if ( needed > inner.clientWidth ) {
		mast.setAttribute( 'data-stacked', '' );
	}
}

export default function App( { data, edition } ) {
	const [ route, setRoute ] = useState( routeFromUrl );
	const focusHeading = useRef( false );
	const tabRefs = useRef( {} );

	/* ---------- Settings ---------- */

	const [ stored, setStored ] = useState( null );
	const [ loadState, setLoadState ] = useState( 'loading' );
	const [ draft, setDraft ] = useState( { activeBlocks: {} } );
	const [ saving, setSaving ] = useState( false );
	const [ message, setMessage ] = useState( null );
	const [ announcement, setAnnouncement ] = useState( '' );
	const messageTimer = useRef( 0 );
	const mastRef = useRef( null );
	const rootRef = useRef( null );

	useEffect( () => {
		let live = true;
		loadSettings().then(
			( settings ) => {
				if ( live ) {
					setStored( settings );
					setLoadState( 'ready' );
				}
			},
			() => live && setLoadState( 'error' )
		);
		return () => {
			live = false;
			window.clearTimeout( messageTimer.current );
		};
	}, [] );

	const baseEnabled = useCallback(
		( block ) =>
			stored ? storedEnabled( stored, block.id ) : block.enabled,
		[ stored ]
	);
	const storedAccent =
		stored && isHexColor( stored.accentColor )
			? stored.accentColor
			: DEFAULT_ACCENT;
	const dirty =
		Object.keys( draft.activeBlocks ).length > 0 ||
		undefined !== draft.accentColor;

	const ctx = useMemo( () => {
		const isEnabled = ( block ) => {
			if ( ! block.toggle ) {
				return true;
			}
			return Object.prototype.hasOwnProperty.call(
				draft.activeBlocks,
				block.id
			)
				? draft.activeBlocks[ block.id ]
				: baseEnabled( block );
		};

		return {
			loadState,
			accent:
				undefined !== draft.accentColor
					? draft.accentColor
					: storedAccent,
			isEnabled,
			categoryLabel: ( id ) =>
				( data.categories.find( ( c ) => c.id === id ) || {} ).label ||
				'',
			managed: data.blocks.filter( ( b ) => b.toggle ),
			announce: ( text ) => {
				// Clear first, so repeating the same text is announced again.
				setAnnouncement( '' );
				window.requestAnimationFrame( () => setAnnouncement( text ) );
			},
			// Bulk availability: every managed block (all public blocks, never internal children),
			// whatever the current search or filters show. Pending until Save, like a toggle.
			setAllBlocks: ( value ) => {
				if ( 'ready' !== loadState ) {
					return;
				}
				setMessage( null );
				setDraft( ( current ) => {
					const activeBlocks = { ...current.activeBlocks };
					data.blocks
						.filter( ( b ) => b.toggle )
						.forEach( ( block ) => {
							if ( value === baseEnabled( block ) ) {
								delete activeBlocks[ block.id ];
							} else {
								activeBlocks[ block.id ] = value;
							}
						} );
					return { ...current, activeBlocks };
				} );
			},
			toggleBlock: ( id, value ) => {
				const block = data.blocks.find( ( b ) => b.id === id );
				if ( ! block || ! block.toggle || 'ready' !== loadState ) {
					return;
				}
				setMessage( null );
				setDraft( ( current ) => {
					const activeBlocks = { ...current.activeBlocks };
					if ( value === baseEnabled( block ) ) {
						delete activeBlocks[ id ];
					} else {
						activeBlocks[ id ] = value;
					}
					return { ...current, activeBlocks };
				} );
			},
			setAccent: ( value ) => {
				if ( 'ready' !== loadState || ! isHexColor( value ) ) {
					return;
				}
				setMessage( null );
				setDraft( ( current ) => {
					const next = { ...current };
					if ( sameColor( value, storedAccent ) ) {
						delete next.accentColor;
					} else {
						next.accentColor = value;
					}
					return next;
				} );
			},
			go: ( next ) => {
				focusHeading.current = true;
				setRoute( next );
			},
		};
	}, [ data, draft, loadState, storedAccent, baseEnabled ] );

	const save = () => {
		if ( ! stored || 'ready' !== loadState || saving || ! dirty ) {
			return;
		}

		const blocksChanged = Object.keys( draft.activeBlocks ).length > 0;
		setSaving( true );
		setMessage( null );
		window.clearTimeout( messageTimer.current );

		saveSettings( buildPayload( draft ) ).then(
			( settings ) => {
				setStored( settings );
				setDraft( { activeBlocks: {} } );
				setSaving( false );
				setMessage( {
					type: 'success',
					text: blocksChanged
						? __(
								'Settings saved. Block Availability changes apply the next time the editor loads.',
								'kinetichub'
						  )
						: __( 'Settings saved.', 'kinetichub' ),
				} );
				messageTimer.current = window.setTimeout(
					() => setMessage( null ),
					6000
				);
			},
			( error ) => {
				setSaving( false );
				setMessage( {
					type: 'error',
					text: sprintf(
						/* translators: %s: error message from the server. */
						__( 'Settings could not be saved: %s', 'kinetichub' ),
						( error && error.message ) ||
							__( 'unknown error', 'kinetichub' )
					),
				} );
			}
		);
	};

	const discard = () => {
		setDraft( { activeBlocks: {} } );
		setMessage( null );
		setAnnouncement( __( 'Changes discarded.', 'kinetichub' ) );
	};

	// The dock under the header needs the header's height, which changes when the header
	// wraps (narrow widths, long translated tab labels).
	useEffect( () => {
		const mast = mastRef.current;
		const root = rootRef.current;
		if ( ! mast || ! root || ! window.ResizeObserver ) {
			return undefined;
		}
		const observer = new window.ResizeObserver( () => {
			fitMast( mast );
			root.style.setProperty(
				'--khd-mast-h',
				`${ Math.round( mast.getBoundingClientRect().height ) }px`
			);
		} );
		observer.observe( mast );
		// Text can widen without resizing the header (a web font that arrives after the
		// first measurement, for one), so the brand text, each tab and the version/pill
		// are watched too.
		mast.querySelectorAll(
			'.khd-brand > div, .khd-tabs > button, .khd-hmeta > *'
		).forEach( ( node ) => observer.observe( node ) );
		if ( document.fonts && document.fonts.ready ) {
			document.fonts.ready.then( () => fitMast( mast ) );
		}
		return () => observer.disconnect();
	}, [] );

	// Leaving the page with unsaved changes asks for confirmation.
	useEffect( () => {
		if ( ! dirty ) {
			return undefined;
		}
		const onBeforeUnload = ( event ) => {
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener( 'beforeunload', onBeforeUnload );
		return () =>
			window.removeEventListener( 'beforeunload', onBeforeUnload );
	}, [ dirty ] );

	/* ---------- Navigation ---------- */

	useEffect( () => {
		writeRoute( route );
		stopAllPreviews();

		if ( focusHeading.current ) {
			focusHeading.current = false;
			const heading = document.getElementById( `khd-h-${ route }` );
			window.scrollTo( 0, 0 );
			if ( heading ) {
				heading.focus( { preventScroll: true } );
			}
		}
	}, [ route ] );

	const tabs = [
		{ id: 'overview', label: __( 'Overview', 'kinetichub' ) },
		{ id: 'library', label: __( 'Block Library', 'kinetichub' ) },
		{ id: 'settings', label: __( 'Global Settings', 'kinetichub' ) },
		{ id: 'account', label: edition.accountLabel },
	];

	const onTabKeyDown = ( event ) => {
		const index = tabs.findIndex( ( t ) => t.id === route );
		const rtl =
			'rtl' === window.getComputedStyle( event.currentTarget ).direction;
		const keys = {
			ArrowRight: rtl ? -1 : 1,
			ArrowLeft: rtl ? 1 : -1,
			Home: -index,
			End: tabs.length - 1 - index,
		};

		if ( ! Object.prototype.hasOwnProperty.call( keys, event.key ) ) {
			return;
		}

		event.preventDefault();
		const next =
			tabs[ ( index + keys[ event.key ] + tabs.length ) % tabs.length ]
				.id;
		setRoute( next );
		if ( tabRefs.current[ next ] ) {
			tabRefs.current[ next ].focus();
		}
	};

	const Account = edition.AccountView;
	const views = {
		overview: <Overview data={ data } edition={ edition } ctx={ ctx } />,
		library: <Library data={ data } edition={ edition } ctx={ ctx } />,
		settings: <Settings data={ data } edition={ edition } ctx={ ctx } />,
		account: <Account data={ data } ctx={ ctx } />,
	};

	let barText = '';
	if ( saving ) {
		barText = __( 'Saving…', 'kinetichub' );
	} else if ( message ) {
		barText = message.text;
	} else if ( dirty ) {
		barText = __( 'You have unsaved changes.', 'kinetichub' );
	}

	return (
		<div ref={ rootRef } className={ `khd khd--${ edition.id }` }>
			<header className="khd-mast" ref={ mastRef }>
				<div className="khd-mast__inner">
					<div className="khd-brand">
						{ data.logo && (
							<img
								src={ data.logo }
								alt=""
								width="34"
								height="34"
							/>
						) }
						<div>
							<strong>KineticHub</strong>
							<small>
								{ __(
									'Interactive blocks for the editor',
									'kinetichub'
								) }
							</small>
						</div>
					</div>
					<div
						className="khd-tabs"
						role="tablist"
						aria-label={ __(
							'KineticHub dashboard',
							'kinetichub'
						) }
					>
						{ tabs.map( ( tab ) => {
							const selected = tab.id === route;
							return (
								<button
									key={ tab.id }
									ref={ ( node ) =>
										( tabRefs.current[ tab.id ] = node )
									}
									type="button"
									role="tab"
									onKeyDown={ onTabKeyDown }
									id={ `khd-tab-${ tab.id }` }
									aria-selected={ selected }
									aria-controls={
										selected
											? `khd-panel-${ tab.id }`
											: undefined
									}
									tabIndex={ selected ? 0 : -1 }
									onClick={ () => setRoute( tab.id ) }
								>
									{ tab.label }
								</button>
							);
						} ) }
					</div>
					<div className="khd-hmeta">
						<span className="khd-ver">
							{ sprintf(
								/* translators: %s: plugin version. */
								__( 'Version %s', 'kinetichub' ),
								data.version
							) }
						</span>
						<span className="khd-edpill">{ edition.pill }</span>
					</div>
				</div>
			</header>

			<div className="khd-dock">
				<div
					className={ `khd-savebar ${ barText ? 'is-visible' : '' } ${
						message && 'error' === message.type ? 'is-error' : ''
					}`.trim() }
					hidden={ ! barText }
				>
					<p>{ barText }</p>
					{ dirty && (
						<>
							<button
								type="button"
								className="khd-btn khd-btn--small khd-btn--ghost"
								onClick={ discard }
								disabled={ saving }
							>
								{ __( 'Discard', 'kinetichub' ) }
							</button>
							<button
								type="button"
								className="khd-btn khd-btn--small khd-btn--light"
								onClick={ save }
								disabled={ saving || ! stored }
							>
								{ __( 'Save changes', 'kinetichub' ) }
							</button>
						</>
					) }
				</div>
			</div>

			<main className="khd-main">
				<div
					role="tabpanel"
					id={ `khd-panel-${ route }` }
					aria-labelledby={ `khd-tab-${ route }` }
					className={ `khd-view khd-view--${ route }` }
				>
					{ views[ route ] }
				</div>
			</main>

			<div className="khd-sr" role="status" aria-live="polite">
				{ message && 'success' === message.type ? message.text : '' }
			</div>
			<div className="khd-sr" role="alert">
				{ message && 'error' === message.type ? message.text : '' }
			</div>
			<div className="khd-sr" aria-live="polite">
				{ announcement }
			</div>
		</div>
	);
}
