// The forecast: asked of Open-Meteo (free, no key) straight from your phone,
// shaped into the one form the insights and the page use, and kept on the
// phone so the app opens instantly (and offline) with what it last knew.
//
//   forecast     the best forecast for the spot: now, 15-minute rain for 4 hours, hourly, 16 days
//   models       seven of the world's big models side by side, to see if they agree (ECMWF's AI one among them)
//   ensemble     five ensembles' runs pooled (ECMWF, ICON, GFS, the Met Office's global and UK): how wide the possibilities are
//   air          air quality and pollen
//   marine       by the sea: its temperature, waves and tides
//   climate      30 years of this place's days (once per place, kept for a year)
//   warnings     official warnings, from the place's own weather service (asked by this site's server:
//                functions/_wxwarn.js)
//
// Nothing about you is sent beyond the spot asked about (and, to name where you are, your position
// to about a kilometre: BigDataCloud's free service is for exactly that, and only that). Data by
// Open-Meteo.com (CC BY 4.0).

import { parseWall, keyOf, HOUR } from "./format.js";
import { solarQuery, shapeSolar } from "./solar.js";
import { compactClimate, climateSpan, figures } from "./climate.js";
import { MODELS, shapePrevious, skillFrom, localSkill, MIN_DAYS } from "./skill.js";
export { MODELS };

// (iOS 15 has no AbortSignal.timeout, which every request here gives up with: the same, by hand)
if (typeof AbortSignal !== "undefined" && !AbortSignal.timeout) AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

const API = {
  forecast: "https://api.open-meteo.com/v1/forecast",
  ensemble: "https://ensemble-api.open-meteo.com/v1/ensemble",
  air: "https://air-quality-api.open-meteo.com/v1/air-quality",
  marine: "https://marine-api.open-meteo.com/v1/marine",
  archive: "https://archive-api.open-meteo.com/v1/archive",
  previous: "https://previous-runs-api.open-meteo.com/v1/forecast",
  geocode: "https://geocoding-api.open-meteo.com/v1/search",
  reverse: "https://api.bigdatacloud.net/data/reverse-geocode-client",
  reverse2: "https://nominatim.openstreetmap.org/reverse",
};
const CURRENT = "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m,visibility,uv_index";
const HOURLY = "temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,snowfall,weather_code,pressure_msl,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,is_day,cape,lifted_index,vapour_pressure_deficit,sunshine_duration";
const DAILY = "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,daylight_duration,sunshine_duration,uv_index_max,precipitation_sum,snowfall_sum,precipitation_hours,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant";
const MODEL_DAILY = "temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max,weather_code";

/* ---------- shaping ---------- */
const num = (v) => (v == null || Number.isNaN(Number(v)) ? null : Number(v));
const col = (o, k, i) => (o && Array.isArray(o[k]) ? num(o[k][i]) : null);
const QUARTER = 15 * 60e3;

export function shapeForecast(j, place = {}) {
  const h = j.hourly || {}, d = j.daily || {}, m = j.minutely_15 || {}, c = j.current || {};
  const hourly = (h.time || []).map((t, i) => ({
    t: parseWall(t), temp: col(h, "temperature_2m", i), feels: col(h, "apparent_temperature", i), rh: col(h, "relative_humidity_2m", i),
    dew: col(h, "dew_point_2m", i), pop: col(h, "precipitation_probability", i), precip: col(h, "precipitation", i) ?? 0,
    snow: col(h, "snowfall", i) ?? 0,
    code: col(h, "weather_code", i) ?? 0, pressure: col(h, "pressure_msl", i), cloud: col(h, "cloud_cover", i),
    cloudLow: col(h, "cloud_cover_low", i), cloudMid: col(h, "cloud_cover_mid", i), cloudHigh: col(h, "cloud_cover_high", i),
    vis: col(h, "visibility", i), wind: col(h, "wind_speed_10m", i), dir: col(h, "wind_direction_10m", i), gust: col(h, "wind_gusts_10m", i),
    uv: col(h, "uv_index", i), isDay: col(h, "is_day", i) === 1, cape: col(h, "cape", i), li: col(h, "lifted_index", i),
    vpd: col(h, "vapour_pressure_deficit", i), sun: col(h, "sunshine_duration", i),
  })).filter((x) => x.temp != null);
  const daily = (d.time || []).map((t, i) => ({
    date: parseWall(t), key: t, code: col(d, "weather_code", i) ?? 0, tmax: col(d, "temperature_2m_max", i), tmin: col(d, "temperature_2m_min", i),
    fmax: col(d, "apparent_temperature_max", i), fmin: col(d, "apparent_temperature_min", i),
    sunrise: d.sunrise?.[i] ? parseWall(d.sunrise[i]) : null, sunset: d.sunset?.[i] ? parseWall(d.sunset[i]) : null,
    daylight: col(d, "daylight_duration", i), sunshine: col(d, "sunshine_duration", i), uvMax: col(d, "uv_index_max", i),
    precip: col(d, "precipitation_sum", i) ?? 0, snow: col(d, "snowfall_sum", i) ?? 0,
    precipHours: col(d, "precipitation_hours", i), popMax: col(d, "precipitation_probability_max", i),
    windMax: col(d, "wind_speed_10m_max", i), gustMax: col(d, "wind_gusts_10m_max", i), dir: col(d, "wind_direction_10m_dominant", i),
  })).filter((x) => x.tmax != null);
  // (a quarter hour's rain is the 15 minutes up to its time, as Open-Meteo gives it: each is kept by when it starts)
  const minutely = (m.time || []).map((t, i) => ({ t: parseWall(t) - QUARTER, precip: col(m, "precipitation", i) ?? 0, code: col(m, "weather_code", i) ?? 0 }));
  const current = c.time ? {
    t: parseWall(c.time), temp: num(c.temperature_2m), feels: num(c.apparent_temperature), rh: num(c.relative_humidity_2m), dew: num(c.dew_point_2m),
    precip: num(c.precipitation) ?? 0, code: num(c.weather_code) ?? 0, cloud: num(c.cloud_cover), pressure: num(c.pressure_msl),
    wind: num(c.wind_speed_10m), dir: num(c.wind_direction_10m), gust: num(c.wind_gusts_10m), vis: num(c.visibility), uv: num(c.uv_index), isDay: num(c.is_day) === 1,
  } : null;
  return {
    place: { name: place.name || "", region: place.region || "", lat: place.lat ?? j.latitude, lon: place.lon ?? j.longitude, tz: j.timezone, tzAbbr: j.timezone_abbreviation, offset: j.utc_offset_seconds ?? 0, elevation: j.elevation },
    current, minutely, hourly, daily,
  };
}

// the models' daily figures → { list: [[id, name, about]], days: { key: [{ id, name, tmax, tmin, precip, gust, code }] } }
export function shapeModels(j) {
  const d = j?.daily; if (!d?.time) return null;
  const days = {}, list = MODELS.filter(([id]) => Array.isArray(d[`temperature_2m_max_${id}`]) && d[`temperature_2m_max_${id}`].some((v) => v != null));
  d.time.forEach((t, i) => {
    days[t] = list.map(([id, name]) => ({ id, name, tmax: col(d, `temperature_2m_max_${id}`, i), tmin: col(d, `temperature_2m_min_${id}`, i), precip: col(d, `precipitation_sum_${id}`, i), gust: col(d, `wind_gusts_10m_max_${id}`, i), code: col(d, `weather_code_${id}`, i) }))
      .filter((x) => x.tmax != null);
  });
  return list.length ? { list, days } : null;
}

// The ensembles, pooled: ECMWF's (51 runs), Germany's ICON (40), NOAA's GFS (31) and the Met Office's global (18) and
// 2 km UK one (3 here, and only over the UK), each system an equal say whatever its number of runs (the UK one half:
// it's three). Systems that go less far drop out further ahead (ICON at about a week, the UK one at about six days).
export const ENSEMBLES = "ecmwf_ifs025,icon_seamless,gfs025,ukmo_global_ensemble_20km,ukmo_uk_ensemble_2km";
const SAY = { ukmo_uk_ensemble_2km: 0.5 }, ENS_V = 3;
// the ensembles' runs → the spread of temperature each hour, the share of runs wet each hour (0.2 mm or more: the chance
// of rain the page shows, agree.js), and each day's spread;
// and which runs are wet each hour (0.2 mm or more: a bit for each run, 26 to a number, per system), so the chance of
// a stretch staying dry is counted run by run (insights.js dryChance)
const RUN_WET = 0.2;
// a weighted quantile of [value, weight] pairs sorted by value (each weight's middle taken as its place)
function wq(s, p) {
  if (!s.length) return null;
  const want = p * s.reduce((a, x) => a + x[1], 0);
  let acc = 0, prev = null;
  for (const [v, w] of s) {
    const mid = acc + w / 2;
    if (mid >= want) return prev ? prev[0] + ((v - prev[0]) * (want - prev[1])) / (mid - prev[1] || 1) : v;
    prev = [v, mid]; acc += w;
  }
  return s[s.length - 1][0];
}
const byV = (a, b) => a[0] - b[0];
export function shapeEnsemble(j) {
  const h = j?.hourly; if (!h?.time) return null;
  // the runs, by system: Open-Meteo names each column variable[_memberNN][_system] (one system's alone, no system)
  const bySys = new Map();
  for (const k of Object.keys(h)) {
    const m = /^temperature_2m(_member\d+)?(?:_([a-z0-9_]+))?$/.exec(k);
    if (!m || !Array.isArray(h[k])) continue;
    const id = m[2] || "", rain = `precipitation${m[1] || ""}${m[2] ? `_${m[2]}` : ""}`;
    if (!bySys.has(id)) bySys.set(id, []);
    bySys.get(id).push({ t: h[k], p: Array.isArray(h[rain]) ? h[rain] : null });
  }
  const systems = [...bySys].filter(([, runs]) => runs.length >= 3).map(([id, runs]) => ({ id, runs, say: SAY[id] ?? 1 }));
  if (!systems.length || systems.reduce((a, s) => a + s.runs.length, 0) < 5) return null;
  const hourly = [], byDay = {};
  h.time.forEach((t, i) => {
    const w = parseWall(t), key = t.slice(0, 10), temps = [], m = [];
    let wetW = 0, allW = 0, n = 0;
    for (const s of systems) {
      const tv = s.runs.map((r) => num(r.t[i])), ok = tv.filter((v) => v != null);
      // (a system only where nearly all its runs are in)
      if (ok.length < Math.max(3, s.runs.length * 0.8)) { m.push(null); continue; }
      for (const v of ok) temps.push([v, s.say / ok.length]);
      const rv = s.runs.map((r) => (r.p ? num(r.p[i]) : null)), rs = rv.filter((v) => v != null);
      if (rs.length >= ok.length * 0.8) {
        wetW += (s.say * rs.filter((v) => v >= RUN_WET).length) / rs.length; allW += s.say;
        const bits = new Array(Math.ceil(s.runs.length / 26)).fill(0);
        rv.forEach((v, k) => { if (v != null && v >= RUN_WET) bits[Math.floor(k / 26)] |= 1 << (k % 26); });
        m.push(bits);
      } else m.push(null);
      n += ok.length;
      // each run's day: its warmest and coldest hour, and its rain
      const day = byDay[key] || (byDay[key] = new Map()), d = day.get(s) || (day.set(s, { hours: 0, max: [], min: [], rain: [] }).get(s));
      d.hours++;
      tv.forEach((v, k) => { if (v == null) return; d.max[k] = Math.max(d.max[k] ?? -99, v); d.min[k] = Math.min(d.min[k] ?? 99, v); });
      rv.forEach((v, k) => { if (v != null) d.rain[k] = (d.rain[k] ?? 0) + v; });
    }
    if (!temps.length) return;
    temps.sort(byV);
    hourly.push({ t: w, p10: wq(temps, 0.1), p50: wq(temps, 0.5), p90: wq(temps, 0.9), wet: allW ? wetW / allW : null, m: m.some(Boolean) ? m : null, n });
  });
  // each day: only the systems with (nearly) all its hours
  const days = {};
  for (const [key, day] of Object.entries(byDay)) {
    const mx = [], mn = [], rs = [];
    let wetW = 0, allW = 0, members = 0;
    for (const [s, d] of day) {
      if (d.hours < 18) continue;
      const hi = d.max.filter((v) => v != null), lo = d.min.filter((v) => v != null), rain = d.rain.filter((v) => v != null);
      for (const v of hi) mx.push([v, s.say / hi.length]);
      for (const v of lo) mn.push([v, s.say / lo.length]);
      if (rain.length) { for (const v of rain) rs.push([v, s.say / rain.length]); wetW += (s.say * rain.filter((v) => v >= 1).length) / rain.length; allW += s.say; }
      members += hi.length;
    }
    if (!mx.length) continue;
    [mx, mn, rs].forEach((a) => a.sort(byV));
    days[key] = { tmaxP10: wq(mx, 0.1), tmaxP50: wq(mx, 0.5), tmaxP90: wq(mx, 0.9), tminP10: wq(mn, 0.1), tminP90: wq(mn, 0.9), wet: allW ? wetW / allW : null, rainP50: wq(rs, 0.5), rainP90: wq(rs, 0.9), members };
  }
  return { v: ENS_V, hourly, days, members: systems.reduce((a, s) => a + s.runs.length, 0), systems: systems.map((s) => ({ id: s.id, say: s.say, n: s.runs.length })) };
}

// The sea, for a place by it: Open-Meteo's marine forecast at the nearest sea cell (cell_selection=sea), where there's
// one within 30 km (inland, there's none, or it has nothing to say) → { km, hourly: [{ t, wave (m), waveDir (from),
// period (s), sst (°C), tide (m, about mean sea level) }], tides: [{ t, h, high }] } or null. Its tides are from a
// global ocean model, not a tide table: high and low waters found from the hours either side (a curve through three).
const kmTo = (a, b, c, d) => 12742 * Math.asin(Math.sqrt(Math.sin(((c - a) * Math.PI) / 360) ** 2 + Math.cos((a * Math.PI) / 180) * Math.cos((c * Math.PI) / 180) * Math.sin(((d - b) * Math.PI) / 360) ** 2));
export function shapeMarine(j, place = {}) {
  const h = j?.hourly; if (!h?.time || !Number.isFinite(j.latitude)) return null;
  const km = place.lat != null ? kmTo(place.lat, place.lon, j.latitude, j.longitude) : 0;
  if (km > 30) return null;
  const hourly = h.time.map((t, i) => ({ t: parseWall(t), wave: col(h, "wave_height", i), waveDir: col(h, "wave_direction", i), period: col(h, "wave_period", i), sst: col(h, "sea_surface_temperature", i), tide: col(h, "sea_level_height_msl", i) }));
  if (!hourly.some((x) => x.sst != null || x.wave != null)) return null;
  const tides = [];
  for (let i = 1; i < hourly.length - 1; i++) {
    const a = hourly[i - 1].tide, b = hourly[i].tide, c = hourly[i + 1].tide;
    if (a == null || b == null || c == null) continue;
    const high = b > a && b >= c, low = b < a && b <= c;
    if (!high && !low) continue;
    const d = a - 2 * b + c, x = d ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * d))) : 0;
    tides.push({ t: hourly[i].t + Math.round(x * 4) * QUARTER, h: Math.round((b - ((c - a) ** 2) / (8 * (d || 1))) * 100) / 100, high });
  }
  return { km: Math.round(km), hourly, tides };
}

export function shapeAir(j) {
  if (!j?.hourly?.time) return null;
  const h = j.hourly, c = j.current || {};
  return {
    current: c.time ? { t: parseWall(c.time), eaqi: num(c.european_aqi), usaqi: num(c.us_aqi), pm25: num(c.pm2_5), pm10: num(c.pm10), o3: num(c.ozone), no2: num(c.nitrogen_dioxide) } : null,
    hourly: h.time.map((t, i) => ({
      t: parseWall(t), eaqi: col(h, "european_aqi", i), usaqi: col(h, "us_aqi", i), pm25: col(h, "pm2_5", i), pm10: col(h, "pm10", i),
      alder: col(h, "alder_pollen", i), birch: col(h, "birch_pollen", i), grass: col(h, "grass_pollen", i), mugwort: col(h, "mugwort_pollen", i), olive: col(h, "olive_pollen", i), ragweed: col(h, "ragweed_pollen", i),
    })),
  };
}

/* ---------- asking ---------- */
const r4 = (v) => Math.round(v * 1e4) / 1e4;
// Switching places or leaving the account supersedes a load, including retries.
// Older browsers still time out and discard late results without AbortSignal.any.
function requestSignal(ms, signal) {
  const timeout = AbortSignal.timeout(ms);
  return signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout;
}
async function getJSON(url, ms = 12000, tries = 2, signal) {
  for (let k = 1; ; k++) {
    if (signal?.aborted) throw signal.reason;
    try {
      const res = await fetch(url, { signal: requestSignal(ms, signal), headers: { Accept: "application/json" } });
      if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; e.after = Number(res.headers.get("Retry-After")) || 0; throw e; }
      return await res.json();
    } catch (e) {
      // a dropped connection or a hiccup at their end is worth one more go, and "too many at once" (429: phones on a
      // carrier's network share an address with many others) two more, a little later each time, or when it says;
      // being turned away otherwise (4xx) isn't
      const busy = e.status === 429 || e.status === 408;
      if (signal?.aborted || k >= (busy ? Math.max(tries, 3) : tries) || (e.status && e.status < 500 && !busy)) throw e;
      await new Promise((ok) => {
        const done = () => { clearTimeout(timer); signal?.removeEventListener("abort", done); ok(); };
        const timer = setTimeout(done, busy ? Math.min(8000, e.after * 1000 || (k === 1 ? 2000 : 6000)) : 1200);
        signal?.addEventListener("abort", done, { once: true });
      });
    }
  }
}
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null)).toString();

// the forecast's question (the server asks the same one for notifications: functions/_wxpush.js); lat and lon may be lists
export const forecastQuery = (lat, lon, days = 16) => qs({ latitude: [].concat(lat).map(r4).join(","), longitude: [].concat(lon).map(r4).join(","), current: CURRENT, minutely_15: "precipitation,weather_code", forecast_minutely_15: 17, hourly: HOURLY, daily: DAILY, past_days: 1, forecast_days: days, timezone: "auto" });
// just what a rain alert needs: the next four hours of rain, by the quarter hour (the server asks this every ten minutes)
// (both ask for 17 quarters: the first is the one just gone)
export const rainQuery = (lat, lon) => qs({ latitude: [].concat(lat).map(r4).join(","), longitude: [].concat(lon).map(r4).join(","), current: "precipitation,weather_code", minutely_15: "precipitation,weather_code", forecast_minutely_15: 17, timezone: "auto" });
export const fetchForecast = (lat, lon, signal) => getJSON(`${API.forecast}?${forecastQuery(lat, lon)}`, 12000, 2, signal);
// (the sunlight on your roof, for the Solar card: solar.js)
export const fetchSolar = (lat, lon, faces, pitch) => getJSON(`${API.forecast}?${solarQuery(lat, lon, faces, pitch)}`).then((j) => shapeSolar(j, parseWall));
export const fetchModels = (lat, lon, signal) => getJSON(`${API.forecast}?${qs({ latitude: r4(lat), longitude: r4(lon), models: MODELS.map((m) => m[0]).join(","), daily: MODEL_DAILY, forecast_days: 10, timezone: "auto" })}`, 12000, 2, signal);
export const fetchMarine = (lat, lon, signal) => getJSON(`${API.marine}?${qs({ latitude: r4(lat), longitude: r4(lon), hourly: "wave_height,wave_direction,wave_period,sea_surface_temperature,sea_level_height_msl", forecast_days: 7, timezone: "auto", cell_selection: "sea" })}`, 12000, 2, signal);
export const fetchEnsemble = (lat, lon, signal) => getJSON(`${API.ensemble}?${qs({ latitude: r4(lat), longitude: r4(lon), models: ENSEMBLES, hourly: "temperature_2m,precipitation", forecast_days: 10, timezone: "auto" })}`, 20000, 2, signal);
export const fetchAir = (lat, lon, signal) => getJSON(`${API.air}?${qs({ latitude: r4(lat), longitude: r4(lon), current: "european_aqi,us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide", hourly: "european_aqi,us_aqi,pm2_5,pm10,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen", forecast_days: 5, timezone: "auto" })}`, 12000, 2, signal);
// (ERA5-Land's temperatures, with ERA5 where it has none: one consistent record over the 30 years, rather than the
// archive's best match, which splices ERA5, ERA5-Land and the 9 km model from 2017 and shifts normals and records)
export const fetchClimate = (lat, lon, nowW, signal) => { const s = climateSpan(nowW); return getJSON(`${API.archive}?${qs({ latitude: r4(lat), longitude: r4(lon), start_date: s.start, end_date: s.end, daily: "temperature_2m_max,temperature_2m_min,precipitation_sum", models: "era5_seamless", timezone: "auto" })}`, 30000, 1, signal); };

// Official warnings for a place (this site's server asks its weather service: functions/_wxwarn.js)
export async function fetchWarnings(lat, lon, signal) {
  const r = await fetch(`/api/weather/warnings?${qs({ lat: (Math.round(lat * 100) / 100).toFixed(2), lon: (Math.round(lon * 100) / 100).toFixed(2) })}`, { signal: requestSignal(15000, signal) });
  if (!r.ok) throw new Error(`warnings ${r.status}`);
  return r.json();
}
// The warnings as they're kept: as the server has them now, and where one of its sources didn't answer (missing: the
// Environment Agency's came, MeteoAlarm's didn't), those last had from that source too while they're in force, rather
// than taken as over (was: the answer kept before; real time)
export function keptWarnings(j, was, now = Date.now()) {
  const gone = Array.isArray(j?.missing) ? j.missing : [], had = Array.isArray(was?.warnings) ? was.warnings : [];
  if (!gone.length || !had.length || !Array.isArray(j.warnings)) return j;
  const ids = new Set(j.warnings.map((w) => w.id)), keep = had.filter((w) => gone.includes(w.src) && !ids.has(w.id) && !(Date.parse(w.expires) <= now));
  return keep.length ? { ...j, warnings: [...j.warnings, ...keep].sort((a, b) => b.level - a.level || Date.parse(a.onset || 0) - Date.parse(b.onset || 0)) } : j;
}

// Search for a place by name
export async function searchPlaces(name) {
  const j = await getJSON(`${API.geocode}?${qs({ name, count: 8, language: "en", format: "json" })}`, 8000);
  return placesFound(j.results);
}
// The places a search found, each with its region: its state (or the like) and country; and where two of the same name
// would read the same (Richmond, England, United Kingdom, twice over), its county too, and if that's the same, the
// district in it (Open-Meteo's admin2 and admin3), so they can be told apart
const regionAt = (r, n) => [r.admin3, r.admin2].slice(2 - n).filter((x) => x && x !== r.name).concat(r.admin1, r.country).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(", ");
export function placesFound(results) {
  const list = (Array.isArray(results) ? results : []).map((r) => ({ r, n: 0 }));
  for (let n = 1; n <= 2; n++) {
    const said = list.map(({ r, n: m }) => `${r.name}|${regionAt(r, m)}`);
    list.forEach((x, i) => { if (said.some((s, k) => k !== i && s === said[i])) x.n = n; });
  }
  return list.map(({ r, n }) => ({ name: r.name, region: regionAt(r, n), country: r.country_code, lat: r.latitude, lon: r.longitude }));
}
// A name for where a phone is (BigDataCloud's free lookup, made for exactly this)
// A place's name from its position: BigDataCloud, or if that doesn't answer (or a blocker stops it),
// OpenStreetMap's Nominatim (only then, as it asks to be used lightly)
// live: a position just given by the phone (BigDataCloud's free service takes only those: a kept one goes to
// Nominatim alone)
export async function nameOf(lat, lon, { live = true } = {}) {
  // (sent to two decimal places, about a kilometre: all a town's or a suburb's name needs)
  const r2 = (v) => Math.round(v * 100) / 100;
  if (live) try {
    const j = await getJSON(`${API.reverse}?${qs({ latitude: r2(lat), longitude: r2(lon), localityLanguage: "en" })}`, 6000);
    const name = j.locality && j.city && j.locality.length <= j.city.length + 12 && !/^(City of|Borough of|London Borough)/.test(j.locality) ? j.locality : j.city || j.locality || j.principalSubdivision;
    if (name) return { name, region: [j.city !== name ? j.city : null, j.countryCode === "GB" ? j.principalSubdivision : j.countryName].filter(Boolean).join(", ") };
  } catch (_) { /* the other, below */ }
  try {
    const j = await getJSON(`${API.reverse2}?${qs({ format: "jsonv2", lat: r2(lat), lon: r2(lon), zoom: 14, "accept-language": "en" })}`, 8000, 1), a = j.address || {};
    const name = a.town || a.village || a.hamlet || a.suburb || a.city || a.municipality || a.county;
    return name ? { name, region: [a.city && a.city !== name ? a.city : null, a.country_code === "gb" ? a.state : a.country].filter(Boolean).join(", ") } : null;
  } catch (_) { return null; }
}

/* ---------- kept on the phone ---------- */
export const fallbackPlace = () => ({ name: "London", region: "England, United Kingdom", lat: 51.5072, lon: -0.1276, standin: true });
const validCoords = (p) => Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon) && Math.abs(p.lon) <= 180;
export function approximatePlace(p) {
  if (!validCoords(p) || typeof p.name !== "string" || !p.name.trim()) return fallbackPlace();
  return { name: p.name, region: typeof p.region === "string" ? p.region : "", lat: p.lat, lon: p.lon, approx: true };
}
export function savedPlaces() {
  const places = store.get("wx:places");
  return Array.isArray(places) ? places.filter(validCoords) : [];
}
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (_) {} },
};
export { store };
export const cell = (lat, lon) => `${(Math.round(lat * 10) / 10).toFixed(1)},${(Math.round(lon * 10) / 10).toFixed(1)}`;
// What's kept for a place (wx:<cell>), read from storage once a session and kept as it is in memory after that, as load
// writes it: so turning back and forth between places doesn't read and unpack each one's whole forecast every time
const keptMemo = new Map();
// (forgotten when what's kept changes other than by load: another tab of Weather saving a place's forecast)
export const forgetKept = (id) => (id ? keptMemo.delete(id) : keptMemo.clear());
if (typeof addEventListener === "function") addEventListener("storage", (e) => { if (!e.key) forgetKept(); else if (e.key.startsWith("wx:")) forgetKept(e.key.slice(3)); });
function keptRaw(id) {
  if (keptMemo.has(id)) return keptMemo.get(id);
  const v = store.get(`wx:${id}`), raw = v && typeof v === "object" ? v : null;
  keptMemo.set(id, raw);
  return raw;
}
// what's kept for a place, at a glance (for the list of places): { temp, code, isDay, at } or null
export function peek(place) {
  const c = keptRaw(cell(place.lat, place.lon))?.forecast, j = c?.j;
  if (!j?.current) return null;
  // (and its day's high and low, and its clock: for the list of places)
  const offset = j.utc_offset_seconds || 0, wall = Date.now() + offset * 1000, k = j.daily?.time?.indexOf(new Date(wall).toISOString().slice(0, 10)) ?? -1;
  // (its weather now as it was read, if that was lately; else this hour's, as forecast, as the page has it: agree.js)
  const hr = wall - parseWall(j.current.time) < HOUR ? -1 : j.hourly?.time?.indexOf(`${new Date(wall).toISOString().slice(0, 13)}:00`) ?? -1;
  const now = hr >= 0 && j.hourly.temperature_2m?.[hr] != null ? { temp: j.hourly.temperature_2m[hr], code: j.hourly.weather_code?.[hr], isDay: j.hourly.is_day?.[hr] === 1 }
    : { temp: j.current.temperature_2m, code: j.current.weather_code, isDay: j.current.is_day === 1 };
  return { ...now, at: c.at, offset,
    hi: k >= 0 ? j.daily.temperature_2m_max?.[k] ?? null : null, lo: k >= 0 ? j.daily.temperature_2m_min?.[k] ?? null : null };
}
// how long each kind is good for
const TTL = { forecast: 10 * 60e3, models: 60 * 60e3, ensemble: 60 * 60e3, air: 60 * 60e3, marine: 60 * 60e3, warnings: 5 * 60e3 };
// (and for a place beside the one shown, readied to swipe to: what changes only with each model run, a few times a day,
// and is much the most to ask for (the ensembles alone are 143 runs), asked for again after six hours, not each hour;
// it's asked for afresh as the place is shown)
const BESIDE = { ...TTL, models: 6 * 3600e3, ensemble: 6 * 3600e3, air: 6 * 3600e3, marine: 6 * 3600e3 };

// What's failed to come lately, and when (by place and kind): not asked for again for a while (up to 10 minutes, less
// for what's kept for less), so a service that's down isn't asked every minute, the page drawn again each time. The
// forecast itself always is: there's no page without it.
const failed = new Map();
const resting = (id, k, now = Date.now()) => k !== "forecast" && now - (failed.get(`${id}|${k}`) ?? -Infinity) < Math.min(TTL[k], 10 * 60e3);

// Whether a place's kept forecast, or anything else kept with it, is past its time: what load() would ask for again
// (what failed to come isn't counted: it's asked for again with the next forecast)
// (only: just these kinds; beside: for a place beside the one shown, as load's quiet asks for it)
export function due(place, now = Date.now(), only = null, beside = false) {
  const id = cell(place.lat, place.lon), kept = keptRaw(id), life = beside ? BESIDE : TTL;
  if (!kept?.forecast || now - kept.forecast.at >= TTL.forecast) return true;
  return Object.keys(TTL).some((k) => (!only || only.includes(k)) && kept[k] && now - kept[k].at >= life[k] && !resting(id, k, now));
}
export const hasKept = (place) => !!keptRaw(cell(place.lat, place.lon))?.forecast;
// A place's forecast as it's kept, without asking the network for anything: for the places either side of the one
// shown (app.js pager), drawn ready to swipe to; null if nothing's kept
export function keptWx(place) {
  const raw = keptRaw(cell(place.lat, place.lon));
  try { return raw?.forecast ? buildWx(raw, place) : null; } catch (_) { return null; }
}
function buildWx(raw, place) {
  const wx = shapeForecast(raw.forecast.j, place);
  wx.fetchedAt = raw.forecast.at;
  wx.models = raw.models ? shapeModels(raw.models.j) : null;
  wx.ensemble = raw.ensemble?.s?.v === ENS_V ? raw.ensemble.s : null;
  wx.air = raw.air ? shapeAir(raw.air.j) : null;
  // (by the sea: its temperature, waves and tide on each hour too, for the best times)
  wx.marine = raw.marine ? shapeMarine(raw.marine.j, place) : null;
  if (wx.marine) { const sea = new Map(wx.marine.hourly.map((x) => [x.t, x])); wx.hourly = wx.hourly.map((x) => { const m = sea.get(x.t); return m ? { ...x, sst: m.sst, wave: m.wave, waveDir: m.waveDir, tide: m.tide } : x; }); }
  wx.official = Array.isArray(raw.warnings?.j?.warnings) ? raw.warnings.j.warnings : null;
  // (and whether no official service covers the place at all: the server's uncovered, as against none in force)
  wx.noOfficial = raw.warnings?.j?.uncovered === true;
  wx.climate = climateFigures(place, wx.daily);
  wx.skill = skillKept(place);
  return wx;
}

// Load everything for a place. onUpdate(wx, { partial, stale }) is called as each piece arrives
// (first with whatever's kept, if anything), so the page fills in as fast as it can. quiet: a place beside the one
// shown, readied to swipe to (app.js pager): all of it, how the models have done there and its climate too, though
// what changes only with the models' runs not as often (BESIDE); only its forecast and warnings with the phone saving
// data
export async function load(place, onUpdate, { force = false, quiet = false, signal } = {}) {
  if (signal?.aborted) return null;
  const id = cell(place.lat, place.lon), key = `wx:${id}`, kept = keptRaw(id) || {};
  const raw = { ...kept };
  // (an ensemble summary from before the ensembles were pooled is asked for again)
  // (asked for again, refreshed by hand say: the forecast and the warnings, which change by the minute; not the rest, kept
  // an hour, which change with each model run, a few times a day, and are a lot to ask for again)
  const life = quiet ? BESIDE : TTL;
  const fresh = (k) => !(force && (k === "forecast" || k === "warnings")) && kept[k] && Date.now() - kept[k].at < life[k] && (k !== "ensemble" || kept[k].s?.v === ENS_V);
  const wait = (k) => fresh(k) || (!force && resting(id, k));
  const build = () => (raw.forecast ? buildWx(raw, place) : null);
  let forecastUpdated = false;
  const forecastStale = () => !forecastUpdated && !fresh("forecast");
  // what's kept from before, straight away (unless it's damaged: then it's dropped, and the network's asked)
  if (raw.forecast && !quiet) {
    let wx = null;
    try { wx = build(); } catch (_) { for (const o of [raw, kept]) for (const k of Object.keys(o)) delete o[k]; store.del(key); store.del(`skill4:${id}`); keptMemo.delete(id); }
    // (and a fault in drawing it never keeps the new one from being asked for)
    if (wx) try { onUpdate(wx, { partial: true, stale: forecastStale() }); } catch (e) { console.error(e); }
  }
  // (kept in memory as each piece comes; written to storage, the whole record each time, as the forecast comes (what the
  // page opens with next time), and once more when the rest is all in, not as each piece of it comes)
  let unsaved = false;
  const save = () => {
    unsaved = false;
    if (store.set(key, raw)) return;
    pruneCache(key);
    if (store.set(key, raw)) return;
    // (still no room: other places' climates go too, the biggest things kept, and asked for again if they're looked at)
    try { for (const o of Object.keys(localStorage)) if (o.startsWith("clim2:") && o !== `clim2:${id}`) store.del(o); } catch (_) {}
    store.set(key, raw);
  };
  const get = async (k, fn) => {
    // (beside the one shown, all of it as it'd be asked for if it were shown, so it's drawn there as it will be, though
    // what changes with the models' runs less often (BESIDE); and with the phone saving data, just the forecast and the
    // warnings)
    if (wait(k) || (quiet && saving() && k !== "forecast" && k !== "warnings")) return;
    try {
      const j = await fn(place.lat, place.lon, signal);
      if (signal?.aborted) return;
      // the ensembles are big (143 runs): only their summary is kept
      raw[k] = k === "ensemble" ? { at: Date.now(), s: shapeEnsemble(j) } : { at: Date.now(), j: k === "warnings" ? keptWarnings(j, raw.warnings?.j) : j };
      failed.delete(`${id}|${k}`);
    }
    catch (e) { if (signal?.aborted) return; failed.set(`${id}|${k}`, Date.now()); if (k === "forecast") throw e; return; }
    keptMemo.set(id, raw); unsaved = true;
    if (k === "forecast") {
      forecastUpdated = true;
      save();
    }
    // (drawn outside the asking: a fault in drawing it isn't taken for the network failing, nor asked again for nothing)
    if (!quiet) try { onUpdate(build(), { partial: k !== "forecast", stale: forecastStale() }); } catch (e) { console.error(e); }
  };
  // the forecast first (the page needs it); the rest alongside
  const main = get("forecast", fetchForecast);
  const extras = Promise.all([get("models", fetchModels), get("ensemble", fetchEnsemble), get("air", fetchAir), get("marine", fetchMarine), get("warnings", fetchWarnings)])
    .then(() => { if (unsaved && !signal?.aborted) save(); });
  try { await main; } catch (e) { if (!raw.forecast) throw e; if (!quiet) onUpdate(build(), { partial: false, stale: true, error: e }); }
  await extras;
  if (signal?.aborted) return null;
  // (and, beside the one shown, how the models have done there and its climate, so it's drawn there as it will be when
  // it's shown, not changing a moment after: not with the phone saving data)
  // (nor drawn from here: its page beside the one shown is made from what's kept, when the page is idle)
  if (quiet) { if (!saving()) await Promise.all([loadSkill(place).catch(() => null), climateBeside(place).catch(() => null)]); return null; }
  // the climate, once a year per place, in the background (it's a lot to ask for)
  climateSoon(place, signal, (c) => { if (c !== null && raw.forecast) try { onUpdate(build(), { partial: false, stale: forecastStale() }); } catch (e) { console.error(e); } });
  // how the models have done here, twice a day per place, in the background too
  if (raw.forecast) loadSkill(place, signal).then((k) => { if (k) onUpdate(build(), { partial: false, stale: forecastStale() }); }).catch((e) => console.error(e));
  return build();
}
// What mustn't be lost (your places, your settings): written, and where the phone's storage is full, room made for it
// first, other places' forecasts going and then the climates (all asked for again as they're wanted) → whether it's kept
export function keepSafe(k, v) {
  if (store.set(k, v)) return true;
  pruneCache(null);
  if (store.set(k, v)) return true;
  try { for (const o of Object.keys(localStorage)) if (o.startsWith("clim2:") || o.startsWith("climf:")) store.del(o); } catch (_) {}
  return store.set(k, v);
}
// keep only the newest few places' forecasts when the phone's storage fills (only forecasts: not your places, your
// settings or anything else kept under wx:)
function pruneCache(except) {
  try {
    const ks = Object.keys(localStorage).filter((k) => k.startsWith("wx:") && k !== except);
    const aged = ks.map((k) => ({ k, at: store.get(k)?.forecast?.at || 0 })).filter((x) => x.at).sort((a, b) => a.at - b.at);
    for (const { k } of aged.slice(0, Math.max(1, aged.length - 4))) store.del(k);
  } catch (_) {}
}

// (what earlier versions kept, on a record since replaced: cleared once)
try { for (const k of Object.keys(localStorage)) if (k.startsWith("clim:") || /^skill[23]?:/.test(k)) localStorage.removeItem(k); } catch (_) {}
const climateMemo = new Map();
export function climateFor(place) {
  const id = cell(place.lat, place.lon);
  if (climateMemo.has(id)) return climateMemo.get(id);
  const c = store.get(`clim2:${id}`);
  if (c?.data) { climateMemo.set(id, c.data); climateWhen.set(id, c.at); return c.data; }
  return null;
}
// What the page asks of a place's climate for the days it shows (climate.js figures), worked out once a day and kept:
// the thirty years themselves (a few hundred kilobytes to read, and to go through for each day) only read again the
// next day, or for a day the figures haven't (raw)
const climateWhen = new Map(), figuresMemo = new Map();
function climateFigures(place, days) {
  const id = cell(place.lat, place.lon), k = `climf:${id}`, keys = days.map((d) => keyOf(d.date));
  const good = (f) => f?.on && Date.now() - f.at < 864e5 && keys.every((x) => x in f.on);
  let f = figuresMemo.get(id);
  if (!good(f)) f = store.get(k);
  if (!good(f)) {
    const c = climateFor(place);
    if (!c) return null;
    f = { ...figures(c, days.map((d) => d.date)), at: Date.now(), of: climateWhen.get(id) || 0 };
    // (no room: other places' figures dropped, worked out again when they're next shown)
    if (!store.set(k, f)) try { for (const o of Object.keys(localStorage).filter((x) => x.startsWith("climf:") && x !== k)) store.del(o); store.set(k, f); } catch (_) {}
  }
  figuresMemo.set(id, f);
  return Object.assign(f, { raw: () => climateFor(place) });
}
// The climate's a big ask (thirty years: Open-Meteo counts it as about 235 of the 600 requests a minute it allows
// each phone), so it's asked for once a place has been on screen a few seconds, and only one in any 70 seconds
// (looking through several new places can't use up the minute and stop the forecasts coming)
let climateAt = 0, climateWait = null;
function climateSoon(place, signal, then) {
  clearTimeout(climateWait);
  // (asked of the figures, if they're kept, which say when the climate they came from was had: not by reading the climate)
  const id = cell(place.lat, place.lon), of = (figuresMemo.get(id) || store.get(`climf:${id}`))?.of;
  if (of && Date.now() - of < 365 * 864e5) return;
  const kept = store.get(`clim2:${id}`);
  if (kept?.data && Date.now() - kept.at < 365 * 864e5) return;
  climateWait = setTimeout(() => { climateWait = null; if (signal?.aborted) return; climateAt = Date.now(); loadClimate(place, signal).then(then); }, Math.max(3000, climateAt + 70e3 - Date.now()));
}
// (a place beside the one shown: its climate too, once, if none's been asked for in the last 70 seconds and the shown
// one's isn't waiting to be; tried again for one that couldn't be had after a few hours)
const climateTried = new Map();
const climateHad = (id, now = Date.now()) => { const of = (figuresMemo.get(id) || store.get(`climf:${id}`))?.of; return !!of && now - of < 365 * 864e5; };
function climateBeside(place) {
  const id = cell(place.lat, place.lon);
  if (climateHad(id) || climateWait || Date.now() - climateAt < 70e3 || Date.now() - (climateTried.get(id) || 0) < 6 * 3600e3) return null;
  climateAt = Date.now(); climateTried.set(id, climateAt);
  return loadClimate(place);
}
// whether a place beside the one shown still wants what load's quiet asks for besides its forecast: how the models have
// done there, or its climate (not with the phone saving data)
export function extrasDue(place, now = Date.now()) {
  if (saving()) return false;
  const id = cell(place.lat, place.lon), s = skillKept(place);
  return !(s && now - s.at < (s.failed ? 3 * 3600e3 : SKILL_TTL)) || (!climateHad(id, now) && now - (climateTried.get(id) || 0) >= 6 * 3600e3);
}
// (the phone set to save data)
const saving = () => !!globalThis.navigator?.connection?.saveData;
async function loadClimate(place, signal) {
  const id = cell(place.lat, place.lon), k = `clim2:${id}`, kept = store.get(k);
  if (kept?.data && Date.now() - kept.at < 365 * 864e5) return null;
  if (kept?.failedAt && Date.now() - kept.failedAt < 6 * 3600e3) return null;   // asked recently and turned away: wait
  try {
    const data = compactClimate(await fetchClimate(place.lat, place.lon, Date.now(), signal));
    if (signal?.aborted) return null;
    if (!data) throw new Error("empty");
    climateMemo.set(id, data); climateWhen.set(id, Date.now());
    // (and the figures from it worked out afresh)
    figuresMemo.delete(id); store.del(`climf:${id}`);
    if (!store.set(k, { at: Date.now(), data })) {
      // no room: make some by dropping other places' climates
      for (const o of Object.keys(localStorage).filter((x) => x.startsWith("clim2:") && x !== k)) store.del(o);
      store.set(k, { at: Date.now(), data });
    }
    return data;
  } catch (_) {
    if (signal?.aborted) return null;
    store.set(k, { ...(kept || {}), failedAt: Date.now() });
    return false;       // (so the page can say it'll try later)
  }
}

/* ---------- how the models have done here ---------- */
// { at, station: { id, name, km } | null, obsDays, skill | null } — kept for 12 hours per place
const SKILL_TTL = 12 * 3600e3;
export const skillKept = (place) => store.get(`skill4:${cell(place.lat, place.lon)}`);
async function loadSkill(place, signal) {
  const k = `skill4:${cell(place.lat, place.lon)}`, kept = store.get(k);
  if (kept && Date.now() - kept.at < (kept.failed ? 3 * 3600e3 : SKILL_TTL)) return null;
  try {
    // what happened, at the nearest airport (the server collects and keeps these)
    const r = await fetch(`/api/weather/obs?${qs({ lat: (Math.round(place.lat * 100) / 100).toFixed(2), lon: (Math.round(place.lon * 100) / 100).toFixed(2) })}`, { signal: requestSignal(15000, signal) });
    if (!r.ok) throw new Error(`obs ${r.status}`);
    const o = await r.json(), n = Object.keys(o.days || {}).length;
    let skill = null, local = null;
    if (o.station && n >= MIN_DAYS) {
      // what each model said beforehand, there (past forecasts reach back as far as the reports do); and what the
      // forecast the page shows said, hour by hour, of the temperature, dew point, wind and gusts (localSkill)
      const back = Math.min(60, Math.ceil((Date.now() - Date.parse(Object.keys(o.days).sort()[0])) / 864e5) + 2), at = { latitude: r4(o.station.lat), longitude: r4(o.station.lon), past_days: back, forecast_days: 1, timezone: "auto" };
      const [j, b] = await Promise.all([
        getJSON(`${API.previous}?${qs({ ...at, hourly: "temperature_2m_previous_day1,temperature_2m_previous_day3", models: MODELS.map((m) => m[0]).join(",") })}`, 20000, 1, signal),
        getJSON(`${API.previous}?${qs({ ...at, hourly: "temperature_2m_previous_day1,dew_point_2m_previous_day1,wind_speed_10m_previous_day1,wind_gusts_10m_previous_day1" })}`, 20000, 1, signal).catch(() => null),
      ]);
      skill = skillFrom(shapePrevious(j), o.days);
      local = localSkill(b, o.days);
    }
    if (signal?.aborted) return null;
    const v = { at: Date.now(), station: o.station || null, obsDays: n, skill, local };
    store.set(k, v);
    return v;
  } catch (_) {
    if (signal?.aborted) return null;
    store.set(k, { ...(kept || {}), at: Date.now(), failed: true });
    return null;
  }
}

export const dayKey = keyOf;
