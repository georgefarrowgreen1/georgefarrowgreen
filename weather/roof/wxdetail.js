// Weather's detail and credits sheets (One roof, stage 2 §4.5, WX-L), moved out of wxui.js so Now's first open doesn't
// fetch them: loaded through fw.lazy(() => import("./wxdetail.js")) the first time a Right now tile or the credits line
// is tapped (weather.js open.detail / open.credits), then kept for the life of the page.
// Frozen (weather.js's openers call them):
//   openDetail(ctx, kind) → sheet Handle | null (kind: a Right now tile's id, e.g. "wind", "uv", "air"; the tile is
//   [data-detail=<kind>]), fw.sheet.open({ sheet: "detail", … }) → dialog.ifl-sheet[data-sheet=detail];
//   openCredits(ctx) → sheet Handle | null,
//   fw.sheet.open({ sheet: "credits", … }) → dialog.ifl-sheet[data-sheet=credits]. (Hooks: .tools/tests/roofhooks.mjs.)
// Pure (no page, for the parity tests): ABOUT, detailBody(wx, now, f, kind) → { kids, draw } | null, CREDITS,
// creditsText(). Every word from data through textContent; no style attribute.
import { makeFormat, HOUR, DAY, dayStart, nowWall, compassWord } from "../format.js";
import * as I from "../insights.js";
import { timeChart } from "../charts.js";
import { h, chartHost, hourChart, nightsOf, COLOR, TILES, uvName, airName, tileSays, T, keyFor } from "./wxui.js";

// what each means, under its chart in the sheet (weather/detail.js ABOUT, word for word)
export const ABOUT = {
  feels: () => "How warm it feels on the skin: the temperature with the wind's chill, the air's dampness and the sun's warmth taken into account.",
  wind: () => "Its speed 10 m up, averaged over ten minutes. Gusts are its strongest few seconds.",
  humidity: (f) => `The dew point says best how muggy it is: under ${f.temp(10)} it's dry and fresh, from about ${f.temp(16)} humid, and from ${f.temp(20)} oppressive.`,
  rain: () => "What's expected to fall each hour (snow as its water).",
  pressure: (f) => `Falling pressure tends to bring cloud, wind and rain, and rising pressure settled weather. ${f.pressureDelta(3)} or more in 3 hours is quick.`,
  visibility: (f) => `How far you can see: under ${f.dist(1000)} is fog, up to ${f.dist(4000)} mist or haze, and over ${f.dist(10000)} good.`,
  uv: () => "From 3, sun cream and shade around the middle of the day; from 6, cover up; from 8, keep out of the midday sun.",
  air: () => "The European Air Quality Index: to 20 good, 40 fair, 60 moderate, 80 poor and 100 very poor; over that, extremely poor.",
  sun: () => "Golden hour: the sun low in the sky, its light soft and warm. Dark by: the end of twilight, when it's too dark to read outdoors. Worked out on your phone from where the place is.",
  moon: () => "Worked out on your phone from the Moon's orbit. Its rise and set are over a flat horizon: hills and buildings make it later to appear and sooner to go.",
  sea: (f, wx) => `From an ocean model about ${f.dist((wx.marine?.km || 1) * 1000)} offshore: a guide to the sea, not a tide table, and not for navigation. Tide times can be out by an hour or so on the coast, and heights are about mean sea level; waves are the average height of the biggest third.`,
};


// A tile, in full: what it says now, the hours around now on a chart, and a line on what it means (detail.js openDetail)
export function detailBody(wx, now, f, kind) {
  const { say, more } = tileSays(wx, now, f);
  if (!say[kind]) return null;
  const hrs = I.hoursFrom(wx, now, 48), when = (v) => `${f.day(v, now)} ${f.time(v)}`;
  const chart = chartHost(kind), chart2 = chartHost(kind), kids = [h("div", { class: "wx-detail-now" }, ...say[kind]())];
  const section = (text) => h("h3", { class: "wx-sub" }, text);
  const key = keyFor(wx);
  let draw = null;
  const plot = (hours, o, host = chart) => () => timeChart(host, { x: { hour: (v) => f.hour(v), day: (v) => f.dayShort(v) }, nights: nightsOf(hours), now, height: 180, key: `${key}:${kind}`, ...o });
  if (kind === "feels") {
    const t = T(f), pts = hrs.map((x) => { const fl = x.feels ?? x.temp; return { t: x.t, v: t(fl), lo: t(Math.min(fl, x.temp)), hi: t(Math.max(fl, x.temp)), x }; });
    const hi = pts.reduce((a, p) => (p.v > a.v ? p : a)), lo = pts.reduce((a, p) => (p.v < a.v ? p : a));
    chart.dataset.metric = "temp";
    kids.push(section("Next 48 hours"), chart, h("p", { class: "wx-note" }, "Shaded: the difference from the actual temperature."));
    draw = plot(hrs, { kind: "line", color: COLOR.temp, bandColor: "#b8c6dc", points: pts, y: { fmt: (v) => f.deg(v), unit: 1 },
      marks: [{ t: hi.t, v: hi.v, text: f.temp(hi.x.feels) }, ...(hi.t !== lo.t ? [{ t: lo.t, v: lo.v, text: f.temp(lo.x.feels) }] : [])],
      summary: `Feels like, hour by hour: from ${f.temp(lo.x.feels)} to ${f.temp(hi.x.feels)}.`,
      tip: (p) => ({ title: when(p.t), rows: [[f.temp(p.x.feels), "feels like"], [f.temp(p.x.temp), "actual"], [f.wind(p.x.wind), "wind"]] }),
      table: { head: ["Time", "Feels like", "Actual"], rows: pts.map((p) => [when(p.t), f.temp(p.x.feels), f.temp(p.x.temp)]) } });
  } else if (kind === "wind") {
    const every = hrs.filter((_, i) => i % 3 === 0).slice(0, 8);
    const ways = h("div", { class: "wx-ways", role: "list", "aria-label": "Wind every three hours" }, ...every.map((x) => h("div", { class: "way", role: "listitem", "aria-label": `${f.time(x.t)}: ${f.wind(x.wind)} from the ${compassWord(x.dir ?? 0)}` },
      h("span", { class: "w-time" }, f.hour(x.t)),
      h("span", { class: "w-arrow", svg: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><g transform="rotate(${Math.round(((x.dir ?? 0) + 180) % 360)} 12 12)"><path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>` }),
      h("b", {}, String(f.windNum(x.wind))))));
    kids.push(section("Next 48 hours"), chart, section(`Which way, every 3 hours (${f.windUnit})`), ways);
    draw = () => hourChart(chart, wx, now, hrs, "wind", true, f);
  } else if (kind === "humidity") {
    const pts = hrs.map((x) => ({ t: x.t, v: x.rh ?? 0, x }));
    kids.push(section("Next 48 hours"), chart);
    draw = plot(hrs, { kind: "line", color: "#4C9BE8", points: pts, y: { min: 0, max: 100, ticks: [0, 50, 100], fmt: (v) => `${v}%` },
      summary: `Humidity, hour by hour, between ${Math.round(Math.min(...pts.map((p) => p.v)))}% and ${Math.round(Math.max(...pts.map((p) => p.v)))}%.`,
      tip: (p) => ({ title: when(p.t), rows: [[`${Math.round(p.v)}%`, "humidity"], [f.temp(p.x.dew), "dew point"]] }),
      table: { head: ["Time", "Humidity", "Dew point"], rows: pts.map((p) => [when(p.t), `${Math.round(p.v)}%`, f.temp(p.x.dew)]) } });
  } else if (kind === "rain") {
    const span = I.hoursBetween(wx, now - DAY, now + 2 * DAY), inch = f.units.precip === "in", amt = (mm) => (inch ? mm / 25.4 : mm);
    const pts = span.map((x) => ({ t: x.t, v: amt(x.precip || 0), x })), wet = span.reduce((a, x) => ((x.precip || 0) > (a.precip || 0) ? x : a), span[0]);
    kids.push(section("The last 24 hours and the next 48"), chart);
    draw = plot(span, { kind: "columns", color: COLOR.rain, points: pts, y: { min: 0, fmt: (v) => (inch ? v.toFixed(2) : String(Math.round(v * 10) / 10)), unit: inch ? 0.01 : 0.1 },
      marks: wet && (wet.precip || 0) >= 0.3 ? [{ t: wet.t, v: amt(wet.precip), text: f.precip(wet.precip) }] : [],
      summary: `Rain each hour, from a day ago to two days ahead${wet && (wet.precip || 0) >= 0.1 ? `; the wettest hour ${when(wet.t)}, ${f.precip(wet.precip)}` : ": little or none"}.`,
      tip: (p) => ({ title: when(p.t), rows: [[f.precip(p.x.precip), p.t < now ? "fell" : "expected"], ...(p.t >= now && p.x.pop != null ? [[`${Math.round(p.x.pop)}%`, "chance"]] : [])] }),
      table: { head: ["Time", "Rain"], rows: pts.map((p) => [when(p.t), f.precip(p.x.precip)]) } });
  } else if (kind === "pressure") {
    const span = I.hoursBetween(wx, now - DAY, now + 2 * DAY).filter((x) => x.pressure != null), u = f.units.pressure;
    const conv = (p) => (u === "inhg" ? p * 0.02953 : u === "mmhg" ? p * 0.750062 : p), pts = span.map((x) => ({ t: x.t, v: conv(x.pressure), x }));
    const first = span[0], last = span[span.length - 1];
    kids.push(section("The last 24 hours and the next 48"), chart);
    draw = plot(span, { kind: "line", color: "#9B8CF2", points: pts, y: { fmt: (v) => (u === "inhg" ? v.toFixed(2) : String(Math.round(v))), unit: u === "inhg" ? 0.01 : 1 },
      summary: first && last ? `Pressure from ${f.pressure(first.pressure)} a day ago to ${f.pressure(last.pressure)} two days ahead.` : "Pressure, hour by hour.",
      tip: (p) => ({ title: when(p.t), rows: [[f.pressure(p.x.pressure), "pressure"]] }),
      table: { head: ["Time", "Pressure"], rows: pts.map((p) => [when(p.t), f.pressure(p.x.pressure)]) } });
  } else if (kind === "visibility") {
    const mi = f.units.wind === "mph", far = (m) => (mi ? m / 1609.34 : m / 1000), pts = hrs.filter((x) => x.vis != null).map((x) => ({ t: x.t, v: far(x.vis), x }));
    kids.push(section("Next 48 hours"), chart);
    draw = plot(hrs, { kind: "line", color: "#7FB8D9", points: pts, y: { min: 0, fmt: (v) => String(Math.round(v * 10) / 10), unit: 0.1 },
      summary: `Visibility in ${mi ? "miles" : "kilometres"}, hour by hour.`,
      tip: (p) => ({ title: when(p.t), rows: [[f.dist(p.x.vis), "visibility"]] }),
      table: { head: ["Time", "Visibility"], rows: pts.map((p) => [when(p.t), f.dist(p.x.vis)]) } });
  } else if (kind === "uv") {
    const span = I.hoursBetween(wx, dayStart(now), dayStart(now) + 2 * DAY), pts = span.map((x) => ({ t: x.t, v: x.uv ?? 0, x }));
    const peaks = [0, 1].map((k) => span.filter((x) => x.t >= dayStart(now) + k * DAY && x.t < dayStart(now) + (k + 1) * DAY).reduce((a, x) => ((x.uv ?? 0) > (a?.uv ?? -1) ? x : a), null)).filter((x) => x && x.uv >= 1);
    kids.push(section("Today and tomorrow"), chart);
    draw = plot(span, { kind: "columns", color: "#E0A100", points: pts, y: { min: 0, max: Math.max(8, Math.ceil(Math.max(...pts.map((p) => p.v)))), fmt: (v) => String(Math.round(v)), unit: 1 },
      marks: peaks.map((x) => ({ t: x.t, v: x.uv, text: String(Math.round(x.uv)) })),
      summary: `UV index, hour by hour, today and tomorrow.${peaks.length ? ` Peaks: ${peaks.map((x) => `${Math.round(x.uv)} at ${f.time(x.t)} ${f.day(x.t, now).toLowerCase()}`).join("; ")}.` : " Low throughout."}`,
      tip: (p) => ({ title: when(p.t), rows: [[String(Math.round(p.v)), uvName(p.v).toLowerCase()]] }),
      table: { head: ["Time", "UV index"], rows: pts.map((p) => [when(p.t), String(Math.round(p.v))]) } });
  } else if (kind === "air") {
    const span = (wx.air?.hourly || []).filter((x) => x.t >= now - HOUR && x.t < now + 2 * DAY && x.eaqi != null), pts = span.map((x) => ({ t: x.t, v: x.eaqi, x }));
    if (pts.length > 3) {
      kids.push(section("Next 48 hours"), chart);
      draw = plot(hrs, { kind: "line", color: "#5FC08A", points: pts, y: { min: 0, fmt: (v) => String(Math.round(v)), unit: 1 },
        summary: `Air quality (the European index), hour by hour, between ${Math.round(Math.min(...pts.map((p) => p.v)))} and ${Math.round(Math.max(...pts.map((p) => p.v)))}.`,
        tip: (p) => ({ title: when(p.t), rows: [[String(Math.round(p.v)), airName(p.v).toLowerCase()], ...(p.x.pm25 != null ? [[`${Math.round(p.x.pm25)} µg/m³`, "fine particles"]] : [])] }),
        table: { head: ["Time", "Index", "Fine particles"], rows: pts.map((p) => [when(p.t), String(Math.round(p.v)), p.x.pm25 != null ? `${Math.round(p.x.pm25)} µg/m³` : "–"]) } });
    }
  } else if (kind === "sun" || kind === "moon") {
    kids.push(...(more[kind]?.() || []));
  } else if (kind === "sea") {
    const m = wx.marine, span = m.hourly.filter((x) => x.t >= now - HOUR && x.t <= now + 2 * DAY), feet = f.units.temp === "f", ht = (v) => (feet ? v * 3.28084 : v);
    const tp = span.filter((x) => x.tide != null).map((x) => ({ t: x.t, v: ht(x.tide), x })), wp = span.filter((x) => x.wave != null).map((x) => ({ t: x.t, v: ht(x.wave), x }));
    const turns = m.tides.filter((x) => x.t > now && x.t <= now + 2 * DAY), say1 = (x) => `${x.high ? "High" : "Low"} ${when(x.t)}`;
    const fmt = (v) => { const n = feet ? Math.round(v) : Math.round(v * 10) / 10; return `${n < 0 ? "−" : ""}${feet ? Math.abs(n) : Math.abs(n).toFixed(1)}`; }, unit = feet ? "ft" : "m";
    const draws = [];
    if (tp.length > 6) {
      const lo = Math.min(...tp.map((p) => p.v)), hi = Math.max(...tp.map((p) => p.v)), r = Math.max(0.3, hi - lo);
      kids.push(section(`Tide, next 48 hours (${unit})`), chart);
      draws.push(plot(hrs, { kind: "line", color: "#5AC8FA", points: tp, y: { min: lo - r * 0.2, max: hi + r * 0.35, fmt, unit: feet ? 1 : 0.1 },
        marks: turns.map((x) => ({ t: x.t, v: ht(x.h), text: f.time(x.t) })),
        summary: turns.length ? `The tide over the next two days: ${turns.map(say1).join("; ")}.` : "The tide over the next two days.",
        tip: (p) => ({ title: when(p.t), rows: [[f.height(p.x.tide), "tide"]] }),
        table: { head: ["Time", "Tide"], rows: tp.map((p) => [when(p.t), f.height(p.x.tide)]) }, key: `${key}:tide` }));
      const days = [...new Set(turns.map((x) => f.day(x.t, now)))];
      if (turns.length) kids.push(h("dl", { class: "wx-kv tides" }, ...days.flatMap((dd) => [h("dt", {}, dd), h("dd", {}, turns.filter((x) => f.day(x.t, now) === dd).map((x) => `${x.high ? "High" : "Low"} ${f.time(x.t)}`).join(" · "))])));
    }
    if (wp.length > 6) {
      const top = wp.reduce((a, p) => (p.v > a.v ? p : a));
      kids.push(section(`Waves, next 48 hours (${unit})`), chart2);
      draws.push(plot(hrs, { kind: "line", color: "#4C9BE8", points: wp, y: { min: 0, fmt, unit: feet ? 1 : 0.1 },
        marks: [{ t: top.t, v: top.v, text: f.height(top.x.wave) }],
        summary: `Wave height, hour by hour: highest ${f.height(top.x.wave)} ${when(top.t)}.`,
        tip: (p) => ({ title: when(p.t), rows: [[f.height(p.x.wave), "waves"], ...(p.x.period != null ? [[`${Math.round(p.x.period)} s`, "apart"]] : []), ...(p.x.waveDir != null ? [[compassWord(p.x.waveDir), "from"]] : [])] }),
        table: { head: ["Time", "Waves", "From"], rows: wp.map((p) => [when(p.t), f.height(p.x.wave), p.x.waveDir != null ? compassWord(p.x.waveDir) : "–"]) }, key: `${key}:waves` }, chart2));
    }
    draw = () => draws.forEach((x) => x());
  }
  kids.push(h("p", { class: "wx-about" }, ABOUT[kind](f, wx)));
  return { kids, draw };
}

const nowOf = (wx) => nowWall(wx.place.offset);
// after the sheet is in the page (its width known): its charts drawn
export function openDetail(ctx, kind) {
  const wx = ctx.S.wx, f = ctx.S.f || makeFormat({});
  if (!wx) return null;
  const t = TILES.find((x) => x[0] === kind);
  const made = t && detailBody(wx, nowOf(wx), f, kind);
  if (!made) return null;
  const body = h("div", { class: "wx-sheet wx-detail" }, made.kids);
  const handle = ctx.fw.sheet.open({ sheet: "detail", title: t[1], body, app: "weather" });
  if (made.draw) {
    // A tile's lazy module can finish after the sheet has been dismissed.
    const paint = () => {
      if (!body.isConnected || ctx.fw.signal?.aborted) return;
      try { made.draw(); } catch (e) { console.error(e); }
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(paint);
    else setTimeout(paint, 0);
  }
  return handle;
}

// ---------------------------------------------------------------- credits
// weather/index.html #credits, word for word: { lead, groups: [{ id, title, items: [{ name, href, small }] }], note }
// ("2026" there is this year, written in by the page: so here)
const year = () => String(new Date().getFullYear());
export const CREDITS = {
  lead: { text: "Weather data by Open-Meteo.com", href: "https://open-meteo.com/", licence: "CC BY 4.0", licenceHref: "https://creativecommons.org/licenses/by/4.0/" },
  groups: [
    { id: "weather", title: "Weather data", items: [
      { name: "Open-Meteo", href: "https://open-meteo.com/", small: "Forecasts, ensembles & waves · CC BY 4.0" },
      { name: "Met Office", href: "https://www.metoffice.gov.uk/", small: "UK forecasts & ensembles · CC BY-SA 4.0" },
      { name: "ERA5 · Copernicus Climate", href: "https://climate.copernicus.eu/", small: "Climate history · via Open-Meteo" },
      { name: "CAMS · Copernicus Atmosphere", href: "https://atmosphere.copernicus.eu/", small: "Air quality & pollen · via Open-Meteo" },
      { name: "Copernicus Marine", href: "https://marine.copernicus.eu/", small: "Sea temperature & tides · via Open-Meteo" },
      { name: "MeteoAlarm · EUMETNET", href: "https://meteoalarm.org/", small: "European weather warnings · CC BY 4.0" },
      { name: "National Weather Service", href: "https://www.weather.gov/", small: "US weather warnings" },
      { name: "Environment Agency", href: "https://environment.data.gov.uk/flood-monitoring/doc/reference", small: "England flood warnings · Open Government Licence" },
      { name: "Aviation Weather Center", href: "https://aviationweather.gov/", small: "Airport weather reports" },
    ] },
    { id: "map", title: "Map data", items: [
      { name: "RainViewer", href: "https://www.rainviewer.com/", small: "Rain radar" },
      { name: "OpenFreeMap", href: "https://openfreemap.org/", small: "Maps from OpenStreetMap" },
      { name: "© OpenMapTiles", href: "https://www.openmaptiles.org/", small: "Map layers · CC BY 4.0" },
      { name: "© OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright", small: "Map data · ODbL" },
      { name: "Natural Earth", href: "https://www.naturalearthdata.com/", small: "Terrain shading · public domain" },
      { name: "MapLibre", href: "https://maplibre.org/", small: "Map rendering · BSD-3-Clause" },
      { name: "Leaflet", href: "https://leafletjs.com/", small: "Fallback map rendering · BSD-2-Clause" },
    ] },
    { id: "places", title: "Place names", items: [
      { name: "BigDataCloud", href: "https://www.bigdatacloud.com/", small: "Place names · receives location rounded to ~1 km" },
      { name: "Nominatim · OpenStreetMap", href: "https://nominatim.org/", small: "Additional place names" },
      { name: "GeoNames", href: "https://www.geonames.org/", small: "Place search · Open-Meteo · CC BY 4.0" },
    ] },
  ],
  attributions: [
    { name: "Open-Meteo", text: "Forecasts, ensembles and waves from ECMWF (its AI model, AIFS, too), NOAA, DWD, Météo-France and ECCC · CC BY 4.0 · shaped and summarised by this app" },
    { name: "Met Office", text: "UK models and ensembles, through Open-Meteo · CC BY-SA 4.0" },
    { name: "ERA5 · Copernicus Climate Change Service", text: () => `30 years of climate, through Open-Meteo. Contains modified Copernicus Climate Change Service information ${year()}` },
    { name: "CAMS · Copernicus Atmosphere Monitoring Service", text: () => `Air quality and pollen (CAMS European air quality forecasts, ENSEMBLE data), through Open-Meteo. Contains modified Copernicus Atmosphere Monitoring Service information ${year()}` },
    { name: "Copernicus Marine Service", text: "Sea temperature and tides, through Open-Meteo. Generated using E.U. Copernicus Marine Service information" },
    { name: "MeteoAlarm · EUMETNET", text: "Official warnings from Europe's weather services (the Met Office's for the UK) · CC BY 4.0" },
    { name: "National Weather Service", text: "Official warnings in the US" },
    { name: "Environment Agency", text: "Flood warnings in England. This uses Environment Agency flood and river level data from the real-time data API (Beta) · Open Government Licence" },
    { name: "Aviation Weather Center", text: "Airport reports, for the forecast's accuracy" },
    { name: "OpenFreeMap", text: "The map, from OpenStreetMap's data" },
    { name: "© OpenMapTiles", text: "The map's layers · CC BY 4.0" },
    { name: "© OpenStreetMap contributors", text: "The map's data · ODbL" },
    { name: "Natural Earth", text: "The lie of the land, shaded · public domain" },
    { name: "MapLibre", text: "Draws the map · BSD-3-Clause" },
    { name: "Leaflet", text: "Draws it on phones that can't draw MapLibre's · BSD-2-Clause" },
    { name: "BigDataCloud", text: "The name of where you are (it's sent your position, to about a kilometre)" },
    { name: "Nominatim · OpenStreetMap", text: "Names BigDataCloud doesn't have" },
    { name: "GeoNames", text: "Search, through Open-Meteo · CC BY 4.0" },
  ],
  note: "Worked out on this device from the data above; official warnings are shown as issued, where their weather service maps them (the UK, the US and some others). Forecasts can be wrong: elsewhere, for warnings, check your national weather service. Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains.",
};
// every word of it as plain text (for the parity test, and nothing else)
export const creditsText = () => [CREDITS.lead.text, CREDITS.lead.licence, ...CREDITS.groups.flatMap((g) => [g.title, ...g.items.flatMap((i) => [i.name, typeof i.small === "function" ? i.small() : i.small])]), ...CREDITS.attributions.flatMap((i) => [i.name, typeof i.text === "function" ? i.text() : i.text]), CREDITS.note].join("\n");
const link = (href, ...kids) => h("a", { href, target: "_blank", rel: "noopener" }, ...kids);
export function openCredits(ctx) {
  const L = CREDITS.lead;
  const body = h("div", { class: "wx-sheet wx-credits-sheet" },
    h("a", { class: "wx-credits-brand", href: "https://inflite.ai/", target: "_blank", rel: "noopener" },
      h("img", { src: "/weather/inflite.svg", alt: "", width: 40, height: 40 }),
      h("span", { class: "wx-credits-name" }, h("b", {}, "InFlite"), " ",
        h("span", { class: "wx-credits-company" }, "a ",
          h("span", { class: "wx-credits-company-mark", role: "img", "aria-label": "GFG" }), " company"))),
    CREDITS.groups.map((g) => [
      h("h3", { class: "wx-sub", id: `wx-cr-${g.id}`, data: { part: g.id } }, g.title),
      ctx.fw.ui.list(g.items.map((i) => {
        const r = ctx.fw.ui.row({ title: i.name, sub: typeof i.small === "function" ? i.small() : i.small, href: i.href, trail: "chevron" });
        r.setAttribute("target", "_blank"); r.setAttribute("rel", "noopener");
        return r;
      })),
    ]),
    h("p", { class: "wx-credits-summary" }, "Forecasts can be wrong. For official warnings, check your national weather service."),
    h("details", { class: "wx-credits-attributions" }, h("summary", {}, "Full attributions & licences"),
      h("p", { class: "wx-credits-licence" }, link(L.licenceHref, `Open-Meteo licence · ${L.licence}`)),
      CREDITS.attributions.map((i) => h("p", { class: "wx-credits-attribution" }, h("b", {}, i.name), h("span", {}, typeof i.text === "function" ? i.text() : i.text))),
      h("p", { class: "wx-note" }, CREDITS.note)));
  return ctx.fw.sheet.open({ sheet: "credits", title: "Credits", body, app: "weather" });
}
