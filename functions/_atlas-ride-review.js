import { fitdb } from './_fitness.js';
import { HttpError } from './_http.js';

const DAY = 86400000;
const metric = value => Number.isFinite(value) && value >= 0 ? value : null;

export function rideComparison(record, now) {
  let data;
  try { data = JSON.parse(record.sum); } catch { data = null; }
  const seconds = metric(data?.secs);
  const elapsedSeconds = seconds > 0 && seconds * 1000 <= now - record.start ? seconds : null;
  const moving = metric(data?.moving);
  const movingSeconds = moving !== null && (elapsedSeconds === null || moving <= elapsedSeconds) ? moving : null;
  return {
    id: record.id, name: record.name, start: record.start,
    end: elapsedSeconds === null ? null : record.start + elapsedSeconds * 1000,
    elapsedSeconds, movingSeconds,
    stoppedSeconds: elapsedSeconds === null || movingSeconds === null ? null : elapsedSeconds - movingSeconds,
    distanceMetres: metric(data?.dist),
    avgPower: metric(data?.avgPwr), avgHeartRate: metric(data?.avgHr) || null, avgCadence: metric(data?.avgCad)
  };
}

// Let the rider identify the recording. An activity near a planned departure
// can belong to a different ride. A recording is never attached by proximity.
export async function reviewRecordedRide(env, owner, watch, activityId, now = Date.now()) {
  if (now < watch.end) throw new HttpError(409, 'The ride review opens after the planned finish.');
  const localDay = new Intl.DateTimeFormat('en-CA', {timeZone: watch.timezone, year:'numeric', month:'2-digit', day:'2-digit'});
  const day = localDay.format(watch.start);
  const db = await fitdb(env);
  const where = "user_id = ? AND sport = 'ride' AND indoor = 0 AND start BETWEEN ? AND ?";
  const range = [owner, watch.start - DAY * 1.1, Math.min(watch.start + DAY * 1.1, now)];
  if (activityId !== undefined) {
    if (typeof activityId !== 'string' || !/^[\w-]{1,40}$/.test(activityId)) throw new HttpError(400, 'Choose a recorded ride.');
    const row = await db.prepare('SELECT id, name, start, sum FROM fx_acts WHERE ' + where + ' AND id = ?').bind(...range, activityId).first();
    if (!row || localDay.format(row.start) !== day) throw new HttpError(404, 'That ride is no longer available for this day.');
    return {activities:[], comparison:rideComparison(row, now)};
  }
  const rows = await db.prepare('SELECT id, name, start FROM fx_acts WHERE ' + where + ' ORDER BY ABS(start - ?), id LIMIT 100').bind(...range, watch.start).all();
  return {activities:rows.results.filter(row => localDay.format(row.start) === day), comparison:null};
}
