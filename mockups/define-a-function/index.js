import {LitElement, css, html, nothing} from "lit";
import {classMap} from "lit/directives/class-map.js";
import {arrow, autoUpdate, computePosition, flip, offset, shift} from "@floating-ui/dom";
import {invariant, isString, safeGet} from "./utils.js";
import {childId, emptySelection, rootId, select} from "./selection.js";
import {
    closedClamshell, containerShip, cube, flag, island, openClamshell, shippingContainer,
    speechBubble, telephoneReceiver, trashCan, treasureChest, treasureMap
} from "./icons.js";
import {
    body, comment, functionCall, functionLiteral, importedModule, mapLiteral,
    namedSlot, reference, slot, stringLiteral, taggedUnion
} from "./ast.js";
/**
 * @import {
 *     Body, Comment, FunctionCall, FunctionLiteral, ImportedModule, MapLiteral,
 *     NamedSlot, Slot, TaggedUnion, Value
 * } from "./ast.js"
 * @import {TemplateResult, CSSResult} from "lit"
 * @import {Selection, SelectMode} from "./selection.js"
 */

const cssSpaceUnit = css`0.5em`;

/**
 * A background declaration: a dark blue gradient, darkest at the bottom, or at the top when flipped.
 * @param {number} [alpha]
 * @param {boolean} [flipped]
 * @returns {CSSResult}
 */
function cssBackgroundGradient(alpha = 1, flipped = false) {
    const angleA = flipped ? 180 : 0;
    const angleB = flipped ? 0 : 180;
    return css`
	background:
	    linear-gradient(${angleA}deg, rgb(0 50 100 / ${alpha}), transparent 100%),
	    linear-gradient(${angleB}deg, rgb(0 84 120 / ${alpha}), transparent 100%);
    `;
}

// SVG icons behave like icon-font glyphs drawn at 1.5 times the text size: 1.5em tall, as wide as
// their viewBox's aspect ratio, in the text color. They are enlarged around the middle of the
// glyph's em box (0.295em above the baseline), so they stay centred on the line of text:
// the box's bottom sits 0.295em - 0.75em = 0.455em below the baseline.
const cssGlyph = css`
    svg {
	height: 1.5em;
	width: auto;
	vertical-align: -0.455em;
	fill: currentColor;
	overflow: visible;
    }
`;

/** A speech bubble's ink, for its outline and text, and its paper. */
const cssBubbleInk = css`rgb(0 25 50)`;
const cssBubblePaper = css`rgb(242 246 250)`;

/** The shade of a selected node's row. */
const cssSelectionShade = css`rgb(40 120 190)`;

/** The background of the nodes. */
const cssNodeBackground = css`rgb(0 67 110)`;

/** The line down the left of child nodes, linking them to their parent's clamshell. */
const cssTreeLineColor = css`rgb(255 255 255 / 0.2)`;

// A node of the tree: a row, with a clamshell for a node with children that expands and collapses
// them. Not <details> and <summary>: the row holds buttons of its own, which a <summary> can't
// reliably offer to keyboard and assistive technology users.
//
// It is a tree item (see x-example, the tree): named by its label, expanded or collapsed if it
// has children, and selected or not. The keyboard expands and collapses it
// (Right and Left), so the clamshell is for the mouse only, hidden from assistive technology.
customElements.define("x-node", class extends LitElement {
    static properties = {
	name: {},
	root: {type: Boolean},
	parent: {type: Boolean, reflect: true},
	label: {},
	selected: {type: Boolean, reflect: true},
	open: {type: Boolean},
	hasChildren: {state: true},
	rowHeight: {state: true}
    }

    constructor() {
	super();
	/** @type {string} */
	this.name = "";
	/** @type {boolean} */
	this.root = false;
	/** @type {boolean} */
	this.parent = false;
	/** The name the tree item is announced by. @type {string} */
	this.label = "";
	/** Whether the node is selected, shown by shading its row. @type {boolean} */
	this.selected = false;
	/** Whether the child nodes are expanded. @type {boolean} */
	this.open = true;
	/** Whether there are child nodes, whose line to link the clamshell to. @type {boolean} */
	this.hasChildren = false;
	/** The height of the node's row, measured, for its child nodes' rows to stick below it. @type {number} */
	this.rowHeight = 0;
	this.rowObserver = new ResizeObserver(([entry]) => {
	    this.rowHeight = entry.borderBoxSize[0].blockSize;
	});
    }

    /** Toggles the node: with the mouse, the clamshell is the only control that does. */
    onToggleClick() {
	this.open = !this.open;
    }

    connectedCallback() {
	super.connectedCallback();
	if (this.hasUpdated) {
	    this.observeRow();
	}
	this.setAttribute("role", "treeitem");
	// Out of the tab order until the tree makes it the active item.
	if (!this.hasAttribute("tabindex")) {
	    this.tabIndex = -1;
	}
    }

    updated() {
	this.setAttribute("aria-label", this.label);
	if (this.parent) {
	    this.setAttribute("aria-expanded", String(this.open));
	}
	this.setAttribute("aria-selected", String(this.selected));
    }

    firstUpdated() {
	this.observeRow();
    }

    disconnectedCallback() {
	super.disconnectedCallback();
	this.rowObserver.disconnect();
    }

    /** Measures a parent's row, once it is rendered, and again whenever it is reconnected. */
    observeRow() {
	const row = this.renderRoot.querySelector(".node > .summary");
	if (row !== null) {
	    this.rowObserver.observe(row);
	}
    }

    /** @param {Event} event */
    onChildrenChange(event) {
	const slot = /** @type {HTMLSlotElement} */ (event.target);
	this.hasChildren = slot.assignedElements().length > 0;
    }

    static styles = [cssGlyph, css`
	/* Focused, the tree item rings its row rather than itself. */
	:host {
	    outline: none;
	}
	:host(:focus-visible) > .node > .summary, :host(:focus-visible) > .leaf > .summary {
	    outline: 2px solid white;
	    outline-offset: -2px;
	}
	.summary {
	    display: flex;
	    align-items: center;
	    padding: ${cssSpaceUnit} ${cssSpaceUnit};
	}
	/* Hovered, a row is tinted: a layer over its background, which a parent's row has. */
	.summary:hover {
	    background-image: linear-gradient(rgb(255 255 255 / 0.1), rgb(255 255 255 / 0.1));
	}
	/* A parent's row sticks to the top of the viewport while its node is scrolled through, below
	   the rows of the nodes it is in, so the top of the viewport shows where in the tree it is.
	   Each row sticks below the rows above it, whose heights only a measure can add up: a parent
	   passes its row's bottom, where it sticks plus its measured height, down to its child nodes.
	   Opaque, and above the rows scrolling under it; but below the rows of the nodes it is in, so
	   that as the end of its node scrolls up, taking it along, it slides under them. Focused nodes
	   scroll into view below them. */
	:host {
	    --sticky-top: var(--rows-above, 0px);
	    --depth: calc(var(--parent-depth, 0) + 1);
	    scroll-margin-top: var(--sticky-top);
	}
	.children {
	    --parent-depth: var(--depth);
	}
	.node > .summary {
	    position: sticky;
	    top: var(--sticky-top);
	    z-index: calc(1000 - var(--depth));
	    background-color: ${cssNodeBackground};
	}
	.node.root > .summary {
	    border-radius: 0.25rem 0.25rem 0 0;
	}
	/* A selected node's row is shaded. */
	:host([selected]) .summary {
	    background-color: ${cssSelectionShade};
	}
	/* Every node but the root is indented under its parent, its left border making the line down
	   the left of its parent's child nodes. */
	.node, .leaf {
	    margin-left: calc(2 * ${cssSpaceUnit} - 1px);
	    border-left: 1px solid ${cssTreeLineColor};
	}
	.node {
	    font-family: monospace;
	    background-color: ${cssNodeBackground};
	}
	.node.root {
	    border-radius: 0.25rem;
	    margin-right: ${cssSpaceUnit};
	    border: none;
	}
	/* Expanding and collapsing slide the child nodes: their one row grows from 0fr to 1fr, and the
	   slot holding them is clipped to it. Collapsed, they are hidden, once they have slid closed
	   (visibility stays visible until a transition to hidden ends), and inert from the start, so
	   they can't be focused or reached by assistive technology. Expanded, they inherit their
	   visibility, so a node expanded inside a collapsed one stays hidden. */
	.children {
	    display: grid;
	    grid-template-rows: 0fr;
	    visibility: hidden;
	    transition: grid-template-rows 0.25s ease, visibility 0.25s;
	}
	.node.open > .children {
	    grid-template-rows: 1fr;
	    visibility: inherit;
	}
	/* A grid item is at least as big as its content by default: let it shrink to the row, and to
	   the node's width, so wide content wraps or overflows inside its own node instead. */
	.children > slot {
	    display: block;
	    min-height: 0;
	    min-width: 0;
	    overflow-y: clip;
	}
	/* The line down the left of the child nodes ends in a foot, like a bracket, marking where the
	   node ends. It sits in the flow after the last child, under the line, and its height
	   separates it from the feet of nodes nested inside, which would otherwise end level with it. */
	.children > slot::after {
	    content: "";
	    display: block;
	    margin-left: calc(2 * ${cssSpaceUnit} - 1px);
	    width: ${cssSpaceUnit};
	    height: calc(${cssSpaceUnit} / 2);
	    border-top: 1px solid ${cssTreeLineColor};
	}
	@media (prefers-reduced-motion: reduce) {
	    .children {
		transition: none;
	    }
	}
	/* The clamshell: a closed one while collapsed, an open one while expanded. With the mouse,
	   only it toggles the node. */
	.marker {
	    display: flex;
	    align-self: stretch;
	    align-items: center;
	    position: relative;
	    margin: 0 ${cssSpaceUnit} 0 0;
	    padding: 0;
	    border: none;
	    background: none;
	    color: inherit;
	    font: inherit;
	    cursor: pointer;
	}
	.glyph {
	    display: flex;
	}
	.node.open .glyph.closed, .node:not(.open) .glyph.open {
	    display: none;
	}
	/* A horizontal line links each clamshell but the root's to the line on its left, its node's
	   border: from the border to 1px short of the glyph, through the middle of the 1.5em box,
	   where the glyph's left edge is 45.8/1000 (closed) or 62.3/1000 (open) of its height in. */
	.marker {
	    --glyph-left: calc(1.5em * 45.8 / 1000);
	}
	.node.open > .summary > .marker {
	    --glyph-left: calc(1.5em * 62.3 / 1000);
	}
	.node:not(.root) > .summary > .marker::before {
	    content: "";
	    position: absolute;
	    left: calc(-1 * ${cssSpaceUnit});
	    width: calc(${cssSpaceUnit} + var(--glyph-left) - 1px);
	    top: 50%;
	    height: 1px;
	    background: ${cssTreeLineColor};
	}
	/* The line down the left of the child nodes is their borders, which start below the summary:
	   extend it up to 1px below the open clamshell. The clamshell's glyph ends 0.393em above the
	   bottom of its 1.5em box, centred in the marker. It sits where the children's borders do, 2
	   space units less 1px from the summary's left. (CSS can't tell whether a slot has children
	   in every browser, so they are counted on slotchange.) */
	.node.open.has-children > .summary > .marker::after {
	    content: "";
	    position: absolute;
	    left: calc(${cssSpaceUnit} - 1px);
	    width: 0.9px;
	    top: calc(50% + 0.75em - 0.393em + 1px);
	    bottom: calc(-1 * ${cssSpaceUnit});
	    background: ${cssTreeLineColor};
	}
	/* A leaf has no clamshell: its icon sits just two space units in from the line. */
	.leaf > .summary {
	    padding-left: calc(2 * ${cssSpaceUnit});
	}
	.name {
	    padding-left: ${cssSpaceUnit};
	}
	.left {
	    flex: 1 1 auto;
	}
	/* The comment button and context menu: shown for a leaf, and for a parent while expanded. */
	.right {
	    flex: 0 1 auto;
	    display: none;
	}
	.node.open > .summary > .right, .leaf .right {
	    display: flex;
	    align-items: center;
	    gap: ${cssSpaceUnit};
	}
	/* A leaf has just one button there: the label wraps rather than squeezing it. */
	.leaf .right {
	    flex-shrink: 0;
	}
    `];

    render() {
	const summary = html`
	    <div class="left">
		<slot name="icon"></slot>
		<span class="name">${this.name}</span>
		<slot name="label"></slot>
	    </div>
	    <div class="right">
		<slot name="comment"></slot>
		<slot name="menu"></slot>
	    </div>`;

	return this.parent ? html`
	    <div class=${classMap({node: true, root: this.root, open: this.open, "has-children": this.hasChildren})}>
		<div class="summary">
		    <span class="marker" aria-hidden="true" data-own-click @click=${this.onToggleClick}>
			<span class="glyph closed">${closedClamshell}</span><span class="glyph open">${openClamshell}</span>
		    </span>
		    ${summary}
		</div>
		<div class="children" role="group" ?inert=${!this.open} style="--rows-above: calc(var(--sticky-top) + ${this.rowHeight}px)"><slot @slotchange=${this.onChildrenChange}></slot></div>
	    </div>
	` : html`<div class="leaf"><div class="summary">${summary}</div><slot></slot></div>`;
    }
});

/** Each kind of node or part, and of action on them: its icon, and the name it is announced by. */
const nodeKinds = Object.freeze({
    functionLiteral: {icon: island, label: "function literal"},
    imports: {icon: containerShip, label: "imports"},
    importedModule: {icon: shippingContainer, label: "imported module"},
    importedValue: {icon: cube, label: "imported value"},
    intermediates: {icon: treasureMap, label: "intermediates"},
    intermediateId: {icon: flag, label: "intermediate name"},
    intermediateValue: {icon: treasureChest, label: "intermediate value"},
    functionCall: {icon: telephoneReceiver, label: "function call"},
    comment: {icon: speechBubble, label: "comment"},
    mapLiteral: {icon: treasureMap, label: "map literal"},
    slotName: {icon: flag, label: "slot name"},
    delete: {icon: trashCan, label: "delete"},
});

customElements.define("x-icon", class extends LitElement {
    static properties = {
	type: {}
    }
    static styles = cssGlyph;
    constructor() {
	super();
	/** @type {string} */
	this.type = "";
    }
    render() {
	const {icon, label} = safeGet(nodeKinds, this.type);
	return html`<span role="img" aria-label=${label}>${icon}</span>`;
    }
});

customElements.define("x-context-menu", class extends LitElement {
    static styles = css`
	:host {
	    flex: 1 1 auto;
	    display: flex;
	    justify-content: flex-end;
	}
    `
    render() {
	return html`<slot></slot>`;
    }
});

// A button in a node's row. Only the active tree item's row buttons are in the tab order, so Tab
// moves from the tree item to its buttons and then out of the tree; see x-example. A dangerous
// one, such as Delete, is red. Its label, if it has one, names it in place of its content.
customElements.define("x-context-menu-action", class extends LitElement {
    static properties = {
	disabled: { type: Boolean, reflect: true },
	danger: { type: Boolean, reflect: true },
	label: {},
	tabbable: { type: Boolean }
    }

    static styles = css`
	button {
	    cursor: pointer;
	    border-radius: 0.25rem;
	    border: none;
	    ${cssBackgroundGradient(1)}
	}
	button:not(:disabled):hover {
	    filter: saturate(3) brightness(2);
	}
	button:active:hover {
	    ${cssBackgroundGradient(1, true)}
	}
	button:disabled {
	    color: rgb(255 255 255 / 0.5);
	    cursor: not-allowed;
	    ${cssBackgroundGradient(1, true)};
	}
	/* As tall as the buttons beside it, though it has no icon to make it so. */
	:host([danger]) button {
	    background: linear-gradient(rgb(205 45 50), rgb(150 20 30));
	}
    `
    constructor() {
	super();
	/** @type {boolean} */
	this.disabled = false;
	/** @type {boolean} */
	this.danger = false;
	/** @type {string} */
	this.label = "";
	/** Whether the button is in the tab order. @type {boolean} */
	this.tabbable = false;
    }
    render() {
	return html`<button ?disabled=${this.disabled} tabindex=${this.tabbable ? 0 : -1} aria-label=${this.label || nothing}><slot></slot></button>`;
    }
});

// Inline groups and holes have no borders, like the nodes. A group (a nested call or map literal)
// is raised: a light tint, deepening as groups nest, with an icon saying what kind it is.
// A slot is a hole: a dark tint, holding its type or the value that fills it.
const cssInline = css`
    span {
	border-radius: 0.25rem;
	padding: 0 0.35em;
	-webkit-box-decoration-break: clone;
	box-decoration-break: clone;
    }
`;

customElements.define("x-group", class extends LitElement {
    static properties = {
	type: {}
    }
    static styles = [cssInline, css`
	span {
	    ${cssBackgroundGradient()}
	    display: inline-block;
	}
    `]
    constructor() {
	super();
	/** @type {string} */
	this.type = "";
    }
    render() {
	return html`<span><x-icon type=${this.type}></x-icon> <slot></slot></span>`;
    }
});

customElements.define("x-function-call", class extends LitElement {
    render() {
	return html`<x-group type="functionCall"><slot></slot></x-group>`;
    }
});

customElements.define("x-map-literal", class extends LitElement {
    render() {
	return html`<x-group type="mapLiteral"><slot></slot></x-group>`;
    }
});

customElements.define("x-slot", class extends LitElement {
    static styles = [cssInline, css`
	span {
	    ${cssBackgroundGradient(1, true)}
	    display: inline-block;
	}
    `]
    render() {
	return html`<span><slot></slot></span>`;
    }
});

/** A slot's name, flagged, followed by what fills the slot. */
customElements.define("x-named-slot", class extends LitElement {
    static properties = {
	name: {},
    }
    static styles = css`
	:host {
	    display: inline-block;
	    white-space: nowrap;
	    border-radius: 0.25rem;
	    padding-left: ${cssSpaceUnit};
	    ${cssBackgroundGradient()}
	}
    `
    constructor() {
	super();
	/** @type {string} */
	this.name = "";
    }
    render() {
	return html`<x-icon type="slotName"></x-icon> ${this.name} <slot></slot>`;
    }
});

customElements.define("x-tagged-union", class extends LitElement {
    static properties = {
	name: {}
    }
    constructor() {
	super();
	/** @type {string} */
	this.name = "";
    }
    render() {
	return html`
	    <span><span>${this.name}</span><slot></slot></span>
	`;
    }
});

customElements.define("x-tagged-union-variant", class extends LitElement {
    static properties = {
	name: {}
    }
    constructor() {
	super();
	/** @type {string} */
	this.name = "";
    }
    render() {
	return html`
	    <span><span>${this.name}</span><slot></slot></span>
	`;
    }
});

// A comment on a call: a speech bubble button that opens the comment in a speech bubble pointing at
// it. The bubble is a popover, so it is drawn on the top layer and closes on a click outside it.
// Floating UI keeps it next to the button and points its tail at the button while it is open.
customElements.define("x-comment", class extends LitElement {
    static properties = {
	open: {state: true},
	tabbable: {type: Boolean}
    }

    static styles = [cssGlyph, css`
	:host {
	    display: inline-flex;
	}
	button {
	    cursor: pointer;
	    border-radius: 0.25rem;
	    border: none;
	    padding: 0.1em 0.35em;
	    ${cssBackgroundGradient(1)}
	}
	button:hover {
	    filter: saturate(3) brightness(2);
	}
	/* Pressed while the bubble is open. */
	button[aria-expanded="true"] {
	    ${cssBackgroundGradient(1, true)}
	    box-shadow: inset 0 1px 0.2em rgb(0 0 0 / 0.5);
	}
	/* The bubble. A cel-shaded shadow, hard-edged and offset, is cast by the bubble and its tail
	   together; drop-shadow follows their outline. */
	[popover] {
	    position: fixed;
	    inset: auto;
	    margin: 0;
	    overflow: visible;
	    max-width: min(30em, calc(100vw - 2 * ${cssSpaceUnit}));
	    padding: ${cssSpaceUnit} calc(2 * ${cssSpaceUnit});
	    border: 2px solid ${cssBubbleInk};
	    border-radius: 0.75em;
	    background: ${cssBubblePaper};
	    color: ${cssBubbleInk};
	    font-family: monospace;
	    filter: drop-shadow(0.2em 0.25em 0 rgb(0 0 0 / 0.35));
	}
	/* The tail: a square turned 45°, half of it outside the bubble, bordered on its two outer sides.
	   Floating UI places it along the edge facing the button. */
	.tail {
	    position: absolute;
	    width: 0.8em;
	    height: 0.8em;
	    background: ${cssBubblePaper};
	    border: 2px solid ${cssBubbleInk};
	    rotate: 45deg;
	}
	[data-side="bottom"] .tail {
	    top: calc(-0.4em - 2px);
	    border-right: none;
	    border-bottom: none;
	}
	[data-side="top"] .tail {
	    bottom: calc(-0.4em - 2px);
	    border-left: none;
	    border-top: none;
	}
    `];

    constructor() {
	super();
	/** Whether the bubble is open. @type {boolean} */
	this.open = false;
	/** Whether the button is in the tab order, as x-context-menu-action's. @type {boolean} */
	this.tabbable = false;
	/** Stops keeping the bubble in place; does nothing while it is closed. @type {() => void} */
	this.stopPositioning = () => {};
    }

    disconnectedCallback() {
	super.disconnectedCallback();
	this.stopPositioning();
    }

    /** @param {ToggleEvent} event */
    onToggle(event) {
	this.open = event.newState === "open";
	this.stopPositioning();
	this.stopPositioning = this.open ? this.keepPositioned() : () => {};
    }

    /**
     * Places the bubble below the button, or above it if there is no room, and its tail opposite
     * the button, until the returned function is called.
     * @returns {() => void}
     */
    keepPositioned() {
	const root = /** @type {ShadowRoot} */ (this.renderRoot);
	const button = /** @type {HTMLElement} */ (root.querySelector("button"));
	const bubble = /** @type {HTMLElement} */ (root.querySelector("[popover]"));
	const tail = /** @type {HTMLElement} */ (root.querySelector(".tail"));
	return autoUpdate(button, bubble, async () => {
	    const {x, y, placement, middlewareData} = await computePosition(button, bubble, {
		strategy: "fixed",
		placement: "bottom-end",
		middleware: [offset(10), flip(), shift({padding: 8}), arrow({element: tail, padding: 12})]
	    });
	    const side = placement.split("-")[0];
	    bubble.dataset.side = side;
	    Object.assign(bubble.style, {left: `${x}px`, top: `${y}px`});
	    tail.style.left = `${middlewareData.arrow?.x ?? 0}px`;
	// The bubble's size doesn't change while it is open; watching it only makes WebKit report a
	// ResizeObserver loop as the bubble is moved.
	}, {elementResize: false});
    }

    render() {
	return html`
	    <button popovertarget="bubble" aria-label="comment" tabindex=${this.tabbable ? 0 : -1} aria-expanded=${this.open ? "true" : "false"}>${speechBubble}</button>
	    <div id="bubble" popover @toggle=${this.onToggle}><span class="tail"></span><slot></slot></div>
	`;
    }
});

customElements.define("x-inline-comment", class extends LitElement {
    // todo: render as call out
    render() {
	return html`
	    <span><slot></slot></span>
	`;
    }
});

const example = functionLiteral(
    [
	importedModule("flow control",
	    mapLiteral("yield", slot(reference("Any"))),
	    mapLiteral("define", slot(reference("Map")), "as", slot(reference("Function"))),
	    mapLiteral("if", slot(reference("Boolean")), "then", slot(reference("Function"))),
	),
	importedModule("streams",
	    mapLiteral("latest from", slot(reference("Stream"))),
	    mapLiteral("for each", slot(reference("Map")), "react with", slot(reference("Function"))),
	),
	importedModule("error handling",
	    taggedUnion("Result", mapLiteral("Ok", slot(reference("Any")))),
	    mapLiteral("invariant:", slot(reference("Boolean")), "because", slot(reference("String"))),
	),
	importedModule("game engine",
	    taggedUnion("Behaviors", mapLiteral("Increment Y Velocity")),
	    mapLiteral("Player State Stream"),
	    mapLiteral(slot(reference("Player")), "is alive"),
	    mapLiteral(slot(reference("Player")), "is on ground"),
	),
	importedModule("input",
	    mapLiteral("Key"),
	    mapLiteral("keypress with", slot(reference("Key"))),
	),
    ],
    [],
    body(
	functionCall(
	    "define",
	    mapLiteral(
		"bind", namedSlot("key", reference("Key")), "to jump behavior using", namedSlot("player state stream", reference("Player State Stream"))
	    ),
	    "as",
	    functionLiteral(
		[],
		[],
		body(
		    functionCall(
			"for each",
			mapLiteral(slot(functionCall("keypress with", reference("key")))),
			"react with",
			functionLiteral(
			    [],
			    [
				namedSlot("player", functionCall("latest from", reference("player state stream")))
			    ],
			    body(
				functionCall("invariant:", functionCall(reference("player"), "is alive"), "because", stringLiteral("Dead players cannot jump")),
				comment("Aborts the reaction if the condition is false"),
				functionCall(
				    "if", functionCall(reference("player"), "is on ground"), "then",
				    functionLiteral(
					[],
					[],
					body(
					    functionCall("yield", functionCall("Ok", reference("Increment Y Velocity")))
					)
				    )
				)
			    )
			)
		    )
		)
	    )
	)
    )
);

// Views: pure functions from AST nodes to templates. Each tree node is an x-node, with an icon,
// inline content in the "label" slot, a context menu of things that can be added, and child nodes.

/**
 * A value as plain text, for a tree item's name: what reading its view aloud would say.
 * @param {Value} value
 * @returns {string}
 */
function textOfValue(value) {
    switch (value.kind) {
	case "reference": return value.name;
	case "stringLiteral": return `“${value.value}”`;
	case "functionCall":
	case "mapLiteral": return textOfParts(value.parts);
	case "functionLiteral": return safeGet(nodeKinds, "functionLiteral").label;
    }
}

/**
 * @param {(string | Slot | NamedSlot | Value)[]} parts
 * @returns {string}
 */
function textOfParts(parts) {
    return parts.map((part) => {
	if (isString(part)) {
	    return part;
	}
	switch (part.kind) {
	    case "namedSlot": return `${part.name} ${textOfValue(part.value)}`;
	    case "slot": return textOfValue(part.value);
	    default: return textOfValue(part);
	}
    }).join(" ");
}

/**
 * A tree item's name: its kind, then what it says, if anything.
 * @param {string} kind a key of nodeKinds
 * @param {string} text
 * @returns {string}
 */
function nodeLabel(kind, text) {
    const {label} = safeGet(nodeKinds, kind);
    return text === "" ? label : `${label}: ${text}`;
}

/**
 * A node's buttons: one to add each kind of thing it can hold, then any others.
 * @param {{type: string, disabled: boolean}[]} actions
 * @param {TemplateResult | typeof nothing} [more]
 * @returns {TemplateResult}
 */
function viewMenu(actions, more = nothing) {
    return html`<x-context-menu slot="menu">${actions.map(({type, disabled}) => html`
	<x-context-menu-action ?disabled=${disabled}>Add <x-icon type=${type}></x-icon></x-context-menu-action>
    `)}${more}</x-context-menu>`;
}

/**
 * The button to delete the nodes selected, wherever they are in the tree: on the module's node,
 * whose row sticks to the top of the viewport, while any are selected.
 * @param {Selection} selection
 * @returns {TemplateResult | typeof nothing}
 */
function viewDelete(selection) {
    const count = selection.ids.length;
    return count === 0 ? nothing : html`
	<x-context-menu-action danger label=${`Delete ${count} selected node${count > 1 ? "s" : ""}`}><x-icon type="delete"></x-icon> ${count}</x-context-menu-action>
    `;
}

/**
 * The parts of a map literal or function call, inline, separated by spaces.
 * @param {(string | Slot | NamedSlot | Value)[]} parts
 * @returns {TemplateResult[]}
 */
function viewParts(parts) {
    return parts.map((part, i) => html`${i > 0 ? " " : ""}${isString(part) ? part : viewPart(part)}`);
}

/**
 * A non-text part: a map's slots, or a call's arguments, which fill the callee's slots.
 * @param {Slot | NamedSlot | Value} part
 * @returns {TemplateResult | string}
 */
function viewPart(part) {
    switch (part.kind) {
	case "namedSlot": return html`<x-named-slot name=${part.name}>${viewFill(part.value)}</x-named-slot>`;
	case "slot": return viewFill(part.value);
	default: return viewFill(part);
    }
}

/**
 * What fills a slot. A call or map literal fills the hole itself, so it is shown as its own group;
 * a function literal is shown by its icon, standing in for its node, which follows the call's
 * (see viewCall);
 * anything else (a type, a reference, a string) is shown in the hole.
 * @param {Value} value
 * @returns {TemplateResult | string}
 */
function viewFill(value) {
    switch (value.kind) {
	case "functionCall":
	case "mapLiteral":
	case "functionLiteral":
	    return viewValue(value);
	default: return html`<x-slot>${viewValue(value)}</x-slot>`;
    }
}

/**
 * A switch rather than a lookup table, so TypeScript narrows each case to its node type.
 * @param {Value} value
 * @returns {TemplateResult | string}
 */
function viewValue(value) {
    switch (value.kind) {
	case "reference": return value.name;
	case "stringLiteral": return html`&ldquo;${value.value}&rdquo;`;
	case "functionCall": return html`<x-function-call>${viewParts(value.parts)}</x-function-call>`;
	case "mapLiteral": return html`<x-map-literal>${viewParts(value.parts)}</x-map-literal>`;
	// A function literal's icon marks where it goes; its node follows the call (see viewCall).
	case "functionLiteral": return html`<x-icon type="functionLiteral"></x-icon>`;
    }
}

/**
 * A function literal's node holds its imports and intermediates, if it has any, then its body's
 * calls and comments directly: every function has exactly one body, so a node for it would only
 * add a level of nesting. It offers to add a comment while one call in its body, without a comment
 * yet, is selected, alone. The module's node also offers to delete the nodes selected.
 * @param {FunctionLiteral} fn
 * @param {boolean} isModule
 * @param {string} id the node's id, from which its children's are made
 * @param {Selection} selection
 * @returns {TemplateResult}
 */
function viewFunctionLiteral(fn, isModule, id, selection) {
    const hasImports = fn.imports.length > 0;
    const hasIntermediates = fn.intermediates.length > 0;
    const canComment = selection.ids.length === 1 && bodyRows(fn.body).some((row) =>
	row.kind === "call" && row.comment.kind === "none" && childId(id, row.index) === selection.ids[0]);
    return html`
	<x-node data-id=${id} ?selected=${isSelected(selection, id)} parent ?root=${isModule} label=${isModule ? "Module" : "Function"}>
	    <x-icon type="functionLiteral" slot="icon"></x-icon>
	    <span slot="label">${isModule ? "Module" : "Function"}</span>
	    ${viewMenu([
		{type: "imports", disabled: hasImports},
		{type: "intermediates", disabled: hasIntermediates},
		{type: "functionCall", disabled: false},
		...(canComment ? [{type: "comment", disabled: false}] : [])
	    ], isModule ? viewDelete(selection) : nothing)}
	    ${hasImports ? viewImports(fn.imports, childId(id, "imports"), selection) : nothing}
	    ${hasIntermediates ? viewIntermediates(fn.intermediates, childId(id, "intermediates"), selection) : nothing}
	    ${viewBody(fn.body, id, selection)}
	</x-node>
    `;
}

/**
 * Whether the node `id` is selected.
 * @param {Selection} selection
 * @param {string} id
 * @returns {boolean}
 */
function isSelected(selection, id) {
    return selection.ids.includes(id);
}

/**
 * @param {ImportedModule[]} importedModules
 * @param {string} id
 * @param {Selection} selection
 */
function viewImports(importedModules, id, selection) {
    return html`
	<x-node data-id=${id} ?selected=${isSelected(selection, id)} parent label=${nodeLabel("imports", "")}>
	    <x-icon type="imports" slot="icon"></x-icon>
	    <span slot="label">Import${importedModules.length > 1 ? "s" : ""}</span>
	    ${viewMenu([{type: "importedModule", disabled: false}])}
	    ${importedModules.map((importedModule, i) => viewImportedModule(importedModule, childId(id, i), selection))}
	</x-node>
    `;
}

/**
 * @param {ImportedModule} importedModule
 * @param {string} id
 * @param {Selection} selection
 */
function viewImportedModule(importedModule, id, selection) {
    return html`
	<x-node data-id=${id} ?selected=${isSelected(selection, id)} parent name=${importedModule.moduleId} label=${nodeLabel("importedModule", importedModule.moduleId)}>
	    <x-icon type="importedModule" slot="icon"></x-icon>
	    ${viewMenu([{type: "importedValue", disabled: false}])}
	    ${importedModule.imports.map((signature, i) => html`
		<x-node data-id=${childId(id, i)} ?selected=${isSelected(selection, childId(id, i))} label=${nodeLabel("importedValue", textOfImportedValue(signature))}>
		    <x-icon type="importedValue" slot="icon"></x-icon>
		    <span slot="label">${viewImportedValue(signature)}</span>
		</x-node>
	    `)}
	</x-node>
    `;
}

/**
 * @param {MapLiteral | TaggedUnion} signature
 * @returns {string}
 */
function textOfImportedValue(signature) {
    return signature.kind === "taggedUnion"
	? [signature.name, ...signature.variants.map((variant) => textOfParts(variant.parts))].join(" ")
	: textOfParts(signature.parts);
}

/** @param {MapLiteral | TaggedUnion} signature */
function viewImportedValue(signature) {
    if (signature.kind === "taggedUnion") {
	return html`<x-tagged-union name=${signature.name}>${signature.variants.map((variant) => html`
	    <x-tagged-union-variant>${viewParts(variant.parts)}</x-tagged-union-variant>
	`)}</x-tagged-union>`;
    }
    return viewParts(signature.parts);
}

/**
 * @param {NamedSlot[]} namedSlots
 * @param {string} id
 * @param {Selection} selection
 */
function viewIntermediates(namedSlots, id, selection) {
    return html`
	<x-node data-id=${id} ?selected=${isSelected(selection, id)} parent label=${nodeLabel("intermediates", "")}>
	    <x-icon type="intermediates" slot="icon"></x-icon>
	    <span slot="label">Intermediate Value${namedSlots.length > 1 ? "s" : ""}</span>
	    ${viewMenu([{type: "intermediateId", disabled: false}])}
	    ${namedSlots.map((namedSlot, i) => html`
		<x-node data-id=${childId(id, i)} ?selected=${isSelected(selection, childId(id, i))} name=${namedSlot.name} label=${nodeLabel("intermediateId", `${namedSlot.name}: ${textOfValue(namedSlot.value)}`)}>
		    <x-icon type="intermediateId" slot="icon"></x-icon>
		    <span slot="label">${viewFill(namedSlot.value)}</span>
		</x-node>
	    `)}
	</x-node>
    `;
}

/**
 * @typedef {{kind: "none"} | {kind: "some", comment: Comment}} CommentOnCall
 * @typedef {{kind: "call", call: FunctionCall, index: number, comment: CommentOnCall} | {kind: "comment", comment: Comment, index: number}} BodyRow
 */

/**
 * A body's items as rows: a comment goes with the call before it, and is a row of its own only
 * when no call comes before it. A row keeps its item's index in the body, from which its id is made.
 * @param {Body} body
 * @returns {BodyRow[]}
 */
function bodyRows(body) {
    return body.functionCalls.reduce((/** @type {BodyRow[]} */ rows, item, index) => {
	const previous = rows.at(-1);
	if (item.kind === "comment" && previous?.kind === "call" && previous.comment.kind === "none") {
	    return [...rows.slice(0, -1), {...previous, comment: {kind: "some", comment: item}}];
	}
	return [...rows, item.kind === "comment" ? {kind: "comment", comment: item, index} : {kind: "call", call: item, index, comment: {kind: "none"}}];
    }, []);
}

/**
 * A body's calls, each followed by the function literals it takes, and comments, as nodes in
 * its function literal's node.
 * @param {Body} body
 * @param {string} id the id of the body's function literal's node
 * @param {Selection} selection
 * @returns {TemplateResult[]}
 */
function viewBody(body, id, selection) {
    return bodyRows(body).flatMap((row) => row.kind === "comment"
	? [viewComment(row.comment, childId(id, row.index), selection)]
	: viewCall(row.call, row.comment, childId(id, row.index), selection));
}

/**
 * @param {Comment} comment
 * @param {string} id
 * @param {Selection} selection
 */
function viewComment(comment, id, selection) {
    return html`
	<x-node data-id=${id} ?selected=${isSelected(selection, id)} label=${nodeLabel("comment", comment.text)}>
	    <x-icon type="comment" slot="icon"></x-icon>
	    <x-inline-comment slot="label">${comment.text}</x-inline-comment>
	</x-node>
    `;
}

/**
 * @param {string | Value} part
 * @returns {part is FunctionLiteral}
 */
function isFunctionLiteral(part) {
    return !isString(part) && part.kind === "functionLiteral";
}

/**
 * A call in a body: a leaf, followed by the nodes of the function literals it takes. They follow
 * it at the same level rather than nesting in it, so a call taking a function adds no indentation.
 * A comment on the call is behind a button at its top right. (Its function literal's node offers to
 * add one.)
 * @param {FunctionCall} call
 * @param {CommentOnCall} comment
 * @param {string} id
 * @param {Selection} selection
 * @returns {TemplateResult[]}
 */
function viewCall(call, comment, id, selection) {
    return [
	html`
	    <x-node data-id=${id} ?selected=${isSelected(selection, id)} label=${nodeLabel("functionCall", textOfParts(call.parts))}>
		<x-icon type="functionCall" slot="icon"></x-icon>
		<span slot="label">${viewParts(call.parts)}</span>
		${comment.kind === "some" ? html`<x-comment slot="comment">${comment.comment.text}</x-comment>` : nothing}
	    </x-node>
	`,
	...call.parts.filter(isFunctionLiteral).map((fn, j) => viewFunctionLiteral(fn, false, childId(id, j), selection))
    ];
}

/**
 * The node a click landed on, unless it landed first on something that handles its own clicks: a
 * button, a popover, or the clamshell.
 * @param {Event} event
 * @returns {{kind: "none"} | {kind: "control"} | {kind: "node", node: XNode}}
 */
function clickedNode(event) {
    for (const target of event.composedPath()) {
	if (!(target instanceof HTMLElement)) {
	    continue;
	}
	if (target instanceof HTMLButtonElement || target.hasAttribute("popover") || target.hasAttribute("data-own-click")) {
	    return {kind: "control"};
	}
	if (isNode(target)) {
	    return {kind: "node", node: target};
	}
    }
    return {kind: "none"};
}

/**
 * @typedef {HTMLElement & {parent: boolean, open: boolean}} XNode
 */

/**
 * @param {EventTarget | null} target
 * @returns {target is XNode}
 */
function isNode(target) {
    return target instanceof HTMLElement && target.localName === "x-node";
}

/**
 * The node's parent node, if it has one.
 * @param {XNode} node
 * @returns {{kind: "none"} | {kind: "some", node: XNode}}
 */
function parentNode(node) {
    const parent = node.parentElement?.closest("x-node");
    return isNode(parent ?? null) ? {kind: "some", node: /** @type {XNode} */ (parent)} : {kind: "none"};
}

/**
 * @param {XNode} node
 * @param {XNode} parent
 * @returns {boolean}
 */
function isChildOf(node, parent) {
    const actual = parentNode(node);
    return actual.kind === "some" && actual.node === parent;
}

/**
 * Whether the node is shown: whether every node it is in is expanded.
 * @param {XNode} node
 * @returns {boolean}
 */
function isShown(node) {
    const parent = parentNode(node);
    return parent.kind === "none" || (parent.node.open && isShown(parent.node));
}

/**
 * The node's id, by which it is selected (see the views).
 * @param {XNode} node
 * @returns {string}
 */
function idOf(node) {
    const id = node.dataset.id;
    invariant(id !== undefined, "every node has an id");
    return /** @type {string} */ (id);
}

/**
 * How a click or Space selects: Shift selects a range, Ctrl (or Cmd) adds or removes one node.
 * @param {MouseEvent | KeyboardEvent} event
 * @returns {SelectMode}
 */
function selectMode(event) {
    return event.shiftKey ? "range" : event.ctrlKey || event.metaKey ? "toggle" : "only";
}

// The example function, as a tree whose nodes can be selected, several at once. It follows
// the WAI-ARIA tree view pattern. One tree item, the active one, is in the tab order, with the
// buttons in its row; the arrow keys move between the tree items shown, Right and Left also
// expanding and collapsing them, and Home and End go to the first and last.
//
// Selecting: a click selects a node, Ctrl- or Cmd-click adds or removes one, and Shift-click
// selects a range, in document order, so it takes in the nodes in collapsed ones too. From the
// keyboard, Space adds or removes the active node, Shift+Space selects a range to it, Shift+Up and
// Shift+Down move and extend the range, and Ctrl+A (or Cmd+A) selects every node. Escape clears
// the selection.
customElements.define("x-example", class extends LitElement {
    static properties = {
	selection: {state: true}
    }

    constructor() {
	super();
	/** @type {Selection} */
	this.selection = emptySelection;
	/** The tree item in the tab order. @type {{kind: "none"} | {kind: "some", node: XNode}} */
	this.active = {kind: "none"};
	this.addEventListener("click", (event) => this.onClick(event));
	this.addEventListener("keydown", (event) => this.onKeyDown(event));
	// Shift- and Ctrl-clicks select nodes, not text.
	this.addEventListener("mousedown", (event) => {
	    if ((event.shiftKey || event.ctrlKey || event.metaKey) && clickedNode(event).kind === "node") {
		event.preventDefault();
	    }
	});
    }

    connectedCallback() {
	super.connectedCallback();
	this.setAttribute("role", "tree");
	this.setAttribute("aria-multiselectable", "true");
	this.setAttribute("aria-label", "Function");
    }

    firstUpdated() {
	const first = this.shownNodes()[0];
	if (first !== undefined) {
	    this.activate(first, false);
	}
    }

    // A button rendered in the active row since, such as Add comment, joins the tab order too.
    updated() {
	if (this.active.kind === "some") {
	    setTabbable(this.active.node, true);
	}
    }

    /** @returns {readonly string[]} every node's id, in document order, for selecting ranges and all */
    order() {
	return [...this.querySelectorAll("x-node")].filter(isNode).map(idOf);
    }

    /** @returns {XNode[]} the nodes shown, in document order */
    shownNodes() {
	return [...this.querySelectorAll("x-node")].filter(isNode).filter(isShown);
    }

    /**
     * Makes the node the active tree item, the one in the tab order with its row's buttons, and
     * focuses it if asked to.
     * @param {XNode} node
     * @param {boolean} focus
     */
    activate(node, focus) {
	if (this.active.kind === "some" && this.active.node !== node) {
	    setTabbable(this.active.node, false);
	}
	this.active = {kind: "some", node};
	setTabbable(node, true);
	if (focus) {
	    node.focus();
	}
    }

    /** After a node collapses, makes the active item one that is still shown. */
    keepActiveShown() {
	if (this.active.kind === "some" && !isShown(this.active.node)) {
	    let node = this.active.node;
	    while (!isShown(node)) {
		const parent = parentNode(node);
		if (parent.kind === "none") {
		    break;
		}
		node = parent.node;
	    }
	    this.activate(node, this.contains(document.activeElement));
	}
    }

    /** @param {MouseEvent} event */
    onClick(event) {
	const clicked = clickedNode(event);
	if (clicked.kind === "node") {
	    this.activate(clicked.node, true);
	    this.selection = select(this.selection, this.order(), idOf(clicked.node), selectMode(event));
	}
	this.keepActiveShown();
    }

    /** @param {KeyboardEvent} event */
    onKeyDown(event) {
	// Only keys pressed on a tree item: its row's buttons handle their own.
	const node = event.target;
	if (!isNode(node)) {
	    return;
	}
	const shown = this.shownNodes();
	const index = shown.indexOf(node);
	/** @param {XNode | undefined} next */
	const moveTo = (next) => {
	    if (next !== undefined) {
		this.activate(next, true);
	    }
	};
	switch (event.key) {
	    case "ArrowDown":
	    case "ArrowUp": {
		const next = shown[index + (event.key === "ArrowDown" ? 1 : -1)];
		moveTo(next);
		if (event.shiftKey && next !== undefined) {
		    // Extend the range from the node left, if there is no anchor yet.
		    /** @type {Selection} */
		    const from = this.selection.anchor.kind === "none"
			? {...this.selection, anchor: {kind: "some", id: idOf(node)}}
			: this.selection;
		    this.selection = select(from, this.order(), idOf(next), "range");
		}
		break;
	    }
	    case "ArrowRight":
		if (node.parent && !node.open) {
		    node.open = true;
		} else if (node.parent) {
		    moveTo(shown.slice(index + 1).find((other) => isChildOf(other, node)));
		}
		break;
	    case "ArrowLeft": {
		if (node.parent && node.open) {
		    node.open = false;
		} else {
		    const parent = parentNode(node);
		    moveTo(parent.kind === "some" ? parent.node : undefined);
		}
		break;
	    }
	    case "Home":
		moveTo(shown[0]);
		break;
	    case "End":
		moveTo(shown.at(-1));
		break;
	    case " ":
		this.selection = select(this.selection, this.order(), idOf(node), event.shiftKey ? "range" : "toggle");
		break;
	    case "a":
		if (!(event.ctrlKey || event.metaKey)) {
		    return;
		}
		this.selection = Object.freeze({ids: Object.freeze(this.order()), anchor: this.selection.anchor});
		break;
	    case "Escape":
		this.selection = emptySelection;
		break;
	    default:
		return;
	}
	event.preventDefault();
    }

    // Render into light DOM, so the page's styles reach the tree.
    createRenderRoot() {
	return this;
    }
    render() {
	return viewFunctionLiteral(example, true, rootId, this.selection);
    }
});

/**
 * Puts the node, and the buttons in its row, in the tab order or takes them out of it.
 * @param {XNode} node
 * @param {boolean} tabbable
 */
function setTabbable(node, tabbable) {
    node.tabIndex = tabbable ? 0 : -1;
    for (const button of node.querySelectorAll(":scope > x-context-menu > x-context-menu-action, :scope > x-comment")) {
	/** @type {HTMLElement & {tabbable: boolean}} */ (button).tabbable = tabbable;
    }
}
