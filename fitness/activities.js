import { analysisToggle } from "./performance-view.js";
// Fitness's Activities: every ride, run and swim, each with its route, figures, charts, zones, efforts and best
// efforts; their figures filled in, in the background. Drawn by app.js render.

import { listMap, kindMatches, rideKind, withActivityRoute, astraActivity, savedAstraActivityMap, journalCard, journalSummary, activityOverview, emptyActivityResults } from "./activity-overview.js";
import { rideMapPicture, A, C, F, HR_ZONES, M, P, S, Sheet, TODAY, U, ZONES, actsOn, addDays, bigMapView, card, chooseFiles, clock, closeSheet, dateShort, dayLong, dayShort, dist, distNum, drawSheet, dropFile, dur, fileKey, fitnessSeries, formSaid, full, garminView, h, head, height, held, hm, icon, lightNow, load, mapCredit, mondayOf, openSheet, pace, pct, perSecond, plannedOn, plural, pushSheet, redraw, rh, routeOf, row, saveFile, section, setActs, sheetBack, sheetEl, sheetW, signed, signedOutHere, speed, sportTile, startOfDay, stat, store, sumOf, summarise, svgOf, timeOf, toast, wait, wkById, zoneOf } from "./app.js";
import { effortFigs, effortsCard, effortsOf, effortsSeen } from "./today.js";
import { openWorkoutReviewMove, paceOfSpeed } from "./plan.js";
import { stayingOf } from "./load.js";
import { shareView, mapsAlways, wide, mainW, stravaView, stopped } from "./app.js";
import * as SH from "./share.js";
import { stravaPill } from "./send.js";

export function openRecordedReview(activity, trigger, workoutId) {
  return openReview(activity, null, trigger, openSheet, workoutId);
}

async function openReview(activity, recording, trigger, showSheet, workoutId) {
  const owner = S.me?.id;
  const current = () => S.me?.id === owner;
  trigger.disabled = true;
  try {
    const [{ openActivityWorkoutReview }, data] = await Promise.all([
      import("./workout-review-entry.js"), recording || load(activity),
    ]);
    if (!current() || !trigger.isConnected) return;
    await openActivityWorkoutReview(activity, data, {
      workoutId,
      trigger, state: S, profile: P(), metric: U.metric, current, today: TODAY,
      plannedOn, workoutById: wkById, rhythm: rh, actsOn, openMove: openWorkoutReviewMove,
      show: (view) => showSheet(() => ({ title: "Workout review", body: [view] })),
    });
  } catch (_) {
    if (current() && trigger.isConnected) toast("Couldn’t open the workout review. Try again.", true);
  } finally {
    trigger.disabled = false;
  }
}

// ---- Activities ----
const PAGE = 60;
// (the next weeks drawn as the list's end comes into view, as if it were all there)
let moreSeen = null;
function whenSeen(btn) {
  if (!("IntersectionObserver" in window)) return;
  moreSeen?.disconnect();
  moreSeen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { moreSeen.disconnect(); btn.click(); } }, { rootMargin: "600px 0px" });
  setTimeout(() => btn.isConnected && moreSeen.observe(btn), 0);
}
function activitiesView() {
  const sports = [["all", "All"], ["ride", "Rides"], ...(S.acts.some(astraActivity) ? [["astra", "Astra"]] : []), ["run", "Runs"], ["other", "Other"]], at = sports.findIndex(([k]) => k === S.actSport);
  const list = S.acts.filter((a) => kindMatches(a, S.actSport));
  const out = [head("Activities", S.acts.length ? `${plural(S.acts.length, "activity", "activities")}${S.bringing ? " so far" : ""}` : "None yet", h("button.up", { type: "button", "aria-label": "Upload files", onclick: () => openSheet(uploadFilesView) }, icon("upload", 22, 2)))];
  // Garmin's six months coming in
  if (S.bringing) out.push(bringingCard());
  // none yet: Garmin, or files
  if (!S.acts.length) return S.bringing ? out : [...out, ...firstUpload()];
  // (Garmin or Strava stopped: new rides aren't coming in, said where they'd show, a tap from putting it right)
  if (stopped()) out.push(stoppedRow());
  if (wide()) return [...out, ...actsWide(list, sports, at)];
  // the last four weeks, at a glance
  out.push(journalSummary(list, TODAY, S.summed, sumOf));
  out.push(h("div.seg.wide", { vars: { "--n": sports.length, "--at": at }, role: "group", "aria-label": "Sport" }, sports.map(([k, label]) => h("button", { type: "button", "aria-pressed": String(S.actSport === k), onclick: () => { S.actSport = k; redraw(); } }, label))));
  // by week, newest first: the first weeks drawn, more as you come to the end of them (a long history isn't drawn at once)
  const show = S.actShow || PAGE, shown = list.slice(0, show);
  const byWeek = new Map();
  for (const a of shown) { const k = mondayOf(a.start); if (!byWeek.has(k)) byWeek.set(k, []); byWeek.get(k).push(a); }
  const thisMon = mondayOf(TODAY);
  if (!list.length) out.push(emptyActivityResults(`No ${sports[at][1].toLowerCase()} yet.`, "Show all activities", e => {
    const all = e.currentTarget.closest(".screen").querySelector('[aria-label="Sport"] button');
    all.focus();
    all.click();
  }));
  for (const [mon, acts] of byWeek) {
    const name = mon === thisMon ? "This week" : mon === addDays(thisMon, -7) ? "Last week" : `${dateShort(mon)} – ${dateShort(addDays(mon, 6))}`;
    const secs = acts.reduce((t, a) => t + (sumOf(a)?.moving || 0), 0);
    out.push(section([name, h("span.aside", { text: S.summed ? dur(secs) : "" })], h("div.fa-records", {}, acts.map(actRow))));
  }
  if (list.length > show) { const more = h("button.more-acts.pill", { type: "button", onclick: () => { S.actShow = show + PAGE * 2; redraw(); } }, `Show more · ${(list.length - show).toLocaleString("en-GB")} older`); out.push(h("div.more-wrap", {}, more)); whenSeen(more); }
  if (list.length) out.push(h("p.foot", { vars: { "text-align": "center" } }, h("button.link", { type: "button", onclick: () => openSheet(uploadFilesView) }, "Upload more activities")));
  return out;
}
// On a computer: the four weeks' totals against the four before, then the list beside the one that's open (a click on
// a row opens it there rather than in a sheet; ↑ and ↓ move through them, app.js), found by its name, device or day
function actsWide(list, sports, at) {
  const totals = activityOverview(list, TODAY, S.summed, sumOf, true);
  const q = (S.actQ || "").trim().toLowerCase();
  const found = q ? list.filter((a) => `${a.name} ${a.device || ""} ${dayLong(a.start)} ${dayShort(a.start)}`.toLowerCase().includes(q)) : list;
  const show = S.actShow || PAGE, shown = found.slice(0, show), sel = found.find((a) => a.id === S.actSel) || shown[0] || null;
  S.actSel = sel?.id ?? null;
  const find = h("input.field.a-find", { type: "search", id: "act-find", placeholder: "Search by name, device or date", value: S.actQ || "", autocomplete: "off", "aria-label": "Find an activity", "aria-keyshortcuts": "Meta+K",
    oninput: (e) => { const at = e.target.selectionStart; S.actQ = e.target.value; S.actShow = 0; redraw(); const f = document.getElementById("act-find"); if (f) { f.focus(); f.setSelectionRange(at, at); } } });
  const side = [h("div.a-tools", {}, find, h("div.seg", { vars: { "--n": sports.length, "--at": at }, role: "group", "aria-label": "Sport" }, sports.map(([k, label]) => h("button", { type: "button", "aria-pressed": String(S.actSport === k), onclick: () => { S.actSport = k; S.actShow = 0; redraw(); } }, label))))];
  const byWeek = new Map(), thisMon = mondayOf(TODAY);
  for (const a of shown) { const k = mondayOf(a.start); if (!byWeek.has(k)) byWeek.set(k, []); byWeek.get(k).push(a); }
  if (!found.length) side.push(emptyActivityResults(q ? `No activities match “${S.actQ.trim()}”.` : `No ${sports[at][1].toLowerCase()} yet.`,
    q ? "Clear search" : "Show all activities", () => {
      if (q) {
        find.value = "";
        find.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        const all = find.closest(".a-tools").querySelector('[aria-label="Sport"] button');
        all.focus();
        all.click();
      }
    }));
  for (const [mon, acts] of byWeek) {
    const name = mon === thisMon ? "This week" : mon === addDays(thisMon, -7) ? "Last week" : `${dateShort(mon)} – ${dateShort(addDays(mon, 6))}`;
    side.push(section([name, h("span.aside", { text: S.summed ? dur(acts.reduce((t, a) => t + (sumOf(a)?.moving || 0), 0)) : "" })], h("div.group.glass", {}, acts.map((a) => actRow(a)))));
  }
  if (found.length > show) { const more = h("button.more-acts.pill", { type: "button", onclick: () => { S.actShow = show + PAGE * 2; redraw(); } }, `Show more · ${(found.length - show).toLocaleString("en-GB")} older`); side.push(h("div.more-wrap", {}, more)); whenSeen(more); }
  return [totals, h("div.a-split", {}, h("div.a-list", {}, side), h("section.a-pane.glass", { "aria-label": sel ? sel.name : "Activity" }, paneOf(sel)))];
}
// The one that's open, beside the list: as its sheet has it, its file read first where it isn't here yet (and kept as
// drawn while nothing it shows has changed, so the map isn't drawn afresh each time the list is)
const paneW = () => Math.round(((mainW() - 20) * 1.3) / 2.3) - 36 - 36;
let inPane = false, paneHeld = null;
const opening = new Set(), unopened = new Set();
function paneOf(a) {
  if (!a) return h("p.foot.none", { text: "Nothing to show." });
  const key = [a.id, a.name, P().ftp, P().lthr, U.metric, lightNow(), paneW()].join("|");
  // (unless its map was let go meanwhile, with the screen away and a sheet closed: map.js sweep)
  if (paneHeld?.key === key && !M.lost(paneHeld.el)) return paneHeld.el;
  if (!full(a)) {
    const top = (said) => h("div.sheet-top", {}, h("div.sub", {}, sportTile(rideKind(a), true), `${dayLong(a.start)}, ${timeOf(a.start)}`), h("h1", { text: a.name }), h("div.sub", { text: said }));
    if (unopened.has(a.id)) return h("div.a-pane-in", {}, top("Couldn’t open this activity file."),
      h("button.pill", { type: "button", onclick: () => { unopened.delete(a.id); redraw(); } }, "Try again"));
    if (!opening.has(a.id)) {
      opening.add(a.id);
      load(a).then(() => { opening.delete(a.id); if (S.tab === "activities" && S.actSel === a.id) redraw(); },
        (e) => { opening.delete(a.id); if (e.status === 401) return signedOutHere(); unopened.add(a.id); toast(e.message, true); if (S.tab === "activities") redraw(); });
    }
    return h("div.a-pane-in", {}, top("Opening its file…"), wait(240), wait(160));
  }
  inPane = true;
  let v; try { v = actView(a); } finally { inPane = false; }
  const el = h("div.a-pane-in", {}, v.body);
  paneHeld = { key, el };
  return el;
}
function pick(a) {
  if (S.actSel !== a.id) { S.actSel = a.id; redraw(); }
  document.querySelector(".a-pane")?.scrollTo(0, 0);
}
// ↑ and ↓: the one before or after the open one, in the list as it's shown
function stepAct(k) {
  const rows = [...document.querySelectorAll(".a-list .row[data-id]")], i = rows.findIndex((r) => r.dataset.id === S.actSel), next = rows[Math.max(0, Math.min(rows.length - 1, i + k))];
  if (!next || next.dataset.id === S.actSel) return;
  S.actSel = next.dataset.id; redraw();
  document.querySelector(".a-pane")?.scrollTo(0, 0);
  [...document.querySelectorAll(".a-list .row[data-id]")].find((r) => r.dataset.id === S.actSel)?.scrollIntoView({ block: "nearest" });
}
// A right-click on one: open it, rename it, see it on Strava, or delete it (asked twice)
let menuEl = null;
const closeMenu = () => { menuEl?.remove(); menuEl = null; removeEventListener("pointerdown", menuOut, true); removeEventListener("keydown", menuKey, true); };
const menuOut = (e) => { if (!menuEl?.contains(e.target)) closeMenu(); };
const menuKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(); } };
function actMenu(e, a) {
  e.preventDefault(); closeMenu();
  const del = h("button.del", { type: "button", role: "menuitem", onclick: () => { if (!del.dataset.sure) { del.dataset.sure = "1"; del.textContent = "Delete it, for good"; return; } closeMenu(); removeAct(a); } }, "Delete");
  menuEl = h("div.ctx-menu", { role: "menu", "aria-label": a.name },
    h("button", { type: "button", role: "menuitem", onclick: () => { closeMenu(); pick(a); } }, "Open"),
    !a.sample && h("button", { type: "button", role: "menuitem", onclick: () => { closeMenu(); openSheet(() => renameView(a)); } }, "Rename"),
    /^s\d{1,20}$/.test(a.id) && h("a", { role: "menuitem", href: `https://www.strava.com/activities/${a.id.slice(1)}`, target: "_blank", rel: "noopener noreferrer", onclick: closeMenu }, "View on Strava"),
    !a.sample && h("hr"), !a.sample && del);
  document.body.append(menuEl);
  const r = menuEl.getBoundingClientRect();
  menuEl.style.left = `${Math.max(8, Math.min(e.clientX, innerWidth - r.width - 8))}px`; menuEl.style.top = `${Math.max(8, Math.min(e.clientY, innerHeight - r.height - 8))}px`;
  menuEl.querySelector("button")?.focus({ preventScroll: true });
  addEventListener("pointerdown", menuOut, true); addEventListener("keydown", menuKey, true); addEventListener("scroll", closeMenu, { once: true, passive: true });
}
async function removeAct(a) {
  try { await A.remove(a.id); } catch (err) { if (err.status === 401) return signedOutHere(); return toast(err.message, true); }
  S.own = S.own.filter((y) => y.id !== a.id); setActs(); S.sums.delete(a.id); held.delete(a.id); dropFile(fileKey(a));
  closeSheet(); toast("Deleted"); redraw();
}
// Your first activities: Garmin connected (six months in at once, then each new one by itself), or files uploaded,
// and what they're for
function firstUpload() {
  const choice = (tile, title, sub, onclick, best = false) => h("button.choice" + (best ? ".best" : ""), { type: "button", onclick }, tile,
    h("span.tx", {}, h("b", {}, title, best && h("small.badge", { text: "Best" })), h("small", { text: sub })), h("span.chev", {}, icon("chev", 17, 2.4)));
  const gets = (ic, cls, title, sub) => h("div.row.plain", {}, h("span.ic.soft." + cls, {}, icon(ic, 17, 2.2)), h("span.tx", {}, h("b", { text: title }), h("small", { text: sub })));
  const g = S.garmin?.on;
  return [
    h("div.card.glass.first", {},
      h("div.first-top", {}, h("h2", { text: "Bring your rides in" }), h("p", { text: "Rhythm plans from what you’ve done, so the more it sees, the better it gets." })),
      choice(h("span.big.ic.brand.garmin", {}, icon("device", 22, 2)), g ? "Garmin connected" : "Connect Garmin", g ? (S.garmin.ok ? "New activities come in by themselves" : "Your key has stopped working: add a new one") : "Six months in at once, then every ride by itself",
        () => openSheet(garminView), !g),
      choice(h("span.big.ic.coral", {}, icon("upload", 22, 2.2)), "Upload files", "From Wahoo, Strava, Zwift or anything else", () => openSheet(uploadFilesView))),
    section("What you’ll get", h("div.group.glass", {},
      gets("gauge", "red", "Fitness, fatigue and form", "From every ride’s training stress"),
      gets("calendar", "blue", "A plan that follows you", "Rhythm starts from your real history"),
      gets("bolt", "green", "Your best power", "5 seconds to an hour, and an FTP to try"))),
  ];
}
// Garmin or Strava stopped (its key expired or deleted, or Strava's let Fitness go): a row to put it right
function stoppedRow() {
  const g = stopped() === "Garmin";
  return section(null, h("div.group.glass", {}, row({ tile: g ? h("span.ic.brand.garmin", {}, icon("device", 18, 2)) : h("span.ic.brand.strava", {}, icon("wave", 18, 2.2)),
    title: `${g ? "Garmin" : "Strava"} has stopped sending your rides`, sub: g ? "Your key has stopped working: add a new one" : "Strava’s stopped letting Fitness in: connect again",
    onclick: () => openSheet(g ? garminView : stravaView) })));
}
// Garmin's six months, coming in: how many so far, and how far back it goes
function bringingCard() {
  const all = S.bringing.all, at = S.bringing.at > Date.UTC(2000, 0, 2) ? S.bringing.at : null;
  const back = all ? (at ? `up to ${new Date(at).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}` : "looking for your first") : new Date(addDays(TODAY, -183)).toLocaleDateString("en-GB", { month: "long" });
  return h("div.card.glass.bringing", { role: "status" },
    h("div.bringing-top", {}, S.bringing.src === "strava" ? h("span.ic.brand.strava", {}, icon("wave", 20, 2.2)) : h("span.ic.brand.garmin", {}, icon("device", 20, 2)),
      h("span.tx", {}, h("b", { text: `${all ? "Bringing in all your rides" : "Bringing in six months"} from ${S.bringing.src === "strava" ? "Strava" : "Garmin"}` }), h("small", { text: `${S.bringing.n ? `${plural(S.bringing.n, "activity", "activities")} so far${all && at ? `, ${back}` : ""}` : all ? `Starting from the oldest: ${back}` : `Back to ${back}`} · you can carry on meanwhile` }))),
    h("div.bar", {}, h("i")));
}
// Uploading files: choose them, and where each app keeps them (Garmin's connected instead)
function uploadFilesView() {
  const where = (letter, cls, title, sub) => h("div.row.plain", {}, h("span.ic." + cls, {}, h("b", { text: letter })), h("span.tx", {}, h("b", { text: title }), h("small", { text: sub })));
  return { title: "Upload files", body: [
    h("div.drop-zone", {}, h("span.big.ic.coral", {}, icon("upload", 24, 2.2)),
      h("p", { text: "FIT, GPX or TCX, or a zip of them. Fitness works out what each one was, and you check before it’s saved." }),
      h("button.btn", { type: "button", onclick: () => { chooseFiles(); closeSheet(); } }, "Choose files")),
    section("Where to find them", h("div.group", {},
      where("W", "blue", "Wahoo", "In the Wahoo app: an activity, then Share › Download .fit"),
      where("S", "amber", "Strava", S.strava?.ready === false ? "On strava.com: an activity, then ⋯ › Export Original" : "Connect it in Devices, from your photo, and they come in by themselves"),
      where("Z", "indigo", "Zwift", "Documents › Zwift › Activities, on the computer you ride on"))),
    !S.garmin?.on && h("div.note-garmin", {}, h("span.ic.brand.garmin", {}, icon("device", 15, 2.2)),
      h("span", {}, "On Garmin? ", h("button.link", { type: "button", onclick: () => pushSheet(garminView) }, "Connect it instead"), ", and skip the files.")),
  ] };
}
// An activity's row: its route's shape (or, indoors, its sport), its name with its distance, its day and the session
// it was from your plan (else the device it came from), and how long and how hard
function routeTile(r, sport) {
  const p = []; for (let i = 0; i + 1 < r.length; i += 2) p.push(`${i ? "L" : "M"}${Number(r[i]) || 0} ${Number(r[i + 1]) || 0}`);
  return h("span.tile.route.s-" + sport, {}, svgOf(`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${p.join("")}"/></svg>`));
}
function actRow(a) {
  const s = sumOf(a), r = s?.route, pid = a.sample ? null : plannedOn(startOfDay(a.start)), pw = pid && pid !== "event" ? wkById(pid) : null;
  const source = pw && pw.sport === a.sport ? pw.name : a.device || (a.sample ? "Example" : "");
  const media = r?.length ? listMap(routeTile(r, rideKind(a)), !a.sample && `${S.me?.id}:${a.id}:${lightNow() ? "l" : "d"}`, () => rideMapPicture(a.id)) : null;
  if (!wide()) return journalCard(a,s,source,media,{onclick:()=>openAct(a)});
  const named = s?.dist > 100 && !/\d\s?(km|mi)\b/i.test(a.name) ? `${a.name} · ${dist(s.dist)}` : a.name;
  const big = wide();
  return h("button.row" + (big && a.id === S.actSel ? ".on" : ""), { type: "button", "data-id": big ? a.id : null, "aria-current": big && a.id === S.actSel ? "true" : null, onclick: () => (wide() ? pick(a) : openAct(a)), oncontextmenu: big ? (e) => actMenu(e, a) : null }, r ? routeTile(r, a.sport) : sportTile(rideKind(a)),
    h("span.tx", {}, h("b", { text: named }), h("small.one-line", { text: `${dayShort(a.start)} · ${pw && pw.sport === a.sport ? pw.name : a.device || (a.sample ? "Example" : "Uploaded")}` })),
    h("span.val", {}, s ? hm(s.moving) : "", h("small", { text: s?.tss != null ? `TSS ${s.tss}` : "" })));
}
// A ride's staying power (load.js stayingOf), marked with the version it was worked out to
const XV = 2;
const staying = (a) => ({ xv: XV, ...stayingOf(a) });
const withFigures = (sum, a) => ({ ...withActivityRoute(sum, a, F), ...staying(a), ...effortFigs(a, a) });
// (an activity's figures: as the worker worked them out (app.js readOff), where it did, else here)
const figuresOf = (a) => (a.pre ? { ...a.pre, xv: XV, ...effortFigs(a, a) } : withFigures(summarise(a, P()), a));
// The ones kept before rows had these: each read from its file as the app opens, a few at a time, and its route's shape
// and staying power added (one with no route, an indoor ride, remembered here so it isn't looked for again)
async function routes() {
  if (routes.busy || !S.me) return;
  routes.busy = true;
  const none = new Set(store.get("noroute", [])), me = S.me.id;
  try {
    for (const a of S.own.filter((x) => (!sumOf(x)?.route && !none.has(x.id)) || !(sumOf(x)?.xv >= XV)).slice(0, 40)) {
      if (S.me?.id !== me || document.querySelector(".btn[disabled]")) break;
      try {
        const x = await load(a, false), r = sumOf(a)?.route ? null : F.routeShape(x.s), figs = { ...staying(x), ...effortFigs(a, x), ...(r ? { route: r } : {}) };
        if (!r && !sumOf(a)?.route) none.add(a.id);
        await A.addFigures(a.id, figs);
        a.sum = { ...(a.sum || {}), ...figs }; const s = sumOf(a); if (s) S.sums.set(a.id, { ...s, ...figs });
        if (S.tab === "activities" || S.tab === "progress") redraw();
      } catch (e) { if (e.status === 401 || e.offline) break; none.add(a.id); }
    }
  } finally { routes.busy = false; store.set("noroute", [...none].slice(-2000)); }
}
// an activity, opened: its file read first, where it isn't here yet (from this device's copy, or the account's)
async function openAct(a) {
  if (full(a)) return openSheet(() => actView(a), { tall: true });
  openSheet(() => ({ title: a.name, body: [h("div.sheet-top", {}, h("div.sub", {}, sportTile(rideKind(a), true), `${dayLong(a.start)}, ${timeOf(a.start)}`), h("h1", { text: a.name }),
    h("div.sub", { text: "Opening its file…" })), wait(220), wait(160)] }), { tall: true });
  try {
    await load(a);
    if (sheetEl.open && !sheetEl.classList.contains("closing")) { Sheet.stack = [() => actView(a)]; drawSheet(); }
  } catch (e) { if (e.status === 401) return signedOutHere(); closeSheet(); toast(e.message, true); }
}
// A ride as a picture to share (share.js): its route, its figures, and its efforts where it was a session
function rideCard(a, x, s) {
  const sum = sumOf(a) || s, e = effortsSeen.get(a.id), held = e ? e.held : sum.held, n = e ? e.n : sum.efforts;
  const stats = [s.dist > 100 && ["Distance", dist(s.dist)], ["Time", dur(s.moving ?? s.secs ?? 0)], s.ascent > 20 && ["Climbing", height(s.ascent).join(" ")],
    s.avgPwr && ["Power", `${s.np || s.avgPwr} W`], s.tss != null && ["Stress", String(s.tss)], s.avgHr && ["Heart rate", `${s.avgHr} bpm`], s.avgSpd && !s.avgPwr && ["Speed", speed(s.avgSpd).join(" ")]].filter(Boolean);
  return { name: a.name, when: `${dayLong(a.start)} · ${timeOf(a.start)}`, sport: a.sport,
    coords: !astraActivity(a) && x.s.lat ? routeOf(x.s).coords : null,
    route: astraActivity(a) ? (sum.astraMap === true ? sum.route : null) : sum.route || F.routeShape(x.s), zones: s.zones || null, stats,
    chip: n > 0 ? (held >= n ? `Every effort held · ${n} of ${n}` : `${held} of ${n} efforts held`) : null, chipOk: n > 0 && held >= n };
}
function actView(a) {
  // (one of yours worked out afresh from its file, its zones and all, for your numbers now)
  const x = full(a), s = a.sample ? sumOf(a) || summarise(x, P()) : summarise(x, P()), ps = perSecond(x), plannedId = plannedOn(startOfDay(a.start));
  const planned = plannedId && plannedId !== "event" ? wkById(plannedId) : null;
  // (beside the list on a computer: drawn to the pane's width, and what it opens in a sheet of its own)
  const SW = inPane ? paneW() : sheetW(), sub = inPane ? (v) => openSheet(v) : pushSheet, pane = inPane;
  const body = [];
  body.push(h("div.sheet-top", {}, h("div.sub", {}, sportTile(rideKind(a), true), `${dayLong(a.start)}, ${timeOf(a.start)}`), h("h1", { text: a.name }),
    h("div.sub.act-links", {}, h("button.pill.small", { type: "button", "data-k": "workout-review", onclick: (e) => openReview(a, x, e.currentTarget, sub) }, icon("pulse", 14, 2.4), "Workout review"),
      !a.sample && h("button.pill.small", { type: "button", onclick: () => sub(() => renameView(a)) }, icon("edit", 14, 2.4), "Rename"),
      h("button.pill.small", { type: "button", onclick: () => sub(shareView(() => SH.rideImage(rideCard(a, x, s)), { name: `${new Date(a.start).toISOString().slice(0, 10)} ${a.name}.png`.replace(/[\\/:*?"<>|]/g, ""), title: a.name, activity: a })) }, icon("upload", 14, 2.4), "Share"),
      /^s\d{1,20}$/.test(a.id) && h("a.pill.small.strava", { href: `https://www.strava.com/activities/${a.id.slice(1)}`, target: "_blank", rel: "noopener noreferrer" }, "View on Strava"),
      stravaPill(a, { A, S, h, toast, lost: signedOutHere, connect: () => sub(stravaView) })),
    planned && planned.sport === a.sport && h("div.sub", {}, h("span.tick-badge", {}, icon("check", 14, 3)), `From your plan: ${planned.name}`)));
  // the route, coloured by the power there (30 seconds' average) or plain
  const replay=analysisToggle(a,x,S.own,load,P().ftp,U.metric!==false);
  if(replay)body.push(replay);
  let mapAt = null;
  if (astraActivity(a)) {
    const map = savedAstraActivityMap(a.sum||sumOf(a));
    if (map) body.push(map);
    else body.push(h("p.fa-astra-no-route",{},"No virtual route was saved for this Astra ride."));
  } else if (x.s.lat) {
    const roll = ps.pwr ? rollAvg(ps.pwr, 30) : null;
    const zoneAt = roll ? (i) => zoneOf((roll[Math.min(roll.length - 1, Math.round(x.s.t[i]))] || 0) / P().ftp).c : null;
    const r = C.route(x.s, zoneAt, SW + 36, U.metric), box = h("div.map", {}, r.el);
    let gl = null;
    const sampleAt = (sec) => { let lo = 0, hi = x.s.t.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (x.s.t[m] < sec) lo = m + 1; else hi = m; } return lo; };
    mapAt = (sec) => { if (sec == null) { r.at(null); gl?.at(null); return; } const i = sampleAt(sec); r.at(i); if (gl && x.s.lat[i] != null) gl.at([x.s.lon[i], x.s.lat[i]]); };
    // (on a real map, where the phone can draw one: the route as ridden, over it; a tap opens it to explore)
    const real = () => {
      const route = routeOf(x.s, zoneAt), holder = h("div.map-gl", { role: "button", tabindex: "0", "aria-label": "The route on a map: open it to explore", onkeydown: (e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.currentTarget.click(); } }, onclick: () => sub(() => bigMapView(a.name, route)) }, mapCredit(), h("span.map-open", { "aria-hidden": "true" }, icon("open", 15, 2.4)));
      box.replaceChildren(holder);
      // (and where it can't after all, its own drawing of the route back)
      M.routeMap(holder, { ...route, light: lightNow() }).then((g) => { gl = g; }).catch(() => box.replaceChildren(r.el));
    };
    if (M.able()) {
      if (mapsAlways() || pane) real();
      else box.append(h("button.pill.small.map-show", { type: "button", onclick: real }, icon("open", 14, 2.4), "Show on map"));
    }
    body.push(box);
  }
  const ftp = P().ftp;
  body.push(card(null, null, h("div.stats", {},
    s.dist > 100 && stat("Distance", ...distNum(s.dist)), stat("Moving time", clock(s.moving)), s.ascent > 0 && stat("Climbing", ...height(s.ascent)),
    a.sport === "ride" && s.avgSpd > 0 && stat("Average speed", ...speed(s.avgSpd)), a.sport === "run" && s.avgSpd > 0 && stat("Average pace", pace(paceOfSpeed(s.avgSpd)).split(" ")[0], U.metric ? "/km" : "/mi"),
    s.avgPwr != null && stat("Average power", s.avgPwr, "W"), s.np != null && stat("Normalized Power", s.np, "W"), s.iF != null && stat("Intensity", s.iF.toFixed(2)),
    s.tss != null && stat({ hr: "TSS (heart rate)", pace: "TSS (pace)" }[s.kind] || "Training stress", s.tss), s.avgHr > 0 && stat("Average heart rate", s.avgHr, "bpm"), s.maxHr > 0 && stat("Max heart rate", s.maxHr, "bpm"),
    s.avgCad > 0 && stat("Cadence", s.avgCad, a.sport === "run" ? "spm" : "rpm"), s.kj != null ? stat("Work", s.kj.toLocaleString("en-GB"), "kJ") : stat("Energy", s.kcal, "kcal"))));
  // power, heart rate and height, with a cursor that says what each was there (and moves a marker on the map)
  if (ps.moving.length > 60) {
    const cw = SW, pic = C.streams(ps, s.secs, cw), cur = pic.querySelector(".cursor"), read = h("p.readout", { text: "Touch the chart to see each moment." });
    const show = (e) => {
      const r = pic.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), sec = Math.round(f * (ps.moving.length - 1));
      cur.setAttribute("x1", f * cw); cur.setAttribute("x2", f * cw); cur.setAttribute("visibility", "visible");
      const v = (arr, k = 0) => (arr && Number.isFinite(arr[sec]) ? arr[sec] : null), pw = ps.pwr ? rollAvg(ps.pwr, 3, sec) : null;
      read.replaceChildren(h("b", { text: clock(sec) }), pw != null ? ` · ${Math.round(pw)} W` : "", v(ps.hr) != null ? ` · ${Math.round(v(ps.hr))} bpm` : "",
        v(ps.spd) != null ? ` · ${speed(v(ps.spd)).join(" ")}` : "", v(ps.ele) != null ? ` · ${height(v(ps.ele)).join(" ")}` : "");
      mapAt?.(sec);
    };
    pic.addEventListener("pointermove", show); pic.addEventListener("pointerdown", show);
    pic.addEventListener("pointerleave", () => { cur.setAttribute("visibility", "hidden"); mapAt?.(null); });
    body.push(card(null, "Through the ride", read, pic, h("div.legend", {}, ps.pwr && h("span", {}, h("i.lg-pwr"), "Power"), ps.hr && h("span", {}, h("i.lg-hr"), "Heart rate"), !ps.pwr && ps.spd && h("span", {}, h("i.lg-spd"), "Speed"), ps.ele && h("span", {}, h("i.lg-ele"), "Height"))));
  // (the efforts, against the session it was for)
  { const e = effortsOf(a, x); if (e) { effortsSeen.set(a.id, e); body.push(effortsCard(e)); } }
  }
  // time in zones
  if (s.zones) body.push(card(null, `Time in power zones · FTP ${ftp} W`, zoneBars(s.zones, ZONES.map((z, i) => `${z.name} · ${i ? Math.round(ZONES[i - 1].top * ftp) : 0}${z.top < 9 ? `–${Math.round(z.top * ftp)}` : "+"} W`), ZONES.map((z) => z.c))));
  if (s.hrZones) body.push(card(null, `Time in heart rate zones · threshold ${P().lthr} bpm`, zoneBars(s.hrZones, HR_ZONES.map((z, i) => `${z.name} · ${i ? Math.round(HR_ZONES[i - 1].top * P().lthr) : 0}${z.top < 9 ? `–${Math.round(z.top * P().lthr)}` : "+"} bpm`), ["z1", "z2", "z3", "z4", "z6"])));
  if (s.curve && Object.keys(s.curve).length > 2) {
    // (an FTP read from the best 20 minutes only where they were ridden hard: an easy ride's says nothing about it)
    const best20 = s.curve[1200], est = best20 ? Math.round(best20 * 0.95) : 0;
    body.push(card(null, "Best efforts", C.curve(s.curve, ftp, SW), best20 > 0 && h("p.line-said", { text: `Your best 20 minutes: ${best20} W, ${pct(best20 / ftp)} of your FTP.${est > ftp + 4 ? ` That’s an FTP of about ${est} W, above your ${ftp} W: worth a test.` : ""}` })));
  }
  if (x.laps.length > 1 && x.laps.length <= 30) {
    body.push(section(`Laps (${x.laps.length})`, h("div.group", {}, x.laps.map((l, i) => {
      const p = ps.pwr ? avgOver(ps.pwr, l.start, l.secs) : null, hr = ps.hr ? avgOver(ps.hr, l.start, l.secs) : null;
      return h("div.row.plain", {}, h("span.tx", {}, h("b", { text: `Lap ${i + 1}` }), h("small", { text: clock(l.secs) })), h("span.val", { text: [p != null && `${Math.round(p)} W`, hr != null && `${Math.round(hr)} bpm`].filter(Boolean).join(" · ") }));
    }))));
  }
  // and out again (the example rides only: your own are kept as you uploaded them)
  const stem = `${new Date(a.start).toISOString().slice(0, 10)} ${a.name}`;
  if (a.sample) body.push(section("Export", h("div.group", {},
    row({ tile: h("span.ic.coral", {}, icon("file", 18, 2)), title: "FIT", sub: "For Garmin Connect, Strava, TrainingPeaks, intervals.icu, and the Wahoo app", chev: false, extra: h("span.get", {}, icon("download", 18, 2.2)), onclick: () => saveFile(F.fileName(stem, "fit"), F.fitFromActivity(x, s)) }),
    x.s.lat && row({ tile: h("span.ic.blue", {}, icon("file", 18, 2)), title: "GPX", sub: "For maps and route apps (Komoot, RideWithGPS), with heart rate, cadence and power", chev: false, extra: h("span.get", {}, icon("download", 18, 2.2)), onclick: () => saveFile(F.fileName(stem, "gpx"), F.gpxFromActivity(x)) }),
    row({ tile: h("span.ic.grey", {}, icon("file", 18, 2)), title: "TCX", sub: "Garmin’s older format, for tools that want it", chev: false, extra: h("span.get", {}, icon("download", 18, 2.2)), onclick: () => saveFile(F.fileName(stem, "tcx"), F.tcxFromActivity(x, s)) })),
    h("p.foot", { text: "Garmin Connect: Import Data takes any of these. The Wahoo app: History, then + and Upload, takes the FIT file." })));
  if (!a.sample) body.push(h("div.group", {}, h("button.row.action.danger", { type: "button", onclick: async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Delete it, and its file, for good"; return; }
    removeAct(a);
  } }, "Delete this activity")));
  return { title: a.name, body };
}
// a new name for one of yours
function renameView(a) {
  const field = h("input.field", { type: "text", id: "act-name", value: a.name, maxlength: 80, "aria-label": "Name" });
  const save = async () => {
    const name = field.value.trim() || a.name;
    try { await A.rename(a.id, name); } catch (e) { return toast(e.message, true); }
    a.name = name; const x = held.get(a.id); if (x) x.name = name;
    for (const y of S.own) if (y.id === a.id) y.name = name;
    setActs(); redraw(); sheetBack(); toast("Renamed");
  };
  setTimeout(() => field.focus(), 350);
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") save(); });
  return { title: "Rename", right: h("button.link.done.r", { type: "button", onclick: save }, "Save"), body: [field] };
}
function zoneBars(secs, labels, cls) {
  const total = secs.reduce((a, b) => a + b, 0) || 1, max = Math.max(...secs);
  const bars = secs.map((v, i) => {
    const fill = h("i.bg-" + cls[i]);
    requestAnimationFrame(() => requestAnimationFrame(() => fill.style.setProperty("width", `${(v / max) * 100}%`)));
    return h("div.zrow", { title: labels[i] }, h("span", { text: `Z${i + 1}` }), h("span.zbar", { role: "img", "aria-label": `${labels[i]}: ${dur(v)}, ${pct(v / total)}` }, fill), h("span.zv", { text: v >= 60 ? `${dur(v)}` : v ? "<1 min" : "–" }));
  });
  return h("div.zones", {}, bars);
}
const rollAvg = (arr, n, at = null) => {
  if (at != null) { let t = 0, c = 0; for (let j = Math.max(0, at - n + 1); j <= at; j++) if (Number.isFinite(arr[j])) { t += arr[j]; c++; } return c ? t / c : null; }
  const out = new Float64Array(arr.length); let t = 0;
  for (let i = 0; i < arr.length; i++) { t += Number.isFinite(arr[i]) ? arr[i] : 0; if (i >= n) t -= Number.isFinite(arr[i - n]) ? arr[i - n] : 0; out[i] = t / Math.min(i + 1, n); }
  return out;
};
const avgOver = (arr, from, secs) => { let t = 0, c = 0; for (let i = Math.round(from); i < Math.min(arr.length, from + secs); i++) if (Number.isFinite(arr[i])) { t += arr[i]; c++; } return c ? t / c : null; };

// fitness and form, over longer
function formView() {
  const f = fitnessSeries(), last = f.at(-1), said = formSaid(last.tsb), days = S.formDays;
  const seg = h("div.seg", { vars: { "--n": 3, "--at": [42, 90, 180].indexOf(days) }, role: "group", "aria-label": "How far back" },
    [[42, "6 weeks"], [90, "3 months"], [180, "6 months"]].map(([d, l]) => h("button", { type: "button", "aria-pressed": String(days === d), onclick: () => { S.formDays = d; Sheet.redraw(); } }, l)));
  return {
    title: "Fitness and form",
    body: [
      h("div.sheet-top", {}, h("h1", { text: `${said.word}, at ${signed(last.tsb)}` }), h("div.sub", { text: said.line })),
      // (form on its band: strain, building, neutral, fresh, rested, −40 to +30; and fitness and fatigue now)
      card("form-now", null,
        h("div.fband", { "aria-hidden": "true" }, h("span.track"), h("span.knob", { vars: { left: Math.max(2, Math.min(98, ((last.tsb + 40) / 70) * 100)) + "%" } }), h("span.lab", {}, ["Strain", "Building", "Neutral", "Fresh", "Rested"].map((t) => h("span", { text: t })))),
        h("div.fit-tiles", {},
          h("div", {}, h("small", {}, h("i.dot-fit"), "Fitness"), h("b", { text: Math.round(last.ctl) }), h("small.sub", { text: `${last.ctl >= (f.at(-8) || last).ctl ? "+" : "−"}${Math.abs(Math.round(last.ctl - (f.at(-8) || last).ctl))} this week` })),
          h("div", {}, h("small", {}, h("i.dot-fat"), "Fatigue"), h("b", { text: Math.round(last.atl) }), h("small.sub", { text: last.atl < 5 ? "All but gone" : last.atl > last.ctl ? "Above your fitness" : "Below your fitness" })))),
      seg,
      card(null, null, C.fitnessChart(f, { days: Math.min(days, f.length), W: sheetW() }), h("div.legend", {}, h("span", {}, h("i.lg-fit"), `Fitness ${Math.round(last.ctl)}`), h("span", {}, h("i.lg-fat"), `Fatigue ${Math.round(last.atl)}`), h("span", {}, h("i.lg-form"), "Form"))),
      h("p", { text: "Fitness is your training stress averaged over the last six weeks; fatigue, over the last one. Form is the gap between them: below zero you’re carrying fatigue, which is where training does its work; above it, you’re fresh." }),
      h("p", { text: "Each ride’s stress comes from its power against your FTP (an hour flat out is 100), or from heart rate where there’s no power. Keep fitness rising by about 3 to 6 a week, and take an easier week every fourth." }),
    ],
  };
}

export { actRow, activitiesView, figuresOf, formView, openAct, rollAvg, routes, staying, stepAct, uploadFilesView, withFigures, zoneBars };
