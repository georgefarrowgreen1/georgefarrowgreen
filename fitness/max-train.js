// Fitness Max: Train. The fortnight ahead drawn as one profile, session after session; where you are in the block;
// each day's session with its shape, length and stress; the balance of hard and easy; and every workout to ride or send
// to a device. Drawn by app.js render; the plan itself is Rhythm's (rhythm.js) or an event plan's (workouts.js).

import { cw, analysis, top, panelWith, fig, figs, btn, sessionChart, blocksOf, num, hm } from "./max-shell.js";
import { profile as profileChart } from "./max-charts.js";
import { S, TODAY, h, icon, rh, rhDay, rhythmOn, plannedOn, wkById, measure, paceFor, actsOn, addDays, dayShort, dayName, WORKOUTS, sumOf } from "./app.js";
import { openWorkout, openDay, rhythmSaid, rhythmSetup, workoutsView } from "./plan.js";
import { openSheet } from "./app.js";

const THEMES = { aerobic: "Aerobic", threshold: "Threshold", topend: "Top end", vo2: "VO₂ max", base: "Base" };

export function maxTrain() {
  const out = [top("Train", rhythmOn() ? rhythmSaid() : "Your plan, the fortnight ahead",
    btn(rhythmOn() ? "Your week" : "Set up", () => rhythmSetup({ first: !rhythmOn() }), { kind: "quiet", ic: "sliders", small: true }))];
  const days = [];
  for (let i = 0; i < 14; i++) { const d = addDays(TODAY, i), id = plannedOn(d), w = id && id !== "event" ? wkById(id) : null; days.push({ day: d, id, w, r: rhythmOn() ? rhDay(d) : null, done: actsOn(d) }); }
  out.push(hero(days));
  const p = rh();
  out.push(h("div.mx-grid", {}, sessions(days), side(days, p)));
  out.push(library());
  return out;
}

// The fortnight as one profile: each session's blocks end to end, a gap for each rest day
function hero(days) {
  const blocks = [];
  let secs = 0, tss = 0, hard = 0;
  for (const d of days) {
    if (d.w) { const m = measure(d.w, paceFor(d.w.sport)); secs += m.secs; tss += m.tss; if (d.r?.hard || m.iF >= 0.85) hard++; blocks.push(...blocksOf(d.w)); }
    blocks.push({ secs: d.w ? 240 : 1200, from: 0, to: 0, zone: 1 });
  }
  const p = rh(), b = p?.block;
  const title = b ? `${THEMES[b.theme] || b.theme} block` : S.chosen ? "Your event plan" : "The fortnight";
  return h("section.mx-hero", { "aria-label": "The next two weeks" },
    h("div.mx-hero-top", {},
      h("div.mx-hero-t", {}, h("p.mx-kicker", { text: b ? `Week ${b.week + 1} of 4${b.absorb ? ", the lighter one" : ""}` : "The next 14 days" }), h("h2", { text: title }),
        h("p.mx-hero-why", { text: p?.event ? `${p.event.name || "Your event"} in ${p.event.days} days.` : b ? blockSaid(b.theme) : "Each day's session, end to end." })),
      figs(3, fig("Riding", hm(secs)), fig("Stress", num(tss), "TSS"), fig("Hard days", String(hard), null, "Never two in a row"))),
    h("div.mx-hero-chart", {}, profileChart(blocks, { w: cw(12, { bleed: true }), h: 170, label: "Every session of the next two weeks, end to end" })),
    b ? h("div.mx-hero-acts", {}, h("div.mx-block", { vars: { width: "100%" } }, [0, 1, 2, 3].map((i) => h("div" + (i === b.week ? ".mx-on" : ""), {}, h("b", { text: `Week ${i + 1}` }), h("small", { text: i === 3 ? "Lighter: absorb" : i === b.week ? "Now" : i < b.week ? "Done" : "Building" }))))) : h("div.mx-hero-acts", {}));
}
const blockSaid = (t) => ({ aerobic: "Long, steady time to grow the engine everything else sits on.", threshold: "Sustained efforts near FTP: the power you can hold for an hour.", topend: "Short, very hard work to raise your ceiling: VO₂ max and anaerobic power." }[t] || "Four weeks with a theme, the fourth lighter.");

function sessions(days) {
  return panelWith("mx-s8", "Sessions", "Tap one for its steps, targets and files", btn("All workouts", () => openSheet(workoutsView), { kind: "quiet", small: true }),
    h("div", {}, days.map((d) => {
      const m = d.w ? measure(d.w, paceFor(d.w.sport)) : null, did = d.done[0], ds = did ? sumOf(did) || did.sum : null;
      return h("button.mx-session" + (d.day === TODAY ? ".mx-today" : ""), { type: "button", onclick: () => openDay(d.day) },
        h("span.mx-when", {}, h("b", { text: String(new Date(d.day).getDate()) }), h("small", { text: d.day === TODAY ? "Today" : d.day === addDays(TODAY, 1) ? "Tomorrow" : dayName(d.day).slice(0, 3) })),
        h("span.mx-what", {}, h("b", { text: did ? did.name : d.w ? d.w.name : d.id === "event" ? "Event" : "Rest" }),
          h("small", { text: did ? "Done" : d.r?.why || (d.w ? d.w.kind || "" : "Recover") }),
          d.w && !did ? sessionChart(d.w, { w: 360, h: 26, animate: false }) : null),
        h("span.mx-num", {}, did ? `${Math.round(ds?.tss || 0)}` : m ? `${Math.round(m.tss)}` : "", h("small", { text: did || m ? (did ? "TSS done" : hm(m.secs)) : "" })));
    })));
}

function side(days, p) {
  const A = analysis(), wk = days.slice(0, 7);
  const kinds = { easy: 0, hard: 0, rest: 0 };
  for (const d of wk) { if (!d.w) kinds.rest++; else if (d.r?.hard || measure(d.w, paceFor(d.w.sport)).iF >= 0.85) kinds.hard++; else kinds.easy++; }
  const lim = A.profile?.limiter;
  return h("div.mx-s4", { vars: { display: "grid", gap: "18px", "align-content": "start" } },
    panelWith("", "This week's balance", "Mostly easy, with real hard work", null,
      h("div.mx-split", { role: "img", "aria-label": `${kinds.easy} easy, ${kinds.hard} hard, ${kinds.rest} rest` },
        kinds.easy ? h("i.mx-t1", { vars: { "--v": kinds.easy } }) : null, kinds.hard ? h("i.mx-t3", { vars: { "--v": kinds.hard } }) : null, kinds.rest ? h("i", { vars: { "--v": kinds.rest, background: "var(--mx-lane-3)" } }) : null),
      figs(3, fig("Easy", String(kinds.easy)), fig("Hard", String(kinds.hard)), fig("Rest", String(kinds.rest)))),
    lim && panelWith("", "Your limiter", `${lim.name}: ${lim.rank?.toLowerCase()}`, null, h("p.mx-note", { text: A.profile.advice })),
    p?.ftpSeen && panelWith("", "FTP has moved", `Your rides say ${p.ftpSeen.ftp} W`, null, h("p.mx-note", { text: "Rhythm will set its targets from it once you agree in You." })));
}

function library() {
  const rides = [...S.mine.filter((w) => w.sport === "ride"), ...WORKOUTS.filter((w) => w.sport === "ride")];
  return h("section.mx-panel", { vars: { "margin-top": "18px" } },
    h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "Workouts" }), h("p", { text: `${rides.length} rides to do any day, at your FTP` })),
      btn("Runs, swims and strength", () => openSheet(workoutsView), { kind: "quiet", small: true })),
    h("div.mx-library", {}, rides.map((w) => {
      const m = measure(w, paceFor(w.sport));
      return h("button.mx-wk", { type: "button", onclick: () => openWorkout(w) }, sessionChart(w, { w: 240, h: 34, animate: false }), h("b", { text: w.name }), h("small", { text: `${hm(m.secs)}, ${Math.round(m.tss)} TSS${w.kind ? ", " + w.kind : ""}` }));
    })));
}
