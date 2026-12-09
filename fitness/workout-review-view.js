import { clock, h, pace } from "./ui.js";
import { effortTraces } from "./workout-review-traces.js";
import { recordingTimeline, TARGET_TOLERANCE } from "./workout-review.js";

const PAGE = 12;
const NOTES_LIMIT = 600;
const blank = () => ({ workoutId: null, effort: null, notes: "" });
const same = (a, b) => a.workoutId === b.workoutId && a.effort === b.effort && a.notes === b.notes;
const labels = {
  "on-target": "On target",
  "below-target": "Below target",
  "above-target": "Above target",
  partial: "Partly recorded",
  "no-data": "No recorded data",
  "not-recorded": "Not recorded",
  untargeted: "No target",
};
const stepNames = { warmup: "Warm up", cooldown: "Cool down", work: "Work", rest: "Recovery", steady: "Steady", free: "Open" };
const alignmentNames = {
  elapsed: "Estimated intervals by elapsed time.",
  distance: "Estimated intervals by recorded distance.",
  mixed: "Estimated intervals by elapsed time and recorded distance.",
};
const reasons = {
  "invalid-plan": "Interval details are unavailable for this workout.",
  "unsupported-sport": "Interval comparisons are available for rides, runs and swims.",
  "sport-mismatch": "Choose a workout for the same sport as this activity.",
  "missing-recording": "There are no detailed recording samples for this activity.",
  "invalid-recording": "The recorded samples have invalid timestamps.",
  "recording-limit": "This recording is too long to analyse in workout review.",
};

function metricValue(metric, value, sport, useMetric) {
  if (!Number.isFinite(value)) return "—";
  if (metric === "power") return `${Math.round(value)} W`;
  if (metric === "pace") {
    if (value === 0) return "Stopped";
    if (value > 0) {
      if (sport === "swim") return pace(Math.round(100 / value), "/100 m");
      return pace(Math.round((useMetric ? 1000 : 1609.344) / value), useMetric ? "/km" : "/mi");
    }
  }
  return "—";
}

function distanceValue(value, useMetric) {
  if (value < 1000) return useMetric ? `${Math.round(value)} m` : `${Math.round(value / 0.9144)} yd`;
  const length = value / (useMetric ? 1000 : 1609.344);
  return `${length.toLocaleString("en-GB", { maximumFractionDigits: 2 })} ${useMetric ? "km" : "mi"}`;
}

function plannedTarget(interval, metric, sport, useMetric) {
  if (interval.target == null) return interval.status === "untargeted" ? "Open" : "—";
  const { from, to, average } = interval.target;
  const low = metricValue(metric, from, sport, useMetric);
  const high = metricValue(metric, to, sport, useMetric);
  return low === high ? metricValue(metric, average, sport, useMetric) : `${low} → ${high}`;
}

function statusText(interval, metric) {
  if (metric === "pace" && interval.status === "below-target") return "Slower than target";
  if (metric === "pace" && interval.status === "above-target") return "Faster than target";
  if (interval.status === "on-target" && interval.target?.from !== interval.target?.to) return "Average on target";
  return labels[interval.status] || "No recorded data";
}

function intervalLength(interval, useMetric) {
  if (Number.isFinite(interval.plannedMetres)) return distanceValue(interval.plannedMetres, useMetric);
  return Number.isFinite(interval.plannedSeconds) ? clock(interval.plannedSeconds) : "";
}

function summaryCell(label, value) {
  return h("div.stat", {}, h("small", { text: label }), h("b", { text: value }));
}

const outside = (interval) => ["below-target", "above-target"].includes(interval.status);
const intervalLabel = (interval) => interval.rep && interval.kind === "work"
  ? `Rep ${interval.rep[0]} of ${interval.rep[1]}` : `Interval ${interval.index + 1}`;
function pair(label, value) {
  return h("div", {}, h("dt", { text: label }), h("dd", { text: value }));
}

function comparisonPanel(comparison, { activity, recording, timeline, traceCache, useMetric, basis }) {
  const { sport } = activity;
  const { intervals = [], metric, alignment, plannedSeconds, reason } = comparison || {};
  const card = h("section.fx-review-comparison-content", { "aria-label": intervals.length ? "Workout comparison" : "Recorded activity" });
  const recordedSeconds = intervals.length ? comparison.recordedSeconds
    : timeline.reason ? null : timeline.last - timeline.first;
  const work = intervals.filter((step) => step.kind === "work" && step.target != null);
  const measured = work.filter((step) => step.status === "on-target" || outside(step));
  const matched = measured.filter((step) => step.status === "on-target").length;
  card.append(h("div.fx-review-summary.fx-review-pane", {},
    Number.isFinite(activity.sum?.dist) ? summaryCell("Distance", distanceValue(activity.sum.dist, useMetric)) : null,
    summaryCell("Recorded span", Number.isFinite(recordedSeconds) ? clock(recordedSeconds) : "—"),
    measured.length ? summaryCell("On target", `${matched} of ${measured.length}`) : null));
  const firstSample = recording?.s?.t?.[0];
  if (firstSample > 0 && Number.isFinite(recordedSeconds)) {
    card.append(h("p.fx-review-hint", { text: `Samples run from ${clock(firstSample)} to ${clock(firstSample + recordedSeconds)} elapsed.` }));
  }
  if (!intervals.length) {
    if (timeline.reason) {
      card.append(h("p.fx-review-hint", { text: reasons[timeline.reason] }));
    } else {
      card.append(effortTraces(recording, sport, traceCache, null).el);
    }
    return card;
  }
  if (reason) card.append(h("p.fx-review-hint", { text: reasons[reason] || "Interval comparisons are unavailable." }));
  const planned = Number.isFinite(plannedSeconds) ? `Planned time${alignment === "distance" || alignment === "mixed" ? " (estimated)" : ""} · ${clock(plannedSeconds)}.` : "";

  const layout = h("div.fx-review-layout");
  const chooser = h("section.fx-review-picker.fx-review-pane", { "aria-label": "Intervals" });
  const list = h("ol.fx-review-intervals", { "aria-label": "Planned and recorded intervals", "data-k": "review-intervals" });
  const detail = h("section.fx-review-readout.fx-review-pane", { "aria-live": "polite", "data-k": "review-selected" });
  const empty = h("p.fx-review-hint", { text: "No measured intervals outside target.", hidden: true });
  const more = h("button.fx-review-more.pill", { type: "button" });
  const earlier = h("button.fx-review-more.pill", { type: "button", text: "Show earlier intervals", hidden: true,
    onclick: () => { drawPage(Math.max(0, firstShown - PAGE)); list.firstElementChild?.firstElementChild?.focus(); } });
  let filtered = intervals, selected = null, firstShown = 0, shown = 0;
  const chooseTime = (seconds) => {
    const interval = intervals.find((row) => Number.isFinite(row.start) && seconds >= row.start &&
      seconds < (row.end ?? row.start + row.recordedSeconds));
    if (!interval) return;
    if (!filtered.includes(interval)) setFilter(false);
    const at = filtered.indexOf(interval);
    if (at < firstShown || at >= shown) drawPage(Math.floor(at / PAGE) * PAGE);
    select(interval);
  };
  const traces = effortTraces(reason ? null : recording, sport, traceCache, chooseTime);
  const all = h("button", { type: "button", text: "All", onclick: () => setFilter(false) });
  const out = h("button", { type: "button", text: "Outside target", onclick: () => setFilter(true) });
  chooser.append(h("div.fx-review-pane-head", {}, h("h3", { text: "Intervals" }),
    h("div.fx-review-filter", { role: "group", "aria-label": "Filter intervals" }, all, out)), earlier, list, empty, more);
  if (intervals.some(interval => interval.target)) {
    const metricName = metric === "power" ? "power" : "speed";
    chooser.append(h("p.fx-review-hint", { text: `Average ${metricName} is on target within ${Math.round(TARGET_TOLERANCE * 100)}% of the planned midpoint.` }));
  }
  layout.append(chooser, traces.el, detail);
  card.append(layout);
  const caption = [planned, alignmentNames[alignment], metric && (basis || "Targets use your current Fitness profile.")].filter(Boolean).join(" ");
  if (caption) card.append(h("p.fx-review-hint", { text: caption }));
  const unmeasured = work.length - measured.length;
  if (unmeasured) card.append(h("p.fx-review-hint", { text: unmeasured === 1
    ? "One work interval had too little recorded data to score."
    : `${unmeasured} work intervals had too little recorded data to score.` }));
  more.addEventListener("click", () => { const next = shown; addPage(); list.children[next - firstShown]?.firstElementChild?.focus(); });
  setFilter(false);
  return card;

  function setFilter(onlyOutside) {
    all.setAttribute("aria-pressed", String(!onlyOutside));
    out.setAttribute("aria-pressed", String(onlyOutside));
    filtered = onlyOutside ? intervals.filter(outside) : intervals;
    drawPage(0);
    empty.hidden = filtered.length > 0;
    const first = filtered.slice(0, shown);
    select(first.includes(selected) ? selected : first.find((step) => step.kind === "work" && outside(step))
      || first.find((step) => step.kind === "work") || first[0]);
  }

  function drawPage(start) {
    firstShown = shown = start;
    list.replaceChildren();
    earlier.hidden = start === 0;
    addPage();
  }

  function addPage() {
    const end = Math.min(shown + PAGE, filtered.length);
    for (const interval of filtered.slice(shown, end)) {
      const title = interval.name || stepNames[interval.kind] || "Interval";
      const actual = metricValue(metric, interval.actual, sport, useMetric);
      const button = h("button.fx-review-pick", { type: "button", "data-interval-index": interval.index,
        "aria-pressed": String(selected?.index === interval.index), onclick: () => select(interval),
        "aria-label": `${intervalLabel(interval)}, ${title}, ${actual}, ${statusText(interval, metric)}` },
        h("span.fx-review-index", { text: interval.rep && interval.kind === "work" ? `Rep ${interval.rep[0]}` : String(interval.index + 1) }),
        h("span.fx-review-pick-title", { text: title }), h("b", { text: actual }));
      list.append(h("li", { "data-result": interval.status }, button));
    }
    shown = end;
    more.textContent = `Show ${Math.min(PAGE, filtered.length - shown)} more intervals`;
    more.hidden = shown >= filtered.length;
  }

  function select(interval) {
    selected = interval;
    for (const button of list.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(interval?.index === Number(button.dataset.intervalIndex)));
    }
    const label = interval ? intervalLabel(interval) : "";
    const readings = traces.select(interval, label);
    detail.hidden = !interval;
    if (!interval) { detail.replaceChildren(); return; }
    const target = plannedTarget(interval, metric, sport, useMetric);
    const hr = readings?.hr?.coverage;
    const span = Number.isFinite(interval.start) && Number.isFinite(interval.end)
      ? `${clock(interval.start)} – ${clock(interval.end)} elapsed` : intervalLength(interval, useMetric);
    detail.dataset.result = interval.status;
    detail.replaceChildren(h("div.fx-review-pane-head", {}, h("h3", { text: label }),
      h("span.fx-review-result", { text: statusText(interval, metric) })),
      h("p.fx-review-hint", { text: [interval.name || stepNames[interval.kind], span].filter(Boolean).join(" · ") }),
      h("dl.fx-review-pair", {}, pair(metric === "power" ? "Target power" : "Target pace", target),
        pair("Recorded average", metricValue(metric, interval.actual, sport, useMetric)),
        (interval.status === "no-data" || interval.status === "partial") && interval.recordedSeconds > 0
          ? pair("Measured time", `${clock(interval.measuredSeconds)} of ${clock(interval.recordedSeconds)} recorded`) : null,
        hr != null ? pair("Heart-rate coverage", `${hr}%`) : null));
  }
}

function reviewRecord(result) {
  if (!result || typeof result !== "object" || !Number.isSafeInteger(result.ver) || result.ver < 0 || !("review" in result)) {
    throw new Error("Fitness couldn’t read that review. Try again.");
  }
  const value = result.review;
  if (value == null) return blank();
  return {
    workoutId: typeof value.workoutId === "string" ? value.workoutId : null,
    effort: Number.isInteger(value.effort) && value.effort >= 1 && value.effort <= 10 ? value.effort : null,
    notes: typeof value.notes === "string" ? value.notes.slice(0, NOTES_LIMIT) : "",
  };
}

export function workoutReviewView({
  activity, recording, suggestedWorkout, recordedWorkout, requestedWorkout, workouts = [], compare, loadReview, saveReview,
  scheduleSuggestion, resolveWorkout, targetBasis, metric: useMetric = true, current = () => true,
}) {
  const el = h("section.fx-review", { "aria-label": "Workout review", "data-k": "workout-review" });
  const candidates = new Map();
  for (const workout of [recordedWorkout, requestedWorkout, suggestedWorkout, ...workouts]) addCandidate(workout);
  const defaultWorkout = [recordedWorkout, requestedWorkout].find((item) => candidates.has(item?.id));
  const traceCache = new Map();
  const editable = Boolean(loadReview && saveReview);
  let ready = !editable;
  let busy = false;
  let version = 0;
  let saved = blank();
  let conflict = null;
  let comparison = null, displayedChoice, timeline;
  let missingOption;
  const active = () => el.isConnected && current();
  const pick = h("select.field", { "data-k": "review-workout", "aria-label": "Planned workout", onchange: selectionChanged },
    h("option", { value: "", text: "No workout selected" }),
    Array.from(candidates.values(), workoutOption));
  const compared = h("div.fx-review-comparison", { "data-k": "review-comparison" });
  const proposed = h("div.fx-review-suggestion");
  const rating = h("select.field", { "data-k": "review-effort", "aria-label": "How hard did it feel?", onchange: editChanged },
    h("option", { value: "", text: "No rating" }),
    Array.from({ length: 10 }, (_, i) => h("option", { value: String(i + 1),
      text: i === 0 ? "1 · Very easy" : i === 9 ? "10 · Maximal" : String(i + 1) })));
  const notes = h("textarea.field", { rows: 3, maxlength: NOTES_LIMIT, "data-k": "review-notes", "aria-label": "Session notes", oninput: editChanged });
  const status = h("p.fx-review-status", { role: "status", "aria-live": "polite", "data-k": "review-status" });
  const save = h("button.btn", { type: "submit", "data-k": "review-save", text: "Save review" });
  const retry = h("button.pill", { type: "button", hidden: true, text: "Try again", onclick: read });
  const decisions = h("div.fx-review-buttons", { hidden: true },
    h("button.pill", { type: "button", text: "Use saved version", onclick: () => resolveConflict(false) }),
    h("button.pill", { type: "button", text: "Keep my edits", onclick: () => resolveConflict(true) }));
  const reflection = h("form.fx-review-card.card.glass", { onsubmit: submit },
    h("h3", { text: "How it felt" }),
    h("label.fx-review-control", {}, h("span", { text: "How hard did it feel?" }), rating),
    h("label.fx-review-control", {}, h("span", { text: "Session notes" }), notes),
    save, status, retry, decisions);
  const planHint = h("p.fx-review-hint", { hidden: true });
  const planPicker = h("div.fx-review-card.card.glass", {},
    h("h3", { text: "Planned vs. actual" }),
    h("label.fx-review-control", {}, h("span", { text: "Planned workout" }), pick), planHint);
  const body = h("div.fx-review-body", {}, planPicker, compared, editable && reflection, proposed);
  el.append(body);
  setFields({ ...saved, workoutId: defaultWorkout?.id || null });
  drawComparison();
  drawButtons();
  if (editable) queueMicrotask(read);
  return el;

  function values() {
    return { workoutId: pick.value || null, effort: rating.value ? Number(rating.value) : null, notes: notes.value.trim() };
  }

  function addCandidate(workout) {
    if (!workout || workout.sport !== activity.sport || typeof workout.id !== "string" || candidates.has(workout.id)) return false;
    candidates.set(workout.id, workout);
    return true;
  }

  function workoutOption(workout) {
    const label = workout.id === recordedWorkout?.id ? `${workout.name} · Linked to activity`
      : workout.id === suggestedWorkout?.id ? `${workout.name} · Scheduled that day` : workout.name;
    return h("option", { value: workout.id, text: label });
  }

  function setFields(value) {
    missingOption?.remove();
    if (value.workoutId && !candidates.has(value.workoutId)) {
      const restored = resolveWorkout?.(value.workoutId);
      if (restored?.id === value.workoutId && addCandidate(restored)) pick.append(workoutOption(restored));
      else {
        missingOption = h("option", { value: value.workoutId, text: "Saved workout unavailable" });
        pick.append(missingOption);
      }
    }
    pick.value = value.workoutId || "";
    rating.value = value.effort == null ? "" : String(value.effort);
    notes.value = value.notes;
  }

  function drawComparison() {
    const selected = candidates.get(pick.value);
    // A review read or save can finish while the rider is inspecting a sensor or interval.
    const choice = selected || pick.value;
    if (choice === displayedChoice) return;
    displayedChoice = choice;
    comparison = selected ? compare(selected) : null;
    const basis = selected && typeof targetBasis === "function" ? targetBasis(selected) : targetBasis;
    const recordingOnly = !comparison?.intervals?.length;
    if (recordingOnly) {
      timeline ??= recordingTimeline(recording);
      planHint.textContent = selected ? reasons[comparison?.reason] || "Interval comparisons are unavailable for this workout."
        : pick.value ? "The saved workout is unavailable. Choose a workout to compare."
          : candidates.size ? "Choose a workout to compare its targets with this recording."
            : "No workouts for this activity’s sport are available.";
      planPicker.before(compared);
    } else {
      planPicker.after(compared);
    }
    planHint.hidden = !recordingOnly;
    compared.replaceChildren(comparisonPanel(comparison, { activity, recording, timeline, traceCache, useMetric, basis }));
  }

  function drawSuggestion() {
    const workout = candidates.get(pick.value);
    const suggestion = editable && ready && !busy && !conflict && same(saved, values()) && saved.effort != null
      ? scheduleSuggestion?.({ activity, workout, review: saved, comparison }) : null;
    if (!suggestion) { proposed.replaceChildren(); return; }
    proposed.replaceChildren(h("section.fx-review-card.card.glass", { "aria-label": "Schedule suggestion" },
      h("h3", { text: "Schedule suggestion" }), h("p", { text: suggestion.title }),
      suggestion.detail && h("p.fx-review-hint", { text: suggestion.detail }),
      h("button.btn.quiet", { type: "button", "data-k": "review-schedule", text: "Review schedule change",
        onclick: () => { if (active()) suggestion.open(); } })));
  }

  function drawButtons() {
    pick.disabled = (!candidates.size && !pick.value) || busy;
    rating.disabled = notes.disabled = busy || !ready;
    save.disabled = busy || !ready || Boolean(conflict) || same(saved, values());
    decisions.hidden = !conflict;
    drawSuggestion();
  }

  function editChanged() {
    if (status.textContent === "Review saved.") status.textContent = "";
    drawButtons();
  }

  function selectionChanged() {
    drawComparison();
    editChanged();
  }

  function apply(result) {
    const stored = reviewRecord(result);
    saved = stored;
    version = result.ver;
    return stored;
  }

  async function read() {
    if (!active() || busy) return;
    busy = true;
    retry.hidden = true;
    status.textContent = "Loading review…";
    drawButtons();
    try {
      const result = await loadReview();
      if (!active()) return;
      const stored = apply(result);
      const original = !version ? defaultWorkout?.id : null;
      setFields({ ...stored, workoutId: stored.workoutId ?? original });
      ready = true;
      status.textContent = "";
      drawComparison();
    } catch (error) {
      if (!active()) return;
      status.textContent = error?.message || "Couldn’t load the review.";
      retry.hidden = false;
    } finally {
      busy = false;
      if (active()) drawButtons();
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!active() || save.disabled) return;
    const draft = values();
    busy = true;
    status.textContent = "Saving review…";
    drawButtons();
    try {
      const result = await saveReview(same(draft, blank()) ? null : draft, version);
      if (!active()) return;
      if (result?.status === 409 || result?.conflict) {
        reviewRecord(result);
        conflict = result;
        status.textContent = "This review changed on another device. Choose which edits to keep.";
        return;
      }
      setFields(apply(result));
      status.textContent = "Review saved.";
      drawComparison();
    } catch (error) {
      if (active()) status.textContent = error?.message || "Couldn’t save the review. Try again.";
    } finally {
      busy = false;
      if (active()) drawButtons();
    }
  }

  function resolveConflict(keepEdits) {
    if (!active() || !conflict || busy) return;
    const base = saved;
    const local = values();
    const remote = apply(conflict);
    conflict = null;
    const merged = { ...remote };
    if (keepEdits) for (const field of Object.keys(local)) if (local[field] !== base[field]) merged[field] = local[field];
    setFields(merged);
    status.textContent = same(merged, remote) ? "Saved review loaded." : "Review your edits and save again.";
    drawComparison();
    drawButtons();
  }
}
