// Fitness's connector (One roof stage 2, §4.3, C4, C6): what Fitness shares with InFlite, read without the module.
// ≤ 4096 bytes raw, no imports (roofcontract). files = fitness.js's static graph + REGISTRY css; lazy = the lazy views'
// closure less files less NET (map, share, formats, fit, reader: never kept).
export const CONNECTOR = 1;
const SECTIONS = [["today", "Today"], ["training", "Training"], ["activities", "Activities"], ["social", "Social"], ["routes", "Routes"], ["progress", "Progress"]];
const ENTRIES = [["Fitness Settings", "", "settings fitness"], ["Your Numbers", "=numbers", "your numbers ftp weight heart rate zones"], ["Garmin, Strava and Apple Health", "=devices", "garmin strava apple health devices"]];
export const connector = {
  app: "fitness",
  name: "Fitness",
  shares: {
    cards: "Today’s session or the ride you’ve done",
    search: "Your activities and sessions, on this phone",
    notifications: "Your session, in the morning notification",
    actions: "Open Today, Training, Activities, Social, Routes or Progress; send a session",
    screens: "Today · Training · Activities · Social · Routes · Progress",
  },
  sections: SECTIONS,
  aliases: { plan: "today", day: "today", offer: "today", settings: "today", act: "activities" },
  files: [
    "/fitness/roof/fitness.js", "/fitness/roof/core.js", "/fitness/roof/idb.js", "/fitness/roof/fxcalc.js",
    "/fitness/roof/connector.js", "/fitness/roof/fxui.js", "/fitness/roof/todayview.js", "/fitness/roof/x.js",
    "/fitness/roof/offers.js",
    "/fitness/ui.js", "/fitness/workouts.js", "/fitness/load.js", "/fitness/account.js", "/fitness/rhythm.js",
    "/fitness/progress.js", "/fitness/besttime.js", "/fitness/efforts.js", "/fitness/charts.js", "/fitness/invites.js",
    "/fitness/todaycalc.js", "/fitness/today-layout.js", "/fitness/send.js",
    "/fitness/roof/fitness.css", "/fitness/roof/fxviews.css"
  ],
  lazy: [
    "/fitness/rhythm2-client.js", "/fitness/roof/rhythm2bridge.js", "/fitness/rhythm2.js", "/fitness/rhythm2-view.js",
    "/fitness/roof/today-details.js", "/fitness/roof/actsview.js", "/fitness/roof/progview.js", "/fitness/roof/planview.js", "/fitness/roof/fxsettings.js",
    "/fitness/roof/routesview.js", "/fitness/roof/route-files.js", "/fitness/roof/workspace.js", "/fitness/roof/workspace.css",
    "/fitness/routes-live.js", "/fitness/routes-pins.js", "/fitness/routes-pin-map.js", "/fitness/routes-training.js", "/fitness/routes.css", "/fitness/route-plan.js", "/fitness/routes-account.js", "/fitness/routes-geometry.js",
    "/fitness/interface.css", "/fitness/activity-overview.js",
    "/fitness/performance-model.js", "/fitness/performance-view.js", "/fitness/race-centre.js", "/fitness/tt-pacing-view.js", "/fitness/tt-race-view.js", "/fitness/route-sampling.js", "/fitness/tt-pacing.css",
    "/fitness/workout-review-entry.js", "/fitness/workout-review.js", "/fitness/workout-review-view.js",
    "/fitness/workout-review-schedule.js", "/fitness/workout-review-traces.js", "/fitness/workout-review.css"
  ],
  // mini(answer) → { kind: "num", num, label: "Fitness" } from answer.cards.fitness.ctl, else null
  mini(a) { const c = a?.cards?.fitness; return c && Number.isFinite(Number(c.ctl)) ? { kind: "num", num: String(Math.round(Number(c.ctl))), label: "Fitness" } : null; },
  // search(q, { userId }) → Fitness Settings, Your Numbers, the devices page: on this phone, q never leaves it (D16)
  search(q, { userId = null } = {}) {
    const s = String(q ?? "").toLowerCase().trim();
    if (!s) return [];
    return ENTRIES.filter(([t, , k]) => t.toLowerCase().includes(s) || k.includes(s)).map(([title, at]) => ({ title, sub: "Fitness", icon: "fitness", href: `/fitness/#settings${at}` }));
  },
};
