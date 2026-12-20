// Fitness Max: the Lab. Your power-duration curve and the model fitted to it (CP, W′, peak power, modelled FTP and how
// long you hold it), what kind of rider that makes you, your load and its warning lights with the weeks ahead, how your
// time splits by intensity, your aerobic engine, a goal with the date you'll reach it, and a place to explore any
// figure. Fetched when it's first opened (app.js render); the maths is max-model.js.

import { cw, analysis, top, panelWith, fig, figs, btn, seg, insightList, meter, num, signedNum, X } from "./max-shell.js";
import { lines, bars, radar, heat, scatter } from "./max-charts.js";
import { S, P, TODAY, h, addDays, dayShort, store, redraw, keep, toast, wide, openSheet, upload } from "./max-host.js";

const W = () => (wide() ? 760 : 380);
const monthShort = (t) => new Date(t).toLocaleDateString("en-GB", { month: "short" });
const SECTIONS = [["profile", "Profile"], ["curve", "Power curve"], ["load", "Load"], ["intensity", "Intensity"], ["engine", "Engine"], ["goal", "Goal"], ["explore", "Explore"]];

export function labView() {
  const A = analysis();
  const out = [top("Lab", A.acts.length ? `${A.acts.filter((a) => a.sport === "ride").length} rides analysed` : "Your training, measured")];
  if (!A.acts.some((a) => a.sport === "ride" && a.sum?.curve)) {
    out.push(h("section.mx-empty", {}, h("h2", { text: "Bring in rides with power" }),
      h("p", { text: "The Lab fits a power-duration model to your best efforts, profiles you as a rider and tracks your load. It needs rides recorded with a power meter or smart trainer." }),
      btn("Upload rides", () => upload(), { ic: "upload" })));
    return out;
  }
  out.push(h("nav.mx-lab-nav", { "aria-label": "Lab sections" }, SECTIONS.map(([id, l]) => h("a", { href: "#lab-" + id, onclick: (e) => { e.preventDefault(); e.currentTarget.closest(".mx-screen")?.querySelector("#lab-" + id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); } }, l))));
  out.push(curveHero(A));
  out.push(section("profile", "Rider profile", "Your best efforts against riders from untrained to world class, per kilogram"), profileGrid(A));
  out.push(section("curve", "Power curve", "The last 90 days against the 90 before"), curveGrid(A));
  out.push(section("load", "Training load", "Fitness, fatigue and form, and the weeks your plan has ahead"), loadGrid(A));
  out.push(section("intensity", "Intensity", "How your time splits, the last six weeks"), intensityGrid(A));
  out.push(section("engine", "Aerobic engine", "Watts per heartbeat on steady rides, and how well they hold"), engineGrid(A));
  out.push(section("goal", "Goal", "Set a target and see when you'll reach it at your current rate"), goalGrid(A));
  out.push(section("explore", "Explore", "Any figure, by week or month, and how two go together"), exploreGrid(A));
  return out;
}
const section = (id, title, sub) => h("div.mx-section-h.mx-section", { id: "lab-" + id }, h("div", {}, h("h2", { text: title }), h("p", { text: sub })));

// ---- the hero: your curve and the model through it ----
function curveHero(A) {
  const m = A.model, ds = X.DURATIONS.filter((t) => A.curve90[t]);
  const best = ds.map((t) => [t, A.curve90[t].w]);
  // (everything over the durations you have a best for: the model and the 90 days before don't run on past them)
  const t0 = ds[0] ?? 5, t1 = ds.at(-1) ?? 3600, inside = (t) => t >= t0 && t <= t1;
  const prevCurve = X.bestCurve(A.acts, addDays(TODAY, -180), addDays(TODAY, -90));
  const prev = X.DURATIONS.filter((t) => prevCurve[t] && inside(t)).map((t) => [t, prevCurve[t].w]);
  const model = m ? [...new Set([t0, ...X.MODEL_AT.filter(inside), t1])].sort((a, b) => a - b).map((t) => [t, m.power(t)]) : [];
  const lbl = (t) => (t < 60 ? `${t}s` : t < 3600 ? `${t / 60}m` : `${t / 3600}h`);
  const xTicks = [5, 15, 60, 300, 1200, 3600].filter(inside).map((t) => [t, lbl(t)]);
  const offer = m && P().ftp && Math.abs(m.mftp - P().ftp) >= 3 && m.sure;
  const cpSaid = !A.prev ? null : m.cp === A.prev.cp ? "Same as the 90 days before" : `${signedNum(m.cp - A.prev.cp)} W on the 90 days before`;
  const wkg = (w) => (A.weight ? `${(w / A.weight).toFixed(2)} W/kg` : null);
  const type = A.profile?.type;
  return h("section.mx-hero", { "aria-label": "Power-duration model" },
    h("div.mx-hero-top", {},
      h("div.mx-hero-t", {}, h("p.mx-kicker", { text: "Your power, the last 90 days" }), h("h2", { text: type || (m ? `${m.mftp} W` : "Your power") }),
        h("p.mx-hero-why", { text: A.profile?.line || (m ? "" : "A few more hard efforts from 2 to 20 minutes and the model can be fitted.") })),
      m && h("div.mx-hero-figs", {}, figs(4, fig("Modelled FTP", num(m.mftp), "W", wkg(m.mftp)), fig("Critical power", num(m.cp), "W", cpSaid, !A.prev || m.cp === A.prev.cp ? "" : m.cp > A.prev.cp ? "mx-up" : "mx-down"),
        fig("W′", num(m.wPrime / 1000, 1), "kJ", "Above-CP reserve"), fig("Held for", m.tte ? `${Math.round(m.tte / 60)}` : "—", "min", "Time at modelled FTP")),
        // (the model's FTP against the one you train by, and the way to take it: with the figures it's about)
        offer && h("div.mx-ftp-offer", {}, h("p", {}, `You train by ${num(P().ftp)} W; your rides say ${num(m.mftp)} W.`),
          btn(`Use ${num(m.mftp)} W as FTP`, () => setFtp(m.mftp), { small: true })))),
    h("div.mx-hero-chart", {}, lines({ series: [
      { pts: best, cls: "mx-lead", area: true, fade: true, areaOnly: true },
      ...(prev.length > 1 ? [{ pts: prev, cls: "mx-steel", dash: true }] : []),
      { pts: model, cls: "mx-model" },
      { pts: best, cls: "mx-lead mx-best" },
    ], dots: best.map(([t, w]) => ({ x: t, y: w, r: 3.5, cls: "mx-now", title: `${lbl(t)}: ${num(Math.round(w))} W` })),
    hlines: m ? [{ y: m.cp, label: `CP ${num(m.cp)} W`, cls: "mx-cp", left: true }] : [],
    logX: true, xTicks, xGrid: true, yN: 6, w: cw(12, { bleed: true }), h: wide() ? 320 : 260, pad: [18, 24, 28, 58], yFmt: (v) => `${num(v)} W`, yMin: 0, label: "Best power for each duration, with the model fitted through it" })),
    h("div.mx-hero-acts", {}, h("div.mx-legend.mx-legend-lines", {}, h("span", {}, h("i.mx-key-best"), "Your bests"), m && h("span", {}, h("i.mx-key-model"), "Model"), prev.length > 1 && h("span", {}, h("i.mx-key-prev"), "The 90 days before"))));
}
function setFtp(v) {
  P().ftp = v; P().set = [...new Set([...(P().set || []), "ftp"])];
  P().ftpLog = [...(P().ftpLog || []), [TODAY, v, 1]];
  keep("profile"); toast(`FTP set to ${v} W`); redraw();
}

// ---- profile ----
function profileGrid(A) {
  const p = A.profile;
  if (!p) return h("div.mx-grid", {}, h("section.mx-panel.mx-s12", {}, h("p.mx-note", { text: "Set your weight in You to see your profile in W/kg." })));
  return h("div.mx-grid", {},
    h("section.mx-panel.mx-s5", { "aria-label": "Profile shape" }, radar(p.scores, { size: Math.min(360, cw(5)) })),
    panelWith("mx-s7", p.type ? `A ${p.type.toLowerCase()}` : "Your profile", p.limiter ? `Strongest: ${p.strength.name.toLowerCase()}. Holding you back: ${p.limiter.name.toLowerCase()}.` : null, null,
      h("div.mx-profile-rows", {}, p.scores.map((x) => h("div.mx-prow" + (x === p.strength ? ".mx-strong" : x === p.limiter ? ".mx-weak" : ""), {},
        h("b", {}, x.name, h("small", { text: x.sub })),
        h("div.mx-track", { role: "img", "aria-label": `${x.name}: ${x.score ?? "no data"} of 100` }, h("i", { vars: { "--v": `${x.score ?? 0}%` } })),
        h("span", {}, x.wkg == null ? "—" : x.wkg.toFixed(2), h("small", { text: x.rank || "" }))))),
      p.advice && h("div.mx-insight.mx-info", { vars: { "margin-top": "16px" } }, h("b", { text: "What to train next" }), h("p", { text: p.advice }))));
}

// ---- power curve ----
function curveGrid(A) {
  const prev = X.bestCurve(A.acts, addDays(TODAY, -180), addDays(TODAY, -90)), all = X.bestCurve(A.acts);
  const keys = [[5, "5 s"], [60, "1 min"], [300, "5 min"], [1200, "20 min"], [3600, "60 min"]];
  const cells = keys.map(([t, l]) => {
    const now = A.curve90[t]?.w, then = prev[t]?.w, d = now && then ? ((now - then) / then) * 100 : null;
    return h("div", {}, h("small", { text: l }), h("b", { text: now ? `${Math.round(now)} W` : "—" }),
      h("em." + (d == null ? "mx-flat" : d >= 0 ? "mx-up" : "mx-down"), { text: d == null ? "No earlier best" : `${signedNum(d, 1)}%` }));
  });
  const recs = A.records;
  return h("div.mx-grid", {},
    panelWith("mx-s8", "Best efforts", "The last 90 days, and the change on the 90 before", null, h("div.mx-curve-table", {}, cells),
      h("p.mx-note", { text: `All-time: ${keys.map(([t, l]) => `${l} ${all[t] ? Math.round(all[t].w) + " W" : "—"}`).join(", ")}.` })),
    panelWith("mx-s4", "New records", recs.length ? "The last four weeks" : "None in the last four weeks", null,
      recs.length ? h("div.mx-list", {}, recs.slice(0, 5).map((r) => h("div.mx-row", {}, h("span.mx-row-t", {}, h("b", { text: `${X.lenSaid(r.t)} best` }), h("small", { text: `${dayShort(r.start)}, ${r.name || "a ride"}` })),
        h("span.mx-row-v", {}, `${r.w} W`, h("small", { text: r.before ? `+${r.w - r.before} W` : "First" }))))) : h("p.mx-note", { text: "Ride hard over a few lengths and your records show here." })));
}

// ---- load ----
function loadGrid(A) {
  const range = store.get("mx-load-range", 180), s = A.series.slice(-range), ahead = A.ahead, sig = A.signals;
  const step = Math.max(1, Math.round(s.length / 6)), xTicks = [];
  for (let i = 0; i < s.length; i += step) xTicks.push([s[i].day, range > 120 ? monthShort(s[i].day) : dayShort(s[i].day).slice(4)]);
  const chart = lines({ series: [
    { pts: s.map((p) => [p.day, p.ctl]), cls: "mx-fitl", area: true },
    { pts: [...s.slice(-1), ...ahead].map((p) => [p.day, p.ctl]), cls: "mx-fitl", dash: true },
    { pts: s.map((p) => [p.day, p.atl]), cls: "mx-fatl" },
    { pts: s.map((p) => [p.day, p.tsb]), cls: "mx-forml" },
    { pts: [...s.slice(-1), ...ahead].map((p) => [p.day, p.tsb]), cls: "mx-forml", dash: true },
  ], bands: [{ y0: -30, y1: -10, cls: "mx-good" }, { y0: -80, y1: -30, cls: "mx-bad" }], marker: { x: TODAY, label: "Today" }, xTicks, zero: true, w: cw(8), h: 300, label: "Fitness, fatigue and form over time, and ahead" });
  const peak = X.peakForm(ahead), last = s.at(-1);
  return h("div.mx-grid", {},
    panelWith("mx-s8", "Fitness, fatigue, form", peak ? `Form peaks at ${signedNum(peak.tsb)} on ${dayShort(peak.day)} on the plan as it stands` : null,
      seg("Range", [[90, "3 mo"], [180, "6 mo"], [365, "Year"]], range, (v) => { store.set("mx-load-range", v); redraw(); }),
      figs(4, fig("Fitness", num(last.ctl), "CTL"), fig("Fatigue", num(last.atl), "ATL"), fig("Form", signedNum(last.tsb), "TSB"), fig("In 4 weeks", num(ahead.at(-1)?.ctl), "CTL", `${signedNum((ahead.at(-1)?.ctl || 0) - last.ctl, 1)} on now`)),
      chart,
      h("div.mx-legend", {}, h("span", {}, h("i", { vars: { background: "var(--mx-fit)" } }), "Fitness"), h("span", {}, h("i", { vars: { background: "var(--mx-fat)" } }), "Fatigue"), h("span", {}, h("i", { vars: { background: "var(--mx-form)" } }), "Form"), h("span", {}, "Dotted: your plan ahead"))),
    panelWith("mx-s4", "Warning lights", "This week against what you're used to", null,
      sig ? [
        meter("Ramp rate", `${signedNum(sig.ramp, 1)}/wk`, null, (sig.ramp + 4) / 14, toneCls(sig.rampTone), "Fitness gained in a week. Up to 6 is sustainable; past 8 is hard to absorb."),
        meter("Acute : chronic", sig.acwr ? num(sig.acwr, 2) : "—", null, (sig.acwr || 0) / 2, toneCls(sig.acwrTone), "This week's load against six weeks'. 0.8 to 1.3 is the sweet spot."),
        meter("Monotony", num(sig.monotony, 1), null, sig.monotony / 3, toneCls(sig.monotonyTone), "How alike your days are. Under 1.5: hard days hard and easy days easy."),
        meter("Strain", num(sig.strain), null, sig.strain / 8000, toneCls(sig.strainTone), "The week's load times its monotony. Over 6,000 and illness gets likelier."),
      ] : h("p.mx-note", { text: "A week or more of training and these light up." })));
}
const toneCls = (t) => ({ good: "good", warn: "warn", bad: "bad", info: "info" }[t] || "info");

// ---- intensity ----
function intensityGrid(A) {
  const d = A.dist, wk = X.weeklyZones(A.acts, TODAY, 12);
  const ZN = ["Recovery", "Endurance", "Tempo", "Threshold", "VO₂ max", "Anaerobic", "Sprint"];
  return h("div.mx-grid", {},
    panelWith("mx-s5", d ? d.model : "Intensity", d ? d.said : "No zone data in the last six weeks.", null,
      d && [h("div.mx-split", { role: "img", "aria-label": `Easy ${Math.round(d.three[0] * 100)}%, middle ${Math.round(d.three[1] * 100)}%, hard ${Math.round(d.three[2] * 100)}%` },
        d.three.map((v, i) => h("i.mx-t" + (i + 1), { vars: { "--v": Math.max(0.01, v) } }))),
      figs(3, fig("Easy", num(d.three[0] * 100), "%", "Below 75% FTP"), fig("Middle", num(d.three[1] * 100), "%", "75–105%"), fig("Hard", num(d.three[2] * 100), "%", "Above 105%")),
      h("p.mx-note", { text: d.pi != null ? `Polarisation index ${d.pi.toFixed(2)}: above 2.00 counts as polarised.` : "" })]),
    panelWith("mx-s7", "Hours in each zone, week by week", "The last 12 weeks", null,
      bars({ data: wk.map((w, i) => ({ label: i % 2 === wk.length % 2 ? dayShort(w.week).slice(4) : "", stack: w.zones.map((v, z) => ({ v, cls: "mx-z" + (z + 1) })), title: `${dayShort(w.week)}: ${w.hours.toFixed(1)} h, ${Math.round(w.tss)} TSS` })), w: cw(7), h: 220, yFmt: (v) => `${v}h` }),
      h("div.mx-legend", {}, ZN.map((n, i) => h("span", {}, h("i.mx-z" + (i + 1)), n)))));
}

// ---- engine ----
function engineGrid(A) {
  const e = A.eff;
  if (!e?.pts?.length) return h("div.mx-grid", {}, h("section.mx-panel.mx-s12", {}, h("p.mx-note", { text: "Steady rides of 20 minutes or more with power and heart rate show your efficiency here." })));
  const pts = e.pts.map((p) => [p.day, p.ef]), fitLine = e.fit ? [[e.pts[0].day, e.fit.a + e.fit.b * ((e.pts[0].day - TODAY) / 86400000)], [TODAY, e.fit.a]] : [];
  const xs = []; const step = Math.max(1, Math.floor(e.pts.length / 5)); for (let i = 0; i < e.pts.length; i += step) xs.push([e.pts[i].day, dayShort(e.pts[i].day).slice(4)]);
  const drift = e.pts.filter((p) => p.drift != null);
  return h("div.mx-grid", {},
    panelWith("mx-s8", "Efficiency factor", e.change != null ? `${signedNum(e.change * 100, 1)}% in ${Math.round(e.per / 7)} weeks` : "Normalized Power over heart rate", null,
      lines({ series: [{ pts, cls: "mx-ghost", smooth: false }, ...(fitLine.length ? [{ pts: fitLine, cls: "mx-lead", smooth: false }] : [])], dots: e.pts.map((p) => ({ x: p.day, y: p.ef, cls: "mx-scatter-dot", r: 3.5 })), xTicks: xs, w: cw(8), h: 240, yFmt: (v) => v.toFixed(2), label: "Efficiency factor on steady rides, with its trend" })),
    panelWith("mx-s4", "Holding up", null, null,
      figs(2, fig("EF now", e.now ? num(e.now, 2) : "—", null, "Watts per beat"), fig("Decoupling", e.drift != null ? num(e.drift, 1) : "—", "%", e.drift == null ? "Long rides needed" : e.drift < 5 ? "Endurance is there" : "Drifts late", e.drift != null && e.drift < 5 ? "mx-up" : "mx-down")),
      h("p.mx-note", { text: "Efficiency rises as your aerobic engine grows. Decoupling is how far heart rate climbs against power over a long ride; under 5% means your endurance is there for that length." }),
      drift.length > 2 && h("p.mx-note", { text: `${drift.length} long rides measured.` })));
}

// ---- goal ----
function goalGrid(A) {
  const g = S.goal, hist = X.ftpHistory(A.acts, TODAY, 26, A.weight), now = A.model?.mftp ?? P().ftp;
  const target = g ? (g.kind === "wkg" ? g.value * (A.weight || 75) : g.value) : null;
  const eta = target ? X.goalEta(hist, target, TODAY) : null;
  const known = hist.filter((x) => x.mftp != null);
  const proj = eta?.rate > 0 && !eta.already ? [[TODAY, eta.now], [eta.date ? Math.min(eta.date, addDays(TODAY, 365)) : addDays(TODAY, 120), eta.date && eta.date <= addDays(TODAY, 365) ? target : eta.now + eta.rate * 17]] : [];
  const xTicks = known.filter((_, i) => i % 5 === 0).map((x) => [x.day, monthShort(x.day)]);
  const input = h("input", { type: "number", inputmode: "decimal", min: 1, max: 2000, step: "any", value: g?.value ?? Math.round(now * 1.05), "aria-label": "Target" });
  let kind = g?.kind || "ftp";
  const said = !target ? "No goal set" : eta?.already ? "Reached: set the next one" : eta?.date ? `On course for ${new Date(eta.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : "Not rising at the moment: the trend needs to turn up";
  return h("div.mx-grid", {},
    panelWith("mx-s8", target ? `${g.kind === "wkg" ? g.value.toFixed(2) + " W/kg" : Math.round(g.value) + " W"} FTP` : "Your modelled FTP", target ? said : "Over the last six months",
      null,
      known.length > 1 ? lines({ series: [{ pts: known.map((x) => [x.day, x.mftp]), cls: "mx-lead", area: true }, ...(proj.length ? [{ pts: proj, cls: "mx-lead", dash: true, smooth: false }] : [])],
        bands: target ? [{ y0: target - 1, y1: target + 1, cls: "mx-good" }] : [], xTicks, w: cw(8), h: 240, yFmt: (v) => `${Math.round(v)}`, yMax: target ? Math.max(target * 1.03, ...known.map((x) => x.mftp)) : null, label: "Modelled FTP week by week, with the projection to your goal" }) : h("p.mx-note", { text: "A few more weeks of riding with power and your trend shows here." })),
    panelWith("mx-s4", "Set a goal", eta ? `${signedNum(eta.rate, 1)} W a week lately` : "An FTP to reach, in watts or W/kg", null,
      h("div.mx-goal-form", {}, input,
        seg("Unit", [["ftp", "W"], ["wkg", "W/kg"]], kind, (v) => { kind = v; input.value = v === "wkg" ? ((Number(input.value) || now) / (A.weight || 75)).toFixed(2) : Math.round((Number(input.value) || 3) * (A.weight || 75)); for (const b of input.parentElement.querySelectorAll(".mx-seg button")) b.setAttribute("aria-pressed", String(b.textContent === (v === "ftp" ? "W" : "W/kg"))); })),
      h("div.mx-hero-acts", {}, btn("Save goal", () => {
        const v = Number(input.value);
        if (!(v > 0.5 && v < 2000)) return toast("Enter a number for your goal.", true);
        S.goal = { kind, value: v }; keep("prefs"); toast("Goal saved"); redraw();
      }, { small: true }), g && btn("Clear", () => { S.goal = null; keep("prefs"); redraw(); }, { small: true, kind: "quiet" })),
      eta && !eta.already && eta.weeks != null && h("p.mx-note", { text: `About ${Math.ceil(eta.weeks)} weeks at your current rate. Consistency moves this more than any single session.` })));
}

// ---- explore ----
function exploreGrid(A) {
  const key = store.get("mx-x-metric", "tss"), by = store.get("mx-x-by", "week"), xk = store.get("mx-x-sx", "hours"), yk = store.get("mx-x-sy", "tss");
  const ser = X.series(A.acts, key, { by, n: by === "week" ? 26 : 12, today: TODAY });
  const dp = ser.metric.dp || 0;
  const sc = X.scatter(A.acts, xk, yk, { from: addDays(TODAY, -365) });
  const daily = X.dailyStress(A.acts), cells = X.heatmap(daily, TODAY, wide() ? 53 : 26);
  const select = (v, set, label) => h("select.mx-select", { "aria-label": label, onchange: (e) => { set(e.target.value); redraw(); } }, X.METRICS.map((m) => h("option", { value: m.key, selected: m.key === v ? true : null, text: m.name })));
  const fitTxt = ser.fit && ser.pts.length > 3 ? `${ser.fit.b >= 0 ? "Rising" : "Falling"} ${num(Math.abs(ser.fit.b), Math.max(1, dp))} ${ser.metric.unit} a ${by}` : "";
  const total = cells.reduce((a, c) => a + c.tss, 0), active = cells.filter((c) => c.tss > 0).length;
  return [h("div.mx-grid", {},
    panelWith("mx-s12", wide() ? "The year, day by day" : "Six months, day by day", `${active} days trained, ${num(total)} TSS in all`, null, heat(cells, { w: cw(12) }))),
  h("div.mx-grid", {},
    panelWith("mx-s7", ser.metric.name, fitTxt, h("div.mx-controls", {}, select(key, (v) => store.set("mx-x-metric", v), "Figure"), seg("By", [["week", "Week"], ["month", "Month"]], by, (v) => { store.set("mx-x-by", v); redraw(); })),
      bars({ data: ser.pts.map((p, i) => ({ label: i % (by === "week" ? 4 : 2) === 0 ? (by === "week" ? dayShort(p.at).slice(4) : monthShort(p.at)) : "", stack: [{ v: p.v || 0, cls: "mx-bar" }], title: `${dayShort(p.at)}: ${p.v == null ? "—" : num(p.v, dp)} ${ser.metric.unit}` })), line: ser.roll, highlightLast: true, w: cw(7), h: 240, yFmt: (v) => num(v, v < 10 ? dp : 0) })),
    panelWith("mx-s5", `${sc.y.name} against ${sc.x.name.toLowerCase()}`, sc.r != null ? `r = ${sc.r.toFixed(2)}: ${Math.abs(sc.r) > 0.7 ? "strongly" : Math.abs(sc.r) > 0.4 ? "fairly" : "hardly"} related, the last year's rides` : "Too few rides to say",
      h("div.mx-controls", {}, select(xk, (v) => store.set("mx-x-sx", v), "Across"), select(yk, (v) => store.set("mx-x-sy", v), "Up")),
      scatter({ pts: sc.pts, fit: sc.fit, w: cw(5), h: 300, xFmt: (v) => num(v, sc.x.dp || 0), yFmt: (v) => num(v, sc.y.dp || 0), label: "Each ride as a point of two figures" }))),
  h("div.mx-grid", {}, panelWith("mx-s12", "Everything noticed", null, null, A.insights.length ? insightList(A.insights) : h("p.mx-note", { text: "Nothing stands out right now." })))];
}
