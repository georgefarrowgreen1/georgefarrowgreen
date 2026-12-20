// @ts-check
// How the site's own single-file routes (functions/api/*.js: the home page's words, its photos, its contact form)
// check theirs (functions/_routes.js): the site's owner (functions/_auth.js requireOwner: a change from the site's own
// pages, by an owner who's shown it's them lately; with write: false, a look), a body as the account's API reads one,
// and a refusal answered as these pages always have (failed: { error, field }).
import { requireOwner, failed } from "./_auth.js";
import { body } from "./_accountapi.js";
import { routes } from "./_routes.js";

// (functions, so a module that's part of an import ring can declare its routes as it loads: functions/_routes.js)
/** @returns {import("./_routes.js").Guards} */
export function siteGuards() {
  return {
    owner: ({ request, env }, spec) => requireOwner(request, env, spec.write !== false),
    read: (request, limit) => (limit === undefined ? body(request) : body(request, limit)),
    fail: failed,
  };
}
/**
 * A single-file route of the site's, declared (functions/_routes.js).
 * @param {import("./_routes.js").RouteSpec} spec
 * @param {(ctx: import("./_routes.js").Handed<any>, ...rest: any[]) => Promise<Response> | Response} handler
 * @returns {import("./_routes.js").Route}
 */
export function siteRoute(spec, handler) { return routes(siteGuards())(spec, handler); }
