// Fitness Max: Today. One job: today. The day's session drawn big as its blocks (or the ride you've done, or the rest
// day), and whether you're ready for it: how you feel, last night and your form, and what that means for the session.
// The plan ahead is Train's, the trends are the Lab's, your rides are You's. Drawn by app.js render.

import { cw, analysis, top, fig, figs, btn, seg, sessionChart, zoneSpread, num, hm, X } from "./max-shell.js";
import { dial } from "./max-charts.js";
import { openDive } from "./max-you.js";
import { S, TODAY, h, rhDay, rhythmOn, plannedOn, wkById, measure, paceFor, actsOn, sumOf, dist, recordRide, nightsSeries, FEEL, setFeel, feelNow, redraw, icon, openWorkout, openDay, rhythmSaid, rhythmSetup, download, load, perSecond, zoneOf, P } from "./max-host.js";

// (the hero is the day's card: a route planned for today goes beneath it, route-plan.js; its day as the plan keys it)
const dayKey = (d) => { const t = new Date(d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const dateSaid = (d) => new Date(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

export function maxToday() {
  const A = analysis(), id = plannedOn(TODAY), w = id && id !== "event" ? wkById(id) : null, done = actsOn(TODAY), r = rhythmOn() ? rhDay(TODAY) : null;
  const last = A.series.at(-1) || { ctl: 0, atl: 0, tsb: 0 };
  const R = readiness(last);
  return [top("Today", rhythmOn() ? rhythmSaid() : dateSaid(TODAY)), hero(w, id, done, r, A),
    h("div.mx-grid", {}, readyPanel(R, w, done), feelPanel(() => readyPanel(readiness(last), w, done)))];
}

// ---- the session, big ----
function hero(w, id, done, r, A) {
  if (done.length) {
    const a = done[0], s = sumOf(a) || a.sum || {};
    const zonesEl = rideZones(a, s);
    return h("section.mx-hero", { "aria-label": "Today's ride", "data-k": "daycard", "data-session-day": dayKey(TODAY) },
      h("div.mx-hero-top", {},
        h("div.mx-hero-t", {}, h("p.mx-kicker", { text: `${dateSaid(TODAY)}, done` }), h("h2", { text: a.name || "Today's ride" }),
          h("p.mx-hero-why", { text: X.rideVerdict(s, null, A.ftp)?.kind + (w ? `, for ${w.name}` : "") })),
        figs(3, fig("Time", hm(s.moving)), fig("Stress", num(s.tss), "TSS"), s.np ? fig("Normalized", num(s.np), "W") : fig("Distance", dist(s.dist || 0)))),
      zonesEl,
      h("div.mx-hero-acts", {}, btn("Open the ride", () => openDive(a), { ic: "pulse" })));
  }
  if (!w) {
    return h("section.mx-hero.mx-rest", { "aria-label": "Today", "data-k": "daycard", "data-session-day": dayKey(TODAY) },
      h("div.mx-hero-top", {}, h("div.mx-hero-t", {}, h("p.mx-kicker", { text: dateSaid(TODAY) }), h("h2", { text: id === "event" ? "Event day" : "Rest day" }),
        h("p.mx-hero-why", { text: r?.why || (rhythmOn() ? "Recovery is where the training lands. Eat well, sleep long, keep the legs moving." : "No plan yet: set one up and Today tells you what to ride.") }))),
      !rhythmOn() && h("div.mx-hero-acts", {}, btn("Set up your plan", () => rhythmSetup({ first: true }), { ic: "plan" })));
  }
  const m = measure(w, paceFor(w.sport));
  return h("section.mx-hero", { "aria-label": "Today's session", "data-k": "daycard", "data-session-day": dayKey(TODAY) },
    h("div.mx-hero-top", {},
      h("div.mx-hero-t", {}, h("p.mx-kicker", { text: dateSaid(TODAY) }), h("h2", { text: w.name }), r?.why && h("p.mx-hero-why", { text: r.why })),
      figs(3, fig("Time", hm(m.secs)), fig("Stress", num(m.tss), "TSS"), fig("Intensity", num(m.iF, 2), "IF"))),
    h("div.mx-hero-chart", {}, sessionChart(w, { w: cw(12, { bleed: true }), h: 190 })),
    h("div.mx-hero-acts", {},
      btn("Start this session", () => recordRide(), { ic: "record" }),
      w.sport !== "strength" && btn("Download", () => download(w, TODAY), { kind: "quiet", ic: "download" }),
      btn("Steps", () => openWorkout(w), { kind: "quiet", ic: "list" }),
      btn("Change", () => openDay(TODAY), { kind: "quiet", ic: "swap" }),
      r?.fuel && h("span.mx-chip", { text: typeof r.fuel === "string" ? r.fuel : r.fuel.said || "Fuel the ride" })));
}

// The ride's time in each zone: as its summary has it, or, where your FTP has moved since (the summary's then none),
// from its file at today's FTP
function rideZones(a, s) {
  const slot = h("div.mx-hero-zones", { hidden: true }, h("h3", { text: "Time in each zone" }));
  const show = (z) => { const el = zoneSpread(z); if (el) { slot.append(el); slot.hidden = false; } };
  if (s.zones?.some((v) => v > 0)) show(s.zones);
  else load(a).then((x) => {
    const pwr = x ? perSecond(x)?.pwr : null, ftp = P().ftp;
    if (!pwr || !ftp) return;
    const z = [0, 0, 0, 0, 0, 0, 0];
    for (const v of pwr) if (Number.isFinite(v) && v > 0) z[zoneOf(v / ftp).n - 1]++;
    show(z);
  }).catch(() => {});
  return slot;
}

// ---- readiness: ready for what today asks? ----
function readiness(last) {
  const night = nightsSeries(7).at(-1);
  return X.readiness({ tsb: last.tsb, feel: S.feel[TODAY] || null, night: night?.hrv != null || night?.sleep != null ? night : null });
}
function readyPanel(R, w, done) {
  const cls = R.score >= 55 ? "mx-good" : R.score >= 35 ? "mx-warn" : "mx-bad";
  const hard = w && measure(w, paceFor(w.sport)).iF > 0.8;
  const call = done.length ? ["Done for today", "The work's in. Refuel within the hour and let it land."]
    : !w ? ["Rest", R.score < 35 ? "A good day not to ride: you need it." : "Take the day. An easy spin is fine if your legs ask for it."]
    : hard && R.score < 35 ? ["Ease it", `${w.name} would cost more than it gives today. Swap it for something easier.`]
    : hard && R.score < 55 ? ["Go, but listen", `Start ${w.name}; if the first interval feels wrong, finish it as endurance.`]
    : ["Go as planned", `You're ready for ${w.name}.`];
  return h("section.mx-panel.mx-s7.mx-call-panel", { "aria-label": "Ready for today" },
    h("div.mx-ready", {},
      h("div.mx-ready-dial", {}, dial(R.score, { size: 132, stroke: 12, label: `Readiness ${R.score} of 100`, cls }), h("div", {}, h("b", { text: String(R.score) }), h("small", { text: "ready" }))),
      h("div", {}, h("h2", { text: call[0] }), h("p", { text: call[1] }),
        h("ul", {}, R.parts.map((p) => h("li", {}, p.name, h("b", { text: p.said })))),
        w && !done.length && R.score < 55 && btn("Swap today's session", () => openDay(TODAY), { kind: "quiet", ic: "swap", small: true }))));
}
// How you are: three answers, each shown the moment it's tapped and the call beside (above, on a phone) drawn again in
// place once all three are in, so the screen stays where it is; drawn afresh only if they move the plan itself
function feelPanel(callNow) {
  const all = (f) => FEEL.every(([k]) => f[k] != null);
  const said = (f) => { const n = FEEL.filter(([k]) => f[k] != null).length;
    return n === FEEL.length ? "Today's call takes these in. Change one and it's weighed again." : n ? `${n} of ${FEEL.length} in: ${FEEL.length - n === 1 ? "one" : "two"} to go.` : "Three taps, and today's call takes how you are into account."; };
  const f0 = feelNow();
  const line = h("p", { text: said(f0) });
  const pick = (k, v, group) => {
    for (const b of group.querySelectorAll("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.v) === v));
    const r = setFeel(k, v, { draw: false }) || {};
    if (r.moved) return redraw();
    const f = feelNow();
    line.textContent = said(f);
    if (!r.done || !all(f)) return;
    const was = group.closest(".mx-grid")?.querySelector(".mx-call-panel");
    if (!was) return;
    const now = callNow();
    now.classList.add("mx-fresh");
    was.replaceWith(now);
  };
  return h("section.mx-panel.mx-s5.mx-feel-panel", { "aria-label": "How you are this morning" },
    h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "How are you?" }), line)),
    h("div.mx-feel", {}, FEEL.map(([k, label, ic, words]) => {
      const group = h("div.mx-seg", { role: "group", "aria-label": label }, words.map((wd, i) =>
        h("button", { type: "button", "data-v": String(i), "aria-pressed": String(f0[k] === i), onclick: () => pick(k, i, group) }, wd)));
      return h("div.mx-feel-row", {}, h("span.mx-feel-k", {}, icon(ic, 16, 2.2), label), group);
    })));
}
