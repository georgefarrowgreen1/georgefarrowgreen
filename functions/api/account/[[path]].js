import { schemaContext } from "../../_schema.js";
import { appearanceOf, PALETTES } from "../../_appearance.js";
import { publicApp } from "../../_canonical.js";
// The account's own API, for its page at account.inflite.ai (functions/_acctapp.js), and only there:
//   GET  /api/account/me              who's signed in: the profile, email, passkeys, signed-in devices, preferences, the apps
//   (signing in and out, and the profile: functions/_accountapi.js)
//   POST /api/account/reauth          showing it's you again (password or passkey), for the few things that need it
//   POST /api/account/password/vault  the password-locked key, for the password's proof (to lock it anew with a new one)
//   POST /api/account/password        a new password: its proof, and the key locked with it
//   POST /api/account/password/checked  the password's been checked against data breaches (with its proof), and how it went
//   GET  /api/account/pwned           Pwned Passwords, by the first 5 characters of a hash (as Chat asks)
//   POST /api/account/passkeys/options, passkeys, passkeys/vault, passkeys/remove, passkeys/rename
//   POST /api/account/devices/end     signing out a device, all the others, or those unused for 90 days
//   GET  /api/account/activity        what's happened to the account in the last 30 days (functions/_activity.js)
//   POST /api/account/email/confirm-send, email/confirm      confirming the email (a link to it)
//   POST /api/account/email/change, email/change-confirm, email/cancel   a new email (a link to it, a word to the old)
//   PUT  /api/account/prefs           appearance and units, for every app on the site that has them; and Chat's and
//                                     Weather's emails
//   POST /api/account/export          everything kept with the account that can be read, as a file
//   POST /api/account/delete          the account deleted, everywhere, in 7 days unless it's kept
//   POST /api/account/delete/cancel, delete/keep              keeping it (signed in here, or the email's link)
//   POST /api/account/secure          "This wasn't me", from an email about a change: every device out, a reset link sent
//   POST /api/account/email/undo      a new email undone, from the old address's link (7 days): put back, a reset link sent
//   POST /api/account/handoff         signed in by a code from Chat (good once, for a minute): to edit your profile
//   POST /api/account/handback        a sign-in made here for an app that sent you here, handed back to it: a code (good
//                                     once, for two minutes, and only in the tab that asked: functions/_handback.js)
//   POST /api/account/password/upgrade  an account from before Argon2id, signed in to with its password: stretched anew
//   GET  /api/account/apps/today-build  InFlite Today's version, for its About sheet (asked of inflite.ai only then)
//   (Mail's and InFlite Today's, asked by their servers: functions/_mailapp.js, functions/_todayapp.js; and InFlite 2's,
//   gen2/*, by its own with its key: functions/_gen2.js)
//   POST /api/account/join            can an account be made (with this invite, or by anyone on a test server)
//   GET  /api/account/handle?h=       is a handle free (and what's near it that is)
//   POST /api/account/signup          a new account: its key pair made, and locked with the password, in the browser
//   POST /api/account/reset/request, reset/check, reset/complete   a forgotten password (a link to the email)
// Accounts are made, signed in to, and forgotten passwords reset, here and only here (functions/_join.js,
// functions/_handback.js): no app does any of them itself.
// It acts only with the site's cookie (functions/_account.js), and only from the page's own address. What could hurt if
// someone had only your sign-in (a passkey added, a device signed out, a new email, your data, the account deleted)
// needs you to have shown it's you in the last 10 minutes, as in Chat; a new password needs the old one.
import { HttpError, logError, db, limit, clientIp, requireFresh, FRESH, newChallenge, passkeySites, rpOf, newRpFor, checkClientData, checkRegistration, verifyAssertion, b64url, fromB64url, deviceOf, EMAIL_RE, randomToken, hex, sha256, DAY, issueSession, OTHERS, othersOf, pace } from "../../_pigeon.js";
import { linkOrigin, emailReady, SITE } from "../../_email.js";
import { cookieUser, withCookie, withoutSession, sameOrigin, withSession, withKnown, accountMail, markWrote, whereFrom, secureButton, oneLink, recoveryLink } from "../../_account.js";
import { accountRoutes, json, body, signedIn, route } from "../../_accountapi.js";
import { wrapRoute } from "../../_routes.js";
import { proofHash, proofOk, lockVault, openVault } from "../../_atrest.js";
import { isAccount, isAuth } from "../../_acctapp.js";
import { siteOf } from "../../_sites.js";
import { wxdb, devicesOf, unitsForAccount } from "../../_wxpush.js";
import { setMail, changeNotify } from "../../_wxacct.js";
import { logEvent, activityOf, providerOf } from "../../_activity.js";
import { prefsOf, savePrefs, pushTo, chatEmails, setChatEmails, EMAIL_KINDS } from "../../_notify.js";
import { morningOf, setMorningFor } from "../../_fitpush.js";
import { alertsOf, setAlertsOff, setAlert as setMarketAlert, marketsOf, setWrap, holdings as marketHoldings, isaOf, mkdb } from "../../_markets.js";
import { cashHoldings } from "../../_marketcash.js";
import { inviteState, handleFree, makeAccount, requestReset, checkReset, completeReset, checkNewSecret } from "../../_join.js";
import { prepareReset, RESET_TTL_EMAIL, transferSession } from "../../_pigeon.js";
import { makeHandback } from "../../_handback.js";
import { MAIL_ROUTES } from "../../_mailapp.js";
import { TODAY_ROUTES, todayBuild, firstMorningAt } from "../../_todayapp.js";
import {SECURITY_ROUTES} from '../../_security-app.js';
import {exportSecurity,consumeConfirmation} from '../../_security-store.js';
import {confirmation as securityConfirmation} from '../../_security-service.js';
import { ORGANISE_ROUTES } from '../../_organiseapp.js';
import { GEN2_ROUTES } from "../../_gen2.js";
import { HIVE_RIDE_ROUTES } from '../../_hive-ride-app.js';
import { canonicalHiveAccountPath } from '../../_hive-compat.js';
import { streamOrganiseExport } from '../../_organise400.js';
import { SYSTEM_ROUTES } from "../../_systemapp.js";
import {exportLife} from '../../_life410.js';
import { exportSystem } from "../../_system350.js";
import { FILES_ROUTES } from "../../_filesapp.js";
import { exportFiles } from "../../_files.js";
import { WORKSPACE_ROUTES } from "../../_workspacesapp.js";
import {readContinuity} from "../../_continuity.js";
import { exportWorkspaces } from "../../_workspaces.js";
import { todayPrefs, todayDevices, saveMorning, todayExport } from "../../_today.js";
import { snapshotOf } from "../../_fittoday.js";
import { avatarKey } from "../../_profile.js";
import { sharesOf, offersOf } from "../../_fitshare.js";
import {trainingRecords} from "../../_fitrhythm2.js";
import { astraRoad } from "../../_astra-road.js";
import { astraSetup } from "../../_astra-setup.js";
import { exportSocialData } from "../../_fit-social.js";
import { exportRouteData } from "../../_fitroutes.js";
import { timesExport as fitnessTimes } from "../../_fittimes.js";
import { fitnessOf, kept as fitnessKept, activities as fitnessActs, nightsKept as fitnessNights, olderActs as fitnessOlder, saveState as fitnessSave, activityFile as fitnessFile, activityReviews, dropFrom as fitnessDrop, fitdb } from "../../_fitness.js";
import { connect as garminConnect, disconnect as garminOff, garminOf, allHistory as garminAll } from "../../_garmin.js";
import { connectUrl as stravaUrl, disconnectStrava, stravaOf, stravaAll } from "../../_strava.js";
import { newKey as healthKey, forget as healthOff, healthOf } from "../../_health.js";
import { ADMIN_ROUTES, adminOf, setPrivacy, setChatPrefs } from "../pigeon/[[path]].js";

const STALE = 90 * DAY, GRACE = 7 * DAY, CONFIRM_TTL = 7 * DAY, CHANGE_TTL = 2 * DAY;
import { settingsRoutes, WEATHER_UNITS as UNITS } from "../../_settings.js";

// Weather's record for the account: { ver, data } (nothing yet: version 0)
async function weatherOf(env, userId) {
  const r = await (await wxdb(env)).prepare("SELECT data, ver FROM wx_accts WHERE user_id = ?").bind(userId).first().catch(() => null);
  let data = null; try { data = r ? JSON.parse(r.data) : null; } catch (_) {}
  return { ver: r?.ver || 0, data };
}
// A change to Weather's settings as the account keeps them (functions/_wxacct.js), from the version kept, tried again on
// one made meanwhile on a device; Weather takes it up as it next comes into step. New units: every device's notifications
// say them from now on.
async function setWeather(env, userId, set) {
  const D = await wxdb(env);
  for (let i = 0; i < 3; i++) {
    const wx = await weatherOf(env, userId), data = wx.data || { places: [], settings: {}, notify: { places: [], brief: null, briefAt: "07:00" } };
    data.settings = { ...(data.settings || {}), ...set };
    const r = wx.ver === 0
      ? await D.prepare("INSERT INTO wx_accts (user_id, data, ver, updated) VALUES (?1, ?2, 1, ?3) ON CONFLICT(user_id) DO NOTHING").bind(userId, JSON.stringify(data), Date.now()).run()
      : await D.prepare("UPDATE wx_accts SET data = ?2, ver = ver + 1, updated = ?3 WHERE user_id = ?1 AND ver = ?4").bind(userId, JSON.stringify(data), Date.now(), wx.ver).run();
    if (r.meta?.changes) break;
    if (i === 2) throw new HttpError(409, "Weather was changing that on another device. Try again.");
  }
  if (Object.keys(set).some((k) => k in UNITS)) await unitsForAccount(env, userId, (await weatherOf(env, userId)).data?.settings || {});
}
// Weather's settings that are the account's, besides its units (on the page's Units): its commute, and whether its
// forecast is tuned for where you are
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
async function weatherSettings(env, u) {
  const s = (await weatherOf(env, u.id)).data?.settings || {}, c = s.commute || {};
  return { commute: { on: !!c.on, am: HHMM.test(c.am || "") ? c.am : "08:00", pm: HHMM.test(c.pm || "") ? c.pm : "17:30" }, tune: s.tune !== false };
}
// Weather's emails: { warn, brief (each on or off), warnFor (the places with warnings on), briefFor (the briefing's place),
// briefAt }
function weatherMail(n) {
  const e = n?.email || {};
  return { warn: !!e.warn, brief: !!e.brief, warnFor: (n?.places || []).filter((p) => p.warn).map((p) => String(p.name || "")).slice(0, 12),
    briefFor: n?.brief ? String(n.brief.name || "") : null, briefAt: n?.briefAt || "07:00" };
}
// What Chat keeps of yours, as how many (its letters can't be read here, nor anywhere but your own phones): friends,
// groups, pigeons sent (as its log counts them: one to one, each of a group pigeon's, and those whose messages have gone
// after a month), and places in your passport. (Letters only: instant messages aren't pigeons)
const SENT = `(SELECT COUNT(*) FROM pg_msgs WHERE sender = ?1 AND instant IS NULL) + (SELECT COUNT(*) FROM pg_gdeliv d JOIN pg_gmsgs m ON m.id = d.msg_id WHERE m.sender = ?1 AND m.instant IS NULL)
  + (SELECT COUNT(*) FROM pg_flights WHERE sender = ?1)`;
// (and had: those that have landed, as its log counts them; ?2 is now)
const HAD = `(SELECT COUNT(*) FROM pg_msgs WHERE recipient = ?1 AND deliver_at <= ?2 AND lost_at IS NULL AND instant IS NULL)
  + (SELECT COUNT(*) FROM pg_gdeliv d JOIN pg_gmsgs m ON m.id = d.msg_id WHERE d.user_id = ?1 AND d.deliver_at <= ?2 AND d.lost_at IS NULL AND m.instant IS NULL)
  + (SELECT COUNT(*) FROM pg_flights WHERE recipient = ?1 AND deliver_at <= ?2 AND lost_at IS NULL)`;
async function inflightOf(D, id) {
  const r = await D.prepare(`SELECT
      (SELECT COUNT(*) FROM pg_links WHERE (a = ?1 OR b = ?1) AND status = 'ok') AS friends,
      (SELECT COUNT(*) FROM pg_group_members WHERE user_id = ?1) AS groups,
      ${SENT} AS sent,
      (SELECT COUNT(*) FROM pg_passport WHERE user_id = ?1) AS places,
      (SELECT pigeons FROM pg_users WHERE id = ?1) AS pigeons`).bind(id).first().catch(() => null);
  return { friends: r?.friends || 0, groups: r?.groups || 0, sent: r?.sent || 0, places: r?.places || 0, pigeons: r?.pigeons !== 0 };
}
// What each app keeps of yours, in a line, for the site's home page (functions/api/me): Chat's friends and pigeons
// sent, Weather's places and whether it sends you anything, Fitness's activities and whether you're on a plan (null for
// an app the account hasn't used)
export async function appFigures(env, id) {
  const [inflight, wx, fx, mk] = await Promise.all([inflightOf(await db(env), id), weatherOf(env, id), fitnessOf(env, id), marketsOf(env, id).catch(() => ({ holdings: 0 }))]);
  const places = Array.isArray(wx.data?.places) ? wx.data.places.length : 0, n = wx.data?.notify;
  return {
    inflight: inflight.friends || inflight.sent ? { friends: inflight.friends, sent: inflight.sent, pigeons: inflight.pigeons } : null,
    weather: places ? { places, alerts: !!((n?.places || []).length || n?.brief) } : null,
    fitness: fx.activities || fx.plan ? { activities: fx.activities, plan: !!fx.plan } : null,
    markets: mk.holdings ? { holdings: mk.holdings, owned: mk.owned || 0 } : null,
  };
}
// The account as its page shows it (one being deleted: only that, and who)
async function view(env, u) {
  if (u.delete_at) return { signedIn: true, deleting: true, deleteAt: u.delete_at, id: u.id, name: u.name, handle: u.handle, photoAt: u.avatar_at || null };
  const D = await db(env), t = Date.now();
  const [{ results: pks }, { results: ss }, wx, inflight, last, admin, fitness, markets, today] = await Promise.all([
    D.prepare("SELECT id, label, provider, created_at, used_at, vault IS NOT NULL AS messages, rp FROM pg_passkeys WHERE user_id = ? ORDER BY created_at").bind(u.id).all(),
    D.prepare(`SELECT hash, label, place, apps, home, created_at, MAX(seen_at, COALESCE((SELECT MAX(c.seen_at) FROM pg_sessions c WHERE c.parent = s.hash), 0)) AS seen_at
      FROM pg_sessions s WHERE user_id = ? AND parent IS NULL ORDER BY hash = ? DESC, seen_at DESC`).bind(u.id, u.parent || u.sessionHash).all(),
    weatherOf(env, u.id),
    inflightOf(D, u.id),
    D.prepare("SELECT MAX(at) AS at FROM pg_events WHERE user_id = ?").bind(u.id).first().catch(() => null),
    adminOf(env).catch(() => null),
    fitnessOf(env, u.id),
    marketsOf(env, u.id).catch(() => ({ holdings: 0 })),
    todayPrefs(env, u.id).catch(() => null),
  ]);
  const s = wx.data?.settings || {}, units = Object.fromEntries(Object.entries(UNITS).filter(([k, ok]) => ok.includes(s[k])).map(([k]) => [k, s[k]]));
  return {
    signedIn: true, id: u.id, name: u.name, handle: u.handle, email: u.email, emailOk: !!u.email_ok, photoAt: u.avatar_at || null, since: u.created_at,
    // (the card's poster: its own larger copy, if one's been sent, and the point of it that stays in view)
    poster: u.avatar_at ? { at: u.poster_at || null, focus: u.poster_focus || "50 50" } : null,
    emailNew: u.email_new && t - (u.email_new_at || 0) < CHANGE_TTL ? u.email_new : null,
    // (when the last confirm link went, so the page says one's on its way rather than offering one: a new one stops it working)
    emailSentAt: u.email_ok ? null : u.email_sent || null,
    fresh: t - (u.authAt || 0) < FRESH, salt: u.salt,
    // (a sign-in an app handed over to this browser, signed in to nothing: this page's alone until it's shown it's you)
    handed: !!u.handed,
    // (setAt: when it was last made, changed or reset; null for one set before that was kept, and not since)
    password: { checkedAt: u.pw_checked_at || null, leaked: u.pw_checked_at ? !!u.pw_leaked : null, setAt: u.pw_at || null },
    // (messages: it has its own locked copy of the key to Chat's messages, so it opens them on a new phone by itself)
    passkeys: pks.map((p) => ({ id: p.id, label: p.label || "Passkey", provider: p.provider || null, createdAt: p.created_at, usedAt: p.used_at || null, messages: !!p.messages, rp: rpOf(p, null, env) })),
    // (each named by the one app it's used in, where that's so: a Home Screen app on an iPhone is a sign-in of its own;
    // otherwise by its browser (the account's page too, unless it's on the Home Screen); this one being the app's
    // sign-in an account page opened from an app came from)
    devices: ss.map((x) => {
      const here = x.hash === (u.parent || u.sessionHash), [kind, browser] = String(x.label || "").split(" · ");
      const apps = String(x.apps || "").split(",").filter(Boolean), app = apps.length === 1 && (["weather", "inflight", "fitness", "markets", "today"].includes(apps[0]) || x.home === apps[0]) ? apps[0] : null;
      return { id: x.hash.slice(0, 16), label: x.label || "A phone or browser", kind: kind || null, browser: browser || null, app, place: x.place || null,
        since: x.created_at, seenAt: x.seen_at, current: here, stale: !here && t - x.seen_at > STALE };
    }),
    // (and Quiet Hours, every app's, for the row that says them, before Notifications has been opened)
    prefs: { ...appearanceOf(u), units: Object.keys(units).length ? units : null,
      quiet: ((n) => ({ on: !!n.quiet, from: n.quietFrom, to: n.quietTo }))(prefsOf(u)) },
    // (the emails each app sends: the account's, about signing in and its security, always; Chat's, as it has them;
    // Weather's warnings and briefing, each on or off, and for which places and when, as its Notifications have them)
    emails: { inflight: !!u.notify_email, weather: weatherMail(wx.data?.notify) },
    lastActivity: last?.at || null,
    // (the site's admin, on this page: only the linked account, and only with a passkey on it: functions/api/pigeon)
    admin: admin?.id === u.id ? { ready: pks.length > 0 } : null,
    // (what each app keeps of yours, for its sheet: Weather's places (the first few by name) and notifications; Chat's counts)
    apps: {
      weather: { places: Array.isArray(wx.data?.places) ? wx.data.places.length : 0, placeNames: (wx.data?.places || []).slice(0, 8).map((p) => String(p.name || "")),
        notify: { places: (wx.data?.notify?.places || []).length, brief: !!wx.data?.notify?.brief } },
      inflight,
      fitness,
      markets,
      // (InFlite Today's cards, in the account's order, and its morning notification: what's kept here, never its
      // version, which is asked of inflite.ai only as its About sheet opens: GET apps/today-build)
      today: { order: today?.cards.order || [], hidden: today?.cards.hidden || [], morning: { on: !!today?.m_on, at: today?.m_at ?? 420 } },
    },
  };
}
// Chat's settings that are the account's rather than a phone's, for its page here: which notifications, how they
// read on the lock screen, quiet hours and email; who sees what; and who's blocked (pushes on or off, its lock and the
// like are each phone's, in the app)
// ---- Notifications, every app's, in one place (the account's Notifications page): Quiet Hours (the account's, which
// every app keeps to: Chat's own rules, functions/_notify.js), and each app's, as each keeps them: Chat's kinds, how
// they read on the lock screen and its emails; Weather's places and what each tells you, its briefing, its roof and its
// emails (functions/_wxacct.js changeNotify); Fitness's morning reminder (functions/_fitpush.js); Mail's are Mail's own,
// asked of it from the page (the admin's alone). Each app's devices are each its own: how many it's on, said ----
const CHAT_KINDS = ["messages", "landed", "takeoff", "rerouted", "lost", "delays", "requests", "accepted", "reactions", "moments", "streaks", "weekly"];
const near = (a, b) => a && b && Math.abs(a.lat - b.lat) < 0.006 && Math.abs(a.lon - b.lon) < 0.006;
export async function notifySettings(env, u) {
  const D = await db(env), p = prefsOf(u), wx = (await weatherOf(env, u.id)).data || {}, n = wx.notify || {}, solar = wx.settings?.solar;
  const none = (x, v) => x.catch(() => v);
  const [chatOn, wxOn, fm, admin, mk, td, tdOn] = await Promise.all([
    none(D.prepare("SELECT COUNT(*) AS n FROM pg_push WHERE user_id = ?").bind(u.id).first().then((r) => r?.n || 0), 0),
    none(devicesOf(env, u.id).then((d) => d.length), 0),
    none(morningOf(env, u.id), { on: true, at: null, phones: 0 }),
    none(adminOf(env), null),
    none(alertsOf(env, u.id), { on: 0, off: false, alerts: [] }),
    none(todayPrefs(env, u.id), null),
    none(todayDevices(env, u.id).then((d) => d.length), 0)]);
  const places = (wx.places || []).map((x) => { const on = (n.places || []).find((q) => near(q, x)); return { name: x.name, lat: x.lat, lon: x.lon, rain: !!on?.rain, warn: !!on?.warn }; });
  // (one with notifications on that's no longer saved: still said, so it can be turned off)
  for (const q of n.places || []) if (!places.some((x) => near(q, x))) places.push({ name: q.name, lat: q.lat, lon: q.lon, rain: !!q.rain, warn: !!q.warn });
  const zones = Array.isArray(solar?.zones) ? solar.zones.length : solar?.on ? 1 : 0;
  return {
    quiet: { on: !!p.quiet, from: p.quietFrom, to: p.quietTo, tz: p.tz },
    emailOk: !!u.email_ok,
    // (Chat's emails: on at all, and each kind (the account's Emails page))
    chat: { on: chatOn, kinds: Object.fromEntries(CHAT_KINDS.map((k) => [k, !!p[k]])), names: !!p.names, email: !!u.notify_email, emails: chatEmails(u, p), pigeons: !!u.pigeons },
    // (the account's own that can be turned off: a problem you reported, fixed)
    account: { fixed: p.eFixed !== false },
    weather: { on: wxOn, places, brief: n.brief ? { name: n.brief.name, lat: n.brief.lat, lon: n.brief.lon } : null, briefAt: n.briefAt || "07:00",
      email: { warn: !!n.email?.warn, brief: !!n.email?.brief }, solar: zones ? { alert: !!solar.alert, zones } : null },
    fitness: { on: fm.phones, morning: fm.on, at: fm.at },
    // (Markets's price alerts: on for each holding chosen on its page there; all off here)
    markets: mk,
    mail: admin?.id === u.id ? {} : null,
    // (InFlite Today's morning notification: on or off, its time, the devices it's on, and its lines, which are chosen in
    // Today itself)
    today: { on: !!td?.m_on, at: td?.m_at ?? 420, devices: tdOn, lines: Object.fromEntries(["weather", "fitness", "chat", "markets"].map((k) => [k, td?.m_lines?.[k] !== false])) },
  };
}
export async function setNotify(env, u, b) {
  const D = await db(env);
  if (b.quiet !== undefined) {
    const q = b.quiet && typeof b.quiet === "object" ? b.quiet : null;
    if (!q) throw new HttpError(400, "Bad request.");
    await savePrefs(D, u.id, { ...(q.on !== undefined ? { quiet: !!q.on } : {}), ...(q.from !== undefined ? { quietFrom: q.from } : {}), ...(q.to !== undefined ? { quietTo: q.to } : {}), ...(q.tz ? { tz: q.tz } : {}) });
  }
  if (b.chat !== undefined) {
    const c = b.chat && typeof b.chat === "object" ? b.chat : {}, set = {};
    for (const k of [...CHAT_KINDS, "names"]) if (c[k] !== undefined) { if (typeof c[k] !== "boolean") throw new HttpError(400, "Choose on or off."); set[k] = c[k]; }
    if (Object.keys(set).length) await savePrefs(D, u.id, set);
    // (its emails: all at once (email), or each kind (emails: { messages, landed, requests, weekly }))
    if (c.email !== undefined) {
      if (typeof c.email !== "boolean") throw new HttpError(400, "Choose on or off.");
      await setChatEmails(D, { ...u, ...(await D.prepare("SELECT notify_email, notify_prefs FROM pg_users WHERE id = ?").bind(u.id).first()) }, Object.fromEntries(EMAIL_KINDS.map((k) => [k, c.email])));
    }
    if (c.emails !== undefined) {
      const e = c.emails && typeof c.emails === "object" ? c.emails : null;
      if (!e || Object.entries(e).some(([k, v]) => !EMAIL_KINDS.includes(k) || typeof v !== "boolean")) throw new HttpError(400, "Choose on or off.");
      await setChatEmails(D, { ...u, ...(await D.prepare("SELECT notify_email, notify_prefs FROM pg_users WHERE id = ?").bind(u.id).first()) }, e);
    }
  }
  if (b.weather !== undefined) {
    const w = b.weather && typeof b.weather === "object" ? b.weather : {};
    const spot = (x) => (x && typeof x === "object" && typeof x.lat === "number" && typeof x.lon === "number" ? { lat: x.lat, lon: x.lon, name: String(x.name || "").slice(0, 60) } : null);
    if (w.place !== undefined && !spot(w.place)) throw new HttpError(400, "Bad place.");
    if (w.brief && !spot(w.brief)) throw new HttpError(400, "Bad place.");
    if (w.briefAt !== undefined && !HHMM.test(w.briefAt)) throw new HttpError(400, "Choose a time.");
    await changeNotify(env, u.id, (d) => {
      const n = { places: [], briefAt: "07:00", ...(d.notify || {}) }, out = {};
      // (a place: what it tells you, each on or off; its other choice as it was)
      if (w.place) {
        const at = spot(w.place), was = (n.places || []).find((q) => near(q, at)) || { ...at, rain: false, warn: false };
        const now = { ...was, ...at, rain: w.place.rain !== undefined ? !!w.place.rain : !!was.rain, warn: w.place.warn !== undefined ? !!w.place.warn : !!was.warn };
        n.places = [...(n.places || []).filter((q) => !near(q, at)), now];
      }
      if (w.brief !== undefined) n.brief = w.brief ? spot(w.brief) : null;
      if (w.briefAt !== undefined) n.briefAt = w.briefAt;
      if (w.email && typeof w.email === "object") n.email = { ...(n.email || {}), ...Object.fromEntries(["warn", "brief"].filter((k) => typeof w.email[k] === "boolean").map((k) => [k, w.email[k]])) };
      out.notify = n;
      if (typeof w.solar === "boolean" && d.settings?.solar) out.settings = { ...d.settings, solar: { ...d.settings.solar, alert: w.solar } };
      return out;
    });
  }
  if (b.account !== undefined) {
    const a = b.account && typeof b.account === "object" ? b.account : {};
    if (a.fixed !== undefined) { if (typeof a.fixed !== "boolean") throw new HttpError(400, "Choose on or off."); await savePrefs(D, u.id, { eFixed: a.fixed }); }
  }
  if (b.fitness !== undefined) {
    const f = b.fitness && typeof b.fitness === "object" ? b.fitness : {};
    await setMorningFor(env, u.id, { ...(f.morning !== undefined ? { on: !!f.morning } : {}), ...(f.at !== undefined ? { at: f.at } : {}) });
  }
  if (b.markets !== undefined) {
    const m = b.markets && typeof b.markets === "object" ? b.markets : {};
    if (m.alerts !== undefined) { if (typeof m.alerts !== "boolean") throw new HttpError(400, "Choose on or off."); await setAlertsOff(env, u.id, !m.alerts); }
    // (one holding's alert off: it's turned on again from its page in Markets)
    if (m.off !== undefined) await setMarketAlert(env, u.id, m.off, false);
    if (m.wrap !== undefined) { if (typeof m.wrap !== "boolean") throw new HttpError(400, "Choose on or off."); await setWrap(env, u.id, m.wrap); }
  }
  // InFlite Today's morning notification: on or off, and its time (minutes after midnight); turned on for the first
  // time, at the time Weather's briefing or Fitness's reminder already comes, unless one's chosen (as Today's own
  // Morning section does it: functions/_todayapp.js). tz: this browser's zone, used where the account hasn't one of its
  // own (Quiet Hours')
  if (b.today !== undefined) {
    const d = b.today && typeof b.today === "object" ? b.today : null;
    if (!d) throw new HttpError(400, "Bad request.");
    let at = d.at;
    if (d.on === true && at === undefined) {
      // (never turned on yet: no row, or one only Today's Edit has made)
      const r = await todayPrefs(env, u.id);
      if (r.updated == null || (!r.m_on && r.m_at === 420 && r.m_tz == null && r.m_sent == null && r.m_last == null)) at = await firstMorningAt(env, u);
    }
    await saveMorning(env, u.id, { on: d.on, at, tz: typeof d.tz === "string" ? d.tz : undefined });
  }
}

async function inflightSettings(env, u) {
  const { results } = await (await db(env)).prepare(`SELECT p.id, p.handle, p.name FROM pg_links l JOIN pg_users p ON p.id = l.b
    WHERE l.a = ? AND l.status = 'blocked' ORDER BY p.name COLLATE NOCASE`).bind(u.id).all();
  return { notify: prefsOf(u), email: !!u.notify_email, emailOk: !!u.email_ok,
    // pigeons as a switch, and how new chats start (functions/api/pigeon setChatPrefs)
    pigeons: !!u.pigeons, newChats: u.new_way === "instant" ? "instant" : "pigeon",
    privacy: { showOnline: !u.hide_online, showTyping: !u.hide_typing, receipts: !u.no_receipts, shareNews: !u.hide_news, approxLocation: !!u.loc_approx, shareTracker: !u.hide_tracker },
    blocked: results.map((p) => ({ id: p.id, handle: p.handle, name: p.name })) };
}
const PRIVACY = ["showOnline", "showTyping", "receipts", "shareNews", "approxLocation", "shareTracker"];
// Fitness's settings that are the account's (as its record has them, functions/_fitness.js): kilometres or miles (none
// chosen: the phone's region's, in the app), and whether it asks how you are each morning
// and where its rides and nights come from (Garmin Connect, Strava, Apple Health), the devices they were recorded on,
// and whether maps show by themselves; each said as the app says it (not its keys, nor its files waiting)
async function fitnessSettings(env, u) {
  const p = (await fitnessKept(env, u.id)).data?.prefs || {}, quiet = (x) => x.catch(() => ({ on: false }));
  const [g, s, hl, dv] = await Promise.all([quiet(garminOf(env, u.id)), quiet(stravaOf(env, u.id)), quiet(healthOf(env, u.id)),
    fitdb(env).then((D) => D.prepare("SELECT device, COUNT(*) AS n FROM fx_acts WHERE user_id = ? AND device IS NOT NULL AND device != '' GROUP BY device ORDER BY n DESC LIMIT 60").bind(u.id).all()).then((r) => r.results, () => [])]);
  const n = (pre) => fitdb(env).then((D) => D.prepare("SELECT COUNT(*) AS n FROM fx_acts WHERE user_id = ? AND id GLOB ?").bind(u.id, `${pre}[0-9]*`).first()).then((r) => r?.n || 0, () => 0);
  const [gn, sn] = await Promise.all([n("g"), n("s")]);
  return { units: p.units === "metric" || p.units === "imperial" ? p.units : null, ask: p.ask !== false, maps: p.maps === "always" ? "always" : "tap",
    garmin: g.on ? { on: true, ok: g.ok, said: g.said, last: g.last, since: g.since, back: !!g.back, n: gn } : { on: false, n: gn },
    strava: s.ready === false ? { ready: false } : s.on ? { on: true, ok: s.ok, said: s.said, last: s.last, since: s.since, name: s.name, back: !!s.back, n: sn } : { on: false, n: sn },
    health: hl.on ? { on: true, last: hl.last, said: hl.said, nights: hl.well?.length || 0 } : { on: false },
    devices: dv.map((d) => [d.device, d.n]) };
}
// (Fitness's own address, beside this page's: where Strava sends you back to, and where the Shortcut sends your nights)
const fitnessOrigin = (request) => { const u = new URL(request.url); u.hostname = u.hostname.replace(/^account\./, "fitness."); return u.origin; };
// (every one of your activities, as the app has them, newest first: a page at a time)
async function allActs(env, id) {
  let { acts, more } = await fitnessActs(env, id);
  while (more && acts.length < 5000) { const last = acts.at(-1), r = await fitnessOlder(env, id, last.start, last.id); acts = acts.concat(r.acts); more = r.more; }
  return acts;
}
// a word to the account's email (from "Account", the same whichever app: functions/_account.js), or to another address (to)
const tell = (env, u, mail, origin) => accountMail(env, u, mail, origin).catch(() => {});
// …and one about a change to the account, with "This wasn't me" on it (functions/_account.js secureButton: a page that
// signs out every device and sends a reset link), its link made only if the email's going
const tellSecure = (env, u, request, mail, origin) => (async () => {
  const button = await secureButton(env, u, request);
  if (button) await accountMail(env, u, { ...mail, button }, origin);
})().catch(() => {});
// When a change wasn't you ("This wasn't me", a new email undone): from when passkeys go, every one added since the
// owner last showed the password (set it, or signed in with it) before then (at: the change, less the time before it
// someone might have been in already), so one added days before by someone in with a sign-in that wasn't theirs goes
// too, not just one from the last hour; with nothing to go on, every one. (The password, as it's what a sign-in alone
// never gives: a passkey can be added on showing another, but a password's only changed with the old one)
async function ownerSince(D, u, at) {
  const ev = await D.prepare("SELECT MAX(at) AS at FROM pg_events WHERE user_id = ? AND at < ? AND (kind IN ('signup', 'password', 'reset') OR (kind = 'signin' AND detail = 'Password'))").bind(u.id, at).first();
  return Math.min(at, Math.max(u.pw_at && u.pw_at < at ? u.pw_at : 0, ev?.at || 0));
}
// …and those that stay, said in its email, so one that isn't theirs can still be seen to and taken off (by their names,
// with nothing in them an email could make a link of)
async function keptPasskeys(D, u) {
  const { results } = await D.prepare("SELECT label FROM pg_passkeys WHERE user_id = ? ORDER BY created_at").bind(u.id).all();
  return results.map((r) => String(r.label || "").replace(/[@/\\:<>.]/g, " ").replace(/\s+/g, " ").trim() || "Passkey");
}
const keptLine = (kept) => (kept.length ? ` Passkeys still on your account: ${kept.join(", ")}. If one isn’t yours, remove it on your account’s page once you’re back in.` : "");
async function recoverAccount(env, token, kind) {
  const source = await db(env), D = source.withSession ? source.withSession("first-primary") : source;
  const link = await recoveryLink(D, token, kind);
  if (!link) return null;
  const { row, data } = link, undo = kind === "undo";
  if (undo && (!data.revision || typeof data.old !== "string" || !EMAIL_RE.test(data.old) || data.old === data.email ||
    !Number.isSafeInteger(data.verifiedAt) || data.verifiedAt <= 0)) return null;
  const current = "id = ? AND email = ? AND email_change_id IS ? AND email_ok > 0";
  const expected = [row.user_id, data.email, data.revision];
  const u = await D.prepare(`SELECT * FROM pg_users WHERE ${current}`).bind(...expected).first();
  if (!u) return null;
  const from = await ownerSince(D, u, row.created_at - (undo ? 60 : 10) * 60e3);
  const at = Date.now(), redemption = randomToken(32), claim = [row.hash, redemption];
  // Each write belongs to this particular redemption. A stale or concurrent claim cannot change the account.
  const consumed = "EXISTS (SELECT 1 FROM pg_onelinks WHERE hash = ? AND data = ? AND used_at IS NOT NULL)";
  const clearPending = "email_new = NULL, email_new_code = NULL, email_new_at = NULL";
  const recovered = undo ? { ...u, email: data.old, email_ok: data.verifiedAt, email_change_id: redemption } : u;
  const reset = emailReady(env) ? await prepareReset(D, recovered, "user", RESET_TTL_EMAIL, { sql: consumed, params: claim }) : null;
  try {
    const [claimed] = await D.batch([
      D.prepare(`UPDATE pg_onelinks SET used_at = ?, data = ? WHERE hash = ? AND kind = ? AND data = ? AND used_at IS NULL AND expires_at >= ?
        AND EXISTS (SELECT 1 FROM pg_users WHERE ${current}) RETURNING hash`).bind(at, redemption, row.hash, kind, row.data, at, ...expected),
      undo
        ? D.prepare(`UPDATE pg_users SET email = ?, email_ok = ?, email_change_id = ?, email_code = NULL, ${clearPending} WHERE id = ? AND ${consumed}`)
          .bind(data.old, data.verifiedAt, redemption, u.id, ...claim)
        : D.prepare(`UPDATE pg_users SET ${clearPending} WHERE id = ? AND ${consumed}`).bind(u.id, ...claim),
      D.prepare(`DELETE FROM pg_sessions WHERE user_id = ? AND ${consumed}`).bind(u.id, ...claim),
      D.prepare(`DELETE FROM pg_resets WHERE user_id = ? AND ${consumed}${undo ? "" : " AND used_at IS NULL"}`).bind(u.id, ...claim),
      D.prepare(`DELETE FROM pg_passkeys WHERE user_id = ? AND created_at >= ? AND ${consumed}`).bind(u.id, from, ...claim),
      ...(reset ? [reset.statement] : []),
    ]);
    if (!(claimed?.results || claimed)?.length) return null;
  } catch (e) {
    if (undo && String(e).includes("UNIQUE")) throw new HttpError(409, "That email is now used by another account.");
    throw e;
  }
  return { u: recovered, kept: await keptPasskeys(D, u), reset: reset && { token: reset.token, expiresAt: reset.expiresAt } };
}
// A reset link's email (asked for with "Forgot password?", or sent by "This wasn't me" and by undoing a new email),
// saying where it was asked from
const resetMail = (env, request, u, { token, expiresAt }, { to = u.email, line = "someone asked to reset your password. Choose a new one with the button below.",
  after = "Didn’t ask? Ignore this email and your password stays the same." } = {}) => accountMail(env, u, {
  icon: "key", title: "Reset your password", subject: "Reset your password", to, line, after,
  pill: ["link", "Works once, for 1 hour"], expiresAt, rows: [["Asked from", whereFrom(request), "phone"]],
  button: { label: "Choose a new password", url: `${authOf(request, env)}/#reset=${token}` } }, linkOrigin(request));
// where the page is, for links in emails (this site's, or a test server's: one standing in a site of its own, or local)
const pageOf = (request, env) => (env.ACCOUNT_SITE || linkOrigin(request) !== SITE ? new URL(request.url).origin.replace("//auth.", "//account.") : publicApp("account", env, request));
// (a reset link's: the sign-in page's, where it's asked for)
const authOf = (request, env) => (env.ACCOUNT_SITE || linkOrigin(request) !== SITE ? new URL(request.url).origin : publicApp("auth", env, request));
const saltOk = (s) => { const m = /^(a2:)?([A-Za-z0-9_-]{22})$/.exec(String(s || "")); return !!m && fromB64url(m[2]).length === 16; };
const tokenOk = (s) => /^[A-Za-z0-9_-]{40,50}$/.test(String(s || ""));
// (a sign-in an app handed over (handoff), which hasn't shown it's you here: refused, and asked to)
const unhanded = (u) => { if (u.handed) throw new HttpError(403, "Confirm it’s you first.", "reauth"); return u; };
const hide = (email) => String(email).replace(/^(.)([^@]*)(@.*)$/, (_, a, b, c) => a + "•".repeat(Math.min(6, b.length)) + c);
const cleanLabel = (v) => String(v || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().replace(/\s+/g, " ").slice(0, 40);
const onDay = (t) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" }).format(t);

// A confirm link to the account's email (the same one Chat sends, said as the account's): when it went. One that
// couldn't be sent is said, so the page doesn't say it's on its way, and the link before it (if any) is still the one
// that works.
async function sendConfirm(env, u, request) {
  const token = randomToken(32), code = hex(await sha256(token)), D = await db(env), at = Date.now();
  await D.prepare("UPDATE pg_users SET email_code = ?, email_sent = ? WHERE id = ?").bind(code, at, u.id).run();
  await accountMail(env, u, { icon: "mail", title: "Confirm your email", subject: "Confirm your email for your account", line: "tap the button to confirm this is your email address for your account.",
    after: "It’s where password resets and security notes go. If you didn’t ask for this, ignore it: nothing more will be sent.",
    to: u.email, pill: ["mail", u.email], rows: [["Link works", "For 7 days"]], when: false, button: { label: "Confirm email", url: `${pageOf(request, env)}/#confirm=${token}` } }, linkOrigin(request))
    .catch(async (e) => {
      await D.prepare("UPDATE pg_users SET email_code = ?, email_sent = ? WHERE id = ? AND email_code = ?").bind(u.email_code ?? null, u.email_sent ?? null, u.id, code).run().catch(() => {});
      throw e;
    });
  return at;
}

export const ROUTES = {
  ...settingsRoutes,
  // Mail's and InFlite Today's, asked by their servers (functions/_mailapp.js, functions/_todayapp.js)
  ...MAIL_ROUTES,
  ...GEN2_ROUTES,
  ...TODAY_ROUTES,
  ...FILES_ROUTES,
  ...SYSTEM_ROUTES,
  ...ORGANISE_ROUTES,
  ...HIVE_RIDE_ROUTES,
  ...WORKSPACE_ROUTES,
  // InFlite Today's version, for its About sheet here: asked of inflite.ai as the sheet opens, never as the page loads
  "GET apps/today-build": route({ access: "session" }, async ({ env }) => {
    return json({ build: await todayBuild(env) });
  }),
  // a sign-in handed over from Chat: the code used up (good once, for a minute, and only while the sign-in it came from
  // lasts), and this browser signed in as that account, as a sign-in of its own (seen in Signed-in devices). It doesn't
  // count as showing it's you: what needs that asks here, as ever. (Already signed in as the same account: just that.)
  // (a code a page elsewhere sent this browser here with can't sign it in unasked: who it's for is shown first, and it's
  // used only once that's said yes to; nor does it ever take the place of a different account's sign-in here. And one
  // that signs in a browser signed in to nothing is this page's alone (handed): the rest of the site, and every app,
  // treat the browser as signed out until it's shown it's you here, as the name said yes to is whatever its owner chose)
  "POST handoff/who": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, readBody }) => {
    await limit(env, "handoff-ip:" + clientIp(request), 30, 15 * 60e3);
    const source = await db(env), D = source.withSession ? source.withSession("first-primary") : source;
    const code = String((await readBody()).code || "");
    const h = /^[A-Za-z0-9_-]{20,64}$/.test(code) ? hex(await sha256(code)) : "";
    const row = h && await D.prepare("SELECT user_id, session FROM pg_handoff WHERE hash = ? AND expires >= ?").bind(h, Date.now()).first();
    const from = row && await transferSession(D, row.session, row.user_id, Date.now());
    const u = from && await D.prepare("SELECT id, name, handle FROM pg_users WHERE id = ? AND delete_at IS NULL").bind(row.user_id).first();
    if (!u) throw new HttpError(400, "That link has run out. Sign in here instead.", "handoff");
    return json({ id: u.id, name: u.name, handle: u.handle });
  }),
  // (anyone: the code's the proof; a sign-in here already, looked for, decides what it does)
  "POST handoff": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, readBody }) => {
    await limit(env, "handoff-ip:" + clientIp(request), 30, 15 * 60e3);
    const source = await db(env), D = source.withSession ? source.withSession("first-primary") : source;
    const code = String((await readBody()).code || "");
    const h = /^[A-Za-z0-9_-]{20,64}$/.test(code) ? hex(await sha256(code)) : "";
    const now = await cookieUser(request, env);
    const peek = h && await D.prepare("SELECT user_id FROM pg_handoff WHERE hash = ? AND expires >= ?").bind(h, Date.now()).first();
    if (now && peek && now.id !== peek.user_id) throw new HttpError(409, `You’re signed in here as @${now.handle}. Sign out first to use another account.`, "handoff");
    const row = h && await D.prepare("DELETE FROM pg_handoff WHERE hash = ? AND expires >= ? RETURNING user_id, session").bind(h, Date.now()).first();
    const from = row && await transferSession(D, row.session, row.user_id, Date.now());
    if (!from) throw new HttpError(400, "That link has run out. Sign in here instead.", "handoff");
    if (now?.id === row.user_id) {
      // (a sign-in here only ever used on this page, as an app's account page from before this was kept is: part of that
      // app's from now on, the last one it opened replaced. Only one that was handed over, which never showed it's you:
      // one signed in to here with a password or passkey is the browser's own, and stays listed by itself)
      if (!now.parent && !now.authAt && now.sessionHash !== row.session && now.sessionApps.join() === "account" && !now.sessionHome) {
        await D.batch([D.prepare("UPDATE pg_sessions SET parent = ? WHERE hash = ?").bind(row.session, now.sessionHash),
          D.prepare("DELETE FROM pg_sessions WHERE parent = ? AND hash != ?").bind(row.session, now.sessionHash)]);
        now.parent = row.session;
      }
      return withCookie(json(await view(env, now)), request, env, now.token);
    }
    // (part of the app's sign-in it came from: listed with it and ending with it, and the last one it opened replaced)
    const token = await issueSession(env, row.user_id, request, 0, row.session), hash = hex(await sha256(token));
    await D.batch([D.prepare("UPDATE pg_sessions SET parent = ?, handed = 1 WHERE hash = ?").bind(row.session, hash),
      D.prepare("DELETE FROM pg_sessions WHERE parent = ? AND hash != ?").bind(row.session, hash)]);
    const u = await D.prepare("SELECT * FROM pg_users WHERE id = ?").bind(row.user_id).first();
    return withSession(json(await view(env, { ...u, sessionHash: hash, parent: row.session, authAt: 0, handed: true })), request, env, hash);
  }),
  // an app that sent you here to sign in, handed the sign-in back (functions/_handback.js): { code }, for the address
  // the page goes back to it with
  // (one handed over from an app goes on to none until it's shown it's you here: unhanded)
  "POST handback": route({ access: "session", origin: true, guard: ({ user }) => unhanded(user), body: { limit: 8192 } }, async ({ env, user: u, body: b }) => json(await makeHandback(env, u, b))),
  // ---- joining: a new account, made here (by invite: functions/_join.js) and signed in at once ----
  // (the invite in the body, never the address: an address ends up in logs)
  "POST join": route({ access: "public", origin: true, body: { limit: 4096 } }, async ({ request, env, body: b }) => json(await inviteState(env, request, b.invite))),
  "GET handle": route({ access: "public" }, async ({ request, env }) => json(await handleFree(env, request, new URL(request.url).searchParams.get("h")))),
  "POST signup": route({ access: "public", origin: true, body: {} }, async ({ request, env, waitUntil, body: b }) => {
    const u = await makeAccount(env, request, b);
    // (the confirm link, sent as it's made, and said in what the page's shown only if it went: one that couldn't be sent,
    // Resend not answering in time among them (functions/_email.js sendEmail), is offered again there, which says why if
    // it still can't)
    const sent = emailReady(env) ? await sendConfirm(env, u, request).catch((e) => { console.error("confirm mail", e.message); return null; }) : null;
    waitUntil(logEvent(env, u.id, "signup", request));
    const token = await issueSession(env, u.id, request), hash = hex(await sha256(token));
    return withKnown(await withSession(json(await view(env, { ...u, email_sent: sent, sessionHash: hash, authAt: Date.now() }), 201), request, env, hash), request, env, u);
  }),
  // ---- a forgotten password: a link to the email (good once, for an hour), then a new one, signed in with it ----
  "POST reset/request": route({ access: "public", origin: true, body: { limit: 4096 } }, async ({ request, env, waitUntil, body: b }) => json(await requestReset(env, request, b.email, waitUntil, (u, link) => resetMail(env, request, u, link).catch(() => {})))),
  "POST reset/check": route({ access: "public", origin: true, body: { limit: 4096 } }, async ({ request, env, body: b }) => {
    const r = await checkReset(env, request, b.token);
    // (the site the passkeys that can keep the key belong to: inflite.ai's where they're all its own)
    const s = passkeySites(request, env), rps = new Set(r.passkeys.map((p) => (p.rp = rpOf(p, request, env))));
    const rpId = rps.size === 1 ? [...rps][0] : rps.has(s.apps) && b.ror === false ? s.apps : s.home;
    return json({ ...r, rpId });
  }),
  "POST reset/complete": route({ access: "public", origin: true, body: {} }, async ({ request, env, waitUntil, body: b }) => {
    const { u, kept, sessionHash, authAt } = await completeReset(env, request, b);
    waitUntil(logEvent(env, u.id, "reset", request));
    waitUntil(tellSecure(env, u, request, { icon: "key", title: "Your password was changed", subject: "Your password was changed", line: "your password was changed with a reset link, and every other device was signed out.",
      notice: { tone: "yellow", lead: "Passkeys were removed.", text: "Add one again in Sign-in and security to sign in without your password." },
      rows: [["Your messages", kept ? "Kept" : "A new key: older ones can’t be opened", "lock"], ["Changed on", whereFrom(request), "phone"]] }, linkOrigin(request)));
    return withKnown(await withSession(json({ ...(await view(env, { ...u, sessionHash, authAt })), kept }), request, env, sessionHash), request, env, u);
  }),
  // (anyone: signed out is an answer too)
  "GET appearance": route({ access: "public" }, async ({ request, env }) => {
    const u = await cookieUser(request, env, false, { deleting: true });
    if (!u) return json({ signedIn: false });
    return json({ signedIn: true, id: u.id, ...appearanceOf(u) });
  }),
  "GET me": route({ access: "public" }, async ({ request, env }) => {
    const u = await cookieUser(request, env, false, { deleting: true });
    if (!u) return json({ signedIn: false });
    return withCookie(json(await view(env, u)), request, env, u.token);
  }),
  ...accountRoutes(view, { deleting: true }),
  ...SECURITY_ROUTES,
  "POST security/confirmation":route({access:"session",origin:true,body:{limit:1024,lazy:true}},async({env,user:u,readBody})=>{await pace(env,"security-confirmation:"+u.id,30,60000);return json(await securityConfirmation(env,u,await readBody()));}),
  "POST reauth": route({ access: "session", origin: true, body: {} }, async ({ request, env, user: u, body: b }) => {
    const D = await db(env);
    await limit(env, "reauth:" + u.id, 10, 15 * 60e3);
    let ok = false;
    if (b.proof) ok = await proofOk(env, b.proof, u.proof_hash);
    else if (b.authenticatorData) {
      await checkClientData(env, request, b, "webauthn.get", "login");
      const cred = await D.prepare("SELECT * FROM pg_passkeys WHERE id = ? AND user_id = ?").bind(String(b.id || ""), u.id).first();
      ok = !!cred && await verifyAssertion(cred, request, b, env);
    }
    if (!ok) throw new HttpError(401, b.proof ? "That password isn’t right." : "That passkey didn’t check out.", "password");
    // (and one handed over from an app, shown to be yours, is the browser's own from now on)
    await D.prepare("UPDATE pg_sessions SET auth_at = ?, handed = NULL WHERE hash = ?").bind(Date.now(), u.sessionHash).run();
    return markWrote(json({ ok: true }), request, env);
  }),
  // the password-locked key, for the password itself (its proof is the check): the page unlocks it, to lock it anew
  "POST password/vault": route({ access: "session", origin: true, body: {} }, async ({ env, user: u, body: b }) => {
    await limit(env, "reauth:" + u.id, 10, 15 * 60e3);
    if (!(await proofOk(env, b.proof, u.proof_hash))) throw new HttpError(401, "Your current password isn’t right.", "current");
    await (await db(env)).prepare("UPDATE pg_sessions SET auth_at = ? WHERE hash = ?").bind(Date.now(), u.sessionHash).run();
    return json({ vault: await openVault(env, u.id, u.vault), salt: u.salt });
  }),
  // An account from before Argon2id, signed in to here with its password: stretched again the new way (the same
  // password and key, a new salt, and the key locked anew with what it gives), as Chat did when it signed in itself.
  // Nothing else changes; but as the server can't tell it's the same password, it's noted in Recent activity and
  // emailed, so it's never a quiet way to change one (at most once an account).
  "POST password/upgrade": route({ access: "session", origin: true, body: {} }, async ({ request, env, waitUntil, user: u, body: b }) => {
    await limit(env, "pwupgrade:" + u.id, 5, 60 * 60e3);
    if (String(u.salt).startsWith("a2:")) return json({ ok: true });              // (already)
    if (!(await proofOk(env, b.oldProof, u.proof_hash))) throw new HttpError(401, "That password isn’t right.", "password");
    const vault = checkNewSecret(b);
    if (!String(b.salt).startsWith("a2:")) throw new HttpError(400, "This page sent an incomplete request. Reload and try again.");
    const r = await (await db(env)).prepare("UPDATE pg_users SET salt = ?, proof_hash = ?, vault = ? WHERE id = ? AND salt = ?")
      .bind(b.salt, await proofHash(env, b.proof), await lockVault(env, u.id, vault), u.id, u.salt).run();
    if (r.meta?.changes) {
      waitUntil(logEvent(env, u.id, "upgrade", request));
      // (no email: it's housekeeping the person didn't do, and a sign-in from a device we don't know has its own)
    }
    return json({ ok: true, salt: b.salt });
  }),
  // a new password: the old one's proof, the new one's salt and proof, and the key locked with it. Every other sign-in
  // ends (this one stays), as anywhere a password's changed. (Checked against data breaches on the page as it was typed,
  // and kept as checked only if that got an answer (checked: true): one that didn't is left for the check-up to ask.)
  "POST password": route({ access: "session", origin: true, body: {} }, async ({ request, env, waitUntil, user: u, body: b }) => {
    await limit(env, "pwchange:" + u.id, 10, 60 * 60e3);
    if (!(await proofOk(env, b.oldProof, u.proof_hash))) throw new HttpError(401, "Your current password isn’t right.", "current");
    const vault = String(b.vault || "");
    if (!saltOk(b.salt) || fromB64url(b.proof).length !== 32 || vault.length < 20 || vault.length > 4000) throw new HttpError(400, "This page sent an incomplete request. Reload and try again.");
    const D = await db(env), t = Date.now(), ck = b.checked === true ? t : null;
    await D.batch([
      D.prepare("UPDATE pg_users SET salt = ?, proof_hash = ?, vault = ?, pw_at = ?, pw_leaked = 0, pw_checked_at = ?, email_new = NULL, email_new_code = NULL, email_new_at = NULL WHERE id = ?").bind(b.salt, await proofHash(env, b.proof), await lockVault(env, u.id, vault), t, ck, u.id),
      D.prepare(`DELETE FROM pg_sessions WHERE user_id = ? AND ${OTHERS}`).bind(u.id, ...othersOf(u)),
      D.prepare("DELETE FROM pg_resets WHERE user_id = ?").bind(u.id),
    ]);
    waitUntil(logEvent(env, u.id, "password", request));
    waitUntil(tellSecure(env, u, request, { icon: "key", title: "Your password was changed", line: "your password was just changed, and every other device was signed out.", subject: "Your password was changed",
      rows: [["Changed on", whereFrom(request), "phone"]] }, linkOrigin(request)));
    // (and this device, which has just shown it knows the password, given a new word that it's signed in to the account
    // before, as the one it had counts for nothing with the new password: functions/_account.js withKnown)
    const now = { ...u, salt: b.salt, pw_at: t, pw_leaked: 0, pw_checked_at: ck, email_new: null, email_new_at: null };
    return withKnown(json(await view(env, now)), request, env, now);
  }),
  // How the password did against data breaches, checked on the page (which has it as you type it): kept with its proof,
  // so only someone who knows it can say. (It's shown it's you, too.)
  "POST password/checked": route({ access: "session", origin: true, body: {} }, async ({ env, user: u, body: b }) => {
    const t = Date.now();
    await limit(env, "reauth:" + u.id, 10, 15 * 60e3);
    if (!(await proofOk(env, b.proof, u.proof_hash))) throw new HttpError(401, "That password isn’t right.", "password");
    const D = await db(env);
    await D.batch([
      D.prepare("UPDATE pg_users SET pw_leaked = ?, pw_checked_at = ? WHERE id = ?").bind(b.leaked ? 1 : 0, t, u.id),
      D.prepare("UPDATE pg_sessions SET auth_at = ? WHERE hash = ?").bind(t, u.sessionHash),
    ]);
    return json(await view(env, { ...u, pw_leaked: b.leaked ? 1 : 0, pw_checked_at: t, authAt: t }));
  }),
  // Has a password turned up in a data breach? Only the first 5 characters of its SHA-1 are asked (k-anonymity), padded
  "GET pwned": route({ access: "public" }, async ({ request, env }) => {
    await limit(env, "pwned:" + clientIp(request), 40, 15 * 60e3);
    const p = new URL(request.url).searchParams.get("p") || "";
    if (!/^[0-9A-F]{5}$/.test(p)) throw new HttpError(400, "Send the first 5 characters of the hash.");
    const r = await fetch(`${env.PWNED_URL || "https://api.pwnedpasswords.com"}/range/${p}`, { headers: { "Add-Padding": "true", "User-Agent": "inflite.ai account" } }).catch(() => null);
    return new Response(r?.ok ? await r.text() : "", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" } });
  }),
  // passkeys: a new one (for signing in everywhere on the site, with where it's saved), its name, and taking one away
  "POST passkeys/options": route({ access: "fresh", origin: true }, async ({ request, env, user: u }) => {
    const { results } = await (await db(env)).prepare("SELECT id FROM pg_passkeys WHERE user_id = ?").bind(u.id).all();
    return json({ challenge: await newChallenge(env, "register", u.id), rpId: newRpFor(request, env),
      user: { id: b64url(new TextEncoder().encode(u.id)), name: u.email, displayName: u.name }, exclude: results.map((r) => r.id) });
  }),
  "POST passkeys": route({ access: "fresh", origin: true, body: {} }, async ({ request, env, waitUntil, user: u, body: b }) => {
    await checkClientData(env, request, b, "webauthn.create", "register", u.id);
    if (b.alg !== -7 && b.alg !== -257) throw new HttpError(400, "This passkey uses a key type that isn’t supported.");
    if (!/^[A-Za-z0-9_-]{16,1400}$/.test(String(b.id || "")) || !/^[A-Za-z0-9_-]{60,1200}$/.test(String(b.publicKey || ""))) throw new HttpError(400, "The passkey response was incomplete.");
    const count = await checkRegistration(request, env, b, { quiet: b.quiet === true });
    const D = await db(env), label = cleanLabel(b.label) || deviceOf(request) || "Passkey", provider = providerOf(b.authenticatorData);
    if (await D.prepare("SELECT 1 FROM pg_passkeys WHERE id = ?").bind(b.id).first()) throw new HttpError(409, "This passkey is already saved.");
    await D.prepare("INSERT INTO pg_passkeys (id, user_id, public_key, alg, label, provider, created_at, sign_count, rp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(b.id, u.id, String(b.publicKey), b.alg, label, provider, Date.now(), count, newRpFor(request, env)).run();
    waitUntil(logEvent(env, u.id, "passkey-add", request, provider || label));
    waitUntil(tellSecure(env, u, request, { icon: "passkey", pill: ["passkey", provider || label], title: "A passkey was added", line: `a new passkey (“${provider || label}”) can now sign in to your account.`, subject: "A passkey was added to your account", rows: [["Added on", whereFrom(request), "phone"]] }, linkOrigin(request)));
    return json(await view(env, u));
  }),
  // a passkey's own copy of the key to Chat's messages, locked with what only that passkey can work out (its PRF
  // secret), made on this page from the password-locked key: so on a new phone it opens them by itself, as one added in
  // Chat does. (The page sends it locked: the key itself never leaves the device.)
  "POST passkeys/vault": route({ access: "fresh", origin: true, body: {} }, async ({ env, user: u, body: b }) => {
    const v = String(b.vault || "");
    if (v.length < 20 || v.length > 4000) throw new HttpError(400, "That key copy wasn’t valid.");
    const r = await (await db(env)).prepare("UPDATE pg_passkeys SET vault = ? WHERE id = ? AND user_id = ?").bind(await lockVault(env, u.id, v), String(b.id || ""), u.id).run();
    if (!r.meta.changes) throw new HttpError(404, "That passkey isn’t on your account.");
    return json(await view(env, u));
  }),
  "POST passkeys/remove": route({ access: "fresh", origin: true, body: {} }, async ({ request, env, waitUntil, user: u, body: b }) => {
    const D = await db(env);
    const pk = await D.prepare("SELECT label, provider FROM pg_passkeys WHERE id = ? AND user_id = ?").bind(String(b.id || ""), u.id).first();
    if (pk) {
      await D.prepare("DELETE FROM pg_passkeys WHERE id = ? AND user_id = ?").bind(String(b.id || ""), u.id).run();
      waitUntil(logEvent(env, u.id, "passkey-remove", request, pk.label || pk.provider || "Passkey"));
      const name = pk.provider || pk.label || "Passkey";
      waitUntil(tellSecure(env, u, request, { icon: "passkey", pill: ["passkey", name], title: "A passkey was removed", subject: "A passkey was removed from your account",
        line: `the passkey “${name}” was removed, so it can’t sign in to your account any more.`, rows: [["Removed on", whereFrom(request), "phone"]] }, linkOrigin(request)));
    }
    return json(await view(env, u));
  }),
  // (a name of your own for one: nothing's at stake, so no need to show it's you)
  "POST passkeys/rename": route({ access: "session", origin: true, body: { limit: 4096 } }, async ({ env, user: u, body: b }) => {
    const label = cleanLabel(b.label);
    if (!label) throw new HttpError(400, "Give it a name.", "label");
    await (await db(env)).prepare("UPDATE pg_passkeys SET label = ? WHERE id = ? AND user_id = ?").bind(label, String(b.id || ""), u.id).run();
    return json(await view(env, u));
  }),
  // signing out a device (by the start of its session's id), every one but this, or those unused for 90 days
  "POST devices/end": route({ access: "fresh", origin: true, body: {} }, async ({ request, env, waitUntil, user: u, body: b }) => {
    const D = await db(env);
    await consumeConfirmation(env,u,b.securityTicket,"account-devices",b.others?"others":b.stale?"stale":typeof b.id==="string"?b.id:"");
    if (b.others) {
      // (and an email change still waiting called off: if a device here wasn't yours, nor might that be)
      await D.batch([D.prepare(`DELETE FROM pg_sessions WHERE user_id = ? AND ${OTHERS}`).bind(u.id, ...othersOf(u)),
        D.prepare("UPDATE pg_users SET email_new = NULL, email_new_code = NULL, email_new_at = NULL WHERE id = ?").bind(u.id)]);
      waitUntil(logEvent(env, u.id, "signout-others", request));
    } else if (b.stale) {
      // (unused as the list has it: the account page opened from an app counts as the app's)
      const r = await D.prepare(`DELETE FROM pg_sessions WHERE user_id = ? AND ${OTHERS} AND parent IS NULL
        AND MAX(seen_at, COALESCE((SELECT MAX(c.seen_at) FROM pg_sessions c WHERE c.parent = pg_sessions.hash), 0)) < ?`).bind(u.id, ...othersOf(u), Date.now() - STALE).run();
      waitUntil(logEvent(env, u.id, "signout-stale", request, String(r.meta?.changes || 0)));
    } else {
      const id = String(b.id || "");
      if (!/^[0-9a-f]{16}$/.test(id)) throw new HttpError(400, "That sign-in wasn’t found.");
      const s = await D.prepare(`SELECT label FROM pg_sessions WHERE user_id = ? AND ${OTHERS} AND substr(hash, 1, 16) = ?`).bind(u.id, ...othersOf(u), id).first();
      await D.prepare(`DELETE FROM pg_sessions WHERE user_id = ? AND ${OTHERS} AND substr(hash, 1, 16) = ?`).bind(u.id, ...othersOf(u), id).run();
      if (s) waitUntil(logEvent(env, u.id, "signout-device", request, s.label || "A phone or browser"));
    }
    return json(await view(env, b.others ? { ...u, email_new: null, email_new_at: null } : u));
  }),
  "GET activity": route({ access: "session" }, async ({ env, user: u }) => {
    return json({ events: await activityOf(env, u.id) });
  }),

  // ---- your email ----
  "POST email/confirm-send": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    if (u.email_ok) return json({ ok: true, already: true });
    if (!emailReady(env)) throw new HttpError(503, "Email isn’t switched on yet.");
    await limit(env, "confirmsend:" + u.id, 3, DAY);
    await sendConfirm(env, u, request);
    return json({ ok: true });
  }),
  // (the link's token is the proof: no sign-in needed, so it works in whichever browser the email opens it in)
  "POST email/confirm": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, waitUntil, readBody }) => {
    await limit(env, "confirm:" + clientIp(request), 20, 15 * 60e3);
    const token = String((await readBody()).token || "");
    if (!tokenOk(token)) throw new HttpError(400, "This confirm link isn’t valid.");
    const D = await db(env), u = await D.prepare("SELECT * FROM pg_users WHERE email_code = ?").bind(hex(await sha256(token))).first();
    if (!u) throw new HttpError(400, "This confirm link has already been used, or a newer one was sent.");
    if (Date.now() - (u.email_sent || 0) > CONFIRM_TTL) throw new HttpError(410, "This confirm link has expired. Send a new one from your account.");
    const confirmed = await D.prepare("UPDATE pg_users SET email_ok = ?, email_code = NULL WHERE id = ? AND email = ? AND email_code = ? AND email_sent >= ?")
      .bind(Date.now(), u.id, u.email, hex(await sha256(token)), Date.now() - CONFIRM_TTL).run();
    if (!confirmed.meta?.changes) throw new HttpError(400, "This confirm link has already been used, or a newer one was sent.");
    waitUntil(logEvent(env, u.id, "email-confirmed", request));
    return json({ ok: true, email: u.email });
  }),
  // A new email: a link to it (good for 2 days), and a word to the old one. Nothing changes until the link's opened.
  "POST email/change": route({ access: "fresh", origin: true, body: { limit: 4096 } }, async ({ request, env, waitUntil, user: u, body: b }) => {
    const email = String(b.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) throw new HttpError(400, "That doesn’t look like an email address.", "email");
    if (email === u.email) throw new HttpError(400, "That’s your email already.", "email");
    if (!emailReady(env)) throw new HttpError(503, "Email isn’t switched on yet.");
    await limit(env, "emailchange:" + u.id, 5, DAY);
    const D = await db(env);
    if (await D.prepare("SELECT 1 FROM pg_users WHERE email = ?").bind(email).first()) throw new HttpError(409, "That email is already used by another account.", "email");
    const token = randomToken(32), t = Date.now(), code = hex(await sha256(token));
    const pending = await D.prepare("UPDATE pg_users SET email_new = ?, email_new_code = ?, email_new_at = ? WHERE id = ? AND email = ? AND email_change_id IS ?")
      .bind(email, code, t, u.id, u.email, u.email_change_id ?? null).run();
    if (!pending.meta?.changes) throw new HttpError(409, "Your account’s email changed. Refresh and try again.");
    const origin = linkOrigin(request);
    // (a link that couldn't be sent is said, and nothing else is done: a change that was waiting before is put back,
    // unless a newer one has taken its place since)
    const sendLink = (...a) => accountMail(...a).catch(async (e) => {
      await D.prepare("UPDATE pg_users SET email_new = ?, email_new_code = ?, email_new_at = ? WHERE id = ? AND email_new_code = ?")
        .bind(u.email_new ?? null, u.email_new_code ?? null, u.email_new_at ?? null, u.id, code).run().catch(() => {});
      throw e;
    });
    await sendLink(env, u, { icon: "mail", pill: ["mail", email], when: false, title: "Confirm your new email", subject: "Confirm your new email", to: email, line: "tap the button to make this your account’s email address.",
      after: "Until you do, nothing changes. If you didn’t ask for this, ignore it.", button: { label: "Confirm new email", url: `${pageOf(request, env)}/#email=${token}` } }, origin);
    // A verified current address can call off the pending change.
    waitUntil(tellSecure(env, u, request, { icon: "mail", title: "A new email was asked for", subject: "A new email was asked for your account", line: `someone signed in to your account asked to change its email to ${hide(email)}. It changes only if the link sent there is opened.`,
      after: "If this wasn’t you, tap below: that calls the change off, signs out every device and sends you a reset link.", pill: ["mail", hide(email)] }, origin));
    waitUntil(logEvent(env, u.id, "email-change-asked", request, hide(email)));
    return json(await view(env, { ...u, email_new: email, email_new_at: t }));
  }),
  "POST email/change-confirm": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, waitUntil, readBody }) => {
    await limit(env, "confirm:" + clientIp(request), 20, 15 * 60e3);
    const token = String((await readBody()).token || "");
    if (!tokenOk(token)) throw new HttpError(400, "This link isn’t valid.");
    const D = await db(env), revision = hex(await sha256(token));
    const u = await D.prepare("SELECT * FROM pg_users WHERE email_new_code = ?").bind(revision).first();
    if (!u || !u.email_new) throw new HttpError(400, "This link has already been used, or a newer one was sent.");
    if (Date.now() - (u.email_new_at || 0) > CHANGE_TTL) throw new HttpError(410, "This link has expired. Ask for a new email again from your account.");
    if (await D.prepare("SELECT 1 FROM pg_users WHERE email = ? AND id != ?").bind(u.email_new, u.id).first()) throw new HttpError(409, "That email is now used by another account.");
    let verifiedAt;
    try {
      // Consume exactly the pending address this token proved, in the same transaction as reset revocation.
      // A new request or another confirmation may have replaced it since the lookup above.
      const [previous, changed] = await D.batch([
        D.prepare("SELECT email_ok FROM pg_users WHERE id = ? AND email = ?").bind(u.id, u.email),
        D.prepare("UPDATE pg_users SET email = email_new, email_ok = ?, email_change_id = ?, email_new = NULL, email_new_code = NULL, email_new_at = NULL, email_code = NULL WHERE id = ? AND email = ? AND email_new = ? AND email_new_code = ? AND email_new_at >= ? RETURNING id")
          .bind(Date.now(), revision, u.id, u.email, u.email_new, revision, Date.now() - CHANGE_TTL),
        D.prepare("DELETE FROM pg_resets WHERE user_id = ? AND changes() > 0").bind(u.id),
      ]);
      if (!(changed?.results || changed)?.length) throw new HttpError(400, "This link has already been used, or a newer one was sent.");
      verifiedAt = (previous?.results || previous)?.[0]?.email_ok;
    } catch (e) { if (String(e).includes("UNIQUE")) throw new HttpError(409, "That email is now used by another account."); throw e; }
    waitUntil(logEvent(env, u.id, "email-changed", request, hide(u.email_new)));
    // (and what to do if it wasn't them: password sign-ins and resets go by the new address now, so the site's admin)
    // (with a link that puts it back, for 7 days: POST email/undo)
    if (verifiedAt > 0 && emailReady(env)) waitUntil((async () => {
      const undo = await oneLink(env, u, "undo", JSON.stringify({ email: u.email_new, revision, old: u.email, verifiedAt }));
      await accountMail(env, u, { icon: "mail", title: "Your email was changed", subject: "Your account’s email was changed", line: `your account’s email is now ${hide(u.email_new)}, so emails about it go there from now on.`,
        after: "If this wasn’t you, undo it: your email goes back to this address, every device is signed out, and we’ll send you a reset link.",
        to: u.email, pill: ["mail", hide(u.email_new)], rows: [["Undo link works", "For 7 days", "link"]], button: { label: "Undo this change", url: `${pageOf(request, env)}/#undo=${undo}` } }, linkOrigin(request));
    })().catch(() => {}));
    // (opened in a browser signed in to the account: its word that it's signed in to it before given anew, for the new
    // address, as the one it had is named by the old: functions/_account.js withKnown)
    const res = json({ ok: true, email: u.email_new });
    return (await cookieUser(request, env).catch(() => null))?.id === u.id ? withKnown(res, request, env, { ...u, email: u.email_new }) : res;
  }),
  "POST email/cancel": route({ access: "session", origin: true }, async ({ env, user: u }) => {
    await (await db(env)).prepare("UPDATE pg_users SET email_new = NULL, email_new_code = NULL, email_new_at = NULL WHERE id = ?").bind(u.id).run();
    return json(await view(env, { ...u, email_new: null }));
  }),

  // ---- preferences, for every app on the site that has them: appearance (Chat's own, and this page's), and units
  // (Weather's, in its record for the account, which every device it's signed in on takes up) ----
  "PUT prefs": route({ access: "session", origin: true, body: { limit: 4096 } }, async ({ env, user: u, body: b }) => {
    const now = { ...u };
    await pace(env, "prefs:" + u.id, 120, 3600e3);
    if (!b || typeof b !== "object" || Array.isArray(b) || Object.keys(b).some(k => !["appearance", "palette", "glass", "glassStrength", "emails", "units"].includes(k))) throw new HttpError(400, "Choose one of the preferences shown.");
    if (b.appearance !== undefined && !["auto", "light", "dark"].includes(b.appearance)) throw new HttpError(400, "Choose System, Light or Dark.");
    if (b.palette !== undefined && !PALETTES.includes(b.palette)) throw new HttpError(400, "Choose one of the colour palettes shown.");
    if (b.glass !== undefined && typeof b.glass !== "boolean") throw new HttpError(400, "Choose Liquid Glass on or off.");
    if (b.glassStrength !== undefined && (!Number.isInteger(b.glassStrength) || b.glassStrength < 0 || b.glassStrength > 100)) throw new HttpError(400, "Choose a Liquid Glass intensity from 0 to 100.");
    const appearanceChanges = [["appearance", "appearance"], ["palette", "theme_palette"], ["glass", "glass_enabled"], ["glassStrength", "glass_strength"]]
      .filter(([key]) => b[key] !== undefined).map(([key, column]) => [column, key === "glass" ? Number(b[key]) : b[key]]);
    if (appearanceChanges.length) {
      // Only fixed, validated column names are interpolated. Old clients and
      // independent partial updates never overwrite settings they did not send.
      const D = await db(env);
      await D.prepare("UPDATE pg_users SET " + appearanceChanges.map(([column]) => column + " = ?").join(", ") + " WHERE id = ?").bind(...appearanceChanges.map(([, value]) => value), u.id).run();
      Object.assign(now, Object.fromEntries(appearanceChanges));
    }
    // Chat's emails, on or off (as its own Notifications have them: which ones, it says)
    if (b.emails?.inflight !== undefined) {
      if (typeof b.emails.inflight !== "boolean") throw new HttpError(400, "Choose on or off.");
      await (await db(env)).prepare("UPDATE pg_users SET notify_email = ?, email_at = COALESCE(email_at, ?) WHERE id = ?").bind(b.emails.inflight ? 1 : 0, Date.now(), u.id).run();
      now.notify_email = b.emails.inflight ? 1 : 0;
    }
    // Weather's: its warnings, its briefing, each on or off (kept with Weather's own choices: functions/_wxacct.js)
    if (b.emails?.weather !== undefined) {
      const W = b.emails.weather && typeof b.emails.weather === "object" ? b.emails.weather : {}, change = {};
      for (const k of ["warn", "brief"]) if (W[k] !== undefined) { if (typeof W[k] !== "boolean") throw new HttpError(400, "Choose on or off."); change[k] = W[k]; }
      if (Object.keys(change).length) await setMail(env, u.id, change);
    }
    if (b.units !== undefined) {
      const U = b.units && typeof b.units === "object" ? b.units : {}, set = {};
      for (const [k, ok] of Object.entries(UNITS)) if (U[k] !== undefined) { if (!ok.includes(U[k])) throw new HttpError(400, "Choose one of the units shown."); set[k] = U[k]; }
      await setWeather(env, u.id, set);
    }
    return json(await view(env, now));
  }),

  // ---- Notifications, every app's (notifySettings) ----
  "GET notify": route({ access: "session" }, async ({ env, user: u }) => json(await notifySettings(env, u))),
  "PATCH notify": route({ access: "session", origin: true, body: { limit: 4096 } }, async ({ env, user: u, body: b }) => {
    await pace(env, "prefs:" + u.id, 120, 3600e3);
    await setNotify(env, u, b);
    return json(await notifySettings(env, await (await db(env)).prepare("SELECT * FROM pg_users WHERE id = ?").bind(u.id).first()));
  }),
  // (a test, to every device Chat's on, from the Chat folder)
  "POST notify/test": route({ access: "session", origin: true }, async ({ env, user: u }) => {
    await limit(env, "pushtest:" + u.id, 10, 60 * 60e3);
    return json({ sent: await pushTo(env, u.id, { title: "Chat", body: u.pigeons ? "Notifications are on. You’ll hear when a message comes or a pigeon lands." : "Notifications are on. You’ll hear when a message comes.", tag: "test", url: "/pigeon/" }) });
  }),

  // ---- Chat's settings (inflightSettings), as its Settings sends you here for them: each change by the app's own
  // rules (functions/_notify.js cleanPrefs, functions/api/pigeon setPrivacy), and the app takes it up as it next syncs ----
  "GET inflight": route({ access: "session" }, async ({ env, user: u }) => json(await inflightSettings(env, u))),
  "PATCH inflight": route({ access: "session", origin: true, body: { limit: 4096 } }, async ({ env, user: u, body: b }) => {
    const D = await db(env);
    await pace(env, "prefs:" + u.id, 120, 3600e3);
    // (checked before anything changes)
    if (b.pigeons !== undefined && typeof b.pigeons !== "boolean") throw new HttpError(400, "Choose on or off.");
    if (b.newChats !== undefined && !["instant", "pigeon"].includes(b.newChats)) throw new HttpError(400, "Choose Instant or By Pigeon.");
    if (b.notify !== undefined) {
      if (!b.notify || typeof b.notify !== "object") throw new HttpError(400, "Bad request.");
      await savePrefs(D, u.id, b.notify);
    }
    if (b.email !== undefined) {
      if (typeof b.email !== "boolean") throw new HttpError(400, "Choose on or off.");
      await D.prepare("UPDATE pg_users SET notify_email = ?, email_at = COALESCE(email_at, ?) WHERE id = ?").bind(b.email ? 1 : 0, Date.now(), u.id).run();
    }
    if (b.privacy !== undefined) {
      const P = b.privacy && typeof b.privacy === "object" ? b.privacy : {}, set = {};
      for (const k of PRIVACY) if (P[k] !== undefined) { if (typeof P[k] !== "boolean") throw new HttpError(400, "Choose on or off."); set[k] = P[k]; }
      await setPrivacy(D, u, set);
    }
    // pigeons on or off, and how new chats start (by Chat's own rules: checked there before anything changes)
    if (b.pigeons !== undefined || b.newChats !== undefined) await setChatPrefs(D, u, { pigeons: b.pigeons, newChats: b.newChats }, Date.now(), env);
    return json(await inflightSettings(env, await D.prepare("SELECT * FROM pg_users WHERE id = ?").bind(u.id).first()));
  }),
  // ---- Weather's settings (weatherSettings), as its Settings sends you here for them (signed in, kept with the account) ----
  "GET weather": route({ access: "session" }, async ({ env, user: u }) => json(await weatherSettings(env, u))),
  "PATCH weather": route({ access: "session", origin: true, body: { limit: 1024 } }, async ({ env, user: u, body: b }) => {
    const set = {};
    await pace(env, "prefs:" + u.id, 120, 3600e3);
    if (b.tune !== undefined) { if (typeof b.tune !== "boolean") throw new HttpError(400, "Choose on or off."); set.tune = b.tune; }
    if (b.commute !== undefined) {
      const c = b.commute && typeof b.commute === "object" ? b.commute : null, now = (await weatherSettings(env, u)).commute;
      if (!c || (c.on !== undefined && typeof c.on !== "boolean") || (c.am !== undefined && !HHMM.test(c.am)) || (c.pm !== undefined && !HHMM.test(c.pm))) throw new HttpError(400, "Choose a time.");
      set.commute = { ...now, ...c };
    }
    if (Object.keys(set).length) await setWeather(env, u.id, set);
    return json(await weatherSettings(env, u));
  }),

  // ---- Fitness's settings (fitnessSettings), as its Settings sends you here for them: a change to its record from the
  // version that's kept (tried again on one made meanwhile on a phone), taken up by the app as it next opens ----
  "GET fitness": route({ access: "session" }, async ({ env, user: u }) => json(await fitnessSettings(env, u))),
  "PATCH fitness": route({ access: "session", origin: true, body: { limit: 1024 } }, async ({ env, user: u, body: b }) => {
    const set = {};
    await pace(env, "prefs:" + u.id, 120, 3600e3);
    if (b.units !== undefined) { if (b.units !== "metric" && b.units !== "imperial") throw new HttpError(400, "Choose kilometres or miles."); set.units = b.units; }
    if (b.ask !== undefined) { if (typeof b.ask !== "boolean") throw new HttpError(400, "Choose on or off."); set.ask = b.ask; }
    if (b.maps !== undefined) { if (b.maps !== "tap" && b.maps !== "always") throw new HttpError(400, "Choose when you tap, or always."); set.maps = b.maps; }
    for (let i = 0; i < 4; i++) {
      const k = await fitnessKept(env, u.id), prefs = { ...(k.data?.prefs || {}), ...set };
      if (prefs.ask !== false) delete prefs.ask;     // (the app keeps it only when it's off)
      if (prefs.maps !== "always") delete prefs.maps;     // (and maps only when they're always shown)
      const r = await fitnessSave(env, u.id, k.ver, { ...(k.data || {}), prefs });
      if (!r.conflict) return json(await fitnessSettings(env, u));
    }
    throw new HttpError(409, "Fitness was changing that on another device. Try again.");
  }),
  // ---- where Fitness's rides and nights come from, connected here as in the app (functions/_garmin.js, _strava.js,
  // _health.js); the app reads what each brings in as it next opens. (Connecting one: never from a sign-in handed over
  // from an app, until it's shown it's you here: unhanded) ----
  "POST fitness/garmin": route({ access: "session", origin: true, guard: ({ user }) => unhanded(user), body: { limit: 8 * 1024 } }, async ({ env, user: u, body: b }) => {
    await garminConnect(env, u.id, b.key);
    return json(await fitnessSettings(env, u));
  }),
  "POST fitness/garmin/all": route({ access: "session", origin: true }, async ({ env, user: u }) => {
    await garminAll(env, u.id);
    return json(await fitnessSettings(env, u));
  }),
  // (acts=1: and every activity it brought in, removed)
  "DELETE fitness/garmin": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    const acts = new URL(request.url).searchParams.get("acts") === "1";
    await garminOff(env, u.id);
    const gone = acts ? await fitnessDrop(env, u.id, "g") : 0;
    return json({ ...(await fitnessSettings(env, u)), gone });
  }),
  // (Strava's page to say yes on, which sends you back to Fitness: its address is the one Strava knows)
  "POST fitness/strava": route({ access: "session", origin: true, guard: ({ user }) => unhanded(user) }, async ({ request, env, user: u }) => json(await stravaUrl(env, u.id, fitnessOrigin(request)))),
  "POST fitness/strava/all": route({ access: "session", origin: true }, async ({ env, user: u }) => {
    await stravaAll(env, u.id);
    return json(await fitnessSettings(env, u));
  }),
  "DELETE fitness/strava": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    const acts = new URL(request.url).searchParams.get("acts") === "1";
    await disconnectStrava(env, u.id);
    const gone = acts ? await fitnessDrop(env, u.id, "s") : 0;
    return json({ ...(await fitnessSettings(env, u)), gone });
  }),
  // (a new key for the Shortcut, shown this once, with the address it goes in: Fitness's)
  "POST fitness/health": route({ access: "session", origin: true, guard: ({ user }) => unhanded(user) }, async ({ request, env, user: u }) => {
    const r = await healthKey(env, u.id);
    return json({ ...(await fitnessSettings(env, u)), key: r.key, address: `${fitnessOrigin(request)}/api/fitness/health/${r.key}` });
  }),
  "DELETE fitness/health": route({ access: "session", origin: true }, async ({ env, user: u }) => {
    await healthOff(env, u.id);
    return json(await fitnessSettings(env, u));
  }),
  // what's needed to export everything: each activity's name and kind, your workouts, and the paces they're drawn at
  "GET fitness/export": route({ access: "session" }, async ({ env, user: u }) => {
    await limit(env, "fxexport:" + u.id, 30, DAY);
    const d = (await fitnessKept(env, u.id)).data || {}, p = d.profile || {};
    const acts = (await allActs(env, u.id)).map((a) => ({ id: a.id, start: a.start, name: a.name, type: a.type, file: a.file }));
    return json({ acts, workouts: Array.isArray(d.workouts) ? d.workouts : [], pace: { run: 1000 / (p.runPace || 330), swim: 100 / (p.css || 120) } });
  }),
  // one activity's file, as it came (gzipped, if it was kept so: the page unpacks it)
  "GET fitness/file": route({ access: "session" }, async ({ request, env, user: u }) => {
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!id || id.length > 200) throw new HttpError(400, "Bad request.");
    const f = await fitnessFile(env, u.id, id);
    return new Response(f.body, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" } });
  }),
  // someone blocked in Chat, unblocked (only lifted: they aren't told, as they weren't told of the block)
  "DELETE inflight/block": route({ access: "session", origin: true, body: {} }, async ({ env, user: u, body: b }) => {
    const id = String(b.id || ""), D = await db(env);
    await D.prepare("DELETE FROM pg_links WHERE a = ? AND b = ? AND status = 'blocked'").bind(u.id, id).run();
    return json(await inflightSettings(env, u));
  }),

  // ---- your data: everything kept with the account that can be read (Chat's letters can't: they're encrypted on
  // the phones, with keys the server never has) ----
  "POST export": route({ access: "fresh", origin: true, body: { limit: 1024, lazy: true } }, async ({ request, env, waitUntil, user: u, readBody }) => {
    await consumeConfirmation(env,u,(await readBody()).securityTicket,"account-export",u.id);
    await limit(env, "export:" + u.id, 10, DAY);
    const D = await db(env), all = (q, ...a) => D.prepare(q).bind(...a).all().then((r) => r.results).catch(() => []);
    const one = (q, ...a) => D.prepare(q).bind(...a).first().catch(() => null);
    const [pks, ss, events, friends, groups, pigeons, passport, birds, wx, wxDevices, fxKept, fxActs, fxNights, mkList, mkCash, mkBuys, mkIsa, mkAlerts, today, upcoming, fxShares, fxOffers, fxReviews] = await Promise.all([
      all("SELECT label, provider, created_at, used_at FROM pg_passkeys WHERE user_id = ?", u.id),
      all("SELECT label, place, created_at, seen_at FROM pg_sessions WHERE user_id = ?", u.id),
      activityOf(env, u.id),
      // (and how my messages to each go: my way, else how my new chats start)
      all(`SELECT x.handle, x.name, l.created_at, COALESCE((SELECT w.way FROM pg_ways w WHERE w.a = ?1 AND w.b = x.id), ?2) AS way FROM pg_links l
        JOIN pg_users x ON x.id = CASE WHEN l.a = ?1 THEN l.b ELSE l.a END WHERE (l.a = ?1 OR l.b = ?1) AND l.status = 'ok'`, u.id, u.new_way === "instant" ? "instant" : "pigeon"),
      all("SELECT g.name, m.joined_at, COALESCE(m.way, ?2) AS way FROM pg_group_members m JOIN pg_groups g ON g.id = m.group_id WHERE m.user_id = ?1", u.id, u.new_way === "instant" ? "instant" : "pigeon"),
      one(`SELECT ${SENT} AS sent, ${HAD} AS received`, u.id, Date.now()),
      all("SELECT place, first_at, n FROM pg_passport WHERE user_id = ?", u.id),
      all("SELECT name, created_at, km FROM pg_birds WHERE owner = ?", u.id),
      weatherOf(env, u.id),
      devicesOf(env, u.id).catch(() => []),
      fitnessKept(env, u.id).catch(() => ({ data: null })),
      allActs(env, u.id).catch(() => []),   // (every one, newest first)
      fitnessNights(env, u.id).catch(() => null),   // (your nights: hrv in ms, rhr in beats a minute, sleep in seconds)
      marketHoldings(env, u.id).catch(() => []),
      cashHoldings(env, u.id).catch(() => []),
      mkdb(env).then((M) => M.prepare("SELECT symbol, qty, price, at FROM mk_buys WHERE user_id = ? ORDER BY symbol, at").bind(u.id).all()).then((r) => r.results).catch(() => []),
      isaOf(env, u.id).catch(() => null),
      alertsOf(env, u.id).catch(() => null),
      todayExport(env, u.id).catch(() => null),
      snapshotOf(env, u.id).catch(() => null),   // (the coming days' sessions, as Fitness last sent them for Today)
      sharesOf(env, u.id).catch(() => []),        // (sessions sent to friends from Chat, each kept a few days)
      offersOf(env, u.id).catch(() => []),        // (plans agreed in Chat, for Fitness)
      activityReviews(env, u.id).catch(() => new Map()),
    ]);
    let photo = null;
    if (u.avatar_at && env.BIO_R2) { const o = await env.BIO_R2.get(avatarKey(u.id)).catch(() => null); if (o) { const a = new Uint8Array(await o.arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); photo = "data:image/jpeg;base64," + btoa(s); } }
    const iso = (t) => (t ? new Date(t).toISOString() : null);
    const out = {
      about: "Everything kept with your inflite.ai account that can be read. Chat's letters aren't here: they're end-to-end encrypted, with keys only your phones have.",
      exportedAt: iso(Date.now()),
      account: { id: u.id, name: u.name, handle: u.handle, email: u.email, emailConfirmed: !!u.email_ok, createdAt: iso(u.created_at), photo,
        ...appearanceOf(u) },
      signIn: {
        passkeys: pks.map((p) => ({ name: p.label, savedIn: p.provider, createdAt: iso(p.created_at), lastUsedAt: iso(p.used_at) })),
        devices: ss.map((s) => ({ device: s.label, place: s.place, signedInAt: iso(s.created_at), lastActiveAt: iso(s.seen_at) })),
        recentActivity: events.map((e) => ({ ...e, at: iso(e.at) })),
      },
      inflight: {
        place: u.place || null, location: u.lat != null ? { lat: u.lat, lon: u.lon, approximate: !!u.loc_approx } : null,
        friends: friends.map((f) => ({ handle: f.handle, name: f.name, since: iso(f.created_at) })),
        groups: groups.map((g) => ({ name: g.name, joinedAt: iso(g.joined_at), way: g.way })),
        chatWays: friends.map((f) => ({ handle: f.handle, way: f.way })),
        pigeons: { sent: pigeons?.sent || 0, received: pigeons?.received || 0 },
        passport: passport.map((p) => ({ place: p.place, firstAt: iso(p.first_at), times: p.n })),
        birds: birds.map((x) => ({ name: x.name, hatchedAt: iso(x.created_at), km: Math.round(x.km || 0) })),
        settings: { notifications: prefsOf(u), emailWhenPigeonsLand: !!u.notify_email, showWhenOnline: !u.hide_online, readReceipts: !u.no_receipts,
          shareNews: !u.hide_news, liveTracker: !u.hide_tracker, approximateLocation: !!u.loc_approx,
          pigeons: !!u.pigeons, newChatsStart: u.new_way === "instant" ? "instant" : "pigeon", showWhenTyping: !u.hide_typing },
      },
      weather: { places: wx.data?.places || [], settings: wx.data?.settings || {}, notifications: wx.data?.notify || null, devices: wxDevices.map((d) => d.label) },
      // (each activity's figures; its file, as imported, is in Fitness: Export everything)
      fitness: { ...(fxKept.data || {}), activities: fxActs.map((a) => ({ name: a.name, sport: a.sport, startedAt: iso(a.start), device: a.device, file: a.file, figures: a.sum,
        ...(fxReviews.has(a.id) ? { workoutReview: fxReviews.get(a.id) } : {}) })), nights: fxNights,
        upcoming: upcoming ? { updatedAt: iso(upcoming.at ?? upcoming.updatedAt), timeZone: upcoming.tz ?? upcoming.timeZone ?? null, units: upcoming.units ?? null, days: upcoming.days || {} } : null,
        sentToFriends: fxShares.map((x) => ({ day: x.day, sport: x.sport, until: iso(x.until) })),
        plansWaiting: fxOffers.map((x) => ({ start: iso(x.start), name: x.name, who: x.who, state: x.state })),
        // (each day's ride time, set in Fitness (Ride At) or by Today)
        plannedRoute: await exportRouteData(env, u.id),
        astraSetup: await astraSetup(env, u.id),
        astraRoad: await astraRoad(env, u.id),
        social: await exportSocialData(env, u.id),
        trainingSessions: await trainingRecords(env, u.id, {all:true}),
        rideTimes: (await fitnessTimes(env, u.id)).map((x) => ({ day: x.day, start: iso(x.start), stop: iso(x.stop), timeZone: x.tz, sport: x.sport, setBy: x.source })) },
      // (what you own and follow, each with its buys and sales; your ISA's year; its notifications)
      markets: {
        cash: mkCash.map((x) => ({ name: x.name, balance: x.amount, currency: "GBP", annualInterestRate: x.rate, ...(x.tier ? { rateAppliesToFirst: x.tier.limit, annualInterestRateAbove: x.tier.rate } : {}), payout: x.payout, account: x.account, addedAt: iso(x.added), updatedAt: iso(x.updated) })),
        holdings: mkList.map((x) => ({ symbol: x.symbol, name: x.name, shares: x.qty, averageCost: x.cost, account: x.account, boughtOn: x.since ? iso(x.since).slice(0, 10) : null, addedAt: iso(x.added), alertAt: x.alert ? `${x.alert}%` : null,
          buysAndSales: mkBuys.filter((b) => b.symbol === x.symbol).map((b) => ({ on: iso(b.at), shares: b.qty, priceEach: b.price })) })),
        isa: mkIsa ? { taxYear: mkIsa.year, paidIn: mkIsa.paid } : null,
        notifications: mkAlerts ? { priceAlerts: !mkAlerts.off, eveningWrap: mkAlerts.wrap, devices: mkAlerts.on } : null,
      },
      // (InFlite Today: the cards' order and those hidden, its morning notification, and how many devices it's on)
      today,
      files: { items: await exportFiles(env, u.id), note: "File contents can be downloaded from InFlite Files." },
      workspaces: await exportWorkspaces(env, u.id),
      continuation: (await readContinuity(env,u.id)).devices,
      system: await exportSystem(env,u.id),
      life: await exportLife(env,u.id),
      securityModule: await exportSecurity(env,u.id),
    };
    waitUntil(logEvent(env, u.id, "export", request));
    const res = json({});
    res.headers.set("Content-Disposition", `attachment; filename="inflite-account-${u.handle}.json"`);
    return new Response(await streamOrganiseExport(env,u.id,out),{status:res.status,headers:res.headers});
  }),

  // ---- deleting the account: in 7 days, unless it's kept. Signed out everywhere now; signing in again is only here,
  // to keep it; or the email's link keeps it ----
  "POST delete": route({ access: "fresh", origin: true, body: {} }, async ({ request, env, waitUntil, user: u, body: b }) => {
    if ((typeof b.confirm==="string"?b.confirm:"").trim().replace(/^@/, "").toLowerCase() !== u.handle) throw new HttpError(400, `Type ${u.handle} to confirm.`, "confirm");
    await consumeConfirmation(env,u,b.securityTicket,"account-delete",u.id);
    const token = randomToken(32), at = Date.now() + GRACE, D = await db(env);
    await D.batch([
      D.prepare("UPDATE pg_users SET delete_at = ?, delete_code = ? WHERE id = ?").bind(at, hex(await sha256(token)), u.id),
      D.prepare("DELETE FROM pg_sessions WHERE user_id = ?").bind(u.id),
    ]);
    waitUntil(logEvent(env, u.id, "delete-asked", request));
    // (only to an address that's been shown to be theirs: its Keep button stops the deletion. Unconfirmed, signing in keeps it)
    waitUntil(tell(env, u, { icon: "trash", title: "Your account will be deleted", subject: `Your account will be deleted on ${onDay(at)}`,
      line: `your account and everything kept with it, in every app on the site, will be deleted on ${onDay(at)}.`,
      after: "Changed your mind? Keep it with the button, or sign in at account.inflite.ai before then.",
      pill: ["clock", `On ${onDay(at)}`], when: false, button: { label: "Keep my account", url: `${pageOf(request, env)}/#keep=${token}` } }, linkOrigin(request)));
    return withoutSession(json({ ok: true, deleteAt: at }), request, env);
  }),
  "POST delete/cancel": route({ access: "session", deleting: true, origin: true }, async ({ request, env, waitUntil, user: u }) => {
    if (u.delete_at) {
      await (await db(env)).prepare("UPDATE pg_users SET delete_at = NULL, delete_code = NULL WHERE id = ?").bind(u.id).run();
      waitUntil(logEvent(env, u.id, "delete-cancelled", request));
    }
    return json(await view(env, { ...u, delete_at: null }));
  }),
  "POST delete/keep": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, waitUntil, readBody }) => {
    await limit(env, "confirm:" + clientIp(request), 20, 15 * 60e3);
    const token = String((await readBody()).token || "");
    if (!tokenOk(token)) throw new HttpError(400, "This link isn’t valid.");
    const D = await db(env), u = await D.prepare("SELECT id, handle, delete_at FROM pg_users WHERE delete_code = ?").bind(hex(await sha256(token))).first();
    if (!u) throw new HttpError(400, "This link has already been used, or the account’s gone.");
    await D.prepare("UPDATE pg_users SET delete_at = NULL, delete_code = NULL WHERE id = ?").bind(u.id).run();
    waitUntil(logEvent(env, u.id, "delete-cancelled", request));
    return json({ ok: true, handle: u.handle });
  }),

  // ---- "This wasn't me", from an email about a change to the account (functions/_account.js secureButton): every
  // device signed out, a new email waiting called off, any passkey added since the owner last showed the password before
  // it removed (ownerSince), and a reset link sent to the account's email, saying which stay. Only the link's needed: all
  // it does is lock the account down for its owner ----
  "POST secure": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, waitUntil, readBody }) => {
    await limit(env, "confirm:" + clientIp(request), 20, 15 * 60e3);
    const token = String((await readBody()).token || "");
    if (!tokenOk(token)) throw new HttpError(400, "This link isn’t valid.");
    const recovered = await recoverAccount(env, token, "secure");
    if (!recovered) throw new HttpError(400, "This security link is no longer valid. To secure your account, use “Forgot password?” on the sign-in page.");
    const { u, kept, reset } = recovered;
    waitUntil(logEvent(env, u.id, "secured", request));
    const sent = reset ? await resetMail(env, request, u, reset, {
      line: "you told us a change to your account wasn’t you, so every device was signed out. Choose a new password to sign in again.",
      after: "Anything added since you last used your password, like a passkey, was removed too." + keptLine(kept) }).then(() => true, () => false) : false;
    return withoutSession(json({ ok: true, email: sent ? hide(u.email) : null, kept }), request, env);
  }),
  // ---- an email change undone, from the old address's link (good for 7 days): the old address back, every device signed
  // out, any passkey added since the owner last showed the password (before the hour before the change: ownerSince)
  // removed, and a reset link sent to it, saying which stay ----
  "POST email/undo": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, waitUntil, readBody }) => {
    await limit(env, "confirm:" + clientIp(request), 20, 15 * 60e3);
    const token = String((await readBody()).token || "");
    if (!tokenOk(token)) throw new HttpError(400, "This link isn’t valid.");
    const recovered = await recoverAccount(env, token, "undo");
    if (!recovered) throw new HttpError(400, "This undo link is no longer valid. Ask the person who runs the site for help.");
    const { u, kept, reset } = recovered;
    waitUntil(logEvent(env, u.id, "email-undone", request, hide(u.email)));
    const sent = reset ? await resetMail(env, request, u, reset, {
      line: "your account’s email is back to this address, and every device was signed out. Choose a new password to sign in again.",
      after: "Any passkey added since you last used your password was removed too." + keptLine(kept) }).then(() => true, () => false) : false;
    return withoutSession(json({ ok: true, email: hide(u.email), sent, kept }), request, env);
  }),
};

// The site's admin (the linked account's, here: functions/api/pigeon), each change noted in its Recent activity too
const ADMIN_DID = { "admin/reset": "Made a password reset", "admin/signout": "Signed an account out", "admin/pigeons": "Gave pigeons",
  "admin/delete": "Deleted an account", "admin/invite": "Made an invite", "admin/invite-revoke": "Cancelled an invite", "admin/test-email": "Ran an email delivery test",
  "admin/message-delete": "Deleted a message" };
for (const [k, fn] of Object.entries(ADMIN_ROUTES)) {
  const did = ADMIN_DID[k.split(" ")[1]];
  ROUTES[k] = did ? wrapRoute(fn, async (ctx) => {
    const res = await fn(ctx), u = res.ok && await cookieUser(ctx.request, ctx.env);
    if (u) ctx.waitUntil(logEvent(ctx.env, u.id, "admin", ctx.request, did));
    return res;
  }) : fn;
}

// The sign-in page's half (auth.<site>: functions/_acctapp.js): signing in, a computer signed in by phone, making an
// account, a new password, handing a sign-in back to an app, and signing out; who's signed in, and what a sign-in
// needs on the way (a passkey made, Chat's key, the password checked against breaches, an account being deleted kept,
// as it says so there when an app's waiting). Nothing else is answered there.
// The first of them (AUTH_ONLY) are answered only there, wherever the site has it: so the account's page never takes
// a password to sign in with, or makes a sign-in. (Locally, with no such address, the account's page does both.)
const AUTH_ONLY = new Set(["POST signin/salt", "POST signin/password", "POST signin/passkey", "POST signin/qr", "POST signin/qr/wait", "POST signin/qr/refuse",
  "POST signin/qr/take", "POST handback", "POST join", "POST signup", "POST reset/request", "POST reset/check", "POST reset/complete"]);
// (a computer's code, said yes or no to by a phone: at either, as the phone's camera opens the sign-in page, and the
// account's page has a scanner of its own)
const AUTH_ROUTES = new Set([...AUTH_ONLY, "POST qr/look", "POST qr/answer", "POST signin/options", "POST signin/said", "POST signout", "GET appearance", "GET me", "GET me/photo", "GET handle", "POST reauth", "POST password/vault",
  "POST delete/cancel", "POST password/upgrade", "POST password/checked", "GET pwned", "POST passkeys/options", "POST passkeys", "POST passkeys/vault"]);

export async function onRequest(context) {
  const ctx = schemaContext(context);
  const url = new URL(ctx.request.url), parts = [].concat(ctx.params.path || []);
  const key = `${ctx.request.method} ${canonicalHiveAccountPath(parts.join("/"))}`, route = ROUTES[key];
  // (only at the account's own address, or the sign-in page's, each its own half)
  const auth = isAuth(url, ctx.env);
  if (!route || !(auth || isAccount(url, ctx.env))) return json({ error: "Not found." }, 404);
  if (auth ? !AUTH_ROUTES.has(key) : AUTH_ONLY.has(key) && siteOf(url.hostname, ctx.env)) return json({ error: "Not found." }, 404);
  try { return await route(ctx); }
  catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, field: e.field }, e.status);
    const code = await logError(ctx.env, "account api", e);
    return json({ error: "Something went wrong. Try again in a moment.", code }, 500);
  }
}
