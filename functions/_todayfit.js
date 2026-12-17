// InFlite Today's Fitness card: today's session as Fitness planned it (the days it last sent: functions/_fittoday.js),
// whether it's done (what's been ridden today, and what's waiting from Garmin or Strava, by your own day), and its best
// time to ride (functions/_fitwx.js rideWeather, fitness/besttime.js bestWindow). Starting, skipping, moving or logging
// a session are Fitness's own: the card opens it.

import { snapshotOf } from "./_fittoday.js";
import { donesIn } from "./_fitshare.js";
import { rideWeather } from "./_fitwx.js";
import { kept } from "./_wxacct.js";
import { localDay, dayAfter, weekdayOf, withSend } from "./_todaycards.js";
import { bestWindow, hourScore, ratingOf, windWords, LIMITS } from "../fitness/besttime.js";
import { dur } from "../fitness/ui.js";
import { fitness } from "../fitness/load.js";
import { startOfDay } from "../fitness/workouts.js";
import { fitdb, kept as fitKept, saveState, cleanState } from "./_fitness.js";
import { HttpError } from "./_pigeon.js";

// what Fitness sent is good this long (its eight days: today's and the week ahead's)
const DAY = 864e5, FRESH = 8 * DAY;
// how far ahead a rest day looks for the next session
const NEXT_DAYS = 3;
const pad = (n) => String(n).padStart(2, "0");
// (a done thing's verb, by its sport; "Rode" for a ride, as the line's said)
const DID = { ride: "Rode", run: "Ran", swim: "Swam", walk: "Walked", row: "Rowed" };
const OUT_ON = new Set(["ride", "run", "swim", "walk", "row"]);
// a rest day's line to send (Today First's day says it too, for a day whose ride was undone: functions/_todayday.js)
export const REST_SHARE = "A rest day today, letting the week sink in.";

// ctx: functions/_todaycards.js cardsFor's
export async function fitnessCard(env, u, ctx) {
  const { t, tz, links, memo, request } = ctx, href = `${links.fitness}/#today`;
  const snap = await snapshotOf(env, u.id), fresh = !!snap && Number(snap.at) >= t - FRESH && !!snap.days && typeof snap.days === "object";
  // the day: the account's own (as the morning has it), where Fitness sent that day; else the phone's, by its zone
  const byTz = localDay(tz, t);
  let day = byTz, zone = tz;
  if (fresh && !snap.days[byTz.day]) { zone = snap.tz; day = localDay(snap.tz, t); }
  let today = fresh ? snap.days[day.day] : undefined;
  // (a change made from Today's card (planChange) that Fitness hasn't sent days since: today as it now is, from Fitness's
  // own swaps, where the day it was swapped with is one Fitness sent)
  if (today) today = await swapped(env, u, snap, day, today).catch(() => today);

  // done, whatever was planned: anything started today, in Fitness, or waiting to come in from Garmin or Strava
  // (functions/_fitshare.js donesIn: the newest of any)
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  // Only the owner's Today page asks for a virtual map. Leave it out
  // of the done object reused by Hive, briefings and shared summaries.
  const astraMap = ctx.purpose === "page" && !!request && !ctx.live;
  const [latest] = await donesIn(env, u.id, day.start, day.end, { astraMap });
  const { astraRoute, astraRidden, ...figures } = latest || {};
  const done = latest ? figures : null;

  if (!done && !today) return { state: "empty", href, said: "Open Fitness, and today’s session shows here.", action: { label: "Open Fitness", href } };

  const session = today?.state === "session" ? {
    id: String(today.id || ""), sport: today.sport || "ride", name: String(today.name || ""), kind: String(today.kind || ""), secs: num(today.secs) ?? 0, tss: num(today.tss) ?? 0,
    hard: today.hard === true, why: String(today.why || ""), steps: Array.isArray(today.steps) ? today.steps : [],
  } : null;
  // a session on one of the days after today, from what Fitness sent: { day, label, name, secs, kind }
  const sessionOn = (k, n) => { const x = fresh && snap.days[k]; return x?.state === "session" ? { day: k, label: n === 1 ? "Tomorrow" : weekdayOf(k), name: String(x.name || ""), secs: num(x.secs) ?? 0, kind: String(x.kind || "") } : null; };
  const nextIn = (most) => { for (let n = 1; n <= most; n++) { const s = sessionOn(dayAfter(day.day, n), n); if (s) return s; } return null; };
  const kind = done ? "done" : today.state === "none" ? "none" : ["session", "rest", "event"].includes(today.state) ? today.state : "none";
  const out = {
    state: "ok", href, day: day.day, tz: zone, kind,
    session: kind === "done" || kind === "session" ? session : null,
    // (a rest day's reason, as Fitness gave it)
    why: kind === "rest" ? String(today.why || "").trim() || null : null,
    done, best: null, ...(astraRoute ? { astraRoute, ...(astraRidden ? { astraRidden } : {}) } : {}),
    next: kind === "done" ? sessionOn(dayAfter(day.day, 1), 1) : kind === "rest" || kind === "none" ? nextIn(NEXT_DAYS) : null,
    event: kind === "event" ? { name: String(today.name || "Your event") } : null,
    units: snap?.units === "imperial" ? "imperial" : "metric",
    snapshotAt: snap ? snap.at : null,
    share: null,
  };
  // the best time for a ride or a run that isn't done, from the weather where you ride (shared by the morning's
  // accounts riding in the same place: memo "ride:<lat>,<lon>")
  let dry = false;
  if (kind === "session" && (session.sport === "ride" || session.sport === "run")) {
    const b = await bestOf(env, u, session, t, out.units, memo, request).catch(() => null);
    if (b) { const { dry: d, ...best } = b; out.best = best; dry = d; }
  }
  if (kind === "done") {
    const s = out.session, verb = s && DID[s.sport];
    out.share = s && verb ? `${verb} my ${s.kind ? `${s.kind.toLowerCase()} ` : ""}session today: ${s.name}.` : OUT_ON.has(done.sport) ? `Out on a ${done.sport} today.` : "Trained today.";
  } else if (kind === "rest") out.share = REST_SHARE;
  else if (kind === "event") out.share = `Event day today: ${out.event.name}.`;
  else if (kind === "session") out.share = `Today: ${session.name}, ${dur(session.secs)}.${out.best && !out.best.poor ? ` Best time to ${session.sport === "run" ? "run" : "ride"} ${out.best.span.replace("–", " to ")}.` : ""}`;
  // the card for Chat (pigeon/cards.js): today's session, or what's done, with no share id (Chat makes one as it's sent,
  // so nothing's kept for a card that's only looked at here)
  return withSend(out, sendOf(out, done, dry, t));
}
const SEND_SPORTS = new Set(["ride", "run", "swim", "walk", "row", "strength"]);
const SEND_NOUN = { ride: "Ride", run: "Run", swim: "Swim", walk: "Walk", row: "Row", strength: "Strength" };
function sendOf(c, done, dry, t) {
  const s = c.session, sport = c.kind === "done" ? (SEND_SPORTS.has(done?.sport) ? done.sport : s?.sport) : s?.sport;
  if (!["session", "done"].includes(c.kind) || !SEND_SPORTS.has(sport) || !c.share) return null;
  // (what's done that wasn't planned goes by its sport, "Run", never its own name: it came from a file, Strava or
  // Garmin, or a rename, and no view of a done card shows it, so it isn't sent)
  const name = String(s && s.sport === sport ? s.name : c.kind === "done" ? SEND_NOUN[sport] : "").slice(0, 60);
  if (!name) return null;
  const snap = { day: c.day, tz: c.tz, sport, name };
  if (s && s.sport === sport) {
    if (s.kind) snap.kind = s.kind.slice(0, 30);
    if (/^[A-Za-z0-9_:-]{1,40}$/.test(s.id)) snap.wid = s.id;
    if (s.secs > 0) snap.secs = Math.round(s.secs);
    if (s.tss > 0) snap.tss = Math.round(s.tss);
  }
  snap.best = c.kind === "session" && c.best && !c.best.poor ? { start: c.best.start, end: c.best.end, dry: !!dry } : null;
  snap.done = c.kind === "done" ? Object.fromEntries(["secs", "dist", "tss"].filter((k) => done?.[k] != null).map((k) => [k, Math.round(done[k])])) : null;
  return { v: 1, kind: "fitness", from: "today", at: t, say: c.share.slice(0, 200), snap };
}

// The best stretch today, as Fitness says it (fitness/today.js bestTime): "Best 10:00 to 11:00", "11°, dry, a light
// westerly · London"; or "No good time outside today", "Rain on and off all day: the trainer, perhaps · London". With
// each daylight hour's rating, in the sport's hours. null where there's nowhere to go on, or no daylight left today.
async function bestOf(env, u, session, t, units, memo, request) {
  const saved = memo ? (await kept(env, u.id).catch(() => null))?.data?.places?.[0] : null;
  const k = saved && Number.isFinite(+saved.lat) && Number.isFinite(+saved.lon) ? `ride:${(+saved.lat).toFixed(2)},${(+saved.lon).toFixed(2)}` : null;
  let p = k ? memo.get(k) : undefined;
  if (!p) { p = rideWeather(env, u.id, request || { cf: {} }); if (k) { memo.set(k, p); p.catch(() => {}); } }
  const rw = await p;
  if (!rw?.place || !rw.hours?.length) return null;
  const sport = session.sport === "run" ? "run" : "ride", a = LIMITS[sport];
  const b = bestWindow(rw, { secs: session.secs, now: t, sport });
  if (!b) return null;
  const off = (rw.offset || 0) * 1000, clock = (ms) => { const d = new Date(ms + off); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const deg = (c) => (c == null ? "" : units === "imperial" ? `${Math.round(c * 1.8 + 32)}°` : `${Math.round(c)}°`);
  const where = rw.place.name ? ` · ${rw.place.name}` : "", poor = b.rating === "Poor";
  const why = !b.dry || b.pop >= 60 ? "Rain on and off all day" : b.wind > 30 || b.gust > 55 ? "Windy all day" : `${deg(b.temp)} at best`;
  // (each of today's daylight hours in the sport's window, as bestWindow weighs them)
  const local = (ms) => new Date(ms + off), today = local(t).toISOString().slice(0, 10);
  const grid = rw.hours.filter((h) => h.day && local(h.t).toISOString().slice(0, 10) === today && local(h.t).getUTCHours() >= a.from && local(h.t).getUTCHours() + 1 <= a.to)
    .map((h) => ({ t: h.t, rating: ratingOf(hourScore(h, rw.hours.find((x) => x.t === h.t - 3600e3), a)) }));
  return {
    // (dry: for Chat's card only, taken off before the card's answer)
    dry: !!b.dry && b.pop < 30,
    start: b.start, end: b.end, span: `${clock(b.start)}–${clock(b.end)}`, rating: b.rating, poor,
    said: poor ? "No good time outside today" : `Best ${clock(b.start)} to ${clock(b.end)}`,
    sub: poor ? `${why}: the trainer, perhaps${where}` : `${deg(b.temp)}, ${b.dry && b.pop < 30 ? "dry" : `${Math.round(b.pop)}% chance of rain`}, ${windWords(b.wind, b.dir)}${where}`,
    grid,
  };
}

// ---- Today First's (spec §7.3): a planned ride and a finished one, for a friend; and Fitness (CTL) once it has the ride ----
// A planned ride's card for Chat: today's session where it's the ride's sport (its name, kind, workout, load), else the
// ride's own name; best = the ride's own window (start to stop), dry as its weather says; with: the friends riding too
// (first names, at most 3). c: the Fitness card (or null); ride: { start, stop, secs, sport, name }; say: the line;
// day, tz: the ride's day and the account's zone. → the card, unpacked, or null
export function rideSend(c, ride, t, { say, day, tz, dry = false, with: friends = [] } = {}) {
  if (!ride || !Number.isFinite(ride.start) || !Number.isFinite(ride.stop) || typeof say !== "string" || !say) return null;
  const sport = SEND_SPORTS.has(ride.sport) ? ride.sport : "ride", s = c?.session && c.session.sport === sport ? c.session : null;
  const name = String(ride.name || s?.name || SEND_NOUN[sport]).slice(0, 60);
  const snap = { day, tz, sport, name };
  if (s && s.name === name) {
    if (s.kind) snap.kind = s.kind.slice(0, 30);
    if (/^[A-Za-z0-9_:-]{1,40}$/.test(s.id)) snap.wid = s.id;
    if (s.tss > 0) snap.tss = Math.round(s.tss);
  }
  const secs = Math.round(Number.isFinite(ride.secs) && ride.secs > 0 ? ride.secs : (ride.stop - ride.start) / 1000);
  if (secs > 0) snap.secs = secs;
  snap.best = { start: ride.start, end: ride.stop, dry: !!dry };
  snap.done = null;
  const w = (Array.isArray(friends) ? friends : []).map((f) => String(f || "").trim().slice(0, 40)).filter(Boolean).slice(0, 3);
  if (w.length) snap.with = w;
  return { v: 1, kind: "fitness", from: "today", at: t, say: say.slice(0, 200), snap };
}
// A finished ride's card for Chat: done carries only the figures known (time, distance, stress), each only when it is.
// done: functions/_fitshare.js donesIn's row. → the card, unpacked, or null
export function doneSend(c, ride, done, t, { say, day, tz } = {}) {
  if (!done || typeof say !== "string" || !say) return null;
  const sport = SEND_SPORTS.has(done.sport) ? done.sport : SEND_SPORTS.has(ride?.sport) ? ride.sport : "ride", s = c?.session && c.session.sport === sport ? c.session : null;
  const name = String(ride?.name || s?.name || SEND_NOUN[sport]).slice(0, 60);
  const snap = { day, tz, sport, name };
  if (s && s.name === name) {
    if (s.kind) snap.kind = s.kind.slice(0, 30);
    if (/^[A-Za-z0-9_:-]{1,40}$/.test(s.id)) snap.wid = s.id;
  }
  snap.best = null;
  snap.done = Object.fromEntries(["secs", "dist", "tss"].filter((k) => Number.isFinite(done[k]) && done[k] >= 0).map((k) => [k, Math.round(done[k])]));
  return { v: 1, kind: "fitness", from: "today", at: t, say: say.slice(0, 200), snap };
}
// What Fitness has of the last 120 days, for its fitness line: each activity's start and stress ({ start, sport, tss },
// tss null where it has none), oldest first. Only the stress is read out of each summary, never the rest of it.
const DAY_MS = 864e5;
export async function loadOf(env, userId, t) {
  const D = await fitdb(env);
  const { results } = await D.prepare(`SELECT start, sport, CASE WHEN json_valid(sum) THEN json_extract(sum, '$.tss') END AS tss FROM fx_acts
    WHERE user_id = ? AND start > ? AND start <= ? ORDER BY start LIMIT 3000`).bind(userId, t - 121 * DAY_MS, t).all();
  return (results || []).map((r) => ({ start: r.start, sport: r.sport, tss: typeof r.tss === "number" && Number.isFinite(r.tss) ? r.tss : null }));
}
// Fitness (CTL, fitness/load.js fitness(): the six weeks' weighted average of each day's stress) today and yesterday,
// over 120 days of what's in Fitness; only when today's ride (ride: { start }, the activity's) is among them with its
// stress, so a ride still waiting to come in never moves it. → { ctl, was, today: true } or null
export function ctlOf(acts, t, ride) {
  const list = (Array.isArray(acts) ? acts : []).filter((a) => a && Number.isFinite(a.start) && a.start <= t && a.start > t - 121 * DAY_MS);
  if (!ride || !Number.isFinite(ride.start) || !list.some((a) => Math.abs(a.start - ride.start) < 60e3 && Number.isFinite(a.tss) && a.tss > 0)) return null;
  const daily = {};
  for (const a of list) if (Number.isFinite(a.tss) && a.tss > 0) { const d = startOfDay(a.start); daily[d] = (daily[d] || 0) + a.tss; }
  const series = fitness(daily, t - 120 * DAY_MS, t);
  if (series.length < 2) return null;
  const r1 = (v) => Math.round(v * 10) / 10;
  return { ctl: r1(series.at(-1).ctl), was: r1(series.at(-2).ctl), today: true };
}

// ---- today's session rested or moved from Today's card (POST today/plan): Fitness's own swaps (its record's swaps,
// keyed by the day's start where Fitness last sent its days, as Fitness keys them), saved over the version read; and
// the card shows the change at once (swapped), till Fitness sends its days again with it in them.
// { act: "rest" | "move", day } → { ok, said, undo: { [dayStart]: id | null | "" } } ("" = not set before)
// { act: "undo", undo } → { ok, said }
const UNDO_KEY = /^\d{10,14}$/, WID = /^[A-Za-z0-9_:-]{1,40}$/;
async function swapped(env, u, snap, day, today) {
  const rec = await fitKept(env, u.id), sw = rec?.data?.swaps || {}, want = sw[String(day.start)];
  if (want === undefined) return today;
  if (want === null) return today.state === "session" ? { state: "rest", why: "You’re resting today: your session’s off the plan." } : today;
  if (today.state === "session" && today.id === want) return today;
  for (let n = 1; n <= 7; n++) { const x = snap.days[dayAfter(day.day, n)]; if (x?.state === "session" && x.id === want) return { ...x, why: "" }; }
  for (let n = 1; n <= 7; n++) { const x = snap.days[dayAfter(day.day, -n)]; if (x?.state === "session" && x.id === want) return { ...x, why: "" }; }
  return today;
}
export async function planChange(env, u, b, { t = Date.now() } = {}) {
  const act = b?.act;
  if (!["rest", "move", "undo"].includes(act)) throw new HttpError(400, "Bad request.");
  for (let i = 0; i < 2; i++) {
    const rec = await fitKept(env, u.id);
    if (!rec?.data) throw new HttpError(409, "Open Fitness first, to set up your plan.");
    const swaps = { ...(rec.data.swaps || {}) };
    let said, undo = null;
    if (act === "undo") {
      const un = b.undo && typeof b.undo === "object" ? Object.entries(b.undo).slice(0, 4) : [];
      if (!un.length || un.some(([k, v]) => !UNDO_KEY.test(k) || !(v === null || v === "" || WID.test(String(v))))) throw new HttpError(400, "Bad request.");
      for (const [k, v] of un) { if (v === "") delete swaps[k]; else swaps[k] = v; }
      said = "Back as it was";
    } else {
      const snap = await snapshotOf(env, u.id);
      if (!snap?.days || !snap.tz) throw new HttpError(409, "Open Fitness first, to set up your plan.");
      const day = localDay(snap.tz, t), x = snap.days[day.day];
      if (typeof b.day === "string" && b.day !== day.day) throw new HttpError(409, "That day’s gone: Today has the new one.");
      const now = await swapped(env, u, snap, day, x || { state: "none" });
      if (now?.state !== "session" || !WID.test(String(now.id || ""))) throw new HttpError(409, "There’s no session today to change.");
      const k0 = String(day.start), k1 = String(day.end), next = snap.days[dayAfter(day.day, 1)];
      undo = { [k0]: k0 in swaps ? swaps[k0] : "", ...(act === "move" ? { [k1]: k1 in swaps ? swaps[k1] : "" } : {}) };
      if (act === "rest") { swaps[k0] = null; said = "Rest today. Fitness makes up for it later in the week."; }
      else { swaps[k1] = now.id; swaps[k0] = next?.state === "session" && WID.test(String(next.id || "")) ? next.id : null; said = `${now.name || "Today’s session"} moved to tomorrow.`; }
    }
    const r = await saveState(env, u.id, rec.ver, cleanState({ ...rec.data, swaps }));
    if (!r.conflict) return { ok: true, said, ...(undo ? { undo } : {}) };
  }
  throw new HttpError(409, "Fitness changed just then. Try again.");
}

// A dated read for Hive and Today. Preserve "next" on the ordinary Today
// card: that field describes the next session, not a specific calendar day.
export function trainingTrend(activities, now) {
  const daily = {};
  for (const a of activities) {
    if (!Number.isFinite(a.start) || a.start > now || !Number.isFinite(a.tss) || a.tss <= 0) continue;
    const d = startOfDay(a.start);
    daily[d] = (daily[d] || 0) + a.tss;
  }
  if (Object.keys(daily).length < 3) return null;
  const series = fitness(daily, now - 120 * DAY_MS, now);
  const current = series.at(-1), prior = series.at(-2);
  if (!prior || !current) return null;
  return { high: current.ctl - current.atl <= -30, rising: current.atl > prior.atl };
}

export function trainingWindows(wx, session, day, now) {
  const seconds = session?.secs;
  if (!['ride','run'].includes(session?.sport) || !(seconds > 0 && seconds <= 21600) || !wx?.hours?.length) return [];
  const earliest = Math.max(day.start, now);
  const hours = wx.hours.filter(h => h.t >= earliest && h.t < day.end);
  if (!hours.length) return [];
  const result = [], length = Math.ceil(seconds / 3600);
  for (let i = 0; i + length <= hours.length; i++) {
    const spanHours = hours.slice(i,i+length);
    if (!spanHours.every(h => [h.wind,h.pop,h.temp].every(Number.isFinite))) continue;
    const span = bestWindow({...wx,hours:spanHours}, {secs:seconds,now:hours[i].t,sport:session.sport});
    if (!span || span.rating === "Poor") continue;
    const end = span.start + seconds * 1000;
    if (end <= day.end && end <= span.end)
      result.push({start:span.start,end,pop:span.pop,wind:span.wind,score:span.score});
  }
  return result.sort((a,b) => b.score - a.score || a.start - b.start);
}

export async function fitnessForDate(env, u, {date, t, request, weather = true}) {
  const snap = await snapshotOf(env, u.id);
  if (!snap?.days || !Number.isFinite(snap.at) || snap.at < t - FRESH || snap.at > t + 60000) return {state:"empty"};
  const current = localDay(snap.tz, t);
  // Advance by local midnights, including the short and long days around DST.
  let day = date < current.day ? localDay(snap.tz,current.start-1) : current;
  for (let i=0; i<6 && day.day<date; i++) day=localDay(snap.tz,day.end);
  if (day.day!==date) return {state:"empty"};
  if (!day || !snap.days[date]) return {state:"empty"};
  const [item, completed, trend] = await Promise.all([
    swapped(env,u,snap,day,snap.days[date]),
    day.start <= t ? donesIn(env,u.id,day.start,day.end) : [],
    date === current.day ? loadOf(env,u.id,t).then(list => trainingTrend(list,t)).catch(()=>null) : null,
  ]);
  const done = completed[0], kind = done ? "done" : item.state;
  const result = {state:"ok",day:date,kind,snapshotAt:snap.at,trend,units:snap.units};
  if (done) result.done = {name:done.name,secs:done.secs,dist:done.dist};
  if (kind === "event") result.event = {name:item.name};
  if (kind === "session") {
    result.session = {name:item.name,secs:item.secs,sport:item.sport};
    if (typeof item.hard==='boolean') result.hard=item.hard;
    if (weather && ["ride","run"].includes(item.sport)) {
      const wx = await rideWeather(env,u.id,request || {cf:{}}).catch(()=>null);
      result.place = wx?.place?.name;
      result.windows = trainingWindows(wx,item,day,t);
    }
  }
  return result;
}
