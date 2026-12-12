import { h, clock } from "./ui.js";
import { period, prepare, durability, sectionStats, indexAt, windTrace, alignTracks } from "./performance-model.js";
import { route } from "./charts.js";

const finite = Number.isFinite;
const text = (txt) => h("p.f4-note", { text: txt });
const row = (key, value) => h("div.f4-line", {}, h("span", { text: key }), h("b", { text: value }));
const signed = (n, d = 0) => (finite(n) ? (n > 0 ? "+" : "") + n.toFixed(d) : "—");
const change = (n) =>
  !finite(n) ? "No match" : Math.abs(n) < 0.5 ? "Level" : clock(Math.abs(n)) + (n < 0 ? " ahead" : " behind");
const labels = { pwr: "Power", hr: "Heart rate", cad: "Cadence", spd: "Speed", ele: "Elevation", wind: "Headwind" };
const svg = (tag, attrs) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, v] of Object.entries(attrs)) node.setAttribute(key, v);
  return node;
};
const field = (label, control) => h("label.f4-field", {}, h("span", { text: label }), control);
const roller = (label, max, value) => h("input", { type: "range", min: 0, max, value, step: 1, "aria-label": label });
const number = (title, max) =>
  h("input.field", {
    type: "number",
    min: 0,
    max,
    placeholder: "—",
    "aria-label": title,
    inputmode: "decimal",
    step: "any",
  });

export function insights(acts, ftp, now = Date.now()) {
  if (!acts.some((a) => a.sport === "ride")) return null;
  const content = h("div"),
    tabs = h("div.f4-periods", { role: "group", "aria-label": "Compare rolling periods" });
  const show = (days) => {
    const current = period(acts, now, days, ftp),
      last = period(acts, now - days * 86400000, days, ftp);
    const tile = (label, key, unit, places = 0) => {
      const v = current[key],
        before = last[key],
        diff = finite(v) && finite(before) ? v - before : null;
      return h(
        "div.f4-tile",
        {},
        h("small", { text: label }),
        h("strong", { text: finite(v) ? v.toFixed(places) + unit : "—" }),
        h("span", {
          text:
            diff == null
              ? v == null
                ? "More data needed"
                : "No previous value"
              : Math.abs(diff) < 0.5 * 10 ** -places
                ? "Unchanged"
                : signed(diff, places) + unit + " vs previous",
        }),
      );
    };
    for (const b of tabs.children) b.setAttribute("aria-pressed", String(+b.dataset.days === days));
    const counts = Array(8).fill(0);
    for (const a of acts)
      if (a.sport === "ride" && a.sum?.moving > 0) {
        const bin = 7 - Math.floor((now - a.start) / (days * 10800000));
        if (bin >= 0 && bin <= 7) counts[bin] += a.sum.moving / 3600;
      }
    const chart = svg("svg", {
      viewBox: "0 0 320 56",
      preserveAspectRatio: "none",
      role: "img",
      "aria-label":
        "Hours ridden across eight equal parts of this period: " + counts.map((v) => v.toFixed(1)).join(", "),
    });
    counts.forEach((v, i) => {
      const height = Math.max(2, (52 * v) / Math.max(1, ...counts));
      chart.append(
        svg("rect", {
          x: i * 40 + 2,
          y: 55 - height,
          width: 34,
          height,
          rx: Math.min(5, height / 2),
          fill: "currentColor",
          opacity: v === 0 ? 0.18 : 0.55 + i * 0.06,
        }),
      );
    });
    content.replaceChildren(
      h(
        "div.f4-volume",
        {},
        h(
          "div",
          {},
          h("strong", { text: current.hours.toFixed(1) + " h" }),
          h("small", { text: current.rides + " rides · " + current.measured + " with power" }),
        ),
        chart,
      ),
      h(
        "div.f4-grid",
        {},
        tile("Critical power", "cp", " W"),
        tile("Work reserve W′", "reserve", " kJ", 1),
        tile("20-minute best", "best20", " W"),
        tile("Aerobic efficiency", "efficiency", " W/bpm", 2),
      ),
      text(
        "Compared with the previous " +
          days +
          " days. " +
          (current.cp == null
            ? "Critical power needs consistent efforts across 2–20 minutes."
            : current.confidence === "limited"
              ? "Limited recent maximal efforts. Treat CP and W′ as provisional."
              : "CP and W′ are estimated from recent best efforts."),
      ),
      h(
        "details.f4-method",
        {},
        h("summary", { text: "How to read your progress" }),
        text(
          "Efficiency is median power per heartbeat across at least two rides of 20 minutes or longer at 50–80% of FTP. Compare similar terrain, temperature and fatigue.",
        ),
        row("Steady rides", String(current.steady)),
        row("Median long-ride HR drift", current.drift == null ? "—" : signed(current.drift, 1) + "%"),
        text("Open a ride in Activities to explore durability, cadence and repeat efforts."),
      ),
    );
  };
  for (const d of [30, 60, 90])
    tabs.append(h("button", { type: "button", "data-days": d, text: d + "d", onclick: () => show(d) }));
  show(30);
  return h(
    "section.card.glass.f4-performance",
    { "aria-label": "Cycling performance" },
    h("div.f4-heading", {}, h("h2", { text: "Cycling performance" }), tabs),
    content,
  );
}

function stamina(full, ftp) {
  const report = durability(full, ftp);
  if (!report) return null;
  const { byHour, zones, efforts, repeatability } = report;
  return h(
    "details.f4-method",
    {},
    h("summary", { text: "Durability and cadence" }),
    text("Best five-minute power after each hour, compared with the first hour. Sensor gaps break an effort."),
    byHour.map((v, i) =>
      row(
        ["First hour", "After 1 hour", "After 2 hours", "After 3 hours"][i],
        v == null
          ? "—"
          : Math.round(v) + " W" + (i && byHour[0] ? " · " + signed(100 * (v / byHour[0] - 1)) + "%" : ""),
      ),
    ),
    row(
      "Repeat efforts",
      repeatability == null ? "More efforts needed" : Math.round(repeatability) + "% · " + efforts + " efforts",
    ),
    text("Last versus first average power for continuous efforts of at least 110 seconds at 90% of FTP or above."),
    zones.some(Boolean)
      ? [
          text("Cadence and watts per heartbeat by power band. At least two minutes of data per band."),
          zones.map(
            (v, i) =>
              v &&
              row(
                ["50–75% FTP", "75–90% FTP", "90–105% FTP", "Above 105%"][i],
                v.cad + " rpm · " + v.ratio.toFixed(2) + " W/bpm",
              ),
          ),
        ]
      : null,
  );
}

function explorer(entry, full, rides, load, ftp, metric) {
  const a = prepare(full),
    { s, n } = a;
  const speed = metric ? 3.6 : 2.236936,
    unit = metric ? " km/h" : " mph";
  const dist = (d) => (d / (metric ? 1000 : 1609.344)).toFixed(2) + (metric ? " km" : " mi");
  const format = (k, v) =>
    !finite(v)
      ? "—"
      : k === "spd" || k === "wind"
        ? (v * speed).toFixed(1) + unit
        : k === "ele"
          ? Math.round(v * (metric ? 1 : 3.28084)) + (metric ? " m" : " ft")
          : Math.round(v) + ({ pwr: " W", cad: " rpm", hr: " bpm" }[k] || "");
  const channels = { ...s },
    enabled = new Set(),
    legend = h("div.f4-readings"),
    lineBox = h("div.f4-traces");
  const cursor = roller("Ride position", n - 1, 0),
    start = roller("Selection start", n - 1, 0),
    end = roller("Selection end", n - 1, n - 1);
  const elapsed = h("b"),
    summary = h("div"),
    delta = h("b"),
    range = h("small");
  const comparison = h(
    "select.field",
    { "aria-label": "Compare another ride" },
    h("option", { value: "", text: "Choose another ride" }),
  );
  const candidates = rides
    .filter((x) => x.id !== entry.id && x.sport === "ride" && !x.indoor)
    .sort((x, y) => Math.abs(x.sum?.dist - a.length) - Math.abs(y.sum?.dist - a.length));
  candidates.forEach((x, i) =>
    comparison.append(h("option", { value: String(i), text: new Date(x.start).toLocaleDateString() + " · " + x.name })),
  );
  const message = h("p.f4-note", { role: "status" });
  const map = a.gps.length >= 2 ? route(s, null, 480, metric) : null;
  let b,
    match,
    ticket = 0;
  const values = {},
    toggles = {},
    plot = svg("svg", { viewBox: "0 0 600 180", preserveAspectRatio: "none", "aria-hidden": "true" });
  const shade = svg("rect", { y: 0, height: 180, fill: "currentColor", opacity: 0.07 });
  const marker = svg("line", { y1: 0, y2: 180, stroke: "currentColor", "stroke-width": 2 });
  const px = (i) => 600 * (a.length ? a.distance[i] / a.length : (s.t[i] - s.t[0]) / Math.max(1, s.t[n - 1] - s.t[0]));
  function draw() {
    plot.replaceChildren(shade);
    for (const k of enabled) {
      const data = channels[k];
      let lo = Infinity,
        hi = -Infinity;
      for (const x of data)
        if (finite(x)) {
          lo = Math.min(lo, x);
          hi = Math.max(hi, x);
        }
      if (!finite(lo)) continue;
      const path = [];
      let move = true;
      const size = Math.max(1, Math.ceil(n / 700));
      for (let i = 0; i < n; i += size) {
        let sum = 0,
          count = 0,
          gap = false;
        for (let j = i; j < Math.min(i + size, n); j++) {
          if (finite(data[j])) {
            sum += data[j];
            count++;
          }
          if (j && s.t[j] - s.t[j - 1] > 10) gap = true;
        }
        if (!count || gap) {
          move = true;
          continue;
        }
        path.push(
          (move ? "M" : "L") + px(i).toFixed(1) + " " + (171 - 161 * ((sum / count - lo) / (hi - lo || 1))).toFixed(1),
        );
        move = false;
      }
      plot.append(
        svg("path", {
          class: "f4-" + k,
          d: path.join(" "),
          fill: "none",
          stroke: "currentColor",
          "stroke-width": 1.7,
          "vector-effect": "non-scaling-stroke",
          opacity: 0.88,
        }),
      );
    }
    plot.append(marker);
    forecastCursor();
  }
  function add(k) {
    if (toggles[k]) return;
    if (["pwr", "hr", "wind"].includes(k) || !enabled.size) enabled.add(k);
    const v = (values[k] = h("b"));
    const t = (toggles[k] = h(
      "button.f4-" + k,
      {
        type: "button",
        "aria-pressed": String(enabled.has(k)),
        onclick: () => {
          if (enabled.has(k)) enabled.delete(k);
          else enabled.add(k);
          t.setAttribute("aria-pressed", String(enabled.has(k)));
          draw();
        },
      },
      h("small", { text: labels[k] }),
      v,
    ));
    legend.append(t);
  }
  for (const k of Object.keys(labels)) if (channels[k]?.some(finite)) add(k);
  function forecastCursor() {
    const i = +cursor.value,
      txt = (a.length ? dist(a.distance[i]) + " · " : "") + clock(s.t[i] - s.t[0]);
    elapsed.textContent = txt;
    cursor.setAttribute("aria-valuetext", txt);
    map?.at(i);
    marker.setAttribute("x1", px(i));
    marker.setAttribute("x2", px(i));
    for (const k of Object.keys(values)) values[k].textContent = format(k, channels[k][i]);
    const j = match?.(i);
    delta.textContent = match ? change(j == null ? null : s.t[i] - s.t[0] - (b.s.t[j] - b.s.t[0])) : "";
  }
  function review() {
    const i = +start.value,
      j = +end.value;
    const title = (x) => (a.length ? dist(a.distance[x]) : clock(s.t[x] - s.t[0]));
    start.setAttribute("aria-valuetext", title(i));
    end.setAttribute("aria-valuetext", title(j));
    range.textContent = title(i) + " – " + title(j);
    shade.setAttribute("x", px(i));
    shade.setAttribute("width", Math.max(1, px(j) - px(i)));
    const stats = sectionStats({ ...a, s: channels }, i, j);
    const left = match?.(i),
      right = match?.(j);
    const ref = left != null && right != null && right > left ? sectionStats(b, left, right) : null;
    const keys = ["pwr", "hr", "cad", "spd", "wind"].filter((k) => channels[k] || ref?.[k] != null);
    summary.replaceChildren(
      (ref && text("This ride / comparison ride")) || "",
      row("Elapsed", clock(stats.elapsed) + (ref ? " / " + clock(ref.elapsed) : "")),
      ...(match ? [row("Section difference", change(ref ? stats.elapsed - ref.elapsed : null))] : []),
      ...keys.map((k) => row(labels[k], format(k, stats[k]) + (ref && k !== "wind" ? " / " + format(k, ref[k]) : ""))),
      ...(channels.pwr
        ? [
            text(
              Math.round(stats.coverage * 100) + "% power coverage · time-weighted averages. Gaps over 10 s excluded.",
            ),
          ]
        : []),
    );
  }
  cursor.oninput = forecastCursor;
  for (const control of [start, end])
    control.oninput = () => {
      if (+start.value >= +end.value) {
        if (control === start) start.value = +end.value - 1;
        else end.value = +start.value + 1;
      }
      cursor.value = control.value;
      forecastCursor();
      review();
    };
  function seek(event) {
    const box = plot.getBoundingClientRect();
    cursor.value = indexAt(a, Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)));
    forecastCursor();
  }
  plot.onpointerdown = (e) => {
    plot.setPointerCapture(e.pointerId);
    seek(e);
  };
  plot.onpointermove = (e) => {
    if (plot.hasPointerCapture(e.pointerId)) seek(e);
  };
  comparison.onchange = async () => {
    const visit = ++ticket;
    match = null;
    b = null;
    message.textContent = "";
    review();
    forecastCursor();
    if (!comparison.value) return;
    message.textContent = "Checking course direction and GPS coverage…";
    try {
      const other = await load(candidates[+comparison.value], false);
      if (!comparison.isConnected || ticket !== visit) return;
      b = prepare(other);
      match = alignTracks(a, b);
      message.textContent = match
        ? "Both rides follow the same course. Times include stops."
        : "These rides do not have enough matching GPS points in the same direction.";
      review();
      forecastCursor();
    } catch {
      if (ticket === visit) message.textContent = "Couldn’t load that recording. Try a different ride.";
    }
  };
  const air = number("Wind speed", metric ? 150 : 90),
    from = number("Wind from", 360);
  air.oninput = from.oninput = () => {
    const v = windTrace(a, air.valueAsNumber / speed, from.valueAsNumber);
    if (v && air.validity.valid && from.validity.valid) {
      channels.wind = v;
      add("wind");
    } else {
      delete channels.wind;
      enabled.delete("wind");
      toggles.wind?.remove();
      delete toggles.wind;
      delete values.wind;
    }
    draw();
    review();
  };
  lineBox.append(plot);
  draw();
  review();
  return h(
    "div.f4-lab",
    {},
    map && h("div.f4-track", {}, map.el),
    h("div.f4-heading", {}, elapsed, delta),
    lineBox,
    cursor,
    legend,
    text("Drag the chart or use the slider. Tap a metric to toggle its trace. Each line has its own scale."),
    map &&
      h(
        "details.f4-method",
        {},
        h("summary", { text: "Model wind along the route" }),
        text("Enter a steady wind from the ride. Positive values are headwind. This is an estimate."),
        h("div.f4-grid", {}, field("Wind ·" + unit, air), field("From · degrees", from)),
      ),
    map && candidates.length ? field("Compare the same course", comparison) : null,
    message,
    h("div.f4-heading", {}, h("h3", { text: "Selected section" }), range),
    field("From", start),
    field("To", end),
    summary,
    stamina(full, ftp),
  );
}

export function analysisToggle(a, full, rides, load, ftp, metric) {
  if (a.sport !== "ride" || !full?.s?.t || full.s.t.length < 2) return null;
  const host = h("details.f4-method.f4-replay", {}, h("summary", { text: "Explore and compare ride" }));
  host.ontoggle = () => {
    if (!host.open || host.children.length > 1) return;
    try {
      host.append(explorer(a, full, rides, load, ftp, metric));
    } catch (e) {
      host.append(text(e.message || "Couldn’t open this ride."));
    }
  };
  return host;
}
