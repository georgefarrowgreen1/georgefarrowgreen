// Fitness Max: Ride. Three ways out of the door (record outside or on the trainer, Astra's world, a route to plan), your
// last ride's climbing drawn as its stage profile, what you've ridden this week, month and year, and the route planner
// (routes-standalone.js) below. Built by app.js renderStandaloneRoutes, which mounts the planner into `host`.

import { cw, analysis, top, panelWith, fig, figs, num, hm, X } from "./max-shell.js";
import { lines } from "./max-charts.js";
import { S, TODAY, h, icon, load, sumOf, dist, dayShort, addDays, U } from "./app.js";

export function rideScreen({ record, host, openRide }) {
  const A = analysis(), now = new Date(TODAY);
  const week = X.totals(A.acts, addDays(TODAY, -((now.getDay() + 6) % 7)), Infinity), month = X.totals(A.acts, new Date(now.getFullYear(), now.getMonth(), 1).getTime(), Infinity), year = X.totals(A.acts, new Date(now.getFullYear(), 0, 1).getTime(), Infinity);
  const last = A.acts.find((a) => a.sport === "ride" && (a.sum?.dist || 0) > 2000);
  const stage = h("div.mx-hero-chart");
  const hero = h("section.mx-hero", { "aria-label": "Your last ride" },
    h("div.mx-hero-top", {},
      h("div.mx-hero-t", {}, h("p.mx-kicker", { text: last ? `Last ride, ${dayShort(last.start)}` : "Ride" }), h("h2", { text: last?.name || "Out of the door" }),
        h("p.mx-hero-why", { text: last ? X.rideVerdict(last.sum, null, A.ftp)?.kind || "" : "Record outside with your phone, on a smart trainer, or in Astra's world." })),
      last && figs(3, fig("Distance", dist(last.sum.dist || 0)), fig("Climbing", num(last.sum.ascent ?? last.sum.asc ?? 0), U.metric === false ? "ft" : "m"), fig("Time", hm(last.sum.moving)))),
    stage,
    h("div.mx-hero-acts", {}, last && h("button.mx-btn.mx-quiet", { type: "button", onclick: () => openRide(last) }, icon("pulse", 18, 2.2), "Open the ride")));
  if (last) drawStage(last, stage);
  const pads = h("div.mx-launch", { vars: { "margin-top": "18px" } },
    h("button.mx-pad.mx-primary", { type: "button", onclick: () => record() }, h("span.mx-pad-ico", {}, icon("record", 26, 2)), h("span", {}, h("b", { text: "Record a ride" }), h("small", { text: "Outdoors with your phone, or indoors on a smart trainer" }))),
    h("button.mx-pad", { type: "button", onclick: () => record("astra") }, h("span.mx-pad-ico", {}, icon("mountain", 24, 2)), h("span", {}, h("b", { text: "Astra" }), h("small", { text: "Ride a living world on your trainer, with friends" }))),
    h("button.mx-pad", { type: "button", onclick: () => host.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }) }, h("span.mx-pad-ico", {}, icon("pin", 24, 2)), h("span", {}, h("b", { text: "Plan a route" }), h("small", { text: "Pins on a map, or a loop found for you" }))));
  const totals = h("div.mx-grid", { vars: { "margin-top": "18px" } },
    panelWith("mx-s4", "This week", `${week.rides} ${week.rides === 1 ? "ride" : "rides"}`, null, figs(2, fig("Distance", num(week.km), "km"), fig("Climbing", num(week.climb), "m"), fig("Time", hm(week.hours * 3600)), fig("Stress", num(week.tss), "TSS"))),
    panelWith("mx-s4", new Date(TODAY).toLocaleDateString("en-GB", { month: "long" }), `${month.rides} ${month.rides === 1 ? "ride" : "rides"}`, null, figs(2, fig("Distance", num(month.km), "km"), fig("Climbing", num(month.climb), "m"), fig("Time", hm(month.hours * 3600)), fig("Work", num(month.kj), "kJ"))),
    panelWith("mx-s4", String(now.getFullYear()), `${year.rides} rides`, null, figs(2, fig("Distance", num(year.km), "km"), fig("Climbing", num(year.climb), "m"), fig("Time", `${num(year.hours)}`, "h"), fig("Everests", num(year.climb / 8849, 1)))));
  const planner = h("section.mx-section", { id: "ride-routes" }, h("div.mx-section-h", {}, h("div", {}, h("h2", { text: "Routes" }), h("p", { text: "Plan one to ride, send to your device, or take into Astra" }))), host);
  return [top("Ride", "Out of the door, on the trainer, or somewhere new"), hero, pads, totals, planner];
}

// The ride's climbing as a stage profile, once its file's read (a ride with no heights: its speed instead)
async function drawStage(a, el) {
  try {
    const x = await load(a);
    const s = x?.s, ele = s?.ele, d = s?.dist;
    if (!ele?.some((v) => v != null)) return;
    const pts = [], n = ele.length, step = Math.max(1, Math.floor(n / 400));
    for (let i = 0; i < n; i += step) if (ele[i] != null) pts.push([d?.[i] != null ? d[i] / 1000 : i / 60, ele[i]]);
    const km = pts.at(-1)?.[0] || 0, xt = [];
    for (let k = 0; k <= km; k += km > 80 ? 20 : km > 30 ? 10 : 5) xt.push([k, `${k} km`]);
    el.replaceChildren(lines({ series: [{ pts, cls: "mx-lead", area: true }], xTicks: xt, w: cw(12, { bleed: true }), h: 170, pad: [12, 24, 24, 52], yFmt: (v) => `${Math.round(v)} m`, label: "Height along the ride" }));
  } catch (_) { /* the profile is a nicety: the ride's figures are there without it */ }
}
