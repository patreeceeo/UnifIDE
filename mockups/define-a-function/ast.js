import {invariant, isString} from "./utils.js";

/**
 * @typedef {{kind: "reference", name: string}} Reference
 * @typedef {{kind: "stringLiteral", value: string}} StringLiteral
 * @typedef {{kind: "slot", value: Value}} Slot
 * @typedef {{kind: "namedSlot", name: string, value: Value}} NamedSlot
 * @typedef {{kind: "mapLiteral", parts: (string | Slot | NamedSlot)[]}} MapLiteral
 * @typedef {{kind: "functionCall", parts: (string | Value)[]}} FunctionCall
 * @typedef {{kind: "functionLiteral", imports: ImportedModule[], intermediates: NamedSlot[], body: Body}} FunctionLiteral
 * @typedef {{kind: "taggedUnion", name: string, variants: MapLiteral[]}} TaggedUnion
 * @typedef {{kind: "importedModule", moduleId: string, imports: (MapLiteral | TaggedUnion)[]}} ImportedModule
 * @typedef {{kind: "comment", text: string}} Comment
 * @typedef {{kind: "body", functionCalls: (FunctionCall | Comment)[]}} Body
 *
 * @typedef {Reference | StringLiteral | MapLiteral | FunctionCall | FunctionLiteral} Value
 * @typedef {Value | Slot | NamedSlot | TaggedUnion | ImportedModule | Comment | Body} Node
 */

/**
 * @param {Node} value
 * @returns {value is Value}
 */
function isValue(value) {
    return ["reference", "stringLiteral", "mapLiteral", "functionCall", "functionLiteral"].includes(value.kind);
}

/**
 * @param {Node} node
 * @param {string} kind
 * @returns {boolean}
 */
function isKind(node, kind) {
    return node.kind === kind;
}

/**
 * @template {string} K
 * @template {object} F
 * @param {K} kind
 * @param {F} fields
 * @returns {Readonly<F & {kind: K}>}
 */
function node(kind, fields) {
    invariant(isString(kind), "kind must be a string");
    return Object.freeze({
	...fields,
	kind
    });
}

/**
 * @param {ImportedModule[]} importedModules
 * @param {NamedSlot[]} intermediates
 * @param {Body} body
 * @returns {FunctionLiteral}
 */
export function functionLiteral(importedModules, intermediates, body) {
    invariant(importedModules.every((m) => isKind(m, "importedModule")), "invalid imported modules");
    invariant(intermediates.every((i) => isKind(i, "namedSlot")), "invalid intermediates");
    invariant(isKind(body, "body"), "invalid body");
    return node("functionLiteral", {
	imports: importedModules,
	intermediates,
	body
    });
}

/**
 * @param {string} moduleId
 * @param {(MapLiteral | TaggedUnion)[]} importedValueIds
 * @returns {ImportedModule}
 */
export function importedModule(moduleId, ...importedValueIds) {
    invariant(isString(moduleId), "moduleId should be a string");
    invariant(importedValueIds.every((id) => isKind(id, "mapLiteral") || isKind(id, "taggedUnion")), "invalid imported values ids");
    return node("importedModule", {
	moduleId,
	imports: importedValueIds
    });
}

/**
 * @param {(string | Slot | NamedSlot)[]} parts
 * @returns {MapLiteral}
 */
export function mapLiteral(...parts) {
    invariant(parts.every((p) => isString(p) || isKind(p, "slot") || isKind(p, "namedSlot")), "invalid parts");
    return node("mapLiteral", {
	parts
    });
}

/**
 * @param {string} name
 * @param {Value} value
 * @returns {NamedSlot}
 */
export function namedSlot(name, value) {
    invariant(isString(name), "name must be a string");
    invariant(isValue(value), "invalid value");
    return node("namedSlot", {
	name,
	value
    });
}

/**
 * @param {Value} value
 * @returns {Slot}
 */
export function slot(value) {
    invariant(isValue(value), "invalid value");
    return node("slot", {
	value
    });
}

/**
 * @param {string} name
 * @returns {Reference}
 */
export function reference(name) {
    invariant(isString(name), "name must be a string");
    return node("reference", {
	name
    });
}

/**
 * @param {string} value
 * @returns {StringLiteral}
 */
export function stringLiteral(value) {
    invariant(isString(value), "value must be a string");
    return node("stringLiteral", {
	value
    });
}

/**
 * A tagged union, as imported: its name, and the signature of each variant.
 * Using a variant is an ordinary function call, e.g. functionCall("Ok", value).
 * @param {string} name
 * @param {MapLiteral[]} variants
 * @returns {TaggedUnion}
 */
export function taggedUnion(name, ...variants) {
    invariant(isString(name), "name must be a string");
    invariant(variants.every((v) => isKind(v, "mapLiteral")), "invalid variants");
    return node("taggedUnion", {
	name,
	variants
    });
}

/**
 * A comment on the function call before it in the body.
 * @param {string} text
 * @returns {Comment}
 */
export function comment(text) {
    invariant(isString(text), "text must be a string");
    return node("comment", {
	text
    });
}

/**
 * @param {(FunctionCall | Comment)[]} functionCalls
 * @returns {Body}
 */
export function body(...functionCalls) {
    invariant(functionCalls.every((c) => isKind(c, "functionCall") || isKind(c, "comment")), "body can only contain function calls and comments");
    return node("body", {
	functionCalls
    });
}

/**
 * @param {(string | Value)[]} parts
 * @returns {FunctionCall}
 */
export function functionCall(...parts) {
    invariant(parts.every((p) => isString(p) || isValue(p)), "invalid function call parts");
    return node("functionCall", {
	parts
    });
}
