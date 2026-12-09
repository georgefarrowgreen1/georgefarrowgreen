import { clock, h, svg } from "./ui.js";
import { adjacentReviewTime, reviewChannelAverage, reviewChannelTrace, reviewSampleAt } from "./workout-review.js";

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

function sampleTime(seconds) {
  const millis = Math.round(seconds * 1000);
  const fraction = String(millis % 1000).padStart(3, "0").replace(/0+$/, "");
  return clock(Math.floor(millis / 1000)) + (fraction ? "." + fraction : "");
}

function recordingInspector(el, header, lanes, samples, cached) {
  const first = samples.t[0], last = samples.t[samples.t.length - 1];
  const averageButton = h("button", { type: "button", text: "Averages", onclick: averages });
  const inspectButton = h("button", { type: "button", text: "Inspect time", onclick: () => inspect(position) });
  header.append(h("div.fx-review-filter", { role: "group", "aria-label": "Sensor readings" }, averageButton, inspectButton));
  const output = h("span", { "data-k": "review-inspect-time" });
  const slider = h("input", { type: "range", min: 0, max: last, step: "any",
    "aria-label": "Elapsed time", oninput: () => inspect(slider.valueAsNumber),
    onkeydown: event => {
      let next;
      switch (event.key) {
        case "ArrowLeft": case "ArrowDown": next = adjacentReviewTime(samples.t, position, false); break;
        case "ArrowRight": case "ArrowUp": next = adjacentReviewTime(samples.t, position, true); break;
        case "Home": next = 0; break;
        case "End": next = last; break;
        default: return;
      }
      event.preventDefault();
      inspect(next);
    } });
  const controls = h("div.fx-review-scrubber", {}, h("div.fx-review-lane-head", {},
    h("span", { text: "Elapsed time" }), output), slider);
  el.append(controls);
  let position = first;
  if (!cached.has("recording-averages")) {
    const span = { start: first, end: last };
    cached.set("recording-averages", Object.fromEntries(lanes.map(({ key }) => [key, reviewChannelAverage(samples, key, span)])));
  }
  for (const lane of lanes) {
    lane.coverage = h("small.fx-review-coverage");
    lane.value.after(lane.coverage);
  }
  averages();
  return inspect;

  function mode(inspecting) {
    controls.hidden = !inspecting;
    averageButton.setAttribute("aria-pressed", String(!inspecting));
    inspectButton.setAttribute("aria-pressed", String(inspecting));
    for (const lane of lanes) lane.coverage.hidden = inspecting;
  }

  function averages() {
    mode(false);
    for (const lane of lanes) {
      const { average, coverage } = cached.get("recording-averages")[lane.key];
      lane.value.textContent = Number.isFinite(average) ? Math.round(average) + " " + lane.unit : "—";
      lane.coverage.textContent = coverage != null ? coverage + "% coverage" : "";
      lane.cursor.setAttribute("visibility", "hidden");
    }
  }

  function inspect(seconds) {
    mode(true);
    position = Math.max(0, Math.min(last, seconds));
    const sample = reviewSampleAt(samples, position);
    if (sample) position = sample.time;
    const x = String(WIDTH * position / last);
    slider.value = position;
    output.textContent = (sample ? "Sample at " : "No sample at ") + sampleTime(position);
    const readings = [output.textContent];
    for (const lane of lanes) {
      const value = sample?.[lane.key];
      lane.value.textContent = Number.isFinite(value) ? Math.round(value) + " " + lane.unit : "No reading";
      lane.cursor.setAttribute("x1", x);
      lane.cursor.setAttribute("x2", x);
      lane.cursor.setAttribute("visibility", "visible");
      readings.push(lane.name + " " + lane.value.textContent);
    }
    slider.setAttribute("aria-valuetext", readings.join(", "));
  }
}

export function effortTraces(recording, sport, cached, chooseAtTime) {
  const samples = recording?.s;
  const lastTime = samples?.t?.[samples.t.length - 1] || 0;
  const el = h("section.fx-review-plots.fx-review-pane", { "data-k": "review-traces", "aria-label": "Effort traces" });
  const selected = h("span.fx-review-legend");
  const header = h("div.fx-review-pane-head", {}, h("h3", { text: "Effort traces" }), chooseAtTime && selected);
  el.append(header);
  const lanes = [];
  let inspect;
  for (const { key, name, unit } of channels) {
    if (!cached.has(key)) cached.set(key, reviewChannelTrace(samples, key));
    const trace = cached.get(key);
    if (!trace.points.length && (sport !== "ride" || !chooseAtTime)) continue;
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
      <path class="fx-review-line" d="${tracePath(trace, lastTime)}"/>
      ${chooseAtTime ? "" : '<line class="fx-review-cursor" y1="0" y2="60" visibility="hidden"/>'}</svg>`);
    chart.addEventListener("click", (event) => {
      const rect = chart.getBoundingClientRect();
      if (rect.width) (chooseAtTime || inspect)((event.clientX - rect.left) / rect.width * lastTime);
    });
    lane.append(chart);
    lanes.push({ key, name, unit: key === "cad" && sport !== "ride" ? "cycles/min" : unit,
      value, band: chart.querySelector(".fx-review-band"), cursor: chart.querySelector(".fx-review-cursor") });
  }
  if (lanes.length) {
    el.append(h("div.fx-review-axis", { "aria-label": "Elapsed time" },
      [0, .25, .5, .75, 1].map((part) => h("span", { text: clock(lastTime * part) }))));
    if (!chooseAtTime) inspect = recordingInspector(el, header, lanes, samples, cached);
  } else if (sport !== "ride" || !chooseAtTime) el.append(h("p.fx-review-hint", { text: "No power, heart rate or cadence readings in this recording." }));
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
