import { clock, h, svg } from "./ui.js";
import { reviewChannelAverage, reviewChannelTrace } from "./workout-review.js";

const WIDTH = 500, HEIGHT = 60;
const channels = [
  { key: "pwr", name: "Power", unit: "W" },
  { key: "hr", name: "Heart rate", unit: "bpm" },
  { key: "cad", name: "Cadence", unit: "rpm" },
];

function tracePath(trace, lastTime) {
  const range = trace.max - trace.min || 1;
  let next = "M";
  const path = [];
  for (const point of trace.points) {
    if (point === null) {
      next = "M";
      continue;
    }
    const x = (WIDTH * point[0] / lastTime).toFixed(2);
    const y = trace.min === trace.max ? HEIGHT / 2 : (4 + (HEIGHT - 8) * (trace.max - point[1]) / range).toFixed(2);
    path.push(next + x + " " + y);
    // Round caps make a lone observation visible even when its neighbours are missing.
    if (next === "M") path.push("l0 .01");
    next = "L";
  }
  return path.join("");
}

export function effortTraces(recording, sport, cached, chooseAtTime) {
  const samples = recording?.s;
  const lastTime = samples?.t?.[samples.t.length - 1] || 0;
  const el = h("section.fx-review-plots.fx-review-pane", { "data-k": "review-traces", "aria-label": "Effort traces" });
  const selected = h("span.fx-review-legend");
  el.append(h("div.fx-review-pane-head", {}, h("h3", { text: "Effort traces" }), selected));
  const lanes = [];
  for (const { key, name, unit } of channels) {
    if (!cached.has(key)) cached.set(key, reviewChannelTrace(samples, key));
    const trace = cached.get(key);
    if (!trace.points.length && sport !== "ride") continue;
    const value = h("span.fx-review-lane-value");
    const lane = h("div.fx-review-lane", { "data-channel": key },
      h("div.fx-review-lane-head", {}, h("strong", { text: name }), value));
    el.append(lane);
    if (!trace.points.length) {
      value.textContent = "Not recorded";
      continue;
    }
    const chart = svg(`<svg class="fx-review-wave" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" role="img" aria-label="${name} over elapsed time">
      <path class="fx-review-gridlines" d="M0 0V60M125 0V60M250 0V60M375 0V60M500 0V60"/>
      <rect class="fx-review-band" x="0" y="0" width="0" height="60"/>
      <path class="fx-review-line" d="${tracePath(trace, lastTime)}"/></svg>`);
    chart.addEventListener("click", (event) => {
      const rect = chart.getBoundingClientRect();
      if (rect.width) chooseAtTime((event.clientX - rect.left) / rect.width * lastTime);
    });
    lane.append(chart);
    lanes.push({ key, unit: key === "cad" && sport !== "ride" ? "cycles/min" : unit, value, band: chart.querySelector(".fx-review-band") });
  }
  if (lanes.length) {
    el.append(h("div.fx-review-axis", { "aria-label": "Elapsed time" },
      [0, .25, .5, .75, 1].map((part) => h("span", { text: clock(lastTime * part) }))));
  } else if (sport !== "ride") el.append(h("p.fx-review-hint", { text: "No sensor traces recorded." }));
  const coverageByInterval = new Map();
  return { el, select(interval, label) {
    selected.textContent = interval && lanes.length ? label : "";
    if (interval && !coverageByInterval.has(interval.index)) {
      coverageByInterval.set(interval.index, Object.fromEntries(lanes.map(({ key }) => [key, reviewChannelAverage(samples, key, interval)])));
    }
    const readings = interval && coverageByInterval.get(interval.index);
    for (const lane of lanes) {
      const average = readings?.[lane.key]?.average;
      lane.value.textContent = Number.isFinite(average) ? `${Math.round(average)} ${lane.unit}` : "—";
      const start = interval?.start, end = interval?.end ?? (start + interval?.recordedSeconds);
      const left = Number.isFinite(start) ? Math.min(start, lastTime) : 0;
      const right = Number.isFinite(end) ? Math.min(end, lastTime) : 0;
      lane.band.setAttribute("x", String(WIDTH * left / lastTime));
      lane.band.setAttribute("width", String(WIDTH * Math.max(0, right - left) / lastTime));
    }
    return readings;
  } };
}
