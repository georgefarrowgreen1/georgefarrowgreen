// Fitness's module: its entry under InFlite's roof (One roof stage 2, §4.1, §4.3, S2-D4, S2-D12, S2-D17, S2-D18). Loaded by
// the framework with import("/fitness/roof/fitness.js") on first open and kept for the life of the page.
//
// Exports (frozen; roofcontract reads them from this file's text): CONTRACT = 1; BUILD and NEWS = fitness/app.js's;
//   SECTIONS = REGISTRY.fitness.sections = connector.sections; mount(root, fw) → Promise<instance>.
// instance = { show(route, hint), hide(), back() → false, busy(), flush(), sendable(), unmount() }
//   show: the section; key act → Activities and the ride (one not here yet: looked for again once the older ones are in);
//   day=YYYY-MM-DD → Today, looked at there inside the weeks Today shows, else its own sheet; offer=<id> → its sheet;
//   settings[=page] → Fitness Settings; plan → Today (fitness/app.js openTo, 2718-2740).
// What mount builds: one section.fx-sec[data-sec] per section; Feed, Today, Training, Activities and
// Progress's load through fw.lazy on their first show (a skeleton meanwhile; Try Again on a failure). ctx = { S, core,
// fw, open }, open = §4.7's openers, each loading its file through fw.lazy.
// The header (while shown): title = the section's name; line = today's plan ("Endurance · 1 h 15 at 18:00", "Rest day",
// "Done: 42 km"), on Activities "n this year", on Progress "Fitness 64 · Form +5"; compactTitle "Fitness · <line>";
// acts Add Files (upload) and Fitness Settings (settings).
// Files (S2-D12): Add Files opens a module-made input[type=file][data-k=files] in the tap; a drop on Fitness's screen is
// taken only when it carries Files (Today's day drag never is); while Fitness shows, a file dropped anywhere else on the
// page is refused (document dragover/drop, added on show, removed on hide and unmount). Read by core.importFiles (the
// reader Worker through fw.lazy, ended after the batch), then the Upload sheet (open.upload(got)).
import * as core from "./core.js";
import { connector } from "./connector.js";
import { attach, detach, setPicker, closeSheet, sheetEl } from "./fxui.js";
import { openOffer } from "./offers.js";
import { dayStamp, rhythmSaid } from "./fxcalc.js";
import { athletePanel } from "../activity-overview.js";
import { WORKOUT_PAGES, fitnessNav, YOU_PAGES, inYou, youTabs, dur, dist, timeOf } from "../ui.js";
import { measure, startOfDay, addDays, mondayOf, WORKOUTS } from "../workouts.js";

export const CONTRACT = 1;
export const BUILD = "12.1.3";
export const NEWS = "Every screen now has one job. Today is today’s session and whether you’re ready for it. Train is the week ahead and your workouts. The Lab holds all the analysis. Ride gets you out of the door or plans a route. Club is your club’s standings and the feed. You has your totals, streak, rides and numbers. InFlite’s Fitness draws the same screens. Train shows the week ahead a tile a day, each session’s shape on one scale; a ride done today shows its time in each zone; You has your photo and one span’s totals at a time; a ride’s sheet lays out what you can do with it as even tiles; and the Lab’s power curve shows your bests over the durations you have, with the model, the 90 days before and your critical power marked, and the offer to take the model’s FTP sits with the figures.";
export const SECTIONS = [["feed", "Feed"], ["routes", "Routes"], ["you", "You"]];

const ACCEPT = ".fit,.gpx,.tcx,.zwo,.erg,.mrc,.zip";
const AWAY = 5 * 60e3;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");

export async function mount(root, fw) {
  const S = core.S, doc = root.ownerDocument;
  if (!doc.querySelector('link[data-fitness-interface]')) {
    const link = doc.createElement("link");
    link.rel = "stylesheet";
    link.href = "/fitness/interface.css";
    link.dataset.fitnessInterface = "";
    link.addEventListener("error", () => link.remove(), { once: true });
    doc.head.append(link);
  }
  const ctx = { S, core, fw, open: {} };
  let mounted = true, onScreen = false, episode = 0;
  const live = () => mounted && !fw.signal?.aborted;
  const here = (mine) => live() && onScreen && episode === mine;
  let workspace = null, workspaceLoad = null;
  const startWorkspace = () => {
    if (!live() || !fw.workspace?.enabled) return null;
    if (workspace || workspaceLoad) return workspaceLoad || workspace;
    root.classList.add("fx-workspace");
    const owner = fw.session.user.id;
    workspaceLoad = fw.lazy((q) => import("./workspace.js" + (q || ""))).then((m) => {
      if (live() && fw.session.user.id === owner) workspace = m.createWorkspace(root, ctx, { current: live });
      return workspace;
    }).catch((error) => { if (live()) console.error("Fitness workspace unavailable", error); }).finally(() => { workspaceLoad = null; });
    return workspaceLoad;
  };
  ctx.checkWeather = (route, day) => {
    const mine = episode;
    return Promise.resolve(startWorkspace()).then(adapter => here(mine) ? adapter?.checkWeather(route, day) : null);
  };
  // Routes are lazy; their stylesheet should not delay every opening of Today.
  let routeCSS = null;
  const routeStyles = () => routeCSS ||= new Promise((resolve, reject) => {
    let link = doc.querySelector('link[href="/fitness/routes.css"]');
    if (link?.sheet) return resolve();
    if (!link) { link = doc.createElement("link"); link.rel = "stylesheet"; link.href = "/fitness/routes.css"; }
    const done = (error) => {
      clearTimeout(timer); link.removeEventListener("load", loaded); link.removeEventListener("error", failed);
      if (error) { link.remove(); reject(error); } else resolve();
    };
    const loaded = () => done(), failed = () => done(new Error("Routes styles could not be loaded"));
    const timer = setTimeout(failed, 5000);
    link.addEventListener("load", loaded, { once: true }); link.addEventListener("error", failed, { once: true });
    if (!link.isConnected) doc.head.append(link);
  }).catch((error) => { routeCSS = null; throw error; });
  // (each lazy file, through fw.lazy; its literal for roofcontract and C4's lazy list)
  const L = {
    // (Fitness 12: Today, Train, Lab (Progress's page), You (Activities'), Ride and Club are the new screens, one view
    // for them all (maxview.js, made by .tools/maxbundle.mjs), each section drawn by its own name)
    today: () => fw.lazy((q) => import("./maxview.js" + (q || ""))),
    feed: () => fw.lazy((q) => import("./maxview.js" + (q || ""))),
    mtrain: () => fw.lazy((q) => import("./maxview.js" + (q || ""))),
    social: () => fw.lazy((q) => import("../social.js" + (q || ""))),
    mlab: () => fw.lazy((q) => import("./maxview.js" + (q || ""))),
    myou: () => fw.lazy((q) => import("./maxview.js" + (q || ""))),
    acts: () => fw.lazy((q) => import("./actsview.js" + (q || ""))),
    routes: () => Promise.all([routeStyles(), fw.lazy((q) => import("./maxview.js" + (q || "")))]).then(([, module]) => module),
    plan: () => fw.lazy((q) => import("./planview.js" + (q || ""))),
    set: () => fw.lazy((q) => import("./fxsettings.js" + (q || ""))),
  };
  const loaded = {};
  ctx.social = L.social;
  const via = (k, name) => (...a) => {
    const mine = episode;
    if (!here(mine)) return Promise.resolve(null);
    return L[k]().then((m) => { if (!here(mine)) return null; loaded[k] = m; return m[name](ctx, ...a); })
      .catch((e) => { if (here(mine)) { console.error(e); fw.toast("That didn’t open. Try again in a moment."); } return null; });
  };
  Object.assign(ctx.open, {
    act: via("acts", "openAct"), review: via("acts", "openRecordedReview"), actMap: via("acts", "openActMap"), actShare: via("acts", "openActShare"), rename: via("acts", "openRename"),
    form: via("acts", "openForm"), upload: via("acts", "openUpload"),
    session: via("plan", "openSession"), workout: via("plan", "openWorkout"), day: via("plan", "openDay"), move: via("plan", "openMove"),
    workouts: via("plan", "openWorkouts"), rhythmSetup: via("plan", "openRhythmSetup"), sendDevice: via("plan", "openSendDevice"),
    settings: via("set", "openSettings"),
    offer: (id) => openOffer(ctx, id),
  });
  attach(root, fw);
  core.start(fw);
  fw.onPreferences?.(() => core.pull().catch(() => {}));

  // ---- Add Files: the picker, opened in the tap (S2-D12) ----
  const picker = doc.createElement("input");
  Object.assign(picker, { type: "file", multiple: true, accept: ACCEPT, hidden: true });
  picker.dataset.k = "files";
  picker.setAttribute("aria-label", "Add Files");
  root.append(picker);
  let batches = 0, uploads = [], presenting = false;
  const owned = (owner) => live() && S.me?.id === owner && fw.session.user?.id === owner;
  // A parsed file is account data: keep it across section changes and present it once Fitness is visible again.
  const presentUploads = async () => {
    if (presenting || !live() || !onScreen) return;
    uploads = uploads.filter((batch) => owned(batch.owner));
    if (!uploads.length) return;
    presenting = true;
    const batch = uploads[0];
    try {
      if (batch.got.routes?.length) {
        const routes = await fw.lazy((q) => import("./route-files.js" + (q || "")));
        if (owned(batch.owner) && onScreen && routes.reviewRoutes(ctx, batch.got.routes, () => owned(batch.owner) && onScreen)) {
          batch.got.routes = [];
          if (!batch.got.acts.length && !batch.got.skipped.length && !batch.got.dupes) uploads = uploads.filter(x => x !== batch);
        }
        return;
      }
      const m = loaded.acts || await L.acts();
      if (!owned(batch.owner)) return;
      loaded.acts = m;
      if (!onScreen) return;
      if (await m.openUpload(ctx, batch.got, () => owned(batch.owner) && onScreen)) uploads = uploads.filter((x) => x !== batch);
    } catch (e) {
      if (owned(batch.owner) && onScreen) { console.error(e); fw.toast("Those files are ready. Open Fitness again to review them."); }
    } finally { presenting = false; }
  };
  const take = async (files) => {
    files = [...(files || [])];
    if (!files.length) return;
    // (picked or dropped before the account's in: said, not lost without a word)
    if (!S.me) { fw.toast(S.error && !S.loading ? "Reopen Fitness to add your files." : "Add files once Fitness opens."); return; }
    const owner = S.me.id;
    batches++;
    fw.toast(`Reading ${files.length === 1 ? "1 file" : `${files.length} files`}…`);
    try {
      const got = files.some(f => /\.gpx$/i.test(f.name))
        ? await (await fw.lazy((q) => import("./route-files.js" + (q || "")))).importFiles(ctx, files, () => owned(owner))
        : await core.importFiles(files);
      if (!owned(owner) || !got) return;
      uploads.push({ owner, got });
      await presentUploads();
    } finally { batches--; }
  };
  let recorder = null, openingRecorder = false;
  ctx.recordRide = async (entry) => {
    if (recorder || openingRecorder) return;
    const owner = S.me?.id, current = () => !!owner && owned(owner) && onScreen;
    if (!current()) return;
    openingRecorder = true;
    core.hold("recorder", true);
    const done = () => { recorder = null; core.hold("recorder", false); };
    try {
      const { recordWithLibrary } = await fw.lazy((q) => import("../ride-recorder.js" + (q || "")));
      recorder = await recordWithLibrary({ astra: entry==="astra", app: core, loadWorld: () => fw.lazy((q) => import("../alpine.js" + (q || ""))), toast: text => fw.toast(text), owner, current, open: entry => ctx.open.act(entry.id), done });
    } catch (e) {
      if (current()) { console.error(e); fw.toast("Couldn’t open the recorder. Try again."); }
    } finally {
      openingRecorder = false;
      if (!recorder && live()) done();
    }
  };
  ctx.importFiles = take;
  picker.addEventListener("change", () => { const f = [...picker.files]; picker.value = ""; take(f); });
  const choose = () => { picker.value = ""; picker.click(); };
  setPicker(choose);
  ctx.upload = choose;

  // ---- a drop on Fitness's screen (Files only), and none anywhere else while it shows ----
  const screen = fw.screenEl || root;
  const driveDrop = event => !!fw.workspace?.files?.fromDrop && [...(event.dataTransfer?.types || [])].includes("application/x-inflite-files-token");
  const acceptsDrop = event => hasFiles(event) || driveDrop(event);
  let depth = 0;
  const lit = (v) => root.classList.toggle("fx-drop-on", v);
  const enter = (e) => { if (!acceptsDrop(e) || !S.me) return; e.preventDefault(); depth++; lit(true); };
  const over = (e) => { if (acceptsDrop(e)) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; } };
  const leave = (e) => { if (!acceptsDrop(e)) return; if (--depth <= 0) { depth = 0; lit(false); } };
  const drop = async (e) => {
    if (!acceptsDrop(e)) return; e.preventDefault(); e.stopPropagation(); depth = 0; lit(false);
    if (!driveDrop(e)) return take(e.dataTransfer.files);
    const owner = S.me?.id, current = () => owned(owner) && onScreen;
    if (!current()) return;
    try { const files = await fw.workspace.files.fromDrop(e.dataTransfer, { accept: ACCEPT, current }); if (current() && files?.length) await take(files); }
    catch (error) { if (current() && error?.name !== "AbortError") fw.toast(error?.message || "Those files couldn’t be opened."); }
  };
  const dragHandlers = [["dragenter", enter], ["dragover", over], ["dragleave", leave], ["drop", drop]];
  for (const [t, f] of dragHandlers) screen.addEventListener(t, f);
  const refuse = (e) => { if (acceptsDrop(e)) e.preventDefault(); };
  let guarded = false;
  const guard = (v) => {
    if (v === guarded) return;
    guarded = v;
    if (v) { doc.addEventListener("dragover", refuse); doc.addEventListener("drop", refuse); }
    else { doc.removeEventListener("dragover", refuse); doc.removeEventListener("drop", refuse); }
  };

  // ---- the sections ----
  const lazyView = (k, label) => (el, c) => {
    let real = null, loading = null, failed = false, drawn = false, dead = false, generation = 0;
    const paint = () => {
      real.draw();
      if (k === "today") {
        if (ctx.pendingDay != null) {
          const day = ctx.pendingDay;
          ctx.pendingDay = null;
          loaded.today.lookAt(day);
        }
        routePlan();
      }
    };
    const go = () => {
      if (dead || !live()) return;
      // (its file in already (fetched ahead, or before a drop): the view made and drawn at once, never a skeleton between)
      if (!real && loaded[k]) real = loaded[k].view(el, c);
      if (real) { if (drawn) paint(); return; }
      if (loading) return;
      failed = false;
      el.replaceChildren(fw.ui.skeleton("card", 3));
      const mine = generation;
      loading = L[k]().then((m) => { if (dead || !live() || generation !== mine) return; loaded[k] = m; real = m.view(el, c); loading = null; if (drawn) paint(); }).catch((e) => {
        if (dead || !live() || generation !== mine) return;
        console.error(e); loading = null; failed = true; real = null;
        el.replaceChildren(fw.ui.error({ title: `${label} didn’t load`, body: "Check your connection, then try again.", acts: [
          { label: "Try Again", act: "retry", run: go },
          ...(k === "feed" ? [{ label: "Your activities", act: "activities", run: () => choosePage("activities") }] : []),
        ] }));
      });
    };
    return {
      draw() { drawn = true; if (!failed) go(); },
      // (shown again with nothing new to draw: told it's on screen, its DOM left as it is)
      resume() { drawn = true; if (real) real.resume?.(); else if (!loading && !failed) go(); },
      hide() { drawn = false; real?.hide?.(); },
      drop() { generation++; loading = null; failed = false; drawn = false; if (real) { real.destroy?.(); real = null; } el.replaceChildren(); },
      destroy() { dead = true; generation++; loading = null; drawn = false; real?.destroy?.(); real = null; },
    };
  };
  const viewsBySection = { training: "mtrain", activities: "myou", progress: "mlab" };
  const secs = new Map(), views = new Map();
  const section = (container, id, name) => {
    const el = doc.createElement("section");
    el.className = "fx-sec"; el.dataset.sec = id; el.setAttribute("aria-label", "Fitness " + name); el.hidden = true;
    container.append(el);
    if (id !== "you") {
      secs.set(id, el);
      views.set(id, ["gallery","more"].includes(id)
        ? { draw:()=>el.replaceChildren(), hide(){}, destroy:()=>el.replaceChildren() }
        : lazyView(viewsBySection[id] || id, name)(el, ctx));
    }
    return el;
  };
  const [, , personal] = SECTIONS.map(([id, name]) => section(root, id, name));
  // Keep the three stable shell routes, including old activity and plan links.
  const pages = [...YOU_PAGES,...WORKOUT_PAGES];
  const isPage = id => pages.some(([key]) => key === id);
  const choosePage = ctx.goFitness = id => {
    if (id === "groups") return fw.nav.section("feed", {arg:"groups"});
    // (Club is the feed with an argument: the feed's section alone, Fitness's home address, opens on Today)
    if (id === "feed") return fw.nav.section("feed", {arg:"club"});
    if (id === "routes") return fw.nav.section("routes");
    fw.nav.section("you", {arg:id === "you" ? "progress" : id});
  };
  let nav = fitnessNav("feed", choosePage), athlete, personalNav, workoutPage;
  root.prepend(nav);
  const clearProfile = () => {
    athlete?.destroy();
    personalNav?.remove();
    athlete = personalNav = workoutPage = null;
    personal.classList.remove("fa-searching");
  };
  const personalMenu = id => {
    if (id === workoutPage || athlete?.matches(id,S)) return;
    clearProfile();
    // (Lab and You are whole screens of their own: no athlete header or page tabs over them)
    if (id === "progress" || id === "activities") { workoutPage = id; return; }
    if (inYou(id)) {
      athlete = athletePanel(id, {state:S,read:core.sumOf,go:choosePage,social:ctx.openFeed,accountChanged,
        activity:key=>ctx.open.act(key),photo:at=>"/api/fitness/me/photo?v="+encodeURIComponent(at),
        settings:()=>fw.settings ? fw.settings() : ctx.open.settings(null),edit:()=>fw.nav.go("/#settings=account")});
    }
    personalNav = athlete?.panel || youTabs(id,choosePage);
    personal.prepend(personalNav);
    if (!athlete) workoutPage = id;
  };
  for (const [id, name] of pages) section(personal, id, name);
  function pageOf(route) {
    const key = route?.key || route?.section;
    if (key === "act") return "activities";
    if (["plan","day","offer","settings"].includes(key)) return "today";
    if (isPage(key)) return key;
    if (route?.section === "you") return isPage(route.arg) ? route.arg : "progress";
    if (route?.section === "routes") return "routes";
    return route?.arg ? "feed" : "today";
  }
  let shown = null, zoomed = false, opening = 0;
  ctx.openFeed = request => {
    ctx.socialRequest = request;
    if (shown === "feed" && !ctx.groups) views.get("feed").resume();
    else choosePage("feed");
  };
  const away = new Map();
  // Keep the selected screen visible as the account loads or retries.
  const state = (el) => {
    if (S.me) return false;
    if (S.error && !S.loading) {
      el.replaceChildren(fw.ui.error({ title: "Fitness didn’t open", body: S.error, acts: [{ label: "Try Again", act: "retry", primary: true, run: () => core.retry() }] }));
      return true;
    }
    el.replaceChildren(fw.ui.skeleton("hero"), fw.ui.skeleton("card", 3));
    return true;
  };
  // (each section drawn again only when what it shows has changed since it was last drawn: going back to one that
  // hasn't leaves it exactly as it was, its charts and rows never drawing in again)
  let ver = 0;
  const drawnAt = new Map();
  const routeHold = Symbol("route-plan");
  let routeKit = null;
  const routePlan = async () => {
    const owner = fw.session.user.id;
    try {
      const kit = routeKit || await fw.lazy((q) => import("../route-plan.js" + (q || "")));
      if (!live() || fw.session.user.id !== owner) return;
      routeKit = kit;
      return await kit.renderRoutePlan(secs.get("today"), { owner, current: () => live() && fw.session.user.id === owner, metric: core.U.metric !== false, onBusy: on => core.hold(routeHold, on), onOpen: plan => { ctx.routeToOpen = plan; fw.nav.section("routes"); } });
    } catch (error) { if (live()) console.error("Planned route unavailable", error); }
  };
  ctx.refreshRoute = () => { workspace?.changed(); return routePlan(); };
  const draw = (id = shown, force = false) => {
    if (!onScreen || !id) return;
    if (!S.me) clearProfile();
    else if (isPage(id)) personalMenu(id);
    if (!force && S.me && drawnAt.get(id) === ver) { try { views.get(id)?.resume?.(); if (id === "today") routePlan(); } catch (e) { console.error(e); } return; }
    const el = secs.get(id);
    try {
      if (state(el)) return;
      views.get(id)?.draw();
      drawnAt.set(id, ver);
      if (!zoomed) { zoomed = true; fw.zoomTarget?.(el); }
    } catch (e) { console.error(e); }
  };
  const lineOf = id => {
    if (!S.me) return S.loading ? "Loading…" : "";
    if (id !== "today") return "";
    const T = core.TODAY, done = core.actsOn(T), pid = core.plannedOn(T), w = pid && pid !== "event" ? core.wkById(pid) : null;
    if (done.length) { const s = core.sumOf(done[0]); return s?.dist > 100 ? `Done: ${dist(s.dist)}` : `Done: ${done[0].name}`; }
    if (pid === "event") return "Event day";
    if (w) { const t = (S.times || []).find((x) => x.day === dayStamp(T)); return `${w.kind || "Ride"} · ${dur(measure(w, core.paceFor(w.sport)).secs)}${t ? ` at ${timeOf(t.start)}` : ""}`; }
    if (pid === null) return "Rest day";
    return core.rhythmOn() ? rhythmSaid() : "";
  };
  const header = ctx.header = () => {
    if (!onScreen) return;
    const name = shown === "feed" ? "Club" : shown === "routes" ? "Ride" : shown === "progress" ? "Lab" : inYou(shown) ? "You" : shown === "training" ? "Train" : "Today";
    fw.header.set({
      sections:false, title:name, compactTitle:name, pick:null, line:lineOf(shown),
      acts: [{ icon: "upload", label: "Add Files", run: () => {
        if (!fw.workspace?.files?.open) return choose();
        const mine = episode;
        Promise.resolve(startWorkspace()).then(adapter => adapter?.chooseFiles(choose, () => here(mine)));
      } }, { icon: "settings", label: "Fitness Settings", run: () => fw.settings ? fw.settings() : ctx.open.settings(null) }],
    });
  };
  // (one redraw a frame however many events come; and Activities drawn again only for what it shows, never for the plan,
  // offers, times or how you feel)
  let queued = 0;
  const all = () => { ver++; if (queued) return; queued = requestAnimationFrame(() => { queued = 0; header(); draw(); }); };
  const ACTS_EVENTS = new Set(["me", "acts", "settings", "loading", "error"]);
  // (a section about to be swiped to and never drawn: drawn now, out of sight, then told it's hidden: Today's swipe.js)
  const peek = (e) => { const id = e.detail === "you" ? "progress" : e.detail, v = views.get(id); if (!onScreen || !S.me || !v || secs.get(id)?.childElementCount) return; try { v.draw(); drawnAt.set(id, ver); v.hide?.(); } catch (x) { console.error(x); } };
  root.addEventListener("ifl-peek", peek);
  const offs = core.EVENTS.filter(e => e !== "sync").map((e) => core.on(e, (d) => { if (S.me && (e === "loading" || e === "error")) { header(); return; } if (d?.patched && shown === "activities") { const fresh = drawnAt.get("activities") === ver; ver++; if (fresh) drawnAt.set("activities", ver); header(); return; } if (shown === "activities" && !ACTS_EVENTS.has(e)) { const fresh = drawnAt.get("activities") === ver; ver++; if (fresh) drawnAt.set("activities", ver); header(); } else all(); }));

  // (the module's search while mounted: Fitness Settings and the like, your activities, the days coming, the library)
  const unprovide = (fw.workspace?.discovery350?null:fw.search?.provide?.({
    id: "fitness", group: "Fitness", order: 40,
    search(q) {
      const s = String(q || "").toLowerCase().trim();
      if (!s) return [];
      const out = connector.search(q);
      const acts = S.acts.filter((a) => `${a.name} ${a.sport} ${dayStamp(a.start)}`.toLowerCase().includes(s)).slice(0, 8)
        .map((a) => ({ title: a.name, sub: `${dayStamp(a.start)} · Fitness`, icon: "fitness", href: `/fitness/#act=${encodeURIComponent(a.id)}` }));
      const days = [];
      for (let i = 0; i < 14 && days.length < 4 && S.me; i++) {
        const d = addDays(core.TODAY, i), id = core.plannedOn(d), w = id && id !== "event" ? core.wkById(id) : null;
        if (w && w.name.toLowerCase().includes(s)) days.push({ title: w.name, sub: `${dayStamp(d)} · Fitness`, icon: "fitness", href: `/fitness/#day=${dayStamp(d)}` });
      }
      const lib = [...S.mine, ...WORKOUTS].filter((w) => w.name.toLowerCase().includes(s)).slice(0, 5)
        .map((w) => ({ title: w.name, sub: "Workout · Fitness", icon: "fitness", run: () => ctx.open.workout(w.id) }));
      return [...out, ...acts, ...days, ...lib];
    },
  })) || (() => {});

  // (an address's ride, day or plan: once the account's in, up to 20 s; a later one takes over)
  const whenReady = (my) => new Promise((done) => {
    const t0 = Date.now(), look = () => (my !== opening || !live() || !onScreen ? done(false) : S.me ? done(true) : Date.now() - t0 > 20e3 ? done(false) : setTimeout(look, 150));
    look();
  });
  const dayOfKey = (k) => { const t = Date.parse(k + "T12:00:00"); return Number.isFinite(t) && dayStamp(t) === k ? startOfDay(t) : null; };
  async function openTo(route) {
    const my = ++opening, key = route?.key, arg = route?.arg;
    if (!key || key === "plan") return;
    if (key === "settings") { if (!arg && fw.settings) fw.settings({replace:true}); else ctx.open.settings(arg || null); return; }
    if (!(await whenReady(my))) return;
    if (key === "act" && arg) {
      const find = () => S.acts.find((x) => x.id === arg);
      if (find()) ctx.open.act(arg);
      else if (core.older.p || S.me.more) core.older().then(() => { if (my !== opening || !live() || !onScreen) return; if (find()) ctx.open.act(arg); else fw.toast("That activity isn’t here."); });
      else fw.toast("That activity isn’t here.");
    } else if (key === "day" && arg) {
      const d = dayOfKey(arg), lo = addDays(mondayOf(core.TODAY), -7), hi = addDays(mondayOf(core.TODAY), 13);
      if (d == null) return;
      if (d >= lo && d <= hi) { if (sheetEl.open) closeSheet(); if (loaded.today) loaded.today.lookAt(d); else ctx.pendingDay = d; } else ctx.open.day(d, { asDay: true });
    } else if (key === "offer" && arg) {
      if (!openOffer(ctx, arg)) fw.toast("That plan isn’t there any more.");
    }
  }

  function accountChanged() {
    if (!live()) return;
    // The framework verifies expiry. An owner change may leave a valid
    // session, so retire the old Fitness instance even if that check passes.
    fw.session.lost().catch(() => {});
    fw.search?.clearPrivate?.();
    fw.header.set({sections:false, title:"Fitness", line:"", acts:[]});
    instance.unmount();
    root.replaceChildren(fw.ui.error({
      title:"Your Fitness session changed",
      body:"Reload InFlite to open Fitness with your current account.",
      acts:[{label:"Back to Today",act:"today",primary:true,run:()=>fw.nav.go("/")}],
    }));
  }

  const instance = {
    async settingsPanel(host,current,page) {
      if (!live()) return;
      const panel = await L.set();
      if (current()) return panel.openPreferences({...ctx,fw:host},current,page);
    },
    workspace: startWorkspace,
    // The shell remembers top-level sections. Progress is the landing view of You.
    resumeRoute: () => shown === "progress" ? "/fitness/#you" : null,
    async show(route) {
      if (!live()) return;
      startWorkspace();
      episode++;
      const id = pageOf(route);
      ctx.pendingDay = null;
      personal.hidden = !isPage(id);
      if (personal.hidden) clearProfile();
      if (id==="feed" && /^profile-[a-f0-9]{32}$/.test(route?.arg)) ctx.socialRequest = {profile:route.arg.slice(8)};
      ctx.groups = id === "feed" && route?.arg === "groups";
      const next = fitnessNav(ctx.groups ? "groups" : id, choosePage);
      const focused = nav.contains(doc.activeElement);
      nav.replaceWith(next);
      nav = next;
      if (focused) nav.querySelector("[aria-current]")?.focus({preventScroll:true});
      if (shown && shown !== id) { try { views.get(shown).hide(); } catch (e) { console.error(e); } away.set(shown, Date.now()); }
      for (const [k, el] of secs) el.hidden = k !== id;
      const coming = !onScreen;
      shown = id; onScreen = true;
      // (a section out of sight 5 minutes: its DOM let go, drawn afresh from S now, S2-D22)
      for (const [k, t] of away) if (k !== id && Date.now() - t > AWAY) { views.get(k)?.drop?.(); if (k === "today") secs.get(k).replaceChildren(); away.delete(k); drawnAt.delete(k); }
      away.delete(id);
      guard(true);
      // (Fitness coming on screen: its account looked at again; a section switch within it isn't a reason to)
      if (coming) core.shown(true);
      header();
      draw(id);
      openTo(route);
      presentUploads();

    },
    hide() {
      if (!mounted) return;
      recorder?.leave();
      episode++; opening++;
      onScreen = false;
      guard(false);
      depth = 0; lit(false);
      clearProfile();
      core.shown(false);
      if (shown) { try { views.get(shown).hide(); } catch (e) { console.error(e); } away.set(shown, Date.now()); }
      for (const k of secs.keys()) if (k !== shown) away.set(k, away.get(k) || Date.now());
    },
    back: () => recorder ? (recorder.close(), true) : shown === "feed" && !!loaded.feed?.back?.(secs.get("feed")),
    busy: () => core.busy() || batches > 0 || !!loaded.acts?.busy?.(),
    // (the save in flight waited for, then what's still unsaved sent; whatever's left after that is what Sign Out loses:
    // F.flush gives this 2 s)
    async flush() {
      for (let i = 0; i < 2 && (core.S.dirty.size || core.inStep.p); i++) await core.inStep().catch(() => {});
      return { lost: core.S.dirty.size ? 1 : 0 };
    },
    sendable() { try { return shown === "today" || !shown ? loaded.today?.sendableToday?.() || null : null; } catch (e) { console.error(e); return null; } },
    unmount() {
      if (!mounted) return;
      recorder?.destroy();
      mounted = false; onScreen = false; uploads = []; opening++; episode++;
      workspace?.destroy();
      guard(false);
      for (const [t, f] of dragHandlers) screen.removeEventListener(t, f);
      for (const off of offs) off();
      root.removeEventListener("ifl-peek", peek);
      unprovide();
      for (const v of views.values()) { try { v.destroy(); } catch (e) { console.error(e); } }
      for (const el of secs.values()) el.remove();
      clearProfile();
      nav.remove();
      personal.remove();
      secs.clear(); views.clear();
      picker.remove();
      detach();
      routeKit?.forgetRoutePlans();
      core.stop();
    },
  };
  return instance;
}
