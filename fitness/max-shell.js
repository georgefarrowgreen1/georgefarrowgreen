// Fitness Max: what every screen shares. The five places (Today, Train, Lab, Ride, Club, with You behind your photo),
// a screen's top, panels and figures, a session as zone blocks, and the analysis worked out once a change to your data
// (max-model.js), so the screens can ask for it as often as they like.

import * as X from "./max-model.js";
import { profile as profileChart } from "./max-charts.js";
import { S, P, TODAY, h, icon, face, go, flatten, zoneOf, paceFor, progActs, fitnessSeries, rh, rhythmOn, plannedOn, wkById, measure, addDays, mondayOf, startOfDay, actsOn } from "./max-host.js";

export const MAX_TABS = [["today", "Today", "today"], ["training", "Train", "plan"], ["lab", "Lab", "lab"], ["routes", "Ride", "ride"], ["feed", "Club", "team"]];
export const maxDestination = (id) => (["progress"].includes(id) ? "lab" : ["activities", "gallery", "more", "you"].includes(id) ? "you" : id === "groups" ? "feed" : id === "plan" ? "training" : id);

// ---- numbers as they're shown ----
const nf = (dp = 0) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: dp, minimumFractionDigits: dp });
export const num = (v, dp = 0) => (Number.isFinite(v) ? nf(dp).format(v) : "—");
export const signedNum = (v, dp = 0) => (Number.isFinite(v) ? (v > 0 ? "+" : v < 0 ? "−" : "") + nf(dp).format(Math.abs(v)) : "—");
export const hm = (secs) => { const m = Math.round((secs || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}` : `${m} min`; };
export const tone = (v) => (v > 0 ? "mx-up" : v < 0 ? "mx-down" : "mx-flat");

// The width a chart is drawn at, so its words are the size they're set at: a panel spanning `span` of the 12 columns
// (as max.css lays them out at this width), less its padding; `bleed` for one that runs to the panel's edges
export function cw(span = 12, { bleed = false } = {}) {
  const vw = document.documentElement.clientWidth || 390, rail = vw >= 1100 ? 252 : vw >= 760 ? 100 : 0, gut = vw >= 1100 ? 32 : 16;
  const content = Math.min(vw - rail - 2 * gut, 1320), gap = vw >= 760 ? 18 : 14, pad = bleed ? 0 : vw >= 760 ? 44 : 36;
  if (vw < 760) return Math.round(content - pad);
  const cols = vw < 1100 ? (span <= 6 ? 6 : 12) : span;
  return Math.round(((content + gap) * cols) / 12 - gap - pad);
}

// ---- the parts of a screen ----
// A screen's top: its name, a line about it, its actions; on a phone, your photo (You)
export function top(title, sub, ...acts) {
  return h("header.mx-top", {},
    h("div.mx-top-t", {}, h("h1", { text: title }), sub && h("p", { text: sub })),
    h("div.mx-top-acts", {}, ...acts, h("button.mx-me-btn", { type: "button", "aria-label": "You", title: "You", onclick: () => go("you") }, face())));
}
export const panel = (cls, title, sub, ...kids) => h("section.mx-panel" + (cls ? "." + cls.split(" ").join(".") : ""), {},
  (title || sub) && h("div.mx-panel-head", {}, h("div", {}, title && h("h2", { text: title }), sub && h("p", { text: sub }))), ...kids);
export const panelWith = (cls, title, sub, right, ...kids) => h("section.mx-panel" + (cls ? "." + cls.split(" ").join(".") : ""), {},
  h("div.mx-panel-head", {}, h("div", {}, title && h("h2", { text: title }), sub && h("p", { text: sub })), right), ...kids);
export const fig = (label, value, unit = null, delta = null, deltaCls = "") => h("div.mx-fig", {}, h("dt", { text: label }),
  h("dd", {}, value, unit && h("small", { text: unit }), delta && h("span.mx-delta" + (deltaCls ? "." + deltaCls : ""), { text: delta })));
export const figs = (n, ...kids) => h("dl.mx-figs.mx-" + n, {}, ...kids);
export const btn = (label, onclick, { kind = "", ic = null, small = false, cls = "" } = {}) => h("button.mx-btn" + (kind ? ".mx-" + kind : "") + (small ? ".mx-small" : "") + (cls ? "." + cls : ""), { type: "button", onclick }, ic && icon(ic, small ? 16 : 18, 2.2), label);
export function seg(label, options, value, set) {
  return h("div.mx-seg", { role: "group", "aria-label": label }, options.map(([v, l]) =>
    h("button", { type: "button", "aria-pressed": String(v === value), onclick: () => set(v) }, l)));
}
export const insightList = (xs) => h("div.mx-insights", {}, xs.map((x) => h("div.mx-insight.mx-" + x.tone, {}, h("b", { text: x.title }), h("p", { text: x.body }))));
export function meter(name, value, said, share, cls, note) {
  const m = h("div.mx-meter.mx-" + (cls || "info"), {}, h("b", { text: name }), h("span", { text: value }), h("div.mx-bar", {}, h("i", { vars: { "--v": Math.round(Math.max(0, Math.min(1, share)) * 100) + "%" } })), note && h("small", { text: note }));
  return m;
}

// A session's blocks: its steps as shares of FTP, each in its zone's colour
export function blocksOf(w) {
  if (!w) return [];
  const steps = flatten(w, paceFor(w.sport));
  return steps.map((st) => {
    const a = st.kind === "free" ? 0.6 : st.from ?? 0.5, b = st.kind === "free" ? 0.6 : st.to ?? a;
    return { secs: st.secs || 0, from: a, to: b, zone: zoneOf((a + b) / 2).n };
  }).filter((b) => b.secs > 0);
}
export const sessionChart = (w, opts = {}) => profileChart(blocksOf(w), { label: `${w?.name || "Session"}: its shape`, ...opts });
// A ride's time in each power zone, as it was spent: a bar for each zone, as long as its share of the longest, with
// its name, its time and its share of the ride. (A ride's shape is its file's, drawn second by second in its dive.)
export function zoneSpread(zones) {
  const z = (zones || []).slice(0, 7), total = z.reduce((a, b) => a + (b || 0), 0), most = Math.max(...z, 1);
  if (!total) return null;
  const names = [0.4, 0.6, 0.8, 1, 1.1, 1.3, 2].map((x) => zoneOf(x).name);
  return h("div.mx-zones", { role: "list", "aria-label": "Time in each power zone" }, z.map((secs, i) => {
    const share = (secs || 0) / total;
    return h("div.mx-zone-row" + (secs ? "" : ".mx-zone-none"), { role: "listitem" },
      h("span.mx-zone-k", {}, h("b", { text: `Z${i + 1}` }), names[i]),
      h("span.mx-zone-track", {}, h("i.mx-z" + (i + 1), { vars: { "--w": ((secs || 0) / most).toFixed(3) } })),
      h("span.mx-zone-v", {}, secs ? hm(secs) : "–", h("small", { text: secs ? `${Math.round(share * 100)}%` : "" })));
  }));
}

// ---- the analysis, worked out once a change ----
let memo = { key: null, v: null };
export function analysis() {
  const acts = progActs(), key = `${TODAY}:${P().ftp}:${P().weight}:${S.goal?.value}`;
  if (memo.key === key && memo.acts === acts) return memo.v;
  const weight = P().weight || null, ftp = P().ftp;
  const s = fitnessSeries();
  const planned = {};
  if (rhythmOn()) for (const d of rh()?.days || []) if (d.date > TODAY && d.tss) planned[d.date] = d.tss;
  for (let i = 1; i <= 28; i++) { const d = addDays(TODAY, i); if (planned[d] == null) { const id = plannedOn(d), w = id && id !== "event" ? wkById(id) : null; if (w) planned[d] = Math.round(measure(w, paceFor(w.sport)).tss); } }
  const ahead = X.forecast(s, planned, 28);
  const curve90 = X.bestCurve(acts, addDays(TODAY, -90), Infinity);
  const model = X.powerModel(curve90, { weight });
  const prev = X.powerModel(X.bestCurve(acts, addDays(TODAY, -180), addDays(TODAY, -90)), { weight });
  const prof = X.phenotype(curve90, weight, model?.mftp);
  const records = X.newRecords(acts, TODAY, 28);
  const eff = X.efficiency(acts, TODAY);
  const dist = X.intensity(acts, addDays(TODAY, -42));
  const signals = X.loadSignals(s);
  const insights = X.insights({ acts, today: TODAY, weight, ftp, series: s, records, model, profile: prof, eff, dist });
  memo = { key, acts, v: { acts, weight, ftp, series: s, ahead, planned, curve90, model, prev, profile: prof, records, eff, dist, signals, insights } };
  return memo.v;
}
export const forgetAnalysis = () => { memo = { key: null, v: null }; };

// the week (Monday first) around a day: [{ day, id, w, done }]
export function weekOf(day = TODAY) {
  const m = mondayOf(day), out = [];
  for (let i = 0; i < 7; i++) { const d = addDays(m, i), id = plannedOn(d), w = id && id !== "event" ? wkById(id) : null; out.push({ day: d, id, w, done: actsOn(d) }); }
  return out;
}
export { X, startOfDay };
