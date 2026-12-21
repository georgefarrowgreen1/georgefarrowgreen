// Your georgefarrowgreen.com account, in Fitness: signing in (on the account's own page, where every app on the site
// signs in, and handed back here: functions/_handback.js), and keeping your record and your activities with it, so
// they're the same on every phone and computer you're signed in on (functions/_fitness.js). The sign-in is the site's:
// signed in anywhere on it in this browser, Fitness is too. The page never holds the sign-in itself (the browser keeps
// it, out of any page's reach); it asks with it.

const API = "/api/fitness";
// (iOS 15 has no AbortSignal.timeout: the same, by hand, as the account's page and Weather have)
if (typeof AbortSignal !== "undefined" && !AbortSignal.timeout) AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
// (Safari before 17.4, and so Astra for Mac on macOS 14.0 to 14.3, has no AbortSignal.any: the first signal to
// abort aborts the one returned, with its reason)
if (typeof AbortSignal !== "undefined" && !AbortSignal.any) AbortSignal.any = (signals) => {
  const c = new AbortController();
  for (const s of signals) {
    if (s.aborted) { c.abort(s.reason); break; }
    s.addEventListener("abort", () => c.abort(s.reason), { once: true, signal: c.signal });
  }
  return c.signal;
};
async function call(path, { method = "GET", body, form, raw = false, wait = 30000, owner } = {}) {
  let r;
  try {
    const headers = { ...(body ? { "Content-Type": "application/json" } : {}), ...(owner ? { "X-Inflite-Route-Owner": owner } : {}) };
    r = await fetch(`${API}/${path}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined),
      credentials: "same-origin", signal: AbortSignal.timeout(wait) });
  } catch (e) { throw failed(e); }
  return answer(r, raw);
}
// (no answer: offline; or, the network there, none in time, the server slow rather than you offline, and said so.
// Either's tried again later, as offline is: slow says which)
function failed(e) {
  const slow = (e?.name === "TimeoutError" || e?.name === "AbortError") && navigator.onLine !== false;
  return Object.assign(new Error(slow ? "Fitness is taking too long to answer. Try again in a moment." : "You’re offline. Try again when you’re back online."), { offline: true, slow });
}
async function answer(r, raw = false) {
  // (cut off part way, by the time given running out or the network going: no answer, not an empty one, which would
  // read as signed out)
  if (raw && r.ok) return new Uint8Array(await r.arrayBuffer().catch((e) => { throw failed(e); }));
  const j = await r.json().catch((e) => { if (r.ok && e?.name !== "SyntaxError") throw failed(e); return {}; });
  if (!r.ok && r.status !== 409) throw Object.assign(new Error(j.error || `Something went wrong (${r.status}).`), { status: r.status });
  return { status: r.status, ...j };
}
// who's signed in, your record and your activities: { signedIn, name, handle, photoAt, ver, data, acts }
// (since: only the activities changed since then, and every one's id, for a phone that has the rest: { ..., ids, at })
// (the one theme.js asked for as the page was read, where it's the same ask: taken up once)
// (and, from this build on, InFlite Today's own rides among the plans (today=1), and the rides' times of day by this
// phone's days (tz): meQuery, as theme.js asks it too)
export const meQuery = (s) => { let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) {} return `me?${s ? `since=${s}&` : ""}today=1${tz ? `&tz=${encodeURIComponent(tz)}` : ""}`; };
export function me(since = null) {
  const s = since ? Math.round(since) : null, early = globalThis.fxEarly;
  globalThis.fxEarly = null;
  // (asked again where that had no answer, or one cut off: not where the account answered with an error; and only the
  // same ask: one from an older theme.js, without Today's rides, isn't)
  if (early && early.since === s && early.today) return early.got.then((r) => answer(r)).catch((e) => (e?.status ? Promise.reject(e) : call(meQuery(s))));
  return call(meQuery(s));
}
// the activities older than one you have (its start and id), a page at a time → { acts, more }
export const older = (start, id) => call(`me/older?start=${Math.round(start)}&id=${encodeURIComponent(id)}`);
// a change to the record, made from version base: { ver, data } as kept now; or { conflict, ver, data } where it's
// moved on meanwhile
export const save = (base, data) => call("me", { method: "PUT", body: { base, data } });
// an activity: its figures (meta) and its file as it was imported → { kept } or { already }
export function upload(meta, name, bytes, owner) {
  const form = new FormData();
  form.append("meta", JSON.stringify(meta));
  form.append("file", new Blob([bytes]), name);
  return call("acts", { method: "POST", form, owner, wait: 120000 });
}
// an activity's file, as it was before it was gzipped (one kept before that, as it is)
export const fileOf = async (id, owner) => gunzip(await call(`acts/${encodeURIComponent(id)}`, { raw: true, wait: 60000, owner }));
// its file again, made smaller here (written as FIT, gzipped) → { kept, size }
export function replaceFile(id, meta, name, bytes) {
  const form = new FormData();
  form.append("meta", JSON.stringify(meta));
  form.append("file", new Blob([bytes]), name);
  return call(`acts/${encodeURIComponent(id)}`, { method: "PUT", form, wait: 120000 });
}
// Files gzipped here before they're kept, and unpacked as they come back (the browser's own (de)compression; one that
// has none sends them as they are)
const pipe = async (u8, stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());
export const canGzip = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";
export const gzip = async (u8) => (canGzip() ? pipe(u8, new CompressionStream("gzip")) : u8);
export const gunzip = async (u8) => (u8.length > 18 && u8[0] === 0x1f && u8[1] === 0x8b ? pipe(u8, new DecompressionStream("gzip")) : u8);
export const rename = (id, name) => call(`acts/${encodeURIComponent(id)}`, { method: "PATCH", body: { name } });
export const addFigures = (id, figs) => call(`acts/${encodeURIComponent(id)}`, { method: "PATCH", body: figs });
export const remove = (id) => call(`acts/${encodeURIComponent(id)}`, { method: "DELETE" });
export const loadReview = (id, owner) => call(`acts/${encodeURIComponent(id)}/review`, { owner });
export const saveReview = (id, owner, base, review) => call(`acts/${encodeURIComponent(id)}/review`, { method: "PUT", owner, body: { base, review } });

// ---- the account's own page ----
// At InFlite's hub (inflite.ai/fitness/: IFL.hub.on, the marker the hub's server puts on the page, never the address),
// the site's own account.<site> (staging's next. taken off); and a signed-out Fitness signs in through Chats there,
// coming back to this page (IFL.hub.signIn: /chats/#signin-start&then=/fitness/…). The hub is handed over once, as the
// app starts (app.js)
let hub = null;
export const atHub = (h) => { hub = h?.on ? h : null; };
// signed out at the hub: on to the hub's sign-in → true; anywhere else nothing done → false (the account's page, below)
export const hubSignIn = () => (hub ? hub.signIn() === true : false);
// (beside this app's own address: fitness.<site> → account.<site>; at the hub, the site's; nowhere else is there one to
// sign in on)
export const accountPage = () => /(^|\.)inflite\.ai$/.test(location.hostname) ? "https://inflite.ai/account/" : (hub ? `${location.protocol}//account.${location.host.replace(/^next\./, "")}/`
  : location.hostname.startsWith("fitness.") ? `${location.origin.replace("//fitness.", "//account.")}/` : null);
// (and the sign-in page beside it, auth.<site>, where every sign-in and sign-out on the site happens; none locally)
export const authPage = () => { if (/(^|\.)inflite\.ai$/.test(location.hostname)) return "https://inflite.ai/auth/"; const p = accountPage(); return p && !/\.localhost[:/]/.test(p) ? p.replace("//account.", "//auth.") : null; };
// signed out here: on to the sign-in page, which says so and offers the way back (app: this one's name there)
export const outVia = (app) => { const p = authPage(); if (p) location.assign(`${p}#${new URLSearchParams({ signout: app, back: `${location.origin}/` })}`); };
// opened signed in as you: a code good once, for a minute (functions/api/fitness account-link)
export const accountLink = () => call("account-link", { method: "POST", body: {} });
export const signOut = () => call("signout", { method: "POST", body: {} });
export const photoUrl = (at) => `${API}/me/photo?v=${at}`;

// ---- signing in, on the account's page ----
// A word for this sign-in, kept on this device till it's used: its hash (ask) goes to the account's page, and the code
// that comes back is good only with the word itself (functions/_handback.js)
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function signInWord() {
  const word = b64url(crypto.getRandomValues(new Uint8Array(32)));
  return { word, ask: b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(word))) };
}
// the code it came back with, and the word, swapped for the sign-in: the account, as me() has it
// (answered as GET me is: with InFlite Today's own rides and the week's times, by this phone's zone)
export const handback = (code, verifier) => { let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) {} return call("handback", { method: "POST", body: { code, verifier, today: 1, ...(tz ? { tz } : {}) } }); };

// ---- in step ----
// Your record as this device has it, put together with the account's where another device changed it meanwhile: each
// part this device has changed since they were last in step (dirty) this device's, the rest the account's. The days of
// swaps and of how you felt are joined (this device's winning where both have one; but a plan chosen here starts its
// swaps afresh), and so are your own workouts: one added on either kept, one deleted on either gone (base: the workouts'
// ids when the two were last in step, so a workout missing from one is known to be new or gone)
export function merge(theirs, mine, dirty, base = []) {
  const out = { ...(theirs || {}) }, was = new Set(base);
  for (const k of dirty) {
    if ((k === "swaps" && !dirty.has("plan")) || k === "feel") out[k] = { ...(theirs?.[k] || {}), ...(mine[k] || {}) };
    else if (k === "workouts") {
      const ws = (d) => (Array.isArray(d?.workouts) ? d.workouts : []), theirIds = new Set(ws(theirs).map((w) => w.id)), myIds = new Set(ws(mine).map((w) => w.id));
      out.workouts = [...ws(mine).filter((w) => theirIds.has(w.id) || !was.has(w.id)), ...ws(theirs).filter((w) => !myIds.has(w.id) && !was.has(w.id))];
    } else out[k] = mine[k];
  }
  return out;
}
// (the workouts' ids in a record: what merge's base is made of)
export const workoutIds = (d) => (Array.isArray(d?.workouts) ? d.workouts.map((w) => w.id) : []);
// Garmin Connect, by your Personal API key (functions/_garmin.js): { on, ok, said, last, waiting: [{ id, start, name }] }
export const garmin = () => call("garmin");
export const garminConnect = (key) => call("garmin", { method: "POST", body: { key }, wait: 120000 });
// (acts: and every activity it brought in, removed)
export const garminDisconnect = (acts = false) => call(`garmin${acts ? "?acts=1" : ""}`, { method: "DELETE" });
export const garminFetch = (force = false, all = false) => call("garmin/fetch", { method: "POST", body: { force, ...(all ? { all } : {}) }, wait: 120000 });
// all your history on Garmin, not just six months (functions/_garmin.js allHistory) → as garmin(), with { back, backAt }
export const garminAll = () => call("garmin/all", { method: "POST", body: {}, wait: 120000 });
export const garminFile = (id) => call(`garmin/new/${encodeURIComponent(id)}`, { raw: true, wait: 60000 });
// Apple Health, by a Shortcut (functions/_health.js): { on, since, last, said, well }; a new key for it ({ key }, shown once)
export const health = () => call("health");
export const healthKey = () => call("health/key", { method: "POST", body: {} });
export const healthOff = () => call("health", { method: "DELETE" });
export const garminDone = (id) => call(`garmin/new/${encodeURIComponent(id)}`, { method: "DELETE" });
// Strava (functions/_strava.js): Strava's own page to say yes on → { url }; then as Garmin's, each new one's file waiting
export const stravaConnect = () => call("strava/connect", { method: "POST", body: {} });
export const stravaDisconnect = (acts = false) => call(`strava${acts ? "?acts=1" : ""}`, { method: "DELETE" });
export const stravaFetch = (force = false) => call("strava/fetch", { method: "POST", body: { force }, wait: 120000 });
// one of yours sent to Strava, and how it's going (functions/_strava.js stravaUpload)
export const stravaSend = (id) => call(`strava/up/${encodeURIComponent(id)}`, { method: "POST", body: {}, wait: 60000 });
export const stravaSent = (id) => call(`strava/up/${encodeURIComponent(id)}`);
export const stravaAll = () => call("strava/all", { method: "POST", body: {}, wait: 120000 });
export const stravaFile = (id) => call(`strava/new/${encodeURIComponent(id)}`, { raw: true, wait: 60000 });
export const stravaDone = (id) => call(`strava/new/${encodeURIComponent(id)}`, { method: "DELETE" });
// The morning notification on this phone (functions/_fitpush.js): the key subscriptions are made with; on (or its
// time or words sent again): { sub, at, tz, days }; and off
// The weather where you ride, the next day and a half, hour by hour (functions/_fitwx.js): { place, offset, hours }
export const rideWeather = () => call("weather");
export const pushKey = () => call("push-key");
export const morning = (b) => call("push", { method: "POST", body: b });
export const morningOff = (endpoint) => call("push", { method: "DELETE", body: { endpoint } });
// The coming days, as this phone has them planned, for InFlite Today (functions/_fittoday.js): { tz, units, days }
export const today = (b) => call("today", { method: "POST", body: b });
// A plan made in Chat (GET me's offers: functions/_fitshare.js) answered here: "yes", added to your plan, or "no"; and one
// of InFlite Today's own rides: "yes" as it's added or kept, "no" as it's undone
export const offer = (id, answer) => call(`offers/${encodeURIComponent(id)}`, { method: "POST", body: { answer } });
// A ride's time of day, set here (Ride At: functions/_fittimes.js): { day: "YYYY-MM-DD", start, stop, tz } → { time:
// { day, start, stop, source } }; and cleared, for a day
export const setTime = (b) => call("time", { method: "PUT", body: b });
export const dropTime = (day) => call("time", { method: "DELETE", body: { day } });


export {call as trainingCall};
// Only this small facade is loaded by classic Fitness. The complete account
// controller and planner load when the beta is opened or already enabled.
export function createCoach({owner,create}){
 let client=null,pending=null,version=0,error=null;
 const ready=()=>!!client?.ready();
 const state=()=>client?.state()||{error};
 function load(options){
  if(client)return client.load(options);if(pending)return pending;
  const id=owner(),v=version;error=null;
  const p=Promise.resolve().then(create).then(c=>{if(version!==v||owner()!==id)throw Error('The signed-in account changed.');client=c;return c.load(options);}).catch(e=>{if(version===v)error=e.message;throw e;}).finally(()=>{if(pending===p)pending=null;});pending=p;return p;
 }
 const proxy=key=>(...args)=>client?client[key](...args):Promise.reject(Error('Open Rhythm 2.0 first.'));
 return {ready,state,load,plan:(...args)=>client?.plan(...args)||null,workout:id=>client?.workout(id)||null,record:proxy('record'),feedback:proxy('feedback'),reset(){version++;client?.reset();client=null;pending=null;error=null;}};
}

// ---- the outbox: changes this device hasn't saved to the account yet, kept on it (IndexedDB, app.js) so that one made
// offline, or the app closed before it went, isn't lost: put back over the account's record as the app opens, and sent ----
const PARTS = new Set(["profile", "plan", "rhythm", "swaps", "feel", "workouts", "prefs"]);
// → what to keep: the account's id, the parts changed, the record as this device has it, and the workouts it last had in step
export function outboxEntry(id, dirty, record, base = []) {
  const parts = [...dirty].filter((k) => PARTS.has(k));
  return id && parts.length ? { v: 1, id, parts, data: record, base: [...base], at: Date.now() } : null;
}
// (kept as text) → the outbox, for this account only, or null (another account's, unreadable, or empty)
export function outboxFor(raw, id) {
  let box = raw;
  if (typeof raw === "string") { try { box = JSON.parse(raw); } catch (_) { return null; } }
  if (!box || box.v !== 1 || !id || box.id !== id || !box.data || typeof box.data !== "object") return null;
  const parts = (Array.isArray(box.parts) ? box.parts : []).filter((k) => PARTS.has(k));
  return parts.length ? { ...box, parts, base: Array.isArray(box.base) ? box.base : [] } : null;
}
// → the account's record with the outbox's changes put back over it (as when they're sent: merge)
export const withOutbox = (theirs, box) => merge(theirs, box.data, new Set(box.parts), box.base);
