import { hiveOwner } from "./_hive-service.js";
import { hiveRideNotificationTag } from "./_hive-compat.js";
import { rideOverview } from "./_hive-ride-planner.js";
import { commitRideWatch, dueRideOwners, readRideWatch, updateRideWatch } from "./_hive-ride-store.js";
import { isQuiet, prefsOf, pushToSub } from "./_notify.js";
import { LIVE_PARENT, SESSION_MAX, SESSION_TTL } from "./_pigeon.js";
import { tddb } from "./_today.js";

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const ACTIVE = new Set(["watching", "suggestion"]);

function complete(choice) {
  return !!choice && choice.forecastPartial === false && Number.isFinite(choice.rainChance)
    && Number.isFinite(choice.gust) && Array.isArray(choice.warnings);
}

const baselineOf = option => ({ rainChance: option.rainChance, gust: option.gust, daylight: option.daylight, warnings: option.warnings.length });
const knownBaseline = value => value && Number.isFinite(value.rainChance) && Number.isFinite(value.gust)
  && typeof value.daylight === "boolean" && Number.isInteger(value.warnings);

function alternative(watch, preview, now) {
  const current = preview.currentChoice;
  if (!complete(current) || current.start !== watch.start || preview.warningCoverage !== "complete") return null;
  const baseline = watch.forecastBaseline;
  const basis = watch.originalStart;
  const bounded = start => Number.isSafeInteger(basis) && Number.isInteger(watch.maxEarlier)
    && watch.maxEarlier > 0 && watch.maxEarlier <= 30 && start < watch.start
    && start >= basis - watch.maxEarlier * MINUTE;
  const candidates = [];
  for (const option of preview.choices || []) {
    if (!complete(option) || option.start === watch.start || option.start <= now || option.warnings.length
      || option.daylight !== true || option.calendarConflict || option.afterReturnBy
      || option.end - option.start !== watch.end - watch.start) continue;
    // Never trade more wind for shelter from rain, or more rain for lighter wind.
    const lessRain = option.rainChance <= current.rainChance, lessWind = option.gust <= current.gust;
    if (!lessRain || !lessWind) continue;
    let reason, kind;
    if (current.calendarConflict) { kind = "calendar"; reason = "Your current departure overlaps a Calendar event. This time is free."; }
    else if (!knownBaseline(baseline)) continue;
    else if (current.warnings.length > baseline.warnings) { kind = "warning"; reason = "There is a new official warning at your planned time. None were reported for this departure."; }
    else if (current.daylight === false && baseline.daylight) { kind = "daylight"; reason = "The whole route is forecast to be in daylight at this time."; }
    else if (current.rainChance >= 40 && current.rainChance - baseline.rainChance >= 10 && current.rainChance - option.rainChance >= 20) {
      kind = "rain"; reason = `The highest chance of rain along the route drops from ${current.rainChance}% to ${option.rainChance}%.`;
    } else if (current.gust >= 35 && current.gust - baseline.gust >= 5 && current.gust - option.gust >= 10) {
      kind = "wind"; reason = `The strongest forecast gust drops from ${Math.round(current.gust)} to ${Math.round(option.gust)} km/h.`;
    } else continue;
    const automatic = watch.mode === "auto" && bounded(option.start)
      && current.daylight === true && !current.calendarConflict && !current.afterReturnBy
      && !current.warnings.length && typeof preview.calendarFingerprint === "string";
    candidates.push({ ...option, automatic, reason, fingerprint: [kind, watch.start, option.start].join("-") });
  }
  // The planner already ranks departures. Prefer a qualifying time inside the rider's rule.
  return candidates.find(option => option.automatic) || candidates[0] || null;
}

export async function recipients(env, owner, now) {
  const db = await tddb(env), D = db.withSession ? db.withSession("first-primary") : db;
  const user = await D.prepare(`SELECT u.notify_prefs FROM pg_users u JOIN td_prefs p ON p.user_id=u.id
    WHERE u.id=? AND u.delete_at IS NULL AND p.push_on=1 AND p.push_every=1`).bind(owner).first();
  if (!user) return { devices: [] };
  const prefs = prefsOf(user);
  if (isQuiet(prefs, now)) return { devices: [] };
  const devices = (await D.prepare(`SELECT d.endpoint,d.p256dh,d.auth,d.user_id,d.session FROM td_push d
    JOIN pg_sessions s ON s.hash=d.session AND s.user_id=d.user_id
    WHERE d.user_id=?1 AND s.seen_at>=?2 AND s.created_at>=?3 AND (${LIVE_PARENT})`).bind(owner, now - SESSION_TTL, now - SESSION_MAX).all()).results;
  return { devices, details: prefs.names };
}

async function deliver(env, owner, watch, now, deps) {
  if (!watch?.pendingAlert) return;
  const fingerprint = watch.pendingAlert, {devices, details} = await deps.recipients(env, owner, now);
  if (!devices.length || !(await deps.allowed(env, owner))) return;
  const at = deps.clock();
  if (at >= Math.min(watch.start, watch.expiresAt, watch.suggestion?.start ?? Infinity)) return;
  // A stop or a newer forecast invalidates the delivery claim. Keeping the pending
  // value through delivery also makes an interrupted request retryable.
  const claim = await deps.update(env, owner, watch.revision, { nextCheck: Math.min(at + 10 * MINUTE, watch.start, watch.expiresAt) });
  if (!claim || claim.pendingAlert !== fingerprint) return;
  const time = value => new Intl.DateTimeFormat("en-GB", { timeZone: claim.timezone, hour: "2-digit", minute: "2-digit" }).format(value);
  let title = "Review your ride plan", body = "Your route or calendar event changed. Open Hive to review your plan.";
  if (fingerprint.startsWith("moved-")) {
    title = "Your ride time changed";
    body = `Hive moved your ride and Calendar event to ${time(claim.start)} under your rule.`;
  } else if (claim.suggestion) {
    title = "Another departure for your ride";
    body = `${time(claim.suggestion.start)} is available. ${claim.suggestion.reason}`;
  }
  const note = { app: "hive", title: details ? title : "Hive", body: details ? body : "Open Hive to review your ride.", url: "/hive/#ride-watch", tag: hiveRideNotificationTag(claim.id),
    ttl: Math.max(1, Math.min(3600, Math.floor((Math.min(claim.start, claim.expiresAt, claim.suggestion?.start ?? Infinity) - at) / 1000))) };
  const results = await Promise.allSettled(devices.map(device => deps.push(env, device, note)));
  if (results.some(result => result.status === "fulfilled" && result.value === "sent")) {
    await deps.update(env, owner, claim.revision, { lastAlert: fingerprint, pendingAlert: null, nextCheck: watch.nextCheck });
  }
}

const defaults = { due: dueRideOwners, read: readRideWatch, update: updateRideWatch, commit: commitRideWatch,
  overview: rideOverview, allowed: hiveOwner, recipients, push: pushToSub, clock: Date.now };

async function checkOwner(env, owner, now, deps) {
  const watch = await deps.read(env, owner);
  if (!watch || watch.nextCheck > now || watch.status === "stopped") return;
  const patch = values => deps.update(env, owner, watch.revision, values);
  if (!await deps.allowed(env, owner)) {
    await patch({ status: "stopped", suggestion: null, pendingAlert: null, nextCheck: watch.expiresAt });
    return;
  }
  const until = Math.min(watch.start, watch.expiresAt);
  if (until <= now) {
    await patch({ status: "expired", suggestion: null, pendingAlert: null, nextCheck: until });
    return;
  }
  const nextCheck = Math.min(until, now + (until - now > 12 * HOUR ? HOUR : 15 * MINUTE));
  if (!ACTIVE.has(watch.status)) {
    if (watch.pendingAlert) await deliver(env, owner, await patch({nextCheck}), now, deps);
    return;
  }
  const overview = await deps.overview(env, owner, { day: watch.day, minutes: watch.minutes, returnBy: watch.returnBy, now });
  const nowAfter = deps.clock();
  if (until <= nowAfter) {
    await patch({ status: "expired", suggestion: null, pendingAlert: null, nextCheck: until });
    return;
  }
  if (!await deps.allowed(env, owner)) return;
  if (overview.state === "no-route" || (overview.route && (overview.route.id !== watch.routeId || overview.route.version !== watch.routeVersion))
    || (Object.hasOwn(overview, "calendarVersion") && overview.state !== "calendar-unavailable" && overview.calendarVersion !== watch.calendarVersion)) {
    const changed = await patch({ status: "changed", suggestion: null, pendingAlert: "changed-" + watch.start, nextCheck });
    await deliver(env, owner, changed, nowAfter, deps);
    return;
  }
  if (overview.state !== "ready" || !overview.route || overview.calendarVersion !== watch.calendarVersion) {
    const waiting = await patch({ nextCheck, status: "watching", suggestion: null,
      pendingAlert: watch.pendingAlert?.startsWith("moved-") ? watch.pendingAlert : null });
    await deliver(env, owner, waiting, nowAfter, deps);
    return;
  }
  const best = alternative(watch, overview, nowAfter);
  if (!best || (watch.lastAlert === best.fingerprint && watch.status !== "suggestion")) {
    const waiting = await patch({ nextCheck, status: "watching", suggestion: null,
      ...(!knownBaseline(watch.forecastBaseline) && complete(overview.currentChoice) && overview.currentChoice.start === watch.start &&
        overview.currentChoice.daylight !== null && overview.warningCoverage === "complete" ? { forecastBaseline: baselineOf(overview.currentChoice) } : {}),
      pendingAlert: watch.pendingAlert?.startsWith("moved-") ? watch.pendingAlert : null });
    await deliver(env, owner, waiting, nowAfter, deps);
    return;
  }
  if (best.automatic) {
    const saved = await deps.commit(env, owner, { day: watch.day, routeVersion: watch.routeVersion, start: best.start, end: best.end,
      minutes: watch.minutes, timezone: watch.timezone, returnBy: watch.returnBy, expiresAt: Math.min(watch.expiresAt, best.start), mode: watch.mode,
      maxEarlier: watch.maxEarlier, expectedRevision: watch.revision,
      calendarVersion: watch.calendarVersion, calendarFingerprint: overview.calendarFingerprint, forecastBaseline: baselineOf(best) },
    { now: nowAfter, automatic: true });
    await deliver(env, owner, saved, nowAfter, deps);
    return;
  }
  const { start, end, reason, fingerprint } = best;
  const suggested = await patch({ nextCheck, status: "suggestion", suggestion: { start, end, reason, fingerprint },
    pendingAlert: watch.lastAlert === fingerprint ? null : fingerprint });
  await deliver(env, owner, suggested, nowAfter, deps);
}

// Runs under the authenticated Today tick. Only due watches touch the forecast service.
export async function rideWatchTick(env, now = Date.now(), overrides = {}) {
  const deps = { ...defaults, ...overrides }, owners = await deps.due(env, now, 8);
  let errors = 0;
  for (const owner of owners) {
    try { await checkOwner(env, owner, now, deps); }
    catch (error) { if (error?.status !== 409) errors++; }
  }
  return { due: owners.length, errors };
}
