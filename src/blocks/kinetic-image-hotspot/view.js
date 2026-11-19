/**
 * Kinetic Image Hotspot - Frontend
 *
 * Enqueued by render.php only for a block with at least one hotspot. Every
 * marker is a real <button> and every callout is already in the HTML; this
 * script only opens and closes them.
 *
 * - Click (or Enter / Space, which are clicks on a button) toggles a callout.
 *   One callout per block is open at a time; opening another switches to it.
 * - Escape closes it and returns focus to its marker. So does the close
 *   button, and repeating the click on the open marker.
 * - Focus stays on the marker when a callout opens (it is not a dialog); the
 *   callout follows its marker in the source, so Tab moves straight into it.
 *   Closed callouts are `hidden`, so nothing in them can be tabbed to.
 * - Anchored layout (wide block): the callout floats beside its marker, and
 *   an outside pointer press, or focus moving to another marker or out of
 *   the block, closes it so it never covers what the visitor moved to. A
 *   press on another marker of the same block is the exception: its click
 *   switches straight to that marker, so the open state never blinks off
 *   in between (a one-shot pointerup listener ends that press).
 * - Compact layout (narrow block): the callout is a card under the image, in
 *   the flow. An outside press does not close it -- on a phone that press is
 *   usually the start of a scroll, and closing would jump the page under the
 *   finger.
 *
 * Idle cost is zero: four delegated listeners per block, one ResizeObserver
 * shared by every block, and two document listeners that exist only while a
 * callout is open. No animation frame loop; the stylesheet owns all motion.
 * init() is idempotent, so running it again only picks up new blocks.
 *
 * While a callout is open the same ResizeObserver also watches that one
 * callout, so a late size change (a web font arriving, a theme style)
 * places it -- and its connector -- again. Only a real change does; the
 * callout is dropped from the observer when it closes.
 *
 * Rich callouts (PRO) keep their pictures lazy: a hidden callout's image is
 * not fetched. Hovering or focusing a marker asks for that marker's picture
 * only, so it is usually there by the time the callout opens. The picture
 * sits in a frame of fixed shape, so its arrival never resizes the card.
 *
 * Smart Addons keep it that way. Active Focus is pure CSS on `has-open`.
 * Discovery Pulse is one class, added when a shared IntersectionObserver
 * first sees enough of the block and removed once the sequence has played;
 * the observer then forgets the block. It never starts for a visitor who
 * asks for reduced motion.
 *
 * Each block's instance can also open and close a hotspot by its stored ID
 * (openHotspot / closeHotspot), through the same open() and close() a click
 * uses. Nothing outside this file calls them.
 *
 * Deep links use them: an address ending in #hs-k3x9q2 or #anchor/hs-k3x9q2
 * (deep-link.js has the format and the rules) opens that hotspot when the
 * page loads with it, when the fragment changes (a link on the page, Back
 * and Forward), and when a link to the fragment already in the address is
 * followed again. Opening a marker never writes the address, so exploring
 * adds nothing to the history. What this costs: one hashchange and one
 * click listener per page, a few lookups when a fragment arrives, and four
 * passive input listeners only while a link is being followed.
 *
 * Mobile Card Rail (a block setting): under 540px the stylesheet shows
 * every hotspot as a card in a row under the image. While that row is
 * displayed -- the block is compact and the stylesheet shows it -- the
 * block is "railing": the open hotspot is shown by selecting its card, not
 * by opening its callout, and the callouts stay closed. It is the same open
 * state (`current`), the same open() and close(), so markers, cards,
 * Smart Addons and deep links can never disagree about which hotspot is
 * open:
 *
 * - A marker brings its card to rest in the row, then moves focus to it.
 *   Its card is far from it in the source, after every marker, so this is
 *   how a keyboard or screen reader user gets to the content. Repeating
 *   the click closes it, as elsewhere; the card stays in the row.
 * - Swiping or scrolling the row to another card opens that card's hotspot
 *   once the row comes to rest, and so do a click on a card, Previous /
 *   Next, the arrow keys, Home / End and focus moving into a card. Focus
 *   moves only for the keys, to the card they bring.
 * - Escape closes it and returns focus to the marker.
 * - The row comes to rest after our own scrolls too. The card a scroll is
 *   heading for is recorded before it starts, so its arrival changes
 *   nothing and opens nothing; only resting on a different card does.
 * - Crossing 540px with a hotspot open carries it across: its callout
 *   opens where its card was selected, and the other way round.
 *
 * Markers say which of the two they control: aria-expanded and the callout
 * while anchored or docked, aria-current and the card while railing. The
 * row costs one scroll-end listener per rail (a short timer where the
 * browser has no `scrollend`), and nothing while it is still.
 *
 * Linked Legend (a block setting): a list under the image with one button
 * per marker, in the same order. It is one more way to choose the same open
 * hotspot (`current`), so markers, cards, entries and deep links always
 * agree: the open hotspot's entry is marked (`is-active`, aria-current)
 * however it was opened, and unmarked however it was closed.
 *
 * - Choosing an entry opens its hotspot exactly as its marker does, takes
 *   the page to it when it is not on screen, and moves focus to where its
 *   content follows: the marker, or its card while railing -- as a deep
 *   link does. Choosing the open hotspot's entry shows it again; an index
 *   entry is a way to get somewhere, not a switch.
 * - Escape closes the open hotspot, as anywhere in the block; with focus on
 *   an entry, focus stays there, since nothing it is on goes away.
 * - Hovering or focusing an entry lifts its marker (`is-hinted`), so the
 *   list shows where each hotspot is before anything opens.
 * - Entries are buttons: they never touch the address or the history.
 *
 * The legend costs two pointer listeners on its list; while the page glides
 * to a marker whose callout opens on arrival, one scroll-end listener (a
 * short timer without `scrollend`) and a time limit, gone once it rests.
 *
 * Image stage (a block setting): the stylesheet draws a Cover or Contain
 * image and projects every marker onto it, so nothing here changes for a
 * visible marker -- placement measures the marker where it is drawn. A
 * marker the shape in use crops away is not displayed (isCropped()). Its
 * hotspot is still opened by its legend entry, its card or a link: the
 * callout docks under the image as on a narrow block (an outside press
 * leaves it open) and takes focus itself; when it closes, focus goes to the
 * hotspot's legend entry, if it has one. No script runs for the stage itself.
 *
 * Guided Tour (a block setting): a bar under the image with Start tour.
 * Its steps are the markers in order (the shown hotspots in list order); it
 * keeps only which step it is on and whether it runs, never a selection of
 * its own. A step is shown by opening its hotspot exactly as its legend
 * entry would (chooseEntry()) -- callout, docked callout or card, the page
 * taken to it when needed -- except that focus stays on the tour's controls:
 *
 * - Start tour opens step 1 and moves focus to Next. Previous and Next move
 *   one step; on the last step Finish takes the place of Next and End tour.
 *   Finish and End tour close the open hotspot, stop the tour and move focus
 *   back to Start tour (Restart tour after Finish).
 * - Opening any hotspot during the tour -- its marker, legend entry, card or
 *   a link -- moves the tour to that step, so the bar and `current` always
 *   agree. Closing it (close button, Escape, the marker again, a press
 *   elsewhere) leaves the tour where it was: Next carries on from there.
 * - Escape with focus in the bar closes the open hotspot first; with nothing
 *   open, it ends the tour. A press on the bar never closes anything.
 * - Nothing starts the tour but Start tour; a link never does.
 * - While railing, the rail's own bar steps aside (the stylesheet hides it
 *   during the tour), so one set of Previous / Next is shown.
 * - A live region says "Step 2 of 6: title" when the visitor moves to a
 *   step from the bar, and "Tour complete." after Finish; nothing else.
 *
 * Anchored callouts are placed to stay above the bar (placeCallout()'s
 * floor), so a callout never covers Next. The tour adds no listener: its
 * buttons are handled by the block's own click and key listeners.
 *
 * On an image too tall to be on screen together with the bar under it, the
 * bar floats while the tour runs (floatTour()): the stylesheet keeps it at
 * the foot of the screen, over the image, whenever its own place is below
 * the screen, and what a step shows is kept clear of it as of the screen's
 * edge (viewBounds()). No step scrolls the page to fetch the bar. A compact
 * block shows each step under the bar, with the bar, so its bar never
 * floats.
 *
 * With the Focus Camera (PRO, below) every step is framed as any opened
 * hotspot is: the step opens through open(), which aims the camera. The
 * tour adds no camera state, timeline or timer of its own.
 *
 * Focus Camera (PRO, a block setting): the photograph glides in to frame
 * the open hotspot and glides home when it closes. It keeps no selection of
 * its own: open() aims it at `current`, whatever opened it -- a marker, an
 * entry, a card, a link -- and close() sends it home, before focus returns,
 * so focus only ever goes to something that will be seen. camera.js works
 * out the framing; this writes it on the stage once per change and the
 * stylesheet moves the photo and the markers (style.scss FOCUS CAMERA):
 *
 * - The zoom is 1.75x (1.5x on a block under 540px), less where the image's
 *   largest file would look soft; a cropped photo too small to zoom only
 *   pans. The first zoom that needs a larger file asks for one, once, from
 *   the image's own srcset (sharpenImage()).
 * - The hotspot is brought to the middle of the part of the frame on
 *   screen, as far as the photo reaches: the camera never shows past its
 *   edge. A hotspot the resting crop hides is brought out with its marker,
 *   its callout beside it, not docked under the image.
 * - The open callout waits at its final place while the photo moves in.
 * - Markers the camera takes out of the frame are hidden from everyone
 *   (keyboard and assistive technology too) until it brings them back;
 *   focus on one that is about to go moves to the open hotspot. The legend,
 *   the rail, the tour and Escape stay the ways to the others.
 * - A hotspot chosen mid-move takes over at once, from where things are.
 * - Cuts instead of moving: reduced motion, a link the page arrives with, a
 *   block crossing 540px, a resize mid-move.
 * - A Guided Tour step is a hotspot opened like any other, so the camera
 *   frames it; Previous / Next glide on from wherever the photo is, and
 *   Finish, End tour or Escape send it home with the open hotspot. While a
 *   tour runs, whether the page has to move for a step is judged from where
 *   the camera will show its marker (cameraLanding()), not where it is on
 *   its way: a step the camera can frame on screen moves no page, so the
 *   bar stays where the visitor pressed it.
 * - Browsers without individual transforms or container queries keep the
 *   block as it is without the camera (cameraSupported()).
 *
 * It costs nothing at rest: no listener, observer or timer of its own (the
 * block's ResizeObserver tells it about sizes), one timer while it moves.
 *
 * Annotated Mode (PRO, a block setting): every marker the wide shape shows
 * has a label in a gutter beside the image, joined to it by a leader line.
 * The stylesheet opens the gutters on a block wide enough for them; this
 * places the labels down each gutter and draws the lines (annotate.js), at
 * the frame after the block's size changes (the block's ResizeObserver) and
 * once the fonts have loaded. When a side's labels do not fit beside the image,
 * it closes the gutters (is-ann-off) and the block shows its numbered
 * markers with its legend or rail, as on a narrow block. The labels are no
 * second control: they are hidden from assistive technology and are no Tab
 * stop, and a click on one is a click on its marker -- the same open(), the
 * same `current` -- with focus moved to the marker as a click there would.
 * The open hotspot's label and line are marked. It never runs with the
 * Focus Camera: render.php leaves the camera off in this mode.
 */
import { isLinkableId, isTopFragment, parseFragment } from './deep-link';
import { RAIL_SETTLE, nearestCard, scrollToCard } from './rail';
import {
    COMPACT_BELOW,
    placeCallout,
    applyPlacement,
    clearPlacement,
    readPosition,
    
} from './placement';


const ROOT_SELECTOR = '.kh-hs[data-kh-hs]';
const instances = new WeakMap();
// The open callout of each block, to the block's instance (see observeCallout).
const openCallouts = new WeakMap();
let resizeObserver = null;
let discoveryObserver = null;

/*
 * Discovery Pulse timing. style.scss staggers each marker by STEP, stops
 * adding delay after MAX_STEPS markers, and runs each for RUN; change both
 * together. The class comes off a little after the last marker finishes.
 */
const DISCOVERY_STEP = 140;
const DISCOVERY_MAX_STEPS = 11;
const DISCOVERY_RUN = { subtle: 800, standard: 1000 };

// An event target that is an element (text nodes and the document are not).
const asElement = (target) => (target && typeof target.closest === 'function' ? target : null);

const prefersReducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// How the visitor's own rail moves glide: not at all for those who ask for reduced motion.
const railMotion = () => (prefersReducedMotion() ? 'instant' : 'smooth');



// Whether the browser says when a scroll has come to rest; without it the rail waits RAIL_SETTLE.
const HAS_SCROLL_END = 'onscrollend' in window;

// Keys that move through the rail while focus is in it.
const RAIL_KEYS = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];

/*
 * Linked Legend: the room kept above and below a marker the page is taken
 * to (at most a quarter of the screen), in px, and the longest wait, in ms,
 * for the page to come to rest before its callout opens.
 */
const REVEAL_ROOM = 160;
const REVEAL_LIMIT = 1500;

/*
 * Deep links: following one.
 *
 * A navigation is one fragment being followed. A newer one cancels it, and
 * so does any fragment change. While it runs, a wheel, touch, press or key
 * marks it interrupted: from then on it never scrolls the page again.
 */
const INTERACTIONS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
const LISTEN_PASSIVE = { capture: true, passive: true };

// Space kept between a block that fits on screen and the screen's edges, in px.
const VIEW_MARGIN = 24;

let navigation = { token: 0, interrupted: false };
// The block whose hotspot the last followed link opened.
let linkedInstance = null;
let linksWatched = false;

// Registered before init() can be, so it is known inside a DOMContentLoaded listener too.
let domContentLoaded = false;

document.addEventListener('DOMContentLoaded', () => {
    domContentLoaded = true;
}, { once: true });

const onInteraction = () => {
    navigation.interrupted = true;
};

const endNavigation = () => {
    INTERACTIONS.forEach((type) => window.removeEventListener(type, onInteraction, LISTEN_PASSIVE));
};

// Cancel whatever navigation is under way.
const cancelNavigation = () => {
    endNavigation();
    navigation = { token: navigation.token + 1, interrupted: false };
};

/**
 * @param {boolean} stay    Start interrupted: never scroll, only open a marker already on screen.
 * @param {boolean} arrival The link the page was opened with: what it opens appears at once, without motion.
 * @return {number} The new navigation's token.
 */
const beginNavigation = (stay = false, arrival = false) => {
    cancelNavigation();
    navigation.interrupted = stay;
    navigation.arrival = arrival;
    INTERACTIONS.forEach((type) => window.addEventListener(type, onInteraction, LISTEN_PASSIVE));

    return navigation.token;
};

/*
 * Whether the browser is putting the page back where the visitor left it
 * (a reload, or Back / Forward to this page), which it does around the load
 * event, after this script has run.
 */
const isRestoringScroll = () => {
    if (!window.history || window.history.scrollRestoration !== 'auto' || !window.performance || typeof window.performance.getEntriesByType !== 'function') {
        return false;
    }

    const entry = window.performance.getEntriesByType('navigation')[0];

    return !!entry && (entry.type === 'reload' || entry.type === 'back_forward');
};

const isCurrentNavigation = (token) => token === navigation.token;

/*
 * Run a scroll without animation. A smooth scroll would still be moving
 * when the callout is placed against the viewport. An engine that does not
 * know `instant` gets the page's own smooth scrolling switched off for the
 * one call.
 */
const scrollInstantly = (scroll) => {
    try {
        scroll('instant');
    } catch (error) {
        const html = document.documentElement;
        const previous = html.style.scrollBehavior;

        html.style.scrollBehavior = 'auto';
        scroll('auto');
        html.style.scrollBehavior = previous;
    }
};

/*
 * The page's own smooth scroll still under way (another script's) is stopped
 * first: an element scrolled into the view it already has would leave that
 * scroll running (checked in Chrome and Firefox), and the callout would be
 * placed against a page that is still moving.
 */
const scrollToCenter = (element) => scrollInstantly((behavior) => {
    window.scrollTo({ left: window.scrollX, top: window.scrollY, behavior });
    element.scrollIntoView({ block: 'center', inline: 'nearest', behavior });
});

// Whether an element's centre is inside the visible viewport.
const inViewport = (element) => {
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    return x >= 0 && y >= 0 && x <= document.documentElement.clientWidth && y <= window.innerHeight;
};

/*
 * After the fonts that are loading and two frames: by then the layout a
 * scroll changed has been worked out, lazy images near the new position have
 * been asked for, and the ResizeObserver has reported each block's width (so
 * the compact layout is known). In a background tab frames wait until the
 * tab is shown, which is when the visitor can see the hotspot open.
 */
const settle = (callback) => {
    const frames = () => window.requestAnimationFrame(() => window.requestAnimationFrame(callback));

    if (document.fonts && document.fonts.status === 'loading') {
        document.fonts.ready.then(frames, frames);
    } else {
        frames();
    }
};

const cssString = (value) => (window.CSS && typeof window.CSS.escape === 'function' ? window.CSS.escape(value) : value.replace(/["\\]/g, '\\$&'));

/*
 * A fragment the browser scrolls to by itself -- an element's ID, an <a>'s
 * name, or "top" -- belongs to the browser, whatever else it could mean.
 * Both the fragment as given and decoded count, as they do for the browser.
 */
const isNativeTarget = ({ raw, text }) => isTopFragment(text) || [raw, text].some(
    (name) => !!document.getElementById(name)
        || Array.prototype.some.call(document.getElementsByName(name), (element) => element.localName === 'a')
);

/*
 * Discovery Pulse starts once a third of the block is on screen, or half the
 * screen height of it for an image taller than that.
 */
const observeDiscovery = (root) => {
    if (typeof window.IntersectionObserver !== 'function') {
        return false;
    }

    if (!discoveryObserver) {
        discoveryObserver = new window.IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                const instance = instances.get(entry.target);

                if (!instance || !entry.isIntersecting) {
                    return;
                }

                const screen = entry.rootBounds ? entry.rootBounds.height : window.innerHeight;

                if (entry.intersectionRatio >= 0.35 || entry.intersectionRect.height >= screen * 0.5) {
                    discoveryObserver.unobserve(entry.target);
                    instance.discover();
                }
            });
        }, { threshold: [0.1, 0.2, 0.35, 0.5] });
    }

    discoveryObserver.observe(root);

    return true;
};

const observeSize = (root) => {
    if (typeof window.ResizeObserver !== 'function') {
        return false;
    }

    if (!resizeObserver) {
        resizeObserver = new window.ResizeObserver((entries) => {
            entries.forEach((entry) => {
                const owner = openCallouts.get(entry.target);

                if (owner) {
                    owner.calloutResized(entry.target, entry.contentRect);

                    return;
                }

                const instance = instances.get(entry.target);

                if (!instance) {
                    return;
                }

                if (!entry.target.isConnected) {
                    instance.destroy();

                    return;
                }

                instance.setCompact(entry.contentRect.width < COMPACT_BELOW);
            });
        });
    }

    resizeObserver.observe(root);

    return true;
};

class ImageHotspots {
    constructor(root) {
        this.root = root;
        this.media = root.querySelector('.kh-hs-media');
        this.current = null;
        this.compact = false;
        this.discoveryTimer = 0;
        this.discoveryWatched = false;

        // The marker a followed link opened, while its callout stays open.
        this.linked = null;

        // The open callout's last observed size, as "width x height".
        this.calloutSize = '';

        

        this.onClick = this.onClick.bind(this);
        this.onKeydown = this.onKeydown.bind(this);
        this.onFocusIn = this.onFocusIn.bind(this);
        this.onFocusOut = this.onFocusOut.bind(this);
        this.onDocumentPointerDown = this.onDocumentPointerDown.bind(this);
        this.onDocumentPointerUp = this.onDocumentPointerUp.bind(this);
        this.onDocumentKeydown = this.onDocumentKeydown.bind(this);
        this.pressed = null;

        // Mobile Card Rail: set up only for a block that prints one (see initRail()).
        this.rail = null;
        this.railing = false;
        this.initRail();

        // Linked Legend: set up only for a block that prints one (see initLegend()).
        this.legend = null;
        // The page gliding to a marker an entry chose, until it rests (see awaitRest()).
        this.reveal = null;
        this.initLegend();

        // Guided Tour: set up only for a block that prints one (see initTour()).
        this.tour = null;
        this.initTour();

        

        root.addEventListener('click', this.onClick);
        root.addEventListener('keydown', this.onKeydown);
        root.addEventListener('focusin', this.onFocusIn);
        root.addEventListener('focusout', this.onFocusOut);

        // The observer reports the first size immediately; without one, read it once.
        if (!observeSize(root)) {
            this.setCompact(root.clientWidth < COMPACT_BELOW);
        }

        // Without an observer (or with reduced motion) the markers are simply shown as they are.
        if (root.classList.contains('kh-hs-discover') && !prefersReducedMotion()) {
            this.discoveryWatched = observeDiscovery(root);
        }
    }

    destroy() {
        this.close(false);
        this.root.removeEventListener('click', this.onClick);
        this.root.removeEventListener('keydown', this.onKeydown);
        this.root.removeEventListener('focusin', this.onFocusIn);
        this.root.removeEventListener('focusout', this.onFocusOut);

        

        if (this.rail) {
            const { track } = this.rail;

            window.clearTimeout(this.rail.timer);
            track.removeEventListener('scrollend', this.onRailSettle);
            track.removeEventListener('scroll', this.onRailScroll);
            track.removeEventListener('touchstart', this.onRailTouch);
            track.removeEventListener('touchend', this.onRailTouch);
            track.removeEventListener('touchcancel', this.onRailTouch);
        }

        this.cancelReveal();

        

        if (this.legend) {
            this.hint(null);
            this.legend.list.removeEventListener('pointerover', this.onLegendPointer);
            this.legend.list.removeEventListener('pointerout', this.onLegendPointer);
        }

        if (resizeObserver) {
            resizeObserver.unobserve(this.root);
        }

        if (this.discoveryWatched && discoveryObserver) {
            discoveryObserver.unobserve(this.root);
        }

        if (this.discoveryTimer) {
            window.clearTimeout(this.discoveryTimer);
            this.root.classList.remove('is-discovering');
        }

        if (linkedInstance === this) {
            linkedInstance = null;
        }

        instances.delete(this.root);
    }

    /**
     * Play Discovery Pulse once: every marker gets one short emphasis, one
     * after another. The stylesheet runs it; this only adds the class and
     * takes it off again when the last marker has finished.
     */
    discover() {
        this.discoveryWatched = false;

        const count = this.root.querySelectorAll('.kh-hs-marker').length;

        if (!count) {
            return;
        }

        const run = this.root.classList.contains('kh-hs-discover-standard') ? DISCOVERY_RUN.standard : DISCOVERY_RUN.subtle;

        this.root.classList.add('is-discovering');
        this.discoveryTimer = window.setTimeout(() => {
            this.discoveryTimer = 0;
            this.root.classList.remove('is-discovering');
        }, Math.min(count - 1, DISCOVERY_MAX_STEPS) * DISCOVERY_STEP + run + 60);
    }

    ownMarker(target) {
        const element = asElement(target);
        const marker = element ? element.closest('.kh-hs-marker') : null;

        return marker && this.root.contains(marker) ? marker : null;
    }

    calloutFor(marker) {
        // A railing marker controls its card; the callout it was printed with is remembered.
        if (this.rail) {
            const index = this.rail.markers.indexOf(marker);

            if (index >= 0) {
                return this.rail.callouts[index];
            }
        }

        const id = marker.getAttribute('aria-controls');
        const callout = id ? this.root.ownerDocument.getElementById(id) : null;

        return callout && this.root.contains(callout) ? callout : null;
    }

    setCompact(compact) {
        if (compact !== this.compact) {
            this.compact = compact;
            this.root.classList.toggle('is-compact', compact);
        }

        // The stylesheet decides whether the row is displayed; the observer reports after layout, so this reads it settled.
        if (this.rail) {
            this.setRailing(compact && this.rail.frame.getClientRects().length > 0);
        }

        

        this.place();
    }

    /**
     * Open a hotspot's callout (or, railing, select its card).
     *
     * @param {HTMLElement} marker The marker.
     * @param {boolean}     still  Show it without motion: the Focus Camera (PRO)
     *                             cuts to it (a link the page arrived with).
     */
    open(marker, still = false) {
        const callout = this.calloutFor(marker);

        if (!callout) {
            return;
        }

        // Whatever opens a hotspot now wins over one an entry is still waiting to open.
        this.cancelReveal();

        

        // Switching: the camera (PRO) stays where it is and moves on from there.
        if (this.current) {
            this.close(false, true);
        }

        this.current = { marker, callout };
        marker.classList.add('is-active');
        this.markEntry(marker, true);

        

        this.followTour(marker);

        // Railing, the hotspot is shown by its card; its callout stays closed.
        if (this.railing) {
            marker.setAttribute('aria-current', 'true');
            this.markCard(this.cardFor(marker), true);
        } else {
            marker.setAttribute('aria-expanded', 'true');
        }

        

        this.root.classList.add('has-open');

        

        /*
         * Shown only now, and centred over the frame until place() has
         * measured it. Centred on its marker, as the stylesheet draws it
         * until placed, a callout near the frame's edge would widen the page
         * for that moment, and with it a phone's viewport, which placement
         * measures too.
         */
        if (!this.railing) {
            callout.style.setProperty('--kh-hs-fx', '50%');
            callout.hidden = false;
        }

        this.place();

        

        // Watch this callout's size while it is open; the first report is its size now.
        if (resizeObserver && !this.railing) {
            this.calloutSize = '';
            openCallouts.set(callout, this);
            resizeObserver.observe(callout);
        }

        this.root.ownerDocument.addEventListener('pointerdown', this.onDocumentPointerDown, true);
        this.root.ownerDocument.addEventListener('keydown', this.onDocumentKeydown);
    }

    /**
     * Close the open callout.
     *
     * @param {boolean} returnFocus Move focus to the marker. Also done
     *                              whenever focus was inside the callout,
     *                              which is about to be hidden.
     * @param {boolean} switching   Another hotspot opens next (open()): the
     *                              Focus Camera (PRO) is not sent home first.
     */
    close(returnFocus, switching = false) {
        if (!this.current) {
            return;
        }

        const { marker, callout } = this.current;
        const doc = this.root.ownerDocument;
        const focusWasInside = callout.contains(doc.activeElement);

        this.cancelReveal();
        this.current = null;
        this.linked = null;

        if (resizeObserver) {
            resizeObserver.unobserve(callout);
            openCallouts.delete(callout);
        }

        marker.classList.remove('is-active');
        this.markEntry(marker, false);

        

        // Railing, its card only stops being the selected one: the row keeps every card.
        if (this.railing) {
            marker.removeAttribute('aria-current');
            this.markCard(this.cardFor(marker), false);
        } else {
            marker.setAttribute('aria-expanded', 'false');
        }

        callout.hidden = true;
        clearPlacement(callout);
        this.root.classList.remove('has-open');

        

        doc.removeEventListener('pointerdown', this.onDocumentPointerDown, true);
        doc.removeEventListener('keydown', this.onDocumentKeydown);

        

        /*
         * Next to its callout a marker is always in view. A card can be a
         * screen away from its marker, so there a marker that is not on
         * screen is scrolled to as it takes focus. A marker cropped away
         * cannot take focus: its Linked Legend entry does, when there is one
         * and it is shown (a legend may be hidden on narrow blocks).
         */
        if (returnFocus || focusWasInside) {
            const entry = this.entryFor(marker);

            if (!this.isCropped(marker)) {
                marker.focus({ preventScroll: !this.railing || inViewport(marker) });
            } else if (entry && entry.getClientRects().length) {
                entry.focus({ preventScroll: inViewport(entry) });
            }
        }
    }

    /**
     * The open callout's size, as the shared ResizeObserver reports it. The
     * first report after opening only records it (placement just ran);
     * a later different size places the callout again.
     *
     * @param {HTMLElement}     callout Observed callout.
     * @param {DOMRectReadOnly} rect    Its content box.
     */
    calloutResized(callout, rect) {
        if (!this.current || this.current.callout !== callout) {
            return;
        }

        const size = `${Math.round(rect.width)}x${Math.round(rect.height)}`;
        const previous = this.calloutSize;

        this.calloutSize = size;

        if (previous !== '' && size !== previous) {
            this.place();
        }
    }

    place() {
        if (!this.current) {
            return;
        }

        const { marker, callout } = this.current;
        let result = null;

        if (!this.compact && this.media) {
            const { x, y } = readPosition(marker);
            const args = { media: this.media, marker, callout, x, y };

            

            // A Guided Tour bar on screen is kept clear, like the viewport's edge.
            const floor = this.tour ? this.tour.root.getBoundingClientRect().top : 0;

            if (floor > 0) {
                args.floor = floor;
            }

            

            result = placeCallout(args);
        }

        // Measured: back at its marker's point (see open()).
        callout.style.removeProperty('--kh-hs-fx');

        // Docked (compact), or a marker that is not displayed: nothing to place from.
        if (!result) {
            clearPlacement(callout);

            

            return;
        }

        applyPlacement(callout, result);

        
    }

    /*
     * Mobile Card Rail. One card per marker, printed in the same order, so
     * a card and its marker share a position. The rail never keeps a
     * selection of its own: the selected card is always the open hotspot's
     * (`current`), and `index` is only which card the row rests on.
     */

    initRail() {
        const frame = this.root.querySelector('.kh-hs-rail-frame');
        const track = frame ? frame.querySelector('.kh-hs-rail-track') : null;

        if (!track) {
            return;
        }

        const markers = Array.from(this.root.querySelectorAll('.kh-hs-stage > .kh-hs-marker'));
        const cards = Array.from(track.querySelectorAll('.kh-hs-card'));

        if (!cards.length || cards.length !== markers.length) {
            return;
        }

        const bar = frame.querySelector('.kh-hs-rail-bar');

        this.rail = {
            frame,
            track,
            markers,
            cards,
            callouts: markers.map((marker) => this.calloutFor(marker)),
            bar,
            now: bar ? bar.querySelector('.kh-hs-rail-now') : null,
            prev: bar ? bar.querySelector('.kh-hs-rail-prev') : null,
            next: bar ? bar.querySelector('.kh-hs-rail-next') : null,
            // The card the row rests on, or is on its way to.
            index: 0,
            timer: 0,
            touching: false,
        };

        this.onRailScroll = this.onRailScroll.bind(this);
        this.onRailSettle = this.onRailSettle.bind(this);
        this.onRailTouch = this.onRailTouch.bind(this);

        if (HAS_SCROLL_END) {
            track.addEventListener('scrollend', this.onRailSettle);
        } else {
            // Without `scrollend`: rest is a short pause in scrolling with no finger on the row.
            track.addEventListener('scroll', this.onRailScroll, { passive: true });
            track.addEventListener('touchstart', this.onRailTouch, { passive: true });
            track.addEventListener('touchend', this.onRailTouch, { passive: true });
            track.addEventListener('touchcancel', this.onRailTouch, { passive: true });
        }
    }

    cardFor(marker) {
        const index = this.rail ? this.rail.markers.indexOf(marker) : -1;

        return index >= 0 ? this.rail.cards[index] : null;
    }

    markerForCard(card) {
        const index = this.rail ? this.rail.cards.indexOf(card) : -1;

        return index >= 0 ? this.rail.markers[index] : null;
    }

    markCard(card, selected) {
        if (!card) {
            return;
        }

        card.classList.toggle('is-current', selected);

        if (selected) {
            card.setAttribute('aria-current', 'true');
        } else {
            card.removeAttribute('aria-current');
        }
    }

    /**
     * What a marker controls and says about its state, for the layout in
     * use: its callout and aria-expanded, or its card and aria-current.
     *
     * @param {HTMLElement} marker A marker of this block.
     */
    describeMarker(marker) {
        const open = !!this.current && this.current.marker === marker;

        if (this.railing) {
            marker.removeAttribute('aria-expanded');
            marker.setAttribute('aria-controls', this.cardFor(marker).id);

            if (open) {
                marker.setAttribute('aria-current', 'true');
            } else {
                marker.removeAttribute('aria-current');
            }

            return;
        }

        marker.setAttribute('aria-expanded', open ? 'true' : 'false');
        marker.setAttribute('aria-controls', this.calloutFor(marker).id);
        marker.removeAttribute('aria-current');
    }

    /**
     * Start or stop railing, when the row starts or stops being displayed
     * (the block crossed 540px: a resize, a rotation, a column change). An
     * open hotspot stays open and moves to the other representation; focus
     * that was in the one going away follows it.
     *
     * @param {boolean} railing Whether the row is displayed now.
     */
    setRailing(railing) {
        if (railing === this.railing) {
            return;
        }

        const active = this.root.ownerDocument.activeElement;

        this.railing = railing;
        this.rail.markers.forEach((marker) => this.describeMarker(marker));

        if (!this.current) {
            if (railing) {
                this.syncRail();
            }

            return;
        }

        const { marker, callout } = this.current;
        const card = this.cardFor(marker);

        if (railing) {
            const focusWasInside = callout.contains(active);

            if (resizeObserver) {
                resizeObserver.unobserve(callout);
                openCallouts.delete(callout);
            }

            callout.hidden = true;
            clearPlacement(callout);
            this.markCard(card, true);
            this.revealCard(card, 'instant');

            if (focusWasInside) {
                card.focus({ preventScroll: true });
            }

            return;
        }

        const focusWasInside = this.rail.frame.contains(active);

        this.markCard(card, false);
        callout.hidden = false;

        if (resizeObserver) {
            this.calloutSize = '';
            openCallouts.set(callout, this);
            resizeObserver.observe(callout);
        }

        // The marker, or the docked callout of a marker the wide shape crops away.
        if (focusWasInside) {
            this.contentFocus(marker).focus({ preventScroll: true });
        }
    }

    // Which card the row rests on, after the browser put it somewhere (a restored page, a resize).
    syncRail() {
        this.rail.index = Math.max(0, nearestCard(this.rail.track, this.rail.cards));
        this.updateRailBar();
    }

    // The counter, the position line and the ends of Previous / Next, for the card the row rests on.
    updateRailBar() {
        const { bar, now, prev, next, index, cards } = this.rail;

        if (!bar) {
            return;
        }

        if (now) {
            now.textContent = String(index + 1).padStart(2, '0');
        }

        bar.style.setProperty('--kh-hs-rail-i', String(index));

        if (prev) {
            prev.setAttribute('aria-disabled', index === 0 ? 'true' : 'false');
        }

        if (next) {
            next.setAttribute('aria-disabled', index === cards.length - 1 ? 'true' : 'false');
        }
    }

    /**
     * Bring a card to rest in the row. The card is recorded as the row's
     * before it moves, so when the row comes to rest there, nothing more
     * happens (onRailSettle()).
     *
     * @param {HTMLElement} card     One of the rail's cards.
     * @param {string}      behavior 'smooth' or 'instant'.
     */
    revealCard(card, behavior) {
        const index = this.rail.cards.indexOf(card);

        if (index < 0) {
            return;
        }

        this.rail.index = index;
        this.updateRailBar();
        scrollToCard(this.rail.track, card, behavior);
    }

    /**
     * After a marker was chosen: when its card is below the screen, scroll
     * the page just enough to show the card's top -- all of a short card --
     * but never so far that the marker leaves the top.
     *
     * @param {HTMLElement} marker   The chosen marker.
     * @param {HTMLElement} card     Its card.
     * @param {string}      behavior 'smooth' or 'instant'.
     */
    revealRail(marker, card, behavior) {
        const rect = card.getBoundingClientRect();
        const want = Math.min(rect.height, Math.max(160, window.innerHeight * 0.4));
        const shortfall = rect.top + want + VIEW_MARGIN - window.innerHeight;
        const by = Math.min(shortfall, marker.getBoundingClientRect().top - VIEW_MARGIN);

        if (by < 1) {
            return;
        }

        if (behavior === 'smooth') {
            window.scrollBy({ top: by, behavior });
        } else {
            scrollInstantly((instant) => window.scrollBy({ top: by, behavior: instant }));
        }
    }

    /**
     * Select a card: open its hotspot (unless it is already the open one)
     * and bring it to rest in the row.
     *
     * @param {HTMLElement} card     One of the rail's cards.
     * @param {string}      behavior 'smooth' or 'instant'.
     */
    selectCard(card, behavior) {
        const marker = this.markerForCard(card);

        if (!marker) {
            return;
        }

        if (!this.current || this.current.marker !== marker) {
            this.open(marker);
        }

        this.revealCard(card, behavior);
    }

    /**
     * A marker chosen while railing: its card is selected and brought into
     * view, and focus moves to it (see the file header).
     *
     * @param {HTMLElement} marker The chosen marker.
     */
    chooseMarker(marker) {
        const card = this.cardFor(marker);
        const behavior = railMotion();

        this.open(marker);
        this.revealCard(card, behavior);
        this.revealRail(marker, card, behavior);
        card.focus({ preventScroll: true });
    }

    /**
     * Previous / Next: the card before or after the one the row rests on.
     *
     * @param {number} step -1 or 1.
     */
    stepRail(step) {
        const { cards, index } = this.rail;
        const target = Math.min(cards.length - 1, Math.max(0, index + step));

        if (target !== index) {
            this.selectCard(cards[target], railMotion());
        }
    }

    onRailClick(target) {
        const { prev, next } = this.rail;

        if (prev && prev.contains(target)) {
            this.stepRail(-1);

            return;
        }

        if (next && next.contains(target)) {
            this.stepRail(1);

            return;
        }

        const card = target.closest('.kh-hs-card');

        // A link or button in a card does its own job.
        if (card && !target.closest('a[href], button')) {
            this.selectCard(card, railMotion());
        }
    }

    /**
     * Arrow keys (in the reading direction), Home and End, with focus
     * anywhere in the row: select that card and move focus to it. At either
     * end the key does nothing, and focus never leaves the row this way, so
     * Tab still leaves it as usual.
     *
     * @param {KeyboardEvent} event The key.
     */
    onRailKey(event) {
        const { cards, index, track } = this.rail;
        const rtl = window.getComputedStyle(track).direction === 'rtl';
        let target = index;

        if (event.key === 'Home') {
            target = 0;
        } else if (event.key === 'End') {
            target = cards.length - 1;
        } else {
            target += (event.key === 'ArrowRight') !== rtl ? 1 : -1;
        }

        target = Math.min(cards.length - 1, Math.max(0, target));
        event.preventDefault();

        if (target === index) {
            return;
        }

        this.selectCard(cards[target], railMotion());
        cards[target].focus({ preventScroll: true });
    }

    // Without `scrollend`: every scroll restarts the wait for rest.
    onRailScroll() {
        window.clearTimeout(this.rail.timer);
        this.rail.timer = window.setTimeout(this.onRailSettle, RAIL_SETTLE);
    }

    onRailTouch(event) {
        this.rail.touching = event.type === 'touchstart';

        if (!this.rail.touching) {
            this.onRailScroll();
        }
    }

    /**
     * The row has come to rest. Resting on the card it was already on, or
     * on the one our own scroll was heading for, changes nothing; resting on
     * another card -- the visitor swiped or scrolled it there -- opens that
     * card's hotspot. Focus stays where it is.
     */
    onRailSettle() {
        const rail = this.rail;

        rail.timer = 0;

        if (!this.railing || rail.touching) {
            return;
        }

        const index = nearestCard(rail.track, rail.cards);

        if (index < 0 || index === rail.index) {
            return;
        }

        rail.index = index;
        this.updateRailBar();

        if (!this.current || this.current.marker !== rail.markers[index]) {
            this.open(rail.markers[index]);
        }
    }

    /*
     * Linked Legend. One entry per marker, printed in the same order, so an
     * entry and its marker share a position. Like the rail, the legend keeps
     * no selection of its own: the marked entry is always the open
     * hotspot's (`current`).
     */

    initLegend() {
        const list = this.root.querySelector('.kh-hs-stage > .kh-hs-legend');
        const entries = list ? Array.from(list.querySelectorAll('.kh-hs-legend-btn')) : [];
        const markers = Array.from(this.root.querySelectorAll('.kh-hs-stage > .kh-hs-marker'));

        if (!entries.length || entries.length !== markers.length) {
            return;
        }

        // `hinted`: the marker an entry under the pointer or with focus lifts.
        this.legend = { list, entries, markers, hinted: null };
        this.onLegendPointer = this.onLegendPointer.bind(this);
        list.addEventListener('pointerover', this.onLegendPointer);
        list.addEventListener('pointerout', this.onLegendPointer);
    }

    // The entry of a marker, or null.
    entryFor(marker) {
        const index = this.legend ? this.legend.markers.indexOf(marker) : -1;

        return index >= 0 ? this.legend.entries[index] : null;
    }

    // The marker of the entry an event target is in, or null outside the entries.
    markerForEntry(target) {
        const element = this.legend ? asElement(target) : null;
        const entry = element ? element.closest('.kh-hs-legend-btn') : null;
        const index = entry ? this.legend.entries.indexOf(entry) : -1;

        return index >= 0 ? this.legend.markers[index] : null;
    }

    markEntry(marker, active) {
        const entry = this.entryFor(marker);

        if (!entry) {
            return;
        }

        entry.classList.toggle('is-active', active);

        if (active) {
            entry.setAttribute('aria-current', 'true');
        } else {
            entry.removeAttribute('aria-current');
        }
    }

    /**
     * Lift a marker while its entry is under the pointer or has focus, or
     * none (null). The stylesheet draws it as a hovered marker; an open one
     * keeps its active treatment.
     *
     * @param {HTMLElement|null} marker The entry's marker.
     */
    hint(marker) {
        const legend = this.legend;

        if (!legend || legend.hinted === marker) {
            return;
        }

        if (legend.hinted) {
            legend.hinted.classList.remove('is-hinted');
        }

        legend.hinted = marker;

        if (marker) {
            marker.classList.add('is-hinted');
        }
    }

    // A finger has no hover: a tap only chooses.
    onLegendPointer(event) {
        if (event.pointerType === 'touch') {
            return;
        }

        if (event.type === 'pointerover') {
            const marker = this.markerForEntry(event.target);

            this.hint(marker);

            

            return;
        }

        if (!this.legend.list.contains(asElement(event.relatedTarget))) {
            this.hint(null);
        }
    }

    /**
     * An entry was chosen (click, tap, Enter or Space): open its hotspot,
     * as its marker would, take the page to it when it is not on screen,
     * and move focus to where its content follows -- the marker, its
     * callout being next in the source, or while railing its card. The
     * entry of the hotspot already open shows it again; it never closes it.
     *
     * Docked or railing, the callout or card is in the flow under the image,
     * above the legend: it opens at once, and the page glides just enough to
     * show it, with its marker when both fit on screen.
     *
     * Anchored, the callout is placed once, against the viewport (see
     * openHotspot()). A marker that is on screen opens at once. One that is
     * not is brought on screen first -- the whole block when it fits, else
     * the marker with room around it for its callout -- and opens when the
     * page comes to rest, if it is on screen then: the visitor may have
     * scrolled elsewhere meanwhile, and nothing opens off screen.
     *
     * A marker the image stage crops away opens as on a narrow block: its
     * callout docks under the image and takes focus (or, railing, its card).
     * With the Focus Camera (PRO) it opens as any other instead, once the
     * image is on screen: the camera brings its marker out of the crop.
     *
     * Reduced motion makes every move instant. Any other marker that is not
     * displayed is never opened from its entry (see linkTarget()).
     *
     * A Guided Tour step is shown the same way (showStep()), with focus left
     * on the tour's controls and those controls kept on screen too whenever
     * they fit with what is shown. With the Focus Camera, the page moves
     * for anything chosen during a tour only when the camera cannot frame
     * its marker on screen from where the page is (cameraLanding()).
     *
     * @param {HTMLElement}      marker    The entry's marker.
     * @param {boolean}          moveFocus Move focus to where the content follows (see above).
     * @param {HTMLElement|null} keep      Also keep this on screen when it fits (the tour bar).
     */
    chooseEntry(marker, moveFocus = true, keep = null) {
        this.cancelReveal();

        if (!this.linkTarget(marker)) {
            return;
        }

        let docked = this.railing || this.compact || this.isCropped(marker);

        

        if (docked) {
            this.chooseDocked(marker, moveFocus, keep);
        } else {
            this.chooseAnchored(marker, moveFocus, keep);
        }
    }

    /**
     * chooseEntry(), docked or railing.
     *
     * @param {HTMLElement}      marker    The entry's marker.
     * @param {boolean}          moveFocus See chooseEntry().
     * @param {HTMLElement|null} keep      See chooseEntry().
     */
    chooseDocked(marker, moveFocus = true, keep = null) {
        if (!this.current || this.current.marker !== marker) {
            this.open(marker);
        }

        if (!this.current || this.current.marker !== marker) {
            return;
        }

        const behavior = railMotion();
        const shown = this.railing ? this.cardFor(marker) : this.current.callout;

        if (this.railing) {
            this.revealCard(shown, behavior);
        }

        this.showWithMarker(marker, shown, behavior, keep);

        if (moveFocus) {
            this.contentFocus(marker).focus({ preventScroll: true });
        }
    }

    /**
     * chooseEntry(), anchored.
     *
     * @param {HTMLElement}      marker    The entry's marker.
     * @param {boolean}          moveFocus See chooseEntry().
     * @param {HTMLElement|null} keep      See chooseEntry().
     */
    chooseAnchored(marker, moveFocus = true, keep = null) {
        const land = () => {
            if (this.current && this.current.marker === marker) {
                // Already open: its placement was worked out for where the page was then.
                this.place();
            } else {
                this.open(marker);
            }

            if (moveFocus && this.current && this.current.marker === marker) {
                marker.focus({ preventScroll: true });
            }
        };

        const bounds = this.viewBounds();
        // A marker the Focus Camera (PRO) is to bring out of the crop: the image it will appear in.
        let rect = (this.isCropped(marker) ? this.media : marker).getBoundingClientRect();

        

        if (rect.top >= bounds.top && rect.bottom <= bounds.bottom) {
            land();

            return;
        }

        const behavior = railMotion();
        const block = this.root.getBoundingClientRect();
        const height = bounds.bottom - bounds.top;
        const room = Math.min(REVEAL_ROOM, height / 4);
        let top = rect.top - room;
        let bottom = rect.bottom + room;

        if (block.height <= height) {
            top = block.top;
            bottom = block.bottom;
        } else if (keep) {
            // The marker and the tour bar under the image together, when they fit.
            const kept = keep.getBoundingClientRect();

            if (Math.max(bottom, kept.bottom) - Math.min(top, kept.top) <= height) {
                top = Math.min(top, kept.top);
                bottom = Math.max(bottom, kept.bottom);
            }
        }

        const to = this.showStretch(top, bottom, behavior);

        if (to === null || behavior !== 'smooth') {
            land();

            return;
        }

        this.awaitRest(to, () => {
            const shown = this.root.isConnected ? this.linkTarget(marker) : null;

            

            if (shown && inViewport(shown)) {
                land();
            }
        });
    }

    /**
     * Where on screen something counts as shown, in client px: the viewport
     * less the page's own scroll padding (WordPress's toolbar, a theme's
     * sticky header) and VIEW_MARGIN at the top and the bottom. While a
     * Guided Tour bar floats (floatTour()), the bottom is above it.
     *
     * @return {{top: number, bottom: number}} Bounds.
     */
    viewBounds() {
        const style = window.getComputedStyle(document.documentElement);
        const padding = (value) => {
            const number = parseFloat(value) || 0;

            return /%$/.test(String(value).trim()) ? (number * window.innerHeight) / 100 : number;
        };
        let bottom = window.innerHeight - padding(style.scrollPaddingBottom) - VIEW_MARGIN;

        if (this.tour && this.tour.floating) {
            bottom = Math.min(bottom, window.innerHeight - this.tour.dock - VIEW_MARGIN);
        }

        return {
            top: padding(style.scrollPaddingTop) + VIEW_MARGIN,
            bottom,
        };
    }

    /**
     * Scroll the page by the least amount that brings this stretch of it
     * inside viewBounds(). A stretch taller than that is shown from its top,
     * unless its top is already in the upper half of the screen.
     *
     * @param {number} top      Client y of the stretch's top.
     * @param {number} bottom   Client y of its bottom.
     * @param {string} behavior 'smooth' or 'instant'.
     * @return {number|null} The page's new scroll position, or null when it stays where it is.
     */
    showStretch(top, bottom, behavior) {
        const bounds = this.viewBounds();
        let by = 0;

        if (bottom - top > bounds.bottom - bounds.top) {
            if (top < bounds.top || top > (bounds.top + bounds.bottom) / 2) {
                by = top - bounds.top;
            }
        } else if (top < bounds.top) {
            by = top - bounds.top;
        } else if (bottom > bounds.bottom) {
            by = bottom - bounds.bottom;
        }

        const page = document.scrollingElement || document.documentElement;
        const from = page.scrollTop;
        const to = Math.round(Math.max(0, Math.min(page.scrollHeight - page.clientHeight, from + by)));

        if (Math.abs(to - from) < 1) {
            return null;
        }

        // To a position, not by an amount: a scroll still gliding is retargeted, not added to.
        if (behavior === 'smooth') {
            window.scrollTo({ left: window.scrollX, top: to, behavior });
        } else {
            scrollInstantly((instant) => window.scrollTo({ left: window.scrollX, top: to, behavior: instant }));
        }

        return to;
    }

    /**
     * Docked or railing: show the open callout or card, from its marker
     * down when both fit on screen (from the image's top for a marker the
     * image stage crops away), otherwise the callout or card alone.
     *
     * With `keep` (the Guided Tour bar, which sits between the image and
     * the callout or card), the bar and the callout or card are shown
     * together when the marker does not fit with them.
     *
     * @param {HTMLElement}      marker   The open marker.
     * @param {HTMLElement}      shown    Its docked callout, or its card.
     * @param {string}           behavior 'smooth' or 'instant'.
     * @param {HTMLElement|null} keep     See chooseEntry().
     */
    showWithMarker(marker, shown, behavior, keep = null) {
        const bounds = this.viewBounds();
        let top = (this.isCropped(marker) ? this.media : marker).getBoundingClientRect().top;

        

        const box = shown.getBoundingClientRect();
        const kept = keep ? Math.min(box.top, keep.getBoundingClientRect().top) : box.top;

        if (box.bottom - top <= bounds.bottom - bounds.top) {
            this.showStretch(top, box.bottom, behavior);
        } else if (box.bottom - kept <= bounds.bottom - bounds.top) {
            this.showStretch(kept, box.bottom, behavior);
        } else {
            this.showStretch(box.top, box.bottom, behavior);
        }
    }

    /**
     * Run `done` once the page has come to rest where showStretch() sent
     * it: at a `scrollend` there, or where the browser has none, when
     * RAIL_SETTLE ms pass there without a scroll. Rest anywhere else is
     * not it -- a `scrollend` still due from a scroll before this one, or
     * the visitor taking the page elsewhere -- and then REVEAL_LIMIT ms
     * end the wait anyway. Opening, closing or choosing another entry first
     * cancels it (cancelReveal()).
     *
     * @param {number}   to   The scroll position the page is gliding to.
     * @param {Function} done What to do at rest.
     */
    awaitRest(to, done) {
        const type = HAS_SCROLL_END ? 'scrollend' : 'scroll';
        const page = document.scrollingElement || document.documentElement;
        const reveal = { timer: 0, limit: 0 };
        const arrived = () => Math.abs(page.scrollTop - to) < 1.5;

        const finish = () => {
            this.cancelReveal();
            done();
        };

        const onScroll = HAS_SCROLL_END
            ? () => {
                if (arrived()) {
                    finish();
                }
            }
            : () => {
                window.clearTimeout(reveal.timer);
                reveal.timer = window.setTimeout(() => {
                    if (arrived()) {
                        finish();
                    }
                }, RAIL_SETTLE);
            };

        reveal.stop = () => {
            window.removeEventListener(type, onScroll);
            window.clearTimeout(reveal.timer);
            window.clearTimeout(reveal.limit);
        };

        window.addEventListener(type, onScroll, { passive: true });
        reveal.limit = window.setTimeout(finish, REVEAL_LIMIT);
        this.reveal = reveal;
    }

    cancelReveal() {
        if (this.reveal) {
            this.reveal.stop();
            this.reveal = null;
        }
    }

    /*
     * Guided Tour. One step per marker, in the same order. The tour keeps
     * where it is (`index`) and whether it runs (`active`); which hotspot is
     * open is always `current`, so the tour and everything else agree.
     */

    initTour() {
        const root = this.root.querySelector('.kh-hs-stage > .kh-hs-tour');
        const steps = Array.from(this.root.querySelectorAll('.kh-hs-stage > .kh-hs-marker'));

        if (!root || !steps.length) {
            return;
        }

        const part = (name) => root.querySelector(`.kh-hs-tour-${name}`);
        const tour = {
            root,
            steps,
            start: part('start'),
            label: part('label'),
            nav: part('nav'),
            status: part('status'),
            end: part('end'),
            prev: part('prev'),
            next: part('next'),
            finish: part('finish'),
            live: part('live'),
            index: 0,
            active: false,
            // Floating at the foot of the screen (floatTour()), how far up from its bottom it reaches then, px,
            // and the page's bottom scroll padding it floats above.
            floating: false,
            dock: 0,
            below: 0,
        };

        if (!Object.keys(tour).some((key) => tour[key] === null)) {
            this.tour = tour;
        }
    }

    /**
     * One of the texts render.php printed on the bar, filled in for the
     * step the tour is on: %1$d is the step, %2$d the number of steps, %3$s
     * the step's title.
     *
     * @param {string} name  'step', 'step-title', 'done' or 'again'.
     * @param {string} title The step's title, for 'step-title'.
     * @return {string} The text.
     */
    tourText(name, title = '') {
        const values = [this.tour.index + 1, this.tour.steps.length, title];

        return (this.tour.root.getAttribute(`data-kh-hs-${name}`) || '')
            .replace(/%([1-3])\$[ds]/g, (match, position) => String(values[position - 1]));
    }

    /**
     * A step's title, as its callout is named by it, or '' for a hotspot
     * shown by its description alone.
     *
     * @param {HTMLElement} marker The step's marker.
     * @return {string} Plain text.
     */
    stepTitle(marker) {
        const callout = this.calloutFor(marker);
        const id = callout ? callout.getAttribute('aria-labelledby') : '';
        const title = id ? this.root.ownerDocument.getElementById(id) : null;

        return title ? title.textContent.replace(/\s+/g, ' ').trim() : '';
    }

    /**
     * Draw the bar for the step the tour is on: "Step 2 of 6", the progress
     * line, Previous's first-step state, and on the last step Finish in
     * place of Next and End tour. Focus on a control that goes away moves to
     * the one taking its place.
     */
    updateTour() {
        const tour = this.tour;
        const last = tour.index === tour.steps.length - 1;
        const active = this.root.ownerDocument.activeElement;

        tour.status.textContent = this.tourText('step');
        tour.root.style.setProperty('--kh-hs-tour-i', String(tour.index + 1));
        tour.prev.setAttribute('aria-disabled', tour.index === 0 ? 'true' : 'false');
        tour.next.hidden = last;
        tour.end.hidden = last;
        tour.finish.hidden = !last;

        if (last && (active === tour.next || active === tour.end)) {
            tour.finish.focus({ preventScroll: true });
        } else if (!last && active === tour.finish) {
            tour.next.focus({ preventScroll: true });
        }
    }

    /**
     * A hotspot opened while the tour runs -- from the bar, or its marker,
     * legend entry, card or a link -- is where the tour is now.
     *
     * @param {HTMLElement} marker The opened marker.
     */
    followTour(marker) {
        const tour = this.tour;
        const index = tour && tour.active ? tour.steps.indexOf(marker) : -1;

        if (index >= 0 && index !== tour.index) {
            tour.index = index;
            this.updateTour();
        }
    }

    // Start tour: step 1, with focus on Next (Finish for a one-step tour).
    startTour() {
        const tour = this.tour;

        tour.active = true;
        tour.index = 0;
        this.root.classList.add('is-touring');
        tour.start.hidden = true;
        tour.nav.hidden = false;
        this.updateTour();
        (tour.next.hidden ? tour.finish : tour.next).focus({ preventScroll: true });
        this.showStep();
    }

    /**
     * Previous / Next: the step before or after the one the tour is on.
     * Nothing happens past either end.
     *
     * @param {number} step -1 or 1.
     */
    stepTour(step) {
        const tour = this.tour;
        const index = Math.min(tour.steps.length - 1, Math.max(0, tour.index + step));

        if (index !== tour.index) {
            tour.index = index;
            this.updateTour();
            this.showStep();
        }
    }

    /*
     * Show the step the tour is on: say it, and open its hotspot as its
     * legend entry would, with focus left on the bar and the bar kept on
     * screen with it when they fit.
     */
    showStep() {
        const tour = this.tour;
        const marker = tour.steps[tour.index];
        const title = this.stepTitle(marker);

        tour.live.textContent = this.tourText(title ? 'step-title' : 'step', title);
        this.floatTour();
        this.chooseEntry(marker, false, tour.root);
    }

    /**
     * Float the bar when the image and the bar under it can never be on
     * screen together (is-tour-floating): from then until the tour ends the
     * stylesheet keeps the bar at the foot of the screen, over the image,
     * whenever its own place is below the screen, so a step that takes the
     * page up the image leaves Previous / Next at hand. Worked out at every
     * step, as the screen or the block may have changed size; once floating,
     * the bar keeps that look until the tour ends. It floats above the page's
     * bottom scroll padding and, where it would sit on it, the KineticHub
     * Scroll to Top button. A compact block shows each step under the bar,
     * and the bar with it, so it never floats.
     */
    floatTour() {
        const tour = this.tour;

        if (this.compact || !this.media) {
            this.sinkTour();

            return;
        }

        if (!tour.floating) {
            const bounds = this.viewBounds();

            // The bar is in its own place under the image here: it does not float yet.
            if (tour.root.getBoundingClientRect().bottom - this.media.getBoundingClientRect().top <= bounds.bottom - bounds.top) {
                return;
            }

            tour.floating = true;
            // Above the page's own bottom scroll padding (a fixed footer), as the bounds are.
            tour.below = window.innerHeight - VIEW_MARGIN - bounds.bottom;
            this.root.classList.add('is-tour-floating');
        }

        const height = tour.root.offsetHeight;
        let below = tour.below;

        this.root.style.setProperty('--kh-hs-tour-below', `${below}px`);
        tour.dock = (parseFloat(window.getComputedStyle(tour.root).bottom) || 0) + height;

        /*
         * Above the KineticHub Scroll to Top button too (#khstt, fixed at a
         * corner of the screen) when it would sit on the floating bar. Its
         * box is the same whether the button shows, peeks or hides, and
         * scrolling up can show it at any moment, so it is read as it stands.
         */
        const corner = this.root.ownerDocument.getElementById('khstt');
        const box = corner ? corner.getBoundingClientRect() : null;
        const bar = tour.root.getBoundingClientRect();
        const band = window.innerHeight - tour.dock;

        if (box && box.height && box.left < bar.right && box.right > bar.left && box.top < band + height && box.bottom > band) {
            tour.dock += window.innerHeight - box.top - below;
            below = window.innerHeight - box.top;
            this.root.style.setProperty('--kh-hs-tour-below', `${below}px`);
        }

        this.root.style.setProperty('--kh-hs-tour-dock', `${tour.dock}px`);
    }

    // The bar back in its place under the image, for good.
    sinkTour() {
        const tour = this.tour;

        if (tour.floating) {
            tour.floating = false;
            this.root.classList.remove('is-tour-floating');
            this.root.style.removeProperty('--kh-hs-tour-below');
            this.root.style.removeProperty('--kh-hs-tour-dock');
        }
    }

    /**
     * Finish or End tour: close the open hotspot, stop the tour and show
     * Start tour again -- Restart tour after Finish -- with focus on it when
     * focus was on the bar.
     *
     * @param {boolean} finished Finished on the last step (Finish), not ended (End tour).
     */
    endTour(finished) {
        const tour = this.tour;
        const focusWasIn = tour.root.contains(this.root.ownerDocument.activeElement);

        tour.active = false;
        this.root.classList.remove('is-touring');
        this.cancelReveal();
        this.close(false);
        this.sinkTour();
        tour.nav.hidden = true;
        tour.start.hidden = false;
        tour.live.textContent = finished ? this.tourText('done') : '';

        if (finished) {
            tour.label.textContent = this.tourText('again');
        }

        if (focusWasIn) {
            tour.start.focus({ preventScroll: true });
        }
    }

    onTourClick(target) {
        const tour = this.tour;
        const button = target.closest('button');

        if (!button || (!tour.active && button !== tour.start)) {
            return;
        }

        if (button === tour.start) {
            this.startTour();
        } else if (button === tour.prev) {
            this.stepTour(-1);
        } else if (button === tour.next) {
            this.stepTour(1);
        } else if (button === tour.finish) {
            this.endTour(true);
        } else if (button === tour.end) {
            this.endTour(false);
        }
    }

    /*
     * Opening by stored ID. Internal: for features that open hotspots from
     * somewhere other than their own marker (a deep link, a card, a legend
     * entry, a tour step). A hotspot is addressed by the ID stored with it,
     * which render.php prints as the marker's `data-kh-hs-id` and which
     * stays the same across renders, edits and edition switches. DOM IDs
     * come from wp_unique_id() and change from render to render, so they
     * are never used. A duplicated block repeats its stored IDs, so every
     * lookup is within one block; within a block a repeated ID (hand-edited
     * content only) finds the first marker that carries it.
     */

    /**
     * The marker of the hotspot with this stored ID.
     *
     * @param {string} id Stored hotspot ID.
     * @return {HTMLElement|null} Its marker, or null when this block shows no hotspot with that ID.
     */
    markerFor(id) {
        // Only an ID render.php could have printed: that also keeps the selector literal.
        if (!isLinkableId(id)) {
            return null;
        }

        return this.ownMarker(this.root.querySelector(`.kh-hs-marker[data-kh-hs-id="${id}"]`));
    }

    /**
     * Open a hotspot by its stored ID, exactly as a click on its marker
     * does (another open callout closes first), except that focus stays
     * where it is. Opening the hotspot that is already open changes nothing.
     *
     * Like a click, an anchored callout is placed once, against the visible
     * viewport. A click can only reach a marker that is on screen; a caller
     * opening one that is not must bring its marker into view first, or the
     * callout is kept on screen away from its marker.
     *
     * Railing, its card is selected and brought to rest in the row at once
     * (also when it was open already); the page itself is not scrolled.
     *
     * @param {string}  id    Stored hotspot ID.
     * @param {boolean} still Without motion (see open()).
     * @return {boolean} Whether that hotspot is open now.
     */
    openHotspot(id, still = false) {
        const marker = this.markerFor(id);

        if (!marker) {
            return false;
        }

        if (!this.current || this.current.marker !== marker) {
            this.open(marker, still);
        }

        if (this.railing && this.current && this.current.marker === marker) {
            this.revealCard(this.cardFor(marker), 'instant');
        }

        return !!this.current && this.current.marker === marker;
    }

    /**
     * Close a hotspot by its stored ID, when it is the open one.
     *
     * @param {string}  id          Stored hotspot ID.
     * @param {boolean} returnFocus Move focus to its marker (as Escape does).
     * @return {boolean} Whether it was open.
     */
    closeHotspot(id, returnFocus = false) {
        const marker = this.markerFor(id);

        if (!marker || !this.current || this.current.marker !== marker) {
            return false;
        }

        this.close(returnFocus);

        return true;
    }

    /*
     * Following a deep link. resolveLink() has already settled which block
     * and which stored ID the link means; this decides how it is shown.
     */

    /**
     * What a link to a hotspot brings into view: its marker, while the
     * marker is rendered. A marker the image stage crops away has another
     * way in: while railing the row (its card may be scrolled sideways out
     * of view until it is selected), otherwise the image, under which its
     * callout docks when it opens. Any other hidden marker (in a closed tab,
     * or under display: none) is never scrolled to or opened. A Linked
     * Legend entry asks the same question before it opens anything
     * (chooseEntry()), so a cropped hotspot is reachable from its entry
     * through the same answer.
     *
     * @param {HTMLElement} marker The hotspot's marker.
     * @return {HTMLElement|null} The element to show, or null when there is none.
     */
    linkTarget(marker) {
        if (!marker.isConnected) {
            return null;
        }

        const rendered = typeof marker.checkVisibility === 'function'
            ? marker.checkVisibility({ visibilityProperty: true })
            : marker.getClientRects().length > 0;

        if (rendered) {
            return marker;
        }

        

        if (this.isCropped(marker)) {
            return this.railing ? this.rail.frame : this.media;
        }

        return null;
    }

    /**
     * Whether the image stage crops this marker away in the shape in use:
     * render.php marked it, the stylesheet does not display it, and the
     * block itself is displayed (a block in a closed tab hides every
     * marker, cropped or not).
     *
     * @param {HTMLElement} marker A marker of this block.
     * @return {boolean} Cropped away.
     */
    isCropped(marker) {
        return (marker.classList.contains('is-off-crop') || marker.classList.contains('is-off-crop-narrow'))
            && !marker.getClientRects().length
            && !!this.media
            && this.media.getClientRects().length > 0;
    }

    // Whether the open hotspot is shown under the image: the block is compact, or its marker is cropped away.
    isDocked() {
        return this.compact || (!!this.current && this.isCropped(this.current.marker));
    }

    /**
     * Where focus goes to reach an open hotspot's content: its card while
     * railing, otherwise its marker (the callout follows it in the source),
     * or for a marker cropped away the docked callout itself, which then
     * takes focus from script only.
     *
     * @param {HTMLElement} marker The open marker.
     * @return {HTMLElement|null} The element to focus.
     */
    contentFocus(marker) {
        if (this.railing) {
            return this.cardFor(marker);
        }

        if (!this.isCropped(marker)) {
            return marker;
        }

        const callout = this.calloutFor(marker);

        if (callout && !callout.hasAttribute('tabindex')) {
            callout.setAttribute('tabindex', '-1');
        }

        return callout;
    }

    /**
     * Scroll this block's target into the middle of the screen: the whole
     * block when it fits, otherwise the target itself.
     *
     * @param {HTMLElement} target linkTarget() result.
     */
    bringIntoView(target) {
        const fits = this.root.getBoundingClientRect().height <= window.innerHeight - 2 * VIEW_MARGIN;

        scrollToCenter(fits ? this.root : target);
    }

    /**
     * Compact layout, or a marker the image stage crops away: the callout
     * is a card under the image -- docked, or the selected card of a
     * railing block's row -- so show the marker and the card together: the
     * whole block when it fits, else the stretch from the marker to the
     * card's end, else the marker. A cropped marker is not there to show,
     * so then the card is shown by itself.
     *
     * @param {HTMLElement} marker The open marker.
     */
    revealDocked(marker) {
        const room = window.innerHeight - 2 * VIEW_MARGIN;

        if (this.root.getBoundingClientRect().height <= room) {
            scrollToCenter(this.root);

            return;
        }

        const shown = this.railing ? this.cardFor(marker) : this.current.callout;
        const from = this.isCropped(marker) ? shown : marker;

        scrollToCenter(from);

        const top = from.getBoundingClientRect().top;
        const bottom = shown.getBoundingClientRect().bottom;

        if (bottom - top <= room) {
            scrollInstantly((behavior) => window.scrollBy({ top: (top + bottom - window.innerHeight) / 2, behavior }));
        }
    }

    /**
     * Follow a link to one of this block's hotspots: bring it into view,
     * let the layout settle, then open it through openHotspot() -- the same
     * open() a click uses -- and move focus to its marker.
     *
     * The order is the point. An anchored callout is placed once, against
     * the visible viewport, so opening a marker that is off screen would
     * keep its callout on screen far away from it. The marker is scrolled
     * into view first, instantly (a smooth scroll would still be moving when
     * the callout is placed), and the hotspot opens only once its marker is
     * seen on screen. If it is not -- the visitor scrolled away meanwhile --
     * nothing opens.
     *
     * @param {string}         id        Stored hotspot ID; exactly one marker in this block carries it.
     * @param {number}         token     This navigation; a newer one cancels it.
     * @param {boolean|string} moveFocus Move focus to the marker once it is open: true, or
     *                                   'idle' for only while nothing else on the page has focus.
     */
    followLink(id, token, moveFocus) {
        const marker = this.markerFor(id);
        const target = marker ? this.linkTarget(marker) : null;

        if (!target) {
            endNavigation();

            return;
        }

        if (!navigation.interrupted) {
            this.bringIntoView(target);
        }

        settle(() => this.landLink(id, marker, token, moveFocus));
    }

    /**
     * The second half of followLink(), once the layout has settled.
     *
     * @param {string}         id        Stored hotspot ID.
     * @param {HTMLElement}    marker    Its marker.
     * @param {number}         token     This navigation.
     * @param {boolean|string} moveFocus See followLink().
     */
    landLink(id, marker, token, moveFocus) {
        if (!isCurrentNavigation(token)) {
            return;
        }

        const target = this.root.isConnected ? this.linkTarget(marker) : null;

        if (!target) {
            endNavigation();

            return;
        }

        /*
         * An image without stored dimensions has no height until it has
         * loaded, and every marker sits on its top edge until then. The
         * first scroll brought it into view, so it is loading (lazy or not):
         * wait for it and look again.
         */
        const image = this.media ? this.media.querySelector('.kh-hs-img') : null;

        if (image && !image.complete && this.media.offsetHeight < 2) {
            const resume = () => {
                image.removeEventListener('load', resume);
                image.removeEventListener('error', resume);

                if (isCurrentNavigation(token)) {
                    if (!navigation.interrupted) {
                        this.bringIntoView(target);
                    }

                    settle(() => this.landLink(id, marker, token, moveFocus));
                }
            };

            image.addEventListener('load', resume);
            image.addEventListener('error', resume);

            return;
        }

        /*
         * Once more, now that the layout has settled. This also ends a
         * smooth scroll another script started meanwhile (see
         * scrollToCenter()), so the callout is placed against the page
         * where it will rest.
         */
        if (!navigation.interrupted) {
            this.bringIntoView(target);
        }

        // Never open a marker that is not on screen (see followLink()).
        if (!inViewport(target)) {
            endNavigation();

            return;
        }

        if (linkedInstance && linkedInstance !== this) {
            linkedInstance.releaseLink();
        }

        const wasOpen = !!this.current && this.current.marker === marker;

        // The link the page arrived with shows its hotspot at once: no camera flight on load.
        if (!this.openHotspot(id, !!navigation.arrival)) {
            endNavigation();

            return;
        }

        // Already open: its placement was worked out for where the page was then.
        if (wasOpen) {
            this.place();
        }

        if (this.isDocked() && !navigation.interrupted) {
            this.revealDocked(marker);
        }

        this.linked = marker;
        linkedInstance = this;

        const doc = this.root.ownerDocument;
        const unfocused = !doc.activeElement || doc.activeElement === doc.body || doc.activeElement === doc.documentElement;

        // Railing, the content is in the card, after every marker: focus goes there, as it does from a marker.
        if (moveFocus === true || (moveFocus === 'idle' && unfocused)) {
            this.contentFocus(marker).focus({ preventScroll: true });
        }

        // A cropped hotspot is kept on screen by what shows it: its card or docked callout.
        this.watchLanding(marker, this.isCropped(marker) ? this.contentFocus(marker) : target, token);
    }

    /**
     * Fonts and images still loading above the block can move it after it
     * was brought into view (browsers with scroll anchoring keep it in
     * place; others do not). Once each has finished, a linked hotspot that
     * has left the screen is brought back -- unless the visitor has moved
     * the page or opened something else since.
     *
     * @param {HTMLElement} marker The linked marker.
     * @param {HTMLElement} target linkTarget() result: the marker, or what shows a cropped one.
     * @param {number}      token  This navigation.
     */
    watchLanding(marker, target, token) {
        const correct = () => {
            if (!isCurrentNavigation(token) || navigation.interrupted || this.linked !== marker || inViewport(target)) {
                return;
            }

            if (this.isDocked()) {
                this.revealDocked(marker);
            } else {
                this.bringIntoView(marker);
                this.place();
            }
        };

        const waits = [];

        if (document.fonts && document.fonts.status === 'loading') {
            waits.push(document.fonts.ready.then(correct, correct));
        }

        if (document.readyState !== 'complete') {
            waits.push(new Promise((resolve) => {
                window.addEventListener('load', () => {
                    correct();
                    resolve();
                }, { once: true });
            }));
        }

        Promise.all(waits).then(() => {
            if (isCurrentNavigation(token)) {
                endNavigation();
            }
        });
    }

    /**
     * Close the hotspot a followed link opened, if it is still open (the
     * visitor has not closed it or opened another one since).
     */
    releaseLink() {
        if (this.linked) {
            this.close(false);
        }
    }

    

    onClick(event) {
        const target = asElement(event.target);

        if (!target) {
            return;
        }

        if (target.closest('.kh-hs-callout-close') && this.current && this.current.callout.contains(target)) {
            this.close(true);

            return;
        }

        if (this.tour && this.tour.root.contains(target)) {
            this.onTourClick(target);

            return;
        }

        if (this.railing && this.rail.frame.contains(target)) {
            this.onRailClick(target);

            return;
        }

        const chosen = this.markerForEntry(target);

        if (chosen) {
            this.chooseEntry(chosen);

            return;
        }

        

        const marker = this.ownMarker(target);

        if (!marker) {
            return;
        }

        if (this.current && this.current.marker === marker) {
            this.close(false);
        } else if (this.railing) {
            this.chooseMarker(marker);
        } else {
            this.open(marker);
        }
    }

    onKeydown(event) {
        /*
         * Escape on the tour bar: the open hotspot closes first, focus
         * staying on the bar; with nothing open, the tour ends.
         */
        if (event.key === 'Escape' && this.tour && this.tour.root.contains(asElement(event.target))) {
            if (this.current || this.reveal) {
                event.stopPropagation();
                this.cancelReveal();
                this.close(false);
            } else if (this.tour.active) {
                event.stopPropagation();
                this.endTour(false);
            }

            return;
        }

        if (event.key === 'Escape' && (this.current || this.reveal)) {
            // Handled here, so an enclosing dialog does not also close on this key.
            event.stopPropagation();
            this.cancelReveal();

            // Focus on a legend entry stays there: nothing it is on goes away.
            this.close(!this.markerForEntry(event.target));

            return;
        }

        if (this.railing && RAIL_KEYS.includes(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && this.rail.track.contains(asElement(event.target))) {
            this.onRailKey(event);
        }
    }

    // Escape with focus outside the block (Safari leaves a clicked button unfocused).
    onDocumentKeydown(event) {
        if (event.key !== 'Escape' || !this.current) {
            return;
        }

        const active = this.root.ownerDocument.activeElement;
        const returnFocus = !active || active === this.root.ownerDocument.body || this.root.contains(active);

        this.close(returnFocus);
    }

    onDocumentPointerDown(event) {
        if (!this.current || this.isDocked()) {
            return;
        }

        const { marker, callout } = this.current;

        if (marker.contains(event.target) || callout.contains(event.target)) {
            return;
        }

        /*
         * A press on another marker of this block switches to it when the
         * click lands, instead of closing first: the open state carries
         * straight over, so nothing on the picture flashes back to closed
         * in between. The press marker is remembered only until the pointer
         * is released, so the focus it gives that marker does not close the
         * callout either.
         */
        const other = this.ownMarker(event.target);

        if (other) {
            this.pressed = other;
            this.root.ownerDocument.addEventListener('pointerup', this.onDocumentPointerUp, { capture: true, once: true });

            return;
        }

        // A legend entry's click switches too (chooseEntry()); focusing an entry never closes anything.
        if (this.markerForEntry(event.target)) {
            return;
        }

        // The tour bar's buttons decide for themselves (onTourClick()).
        if (this.tour && this.tour.root.contains(asElement(event.target))) {
            return;
        }

        

        this.close(false);
    }

    onDocumentPointerUp() {
        this.pressed = null;
    }

    onFocusIn(event) {
        // A legend entry with focus lifts its marker, as under the pointer.
        const entryMarker = this.markerForEntry(event.target);

        if (entryMarker) {
            this.hint(entryMarker);
        }

        

        // Railing, focus moving into another card (Tab, a screen reader) selects it.
        if (this.railing) {
            const element = asElement(event.target);
            const card = element && this.rail.track.contains(element) ? element.closest('.kh-hs-card') : null;
            const marker = card ? this.markerForCard(card) : null;

            if (marker && (!this.current || this.current.marker !== marker)) {
                this.selectCard(card, railMotion());
            }

            return;
        }

        if (!this.current || this.isDocked()) {
            return;
        }

        const marker = this.ownMarker(event.target);
        let stays = !marker || marker === this.current.marker || marker === this.pressed;

        

        if (!stays) {
            this.close(false);
        }
    }

    onFocusOut(event) {
        if (this.markerForEntry(event.target)) {
            this.hint(null);
        }

        if (!this.current || this.isDocked()) {
            return;
        }

        const next = asElement(event.relatedTarget);

        if (next && !this.root.contains(next)) {
            this.close(false);
        }
    }
}

/**
 * The hotspot a link names, by the rules in deep-link.js: a scoped link
 * needs its anchor on exactly one element of the page, that element an
 * Image Hotspot block, and its ID on exactly one marker in that block; an
 * unscoped link needs its ID on exactly one marker on the whole page.
 *
 * Markers are counted whether or not they are displayed: a repeated ID is
 * ambiguous even when only one copy is visible. Which representation is
 * shown is then up to the block (linkTarget()).
 *
 * @param {Object} link parseFragment() result.
 * @return {{instance: ImageHotspots, id: string}|null} The block and the stored ID, or null.
 */
const resolveLink = (link) => {
    if (isNativeTarget(link)) {
        return null;
    }

    let scope = document;
    let within = `${ROOT_SELECTOR} `;

    if (link.anchor) {
        const owners = document.querySelectorAll(`[id="${cssString(link.anchor)}"]`);

        if (owners.length !== 1 || !owners[0].matches(ROOT_SELECTOR)) {
            return null;
        }

        scope = owners[0];
        within = '';
    }

    // isLinkableId() admits only characters that need no escaping here.
    const markers = scope.querySelectorAll(`${within}.kh-hs-marker[data-kh-hs-id="${link.id}"]`);
    const instance = markers.length === 1 ? instances.get(markers[0].closest(ROOT_SELECTOR)) : null;

    return instance ? { instance, id: link.id } : null;
};

/**
 * Follow the fragment in the address, if it names a hotspot.
 *
 * A fragment that names none cancels any link still being followed. An
 * address with no fragment at all -- Back to before the first hotspot
 * link -- also closes the hotspot that link opened, so Back and Forward
 * close and reopen it.
 *
 * @param {boolean|string} moveFocus Move focus to the marker (see followLink()).
 * @param {boolean}        stay      Leave the page where it is; open only a marker already on screen.
 * @param {boolean}        arrival   The link the page was opened with (see beginNavigation()).
 */
const followFragment = (moveFocus, stay = false, arrival = false) => {
    const link = parseFragment(window.location.hash);
    const target = link ? resolveLink(link) : null;

    if (!target) {
        cancelNavigation();

        if (!window.location.hash && linkedInstance) {
            linkedInstance.releaseLink();
        }

        return;
    }

    target.instance.followLink(target.id, beginNavigation(stay, arrival), moveFocus);
};

/*
 * A link to the fragment the address already has changes nothing, so no
 * hashchange follows it: a visitor who closed the hotspot and uses the same
 * link again would get nothing. Such a click follows the fragment again.
 * Any other click is left alone.
 */
const onDocumentClick = (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
    }

    const element = asElement(event.target);
    const link = element ? element.closest('a[href]') : null;

    if (!link || !link.hash || link.href !== window.location.href || (link.target && link.target !== '_self') || link.hasAttribute('download')) {
        return;
    }

    followFragment(true);
};

/*
 * Start listening for deep links, once per page, and follow the one the page
 * was opened with. On arrival focus moves to the marker only while nothing
 * else on the page has it yet.
 *
 * The arrival waits for DOMContentLoaded, so the scripts that answer it
 * have done so first: WordPress's admin bar nudges the page up by its own
 * height whenever the address has a fragment, which at the top of the page
 * is nothing. (A script added after that event falls back to the load
 * event.)
 *
 * A reload, or Back / Forward to this page, is the browser restoring a
 * visit: as with any other fragment, the page goes back to where the
 * visitor left it, not to the fragment. So the link waits for that (the
 * load event, then the frames in settle()) and then only opens the hotspot
 * if its marker is on screen there -- it never scrolls the page away from
 * the restored position, and never opens a marker the visitor cannot see.
 */
const watchLinks = () => {
    if (linksWatched) {
        return;
    }

    linksWatched = true;
    window.addEventListener('hashchange', () => followFragment(true));
    document.addEventListener('click', onDocumentClick);

    if (!window.location.hash) {
        return;
    }

    const arrive = (stay) => followFragment('idle', stay, true);
    const restoring = isRestoringScroll();
    let arrived = false;

    const once = () => {
        if (!arrived) {
            arrived = true;

            if (restoring) {
                settle(() => arrive(true));
            } else {
                arrive(false);
            }
        }
    };

    if (document.readyState === 'complete' || (domContentLoaded && !restoring)) {
        once();
    } else {
        if (!restoring) {
            document.addEventListener('DOMContentLoaded', once, { once: true });
        }

        window.addEventListener('load', once, { once: true });
    }
};

const init = () => {
    document.querySelectorAll(ROOT_SELECTOR).forEach((root) => {
        if (!instances.has(root)) {
            instances.set(root, new ImageHotspots(root));
        }
    });

    watchLinks();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
    init();
}
