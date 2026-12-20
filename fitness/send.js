// Fitness's "Send to a friend": today's session (or what's done), as a card for Chat (pigeon/cards.js: the same shape,
// made here), and the way to Chat with it. Nothing's asked of a server: the card goes in the address's fragment, which
// never reaches one. Chat makes the share id that lets a friend see whether it got done, as the letter's sent, so a
// card from here carries none (no ref).
// (no page in it: node imports it too, for the tests)

const SPORTS = ["ride", "run", "swim", "walk", "row", "strength"];
const WID = /^[A-Za-z0-9_:-]{1,40}$/;
const DID = { ride: "Rode", run: "Ran", swim: "Swam", walk: "Walked", row: "Rowed" };
const OUT_ON = new Set(["ride", "run", "swim", "walk", "row"]);
const NOUN = { ride: "Ride", run: "Run", swim: "Swim", walk: "Walk", row: "Row", strength: "Strength" };
const pad = (n) => String(n).padStart(2, "0");
const text = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const whole = (v, lo, hi) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : null);
// (a zone a browser knows, else none)
function zoneOk(tz) {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat("en-GB", { timeZone: tz }); return true; } catch (_) { return false; }
}
// "1 h 15 min", as Chat's cards say a length
export function durWords(secs) { const m = Math.round(secs / 60), h = Math.floor(m / 60), r = m % 60; return h && r ? `${h} h ${r} min` : h ? `${h} h` : `${r} min`; }
// a moment on a clock, "18:30" (in tz, else the phone's)
export function clockAt(ms, tz) {
  try { return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...(zoneOk(tz) ? { timeZone: tz } : {}) }).format(new Date(ms)); }
  catch (_) { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
}
// a day as "2026-11-01": a phone's day (its start, in ms: Fitness's days) on its own calendar, or a key as it is
const dayKey = (day) => {
  if (typeof day === "string") return /^\d{4}-\d\d-\d\d$/.test(day) ? day : null;
  if (!Number.isFinite(day)) return null;
  const d = new Date(day); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// The card (pigeon/cards.js §1.2, kind "fitness", from "fitness"):
//   day: the day (its start in ms, as Fitness keeps days, or "YYYY-MM-DD"); tz: the phone's zone
//   w: the session as planned { id, sport, name, kind, secs, tss } (secs and tss as measured for you), or null
//   done: what's done today { sport, name, secs, dist, tss } (each figure only when known), or null
//   best: the best time to go { start, end, dry } (real ms), or null
// → card, or null (nothing a card can say: no day, no sport Chat knows, no name)
export function sessionSendCard({ day, tz, w = null, done = null, best = null, at = Date.now() } = {}) {
  const key = dayKey(day), sport = done ? (SPORTS.includes(done.sport) ? done.sport : null) : SPORTS.includes(w?.sport) ? w.sport : null;
  if (!key || !sport) return null;
  // (the session as planned, where what's done is the same sport, or nothing's done yet)
  const pl = w && w.sport === sport ? w : null;
  // (what's done that wasn't planned goes by its sport, "Run", never its own name: that came from a file, Strava or
  // Garmin, or a rename, and no view of a done card shows it, so it isn't sent)
  const name = pl ? text(pl.name, 60) : done ? NOUN[sport] : "";
  if (!name) return null;
  const snap = { day: key, ...(zoneOk(tz) ? { tz } : {}), sport, name };
  if (pl) {
    const kind = text(pl.kind, 30); if (kind) snap.kind = kind;
    if (typeof pl.id === "string" && WID.test(pl.id)) snap.wid = pl.id;
    const secs = whole(pl.secs, 1, 86400); if (secs) snap.secs = secs;
    const tss = whole(pl.tss, 1, 1000); if (tss) snap.tss = tss;
  }
  const b = !done && best && Number.isFinite(best.start) && Number.isFinite(best.end) && best.end > best.start ? { start: Math.round(best.start), end: Math.round(best.end), dry: best.dry === true } : null;
  snap.best = b;
  snap.done = done ? Object.fromEntries([["secs", whole(done.secs, 0, 86400)], ["dist", whole(done.dist, 0, 2e6)], ["tss", whole(done.tss, 0, 1000)]].filter(([, v]) => v != null)) : null;
  // its words, as Today says them (functions/_todayfit.js)
  let say;
  if (done) say = DID[sport] && pl ? `${DID[sport]} my ${snap.kind ? `${snap.kind.toLowerCase()} ` : ""}session today: ${name}.` : OUT_ON.has(sport) ? `Out on a ${sport} today.` : "Trained today.";
  else say = `Today: ${name}${snap.secs ? `, ${durWords(snap.secs)}` : ""}.${b ? ` Best time to ${sport === "run" ? "run" : "ride"} ${clockAt(b.start, tz)} to ${clockAt(b.end, tz)}.` : ""}`;
  return { v: 1, kind: "fitness", from: "fitness", at: Math.round(at), say: say.slice(0, 200), snap };
}

// ---- to Chat: the same four lines in every app (pigeon/cards.js chatHash), the words first, so an older Chat, which
// reads only those, puts them in its message box as ever ----
const b64url = (s) => { let b = ""; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
// the card as it goes in an address (base64url of its JSON), or "" where there's none or it's too long to
export const packCard = (card) => { const p = card ? b64url(JSON.stringify(card)) : ""; return p.length <= 6000 ? p : ""; };
export function chatHash(words, card) {
  const packed = packCard(card);
  return `#${new URLSearchParams(packed ? { share: words, card: packed } : { share: words })}`;
}
// Chat, beside Fitness (fitness. → chat.), ending in "/", for chatPage() + chatHash(…); elsewhere none
export const chatPage = (loc = globalThis.location) => (loc?.hostname?.startsWith("fitness.") ? `${loc.origin.replace("//fitness.", "//chat.")}/` : null);
// Where a card goes, as Send's tapped: at InFlite's hub (hub.on), to Chats' sheet over this page (hub.send, with the card
// packed: InFlite's menu, IFL.hub), never leaving it → { hub: what hub.send promises }; off the hub, as ever, to Chat
// beside Fitness → { url } (chatPage() + chatHash(…)); with neither, null (the phone's own sharing, app.js's)
export function sendWay(words, card, { hub = null, loc = globalThis.location } = {}) {
  if (hub?.on) return { hub: hub.send(words, packCard(card)) };
  const chat = chatPage(loc);
  return chat ? { url: chat + chatHash(words, card) } : null;
}

// ---- Send to Strava ----
// Send to Strava, on each of your rides (functions/_strava.js stravaUpload): one tap sends its file as it's kept, and the
// pill says how it's going till Strava says which activity it made, then opens it there. Both ride views use it (the
// app's, activities.js, and InFlite's, roof/actsview.js), each with its own way to Strava's settings and to signing in.

// What's said for each state Strava's in for a ride (the server's, or "sent" once Strava's taken it but not said which
// activity it is after a minute) → { label, href } (a link to Strava), { label, busy } (waiting) or { label } (a tap):
// null for none (one from Strava already, an example ride, or Strava not set up here)
export const stravaHref = (id) => `https://www.strava.com/activities/${id}`;
export function pillOf(state, strava) {
  if ((state === "done" || state === "dup") && /^\d{1,20}$/.test(String(strava || ""))) return { label: "View on Strava", href: stravaHref(strava) };
  if (state === "sending") return { label: "Sending to Strava…", busy: true };
  if (state === "sent") return { label: "Strava’s still on it" };
  if (state === "failed") return { label: "Send to Strava Again" };
  if (state === "none" || state === "off" || state === "allow") return { label: "Send to Strava" };
  return null;
}
// whether a ride can be sent at all: yours (not an example), not from Strava, and Strava set up here
export const sendable = (a, strava) => !!a && !a.sample && !/^s\d{1,20}$/.test(a.id) && !!strava && strava.ready !== false;

// how long the pill waits between asks while Strava works it through: about a minute in all
const WAITS = [2000, 2000, 3000, 4000, 6000, 8000, 10000, 12000, 15000];
// each ride Strava has (its activity's id), so it opens there again at once. Only those: anything else is asked again as
// the ride opens, and each tap asks the server, so a Strava connected again since (upload allowed now) is never answered
// from here with what was true before
const known = new Map();

// The pill: { A, S, h, toast, connect (to Strava's settings: not connected, or connected before Fitness asked to send),
// lost (signed out) } → an element (span.strava-send, laid out as its pill alone: its pill swapped as the state moves on), or null
export function stravaPill(a, { A, S, h, toast, connect, lost }) {
  if (!sendable(a, S.strava)) return null;
  const wrap = h("span.strava-send", {});
  let seen = false, state = !S.strava.on ? "off" : known.get(a.id)?.state || null, strava = known.get(a.id)?.strava || null, timer = null, tries = 0, why = null;
  const draw = () => {
    const p = pillOf(state, strava);
    wrap.replaceChildren(...(!p ? []
      : p.href ? [h("a.pill.small.strava", { href: p.href, target: "_blank", rel: "noopener noreferrer", "data-k": "strava-view" }, p.label)]
      : [h("button.pill.small", { type: "button", "data-k": "strava-send", disabled: !!p.busy, "aria-busy": p.busy ? "true" : null, onclick: tap }, p.label)]));
  };
  const take = (r) => {
    state = r?.state || "none"; strava = r?.strava || null; why = r?.said || null;
    if ((state === "done" || state === "dup") && strava) known.set(a.id, { state, strava }); else known.delete(a.id);
    if (S.strava && (state === "allow") !== !S.strava.up) S.strava = { ...S.strava, up: state !== "allow" };
  };
  // (the ride closed: no more asks)
  const gone = () => { if (wrap.isConnected) seen = true; return seen && !wrap.isConnected; };
  const wait = () => {
    clearTimeout(timer);
    if (state !== "sending") return;
    if (tries >= WAITS.length) { state = "sent"; draw(); return; }
    timer = setTimeout(async () => {
      tries++;
      if (gone()) return;
      try { take(await A.stravaSent(a.id)); } catch (e) { if (e?.status === 401) return lost?.(); }
      if (state === "done") toast("On Strava");
      else if (state === "dup") toast("Strava had this one already");
      else if (state === "failed") toast(said(), true);
      draw(); wait();
    }, WAITS[tries]);
  };
  const said = () => `Strava couldn’t take it${why ? `: ${why}` : ""}`;
  // (Strava won't take rides from Fitness: connect again, with the box ticked; and what Strava said, where it said)
  const allowSaid = () => `Connect Strava again, with Upload your activities ticked, to send it rides${why ? ` (Strava said: ${why})` : ""}`;
  async function tap() {
    if (state === "off") return connect?.();
    if (state === "sent") { state = "sending"; tries = WAITS.length - 1; draw(); return wait(); }
    // (anything else, "allow" too, asks the server: it knows whether Strava's been connected again since)
    const before = state;
    state = "sending"; tries = 0; draw();
    let r;
    try { r = await A.stravaSend(a.id); }
    catch (e) { state = before === "allow" ? "allow" : "none"; draw(); if (e?.status === 401) return lost?.(); return toast(e?.message || "That didn’t reach Strava. Try again.", true); }
    take(r);
    if (state === "allow" || state === "off") { draw(); if (state === "allow") toast(allowSaid(), true); return connect?.(); }
    if (state === "done") toast("On Strava");
    else if (state === "dup") toast("Strava had this one already");
    else if (state === "failed") toast(said(), true);
    draw(); wait();
  }
  draw();
  // (what it is now, asked as the ride opens: where it's connected and Strava hasn't it already)
  if (state == null) {
    A.stravaSent(a.id).then((r) => { take(r); draw(); wait(); },
      (e) => { if (e?.status === 401) return lost?.(); state = "none"; draw(); });
  }
  return wrap;
}
