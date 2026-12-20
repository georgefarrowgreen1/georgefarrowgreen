import { routines } from "./_hive-routines.js";
import { json, signedIn, cookieGuards } from './_accountapi.js';
import { routes } from './_routes.js';
import { hiveOwner } from './_hive-service.js';
import { hiveRideLimitKey } from './_hive-compat.js';
import { hex, HttpError, pace, sha256 } from './_pigeon.js';
import { privateResponse, securityOrigin } from './_security-core.js';
import { cyclingSummary } from './_hive-fitness.js';
import { rideOverview } from './_hive-ride-planner.js';
import { reviewRecordedRide } from './_hive-ride-review.js';
import { readRideWatch, readRideReceipt, commitRideWatch, stopRideWatch, keepRideWatch } from './_hive-ride-store.js';

const hash = value => sha256(JSON.stringify(value)).then(hex);
const revision = value => Number.isSafeInteger(value) && value >= 0;
const conflict = () => new HttpError(409, 'The ride, forecast or calendar has changed. Review the departure again.');

// Only the fields the rider saw affect approval. Calendar titles and private
// route geometry stay out of the receipt and out of notification payloads.
function reviewKey(preview, choice) {
  return hash([preview.route.version, preview.day, preview.minutes, preview.returnBy, preview.timezone,
    preview.expectedRevision, preview.calendarVersion ?? 0, choice.start, choice.end,
    choice.rainChance, choice.gust, choice.daylight, choice.forecastPartial, preview.warningCoverage,
    (choice.warnings || []).map(({event, issuer, level, area}) => [event, issuer, level, area])]);
}

function fields(input, allowed) {
  if (Object.keys(input).some(key => !allowed.includes(key))) throw new HttpError(400, 'Check the ride watch settings.');
}
const goalFields = ['day', 'minutes', 'returnBy'];
function checkGoal(input) {
  if (input.day != null && (typeof input.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(input.day)) ||
      input.minutes != null && (!Number.isSafeInteger(input.minutes) || input.minutes < 1 || input.minutes > 1440) ||
      input.returnBy != null && (typeof input.returnBy !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.returnBy))) {
    throw new HttpError(400, 'Check the day, duration and return time.');
  }
  return {day: input.day, minutes: input.minutes, returnBy: input.returnBy};
}

async function previewRide(env, owner, input) {
  fields(input, goalFields);
  const {calendarFingerprint, ...preview} = await rideOverview(env, owner, checkGoal(input));
  if (preview.state !== 'ready') return preview;
  const choices = await Promise.all(preview.choices.map(async choice => ({...choice, reviewKey: await reviewKey(preview, choice)})));
  return {...preview, choices};
}

async function confirmRide(env, owner, input) {
  fields(input, [...goalFields, 'routeVersion', 'start', 'expectedRevision', 'calendarVersion', 'mode', 'maxEarlier', 'operationId', 'reviewKey']);
  const goal = checkGoal(input);
  const {start, expectedRevision, routeVersion, mode, maxEarlier, operationId} = input;
  const calendarVersion = input.calendarVersion ?? 0;
  if (!input.day || !input.minutes || !Number.isSafeInteger(start) || !revision(expectedRevision) ||
      !revision(calendarVersion) || typeof routeVersion !== 'string' || !routeVersion || routeVersion.length > 128 ||
      !['suggest','auto'].includes(mode) || !Number.isInteger(maxEarlier) ||
      (mode === 'suggest' ? maxEarlier !== 0 : maxEarlier < 1 || maxEarlier > 30) ||
      typeof operationId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(operationId) ||
      !/^[a-f0-9]{64}$/.test(input.reviewKey || '')) throw new HttpError(400, 'Review the ride and confirm the selected departure.');
  const requestSignature = await hash([goal.day,goal.minutes,goal.returnBy ?? null,routeVersion,start,expectedRevision,calendarVersion,mode,maxEarlier,input.reviewKey]);
  const receipt = () => readRideReceipt(env, owner, operationId, requestSignature);
  const previous = await receipt();
  if (previous) return {watch: previous};
  const current = await rideOverview(env, owner, goal);
  const choice = current.state === 'ready' && current.choices.find(option => option.start === start);
  if (!choice || current.route.version !== routeVersion || current.expectedRevision !== expectedRevision ||
      (current.calendarVersion ?? 0) !== calendarVersion || await reviewKey(current, choice) !== input.reviewKey) {
    // A concurrent retry may have committed while forecasts were loading.
    const committed = await receipt();
    if (committed) return {watch: committed};
    throw conflict();
  }
  return {watch: await commitRideWatch(env, owner, {
    day: current.day, minutes: current.minutes, returnBy: current.returnBy, routeVersion, start, end: choice.end,
    timezone: current.timezone, expiresAt: start,
    forecastBaseline: {rainChance: choice.rainChance, gust: choice.gust, daylight: choice.daylight, warnings: choice.warnings.length},
    mode, maxEarlier, expectedRevision, calendarVersion, calendarFingerprint: current.calendarFingerprint, operationId, requestSignature
  })};
}

// Hive's administrators only: from InFlite's page, signed in with the site's cookie, as the account the page has
// (X-Inflite-Ride-Owner), and that's the site's admin, with a passkey (hiveOwner); paced, then a body where one's taken
const route = routes({ ...cookieGuards(), origin: securityOrigin, admin: async (ctx) => {
  const user = await signedIn(ctx.request, ctx.env), owner = String(user.id);
  if (ctx.request.headers.get('X-Inflite-Ride-Owner') !== owner) throw new HttpError(409, 'Your account changed. Reopen Hive.');
  if (!await hiveOwner(ctx.env, owner)) throw new HttpError(403, 'Hive is available to InFlite administrators.');
  return user;
} });
function handle(action) {
  const reads = action === 'performance' || action === 'read';
  return route({ access: 'admin', origin: true, ...(reads ? {} : { body: { limit: 4096, lazy: true } }) }, async ({request, env, user, readBody}) => {
    const owner = String(user.id);
    await pace(env, hiveRideLimitKey(owner), 120, 60000);
    if (action === 'performance') {
      const race = new URL(request.url).searchParams.get("race") === "1";
      const week = new URL(request.url).searchParams.get("week") === "1";
      return privateResponse(json(await cyclingSummary(env,owner,{race,week})));
    }
    if (action === 'read') return privateResponse(json({watch: await readRideWatch(env, owner)}));
    const input = await readBody();
    if (action === "routines") return privateResponse(json(await routines(env, owner, input)));
    if (action === 'preview' || action === 'confirm') {
      await pace(env, hiveRideLimitKey(owner, 'forecast'), 40, 3600000);
      return privateResponse(json(await (action === 'preview' ? previewRide : confirmRide)(env, owner, input)));
    }
    fields(input, action === 'review' ? ['expectedRevision', 'activityId'] : ['expectedRevision']);
    if (!revision(input.expectedRevision) || !input.expectedRevision) throw new HttpError(400, 'Refresh the ride watch.');
    if (action === 'review') {
      const watch = await readRideWatch(env, owner);
      if (!watch || watch.revision !== input.expectedRevision) throw conflict();
      return privateResponse(json(await reviewRecordedRide(env, owner, watch, input.activityId)));
    }
    const change = action === 'stop' ? stopRideWatch : keepRideWatch;
    return privateResponse(json({watch: await change(env, owner, input.expectedRevision)}));
  });
}

export const HIVE_RIDE_ROUTES = {
  "POST today/hive-routines": handle("routines"),
  'GET today/hive-ride/performance': handle('performance'),
  'GET today/hive-ride': handle('read'),
  'POST today/hive-ride/preview': handle('preview'),
  'POST today/hive-ride/confirm': handle('confirm'),
  'POST today/hive-ride/keep': handle('keep'),
  'POST today/hive-ride/review': handle('review'),
  'POST today/hive-ride/stop': handle('stop')
};
