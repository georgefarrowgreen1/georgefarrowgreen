import { routineTick } from "../../_hive-routines.js";
// InFlite Today's turn for the site's scheduler (workers/ticker, every 5 minutes, with its secret): the morning
// notifications that are due (functions/_todaymorning.js morningTick). At the site's own address only, as the other
// apps' scheduled turns are (not under /api/account, whose API answers only at the account's own); and at localhost for
// the tests (APPS_SITE set, as it is only there).
//   POST /api/today/tick
import { schemaContext } from "../../_schema.js";
import { tickHost } from "../../_sites.js";
import { json } from "../../_accountapi.js";
import { tickAuthOk } from "../../_notify.js";
import { HttpError, logError } from "../../_pigeon.js";
import { reminderTick } from "../../_actiontick.js";
import { wakeNotices } from "../../_notice-state.js";
import { morningTick } from "../../_todaymorning.js";
import { rideWatchTick } from "../../_hive-ride-watchdog.js";
import { routes } from "../../_routes.js";

// (the scheduler's, by its secret)
const route = routes({ server: ({ request, env }) => tickAuthOk(request, env) });
export const ROUTES = {
  "POST tick": route({ access: "server" }, async (ctx) => {
    const { env } = ctx;
    // (what Markets fetches for everyone is written down after the answer's gone, and the dividends it asks for in the
    // background aren't dropped: its waitUntil, carried with the environment, as Markets' own router does)
    const use={...env,waitUntil:p=>ctx.waitUntil(p)},t=Date.now();
    const [morning,reminders,rides]=await Promise.all([
      morningTick(use,t),reminderTick(use,t).catch(e=>{console.error("reminder tick",e?.message);return {error:true}}),
      rideWatchTick(use,t).catch(()=>({errors:1})),
      wakeNotices(use,t).catch(()=>console.error("Notification reminder check failed.")),
      routineTick(use,t).catch(()=>console.error("Hive routine check failed.")),
    ]);
    if (rides.errors) console.error("Hive ride watch could not complete a check.");
    return json({...morning,reminders,rides});
  }),
};

export async function onRequest(context) {
  const ctx = schemaContext(context);
  const { request, env } = ctx, url = new URL(request.url), parts = [].concat(ctx.params?.path || []);
  const here = tickHost(url.hostname, env) || (url.hostname === "localhost" && !!env.APPS_SITE);
  const route = ROUTES[`${request.method} ${parts.join("/")}`];
  if (!here || !route) return json({ error: "Not found." }, 404);
  try {
    return await route(ctx);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    const code = await logError(env, "today tick", e);
    return json({ error: "Something went wrong on our side. Try again in a moment.", code }, 500);
  }
}
