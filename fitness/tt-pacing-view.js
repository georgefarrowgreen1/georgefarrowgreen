import { raceCentre, scenarios, asSeconds, courseImage, timeText } from "./race-centre.js";
import { geometry } from "./routes-geometry.js";
import { raceSettings, raceLibrary } from "./tt-race-view.js";
import { forecastLocations } from "./route-sampling.js";
import { clock, h, icon, svg } from "./ui.js";

const LB_PER_KG = 2.20462262185;
const M_PER_MILE = 1609.344;
let plannerCount = 0;

function loadStyles(doc) {
  if (doc.querySelector("link[data-tt-pacing]")) return;
  const url = new URL("./tt-pacing.css", import.meta.url);
  url.search = new URL(import.meta.url).search;
  const sheet = doc.createElement("link");
  sheet.rel = "stylesheet";
  sheet.href = url.href;
  sheet.dataset.ttPacing = "";
  sheet.addEventListener("error", () => sheet.remove(), { once: true });
  doc.head.append(sheet);
}

function courseDistance(metres, metric, digits = 1) {
  const distance = metres / (metric ? 1000 : M_PER_MILE);
  return `${distance.toLocaleString("en-GB", { maximumFractionDigits: digits })} ${metric ? "km" : "mi"}`;
}

function numberField(name, title, unit, { min, max, value, step = "any" }) {
  const input = h("input", {
    type: "number", name, min, max, step, value, required: true,
    inputmode: step === 1 ? "numeric" : "decimal", "aria-label": `${title} (${unit})`
  });
  return {
    title, unit, input,
    row: h("label.tt-field", {}, h("span", { text: title }),
      h("span.tt-input", {}, input, h("span", { "aria-hidden": "true", text: unit })))
  };
}

function sectionHeading(name, glyph) {
  return h("h3.k", {}, icon(glyph, 16), name);
}

// Decorative terrain belongs only to the empty state. Loaded courses use the GPX geometry.
function finishFlag() {
  return svg(`<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="currentColor">
    <path d="M2 2h2v16H2zM4 2h13v10H4z" opacity=".2"/>
    <path d="M2 2h2v16H2zM4 2h3.25v3.33H4zm6.5 0h3.25v3.33H10.5zM7.25 5.33h3.25v3.34H7.25zm6.5 0H17v3.34h-3.25zM4 8.67h3.25V12H4zm6.5 0h3.25V12H10.5z"/>
  </svg>`);
}

function raceArt() {
  const contours = Array.from({length: 20}, (_,i) =>
    `<path d="M-10 ${65+i*6} C52 ${94+i*3} 83 ${-36+i*6} 137 ${12+i*6} S218 ${54+i*4} 256 ${-20+i*5}"/>`).join("");
  return svg(`<svg viewBox="0 0 236 150" aria-hidden="true" fill="none" stroke="currentColor">
    <g opacity=".24" stroke-width="1.2">${contours}</g>
    <path d="M8 129c29 0 71-11 82-24 15-17-38-6-25-22s90-8 103-27-54-4-26-31l9-8" stroke-width="5" stroke-linecap="round"/>
    <circle cx="151" cy="17" r="11" fill="currentColor" opacity=".25"/><circle cx="151" cy="17" r="5" fill="currentColor"/>
  </svg>`);
}

// The step edges use course distance so a long climb occupies its actual share of the ride.
function powerProfile(plan, metric, startKph, locate) {
  const targets = plan.segments.map(s => s.targetWatts);
  const low = Math.min(...targets);
  const high = Math.max(...targets);
  const width = 400, height = 54;
  const y = watts => high === low ? height / 2 : 5 + (high - watts) / (high - low) * (height - 10);
  let line = `M0 ${y(targets[0]).toFixed(1)}`;
  for (const split of plan.segments) {
    line += ` V${y(split.targetWatts).toFixed(1)} H${(split.endM / plan.distanceM * width).toFixed(2)}`;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  for (const [cls, d] of [["tt-area", `${line} V${height} H0 Z`], ["tt-line", line]]) {
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("class", cls);
    path.setAttribute("d", d);
    svg.append(path);
  }
  // The simulation samples at equal distances. The zeroth position is the start line.
  const trace = plan.trace;
  const slider = h("input.tt-scrub", { type:"range", min:0, max:trace.length, step:1, value:0,
    "aria-label":"Course position" });
  const elapsed = h("span");
  const at = h("strong");
  const target = h("b"), speed = h("b"), grade = h("b"), wind = h("small");
  const readout = (label, value) => h("div", {}, h("span", { text:label }), value);
  const field = h("div.tt-track", {}, svg, slider);
  function display() {
    const index = slider.valueAsNumber, step = trace[Math.max(0, index-1)];
    locate?.(index ? Math.min(1, step.endM / plan.distanceM) : 0);
    at.textContent = index ? courseDistance(step.endM, metric, 2) : "Start";
    elapsed.textContent = timeText(index ? step.elapsedS : 0) + " elapsed";
    target.textContent = Math.round(step.targetWatts) + " W";
    speed.textContent = ((index ? step.speedKph : startKph) * (metric ? 1 : 1 / 1.609344)).toFixed(1) + (metric ? " km/h" : " mph");
    grade.textContent = (step.gradePct >= .05 ? "+" : "") + Number(step.gradePct.toFixed(1)) + "%";
    wind.textContent = plan.wind ? splitWind(step, metric) : "";
    slider.setAttribute("aria-valuetext", [at.textContent, elapsed.textContent, target.textContent,
      speed.textContent, grade.textContent + " grade", wind.textContent].filter(Boolean).join(", "));
  }
  slider.oninput = display;
  display();
  const peak = trace.reduce((best, step, i) => step.gradePct > trace[best].gradePct ? i : best, 0);
  const seek = (name, index) => h("button", { type:"button", text:name, onclick:() => {
    slider.value = index;
    display();
    slider.focus({ preventScroll:true });
  } });
  return h("figure.tt-chart", {},
    h("figcaption", {}, h("span", { text: "Target power" }),
      h("strong", { text: high === low ? `${low} W` : `${low}–${high} W` })),
    field,
    h("div.tt-axis", {}, seek("Start", 0), trace[peak].gradePct >= 1 ? seek("Steepest", peak+1) : seek("Halfway", Math.round(trace.length/2)),
      seek("Finish · " + courseDistance(plan.distanceM, metric), trace.length)),
    h("div.tt-spot", {}, h("div.tt-location", {}, at, elapsed),
      h("div.tt-values", {}, readout("Target", target), readout("Speed", speed), readout("Grade", grade)), wind));
}

function goalComparison(goal, plan, metric) {
  if (!goal) return null;
  const gap = Math.round(plan.timeS) - goal;
  const speed = plan.distanceM / goal * (metric ? 3.6 : 3600 / M_PER_MILE);
  const label = !gap ? "On target" : timeText(gap) + (gap > 0 ? " over goal" : " under goal");
  return h("div.tt-goal", {}, h("strong", {text:label}),
    h("span", {text:`Goal ${timeText(goal)} · ${speed.toFixed(1)} ${metric ? "km/h" : "mph"} required`}));
}

function splitWind(split, metric) {
  if (split.headKph == null) return "";
  const factor = metric ? 1 : 1 / 1.609344, unit = metric ? "km/h" : "mph";
  const head = Math.round(Math.abs(split.headKph) * factor), cross = Math.round(split.crossKph * factor);
  return [head && `${split.headKph > 0 ? "Headwind" : "Tailwind"} ${head} ${unit}`,
    cross && `Crosswind ${cross} ${unit}`].filter(Boolean).join(" · ") || "Calm";
}

function splitTable(splits, metric, current, detail = false) {
  const unit = metric ? "km" : "mi";
  const column = name => h("th", { scope: "col", text: name });
  const mark = metres => (metres / (metric ? 1000 : M_PER_MILE)).toLocaleString("en-GB", { maximumFractionDigits: 2 });
  const body = h("tbody");
  const table = h("table.tt-table", {}, h("caption", { text: detail ? "Detailed splits" : "Race splits" }),
    h("thead", {}, h("tr", {}, column(`Course (${unit})`), column("Target"), column("Elapsed"))), body);
  const more = h("button.pill.tt-more", { type: "button" });
  const download = h("button.pill", { type: "button" }, icon("download", 16), "Download splits");
  download.addEventListener("click", () => {
    if (!current() || !download.isConnected) return;
    const divisor = metric ? 1000 : M_PER_MILE;
    const rows = [[`start_${unit}`, `end_${unit}`, "target_watts", "elapsed_seconds"]];
    const wind = splits[0]?.headKph != null;
    if (wind) rows[0].push("headwind_kmh", "crosswind_kmh");
    if (detail) rows[0].push("grade_percent","speed_kmh","seconds_gained_over_even");
    for (const split of splits) rows.push([
      (split.startM / divisor).toFixed(3), (split.endM / divisor).toFixed(3),
      split.targetWatts, Math.round(split.elapsedS), ...(wind ? [split.headKph.toFixed(1), split.crossKph.toFixed(1)] : []), ...(detail ? [split.gradePct.toFixed(2),split.speedKph.toFixed(2),split.gainS.toFixed(1)] : [])
    ]);
    const csv = rows.map(row => row.join(",")).join("\r\n") + "\r\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = h("a", { href: url, download: "time-trial-splits.csv", hidden: true });
    download.ownerDocument.body.append(link);
    try { link.click(); } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });
  let shown = 0;
  function appendSplits(count) {
    for (const split of splits.slice(shown, shown + count)) {
      const grade = split.gradePct.toFixed(1);
      body.append(h("tr", {},
        h("th", { scope: "row" }, h("span", { text: `${mark(split.startM)}–${mark(split.endM)}` }),
          h("small", { text: `${Number(grade) > 0 ? "+" : ""}${Number(grade) || 0}% grade` }),
          split.headKph != null && h("small", { text: splitWind(split, metric) }),
          split.kind && h("small", {text:split.kind==="turnaround"?"To the turnaround":"To the corner"}),
          detail && h("small",{text:`${(split.speedKph*(metric?1:1/1.609344)).toFixed(1)} ${metric?"km/h":"mph"} · ${split.gainS.toFixed(1)} s gained vs even`})),
        h("td.tt-watts", {}, `${split.targetWatts} W`, split.min!=null && h("small",{text:`${Math.max(0,split.min-5)}–${split.max+5} W`})), h("td", { text: clock(split.elapsedS) })));
    }
    shown = Math.min(shown + count, splits.length);
    more.hidden = shown === splits.length;
    more.textContent = detail ? `More detail (${splits.length-shown} remaining)` : `Show remaining splits (${splits.length - shown})`;
  }
  more.addEventListener("click", () => {
    const previous = body.lastElementChild;
    appendSplits(detail ? Math.min(32,splits.length-shown) : splits.length-shown);
    const next = previous.nextElementSibling.querySelector("th");
    next.tabIndex = -1;
    next.focus();
  });
  appendSplits(8);
  return h("section.card.glass.tt-splits", {}, table, h("div.tt-split-actions", {}, more, download));
}

function raceViews(plan, metric, current) {
  const panel = h("div.tt-results"),
    content = h("div");
  const mode = h(
    "select.field",
    { "aria-label": "Pacing view" },
    h("option", { value: "race", text: "Race cues" }),
    h("option", { value: "detail", text: "Detailed splits" }),
  );
  const size = h(
    "select.field",
    { "aria-label": "Detail interval" },
    ...[0, 100, 250, 500].map((n) =>
      h("option", { value: String(n), text: n ? `${n} m` : `Model steps · ${Math.round(plan.step)} m` }),
    ),
  );
  size.value = "250";
  const interval = h("label.tt-field", { hidden: true }, h("span", { text: "Detail interval" }), size);
  function draw() {
    const detailed = mode.value === "detail";
    interval.hidden = !detailed;
    let splits = plan.cues;
    if (detailed) {
      splits = [];
      let startM = 0,
        begin = 0,
        work = 0,
        grade = 0,
        head = 0,
        cross = 0,
        prevM = 0,
        prevS = 0;
      const width = Number(size.value);
      for (const [i, d] of plan.trace.entries()) {
        const metres = d.endM - prevM,
          dt = d.elapsedS - prevS;
        work += d.targetWatts * dt;
        grade += d.gradePct * metres;
        head += d.headKph * metres;
        cross += d.crossKph * metres;
        if (!width || d.endM - startM >= width - 0.01 || i === plan.trace.length - 1) {
          const length = d.endM - startM,
            timeS = d.elapsedS - begin;
          splits.push({
            startM,
            endM: d.endM,
            elapsedS: d.elapsedS,
            targetWatts: Math.round(work / timeS),
            gradePct: grade / length,
            speedKph: (length * 3.6) / timeS,
            gainS: d.gainS,
            ...(plan.wind ? { headKph: head / length, crossKph: cross / length } : {}),
          });
          startM = d.endM;
          begin = d.elapsedS;
          work = grade = head = cross = 0;
        }
        prevM = d.endM;
        prevS = d.elapsedS;
      }
    }
    content.replaceChildren(splitTable(splits, metric, current, detailed));
  }
  mode.onchange = size.onchange = draw;
  panel.append(
    h("div.tt-fields", {}, h("label.tt-field", {}, h("span", { text: "Pacing view" }), mode), interval),
    content,
  );
  draw();
  return panel;
}

function renderPlan(plan, route, metric, options, current, goalS, previous, edit) {
  const avgSpeed = plan.distanceM / plan.timeS * (metric ? 3.6 : 3600 / M_PER_MILE);
  const gain = Math.max(0, Math.round(plan.evenTimeS) - Math.round(plan.timeS));
  const stat = (title, value) => h("div", {}, h("dt", { text: title }), h("dd", { text: value }));
  const heading = h("h3.k", { tabindex: "-1" }, icon("today", 16), "Estimated finish");
  const gainCopy = gain > 0 ? `Estimated gain of ${gain < 60 ? `${gain} s` : clock(gain)} over steady pacing at ${plan.evenWatts} W (${clock(plan.evenTimeS)}).`
    : `Steady pacing at ${plan.evenWatts} W gives the same estimated time.`;
  const elevation = {
    flat: "Too few elevation points. This estimate assumes a flat course.",
    partial: "Some elevations are missing. The model interpolates between known heights and assumes level ground beyond them."
  }[plan.elevationMode];
  const change = previous ? Math.round(plan.timeS) - Math.round(previous.seconds) : 0;
  const comparison = previous && (change === 0 ? "Same finish" :
    timeText(change) + (change < 0 ? " faster" : " slower"));
  let locate;
  const map = courseImage(route.coords, update => { locate = update; });
  const summary = h("section.card.glass.tt-finish", {},
    h("div.tt-finish-heading", {}, heading, h("button.pill", {type:"button", text:"Edit setup", onclick:edit})),
    h("div.tt-finish-course", {},
      h("div", {}, h("strong.tt-time", { text: clock(plan.timeS) }),
        h("p.tt-sub", { text: `${route.name} · ${courseDistance(plan.distanceM, metric, 2)}` })), map),
    h("dl.tt-stats", {}, stat("Average power", `${Math.round(plan.averageWatts)} W`),
      stat("Average speed", `${avgSpeed.toFixed(1)} ${metric ? "km/h" : "mph"}`)),
    previous && h("p.tt-delta", {}, h("strong", {text:comparison}),
      (change ? " than the " : " as the ") + previous.label + " estimate of " + timeText(previous.seconds) + "."),
    goalComparison(goalS, plan, metric),
    plan.wind && h("div.tt-wind-summary", {},
      h("p", {}, h("strong", { text: "Forecast wind" }), " · ", new Date(plan.wind.start).toLocaleString(undefined,
        { weekday: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" })),
      h("p", { text: `Still-air finish ${clock(plan.wind.stillTimeS)} · Wind scenario ${clock(plan.wind.lowS)}–${clock(plan.wind.highS)}` }),
      h("small", { text: "Scenario uses 20% lighter and stronger wind at the same power targets." })),
    powerProfile(plan, metric, options.startKph || 0, locate), h("p.tt-comparison", { text: gainCopy }),
    elevation && h("p.tt-note", {}, icon("info", 16), elevation),
    h("details.tt-assumptions", {}, h("summary", { text: "How the estimate works" }),
      h("p",{text:`Power uses ${options.capacity ? "critical power "+options.capacity.cp+" W and a "+(options.capacity.joules/1000).toFixed(1)+" kJ reserve" : "your FTP and a duration-based reserve estimate"}. Speed carries through each distance step, with a ${options.startKph?"rolling":"standing"} start and ${plan.turns.length} modelled turns.`}),
      h("p",{text:`Drag area ${options.cda.toFixed(3)} m² · Crr ${options.crr.toFixed(4)} · drivetrain efficiency 97.5%. ${plan.wind ? "Wind uses "+plan.wind.locations+" course locations. "+(plan.wind.densitySections ? "Density uses available forecast surface pressure and temperature; missing samples use standard density." : "Air density uses the standard 1.225 kg/m³.") : "Still air at standard density."} Turn speeds assume dry roads. Surface, shelter and braking technique can change the result.` })));
  return { heading, panels: [summary, raceViews(plan, metric, current)] };
}

export function mountTimeTrialPlanner(host, { route = null, owner, onRaceQuestion, onPlanCourse, recordings=()=>[], loadRecording, capacity = null, metric = true, ftp = null, massKg = null, importRoute, onReady, isCurrent = () => true }) {
  loadStyles(host.ownerDocument);
  let disposed = false, readTicket = 0, selected = route;
  const current = () => !disposed && isCurrent();
  const weightUnit = metric ? "kg" : "lb";
  function massField(name, title, minKg, maxKg, kg) {
    const factor = metric ? 1 : LB_PER_KG;
    const min = Math.ceil(minKg * factor * 10) / 10, max = Math.floor(maxKg * factor * 10) / 10;
    const value = Number.isFinite(kg) && kg >= minKg && kg <= maxKg
      ? Math.min(max, Math.max(min, Math.round(kg * factor * 10) / 10)) : "";
    return numberField(name, title, weightUnit, { min, max, value });
  }
  const power = numberField("ftpWatts", "Threshold power", "W", {
    min: 40, max: 650, step: 1, value: Number.isFinite(ftp) && ftp >= 40 && ftp <= 650 ? Math.round(ftp) : ""
  });
  const rider = massField("riderKg", "Rider weight", 25, 250, massKg);
  const bike = massField("bikeKg", "Bike and kit", 3, 60, 9);
  const position = h("select.field", { name: "position", "aria-label": "Riding position" },
    h("option", { value: "0.27", text: "Aero bars" }), h("option", { value: "0.32", text: "Road drops" }),
    h("option", { value: "0.40", text: "Upright" }));
  const dragArea = numberField("cda", "Drag area (CdA)", "m²", {
    min: "0.120", max: "0.900", step: 0.001, value: ""
  });
  const resistance=numberField("crr","Rolling resistance","Crr",{min:0.001,max:0.05,step:0.0001,value:0.004});
  const density=numberField("airDensity","Still-air density","kg/m³",{min:0.7,max:1.5,step:0.001,value:1.225});
  const fields = [power, rider, bike, dragArea,resistance,density];
  const decrease = h("button", { type: "button", "aria-label": "Decrease CdA" }, icon("minus", 18));
  const increase = h("button", { type: "button", "aria-label": "Increase CdA" }, icon("plus", 18));
  const reset = h("button.link", { type: "button", text: "Reset to benchmark" });
  const benchmark = h("p.tt-sub");
  function setDragArea(value) {
    dragArea.input.value = value.toFixed(3);
    dragArea.input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function adjustDragArea(delta) {
    const { valueAsNumber, min, max } = dragArea.input;
    const base = Number.isFinite(valueAsNumber) ? valueAsNumber : Number(position.value);
    setDragArea(Math.max(Number(min), Math.min(Number(max), base + delta)));
  }
  function syncDragControls() {
    const { valueAsNumber, min, max } = dragArea.input;
    decrease.disabled = valueAsNumber <= Number(min);
    increase.disabled = valueAsNumber >= Number(max);
    reset.disabled = valueAsNumber === Number(position.value);
  }
  function useBenchmark() {
    const preset = Number(position.value);
    benchmark.textContent = `${position.selectedOptions[0].text} benchmark · ${preset.toFixed(3)} m². Lower CdA means less aerodynamic drag.`;
    setDragArea(preset);
  }
  dragArea.input.addEventListener("input", syncDragControls);
  position.addEventListener("change", useBenchmark);
  decrease.addEventListener("click", () => adjustDragArea(-0.005));
  increase.addEventListener("click", () => adjustDragArea(0.005));
  reset.addEventListener("click", useBenchmark);
  useBenchmark();
  const windMode = h("select.field", { name: "windMode", "aria-label": "Wind conditions" },
    h("option", { value: "still", text: "Still air" }), h("option", { value: "forecast", text: "Forecast wind" }));
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const defaultStart = new Date(Math.ceil((Date.now() + 30 * 60000) / (15 * 60000)) * 15 * 60000);
  const localValue = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const departure = h("input", { type: "datetime-local", name: "departure", value: localValue(defaultStart) });
  const departureField = h("label.tt-field", { hidden: true }, h("span", { text: "Race start" }),
    h("span.tt-input", {}, departure));
  const windHint = h("p.tt-sub", { hidden: true, text: `Start time in ${zone}. Uses hourly Open-Meteo wind at 3–9 points along the course, including substantial changes of direction. Only rounded locations are shared.` });
  const windSetup = h("fieldset.tt-wind-setup", {}, h("legend", {text:"Race conditions"}));
  const settings = raceSettings({owner,current,metric,capacity,position,cda:dragArea.input,crr:resistance.input});
  power.input.addEventListener("input", settings.useFtp);
  const library = raceLibrary({owner,current,metric});
  const surface=h("select.field",{"aria-label":"Road surface"},
    ...[["","Custom"],["0.003","Smooth asphalt"],["0.004","Typical road"],["0.006","Rough asphalt"],["0.009","Hard gravel"]].map(([value,text])=>h("option",{value,text})));
  const exposure=h("select.field",{"aria-label":"Wind exposure"},h("option",{value:"1",text:"Open course · 100%"}),
    h("option",{value:"0.8",text:"Partly sheltered · 80%"}),h("option",{value:"0.55",text:"Sheltered · 55%"}));
  surface.onchange=()=>{if(surface.value){resistance.input.value=surface.value;resetResult();}};
  resistance.input.addEventListener("input",()=>surface.value="");
  const profile=()=>{const factor=metric?1:LB_PER_KG;return {riderKg:rider.input.valueAsNumber/factor,bikeKg:bike.input.valueAsNumber/factor,crr:resistance.input.valueAsNumber};};
  const centre=raceCentre({owner,current,metric,onRaceQuestion,recordings,loadRecording,profile,library,reuse:useCourse,
    onEstimate:setDragArea,onSync:async()=>{await settings.reloadBikes();await library.refresh();}});
  const schedule=h("input",{type:"datetime-local","aria-label":"Optional race date"});
  const goal=h("input.field",{type:"text",maxlength:10,placeholder:"mm:ss or h:mm:ss","aria-label":"Optional finish goal"});
  const optional=h("label.tt-field",{},h("span",{text:"Race start · optional"}),h("span.tt-input",{},schedule));
  const shield=h("label.tt-field",{hidden:true},h("span",{text:"Wind exposure"}),exposure);
  windMode.addEventListener("change",()=>{
    resetResult();
    for (const input of [schedule, departure]) { input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); }
    optional.hidden = density.row.hidden = density.input.disabled = windMode.value === "forecast";
    shield.hidden = departureField.hidden = windHint.hidden = !optional.hidden;
    if (optional.hidden) {
      departure.value = schedule.value || localValue(defaultStart);
    } else if (departure.value !== localValue(defaultStart) || schedule.value) {
      schedule.value = departure.value;
    }
  });
  windSetup.append(h("div.tt-fields", {},
    h("label.tt-field", {}, h("span", { text: "Wind conditions" }), windMode), shield, density.row,
    optional, departureField,
    h("label.tt-field", {}, h("span", { text:"Finish goal · optional" }), goal),
    h("label.tt-field", {}, h("span", { text:"Road surface" }), surface)), windHint);
  const setup = h("section.card.glass.tt-setup", {}, sectionHeading("Race setup", "sliders"),
    h("fieldset.tt-equipment", {}, h("legend", {text:"Rider and bike"}),
      h("div.tt-fields", {}, power.row, rider.row, bike.row, h("label.tt-field", {},
      h("span", { text: "Riding position" }), position)),
      h("p.tt-sub", { text: "Use a recent FTP. Include bottles, clothing and equipment in bike and kit weight." })),
    h("fieldset.tt-aerodynamics", {}, h("legend", {text:"Aerodynamics"}), h("div.tt-drag-area", {}, dragArea.row,
      h("div.stepper", { role: "group", "aria-label": "Adjust CdA" }, decrease, increase), reset), benchmark), windSetup, settings.view);
  const upload = h("input.tt-file", { type: "file", accept: ".gpx,application/gpx+xml", "aria-label": "Upload GPX route" });
  const courseName = h("h2.tt-route-name", {tabindex:"-1"}), courseMeta = h("p.tt-sub"), uploadLabel = h("span");
  const artwork = h("div.tt-art", { "aria-hidden": "true" });
  const planCourse = onPlanCourse && h("button.pill", { type:"button", onclick:onPlanCourse }, icon("pin",16), "Map a course");
  const course = h("section.card.glass.tt-course", {},
    h("div.tt-course-row", {},
      h("div.tt-course-name", {}, h("div.tt-eyebrow", {}, finishFlag(), "Race Centre"), courseName, courseMeta),
      artwork),
    h("div.tt-course-actions", {},
      h("label.pill.tt-upload", {}, icon("upload", 16), uploadLabel, upload), planCourse));
  function showRoute() {
    courseName.textContent = selected?.name || "Plan a time trial";
    course.classList.toggle("tt-selected", !!selected);
    artwork.replaceChildren(selected ? courseImage(selected.coords) : raceArt());
    if (planCourse) planCourse.hidden = !!selected;
    const ascent = Number.isFinite(selected?.ascent)
      ? ` · ${Math.round(selected.ascent * (metric ? 1 : 3.28084))} ${metric ? "m" : "ft"} climbing` : "";
    courseMeta.textContent = selected ? courseDistance(selected.metres, metric, 2) + ascent
      : "Predict your finish and see where to push.";
    uploadLabel.textContent = selected ? "Change GPX" : "Upload GPX";
  }
  showRoute();

  const courseError = h("p.tt-feedback", {role:"alert"});
  const feedbackId = `tt-pacing-error-${++plannerCount}`;
  const feedback = h("p.tt-feedback", { role: "alert", id: feedbackId });
  const status = h("p.tt-feedback", { role: "status" });
  const submit = h("button.btn", { type: "submit", text: "Generate power plan" });
  const jump = (node) => {
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "start" });
  };
  const result = h("div.tt-results");
  const viewPlan = h("button.pill", { type:"button", text:"View plan", hidden:true,
    onclick:() => { const heading = result.querySelector(".tt-finish .k"); if (heading) jump(heading); } });
  course.lastElementChild.append(viewPlan);
  course.append(courseError);
  const form = h("form.tt-form", { novalidate: true }, course, setup, feedback, status, submit);
  const tools = h("section.card.glass.tt-tools", {}, sectionHeading("Race tools", "sliders"), library.host, ...centre.tools);
  const panel = h("div.tt-planner", {}, centre.host, form, result, tools);
  host.replaceChildren(panel);

  let previous = null;
  let calculations=new AbortController();
  let activeWorker = null, responseTimer = null, forecastRequest = null;

  function stopCalculation() {
    calculations.abort();calculations=new AbortController();
    forecastRequest?.abort();
    forecastRequest = null;
    clearTimeout(responseTimer);
    activeWorker?.terminate();
    activeWorker = null;
    submit.disabled = false;
  }

  function clearPlan() {
    result.replaceChildren();
    viewPlan.hidden = true;
  }

  function resetResult() {
    if (result.firstChild || activeWorker || forecastRequest) {
      stopCalculation();
      clearPlan();
      status.textContent = "Inputs changed. Generate a new power plan.";
    }
    feedback.textContent = "";
  }
  setup.addEventListener("input", event => {
    resetResult();
    event.target.removeAttribute("aria-invalid");
    event.target.removeAttribute("aria-describedby");
  });

  async function generate(manual, reveal = manual) {
    if (!current()) return;
    feedback.textContent = "";
    courseError.textContent = "";
    if (!selected) {
      if (manual) {
        courseError.textContent = "Choose a GPX or map a course first.";
        upload.focus();
      }
      return;
    }
    const invalid = fields.find(field => !field.input.disabled&&!field.input.validity.valid);
    if (invalid) {
      status.textContent = "";
      if (manual || reveal) {
        invalid.input.setAttribute("aria-invalid", "true");
        invalid.input.setAttribute("aria-describedby", feedbackId);
        feedback.textContent = invalid === dragArea && invalid.input.validity.stepMismatch
          && !invalid.input.validity.rangeUnderflow && !invalid.input.validity.rangeOverflow
          ? "Enter a CdA with up to three decimal places."
          : `Enter ${invalid.title.toLowerCase()} between ${invalid.input.min} and ${invalid.input.max} ${invalid.unit}.`;
        const disclosure=invalid.input.closest("details");
        if(disclosure)disclosure.open=true;
        invalid.input.focus();
      }
      return;
    }
    const useForecast = windMode.value === "forecast";
    if (useForecast && !manual) {
      if (reveal) jump(departure);
      status.textContent = "Check the race start, then generate your forecast power plan.";
      return;
    }
    const goalS=goal.value.trim()?asSeconds(goal.value):null;
    if(goal.value.trim()&&(!goalS||goalS<30||goalS>86400)){
      feedback.textContent="Enter a finish goal such as 22:00 or 1:02:30.";
      goal.focus();return;
    }
    const start = new Date(departure.value);
    const eventAt=useForecast?start.getTime():schedule.value?new Date(schedule.value).getTime():null;
    if(!useForecast&&schedule.value&&(!Number.isFinite(eventAt)||localValue(new Date(eventAt))!==schedule.value)){
      feedback.textContent="Enter a valid local race start.";return;
    }
    if (useForecast && (!Number.isFinite(start.getTime()) || localValue(start) !== departure.value ||
        start.getTime() < Date.now() - 60000 || start.getTime() >= Date.now() + 7 * 86400000)) {
      departure.setAttribute("aria-invalid", "true");
      departure.setAttribute("aria-describedby", feedbackId);
      feedback.textContent = "Choose a valid local start within the next seven days.";
      departure.focus();
      return;
    }
    stopCalculation();
    clearPlan();
    const factor = metric ? 1 : LB_PER_KG;
    const cda = dragArea.input.valueAsNumber;
    const course = selected;
    const options = {ftpWatts:power.input.valueAsNumber,riderKg:rider.input.valueAsNumber/factor,bikeKg:bike.input.valueAsNumber/factor,cda,airDensity:useForecast?1.225:density.input.valueAsNumber,exposure:useForecast?Number(exposure.value):1,...settings.options()};
    if (options.turns?.some(t=>!Number.isFinite(t.at) || t.at<=0 || t.at>=course.metres)){
      feedback.textContent="Place each turn between the start and finish.";return;
    }
    const accessError = "Time trial access could not be verified. Reopen Routes while signed in as an admin.";
    let worker = null;
    const fail = message => {
      if (worker !== activeWorker) return;
      stopCalculation();
      if (!current()) return;
      status.textContent = "";
      feedback.textContent = message;
    };
    try {
      let wind;
      if (useForecast) {
        const request = new AbortController();
        forecastRequest = request;
        submit.disabled = true;
        status.textContent = "Getting course wind…";
        responseTimer = setTimeout(() => request.abort(), 14000);
        try {
          const track = geometry(course);
          const locations = forecastLocations(track);
          const response = await fetch("/api/fitness/time-trial/wind", {
            method: "POST", credentials: "same-origin", cache: "no-store", signal: request.signal,
            headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...locations, start: start.getTime() })
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Wind forecast unavailable. Retry or choose still air.");
          if (data.start !== start.getTime() || !Array.isArray(data.stations)) throw new Error("The wind forecast could not be read. Try again.");
          wind = data;
        } catch (error) {
          if (forecastRequest === request) fail(error.name === "Error" ? error.message : "Wind forecast unavailable. Retry or choose still air.");
          return;
        }
        if (!current() || forecastRequest !== request) return;
        clearTimeout(responseTimer);
        forecastRequest = null;
      }
      worker = new Worker("/api/fitness/time-trial/model", { type: "module" });
      activeWorker = worker;
      submit.disabled = true;
      status.textContent = "Calculating your power plan…";
      worker.onerror = event => { event.preventDefault(); fail(accessError); };
      worker.onmessageerror = () => fail("The power plan could not be read. Try again.");
      worker.onmessage = ({ data }) => {
        if (activeWorker !== worker) return;
        if (data?.error) { fail(data.error); return; }
        stopCalculation();
        if (!current()) return;
        try {
          const plan = data.plan;
          settings.setDetected(plan.detected);
          const { heading, panels } = renderPlan(plan, course, metric, options, current, goalS, previous, () => jump(power.input));
          const snapshot={...plan,coords:course.coords,options,eventAt,goalS};
          result.replaceChildren(panels[0], library.savePanel(course,plan,options,settings.bike(),eventAt,goalS),
            panels[1], scenarios(snapshot,owner,current,calculations.signal));
          previous = { seconds:plan.timeS, label:"previous" };
          viewPlan.hidden = false;
          status.textContent = manual ? "" : `Power plan ready. Estimated finish ${clock(plan.timeS)}.`;
          if (reveal && heading.getClientRects().length) {
            heading.focus({ preventScroll: true });
            heading.scrollIntoView({ block: "start" });
          }
        } catch {
          status.textContent = "";
          feedback.textContent = "The power plan could not be read. Try again.";
        }
      };
      responseTimer = setTimeout(() => fail("The power plan timed out. Try again."), 20000);
      if(wind)options.wind=wind;
      worker.postMessage({coords:course.coords,options});
    } catch {
      fail(accessError);
    }
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!submit.disabled) generate(true);
  });
  upload.addEventListener("change", async () => {
    const file = upload.files?.[0];
    if (!file) return;
    const ticket = ++readTicket;
    stopCalculation();
    clearPlan();
    upload.value = "";
    submit.disabled = true;
    feedback.textContent = "";
    courseError.textContent = "";
    status.textContent = "Reading course…";
    try {
      const imported = await importRoute(file);
      if (!current() || ticket !== readTicket) return;
      useCourse(imported);
    } catch (error) {
      if (!current() || ticket !== readTicket) return;
      status.textContent = selected ? `Still using ${selected.name}.` : "";
      courseError.textContent = error.message || "The GPX could not be read. Choose another route.";
      submit.disabled = false;
    }
  });
  if (selected) generate(false);
  function useCourse(nextRoute, savedTime) {
    if (!current()) return;
    readTicket++;
    stopCalculation();
    settings.resetTurns();
    selected = nextRoute;
    previous = Number.isFinite(savedTime) ? { seconds:savedTime, label:"saved" } : null;
    clearPlan();
    showRoute();
    status.textContent = "";
    generate(false, true);
  }
  onReady?.(route => useCourse(route));
  return () => { disposed = true; centre.dispose(); library.stop(); stopCalculation(); panel.remove(); };
}
