// Fitness Max: Today, the cockpit. The day's session drawn big as its blocks; how ready you are (form, last night, how you
// feel, with the check-in beside it); form now and for the fortnight ahead; the week, day by day; and what the Lab has
// noticed. Drawn by app.js render.

import { cw, analysis, top, panel, panelWith, fig, figs, btn, seg, insightList, sessionChart, zoneBlocks, weekOf, num, signedNum, hm, X } from "./max-shell.js";
import { lines, dial, profile as profileChart } from "./max-charts.js";
import { S, P, TODAY, h, icon, go, rh, rhDay, rhythmOn, plannedOn, wkById, measure, paceFor, actsOn, addDays, sumOf, dayShort, dayLetter, dist, recordRide, nightsSeries, openSheet } from "./app.js";
import { FEEL, setFeel } from "./today.js";
import { openWorkout, openDay, rhythmSaid, rhythmSetup } from "./plan.js";
import { openDive } from "./max-you.js";

const dateSaid = (d) => new Date(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

export function maxToday() {
  const A = analysis(), id = plannedOn(TODAY), w = id && id !== "event" ? wkById(id) : null, done = actsOn(TODAY), r = rhythmOn() ? rhDay(TODAY) : null;
  const sub = rhythmOn() ? rhythmSaid() : dateSaid(TODAY);
  const out = [top("Today", sub, btn("Record", () => recordRide(), { kind: "quiet", ic: "record", small: true }))];
  out.push(hero(w, id, done, r, A));
  const last = A.series.at(-1) || { ctl: 0, atl: 0, tsb: 0 };
  out.push(h("div.mx-grid", {}, readyPanel(last, A), formPanel(A)));
  out.push(h("div.mx-grid", {}, weekPanel(), insightsPanel(A)));
  return out;
}

// ---- the session, big ----
function hero(w, id, done, r, A) {
  if (done.length) {
    const a = done[0], s = sumOf(a) || a.sum || {};
    const blocks = zoneBlocks(s.zones);
    return h("section.mx-hero", { "aria-label": "Today's ride" },
      h("div.mx-hero-top", {},
        h("div.mx-hero-t", {}, h("p.mx-kicker", { text: `${dateSaid(TODAY)}, done` }), h("h2", { text: a.name || "Today's ride" }),
          h("p.mx-hero-why", { text: X.rideVerdict(s, null, A.ftp)?.kind + (w ? `, for ${w.name}` : "") })),
        figs(3, fig("Time", hm(s.moving)), fig("Stress", num(s.tss), "TSS"), s.np ? fig("Normalized", num(s.np), "W") : fig("Distance", dist(s.dist || 0)))),
      blocks.length ? h("div.mx-hero-chart", {}, profileChart(blocks, { w: cw(12, { bleed: true }), h: 150, label: "Time in each zone" })) : null,
      h("div.mx-hero-acts", {}, btn("Open the ride", () => openDive(a), { ic: "pulse" }), btn("Tomorrow", () => openDay(addDays(TODAY, 1)), { kind: "quiet" })));
  }
  if (!w) {
    const tomorrow = plannedOn(addDays(TODAY, 1)), tw = tomorrow && tomorrow !== "event" ? wkById(tomorrow) : null;
    return h("section.mx-hero.mx-rest", { "aria-label": "Today" },
      h("div.mx-hero-top", {}, h("div.mx-hero-t", {}, h("p.mx-kicker", { text: dateSaid(TODAY) }), h("h2", { text: id === "event" ? "Event day" : "Rest day" }),
        h("p.mx-hero-why", { text: r?.why || (rhythmOn() ? "Recover for what's next." : "No plan yet: set one up and Today fills itself.") }))),
      tw ? h("div.mx-hero-chart", {}, sessionChart(tw, { w: cw(12, { bleed: true }), h: 110, label: `Tomorrow: ${tw.name}` })) : null,
      h("div.mx-hero-acts", {},
        tw && btn(`Tomorrow: ${tw.name}`, () => openWorkout(tw), { kind: "quiet", ic: "chev" }),
        !rhythmOn() && btn("Set up your plan", () => rhythmSetup({ first: true }), { ic: "plan" }),
        btn("Ride anyway", () => recordRide(), { kind: "line", ic: "record" })));
  }
  const m = measure(w, paceFor(w.sport));
  return h("section.mx-hero", { "aria-label": "Today's session" },
    h("div.mx-hero-top", {},
      h("div.mx-hero-t", {}, h("p.mx-kicker", { text: dateSaid(TODAY) }), h("h2", { text: w.name }), r?.why && h("p.mx-hero-why", { text: r.why })),
      figs(3, fig("Time", hm(m.secs)), fig("Stress", num(m.tss), "TSS"), fig("Intensity", num(m.iF, 2), "IF"))),
    h("div.mx-hero-chart", {}, sessionChart(w, { w: cw(12, { bleed: true }), h: 190 })),
    h("div.mx-hero-acts", {},
      btn("Start this session", () => recordRide(), { ic: "record" }),
      btn("Steps and files", () => openWorkout(w), { kind: "quiet", ic: "download" }),
      btn("Change", () => openDay(TODAY), { kind: "quiet", ic: "swap" }),
      r?.fuel && h("span.mx-chip", { text: typeof r.fuel === "string" ? r.fuel : r.fuel.said || "Fuel the ride" })));
}

// ---- readiness ----
function readyPanel(last, A) {
  const nights = nightsSeries(7), night = nights.at(-1);
  const R = X.readiness({ tsb: last.tsb, feel: S.feel[TODAY] || null, night: night?.hrv != null || night?.sleep != null ? night : null });
  const cls = R.score >= 55 ? "mx-good" : R.score >= 35 ? "mx-warn" : "mx-bad";
  const f = S.feel[TODAY] || {};
  return h("section.mx-panel.mx-s5", { "aria-label": "Readiness" },
    h("div.mx-ready", {},
      h("div.mx-ready-dial", {}, dial(R.score, { size: 132, stroke: 12, label: `Readiness ${R.score} of 100`, cls }), h("div", {}, h("b", { text: String(R.score) }), h("small", { text: "of 100" }))),
      h("div", {}, h("h2", { text: R.word }), h("p", { text: R.line }),
        h("ul", {}, R.parts.map((p) => h("li", {}, p.name, h("b", { text: p.said })))))),
    h("div.mx-feel", { "aria-label": "How you are this morning" }, h("p.mx-note", { text: "How are you this morning?" }),
      FEEL.map(([k, label, , words]) => h("div.mx-feel-row", {}, h("span", { text: label }),
        seg(label, words.map((wd, i) => [i, wd]), f[k], (v) => setFeel(k, v))))));
}

// ---- form now and ahead ----
function formPanel(A) {
  const past = A.series.slice(-42), ahead = A.ahead.slice(0, 21), last = past.at(-1) || { ctl: 0, atl: 0, tsb: 0 };
  const peak = X.peakForm(ahead);
  const xTicks = [[past[0]?.day, dayShort(past[0]?.day).slice(4)], [TODAY, "Today"], [ahead.at(-1)?.day, dayShort(ahead.at(-1)?.day).slice(4)]].filter(([x]) => x);
  const ser = [
    { pts: past.map((p) => [p.day, p.ctl]), cls: "mx-fitl", area: true },
    { pts: [...past.slice(-1), ...ahead].map((p) => [p.day, p.ctl]), cls: "mx-fitl", dash: true },
    { pts: past.map((p) => [p.day, p.tsb]), cls: "mx-forml" },
    { pts: [...past.slice(-1), ...ahead].map((p) => [p.day, p.tsb]), cls: "mx-forml", dash: true },
    { pts: past.map((p) => [p.day, p.atl]), cls: "mx-fatl" },
  ];
  const sig = A.signals;
  return panelWith("mx-s7", "Fitness and form", peak && peak.tsb > last.tsb + 3 ? `Freshest ahead: ${dayShort(peak.day)}, form ${signedNum(peak.tsb)}` : "The last six weeks and the three ahead, from your plan",
    h("button.mx-btn.mx-quiet.mx-small", { type: "button", onclick: () => go("lab") }, "Lab"),
    figs(4, fig("Fitness", num(last.ctl), "CTL", sig ? `${signedNum(sig.ramp, 1)} this week` : null, sig ? (sig.ramp >= 0 ? "mx-up" : "mx-down") : ""),
      fig("Fatigue", num(last.atl), "ATL"), fig("Form", signedNum(last.tsb), "TSB", formWord(last.tsb)),
      fig("Load ratio", sig?.acwr ? num(sig.acwr, 2) : "—", null, sig?.acwr ? (sig.acwrTone === "good" ? "In the sweet spot" : sig.acwr < 0.8 ? "Detraining" : "Spiking") : null, sig?.acwrTone === "good" ? "mx-up" : sig?.acwrTone === "info" ? "" : "mx-down")),
    lines({ series: ser, w: cw(7), h: 210, xTicks, marker: { x: TODAY, label: "" }, bands: [{ y0: -30, y1: -10, cls: "mx-good" }], zero: true, label: "Fitness, fatigue and form, with the next three weeks dotted" }),
    h("div.mx-legend", {}, h("span", {}, h("i.mx-t1"), "Fitness"), h("span", {}, h("i", { vars: { background: "var(--mx-fat)" } }), "Fatigue"), h("span", {}, h("i", { vars: { background: "var(--mx-form)" } }), "Form"), h("span", {}, "Shaded: productive form")));
}
const formWord = (t) => (t > 15 ? "Fresh" : t > -10 ? "Neutral" : t > -30 ? "Productive" : "Overreaching");

// ---- the week ----
function weekPanel() {
  const days = weekOf(TODAY);
  let planned = 0, did = 0;
  const cells = days.map(({ day, w, done }) => {
    const m = w ? measure(w, paceFor(w.sport)) : null, s = done.reduce((a, x) => a + ((sumOf(x) || x.sum)?.tss || 0), 0);
    if (m) planned += m.tss; did += s;
    const state = done.length ? "mx-done" : !w ? "mx-rest" : "";
    return h("button.mx-day" + (day === TODAY ? ".mx-today" : "") + (state ? "." + state : ""), { type: "button", onclick: () => openDay(day), "aria-label": `${dayShort(day)}: ${done.length ? "done" : w ? w.name : "rest"}` },
      h("small", { text: dayLetter(day) }), h("b", { text: String(new Date(day).getDate()) }),
      h("span.mx-mini", {}, w ? sessionChart(w, { w: 100, h: 28, animate: false }) : done.length ? profileChart(zoneBlocks((sumOf(done[0]) || done[0].sum)?.zones), { w: 100, h: 28, animate: false }) : null),
      h("em", { text: done.length ? `${Math.round(s)} TSS` : w ? `${Math.round(m.tss)} TSS` : "Rest" }));
  });
  return panelWith("mx-s8", "This week", `${Math.round(did)} of ${Math.round(Math.max(planned, did))} TSS done`, h("button.mx-btn.mx-quiet.mx-small", { type: "button", onclick: () => go("training") }, "Plan"),
    h("div.mx-week", {}, cells));
}

// ---- what's been noticed ----
function insightsPanel(A) {
  const xs = A.insights.slice(0, 3);
  return panelWith("mx-s4", "Noticed", null, h("button.mx-btn.mx-quiet.mx-small", { type: "button", onclick: () => go("lab") }, "All"),
    xs.length ? insightList(xs) : h("p.mx-note", { text: "Ride with power and heart rate for a few weeks and insights appear here." }));
}
