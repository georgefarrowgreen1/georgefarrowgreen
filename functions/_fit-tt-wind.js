import { hoursAt } from "./_fitwx.js";
import { HttpError } from "./_pigeon.js";

const HOUR = 3600000;

// Return hourly wind only. A loop often shares forecast cells at the start and finish.
export async function timeTrialWind(env, { points, start }, forecast = hoursAt, now = Date.now()) {
  if (!Number.isSafeInteger(start) || start < now - 60000 || start >= now + 7 * 24 * HOUR) {
    throw new HttpError(400, "Choose a future start within the next seven days.");
  }
  if (!Array.isArray(points) || points.length !== 3 || !points.every(point =>
    Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
    Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 85)) {
    throw new HttpError(400, "Choose a course with valid forecast locations.");
  }
  const cells = new Map();
  const requests = points.map(([lon, lat]) => {
    const key = [lon.toFixed(2), lat.toFixed(2)].join(",");
    if (!cells.has(key)) cells.set(key, forecast(env, Number(lat.toFixed(2)), Number(lon.toFixed(2))));
    return cells.get(key);
  });
  let forecasts;
  try { forecasts = await Promise.all(requests); }
  catch { throw new HttpError(503, "The wind forecast is unavailable. Retry or choose still air."); }
  const stations = forecasts.map(wx => (wx?.hours || []).filter(h => h.t <= start + 7 * 24 * HOUR && h.t + HOUR > start)
    .map(({ t, wind, dir }) => ({ t, speed: wind, from: dir })));
  if (stations.some(hours => !hours.some(h => h.t <= start && h.t + HOUR > start))) {
    throw new HttpError(422, "Forecast coverage does not reach this start time. Choose another time or still air.");
  }
  return { start, stations };
}
