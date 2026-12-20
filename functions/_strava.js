// Fitness and Strava, by Strava's own sign-in (OAuth): you're sent to Strava, say yes there, and come back connected.
// Strava keeps no files to hand out, only each activity's figures second by second (its streams), so each new one's
// written here as a TCX file (Garmin's Training Center format, which every tool reads) and waits, as Garmin's do
// (functions/_garmin.js), until the app reads it, as it reads any file you upload, and keeps it (with the id
// s<Strava's id>). Strava says when there's a new one (its webhook, below), so it's fetched then, not asked for over and
// over: Strava's limits are for the whole app (200 asks each quarter hour, 2,000 a day), not each person.
//
// What's kept (fx_strava): your Strava athlete's id; its tokens (six hours' access, and the refresh for the next),
// locked as the site locks its secrets (functions/_atrest.js, bound to the account) and never sent to the page; the
// newest start fetched, those already fetched, and how the last ask went; and whether Strava's let Fitness send it
// activities (can_up: the "Upload your activities" box, ticked on Strava's page). Each activity you've sent it, and how
// that went, is kept too (fx_strava_up: stravaUpload, below). Disconnected (here, or on Strava, which tells us): the
// tokens, the files still waiting and what's been sent go; the activities already in Fitness are yours, and stay.
//
// Set up (the site's Cloudflare settings): STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET, from strava.com/settings/api,
// whose Authorization Callback Domain is fitness.inflite.ai. STRAVA_API stands in for Strava in tests.
import { HttpError, limit, hex, sha256, serverSecret } from "./_pigeon.js";
import { lockVault, openVault } from "./_atrest.js";
import { fitdb, tablesOnce, MAX_STORE, fileKey } from "./_fitness.js";

const SITE = "https://www.strava.com";
const base = (env) => (env.STRAVA_API || SITE).replace(/\/$/, "");
export const stravaOn = (env) => !!(env.STRAVA_CLIENT_ID && env.STRAVA_CLIENT_SECRET);
const FIRST = 183;                 // days fetched when first connected: six months
const MOST = 10;                   // activities fetched in one go (each its own ask): the rest the next time
const SEEN = 600;                  // activities remembered as fetched
const EVERY = 6 * 3600e3;          // asked anyway, now and then, should Strava's word of a new one go astray
export const sNewKey = (userId, id) => `fitness/${userId}/strava/${id}`;
const owner = (userId) => "fitness/strava|" + userId;
const SCOPE = "read,activity:read_all,activity:write";

// (made once for each change to them, as Fitness's own are: functions/_fitness.js tablesOnce)
const tables = (env) => tablesOnce(env, "strava", async (D) => {
  await D.batch([
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_strava (user_id TEXT PRIMARY KEY, athlete INTEGER NOT NULL, access TEXT NOT NULL, refresh TEXT NOT NULL, exp INTEGER NOT NULL,
      since INTEGER, seen TEXT, last INTEGER, due INTEGER NOT NULL DEFAULT 0, back INTEGER NOT NULL DEFAULT 0, back_at INTEGER, ok INTEGER NOT NULL DEFAULT 1, said TEXT, added INTEGER NOT NULL)`),
    D.prepare("CREATE UNIQUE INDEX IF NOT EXISTS fx_strava_athlete ON fx_strava (athlete)"),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_strava_due ON fx_strava (ok, due, last)"),
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_strava_new (user_id TEXT NOT NULL, id TEXT NOT NULL, start INTEGER, name TEXT, sport TEXT, indoor INTEGER NOT NULL DEFAULT 0,
      device TEXT, size INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL, PRIMARY KEY (user_id, id))`),
  ]);
  // (whose Strava it is, by name, so the app can say)
  await D.prepare("ALTER TABLE fx_strava ADD COLUMN name TEXT").run().catch(() => {});
  // (the activities whose streams Strava hasn't handed over when asked, how many times and since when: as Garmin's)
  await D.prepare("ALTER TABLE fx_strava ADD COLUMN missed TEXT").run().catch(() => {});
  // (each waiting activity's moving time and distance, as Strava's activity said them, so InFlite Today can show a ride
  // before the app has read it: functions/_fitshare.js donesIn)
  await D.prepare("ALTER TABLE fx_strava_new ADD COLUMN secs INTEGER").run().catch(() => {});
  await D.prepare("ALTER TABLE fx_strava_new ADD COLUMN dist REAL").run().catch(() => {});
  // (whether Strava takes activities from Fitness: those connected before it asked, not till they connect again)
  await D.prepare("ALTER TABLE fx_strava ADD COLUMN can_up INTEGER NOT NULL DEFAULT 0").run().catch(() => {});
  // (each of yours sent to Strava: Strava's upload, then its activity, and how it went: stravaUpload, below)
  await D.prepare(`CREATE TABLE IF NOT EXISTS fx_strava_up (user_id TEXT NOT NULL, act TEXT NOT NULL, up TEXT, strava TEXT, state TEXT NOT NULL, said TEXT,
    at INTEGER NOT NULL, checked INTEGER, PRIMARY KEY (user_id, act))`).run();
});

// ---- the way in: to Strava's page, and back, the state signed so the answer's only taken for the one who asked ----
async function hmacKey(env) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode("fitness-strava|" + (await serverSecret(env))), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
const sign = async (env, text) => hex(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(env), new TextEncoder().encode(text))));
// Strava's page to say yes on → { url }
export async function connectUrl(env, userId, origin) {
  if (!stravaOn(env)) throw new HttpError(503, "Strava isn’t set up here yet.");
  await limit(env, `fxstravago:${userId}`, 30, 3600e3);
  const exp = Date.now() + 15 * 60e3, state = `${exp}.${(await sign(env, `${userId}|${exp}`)).slice(0, 32)}`;
  const q = new URLSearchParams({ client_id: env.STRAVA_CLIENT_ID, response_type: "code", redirect_uri: `${origin}/api/fitness/strava/back`, approval_prompt: "force", scope: SCOPE, state });
  return { url: `${base(env)}/oauth/authorize?${q}` };
}
// Strava's token endpoint: a code (once), or the refresh (each six hours) → { access_token, refresh_token, expires_at, athlete }
async function tokenFrom(env, params) {
  const r = await fetch(`${base(env)}/oauth/token`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, ...params }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Object.assign(new Error(`Strava said ${r.status}`), { status: r.status });
  return r.json();
}
// Back from Strava's page: the code swapped for tokens, and kept → where the app opens ("on", "no" or "error")
export async function connectBack(env, userId, q) {
  if (!stravaOn(env)) return "error";
  const [exp, sig] = String(q.get("state") || "").split(".");
  if (!(Number(exp) > Date.now()) || !sig || sig !== (await sign(env, `${userId}|${exp}`)).slice(0, 32)) return "error";
  if (q.get("error")) return "no";
  // (activities, private ones too, or nothing of use: said so)
  const scope = String(q.get("scope") || "");
  if (!/activity:read(_all)?/.test(scope)) return "no";
  let t;
  try { t = await tokenFrom(env, { code: String(q.get("code") || "").slice(0, 200), grant_type: "authorization_code" }); } catch (_) { return "error"; }
  const athlete = Number(t.athlete?.id);
  if (!t.access_token || !t.refresh_token || !Number.isFinite(athlete)) return "error";
  const D = await tables(env), now = Date.now();
  // (one Strava athlete, one Fitness account: already another's, refused, not moved; its rides are that account's.
  // Strava's told to forget this ask, so nothing's left connected for it)
  if (await D.prepare("SELECT user_id FROM fx_strava WHERE athlete = ? AND user_id != ?").bind(athlete, userId).first()) {
    await fetch(`${base(env)}/oauth/deauthorize`, { method: "POST", headers: { Authorization: `Bearer ${t.access_token}` }, signal: AbortSignal.timeout(15000) }).catch(() => {});
    return "taken";
  }
  const canUp = /(^|,)activity:write(,|$)/.test(scope) ? 1 : 0;
  const name = [t.athlete?.firstname, t.athlete?.lastname].filter((x) => typeof x === "string" && x.trim()).join(" ").slice(0, 80) || null;
  await D.prepare(`INSERT INTO fx_strava (user_id, athlete, access, refresh, exp, since, seen, last, due, back, ok, said, added, name, can_up) VALUES (?1, ?2, ?3, ?4, ?5, ?6, '[]', NULL, 1, 0, 1, NULL, ?7, ?8, ?9)
    ON CONFLICT(user_id) DO UPDATE SET athlete = ?2, access = ?3, refresh = ?4, exp = ?5, ok = 1, said = NULL, due = 1, name = ?8, can_up = ?9`)
    .bind(userId, athlete, await lockVault(env, owner(userId), t.access_token), await lockVault(env, owner(userId), t.refresh_token), Number(t.expires_at) * 1000, now - FIRST * 86400e3, now, name, canUp).run();
  await ensureHook(env).catch((e) => console.error("strava webhook setup failed"));
  return "on";
}
// the tokens, fresh: refreshed where they're about to run out → the access token
async function accessFor(env, D, g) {
  if (g.exp > Date.now() + 5 * 60e3) return openVault(env, owner(g.user_id), g.access);
  const t = await tokenFrom(env, { grant_type: "refresh_token", refresh_token: await openVault(env, owner(g.user_id), g.refresh) });
  if (!t.access_token) throw Object.assign(new Error("no token"), { status: 401 });
  await D.prepare("UPDATE fx_strava SET access = ?2, refresh = ?3, exp = ?4 WHERE user_id = ?1")
    .bind(g.user_id, await lockVault(env, owner(g.user_id), t.access_token), await lockVault(env, owner(g.user_id), t.refresh_token || (await openVault(env, owner(g.user_id), g.refresh))), Number(t.expires_at) * 1000).run();
  return t.access_token;
}
async function get(env, token, path) {
  const r = await fetch(`${base(env)}/api/v3${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw Object.assign(new Error(`Strava said ${r.status}`), { status: r.status });
  return r.json();
}

// ---- an activity as a file: Strava's streams, written as TCX ----
const RIDE = /^(Ride|VirtualRide|MountainBikeRide|GravelRide|EBikeRide|EMountainBikeRide|Velomobile|Handcycle)$/, RUN = /^(Run|TrailRun|VirtualRun)$/;
export const sportOf = (a) => { const t = String(a.sport_type || a.type || ""); return RIDE.test(t) ? "ride" : RUN.test(t) ? "run" : /Swim/.test(t) ? "swim" : /^(Walk|Hike)$/.test(t) ? "walk" : /WeightTraining|Workout|Crossfit/.test(t) ? "strength" : "other"; };
// An activity's moving time (seconds) and distance (metres), as Strava's activity says them (each null where it doesn't,
// or isn't a number that could be one): kept with its waiting row, so InFlite Today can show a ride before the app has
// read it (functions/_fitshare.js donesIn)
const figure = (v, most) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= most ? v : null);
export const figuresOf = (a) => {
  const secs = figure(a?.moving_time, 30 * 86400), dist = figure(a?.distance, 1e7);
  return { secs: secs == null ? null : Math.round(secs), dist: dist == null ? null : Math.round(dist * 10) / 10 };
};
const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);
const iso = (ms) => new Date(Math.round(ms / 1000) * 1000).toISOString().replace(".000Z", "Z");
// (a: Strava's activity; st: its streams, by type (key_by_type), each { data: [...] }) → the TCX, as text
export function tcxOf(a, st) {
  const t0 = Date.parse(a.start_date), time = st.time?.data || [], n = time.length, d = (k) => st[k]?.data || [];
  const ll = d("latlng"), alt = d("altitude"), dist = d("distance"), hr = d("heartrate"), cad = d("cadence"), w = d("watts"), v = d("velocity_smooth");
  const num = (x, f) => (typeof x === "number" && Number.isFinite(x) ? (f == null ? Math.round(x) : x.toFixed(f)) : null);
  const sport = sportOf(a), pts = [];
  for (let i = 0; i < n; i++) {
    const lat = Array.isArray(ll[i]) ? num(ll[i][0], 7) : null, lon = Array.isArray(ll[i]) ? num(ll[i][1], 7) : null;
    const ext = [num(v[i], 3) != null && `<ns3:Speed>${num(v[i], 3)}</ns3:Speed>`, num(w[i]) != null && `<ns3:Watts>${num(w[i])}</ns3:Watts>`].filter(Boolean).join("");
    pts.push(`<Trackpoint><Time>${iso(t0 + time[i] * 1000)}</Time>` + (lat != null && lon != null ? `<Position><LatitudeDegrees>${lat}</LatitudeDegrees><LongitudeDegrees>${lon}</LongitudeDegrees></Position>` : "")
      + (num(alt[i], 1) != null ? `<AltitudeMeters>${num(alt[i], 1)}</AltitudeMeters>` : "") + (num(dist[i], 1) != null ? `<DistanceMeters>${num(dist[i], 1)}</DistanceMeters>` : "")
      + (num(hr[i]) != null ? `<HeartRateBpm><Value>${num(hr[i])}</Value></HeartRateBpm>` : "") + (num(cad[i]) != null && sport === "ride" ? `<Cadence>${num(cad[i])}</Cadence>` : "")
      + (ext ? `<Extensions><ns3:TPX>${ext}</ns3:TPX></Extensions>` : "") + `</Trackpoint>`);
  }
  const secs = n ? time[n - 1] : Number(a.elapsed_time) || 0, km = num(dist[n - 1], 1) ?? num(a.distance, 1) ?? "0.0";
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
 <Activities>
  <Activity Sport="${sport === "ride" ? "Biking" : sport === "run" ? "Running" : "Other"}">
   <Id>${iso(t0)}</Id>
   <Lap StartTime="${iso(t0)}"><TotalTimeSeconds>${Number(secs).toFixed(1)}</TotalTimeSeconds><DistanceMeters>${km}</DistanceMeters><Calories>0</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod>
    <Track>
${pts.join("\n")}
    </Track>
   </Lap>
   <Creator xsi:type="Device_t" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><Name>${esc(String(a.device_name || "Strava").slice(0, 60))}</Name><UnitId>0</UnitId><ProductID>0</ProductID></Creator>
  </Activity>
 </Activities>
</TrainingCenterDatabase>
`;
}
const gzip = async (text) => new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());

// ---- asking Strava what's new: as the app opens, as Strava says there's one, and now and then ----
export async function fetchStrava(env, userId, { force = false } = {}) {
  const D = await tables(env), g = await D.prepare("SELECT * FROM fx_strava WHERE user_id = ?").bind(userId).first();
  if (!g) return stravaOf(env, userId);
  const now = Date.now();
  if (!force && !g.due && g.last && now - g.last < 15 * 60e3) return stravaOf(env, userId);
  // (claimed first, so the scheduler and the app don't both ask at once)
  const claim = await D.prepare("UPDATE fx_strava SET last = ?2, due = 0 WHERE user_id = ?1 AND (last IS NULL OR last = ?3)").bind(userId, now, g.last ?? null).run();
  if (!claim.meta?.changes) return stravaOf(env, userId);
  const fail = async (said, ok = 1) => { await D.prepare("UPDATE fx_strava SET ok = ?2, said = ?3 WHERE user_id = ?1").bind(userId, ok, said).run(); return stravaOf(env, userId); };
  try {
    let token;
    try { token = await accessFor(env, D, g); } catch (e) { return e.status === 400 || e.status === 401 ? fail("revoked", 0) : fail("unreachable"); }
    const seen = new Set(JSON.parse(g.seen || "[]")), waiting = new Set((await D.prepare("SELECT id FROM fx_strava_new WHERE user_id = ?").bind(userId).all()).results.map((r) => r.id));
    for (const r of (await D.prepare("SELECT id FROM fx_acts WHERE user_id = ? AND id LIKE 's%'").bind(userId).all()).results) seen.add(r.id.slice(1));
    // (and those Fitness sent Strava, or Strava had already: they're here already, as they were sent. By what's kept of
    // them, and by the mark each is sent with, should Strava have made it before Fitness heard which it is)
    for (const r of (await D.prepare("SELECT strava FROM fx_strava_up WHERE user_id = ? AND strava IS NOT NULL").bind(userId).all()).results) seen.add(r.strava);
    const fresh = (xs) => xs.filter((a) => /^\d{1,20}$/.test(String(a.id)) && !a.manual && !seen.has(String(a.id)) && !waiting.has(String(a.id)) && !String(a.external_id || "").startsWith(SENT));
    let found = [], back = !!g.back, backAt = g.back_at || now, pageEnd = null;
    if (back) {
      // (all your history: back from where it's got to, a page at a time, till there's none older)
      const xs = await get(env, token, `/athlete/activities?before=${Math.floor(backAt / 1000)}&per_page=30`);
      if (!xs.length) back = false;
      else pageEnd = Math.min(...xs.map((a) => Date.parse(a.start_date)).filter(Number.isFinite));
      found = fresh(xs);
    } else {
      for (let page = 1; page <= 3; page++) {
        const xs = await get(env, token, `/athlete/activities?after=${Math.floor(((g.since || now - FIRST * 86400e3) - 86400e3) / 1000)}&per_page=50&page=${page}`);
        found.push(...fresh(xs));
        if (xs.length < 50) break;
      }
    }
    // a few at a time (each is its own ask), the rest next time: oldest first, so what's new fills in in order; going
    // back, newest first, so where it's got to moves back only past those fetched
    found.sort((a, b) => (back ? -1 : 1) * (Date.parse(a.start_date) - Date.parse(b.start_date)));
    const used = await D.prepare("SELECT (SELECT COALESCE(SUM(size), 0) FROM fx_acts WHERE user_id = ?1) + (SELECT COALESCE(SUM(size), 0) FROM fx_strava_new WHERE user_id = ?1) AS b").bind(userId).first();
    let room = MAX_STORE - (used?.b || 0), since = g.since || 0, stuck = false;
    const missed = (() => { try { return JSON.parse(g.missed || "{}") || {}; } catch (_) { return {}; } })();
    for (const a of found.slice(0, MOST)) {
      const id = String(a.id), start = Date.parse(a.start_date);
      let st;
      try { st = await get(env, token, `/activities/${id}/streams?keys=time,latlng,altitude,distance,heartrate,cadence,watts,velocity_smooth&key_by_type=true`); }
      catch (e) {
        if (e.status === 404) { seen.add(id); continue; }
        if (e.status === 401 || e.status === 429) throw e;
        // (its streams not handed over: asked no more this time, what's come so far kept; and one that's failed three
        // times, over a day or more, passed over, so it can't hold up every one after it for good, as Garmin's)
        const [n, first] = missed[id] || [0, now];
        if (n + 1 >= 3 && now - first >= 86400e3) { delete missed[id]; seen.add(id); continue; }
        missed[id] = [n + 1, first]; stuck = true; break;
      }
      if (!st?.time?.data?.length) { seen.add(id); continue; }   // (nothing recorded: an entry made by hand)
      const bytes = await gzip(tcxOf(a, st));
      if (bytes.length > room) return fail("full");
      room -= bytes.length;
      if (!env.BIO_R2) throw new HttpError(503, "Not set up.");
      await env.BIO_R2.put(sNewKey(userId, id), bytes, { httpMetadata: { contentType: "application/octet-stream" } });
      const { secs, dist } = figuresOf(a);
      await D.prepare("INSERT OR IGNORE INTO fx_strava_new (user_id, id, start, name, sport, indoor, device, size, added, secs, dist) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(userId, id, Number.isFinite(start) ? start : null, String(a.name || "").slice(0, 80) || null, sportOf(a), a.trainer || /^Virtual/.test(String(a.sport_type || "")) ? 1 : 0, String(a.device_name || "").slice(0, 60) || null, bytes.length, Date.now(), secs, dist).run();
      seen.add(id);
      if (!back && Number.isFinite(start)) since = Math.max(since, start);
      if (back && Number.isFinite(start)) backAt = Math.min(backAt, start);
    }
    const more = found.length > MOST || stuck;
    // (going back, the whole page done: on past its oldest, those already here too)
    if (back && !more && pageEnd != null) backAt = Math.min(backAt, pageEnd);
    for (const id of Object.keys(missed)) if (!found.some((a) => String(a.id) === id)) delete missed[id];
    await D.prepare("UPDATE fx_strava SET seen = ?2, since = ?3, ok = 1, said = ?7, back = ?4, back_at = ?5, due = ?6, missed = ?8 WHERE user_id = ?1")
      .bind(userId, JSON.stringify([...seen].slice(-SEEN)), since || g.since, back ? 1 : 0, back ? backAt : null, more && !stuck ? 1 : 0, stuck ? "unreachable" : null, Object.keys(missed).length ? JSON.stringify(missed) : null).run();
    return { ...(await stravaOf(env, userId)), more: !stuck && (more || back) };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (e.status === 429) return fail("busy");
    if (e.status === 401) return fail("revoked", 0);
    return fail("unreachable");
  }
}
// An ask made now (the app's, not the scheduler's: all your history coming in, or Check now), whether there's room for
// it in the app's share of Strava's allowance. Each can be a dozen of Strava's (three pages of the list and ten
// activities' streams), so those take no more than about half a quarter hour's and less than half a day's, the rest kept
// for the scheduler's turns and everyone's new rides as Strava says they're there. → true where there is
export const stravaShare = (env) => limit(env, "fxstravanow", 6, 15 * 60e3).then(() => limit(env, "fxstravaday", 60, 86400e3)).then(() => true, () => false);
// all your history: walked back from now, a page at a time, as the app asks and the scheduler's turns meanwhile
export async function stravaAll(env, userId) {
  const D = await tables(env);
  await limit(env, `fxstravaall:${userId}`, 10, 3600e3);
  const r = await D.prepare("UPDATE fx_strava SET back = 1, back_at = ?2, due = 1, last = NULL WHERE user_id = ?1").bind(userId, Date.now()).run();
  if (!r.meta?.changes) throw new HttpError(404, "Strava isn’t connected.");
  return fetchStrava(env, userId, { force: true });
}
// what the app's told: connected or not, how the last ask went, the files waiting
export async function stravaOf(env, userId) {
  if (!stravaOn(env)) return { on: false, ready: false };
  const D = await tables(env), g = await D.prepare("SELECT last, ok, said, added, back, back_at, name, can_up FROM fx_strava WHERE user_id = ?").bind(userId).first();
  if (!g) return { on: false, ready: true };
  const { results } = await D.prepare("SELECT id, start, name, sport, indoor, device FROM fx_strava_new WHERE user_id = ? ORDER BY start LIMIT 50").bind(userId).all();
  return { on: true, ready: true, up: !!g.can_up, name: g.name || null, ok: !!g.ok, said: g.said || null, last: g.last || null, since: g.added, waiting: results.map((w) => ({ ...w, indoor: !!w.indoor })), ...(g.back ? { back: true, backAt: g.back_at } : {}) };
}
export async function sWaitingFile(env, userId, id) {
  const D = await tables(env), row = await D.prepare("SELECT id FROM fx_strava_new WHERE user_id = ? AND id = ?").bind(userId, id).first();
  const obj = row && env.BIO_R2 ? await env.BIO_R2.get(sNewKey(userId, id)) : null;
  if (!obj) throw new HttpError(404, "That activity isn’t waiting any more.");
  return obj.body;
}
export async function sDone(env, userId, id) {
  const D = await tables(env);
  await D.prepare("DELETE FROM fx_strava_new WHERE user_id = ? AND id = ?").bind(userId, id).run();
  if (env.BIO_R2) await env.BIO_R2.delete(sNewKey(userId, id));
}
// ---- one of yours sent to Strava, as you ask on the ride: its file as it's kept here (Strava takes FIT, GPX and TCX,
// gzipped or not), so nothing's made afresh and the phone needn't stay open ----
// Strava works a file through in a few seconds, then says which activity it made (or that it had it already: a ride
// your Garmin sent it too, say, and which that is). The app asks after it till it says (stravaUpState); each ask is
// Strava's only while it's still working, and the app's share of Strava's allowance is kept to, as fetching's is.
// What the ride's told: { state } — "off" (Strava not connected), "allow" (connected before Fitness asked to send, or
// without the box ticked: connect again), "none" (not sent), "sending", "done" or "dup" (with strava: its activity's
// id), "failed" (with said: Strava's words)
const SENT = "inflite-";
const DATA_TYPES = new Set(["fit", "gpx", "tcx"]);
const upOut = (r) => ({ state: r.state, ...(r.strava ? { strava: r.strava } : {}), ...(r.said ? { said: r.said } : {}) });
const words = (v) => String(v ?? "").replace(/<[^>]*>/g, " ").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
// (Strava's upload, as it says it → how it's gone: its activity, the one it had already, its error, gone, or still going)
export function upOf(u) {
  const aid = String(u?.activity_id ?? ""), err = words(u?.error);
  if (/^\d{1,20}$/.test(aid)) return { state: "done", strava: aid };
  if (err) {
    const dup = /duplicate of\D{0,80}?(\d{1,20})/i.exec(err);
    return dup ? { state: "dup", strava: dup[1] } : { state: "failed", said: err.replace(/^\S+\.(fit|gpx|tcx)(\.gz)?:?\s+/i, "") || "Strava couldn’t read it." };
  }
  if (/deleted/i.test(String(u?.status || ""))) return { state: "gone" };
  return { state: "sending" };
}
// (an upload now, or a look at how one's going: within the app's share of Strava's allowance, uploads and looks apart)
const upShare = (env, what) => limit(env, `fxstrava${what}`, what === "up" ? 30 : 90, 15 * 60e3).then(() => true, () => false);
async function keepUp(D, userId, actId, up, o) {
  if (o.state === "gone") { await D.prepare("DELETE FROM fx_strava_up WHERE user_id = ? AND act = ?").bind(userId, actId).run(); return { state: "none" }; }
  const now = Date.now();
  await D.prepare(`INSERT INTO fx_strava_up (user_id, act, up, strava, state, said, at, checked) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)
    ON CONFLICT(user_id, act) DO UPDATE SET up = COALESCE(?3, up), strava = ?4, state = ?5, said = ?6, checked = ?7`).bind(userId, actId, up, o.strava || null, o.state, o.said || null, now).run();
  return upOut(o);
}
// (Strava refusing the token: no more tries till it's connected again; and Strava's words for why, to the app and the
// Worker's log, as "Authorization Error: activity:write_permission missing". Never the token)
const whyOf = (u) => words([u?.message, ...(Array.isArray(u?.errors) ? u.errors.map((e) => [e?.field, e?.code].filter(Boolean).join(" ")) : [])].filter(Boolean).join(": "));
const off = (u) => Array.isArray(u?.errors) && u.errors.some((e) => /^inactive$/i.test(String(e?.code || "")));
const refused = async (D, userId, status, u) => {
  await D.prepare("UPDATE fx_strava SET can_up = 0 WHERE user_id = ?").bind(userId).run();
  const said = whyOf(u);
  console.error(`strava upload refused: ${status}${said ? ` ${said}` : ""}`);
  return { state: "allow", ...(said ? { said } : {}) };
};
export async function stravaUpload(env, userId, actId) {
  if (!stravaOn(env)) throw new HttpError(503, "Strava isn’t set up here yet.");
  if (/^s\d/.test(actId)) throw new HttpError(400, "That one came from Strava.");
  const D = await tables(env), g = await D.prepare("SELECT * FROM fx_strava WHERE user_id = ?").bind(userId).first();
  if (!g) return { state: "off" };
  // (sent, or on its way: not again. Failed: again, as you ask)
  const had = await D.prepare("SELECT * FROM fx_strava_up WHERE user_id = ? AND act = ?").bind(userId, actId).first();
  if (had && had.state !== "failed") return upOut(had);
  if (!g.can_up) return { state: "allow" };
  const a = await (await fitdb(env)).prepare("SELECT name, type, gz, indoor FROM fx_acts WHERE user_id = ? AND id = ?").bind(userId, actId).first();
  const obj = a && env.BIO_R2 ? await env.BIO_R2.get(fileKey(userId, actId)) : null;
  if (!obj) throw new HttpError(404, "That activity isn’t here any more.");
  await limit(env, `fxstravaup:${userId}`, 30, 3600e3);
  if (!(await upShare(env, "up"))) throw new HttpError(429, "Strava’s busy just now. Try again in a few minutes.");
  let token;
  try { token = await accessFor(env, D, g); }
  catch (e) {
    if (e.status !== 400 && e.status !== 401) throw new HttpError(502, "Strava isn’t answering. Try again in a moment.");
    await D.prepare("UPDATE fx_strava SET ok = 0, said = 'revoked' WHERE user_id = ?").bind(userId).run();
    return { state: "allow" };
  }
  const type = DATA_TYPES.has(a.type) ? a.type : "fit", dataType = type + (a.gz ? ".gz" : "");
  const form = new FormData();
  form.append("file", new Blob([await obj.arrayBuffer()], { type: "application/octet-stream" }), `${actId}.${dataType}`);
  form.append("data_type", dataType);
  form.append("name", String(a.name || "").slice(0, 80) || "Activity");
  form.append("external_id", SENT + actId);
  if (a.indoor) form.append("trainer", "1");
  const r = await fetch(`${base(env)}/api/v3/uploads`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(45000) }).catch(() => null);
  if (!r) throw new HttpError(502, "Strava isn’t answering. Try again in a moment.");
  // (a token that can't send: the box left unticked on Strava's page, or Strava's taken it back since)
  if (r.status === 401 || r.status === 403) {
    const no = await r.json().catch(() => null);
    // (Strava switching off Fitness's own app — "Forbidden: Status Inactive" — is no fault of the athlete's: their
    // permission kept, and nothing asked of them, as connecting again won't help)
    if (r.status === 403 && off(no)) {
      console.error(`strava upload refused: the app is off at Strava: ${whyOf(no)}`);
      throw new HttpError(503, "Strava has switched off Fitness’s link for now, so rides can’t be sent yet. Nothing to change your end.");
    }
    return refused(D, userId, r.status, no);
  }
  if (r.status === 429) throw new HttpError(429, "Strava’s busy just now. Try again in a few minutes.");
  const u = await r.json().catch(() => null);
  if (r.status >= 500 || !u || typeof u !== "object") throw new HttpError(502, "Strava couldn’t take it just now. Try again in a moment.");
  const up = /^\d{1,20}$/.test(String(u.id_str ?? u.id ?? "")) ? String(u.id_str ?? u.id) : null;
  if (!r.ok) console.error(`strava upload failed: ${r.status} ${whyOf(u)}`);
  const o = r.ok ? upOf(u) : { state: "failed", said: whyOf(u) || "Strava couldn’t take it." };
  return keepUp(D, userId, actId, up, !up && o.state === "sending" ? { state: "failed", said: "Strava didn’t say it had it." } : o);
}
// How one's going: as it's kept; still sending, Strava asked (no more than every two seconds)
export async function stravaUpState(env, userId, actId) {
  if (!stravaOn(env)) return { state: "off" };
  const D = await tables(env), row = await D.prepare("SELECT * FROM fx_strava_up WHERE user_id = ? AND act = ?").bind(userId, actId).first();
  const g = await D.prepare("SELECT * FROM fx_strava WHERE user_id = ?").bind(userId).first();
  if (!g) return { state: "off" };
  if (!row) return { state: g.can_up ? "none" : "allow" };
  if (row.state !== "sending" || !row.up || (row.checked && Date.now() - row.checked < 2000)) return upOut(row);
  if (!(await upShare(env, "look"))) return upOut(row);
  let u;
  try { u = await get(env, await accessFor(env, D, g), `/uploads/${row.up}`); }
  catch (e) {
    if (e.status === 401 || e.status === 403) { await refused(D, userId, e.status, null); return upOut(row); }
    if (e.status === 404) return keepUp(D, userId, actId, null, { state: "failed", said: "Strava lost it. Send it again." });
    return upOut(row);
  }
  return keepUp(D, userId, actId, null, upOf(u));
}
// Gone: the tokens and the files still waiting (Strava told too, where it's asked here)
export async function forget(env, userId) {
  const D = await tables(env), { results } = await D.prepare("SELECT id FROM fx_strava_new WHERE user_id = ?").bind(userId).all();
  if (env.BIO_R2 && results.length) await env.BIO_R2.delete(results.map((r) => sNewKey(userId, r.id)));
  await D.batch([D.prepare("DELETE FROM fx_strava WHERE user_id = ?").bind(userId), D.prepare("DELETE FROM fx_strava_new WHERE user_id = ?").bind(userId),
    D.prepare("DELETE FROM fx_strava_up WHERE user_id = ?").bind(userId)]);
}
export async function disconnectStrava(env, userId) {
  const D = await tables(env), g = await D.prepare("SELECT * FROM fx_strava WHERE user_id = ?").bind(userId).first();
  if (g) {
    try {
      const token = await accessFor(env, D, g);
      await fetch(`${base(env)}/oauth/deauthorize`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
    } catch (_) { /* gone here anyway */ }
  }
  await forget(env, userId);
}

// ---- Strava's word: a new activity, a new name, or you've disconnected Fitness on Strava ----
// One subscription for the whole app, made the first time someone connects; Strava checks it's ours by a challenge,
// with a token only we and it know (the hook's verify token: a hash of the client secret)
const verifyToken = async (env) => hex(await sha256("fitness-strava-hook|" + env.STRAVA_CLIENT_SECRET)).slice(0, 32);
const hookUrl = (env) => `https://${(env.FITNESS_HOST || "fitness.inflite.ai").split(",")[0]}/api/fitness/strava/hook`;
async function ensureHook(env) {
  const D = await fitdb(env);
  if ((await D.prepare("SELECT v FROM fx_meta WHERE k = 'strava_hook'").first())?.v) return;
  const auth = new URLSearchParams({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET });
  // (one there already, made before: taken up; else made)
  const have = await fetch(`${base(env)}/api/v3/push_subscriptions?${auth}`, { signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : []), () => []);
  let id = Array.isArray(have) && have[0]?.id;
  if (!id) {
    const r = await fetch(`${base(env)}/api/v3/push_subscriptions`, { method: "POST", body: new URLSearchParams({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, callback_url: hookUrl(env), verify_token: await verifyToken(env) }), signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`Strava said ${r.status} to the webhook`);
    id = (await r.json()).id;
  }
  if (id) await D.prepare("INSERT OR REPLACE INTO fx_meta (k, v) VALUES ('strava_hook', ?)").bind(String(id)).run();
}
// (Strava's check, as the subscription's made: its challenge, echoed, where the token's ours)
export async function hookCheck(env, q) {
  if (!stravaOn(env) || q.get("hub.mode") !== "subscribe" || q.get("hub.verify_token") !== (await verifyToken(env))) throw new HttpError(403, "No.");
  return { "hub.challenge": String(q.get("hub.challenge") || "").slice(0, 200) };
}
// (what an event says checked with Strava, for one athlete: CHECKS times in CHECK_MS at most)
const CHECKS = 3, CHECK_MS = 5 * 60e3;
// (an event: only from our own subscription; whose it is, by the athlete)
export async function hookEvent(env, e) {
  if (!stravaOn(env) || !e || typeof e !== "object") return;
  const D = await tables(env), sub = (await D.prepare("SELECT v FROM fx_meta WHERE k = 'strava_hook'").first())?.v;
  if (!sub || String(e.subscription_id) !== sub) return;
  const g = await D.prepare("SELECT * FROM fx_strava WHERE athlete = ?").bind(Number(e.owner_id)).first();
  if (!g) return;
  // (Strava doesn't sign its events, and the subscription's number and an athlete's are no secret: so what an event says
  // is checked with Strava itself before it's acted on. Disconnected: only once Strava refuses the tokens; a new name:
  // the activity's own, as Strava has it. A new activity only marks them to be asked, which the scheduler paces anyway.
  // Those checks are Strava's asks, out of the whole app's allowance: so a few an athlete in CHECK_MS at most, and
  // anyone sending made-up events for them can't spend it)
  const check = () => limit(env, `fxstravacheck:${g.athlete}`, CHECKS, CHECK_MS).then(() => true, () => false);
  if (e.object_type === "athlete" && String(e.updates?.authorized) === "false") {
    if (!(await check())) return;
    const gone = await accessFor(env, D, g).then((t) => get(env, t, "/athlete").then(() => false), (err) => err.status === 401).catch((err) => err.status === 401);
    return gone ? forget(env, g.user_id) : undefined;
  }
  if (e.object_type !== "activity" || !/^\d{1,20}$/.test(String(e.object_id))) return;
  if (e.aspect_type === "create") await D.prepare("UPDATE fx_strava SET due = 1 WHERE user_id = ?").bind(g.user_id).run();
  // (one Fitness sent, deleted on Strava: it can be sent again. Nothing's asked of Strava for it, so it's not checked:
  // made up, it's only that the ride offers Send to Strava again, and Strava says it has it)
  if (e.aspect_type === "delete") await D.prepare("DELETE FROM fx_strava_up WHERE user_id = ? AND strava = ?").bind(g.user_id, String(e.object_id)).run();
  // (renamed on Strava: renamed here, where it's in already and still has Strava's name)
  if (e.aspect_type === "update" && typeof e.updates?.title === "string") {
    const known = await D.prepare("SELECT 1 FROM fx_acts WHERE user_id = ? AND id = ? UNION ALL SELECT 1 FROM fx_strava_new WHERE user_id = ? AND id = ?").bind(g.user_id, `s${e.object_id}`, g.user_id, String(e.object_id)).first();
    if (!known || !(await check())) return;
    const act = await accessFor(env, D, g).then((t) => get(env, t, `/activities/${e.object_id}`)).catch(() => null);
    const name = String(act?.name || "").trim().slice(0, 80);
    if (name) { await D.prepare("UPDATE fx_acts SET name = ?, changed = ? WHERE user_id = ? AND id = ?").bind(name, Date.now(), g.user_id, `s${e.object_id}`).run(); await D.prepare("UPDATE fx_strava_new SET name = ? WHERE user_id = ? AND id = ?").bind(name, g.user_id, String(e.object_id)).run(); }
  }
}
// The scheduler's turn: those Strava's said have something new, or not asked for a while, a couple at a time
export async function stravaTick(env) {
  if (!stravaOn(env)) return { asked: 0 };
  const D = await tables(env), t = Date.now();
  const { results } = await D.prepare("SELECT user_id FROM fx_strava WHERE ok = 1 AND (due = 1 OR last IS NULL OR last < ?) ORDER BY due DESC, last LIMIT 2").bind(t - EVERY).all();
  for (const r of results) await fetchStrava(env, r.user_id).catch(() => null);
  return { asked: results.length };
}
