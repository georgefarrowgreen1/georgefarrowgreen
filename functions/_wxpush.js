// Weather's notifications: a heads-up when rain is about to start, a morning
// briefing, and an official warning as it's issued, for the places each phone or computer wants them for (a device:
// wx_devs; each of its places a row of wx_subs, with what's been told there). Signed in to the site's account
// (functions/_account.js), the choices are the account's (functions/_wxacct.js), and every device signed in to it with
// notifications on gets them. Sent with the site's Web Push
// (functions/_notify.js: encrypted to the phone, so the push service sees
// nothing of what it says) and worded by the app's own code (weather/alerts.js),
// so a notification says what the app would.
//
// A tick (workers/ticker, every 5 minutes, and .github/workflows/weather-tick.yml, every 10) looks at each
// place that needs it: rain alerts outside the quiet hours (22:00 to 07:00 there),
// briefings around their time (with any official warnings: functions/_wxwarn.js), and each place's warnings (its
// weather service's feeds, kept a few minutes for all: a warning new, or raised, since the last told). For rain it asks only for the next few hours'
// rain (one small request for every place at once); the whole forecast only
// where a briefing is due; and no more, however often the ticks come, than Open-Meteo's free service
// allows over a day (the rest wait for a later one). Where there's radar, the next
// couple of hours' rain is led by it, as the app's is (functions/_wxradar.js),
// for the places whose rain alerts could go now. Places are kept to two decimal places (about a
// kilometre) and forgotten when notifications are turned off, the phone
// unsubscribes, its push service says it's gone or keeps failing, or nothing's
// been heard of it for four months.
//
// Turning them on sends a first notification ("Notifications on"), and the device
// is only kept if that arrives: so only a real phone or computer can take one of the places.
//
// Signed in, the warnings and the briefing can come by email too (the account's choice, notify.email): the account's
// email is then one more of its devices (dev "mail:" and the account), sent to by email rather than push, from Weather's
// own address (functions/_email.js), and only to an email the account has confirmed. Not rain alerts: an hour's notice
// comes too late by email. The site's sending plan is shared by every app's email, so Weather sends at most WX_MAIL_DAY
// a day (60 unless set), warnings before briefings, and the rest wait.
// Each notification is claimed before it's sent (so a tick that runs over, or
// two at once, can't send it twice) and given back if it doesn't go.
//
// WXAPP_URL: tests only (a stand-in for Open-Meteo).

import { schemaSetup } from "./_schema.js";
import { pushEndpointOk, pushToSub as pushOne, vapid, unsubToken, prefsOf, isQuiet as quietNow } from "./_notify.js";
import { HttpError, fromB64url, logError, MIN } from "./_pigeon.js";
import { emailBody, emailReady, sendEmail, SITE, accountLink } from "./_email.js";
import { WEATHER_HOST } from "./_wxapp.js";
import { codeInfo } from "../weather/codes.js";
import { shapeForecast, forecastQuery, rainQuery } from "../weather/data.js";
import { makeFormat, nowWall, keyOf, parseWall, dayStart } from "../weather/format.js";
import { solarQuery, shapeSolar, zonesSpell, FACES, PITCHES, MAX_ZONES } from "../weather/solar.js";
import { rainAlert, briefDue, briefing, warningAlert, isQuiet, RAIN_GAP, briefMail, warningMail } from "../weather/alerts.js";
import { blend } from "../weather/rainmap.js";
import { oneRain } from "../weather/agree.js";
import { warningsAt } from "./_wxwarn.js";
import { radarForTick } from "./_wxradar.js";
import { morningUsers } from "./_today.js";
import { busyMap, holdsFor } from "./_busy.js";

// Every one of Weather's notifications says it's Weather's (sealed inside it, functions/_notify.js pushToSub: app), so a
// phone getting every app's through InFlite opens Weather for it
const pushToSub = (env, sub, note) => pushOne(env, sub, {
  ...note, app: "weather",
  // Forecast jobs run once per subscription, including on different ticks.
  occurrence: note.occurrence || [sub.lat, sub.lon, Math.floor(Date.now() / 864e5), note.title, note.body],
  ...(note.tag === "sun" ? { validUntil: Date.now() + 1800e3 } : {}),
});

// (MAX_SUBS: devices not signed in, at most, and NET_DAY of them a day from one network; MAX_ALL: every device, the
// account's included: accounts are by invite, so theirs aren't held back by anyone else's; MAX_DEVS: one account's, at
// most, as Markets keeps (the oldest let go for a new one: keepFew), so no one account fills the whole)
const MAX_SUBS = 300, NET_DAY = 3, MAX_ALL = 2000, MAX_DEVS = 10, PER_TICK = 200, MAX_FAILS = 5, KEEP_IDLE = 120 * 864e5, OBS_DAYS = 46;
// (a device's places with notifications: as many as a list of saved places is likely to want)
export const MAX_PLACES = 12;
// what Open-Meteo is asked, in its own measure: a place's rain is one call, its whole forecast about seven (its free
// service allows 10,000 a day: the ticks have OM_DAY a day between them, earned evenly through it, however often they
// come, and at most BUDGET in one; what the quiet hours don't use is kept, up to OM_KEEP, an hour and a half's, for the
// morning's briefings)
const BUDGET = 55, OM_DAY = 8000;
export const COST_FULL = 7, OM_KEEP = 500;
// the places the radar's read for in a tick (each costs a few tiles, shared with any place near it)
const RADAR_PLACES = 40;
// the places whose official warnings are asked for in a tick, at most, how many at once, and none begun once the tick's
// had WARN_MS (inside the 30 seconds a tick the site's traffic starts is given), or once they've had WARN_LEAST, if
// that's later (a slow Open-Meteo, or a morning's many briefings, mustn't leave them no time: still inside the
// schedulers' minute)
const WARN_PLACES = 150, WARN_AT_ONCE = 6, WARN_MS = 20e3, WARN_LEAST = 10e3;
// how long a tick goes on beginning things, from its start (a notification claimed and sent, a place's warnings asked
// for, a roof looked at): the one the site's traffic starts is given 30 seconds in all, so it stops well short of that,
// leaving what it's begun time to finish and the lease to be given back; the scheduler's, its minute. What's not
// reached waits for the next tick, nothing claimed for it
const TICK_MS = 45e3, TRAFFIC_MS = 22e3;
// how long a tick's lease lasts if it isn't given back (the tick died part way): longer than any tick runs (its
// scheduler gives up on it within a minute, the site's traffic within 30 seconds), shorter than the 5 minutes between
// the schedulers' ticks, so one that dies never holds up the next
export const LEASE = 3 * 60e3;
// Weather's emails a day, at most (WX_MAIL_DAY sets another), a briefing only within four-fifths of them
const MAIL_DAY = 60, MAIL = "mail:";
// roofs looked at for the sun coming out a tick, at most; and how long before a sunny spell it's told of
const SUN_PLACES = 20, SUN_AHEAD = 90 * 60e3;
const ensureSchema = schemaSetup(async (env) => {
  // (the tables made as setup() makes them already, by this or another copy of the server: one look, not a dozen trips)
  if ((await env.DB.prepare("SELECT v FROM wx_meta WHERE k = 'schema_fp'").first().catch(() => null))?.v === SCHEMA_FP) return;
  await setup(env);
  await env.DB.prepare("INSERT OR REPLACE INTO wx_meta (k, v) VALUES ('schema_fp', ?)").bind(SCHEMA_FP).run();
});
export async function wxdb(env) {
  if (!env.DB) throw new HttpError(503, "Not set up.");
  await ensureSchema(env);
  return env.DB;
}
// The tables and their columns (each step safe to run again). SCHEMA_FP is its own text's fingerprint, so any change
// here has every copy of the server run it once more.
async function setup(env) {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS wx_subs (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
        lat REAL NOT NULL, lon REAL NOT NULL, name TEXT, rain INTEGER NOT NULL DEFAULT 0, brief INTEGER NOT NULL DEFAULT 0, brief_at TEXT,
        units TEXT, tz_off INTEGER, last_rain INTEGER, last_brief TEXT, created INTEGER, updated INTEGER, fails INTEGER NOT NULL DEFAULT 0, last_ok INTEGER)`),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS wx_obs (station TEXT NOT NULL, day TEXT NOT NULL, tmax REAL, tmin REAL, n INTEGER, PRIMARY KEY (station, day))"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS wx_obs_day ON wx_obs (day)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS wx_meta (k TEXT PRIMARY KEY, v TEXT)"),
    ]);
    // columns added since the table was first made (an older table gains them and keeps its rows)
    // (warn: official warnings wanted; told: those already told of, alerts.js warningAlert)
    // (dev: the device's, a row for each of its places)
    // (solar: the roof there, for the sun coming out on its panels, { faces, pitch, alert }; last_sun: when that was last
    // told of, { day, n, start })
    for (const col of ["fails INTEGER NOT NULL DEFAULT 0", "last_ok INTEGER", "warn INTEGER NOT NULL DEFAULT 0", "told TEXT", "dev TEXT", "solar TEXT", "last_sun TEXT"]) await env.DB.prepare(`ALTER TABLE wx_subs ADD COLUMN ${col}`).run().catch(() => {});
    // The devices: each one's push address and keys, its units, its briefing's time, and the account it's signed in to
    // (if it is: user_id). A device from before (one place, its row's id its own) becomes one here, once.
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS wx_devs (dev TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, user_id TEXT,
        label TEXT, units TEXT, brief_at TEXT, created INTEGER, updated INTEGER)`),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS wx_devs_user ON wx_devs (user_id)"),
      env.DB.prepare("CREATE INDEX IF NOT EXISTS wx_subs_dev ON wx_subs (dev)"),
      env.DB.prepare("CREATE TABLE IF NOT EXISTS wx_accts (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL, updated INTEGER)"),
    ]);
    // (net: a hash of the network a device not signed in was turned on from, so one network can only turn on so many)
    await env.DB.prepare("ALTER TABLE wx_devs ADD COLUMN net TEXT").run().catch(() => {});
    // (sess: the sign-in a signed-in device was made one of the account's with; once that's ended, from anywhere, the
    // device is no longer the account's: unlinkEnded)
    await env.DB.prepare("ALTER TABLE wx_devs ADD COLUMN sess TEXT").run().catch(() => {});
    // (via: "hub" for a device InFlite's one device route made (functions/_devices.js, deviceFor below), so a rollback can
    // take back exactly those, and one whose sign-in has ended is deleted rather than kept as a device of its own)
    await env.DB.prepare("ALTER TABLE wx_devs ADD COLUMN via TEXT").run().catch(() => {});
    if (!(await env.DB.prepare("SELECT 1 FROM wx_meta WHERE k = 'devs_v1'").first())) await env.DB.batch([
      env.DB.prepare("UPDATE wx_subs SET dev = id WHERE dev IS NULL"),
      env.DB.prepare(`INSERT OR IGNORE INTO wx_devs (dev, endpoint, p256dh, auth, units, brief_at, created, updated)
        SELECT dev, endpoint, p256dh, auth, units, brief_at, created, updated FROM wx_subs`),
      env.DB.prepare("INSERT OR IGNORE INTO wx_meta (k, v) VALUES ('devs_v1', '1')"),
    ]);
    // (each day's hours at the airport: temperature, dew point, wind and gusts, for tuning more than the highs and lows)
    await env.DB.prepare("ALTER TABLE wx_obs ADD COLUMN hours TEXT").run().catch(() => {});
}
const SCHEMA_FP = (() => { let h = 2166136261; for (const c of setup.toString()) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return "w" + h.toString(36); })();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const idOf = async (endpoint) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint))).slice(0, 32);
const r2 = (v) => Math.round(v * 100) / 100;
const B64U = /^[A-Za-z0-9_-]+={0,2}$/;
const linkTo = (lat, lon, name) => `./?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name || "")}`;
// "07:00" as the units say a time ("7am")
const atOf = (f, at) => { const [hh, mm] = String(at || "07:00").split(":").map(Number); return f.time(Date.UTC(2000, 0, 1, hh || 0, mm || 0)); };

export const publicKey = async (env) => (await vapid(env)).pub;

// a phone's keys, as the push standard has them: a P-256 public key (65 bytes, uncompressed) and a 16-byte secret
async function keysOk(sub) {
  const p256dh = sub?.keys?.p256dh, auth = sub?.keys?.auth;
  if (typeof p256dh !== "string" || typeof auth !== "string" || !B64U.test(p256dh) || !B64U.test(auth) || p256dh.length > 120 || auth.length > 40) return null;
  try {
    const pub = fromB64url(p256dh);
    if (pub.length !== 65 || pub[0] !== 4 || fromB64url(auth).length !== 16) return null;
    await crypto.subtle.importKey("raw", pub, { name: "ECDH", namedCurve: "P-256" }, false, []);
    return { p256dh, auth };
  } catch (_) { return null; }
}
async function checkSub(sub) {
  if (!sub || typeof sub !== "object" || !pushEndpointOk(sub.endpoint)) throw new HttpError(400, "That isn't a push subscription this server can send to.");
  const keys = await keysOk(sub);
  if (!keys) throw new HttpError(400, "Bad subscription keys.");
  return { endpoint: sub.endpoint, ...keys };
}

// What a device wants, made safe: { places: [{ lat, lon, name, rain, warn }] (each with one or the other, two decimal
// places, at most MAX_PLACES), brief: { lat, lon, name } or null, briefAt: "HH:MM" }. From an app from before (one place,
// for whichever were on: { place, rain, warn, brief }) as the same.
const cleanName = (v) => String(v || "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 60);
const spotOf = (p) => (p && typeof p === "object" && typeof p.lat === "number" && typeof p.lon === "number" && Number.isFinite(p.lat) && Number.isFinite(p.lon)
  && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? { lat: r2(p.lat), lon: r2(p.lon), name: cleanName(p.name), ...(p.gps ? { gps: true } : {}) } : null);
export function wantOf(b) {
  if (!b || typeof b !== "object") b = {};
  const briefAt = /^([01]\d|2[0-3]):[0-5]\d$/.test(b.briefAt || "") ? b.briefAt : "07:00";
  // (by email too: the warnings, the briefing; signed in only, as the account's)
  const email = { warn: !!b.email?.warn, brief: !!b.email?.brief };
  if (!Array.isArray(b.places) && b.place) {        // (the app from before)
    const p = spotOf(b.place);
    if (!p) throw new HttpError(400, "Bad place.");
    return { places: b.rain || b.warn ? [{ ...p, rain: !!b.rain, warn: !!b.warn }] : [], brief: b.brief ? p : null, briefAt, email };
  }
  const seen = new Set(), places = [];
  for (const x of Array.isArray(b.places) ? b.places : []) {
    const p = spotOf(x), k = p && `${p.lat},${p.lon}`;
    if (!p || seen.has(k) || !(x.rain || x.warn)) continue;
    seen.add(k); places.push({ ...p, rain: !!x.rain, warn: !!x.warn });
  }
  if (places.length > MAX_PLACES) throw new HttpError(400, `Notifications can be on for ${MAX_PLACES} places at most.`);
  const brief = b.brief && typeof b.brief === "object" ? spotOf(b.brief) : null;
  if (b.brief && typeof b.brief === "object" && !brief) throw new HttpError(400, "Bad place.");
  return { places, brief, briefAt, email };
}
// A device's solar zones (Settings › Solar: each a set of panels facing one way), made safe and put together by place:
// { alert, places: [{ lat, lon, name, zones: [{ name, faces, pitch, kw }] }] } or null. (From an app from before zones,
// { on, lat, lon, name, faces, pitch, alert }: one zone, Roof)
export function solarWant(v) {
  if (!v || typeof v !== "object") return null;
  const list = Array.isArray(v.zones) ? v.zones : v.on ? [{ ...v, place: v.name, name: "Roof" }] : [];
  const places = new Map();
  for (const z of list.slice(0, MAX_ZONES)) {
    const p = spotOf({ lat: z?.lat, lon: z?.lon, name: z?.place });
    if (!p) continue;
    const k = `${p.lat},${p.lon}`, at = places.get(k) || { ...p, zones: [] };
    at.zones.push({ name: cleanName(z.name).slice(0, 24) || "Roof", faces: FACES.some((x) => x[0] === z.faces) ? z.faces : "S", pitch: PITCHES.includes(z.pitch) ? z.pitch : 35,
      kw: typeof z.kw === "number" && z.kw > 0 && z.kw <= 50 ? z.kw : null });
    places.set(k, at);
  }
  return places.size ? { alert: v.alert !== false, places: [...places.values()] } : null;
}
const wanted = (w) => w.places.length > 0 || !!w.brief || !!w.solar?.alert;
function unitsOf(U) {
  U = U && typeof U === "object" ? U : {};
  return JSON.stringify({ temp: U.temp === "f" ? "f" : "c", wind: ["mph", "kmh", "ms", "kn"].includes(U.wind) ? U.wind : "mph", precip: U.precip === "in" ? "in" : "mm", clock: U.clock === "12" ? "12" : "24" });
}
// "Rain alerts and official warnings for London and 2 more places." (what a device has just been given)
function onText(w, units) {
  const f = makeFormat(JSON.parse(units)), [hh, mm] = w.briefAt.split(":").map(Number);
  const kinds = [w.places.some((p) => p.rain) ? "rain alerts" : "", w.places.some((p) => p.warn) ? "official warnings" : "", w.brief ? `a briefing at ${f.time(Date.UTC(2000, 0, 1, hh, mm))}` : ""].filter(Boolean);
  if (!kinds.length) return "Notifications you turn on will come here.";
  const names = [...new Set([...w.places.map((p) => p.name), w.brief?.name].filter(Boolean))];
  const what = kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} and ${kinds.at(-1)}` : kinds[0];
  return `${what[0].toUpperCase()}${what.slice(1)}${names.length ? ` for ${names[0]}${names.length > 1 ? ` and ${names.length - 1} more place${names.length > 2 ? "s" : ""}` : ""}` : ""}.`;
}
// A device's rows made to match what it wants (dv: its wx_devs row): places no longer wanted gone, the rest kept with what's
// been told there (warnings turned on, or a new place: those in force there are taken as told when it's next looked at)
async function setRows(D, dv, w, t) {
  const rows = new Map();
  for (const p of w.places) rows.set(`${p.lat},${p.lon}`, { ...p, brief: 0 });
  if (w.brief) { const k = `${w.brief.lat},${w.brief.lon}`; rows.set(k, { rain: false, warn: false, ...w.brief, ...rows.get(k), brief: 1 }); }
  // (each place with panels: its zones, for the sun coming out there, and the briefing's line on it)
  for (const p of w.solar?.places || []) { const k = `${p.lat},${p.lon}`; rows.set(k, { rain: false, warn: false, brief: 0, lat: p.lat, lon: p.lon, name: p.name, ...rows.get(k), solar: JSON.stringify({ alert: w.solar.alert, zones: p.zones }) }); }
  const { results: have } = await D.prepare("SELECT id, lat, lon, warn FROM wx_subs WHERE dev = ?").bind(dv.dev).all();
  const steps = [], had = new Map(have.map((h) => [`${h.lat},${h.lon}`, h]));
  for (const [k, h] of had) if (!rows.has(k)) steps.push(D.prepare("DELETE FROM wx_subs WHERE id = ?").bind(h.id));
  for (const [k, r] of rows) {
    const h = had.get(k), rain = r.rain ? 1 : 0, warn = r.warn ? 1 : 0;
    if (h) steps.push(D.prepare(`UPDATE wx_subs SET endpoint = ?2, p256dh = ?3, auth = ?4, name = ?5, rain = ?6, brief = ?7, brief_at = ?8, units = ?9, updated = ?10,
        told = CASE WHEN ?11 = 0 OR warn = 0 THEN NULL ELSE told END, warn = ?11, solar = ?12 WHERE id = ?1`)
      .bind(h.id, dv.endpoint, dv.p256dh, dv.auth, r.name, rain, r.brief, w.briefAt, dv.units, t, warn, r.solar || null));
    else steps.push(D.prepare(`INSERT INTO wx_subs (id, dev, endpoint, p256dh, auth, lat, lon, name, rain, brief, brief_at, units, created, updated, last_ok, warn, solar)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13, ?13, ?14, ?15)`)
      .bind(`${dv.dev}:${k}`, dv.dev, dv.endpoint, dv.p256dh, dv.auth, r.lat, r.lon, r.name, rain, r.brief, w.briefAt, dv.units, t, warn, r.solar || null));
  }
  if (steps.length) await D.batch(steps);
}
// The sunlight on each of a place's zones (solar.js), with its offset: { o, off, zs: [{ zone, hours }] } or null
async function roofSun(env, s) {
  let o = null; try { o = JSON.parse(s.solar); } catch (_) {}
  if (!o) return null;
  const zones = Array.isArray(o.zones) ? o.zones : [{ name: "Roof", faces: o.faces, pitch: o.pitch }];
  const got = await Promise.all(zones.map(async (zone) => {
    const r = await fetch(`${env.WXAPP_URL || "https://api.open-meteo.com"}/v1/forecast?${solarQuery(s.lat, s.lon, zone.faces, zone.pitch)}`, { signal: AbortSignal.timeout(10000), headers: { Accept: "application/json" } });
    return r.ok ? r.json() : null;
  }));
  if (!got.length || got.some((j) => !j)) return null;
  return { o, off: got[0].utc_offset_seconds ?? 0, zs: got.map((j, i) => ({ zone: zones[i], hours: shapeSolar(j, parseWall) })) };
}
// "East roof from about 07:00 and West roof from about 10:00" (the zones, in the order the sun reaches them)
const zonesFrom = (sp, f) => { const a = sp.zones.map((x) => `${x.zone.name} from about ${f.time(x.sp.start)}`); return a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a.at(-1)}` : a[0]; };
// The sun coming out on a place's panels: told of up to an hour and a half before a sunny spell (or as one starts), once a
// spell, twice a day at most, outside the quiet hours (last_sun claimed first, so two ticks never both tell it)
async function sunNotify(env, D, s, t, out, origin, until = Infinity) {
  const got = await roofSun(env, s);
  if (!got?.o.alert) return;
  const now = nowWall(got.off, t), sp = zonesSpell(got.zs, now);
  if (!sp || isQuiet(now) || (sp.on ? now - sp.start > 30 * 60e3 : sp.start - now > SUN_AHEAD)) return;
  let told = {}; try { told = JSON.parse(s.last_sun || "{}") || {}; } catch (_) {}
  const day = keyOf(now);
  if (told.day === day && (told.n >= 2 || told.start === sp.start)) return;
  const next = JSON.stringify({ day, n: told.day === day ? (told.n || 0) + 1 : 1, start: sp.start });
  if (Date.now() >= until || !(await D.prepare("UPDATE wx_subs SET last_sun = ?1 WHERE id = ?2 AND last_sun IS ?3").bind(next, s.id, s.last_sun ?? null).run()).meta?.changes) return;
  let units = {}; try { units = JSON.parse(s.units || "{}"); } catch (_) {}
  const f = makeFormat(units), at = s.name ? `${s.name}: ` : "";
  const r = await pushToSub(env, s, sp.on
    ? { title: "Sun’s out", body: `${at}sunny on your panels now, until about ${f.said(sp.end)}.`, tag: "sun", ttl: 1800, url: linkTo(s.lat, s.lon, s.name) }
    : { title: "Sun’s coming out", body: sp.zones.length > 1 ? `${at}sun on ${zonesFrom(sp, f)}, until about ${f.said(sp.end)}.` : `${at}sunny on your panels from about ${f.time(sp.start)}, until about ${f.said(sp.end)}.`, tag: "sun", ttl: 3600, url: linkTo(s.lat, s.lon, s.name) });
  if (r === "sent") out.sun = (out.sun || 0) + 1;
  else if (r === "gone") await forget(D, s);
  else await D.prepare("UPDATE wx_subs SET last_sun = ?1 WHERE id = ?2 AND last_sun = ?3").bind(s.last_sun ?? null, s.id, next).run();
}
// A device moved to a new push address by its browser (was: the old one): its places go with it
async function moveDev(D, from, s, to, t) {
  const r = await D.prepare("UPDATE wx_devs SET dev = ?1, endpoint = ?2, p256dh = ?3, auth = ?4, updated = ?5 WHERE dev = ?6 AND NOT EXISTS (SELECT 1 FROM wx_devs WHERE dev = ?1)")
    .bind(to, s.endpoint, s.p256dh, s.auth, t, from).run();
  if (!r.meta?.changes) return false;
  await D.prepare("UPDATE wx_subs SET dev = ?1, id = ?1 || ':' || lat || ',' || lon, endpoint = ?2, p256dh = ?3, auth = ?4, fails = 0 WHERE dev = ?5").bind(to, s.endpoint, s.p256dh, s.auth, from).run();
  return true;
}
// The account's choices (functions/_wxacct.js), for each of its devices, its email among them (settings: the account's
// Weather settings, for the units its emails are in)
export async function applyAccount(env, userId, notify, settings = null) {
  const D = await wxdb(env), w = { ...wantOf(notify), solar: solarWant(settings?.solar) }, t = Date.now();
  await unlinkEnded(D, userId);
  const { results: devs } = await D.prepare(`SELECT * FROM wx_devs WHERE user_id = ? AND dev NOT LIKE '${MAIL}%'`).bind(userId).all();
  for (const dv of devs) await setRows(D, { ...dv }, w, t);
  await setMailDev(D, userId, w, unitsOf(settings), t);
}
// The account's email, as a device: its places with warnings on (if they're to be emailed) and the briefing (if that is),
// never rain alerts; there while either is on
const isMail = (s) => String(s.dev || "").startsWith(MAIL);
export function mailWant(w) {
  const e = w.email || {};
  return { places: e.warn ? w.places.filter((p) => p.warn).map((p) => ({ ...p, rain: false })) : [], brief: e.brief ? w.brief : null, briefAt: w.briefAt };
}
async function setMailDev(D, userId, w, units, t) {
  const dev = MAIL + userId, mw = mailWant(w);
  if (!wanted(mw)) return D.batch([D.prepare("DELETE FROM wx_subs WHERE dev = ?").bind(dev), D.prepare("DELETE FROM wx_devs WHERE dev = ?").bind(dev)]);
  await D.prepare(`INSERT INTO wx_devs (dev, endpoint, p256dh, auth, user_id, label, units, brief_at, created, updated) VALUES (?1, ?1, '', '', ?2, 'Email', ?3, ?4, ?5, ?5)
    ON CONFLICT(dev) DO UPDATE SET user_id = ?2, units = ?3, brief_at = ?4, updated = ?5`).bind(dev, userId, units, mw.briefAt, t).run();
  await setRows(D, { dev, endpoint: dev, p256dh: "", auth: "", units }, mw, t);
}
// The devices signed in to an account that get its notifications: [{ id, label }]
// New units for an account (set on its own page): its devices' notifications say them from now on
export async function unitsForAccount(env, userId, U) {
  const D = await wxdb(env), units = unitsOf(U);
  await D.batch([
    D.prepare("UPDATE wx_subs SET units = ?2 WHERE dev IN (SELECT dev FROM wx_devs WHERE user_id = ?1)").bind(userId, units),
    D.prepare("UPDATE wx_devs SET units = ?2 WHERE user_id = ?1").bind(userId, units)]);
}
export async function devicesOf(env, userId) {
  // (those whose sign-in has ended let go first, in the same trip)
  const D = await wxdb(env);
  const got = await D.batch([...ended(D, userId), D.prepare(`SELECT dev, label FROM wx_devs WHERE user_id = ? AND dev NOT LIKE '${MAIL}%' ORDER BY created`).bind(userId)]);
  return got.at(-1).results.map((d) => ({ id: d.dev, label: d.label || "A device" }));
}

// A device's notifications: { sub: { endpoint, keys: { p256dh, auth } }, places: [{ lat, lon, name, rain, warn }],
// brief: { lat, lon, name } | null, briefAt: "07:00", units: {...}, was?: the endpoint before } (or, from an app from
// before, one place: { place, rain, warn, brief }). user: the account the browser's signed in to on the site, if it
// is (functions/_account.js): then it's the account's choices this device gets (account: its notify), and this device is
// one of the account's; label: what to call it ("iPhone · Safari"); net: a hash of the network it's asked from
export async function subscribe(env, b, user = null, account = null, label = "", net = null) {
  const s = await checkSub(b.sub), w = { ...wantOf(user ? account || {} : b), solar: solarWant(b.solar) }, units = unitsOf(b.units);
  const D = await wxdb(env), dev = await idOf(s.endpoint), t = Date.now();
  // the browser gave this device a new push address: its places move over from the old one (no need to say hello again)
  const was = typeof b.was === "string" && b.was.length <= 1000 && b.was !== s.endpoint ? await idOf(b.was) : null;
  if (was) await moveDev(D, was, s, dev, t);
  // (signed out with nothing wanted: forgotten)
  if (!user && !wanted(w)) { await D.batch([D.prepare("DELETE FROM wx_subs WHERE dev = ?").bind(dev), D.prepare("DELETE FROM wx_devs WHERE dev = ?").bind(dev)]); return { ok: true, on: false }; }
  let dv = await D.prepare("SELECT * FROM wx_devs WHERE dev = ?").bind(dev).first();
  if (!dv) {
    // (anyone can turn them on, signed in or not: so a device that isn't is held to what one network turns on in a day,
    // and to a share of the whole; a signed-in one only to the whole)
    const full = user ? (await D.prepare("SELECT COUNT(*) AS n FROM wx_devs").first()).n >= MAX_ALL
      : (await D.prepare("SELECT COUNT(*) AS n FROM wx_devs WHERE user_id IS NULL").first()).n >= MAX_SUBS;
    if (full) throw new HttpError(429, "Notifications are full right now.");
    // (WX_NET_DAY: a test server's own number, as its devices all come from one address)
    if (!user && net && (await D.prepare("SELECT COUNT(*) AS n FROM wx_devs WHERE net = ? AND created > ?").bind(net, t - 864e5).first()).n >= (Number(env.WX_NET_DAY) || NET_DAY))
      throw new HttpError(429, "Notifications were turned on for enough devices here today. Try again tomorrow.");
    // a new device: a first notification, to say they're on; it's only kept if that arrives
    const r = await pushToSub(env, { ...s, user_id: user?.id, session: user?.sessionHash }, { title: "Notifications on", body: onText(w, units), tag: "wx-on", ttl: 600, url: w.places[0] ? linkTo(w.places[0].lat, w.places[0].lon, w.places[0].name) : "./" });
    if (r !== "sent") throw new HttpError(400, "This device's notifications couldn't be reached. Try again in a moment.");
    const ins = await D.prepare(`INSERT INTO wx_devs (dev, endpoint, p256dh, auth, user_id, label, units, brief_at, created, updated, net, sess)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?11, ?12 WHERE (SELECT COUNT(*) FROM wx_devs) < ?10 ON CONFLICT(dev) DO NOTHING`)
      .bind(dev, s.endpoint, s.p256dh, s.auth, user?.id || null, label || null, units, w.briefAt, t, MAX_ALL, user ? null : net, user?.sessionHash || null).run();
    if (!ins.meta?.changes && !(await D.prepare("SELECT 1 FROM wx_devs WHERE dev = ?").bind(dev).first())) throw new HttpError(429, "Notifications are full right now.");
  } else {
    await D.prepare("UPDATE wx_devs SET endpoint = ?2, p256dh = ?3, auth = ?4, user_id = ?5, label = COALESCE(?6, label), units = ?7, brief_at = ?8, updated = ?9, sess = ?10 WHERE dev = ?1")
      .bind(dev, s.endpoint, s.p256dh, s.auth, user?.id || null, label || null, units, w.briefAt, t, user?.sessionHash || null).run();
  }
  dv = { dev, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth, units };
  await setRows(D, dv, w, t);
  if (user) await keepFew(D, user.id, dev);
  return { ok: true, on: true, id: dev };
}
// An account's devices kept to MAX_DEVS (its email aside): those heard from least lately let go, with their places, never
// the one just made the account's (dev)
async function keepFew(D, userId, dev) {
  const old = `SELECT dev FROM wx_devs WHERE user_id = ?1 AND dev NOT LIKE '${MAIL}%' ORDER BY dev = ?3 DESC, coalesce(updated, 0) DESC, coalesce(created, 0) DESC LIMIT -1 OFFSET ?2`;
  await D.batch([D.prepare(`DELETE FROM wx_subs WHERE dev IN (${old})`).bind(userId, MAX_DEVS, dev), D.prepare(`DELETE FROM wx_devs WHERE dev IN (${old})`).bind(userId, MAX_DEVS, dev)]);
}
// A device InFlite's one device route makes one of the account's (functions/_devices.js, after the person's tap on Get
// Every App's Notifications Here): the root subscription (sub: the browser's) as a device of Weather's, signed in to the
// account with that sign-in (sess) and marked (via: "hub"), with a place for each the account has notifications on for
// (wx_accts: its notify, and its roof's settings), and no "Notifications on" first (InFlite's own note says they're on).
// One another account's still signed in with stays theirs. → whether it's this account's now
export async function deviceFor(env, userId, sub, { sess = null, via = null } = {}) {
  if (typeof userId !== "string" || !userId) throw new HttpError(400, "Bad request.");
  const s = await checkSub(sub), D = await wxdb(env), dev = await idOf(s.endpoint), t = Date.now();
  const acct = await D.prepare("SELECT data FROM wx_accts WHERE user_id = ?").bind(userId).first().catch(() => null);
  let data = {}; try { data = JSON.parse(acct?.data || "{}") || {}; } catch (_) {}
  let w; try { w = { ...wantOf(data.notify || {}), solar: solarWant(data.settings?.solar) }; } catch (_) { w = { ...wantOf({}), solar: null }; }
  const units = unitsOf(data.settings), v = via == null ? null : String(via).slice(0, 16);
  const label = sess ? (await D.prepare("SELECT label FROM pg_sessions WHERE hash = ?").bind(sess).first().catch(() => null))?.label || null : null;
  const ins = await D.prepare(`INSERT INTO wx_devs (dev, endpoint, p256dh, auth, user_id, label, units, brief_at, created, updated, sess, via)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?10, ?11 WHERE (SELECT COUNT(*) FROM wx_devs) < ?12
    ON CONFLICT(dev) DO UPDATE SET endpoint = ?2, p256dh = ?3, auth = ?4, user_id = ?5, label = COALESCE(?6, label), units = ?7, brief_at = ?8, updated = ?9, sess = ?10, via = ?11
    WHERE wx_devs.user_id IS NULL OR wx_devs.user_id = ?5 OR wx_devs.sess IS NULL OR NOT EXISTS (SELECT 1 FROM pg_sessions p WHERE p.hash = wx_devs.sess)`)
    .bind(dev, s.endpoint, s.p256dh, s.auth, userId, label, units, w.briefAt, t, sess, v, MAX_ALL).run();
  if (!ins.meta?.changes) return false;
  await setRows(D, { dev, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth, units }, w, t);
  await keepFew(D, userId, dev);
  return true;
}
// …and the same device, by its push address, moved to a new one by the browser (was: the old), or taken off (endpoint),
// or every device of one of the account's sign-ins taken off (sess: Stop There, in InFlite's You): only the account's own
// (userId), with its places. → whether it moved; whether any went
export async function moveFor(env, userId, was, sub) {
  if (typeof was !== "string" || !was || was.length > 1000) return false;
  const s = await checkSub(sub), D = await wxdb(env), from = await idOf(was), to = await idOf(s.endpoint);
  if (from === to || !(await D.prepare("SELECT 1 FROM wx_devs WHERE dev = ? AND user_id = ?").bind(from, userId).first())) return false;
  return moveDev(D, from, s, to, Date.now());
}
export async function dropFor(env, userId, endpoint) {
  if (typeof endpoint !== "string" || !endpoint || endpoint.length > 1000) return false;
  const D = await wxdb(env), dev = await idOf(endpoint);
  const [, r] = await D.batch([D.prepare("DELETE FROM wx_subs WHERE dev IN (SELECT dev FROM wx_devs WHERE dev = ?1 AND user_id = ?2)").bind(dev, userId),
    D.prepare("DELETE FROM wx_devs WHERE dev = ?1 AND user_id = ?2").bind(dev, userId)]);
  return !!r.meta?.changes;
}
export async function dropSession(env, userId, sess) {
  if (typeof sess !== "string" || !sess) return false;
  const D = await wxdb(env);
  const [, r] = await D.batch([D.prepare(`DELETE FROM wx_subs WHERE dev IN (SELECT dev FROM wx_devs WHERE sess = ?1 AND user_id = ?2 AND dev NOT LIKE '${MAIL}%')`).bind(sess, userId),
    D.prepare(`DELETE FROM wx_devs WHERE sess = ?1 AND user_id = ?2 AND dev NOT LIKE '${MAIL}%'`).bind(sess, userId)]);
  return !!r.meta?.changes;
}
export async function unsubscribe(env, endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 1000) throw new HttpError(400, "Bad request.");
  const D = await wxdb(env), dev = await idOf(endpoint);
  await D.batch([D.prepare("DELETE FROM wx_subs WHERE dev = ?").bind(dev), D.prepare("DELETE FROM wx_devs WHERE dev = ?").bind(dev)]);
  return { ok: true };
}
// signed out of the account on a device: it keeps what it has, as its own (user: the account it was signed in to)
export async function leaveAccount(env, endpoint, userId) {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return;
  await (await wxdb(env)).prepare("UPDATE wx_devs SET user_id = NULL, sess = NULL WHERE dev = ? AND user_id = ?").bind(await idOf(endpoint), userId).run();
}
// A device signed out of its account somewhere else (its push address shows it's this device): its notifications its own
export async function leaveAny(env, endpoint) {
  if (typeof endpoint !== "string" || !endpoint || endpoint.length > 1000) throw new HttpError(400, "Bad request.");
  await (await wxdb(env)).prepare("UPDATE wx_devs SET user_id = NULL, sess = NULL WHERE dev = ?").bind(await idOf(endpoint)).run();
  return { ok: true };
}
// the browser replaced a device's subscription by itself (sw.js, pushsubscriptionchange): its places move to the new one
export async function moveSub(env, b) {
  if (typeof b.was !== "string" || b.was.length > 1000) throw new HttpError(400, "Bad request.");
  const s = await checkSub(b.sub), D = await wxdb(env), from = await idOf(b.was), to = await idOf(s.endpoint);
  if (from === to) return { ok: true, moved: false };
  return { ok: true, moved: await moveDev(D, from, s, to, Date.now()) };
}
// An account gone (functions/_accounts.js): what Weather kept with it, and its devices' notifications
export async function dropAccount(env, userId) {
  const D = await wxdb(env);
  await D.batch([
    D.prepare("DELETE FROM wx_subs WHERE dev IN (SELECT dev FROM wx_devs WHERE user_id = ?)").bind(userId),
    D.prepare("DELETE FROM wx_devs WHERE user_id = ?").bind(userId),
    D.prepare("DELETE FROM wx_accts WHERE user_id = ?").bind(userId),
  ]);
}

// Devices whose sign-in has ended (signed out, here or from elsewhere; a password changed; ended in Signed-in devices):
// no longer the account's, as if signed out on the device itself. They keep the places they had as their own, but hear
// nothing more of the account (its changes, its places to come), so a phone someone else had signed in is cut off.
// (Signed in again on the phone, the app makes it one of the account's again.) One InFlite made (via 'hub': its root
// service worker never unsubscribes on a push, so one kept as its own would tell a signed-out phone of rain for good) is
// deleted instead, with its places, and so is one of those left with no account. Each tick, and before the account's
// choices go out or its devices are listed (then only the account's: userId, as its devices' index has them; a device
// has a sign-in only while it's the account's). → the statements, in order, for one batch
const ended = (D, userId) => {
  const who = userId ? "user_id = ?1 AND " : "", gone = "sess IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pg_sessions p WHERE p.hash = wx_devs.sess)";
  const hub = userId ? `${who}via = 'hub' AND ${gone}` : `via = 'hub' AND (user_id IS NULL OR ${gone})`;
  const qs = [
    D.prepare(`DELETE FROM wx_subs WHERE dev IN (SELECT dev FROM wx_devs WHERE ${hub})`),
    D.prepare(`DELETE FROM wx_devs WHERE ${hub}`),
    D.prepare(`UPDATE wx_devs SET user_id = NULL, sess = NULL WHERE ${who}${gone}`),
  ];
  return userId ? qs.map((q) => q.bind(userId)) : qs;
};
export async function unlinkEnded(D, userId = null) {
  await D.batch(ended(D, userId));
}

// Ticks are asked for every 5 minutes by schedulers, which can run late (GitHub's by hours): so the site's traffic
// asks too, as Chat's does (functions/_notify.js maybeTick), when the last one was over 5 minutes ago. (At most a look
// every 20 seconds from one copy of the server.)
let wxLook = 0;
export async function maybeWxTick(env, origin) {
  if (env.WX_TRAFFIC_TICK === "0") return;           // (a test server, which asks for its ticks itself, to count what they do)
  const t = Date.now();
  if (t - wxLook < 20e3) return;
  wxLook = t;
  const D = await wxdb(env);
  await D.prepare("INSERT OR IGNORE INTO wx_meta (k, v) VALUES ('tick_at', '0')").run();
  const r = await D.prepare("UPDATE wx_meta SET v = ?1 WHERE k = 'tick_at' AND CAST(v AS INTEGER) < ?2").bind(String(t), t - 5 * MIN).run();
  if (r.meta?.changes) await wxTick(env, t, origin, TRAFFIC_MS);
}
// The tick: one at a time (a lease, given back at the end; it lapses by itself if a tick dies part way)
// (origin: where links in its emails go, this site or a test server: functions/_email.js linkOrigin; ms: how long it
// goes on beginning things, TICK_MS)
export async function wxTick(env, t = Date.now(), origin = SITE, ms = TICK_MS) {
  const D = await wxdb(env);
  await D.prepare("INSERT OR IGNORE INTO wx_meta (k, v) VALUES ('tick', '0')").run();
  const lease = await D.prepare("UPDATE wx_meta SET v = ?1 WHERE k = 'tick' AND CAST(v AS INTEGER) < ?2").bind(String(t + LEASE), t).run();
  if (!lease.meta?.changes) return { busy: true };
  let out = null;
  try { return (out = await tick(env, D, t, origin, t + ms)); }
  catch (e) { await logError(env, "weather tick", e); throw e; }
  finally {
    await D.prepare("UPDATE wx_meta SET v = '0' WHERE k = 'tick'").run().catch(() => {});
    // (when it last ran, how long it took and what it did: Admin warns when it hasn't run lately)
    await D.batch([D.prepare("INSERT OR REPLACE INTO wx_meta (k, v) VALUES ('tick_last', ?)").bind(JSON.stringify({ at: t, ms: Date.now() - t, ok: !!out, ...(out && typeof out === "object" ? { rain: out.rain || 0, brief: out.brief || 0, briefLate: out.briefLate ?? null, sun: out.sun || 0 } : {}) })),
      D.prepare("INSERT OR REPLACE INTO wx_meta (k, v) VALUES ('tick_at', ?)").bind(String(t))]).catch(() => {});
  }
}
async function tick(env, D, t, origin, until = Infinity) {
  const more = () => Date.now() < until;
  await unlinkEnded(D);
  // once a day, at the first tick after 03:00 UTC: airport reports older than six weeks, phones gone quiet for months
  // (an account's email isn't a phone: it's there while the account wants it), and the count of emails from days gone.
  // (the day it last ran kept, so a tick missed round 03:00 doesn't skip a day: the next one after does it)
  const at = new Date(t), today = at.toISOString().slice(0, 10);
  const cleanDay = at.getUTCHours() >= 3 ? today : null;
  if (cleanDay && (await D.prepare("SELECT v FROM wx_meta WHERE k = 'clean_day'").first().catch(() => null))?.v !== cleanDay) await D.batch([
    D.prepare("INSERT OR REPLACE INTO wx_meta (k, v) VALUES ('clean_day', ?)").bind(cleanDay),
    D.prepare("DELETE FROM wx_obs WHERE day < ?").bind(new Date(t - OBS_DAYS * 864e5).toISOString().slice(0, 10)),
    D.prepare(`DELETE FROM wx_subs WHERE max(coalesce(updated, 0), coalesce(last_ok, 0)) < ? AND dev NOT LIKE '${MAIL}%'`).bind(t - KEEP_IDLE),
    D.prepare("DELETE FROM wx_meta WHERE k LIKE 'mails:%' AND k < ?").bind(dayCount(t - 2 * 864e5)),
    // (and devices with nothing left: not signed in, or not heard from in months)
    D.prepare("DELETE FROM wx_devs WHERE (user_id IS NULL OR coalesce(updated, 0) < ?) AND NOT EXISTS (SELECT 1 FROM wx_subs s WHERE s.dev = wx_devs.dev)").bind(t - KEEP_IDLE),
  ]);
  const { results: subs } = await D.prepare("SELECT s.*, d.user_id, d.sess AS session FROM wx_subs s LEFT JOIN wx_devs d ON d.dev = s.dev WHERE s.rain = 1 OR s.brief = 1 OR s.warn = 1 OR s.solar IS NOT NULL").all();
  // (an account's Quiet Hours, from its Notifications page, every app's: its devices' rain and sun wait them out, as Weather's
  // own night does; warnings, and the briefing at the time it was set for, still come)
  const { results: quiets } = await D.prepare("SELECT d.dev, d.user_id, u.notify_prefs FROM wx_devs d JOIN pg_users u ON u.id = d.user_id WHERE d.user_id IS NOT NULL").all().catch(() => ({ results: [] }));
  const held = new Set(quiets.filter((q) => { const p = prefsOf(q); return p.quiet && quietNow(p, t); }).map((q) => q.dev));
  // (and an account on a ride it planned, whose rule holds apps' notifications, at do or suggest (functions/_busy.js): its
  // devices' rain and sun aren't sent while it rides, nor kept to be told after ("rain in 10 minutes" is wrong by the time
  // the ride's done): the first tick after says what's true then. Warnings, and the briefing at its time, still come)
  const busy = quiets.length ? await busyMap(D, quiets.map((q) => q.user_id), t, env).catch(() => new Map()) : new Map();
  for (const q of quiets) if (holdsFor(busy.get(q.user_id), "apps")) held.add(q.dev);
  for (const s of subs) s.held = held.has(s.dev);
  // (an account whose morning comes from InFlite Today, on a device of its: its devices' briefing is in that
  // (functions/_todaymorning.js), so it isn't pushed here, nor its whole forecast asked for; its email still comes)
  const viaToday = await morningUsers(env).catch(() => new Set());
  if (viaToday.size) {
    const userOf = new Map(quiets.map((q) => [q.dev, q.user_id]));
    for (const s of subs) if (s.brief && !isMail(s) && viaToday.has(userOf.get(s.dev))) s.brief = 0;
  }
  const local = (s) => t + (s.tz_off || 0) * 1000, due = (s) => !!s.brief && briefDue(local(s), s.brief_at, s.last_brief);
  const need = toLook(subs, t);
  // places a few kilometres apart share a forecast (0.05°); the whole of it only where a briefing's due (or the clock's not known yet)
  const snap = (v) => Math.round(v * 20) / 20, cellOf = (s) => `${snap(s.lat)},${snap(s.lon)}`;
  const cells = new Map();
  for (const s of need) { const k = cellOf(s), c = cells.get(k) || { lat: snap(s.lat), lon: snap(s.lon), full: false }; c.full ||= due(s) || s.tz_off == null; cells.set(k, c); }
  // (what's left of Open-Meteo's allowance, kept between ticks: they run one at a time, but InFlite Today's page spends
  // from it too, so what this spends is taken off what's there as it writes: spendOm)
  const kept = (await D.prepare("SELECT v FROM wx_meta WHERE k = 'om_bucket'").first().catch(() => null))?.v ?? null;
  let left = null; try { left = JSON.parse(kept); } catch (_) {}
  const have = allowance(left, t), asked = budgeted([...cells], Math.floor(Math.min(have, BUDGET))), cost = asked.reduce((a, [, c]) => a + (c.full ? COST_FULL : 1), 0);
  if (cost) await spendOm(D, kept, cost, t);
  const forecasts = new Map(), base = env.WXAPP_URL || "https://api.open-meteo.com";
  ask: for (const full of [true, false]) {
    const list = asked.filter(([, c]) => c.full === full);
    for (let i = 0; i < list.length; i += 40) {
      const part = list.slice(i, i + 40), lats = part.map(([, c]) => c.lat), lons = part.map(([, c]) => c.lon);
      try {
        const r = await fetch(`${base}/v1/forecast?${full ? forecastQuery(lats, lons, 3) : rainQuery(lats, lons)}`, { signal: AbortSignal.timeout(15000), headers: { Accept: "application/json" } });
        // (turned away for asking too much: no more this tick)
        if (r.status === 429) { console.error("weather tick: Open-Meteo's limit reached", (await r.text().catch(() => "")).slice(0, 200)); break ask; }
        if (!r.ok) { console.error("weather tick: forecast", r.status); continue; }
        const j = await r.json(), got = Array.isArray(j) ? j : [j];
        part.forEach(([k], n) => got[n] && forecasts.set(k, got[n]));
      } catch (e) { console.error("weather tick: forecast", e && e.message); }
    }
  }
  // the radar's say on the next couple of hours, as the app has it, for each place whose rain alert could go now (not
  // in its quiet hours, nor within three hours of the last) or whose briefing's due, and whose forecast came: read all
  // at once, while the phones are gone through
  const radar = radarForTick(env, t), rains = new Map(), spot = (s) => `${s.lat},${s.lon}`;
  const could = (s) => s.rain && !s.held && (s.tz_off == null || !isQuiet(local(s))) && !(s.last_rain && t - s.last_rain < RAIN_GAP);
  for (const s of need) if (rains.size < RADAR_PLACES && forecasts.has(cellOf(s)) && !rains.has(spot(s)) && (could(s) || due(s))) rains.set(spot(s), radar.at(s.lat, s.lon));
  const out = { subs: subs.length, looked: need.length, places: cells.size, asked: asked.length, radar: rains.size, rain: 0, brief: 0, warn: 0, gone: 0 };
  for (const s of need) {
    if (!more()) break;
    // (one phone's trouble doesn't stop the others')
    try { await notify(env, D, s, forecasts.get(cellOf(s)), t, out, await rains.get(spot(s)), origin, until); } catch (e) { console.error("weather tick:", e && e.message); }
  }
  // official warnings, every tick, for each place that wants them (warningsFor), and sent from those looked at (a feed
  // that several of them are in asked for once: asking, functions/_wxwarn.js shaped)
  const asking = new Map();
  const warned = await warningsFor(subs, (s) => warningsAt(env, s.lat, s.lon, t, asking).then((r) => r.warnings), t, WARN_PLACES, Math.random, until);
  out.warnPlaces = warned.size;
  for (const s of subs) {
    if (!more()) break;
    if (!s.warn || s.tz_off == null || !warned.has(spot(s))) continue;
    try { await warnNotify(env, D, s, t, out, warned, origin, until); } catch (e) { console.error("weather tick: warnings", e && e.message); }
  }
  // the sun coming out on panels: each roof looked at once a half hour (the first tick in it), outside the quiet hours
  if (new Date(t).getUTCMinutes() % 30 < 5) {
    const roofs = subs.filter((s) => s.solar && !s.held && !isMail(s) && (s.tz_off == null || !isQuiet(local(s)))).slice(0, SUN_PLACES);
    for (const s of roofs) { if (!more()) break; try { await sunNotify(env, D, s, t, out, origin, until); } catch (e) { console.error("weather tick: sun", e && e.message); } }
  }
  return out;
}
// The places a tick looks at (subs: those with anything on): those whose clock isn't known yet, rain alerts outside the
// quiet hours there, briefings due; and once a night, in the first ticks after 03:00 there (its first ten minutes: two
// ticks at most, not the whole hour's twelve, each a place's forecast from Open-Meteo's allowance), those with only
// warnings or panels (nothing else looks at them), so their clock's kept right when it changes in spring and autumn (the
// forecast says it: notify), for saying when a warning ends and holding a yellow one overnight. Briefings first (they're
// kept to their time), and only so many a tick: the rest wait for a later tick, in a different order each time (so the
// same ones aren't always left out), a place from each device before a second from any (so one with many places
// doesn't crowd out the rest), and no more than MAX_PLACES of one device's a tick
export function toLook(subs, t, most = PER_TICK, rnd = Math.random) {
  const local = (s) => t + (s.tz_off || 0) * 1000, due = (s) => !!s.brief && briefDue(local(s), s.brief_at, s.last_brief);
  const night = (s) => { if (!s.warn && !s.solar) return false; const at = new Date(local(s)); return at.getUTCHours() === 3 && at.getUTCMinutes() < 10; };
  const nth = new Map();
  return subs.filter((s) => s.tz_off == null || (s.rain && !isQuiet(local(s))) || due(s) || night(s))
    .map((s) => [s, rnd()]).sort((a, b) => a[1] - b[1])
    .map(([s, r]) => { const d = s.dev || s.id, n = nth.get(d) || 0; nth.set(d, n + 1); return [s, due(s) ? -1 : n, r, n]; })
    .filter((e) => e[1] < 0 || e[3] < MAX_PLACES).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([s]) => s).slice(0, most);
}
// What's kept of Open-Meteo's allowance for the ticks (left: what the last tick that asked left, { n, at }): that, and
// what's been earned since (OM_DAY a day), up to OM_KEEP; the whole of OM_KEEP the first time. (A tick asks for no more
// than BUDGET of it)
export const allowance = (left, t) => Math.min(OM_KEEP, left && Number.isFinite(left.n) && Number.isFinite(left.at) ? left.n + Math.max(0, t - left.at) * OM_DAY / 864e5 : OM_KEEP);
// What a tick spends of it (cost, at t), taken off what's kept (was: om_bucket's v as the tick read it, or null if there
// was none), only where no one's spent from it since (InFlite Today's page asks for forecasts out of it too:
// functions/_todaywx.js); if someone has, taken off what they left instead, once, so their spending isn't written over
export async function spendOm(D, was, cost, t) {
  const now = (n) => JSON.stringify({ n, at: t });
  let left = null; try { left = JSON.parse(was); } catch (_) {}
  const put = (v, from) => (from == null ? D.prepare("INSERT OR IGNORE INTO wx_meta (k, v) VALUES ('om_bucket', ?1)").bind(v)
    : D.prepare("UPDATE wx_meta SET v = ?1 WHERE k = 'om_bucket' AND v IS ?2").bind(v, from)).run();
  if ((await put(now(allowance(left, t) - cost), was)).meta?.changes) return;
  const fresh = (await D.prepare("SELECT v FROM wx_meta WHERE k = 'om_bucket'").first())?.v ?? null;
  let theirs = null; try { theirs = JSON.parse(fresh); } catch (_) {}
  await put(now(allowance(theirs, t) - cost), fresh);
}
// Official warnings for the places that want them, once each place's clock is known (for saying when): each place's
// asked for once, however many phones are there, a few at a time; at most WARN_PLACES a tick, and none begun once the
// tick (begun at t) has had WARN_MS, or they've had WARN_LEAST, if that's later. The rest wait for a later tick, in a
// different order each time (nothing's taken as told for them meanwhile); and none begun after until, the tick's own
// end (TICK_MS). look(s): a place's warnings. → "lat,lon" → its warnings (null: not to be had this tick), for those
// looked at
export async function warningsFor(subs, look, t, most = WARN_PLACES, rnd = Math.random, until = Infinity) {
  const places = new Map(), got = new Map(), end = Math.min(until, Math.max(t + WARN_MS, Date.now() + WARN_LEAST));
  for (const s of subs) if (s.warn && s.tz_off != null) places.set(`${s.lat},${s.lon}`, s);
  const queue = [...places].map((e) => [e, rnd()]).sort((a, b) => a[1] - b[1]).map(([e]) => e).slice(0, most);
  const ask = async () => { while (queue.length && Date.now() < end) { const [k, s] = queue.shift(); got.set(k, await look(s).catch(() => null)); } };
  // (all of them from the start: a place whose feed is slow, a flood's, holds up only its own)
  await Promise.all(Array.from({ length: WARN_AT_ONCE }, () => ask()));
  return got;
}
// A warning new, or raised, since the last told (alerts.js warningAlert), sent; the record of what's been told kept
// either way (and claimed before it's sent, as the others are, so it can't go twice)
async function warnNotify(env, D, s, t, out, cache, origin, until = Infinity) {
  const k = `${s.lat},${s.lon}`;
  if (!cache.has(k)) cache.set(k, warningsAt(env, s.lat, s.lon, t).then((r) => r.warnings).catch(() => null));
  const list = await cache.get(k);
  if (!list) return;          // (not to be had this tick: nothing's taken as told)
  let told = null, units = {};
  try { told = s.told ? JSON.parse(s.told) : null; } catch (_) {}
  try { units = JSON.parse(s.units || "{}"); } catch (_) {}
  const off = s.tz_off || 0, f = makeFormat(units), now = t + off * 1000, { alert, told: next, fresh } = warningAlert(list, told, now, t, f, off, s.name);
  const json = JSON.stringify(next);
  if (!alert) { if (json !== s.told) await D.prepare("UPDATE wx_subs SET told = ?2 WHERE id = ?1").bind(s.id, json).run(); return; }
  if (!(await claim(D, s, "told", json, until))) return;
  const r = isMail(s) ? await mailOut(env, D, s, t, origin, { kind: "warn", ...warningMail(fresh, now, f, off, s.name) })
    : await pushToSub(env, s, { ...alert, tag: `${alert.tag}:${s.lat},${s.lon}`, url: linkTo(s.lat, s.lon, s.name),
      occurrence: fresh.map(({ w }) => [w.id,w.level,w.expires]),
      validUntil: fresh.every(({ w }) => !w.open) ? Math.max(...fresh.map(({ w })=>Date.parse(w.expires))) : null,
      ttl: 6 * 3600, urgency: "high" });
  if (r === "sent") { out.warn++; await D.prepare("UPDATE wx_subs SET fails = 0, last_ok = ?2 WHERE id = ?1").bind(s.id, t).run(); return; }
  if (r === "skip") return;
  await giveBack(D, s, "told", json);
  if (r === "gone") { await forget(D, s); out.gone++; }
}
// The account's email (s: a row of its email's): sent only to an address the account's confirmed (one not yet, or an
// account being deleted: "skip", as if sent), within the day's emails (none left: "held", to be tried again); links in
// it to Weather (as the place), and to turning them off (one tap, or the mail app's own Unsubscribe: RFC 8058).
// m: briefMail's or warningMail's, and its kind. → "sent", "skip", "held", "gone" (no such account) or "error"
async function mailOut(env, D, s, t, origin, m) {
  if (!emailReady(env)) return "held";
  const u = await D.prepare("SELECT id, email, email_ok, delete_at FROM pg_users WHERE id = ?").bind(s.dev.slice(MAIL.length)).first();
  if (!u) return "gone";
  if (!u.email || !u.email_ok || u.delete_at) return "skip";
  if (!(await spend(env, D, t, m.kind))) return "held";
  const app = origin === SITE ? `https://${WEATHER_HOST}` : `${origin}/weather`, api = origin === SITE ? `https://${WEATHER_HOST}/api/weather` : `${origin}/api/weather`;
  // (its kind's own way off: warnings or the briefing)
  const unsub = `${api}/email-off?u=${encodeURIComponent(u.id)}&t=${await unsubToken(env, u.id)}&k=${m.kind === "warn" ? "warn" : "brief"}`;
  const url = `${app}/?lat=${s.lat}&lon=${s.lon}&name=${encodeURIComponent(s.name || "")}`;
  // The Weather button opens the forecast for this place.
  const { text, html } = emailBody({ ...m, brand: "weather", origin, unsub, fallback: false, button: { label: m.kind === "warn" ? "See it in Weather" : "See the latest", url },
    more: { label: "Choose which emails", url: `${accountLink(origin)}/#from=weather&open=emails` } });
  try {
    await sendEmail(env, { brand: "weather", to: u.email, subject: m.subject, text, html, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
    return "sent";
  } catch (e) {
    console.error("weather tick: email", e && e.message);
    await D.prepare("UPDATE wx_meta SET v = CAST(MAX(0, CAST(v AS INTEGER) - 1) AS TEXT) WHERE k = ?").bind(dayCount(t)).run();
    return "error";
  }
}
// One of the day's emails (UTC), if there's one left: a briefing only within four-fifths of them, so warnings still go
const dayCount = (t) => `mails:${new Date(t).toISOString().slice(0, 10)}`;
async function spend(env, D, t, kind) {
  const most = Number(env.WX_MAIL_DAY) || MAIL_DAY, k = dayCount(t);
  await D.prepare("INSERT OR IGNORE INTO wx_meta (k, v) VALUES (?, '0')").bind(k).run();
  return !!(await D.prepare("UPDATE wx_meta SET v = CAST(CAST(v AS INTEGER) + 1 AS TEXT) WHERE k = ? AND CAST(v AS INTEGER) < ?")
    .bind(k, kind === "brief" ? Math.floor(most * 0.8) : most).run()).meta?.changes;
}
// The places asked about in a tick ([key, { full }] each), within the budget: whole forecasts first, then rain (in a
// shuffled order, so the places left for the next tick aren't always the same ones)
export function budgeted(cells, budget = BUDGET, rnd = Math.random) {
  const order = cells.map((e) => [e, e[1].full ? -1 : rnd()]).sort((a, b) => a[1] - b[1]).map(([e]) => e);
  let spend = 0;
  return order.filter(([, c]) => { const cost = c.full ? COST_FULL : 1; if (spend + cost > budget) return false; spend += cost; return true; });
}
// a device its push service says is gone: all its places, and it
const forget = (D, s) => D.batch([D.prepare("DELETE FROM wx_subs WHERE dev = ?").bind(s.dev || s.id), D.prepare("DELETE FROM wx_devs WHERE dev = ?").bind(s.dev || s.id)]);
// A notification claimed (col set to v, if no other tick has since), only while the tick's still beginning things
// (until: TICK_MS): one claimed after, a briefing's lookups having run on past it, say, could be cut off with the tick
// before it's sent, claimed and never sent; left, it goes with the next tick
export const claim = async (D, s, col, v, until = Infinity) => Date.now() < until && !!(await D.prepare(`UPDATE wx_subs SET ${col} = ?1 WHERE id = ?2 AND ${col} IS ?3`).bind(v, s.id, s[col] ?? null).run()).meta?.changes;
const giveBack = (D, s, col, v) => D.prepare(`UPDATE wx_subs SET ${col} = ?1 WHERE id = ?2 AND ${col} IS ?3`).bind(s[col] ?? null, s.id, v).run();
// (rain: the radar's say on the next couple of hours here, if it was read: rainmap.js radarAt)
async function notify(env, D, s, j, t, out, rain = null, origin = SITE, until = Infinity) {
  if (!j) return;
  let wx = shapeForecast(j, { name: s.name, lat: s.lat, lon: s.lon });
  const now = nowWall(wx.place.offset, t);
  if (rain) wx.minutely = blend(wx.minutely, rain.steps, rain.at, wx.place.offset);
  // (its rain one story, as the app tells it: the hours, their pictures and their odds as the next hours have them)
  wx = oneRain(wx, now);
  let units = {}; try { units = JSON.parse(s.units || "{}"); } catch (_) {}
  const f = makeFormat(units), url = linkTo(s.lat, s.lon, s.name), got = [];
  if (s.tz_off !== wx.place.offset) await D.prepare("UPDATE wx_subs SET tz_off = ?2 WHERE id = ?1").bind(s.id, wx.place.offset).run();
  if (s.rain && !s.held) {
    const a = rainAlert(wx, now, f, s.last_rain ? t - s.last_rain : null);
    if (a && await claim(D, s, "last_rain", t, until)) {
      const r = await pushToSub(env, s, { ...a, url, validUntil: t + 3600e3, urgency: "high" });
      got.push(r); if (r === "sent") out.rain++; else await giveBack(D, s, "last_rain", t);
    }
  }
  if (!got.includes("gone") && s.brief && wx.daily.length && briefDue(now, s.brief_at, s.last_brief)) {
    const key = keyOf(now);
    // (what it says that's asked for elsewhere, asked for before it's claimed, so it goes as soon as it is: a tick cut
    // off part way leaves it unclaimed, for the next, rather than claimed and never sent)
    // (with the official warnings for the place, from its weather service, where there are any)
    wx.official = (await warningsAt(env, s.lat, s.lon, t).catch(() => null))?.warnings || null;
    // (where the panels are, and a sunny spell's to come today: when, in a line of its own; Settings › Solar)
    const sun = s.solar ? await roofSun(env, s).catch(() => null) : null;
    if (await claim(D, s, "last_brief", key, until)) {
      // (an email's: the morning, afternoon and evening drawn with Weather's own pictures, mail/wx-*.png)
      const m = isMail(s) && briefMail(wx, now, f);
      if (m) {
        m.strip = m.strip.map(([part, icon, temp, chance]) => [part, `wx-${icon}`, temp, chance]);
        const current = wx.current, sky = Number.isFinite(current?.code) && codeInfo(current.code);
        m.forecast = { place: wx.place.name, date: `${f.dayShort(now)} ${f.date(now)}`,
          temperature: Number.isFinite(current?.temp) ? f.temp(current.temp) : null, condition: sky && sky.label,
          clear: !!(sky && current.isDay && !m.notice && (sky.kind === "clear" || sky.kind === "partly")) };
      }
      const sp = sun && zonesSpell(sun.zs, now, Infinity);
      const sunny = sp && `${f.time(Math.max(sp.start, now))}–${f.said(sp.end)}${sp.zones.length > 1 ? ` (${sp.zones.map((x, k) => (k ? `${x.zone.name} from ${f.time(x.sp.start)}` : `${x.zone.name} first`)).join(", ")})` : ""}`;
      if (m && sunny) m.rows.splice(m.rows.findIndex((x) => x[0] === "Sun") + 1 || m.rows.length, 0, ["Solar", `Sunny about ${sunny}`, "sunrise"]);
      const b = !isMail(s) && briefing(wx, now, f);
      if (b && sunny) b.body = `${b.body} Sun on your panels about ${sunny}.`.slice(0, 280);
      const r = !isMail(s) ? await pushToSub(env, s, { ...b, url, occurrence: [s.lat,s.lon,key], validUntil: t + 6 * 3600e3, ttl: 3 * 3600 })
        : m ? await mailOut(env, D, s, t, origin, { kind: "brief", ...m, footer: `Your morning briefing for ${s.name || "your place"}, at ${atOf(f, s.brief_at)}.` }) : "held";
      got.push(r); if (r !== "sent" && r !== "skip") await giveBack(D, s, "last_brief", key);
      // (and how long after its time it went, the latest a tick sent: kept with the tick's own record, tick_last)
      if (r === "sent") { out.brief++; const [hh, mm] = String(s.brief_at || "07:00").split(":").map(Number); out.briefLate = Math.max(out.briefLate || 0, Math.round((now - dayStart(now) - (hh * 60 + mm) * 60e3) / 60e3)); }
    }
  }
  // gone: forgotten; arrived: all's well; failed: one more strike (five in a row, and it's forgotten; not an email's,
  // which is the account's while it wants it)
  if (got.includes("gone")) { await forget(D, s); out.gone++; }
  else if (got.includes("sent")) await D.prepare("UPDATE wx_subs SET fails = 0, last_ok = ?2 WHERE id = ?1").bind(s.id, t).run();
  else if (got.includes("error") && !isMail(s)) {
    const r = await D.prepare("DELETE FROM wx_subs WHERE id = ?1 AND fails + 1 >= ?2").bind(s.id, MAX_FAILS).run();
    if (r.meta?.changes) out.gone++; else await D.prepare("UPDATE wx_subs SET fails = fails + 1 WHERE id = ?").bind(s.id).run();
  }
}
