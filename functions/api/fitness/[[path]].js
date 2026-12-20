import { social, socialImage, rideWorld, astra } from "../../_fit-social.js";
import { isAstra, allowsAstraApi } from "../../_astrahost.js";
import { astraPasskey } from "../../_astra-passkeys.js";
import { astraQR } from "../../_astra-qr.js";
import { astraAccess, isAstraAccess } from "../../_astra-access.js";
import { standaloneCompanion } from "../../_astra-companion.js";
import { handoff, standaloneHandoff } from "../../_astra-handoff.js";
import { astraAccount, licenceDB, verifyAstraSession } from "../../_astra-licence.js";
import { astraRoad, maxRoadBytes } from "../../_astra-road.js";
import { standaloneSetup } from "../../_astra-only-setup.js";
import { astraSetup, saveAstraSetup } from "../../_astra-setup.js";
import { schemaContext } from "../../_schema.js";
import { appearanceOf } from "../../_appearance.js";
// The standalone Astra identity route is independent of the InFlite account.
//   POST /api/fitness/astra-licence   Astra-only accounts and their separate garage
//   GET|POST /api/fitness/astra-road  optional private road, standalone requests always POST
// Other Fitness APIs keep using the InFlite session.
//   GET|POST /api/fitness/astra-setup  private Astra garage, updated against an expected revision
//   POST   /api/fitness/routes/generate  road, gravel and mountain-bike loops or routes through ordered map pins
//   GET|PUT|DELETE /api/fitness/routes/plan the account’s planned route and departure
//   GET    /api/fitness/me            who's signed in, your record (numbers, plan, workouts, choices) and your activities' rows
//                                    (?since=<ms>: only those changed since, and every one's id); your rides' times of day
//                                    (times: today and the next 7 days; ?tz=<zone>: the phone's, for which days those are);
//                                    and, only with ?today=1 (sent by this build of Fitness on), InFlite Today's own rides
//                                    among the plans waiting (offers), each with whether a tap kept it
//   PUT    /api/fitness/time          a ride's time of day, set in Fitness (Ride At): { day, start, stop, tz } (functions/
//                                    _fittimes.js) → { time: { day, start, stop, source: "set" } }
//   DELETE /api/fitness/time          and cleared: { day } → { ok: true }
//   PUT    /api/fitness/me            a change to your record, from the version it was made from (409, with the record now,
//                                    where another device has changed it since)
//   POST   /api/fitness/acts          an activity: its figures (meta, as the phone worked them out) and its file, as imported
//   GET    /api/fitness/acts/<id>     an activity's file
//   PUT    /api/fitness/acts/<id>     its file again, made smaller by the phone (as FIT, gzipped): a form, meta ({ type,
//                                    file }) and file
//   PATCH  /api/fitness/acts/<id>     renamed ({ name }), or figures added ({ route, drift, late20, xv })
//   DELETE /api/fitness/acts/<id>
//   GET    /api/fitness/acts/<id>/review   private workout review and its revision
//   PUT    /api/fitness/acts/<id>/review   replace review at the supplied revision ({ base, review })
//   GET    /api/fitness/garmin        Garmin Connect (functions/_garmin.js): connected or not, and the activities waiting
//   POST   /api/fitness/garmin        your Personal API key, tried and kept → as GET
//   DELETE /api/fitness/garmin        the key forgotten
//   POST   /api/fitness/garmin/fetch  what's new asked for now (as the app opens; force, for Check now) → as GET
//   POST   /api/fitness/garmin/all    all your history on Garmin, not just six months: walked through, oldest first → as GET
//   GET    /api/fitness/garmin/new/<id>  a waiting activity's file, as Garmin gave it (a zip of its FIT file)
//   DELETE /api/fitness/garmin/new/<id>  read, and not to be kept (one you have already, or that can't be read)
//   GET    /api/fitness/health        Apple Health, by a Shortcut (functions/_health.js): on or not, what it last sent, your nights
//   POST   /api/fitness/health/key    a new key for the Shortcut (any old one stops working), shown this once → as GET, and { key }
//   DELETE /api/fitness/health        off: the key and the nights forgotten
//   POST   /api/fitness/health/<key>  the Shortcut's morning post, its key in the address (or to /health, with the key as
//                                    Authorization: Bearer): not signed in, from the phone's Shortcuts; { hrv, rhr, sleep,
//                                    day? }, as JSON or a form
//   GET    /api/fitness/weather      the week's weather where you ride, hour by hour (functions/_fitwx.js)
//   GET    /api/fitness/push-key     the key push subscriptions are made with
//   POST   /api/fitness/push         the morning notification on this phone: { sub, at, tz, days } (functions/_fitpush.js)
//   POST   /api/fitness/push-move    the browser renewed its subscription: { was, sub } (fitness/sw.js)
//   DELETE /api/fitness/push         and off again: { endpoint }
//   POST   /api/fitness/ride-push    Astra's ride alerts (climbs, junctions) on this phone's lock screen: { sub }
//   DELETE /api/fitness/ride-push    and off again: { endpoint }
//   POST   /api/fitness/today        the coming days as this phone has them planned, for InFlite Today: { tz, units, days }
//                                    (functions/_fittoday.js), sent by the app as it opens
//   POST   /api/fitness/offers/<id>  a plan from Chat (GET me's offers: functions/_fitshare.js) answered: { answer: "yes" }
//                                    as it's added to your plan here, or "no"; and one of Today's own rides: "yes" as it's
//                                    added or kept here, "no" as it's undone (from added, too)
//   POST   /api/fitness/garmin-tick   the site's scheduler's turn (workers/ticker), with its secret: Garmin's look for
//                                    what's new, and the morning notifications that are due
//   POST   /api/fitness/handback      signed in on the account's page, for Fitness: its code swapped for the sign-in
//   POST   /api/fitness/account-link  the account's page, opened signed in as you
//   POST   /api/fitness/signout       and the profile (your photo, name and handle), as on every page of the site
import {trainingRecords,prescribe,sessionFeedback} from "../../_fitrhythm2.js";
import { cleanQuery, generateRoutes, routePlan, saveRoutePlan, dropRoutePlan, ROUTE_SEARCH_MS, ROUTER_URL } from "../../_fitroutes.js";
import { tickHost } from "../../_sites.js";
import { HttpError, db, hex, sha256, limit, randomToken, issueSession, logError, clientNet, UUID_RE, pace, readCapped } from "../../_pigeon.js";
import { cookieUser, sameOrigin, withCookie, withSession } from "../../_account.js";
import { takeHandback } from "../../_handback.js";
import { accountRoutes, json, body, signedIn, cookieGuards } from "../../_accountapi.js";
import { routes } from "../../_routes.js";
import { isFitness } from "../../_fitapp.js";
import { tickAuthOk } from "../../_notify.js";
import { connect, disconnect, fetchNew, garminOf, waitingFile, done, garminTick, allHistory, bringingBack } from "../../_garmin.js";
import { pushKey, setMorning, moveMorning, stopMorning, morningTick, setRideAlerts, stopRideAlerts } from "../../_fitpush.js";
import { newKey as healthKey, forget as healthOff, healthOf, takeNight, keyFirst, readBody as healthBody } from "../../_health.js";
import { timeTrialWind } from "../../_fit-tt-wind.js";
import { rideWeather, hoursAt } from "../../_fitwx.js";
import { rideDepartures } from "../../_ride-departures.js";
import { hasHivePasskey } from "../../_hive-service.js";
import { adminOf } from "../pigeon/[[path]].js";
import { setSnapshot } from "../../_fittoday.js";
import { connectUrl, connectBack, fetchStrava, stravaAll, stravaOf, sWaitingFile, sDone, disconnectStrava, hookCheck, hookEvent, stravaTick, stravaShare, stravaUpload, stravaUpState } from "../../_strava.js";
import { offersFor, answerOffer } from "../../_fitshare.js";
import { timesOf, setTime, dropTime } from "../../_fittimes.js";
import { zoneOk } from "../../../pigeon/cards.js";
import { raceRecords } from "../../_fitness-races.js";
import { kept, saveState, cleanState, cleanAct, activities, olderActs, dropFrom, addActivity, activityFile, renameActivity, deleteActivity, replaceFile, addFigures, activityReview, saveActivityReview, MAX_FILE } from "../../_fitness.js";

// (a day's key, "YYYY-MM-DD", on a zone's clock; and the days a phone's today and next 7 are, in its zone, or wherever
// they could be on Earth's clocks where it didn't say: twelve hours behind to fourteen ahead)
// (one formatter kept per zone, at most 500 of them: a zone's name may be written any number of ways)
const DAYKEYS = new Map();
const fmtOf = (tz) => { let f = DAYKEYS.get(tz); if (!f) { if (DAYKEYS.size >= 500) DAYKEYS.clear(); f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }); DAYKEYS.set(tz, f); } return f; };
const dayIn = (tz, t) => fmtOf(tz).format(new Date(t));
const WEEK = 7 * 86400e3;
const weekOf = (tz, t) => (zoneOk(tz) ? [dayIn(tz, t), dayIn(tz, t + WEEK)] : [dayIn("UTC", t - 12 * 3600e3), dayIn("UTC", t + 14 * 3600e3 + WEEK)]);
// The account as Fitness shows it: who (the profile), what's kept, and the activities
// (since: the phone has the rest, as of then; only what's changed since, and every id, so it knows what's gone; at: now,
// for next time, a moment early so nothing changing as it's read is missed; offers: plans agreed in Chat, waiting to be
// added here or added, read without changing anything, and, with today, InFlite Today's own rides too, those undone
// (said no to) among them till they're past their time; offersToday: true only then, and only where they were read (one
// that failed answers none, without it, so Fitness changes nothing by them); times: the rides' times of day, today's and
// the next 7 days' (tz: the phone's zone, which says which days those are); t: the route's time)
async function view(env, u, since = null, { today = false, tz = null, t = Date.now() } = {}) {
  const at = t - 2000, [from, to] = weekOf(tz, t);
  const [k, got, garmin, health, strava, offers, times] = await Promise.all([kept(env, u.id), activities(env, u.id, since), garminOf(env, u.id).catch(() => ({ on: false })), healthOf(env, u.id).catch(() => ({ on: false })), stravaOf(env, u.id).catch(() => ({ on: false })),
    (today ? offersFor(env, u.id, { today: true, t, undone: true, strict: true }) : offersFor(env, u.id)).catch(() => null),
    timesOf(env, u.id, from, to).then((rows) => rows.map((r) => ({ day: r.day, start: r.start, stop: r.stop, source: r.source })), () => [])]);
  return { signedIn: true, id: u.id, name: u.name, handle: u.handle, email: u.email, emailOk: !!u.email_ok, photoAt: u.avatar_at || null, ver: k.ver, data: k.data, acts: got.acts, ...(got.more ? { more: true } : {}), ...(got.ids ? { ids: got.ids, since } : {}), at, garmin, health, strava,
    offers: offers || [], ...(today && offers ? { offersToday: true } : {}), times,
    // (the look, as the account has it: its page's Appearance)
    ...appearanceOf(u) };
}
const ID = /^[A-Za-z0-9_-]{1,40}$/;

// (the site's admin: the time trial's, declared access "admin", fitness's admin guard)
async function timeTrialAdmin(request, env) {
  const user = await signedIn(request, env);
  const admin = await adminOf(env);
  if (!admin || String(admin.id) !== String(user.id)) throw new HttpError(403, "Time trial pacing is available to the site admin.");
  return user;
}

async function trialModule({ request, env }, name) {
  const asset = await env.ASSETS.fetch(new Request(new URL("/private-assets/fitness/time-trial/" + name, request.url)));
  if (asset.status !== 200 || !/javascript/i.test(asset.headers.get("Content-Type") || "")) {
    throw new HttpError(503, "The time trial planner could not load.");
  }
  return new Response(asset.body, { headers: {
    "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "private, no-store",
    "Cross-Origin-Resource-Policy": "same-origin", "X-Content-Type-Options": "nosniff"
  } });
}

async function planResponse(env, owner, plan) {
  const admin = await adminOf(env).catch(() => null);
  const isAdmin = admin != null && String(admin.id) === String(owner);
  return json({
    plan: plan && isAdmin && hasHivePasskey(admin) ? { ...plan, canWatch: true } : plan,
    ...(isAdmin ? { canTimeTrial: true } : {})
  });
}

function routeOwner(request, user, required = false) {
  const expected = request.headers.get("X-Inflite-Route-Owner");
  if ((required || expected !== null) && (!/^[A-Za-z0-9_-]{1,128}$/.test(expected || "") || expected !== user.id)) throw new HttpError(401, "Your account changed. Refresh Fitness before continuing.", "session");
}
// Keep only a fingerprint while a search runs. A disconnected Worker request can
// lose its finally block, so ownership also expires against the wall clock.
const routing = new Map();
let sweepAt = 0, searchOrder = 0;
const duplicateSearch = () => new HttpError(409, "This route search is already running.");
const supersededSearch = () => new HttpError(409, "A newer route search has started.");
// A browser can omit Origin on a same-origin GET. A cross-site request
// must never be able to read a setup, even with a valid cookie.
function astraPageOnly(request) {
  if (request.method === "POST" || request.headers.has("Origin")) sameOrigin(request);
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin") throw new HttpError(403, "Open Astra from Fitness.");
}
async function privateSetup({ request, env, user, readBody }) {
  const write = request.method === "POST";
  await pace(env, "astra:setup:" + (write ? "save:" : "read:") + user.id, write ? 180 : 600, 3600e3);
  if (!write) return json(await astraSetup(env, user.id));
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new HttpError(415, "Send your setup as JSON.");
  }
  const result = await saveAstraSetup(env, user.id, await readBody());
  return json(result, result.error ? 409 : 200);
}
async function privateRoad({ request, env }) {
  const post = request.method === "POST";
  if (post || request.headers.has("Origin")) sameOrigin(request);
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin") throw new HttpError(403, "Open Astra to continue.");
  if (post && request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new HttpError(415, "Send the Astra road as JSON.");
  if (post) await pace(env, "astra:road:net:" + hex(await sha256(clientNet(request))), 240, 3600e3);
  const data = post ? await body(request, maxRoadBytes) : undefined;
  const standalone = post && Object.hasOwn(data, "token");
  const user = standalone ? await verifyAstraSession(env, data.token) : await signedIn(request, env);
  routeOwner(request, user, !standalone);
  if (standalone) {
    if (data.owner !== user.id) throw new HttpError(401, "Check the active rider.", "session");
    if (Object.keys(data).some(key => !["token", "owner", "value"].includes(key)))
      throw new HttpError(400, "Check the Astra road request.");
  }
  const value = standalone ? data.value : data, write = value !== undefined;
  await pace(env, "astra:road:" + (write ? "save:" : "read:") + user.id, write ? 60 : 180, 3600e3);
  const result = await astraRoad(env, user.id, value, standalone ? user.sessionDigest : undefined);
  return json(result, result.error ? 409 : 200);
}

async function licence({ request, env }) {
  sameOrigin(request);
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin") throw new HttpError(403, "Open Astra to continue.");
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new HttpError(415, "Send the Astra request as JSON.");
  // Attestation objects can be larger than the other account requests.
  const attestation = request.headers.get("X-Astra-Passkey") === "register";
  const value = await body(request, attestation ? 24576 : 8192);
  const { action } = value, ip = clientNet(request);
  if (attestation && action !== "passkey-add") throw new HttpError(400, "Expected a passkey.");
  if (typeof action === "string" && action.startsWith("passkey-")) return json(await astraPasskey(env,value,ip,request));
  if (typeof action === "string" && action.startsWith("qr-")) return json(await astraQR(env,value,ip,request));
  if (isAstraAccess(action)) return astraAccess(env,value,ip,request);
  if (action === "companion" || action === "handoff") {
    const {id} = await verifyAstraSession(env, value.token);
    if (value.owner !== id) throw new HttpError(401, "Check the active rider.", "session");
    await pace(env, "astra:only:" + action + ":" + id, action === "companion" ? 7800 : 900, 3600e3);
    const link = action === "companion" ? standaloneCompanion : standaloneHandoff;
    return json(await link(await licenceDB(env), id, value.value));
  }
  const result = await astraAccount(env, value, ip, request);
  if (value.action !== "setup") return json(result);
  await pace(env, "astra:only:setup:" + result.id, 600, 3600e3);
  const garage = await standaloneSetup(env, result.id, value.value, result.sessionDigest);
  return json(garage, garage.error ? 409 : 200);
}

// Fitness's routes: the site's cookie, its admin (the time trial's), and the scheduler's secret
const route = routes({
  ...cookieGuards(),
  admin: ({ request, env }) => timeTrialAdmin(request, env),
  server: ({ request, env }) => tickAuthOk(request, env)
});

export const ROUTES = {
  // (anyone: Astra's own accounts, each action checking its own token or passkey; from Astra's page, as JSON: licence)
  "POST astra-licence": route({ access: "public" }, licence),
  // (signed in either with the site's cookie or, from standalone Astra, an Astra session's token in the body: so checked
  // in privateRoad, after the body's read)
  "GET astra-road": route({ access: "session", own: "the site's cookie, or a standalone Astra session's token in the body" }, privateRoad),
  "POST astra-road": route({ access: "session", own: "the site's cookie, or a standalone Astra session's token in the body" }, privateRoad),
  "GET astra-setup": route({ access: "session", origin: astraPageOnly, guard: ({ request, user }) => routeOwner(request, user, true) }, privateSetup),
  "POST astra-setup": route({ access: "session", origin: astraPageOnly, guard: ({ request, user }) => routeOwner(request, user, true), body: { limit: 8192, lazy: true } }, privateSetup),
  "POST ride-weather": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user, true), body: { limit: 256, lazy: true } }, async ({ env, user: user, readBody }) => {
    await pace(env,"fitness:ride-weather:"+user.id,60,3600e3);
    const b=await readBody();
    if(!Number.isFinite(b?.lat)||!Number.isFinite(b.lon)||Math.abs(b.lat)>90||Math.abs(b.lon)>180)
      throw new HttpError(400,"Choose a valid route start.");
    const {hours}=await hoursAt(env,b.lat,b.lon);
    return json({hours:hours.filter(h=>h.t<=Date.now()+36e5 && h.t>Date.now()-36e5)});
  }),
  "POST astra": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user, true), body: { limit: 65536 } }, async ({ env, user: u, body: b }) => {
    if(b?.op==="handoff"){
      await pace(env,"astra:handoff:"+u.id,900,3600e3);
      return json(await handoff(await db(env),u.id,b));
    }
    if(b?.op==="companion"){
      await pace(env,"astra:companion:"+u.id,7800,3600e3);
      return json(await astra(env,u.id,b));
    }
    const limit=b?.op==="create"?12:b?.op==="voice"?2400:b?.op==="signal"?300:600;
    await pace(env,"astra:"+(["create","voice","signal"].includes(b?.op)?b.op:"access")+":"+u.id,limit,3600e3);
    return json(await astra(env,u.id,b));
  }),
  "POST ride-world": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user, true), body: { limit: 1024, lazy: true } }, async ({ request, env, user: user, readBody }) => {
    await pace(env, "fitness:ride-world:" + user.id, 2700, 3600e3);
    return json(await rideWorld(env, user.id, await readBody()));
  }),
  "POST social": route({ access: "session", origin: true, body: { limit: 256 * 1024 } }, async ({ request, env, body: b, user: u }) => {
    if (!b || typeof b.op !== "string") throw new HttpError(400, "Choose a Fitness + action.");
    const read = ["read", "athlete", "thread", "feed", "source", "saved", "search", "plan", "board", "forecast", "track"].includes(b.op);
    await pace(env, "fitness-social:" + (read ? "read:" : "write:") + u.id, read ? 1800 : 300, 3600e3);
    if (["createClub", "createEvent", "follow", "forecast"].includes(b.op))
      await pace(env, "fitness-social:" + b.op + ":" + u.id, b.op === "createClub" ? 5 : 60, 3600e3);
    return json(await social(env, u, b));
  }),
  "GET social/photo": route({ access: "session" }, async ({ request, env, user: u }) => {
    return socialImage(env, u.id, new URL(request.url).searchParams.get("id"));
  }),
  "GET rhythm2": route({access:"session"}, async ({env,user:u}) => json({records:await trainingRecords(env,u.id)})),
  "POST rhythm2/prescriptions": route({access:"session",origin:true,body:{limit:24000}}, async ({env,user:u,body:b}) => json({record:await prescribe(env,u.id,b)})),
  "POST rhythm2/feedback": route({access:"session",origin:true,body:{limit:4000}}, async ({env,user:u,body:b}) => json({record:await sessionFeedback(env,u.id,b)})),
  "POST routes/places": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user, true), body: { limit: 512 } }, async ({ env, user: user, body: data }) => {
    const name = typeof data?.name === "string" ? data.name.trim() : "";
    if (name.length < 2 || name.length > 60) throw new HttpError(400,"Enter a UK town or city.");
    await pace(env,"fxplaces:"+user.id,120,3600e3);
    // Same place provider as Weather. Only a submitted place name goes upstream.
    const params = new URLSearchParams({name,count:"6",language:"en",format:"json",countryCode:"GB"});
    const response = await fetch((env.WXAPP_URL || "https://geocoding-api.open-meteo.com") + "/v1/search?" + params,
      {signal:AbortSignal.timeout(5000)}).catch(()=>null);
    const result = response?.ok && await response.json().catch(()=>null);
    if (!result || result.error) throw new HttpError(503,"Place search is unavailable. Try a map pin.");
    const places = (Array.isArray(result.results) ? result.results : []).filter(p =>
      p?.country_code === "GB" && typeof p.name === "string" &&
      Number.isFinite(p.longitude) && Math.abs(p.longitude)<=180 && Number.isFinite(p.latitude) && Math.abs(p.latitude)<=85
    ).slice(0,6).map(p=>({
      label:[...new Set([p.name,p.admin2,p.admin1].filter(Boolean))].join(", ").slice(0,120),
      point:[p.longitude,p.latitude],
    }));
    return json({places});
  }),
  "POST routes/generate": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user), body: { limit: 1024, lazy: true } }, async ({ request, env, user: u, readBody }) => {
    const query = cleanQuery(await readBody());
    if (!env.ROUTING_APP?.fetch) throw new HttpError(503, "InFlite’s UK router is not ready yet. Please try again shortly.");
    const order = ++searchOrder, key = hex(await sha256(JSON.stringify(query))), now = Date.now();
    if (now >= sweepAt) {
      for (const [id, search] of routing) if (search.until <= now) routing.delete(id);
      sweepAt = now + ROUTE_SEARCH_MS;
    }
    const previous = routing.get(u.id);
    if (previous?.until > now && previous.key === key) throw duplicateSearch();
    const pinned = query.mode === "pins";
    if (pinned) await limit(env, `fxpins:${u.id}`, 60, 3600e3);
    else await limit(env, `fxroutes:${u.id}`, 12, 3600e3);
    const reserveCalls = (count = 1) => limit(env, "fxroutes:capacity", 600, 3600e3, count);
    await reserveCalls(pinned ? 1 : 9);
    // Quotas can yield. Admit the newest eligible request and reject duplicate taps.
    const active = routing.get(u.id);
    if (active?.until > Date.now()) {
      if (active.key === key) throw duplicateSearch();
      if (active.order > order) throw supersededSearch();
    }
    const job = {key, order, until:Date.now() + ROUTE_SEARCH_MS + 5000};
    routing.set(u.id, job);
    const replaced = new AbortController();
    const signal = request.signal ? AbortSignal.any([request.signal, replaced.signal]) : replaced.signal;
    // Abort in the request that owns the fetch and its response stream. Workers
    // cannot operate on another request's I/O, even when sharing an isolate.
    const checkOwner = () => { if (routing.get(u.id) !== job) replaced.abort(); };
    const watcher = setInterval(checkOwner, 1000);
    try {
      const result = await generateRoutes(query, { endpoint: ROUTER_URL, signal, useCorridors: true, reserveAdditionalCall: reserveCalls,
        fetcher: (url, init) => { checkOwner(); init.signal.throwIfAborted(); return env.ROUTING_APP.fetch(new Request(url, init)); } });
      if (routing.get(u.id) !== job) throw supersededSearch();
      return json(result);
    } catch (error) {
      if (routing.get(u.id) !== job) throw supersededSearch();
      throw error;
    } finally {
      clearInterval(watcher);
      if (routing.get(u.id) === job) routing.delete(u.id);
    }
  }),
  // The worker runs on the rider's device. This request contains no course or rider data.
  "POST time-trial/library": route({access:"admin",origin:true,guard:({request,user})=>routeOwner(request,user,true),body:{limit:1500000,lazy:true}}, async ({env,user,readBody})=>{
    await pace(env,"fxrace:"+user.id,480,3600e3);
    const result=await raceRecords(env.DB,user.id,await readBody());
    const response=json({owner:user.id,...result});
    response.headers.set("Cache-Control","private, no-store");
    return response;
  }),
  "GET time-trial/model": route({ access: "admin" }, ctx => trialModule(ctx, "model.js")),
  "GET time-trial/simulation.js": route({ access: "admin" }, ctx => trialModule(ctx, "simulation.js")),
  "GET time-trial/comparison.js": route({ access: "admin" }, ctx => trialModule(ctx, "comparison.js")),
  "POST time-trial/wind": route({ access: "admin", origin: true, body: { limit: 1024 } }, async ({ env, user, body: input }) => {
    await pace(env, `fxttwind:${user.id}`, 60, 3600e3);
    const response = json(await timeTrialWind(env, input));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }),
  "GET routes/plan": route({ access: "session", guard: ({ request, user }) => routeOwner(request, user) }, async ({ request, env, user: u }) => {
    return planResponse(env, u.id, await routePlan(env, u.id));
  }),
  "GET routes/departures": route({ access: "session", guard: ({ request, user }) => routeOwner(request, user) }, async ({ request, env, user: u }) => {
    await pace(env, `fxdepartures:${u.id}`, 30, 3600e3);
    const minutes = Number(new URL(request.url).searchParams.get("minutes"));
    const response = json(await rideDepartures(env, await routePlan(env, u.id), { minutes }));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }),
  "PUT routes/plan": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user), body: { limit: 768 * 1024, lazy: true } }, async ({ request, env, user: u, readBody }) => {
    const b = await readBody();
    await pace(env, `fxrouteplan:${u.id}`, 60, 3600e3);
    return planResponse(env, u.id, await saveRoutePlan(env, u.id, b));
  }),
  "DELETE routes/plan": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user), body: { limit: 1024, lazy: true } }, async ({ request, env, user: u, readBody }) => {
    const b = await readBody();
    if (typeof b.id !== 'string' || !/^r-[a-zA-Z0-9_-]{8,64}$/.test(b.id) || !UUID_RE.test(b.version || '')) throw new HttpError(400, "Choose the route to remove.");
    await pace(env, `fxrouteplan:${u.id}`, 60, 3600e3);
    await dropRoutePlan(env, u.id, { expected: b.id, version: b.version });
    return json({ plan: await routePlan(env, u.id) });
  }),
  // (anyone: signed out is an answer too)
  "GET me": route({ access: "public" }, async ({ request, env }) => {
    const u = await cookieUser(request, env);
    if (!u) return json({ signedIn: false });
    const q = new URL(request.url).searchParams, since = Number(q.get("since")), t = Date.now();
    return withCookie(json(await view(env, u, Number.isFinite(since) && since > 0 ? since : null, { today: q.get("today") === "1", tz: q.get("tz"), t })), request, env, u.token);
  }),
  // (the rest of your activities, older than one the phone has: a page at a time, after the newest came with me)
  "GET me/older": route({ access: "session" }, async ({ request, env, user: u }) => {
    const q = new URL(request.url).searchParams, start = Number(q.get("start")), id = q.get("id") || "";
    if (!Number.isFinite(start) || !ID.test(id)) throw new HttpError(400, "Bad request.");
    return json(await olderActs(env, u.id, start, id));
  }),
  "PUT me": route({ access: "session", origin: true, body: { limit: 512 * 1024 } }, async ({ request, env, body: b, user: u }) => {
    await pace(env, `fxstate:${u.id}`, 600, 3600e3);
    const r = await saveState(env, u.id, Number.isInteger(b.base) ? b.base : -1, cleanState(b.data));
    return json(r, r.conflict ? 409 : 200);
  }),
  // (a form: meta, the activity's figures as JSON, and file)
  "POST acts": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user) }, async ({ request, env, user: u }) => {
    const said = Number(request.headers.get("Content-Length"));
    // (its size said up front, and no more than that: one that doesn't say isn't read)
    if (!(said > 0)) throw new HttpError(411, "Bad request.");
    if (!(said <= MAX_FILE + 64 * 1024)) throw new HttpError(413, "That file is too big to keep (25 MB at most).");
    let form;
    try {
      form = await new Response(await readCapped(request, MAX_FILE + 64 * 1024, "That file is too big to keep (25 MB at most)."),
        { headers: { "Content-Type": request.headers.get("Content-Type") || "" } }).formData();
    } catch (e) { throw e instanceof HttpError ? e : new HttpError(400, "Bad request."); }
    const file = form.get("file"), metaText = form.get("meta");
    if (!file || typeof file === "string" || typeof metaText !== "string" || metaText.length > 16 * 1024) throw new HttpError(400, "Bad request.");
    let meta; try { meta = cleanAct(JSON.parse(metaText)); } catch (e) { throw e instanceof HttpError ? e : new HttpError(400, "Bad request."); }
    const r = await addActivity(env, u.id, meta, new Uint8Array(await file.arrayBuffer()));
    // (one that was waiting from Garmin: waiting no longer; a multisport file's parts are g<id>-2 and on)
    const g = /^g(\d{1,20})(-\d+)?$/.exec(meta.id);
    if (g) await done(env, u.id, g[1]);
    // (and Strava's: s<id>)
    const sv = /^s(\d{1,20})(-\d+)?$/.exec(meta.id);
    if (sv) await sDone(env, u.id, sv[1]);
    return json(r);
  }),
  "GET acts/:id": route({ access: "session", guard: ({ request, user }) => routeOwner(request, user) }, async ({ request, env, id, user: u }) => {
    const f = await activityFile(env, u.id, id);
    // (not kept by the browser: a shared computer's next account mustn't find it there; the app keeps its own copy,
    // cleared as you sign out)
    return new Response(f.body, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" } });
  }),
  "PUT acts/:id": route({ access: "session", origin: true }, async ({ request, env, id, user: u }) => {
    const said = Number(request.headers.get("Content-Length"));
    if (!(said > 0)) throw new HttpError(411, "Bad request.");
    if (!(said <= MAX_FILE + 16 * 1024)) throw new HttpError(413, "That file is too big to keep (25 MB at most).");
    let form;
    try {
      form = await new Response(await readCapped(request, MAX_FILE + 16 * 1024, "That file is too big to keep (25 MB at most)."),
        { headers: { "Content-Type": request.headers.get("Content-Type") || "" } }).formData();
    } catch (e) { throw e instanceof HttpError ? e : new HttpError(400, "Bad request."); }
    const file = form.get("file"), metaText = form.get("meta");
    if (!file || typeof file === "string" || typeof metaText !== "string" || metaText.length > 4096) throw new HttpError(400, "Bad request.");
    let meta; try { meta = JSON.parse(metaText); } catch (_) { throw new HttpError(400, "Bad request."); }
    return json(await replaceFile(env, u.id, id, { type: meta?.type, file: meta?.file }, new Uint8Array(await file.arrayBuffer())));
  }),
  "PATCH acts/:id": route({ access: "session", origin: true, body: {} }, async ({ request, env, id, body: b, user: u }) => {
    if (b.name === undefined) await addFigures(env, u.id, id, b);
    else await renameActivity(env, u.id, id, b.name);
    return json({ ok: true });
  }),
  "DELETE acts/:id": route({ access: "session", origin: true }, async ({ request, env, id, user: u }) => {
    await deleteActivity(env, u.id, id);
    return json({ ok: true });
  }),
  "GET acts/:id/review": route({ access: "session", guard: ({ request, user }) => routeOwner(request, user, true) }, async ({ request, env, id, user: u }) => {
    return json(await activityReview(env, u.id, id));
  }),
  "PUT acts/:id/review": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user, true), body: { limit: 8 * 1024, lazy: true } }, async ({ request, env, id, user: u, readBody }) => {
    const { base, review } = await readBody();
    const saved = await saveActivityReview(env, u.id, id, base, review);
    return json(saved, saved.conflict ? 409 : 200);
  }),
  "GET garmin": route({ access: "session" }, async ({ env, user }) => json(await garminOf(env, user.id))),
  "POST garmin": route({ access: "session", origin: true, body: { limit: 8 * 1024 } }, async ({ request, env, body: b, user: u }) => {
    return json(await connect(env, u.id, b.key));
  }),
  "DELETE garmin": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    await disconnect(env, u.id);
    // (and, where asked, every activity it brought in)
    const gone = new URL(request.url).searchParams.get("acts") === "1" ? await dropFrom(env, u.id, "g") : 0;
    return json({ on: false, gone });
  }),
  "POST garmin/fetch": route({ access: "session", origin: true, body: {} }, async ({ request, env, body: b, user: u }) => {
    // (all your history coming in: a batch a time, so many more)
    // (the bigger budget only while the server has all your history coming in: not for the asking)
    const all = b.all === true && (await bringingBack(env, u.id));
    if (b.force) await limit(env, all ? `fxgarminallnow:${u.id}` : `fxgarminnow:${u.id}`, all ? 600 : 30, 3600e3);
    return json(await fetchNew(env, u.id, { force: b.force === true }));
  }),
  "POST garmin/all": route({ access: "session", origin: true }, async ({ request, env, user }) => {
    return json(await allHistory(env, user.id));
  }),
  "GET garmin/new/:id": route({ access: "session" }, async ({ request, env, id, user: u }) => {
    return new Response(await waitingFile(env, u.id, id), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" } });
  }),
  "DELETE garmin/new/:id": route({ access: "session", origin: true }, async ({ request, env, id, user: u }) => {
    await done(env, u.id, id);
    return json({ ok: true });
  }),
  // ---- Strava: connected by Strava's own sign-in (functions/_strava.js) ----
  "GET strava": route({ access: "session" }, async ({ env, user }) => json(await stravaOf(env, user.id))),
  "POST strava/connect": route({ access: "session", origin: true }, async ({ request, env, user }) => {
    return json(await connectUrl(env, user.id, new URL(request.url).origin));
  }),
  // (back from Strava's page, a whole page's visit: to the app, saying how it went)
  // (anyone: Strava's page sends the browser back here; signed in, it's connected)
  "GET strava/back": route({ access: "public" }, async ({ request, env }) => {
    const url = new URL(request.url), u = await cookieUser(request, env).catch(() => null);
    const said = u ? await connectBack(env, u.id, url.searchParams) : "error";
    return new Response(null, { status: 302, headers: { Location: `${url.origin}/#strava=${said}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  }),
  "DELETE strava": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    await disconnectStrava(env, u.id);
    const gone = new URL(request.url).searchParams.get("acts") === "1" ? await dropFrom(env, u.id, "s") : 0;
    return json({ on: false, ready: true, gone });
  }),
  "POST strava/fetch": route({ access: "session", origin: true, body: {} }, async ({ request, env, body: b, user: u }) => {
    if (b.force) await limit(env, `fxstravanow:${u.id}`, 30, 3600e3);
    // (Strava's allowance is the whole app's, not each person's: asks made now take no more than their share of it
    // (functions/_strava.js stravaShare); past that, the scheduler's turns carry on, and the app's told Strava's busy)
    if (b.force === true && !(await stravaShare(env))) return json({ ...(await fetchStrava(env, u.id)), said: "busy" });
    return json(await fetchStrava(env, u.id, { force: b.force === true }));
  }),
  "POST strava/all": route({ access: "session", origin: true }, async ({ request, env, user }) => {
    return json(await stravaAll(env, user.id));
  }),
  "GET strava/new/:id": route({ access: "session" }, async ({ request, env, id, user: u }) => {
    return new Response(await sWaitingFile(env, u.id, id), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" } });
  }),
  "DELETE strava/new/:id": route({ access: "session", origin: true }, async ({ request, env, id, user }) => {
    await sDone(env, user.id, id);
    return json({ ok: true });
  }),
  // (one of yours sent to Strava, as you ask on the ride, and how it's going: functions/_strava.js stravaUpload)
  "POST strava/up/:id": route({ access: "session", origin: true }, async ({ request, env, id, user }) => {
    return json(await stravaUpload(env, user.id, id));
  }),
  "GET strava/up/:id": route({ access: "session" }, async ({ env, id, user }) => json(await stravaUpState(env, user.id, id))),
  // (Strava's word, from Strava: its check as the subscription's made, and each event after; answered at once)
  // (Strava itself: its check carries the token it was given, hookCheck; its events are only a word to look again)
  "GET strava/hook": route({ access: "public" }, async ({ request, env }) => json(await hookCheck(env, new URL(request.url).searchParams))),
  "POST strava/hook": route({ access: "public", body: { limit: 16 * 1024, lazy: true } }, async ({ request, env, readBody }) => {
    await pace(env, `fxstravahook:${clientNet(request)}`, 300, 3600e3);
    await hookEvent(env, await readBody().catch(() => null)).catch((e) => console.error("strava hook", e.message));
    return json({ ok: true });
  }),
  "GET health": route({ access: "session" }, async ({ env, user }) => json(await healthOf(env, user.id))),
  "POST health/key": route({ access: "session", origin: true }, async ({ request, env, user }) => {
    return json(await healthKey(env, user.id));
  }),
  "DELETE health": route({ access: "session", origin: true }, async ({ request, env, user }) => {
    return json(await healthOff(env, user.id));
  }),
  // (from Shortcuts on the phone, not the page: its key, not the site's cookie, says whose it is)
  // (the Shortcut's, by the account's Health key, in the address or the header: keyFirst, then takeNight. Its body's read
  // by Health's own reader)
  "POST health": route({ access: "public", own: "the account's Health key (keyFirst)" }, async ({ request, env }) => { keyFirst(request); return json(await takeNight(env, request, await healthBody(request))); }),
  "POST health/:id": route({ access: "public", own: "the account's Health key (keyFirst)" }, async ({ request, env, id }) => { keyFirst(request, id); return json(await takeNight(env, request, await healthBody(request), id)); }),
  // (the weather for a ride today: functions/_fitwx.js; none, where it can't be had)
  "GET weather": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `fxwx:${u.id}`, 120, 3600e3);
    try { return json(await rideWeather(env, u.id, request)); } catch (e) { return json({ place: null, error: "The forecast isn’t available right now." }); }
  }),
  "GET push-key": route({ access: "public" }, async ({ env }) => json({ key: await pushKey(env) })),
  "POST push": route({ access: "session", origin: true, body: { limit: 16 * 1024, lazy: true } }, async ({ request, env, user: u, readBody }) => {
    return json(await setMorning(env, u.id, await readBody(), u.sessionHash || null));
  }),
  "POST push-move": route({ access: "session", origin: true, body: { limit: 8 * 1024, lazy: true } }, async ({ request, env, user: u, readBody }) => {
    return json(await moveMorning(env, u.id, await readBody(), u.sessionHash || null));
  }),
  "POST ride-push": route({ access: "session", origin: true, body: { limit: 8 * 1024, lazy: true } }, async ({ request, env, user: u, readBody }) => {
    return json(await setRideAlerts(env, u.id, await readBody(), u.sessionHash || null));
  }),
  "DELETE ride-push": route({ access: "session", origin: true, body: {} }, async ({ request, env, body: b, user: u }) => {
    return json(await stopRideAlerts(env, u.id, b.endpoint));
  }),
  "DELETE push": route({ access: "session", origin: true, body: {} }, async ({ request, env, body: b, user: u }) => {
    await stopMorning(env, u.id, b.endpoint);
    return json({ on: false });
  }),
  // (the coming days, for InFlite Today: what's planned each, as this phone has it, kept in place of the last)
  "POST today": route({ access: "session", origin: true, body: { limit: 32 * 1024, lazy: true } }, async ({ request, env, user: u, readBody }) => {
    await pace(env, `fxtoday:${u.id}`, 120, 3600e3);
    return json(await setSnapshot(env, u.id, await readBody()));
  }),
  // (a plan from Chat: added to your plan here, so yes, or not wanted, no; the plan itself is the phone's to change. And
  // one of Today's own rides: yes as it's added or kept here (a tap, so it's taken), no as it's undone, from added too)
  "POST offers/:id": route({ access: "session", origin: true, body: { limit: 4 * 1024 } }, async ({ request, env, id, body: b, user: u }) => {
    const t = Date.now();
    await pace(env, `fxoffer:${u.id}`, 120, 3600e3);
    if (!(await answerOffer(env, u.id, id, b.answer, { t }))) throw new HttpError(404, "That plan isn’t there any more.");
    return json({ ok: true });
  }),
  // (a ride's time of day, set here: Ride At on today's session, or any of the coming week's; one a day, in place of
  // any other that day, Today's included; and cleared. functions/_fittimes.js checks the time: five-minute steps, 15
  // minutes to 6 hours, on the day it says in the zone it says)
  // Today can only move the exact solo ride that was reviewed. The reverse
  // change uses the same conditional update, even after another tab has edited it.
  "PUT reviewed-time": route({ access: "session", origin: true, guard: ({ request, user }) => routeOwner(request, user, true), body: { limit: 1024, lazy: true } }, async ({ request, env, user: u, readBody }) => {
    await pace(env, "fxtime:" + u.id, 120, 3600e3);
    const { day, tz, start, stop, expect } = (await readBody()) || {};
    const t = Date.now();
    if (![start, stop, expect?.start, expect?.stop].every(Number.isSafeInteger) ||
        !zoneOk(tz) || expect.source !== "set" || stop-start !== expect.stop-expect.start ||
        start === expect.start || Math.min(start,expect.start) <= t ||
        ![start,stop-1,expect.start,expect.stop-1].every(at => at <= t+WEEK && dayIn(tz,at) === day)) {
      throw new HttpError(409, "Review the latest ride time in Fitness.");
    }
    const time = await setTime(env, u.id, {day,tz,start,stop,sport:"ride",source:"set"}, {t,expect});
    if (!time) throw new HttpError(409, "Your ride changed. Check Fitness for the latest time.");
    return json({time});
  }),
  "PUT time": route({ access: "session", origin: true, body: { limit: 1024 } }, async ({ request, env, body: b, user: u }) => {
    const t = Date.now();
    await pace(env, `fxtime:${u.id}`, 120, 3600e3);
    const row = { day: b?.day, start: b?.start, stop: b?.stop, tz: b?.tz, sport: "ride", source: "set" };
    if (Number.isSafeInteger(row.stop) && row.stop <= t) throw new HttpError(409, "That time has passed.");
    if (Number.isSafeInteger(row.start) && row.start > t + WEEK + 86400e3) throw new HttpError(400, "Choose a time in the coming week.");
    const x = await setTime(env, u.id, row, { t });
    return json({ time: { day: x.day, start: x.start, stop: x.stop, source: x.source } });
  }),
  "DELETE time": route({ access: "session", origin: true, body: { limit: 1024 } }, async ({ request, env, body: b, user: u }) => {
    await pace(env, `fxtime:${u.id}`, 120, 3600e3);
    if (typeof b?.day !== "string" || !/^\d{4}-\d\d-\d\d$/.test(b.day)) throw new HttpError(400, "Bad request.");
    await dropTime(env, u.id, b.day);
    return json({ ok: true });
  }),
  "POST garmin-tick": route({ access: "server" }, async ({ request, env }) => {
    // (the morning's notices first, quick and due now, so a slow Garmin or Strava can't hold them past the tick's time)
    const morning = await morningTick(env).catch(() => null);
    const [garmin, strava] = await Promise.all([garminTick(env), stravaTick(env).catch(() => null)]);
    return json({ ...garmin, morning, strava });
  }),
  // Signed in on the account's page, for Fitness (functions/_handback.js): the code it was handed back with, and the
  // word Fitness kept for it; where the browser shares the site's sign-in, it's the one the page just made, and that's
  // all; where it doesn't (a Home Screen app, or a test server's separate addresses), Fitness's own, given to the browser
  // and no fresher than the page's
  // (answered as GET me is: with today: 1 and tz, InFlite Today's own rides and the week's times, by the phone's zone)
  "POST handback": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, readBody }) => {
    const b = await readBody(), t = Date.now(), how = { today: b?.today === 1 || b?.today === true, tz: typeof b?.tz === "string" ? b.tz : null, t };
    const { row, u, authAt } = await takeHandback(env, request, "fitness", b);
    const c = await cookieUser(request, env).catch(() => null);
    if (c && c.sessionHash === row.session) return withCookie(json(await view(env, c, null, how)), request, env, c.token);
    const token = await issueSession(env, u.id, request, authAt, row.session);
    return withSession(json(await view(env, u, null, how)), request, env, hex(await sha256(token)), true);
  }),
  // The account's own page, opened signed in as you (Fitness's account card): a code good once, for a minute, for this
  // sign-in, which the page swaps for one of its own, in whichever browser it opens in
  "POST account-link": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    const D = await db(env), t = Date.now();
    await limit(env, "handoff:" + u.id, 30, 15 * 60e3);
    const code = randomToken(24);
    await D.batch([D.prepare("DELETE FROM pg_handoff WHERE expires < ?").bind(t),
      D.prepare("INSERT INTO pg_handoff (hash, user_id, session, expires) VALUES (?, ?, ?, ?)").bind(hex(await sha256(code)), u.id, u.sessionHash, t + 60e3)]);
    return json({ code });
  }),
  // signing out, and the profile, as on every such page on the site (signing in is the account's page's)
  ...accountRoutes(view, { signIn: false }),
};

export async function onRequest(context) {
  const ctx = schemaContext(context);
  const url = new URL(ctx.request.url), parts = [].concat(ctx.params.path || []);
  const review = parts[0] === "acts" && parts.length === 3 && parts[2] === "review" && ID.test(parts[1]);
  const id = review || (parts[0] === "acts" && parts.length === 2 && ID.test(parts[1])) ? parts[1]
    : (parts[0] === "garmin" || parts[0] === "strava") && parts[1] === "new" && parts.length === 3 && /^\d{1,20}$/.test(parts[2]) ? parts[2]
    : parts[0] === "strava" && parts[1] === "up" && parts.length === 3 && ID.test(parts[2]) ? parts[2]
    : parts[0] === "health" && parts.length === 2 && /^fxh_[A-Za-z0-9_-]{20,80}$/.test(parts[1]) ? parts[1]
    : parts[0] === "offers" && parts.length === 2 && UUID_RE.test(parts[1]) ? parts[1] : null;
  const path = review ? "acts/:id/review" : id ? parts.slice(0, -1).join("/") + "/:id" : parts.join("/");
  const route = ROUTES[`${ctx.request.method} ${path}`];
  // The standalone Astra host gets only the recorder API subset.
  const tick = parts[0] === "garmin-tick" && tickHost(url.hostname, ctx.env);
  if (!route || !(isAstra(url, ctx.env) ? allowsAstraApi(ctx.request) : isFitness(url, ctx.env) || tick)) return json({ error: "Not found." }, 404);
  try { return await route({ ...ctx, id }); }
  catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, field: e.field }, e.status);
    const code = await logError(ctx.env, "fitness api", e);
    return json({ error: "Something went wrong. Try again in a moment.", code }, 500);
  }
}
