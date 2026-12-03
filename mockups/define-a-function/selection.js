// Which nodes are selected: data kept apart from the AST. A node is identified by its path from
// the module: the steps into the AST that lead to what it shows, e.g. "module/2/0/1" is item 1 of
// the body of the first function literal taken by item 2 of the module's body, and
// "module/imports/0/3" is value 3 imported from the module's first imported module.

/**
 * @typedef {{kind: "none"} | {kind: "some", id: string}} Anchor
 * @typedef {{ids: readonly string[], anchor: Anchor}} Selection
 * @typedef {"only" | "toggle" | "range"} SelectMode
 */

/** @type {Selection} */
export const emptySelection = Object.freeze({ids: Object.freeze([]), anchor: Object.freeze({kind: "none"})});

/** The id of the module's node, from which every other id is made. */
export const rootId = "module";

/**
 * The id of the node a step into the node `path` leads to: an index, of a body item, a function
 * literal a call takes, an imported module or value, or an intermediate; or a name, of a part,
 * such as "imports".
 * @param {string} path
 * @param {number | string} step
 * @returns {string}
 */
export function childId(path, step) {
    return `${path}/${step}`;
}

/**
 * The selection after clicking the node `id`: "only" selects just it; "toggle" adds or removes it;
 * "range" selects the nodes from the anchor, the last node clicked without "range", to it, in
 * `order`. The ids stay in `order`.
 * @param {Selection} selection
 * @param {readonly string[]} order every node's id, in document order
 * @param {string} id
 * @param {SelectMode} mode
 * @returns {Selection}
 */
export function select(selection, order, id, mode) {
    const anchor = /** @type {Anchor} */ (Object.freeze({kind: "some", id}));
    switch (mode) {
	case "only":
	    return Object.freeze({ids: Object.freeze([id]), anchor});
	case "toggle": {
	    const ids = selection.ids.includes(id) ? selection.ids.filter((other) => other !== id) : [...selection.ids, id];
	    return Object.freeze({ids: Object.freeze(order.filter((other) => ids.includes(other))), anchor});
	}
	case "range": {
	    if (selection.anchor.kind === "none") {
		return select(selection, order, id, "only");
	    }
	    const [from, to] = [order.indexOf(selection.anchor.id), order.indexOf(id)].sort((a, b) => a - b);
	    return Object.freeze({ids: Object.freeze(order.slice(from, to + 1)), anchor: selection.anchor});
	}
    }
}
