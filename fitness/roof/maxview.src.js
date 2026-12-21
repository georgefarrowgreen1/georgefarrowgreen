// Fitness 12's screens under InFlite's roof: the source of maxview.js, which .tools/maxbundle.mjs makes from this file
// and the screens it imports (../max-*.js, the same files the standalone app draws), so the module keeps to the root
// worker's 60 files. Run node .tools/minify.mjs after changing either: it makes maxview.js again first.
//
// One view for every section fitness.js's lazyView draws from here, chosen by the section's own name (data-sec):
// today, training, progress (Lab: Progress's page) and activities (You: Activities'), routes (Ride: the planner under
// your last ride, recording and Astra) and feed (Club: the feed under the month's classification). The screens get
// this module's state, sheets and openers (x.js, ctx.open) through max-host.js under the names they use standalone.
import * as X from "./x.js";
import { FEEL, setFeel, feelNow, bindToday, sendableToday as todaySendable } from "./todayview.js";
import { createLiveRoutes } from "../routes-live.js";
import { routeTraining } from "../routes-training.js";
import { setHost, sync } from "../max-host.js";
import { maxToday } from "../max-today.js";
import { maxTrain } from "../max-train.js";
import { labView } from "../max-lab.js";
import { maxYou, openDive } from "../max-you.js";
import { rideScreen } from "../max-ride.js";
import { clubScreen } from "../max-club.js";

// ---- the host: this module's engine and openers, as the screens know them ----
const PAGE = { today: "today", training: "training", plan: "training", lab: "progress", progress: "progress", you: "activities", activities: "activities", routes: "routes", feed: "feed" };
let bound = null;
// Your photo: Fitness's of you, else your InFlite account's, else your initial (and your initial if the picture won't load)
function face(ctx) {
  const initial = X.face(), u = ctx.fw.session?.user;
  const src = X.S.me?.photoAt ? "/api/fitness/me/photo?v=" + encodeURIComponent(X.S.me.photoAt)
    : u?.photoAt && /^[\w-]{8,64}$/.test(u.id || "") ? `/api/avatar?id=${encodeURIComponent(u.id)}&v=${encodeURIComponent(String(u.photoAt))}` : null;
  if (!src) return initial;
  const img = X.h("img", { src, alt: "", width: 108, height: 108, decoding: "async" });
  img.addEventListener("error", () => img.replaceWith(initial), { once: true });
  return img;
}
function host(ctx) {
  bindToday(ctx);
  if (bound === ctx) return sync();
  bound = ctx;
  setHost({
    S: X.S, P: X.P, get TODAY() { return X.TODAY; }, U: X.U, WORKOUTS: X.WORKOUTS, h: X.h, icon: X.icon, face: () => face(ctx), sportIcon: X.sportIcon,
    flatten: X.flatten, zoneOf: X.zoneOf, paceFor: X.paceFor, measure: X.measure, progActs: X.progActs, fitnessSeries: X.fitnessSeries,
    rh: X.rh, rhDay: X.rhDay, rhythmOn: X.rhythmOn, rhythmSaid: X.rhythmSaid, plannedOn: X.plannedOn, wkById: X.wkById,
    addDays: X.addDays, mondayOf: X.mondayOf, startOfDay: X.startOfDay, actsOn: X.actsOn, sumOf: X.sumOf, load: X.load, perSecond: X.perSecond,
    nightsSeries: X.nightsSeries, dayShort: X.dayShort, dayLetter: X.dayLetter, dayName: X.dayName, dist: X.dist, store: X.store,
    redraw: X.redraw, keep: X.keep, toast: X.toast, wide: X.wide, sheetW: X.sheetW, openSheet: X.openSheet, FEEL, setFeel, feelNow,
    go: (tab) => ctx.goFitness(PAGE[tab] || tab),
    recordRide: (entry) => ctx.recordRide(entry),
    openWorkout: (w) => ctx.open.workout(w),
    openDay: (day) => ctx.open.day(day),
    rhythmSetup: () => ctx.open.rhythmSetup(),
    openWorkouts: () => ctx.open.workouts(),
    download: (w, day) => ctx.open.sendDevice(w.id, day),
    openAct: (a) => ctx.open.act(a?.id ?? a),
    upload: () => ctx.upload(),
    youMenu: () => (ctx.fw.settings ? ctx.fw.settings() : ctx.open.settings(null)),
    numbers: () => ctx.open.settings("numbers"),
  });
}
// (the screens' stylesheet, once, with the first of them)
function styles(doc) {
  if (doc.head.querySelector("link[data-fitness-max]")) return;
  const link = doc.createElement("link");
  link.rel = "stylesheet"; link.href = "/fitness/max.css"; link.dataset.fitnessMax = "";
  link.addEventListener("error", () => link.remove(), { once: true });
  doc.head.append(link);
}
const failed = (e) => [X.h("section.mx-empty", {}, X.h("h2", { text: "This screen couldn’t be drawn" }), X.h("p", { text: String(e?.message || e) }))];
const screen = (kind, kids) => X.h("div.screen.mx-screen.t-" + kind, {}, kids);

// (what scrolls the screen: its nearest box that scrolls, else the page)
function scroller(el) {
  const doc = el.ownerDocument, win = doc.defaultView;
  for (let n = el.parentElement; n && n !== doc.body && n !== doc.documentElement; n = n.parentElement) {
    const o = win.getComputedStyle(n).overflowY;
    if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return n;
  }
  return doc.scrollingElement;
}
// (the focused control found again in what's drawn by its kind, label and words, and which of those it was: app.js's)
const focusSig = (n) => n.getAttribute("aria-label") || n.textContent.trim();
function focusOf(root) {
  const a = root.ownerDocument.activeElement;
  if (!a || a === root || !root.contains(a)) return null;
  const s = focusSig(a);
  return { tag: a.tagName, s, i: [...root.querySelectorAll(a.tagName)].filter((n) => focusSig(n) === s).indexOf(a) };
}
function refocus(root, f) {
  if (!f) return;
  const n = [...root.querySelectorAll(f.tag)].filter((x) => focusSig(x) === f.s)[f.i];
  n?.focus({ preventScroll: true });
}

// ---- Today, Train, Lab and You: drawn afresh from the state each time fitness.js asks ----
const SCREENS = { today: ["today", maxToday], training: ["training", maxTrain], progress: ["lab", labView], activities: ["you", maxYou] };
function page(el, ctx, [kind, build]) {
  let dead = false;
  return {
    draw() {
      if (dead) return;
      styles(el.ownerDocument); host(ctx);
      let kids;
      try { kids = build(); } catch (e) { console.error(e); kids = failed(e); }
      // (drawn again where you are: the page held at its height and scrolled where it was, a frame on, until what's drawn
      // after, a chart or a ride's zones, has filled in; and the focus back on the control that was pressed)
      const sc = scroller(el), y = sc?.scrollTop ?? 0, tall = el.childElementCount ? el.offsetHeight : 0, f = focusOf(el);
      if (tall) el.style.minHeight = `${tall}px`;
      el.replaceChildren(screen(kind, kids));
      if (sc && sc.scrollTop !== y) sc.scrollTop = y;
      refocus(el, f);
      if (tall) requestAnimationFrame(() => requestAnimationFrame(() => { el.style.minHeight = ""; }));
    },
    resume() {}, hide() {},
    destroy() { dead = true; el.replaceChildren(); },
  };
}

// ---- Ride: the planner (routes-live.js) under your last ride, recording and Astra; the planner kept as the screen around
// it is drawn again ----
function ride(section, ctx) {
  let owner = null, real = null;
  const el = section.ownerDocument.createElement("section");
  el.className = "mx-host";
  const frame = () => {
    styles(section.ownerDocument); host(ctx);
    try { section.replaceChildren(screen("routes", rideScreen({ record: (entry) => ctx.recordRide(entry), host: el, openRide: openDive }))); }
    catch (e) { console.error(e); section.replaceChildren(el); }
  };
  const make = () => {
    const id = ctx.fw.session.user.id;
    if (real && owner === id) return real;
    real?.destroy(); owner = id;
    const c = ctx.core, hold = Symbol("route-save");
    real = createLiveRoutes(el, { owner: id, light: () => ctx.fw.theme() === "light", current: () => ctx.fw.session.user?.id === id, metric: c.U.metric !== false, ...routeTraining(c, ctx.S),
      onTitle: (title) => { if (ctx.routeTitle !== title) { ctx.routeTitle = title; ctx.header(); } },
      openMapData: (body, onClose) => ctx.fw.sheet.open({ sheet: "credits", title: "Map and Data", app: "fitness", body, onClose }),
      map: (at, o) => { if (!c.M.able()) return Promise.reject(new Error("WebGL unavailable")); return c.M.routeMap(at, { ...o, light: ctx.fw.theme() === "light" }); },
      onSocial: () => ctx.openFeed({ saved: true }),
      onBusy: (on) => c.hold(hold, on), onSaved: () => ctx.refreshRoute?.(), onToday: () => ctx.fw.nav.section("you", { arg: "today" }),
      onRaceQuestion: ctx.fw.workspace?.handoffs?.can("hive", "race-question") ? () => ctx.fw.workspace.handoffs.send("hive", "race-question", {}) : null,
      onWatch: () => ctx.fw.nav.go("/hive/#ride-watch"),
      onWeather: ctx.fw.workspace?.handoffs?.can("weather", "ride") ? (route, day) => ctx.checkWeather?.(route, day) : null });
    return real;
  };
  const pending = () => { const plan = ctx.routeToOpen; if (plan) { ctx.routeToOpen = null; make().open(plan.route, plan.imported ? undefined : plan); } };
  return {
    draw() { const r = make(); frame(); r.draw(); pending(); },
    resume() { make().resume(); pending(); },
    hide() { real?.hide(); },
    destroy() { real?.destroy(); real = null; },
  };
}

// ---- Club: the feed (social.js, in its own shadow root; fetched as it's first wanted, by the entry's ctx.social, so it
// stays its own file) under the standings ----
const feeds = new Map();
function club(section, ctx) {
  const el = section.ownerDocument.createElement("div");
  el.className = "mx-host mx-club-feed";
  let real = null, loading = null, on = false, dead = false;
  const frame = () => {
    styles(section.ownerDocument); host(ctx);
    try { section.replaceChildren(screen("social", clubScreen({ host: el }))); } catch (e) { console.error(e); section.replaceChildren(el); }
  };
  const feed = () => loading ||= ctx.social().then((m) => {
    if (dead) return null;
    real = m.view(el, ctx, { noStreak: true }); feeds.set(section, { m, el });
    if (on) real.draw();
    return real;
  }, (e) => { loading = null; if (!dead) { console.error(e); el.replaceChildren(X.h("p.mx-note", { text: "The feed didn’t load. Check your connection, then open Club again." })); } return null; });
  return {
    draw() { on = true; frame(); if (real) real.draw(); else feed(); },
    resume() { on = true; if (!el.isConnected) frame(); if (real) real.resume(); else feed(); },
    hide() { on = false; real?.hide(); },
    destroy() { dead = true; on = false; feeds.delete(section); real?.destroy(); real = null; section.replaceChildren(); },
  };
}

// ---- what fitness.js's lazyView and the entry use ----
let todayCtx = null;
export function view(el, ctx) {
  const sec = el.dataset.sec;
  todayCtx = ctx;
  if (sec === "routes") return ride(el, ctx);
  if (sec === "feed") return club(el, ctx);
  return page(el, ctx, SCREENS[sec] || SCREENS.today);
}
export const lookAt = (day) => todayCtx?.open.day(day);
export const sendableToday = () => todaySendable();
export const back = (section) => { const f = feeds.get(section); return f ? !!f.m.back?.(f.el) : false; };
