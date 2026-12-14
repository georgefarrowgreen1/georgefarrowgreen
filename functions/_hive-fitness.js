// The interactive Hive reader gets aggregates only. Never pass source records,
// free text, routes, device metadata or equipment names to a conversation.
import { period } from "../fitness/performance-model.js";
import { fitdb, kept } from "./_fitness.js";

const positive = (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : null);
export async function cyclingSummary(env, owner, { race = false, week = false, now = Date.now() } = {}) {
  const db = await fitdb(env);
  const { data } = await kept(env, owner);
  const ftp = positive(data?.profile?.ftp);
  const { results } = await db
    .prepare(
      `SELECT start, 'ride' AS sport,
    json_extract(sum,'$.avgPwr') AS avgPwr,json_extract(sum,'$.moving') AS moving,
    json_extract(sum,'$.avgHr') AS avgHr,json_extract(sum,'$.drift') AS drift,
    json_extract(sum,'$.curve."120"') AS w120,json_extract(sum,'$.curve."300"') AS w300,
    json_extract(sum,'$.curve."600"') AS w600,json_extract(sum,'$.curve."1200"') AS w1200
    FROM fx_acts WHERE user_id=? AND sport='ride' AND start>=? AND start<? AND json_valid(sum)
    ORDER BY start DESC LIMIT 1001`,
    )
    .bind(owner, now - 180 * 86400000, now)
    .all();
  const rows = results.slice(0, 1000).map((r) => ({
    sport: "ride",
    start: r.start,
    sum: {
      avgPwr: positive(r.avgPwr),
      moving: positive(r.moving),
      avgHr: positive(r.avgHr),
      drift: r.drift,
      curve: { 120: positive(r.w120), 300: positive(r.w300), 600: positive(r.w600), 1200: positive(r.w1200) },
    },
  }));
  function window(end, days) {
    const v = period(rows, end, days, ftp);
    return {
      rides: v.rides,
      ridesWithPower: v.measured,
      hours: +v.hours.toFixed(1),
      best20minWatts: v.best20,
      estimatedCriticalPowerW: v.cp,
      workReserveKJ: v.reserve,
      confidence: v.confidence,
      steadyWattsPerBpm: v.efficiency == null ? null : +v.efficiency.toFixed(2),
    };
  }
  const summary = {
    asOfUTC: new Date(now).toISOString(),
    ftpWatts: ftp,
    truncated: results.length > 1000,
    history: [30, 60, 90].map((days) => ({
      days,
      recent: window(now, days),
      previous: window(now - days * 86400000, days),
    })),
  };
  if (week) summary.week = {recent:window(now,7),previous:window(now-7*86400000,7)};
  if (!race) return summary;
  summary.syncedTimeTrials = [];
  if (!(await db.prepare("SELECT 1 AS ready FROM sqlite_master WHERE type='table' AND name='fx_races'").first()))
    return summary;
  const { results: records } = await db
    .prepare(
      `SELECT json_extract(p.data,'$.eventAt') AS eventAt,
    json_extract(p.data,'$.goalS') AS goal,json_extract(p.data,'$.timeS') AS predicted,json_extract(p.data,'$.distanceM') AS distance,
    json_extract(p.data,'$.options.ftpWatts') AS ftp,json_extract(p.data,'$.options.cda') AS cda,
    json_extract(p.data,'$.options.wind.start') AS forecast,
    json_extract(r.data,'$.actual') AS actual,json_extract(r.data,'$.raceStart') AS started,
    json_extract(p.data,'$.savedAt') AS saved
    FROM fx_races p LEFT JOIN fx_races r ON r.user_id=p.user_id AND r.rid=json_array('result',json_extract(p.rid,'$[1]'))
    WHERE p.user_id=? AND p.data IS NOT NULL AND json_extract(p.rid,'$[0]')='prediction'
    ORDER BY CASE WHEN eventAt>=? THEN 0 ELSE 1 END, CASE WHEN eventAt>=? THEN eventAt END, saved DESC LIMIT 10`,
    )
    .bind(owner, now, now)
    .all();
  summary.syncedTimeTrials = records.map((r) => ({
    startUTC: r.eventAt ? new Date(r.eventAt).toISOString() : null,
    distanceMetres: positive(r.distance),
    plannedFTPWatts: positive(r.ftp),
    dragAreaM2: Number.isFinite(r.cda) ? r.cda : null,
    predictedSeconds: positive(r.predicted),
    goalSeconds: positive(r.goal),
    savedWithForecast: !!r.forecast,
    actualSeconds: positive(r.actual),
    estimatedBeforeRide: r.actual ? r.saved < r.started : null,
  }));
  return summary;
}
