// The server's modules load, InFlite Today's and every one they're tied in with: each entry point in a fresh copy of
// Node, so each import loop is met from that end (functions/_accounts.js and _retention.js import each other already,
// and Today's modules add loops through _wxpush.js, _fitpush.js and _accounts.js). A name imported that isn't exported,
// or an imported name used at a module's top level before its module has run, stops the whole server (the Worker build
// is one bundle of functions/), so it fails here first. And every name Today's parts share is exported, a function
// taking at least the arguments it's listed with (as JavaScript counts them: those before the first with a default).
// Run it before leaving any work on the server: node .tools/tests/unit/imports.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { execFile } from "node:child_process";

const ROOT = new URL("../../../", import.meta.url);
const ENTRIES = [
  "functions/api/account/[[path]].js", "functions/api/today/[[path]].js", "functions/api/fitness/[[path]].js",
  "functions/api/markets/[[path]].js", "functions/api/weather/[[path]].js", "functions/_accounts.js",
  ...readdirSync(new URL("functions/", ROOT)).filter((f) => /^_today.*\.js$/.test(f)).sort().map((f) => `functions/${f}`),
  // (and the modules whose names Today's share, or which import Today's, each from its own end of its loops)
  "functions/_fittoday.js", "functions/_wxpush.js", "functions/_fitpush.js", "functions/_markets.js", "functions/_sites.js", "functions/_handback.js",
  // (and Chat's "Send to a friend", which imports Today's cards, Weather's and Fitness's, from its own end and Chat's API's)
  "functions/_share.js", "functions/_fitshare.js", "functions/api/pigeon/[[path]].js",
  // (and instant Chat's: the pulse, groups and notifications, each from its own end; and the typing Worker, alone)
  "functions/_pulse.js", "functions/_groups.js", "functions/_notify.js", "functions/_reacts.js", "functions/_vanish.js", "workers/live/index.js",
  // (and Today First's, beside its _today*.js above: sign-ins' columns, devices, holds while riding, agreed times, ride
  // times. pigeon/digest.js is the phone's alone, and imports nothing)
  "functions/_sessions.js", "functions/_devices.js", "functions/_busy.js", "functions/_times.js", "functions/_fittimes.js",
  // (and InFlite 2's way in, which imports the account's parts)
  "functions/_gen2.js",
];

// each loaded in its own Node, all at once → null, or what went wrong
const { NODE_TEST_CONTEXT, ...env } = process.env;
const loadFresh = (file) => new Promise((done) => {
  execFile(process.execPath, ["--input-type=module", "-e", "await import(process.argv[1]);", new URL(file, ROOT).href], { env, timeout: 60e3 },
    (e, stdout, stderr) => done(e ? (String(stderr).split("\n").find((l) => /Error\b/.test(l)) || String(stderr).trim().split("\n").slice(-3).join(" ") || String(e.message)) : null));
});
const loads = new Map(ENTRIES.map((f) => [f, loadFresh(f)]));
for (const [file, loaded] of loads) {
  test(`${file} loads in a fresh copy of Node (every import exported, nothing imported used before it's run)`, async () => {
    assert.equal(await loaded, null);
  });
}

// The names Today's parts share, and how each is called (as listed for its builders); a value's own check, else a
// function's parameters
const isList = (want) => (v, at) => assert.deepEqual(v, want, at);
// (Today First's, from spec §6.1, §7, §8.7, §11.3 and §12: made by its first batch, each with its final name and
// arguments, then written by the batch that owns it; a trailing { … } = {} is an options bag, which may be left out)
const TODAY_ROUTE_KEYS = [
  "GET today/me", "GET today/notification-session", "POST today/notification-state", "GET today/boot", "POST today/handback", "POST today/signout", "GET today/cards", "PUT today/prefs", "GET today/morning", "PUT today/morning",
  "POST today/morning/try", "GET today/push-key", "POST today/push", "POST today/push-move", "DELETE today/push", "POST today/account-link", "GET today/avatar",
  "POST today/act", "POST today/act/undo", "POST today/plan", "GET today/rules", "PUT today/rules", "GET today/notify", "PATCH today/notify",
  "POST today/device", "DELETE today/device", "GET today/devices", "DELETE today/devices",
  // (Mail on Your Day, stage 1: Today's Hide on a booking from Mail; stage 3: its Put back)
  "POST today/mail/hide",
  "POST today/mail/unhide",
];
const SHARED = {
  "functions/_sites.js": { todayOrigin: "env, request", todayLinks: "env, request", cfOf: "request" },
  "functions/_handback.js": { takeHandback: "env, request, app, b, { limitKey, max = 30 } = {}" },
  "functions/_today.js": {
    tddb: "env", CARDS: isList(["weather", "chat", "fitness", "markets", "mail"]), LINES: isList(["weather", "chat", "fitness", "markets"]),
    todayPrefs: "env, userId", savePrefs: "env, userId, { order, hidden }", saveMorning: "env, userId, { on, at, lines, tz }", morningTz: "u, row",
    deviceHash: "endpoint", todayDevices: "env, userId", addDevice: "env, u, sub", moveDevice: "env, u, { sub, was }", removeDevice: "env, userId, endpoint",
    deviceOk: "env, endpoint", deviceGone: "env, endpoint", deviceFailed: "env, endpoint", tidyDevices: "env",
    morningCandidates: "env", claimMorning: "env, userId, day, was", releaseMorning: "env, userId, day, was", keepLast: "env, userId, { title, lines, out, at }",
    morningUsers: "env", dropToday: "env, userId", todayExport: "env, userId",
  },
  "functions/_todayapp.js": {
    // (every Today route under today/, so each has Today's appKey and Origin check)
    TODAY_ROUTES: (v, at) => {
      assert.ok(v && typeof v === "object" && !Array.isArray(v), `${at}: an object`);
      for (const [k, f] of Object.entries(v)) { assert.match(k, /^(GET|POST|PUT|PATCH|DELETE) today\/[a-z/-]+$/, `${at}: ${k}`); assert.equal(typeof f, "function", `${at}: ${k}`); }
      // (and exactly these: Today's own, and Today First's, each of which its IFL Worker's ROUTES names)
      assert.deepEqual(Object.keys(v).sort(), [...TODAY_ROUTE_KEYS].sort(), `${at}: the routes`);
    },
    todayBuild: "env", firstMorningAt: "env, u",
  },
  "functions/_todaycards.js": {
    CARD_KEYS: isList(["weather", "chat", "fitness", "markets"]),
    cardsFor: 'env, u, { only = CARD_KEYS, t = Date.now(), request = null, purpose = "page", tz = "Europe/London", links, memo = null } = {}',
    cardsMemo: (v, at) => { assert.equal(typeof v?.get, "function", `${at}.get`); assert.equal(typeof v?.set, "function", `${at}.set`); assert.ok(v.get.length >= 1 && v.set.length >= 2, `${at}: get(userId), set(userId, answer)`); },
    avatarFor: "env, viewerId, id", localDay: "tz, t",
  },
  "functions/_todaywx.js": { weatherCard: "env, u, ctx", skyFor: "wx, now" },
  "functions/_todaychat.js": {
    chatCard: "env, u, ctx",
    CHAT_COLUMNS: (v, at) => assert.ok(Array.isArray(v) && v.length && v.every((c) => typeof c === "string"), `${at}: a list of columns`),
  },
  "functions/_todayfit.js": { fitnessCard: "env, u, ctx" },
  "functions/_todaymkt.js": { marketsCard: "env, u, ctx" },
  "functions/_todaymorning.js": {
    morningLines: "cards, { names, tz, t, lines }", composeMorning: "env, u, row, t, { memo, cards } = {}", previewMorning: "env, u, row, t, { cards } = {}",
    sendMorningNow: "env, u, { endpoint }", morningTick: "env, t = Date.now()", nextAt: "tz, mins, t",
  },
  // (Send to a friend's: functions/_share.js, _fitshare.js, and the parts of Today's, Weather's and Fitness's it shares)
  "functions/_share.js": {
    liveMiss: "env, userId",
    SHARE_ROUTES: (v, at) => assert.deepEqual(Object.keys(v || {}).sort(), ["GET my-card", "GET together", "POST card-now", "POST fit-offer", "POST fit-share", "POST share-rank"], at),
  },
  "functions/_fitshare.js": {
    shareFor: "env, userId, { day, tz, sport }", dropShare: "env, userId, id", doneIn: "env, userId, start, end", fitNowMany: "env, shares, asker",
    fitNow: "env, { share, asker }", addOffer: "env, userId, offer", offersFor: "env, userId", answerOffer: "env, userId, id, answer",
    sharesOf: "env, userId", offersOf: "env, userId", dropShares: "env, userId",
    // (Today First's, spec §9.3: Today's own rides, moved and taken; an invite's pending row made a plan by the friend's Yes;
    // the waiting rows' figures)
    donesIn: "env, userId, start, end", addTodayOffer: "env, uid, o", setOfferTimes: "env, uid, id, start, stop", takeOffer: "env, uid, id",
    promoteOffer: "env, inviterId, re, answererId, start, stop",
    // (Undo's guarded restores as statements for the caller's own batch; the tables made before a caller's own SQL)
    setOfferTimesQ: "env, uid, id, start, stop", answerOfferQ: "env, userId, id, answer", offersReady: "env",
  },
  "functions/_fitwx.js": { hoursAt: "env, lat, lon", rideWeather: "env, userId, request", pastWet: "env, lat, lon, t" },
  "functions/_todaywx.js+": { cellNow: "env, lat, lon, t", weatherSend: "env, place, t" },
  "functions/_wxpush.js": { COST_FULL: (v, at) => assert.equal(v, 7, at), OM_KEEP: (v, at) => assert.equal(v, 500, at) },
  "functions/_fittoday.js": { cleanSnapshot: "b", setSnapshot: "env, userId, b", snapshotOf: "env, userId" },
  "functions/_markets.js": {
    dayIn: "tz, t", dividends: "env, symbol, opt", yearOf: "env, symbol, opt", nextDividend: "items, t = Date.now()", marketState: "q, t = Date.now()",
    shutToday: "held, t = Date.now()", moneySaid: "v, cur", andSaid: "list",
  },
  // (Today First's: the day, phase by phase; Coming Up; a ride's weather; acts and rules; notifications from You)
  "functions/_todayphase.js": { phaseOf: "t, tz, inputs" },
  "functions/_todayday.js": { dayInputs: "env, u, t, tz, cards", dayFor: "env, u, t, cards, { request, tz } = {}" },
  "functions/_todaycoming.js": { upcomingFor: "cards, extra, t" },
  "functions/_todayride.js": { rideWx: "env, u, ride, t" },
  "functions/_todayacts.js": {
    planDay: "env, u, t, deps = {}", actTake: "env, u, { id }, { t } = {}", actUndo: "env, u, { id }, { t } = {}",
    rulesGet: "env, u, { t } = {}", rulesPut: "env, u, { rule, level }, { t } = {}",
    actsFor: "env, userId, day", planned: "env, userId, day", ruleLevel: "env, userId, rule",
  },
  "functions/_todaynotify.js": { notifyGet: "env, u", notifyPatch: "env, u, body" },
  // (every app's notifications through one device; holds while riding; times agreed in Chat; ride times; sign-ins)
  "functions/_devices.js": {
    deviceAdd: "env, u, body, { request } = {}", deviceDrop: "env, u, body", devicesList: "env, u, { device } = {}, { request } = {}", devicesStop: "env, u, { id }",
    addEverywhere: "env, u, sub, { fan } = {}", moveEverywhere: "env, u, was, sub", dropEverywhere: "env, endpoint", otherDevices: "env, u", stopDevice: "env, u, id",
  },
  "functions/_busy.js": { busyMap: "D, userIds, t", busyNow: "env, userId, t", heldCount: "env, userId, since", heldAdd: "env, userId, n" },
  "functions/_times.js": {
    timesFor: "env, userId, from, to", timesAround: "env, userId, t, ms", timesExport: "env, userId", dropTimes: "env, userId",
    addTime: "env, u, row", promoteTime: "env",
  },
  "functions/_fittimes.js": {
    timeFor: "env, userId, day", timesOf: "env, userId, fromDay, toDay", setTime: "env, userId, row", dropTime: "env, userId, day",
    setTimeQ: "env, userId, row", dropTimeQ: "env, userId, day", timesReady: "env",
    EXPLICIT_OFFER: (v, at) => assert.equal(v, "o.state = 'yes' AND (o.role IN ('asked','answered') OR o.taken = 1)", at),
    explicitRide: (v, at) => {
      assert.equal(typeof v, "function", at);
      assert.ok(v({ source: "set" }) && v({ state: "yes", role: "asked" }) && v({ state: "yes", role: "answered" }) && v({ state: "yes", role: "today", taken: 1 }), `${at}: an explicit ride`);
      assert.ok(!v({ state: "yes", role: "today", taken: 0 }) && !v({ state: "new", role: "asked" }) && !v({ state: "pending", role: "asked" }), `${at}: not an explicit ride`);
    },
  },
  "functions/_sessions.js": {
    SESSION_COLUMNS: isList({ pg_handback: "session", pg_handoff: "session", pg_push: "session", pg_hops: "session", pg_qrsign: "session", td_push: "session", mk_push: "session", fx_push: "session", fx_ride_push: "session", wx_devs: "sess" }),
    repointSession: "D, from, to",
  },
  // (the Worker calls one of these for the scheduler's turn)
  "functions/api/today/[[path]].js": { "onRequest*": (m, at) => assert.ok(Object.keys(m).some((k) => /^onRequest(Post)?$/.test(k) && typeof m[k] === "function"), `${at}: an onRequest or onRequestPost`) },
};
const takes = (params) => new Function(params, "").length;

for (const [file, names] of Object.entries(SHARED)) {
  test(`${file}: every name Today's parts share is exported, each function taking at least the arguments it's listed with`, async () => {
    const m = await import(new URL(file.replace(/\+$/, ""), ROOT).href), wrong = [];
    for (const [name, want] of Object.entries(names)) {
      const at = `${file} ${name}`;
      try {
        if (name.endsWith("*")) { want(m, at); continue; }
        assert.ok(name in m, `${at}: not exported`);
        if (typeof want === "function") { want(m[name], at); continue; }
        assert.equal(typeof m[name], "function", `${at}: not a function`);
        assert.ok(m[name].length >= takes(want), `${at}(${want}): takes ${m[name].length} argument(s), not ${takes(want)}`);
      } catch (e) { wrong.push(e.message.split("\n")[0]); }
    }
    assert.deepEqual(wrong, []);
  });
}
