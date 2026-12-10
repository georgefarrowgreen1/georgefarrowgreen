import { h, clock } from "./ui.js";
import { idb } from "./roof/idb.js";

const MODEL = "2.56",
  key = (owner, type, ...parts) => ["tt-race", owner, type, ...parts];
const fmt = (n, unit) => (Number.isFinite(n) ? Math.round(n) + " " + unit : "—");
const delta = (s) => (Number.isFinite(s) ? (s < 0 ? "−" : s > 0 ? "+" : "") + clock(Math.abs(Math.round(s))) : "—");
const button = (text, fn) => h("button.pill", { type: "button", text, onclick: fn });
function disclosure(title, ...children) {
  return h("details.tt-disclosure", {}, h("summary", { text: title }), ...children);
}
async function keysFor(owner, type) {
  return (await idb.keys()).filter((k) => Array.isArray(k) && k[0] === "tt-race" && k[1] === owner && k[2] === type);
}

export function raceSettings({ owner, current, metric, capacity, position, cda, crr }) {
  const scale = metric ? 1000 : 1609.344,
    unit = metric ? "km" : "mi";
  const effort = h(
    "select.field",
    { "aria-label": "Power model" },
    ...(capacity
      ? [
          h("option", {
            value: "curve",
            text: `Recent efforts · CP ${capacity.cp} W / ${(capacity.joules / 1000).toFixed(1)} kJ`,
          }),
        ]
      : []),
    h("option", { value: "ftp", text: "FTP estimate" }),
  );
  const start = h(
    "select.field",
    { "aria-label": "Start type" },
    h("option", { value: "0", text: "Standing start" }),
    h("option", { value: "25", text: `Rolling start · ${metric ? "25 km/h" : "15.5 mph"}` }),
  );
  const mode = h(
    "select.field",
    { "aria-label": "Course turns" },
    h("option", { value: "auto", text: "Detect from GPX" }),
    h("option", { value: "edit", text: "Edit turn marks" }),
  );
  const list = h("div.tt-turn-list"),
    rows = [];
  let detected = [],
    loadedBike = "";
  function add(at = 0, kind = "turnaround") {
    const mark = h("input", {
      type: "number",
      min: "0",
      step: "any",
      value: at ? (at / scale).toFixed(3) : "",
      placeholder: unit,
      "aria-label": "Turn distance (" + unit + ")",
    });
    const type = h(
      "select",
      { "aria-label": "Turn type" },
      h("option", { value: "turnaround", text: "Turnaround" }),
      h("option", { value: "corner", text: "Corner" }),
    );
    type.value = kind;
    const row = h(
      "div.tt-turn",
      {},
      mark,
      type,
      button("Remove", () => {
        rows.splice(rows.indexOf(item), 1);
        row.remove();
        mode.dispatchEvent(new Event("input", { bubbles: true }));
      }),
    );
    const item = { mark, type };
    rows.push(item);
    list.append(row);
  }
  const editor = h(
    "div",
    { hidden: true },
    list,
    button("Add turn", () => {
      add();
      mode.dispatchEvent(new Event("input", { bubbles: true }));
    }),
  );
  function resetTurns() {
    rows.length = 0;
    list.replaceChildren();
    mode.value = "auto";
    editor.hidden = true;
    detected = [];
  }
  mode.addEventListener("change", () => {
    editor.hidden = mode.value !== "edit";
    if (!editor.hidden && !rows.length) for (const t of detected) add(t.at, t.kind);
  });
  const bikeName = h("input", {
    type: "text",
    maxlength: 55,
    placeholder: "Bike setup name",
    "aria-label": "Bike setup name",
  });
  const bikes = h("select.field", { "aria-label": "Saved bike setups" });
  const message = h("p.tt-sub", { role: "status" });
  async function reloadBikes(choice = "") {
    const keys = await keysFor(owner, "bike");
    if (!current()) return;
    bikes.replaceChildren(
      h("option", { value: "", text: "Choose a saved setup" }),
      ...keys.map((k) => h("option", { value: k[3], text: k[3] })),
    );
    bikes.value = choice;
  }
  bikes.addEventListener("change", async () => {
    const name = bikes.value;
    try {
      const bike = name && (await idb.get(key(owner, "bike", name)));
      if (!current() || !bike || bikes.value !== name) return;
      position.value = bike.position;
      position.dispatchEvent(new Event("change", { bubbles: true }));
      cda.value = bike.cda;
      crr.value = bike.crr;
      bikeName.value = name;
      loadedBike = name;
      cda.dispatchEvent(new Event("input", { bubbles: true }));
    } catch {
      message.textContent = "The bike setup could not be opened.";
    }
  });
  const save = button("Save bike setup", async () => {
    const name = bikeName.value.trim();
    if (!name || !cda.validity.valid || !crr.validity.valid) {
      message.textContent = "Enter a setup name, valid drag area and rolling resistance.";
      return;
    }
    try {
      await idb.put(key(owner, "bike", name), {
        position: position.value,
        cda: cda.valueAsNumber,
        crr: crr.valueAsNumber,
      });
      await reloadBikes(name);
      if (current()) {
        loadedBike = name;
        message.textContent = "Bike setup saved on this device.";
      }
    } catch {
      message.textContent = "The setup could not be saved on this device.";
    }
  });
  reloadBikes().catch(() => {
    message.textContent = "Device storage is unavailable.";
  });
  const field = (name, control) => h("label.tt-field", {}, h("span", { text: name }), control);
  const view = disclosure(
    "Rider, bike and course",
    h("div.tt-fields", {}, field("Power model", effort), field("Start type", start), field("Course turns", mode)),
    editor,
    h("p.tt-sub", {
      text: capacity
        ? "Recent efforts uses your cycling power curve over the past 12 weeks."
        : "FTP is used until enough recent 2–20 minute cycling efforts are recorded.",
    }),
    h(
      "div.tt-fields",
      {},
      field("Rolling resistance (Crr)", crr),
      field("Saved bike setups", bikes),
      field("Setup name", bikeName),
    ),
    save,
    message,
  );
  return {
    view,
    resetTurns,
    useFtp: () => {
      effort.value = "ftp";
    },
    setDetected: (turns) => {
      detected = turns;
    },
    options: () => ({
      crr: crr.valueAsNumber,
      startKph: Number(start.value),
      ...(effort.value === "curve" && capacity ? { capacity } : {}),
      ...(mode.value === "edit"
        ? { turns: rows.map((r) => ({ at: r.mark.valueAsNumber * scale, kind: r.type.value })) }
        : {}),
    }),
    bike: () => loadedBike || bikeName.value.trim(),
  };
}

// Only independent pre-race snapshots contribute. Use relative time errors so a
// modest difference in course length does not turn into a fixed penalty in seconds.
function setupSignature(options) {
  return [options.cda, options.crr, options.bikeKg, options.startKph, options.capacity ? "cp" : "ftp"].join("/");
}
export function accuracy(records, snapshot) {
  const seen = new Set(),
    ratios = [],
    checkpoints = [],
    errors = [];
  for (const r of records) {
    if (
      r.model !== MODEL ||
      r.savedAt >= r.raceStart ||
      r.raceStart >= snapshot.savedAt ||
      seen.has(r.activityStart) ||
      r.bike !== snapshot.bike ||
      (r.setup != null && r.setup !== setupSignature(snapshot.options)) ||
      r.forecast !== !!snapshot.options.wind ||
      Math.abs(r.distanceM / snapshot.distanceM - 1) > 0.2 ||
      !(r.predicted > 0)
    )
      continue;
    seen.add(r.activityStart);
    ratios.push((r.actual - r.predicted) / r.predicted);
    checkpoints.push(r.checkpointError);
    errors.push(r.actual - r.predicted);
  }
  if (ratios.length < 5) return { count: ratios.length };
  ratios.sort((a, b) => a - b);
  const quantile = (q) => {
    const i = (ratios.length - 1) * q,
      j = Math.floor(i);
    return ratios[j] + (ratios[Math.ceil(i)] - ratios[j]) * (i - j);
  };
  return {
    count: ratios.length,
    low: snapshot.timeS * (1 + quantile(0.1)),
    high: snapshot.timeS * (1 + quantile(0.9)),
    bias: errors.reduce((a, b) => a + b, 0) / errors.length,
    mae: errors.reduce((a, b) => a + Math.abs(b), 0) / errors.length,
    checkpoint: checkpoints.reduce((a, b) => a + b, 0) / checkpoints.length,
  };
}
function reviewTable(review, metric) {
  const body = h("tbody"),
    rows = review.splits,
    scale = metric ? 1000 : 1609.344,
    speed = metric ? 1 : 1 / 1.609344;
  let shown = 0;
  const more = button("More checkpoints", append);
  function append() {
    for (const s of rows.slice(shown, shown + 24))
      body.append(
        h(
          "tr",
          {},
          h("th", { scope: "row", text: (s.endM / scale).toFixed(2) }),
          h("td", { text: clock(s.planned) + " / " + (s.actual == null ? "—" : clock(s.actual)) }),
          h("td", { text: delta(s.delta) }),
          h("td", { text: s.replay != null ? clock(s.replay) : "—" }),
          h("td", { text: fmt(s.targetWatts, "W") + " / " + fmt(s.watts, "W") }),
          h("td", {
            text: fmt(s.plannedSpeed * speed, "") + " / " + fmt(s.speed == null ? null : s.speed * speed, ""),
          }),
        ),
      );
    shown = body.children.length;
    more.hidden = shown >= rows.length;
  }
  append();
  return h(
    "div",
    {},
    h(
      "div.tt-table-scroll",
      { role: "region", tabindex: "0", "aria-label": "Checkpoint results" },
      h(
        "table.tt-table",
        {},
        h("caption", { text: "Checkpoint comparison" }),
        h(
          "thead",
          {},
          h(
            "tr",
            {},
            [
              metric ? "km" : "mi",
              "Plan / ride",
              "Difference",
              "Power replay",
              "Plan / ride watts",
              metric ? "km/h" : "mph",
            ].map((text) => h("th", { scope: "col", text })),
          ),
        ),
        body,
      ),
    ),
    more,
  );
}

export function raceLibrary({ owner, current, metric }) {
  const select = h("select.field", { "aria-label": "Saved race predictions" }),
    controls = h("div"),
    result = h("div"),
    msg = h("p.tt-sub", { role: "status" });
  const host = disclosure("Saved predictions and race review", select, controls, msg, result);
  let version = 0,
    running = null;
  const stop = () => {
    version++;
    running?.terminate();
    running = null;
  };
  async function refresh(want) {
    const keys = await keysFor(owner, "prediction");
    if (!current()) return;
    keys.sort((a, b) => b[3] - a[3]);
    select.replaceChildren(
      h("option", { value: "", text: "Choose a saved prediction" }),
      ...keys.map((k) =>
        h("option", { value: JSON.stringify(k), text: k[4] + " · " + new Date(k[3]).toLocaleString() }),
      ),
    );
    select.value = want ? JSON.stringify(want) : "";
  }
  function renderReview(snapshot, review) {
    const difference = review.actual - snapshot.timeS;
    result.replaceChildren(
      h("h3", { text: "Race debrief" }),
      h("p", { text: `Predicted ${clock(snapshot.timeS)} · Recorded ${clock(review.actual)} · ${delta(difference)}` }),
      h("p", {
        text:
          review.replayS != null
            ? `At your recorded power the model predicts ${clock(review.replayS)}. The recording was ${delta(review.actual - review.replayS)} against that replay.`
            : "Recorded-power replay needs continuous measured power through the course.",
      }),
      reviewTable(review, metric),
    );
  }
  async function open() {
    stop();
    const tick = version;
    controls.replaceChildren();
    result.replaceChildren();
    msg.textContent = "";
    if (!select.value) return;
    try {
      const k = JSON.parse(select.value);
      const [snapshot, savedResult] = await Promise.all([idb.get(k), idb.get(key(owner, "result", k[3]))]);
      if (tick !== version || !current() || !snapshot) return;
      const input = h("input.tt-file", { type: "file", accept: ".fit", "aria-label": "Compare race FIT" });
      const remove = button("Delete prediction", async () => {
        if (!confirm("Delete this saved prediction and its race comparison from this device?")) return;
        stop();
        try {
          await idb.del(key(owner, "result", snapshot.savedAt));
          await idb.del(k);
          select.value = "";
          await open();
          await refresh();
        } catch {
          msg.textContent = "The prediction could not be removed.";
        }
      });
      controls.append(
        h("p", { text: `Frozen prediction · ${clock(snapshot.timeS)} · ${snapshot.segments.length} checkpoints` }),
        h("label.pill.tt-upload", {}, "Compare race FIT", input),
        remove,
      );
      if (savedResult?.review) renderReview(snapshot, savedResult.review);
      input.addEventListener("change", async () => {
        const file = input.files[0];
        input.value = "";
        if (!file) return;
        stop();
        const my = version;
        if (!/\.fit$/i.test(file.name) || file.size > 25 * 1024 * 1024) {
          msg.textContent = "Choose a FIT recording under 25 MB.";
          return;
        }
        msg.textContent = "Matching the ride to the saved course…";
        let timer, worker;
        try {
          const bytes = await file.arrayBuffer();
          if (!current() || my !== version) return;
          worker = running = new Worker("/api/fitness/time-trial/model", { type: "module" });
          const review = await new Promise((res, rej) => {
            timer = setTimeout(() => rej(Error("Race review timed out. Try again.")), 30000);
            worker.onerror = () => rej(Error("Race review requires an active admin session."));
            worker.onmessage = (e) =>
              e.data?.review ? res(e.data.review) : rej(Error(e.data?.error || "The recording could not be read."));
            worker.postMessage(
              {
                action: "review",
                snapshot: { coords: snapshot.coords, options: snapshot.options, segments: snapshot.segments },
                bytes,
              },
              [bytes],
            );
          });
          if (!current() || my !== version) return;
          renderReview(snapshot, review);
          const eligible = snapshot.savedAt < review.raceStart;
          const good = review.splits.filter((s) => s.delta != null);
          const summary = {
            model: MODEL,
            bike: snapshot.bike,
            setup: setupSignature(snapshot.options),
            forecast: !!snapshot.options.wind,
            savedAt: snapshot.savedAt,
            raceStart: review.raceStart,
            activityStart: review.activityStart,
            distanceM: snapshot.distanceM,
            predicted: snapshot.timeS,
            actual: review.actual,
            checkpointError: good.reduce((a, s) => a + Math.abs(s.delta), 0) / Math.max(1, good.length),
          };
          await idb.put(key(owner, "result", snapshot.savedAt), { ...summary, review });
          if (current() && my === version)
            msg.textContent = eligible
              ? "Comparison saved on this device."
              : "Comparison saved. Only predictions made before the ride count toward accuracy.";
        } catch (e) {
          if (current() && my === version) msg.textContent = e.message || "Race comparison failed.";
        } finally {
          clearTimeout(timer);
          worker?.terminate();
          if (running === worker) running = null;
        }
      });
    } catch {
      if (current() && tick === version) msg.textContent = "The prediction could not be opened.";
    }
  }
  select.addEventListener("change", open);
  refresh().catch(() => {
    msg.textContent = "Saved predictions are unavailable on this device.";
  });
  function savePanel(course, plan, options, bike) {
    const now = Date.now();
    const snapshot = {
      model: MODEL,
      savedAt: now,
      bike,
      coords: course.coords,
      options,
      segments: plan.segments,
      timeS: plan.timeS,
      distanceM: plan.distanceM,
    };
    const status = h("p.tt-sub", { role: "status" });
    const save = button("Save pre-race prediction", async () => {
      save.disabled = true;
      try {
        snapshot.savedAt = Date.now();
        const k = key(owner, "prediction", snapshot.savedAt, course.name);
        await idb.put(k, snapshot);
        if (!current()) return;
        await refresh(k);
        await open();
        status.textContent = "Saved on this device. Open Saved predictions to compare a race FIT.";
      } catch {
        save.disabled = false;
        status.textContent = "Device storage is unavailable. The prediction could not be saved.";
      }
    });
    const precision = h("p.tt-sub");
    keysFor(owner, "result")
      .then((keys) => Promise.all(keys.map((k) => idb.get(k))))
      .then((rows) => {
        if (!current()) return;
        const a = accuracy(rows.filter(Boolean), snapshot);
        precision.textContent =
          a.low != null
            ? `Rider finish range ${clock(a.low)}–${clock(a.high)} from ${a.count} comparable races. Mean absolute finish error ${Math.round(a.mae)} s, signed bias ${delta(a.bias)}, mean checkpoint error ${Math.round(a.checkpoint)} s.`
            : `Rider finish range needs five comparable pre-race results (${a.count}/5).`;
      })
      .catch(() => {});
    const viewSaved = button("Open saved predictions", () => {
      host.open = true;
      host.scrollIntoView({ block: "start" });
      select.focus({ preventScroll: true });
    });
    return h("section.card.glass", {}, h("div.tt-split-actions", {}, save, viewSaved), status, precision);
  }
  return { host, savePanel, stop };
}
