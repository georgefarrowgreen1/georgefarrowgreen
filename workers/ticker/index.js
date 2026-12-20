// The site's scheduler: Cloudflare runs this every 5 minutes (wrangler.toml's crons) and it asks for Chat's and
// Weather's notification jobs (as GitHub's schedule, .github/workflows, does but can't be relied on to: it runs hours
// late), for Fitness's look at Garmin Connect, Markets' alerts and InFlite Today's morning notification (which only this
// asks for: while it's on, Weather's briefing and Fitness's reminder aren't sent for that account, so it mustn't stop).
// Each job keeps itself to one run at a time, so the two schedulers, and the apps' own traffic, never double up.
// Its secrets are the jobs' own: wrangler secret put INFLIGHT_TICK_SECRET (and WEATHER_TICK_SECRET, if it's different).
// It's status.inflite.ai's checker too: each address asked for as a phone would ask (functions/_statuslist.js), how
// each job went, and the lot handed to the site (/api/status/report, functions/_status.js), which keeps them.
// (the site's address past the custom domains' bot checks: the inflite-apps Worker's workers.dev address, as the
// ticker's TICK_SITE says (wrangler.toml))
import { API_PROBES } from "../../functions/_monitorlist.js";
import { probeApi } from "./api-probe.js";
import { STATUS_SERVICES, SLOW_MS, statusVersion } from "../../functions/_statuslist.js";

const APPS_SITE = "https://inflite-apps.georgefarrowgreen.workers.dev";

// One address, asked for as a phone would (GET, ten seconds): → { id, s: ok | warn (slow) | down | none (a bot check
// stood in the way, so it couldn't be told), ms, why, version }
export async function probe(svc) {
  const t0 = Date.now();
  try {
    const r = await fetch(svc.probe, { headers: { "User-Agent": "InFlite-Status/1 (+https://status.inflite.ai)", Accept: "application/json, text/html" }, redirect: "manual", signal: AbortSignal.timeout(10000) });
    const ms = Date.now() - t0, type = r.headers.get("content-type") || "";
    if (r.headers.get("cf-mitigated") === "challenge" || (r.status === 403 && type.includes("html"))) { await r.body?.cancel(); return { id: svc.id, s: "none", ms, why: "bot check" }; }
    const versionEndpoint = new URL(svc.probe).pathname === "/version";
    const fine = r.ok || (!versionEndpoint && r.status >= 300 && r.status < 400);
    let version = null;
    if (r.ok && type.includes("json")) {
      const j = await r.json().catch(() => null);
      version = statusVersion(j?.app) || statusVersion(j?.build);
    } else await r.body?.cancel();
    if (versionEndpoint && r.ok && !version) return {id:svc.id, s:"down", ms, why:"Invalid version response", version:null};
    return { id: svc.id, s: !fine ? "down" : ms > SLOW_MS ? "warn" : "ok", ms, why: fine ? null : `HTTP ${r.status}`, version };
  } catch (e) {
    return { id: svc.id, s: "down", ms: null, why: e?.name === "TimeoutError" ? "no answer in 10 s" : "unreachable" };
  }
}

export default {
  async scheduled(event, env) {
    const SITE = env.TICK_SITE || APPS_SITE;
    // (the site asked through the APPS service binding (wrangler.toml), straight to the inflite-apps Worker: a plain
    // fetch of its workers.dev address from a Worker on the same account is answered 404 by Cloudflare before it gets
    // there, so every job and every report went nowhere. The same address in the URL, so its TICK_HOST check still holds)
    const site = env.APPS?.fetch ? (url, init) => env.APPS.fetch(url, init) : (url, init) => fetch(url, init);
    // (each job: { path, ok, ms }, having said why in the log where it didn't go (wrangler.toml's [observability]))
    const ask = async (path, secret) => {
      if (!secret) { console.error(path, "no secret set"); return { path, ok: false, ms: null }; }
      const t0 = Date.now();
      try {
        const r = await site(SITE + path, { method: "POST", redirect: "manual", headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(55000) });
        await r.body?.cancel();
        if (r.ok) return { path, ok: true, ms: Date.now() - t0 };
        console.error(path, r.status);
      } catch { console.error(path, "request failed"); }
      return { path, ok: false, ms: Date.now() - t0 };
    };
    const [jobs, checks, apis] = await Promise.all([
      Promise.all([
        ask("/api/pigeon/notify-tick", env.INFLIGHT_TICK_SECRET),
        ask("/api/weather/tick", env.WEATHER_TICK_SECRET || env.INFLIGHT_TICK_SECRET),
        ask("/api/fitness/garmin-tick", env.INFLIGHT_TICK_SECRET),   // (Fitness's Garmin Connect accounts: what's new)
        ask("/api/markets/tick", env.INFLIGHT_TICK_SECRET),   // (Markets's price alerts)
        ask("/api/today/tick", env.INFLIGHT_TICK_SECRET),   // (Today's morning notification)
      ]),
      Promise.all(STATUS_SERVICES.map(probe)),
      Promise.all(API_PROBES.map(s => probeApi(s))),
    ]);
    const failed = jobs.filter((j) => !j.ok).map((j) => j.path);
    // (status.inflite.ai's: what was found, kept by the site)
    if (env.INFLIGHT_TICK_SECRET) {
      try {
        const r = await site(SITE + "/api/status/report", { method: "POST", redirect: "manual", headers: { Authorization: `Bearer ${env.INFLIGHT_TICK_SECRET}`, "Content-Type": "application/json" },
          body: JSON.stringify({ checks, jobs, apis }), signal: AbortSignal.timeout(20000) });
        await r.body?.cancel();
        if (!r.ok) { console.error("/api/status/report", r.status); failed.push("/api/status/report"); }
      } catch { console.error("/api/status/report", "request failed"); failed.push("/api/status/report"); }
    }
    // (the run itself marked as failed, if any job did: so it's seen in the Worker's own list of its runs and its errors
    // in Cloudflare's dashboard, not only in its log)
    if (failed.length) throw new Error(`Not done: ${failed.join(", ")}`);
  },
};
