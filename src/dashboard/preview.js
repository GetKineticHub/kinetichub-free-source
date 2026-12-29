/**
 * Block previews: a static poster by default, an animation only on request.
 *
 * Contract (M11a integration point):
 * - A block with no poster file shows its built-in drawing (art.js); nothing loads.
 * - A poster loads lazily as an ordinary image.
 * - The animated file (preview.animated) is requested only when a preview starts
 *   playing: its URL is assigned to the image at that moment and removed on stop.
 * - At most one preview plays in the whole dashboard. Starting one stops the other.
 * - A preview stops when the pointer leaves it, on Escape, when it scrolls out of view,
 *   when its view is closed (unmount), when the document is hidden, after a time limit,
 *   and whenever the visitor prefers reduced motion (also when that changes later).
 * - With reduced motion there is no play control and hover does nothing.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import Art from './art';

const PLAY_LIMIT_MS = 12000;

/* ---------- One-active store ---------- */

let activeId = null;
let reducedMotion = false;
let installed = false;
const listeners = new Set();

const emit = () => listeners.forEach( ( listener ) => listener() );

function setActive( id ) {
	if ( activeId !== id ) {
		activeId = id;
		emit();
	}
}

export function stopAllPreviews() {
	setActive( null );
}

function install() {
	if ( installed || typeof window === 'undefined' ) {
		return;
	}

	installed = true;

	document.addEventListener( 'visibilitychange', () => {
		if ( document.hidden ) {
			stopAllPreviews();
		}
	} );

	if ( window.matchMedia ) {
		const query = window.matchMedia( '(prefers-reduced-motion: reduce)' );
		reducedMotion = query.matches;

		const onChange = ( event ) => {
			reducedMotion = event.matches;
			activeId = null;
			emit();
		};

		if ( query.addEventListener ) {
			query.addEventListener( 'change', onChange );
		} else if ( query.addListener ) {
			query.addListener( onChange );
		}
	}
}

function useStore() {
	install();

	const [ , setTick ] = useState( 0 );

	useEffect( () => {
		const listener = () => setTick( ( tick ) => tick + 1 );
		listeners.add( listener );
		return () => listeners.delete( listener );
	}, [] );

	return { activeId, reducedMotion };
}

let counter = 0;

const canHover = () =>
	typeof window !== 'undefined' &&
	!! window.matchMedia &&
	window.matchMedia( '(hover: hover)' ).matches;

/* ---------- Component ---------- */

/**
 * @param {Object}  props
 * @param {Object}  props.block     Normalized block (id, title, poster, animated).
 * @param {string}  props.className Extra class for the frame.
 * @param {boolean} props.still     Poster only, never animated (decorative uses).
 */
export default function Preview( { block, className = '', still = false } ) {
	const idRef = useRef( null );
	if ( null === idRef.current ) {
		counter += 1;
		idRef.current = `khd-preview-${ counter }`;
	}

	const frameRef = useRef( null );
	const { activeId: current, reducedMotion: reduced } = useStore();
	const animatable = !! block.animated && ! reduced && ! still;
	const playing = animatable && current === idRef.current;

	// Stop when this preview leaves the dashboard (its view closes).
	useEffect(
		() => () => {
			if ( activeId === idRef.current ) {
				stopAllPreviews();
			}
		},
		[]
	);

	// While playing: stop offscreen and after the time limit.
	useEffect( () => {
		if ( ! playing ) {
			return undefined;
		}

		const timer = window.setTimeout( stopAllPreviews, PLAY_LIMIT_MS );
		let observer = null;

		if ( frameRef.current && 'IntersectionObserver' in window ) {
			observer = new window.IntersectionObserver( ( entries ) => {
				if ( entries.some( ( entry ) => ! entry.isIntersecting ) ) {
					stopAllPreviews();
				}
			} );
			observer.observe( frameRef.current );
		}

		return () => {
			window.clearTimeout( timer );
			if ( observer ) {
				observer.disconnect();
			}
		};
	}, [ playing ] );

	if ( ! block.poster ) {
		return <Art id={ block.id } className={ className } />;
	}

	const start = () => setActive( idRef.current );
	const stop = () => {
		if ( activeId === idRef.current ) {
			stopAllPreviews();
		}
	};

	const hoverProps = animatable
		? {
				onPointerEnter: ( event ) => {
					if ( 'mouse' === event.pointerType && canHover() ) {
						start();
					}
				},
				onPointerLeave: ( event ) => {
					if ( 'mouse' === event.pointerType ) {
						stop();
					}
				},
				onKeyDown: ( event ) => {
					if ( 'Escape' === event.key && playing ) {
						event.stopPropagation();
						stop();
					}
				},
		  }
		: {};

	return (
		<div
			ref={ frameRef }
			className={ `khd-art khd-art--media ${
				playing ? 'is-playing' : ''
			} ${ className }`.trim() }
			{ ...hoverProps }
		>
			<img
				src={ playing ? block.animated : block.poster }
				alt=""
				loading="lazy"
				decoding="async"
				draggable="false"
			/>
			{ animatable && (
				<button
					type="button"
					className="khd-art__toggle"
					aria-pressed={ playing }
					aria-label={
						playing
							? sprintf(
									/* translators: %s: block name. */
									__( 'Stop preview of %s', 'kinetichub' ),
									block.title
							  )
							: sprintf(
									/* translators: %s: block name. */
									__( 'Play preview of %s', 'kinetichub' ),
									block.title
							  )
					}
					onClick={ () => ( playing ? stop() : start() ) }
				>
					<span
						aria-hidden="true"
						className={
							playing ? 'khd-icon-stop' : 'khd-icon-play'
						}
					/>
				</button>
			) }
		</div>
	);
}
