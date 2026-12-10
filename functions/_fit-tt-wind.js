import { hoursAt } from "./_fitwx.js";
import { HttpError } from "./_pigeon.js";

const HOUR = 3600000;

// Return hourly wind only. A loop often shares forecast cells at the start and finish.
export async function timeTrialWind(env, { points, start, fractions }, forecast = hoursAt, now = Date.now()) {
  if (!Number.isSafeInteger(start) || start < now - 60000 || start >= now + 7 * 24 * HOUR) {
    throw new HttpError(400, "Choose a future start within the next seven days.");
  }
  if (!Array.isArray(points) || (points.length < 3 || points.length > 9) || !points.every(point =>
    Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
    Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 85)) {
    throw new HttpError(400, "Choose a course with valid forecast locations.");
  }
  if ((points.length !== 3 || fractions != null) && (!Array.isArray(fractions) ||
      fractions.length !== points.length || fractions[0] !== 0 || fractions.at(-1) !== 1 ||
      !fractions.every((f, i) => Number.isFinite(f) && (!i || f > fractions[i - 1])))) {
    throw new HttpError(400, "Choose ordered forecast locations on the course.");
  }
  const cells = new Map();
  const requests = points.map(([lon, lat]) => {
    const key = [lon.toFixed(2), lat.toFixed(2)].join(",");
    if (!cells.has(key)) cells.set(key, forecast(env, Number(lat.toFixed(2)), Number(lon.toFixed(2)), true));
    return cells.get(key);
  });
  let forecasts;
  try { forecasts = await Promise.all(requests); }
  catch { throw new HttpError(503, "The wind forecast is unavailable. Retry or choose still air."); }
  const stations = forecasts.map(wx => (wx?.hours || []).filter(h => h.t <= start + 7 * 24 * HOUR && h.t + HOUR > start)
    .map(({ t, wind, dir, pressure, temp }) => ({ t, speed: wind, from: dir,
      ...(Number.isFinite(pressure) && pressure >= 550 && pressure <= 1100 && Number.isFinite(temp) && temp >= -60 && temp <= 60
        ? { density: 100 * pressure / (287.05 * (temp + 273.15)) } : {}) })));
  if (stations.some(hours => !hours.some(h => h.t <= start && h.t + HOUR > start))) {
    throw new HttpError(422, "Forecast coverage does not reach this start time. Choose another time or still air.");
  }
  return { start, stations, ...(fractions ? { fractions } : {}) };
}
