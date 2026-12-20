// @ts-check
// The API's routes, each declared with who may ask (access), where from (origin), and what it takes (its body: the most
// bytes, and its schema: functions/_validate.js), checked here before its handler runs, which is handed who's asking
// (user) and the body, read and checked. Every API route is declared (the unit test routes.test.mjs lists them all and
// fails on one that isn't), so a new one is never open by default.
//
// access:
//   public   anyone (a handler may still look for a sign-in of its own, to say more to someone signed in)
//   session  signed in (each app's own way: the site's cookie, or Chat's bearer token)
//   fresh    signed in, and shown it's you in the last 10 minutes (after the body's read, as every such route has it)
//   owner    the site's owner (functions/_auth.js requireOwner)
//   admin    the site's admin (functions/api/pigeon requireAdmin): write, a change; look, figures only
//   hub      InFlite's hub, by its key (X-Hub-Ok, set only for the hub's key: functions/_middleware.js)
//   server   another Worker or job, by a key of its own (Mail's, the scheduled jobs', Hive's)
//
// Each module makes its own route() with its guards (routes()): how its app checks each access level, where its
// requests may come from, and how it reads a body, so each answers exactly as it did, in the same order: origin, access,
// the route's own guard (an app's owner header), the body (unless lazy: read when the handler asks, for a handler that
// does something first, as a rate limit), then freshness.
// own: the handler still checks access itself, as declared, for a reason given (a check the layer can't make in the
// same order or words): the layer checks only the origin, and the body if declared.

import { problem } from "./_validate.js";
import { HttpError } from "./_http.js";

/** @typedef {"public" | "session" | "fresh" | "owner" | "admin" | "hub" | "server"} Access */
/** @typedef {import("./_validate.js").Schema<any>} AnySchema */
/**
 * A request as a route's handed it (the dispatcher's own fields, as id, kept).
 * @typedef {{ request: Request, env: any, waitUntil: (work: Promise<unknown>) => void, [k: string]: any }} Context
 */
/**
 * @typedef {object} BodySpec
 * @property {number} [limit] the most bytes (the module's reader's own default if not said)
 * @property {AnySchema} [schema] what it must be (else 400, schemaError)
 * @property {boolean} [lazy] read when the handler asks (readBody()), not before it runs
 * @property {boolean} [optional] one that can't be read is {}, as a handler's `.catch(() => ({}))` had it
 */
/**
 * @typedef {object} RouteSpec
 * @property {Access} access
 * @property {boolean | ((request: Request, env: any) => void)} [origin] only from the app's own pages: the module's
 *   check (true) or this one; checked first
 * @property {boolean} [deleting] an account being deleted is let in (its own page, to keep it)
 * @property {boolean} [write] admin: a change
 * @property {boolean} [look] admin: the figures only, or a picture
 * @property {Record<string, unknown> | ((ctx: Context) => Record<string, unknown>)} [with] what else the module's guard
 *   for this access level is told (its options), or how to work them out from the request
 * @property {(ctx: Context & { user: any }) => unknown} [guard] a check of the route's own, after access, before the body
 * @property {BodySpec} [body]
 * @property {string} [own] the handler checks access itself, as declared: why
 */
/**
 * How a module checks each access level, and reads a body. Each guard throws (an HttpError) to refuse, or gives who's
 * asking.
 * @typedef {object} Guards
 * @property {(request: Request, env: any) => void} [origin]
 * @property {(ctx: Context, spec: RouteSpec) => unknown} [session]
 * @property {(user: any, ctx: Context, spec: RouteSpec) => void} [fresh]
 * @property {(ctx: Context, spec: RouteSpec) => unknown} [owner]
 * @property {(ctx: Context, spec: RouteSpec) => unknown} [admin]
 * @property {(ctx: Context, spec: RouteSpec) => unknown} [hub]
 * @property {(ctx: Context, spec: RouteSpec) => unknown} [server]
 * @property {(request: Request, limit?: number) => Promise<unknown>} [read]
 * @property {(message: string) => Error} [schemaError] a body its schema refuses (default: 400, "Bad request.")
 * @property {(e: unknown) => Response} [fail] the answer for a refusal, for a module with no dispatcher to make it
 */
/**
 * What a handler's handed: the request's context, who's asking (null for public), the body (read and checked), and
 * readBody() for one that's lazy.
 * @template B
 * @typedef {Context & { user: any, body: B, readBody: () => Promise<B> }} Handed
 */
/**
 * @typedef {((ctx: Context, ...rest: any[]) => Promise<Response>) & { spec: RouteSpec }} Route
 */

// (functions, not constants, here and in each module's guards, as modules that import each other in a ring declare
// their routes as they load, before the ring's other modules have run: a function's there from the start)
/** @returns {readonly Access[]} */
export function accessLevels() { return ["public", "session", "fresh", "owner", "admin", "hub", "server"]; }

/**
 * A module's route(): declare(spec, handler) with its guards.
 * @param {Guards} guards
 */
export function routes(guards) {
  /**
   * @template [B=any]
   * @param {RouteSpec & { body?: BodySpec & { schema?: import("./_validate.js").Schema<B> } }} spec
   * @param {(ctx: Handed<B>, ...rest: any[]) => Promise<Response> | Response} handler
   * @returns {Route}
   */
  return (spec, handler) => declare(spec, handler, guards);
}

/**
 * @param {RouteSpec} spec
 * @param {(ctx: any, ...rest: any[]) => Promise<Response> | Response} handler
 * @param {Guards} guards
 * @returns {Route}
 */
export function declare(spec, handler, guards) {
  if (!accessLevels().includes(spec.access)) throw new Error(`Unknown access: ${spec.access}`);
  const level = spec.access === "fresh" ? "session" : spec.access;
  if (level !== "public" && !spec.own && !guards[level]) throw new Error(`No guard for ${spec.access}`);
  if (spec.access === "fresh" && !spec.own && !guards.fresh) throw new Error("No guard for fresh");
  if (spec.origin === true && !guards.origin) throw new Error("No origin check");
  if (spec.body && !guards.read) throw new Error("No body reader");
  /** @param {Context} ctx @param {any[]} rest */
  const run = async (ctx, ...rest) => {
    let user = null, body;
    /** @type {Promise<unknown> | null} */
    let reading = null;
    const readBody = () => (reading ||= readOf(spec, guards, ctx.request));
    try {
      const { request, env } = ctx;
      if (spec.origin) (spec.origin === true ? /** @type {NonNullable<Guards["origin"]>} */ (guards.origin) : spec.origin)(request, env);
      if (level !== "public" && !spec.own) user = await /** @type {NonNullable<Guards["session"]>} */ (guards[level])(ctx, spec);
      if (spec.guard) await spec.guard({ ...ctx, user });
      if (spec.body && !spec.body.lazy) body = await readBody();
      if (spec.access === "fresh" && !spec.own) /** @type {NonNullable<Guards["fresh"]>} */ (guards.fresh)(user, ctx, spec);
    } catch (e) {
      if (guards.fail) return guards.fail(e);
      throw e;
    }
    return handler({ ...ctx, user, body, readBody }, ...rest);
  };
  return Object.assign(run, { spec });
}

/**
 * The body, read by the module's reader and checked by its schema.
 * @param {RouteSpec} spec
 * @param {Guards} guards
 * @param {Request} request
 * @returns {Promise<unknown>}
 */
async function readOf(spec, guards, request) {
  const b = /** @type {BodySpec} */ (spec.body), read = /** @type {NonNullable<Guards["read"]>} */ (guards.read);
  let value;
  try { value = await (b.limit === undefined ? read(request) : read(request, b.limit)); }
  catch (e) { if (b.optional) return {}; throw e; }
  const wrong = b.schema ? problem(b.schema, value) : null;
  if (wrong) {
    if (b.optional) return {};
    throw guards.schemaError ? guards.schemaError(wrong) : new HttpError(400, "Bad request.");
  }
  return value;
}

/**
 * A route made from another (a wrapper that logs, or picks by host), keeping its declaration.
 * @param {Route} inner
 * @param {(ctx: any, ...rest: any[]) => Promise<Response>} outer
 * @returns {Route}
 */
export function wrapRoute(inner, outer) {
  return Object.assign(outer, { spec: inner.spec });
}

/**
 * A route table's declarations, for the unit test and the docs: "METHOD path" → its spec (null: not declared).
 * @param {Record<string, unknown>} table
 * @returns {Record<string, RouteSpec | null>}
 */
export function specsOf(table) {
  return Object.fromEntries(Object.entries(table).map(([k, fn]) => [k, /** @type {any} */ (fn)?.spec || null]));
}
