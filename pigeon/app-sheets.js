// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// The tab bar, search, sheets as they glide, the flights in the air on the map, the skies, and Look Up.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { legOf, spaceNow } from "./space.js";
import { IFL } from "./shared/menu.js";
import { $, $tabbar, $view, DAY, ENGINE, esc, friend, group, HOUR, HUB, kindOf, MIN, NEW_HOME, now, pad2, root, S,
  whereOnEarth } from "./app-state.js";
import { cssVar, first, fmtDur, I, wxSay } from "./app-format.js";
import { member } from "./app-sync.js";
import { haptic, TABS } from "./app-ui.js";
import { atTime } from "./app-views.js";

// At the hub: the hub's tab bar (IFL.hub.tabs, Today · Chats · Apps · You) in place of Chat's own, at the foot, Chats
// chosen; shown or put away as Chat's own would be
let $hubtabs = null;
function hubTabs(on) {
  if (!HUB || ENGINE || !root()) return;
  if (!$hubtabs || !$hubtabs.isConnected) { $hubtabs = document.createElement("nav"); $hubtabs.className = "hubtabs"; root().append($hubtabs); IFL.hub.tabs($hubtabs, "chats"); }
  $hubtabs.hidden = !on;
}
// Built once and then updated, so the highlight can slide between tabs.
function renderTabs() {
  const unread = [...S.friends, ...S.groups].reduce((n, f) => n + (f.unread || 0), 0);
  if (HUB) { document.title = unread ? `(${unread}) Chats` : "Chats"; return; }
  const cur = S.view === "chat" ? "messages" : S.view;
  const badges = { messages: unread, friends: S.incoming.length, account: 0 };
  let tabs = $(".tabs", $tabbar);
  if (!tabs) {
    // (and beside it, InFlite's tab bar's one round button: Search)
    $tabbar.innerHTML = `<div class="tabs">${TABS.map(([id, label, icon]) => `<button class="tab" data-act="tab" data-id="${esc(id)}" aria-current="false">${I[icon]}<span>${label}</span></button>`).join("")}</div><button type="button" class="tabacc" data-act="tabsearch" aria-label="Search">${I.search}</button>`;
    tabs = $(".tabs", $tabbar);
  }
  for (const btn of tabs.querySelectorAll(".tab")) {
    const id = btn.dataset.id, n = badges[id] || 0;
    btn.setAttribute("aria-current", String(cur === id));
    if (String(n) !== (btn.dataset.badge || "0")) {          // a new badge bounces in, a changed one bumps, a cleared one shrinks away
      const b = btn.querySelector(".badge:not(.out)");
      if (n && b) { b.textContent = n; b.classList.remove("new"); void b.offsetWidth; b.classList.add("new"); }
      else if (n) btn.insertAdjacentHTML("afterbegin", `<span class="badge new">${n}</span>`);
      else if (b) { b.classList.add("out"); setTimeout(() => b.remove(), 220); }
      btn.dataset.badge = String(n);
    }
  }
  const i = TABS.findIndex(([id]) => id === cur), was = tabs.dataset.tab;
  if (String(i) !== was) {
    tabs.style.setProperty("--tab", String(Math.max(0, i)));
    if (was != null && was !== "-1" && i >= 0) { tabs.classList.remove("moving"); void tabs.offsetWidth; tabs.classList.add("moving"); }
    tabs.dataset.tab = String(i);
  }
  document.title = unread ? `(${unread}) Chat` : "Chat";
}
/* ---------- search inside chats ----------
   On the phone only: every message it can open (the chats you've opened,
   and the last ones kept from before), matched without minding case or
   accents. The server never sees what you look for. */
const fold = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/* ---------- Add Friend: look them up as you type ---------- */
const myLink = () => `${NEW_HOME ? NEW_HOME + "/" : location.origin + "/pigeon/"}#add=${S.me.handle}`;
// A sheet is still coming up (sliding in, its rows growing) for this long after it opens; the slide itself is the
// first SHEET_SLIDE_MS (styles.css: .sheet)
const SHEET_IN_MS = 1100, SHEET_SLIDE_MS = 500, SHEET_ON_MS = 420;
const gliding = new Map();            // switches mid-glide: key → { from, to, at }
const switchKey = (b) => `${b.dataset.act}:${b.dataset.id || ""}`;
// Redrawing replaces a switch, which would snap it to its end. Note where each
// one was before a redraw, then replay any glide from where it had got to.
const switchStates = (el) => new Map([...el.querySelectorAll("[role=switch]")].map((b) => [switchKey(b), b.getAttribute("aria-checked") === "true"]));
function keepGlides(el, before) {
  for (const b of el.querySelectorAll("[role=switch]")) {
    const k = switchKey(b), was = before.get(k), is = b.getAttribute("aria-checked") === "true", sw = $(".switch", b);
    if (!sw || was === undefined) continue;
    const g = gliding.get(k), t = performance.now();       // frame time: unaffected by clock changes
    if (was !== is) gliding.set(k, { from: was, to: is, at: t });
    const run = was !== is ? gliding.get(k) : g && g.to === is && t - g.at < 600 ? g : null;
    if (!run || matchMedia("(prefers-reduced-motion: reduce)").matches) continue;
    // a brand-new switch has nothing for CSS to transition from, so play the
    // glide outright, picking up from wherever it had got to
    const track = (on) => { sw.classList.toggle("on", on); return getComputedStyle(sw).backgroundColor; };
    const [off, onCol] = [track(false), track(true)]; sw.classList.toggle("on", run.to);
    const timing = { duration: 500, delay: run.at - t, easing: cssVar(document.documentElement, "--snappy") || "ease-out", fill: "backwards" };
    sw.animate([{ transform: `translateX(${run.from ? 21 : 0}px)` }, { transform: `translateX(${run.to ? 21 : 0}px)` }], { ...timing, pseudoElement: "::after" });
    sw.animate([{ backgroundColor: run.from ? onCol : off }, { backgroundColor: run.to ? onCol : off }], { ...timing, duration: 300 });
  }
}
function focusTitle() {
  const h = $view && $(".navbar .nb-title, h1, h2", $view); if (!h) return;
  if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
  try { h.focus({ preventScroll: true }); } catch (_) {}
}
/* ---------- a pigeon to, from or across the Moon ----------
   No map of the Earth: the Earth and the Moon (or the Moon's surface) with
   the pigeon on its way, where it is now, and the moments of its trip. */
// its two ends, and the times of the one pigeon shown: { mn, sentAt, deliverAt, lost }
// (one that followed someone to another world: the leg it's on now, and `then`, the one still to come)
function moonOf(m) {
  const one = (mn, deliverAt, x) => { const L = legOf(mn, m.sentAt, deliverAt, now()); return { mn: L.mn, sentAt: L.from, deliverAt: L.to, then: L.then, endAt: deliverAt, lost: x.lost, lostAt: x.lostAt, recalled: !!x.recalled, km: x.km }; };
  if (m.moon) return one(m.moon, m.deliverAt, m);
  const fl = (m.flock || []).filter((x) => x.moon);
  if (!fl.length || fl.length !== (m.flock || []).length) return null;               // (a group's, all of them to or from the Moon)
  const x = fl.find((y) => y.to === S.moonWho?.[m.id]) || fl.find((y) => y.flying) || fl[0];
  return { ...one(x.moon, x.deliverAt, x), to: x.to, many: fl.length > 1 };
}
const airKey = (r) => String(r.id);
// 4:29 under an hour (it ticks), then 1h 04m, then 2d 3h
function airTime(ms) {
  ms = Math.max(0, ms);
  if (ms >= DAY) return fmtDur(ms);
  if (ms >= HOUR) return `${Math.floor(ms / HOUR)}h ${pad2(Math.floor((ms % HOUR) / MIN))}m`;
  return `${Math.floor(ms / MIN)}:${pad2(Math.floor((ms % MIN) / 1000))}`;
}
// what a card says (names arrive with the sync; a rerouted pigeon lands at a new time)
const spaceSub = (mn, from, at) => ((L) => spaceNow(L.mn, L.from, L.to, now(), whereOnEarth))(legOf(mn, from, at, now())).line.replace(/ · (\d[\d,]* mph|at the speed of light)$/, "").replace(/^Over /, "over ");
function airFill(el, r) {
  const who = r.label.split(" · ")[0], wx = wxSay(r, true);
  el.dataset.at = r.deliverAt; el.dataset.from = r.sentAt;
  el.setAttribute("aria-label", `${who}, ${r.out ? "your pigeon" : "on its way to you"}${r.g ? `, in ${r.g.name}` : ""}, lands ${atTime(r.deliverAt)}. Watch it on the map.`);
  $(".awho .one", el).textContent = who;
  const sub = $(".asub", el);
  sub.className = `asub${wx ? (r.delay > 0 ? " late" : " early") : ""}`;
  // yours: when it lands (and where, in a group); theirs: sealed till then
  // (out in space: where it is instead, "142,000 mi from Earth", "over France · lap 3")
  el._space = r.moon || null; el.classList.toggle("space", !!r.moon);
  sub.innerHTML = r.moon ? `${r.out ? "" : I.lock}${esc(spaceSub(r.moon, +el.dataset.from, +el.dataset.at))}` : wx ? esc(wx) : `${r.out ? "" : I.lock}lands ${esc(atTime(r.deliverAt))}`;
  return el;
}
// One card per chat: a group's pigeons, coming and going, share one card.
function airModels() {
  const t = now(), list = (skyRoutes(true) || []).filter((r) => r.deliverAt > t - 1500), out = [], groups = new Map();
  for (const r of list) {
    if (!r.g) { out.push({ k: airKey(r), r, at: r.deliverAt }); continue; }
    let m = groups.get(r.g.id);
    if (!m) { m = { k: "g:" + r.g.id, g: r.g, pts: [] }; groups.set(r.g.id, m); out.push(m); }
    if (r.out) m.out = true;
    m.pts.push({ id: airKey(r), at: r.deliverAt, from: r.sentAt, kind: kindOf(r) });
  }
  // your own pigeons to the group that have already landed still count, and so do the lost (grey, apart)
  for (const m of S.skies?.groups || []) {
    const gm = groups.get(m.gid); if (!gm || m.from !== S.me.id) continue;
    for (const x of m.flock || []) if (!x.flying && !gm.pts.some((p) => p.id === m.id + ":" + x.to))
      gm.pts.push({ id: m.id + ":" + x.to, at: x.lost ? x.lostAt || m.sentAt : x.deliverAt, from: m.sentAt, kind: kindOf(m), ...(x.lost ? { lost: x.recalled ? "back" : "lost", end: x.deliverAt } : {}) });
  }
  for (const m of groups.values()) m.at = airNext(m.pts, t);
  return out;
}
// when a group's next pigeon lands (or, once they all have, when the last did)
const airNext = (pts, t) => { const up = pts.filter((p) => !p.lost && p.at > t).map((p) => p.at); return up.length ? Math.min(...up) : Math.max(...pts.map((p) => p.at)); };
function airGroupFill(el, m) {
  // a pigeon that has landed and left the sky stays on the card, green
  const t = now(), ids = new Set(m.pts.map((p) => p.id));
  el._pts = [...m.pts, ...el._pts.filter((p) => !ids.has(p.id) && p.at <= t)];
  el.dataset.at = airNext(el._pts, t);
  $(".awho .one", el).textContent = m.g.name;
  return el;
}
// Soonest to land first. When that changes (a fresher copy, a group's next
// pigeon), the cards glide to their new places.
function airOrder(rail) {
  const live = [...rail.children].filter((c) => !c.classList.contains("out"));
  const sorted = [...live].sort((a, b) => +a.dataset.at - +b.dataset.at);
  if (sorted.every((c, i) => c === live[i])) return;
  const atStart = rail.scrollLeft < 8, was = new Map(live.map((c) => [c, c.getBoundingClientRect().left]));
  for (const c of sorted) rail.insertBefore(c, rail.querySelector(".acard.out"));
  if (atStart) rail.scrollLeft = 0;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const c of sorted) {
    const dx = was.get(c) - c.getBoundingClientRect().left;
    if (Math.abs(dx) > 1) c.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.2,.9,.3,1)" });
  }
}
// A group card: each pigeon a dot along one line (nudged apart when they'd
// overlap), turning green with a pop as it lands.
function airDots(c, t) {
  const pts = c._pts, track = $(".atrack", c), n = pts.length;
  if (track.children.length !== n || [...track.children].some((d, i) => d.dataset.id !== pts[i].id))
    track.innerHTML = pts.map((p) => `<span class="adot ${p.kind}${p.lost ? " lost" : p.at <= t ? " done" : ""}" data-id="${esc(p.id)}"></span>`).join("");
  const gap = Math.min(0.1, 0.9 / Math.max(1, n)), fs = pts.map((p, i) => ({ i, f: Math.min(1, Math.max(0, p.lost ? (p.at - p.from) / Math.max(1, (p.end || p.at) - p.from) : (t - p.from) / Math.max(1, p.at - p.from))) })).sort((a, b) => a.f - b.f);
  fs.forEach((x, j) => { x.x = j ? Math.max(x.f, fs[j - 1].x + gap) : x.f; });
  for (let j = fs.length - 1; j >= 0; j--) fs[j].x = Math.min(fs[j].x, j === fs.length - 1 ? 1 : fs[j + 1].x - gap);
  let done = 0, lost = 0;
  for (const x of fs) {
    const d = track.children[x.i], p = pts[x.i], landed = !p.lost && p.at <= t;
    d.style.left = (Math.max(0, x.x) * 100).toFixed(2) + "%";
    if (p.lost) { lost++; d.classList.add("lost"); d.classList.remove("done"); continue; }
    if (landed) done++;
    if (landed && !d.classList.contains("done")) { d.classList.add("done", "pop"); setTimeout(() => d.classList.remove("pop"), 700); if (S.view === "messages" && !document.hidden) haptic("tick"); }
  }
  return { n, done, lost, back: lost > 0 && pts.every((p) => !p.lost || p.lost === "back"), next: pts.filter((p) => !p.lost && p.at > t).reduce((a, p) => Math.min(a, p.at), Infinity) };
}
function skyRoutes(all) {
  const d = S.skies; if (!d) return null;
  const out = [];
  for (const m of d.pigeons) {
    const other = m.from === S.me.id ? m.to : m.from, f = friend(other);
    out.push({ ...m, chat: other, out: m.from === S.me.id, who: f, label: `${m.from === S.me.id ? "To" : "From"} ${first(f?.name || "a friend")}` });
  }
  for (const m of d.groups) {
    const g = group(m.gid); if (!g) continue;
    if (m.from === S.me.id) for (const x of m.flock || []) {
      if (!x.flying) continue;
      const p = member(g, x.to);
      out.push({ ...x, id: m.id + ":" + x.to, sentAt: m.sentAt, pigeon: m.pigeon, risky: m.risky, skin: m.skin, fromPlace: m.fromPlace, chat: g.id, out: true, who: p, g, label: `To ${first(p?.name || "someone")} · ${g.name}` });
    } else out.push({ ...m, chat: g.id, out: false, who: member(g, m.from), g, label: `From ${first(member(g, m.from)?.name || "someone")} · ${g.name}` });
  }
  return out.filter((r) => (all || r.deliverAt > now()) && !(r.lostAt && r.lostAt <= now())).sort((a, b) => a.deliverAt - b.deliverAt);
}
// Cheer it on: each cheer takes a little off the time it has left, up to three
// from each of you (twelve in all). Yours in the air, or the one flying to you.
const CHEER_EACH = 3, CHEER_MAX = 12;
function cheerable(m) {
  const t = now();
  if (m.flock) { const up = m.flock.filter((x) => x.flying && x.deliverAt - t > 60e3 && (x.cheers || 0) < CHEER_MAX); return { flying: m.flying, can: up.length > 0 && (m.cheered || 0) < CHEER_EACH, left: CHEER_EACH - (m.cheered || 0), them: true }; }
  // (landed by the clock, it's not flying: not only once the server's word comes, which would change the card a second time)
  const flying = m.flying && !m.waiting && !m.lost && !m.stopover && !(m.via && t < m.viaOff) && t < m.deliverAt;
  return { flying, can: flying && m.deliverAt - t > 60e3 && (m.cheered || 0) < CHEER_EACH && (m.cheers || 0) < CHEER_MAX, left: CHEER_EACH - (m.cheered || 0) };
}
const look = { heading: null, pitch: 0, denied: false, raf: 0, tg: null, tgAt: 0, said: "", on: false, stars: null };
// (as a share, --f, that the bar and its pigeon are moved by: transforms only, so the second-by-second glide doesn't lay
// the page out again every frame)
function setProgress(el) {
  el.querySelectorAll(".ctrack[data-from], .trk[data-from]").forEach((e) => { const a = +e.dataset.from, b = +e.dataset.to; e.style.setProperty("--f", Math.min(1, Math.max(0, (now() - a) / (b - a))).toFixed(4)); });
}

export { airDots, airFill, airGroupFill, airKey, airModels, airOrder, airTime, CHEER_EACH, cheerable, focusTitle, fold,
  hubTabs, keepGlides, look, moonOf, myLink, renderTabs, setProgress, SHEET_IN_MS, SHEET_ON_MS, SHEET_SLIDE_MS,
  skyRoutes, spaceSub, switchKey, switchStates };
