// Weather's pieces on the framework's components (One roof, spec §7.1, WV): skyClass, the hour strip, the range bar,
// the hours' charts, the Right now tiles (ported from weather/app.js tiles()), icon helpers. The tiles' detail sheet
// and the credits sheet are wxdetail.js's (lazy, stage 2 §4.5); what draws the tiles stays here, as Now draws them.
// Frozen (used by other files): skyClass(wx, now) → one of the 14 "wx-sk-*" classes (Today's .tcard.wx skies);
//   tileSays, tilesEl (Now's Right now card; a tile [data-detail=<kind>] → ctx.open.detail(kind)); for wxdetail.js:
//   h, chartHost, hourChart, nightsOf, COLOR, TILES, uvName, airName, T, keyFor; openDetail(ctx, kind) and
//   openCredits(ctx), stage 1's names, now ctx.open.detail / ctx.open.credits (wxdetail.js's, loaded once).
// ctx = { S, core, fw, open, hint } (weather.js makes it; see there).
// Pure helpers (no page): skyName, skyClass, nightsOf, daysScale, rangeBar, uvName, airName, seaName, TILES. Everything
// else builds elements, every word from data through textContent; no style attribute ever (a figure a drawing needs is
// a custom property set with style.setProperty).
import { keyOf, HOUR, DAY, dayStart, compass, compassWord, beaufort } from "../format.js";
import { codeInfo, iconOf, label } from "../codes.js";
import { weatherIcon, moonIcon, glyph } from "../icons.js";
import * as I from "../insights.js";
import { timeChart } from "../charts.js";
import { skyDay, nextPhases } from "../sky.js";

// ---------------------------------------------------------------- elements
// (an icon's markup read once and copied after that: the 48 hours' strip has a few icons many times over)
const icons = new Map();
const svgNode = (svg) => {
  let t = icons.get(svg);
  if (!t) { if (icons.size > 300) icons.clear(); t = document.createElement("template"); t.innerHTML = svg; icons.set(svg, t); }
  return t.content.cloneNode(true);
};
// h(tag, attrs, ...kids): attrs { class, svg (only Weather's own icon markup), on<evt>: fn, data: { k: v }, any other →
// setAttribute }; kids: Node | string | array | null/false. Never a style attribute.
export function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "svg") n.append(svgNode(v));
    else if (k === "data") for (const [dk, dv] of Object.entries(v)) { if (dv != null) n.dataset[dk] = String(dv); }
    else if (k === "style") continue;
    else if (/^on[a-z]/.test(k) && typeof v === "function") n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
  return n;
}
// a custom property a drawing needs (the page's CSP allows no style attribute; the CSSOM is fine)
export const setVar = (el, k, v) => { el.style.setProperty(k, String(v)); return el; };
export const icon = (name, size = 30, lbl = "") => h("span", { class: "wx-ic", svg: weatherIcon(name, size, lbl) });
export const glyphEl = (name, size = 16) => h("span", { class: "wx-g", svg: glyph(name, size) });
// a card on the framework's component, with Weather's title row
export function wxCard(ctx, { id, title, g, extra, cls }, ...body) {
  const folded = id === "right-now" || id === "climate";
  const head = h(folded ? "summary" : "div", { class: "wx-card-head", ...(folded ? { tabindex: "0" } : {}) }, h("h2", { class: "wx-card-title" }, g ? glyphEl(g, 16) : null, title), extra || null);
  const contents = [head, ...body.flat().filter(Boolean)];
  const c = ctx.fw.ui.card({ body: folded ? [h("details", { class: "wx-more" }, contents)] : contents });
  c.classList.add("wx-card");
  if (cls) for (const k of String(cls).split(/\s+/)) if (k) c.classList.add(k);
  if (id) c.dataset.card = id;
  return c;
}

// ---------------------------------------------------------------- the sky
const SKIES = ["clear-day", "partly-day", "cloudy-day", "rain-day", "storm", "snow-day", "fog", "clear-night", "partly-night", "cloudy-night", "rain-night", "snow-night", "dusk", "dawn"];
// The sky at a time, as Weather's page draws it behind the place (weather/app.js skyFor, word for word: the same copy as
// functions/_todaywx.js, so the hero is the sky Today's card shows)
export function skyName(wx, now) {
  const c = wx.current || I.hourAt(wx, now) || {}, kind = codeInfo(c.code).kind, day = !!c.isDay, d = I.dayOf(wx, now);
  let s;
  if (kind === "storm") s = "storm";
  else if (["rain", "showers", "drizzle", "sleet"].includes(kind)) s = day ? "rain-day" : "rain-night";
  else if (kind === "snow") s = day ? "snow-day" : "snow-night";
  else if (kind === "fog") s = "fog";
  else if (d && kind !== "cloudy" && d.sunrise && Math.abs(now - d.sunrise) < 40 * 60e3) s = "dawn";
  else if (d && kind !== "cloudy" && d.sunset && Math.abs(now - d.sunset) < 40 * 60e3) s = "dusk";
  else if (kind === "clear") s = day ? "clear-day" : "clear-night";
  else if (kind === "partly") s = day ? "partly-day" : "partly-night";
  else s = day ? "cloudy-day" : "cloudy-night";
  return s;
}
export function skyClass(wx, now) {
  if (!wx) return "wx-sk-cloudy-day";
  try { const s = skyName(wx, now); return `wx-sk-${SKIES.includes(s) ? s : "cloudy-day"}`; } catch (_) { return "wx-sk-cloudy-day"; }
}
export const skyOk = (s) => SKIES.includes(s);
export const isNight = (sky) => /-night$/.test(sky);

// ---------------------------------------------------------------- the charts
// Weather's data colours (app.js COLOR): the graphics value; weather.css re-tints each by mode through the host's
// data-metric, so a light card gets its darker graphics value
export const COLOR = { temp: "#D07A12", rain: "#3B8BE0", wind: "#14A08F" };
export const T = (f) => (f.units.temp === "f" ? (c) => c * 9 / 5 + 32 : (c) => c);
// the nights among some hours, as [from, to] (shaded softly on a chart)
export function nightsOf(hrs) {
  const nights = [];
  let run = null;
  for (const x of hrs) { if (!x.isDay) { if (!run) run = [x.t, x.t + HOUR]; else run[1] = x.t + HOUR; } else if (run) { nights.push(run); run = null; } }
  if (run) nights.push(run);
  return nights;
}
export const keyFor = (wx) => `${Math.round(wx.place.lat * 20) / 20},${Math.round(wx.place.lon * 20) / 20}`;
// a host for a chart: its metric for the colour (weather.css), drawn by timeChart
export const chartHost = (metric) => h("div", { class: "wx-chart", data: { metric } });
// the chart for some hours, temperature, rain or wind (app.js drawHourChart)
export function hourChart(host, wx, now, hrs, mode, showNow, f) {
  if (!hrs.length) return;
  host.dataset.metric = mode;
  const t = T(f), wn = f.windNum, nights = nightsOf(hrs);
  const ens = new Map((wx.ensemble?.hourly || []).map((e) => [e.t, e]));
  const common = { x: { hour: (v) => f.hour(v), day: (v) => f.dayShort(v) }, nights, now: showNow ? now : null, height: showNow ? 138 : 170, key: `${keyFor(wx)}:${mode}` };
  const when = (v) => `${f.day(v, now)} ${f.time(v)}`;
  if (mode === "temp") {
    const pts = hrs.map((x) => { const e = ens.get(x.t); return { t: x.t, v: t(x.temp), lo: e ? t(x.temp + e.p10 - e.p50) : null, hi: e ? t(x.temp + e.p90 - e.p50) : null, x }; });
    const hi = pts.reduce((a, p) => (p.v > a.v ? p : a)), lo = pts.reduce((a, p) => (p.v < a.v ? p : a));
    timeChart(host, { ...common, kind: "line", color: COLOR.temp, points: pts,
      y: { fmt: (v) => f.deg(v), unit: 1 },
      marks: [{ t: hi.t, v: hi.v, text: f.temp(hi.x.temp) }, ...(hi.t !== lo.t ? [{ t: lo.t, v: lo.v, text: f.temp(lo.x.temp) }] : [])],
      summary: `Temperature, hour by hour: from ${f.temp(lo.x.temp)} to ${f.temp(hi.x.temp)}.`,
      tip: (p) => ({ title: when(p.t), rows: [[f.temp(p.x.temp), label(p.x.code, p.x.isDay)], [f.temp(p.x.feels), "feels like"], ...(p.lo != null ? [[Math.round(p.lo) < 0 ? `${f.deg(p.lo)} to ${f.deg(p.hi)}` : `${Math.round(p.lo)}–${f.deg(p.hi)}`, "could be"]] : [])] }),
      table: { head: ["Time", "Temperature", "Feels like"], rows: pts.map((p) => [when(p.t), f.temp(p.x.temp), f.temp(p.x.feels)]) } });
  } else if (mode === "rain") {
    const pts = hrs.map((x) => ({ t: x.t, v: x.pop ?? (x.precip >= 0.1 ? 100 : 0), x }));
    const marks = I.spells(hrs).map((s) => {
      const mm = s.hours.reduce((a, b) => a + (b.precip || 0), 0), top = s.hours.reduce((a, b) => (b.precip > a.precip ? b : a));
      return mm >= 0.3 ? { t: top.t, v: Math.min(100, top.pop ?? 100), text: f.precip(mm), mm, from: s.start } : null;
    }).filter(Boolean).sort((a, b) => b.mm - a.mm);
    timeChart(host, { ...common, kind: "columns", color: COLOR.rain, points: pts, marks,
      y: { min: 0, max: 100, ticks: [0, 50, 100], fmt: (v) => `${v}%` },
      summary: `Chance of rain, hour by hour. ${marks.length ? `Rain from ${[...marks].sort((a, b) => a.from - b.from).map((m) => `${when(Math.max(m.from, now))} (${m.text})`).join(", ")}.` : "Little or no rain expected."}`,
      tip: (p) => ({ title: when(p.t), rows: [[`${Math.round(p.v)}%`, "chance of rain"], [f.precip(p.x.precip), (p.x.snow ?? 0) > 0 ? "expected (snow)" : "expected"]] }),
      table: { head: ["Time", "Chance", "Amount"], rows: pts.map((p) => [when(p.t), `${Math.round(p.v)}%`, f.precip(p.x.precip)]) } });
  } else {
    const pts = hrs.map((x) => ({ t: x.t, v: wn(x.wind), lo: wn(x.wind), hi: wn(Math.max(x.gust ?? x.wind, x.wind)), x }));
    const top = hrs.reduce((a, b) => ((b.gust ?? 0) > (a.gust ?? 0) ? b : a));
    timeChart(host, { ...common, kind: "line", color: COLOR.wind, points: pts,
      y: { min: 0, fmt: (v) => String(Math.round(v)), unit: 1 },
      marks: [{ t: top.t, v: wn(top.gust ?? top.wind), text: `gusts ${f.wind(top.gust)}` }],
      summary: `Wind in ${f.windUnit}, hour by hour, with gusts up to ${f.wind(top.gust)}.`,
      tip: (p) => ({ title: when(p.t), rows: [[f.wind(p.x.wind), `from the ${compassWord(p.x.dir ?? 0)}`], [f.wind(p.x.gust), "gusts"]] }),
      table: { head: ["Time", "Wind", "Gusts", "From"], rows: pts.map((p) => [when(p.t), f.wind(p.x.wind), f.wind(p.x.gust), compassWord(p.x.dir ?? 0)]) } });
  }
}

// ---------------------------------------------------------------- the hour strip
// The next hours, one a column: time, icon, chance of rain, temperature; sunrise and sunset in their place (app.js hourly)
export function strip(wx, now, f, hrs = I.hoursFrom(wx, now, 48)) {
  const items = [];
  hrs.forEach((x, i) => {
    const isNow = i === 0, c = isNow && wx.current ? wx.current : x, wet = (x.pop ?? 0) >= 20;
    items.push(h("div", { class: `hour${isNow ? " now" : ""}`, data: { hour: x.t }, role: "listitem", "aria-label": `${isNow ? "Now" : f.time(x.t)}: ${f.temp(c.temp)}, ${label(c.code, c.isDay)}${wet ? `, ${Math.round(x.pop)}% chance of rain` : ""}` },
      h("span", { class: "h-time" }, isNow ? "Now" : f.hour(x.t)),
      h("span", { class: "h-icon", svg: weatherIcon(iconOf(c.code, c.isDay), 30) }),
      h("span", { class: "h-pop" }, wet ? `${Math.round(x.pop / 10) * 10}%` : ""),
      h("span", { class: "h-temp" }, f.temp(c.temp))));
    for (const d of wx.daily) for (const [what, t] of [["Sunrise", d.sunrise], ["Sunset", d.sunset]]) {
      if (t && t > Math.max(now, x.t) && t < x.t + HOUR && i < hrs.length - 1) {
        items.push(h("div", { class: "hour sunev", role: "listitem", "aria-label": `${what} at ${f.time(t)}` },
          h("span", { class: "h-time" }, f.time(t)), h("span", { class: "h-icon", svg: glyph(what === "Sunrise" ? "sunrise" : "sunset", 26) }), h("span", { class: "h-pop" }), h("span", { class: "h-temp" }, what)));
      }
    }
  });
  const strip = h("div", { class: "wx-strip", role: "list", tabindex: "0", "aria-label": "Hour by hour" }, items);
  strip.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key) || !items.length) return;
    const hours=items.filter(item=>item.hasAttribute("data-hour"));
    if (!hours.length) return;
    const i=hours.indexOf(event.target);
    const to=event.key==="Home"?0:event.key==="End"?hours.length-1:i+(event.key==="ArrowRight"?1:-1);
    const next=hours[Math.max(0,Math.min(to,hours.length-1))];
    event.preventDefault();
    event.stopPropagation();
    next.tabIndex=-1;
    next.focus({preventScroll:true});
    next.scrollIntoView({block:"nearest",inline:"nearest"});
  });
  return strip;
}

// ---------------------------------------------------------------- the range bar (16 Days, by mode)
// The scale for the days shown, by "Days by": temp → the lowest low to the highest high; rain → 0 to 100 %; wind → 0 to
// the strongest gust (at least 50 km/h, so a calm fortnight doesn't look stormy)
export function daysScale(days, mode) {
  if (mode === "rain") return { mode, lo: 0, span: 100 };
  if (mode === "wind") return { mode, lo: 0, span: Math.max(50, ...days.map((d) => d.gustMax ?? 0), ...days.map((d) => d.windMax ?? 0)) };
  const lo = Math.min(...days.map((d) => d.tmin)), hi = Math.max(...days.map((d) => d.tmax));
  return { mode: "temp", lo, span: Math.max(1, hi - lo) };
}
// One day's bar on that scale, as fractions of the track: { left, width } (temp: low to high, at least 3 %; rain: from 0
// to its chance; wind: its wind to its gusts, at least 3 %)
export function rangeBar(d, sc) {
  const k = (v) => Math.min(1, Math.max(0, (v - sc.lo) / sc.span));
  if (sc.mode === "rain") return { left: 0, width: k(d.popMax ?? 0) };
  if (sc.mode === "wind") { const a = k(d.windMax ?? 0), b = k(Math.max(d.gustMax ?? 0, d.windMax ?? 0)); return { left: a, width: Math.min(1 - a, Math.max(0.03, b - a)) }; }
  const left = k(d.tmin), width = Math.max(0.03, (d.tmax - d.tmin) / sc.span);
  return { left: Math.min(left, 1 - width), width: Math.min(1, width) };
}
export function rangeEl(bar, mode, dot = null) {
  const fill = setVar(setVar(h("i", { class: "wx-fill" }), "--l", bar.left.toFixed(4)), "--w", bar.width.toFixed(4));
  const el = h("span", { class: "wx-range", data: { mode }, "aria-hidden": "true" }, fill);
  if (dot != null) el.append(setVar(h("i", { class: "wx-dot" }), "--at", Math.min(1, Math.max(0, dot)).toFixed(4)));
  return el;
}

// ---------------------------------------------------------------- Right now: the tiles
// the tiles that open, in their order: kind, title, icon (app.js TILES)
export const TILES = [["feels", "Feels like", "heat"], ["wind", "Wind", "wind"], ["humidity", "Humidity", "drop"], ["rain", "Rain", "rain"],
  ["pressure", "Pressure", "gauge"], ["visibility", "Visibility", "eye"], ["uv", "UV index", "uv"], ["air", "Air quality", "air"], ["sea", "Sea", "waves", "wide"],
  ["sun", "Sun", "sunrise"], ["moon", "Moon", "moon"]];
export const uvName = (u) => (u < 3 ? "Low" : u < 6 ? "Moderate" : u < 8 ? "High" : u < 11 ? "Very high" : "Extreme");
export const airName = (q) => (q <= 20 ? "Good" : q <= 40 ? "Fair" : q <= 60 ? "Moderate" : q <= 80 ? "Poor" : q <= 100 ? "Very poor" : "Extremely poor");
export const seaName = (c) => (c == null ? "" : c < 11 ? "Very cold" : c < 15 ? "Cold" : c < 18 ? "Cool" : c < 22 ? "Pleasant" : "Warm");
const WARMTH = [[-5, [124, 196, 255]], [7, [142, 230, 168]], [17, [255, 209, 102]], [25, [255, 154, 77]], [32, [255, 93, 93]]];
export function warmth(c) {
  const k = WARMTH.findIndex(([t]) => c < t);
  if (k === 0) return `rgb(${WARMTH[0][1]})`;
  if (k < 0) return `rgb(${WARMTH[WARMTH.length - 1][1]})`;
  const [t0, a] = WARMTH[k - 1], [t1, b] = WARMTH[k], q = (c - t0) / (t1 - t0);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * q)).join(",")})`;
}
function thermometer(feels, actual) {
  const y = (c) => +(58 - Math.min(1, Math.max(0, (c + 15) / 55)) * 50).toFixed(1), yf = y(feels), ya = y(actual), col = warmth(feels);
  return `<svg class="thermo" viewBox="0 0 44 80" aria-hidden="true"><path class="th-glass" d="M14 10a6 6 0 0 1 12 0v48a10 10 0 1 1 -12 0z"/>`
    + `<rect class="th-fill" x="17" y="${yf}" width="6" height="${(68 - yf).toFixed(1)}" rx="3" fill="${col}"/><circle cx="20" cy="66" r="7" fill="${col}"/>`
    + `<path class="th-mark" d="M29 ${ya}l6 -4v8z"/></svg>`;
}
function pressureDial(hpa, dp) {
  const q = Math.min(1, Math.max(0, (hpa - 960) / 90)), at = (k, r) => { const a = ((135 + k * 270) * Math.PI) / 180; return [40 + r * Math.cos(a), 40 + r * Math.sin(a)]; };
  let ticks = "";
  for (let i = 0; i <= 36; i++) { const [x1, y1] = at(i / 36, 30), [x2, y2] = at(i / 36, i % 9 ? 34 : 36); ticks += `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`; }
  const [a1, b1] = at(q, 24), [a2, b2] = at(q, 37);
  const way = dp == null || Math.abs(dp) < 1 ? "M32 37h16M32 43h16" : dp > 0 ? "M40 50V30M33 37l7-7 7 7" : "M40 30v20M33 43l7 7 7-7";
  return h("div", { svg: `<svg class="dial" viewBox="0 0 80 80" aria-hidden="true"><path class="dl-ticks" d="${ticks}"/><path class="dl-needle" d="M${a1.toFixed(1)} ${b1.toFixed(1)}L${a2.toFixed(1)} ${b2.toFixed(1)}"/><path class="dl-way" d="${way}"/></svg>` });
}
function rainBars(hrs) {
  const top = Math.max(1, ...hrs.map((x) => x.precip || 0)), w = 240 / Math.max(1, hrs.length);
  const bars = hrs.map((x, i) => { const v = Math.max((x.precip || 0) > 0.05 ? 2.5 : 0.8, ((x.precip || 0) / top) * 26); return `<rect x="${(i * w + 1).toFixed(1)}" y="${(28 - v).toFixed(1)}" width="${(w - 2.5).toFixed(1)}" height="${v.toFixed(1)}" rx="1.5"${(x.precip || 0) > 0.05 ? "" : ' class="dry"'}/>`; }).join("");
  return h("div", { svg: `<svg class="rbars" viewBox="0 0 240 28" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>` });
}
const fillBar = (k, cls) => h("div", { class: `fbar ${cls}` }, setVar(h("i"), "--k", Math.min(1, Math.max(0, k)).toFixed(3)));
const meter = (k, cls = "") => h("div", { class: `meter ${cls}` }, setVar(h("i"), "--at", Math.min(1, Math.max(0, k)).toFixed(3)));
function tideCurve(m, now) {
  const pts = m.hourly.filter((x) => x.tide != null && x.t >= now - 2 * HOUR && x.t <= now + 22 * HOUR);
  if (pts.length < 8) return null;
  const t0 = now - 2 * HOUR, lo = Math.min(...pts.map((p) => p.tide)), r = Math.max(0.3, Math.max(...pts.map((p) => p.tide)) - lo);
  const X = (t) => ((t - t0) / (24 * HOUR)) * 160, Y = (v) => 52 - ((v - lo) / r) * 40, n = (v) => v.toFixed(1);
  const P = pts.map((p) => [X(p.t), Y(p.tide)]);
  const line = P.map((c, i) => { if (!i) return `M${n(c[0])} ${n(c[1])}`; const a = P[i - 2] || P[i - 1], b = P[i - 1], d = P[i + 1] || c;
    return `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (d[0] - b[0]) / 6)} ${n(c[1] - (d[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`; }).join("");
  const k = pts.findIndex((p) => p.t > now), a = pts[k - 1], b = pts[k], here = a && b ? a.tide + ((b.tide - a.tide) * (now - a.t)) / (b.t - a.t) : null;
  const dots = m.tides.filter((x) => x.t > pts[0].t && x.t < pts[pts.length - 1].t).map((x) => `<circle class="tc-mark" cx="${n(X(x.t))}" cy="${n(Y(x.h))}" r="2.2"/>`).join("");
  return h("div", { svg: `<svg class="tidec" viewBox="0 0 160 60" aria-hidden="true"><path class="tc-water" d="${line}L${n(P[P.length - 1][0])} 60L${n(P[0][0])} 60z"/><path class="tc-line" d="${line}"/>${dots}`
    + `${here != null ? `<line class="tc-now" x1="${n(X(now))}" x2="${n(X(now))}" y1="4" y2="60"/><circle class="tc-here" cx="${n(X(now))}" cy="${n(Y(here))}" r="3.6"/>` : ""}</svg>` });
}
const mid = (s) => s.replace(/^(Today|Tomorrow|Yesterday)\b/, (m) => m.toLowerCase());
const big = (v, small) => h("div", { class: "big" }, v, small != null ? h("small", {}, small) : null);
const sub = (t) => h("p", { class: "sub" }, t);

// What each tile says now, for the tile and its sheet (app.js tiles()): { tiles: [[kind, title, icon, value, line]],
// say: { kind: () => Node[] } (the sheet's top), more: { sun, moon: () => Node[] } }
export function tileSays(wx, now, f) {
  const c = wx.current || I.hourAt(wx, now), d = I.dayOf(wx, now), say = {}, more = {}, tile = {};
  if (!c) return { tiles: [], say, more };
  const diff = (c.feels ?? c.temp) - c.temp;
  const why = diff <= -2 ? ((c.wind ?? 0) >= 12 ? `wind makes it feel ${f.delta(diff)} colder` : `it feels ${f.delta(diff)} colder`) : diff >= 2 ? `humidity makes it feel ${f.delta(diff)} warmer` : "close to it";
  tile.feels = [f.temp(c.feels), `Actual ${f.temp(c.temp)}`];
  say.feels = () => [h("div", { class: "wind-row" }, big(f.temp(c.feels)), h("div", { svg: thermometer(c.feels ?? c.temp, c.temp) })), sub(`Actual ${f.temp(c.temp)}: ${why}.`)];
  const bf = beaufort(c.wind ?? 0), dir = c.dir ?? 0;
  const comp = `<svg class="compass" viewBox="0 0 80 80" aria-hidden="true"><circle class="ring" cx="40" cy="40" r="33"/>${[0, 90, 180, 270].map((a) => `<line class="tick" x1="40" y1="6" x2="40" y2="11" transform="rotate(${a} 40 40)"/>`).join("")}<text x="40" y="20" text-anchor="middle">N</text><text x="62" y="43" text-anchor="middle">E</text><text x="40" y="66" text-anchor="middle">S</text><text x="18" y="43" text-anchor="middle">W</text><path class="needle" transform="rotate(${(dir + 180) % 360} 40 40)" d="M40 14l6 30h-12z"/><circle class="hub" cx="40" cy="40" r="3"/></svg>`;
  tile.wind = [`${f.windNum(c.wind)} ${f.windUnit}`, `${compass(dir)} · gusts ${f.windNum(c.gust)}`];
  say.wind = () => [h("div", { class: "wind-row" }, h("div", {}, big(String(f.windNum(c.wind)), f.windUnit), h("p", {}, `Gusts ${f.windNum(c.gust)}`)), h("div", { svg: comp })), sub(`${bf.name}, from the ${compassWord(dir)}.`)];
  const dew = c.dew, dr = dew == null ? null : Math.round(dew);
  const comfort = dr == null ? "" : dr < 10 ? "Fresh" : dr < 15 ? "Comfortable" : dr < 18 ? "A little humid" : dr < 21 ? "Humid" : "Very humid and oppressive";
  tile.humidity = [`${Math.round(c.rh ?? 0)}%`, `Dew point ${f.temp(dew)}`];
  say.humidity = () => [big(`${Math.round(c.rh ?? 0)}%`), fillBar((c.rh ?? 0) / 100, "wet"), sub(`Dew point ${f.temp(dew)}. ${comfort}.`)];
  const past = I.hoursBetween(wx, now - DAY, now).reduce((a, x) => a + (x.precip || 0), 0), next = I.hoursBetween(wx, now, now + DAY).reduce((a, x) => a + (x.precip || 0), 0);
  tile.rain = [f.precip(next), "in the next 24 hours"];
  say.rain = () => [big(f.precip(next)), h("p", {}, "in the next 24 hours"), rainBars(I.hoursBetween(wx, now, now + DAY)), sub(`${f.precip(past)} in the last 24.`)];
  const p3 = I.hourAt(wx, now - 3 * HOUR)?.pressure, dp = c.pressure != null && p3 != null ? c.pressure - p3 : null;
  const pWay = dp == null ? "" : Math.abs(dp) < 1 ? "Steady." : `${dp < 0 ? "Falling" : "Rising"} ${f.pressureDelta(dp)} in 3 hours${dp <= -3 ? ": unsettled" : dp >= 3 ? ": settling" : ""}.`;
  tile.pressure = [f.pressure(c.pressure), dp == null ? "" : Math.abs(dp) < 1 ? "Steady" : dp < 0 ? "Falling" : "Rising"];
  say.pressure = () => [h("div", { class: "wind-row" }, h("div", {}, big(f.pressure(c.pressure).replace(/ (\S+)$/, "")), h("p", {}, f.pressure(c.pressure).split(" ").pop())), c.pressure != null ? pressureDial(c.pressure, dp) : null), sub(pWay)];
  const vis = c.vis, visWord = vis == null ? "" : vis >= 20000 ? "Excellent." : vis >= 10000 ? "Good." : vis >= 4000 ? "A little haze." : vis >= 1000 ? "Mist or haze." : "Fog.";
  tile.visibility = [f.dist(vis), visWord.replace(/\.$/, "")];
  say.visibility = () => [big(f.dist(vis)), ...(vis != null ? [meter(Math.log10(Math.max(100, vis) / 100) / Math.log10(300), "clear"), h("div", { class: "ends" }, h("span", {}, "Fog"), h("span", {}, "Clear"))] : []), sub(visWord)];
  const todayH = I.hoursBetween(wx, dayStart(now), dayStart(now) + DAY), uvPeak = todayH.reduce((a, x) => ((x.uv ?? 0) > (a?.uv ?? -1) ? x : a), null);
  const uv = c.uv ?? 0;
  tile.uv = [String(Math.round(uv)), uvName(uv)];
  say.uv = () => [big(String(Math.round(uv)), uvName(uv)), meter(uv / 11, "uvm"), sub(uvPeak && uvPeak.uv >= 1 ? `Peaks at ${Math.round(uvPeak.uv)} (${uvName(uvPeak.uv).toLowerCase()}) around ${f.time(uvPeak.t)}.` : "Low all day.")];
  if (wx.air?.current?.eaqi != null) {
    const a = wx.air.current, q = a.eaqi;
    const pol = (wx.air.hourly || []).filter((x) => x.t >= now - HOUR && x.t < now + 12 * HOUR);
    const top = ["grass", "birch", "alder", "olive", "ragweed", "mugwort"].map((k) => [k, Math.max(0, ...pol.map((x) => x[k] ?? 0))]).sort((x, y) => y[1] - x[1])[0];
    tile.air = [String(Math.round(q)), airName(q)];
    say.air = () => [big(String(Math.round(q)), airName(q)), meter(q / 100, "airm"),
      sub(`Fine particles ${a.pm25 != null ? Math.round(a.pm25) : "–"} µg/m³.${top && top[1] >= 10 ? ` ${top[0][0].toUpperCase() + top[0].slice(1)} pollen ${top[1] >= 80 ? "high" : top[1] >= 30 ? "moderate" : "low"}.` : pol.some((x) => x.grass != null) ? " Pollen low." : ""}`)];
  }
  if (wx.marine) {
    const m = wx.marine, near = (k) => m.hourly.filter((x) => x[k] != null).reduce((a, x) => (!a || Math.abs(x.t - now) < Math.abs(a.t - now) ? x : a), null);
    const s = near("sst"), w = near("wave"), soon = m.tides.filter((x) => x.t > now).slice(0, 2);
    const at = (t) => (f.day(t, now) === "Today" ? f.time(t) : `${f.day(t, now).toLowerCase()} ${f.time(t)}`);
    const tide = soon.length ? `${soon[0].high ? "Rising" : "Falling"}: ${soon.map((x, i) => `${x.high ? (i ? "high" : "High") : i ? "low" : "Low"} ${at(x.t)}`).join(", ")}.` : "";
    tile.sea = [s ? f.temp(s.sst) : f.height(w?.wave), s ? seaName(s.sst) : w ? "Waves" : ""];
    say.sea = () => [h("div", { class: "sea-row" },
      h("div", {}, s ? big(f.temp(s.sst), seaName(s.sst)) : big(f.height(w?.wave)), w ? h("p", {}, `Waves ${f.height(w.wave)}${w.waveDir != null ? `, from the ${compassWord(w.waveDir)}` : ""}`) : null),
      tideCurve(m, now)), sub(tide)];
  }
  if (d) {
    const sk = I.skyFor(wx, d.key), y = wx.daily[wx.daily.indexOf(d) - 1];
    const rise = d.sunrise, set = d.sunset, frac = rise && set ? Math.min(1, Math.max(0, (now - rise) / (set - rise))) : 0;
    const arc = (k) => { const a = Math.PI * (1 - k); return [100 + 80 * Math.cos(a), 70 - 56 * Math.sin(a)]; };
    const [sx, sy] = arc(frac), up = now > rise && now < set;
    let done = ""; for (let k = 0; k <= frac + 1e-9; k += 0.02) { const [x, yy] = arc(Math.min(k, frac)); done += `${done ? "L" : "M"}${x.toFixed(1)} ${yy.toFixed(1)}`; }
    const next = wx.daily[wx.daily.indexOf(d) + 1], setBefore = y?.sunset ?? (rise ? rise - 12 * HOUR : null);
    const [n0, n1] = now >= set ? [set, next?.sunrise] : [setBefore, rise];
    const night = !up && n0 && n1 ? Math.min(1, Math.max(0, (now - n0) / (n1 - n0))) : null;
    const below = night != null ? [100 + 80 * Math.cos(Math.PI * night), 70 + 11 * Math.sin(Math.PI * night)] : null;
    const svg = `<svg class="sunarc" viewBox="0 0 200 84" aria-hidden="true"><line class="hz" x1="6" y1="70" x2="194" y2="70"/><path class="arc" d="M20 70A80 56 0 0 1 180 70"/>${
      up ? `<path class="done" d="${done}"/><circle class="sun" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="6"/>`
        : below ? `<path class="under" d="M180 70A80 11 0 0 1 20 70"/><circle class="sun down" cx="${below[0].toFixed(1)}" cy="${below[1].toFixed(1)}" r="5"/>` : ""}</svg>`;
    const until = (t) => { const m = Math.max(1, Math.round((t - now) / 60e3)); return f.dur((m >= 60 ? Math.round(m / 5) * 5 : m) * 60); };
    const nextAt = up ? set : night != null ? n1 : null;
    const change = (a, b) => (a?.daylight && b?.daylight ? ` (${b.daylight < a.daylight ? "−" : "+"}${Math.abs(Math.round((b.daylight - a.daylight) / 60))} min)` : "");
    const moved = (a, b) => { const m = a?.sunset && b?.sunset ? Math.round(((b.sunset - b.date) - (a.sunset - a.date)) / 60e3) : 0; return m ? ` (${Math.abs(m)} min ${m < 0 ? "earlier" : "later"})` : ""; };
    tile.sun = [nextAt ? f.time(nextAt) : f.dur(d.daylight), nextAt ? (up ? "Sunset" : "Sunrise") : "daylight"];
    say.sun = () => [big(nextAt ? f.time(nextAt) : f.dur(d.daylight), nextAt ? (up ? "Sunset" : "Sunrise") : "daylight"), h("div", { class: "sun-arc", svg }),
      sub(nextAt ? `In ${until(nextAt)}. ${up ? `Sunrise ${f.time(rise)}` : `Sunset ${f.time(now >= set ? set : setBefore)}`}.` : "")];
    const kv = (rows) => h("dl", { class: "wx-kv" }, ...rows.filter((r) => r[1]).flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
    more.sun = () => {
      const week = wx.daily.slice(wx.daily.indexOf(d) + 1, wx.daily.indexOf(d) + 8).filter((x) => x.sunrise && x.sunset);
      return [h("h3", { class: "wx-sub" }, "Today"), kv([
        ["First light", sk?.dawn && f.time(sk.dawn)], ["Sunrise", rise && f.time(rise)],
        ["Morning golden hour", rise && sk?.goldenAm?.[1] && `${f.time(rise)}–${f.time(sk.goldenAm[1])}`], ["Evening golden hour", sk?.goldenPm?.[0] && set && `${f.time(sk.goldenPm[0])}–${f.time(set)}`],
        ["Sunset", set && `${f.time(set)}${moved(y, d)}`], ["Dark by", sk?.dusk && f.time(sk.dusk)], ["Daylight", d.daylight && `${f.dur(d.daylight)}${change(y, d)}`]]),
      week.length ? [h("h3", { class: "wx-sub" }, "The week ahead"), kv(week.map((x) => [f.day(x.date, now), `${f.time(x.sunrise)}–${f.time(x.sunset)} (${f.dur(x.daylight)})`]))] : null].flat().filter(Boolean);
    };
    if (sk) {
      const ph = sk.phase, nx = nextPhases(now - (sk.offset || 0) * 1000), toWall = (x) => x + (sk.offset || 0) * 1000;
      const after = next && I.skyFor(wx, next.key);
      const moonAt = (t, k) => (t ? f.time(t) : after?.[k] ? `${f.day(after[k], now)} ${f.time(after[k])}` : "Not today");
      const rel = (t) => { const w = f.day(t, now); return w === "Today" ? f.time(t) : `${/^(Tomorrow|Yesterday)$/.test(w) ? w.toLowerCase() : w} ${f.time(t)}`; };
      const ev = [[sk.moonrise, "Rises"], [sk.moonset, "Sets"], [after?.moonrise, "Rises"], [after?.moonset, "Sets"]].filter(([t]) => t && t > now).sort((a, b) => a[0] - b[0])[0];
      const phase = [[nx.full, "Full Moon"], [nx.new, "New Moon"]].filter(([t]) => t).sort((a, b) => a[0] - b[0])[0];
      const lit = (p) => `${Math.round(p.lit * 100)}%`;
      tile.moon = [lit(ph), ph.name];
      say.moon = () => [h("div", { class: "moon-row" }, h("span", { svg: moonIcon(ph.lit, ph.waxing, 44, wx.place.lat < 0) }), h("div", {}, big(lit(ph)), h("p", {}, ph.name))),
        sub([ev && `${ev[1]} ${rel(ev[0])}.`, phase && `${phase[1]} ${mid(f.day(toWall(phase[0]), now))}.`].filter(Boolean).join(" "))];
      more.moon = () => {
        const days = wx.daily.slice(wx.daily.indexOf(d) + 1, wx.daily.indexOf(d) + 8).map((x) => [x, I.skyFor(wx, x.key)]).filter(([, k]) => k);
        return [h("h3", { class: "wx-sub" }, "Tonight"), h("dl", { class: "wx-kv" },
          h("dt", {}, "Moonrise"), h("dd", {}, moonAt(sk.moonrise, "moonrise")), h("dt", {}, "Moonset"), h("dd", {}, moonAt(sk.moonset, "moonset")),
          h("dt", {}, "Lit"), h("dd", {}, `${lit(ph)}, ${ph.name.toLowerCase()}`),
          nx.full ? [h("dt", {}, "Full Moon"), h("dd", {}, `${f.day(toWall(nx.full), now)}${toWall(nx.full) - now > 6 * DAY ? "" : ` ${f.time(toWall(nx.full))}`}`)] : null,
          nx.new ? [h("dt", {}, "New Moon"), h("dd", {}, f.day(toWall(nx.new), now))] : null),
        days.length ? [h("h3", { class: "wx-sub" }, "The week ahead"), h("dl", { class: "wx-kv moons" }, ...days.flatMap(([x, k]) => [h("dt", {}, f.day(x.date, now)),
          h("dd", {}, h("span", { svg: moonIcon(k.phase.lit, k.phase.waxing, 16, wx.place.lat < 0) }), `${lit(k.phase)}${k.moonrise ? `, rises ${f.time(k.moonrise)}` : ""}`)]))] : null].flat().filter(Boolean);
      };
    }
  }
  const tiles = TILES.filter((t) => say[t[0]] && tile[t[0]]).map(([kind, title, ic]) => [kind, title, ic, ...tile[kind]]);
  return { tiles, say, more };
}

// The Right now tiles, on the framework's stats grid: each tappable ([data-detail=<kind>]) to its sheet
export function tilesEl(ctx, wx, now, f) {
  const { tiles } = tileSays(wx, now, f);
  const grid = h("div", { class: "ifl-stats wx-tiles" });
  for (const [kind, title, ic, value, line] of tiles) {
    grid.append(h("button", { class: "wx-tile", type: "button", data: { detail: kind }, "aria-haspopup": "dialog", "aria-label": `${title}: ${value}${line ? `, ${line}` : ""}`, onclick: () => ctx.open.detail(kind) },
      h("span", { class: "wx-tile-k" }, glyphEl(ic, 14), title), h("b", { class: "wx-tile-v" }, value), line ? h("small", { class: "wx-tile-s" }, line) : null));
  }
  return grid;
}

// ---------------------------------------------------------------- the sheets, by their stage-1 names
// The detail and credits sheets are wxdetail.js's (lazy); these keep stage 1's frozen names here, each going through
// weather.js's opener (which loads wxdetail.js once): → sheet Handle | Promise of one | null.
export function openDetail(ctx, kind) { return ctx.open.detail(kind); }
export function openCredits(ctx) { return ctx.open.credits(); }

// ---------------------------------------------------------------- small helpers the views share
export const dayKey = keyOf;
export { skyDay };
