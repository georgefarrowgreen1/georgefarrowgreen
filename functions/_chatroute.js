// @ts-check
// How Chat's API checks its routes (functions/_routes.js): signed in by Chat's bearer token (requireUser: 401; with
// { with: { inflight: false } } or a function of the request giving that, a request that isn't Chat being used), shown it's you in the last 10 minutes
// (requireFresh: 403), from Chat's own pages where a route says (sameOrigin), and a body as Chat reads one (JSON of
// at most MAX_JSON: 400, 413). The site's admin is checked by its own guard (functions/api/pigeon requireAdmin).
import { requireUser, requireFresh, body } from "./_pigeon.js";
import { sameOrigin } from "./_account.js";
import { routes } from "./_routes.js";

// (functions, so a module that's part of an import ring can declare its routes as it loads: functions/_routes.js)
/** @returns {import("./_routes.js").Guards} */
export function chatGuards() {
  return {
    origin: sameOrigin,
    session: (ctx, spec) => requireUser(ctx.request, ctx.env, /** @type {any} */ (typeof spec.with === "function" ? spec.with(ctx) : spec.with)),
    fresh: (u) => requireFresh(u),
    read: (request, limit) => (limit === undefined ? body(request) : body(request, limit)),
  };
}
/**
 * A route of Chat's, declared (functions/_routes.js).
 * @param {import("./_routes.js").RouteSpec} spec
 * @param {(ctx: import("./_routes.js").Handed<any>, ...rest: any[]) => Promise<Response> | Response} handler
 * @returns {import("./_routes.js").Route}
 */
export function chatRoute(spec, handler) { return routes(chatGuards())(spec, handler); }
