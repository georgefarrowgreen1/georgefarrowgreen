// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// What each screen is drawn from: rows, the list, a chat's bubbles and lines, postmarks, reactions, moments, the plan
// and the message box's state.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { payloadParts } from "./cards.js";
import { PLACES } from "./places.js";
import { lunarDay, marsClock, marsKm, moonKm, surfaceKm } from "./space.js";
import { $, $compose, $view, DAY, dumbText, endFor, esc, friend, group, HOUR, HUB, KIND, kindOf, KINDS, kindsFor,
  linked, MIN, moonChat, mySpeed, now, pad2, pigeonsOn, S, seasonNow, SEASONS, SKINS, wayOf } from "./app-state.js";
import { BIRD, chatKm, clockIn, DOW, dtf, first, flightMs, fmtDate, fmtDur, fmtLand, fmtMiles, fmtSeen, fmtShort,
  fmtTime, haversineKm, I, isOnline, memberMs, MON, MY_TZ, others, plannedMs, previousChatDay, sameDay, windWord, WX,
  wxSay, wxWhere } from "./app-format.js";
import { passkeysSupported } from "./app-accounts.js";
import { member, orLand, personById, vanishSay } from "./app-sync.js";
import { isIOS, pushState } from "./app-notify.js";

// Scrolled up to read, and a pigeon arrives below: a pill over the composer says so, and takes you down to it (it goes
// once you're down there, or leave)
function newPigeons() {
  const list = S.msgs.get(S.chat) || [], last = list.at(-1), was = S.lastSeen;
  S.lastSeen = { chat: S.chat, id: last?.id || "" };
  if (was?.chat === S.chat && last && was.id !== last.id && !S.stick && last.from !== S.me.id) newPill(true, !!last.instant);
}
function newPill(on, msg) {
  let p = $compose && $(".newpill", $compose);
  if (!on) { if (p && !p.classList.contains("out")) { p.classList.add("out"); setTimeout(() => p.remove(), 220); } return; }
  if (p && !p.classList.contains("out")) return;
  p?.remove();
  p = document.createElement("button"); p.type = "button"; p.className = "newpill"; p.dataset.act = "tonew"; p.textContent = msg ? "New message ↓" : "New pigeon ↓";
  $compose.append(p);
}
// In a chat, stay at the newest message while anything below grows (a photo
// loading, a reply bar opening), unless you've scrolled up to read.
let pinObs = null;
function pinChat() {
  if (!window.ResizeObserver) return;
  if (!pinObs) pinObs = new ResizeObserver(() => { if (S.view === "chat" && S.stick) $view.scrollTop = $view.scrollHeight; });
  pinObs.disconnect();
  const m = $(".msgs", $view); if (m) pinObs.observe(m);
  pinObs.observe($view);
}
// (each tab's one line, under its name: what's true now)
function rootLine(title) {
  if (title === "Messages") {
    const unread = [...S.friends, ...S.groups].reduce((n, f) => n + (f.unread || 0), 0), going = S.outbox.length;
    return unread ? `<i>${unread} unread</i>` : going && pigeonsOn() ? `<i>${going} on the way</i>` : "All read";
  }
  if (title === "Friends") return `${S.friends.length} ${S.friends.length === 1 ? "friend" : "friends"}${S.incoming.length ? ` · <i>${S.incoming.length} asking</i>` : ""}`;
  return `@${esc(S.me.handle)}`;
}
// The app's own name where Messages' title would be: its icon and Chat
const brandMark = () => `<span class="brand"><span class="bicon" aria-hidden="true">${I.bird}</span><span class="bword">Chat</span></span>`;
const nbtn = (act, icon, label, extra = "") => `<button class="nbtn" data-act="${act}" aria-label="${esc(label)}" ${extra}>${icon}</button>`;
const backBtn = (act, id, label = "") => `<button class="nbtn back" data-act="${act}"${id ? ` data-id="${esc(id)}"` : ""} aria-label="Back">${I.back}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
const cell = ({ act, id, icon, tile, label, sub, val, chev, cls = "", tag }) => {
  const t = tag || (act ? "button" : "div");
  return `<${t} class="cell${icon ? " has-icon" : ""} ${cls}"${act ? ` data-act="${act}"` : ""}${id ? ` data-id="${esc(id)}"` : ""}${t === "button" ? ' type="button"' : ""}>
    ${icon ? `<span class="tile ${tile || "blue"}">${icon}</span>` : ""}
    <span class="ctext"><span>${label}</span>${sub ? `<span class="csub">${sub}</span>` : ""}</span>
    ${val != null ? `<span class="val">${val}</span>` : ""}${chev ? I.chev.replace('class="ico"', 'class="ico chev"') : ""}</${t}>`;
};
const chevSm = I.chev.replace('class="ico"', 'class="ico chev"');
const pg = (kind, skin) => kind === "mystery" ? `<span class="pg mystery" aria-hidden="true">?</span>` : `<span class="pg ${kind}${skin && SKINS[skin] ? " sk-" + skin : ""}" aria-hidden="true">${I.bird}</span>`;     // a pigeon in its colour (and its look, if rare)
const pgm = (m) => pg(kindOf(m), m?.skin);

const onceP = (p) => !!p?.p && !p.p.f && p.p.m !== "image/gif";
const picWord = (p, m) => (p.p?.f ? String(p.p.f.n||"Attachment").slice(0,180) : p.v ? (m?.instant || !pigeonsOn() ? "Voice message" : "Voice pigeon") : p.p?.m === "image/gif" ? "GIF" : "Photo");
// A pigeon in the air, in a list: yours with its pigeon and when it lands, theirs sealed
const riderIcon = (m) => `<span class="rider k-${kindOf(m)}">${I.bird}</span>`;
const sealedIcon = (m) => `<span class="sealedi k-${kindOf(m)}">${I.lock}</span>`;
function preview(f) {
  const out = S.outbox.filter((o) => o.to === f.id).at(-1);
  if (out) return { html: `<span class="${out.err ? "lostp" : "fl"}">${out.err ? I.warn : I.clock} ${out.err ? "Not sent" : "Waiting for signal"}</span>`, at: out.at };
  const l = f.last;
  if (!l) return { html: "No messages yet", at: 0 };
  const on = pigeonsOn(), mine = l.from === S.me.id;
  // (pigeons off: letters said plainly, with no birds)
  if (l.recalled) return { html: `<span class="homing">${I.homing} ${on ? (mine ? "You called your pigeon back" : `${esc(first(f.name))} called their pigeon back`) : mine ? "You called a letter back" : `${esc(first(f.name))} called a letter back`}</span>`, at: l.lostAt };
  if (l.lost) return { html: `<span class="lostp">${on ? I.skull : I.warn} ${on ? (mine ? "Your pigeon was lost on the way" : "A pigeon was lost on its way") : mine ? "Your letter didn’t arrive" : "A letter didn’t arrive"}</span>`, at: l.lostAt };
  if (mine && l.instant && l.waiting) return { html: `<span class="fl">${I.clock} You: sends ${atTime(l.sentAt)}</span>`, at: l.sentAt };
  if (mine && l.flying) return { html: on ? `<span class="upp">${riderIcon(l)}In the air · lands ${atTime(l.deliverAt)}</span>` : `<span class="upp">You: a letter, arrives ${atTime(l.deliverAt)}</span>`, at: l.sentAt };
  if (!mine && l.flying) return { html: on ? `<span class="upp">${sealedIcon(l)}Sealed · lands ${atTime(l.deliverAt)}</span>` : `<span class="upp">A letter, arrives ${atTime(l.deliverAt)}</span>`, at: l.sentAt };
  const p = S.plain.get(l.id) || { t: "" };
  const body = p.bad ? (p.unchecked ? "Check their new safety number to read this" : "Couldn’t open this message") : p.v ? `${picWord(p, l)} (${fmtClip(p.v.d)})${l.photo === 2 ? " · expired" : ""}` : p.p ? (l.photo === 2 ? `${picWord(p, l)} (expired)` : picWord(p, l)) + (p.t ? ": " + p.t : "") : p.t;
  return { html: (l.from === S.me.id ? "You: " : "") + esc(body), at: l.deliverAt };
}
// how far a flock has got: landed for how many of how many, and how many lost
function flockCount(m) {
  const fl = m.flock || [], landed = fl.filter((x) => !x.flying && !x.lost).length, lost = fl.filter((x) => x.lost && !x.recalled).length, recalled = fl.filter((x) => x.recalled).length;
  const next = fl.filter((x) => x.flying).reduce((a, x) => Math.min(a, x.deliverAt), Infinity);
  return { n: fl.length, landed, lost, recalled, next: next === Infinity ? null : next };
}
function gpreview(g) {
  const out = S.outbox.filter((o) => o.to === g.id).at(-1);
  if (out) return { html: `<span class="${out.err ? "lostp" : "fl"}">${out.err ? I.warn : I.clock} ${out.err ? "Not sent" : "Waiting for signal"}</span>`, at: out.at };
  const l = g.last;
  if (!l) return { html: `${others(g).map((p) => esc(first(p.name))).join(", ")}`, at: g.createdAt };
  const who = l.from === S.me.id ? "You" : esc(first(member(g, l.from)?.name || "Someone"));
  if (!pigeonsOn()) {
    // (pigeons off: letters said plainly, with no birds)
    if (l.from === S.me.id && l.recalled && !flockCount(l).landed) return { html: `<span class="homing">${I.homing} You called a letter back</span>`, at: l.sentAt };
    if (l.from !== S.me.id && l.recalled) return { html: `<span class="homing">${I.homing} ${who} called a letter back</span>`, at: l.lostAt };
    if (l.lost) return { html: `<span class="lostp">${I.warn} ${l.from === S.me.id ? "Your letter didn’t arrive" : `${who}’s letter didn’t arrive`}</span>`, at: l.from === S.me.id ? l.sentAt : l.lostAt };
    if (l.from === S.me.id && l.flying) return { html: `<span class="upp">You: a letter, on its way</span>`, at: l.sentAt };
    if (l.from !== S.me.id && l.flying) return { html: `<span class="upp">${who}: a letter, arrives ${atTime(l.deliverAt)}</span>`, at: l.sentAt };
  }
  if (l.from === S.me.id && l.recalled && !flockCount(l).landed) return { html: `<span class="homing">${I.homing} You called your pigeons back</span>`, at: l.sentAt };
  if (l.from !== S.me.id && l.recalled) return { html: `<span class="homing">${I.homing} ${who} called their pigeon back</span>`, at: l.lostAt };
  if (l.from === S.me.id && l.lost) return { html: `<span class="lostp">${I.skull} Your pigeons were lost on the way</span>`, at: l.sentAt };
  if (l.from === S.me.id && l.flying) { const c = flockCount(l); return { html: `<span class="upp">${riderIcon(l)}In the air · ${c.landed} of ${c.n} landed</span>`, at: l.sentAt }; }
  if (l.from !== S.me.id && l.lost) return { html: `<span class="lostp">${I.skull} ${who}’s pigeon was lost on its way</span>`, at: l.lostAt };
  if (l.from !== S.me.id && l.flying) return { html: `<span class="upp">${sealedIcon(l)}${who}: sealed · lands ${atTime(l.deliverAt)}</span>`, at: l.sentAt };
  const p = S.plain.get(l.id) || { t: "" };
  const body = p.bad ? "Couldn’t open this message" : p.v ? `${picWord(p, l)} (${fmtClip(p.v.d)})` : p.p ? picWord(p, l) + (p.t ? ": " + p.t : "") : p.t;
  return { html: `${who}: ${esc(body)}`, at: l.from === S.me.id ? l.sentAt : l.deliverAt };
}
const fmtListTime = (ts) => { if (!ts) return ""; if (sameDay(ts, now())) return fmtTime(ts); if (sameDay(ts, previousChatDay())) return "Yesterday"; const d = new Date(ts); return now() - ts < 6 * DAY ? DOW[d.getDay()] : `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`; };

/* ---------- flight streaks: days in a row with a pigeon between you ---------- */
const STREAK_MIN = 3;
const streakOf = (f) => (pigeonsOn() && f?.streak && f.streak.n >= STREAK_MIN ? f.streak : null);
// alive but nothing sent today, and under six hours to go
const streakRisk = (s) => s && !s.today && s.endsAt - now() < 6 * HOUR;
const streakLeft = (s) => fmtDur(Math.max(MIN, s.endsAt - now()));
const streakBadge = (f) => { const s = streakOf(f); return s ? `<span class="streak${streakRisk(s) ? " risk" : ""}" aria-label="${s.n}-day flight streak${streakRisk(s) ? `, ends in ${esc(streakLeft(s))}` : ""}">${I.flame}${s.n}</span>` : ""; };

// A new season: its look, for anyone, until it ends
function seasonCard() {
  const s = seasonNow(); if (!s || !S.me || !pigeonsOn()) return "";
  try { if (localStorage.getItem("inflight-season") === s.key) return ""; } catch (_) { return ""; }
  // one slim row: what it is, until when, Try It (the looks, with how to keep it), and an × to put it away
  return `<div class="seasoncard" data-key="season" role="note"><span class="semoji" aria-hidden="true">${s.emoji}</span><span class="stext"><b>${esc(s.words)} pigeons are here</b>
    <span>The ${esc(s.look)} look, until ${esc(fmtDate(s.to - 1).replace(/ \d{4}$/, ""))}</span></span>
    <button type="button" class="btn small" data-act="seasontry">Try It</button><button type="button" class="sx" data-act="seasonhide" aria-label="Not now">${I.x}</button></div>`;
}

/* ---------- Messages ---------- */
// The bird at the top of Messages and Friends: pigeons on or off, at a tap
const birdBtn = () => `<button class="nbtn birdt" data-act="pigeons" aria-pressed="${pigeonsOn()}" aria-label="Pigeons, ${pigeonsOn() ? "on" : "off"}">${I.bird}</button>`;
// this phone's own small memories (a tip put away): never needed, so nothing goes wrong without them
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) {} };
// On Messages, where the In the air strip goes: the one-time note that messages can be instant now (pigeons on, not seen
// yet), else a tip: pigeons are still here (off), or how to use them (just turned on, on this phone). Inline, never over anything
function noteCard() {
  if (!S.me) return "";
  // (Chats at the hub for the first time on this phone (spec §11.2): what came with the sign-in and what didn't, said
  // plainly, and the lock offered once, as it doesn't come across)
  // (not for a brand-new account, with nothing to have brought: no friends or groups once Chats has heard from the server,
  // decided then and kept)
  if (HUB && lsGet("inflight-hubnote") !== "done" && !S.friends.length && !S.groups.length && S.synced) lsSet("inflight-hubnote", "done");
  if (HUB && lsGet("inflight-hubnote") !== "done" && (S.friends.length || S.groups.length)) return `<div class="notecard" data-key="hubnote" role="note"><div class="tt"><i aria-hidden="true">${I.lock}</i><b>Chats is part of InFlite now</b></div>
    <p>Your friends and every message are here. Drafts, anything still waiting to send and Chat’s lock stay with Chat on its own.${passkeysSupported() ? ` Lock Chats with ${isIOS() ? "Face ID" : "a passkey"}?` : ""}</p>
    <div class="tfoot">${passkeysSupported() ? `<button type="button" class="btn small" data-act="hubnotelock">Lock Chats</button>` : ""}<button type="button" class="btn small plain" data-act="hubnoteok">${passkeysSupported() ? "Not Now" : "Got It"}</button></div></div>`;
  const tip = (key, title, text, btns) => `<div class="pgtip" data-key="${key}" role="note"><div class="tt"><i aria-hidden="true">${I.bird}</i><b>${title}</b></div><p>${text}</p><div class="tfoot">${btns}</div></div>`;
  if (S.me.noted === false && pigeonsOn()) return `<div class="notecard" data-key="note" role="note"><div class="tt"><i aria-hidden="true">${I.bolt}</i><b>Messages can be instant now</b></div>
    <p>Messages can arrive as soon as you send them, with typing and read ticks. Your chats go by pigeon until you change them, and you can send any one message either way.</p>
    <div class="tfoot"><button type="button" class="btn small" data-act="noteinstant">Make Chats Instant</button><button type="button" class="btn small plain" data-act="notekeep">Keep Them by Pigeon</button></div></div>`;
  if (!pigeonsOn()) return lsGet("inflight-pgtip") === "off" ? "" : tip("pgtip:off", "Pigeons are still here", "Turn them on to send letters that take real time to fly, and watch them on the map.",
    `<button type="button" class="btn small" data-act="pgtipon">Turn On Pigeons</button><button type="button" class="btn small plain" data-act="pgtipoff">Not Now</button>`);
  if (lsGet("inflight-pgtipon") === "1") return tip("pgtip:on", "Pigeons are on", "In a chat, the Now button sends the next message by pigeon. To make a whole chat go by pigeon, tap the button beside its name.",
    `<button type="button" class="btn small" data-act="pgtipok">Got It</button>`);
  return "";
}
// The ticks on your message (instant ones only): sent (the server has it), delivered (their Chat has it), read (blue).
// A group's: delivered once everyone's has, read once everyone has read it
function tickState(m) {
  if (m.flock) { const fl = m.flock.filter((x) => !x.lost && !x.recalled); return fl.length && fl.every((x) => x.readAt) ? "read" : fl.length && fl.every((x) => x.delivered || x.readAt) ? "delivered" : "sent"; }
  return m.readAt ? "read" : m.delivered ? "delivered" : "sent";
}
const TICK_SAY = { sent: "Sent", delivered: "Delivered", read: "Read" };
const tickHtml = (st) => `<span class="tk${st === "read" ? " read" : ""}" data-st="${st}" role="img" aria-label="${TICK_SAY[st]}">${st === "sent" ? I.tick1 : I.ticks}</span>`;
// who's typing in a chat (one to one: the friend; a group: its members), while it's fresh
const typingOf = (key) => { const x = S.live.typingIn.get(key); return x && x.until > Date.now() ? x.ids.filter((id) => id !== S.me?.id) : []; };
// (at the hub, Friends from a button of Chats' own, as the hub's tab bar has no Friends: with how many are asking)
const peopleBtn = () => { const n = S.incoming.length; return `<button class="nbtn hubpeople" data-act="to" data-id="friends" aria-label="Friends${n ? `, ${n} asking` : ""}">${I.people}${n ? `<span class="pbadge" aria-hidden="true">${n}</span>` : ""}</button>`; };
// (the hub: whether your notifications are held now, and why, at the top of the list: a ride, or quiet hours)
function heldRow() {
  const h = HUB && S.hold; if (!h || !Number.isFinite(h.until) || h.until <= now()) return "";
  const words = h.why === "ride" ? "Riding · messages held" : `Quiet hours until ${fmtTime(h.until)} · Warnings still get through`;
  return `<div class="heldrow" role="status" data-key="held">${h.why === "ride" ? I.bird : I.moon}<span>${esc(words)}</span></div>`;
}
const chatFilters = [["all","All"],["unread","Unread"],["friend","Direct"],["group","Groups"]];
const includeChat = (group, unread) => S.chatFilter==="unread" ? unread : S.chatFilter==="group" ? group : S.chatFilter==="friend" ? !group : true;
const NEWS_ICON = { country: () => I.globe, postmark: (x) => `<svg viewBox="0 0 24 24" class="ico">${x.mark ? pmIco(x.mark) : PM_ICON.monument}</svg>`, rank: () => I.bird, named: () => I.bird, streak: () => I.flame,
  item: (x) => `<span class="nemo">${x.emoji || ""}</span>`, season: (x) => `<span class="nemo">${SEASONS.find((s) => s[0] === x.skin)?.[2] || ""}</span>` };
const NEWS_TINT = { country: "blue", postmark: "red", rank: "orange", named: "orange", streak: "orange", item: "yellow", season: "pink" };
// news comes to the day (its noon, so it's the right day wherever you are)
const newsDay = (at) => { const d = at + DAY / 2; return sameDay(d, now()) ? "Today" : sameDay(d, previousChatDay()) ? "Yesterday" : now() - d < 6 * DAY ? DOW_LONG[new Date(d).getDay()] : fmtDate(d); };
const DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/* ---------- Friends ---------- */
// Under a friend's name: "06:20 in Tokyo · 5,842 mi" (the time only where it isn't yours; it keeps time)
function friendWhere(f) {
  const place = esc((f.place || "").replace(/, (the Moon|Mars)$/, "")), far = milesAway(f);
  let at = "";
  if (!f.moon && f.tz && f.tz !== MY_TZ) try { at = `<span data-clock="${esc(f.tz)}">${esc(clockIn(now(), f.tz))}</span>${place ? " in " : " there"}`; } catch (_) {}
  return [at + place, far].filter(Boolean).join(" · ") || `@${esc(f.handle)}`;
}
// Under a friend's name with pigeons off: "online", "last seen 12:20", or nothing (when they hide it)
const seenLine = (f) => (isOnline(f) ? "online" : f?.seenAt ? `last seen ${fmtSeen(f.seenAt).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}` : "");
const toggleCell = ({ act, id, icon, tile, label, sub, on, disabled }) => `<button type="button" class="cell has-icon" role="switch" aria-checked="${!!on}" data-act="${act}"${id ? ` data-id="${esc(id)}"` : ""}${disabled ? " disabled" : ""}>
    <span class="tile ${tile}">${icon}</span><span class="ctext"><span>${label}</span>${sub ? `<span class="csub">${sub}</span>` : ""}</span><span class="switch${on ? " on" : ""}" aria-hidden="true"></span></button>`;
// Account shows one row; the settings live in their own sheet, like iOS Settings.
function notifyCell(u) {
  const ps = pushState();
  const on = [ps === "on" && "Push", u.notifyEmail && "Email"].filter(Boolean);
  const val = on.length ? on.join(", ") : ps === "homescreen" ? "Set Up" : "Off";
  return cell({ act: "notifysheet", icon: I.bell, tile: "red", label: "Notifications", val: esc(val), chev: true });
}
function cityOptions() {
  const cur = S.me?.place;
  return `<option value="">Choose a city</option>` +
    [...PLACES].sort((a, b) => a[0].localeCompare(b[0])).map(([n]) => `<option value="${esc(n)}"${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
}

/* ---------- Chat ---------- */
// How far away a friend is, once it's a mile or more ("" when you don't know, or they're near)
const milesAway = (f) => {
  if (moonChat(f)) {
    const a = endFor(S.me), b = endFor(f); if (!a || !b) return "";
    return fmtMiles(a.b === b.b ? surfaceKm(a.b, a, b) : a.b === "mars" || b.b === "mars" ? marsKm(now()) : moonKm(now()));
  }
  const km = S.me?.lat != null && f?.lat != null ? haversineKm(S.me.lat, S.me.lon, f.lat, f.lon) : 0; return km >= 1.61 ? fmtMiles(km) : "";
};
// Under a friend's name: the time where they are (when it isn't yours), where, and how far
function chatSub(f) {
  if (typingOf(f.id).length) return `<small class="sub ty">typing…</small>`;
  if (!pigeonsOn()) { const s = seenLine(f); return s ? `<small class="sub"><span class="one">${esc(s)}</span></small>` : ""; }
  const bits = [];
  let icon = "";
  // off the Earth: day or night where they are (a lunar day lasts a month; a Martian sol 24h 39m)
  if (f.moon) {
    const site = esc((f.place || "").replace(/, (the Moon|Mars)$/, ""));
    if (f.moon.b === "mars") { const c = marsClock(f.moon.lon, now()); icon = c.day ? I.sun : I.moon; bits.push(`${c.hm} at ${site} · ${c.day ? "sunset" : "sunrise"} in ${fmtDur(c.next - now())}`); }
    else { const d = lunarDay(f.moon.lat, f.moon.lon, now()); icon = d.day ? I.sun : I.moon; bits.push(`${d.day ? "Day" : "Night"} at ${site} · ${d.day ? "sunset" : "sunrise"} in ${fmtDur(d.next - now())}`); }
  } else if (f.tz && f.tz !== MY_TZ) {
    try {
      const h = +dtf({ timeZone: f.tz, hour: "2-digit", hourCycle: "h23" }).format(now());
      icon = h >= 19 || h < 6 ? I.moon : I.sun;
      bits.push(`<span data-clock="${esc(f.tz)}">${esc(clockIn(now(), f.tz))}</span>${f.place ? ` in ${esc(f.place)}` : " there"}`);
    } catch (_) {}
  }
  if (!bits.length && f.place) bits.push(esc(f.place));
  if (milesAway(f)) bits.push(milesAway(f));
  const s = streakOf(f), st = s ? `<span class="streak${streakRisk(s) ? " risk" : ""}">${I.flame}${s.n}${streakRisk(s) ? ` · ends in ${esc(streakLeft(s))}` : ""}</span>` : "";
  return bits.length || st ? `<small class="sub">${st}${bits.length ? `${icon}<span class="one">${bits.join(" · ")}</span>` : ""}</small>` : "";
}
const gchatSub = (g) => { if (typingOf(g.id).length) return `<small class="sub ty">typing…</small>`; const n = others(g).map((p) => esc(first(p.name))); return n.length ? `<small class="sub"><span class="one">${n.join(", ")}</span></small>` : ""; };
// The pill in a chat's header (pigeons on): how what you send in it goes, Instant or By Pigeon; tap to change it
const wayPill = (c, g) => { const w = wayOf(c); return `<button type="button" class="nbtn mpill${w === "pigeon" ? " pigeon" : ""}" data-act="waysheet" data-id="${esc(c.id)}" data-way="${w}" aria-label="${g ? "How your messages to the group go" : `How messages to ${esc(first(c.name))} go`}">${w === "pigeon" ? `${I.bird}<span>By Pigeon</span>` : `${I.bolt}<span>Instant</span>`}</button>`; };
// Typing dots at the foot of a chat (before what's still to go), and in a group who it is
function typingHtml(key, g) {
  const ids = typingOf(key); if (!ids.length) return "";
  const nm = (id) => first((g ? member(g, id) : friend(id))?.name || "Someone");
  const say = ids.length === 1 ? `${nm(ids[0])} is typing` : ids.length === 2 ? `${nm(ids[0])} and ${nm(ids[1])} are typing` : `${ids.length} people are typing`;
  return `<div class="typing" data-key="typing" role="status" aria-label="${esc(say)}"><i></i><i></i><i></i></div>${g ? `<div class="typing-who" data-key="typingwho" aria-hidden="true">${esc(say)}</div>` : ""}`;
}
// The time under each run of messages from one side, with your ticks (messages only: letters keep "Landed" and "Read")
const runMeta = (m) => { const mine = m.from === S.me.id, st = mine ? tickState(m) : ""; return `<div class="mt rm${mine ? " me" : ""}" data-key="rm:${esc(m.id)}" data-sig="${st}">${fmtTime(m.sentAt)}${mine ? tickHtml(st) : ""}</div>`; };
// does a run end after msgs[i] (the next is someone else's, not a message, or comes after a gap with its own time)?
const runEnds = (msgs, i) => {
  const m = msgs[i], n = msgs[i + 1]; if (!n) return true;
  const at = (x) => (x.from === S.me.id || x.flying || x.lost ? x.sentAt : x.deliverAt);
  return n.from !== m.from || !n.instant || n.waiting || !sameDay(at(n), at(m)) || at(n) - at(m) > TIME_GAP;
};
// A friend's way changing, as a line in the chat (lines, from GET messages)
function wayLines(f) {
  const nm = esc(first(f.name)), on = pigeonsOn();
  return (S.lines.get(f.id) || []).map((x) => {
    const me = x.by === S.me.id, inst = x.way === "instant";
    const text = me ? (inst ? `Your messages to ${nm} are instant now.` : `Your messages to ${nm} now go by pigeon, unless you choose Now.`)
      : inst ? `${nm}’s messages to you are instant now.` : on ? `${nm}’s messages to you now go by pigeon.` : `${nm}’s messages to you now come as letters, sealed until they arrive.`;
    return { at: x.at, html: `<div class="sysline way" data-key="wl:${esc(x.by)}:${x.at}" role="note">${inst ? I.bolt : I.bird}<span>${text}<span class="t"> · ${fmtTime(x.at)}</span></span></div>` };
  });
}
/* ---------- pigeons on their way to you, kept small ---------- */
const flyTrack = (m) => `<span class="ctrack" aria-hidden="true" data-from="${esc(m.sentAt)}" data-to="${esc(m.deliverAt)}"><i></i><b class="cb"><svg viewBox="0 0 24 24" class="cbird"><path d="${BIRD}" transform="matrix(-1 0 0 1 24 0)"/></svg></b></span>`;
const inbound = (m) => m.from !== S.me.id && m.flying && !m.lost && !m.stopover;

/* ---------- who has it: your message to a group, member by member ---------- */
const whoState = (x) => (x.recalled ? "back" : x.lost ? "lost" : x.flying ? "fly" : x.readAt ? "read" : "landed");
const whoCls = (x) => "w-" + whoState(x);              // (prefixed: .fly is the incoming pigeon's card)
const whoOrder = (m) => [...(m.flock || [])].sort((a, b) => a.deliverAt - b.deliverAt);
function whoDots(m) {
  const fl = whoOrder(m), more = fl.length > 12 ? fl.length - 11 : 0;
  return `<span class="whodots" aria-hidden="true">${(more ? fl.slice(0, 11) : fl).map((x) => `<i class="${whoCls(x)}" data-key="wd:${esc(m.id)}:${esc(x.to)}" data-sig="${whoState(x)}" data-in="pop"></i>`).join("")}${more ? `<b>+${more}</b>` : ""}</span>`;
}
function whoHasLabel(m) {
  const fl = m.flock || [], n = (s) => fl.filter((x) => whoState(x) === s).length;
  return `Who has it: ${n("read")} read, ${n("landed")} landed, ${n("fly")} still flying${n("lost") ? `, ${n("lost")} lost` : ""}${n("back") ? `, ${n("back")} called back` : ""}. Show who.`;
}

/* ---------- a message ----------
   Its time sits inside it, with two ticks once they've read yours. Yours in
   the air is an outline with its pigeon on a hairline of the way; theirs is
   sealed until it lands. Tap yours in the air for the flight; anything that
   has landed to react, reply or see the flight. */
// (six days or more ahead, a pigeon booked for then, with its date: "Thu 5 Nov 18:00", as a weekday alone reads as this week's)
const atTime = (ts) => { const d = new Date(ts); return sameDay(ts, now()) ? fmtTime(ts) : sameDay(ts, now() + DAY) ? `tomorrow ${fmtTime(ts)}` : ts - now() < 6 * DAY ? `${DOW[d.getDay()]} ${fmtTime(ts)}` : `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]} ${fmtTime(ts)}`; };
// …said after a verb: "at 14:40" today, else "tomorrow 09:10", "Fri 09:10" (never "at tomorrow")
const atWhen = (ts) => { const w = atTime(ts); return /^\d/.test(w) ? `at ${w}` : w; };
// the same, where room is short (the message box, a card): "18:40", "Thu 02:20"
const atShort = (ts) => (sameDay(ts, now()) ? fmtTime(ts) : ts - now() < 6 * DAY ? `${DOW[new Date(ts).getDay()]} ${fmtTime(ts)}` : `${new Date(ts).getDate()} ${MON[new Date(ts).getMonth()]} ${fmtTime(ts)}`);
// a duration, roughly: "45m", "2h", "1d 10h"
const durShort = (ms) => (ms < HOUR ? fmtDur(ms) : ms < DAY ? `${Math.round(ms / HOUR)}h` : fmtDur(ms));
const airTrack = (m) => `<span class="trk" aria-hidden="true" data-from="${esc(m.sentAt)}" data-to="${esc(m.deliverAt)}"><i></i><b class="cb">${I.bird}</b></span>`;
function footHtml(m, mine, g) {
  if (mine && m.lost && !g) return `<span class="ft lostft">${I.skull}${m.bird ? `${esc(m.bird.name)} was lost` : "Lost on the way"} · Pigeon Death</span>`;
  if (mine && m.flying && !g) return `<span class="ft">${m.waiting ? I.clock : ""}lands ${atTime(m.deliverAt)}</span>`;
  // landed: no time on the bubble, as in Messages (the time sits in the header above it, and in its menu)
  return "";
}
// one to three emoji on their own: big, with no bubble
const JUMBO_RE = /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*\s*){1,3}$/u;
// a header over each stretch of the chat, as in Messages: "Today 17:24", "Yesterday 10:19", "Mon 13 Oct 09:02"
const TIME_GAP = HOUR;
// under your latest landed message (one to one): landed, or read, and when
const recallOnly = (m, g) => m.recalled && (!g || m.from !== S.me.id || !flockCount(m).landed);
const letterTimeHtml = (m) => `<time class="letter-time${m.from === S.me.id ? " me" : ""}" datetime="${new Date(m.from === S.me.id || m.flying || m.lost ? m.sentAt : m.deliverAt).toISOString()}">${fmtTime(m.from === S.me.id || m.flying || m.lost ? m.sentAt : m.deliverAt)}</time>`;
function statusLine(m) {
  return `<div class="meta me rstat" data-key="st" data-sig="${m.readAt ? "read" : "landed"}">${m.readAt ? `Read ${fmtShort(m.readAt)}` : `Landed ${fmtShort(m.deliverAt)}`}</div>`;
}
// A friend's pigeon to someone else, stopping with you on the way: read it, and add a line.
function stopCard(f, m) {
  const to = friend(m.finalTo), toName = esc(first(to?.name || "a friend")), p = S.plain.get(m.id), fresh = S.fresh.has(m.id) ? " fresh" : "";
  const kk = (sig) => ` data-key="m:${esc(m.id)}" data-sig="${sig}"`;
  if (m.recalled) return `<div class="lostnote homing${fresh}"${kk("back")}>${I.homing}<span>${esc(first(f.name))} called back their pigeon to ${toName}.</span></div>`;
  if (m.lost) return `<div class="lostnote${fresh}"${kk("lost")}>${I.skull}<span>${esc(first(f.name))}’s pigeon to ${toName} was lost on the way.</span></div>`;
  const t = now(), state = t < m.viaAt ? `Stopping with you on its way to ${toName} · here in <span data-eta="${esc(m.viaAt)}"></span>`
    : t < m.viaOff ? `Resting with you on its way to ${toName} · flies on in <span data-eta="${esc(m.viaOff)}"></span>` : `Stopped with you, then flew on to ${toName}`;
  const text = p && !p.bad ? `<p class="stext">${linked(p.t)}${p.ph ? `<span class="hid">${I.photo} A photo only ${toName} can see</span>` : ""}</p>` : p?.bad ? `<p class="stext bad-scroll">This message couldn’t be opened on this phone.</p>` : "";
  const line = S.notes.get(m.id);
  const add = line != null ? `<p class="smine"><b>You added</b>${esc(line)}</p>` : m.resting && to ? `<button type="button" class="btn small" data-act="vianote" data-id="${esc(m.id)}">${I.compose}Add a Line for ${toName}</button>` : "";
  return `<div class="stopcard${fresh}" data-mid="${esc(m.id)}"${kk(`${t < m.viaAt ? "a" : t < m.viaOff ? "r" : "d"}${line != null ? "+" : ""}`)}><span class="st1">${pgm(m)}<span>${state}</span></span>${text}${add}</div>`;
}
const shareable = (m) => !!((m?.route || m?.moon) && !m.flock && !m.lost && !m.recalled && m.km != null && m.deliverAt <= now());
const shareNamePref = () => { try { return localStorage.getItem("inflight-share-name") !== "0"; } catch (_) { return true; } };
/* ---------- the passport ----------
   Every country and sea your pigeons have flown over (functions/_passport.js),
   newest first: a stamp each, in postal ink, with the day it was first
   stamped. Tap one for how often since. */
/* ---------- landmark postmarks: somewhere famous a pigeon flew past ---------- */
const PM_ICON = {
  tower: `<path d="M6.5 21c2.2-3 3.6-8.5 4.4-14h2.2c.8 5.5 2.2 11 4.4 14M8.6 16h6.8M10.2 11.5h3.6M10.4 21a1.6 1.6 0 0 1 3.2 0M12 7V3"/>`,
  bridge: `<path d="M2 16h20M5 16V7M19 16V7M5 7c3 5 11 5 14 0M2 20h20"/>`,
  monument: `<path d="M6 21V9l6-5 6 5v12M10 21v-6h4v6M4 21h16"/>`,
  castle: `<path d="M4 21V9h3V6h2v3h2V6h2v3h2V6h2v3h3v12ZM10 21v-4a2 2 0 0 1 4 0v4"/>`,
  cliff: `<path d="M3 20c2-1 3-6 5-8s4-1 5-4 3-4 5-4v16ZM2 20h20"/>`,
  mountain: `<path d="m2 20 7-13 4 6 2-3 7 10ZM7.5 10.5l1.5 1 1.5-1"/>`,
  dome: `<path d="M5 21v-8a7 7 0 0 1 14 0v8M3 21h18M12 3v3M9 21v-4h6v4"/>`,
  pyramid: `<path d="M2 20 12 4l10 16ZM12 4l-3 16"/>`,
  falls: `<path d="M4 4h16M7 4v7c0 3 2 5 2 9M12 4v16M17 4v7c0 3-2 5-2 9M3 20h18"/>`,
  canyon: `<path d="M2 9h5l2 4h6l2-4h5M2 9v11h20V9M9 13l1 7M15 13l-1 7"/>`,
  wall: `<path d="m2 15 4-2 4 1 4-3 4 1 4-2v5l-4 2-4-1-4 3-4-1-4 2ZM6 13v-2M14 11V9"/>`,
  dunes: `<path d="M2 18c3-4 6-4 9 0s6 4 11-1M2 13c3-3 5-3 7-1M14 12c2-2 5-2 8 0"/>`,
  // off the Earth (pigeon/space.js): a crater, a flag on the Moon, a rover, a lander, a volcano
  crater: `<circle cx="12" cy="13" r="7.5"/><path d="M5.5 10.5c2.5 2 10.5 2 13 0M8 18.5c1.5-1.2 6.5-1.2 8 0"/><circle cx="12" cy="4" r="1"/>`,
  flag: `<path d="M8 21V4M8 4h9l-2 3 2 3H8M3 21h18M15 21c0-2 2-3 3-3"/>`,
  rover: `<path d="M4 15h16v-4H4ZM7 11V8h6v3M15 8h3M16.5 8V5.5"/><circle cx="7" cy="18" r="2"/><circle cx="12" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>`,
  lander: `<path d="M8 13h8l2-4H6ZM12 9V5M10 5h4M8 13l-3 6M16 13l3 6M3 19h4M17 19h4"/>`,
  volcano: `<path d="m2 20 6-11h8l6 11ZM8 9l2 1.5 2-1 2 1.5 2-2M12 6V3"/>`,
};
// and each landmark its own drawing (by its id), so Big Ben isn't the Eiffel Tower; the kind's is the fallback
const pmC = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const WATER = "M2 20.5c2 1 4 1 6 0s4-1 6 0 4 1 6 0";
const VOLCANO = `<path d="M2 20 8 10h8l6 10ZM8 10l2 1.5 2-1 2 1.5 2-2M11 7c-.6-1 .6-2 0-3.2M13.6 7.4c.6-1-.4-2 .4-3.2"/>`;
const PM_MARK = {
  // towers and buildings
  bigben: `<path d="M9 21V9h6v12M8 9h8M9.5 9 12 3.5 14.5 9M12 3.5V2M7 21h10M12 13.6v1.2l.9.6"/>${pmC(12, 14.4, 2)}`,
  eiffel: PM_ICON.tower,
  pisa: `<path d="M8.4 21 10.8 4h4L13.6 21ZM9.2 16.5h4.9M9.8 12h4.6M10.4 7.6h4.4M6 21h10"/>`,
  burjkhalifa: `<path d="M12 2v3M10.9 5h2.2l.7 6h-3.6ZM10.2 11h3.6l.9 10H9.3ZM6.5 21h11M10 16h4"/>`,
  empirestate: `<path d="M12 2v3M11 5h2v3h-2ZM10 8h4v4h-4ZM9 12h6v9H9ZM7 21h10M12 12v9"/>`,
  cntower: `<path d="M12 2v6M11 8h2l.6 13h-3.2ZM8.5 10.5h7l-1.2 2.2H9.7ZM7 21h10"/>`,
  spaceneedle: `<path d="M12 2v3M6 7h12l-2.4 2.2H8.4ZM10.2 9.2 8.2 21M13.8 9.2l2 11.8M9.2 15.5h5.6M6 21h12"/>`,
  petronas: `<path d="M7 21V8l1.5-4L10 8v13M14 21V8l1.5-4L17 8v13M10 12.5h4M5 21h14M8.5 4V2.5M15.5 4V2.5"/>`,
  marinabay: `<path d="M2.5 6.2c3-1.6 16-1.6 19 0l-1 1.4h-17ZM6 7.6V21M12 7.6V21M18 7.6V21M3 21h18"/>`,
  norwichcath: `<path d="M12 2.5 13.8 9h-3.6ZM10.2 9h3.6v12h-3.6ZM4 21v-6.5L10.2 12M20 21v-6.5L13.8 12M3 21h18"/>`,
  yorkminster: `<path d="M5 21V7h4v14M15 21V7h4v14M9 21v-8.5l3-2 3 2V21M5 7l.6-2.5h2.8L9 7M15 7l.6-2.5h2.8L19 7M3 21h18M12 21v-4"/>`,
  sagrada: `<path d="M5 21V10l1.5-5L8 10v11M10.5 21V8L12 2.5 13.5 8v13M16 21V10l1.5-5L19 10v11M3 21h18"/>`,
  belem: `<path d="M8 21V9h8v12M7 9h10M8 9V6.8h2V9M11 9V6.8h2V9M14 9V6.8h2V9M10.6 21v-3.2a1.4 1.4 0 0 1 2.8 0V21M10.5 13h3M4 21h16"/>`,
  marrakech: `<path d="M9 21V7h6v14M10.5 7V4.5h3V7M12 4.5V2.2M9 11h6M11 14.2h2M7 21h10"/>`,
  // monuments
  stonehenge: `<path d="M2 20h20M4.5 20v-7.5M8.5 20v-7.5M3.6 12.5h5.8M15.5 20v-7.5M19.5 20v-7.5M14.6 12.5h5.8M12 20v-4.5"/>`,
  angelnorth: `<path d="M12 7v14M2.5 9.2 12 11l9.5-1.8M2.5 9.2v1.6L12 12.6l9.5-1.8V9.2M9.5 21h5"/>${pmC(12, 5, 1.6)}`,
  colosseum: `<path d="M3 9c0-2.2 4-4 9-4s9 1.8 9 4v9.5c0 1.4-4 2.5-9 2.5s-9-1.1-9-2.5ZM3 9c0 2 4 3.4 9 3.4S21 11 21 9M6.2 13.2v6M9.1 13.8v6.6M12 14v7M14.9 13.8v6.6M17.8 13.2v6"/>`,
  brandenburg: `<path d="M3 8.5h18M4 8.5V6.5h16v2M5 8.5V21M8.5 8.5V21M15.5 8.5V21M19 8.5V21M10.5 8.5V21M13.5 8.5V21M3 21h18M10 6.5l2-2.5 2 2.5"/>`,
  acropolis: `<path d="M3 9 12 4l9 5ZM4 9h16M5.5 9v10M9 9v10M12.5 9v10M16 9v10M19 9v10M3 19h18M2 21h20"/>`,
  atomium: `<path d="m7.2 7.2 3.4 3.4M16.8 7.2l-3.4 3.4M7.2 16.8l3.4-3.4M16.8 16.8l-3.4-3.4M12 21v-6.6"/>${pmC(12, 12, 2)}${pmC(6, 6, 1.7)}${pmC(18, 6, 1.7)}${pmC(6, 18, 1.7)}${pmC(18, 18, 1.7)}`,
  windmills: `<path d="m10 21 1-9h2l1 9M12 12 7 7M12 12l5-5M12 12l-5 5M12 12l5 5M8 21h8M7 7l1.6-.4M17 7l.4 1.6M7 17l-.4-1.6M17 17l-1.6.4"/>`,
  littlemermaid: `<path d="M3 20.5h18M5 20.5c0-2.4 2.4-4 6-4s5 1.6 5 4M11.5 16.5c1.6-2.4 1.6-5.2-.4-7M11.1 9.5c-1.5 1.5-1.8 3.4-1.2 5M12.6 12.4l2.6 1.2"/>${pmC(11.8, 7.3, 1.6)}`,
  petra: `<path d="M4 21V4h16v17M7.5 21v-6h9v6M8 15V9.5h8V15M10 9.5V6.5h4v3M12 6.5V5M3 21h18M10.5 21v-3h3v3"/>`,
  liberty: `<path d="M10 21h4l-.8-9h-2.4ZM12 12V9M12 9l3-4.6M14.4 4.4l.6-1.6 1 1M8 21h8"/>${pmC(12, 7.5, 1.6)}`,
  christ: `<path d="M12 6.5V21M3 8.5h18M10.6 8.5 10 21h4l-.6-12.5M8 21h8"/>${pmC(12, 4.4, 1.5)}`,
  operahouse: `<path d="M2 19h20M4 19c1-5.5 3-8.5 6.5-9.5-1 3-1 6.4 0 9.5M10.5 19c1-6.5 4-9.6 7.5-10.6-1 4.2-1 7.4 0 10.6M18 19c.8-3 2-4.8 3.6-5.6"/>`,
  angkor: `<path d="M3 21h18M5 21v-6h14v6M7 15l1-4h8l1 4M10 11l2-7 2 7M6 15l1-3.4M18 15l-1-3.4M11 21v-3h2v3"/>`,
  rushmore: `<path d="m2 20 4-8 3-2 3 1 3-2 3 2 4 9Z"/>${pmC(8, 14.2, 1)}${pmC(12, 13.4, 1)}${pmC(16, 14.2, 1)}`,
  machupicchu: `<path d="M2 20h20M3 20l2-3h14l2 3M6 17l2-3h8l2 3M13 14l3.2-9 3 5 .8 4"/>`,
  // domes
  hagiasophia: `<path d="M4 21V8.5M20 21V8.5M4 8.5l.5-3 .5 3M19 8.5l.5-3 .5 3M7 21v-6a5 5 0 0 1 10 0v6M12 10V7.8M3 21h18M10.5 21v-3h3v3"/>`,
  redsquare: `<path d="M5 21v-6.5M12 21V10.5M19 21v-6.5M5 14.5c-2-1-2-3 0-5 2 2 2 4 0 5ZM12 10.5c-2.5-1.5-2.5-4 0-6.2 2.5 2.2 2.5 4.7 0 6.2ZM19 14.5c-2-1-2-3 0-5 2 2 2 4 0 5ZM3 21h18M12 4.3V2.8"/>`,
  tajmahal: `<path d="M3 21V9M21 21V9M6 21v-7h12v7M7.8 14c-1-3 1-6 4.2-7.2 3.2 1.2 5.2 4.2 4.2 7.2M12 6.8V4.8M2 21h20M10.6 21v-3.4a1.4 1.4 0 0 1 2.8 0V21"/>`,
  // castles
  edinburgh: `<path d="M2 21c2-3.2 4-5 7-6h6c3 1 5 2.8 7 6M8 15V9.5h1.6V8h1.4v1.5h2V8h1.4v1.5H16V15M11 15v-2.4h2V15"/>`,
  montstmichel: `<path d="M2 20c3-2 5-3 10-3s7 1 10 3M6 17l2-5h8l2 5M10 12l2-9 2 9M9 14.5h6"/>`,
  alhambra: `<path d="M3 21V10h4v11M17 21V10h4v11M7 21v-7h10v7M3 10V8.2h1.3v1h1.4v-1H7V10M17 10V8.2h1.3v1h1.4v-1H21V10M10.6 21v-3a1.4 1.4 0 0 1 2.8 0v3"/>`,
  neuschwanstein: `<path d="M6 21V11M10 21V8.5M14 21V6.5M18 21V11.5M5 11l1-4 1 4ZM9 8.5l1-4.2 1 4.2ZM13 6.5l1-4.3 1 4.3ZM17 11.5l1-3.2 1 3.2ZM4 21h16"/>`,
  prague: `<path d="M2 21h20M3 21v-6h18v6M9 15V8.5l1.5-4.5L12 8.5V15M12.5 15V8.5L14 4l1.5 4.5V15M5.5 15v-2M18.5 15v-2"/>`,
  forbidden: `<path d="M3 21h18M5 21v-6h14v6M2.5 15l2.5-3h14l2.5 3ZM6 12l2-3h8l2 3ZM12 9V7M10.6 21v-3.4h2.8V21"/>`,
  // bridges and water
  towerbridge: `<path d="M2 15h20M6 21V5.5M18 21V5.5M5 5.5l1-2 1 2M17 5.5l1-2 1 2M6 9h12M2 15c2 1 3 3 4 6M22 15c-2 1-3 3-4 6M5 5.5h2M17 5.5h2"/>`,
  goldengate: PM_ICON.bridge,
  venice: `<path d="M3 15c3 2 15 2 18-1M5 15 3.6 12M19 14.3l2.2-3.8M9 11v4.2M7.2 11h3.6M${WATER.slice(1)}"/>`,
  // cliffs and coasts
  dover: `<path d="M3 13.5c2.5-.8 4-3.5 6.5-3.5s3.5 2 6 2 4-1.6 5.5-3M3 13.5V18h18V9M${WATER.slice(1)}"/>`,
  causeway: `<path d="M4 20v-6l2-1 2 1v6M8 20v-9l2-1 2 1v9M12 20v-7.5l2-1 2 1V20M16 20v-5l2-1 2 1v5M2 20h20"/>`,
  santorini: `<path d="M3 20h18M5 20v-5h4v5M10 20v-7h5v7M16 20v-4h3v4M10 13a2.5 2.5 0 0 1 5 0M12.5 10.5V9M12 20v-2.5h1V20"/>`,
  fjords: `<path d="M2 5c2 3 3 8 5.2 12h9.6C19 13 20 8 22 5M7.2 17c2.4 1 7.2 1 9.6 0M10 14.5h4"/>`,
  halong: `<path d="M3 17.5c0-4 1-8.5 3-8.5s2 4.5 2 8.5M9 17.5c0-5 1-10.5 3-10.5s3 5.5 3 10.5M15.5 17.5c0-3 1-6.2 2.8-6.2S21 14.5 21 17.5M${WATER.slice(1)}"/>`,
  milford: `<path d="m3 17.5 4-10 2 4 3-8.5 3 7.5 2-3 4 10M${WATER.slice(1)}"/>`,
  // mountains
  matterhorn: `<path d="M3 20 10 8.5l1.2-4.5 2.3 3.5L21 20ZM10 8.5l2 1.2 1.6-2"/>`,
  vesuvius: VOLCANO, etna: VOLCANO,
  fuji: `<path d="M2 20 9.2 8h5.6L22 20ZM9.2 8l1.4 2.2 1.4-1.6 1.4 1.6L14.8 8M6 20.5h12"/>`,
  tablemtn: `<path d="M2 20l3-9h14l3 9ZM5 11h14M8.5 14l-1 6M15.5 14l1 6"/>`,
  uluru: `<path d="M2 19c1-5 4-7 10-7s9 2 10 7ZM2 19h20M7 14.4l1 4M12 12v6.4M16.6 13l-1.2 5.4"/>`,
  everest: `<path d="m2 20 7-13 3 4 2-2 8 11ZM9 7V3l3 1-3 1M7.4 10l1.6 1.2 1.2-.8"/>`,
  kilimanjaro: `<path d="M2 20c3-5 6-9 8-10h4c2 1 5 5 8 10ZM10 10l1.2 2 1.8-1.4 1 1.4"/>`,
  snowdon: `<path d="m2 20 5-8 3 2 3-6 3 4 6 8ZM13 8l1.4 1.2M7 20l4-4 3 1 3 3"/>`,
  bennevis: `<path d="M2 20c2-6 6-10 10-10 4.4 0 8 4 10 10ZM9 11.6c1.8-.8 4.2-.8 6 0"/>`,
  montblanc: `<path d="m2 20 6-9 2 2 2-5 2 3 2-1 6 10ZM8 11l1.2 2.2L12 8M14 11l2-1"/>`,
  aconcagua: `<path d="m2 20 4-7 2 2 3-8 2 3 2-4 2 5 5 9ZM11 7l.8 2.2L13 10M15 6l.8 1.6"/>`,
  cliffsmoher: `<path d="M3 20V9c2 0 2.5 2 4.5 2S10 7 12 7s2.5 3 4.5 3S19 8.5 21 8.5V20M7.5 11v9M12 7v13M16.5 10v10"/>`,
  iceland: `<path d="M2 5.5h7.5V21M22 5.5h-7.5V21M11 5.5c-.6 4 .6 9 0 13M13 5.5c.6 4-.6 9 0 13M8 20.5c2 1.2 6 1.2 8 0"/>`,
  niagara: `<path d="M3 6.5c3 3 15 3 18 0M5.5 9c-.8 3.5.8 7 0 10M9 10.2c-.8 3.5.8 7 0 10M12 10.6c-.8 3.5.8 7 0 10M15 10.2c-.8 3.5.8 7 0 10M18.5 9c-.8 3.5.8 7 0 10"/>`,
  victoriafalls: `<path d="M2 6.5h20M4 7.5c-.8 3.5.8 7.5 0 11M8 7.5c-.8 3.5.8 7.5 0 11M12 7.5c-.8 3.5.8 7.5 0 11M16 7.5c-.8 3.5.8 7.5 0 11M20 7.5c-.8 3.5.8 7.5 0 11M2 20.5c2 1 4 1 6 0s4-1 6 0 4 1 6 0"/>`,
  iguazu: `<path d="M2 6h6M10 4.5h5M17 7h5M4 6c-.6 3 .6 8 0 12M6.5 6c-.6 3 .6 7 0 11M12.5 4.5c-.6 4 .6 9 0 14M19.5 7c-.6 3 .6 7 0 11M2 20.5c2 1 4 1 6 0s4-1 6 0 4 1 6 0"/>`,
  // the rest
  pyramids: `<path d="m1.5 20 6-10 6 10M9.5 20l6-12 7 12M1.5 20h21"/>`,
  chichen: `<path d="M3 20h18M4.5 20v-3h15v3M6.5 17v-3h11v3M8.5 14v-3h7v3M10.5 11V8h3v3M11 20v-6h2v6"/>`,
};
const pmIco = (pm) => PM_MARK[pm.id] || PM_ICON[pm.kind] || PM_ICON.monument;
const pmDay = (t) => { const d = new Date(t); return `${d.getDate()} ${MON[d.getMonth()].toUpperCase()} ${String(d.getFullYear()).slice(2)}`; };
const pmName = (n) => n.replace(/^the /, "");
// the round postmark itself: a double ring, the landmark, the day, and the cancellation waves
const pmSeal = (pm) => `<span class="pmseal pm-${esc(pm.kind)}" aria-hidden="true"><svg viewBox="0 0 24 24" class="ico">${pmIco(pm)}</svg></span>`;
// under a letter that flew past somewhere famous
function postmarkHtml(m, mine) {
  if (!m.postmarks?.length || m.flying || m.lost || !pigeonsOn()) return "";
  return `<div class="pmarks${mine ? " me" : ""}" data-key="pm:${esc(m.id)}">${m.postmarks.map((pm) => `<button type="button" class="pmark pm-${esc(pm.kind)}" data-act="pmarkinfo" data-id="${esc(m.id)}:${esc(pm.id)}"
      aria-label="Postmark: flew past ${esc(pm.name)}">${pmSeal(pm)}<span class="pmt"><b>${esc(pmName(pm.name))}</b><small>${pmDay(pm.at)}</small></span></button>`).join("")}</div>`;
}
/* ---------- the passport, as a passport ----------
   A book: a photo page (you, and how far your pigeons have flown), then visa
   pages that fill up with rubber stamps in the order your pigeons flew, a
   journey at a time: each country in its own ink with its outline inside
   (pigeon/shapes.js, loaded when the passport opens), each sea crossed, and
   "Arrived by sea" for a journey that came by ship. Swipe to turn the page. */
let SHAPES = null;
const shapesLoad = () => (SHAPES ? Promise.resolve(SHAPES) : import("./shapes.js").then((m) => (SHAPES = m.SHAPES)).catch(() => (SHAPES = {})));
const chatName = (id, g) => (id === S.me.id ? "You" : first((g ? member(g, id) : friend(id))?.name || "Someone"));
// A quote shows what was really said: the original, when it's on this phone
// (its sender and words, not what the reply claims), else the reply's copy.
function quoteHtml(q, g) {
  const o = (S.msgs.get(S.chat) || []).find((x) => x.id === q.id), op = o && S.plain.get(o.id);
  if (o && op && !op.bad) q = { id: q.id, from: o.from, t: String(op.t || "").replace(/\s+/g, " ").slice(0, 90), p: op.v ? "voice" : op.p ? (op.p.m === "image/gif" ? "gif" : "photo") : "" };
  else q = { id: String(q.id || ""), from: String(q.from || ""), t: String(q.t || "").slice(0, 90), p: ["gif", "voice", "photo"].includes(q.p) ? q.p : "" };
  return `<button type="button" class="quote" data-act="jumpto" data-id="${esc(q.id)}"><b>${esc(chatName(q.from, g))}</b><span>${q.p ? `${q.p === "gif" ? "GIF" : q.p === "voice" ? (o?.instant || !pigeonsOn() ? "Voice message" : "Voice pigeon") : "Photo"}${q.t ? ": " : ""}` : ""}${esc(q.t || "")}</span></button>`;
}
// A reaction's emoji, only on the message it was sealed for: its id goes inside it, so the server can't move it
// to another (one from before that has none: shown where the server says, until it goes after 30 days)
const reactOf = (r) => { const p = S.plain.get(r.id); return p?.r && (p.m === undefined || p.m === r.msg) ? p.r : null; };
// The reactions on a message: each once it has landed (yours straight away)
function reactsHtml(m, mine) {
  const list = (S.reacts.get(S.chat) || []).filter((r) => r.msg === m.id && (r.from === S.me.id || !r.flying) && reactOf(r));
  if (!list.length) return "";
  const by = new Map();
  for (const r of list) { const e = reactOf(r), x = by.get(e) || { n: 0, me: false, flying: false }; x.n++; if (r.from === S.me.id) { x.me = true; x.flying = r.flying; } by.set(e, x); }
  return `<div class="reacts${mine ? " me" : ""}" data-key="rx:${esc(m.id)}">${[...by].map(([e, x]) => `<span class="rpill${x.me ? " mine" : ""}${x.flying ? " flying" : ""}" data-key="rp:${esc(m.id)}:${esc(e)}" data-sig="${x.n}${x.flying ? "f" : ""}" data-in="pop" title="${x.flying ? "On its way" : ""}">${esc(e)}${x.n > 1 ? `<b>${x.n}</b>` : ""}</span>`).join("")}</div>`;
}
// Who joined, left or renamed the group: a quiet line in the chat. Adds by one
// person at one moment read as one line ("George added Mira and Theo").
/* ---------- mid-air moments ----------
   Near misses: two pigeons you can see that passed each other (or one
   overtook the other) in mid-air. Said from this chat's side; tap for the map. */
function momentText(m, n, chatId) {
  const me = S.me.id, nm = (id) => first(personById(id)?.name || "a friend"), o = n.other;
  const mineThis = m.from === me, mineOther = o.from === me, kind = (k) => (KIND[k]?.name || "Standard").toLowerCase();
  const over = n.place && n.place !== "land" ? ` over ${n.place}` : "";
  if (n.kind === "flock") {                                            // flying together
    const same = (mineOther ? o.to : o.from) === chatId, here = mineThis ? "your pigeon" : `${nm(chatId)}’s pigeon`;
    const there = same ? (mineOther ? "yours" : `${nm(chatId)}’s`) : mineOther ? `the one you sent ${nm(o.to)}` : `${nm(o.from)}’s`;
    const both = same && mineThis === mineOther ? `${mineThis ? "Your" : `${nm(chatId)}’s`} pigeons` : `${here[0].toUpperCase() + here.slice(1)} and ${there}`;
    return `${both} flew together${over}`;
  }
  if ((mineOther ? o.to : o.from) === chatId) {                        // both in this chat
    if (n.kind !== "overtake") return mineThis === mineOther ? `Your pigeons passed each other${over}` : `Your pigeon and ${nm(chatId)}’s passed each other${over}`;
    const [lead, back] = n.lead === "other" ? [[mineOther, o.pigeon], [mineThis, m.pigeon]] : [[mineThis, m.pigeon], [mineOther, o.pigeon]];
    if (lead[0] && back[0]) return `Your ${kind(lead[1])} pigeon overtook your ${kind(back[1])} one${over}`;
    if (!lead[0] && !back[0]) return `${nm(chatId)}’s ${kind(lead[1])} pigeon overtook their ${kind(back[1])} one${over}`;
    return `${lead[0] ? "Your" : nm(chatId) + "’s"} pigeon overtook ${back[0] ? "yours" : nm(chatId) + "’s"}${over}`;
  }
  const here = mineThis ? "your pigeon" : `${nm(chatId)}’s pigeon`, there = mineOther ? `your pigeon to ${nm(o.to)}` : `${nm(o.from)}’s pigeon`;
  const [a, b] = n.lead === "other" ? [there, here] : [here, there];
  return `${a[0].toUpperCase() + a.slice(1)} ${n.kind === "overtake" ? "overtook" : "passed"} ${b}${over}`;
}
// "New in your passport: Kazakhstan, Mongolia and 2 more" on the flight that collected them (tap for the passport)
function stampLines(msgs) {
  const and = (a) => (a.length > 3 ? `${a.slice(0, 2).join(", ")} and ${a.length - 2} more` : a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a.at(-1)}` : a[0]);
  return (msgs || []).filter((m) => m.from === S.me.id && m.stamps?.length && !m.flying).map((m) => ({ at: m.deliverAt + 1,
    html: `<button type="button" class="sysline stamps" data-key="ps:${esc(m.id)}" data-act="passport" data-id="${esc(m.id)}">${I.globe}<span>New in your passport: ${esc(and(m.stamps))}</span></button>` }));
}
// this chat's moments, each once (both pigeons may be here), in time order.
// Pigeons sent together meet the same one at the same minute: that reads as
// one line with a count.
const momLine = (x) => `<button type="button" class="sysline moment" data-key="s:${esc(x.key)}" data-sig="${x.n}" data-act="map" data-id="${esc(x.id)}">${x.kind === "flock" ? I.people : I.pass}<span>${esc(x.text)}<span class="t"> · ${fmtTime(x.at)}</span>${x.n > 1 ? `<span class="momx">×${x.n}</span>` : ""}</span></button>`;
function chatMoments(msgs, chatId) {
  const seen = new Set(), same = new Map(), out = [];
  for (const m of msgs || []) for (const n of m.near || []) {
    const key = [m.id, n.other.id].sort().join("|"); if (seen.has(key)) continue; seen.add(key);
    const text = momentText(m, n, chatId), dup = text, was = same.get(dup);
    if (was && Math.abs(was.at - n.at) < 10 * 60e3) { was.mom.n++; continue; }
    const x = { mom: { key, id: m.id, text, at: n.at, kind: n.kind, place: n.place && n.place !== "land" ? n.place : "", n: 1 }, at: n.at };
    same.set(dup, x); out.push(x);
  }
  for (const x of out) x.html = momLine(x.mom);
  out.push(...stampLines(msgs));
  for (const m of msgs || []) if (m.from === S.me.id && m.bird?.up && !m.flying && !m.lost)
    out.push({ at: m.deliverAt, html: `<button type="button" class="sysline rankup" data-key="rk:${esc(m.id)}" data-act="bird" data-id="${esc(m.bird.id)}">${I.bird}<span>${esc(m.bird.name)} became ${aRank(esc(m.bird.up))} on this flight</span></button>` });
  return out.sort((a, b) => a.at - b.at);
}
// Three or more mid-air moments in a row fold into one line ("5 near misses
// over India and Malaysia"); tap to see each. Stays open across re-renders.
const momOpen = new Set();
function momRun(items) {
  const out = []; let run = [];
  const flush = () => {
    const n = run.reduce((a, x) => a + x.mom.n, 0);
    if (run.length < 2 || n < 3) { out.push(...run.map((x) => x.html)); run = []; return; }
    const ms = run.map((x) => x.mom), key = ms[0].key, open = momOpen.has(key);
    const places = [...new Set(ms.map((x) => x.place).filter(Boolean))];
    const where = places.length > 3 ? ` over ${places.slice(0, 2).join(", ")} and ${places.length - 2} more` : places.length ? ` over ${places.length > 1 ? `${places.slice(0, -1).join(", ")} and ${places.at(-1)}` : places[0]}` : "";
    const what = ms.every((x) => x.kind === "flock") ? "flights together" : ms.some((x) => x.kind === "flock") ? "mid-air moments" : "near misses";
    const t0 = fmtTime(ms[0].at), t1 = fmtTime(ms.at(-1).at), when = t0 === t1 ? t0 : `${t0}–${t1}`;
    out.push(`<div class="momrun${open ? " open" : ""}" data-key="sr:${esc(key)}"><button type="button" class="sysline moment momsum" data-act="momrun" data-id="${esc(key)}" aria-expanded="${open}">${ms.every((x) => x.kind === "flock") ? I.people : I.pass}<span>${n} ${what}${esc(where)}<span class="t"> · ${when}</span></span>${chevSm}</button><div class="momlist"${open ? "" : " hidden"}>${run.map((x) => x.html).join("")}</div></div>`);
    run = [];
  };
  for (const x of items) { if (x.mom) { run.push(x); continue; } flush(); out.push(x.html); }
  flush();
  return out.join("");
}
// Flyovers in a chat with a friend: their pigeon over you (wave while it's
// fresh), yours over them (and whether they waved).
const WAVE_FOR = 12 * HOUR;
// Your pigeon in the air, in a line: who carries it, when it lands, and what's happened on the way
function flySub(m) {
  const k = kindOf(m), c = m.flock ? flockCount(m) : null, bits = [m.bird ? m.bird.name : "", m.mystery ? `Mystery: ${KIND[k].name.toLowerCase()}` : KIND[k].name];
  bits.push(c ? `${c.landed} of ${c.n} landed` : `lands ${atTime(m.deliverAt)}`);
  if (m.via) bits.push(`via ${first(friend(m.via)?.name || "a friend")}`);
  if ((m.legs || []).filter((l) => !l[3]).length > (m.via ? 2 : 0)) bits.push("changed course");
  if (m.cheers) bits.push(`cheered on ×${m.cheers}`);
  const w = wxSay(m, true) || (windWord(m.wind) && windWord(m.wind) !== "calm" ? windWord(m.wind) : "");
  if (w) bits.push(w);
  return bits.filter(Boolean).join(" · ");
}
// feathers buy accessories for your named pigeons: [id, name, emoji]
const WEAR = { satchel: ["Satchel", "👜"], daisy: ["Daisy", "🌼"], ribbon: ["Ribbon", "🎀"], scarf: ["Scarf", "🧣"], goggles: ["Goggles", "🥽"], shades: ["Sunglasses", "🕶️"], tophat: ["Top Hat", "🎩"], crown: ["Crown", "👑"] };
const wearOn = (w) => (w && WEAR[w] ? `<i class="wear" aria-hidden="true">${WEAR[w][1]}</i>` : "");
const aRank = (r) => `${/^[AEIOU]/.test(r) ? "an" : "a"} ${r}`;
// at the top of a chat whose messages disappear
const vanishLine = (v) => (v?.ms ? `<div class="sysline vanishline" data-key="vl" data-sig="${v.ms}" role="note">${I.clock}Messages disappear ${vanishSay(v.ms)} after they’re read ${orLand()}${v.by ? ` · set by ${v.by === S.me.id ? "you" : esc(first(personById(v.by)?.name || "a friend"))}` : ""}</div>` : "");
function geventLines(list) {
  const nm = (p) => (p.id === S.me.id ? "you" : first(personById(p.id)?.name || p.name || "Someone"));
  const cap = (x) => x[0].toUpperCase() + x.slice(1), and = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a.at(-1)}` : a[0]);
  let out = "";
  for (let i = 0; i < list.length; i++) {
    const e = list[i], by = cap(nm(e.by));
    let text;
    if (e.kind === "add" || e.kind === "create") {
      const made = e.kind === "create", whos = [];
      let j = made ? i + 1 : i;
      while (j < list.length && list[j].kind === "add" && list[j].by.id === e.by.id && Math.abs(list[j].at - e.at) < 60e3) whos.push(nm(list[j++].who || {}));
      i = Math.max(i, j - 1);
      text = made ? `${by} made the group${whos.length ? ` with ${and(whos)}` : ""}` : `${by} added ${and(whos)}`;
    } else if (e.kind === "leave") text = `${by} left`;
    else if (e.kind === "rename") text = `${by} named the group “${e.name}”`;
    else if (e.kind === "vanish") text = Number(e.name) ? `${by} set messages to disappear ${vanishSay(Number(e.name))} after they’re read ${orLand()}` : `${by} turned off disappearing messages`;
    // a member's way for what they send to the group (functions/_groups.js "way")
    else if (e.kind === "way") {
      const me = e.by?.id === S.me.id, inst = e.name === "instant";
      text = me ? (inst ? "Your messages to the group are instant now." : "Your messages to the group now go by pigeon.")
        : `${first(personById(e.by?.id)?.name || e.by?.name || "Someone")}’s messages to the group ${inst ? "are instant now." : "now go by pigeon."}`;
      out += `<div class="sysline way" data-key="ge:${e.at}:way:${esc(e.by?.id || "")}" role="note">${inst ? I.bolt : I.bird}<span>${esc(text)}<span class="t"> · ${fmtTime(e.at)}</span></span></div>`;
      continue;
    }
    else continue;
    out += `<div class="sysline" data-key="ge:${e.at}:${esc(e.kind)}" role="note">${esc(text)}<span class="t"> · ${fmtTime(e.at)}</span></div>`;
  }
  return out;
}
const ferr = `<p class="gfoot bad ferr" role="alert" hidden></p>`;
// A landing time chosen for this chat (one to one, not a /dumb pigeon), once it's still ahead
function schedFor(chat, dumb = dumbText()) {
  const sc = S.sched;
  if (!sc || sc.chat !== chat || group(chat) || dumb != null) return null;
  if (sc.at <= now()) { S.sched = null; return null; }
  return sc;
}
// A friend to stop over with on the way (one to one, still a friend, with a location)
function viaFor(chat, dumb = dumbText()) {
  const v = S.via;
  if (!v || v.chat !== chat || group(chat) || dumb != null) return null;
  if (friend(v.id)?.lat == null) { S.via = null; return null; }
  return v;
}
// Paid pigeons you have, fastest last: what a scheduled pigeon can be
const schedKind = () => (["swift", "turbo", "rocket"].includes(S.pick) && (S.me[S.pick] || 0) > 0 ? S.pick : ["swift", "turbo", "rocket"].find((k) => (S.me[k] || 0) > 0) || null);
/* ---------- plan around the weather ----------
   Before you send: the forecast along the way, now and over the next day. If
   the weather would make it land well late, the composer says so, and when
   the skies clear: a pigeon booked to leave then flies through that hour's
   forecast instead. A strong tailwind gets a word too. */
const planBusy = new Set();
const PAID = ["swift", "turbo", "rocket"];
function wxAdvice(f, kind) {
  const p = S.wxPlan.get(f.id)?.d; if (!p?.now || f.lat == null) return null;
  const km = chatKm(f), calm = (k) => flightMs(km, mySpeed(k)), late = (x, k) => calm(k) / x.f - calm(k), t = now();
  const d0 = late(p.now, kind);
  if (-d0 >= Math.max(10 * MIN, calm(kind) * 0.08)) return { early: Math.round(-d0 / MIN) * MIN, eta: Math.round(calm(kind) / p.now.f / MIN) * MIN };
  if (d0 < Math.max(20 * MIN, calm(kind) * 0.1)) return null;
  // waiting means booking it to land later, and that takes a swift pigeon or faster
  const sk = PAID.includes(kind) ? kind : schedKind(), k = sk || kind;
  const clear = (p.hours || []).find((h) => h.at >= t + HOUR && h.at <= t + 20 * HOUR && late(h, k) <= Math.max(5 * MIN, late(p.now, k) * 0.25));
  return { late: Math.round(d0 / MIN) * MIN, wx: p.now.wx, clear: clear && { off: clear.at, land: Math.ceil((clear.at + calm(k) / clear.f) / MIN) * MIN, kind: sk } };
}
function wxPlanHtml(a, kind) {
  if (a.early) return `<span class="wxline">${I.wind}<span>A tailwind today: about ${esc(fmtDur(a.early))} sooner than in calm air.</span></span>`;
  const w = a.wx && WX[a.wx.k], c = a.clear, by = (ts) => (sameDay(ts, now()) ? fmtTime(ts) : `${fmtTime(ts)} tomorrow`);
  let text = `${w ? `${w[0][0].toUpperCase()}${w[0].slice(1)} over ${wxWhere(a.wx.lon, a.wx.lat)}` : "Rough weather on the way"}: about ${fmtDur(a.late)} slower than in calm air.`;
  if (!c) text += " No clear skies in the next day.";
  else if (!c.kind) text += ` Clear by ${by(c.off)}, if you’d rather wait.`;
  else text += ` Clear by ${by(c.off)}: ${c.kind === kind ? "leave then and it lands" : `a ${KIND[c.kind].name.toLowerCase()} pigeon leaving then lands`} ${fmtLand(c.land)}.`;
  return `<span class="wxline">${I[w ? w[1] : "wind"]}<span>${esc(text)}</span></span>${c?.kind ? `<button type="button" class="btn small wxwait" data-act="wxwait" data-id="${esc(c.land)}" data-kind="${esc(c.kind)}">${c.kind === kind ? "Leave" : esc(KIND[c.kind].name)} at ${fmtTime(c.off)}</button>` : ""}`;
}
// What can fly from this chat now, and which one will
function composeState() {
  const g = S.chat ? group(S.chat) : null;
  // a group stands in for a friend here: its turn, and any member's changed key
  const f = g ? { id: g.id, turn: g.turn, keyChanged: others(g).some((p) => p.keyChanged) } : friend(S.chat);
  if (!f) return null;
  // (whose turn: the chat's, unless a sync since knows better; both say when, by the server's clock)
  const ct = S.turns.get(f.id), t = ct && ct.at >= (S.raw?.now || 0) ? ct : f.turn;
  // off the Earth: space pigeons only (lunar to the Moon, laser to Mars), any time, straight there
  if (!g && moonChat(f)) {
    const ks = kindsFor(f), can = Object.fromEntries(ks.map((k) => [k, (S.me[k] || 0) > 0]));
    return { g, f, t, dumb: null, sched: null, via: null, can, kind: can[S.pick] ? S.pick : ks.find((k) => can[k]) || null, moon: true, kinds: ks };
  }
  const dumb = dumbText();
  // told when to land: one to one only, and standard pigeons can't wait that long for a turn
  const sched = schedFor(S.chat, dumb), via = viaFor(S.chat, dumb);
  const can = { standard: !!t.free && !sched, swift: (S.me.swift || 0) > 0, turbo: (S.me.turbo || 0) > 0, rocket: (S.me.rocket || 0) > 0, mystery: (S.me.mystery || 0) > 0 && !sched,
    // by orbit: one to one, between two places on Earth, now and straight there
    orbital: !g && !sched && !via && f.lat != null && S.me.lat != null && (S.me.orbital || 0) > 0 };
  // your choice if it can fly now, else the slowest that can
  const kind = dumb != null ? (t.free ? "dumb" : null) : can[S.pick] ? S.pick : KINDS.map(([k]) => k).find((k) => can[k]) || null;
  return { g, f, t, dumb, sched, via, can, kind, moon: !!g && (!!S.me.moon || others(g).some((p) => p.onMoon)), orbit: !g && f.lat != null && S.me.lat != null };
}
// The message box's hint: "Lands 18:40", "Via Nia · lands Thu 06:08", a group's "Lands in 2h" or "2h–1d 10h away"
function landHint(c, k) {
  if (k === "mystery") return "Who knows when?";
  if (c.sched) return `Lands ${atShort(c.sched.at)}`;
  if (c.g) {
    const all = others(c.g).map((p) => memberMs(p, k)).sort((a, b) => a - b), ms = (x) => durShort(x), n = all.length;
    return n ? (ms(all[0]) === ms(all[n - 1]) ? `Lands in ${ms(all[0])}` : `${ms(all[0])}–${ms(all[n - 1])} away`) : "Message";
  }
  return `${c.via ? `Via ${first(friend(c.via.id).name)} · lands` : "Lands"} ${atShort(now() + plannedMs(c, k))}`;
}
const fmtClip = (ms) => { const s = Math.max(1, Math.round((ms || 0) / 1000)); return `${Math.floor(s / 60)}:${pad2(s % 60)}`; };
// a letter's parts, each checked on its own: a card that fails is words only, never "couldn't be opened"
// (a group's letter read as a group's: no time to talk, no answer to one, and never the weather where a friend is;
// unless told, as the chat on screen is)
const partsOf = (p, inGroup = !!(S.chat && group(S.chat))) => { if (!p || p.bad || typeof p !== "object") return null; try { return payloadParts(p, { group: !!inGroup }); } catch (_) { return null; } };

export { airTrack, atShort, atTime, atWhen, backBtn, birdBtn, brandMark, cell, chatFilters, chatMoments, chatName,
  chatSub, chevSm, cityOptions, composeState, DOW_LONG, durShort, ferr, flockCount, flySub, flyTrack, fmtClip,
  fmtListTime, footHtml, friendWhere, gchatSub, geventLines, gpreview, heldRow, inbound, includeChat, JUMBO_RE,
  landHint, letterTimeHtml, lsSet, momOpen, momRun, nbtn, newPigeons, newPill, NEWS_ICON, NEWS_TINT, newsDay, noteCard,
  notifyCell, onceP, PAID, partsOf, peopleBtn, pg, pgm, picWord, pinChat, planBusy, pmDay, pmName, pmSeal,
  postmarkHtml, preview, quoteHtml, reactOf, reactsHtml, recallOnly, rootLine, runEnds, runMeta, schedFor, schedKind,
  seasonCard, seenLine, SHAPES, shapesLoad, shareable, shareNamePref, stampLines, statusLine, stopCard, STREAK_MIN,
  streakBadge, streakLeft, streakOf, streakRisk, tickHtml, tickState, toggleCell, typingHtml, typingOf, vanishLine,
  viaFor, WAVE_FOR, wayLines, wayPill, WEAR, wearOn, whoCls, whoDots, whoHasLabel, whoOrder, whoState, wxAdvice,
  wxPlanHtml };
