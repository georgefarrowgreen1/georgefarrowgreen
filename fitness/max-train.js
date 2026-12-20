// Fitness Max: Train. One job: the plan, from tomorrow on. The week ahead a tile a day, each session's shape on
// one scale; where you are in the block; each day's session with its shape, length and stress, to move or swap; the mix
// of hard and easy; and every workout to ride or send to a device. Today's session is Today's; what your riding says
// about you is the Lab's. Drawn by app.js render; the plan itself is Rhythm's (rhythm.js) or an event plan's.

import { top, panelWith, fig, figs, btn, sessionChart, blocksOf, num, hm } from "./max-shell.js";
import { profile as profileChart, profileTop } from "./max-charts.js";
import { S, TODAY, h, rh, rhDay, rhythmOn, plannedOn, wkById, measure, paceFor, addDays, dayName, WORKOUTS, openWorkout, openDay, rhythmSaid, rhythmSetup, openWorkouts } from "./max-host.js";

const THEMES = { aerobic: "Aerobic", threshold: "Threshold", topend: "Top end", vo2: "VO₂ max", base: "Base" };

export function maxTrain() {
  const out = [top("Train", rhythmOn() ? rhythmSaid() : "Your plan for the week ahead")];
  const days = [];
  for (let i = 1; i <= 7; i++) { const d = addDays(TODAY, i), id = plannedOn(d), w = id && id !== "event" ? wkById(id) : null; days.push({ day: d, id, w, r: rhythmOn() ? rhDay(d) : null }); }
  out.push(hero(days));
  out.push(h("div.mx-grid", {}, sessions(days), balance(days)));
  out.push(library());
  return out;
}

// The week ahead, a tile a day: each session's shape on one scale (a hard day stands taller than an easy one), its
// length under it, a rest day as rest
function hero(days) {
  let secs = 0, tss = 0, hard = 0;
  for (const d of days) {
    if (d.w) { const m = measure(d.w, paceFor(d.w.sport)); d.m = m; secs += m.secs; tss += m.tss; if (d.r?.hard || m.iF >= 0.85) hard++; }
  }
  const scale = profileTop(days.filter((d) => d.w).map((d) => blocksOf(d.w)));
  const strip = h("div.mx-weekstrip", { role: "list", "aria-label": "The week ahead, day by day" }, days.map((d) => {
    const when = h("small.mx-wday-d", { text: `${dayName(d.day).slice(0, 3)} ${new Date(d.day).getDate()}` });
    if (!d.w) return h("div.mx-wday.mx-wday-rest", { role: "listitem" }, when, h("span.mx-wday-shape", {}, h("span", { text: d.id === "event" ? "Event" : "Rest" })), h("b", { text: d.id === "event" ? "Event day" : "Rest" }), h("small", { text: "\u00a0" }));
    return h("button.mx-wday", { type: "button", role: "listitem", onclick: () => openDay(d.day), "aria-label": `${dayName(d.day)}: ${d.w.name}, ${hm(d.m.secs)}` },
      when, h("span.mx-wday-shape", {}, profileChart(blocksOf(d.w), { w: 200, h: 96, max: scale, animate: false, ftp: false, label: d.w.name })),
      h("b", { text: d.w.name }), h("small", { text: `${hm(d.m.secs)}, ${Math.round(d.m.tss)} TSS` }));
  }));
  const p = rh(), b = p?.block;
  const title = b ? `${THEMES[b.theme] || b.theme} block` : S.chosen ? "Your event plan" : "The week ahead";
  return h("section.mx-hero", { "aria-label": "The week ahead" },
    h("div.mx-hero-top", {},
      h("div.mx-hero-t", {}, h("p.mx-kicker", { text: b ? `Week ${b.week + 1} of 4${b.absorb ? ", the lighter one" : ""}` : "The week from tomorrow" }), h("h2", { text: title }),
        h("p.mx-hero-why", { text: p?.event ? `${p.event.name || "Your event"} in ${p.event.days} days.` : b ? blockSaid(b.theme) : "Each day's session, end to end." })),
      figs(3, fig("Riding", hm(secs)), fig("Stress", num(tss), "TSS"), fig("Hard days", String(hard), null, "Never two in a row"))),
    strip,
    b ? h("div.mx-hero-acts", {}, h("div.mx-block", { vars: { width: "100%" } }, [0, 1, 2, 3].map((i) => h("div" + (i === b.week ? ".mx-on" : ""), {}, h("b", { text: `Week ${i + 1}` }), h("small", { text: i === 3 ? "Lighter: absorb" : i === b.week ? "Now" : i < b.week ? "Done" : "Building" }))))) : h("div.mx-hero-acts", {}));
}
const blockSaid = (t) => ({ aerobic: "Long, steady time to grow the engine everything else sits on.", threshold: "Sustained efforts near FTP: the power you can hold for an hour.", topend: "Short, very hard work to raise your ceiling: VO₂ max and anaerobic power." }[t] || "Four weeks with a theme, the fourth lighter.");

function sessions(days) {
  return panelWith("mx-s8", "Day by day", "Tap a day to see its steps, move it or swap it", btn("All workouts", () => openWorkouts(), { kind: "quiet", small: true }),
    h("div", {}, days.map((d) => {
      const m = d.w ? measure(d.w, paceFor(d.w.sport)) : null;
      return h("button.mx-session" + (d.day === addDays(TODAY, 1) ? ".mx-today" : ""), { type: "button", onclick: () => openDay(d.day) },
        h("span.mx-when", {}, h("b", { text: String(new Date(d.day).getDate()) }), h("small", { text: d.day === addDays(TODAY, 1) ? "Tomorrow" : dayName(d.day).slice(0, 3) })),
        h("span.mx-what", {}, h("b", { text: d.w ? d.w.name : d.id === "event" ? "Event" : "Rest" }),
          h("small", { text: d.r?.why || (d.w ? d.w.kind || "" : "Recover") })),
        h("span.mx-num", {}, m ? `${Math.round(m.tss)}` : "", h("small", { text: m ? hm(m.secs) : "" })));
    })));
}

// The mix the plan asks for: mostly easy, with real hard work, never two hard days running
function balance(days) {
  const kinds = { easy: 0, hard: 0, rest: 0 };
  for (const d of days) { if (!d.w) kinds.rest++; else if (d.r?.hard || measure(d.w, paceFor(d.w.sport)).iF >= 0.85) kinds.hard++; else kinds.easy++; }
  const said = kinds.hard > kinds.easy ? "Hard-heavy: make the easy days truly easy" : kinds.hard ? "Mostly easy, with real hard work" : "All steady: building the base";
  return h("div.mx-s4", { vars: { display: "grid", gap: "18px", "align-content": "start" } },
    panelWith("", "The mix", said, null,
      h("div.mx-split", { role: "img", "aria-label": `${kinds.easy} easy, ${kinds.hard} hard, ${kinds.rest} rest` },
        kinds.easy ? h("i.mx-t1", { vars: { "--v": kinds.easy } }) : null, kinds.hard ? h("i.mx-t3", { vars: { "--v": kinds.hard } }) : null, kinds.rest ? h("i", { vars: { "--v": kinds.rest, background: "var(--mx-well-2)" } }) : null),
      figs(3, fig("Easy", String(kinds.easy)), fig("Hard", String(kinds.hard)), fig("Rest", String(kinds.rest)))),
    panelWith("", rhythmOn() ? "Your week" : "No plan yet", rhythmOn() ? "The days you ride, how long, and your event" : "Tell Rhythm your days and it plans every one", null,
      btn(rhythmOn() ? "Change your week" : "Set up your plan", () => rhythmSetup({ first: !rhythmOn() }), { kind: rhythmOn() ? "quiet" : "", ic: "sliders", small: true })));
}

function library() {
  const rides = [...S.mine.filter((w) => w.sport === "ride"), ...WORKOUTS.filter((w) => w.sport === "ride")];
  return h("section.mx-panel", { vars: { "margin-top": "18px" } },
    h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "Workouts" }), h("p", { text: `${rides.length} rides to do any day, at your FTP` })),
      btn("Runs, swims and strength", () => openWorkouts(), { kind: "quiet", small: true })),
    h("div.mx-library", {}, rides.map((w) => {
      const m = measure(w, paceFor(w.sport));
      return h("button.mx-wk", { type: "button", onclick: () => openWorkout(w) }, sessionChart(w, { w: 240, h: 34, animate: false }), h("b", { text: w.name }), h("small", { text: `${hm(m.secs)}, ${Math.round(m.tss)} TSS${w.kind ? ", " + w.kind : ""}` }));
    })));
}
