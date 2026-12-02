
/**
 * Throws if cond is false. TypeScript narrows types after it, as it would after an if.
 * @param {boolean} cond
 * @param {string} errMsg
 * @returns {asserts cond}
 */
export function invariant(cond, errMsg) {
    if(!cond) {
	throw new Error(errMsg);
    }
}

/**
 * @template T
 * @param {T | undefined} value
 * @returns {value is T}
 */
export function isDefined(value) {
    return typeof value !== "undefined";
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export function isString(value) {
    return typeof value === "string";
}

/**
 * Looks up key in dict, falling back to defaultValue; throws if neither has a value.
 * @template T
 * @param {Record<string, T>} dict
 * @param {string} key
 * @param {T} [defaultValue]
 * @returns {T}
 */
export function safeGet(dict, key, defaultValue) {
    const valueFromDict = dict[key];
    const value = isDefined(valueFromDict) ? valueFromDict : defaultValue;
    invariant(isDefined(value), `Key ${key} not found in dictionary and default not provided`);
    return value;
}
