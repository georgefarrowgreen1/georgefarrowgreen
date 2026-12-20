// Fitness Max's charts: SVG drawn from attributes and classes only (the page's rules allow no style written in it),
// coloured by max.css. Each takes the width it's drawn at (the viewBox's), and scales with its box.

const NS = "http://www.w3.org/2000/svg";
const finite = Number.isFinite;
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v === true ? "" : String(v));
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(typeof k === "string" ? document.createTextNode(k) : k);
  return el;
}
const r1 = (v) => Math.round(v * 10) / 10;
let gradN = 0;
const box = (w, h, label, cls = "") => s("svg", { viewBox: `0 0 ${w} ${h}`, class: "mx-chart " + cls, role: "img", "aria-label": label, preserveAspectRatio: "xMidYMid meet" });
const path = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${r1(x)} ${r1(y)}`).join("");
// a smooth line through points (monotone cubic, Fritsch–Carlson: it never overshoots a point, nor dips between two)
function smooth(pts) {
  if (pts.length < 3) return path(pts);
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (!d[i]) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], t = a * a + b * b;
    if (t > 9) { const k = 3 / Math.sqrt(t); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  let out = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = (x1 - x0) / 3;
    out += `C${r1(x0 + dx)} ${r1(y0 + m[i] * dx)} ${r1(x1 - dx)} ${r1(y1 - m[i + 1] * dx)} ${r1(x1)} ${r1(y1)}`;
  }
  return out;
}
const niceStep = (span, n = 4) => { const raw = span / n, p = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; };
export function ticks(lo, hi, n = 4) { const st = niceStep(hi - lo, n), out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(Math.round(v * 1e6) / 1e6 + 0); return out; }

// A workout's profile: blocks [{ secs, from, to (shares of FTP), zone (1–7) }] side by side in zone colours, each as
// tall as it's hard, a ramp as a slope, with FTP's line and room over the hardest. No gaps between a session's
// blocks (a seam would read as a step of its own); a lighter line along the top gives the shape its edge.
export function profile(blocks, { w = 640, h = 180, label = "Session profile", max = null, animate = true, ftp = true } = {}) {
  const total = blocks.reduce((a, b) => a + b.secs, 0) || 1;
  const top = max || Math.max(1.3, ...blocks.map((b) => Math.max(b.from, b.to ?? b.from))) * 1.12;
  const svg = box(w, h, label, "mx-profile" + (animate ? " mx-grow" : ""));
  const Y = (v) => h - (Math.max(v, 0.06) / top) * h;
  const g = s("g", { class: "mx-profile-bars" }), edge = [];
  let x = 0;
  for (const b of blocks) {
    const bw = (b.secs / total) * w, a = Y(b.from), c = Y(b.to ?? b.from), x2 = x + bw;
    const el = s("path", { d: `M${r1(x)} ${h}L${r1(x)} ${r1(a)}L${r1(x2)} ${r1(c)}L${r1(x2)} ${h}Z`, class: `mx-z${b.zone || 1}`, "shape-rendering": "crispEdges" });
    if (animate) el.style.setProperty("--i", ((x / w) || 0).toFixed(3));
    g.append(el);
    edge.push([x, a], [x2, c]);
    x = x2;
  }
  svg.append(g);
  if (edge.length) svg.append(s("path", { d: path(edge), class: "mx-profile-edge" }));
  if (ftp) {
    const fy = r1(Y(1));
    svg.append(s("line", { x1: 0, x2: w, y1: fy, y2: fy, class: "mx-ftp-line" }));
    if (h >= 80) svg.append(s("text", { x: w - 6, y: fy - 5, class: "mx-ftp-label", "text-anchor": "end" }, "FTP"));
  }
  return svg;
}
// the scale several profiles share, so a hard day looks harder than an easy one beside it
export const profileTop = (lists) => Math.max(1.3, ...lists.flat().map((b) => Math.max(b.from, b.to ?? b.from))) * 1.12;

// Lines over time (or any x): series [{ pts: [[x, y]], cls, area: bool, dash: bool, smooth: bool }], bands
// [{ y0, y1, cls }], xTicks [[x, label]], a marker { x, label }, yFmt
export function lines({ series = [], bands = [], xTicks = [], yTicks = null, marker = null, w = 640, h = 220, pad = [16, 12, 26, 38], label = "Chart", yMin = null, yMax = null, yFmt = (v) => String(v), zero = false, logX = false, dots = [], hlines = [], xGrid = false, yN = 4 } = {}) {
  const [pt, pr, pb, pl] = pad, iw = w - pl - pr, ih = h - pt - pb;
  const all = series.flatMap((x) => x.pts).filter(([x, y]) => finite(x) && finite(y));
  if (!all.length) return box(w, h, label);
  const xs = all.map(([x]) => x), ys = all.map(([, y]) => y).concat(dots.map((d) => d.y));
  const fx = logX ? Math.log : (v) => v;
  const x0 = fx(Math.min(...xs)), x1 = fx(Math.max(...xs));
  let y0 = yMin ?? Math.min(...ys, ...bands.map((b) => b.y0).filter(finite)), y1 = yMax ?? Math.max(...ys);
  if (zero) y0 = Math.min(0, y0);
  if (y1 === y0) { y1 += 1; y0 -= 1; }
  const padY = (y1 - y0) * 0.08; if (yMin == null) y0 -= padY; if (yMax == null) y1 += padY;
  const X = (v) => pl + ((fx(v) - x0) / (x1 - x0 || 1)) * iw, Y = (v) => pt + ih - ((v - y0) / (y1 - y0)) * ih;
  const svg = box(w, h, label);
  for (const b of bands) svg.append(s("rect", { x: pl, width: iw, y: r1(Y(Math.min(y1, b.y1))), height: r1(Math.max(0, Y(Math.max(y0, b.y0)) - Y(Math.min(y1, b.y1)))), class: "mx-band " + (b.cls || "") }));
  for (const v of yTicks || ticks(y0, y1, yN)) {
    if (v < y0 || v > y1) continue;
    svg.append(s("line", { x1: pl, x2: w - pr, y1: r1(Y(v)), y2: r1(Y(v)), class: "mx-grid" + (v === 0 ? " mx-zero" : "") }),
      s("text", { x: pl - 8, y: r1(Y(v) + 4), class: "mx-tick", "text-anchor": "end" }, yFmt(v)));
  }
  for (const [x, l] of xTicks) {
    if (xGrid) svg.append(s("line", { x1: r1(X(x)), x2: r1(X(x)), y1: pt, y2: pt + ih, class: "mx-grid mx-vgrid" }));
    svg.append(s("text", { x: r1(X(x)), y: h - 6, class: "mx-tick", "text-anchor": "middle" }, l));
  }
  // reference lines across (a threshold: CP, FTP), each with its name above it, at the right (or the left, left: true)
  for (const l of hlines) {
    if (!finite(l.y) || l.y < y0 || l.y > y1) continue;
    svg.append(s("line", { x1: pl, x2: w - pr, y1: r1(Y(l.y)), y2: r1(Y(l.y)), class: "mx-ref " + (l.cls || "") }));
    if (l.label) svg.append(s("text", { x: l.left ? pl + 8 : w - pr, y: r1(Y(l.y) - 6), class: "mx-ref-label " + (l.cls || ""), "text-anchor": l.left ? "start" : "end" }, l.label));
  }
  for (const se of series) {
    const p = se.pts.filter(([x, y]) => finite(x) && finite(y)).map(([x, y]) => [X(x), Y(y)]);
    if (!p.length) continue;
    const d = se.smooth === false ? path(p) : smooth(p);
    if (se.area) {
      // (fading to nothing at the floor: a gradient the stops' classes colour)
      let fill = null;
      if (se.fade) {
        const id = "mxg" + ++gradN;
        svg.append(s("defs", {}, s("linearGradient", { id, x1: 0, x2: 0, y1: 0, y2: 1 },
          s("stop", { offset: 0, class: "mx-stop-top " + (se.cls || "") }), s("stop", { offset: 1, class: "mx-stop-end " + (se.cls || "") }))));
        fill = `url(#${id})`;
      }
      svg.append(s("path", { d: d + `L${r1(p.at(-1)[0])} ${r1(Y(Math.max(y0, 0)))}L${r1(p[0][0])} ${r1(Y(Math.max(y0, 0)))}Z`, fill, class: fill ? "mx-fade" : "mx-area " + (se.cls || "") }));
    }
    if (!se.areaOnly) svg.append(s("path", { d, class: "mx-line " + (se.cls || "") + (se.dash ? " mx-dash" : "") }));
  }
  for (const d of dots) svg.append(s("circle", { cx: r1(X(d.x)), cy: r1(Y(d.y)), r: d.r || 3.5, class: "mx-dot " + (d.cls || "") }, d.title ? s("title", {}, d.title) : null));
  if (marker && finite(marker.x)) {
    const mx = X(marker.x);
    svg.append(s("line", { x1: r1(mx), x2: r1(mx), y1: pt, y2: pt + ih, class: "mx-marker" }));
    if (marker.label) svg.append(s("text", { x: r1(Math.min(w - pr - 2, Math.max(pl + 2, mx))), y: pt + 10, class: "mx-marker-label", "text-anchor": mx > w - 80 ? "end" : mx < pl + 60 ? "start" : "middle" }, marker.label));
  }
  return svg;
}

// Columns: data [{ label, stack: [{ v, cls }], title }], with an optional line over them
export function bars({ data = [], w = 640, h = 180, pad = [10, 6, 24, 34], label = "Bars", yFmt = (v) => String(v), every = 1, line = null, highlightLast = false } = {}) {
  const [pt, pr, pb, pl] = pad, iw = w - pl - pr, ih = h - pt - pb;
  const tot = data.map((d) => d.stack.reduce((a, b) => a + (b.v || 0), 0));
  const top = Math.max(1e-9, ...tot, ...(line || []).filter(finite)) * 1.08;
  const svg = box(w, h, label, "mx-bars");
  for (const v of ticks(0, top, 3)) svg.append(s("line", { x1: pl, x2: w - pr, y1: r1(pt + ih - (v / top) * ih), y2: r1(pt + ih - (v / top) * ih), class: "mx-grid" }),
    s("text", { x: pl - 6, y: r1(pt + ih - (v / top) * ih + 4), class: "mx-tick", "text-anchor": "end" }, yFmt(v)));
  const bw = iw / Math.max(1, data.length), gap = Math.min(6, bw * 0.28);
  data.forEach((d, i) => {
    let y = pt + ih;
    const g = s("g", { class: "mx-col" + (highlightLast && i === data.length - 1 ? " mx-now" : "") }, d.title ? s("title", {}, d.title) : null);
    d.stack.forEach((p, j) => {
      const hh = ((p.v || 0) / top) * ih;
      if (hh <= 0) return;
      const last = j === d.stack.length - 1 || d.stack.slice(j + 1).every((q) => !q.v);
      g.append(s("rect", { x: r1(pl + i * bw + gap / 2), y: r1(y - hh), width: r1(bw - gap), height: r1(Math.max(0.5, hh - (last ? 0 : 1))), rx: last ? Math.min(3, (bw - gap) / 2) : 0, class: p.cls || "mx-bar" }));
      y -= hh;
    });
    svg.append(g);
    if (d.label && i % every === 0) svg.append(s("text", { x: r1(pl + i * bw + bw / 2), y: h - 6, class: "mx-tick", "text-anchor": "middle" }, d.label));
  });
  if (line) {
    const p = line.map((v, i) => (finite(v) ? [pl + i * bw + bw / 2, pt + ih - (v / top) * ih] : null)).filter(Boolean);
    if (p.length > 1) svg.append(s("path", { d: smooth(p), class: "mx-line mx-roll" }));
  }
  return svg;
}

// The rider's profile as a radar: scores [{ name, sub, score (0–100) }]
export function radar(scores, { size = 300, label = "Power profile" } = {}) {
  // (wider than tall: the names either side need room to run outwards)
  const w = size + 96, c = size / 2, cx = w / 2, R = size / 2 - 46, n = scores.length, svg = box(w, size, label, "mx-radar");
  const at = (i, v) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * R * v, c + Math.sin(a) * R * v]; };
  for (const v of [0.25, 0.5, 0.75, 1]) svg.append(s("path", { d: path(scores.map((_, i) => at(i, v))) + "Z", class: "mx-ring" + (v === 1 ? " mx-ring-out" : "") }));
  scores.forEach((x, i) => {
    const [ex, ey] = at(i, 1), [lx, ly] = at(i, 1.22);
    const anchor = Math.abs(lx - cx) < 4 ? "middle" : lx > cx ? "start" : "end";
    svg.append(s("line", { x1: cx, y1: c, x2: r1(ex), y2: r1(ey), class: "mx-spoke" }),
      s("text", { x: r1(lx), y: r1(ly), class: "mx-radar-name", "text-anchor": anchor }, x.name),
      s("text", { x: r1(lx), y: r1(ly + 15), class: "mx-radar-sub", "text-anchor": anchor }, x.score == null ? "—" : `${x.wkg} W/kg`));
  });
  const pts = scores.map((x, i) => at(i, Math.max(0.04, (x.score ?? 0) / 100)));
  svg.append(s("path", { d: path(pts) + "Z", class: "mx-radar-shape" }));
  pts.forEach(([x, y]) => svg.append(s("circle", { cx: r1(x), cy: r1(y), r: 4, class: "mx-radar-dot" })));
  return svg;
}

// The year's stress, a square a day (Monday at the top), as GitHub has contributions
export function heat(cells, { w = 720, label = "Daily training stress", months = true } = {}) {
  const cols = Math.ceil(cells.length / 7), gap = 3, cell = Math.max(4, (w - 28 - gap * cols) / cols), h = 7 * (cell + gap) + (months ? 18 : 0);
  const svg = box(w, h, label, "mx-heat");
  const max = Math.max(60, ...cells.map((c) => c.tss));
  let lastMonth = -1;
  cells.forEach((c, i) => {
    const col = Math.floor(i / 7), row = i % 7, lvl = c.tss <= 0 ? 0 : Math.min(4, 1 + Math.floor((c.tss / max) * 4));
    const x = 28 + col * (cell + gap), y = (months ? 18 : 0) + row * (cell + gap);
    svg.append(s("rect", { x: r1(x), y: r1(y), width: r1(cell), height: r1(cell), rx: 2, class: `mx-h${lvl}` }, s("title", {}, `${new Date(c.day).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}: ${Math.round(c.tss)} TSS`)));
    const m = new Date(c.day).getMonth();
    if (months && row === 0 && m !== lastMonth) { lastMonth = m; svg.append(s("text", { x: r1(x), y: 11, class: "mx-tick" }, new Date(c.day).toLocaleDateString("en-GB", { month: "short" }))); }
  });
  ["M", "", "W", "", "F", "", "S"].forEach((d, i) => d && svg.append(s("text", { x: 0, y: r1((months ? 18 : 0) + i * (cell + gap) + cell * 0.8), class: "mx-tick" }, d)));
  return svg;
}

// A ring: value 0–100, filled clockwise from the top
export function dial(value, { size = 180, stroke = 14, label = "Score", cls = "" } = {}) {
  const c = size / 2, r = c - stroke / 2 - 2, len = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value || 0));
  const svg = box(size, size, label, "mx-dial " + cls);
  svg.append(s("circle", { cx: c, cy: c, r: r1(r), class: "mx-dial-track", "stroke-width": stroke }),
    s("circle", { cx: c, cy: c, r: r1(r), class: "mx-dial-fill", "stroke-width": stroke, "stroke-dasharray": `${r1((len * v) / 100)} ${r1(len)}`, transform: `rotate(-90 ${c} ${c})`, "stroke-linecap": "round" }));
  return svg;
}

// A small line, no axes
export function spark(values, { w = 120, h = 32, cls = "", label = "Trend" } = {}) {
  const v = values.map((x, i) => [i, x]).filter(([, y]) => finite(y));
  const svg = box(w, h, label, "mx-spark " + cls);
  if (v.length < 2) return svg;
  const lo = Math.min(...v.map(([, y]) => y)), hi = Math.max(...v.map(([, y]) => y)), n = values.length - 1 || 1;
  const p = v.map(([i, y]) => [2 + (i / n) * (w - 4), h - 3 - ((y - lo) / (hi - lo || 1)) * (h - 6)]);
  svg.append(s("path", { d: smooth(p), class: "mx-line" }), s("circle", { cx: r1(p.at(-1)[0]), cy: r1(p.at(-1)[1]), r: 2.8, class: "mx-dot mx-now" }));
  return svg;
}

// Points of two metrics, with their line of best fit
export function scatter({ pts, fit, w = 640, h = 260, pad = [14, 12, 30, 44], label = "Scatter", xFmt = String, yFmt = String } = {}) {
  const [pt, pr, pb, pl] = pad, iw = w - pl - pr, ih = h - pt - pb, svg = box(w, h, label, "mx-scatter");
  if (!pts.length) return svg;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const px = (x1 - x0) * 0.06 || 1, py = (y1 - y0) * 0.08 || 1; x0 -= px; x1 += px; y0 -= py; y1 += py;
  const X = (v) => pl + ((v - x0) / (x1 - x0)) * iw, Y = (v) => pt + ih - ((v - y0) / (y1 - y0)) * ih;
  for (const v of ticks(y0, y1, 4)) svg.append(s("line", { x1: pl, x2: w - pr, y1: r1(Y(v)), y2: r1(Y(v)), class: "mx-grid" }), s("text", { x: pl - 8, y: r1(Y(v) + 4), class: "mx-tick", "text-anchor": "end" }, yFmt(v)));
  for (const v of ticks(x0, x1, 5)) svg.append(s("text", { x: r1(X(v)), y: h - 8, class: "mx-tick", "text-anchor": "middle" }, xFmt(v)));
  const newest = Math.max(...pts.map((p) => p.start || 0));
  for (const p of pts) svg.append(s("circle", { cx: r1(X(p.x)), cy: r1(Y(p.y)), r: 4, class: "mx-dot mx-scatter-dot" + (p.start === newest ? " mx-now" : "") }, s("title", {}, `${p.name || ""}: ${xFmt(p.x)}, ${yFmt(p.y)}`)));
  if (fit) svg.append(s("line", { x1: r1(X(x0)), x2: r1(X(x1)), y1: r1(Y(fit.a + fit.b * x0)), y2: r1(Y(fit.a + fit.b * x1)), class: "mx-fit" }));
  return svg;
}

// A ride through time: { t (s), ys: [{ v: array, cls, area }] }, with shaded spans [{ a, b, cls }]
export function trace({ n, layers = [], spans = [], w = 720, h = 160, pad = [8, 8, 20, 40], label = "Ride", yMin = 0, yMax = null, yFmt = String, xTicks = [] } = {}) {
  const [pt, pr, pb, pl] = pad, iw = w - pl - pr, ih = h - pt - pb, svg = box(w, h, label, "mx-trace");
  const top = yMax ?? Math.max(1, ...layers.flatMap((l) => Array.from(l.v).filter(finite)));
  const X = (i) => pl + (i / Math.max(1, n - 1)) * iw, Y = (v) => pt + ih - ((v - yMin) / (top - yMin)) * ih;
  for (const sp of spans) svg.append(s("rect", { x: r1(X(sp.a)), width: r1(Math.max(1, X(sp.b) - X(sp.a))), y: pt, height: ih, class: "mx-span " + (sp.cls || "") }));
  for (const v of ticks(yMin, top, 3)) svg.append(s("line", { x1: pl, x2: w - pr, y1: r1(Y(v)), y2: r1(Y(v)), class: "mx-grid" }), s("text", { x: pl - 6, y: r1(Y(v) + 4), class: "mx-tick", "text-anchor": "end" }, yFmt(v)));
  for (const [i, l] of xTicks) svg.append(s("text", { x: r1(X(i)), y: h - 5, class: "mx-tick", "text-anchor": "middle" }, l));
  const step = Math.max(1, Math.floor(n / (iw * 1.5)));
  for (const l of layers) {
    const p = [];
    for (let i = 0; i < n; i += step) { let m = 0, c = 0; for (let j = i; j < Math.min(n, i + step); j++) if (finite(l.v[j])) { m += l.v[j]; c++; } if (c) p.push([X(i), Y(Math.min(top, m / c))]); }
    if (p.length < 2) continue;
    const d = path(p);
    if (l.area) svg.append(s("path", { d: d + `L${r1(p.at(-1)[0])} ${r1(Y(yMin))}L${r1(p[0][0])} ${r1(Y(yMin))}Z`, class: "mx-area " + (l.cls || "") }));
    svg.append(s("path", { d, class: "mx-line " + (l.cls || "") }));
  }
  return svg;
}
