/**
 * Kinetic Hero Mesh - engine module (1.4.0)
 *
 * One instance per hero: its state, particle seeding, the per-engine frame, resize, live
 * parameter updates, a single still frame and teardown. It has no observers, no document
 * scan and no policy: the frontend driver (view.js) and the editor preview (editor-preview.js)
 * decide when an instance runs. Everything window-bound comes from `opts.win` (the canvas's
 * own window), so the same engine draws inside the editor iframe.
 *
 * Legacy rule. Every engine's frame is the 1.3.0 view.js code token for token; only
 * `hero.dataset.X` became `p.X`, where `p` IS the hero's live dataset. Particle seeding draws
 * Math.random in the 1.3.0 order, so a hero saved in 1.3.0 draws the same pixels.
 *
 * Deliberate differences from 1.3.0 (PLAN 1.4.0 §C.4, §E.1, §AI):
 *  - Seeding waits for the first non-zero size: a hero mounted hidden (a hidden Switcher panel)
 *    used to seed every particle at 0,0.
 *  - After a real shrink, particles left outside the new bounds are put back inside (1.3.0 left
 *    them flipping velocity outside the canvas for good). Steady-state frames are untouched.
 *  - Gradient colours are parsed, not split on commas: an rgba() colour used to stop the loop.
 *  - Theme palette colours (var(--wp--preset--color--x)) are resolved before canvas use.
 *  - The Gradient image is drawn cover-fit instead of stretched.
 *  - Particle Shapes, Particle Size, Connecting Lines, Movement Pattern (and, in PRO, Star,
 *    Mixed, Rotation, Varied Sizes, Twinkle) run in a separate batched pass. The defaults route
 *    to the untouched 1.3.0 loop, and the extra per-particle values are drawn after seeding, so
 *    legacy positions never move.
 *  - Aurora can draw custom colours (PRO); off by default, the 1.3.0 palette is unchanged.
 */

const POLY = {
	square: [ [ -0.8, -0.8 ], [ 0.8, -0.8 ], [ 0.8, 0.8 ], [ -0.8, 0.8 ] ],
	triangle: [ [ 0, -1.05 ], [ 0.95, 0.65 ], [ -0.95, 0.65 ] ],
	diamond: [ [ 0, -1.15 ], [ 0.8, 0 ], [ 0, 1.15 ], [ -0.8, 0 ] ],
	
};

const MOVES = [ 'drift', 'rise', 'fall', 'sideways' ];

export const ENGINES_2D = [ 'plexus' ];

export const ENGINES_GL = [];


/** Split a comma list of colours without cutting rgb()/hsl()/var() apart. */
export const splitColors = ( list ) => {
	const out = [];
	let depth = 0;
	let cur = '';
	for ( const ch of String( list || '' ) ) {
		if ( ch === '(' ) depth++;
		if ( ch === ')' ) depth = Math.max( 0, depth - 1 );
		if ( ch === ',' && ! depth ) {
			out.push( cur.trim() );
			cur = '';
		} else cur += ch;
	}
	if ( cur.trim() ) out.push( cur.trim() );
	return out;
};

const PRESET_VAR = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/;

/**
 * A colour the canvas can use, or `fallback`. Hex is returned untouched (the 1.3.0 path);
 * a theme var() is resolved through a probe inside the hero (so a palette defined on any
 * ancestor counts), and anything else is normalised through a 1 x 1 canvas.
 *
 * @param {string}      value    Stored colour.
 * @param {HTMLElement} hero     The hero element.
 * @param {string}      fallback Colour to use when the value cannot be resolved.
 * @return {string} A canvas colour.
 */
export const canvasColor = ( value, hero, fallback ) => {
	const v = String( value || '' ).trim();
	if ( ! v ) return fallback;
	if ( /^#[0-9a-fA-F]{3,8}$/.test( v ) ) return v;
	const rgba = toRGBA( v, hero );
	return rgba ? `rgba(${ rgba[ 0 ] }, ${ rgba[ 1 ] }, ${ rgba[ 2 ] }, ${ rgba[ 3 ] })` : fallback;
};

let probeCtx = null;
/**
 * [r, g, b, a] for any colour (var(), color-mix(), rgb, hex), or null.
 *
 * @param {string}      value Colour.
 * @param {HTMLElement} hero  Element whose custom properties apply.
 * @return {Array|null} Components, a in 0..1.
 */
export const toRGBA = ( value, hero ) => {
	let v = String( value || '' ).trim();
	const doc = hero.ownerDocument;
	const win = doc.defaultView;
	const m = PRESET_VAR.exec( v );
	if ( m ) {
		const probe = doc.createElement( 'span' );
		probe.style.display = 'none';
		probe.style.color = `var(${ m[ 1 ] }, rgb(1, 2, 3))`;
		hero.appendChild( probe );
		v = win.getComputedStyle( probe ).color;
		hero.removeChild( probe );
		if ( ! v || /^rgb\(1, 2, 3\)$/.test( v ) ) return null;
	}
	if ( ! probeCtx ) {
		const c = doc.createElement( 'canvas' );
		c.width = c.height = 1;
		probeCtx = c.getContext( '2d', { willReadFrequently: true } );
	}
	if ( ! probeCtx ) return null;
	probeCtx.fillStyle = '#010203';
	probeCtx.fillStyle = v;
	if ( probeCtx.fillStyle === '#010203' && ! /^#010203$/i.test( v ) ) return null;
	probeCtx.clearRect( 0, 0, 1, 1 );
	probeCtx.fillRect( 0, 0, 1, 1 );
	const d = probeCtx.getImageData( 0, 0, 1, 1 ).data;
	const a = d[ 3 ] / 255;
	if ( ! a ) return [ 0, 0, 0, 0 ];
	// getImageData is not premultiplied; values are exact for opaque colours.
	return [ d[ 0 ], d[ 1 ], d[ 2 ], Math.round( a * 1000 ) / 1000 ];
};

/**
 * Mount one hero.
 *
 * @param {HTMLElement}       hero   Element carrying data-mode / data-* (frontend or editor wrapper).
 * @param {HTMLCanvasElement} canvas The canvas to draw into.
 * @param {Object}            opts
 *   win          the canvas's window. Default: the canvas document's window.
 *   sizeEl       the element whose box the canvas fills. Default: hero.
 *   dprCap       upper bound for the device pixel ratio (frontend 2, editor 1).
 *   densityCap   upper bound for Plexus nodes (editor 60; the frontend has none on desktop).
 *   allowWebGL   false: a WebGL mode returns an inert controller (editor).
 *   styleCanvas  apply the 1.3.0 inline canvas styles (frontend).
 *   measure      keep per-frame script times in ctrl.times (QA harnesses only).
 * @return {Object} Controller.
 */
export function mount( hero, canvas, opts ) {
	opts = opts || {};
	const win = opts.win || ( canvas && canvas.ownerDocument.defaultView ) || window;
	const sizeEl = opts.sizeEl || hero;
	const p = hero.dataset;
	const mode = p.mode;
	const ctrl = {
		hero,
		canvas,
		mode,
		running: false,
		visible: false,
		destroyed: false,
		seeded: false,
		frames: 0,
		times: [],
		inert: false,
		legacyPath: true,
	};
	const noop = () => {};
	if ( ! canvas || ( ENGINES_GL.includes( mode ) && opts.allowWebGL === false ) || ! [ ...ENGINES_2D, ...ENGINES_GL ].includes( mode ) ) {
		ctrl.inert = true;
		ctrl.update = ctrl.setVisible = ctrl.sync = ctrl.start = ctrl.stop = noop;
		ctrl.renderStatic = () => false;
		ctrl.isLooping = () => false;
		ctrl.destroy = () => {
			ctrl.destroyed = true;
		};
		return ctrl;
	}

	const abort = new AbortController();
	const { signal } = abort;
	// MOBILE OPTIMIZATION: Reduce DPR for better performance
	const isMobile = win.innerWidth <= 768;
	const dpr = Math.min( isMobile ? 1 : Math.min( win.devicePixelRatio || 1, 2 ), opts.dprCap || 2 );
	const mediaUrl = p.media;
	const viscosity = parseFloat( p.viscosity ) || 0.1;

	let width = hero === sizeEl ? hero.offsetWidth : sizeEl.offsetWidth;
	let height = hero === sizeEl ? hero.offsetHeight : sizeEl.offsetHeight;
	let reqId = null;
	let syncedW = null;
	let syncedH = null;
	let frame = null;
	let onResize = null;
	let onFirstSize = null;
	let imgNode = null;
	let glResources = null;

	const mouse = { x: width / 2, y: height / 2 };
	const currentMouse = { x: width / 2, y: height / 2 };

	if ( opts.styleCanvas ) {
		canvas.style.position = 'absolute';
		canvas.style.top = '0';
		canvas.style.right = '0';
		canvas.style.bottom = '0';
		canvas.style.left = '0';
		canvas.style.width = '100%';
		canvas.style.height = '100%';
		canvas.style.margin = '0';
		canvas.style.padding = '0';
		canvas.style.display = 'block';
		canvas.style.pointerEvents = 'none';
	}

	const measured = ( fn ) => () => {
		if ( ! opts.measure ) return fn();
		const t0 = win.performance.now();
		fn();
		ctrl.times.push( win.performance.now() - t0 );
		if ( ctrl.times.length > 600 ) ctrl.times.shift();
	};

	const loop = () => {
		if ( ctrl.destroyed || ! ctrl.visible || ! ctrl.running || ! frame ) {
			reqId = null;
			return;
		}
		frame();
		ctrl.frames++;
		reqId = win.requestAnimationFrame( loop );
	};

	/*
	 * Size source (H-6): the ResizeObserver's border box once the driver has one. It is the
	 * layout size, untransformed; getBoundingClientRect() includes transforms, so a page-level
	 * entrance scale running at load (e.g. 0.998 -> 1 on .wp-site-blocks) left the canvas a few
	 * pixels short for good, because a transform alone never fires the observer. Same values
	 * as the rect whenever nothing is transformed.
	 */
	let box = null;
	ctrl.sync = ( size ) => {
		if ( ctrl.destroyed ) return;
		if ( size ) box = size;
		const rect = box || sizeEl.getBoundingClientRect();
		// Only a real shrink after an earlier non-zero sync counts (the first sync moves from the
		// integer offset size to the fractional rect and must not touch the random sequence).
		const changed = syncedW !== null && rect.width > 0 && rect.height > 0 && ( rect.width < syncedW - 0.5 || rect.height < syncedH - 0.5 );
		width = rect.width;
		height = rect.height;
		if ( width > 0 && height > 0 ) {
			syncedW = width;
			syncedH = height;
			canvas.width = Math.floor( width * dpr );
			canvas.height = Math.floor( height * dpr );
			if ( ! ctrl.seeded && onFirstSize ) onFirstSize();
		}
		if ( onResize ) onResize( width, height, dpr, changed );
	};

	hero.addEventListener( 'mousemove', ( e ) => {
		if ( ! ctrl.visible || ctrl.destroyed ) return;
		const rect = hero.getBoundingClientRect();
		mouse.x = e.clientX - rect.left;
		mouse.y = e.clientY - rect.top;
	}, { passive: true, signal } );
	hero.addEventListener( 'touchmove', ( e ) => {
		if ( ! ctrl.visible || ! e.touches.length || ctrl.destroyed ) return;
		const rect = hero.getBoundingClientRect();
		mouse.x = e.touches[ 0 ].clientX - rect.left;
		mouse.y = e.touches[ 0 ].clientY - rect.top;
	}, { passive: true, signal } );
	hero.addEventListener( 'mouseleave', () => {
		if ( ctrl.destroyed ) return;
		mouse.x = width / 2;
		mouse.y = height / 2;
	}, { passive: true, signal } );

	const scaleTo = ( ctx ) => ( w, h, ratio ) => {
		ctx.setTransform( 1, 0, 0, 1, 0, 0 ); // CRITICAL: Reset transform before scaling
		ctx.scale( ratio, ratio );
	};

	/* ------------------------------------------------------------------ Plexus */
	if ( mode === 'plexus' ) {
		const ctx = canvas.getContext( '2d', { alpha: true } );
		let rawDensity, density, pColor, speed, pDist, pWidth, pInt;
		let shape, size, lines, move, rotate, vary, twinkle;
		const readPlexus = () => {
			rawDensity = parseInt( p.plexusDensity ) || 80;
			density = isMobile ? Math.min( rawDensity, 40 ) : rawDensity;
			if ( opts.densityCap ) density = Math.min( density, opts.densityCap );
			pColor = p.plexusColor || '#ffffff';
			if ( /^var\(/.test( pColor ) ) pColor = canvasColor( pColor, hero, '#ffffff' );
			speed = parseFloat( p.plexusSpeed ) || 1.0;
			pDist = parseInt( p.plexusDist ) || 150;
			pWidth = parseFloat( p.plexusWidth ) || 1.0;
			pInt = p.plexusInt || 'repel';
			// 1.4.0 particle options (absent attributes = the 1.3.0 look).
			shape = POLY[ p.shape ] ? p.shape : 'circle';
			size = Math.max( 0, parseFloat( p.psize ) || 0 );
			lines = p.lines !== 'false';
			move = MOVES.includes( p.move ) ? p.move : 'drift';
			rotate = false;
			vary = false;
			twinkle = false;
			
		};
		readPlexus();

		let particles = [];
		const seed = ( from ) => {
			for ( let i = from; i < density; i++ ) {
				particles.push( {
					x: Math.random() * width,
					y: Math.random() * height,
					vx: ( Math.random() - 0.5 ) * speed * 2,
					vy: ( Math.random() - 0.5 ) * speed * 2,
				} );
			}
		};
		if ( width > 0 && height > 0 ) {
			seed( 0 );
			ctrl.seeded = true;
		} else {
			onFirstSize = () => {
				seed( 0 );
				ctrl.seeded = true;
			};
		}

		onResize = ( w, h, ratio, changed ) => {
			ctx.setTransform( 1, 0, 0, 1, 0, 0 ); // CRITICAL: Reset transform before scaling
			ctx.scale( ratio, ratio );
			if ( changed && w > 0 && h > 0 ) {
				for ( const q of particles ) {
					if ( q.x > w ) q.x = Math.random() * w;
					if ( q.y > h ) q.y = Math.random() * h;
				}
			}
		};

		const drawLines = () => {
			ctx.strokeStyle = pColor; ctx.lineWidth = pWidth;
			let allNodes = pInt === 'constellation' ? [ ...particles, { x: currentMouse.x, y: currentMouse.y } ] : particles;

			for ( let i = 0; i < allNodes.length; i++ ) {
				for ( let j = i + 1; j < allNodes.length; j++ ) {
					let dx = allNodes[ i ].x - allNodes[ j ].x; let dy = allNodes[ i ].y - allNodes[ j ].y;
					let dist = Math.sqrt( dx * dx + dy * dy );
					if ( dist < pDist ) {
						ctx.globalAlpha = 1 - ( dist / pDist );
						ctx.beginPath(); ctx.moveTo( allNodes[ i ].x, allNodes[ i ].y ); ctx.lineTo( allNodes[ j ].x, allNodes[ j ].y ); ctx.stroke();
					}
				}
			}
			ctx.globalAlpha = 1;
		};

		// The 1.3.0 frame, token for token (1.3.0 view.js lines 239-279), lines drawn by drawLines.
		const legacyFrame = () => {
			currentMouse.x += ( mouse.x - currentMouse.x ) * viscosity;
			currentMouse.y += ( mouse.y - currentMouse.y ) * viscosity;

			ctx.clearRect( 0, 0, width, height );

			particles.forEach( p => {
				p.x += p.vx; p.y += p.vy;
				if ( p.x < 0 || p.x > width ) p.vx *= -1;
				if ( p.y < 0 || p.y > height ) p.vy *= -1;

				let dx = currentMouse.x - p.x; let dy = currentMouse.y - p.y;
				let dist = Math.sqrt( dx * dx + dy * dy );

				if ( dist > 5 ) {
					if ( pInt === 'repel' && dist < 150 ) {
						let force = ( 150 - dist ) / 150; p.x -= ( dx / dist ) * force * 2; p.y -= ( dy / dist ) * force * 2;
					} else if ( pInt === 'attract' && dist < 200 ) {
						let force = ( 200 - dist ) / 200; p.x += ( dx / dist ) * force * 1; p.y += ( dy / dist ) * force * 1;
					}
				}

				ctx.fillStyle = pColor;
				ctx.beginPath(); ctx.arc( p.x, p.y, pWidth * 1.5, 0, Math.PI * 2 ); ctx.fill();
			} );

			drawLines();
		};

		/*
		 * 1.4.0 particle pass: every particle in one path per alpha band (one band unless
		 * Twinkle), the same pointer behaviour, then the same lines. Per-particle extras are
		 * drawn lazily the first time it runs (and again when the pattern changes), so the
		 * seeded positions are those of 1.3.0.
		 */
		let fieldsKey = '';
		let tw = 0;
		const BANDS = [ [], [], [], [] ];
		const initFields = () => {
			const key = move + ( vary ? 'v' : '' );
			if ( key === fieldsKey ) return;
			const wasDrift = ! fieldsKey || fieldsKey.indexOf( 'drift' ) === 0;
			particles.forEach( ( q, i ) => {
				if ( q.a === undefined ) {
					q.a = Math.random() * Math.PI * 2;
					q.va = ( Math.random() - 0.5 ) * 0.02;
					q.ph = Math.random() * Math.PI * 2;
					q.w = 0.6 + Math.random() * 0.9;
					q.k = i;
				}
				q.s = vary ? 0.45 + Math.pow( Math.random(), 1.6 ) * 1.35 : 1;
				if ( move !== 'drift' ) {
					const mag = ( 0.35 + Math.random() * 0.65 ) * speed * ( vary ? 0.6 + 0.6 * q.s : 1 );
					const jit = ( Math.random() - 0.5 ) * speed * 0.5;
					if ( move === 'rise' ) { q.vx = jit; q.vy = -mag; }
					else if ( move === 'fall' ) { q.vx = jit; q.vy = mag; }
					else { q.vx = mag; q.vy = jit; }
				} else if ( ! wasDrift ) {
					q.vx = ( Math.random() - 0.5 ) * speed * 2;
					q.vy = ( Math.random() - 0.5 ) * speed * 2;
				}
			} );
			fieldsKey = key;
		};
		const shapeFrame = () => {
			initFields();
			currentMouse.x += ( mouse.x - currentMouse.x ) * viscosity;
			currentMouse.y += ( mouse.y - currentMouse.y ) * viscosity;
			ctx.clearRect( 0, 0, width, height );
			const R = size > 0 ? size : pWidth * 1.5;
			const bands = twinkle ? 4 : 1;
			if ( twinkle && ! ctrl.still ) tw += 0.02;
			for ( let b = 0; b < bands; b++ ) BANDS[ b ].length = 0;
			for ( let n = 0; n < particles.length; n++ ) {
				const q = particles[ n ];
				q.x += q.vx; q.y += q.vy;
				if ( move === 'drift' ) {
					if ( q.x < 0 || q.x > width ) q.vx *= -1;
					if ( q.y < 0 || q.y > height ) q.vy *= -1;
				} else {
					// Directional patterns wrap: a particle leaving one edge re-enters at the opposite one.
					const m = 8 + R * q.s;
					if ( q.y < -m ) { q.y = height + m; q.x = Math.random() * width; }
					else if ( q.y > height + m ) { q.y = -m; q.x = Math.random() * width; }
					if ( q.x > width + m ) { q.x = -m; q.y = Math.random() * height; }
					else if ( q.x < -m ) { q.x = width + m; }
				}
				const dx = currentMouse.x - q.x, dy = currentMouse.y - q.y;
				const dist = Math.sqrt( dx * dx + dy * dy );
				if ( dist > 5 ) {
					if ( pInt === 'repel' && dist < 150 ) { const f = ( 150 - dist ) / 150; q.x -= ( dx / dist ) * f * 2; q.y -= ( dy / dist ) * f * 2; }
					else if ( pInt === 'attract' && dist < 200 ) { const f = ( 200 - dist ) / 200; q.x += ( dx / dist ) * f; q.y += ( dy / dist ) * f; }
				}
				if ( rotate && ! ctrl.still ) q.a += q.va * speed;
				BANDS[ bands === 1 ? 0 : Math.min( 3, Math.floor( ( 0.5 + 0.5 * Math.sin( tw * q.w + q.ph ) ) * 4 ) ) ].push( q );
			}
			ctx.fillStyle = pColor;
			for ( let b = 0; b < bands; b++ ) {
				const list = BANDS[ b ];
				if ( ! list.length ) continue;
				ctx.globalAlpha = bands === 1 ? 1 : 0.25 + ( 0.75 * ( b + 1 ) ) / 4;
				ctx.beginPath();
				for ( let n = 0; n < list.length; n++ ) {
					const q = list[ n ];
					const r = R * q.s;
					let kind = shape;
					
					if ( kind === 'circle' ) { ctx.moveTo( q.x + r, q.y ); ctx.arc( q.x, q.y, r, 0, Math.PI * 2 ); continue; }
					const v = POLY[ kind ];
					const c = rotate ? Math.cos( q.a ) : 1, s = rotate ? Math.sin( q.a ) : 0;
					for ( let i = 0; i < v.length; i++ ) {
						const x = q.x + ( v[ i ][ 0 ] * c - v[ i ][ 1 ] * s ) * r, y = q.y + ( v[ i ][ 0 ] * s + v[ i ][ 1 ] * c ) * r;
						if ( i === 0 ) ctx.moveTo( x, y ); else ctx.lineTo( x, y );
					}
					ctx.closePath();
				}
				ctx.fill();
			}
			ctx.globalAlpha = 1;
			if ( lines ) drawLines();
		};

		const pickFrame = () => {
			ctrl.legacyPath = shape === 'circle' && size === 0 && lines && move === 'drift' && ! rotate && ! vary && ! twinkle;
			frame = measured( ctrl.legacyPath ? legacyFrame : shapeFrame );
		};
		pickFrame();

		// Live changes (editor): no reseed unless the node count changes.
		ctrl.update = () => {
			const oldSpeed = speed;
			readPlexus();
			if ( particles.length > density ) particles.length = density;
			else if ( ctrl.seeded && particles.length < density ) {
				const from = particles.length;
				seed( from );
				if ( fieldsKey ) {
					fieldsKey = '';
				}
			}
			if ( speed !== oldSpeed && oldSpeed > 0 ) {
				const k = speed / oldSpeed;
				particles.forEach( ( q ) => { q.vx *= k; q.vy *= k; } );
			}
			pickFrame();
		};
		ctrl.particles = () => particles;
	}

	
	else {
		ctrl.update = noop;
		ctrl.inert = true;
	}

	/* ------------------------------------------------------------- controller */
	ctrl.start = () => {
		ctrl.running = true;
		ctrl.still = false;
		if ( ! reqId && ctrl.visible && ! ctrl.destroyed ) loop();
	};
	ctrl.stop = () => {
		ctrl.running = false;
		if ( reqId ) {
			win.cancelAnimationFrame( reqId );
			reqId = null;
		}
	};
	ctrl.isLooping = () => reqId !== null;
	ctrl.setVisible = ( v ) => {
		ctrl.visible = !! v;
		if ( ! v && reqId ) {
			win.cancelAnimationFrame( reqId );
			reqId = null;
		}
	};
	/**
	 * Draw `n` frames now, without a loop: the reduced-motion scene, a paused or settled
	 * hero after a resize (a resized canvas is cleared), the editor's held frame.
	 *
	 * @param {number} n Frames to draw (the last one stays on the canvas).
	 * @return {boolean} Whether anything was drawn.
	 */
	ctrl.renderStatic = ( n = 1 ) => {
		if ( ctrl.destroyed || ! frame || ! ( width > 0 && height > 0 ) ) return false;
		if ( ! ctrl.seeded && onFirstSize ) onFirstSize();
		for ( let i = 0; i < n; i++ ) frame();
		ctrl.frames += n;
		return true;
	};
	ctrl.destroy = () => {
		if ( ctrl.destroyed ) return;
		ctrl.destroyed = true;
		ctrl.stop();
		abort.abort();
		if ( imgNode ) {
			imgNode.onload = null;
			imgNode.onerror = null;
			imgNode.src = '';
			imgNode = null;
		}
		if ( glResources ) {
			const res = glResources;
			if ( res.texture ) res.gl.deleteTexture( res.texture );
			if ( res.buffer ) res.gl.deleteBuffer( res.buffer );
			if ( res.program ) res.gl.deleteProgram( res.program );
			res.shaders.forEach( ( s ) => res.gl.deleteShader( s ) );
			const ext = res.gl.getExtension( 'WEBGL_lose_context' );
			if ( ext ) ext.loseContext();
			glResources = null;
		}
		// Release the backing store at once (a detached canvas keeps it until GC).
		canvas.width = 0;
		canvas.height = 0;
	};
	ctrl.size = () => ( { width, height, dpr, backing: canvas.width * canvas.height * 4 } );
	return ctrl;
}
