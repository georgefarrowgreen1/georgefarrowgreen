// @ts-check
// A tiny validator for request bodies (functions/_routes.js): each schema checks a value and is, from its JSDoc, the
// type of what it lets through (Infer), so a route's body schema is its handler's body type too.
//   v.object({ email: v.string({ max: 320 }), app: v.optional(v.oneOf(["weather", "fitness"])) })
// Covered: type, required or optional (and null), a string's length (and a pattern), a number's range (and whole
// numbers), one of a set of values, arrays (of at most so many), and nested objects. An object lets fields it doesn't
// name through, untouched, unless it says otherwise (extra: "reject"): rejecting them would refuse requests that work.
// v.unknown(): a field the handler checks itself (in its own words, at its own moment), named here for the type only.

/**
 * A check of a value: null when it passes, else what's wrong with it (path: where in the body).
 * @template T
 * @typedef {object} Schema
 * @property {string} kind
 * @property {(value: unknown, path: string) => string | null} test
 * @property {boolean} [optional] (a field that may be left out)
 * @property {T} [_type] (the type it lets through: never set, there for Infer)
 */
/**
 * The type a schema lets through.
 * @template S
 * @typedef {S extends Schema<infer T> ? T : never} Infer
 */
/**
 * An object's type from its fields' schemas: those that are optional, optional.
 * @template {Record<string, Schema<any>>} F
 * @typedef {{ [K in keyof F as F[K] extends { optional: true } ? never : K]: Infer<F[K]> } & { [K in keyof F as F[K] extends { optional: true } ? K : never]?: Infer<F[K]> }} Fields
 */

const at = /** @param {string} path */ (path) => path || "the body";
const kindOf = /** @param {unknown} x */ (x) => (x === null ? "null" : Array.isArray(x) ? "an array" : typeof x);
const isObject = /** @param {unknown} x @returns {x is Record<string, unknown>} */ (x) => !!x && typeof x === "object" && !Array.isArray(x);

/** @returns {Schema<unknown> & { optional: true }} */
const unknown = () => ({ kind: "unknown", optional: true, test: () => null });

/**
 * @param {{ min?: number, max?: number, pattern?: RegExp }} [o] length in characters
 * @returns {Schema<string>}
 */
const string = ({ min = 0, max = Infinity, pattern } = {}) => ({ kind: "string", test: (x, path) =>
  typeof x !== "string" ? `${at(path)} should be a string, not ${kindOf(x)}`
  : x.length < min ? `${at(path)} should be at least ${min} characters`
  : x.length > max ? `${at(path)} should be at most ${max} characters`
  : pattern && !pattern.test(x) ? `${at(path)} isn't in the right form` : null });

/**
 * @param {{ min?: number, max?: number, integer?: boolean }} [o]
 * @returns {Schema<number>}
 */
const number = ({ min = -Infinity, max = Infinity, integer = false } = {}) => ({ kind: "number", test: (x, path) =>
  typeof x !== "number" || !Number.isFinite(x) ? `${at(path)} should be a number`
  : integer && !Number.isInteger(x) ? `${at(path)} should be a whole number`
  : x < min || x > max ? `${at(path)} should be from ${min} to ${max}` : null });

/** @returns {Schema<boolean>} */
const boolean = () => ({ kind: "boolean", test: (x, path) => (typeof x === "boolean" ? null : `${at(path)} should be true or false`) });

/**
 * One of these values (an enum).
 * @template {string | number | boolean | null} const T
 * @param {readonly T[]} values
 * @returns {Schema<T>}
 */
const oneOf = (values) => ({ kind: "oneOf", test: (x, path) => (values.includes(/** @type {T} */ (x)) ? null : `${at(path)} should be one of ${values.map((x) => JSON.stringify(x)).join(", ")}`) });

/**
 * @template T
 * @param {Schema<T>} item
 * @param {{ max?: number }} [o] how many at most
 * @returns {Schema<T[]>}
 */
const array = (item, { max = Infinity } = {}) => ({ kind: "array", test: (x, path) => {
  if (!Array.isArray(x)) return `${at(path)} should be an array, not ${kindOf(x)}`;
  if (x.length > max) return `${at(path)} should have at most ${max} items`;
  for (let i = 0; i < x.length; i++) { const e = item.test(x[i], `${path}[${i}]`); if (e) return e; }
  return null;
} });

/**
 * An object with these fields (extra: what of fields it doesn't name; "allow", as every handler's had them till now).
 * @template {Record<string, Schema<any>>} F
 * @param {F} fields
 * @param {{ extra?: "allow" | "reject" }} [o]
 * @returns {Schema<Fields<F> & Record<string, unknown>> & { fields: F }}
 */
const object = (fields, { extra = "allow" } = {}) => ({ kind: "object", fields, test: (x, path) => {
  if (!isObject(x)) return `${at(path)} should be an object, not ${kindOf(x)}`;
  for (const [k, s] of Object.entries(fields)) {
    const p = path ? `${path}.${k}` : k;
    if (x[k] === undefined) { if (s.optional) continue; return `${p} is missing`; }
    const e = s.test(x[k], p); if (e) return e;
  }
  if (extra === "reject") for (const k of Object.keys(x)) if (!Object.hasOwn(fields, k)) return `${path ? `${path}.${k}` : k} isn't a field this takes`;
  return null;
} });

/**
 * A field that may be left out.
 * @template T
 * @param {Schema<T>} s
 * @returns {Schema<T | undefined> & { optional: true }}
 */
const optional = (s) => ({ ...s, optional: true, test: (x, path) => (x === undefined ? null : s.test(x, path)) });

/**
 * @template T
 * @param {Schema<T>} s
 * @returns {Schema<T | null>}
 */
const nullable = (s) => ({ ...s, test: (x, path) => (x === null ? null : s.test(x, path)) });

export const v = { unknown, string, number, boolean, oneOf, array, object, optional, nullable };

/**
 * What's wrong with a value, by a schema: null if nothing.
 * @param {Schema<unknown>} schema
 * @param {unknown} value
 * @returns {string | null}
 */
export function problem(schema, value) {
  return schema.test(value, "");
}
