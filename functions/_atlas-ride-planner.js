// Atlas plans against the rider's saved Fitness route and the same Calendar
// stores used by Today. Event contents are never included in the overview.
import { estimate } from "../fitness/routes-geometry.js";
import { validDay } from "../fitness/routes-store.js";
import { HttpError } from "./_http.js";
import { routePlan } from "./_fitroutes.js";
import { rideDepartures } from "./_ride-departures.js";
import { calendarEvents } from "./_life410.js";
import { getRecord, listRecords } from "./_organise400.js";
import { readRideWatch } from "./_atlas-ride-store.js";

const DAY = 86400000;
const WALL_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const dateFormatter = zone => new Intl.DateTimeFormat("en-CA", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
});

function routePreview({ route, version, day, time, tz }) {
  // A compact overview keeps the first/last points and every real checkpoint.
  // Fitness remains the source for full-resolution navigation.
  const indices = new Set([0, route.coords.length - 1, ...(route.pinIndices || [])]);
  const stride = Math.max(1, Math.ceil(route.coords.length / 192));
  for (let i = 0; i < route.coords.length; i += stride) indices.add(i);
  return {
    id: route.id, name: route.name, version: version || null, day, time, timezone: tz,
    metres: route.metres, ascent: route.ascent, surface: route.surface,
    provider: route.source === "imported-gpx" ? "Imported GPX" : "BRouter / OpenStreetMap",
    pins: (route.pins || []).map(([lon, lat], index) => ({ lon, lat, label: "Checkpoint " + (index + 1) })),
    line: [...indices].sort((a, b) => a - b).map(index => route.coords[index].slice(0, 2)),
  };
}

async function personalEvents(env, owner, range) {
  const records = [];
  let cursor;
  do {
    const page = await listRecords(env, owner, { ...range, kind: "calendar", limit: 100, ...(cursor && { cursor }) });
    records.push(...page.records);
    cursor = page.cursor;
    if (cursor && records.length >= 1000) throw new Error("Calendar range is too dense.");
  } while (cursor);
  return records;
}

async function linkedEvent(env, owner, watch) {
  if (!watch?.calendarId) return null;
  try {
    const { record } = await getRecord(env, owner, { kind: "calendar", id: watch.calendarId });
    return !record.allDay && record.links.some(link => link.app === "fitness" && link.id === watch.routeId) ? record : null;
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

const sources = { routePlan, readRideWatch, rideDepartures, calendarEvents, personalEvents, linkedEvent };

async function readBusy(env, owner, day, watch, io) {
  const midnightUTC = Date.parse(day + "T00:00Z");
  // Calendar's feed parser retrieves date-only events by UTC date. Pad the
  // retrieval interval to cover every zone and routes finishing the next day.
  const from = midnightUTC - 2 * DAY, to = midnightUTC + 4 * DAY;
  const range = { from, to, fromDate: new Date(from).toISOString().slice(0, 10), toDate: new Date(to).toISOString().slice(0, 10) };
  const [personal, imported, linked] = await Promise.all([
    io.personalEvents(env, owner, range),
    io.calendarEvents(env, owner, { from, to }, { busyOnly: true }),
    io.linkedEvent(env, owner, watch),
  ]);
  if (imported.events.length >= 1000 || imported.warnings.length) throw new Error("Incomplete subscription coverage.");
  // A native edit while reading invalidates the preview; the following commit
  // also compares the observed version to protect against a subsequent edit.
  const selected = linked && personal.find(event => event.id === linked.id);
  if (selected && selected.version !== linked.version) throw new Error("Calendar changed while loading.");
  const events = personal.filter(event => event.id !== linked?.id).concat(imported.events);
  const zones = new Map(), timed = [];
  for (const event of events) {
    if (!event.allDay) {
      timed.push(event);
      continue;
    }
    if (!zones.has(event.timezone)) {
      zones.set(event.timezone, { dates: dateFormatter(event.timezone), days: [] });
    }
    zones.get(event.timezone).days.push({ start: event.startDate, end: event.endDate });
  }
  return {
    calendarVersion: linked?.version ?? null,
    calendarFingerprint: imported.calendars.map(c => [c.id, c.version, c.syncedAt].join(":")).sort().join(","),
    overlaps(start, end) {
      // Use half-open intervals. An all-day event belongs to its original
      // zone even when the cyclist rides across the International Date Line.
      if (timed.some(event => start < event.end && end > event.start)) return true;
      for (const { dates, days } of zones.values()) {
        const first = dates.format(start), last = dates.format(end - 1);
        if (days.some(event => first < event.end && last >= event.start)) return true;
      }
      return false;
    },
  };
}

function warningLevel(option) {
  return option.warnings.reduce((highest, warning) => Math.max(highest, Number(warning.level) || 1), 0);
}

function rankChoices(choices, preferred) {
  return choices.sort((a, b) =>
    warningLevel(a) - warningLevel(b) ||
    Number(a.forecastPartial) - Number(b.forecastPartial) ||
    Number(b.daylight === true) - Number(a.daylight === true) ||
    (a.rainChance ?? 101) - (b.rainChance ?? 101) ||
    (a.gust ?? Infinity) - (b.gust ?? Infinity) ||
    (preferred == null ? 0 : Math.abs(a.start - preferred) - Math.abs(b.start - preferred)) ||
    a.start - b.start);
}

export async function rideOverview(env, owner, { day, minutes, returnBy, now = Date.now() } = {}, io = sources) {
  const [plan, watch] = await Promise.all([io.routePlan(env, owner), io.readRideWatch(env, owner)]);
  const base = { choices: [], expectedRevision: watch?.revision ?? 0, calendarVersion: null };
  if (!plan) return { ...base, state: "no-route" };
  const route = routePreview(plan);
  if (!route.version) return { ...base, route, state: "route-needs-saving" };
  const bound = watch?.routeId === route.id && watch.end > now ? watch : null;
  const dates = dateFormatter(plan.tz), today = dates.format(now);
  day ??= plan.day < today ? today : plan.day;
  if (!validDay(day) || day < today || day > dates.format(now + 30 * DAY)) {
    throw new HttpError(400, "Choose a ride within the next 30 days.");
  }
  minutes ??= bound?.minutes ?? Math.min(1440, estimate(plan.route));
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new HttpError(400, "Choose a duration between 1 and 1,440 minutes.");
  if (returnBy === undefined) returnBy = bound?.returnBy ?? null;
  if (returnBy != null && (typeof returnBy !== "string" || !WALL_TIME.test(returnBy))) throw new HttpError(400, "Choose a valid return time.");
  const context = { ...base, route, day, minutes, returnBy, timezone: plan.tz };
  const [forecast, schedule] = await Promise.all([
    io.rideDepartures(env, { ...plan, day }, { now, minutes, fullDay: true, savedStart: bound?.start }),
    readBusy(env, owner, day, bound, io).catch(() => null),
  ]);
  if (!schedule) return { ...context, state: "calendar-unavailable" };
  context.calendarVersion = schedule.calendarVersion;
  context.calendarFingerprint = schedule.calendarFingerprint;
  if (forecast.state !== "ready") return { ...context, state: forecast.state };
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: plan.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const options = forecast.departures.map(option => ({
    ...option,
    calendarConflict: schedule.overlaps(option.start, option.end),
    afterReturnBy: returnBy != null && (dates.format(option.end) !== day || clock.format(option.end) > returnBy),
  }));
  const currentChoice = options.find(option => option.planned) || null;
  const choices = rankChoices(options.filter(option => !option.calendarConflict && !option.afterReturnBy), currentChoice?.start);
  return { ...context, state: choices.length ? "ready" : "no-window", warningCoverage: forecast.warningCoverage, choices, currentChoice };
}
