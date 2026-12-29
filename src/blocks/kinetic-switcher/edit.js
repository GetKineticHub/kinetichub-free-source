/**
 * Kinetic Switcher - parent block editor.
 *
 * The canvas shows the real selector and the panel being edited; the other
 * panels stay in the block tree (List View, serialisation) and are only hidden
 * in the canvas. Panels are created, ordered, duplicated and removed either in
 * the canvas (selector, "+" button, block toolbar) or in the Panels list of the
 * Inspector.
 *
 * Edition separation is build-time (model.js). Nothing here checks an edition
 * at run time and nothing rewrites stored content: a stored value this build
 * does not render is shown through its fallback and saved back unchanged.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	RichText,
	store as blockEditorStore,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	Placeholder,
	Button,
	SelectControl,
	ToggleControl,
	TextControl,
	ColorPalette,
	BaseControl,
	
} from '@wordpress/components';
import { createBlock } from '@wordpress/blocks';
import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import { chevronUp, chevronDown, copy, trash, plus } from '@wordpress/icons';
import {
	labelWithHelp,
	InspectorNote,
	InspectorNotice,
	
	ProNote,
	
} from '../../components/InspectorUX';
import { PresetPicker } from '../../components/PresetPicker';
import {
	PANEL_BLOCK,
	SWITCHER_BLOCK,
	CAP_SENTINEL,
	PANEL_CAP,
	ALLOWED,
	effective,
	isFallback,
	effectiveHeight,
	surfaceOf,
	radiusValue,
	ratioValue,
	newPanelId,
	isSafeColor,
	
} from './model';
import {
	rootClasses,
	
} from './classes';
import { presetModel } from './presets';
import { PresetArt } from './preset-art';
import { TabIcon } from './icons';

const CONTENT_STARTER = () => [
	createBlock( 'core/heading', {
		level: 3,
		placeholder: __( 'Panel heading', 'kinetichub' ),
	} ),
	createBlock( 'core/paragraph', {
		placeholder: __( 'Write or add any block…', 'kinetichub' ),
	} ),
];

const newPanel = ( mode, n, taken ) =>
	createBlock(
		PANEL_BLOCK,
		{
			panelId: newPanelId( taken ),
			/* translators: %d: panel number. */
			label: sprintf( __( 'Panel %d', 'kinetichub' ), n ),
		},
		mode === 'content' ? CONTENT_STARTER() : []
	);

const panelName = ( p, i ) =>
	( p.attributes.label || '' ).replace( /<[^>]*>/g, '' ).trim() ||
	/* translators: %d: panel number. */
	sprintf( __( 'Panel %d', 'kinetichub' ), i + 1 );

/** Names of the presentations this build renders, for the fallback note. */
const selectorNames = () => ( {
	tabs: __( 'Classic Tabs', 'kinetichub' ),
	segmented: __( 'Segmented Control', 'kinetichub' ),
	cards: __( 'Feature Cards', 'kinetichub' ),
	
} );

/** Quick Preset tile names, in tile order. */
const presetLabels = () => ( {
	'clean-tabs': __( 'Clean Tabs', 'kinetichub' ),
	'pill-switch': __( 'Pill Switch', 'kinetichub' ),
	'spec-cards': __( 'Spec Cards', 'kinetichub' ),
	'feature-strip': __( 'Feature Strip', 'kinetichub' ),
	
} );

/** What each preset is for, shown while it is chosen. */
const presetNotes = () => ( {
	'clean-tabs': __(
		'Underlined tabs above the panels: product information, documentation, settings.',
		'kinetichub'
	),
	'pill-switch': __(
		'A centred pill switch over boxed panels: feature tours, plans, short comparisons.',
		'kinetichub'
	),
	'spec-cards': __(
		'Feature cards beside an outlined stage: hardware and option comparisons, services.',
		'kinetichub'
	),
	'feature-strip': __(
		'Wide media over a strip of feature cards, with a position counter. Resting the mouse on a card switches (in Content Mode, a click does).',
		'kinetichub'
	),
	
} );

/**
 * A setting saved with a value this build does not render (for example content
 * created with a later or paid version). Factual, no edition check: shown when
 * the stored value is not in this build's list.
 *
 * @param {Object} props
 * @param {Object} props.a     Attributes.
 * @param {string} props.k     Attribute name.
 * @param {string} props.shown Name of the value rendered instead.
 */
const KeptNote = ( { a, k, shown } ) => {
	
	return isFallback( a, k ) ? (
		<InspectorNote
			text={ sprintf(
				/* translators: %s: name of the option that is shown instead. */
				__(
					'This switcher was saved with an option this version does not include. It is shown as %s; the saved setting is kept until you choose another one.',
					'kinetichub'
				),
				shown
			) }
		/>
	) : null;
};



function Placeholders( { blockProps, start } ) {
	return (
		<div { ...blockProps }>
			<Placeholder
				icon="index-card"
				label={ __( 'Kinetic Switcher', 'kinetichub' ) }
				instructions={ __(
					'How will your panels be built? You can change the mode at any time: each panel keeps both its image and its blocks.',
					'kinetichub'
				) }
				className="khsw-start-wrap"
			>
				<div className="khsw-start">
					<Button
						variant="primary"
						onClick={ () => start( 'media' ) }
						data-start="media"
					>
						{ __( 'Media Mode', 'kinetichub' ) }
						<small>
							{ __(
								'One image per panel: finishes, comparisons, projects.',
								'kinetichub'
							) }
						</small>
					</Button>
					<Button
						variant="secondary"
						onClick={ () => start( 'content' ) }
						data-start="content"
					>
						{ __( 'Content Mode', 'kinetichub' ) }
						<small>
							{ __(
								'Any blocks per panel: product tabs, feature tours.',
								'kinetichub'
							) }
						</small>
					</Button>
				</div>
			</Placeholder>
		</div>
	);
}

export default function SwitcherEdit( {
	attributes: a,
	setAttributes,
	clientId,
} ) {
	const { panels, selectedPanel, nested } = useSelect(
		( select ) => {
			const be = select( blockEditorStore );
			const sel = be.getSelectedBlockClientId();
			let sp = null;
			if ( sel ) {
				sp =
					[ sel ]
						.concat( be.getBlockParents( sel, true ) )
						.find(
							( id ) => be.getBlockRootClientId( id ) === clientId
						) || null;
			}
			return {
				panels: be.getBlocks( clientId ),
				selectedPanel: sp,
				nested:
					be.getBlockParentsByBlockName( clientId, SWITCHER_BLOCK )
						.length > 0,
			};
		},
		[ clientId ]
	);
	const {
		updateBlockAttributes,
		insertBlock,
		selectBlock,
		replaceInnerBlocks,
		moveBlocksUp,
		moveBlocksDown,
		duplicateBlocks,
		removeBlock,
		__unstableMarkNextChangeAsNotPersistent: markNotPersistent,
	} = useDispatch( blockEditorStore );
	const [ palette ] = useSettings( 'color.palette' );
	const [ viewing, setViewing ] = useState( null );
	const railRef = useRef();
	

	const ids = panels.map( ( p ) => p.clientId );
	const shownPanels = panels.slice( 0, PANEL_CAP );
	const defIdx = Math.max(
		0,
		shownPanels.findIndex(
			( p ) =>
				p.attributes.panelId && p.attributes.panelId === a.defaultPanel
		)
	);
	useEffect( () => {
		if ( selectedPanel ) {
			setViewing( selectedPanel );
		}
	}, [ selectedPanel ] );
	let active = ids[ defIdx ];
	if ( selectedPanel && ids.includes( selectedPanel ) ) {
		active = selectedPanel;
	} else if ( viewing && ids.includes( viewing ) ) {
		active = viewing;
	}

	/*
	 * Stable panel identity: every panel carries a unique panelId. A duplicated,
	 * pasted or imported panel with a missing or repeated id gets a new one. The
	 * change is marked non-persistent so it adds no undo step of its own; where
	 * that unstable API is missing it costs one extra undo step and loses nothing.
	 */
	const idSig = panels.map( ( p ) => p.attributes.panelId ).join( '|' );
	useEffect( () => {
		const seen = new Set();
		const taken = new Set( panels.map( ( p ) => p.attributes.panelId ) );
		panels.forEach( ( p ) => {
			let id = p.attributes.panelId;
			if ( ! id || seen.has( id ) ) {
				id = newPanelId( taken );
				taken.add( id );
				if ( typeof markNotPersistent === 'function' ) {
					markNotPersistent();
				}
				updateBlockAttributes( p.clientId, { panelId: id } );
			}
			seen.add( id );
		} );
		// eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the id set changes.
	}, [ idSig ] );

	const canAdd = panels.length < PANEL_CAP;
	const mode = a.mode === 'content' ? 'content' : 'media';
	const sel = effective( a, 'selectorStyle' );
	const pos = effective( a, 'selectorPosition' );

	const cls = rootClasses( a ).concat( 'kh-sw--h-auto', 'khsw-editor' );
	
	const style = {
		'--sw-ratio': ratioValue( a ),
		'--sw-radius': radiusValue( a ),
		'--sw-fit': effective( a, 'mediaFit' ),
	};
	if ( a.accentColor && isSafeColor( a.accentColor ) ) {
		style[ '--sw-accent' ] = a.accentColor;
	}
	
	const blockProps = useBlockProps( { className: cls.join( ' ' ), style } );

	/*
	 * Dynamic allowedBlocks enforces the cap for insert, duplicate and paste
	 * alike; panels beyond it are never removed by the editor. At the cap the
	 * list holds a sentinel instead of being empty (see CAP_SENTINEL).
	 */
	const stageProps = useInnerBlocksProps(
		{ className: 'kh-sw__stage', 'data-khsw-stage': clientId },
		{
			allowedBlocks: canAdd ? [ PANEL_BLOCK ] : [ CAP_SENTINEL ],
			renderAppender: false,
			orientation: 'horizontal',
			templateLock: false,
		}
	);

	const taken = () => new Set( panels.map( ( p ) => p.attributes.panelId ) );
	const addPanel = () => {
		if ( canAdd ) {
			insertBlock(
				newPanel( mode, panels.length + 1, taken() ),
				panels.length,
				clientId,
				true
			);
		}
	};
	const start = ( m ) => {
		const t = new Set();
		const list = [ 1, 2, 3 ].map( ( n ) => {
			const b = newPanel( m, n, t );
			t.add( b.attributes.panelId );
			return b;
		} );
		setAttributes( { mode: m } );
		replaceInnerBlocks( clientId, list, false );
	};
	const view = ( id, focusBlock ) => {
		setViewing( id );
		if ( focusBlock ) {
			selectBlock( id );
		}
	};

	if ( ! panels.length ) {
		return <Placeholders blockProps={ blockProps } start={ start } />;
	}

	// Canvas selector: a roving tab row (arrows, Home/End) that shows panels.
	const onRailKey = ( e ) => {
		if ( e.target.getAttribute( 'role' ) !== 'tab' ) {
			return;
		}
		const i = ids.indexOf( active );
		const back =
			railRef.current &&
			railRef.current.ownerDocument.defaultView.getComputedStyle(
				railRef.current
			).direction === 'rtl'
				? 1
				: -1;
		const step = {
			ArrowRight: -back,
			ArrowLeft: back,
			ArrowDown: 1,
			ArrowUp: -1,
		}[ e.key ];
		let t = -1;
		if ( e.key === 'Home' ) {
			t = 0;
		} else if ( e.key === 'End' ) {
			t = ids.length - 1;
		} else if ( step ) {
			t = ( i + step + ids.length ) % ids.length;
		} else if ( e.key === 'Enter' || e.key === ' ' ) {
			e.preventDefault();
			selectBlock( active );
			return;
		}
		if ( t < 0 ) {
			return;
		}
		e.preventDefault();
		setViewing( ids[ t ] );
		const el =
			railRef.current &&
			railRef.current.querySelectorAll( '[role="tab"]' )[ t ];
		if ( el ) {
			el.focus();
		}
	};

	const showIcons = !! a.showIcons;
	const tabs = panels.map( ( p, i ) => {
		const on = p.clientId === active;
		const kept = i >= PANEL_CAP;
		const isDefault = i === defIdx && ! kept;
		return (
			// Keyboard is handled once on the tablist (roving arrows, Enter/Space).
			// eslint-disable-next-line jsx-a11y/click-events-have-key-events
			<div
				key={ p.clientId }
				role="tab"
				aria-selected={ on }
				tabIndex={ on ? 0 : -1 }
				className={ 'kh-sw__tab' + ( kept ? ' is-kept' : '' ) }
				data-panel-client={ p.clientId }
				onClick={ () => {
					if ( ! on ) {
						view( p.clientId, true );
					}
				} }
			>
				
				{ showIcons && p.attributes.icon ? (
					<span className="kh-sw__icon" aria-hidden="true">
						<TabIcon name={ p.attributes.icon } />
					</span>
				) : null }
				<span className="kh-sw__tab-text">
					{ on ? (
						<RichText
							tagName="span"
							className="kh-sw__label"
							value={ p.attributes.label }
							allowedFormats={ [] }
							withoutInteractiveFormatting
							placeholder={ __( 'Label', 'kinetichub' ) }
							aria-label={ __( 'Panel label', 'kinetichub' ) }
							onChange={ ( v ) =>
								updateBlockAttributes( p.clientId, {
									label: v,
								} )
							}
						/>
					) : (
						<span className="kh-sw__label">
							{ panelName( p, i ) }
						</span>
					) }
					{ a.showDescriptions && p.attributes.description ? (
						<span className="kh-sw__desc">
							{ p.attributes.description }
						</span>
					) : null }
				</span>
				{ isDefault && panels.length > 1 ? (
					<span className="khsw-badge">
						{ __( 'Opens first', 'kinetichub' ) }
					</span>
				) : null }
				{ kept ? (
					<span className="khsw-badge is-kept">
						{ __( 'Not shown', 'kinetichub' ) }
					</span>
				) : null }
			</div>
		);
	} );

	const over = panels.length > PANEL_CAP;
	const activeCss = active
		? `[data-khsw-stage="${ clientId }"] > [data-block]:not([data-block="${ active }"]){display:none !important}`
		: '';
	const opt = ( pairs ) =>
		pairs.map( ( [ value, label ] ) => ( { value, label } ) );
	const names = selectorNames();

	/*
	 * Quick Presets. The picker matches against the values this build shows,
	 * so content saved with a value it does not render (a later or paid
	 * version) matches by what is on screen. Applying a preset never replaces
	 * such a stored value when it is already shown as the preset's own value:
	 * only settings that visibly change are written.
	 */
	const presetView = { ...a };
	Object.keys( ALLOWED ).forEach( ( k ) => {
		if ( ! ALLOWED[ k ].includes( a[ k ] ) ) {
			presetView[ k ] = effective( a, k );
		}
	} );
	const applyPreset = ( patch ) => {
		const next = {};
		Object.keys( patch ).forEach( ( k ) => {
			const list = ALLOWED[ k ];
			const shownAlready =
				list &&
				! list.includes( a[ k ] ) &&
				effective( a, k ) === patch[ k ];
			if ( ! shownAlready ) {
				next[ k ] = patch[ k ];
			}
		} );
		setAttributes( next );
	};
	let presetInstruction = null;
	let presetProNote = null;
	
	
	presetProNote = (
		<ProNote
			text={ __(
				'Four more presets: Finish Picker, Glass Stage, Editorial Index and Cinema Overlay.',
				'kinetichub'
			) }
		/>
	);
	

	// Panel counts: stored (in the content), shown (this build's cap).
	const stored = panels.length;
	const countText = over
		? sprintf(
				/* translators: 1: panels shown, 2: most panels shown, 3: panels stored. */
				__( '%1$d of %2$d panels shown · %3$d stored', 'kinetichub' ),
				shownPanels.length,
				PANEL_CAP,
				stored
		  )
		: sprintf(
				/* translators: 1: number of panels, 2: most panels per switcher. */
				_n(
					'%1$d of %2$d panel',
					'%1$d of %2$d panels',
					PANEL_CAP,
					'kinetichub'
				),
				stored,
				PANEL_CAP
		  );

	// Stage surface: Card boxes each Content Mode panel; Outline and Elevated
	// frame the stage in both modes.
	const surface = surfaceOf( a );
	const surfaceNames = {
		none: __( 'None', 'kinetichub' ),
		card: __( 'Card (each panel boxed)', 'kinetichub' ),
		outline: __( 'Outline', 'kinetichub' ),
		elevated: __( 'Elevated', 'kinetichub' ),
		
	};
	const surfaceOptions = [ 'none', 'card', 'outline', 'elevated' ]
		.filter( ( v ) => v !== 'card' || mode === 'content' )
		.map( ( v ) => ( { value: v, label: surfaceNames[ v ] } ) );
	
	// Canvas: the same decorative counter and frame bar the page shows.
	const { children: stageChildren, ...stageRest } = stageProps;
	const viewIdx = ids.indexOf( active );
	const counter =
		a.showPosition && shownPanels.length > 1 ? (
			<span className="kh-sw__pos" aria-hidden="true">
				<span className="kh-sw__pos-at">
					{ viewIdx >= 0 && viewIdx < PANEL_CAP
						? String( viewIdx + 1 ).padStart( 2, '0' )
						: '–' }
				</span>
				<span className="kh-sw__pos-of">
					{ ' / ' + String( shownPanels.length ).padStart( 2, '0' ) }
				</span>
			</span>
		) : null;
	let frameChrome = null;
	
	const radiusControl = (
		<SelectControl
			label={ __( 'Corners', 'kinetichub' ) }
			value={ effective( a, 'radius' ) }
			options={ opt( [
				[ 'none', __( 'Square', 'kinetichub' ) ],
				[ 'square', __( 'Slight', 'kinetichub' ) ],
				[ 'soft', __( 'Soft', 'kinetichub' ) ],
				[ 'round', __( 'Round', 'kinetichub' ) ],
			] ) }
			onChange={ ( v ) => setAttributes( { radius: v } ) }
			__next40pxDefaultSize
		/>
	);

	return (
		<>
			<InspectorControls>
				{ nested ? (
					<div className="khsw-nested">
						<InspectorNotice status="warning">
							{ __(
								'This switcher sits inside a panel of another switcher. Switchers inside switchers are not supported: the outer switcher’s styles can change how this one looks. Nothing is removed. To be safe, move this switcher outside the other one.',
								'kinetichub'
							) }
						</InspectorNotice>
					</div>
				) : null }
				<PanelBody
					title={ __( '⚡ Quick Presets', 'kinetichub' ) }
					initialOpen
				>
					<PresetPicker
						model={ presetModel }
						attributes={ presetView }
						setAttributes={ applyPreset }
						labels={ presetLabels() }
						notes={ presetNotes() }
						help={ __(
							'A preset sets the selector, behaviour, image frame and surface together, and every setting stays editable. It never changes your panels, their labels, images or blocks, the mode, the accent colour or the block’s own styles.',
							'kinetichub'
						) }
						renderArt={ ( { attributes } ) => (
							<PresetArt attributes={ attributes } />
						) }
						instruction={ presetInstruction }
						proNote={ presetProNote }
					/>
				</PanelBody>

				<PanelBody title={ __( '🧩 Mode', 'kinetichub' ) } initialOpen>
					<div
						className="khsw-mode"
						role="group"
						aria-label={ __( 'Mode', 'kinetichub' ) }
					>
						{ [
							[ 'media', __( 'Media', 'kinetichub' ) ],
							[ 'content', __( 'Content', 'kinetichub' ) ],
						].map( ( [ m, label ] ) => (
							<Button
								key={ m }
								variant={ mode === m ? 'primary' : 'secondary' }
								aria-pressed={ mode === m }
								data-mode={ m }
								onClick={ () => setAttributes( { mode: m } ) }
								__next40pxDefaultSize
							>
								{ label }
							</Button>
						) ) }
					</div>
					<InspectorNote
						text={
							mode === 'media'
								? __(
										'Each panel shows one image with an optional caption.',
										'kinetichub'
								  )
								: __(
										'Each panel holds any blocks. Panel images are kept and come back in Media Mode.',
										'kinetichub'
								  )
						}
					/>
				</PanelBody>

				<PanelBody
					title={ __( '📝 Panels', 'kinetichub' ) }
					initialOpen
				>
					<p className="khsw-count" role="status">
						{ countText }
					</p>
					{ over ? (
						<InspectorNotice status="warning">
							{ sprintf(
								/* translators: 1: number of panels, 2: panels shown, 3: first panel not shown. */
								__(
									'This switcher has %1$d panels. The first %2$d are shown on your site. Panels %3$d and later are kept unchanged in your content but not shown: move a panel up to show it instead.',
									'kinetichub'
								),
								stored,
								PANEL_CAP,
								PANEL_CAP + 1
							) }
						</InspectorNotice>
					) : null }
					<ul className="khsw-list">
						{ panels.map( ( p, i ) => (
							<li
								key={ p.clientId }
								className={
									'khsw-list__row' +
									( p.clientId === active
										? ' is-active'
										: '' ) +
									( i >= PANEL_CAP ? ' is-kept' : '' )
								}
							>
								<Button
									className="khsw-list__name"
									onClick={ () => view( p.clientId, true ) }
									aria-current={
										p.clientId === active
											? 'true'
											: undefined
									}
								>
									<span>{ panelName( p, i ) }</span>
									{ i >= PANEL_CAP ? (
										<small>
											{ __( 'Not shown', 'kinetichub' ) }
										</small>
									) : null }
								</Button>
								<Button
									icon={ chevronUp }
									size="small"
									label={ __( 'Move up', 'kinetichub' ) }
									disabled={ i === 0 }
									onClick={ () =>
										moveBlocksUp( [ p.clientId ], clientId )
									}
								/>
								<Button
									icon={ chevronDown }
									size="small"
									label={ __( 'Move down', 'kinetichub' ) }
									disabled={ i === panels.length - 1 }
									onClick={ () =>
										moveBlocksDown(
											[ p.clientId ],
											clientId
										)
									}
								/>
								<Button
									icon={ copy }
									size="small"
									label={ __( 'Duplicate', 'kinetichub' ) }
									disabled={ ! canAdd }
									onClick={ () =>
										duplicateBlocks( [ p.clientId ] )
									}
								/>
								<Button
									icon={ trash }
									size="small"
									label={ __( 'Remove', 'kinetichub' ) }
									isDestructive
									onClick={ () =>
										removeBlock( p.clientId, false )
									}
								/>
							</li>
						) ) }
					</ul>
					<Button
						variant="secondary"
						icon={ plus }
						disabled={ ! canAdd }
						onClick={ addPanel }
						data-add-panel="1"
						__next40pxDefaultSize
					>
						{ __( 'Add panel', 'kinetichub' ) }
					</Button>
					
					{ stored === PANEL_CAP ? (
						<ProNote
							text={ __(
								'Up to 12 panels per switcher.',
								'kinetichub'
							) }
						/>
					) : null }
					
					{ shownPanels.length > 1 ? (
						<SelectControl
							label={ __( 'Opens first', 'kinetichub' ) }
							value={ shownPanels[ defIdx ].attributes.panelId }
							options={ shownPanels.map( ( p, i ) => ( {
								value: p.attributes.panelId,
								label: panelName( p, i ),
							} ) ) }
							onChange={ ( v ) =>
								setAttributes( { defaultPanel: v } )
							}
							__next40pxDefaultSize
							__nextHasNoMarginBottom
						/>
					) : null }
				</PanelBody>

				<PanelBody
					title={ __( '🧭 Selector', 'kinetichub' ) }
					initialOpen={ false }
				>
					<SelectControl
						label={ __( 'Presentation', 'kinetichub' ) }
						value={ sel }
						options={ opt( [
							[ 'tabs', names.tabs ],
							[ 'segmented', names.segmented ],
							[ 'cards', names.cards ],
							
						] ) }
						onChange={ ( v ) =>
							setAttributes( { selectorStyle: v } )
						}
						__next40pxDefaultSize
					/>
					<KeptNote
						a={ a }
						k="selectorStyle"
						shown={ names[ sel ] }
					/>
					
					<SelectControl
						label={ __( 'Position', 'kinetichub' ) }
						value={ pos }
						options={ opt( [
							[ 'top', __( 'Top', 'kinetichub' ) ],
							[ 'bottom', __( 'Bottom', 'kinetichub' ) ],
							[ 'left', __( 'Left', 'kinetichub' ) ],
							[ 'right', __( 'Right', 'kinetichub' ) ],
						] ) }
						onChange={ ( v ) =>
							setAttributes( { selectorPosition: v } )
						}
						__next40pxDefaultSize
					/>
					<SelectControl
						label={ __( 'Alignment', 'kinetichub' ) }
						value={ effective( a, 'selectorAlign' ) }
						options={ opt( [
							[ 'start', __( 'Start', 'kinetichub' ) ],
							[ 'center', __( 'Centre', 'kinetichub' ) ],
							[ 'stretch', __( 'Stretch', 'kinetichub' ) ],
						] ) }
						onChange={ ( v ) =>
							setAttributes( { selectorAlign: v } )
						}
						__next40pxDefaultSize
					/>
					<ToggleControl
						label={ __( 'Show descriptions', 'kinetichub' ) }
						help={ __(
							'Feature Cards and side tabs show them; top and bottom tabs show labels only.',
							'kinetichub'
						) }
						checked={ !! a.showDescriptions }
						onChange={ ( v ) =>
							setAttributes( { showDescriptions: v } )
						}
					/>
					<ToggleControl
						label={ __( 'Show icons', 'kinetichub' ) }
						checked={ showIcons }
						onChange={ ( v ) => setAttributes( { showIcons: v } ) }
					/>
					<BaseControl
						label={ __( 'Accent colour', 'kinetichub' ) }
						id={ 'khsw-accent-' + clientId }
					>
						<ColorPalette
							colors={ palette || [] }
							value={ a.accentColor || undefined }
							enableAlpha={ false }
							onChange={ ( v ) =>
								setAttributes( {
									accentColor: v && isSafeColor( v ) ? v : '',
								} )
							}
						/>
					</BaseControl>
					<TextControl
						label={ labelWithHelp(
							__( 'Selector name', 'kinetichub' ),
							__(
								'Read by screen readers when they reach the selector, for example “Paint finish” or “Plans”. Leave empty for “Switcher”.',
								'kinetichub'
							)
						) }
						value={ a.ariaLabel }
						onChange={ ( v ) => setAttributes( { ariaLabel: v } ) }
						__next40pxDefaultSize
					/>
				</PanelBody>

				<PanelBody
					title={ __( '🚀 Behaviour', 'kinetichub' ) }
					initialOpen={ false }
				>
					<SelectControl
						label={ __( 'Activation', 'kinetichub' ) }
						value={ effective( a, 'activation' ) }
						options={ opt( [
							[ 'click', __( 'Click or tap', 'kinetichub' ) ],
							[ 'hover', __( 'Hover selects', 'kinetichub' ) ],
							
						] ) }
						help={
							effective( a, 'activation' ) === 'hover'
								? __(
										'Resting the mouse on a tab selects it. Touch and keyboard still select directly, and hover never switches away from a panel a visitor is using.',
										'kinetichub'
								  )
								: __(
										'Keyboard and touch always select directly.',
										'kinetichub'
								  )
						}
						onChange={ ( v ) => setAttributes( { activation: v } ) }
						__next40pxDefaultSize
					/>
					<KeptNote
						a={ a }
						k="activation"
						shown={ __( 'Click or tap', 'kinetichub' ) }
					/>
					
					<SelectControl
						label={ __( 'Transition', 'kinetichub' ) }
						value={ effective( a, 'transition' ) }
						options={ opt( [
							[ 'fade', __( 'Fade', 'kinetichub' ) ],
							[ 'instant', __( 'Instant', 'kinetichub' ) ],
							
						] ) }
						onChange={ ( v ) => setAttributes( { transition: v } ) }
						__next40pxDefaultSize
					/>
					<KeptNote
						a={ a }
						k="transition"
						shown={ __( 'Fade', 'kinetichub' ) }
					/>
					{ mode === 'content' ? (
						<>
							<SelectControl
								label={ __( 'Height', 'kinetichub' ) }
								value={ effective( a, 'heightMode' ) }
								options={ opt( [
									[
										'auto',
										__( 'Fit each panel', 'kinetichub' ),
									],
									[
										'tallest',
										__(
											'Keep the tallest panel’s height',
											'kinetichub'
										),
									],
								] ) }
								onChange={ ( v ) =>
									setAttributes( { heightMode: v } )
								}
								__next40pxDefaultSize
							/>
							{ effectiveHeight( a ) !==
							effective( a, 'heightMode' ) ? (
								<InspectorNote
									text={ __(
										'Hover activation always keeps the tallest panel’s height, so the page never moves under the pointer.',
										'kinetichub'
									) }
								/>
							) : (
								<InspectorNote
									text={
										effectiveHeight( a ) === 'auto'
											? __(
													'The switcher grows or shrinks to the selected panel.',
													'kinetichub'
											  )
											: __(
													'The switcher keeps one height, so content below it never moves.',
													'kinetichub'
											  )
									}
								/>
							) }
						</>
					) : null }
				</PanelBody>

				{ mode === 'media' ? (
					<PanelBody
						title={ __( '🖼️ Media', 'kinetichub' ) }
						initialOpen={ false }
					>
						<SelectControl
							label={ __( 'Aspect ratio', 'kinetichub' ) }
							value={ effective( a, 'mediaRatio' ) }
							options={ [
								'16/9',
								'16/10',
								'3/2',
								'4/3',
								'1/1',
								'4/5',
								'21/9',
							].map( ( r ) => ( {
								value: r,
								label: r.replace( '/', ':' ),
							} ) ) }
							onChange={ ( v ) =>
								setAttributes( { mediaRatio: v } )
							}
							__next40pxDefaultSize
						/>
						<SelectControl
							label={ __( 'Image fit', 'kinetichub' ) }
							value={ effective( a, 'mediaFit' ) }
							options={ opt( [
								[
									'cover',
									__( 'Fill the frame (crop)', 'kinetichub' ),
								],
								[
									'contain',
									__( 'Show the whole image', 'kinetichub' ),
								],
							] ) }
							onChange={ ( v ) =>
								setAttributes( { mediaFit: v } )
							}
							__next40pxDefaultSize
						/>
						<SelectControl
							label={ __( 'Captions', 'kinetichub' ) }
							value={ effective( a, 'captionPlacement' ) }
							options={ opt( [
								[
									'below',
									__( 'Below the image', 'kinetichub' ),
								],
								[
									'overlay',
									__( 'Over the image', 'kinetichub' ),
								],
								[ 'none', __( 'None', 'kinetichub' ) ],
							] ) }
							onChange={ ( v ) =>
								setAttributes( { captionPlacement: v } )
							}
							__next40pxDefaultSize
						/>
						
					</PanelBody>
				) : null }

				<PanelBody
					title={ __( '🎨 Surface', 'kinetichub' ) }
					initialOpen={ false }
				>
					<SelectControl
						label={ __( 'Stage surface', 'kinetichub' ) }
						value={ surface }
						options={ surfaceOptions }
						help={
							mode === 'media'
								? __(
										'Drawn around the image, and it stays still while panels switch.',
										'kinetichub'
								  )
								: __(
										'Outline and Elevated frame the whole panel area; Card boxes each panel.',
										'kinetichub'
								  )
						}
						onChange={ ( v ) =>
							setAttributes( { panelSurface: v } )
						}
						__next40pxDefaultSize
					/>
					<KeptNote
						a={ a }
						k="panelSurface"
						shown={ surfaceNames[ surface ] }
					/>
					{ mode === 'media' && a.panelSurface === 'card' ? (
						<InspectorNote
							text={ __(
								'Card boxes each panel in Content Mode and draws nothing around an image. It is kept, and returns when you switch to Content Mode.',
								'kinetichub'
							) }
						/>
					) : null }
					{ mode === 'media' || surface !== 'none'
						? radiusControl
						: null }
				</PanelBody>

				<PanelBody
					title={ __( '📱 Narrow screens', 'kinetichub' ) }
					initialOpen={ false }
				>
					<SelectControl
						label={ __( 'Selector layout', 'kinetichub' ) }
						value={ effective( a, 'mobileLayout' ) }
						options={ opt( [
							[
								'scroll',
								__( 'One scrolling row', 'kinetichub' ),
							],
							[
								'wrap',
								__( 'Wrap onto more lines', 'kinetichub' ),
							],
						] ) }
						onChange={ ( v ) =>
							setAttributes( { mobileLayout: v } )
						}
						__next40pxDefaultSize
					/>
					<SelectControl
						label={ __( 'Selector position', 'kinetichub' ) }
						value={ effective( a, 'mobilePosition' ) }
						options={ opt( [
							[ 'top', __( 'Above the panels', 'kinetichub' ) ],
							[
								'bottom',
								__( 'Below the panels', 'kinetichub' ),
							],
						] ) }
						onChange={ ( v ) =>
							setAttributes( { mobilePosition: v } )
						}
						__next40pxDefaultSize
					/>
					<ToggleControl
						label={ __( 'Show descriptions', 'kinetichub' ) }
						checked={ !! a.mobileDescriptions }
						onChange={ ( v ) =>
							setAttributes( { mobileDescriptions: v } )
						}
					/>
					<InspectorNote
						text={ __(
							'Applies when the switcher is narrower than 680px. Side selectors move above or below the panels.',
							'kinetichub'
						) }
					/>
				</PanelBody>

				<PanelBody
					title={ __( '✨ Smart Addons', 'kinetichub' ) }
					initialOpen={ false }
				>
					<ToggleControl
						label={ __( 'Position counter', 'kinetichub' ) }
						help={ __(
							'Shows “02 / 06” under the panels, following the panel on screen. Decorative: screen readers already hear which tab is selected.',
							'kinetichub'
						) }
						checked={ !! a.showPosition }
						onChange={ ( v ) =>
							setAttributes( { showPosition: v } )
						}
					/>
					
					
					<ProNote
						text={ __(
							'Showcase Frame (a light or dark browser window around the image) and Stage Glow.',
							'kinetichub'
						) }
					/>
					
				</PanelBody>
			</InspectorControls>

			<InspectorControls group="advanced">
				<ToggleControl
					label={ __(
						'Notify embedded widgets on switch',
						'kinetichub'
					) }
					help={ __(
						'Sends a window resize event after each switch, so sliders, maps or charts inside a panel can measure themselves. Leave off unless a panel widget looks wrong after switching.',
						'kinetichub'
					) }
					checked={ !! a.resizeNotify }
					onChange={ ( v ) => setAttributes( { resizeNotify: v } ) }
				/>
			</InspectorControls>

			<div { ...blockProps }>
				<style>{ activeCss }</style>
				<div className="kh-sw__layout">
					<div className="kh-sw__rail" ref={ railRef }>
						{ /* The tablist is display:contents, so the "+" button sits in the row without being a child of the tablist. */ }
						{ /* eslint-disable-next-line jsx-a11y/interactive-supports-focus */ }
						<div
							className="khsw-tablist"
							role="tablist"
							aria-label={
								a.ariaLabel || __( 'Switcher', 'kinetichub' )
							}
							onKeyDown={ onRailKey }
						>
							{ tabs }
						</div>
						<Button
							className="khsw-add"
							icon={ plus }
							label={
								canAdd
									? __( 'Add panel', 'kinetichub' )
									: countText
							}
							disabled={ ! canAdd }
							onClick={ addPanel }
							showTooltip
						/>
					</div>
					<div { ...stageRest }>
						{ frameChrome }
						{ stageChildren }
						{ counter }
					</div>
				</div>
			</div>
		</>
	);
}
