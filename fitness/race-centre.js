import { h } from "./ui.js";
import { raceItems, syncPanel } from "./tt-race-view.js";
import { geometry, metresBetween } from "./routes-geometry.js";
import { forecastLocations } from "./route-sampling.js";
import { prepare, estimateDrag } from "./performance-model.js";
export const timeText = (seconds) => {
  if (!Number.isFinite(seconds)) return "—";
  const s = Math.round(Math.abs(seconds)),
    hours = Math.floor(s / 3600),
    pad = (x) => String(x).padStart(2, "0");
  return (hours ? hours + ":" : "") + pad(Math.floor(s / 60) % 60) + ":" + pad(s % 60);
};
export const signedTime = (n) =>
  Number.isFinite(n) ? (Math.round(n) === 0 ? "" : n > 0 ? "+" : "−") + timeText(n) : "—";
export function asSeconds(value) {
  const xs = value.trim().split(":");
  if (xs.length < 2 || xs.length > 3 || !/^\d{1,4}$/.test(xs[0]) || xs.slice(1).some((s) => !/^[0-5]\d$/.test(s)))
    return null;
  return xs.reduce((a, v) => a * 60 + Number(v), 0);
}
export function sameCourse(a, b) {
  if (!a?.coords || !b?.coords || Math.abs(a.distanceM / b.distanceM - 1) > 0.012) return false;
  const sample = ({ coords, distanceM }) => {
    const points = [coords[0]];
    let d = 0;
    for (let i = 1; i < coords.length; i++) {
      const p = coords[i - 1],
        q = coords[i],
        step = metresBetween(p, q);
      while (step && points.length < 32 && (points.length * distanceM) / 32 <= d + step) {
        const f = ((points.length * distanceM) / 32 - d) / step;
        points.push([p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])]);
      }
      d += step;
    }
    return points.concat([coords.at(-1)]);
  };
  const x = sample(a),
    y = sample(b);
  return x.length === 33 && x.length === y.length && x.every((p, i) => metresBetween(p, y[i]) < 55);
}
export function startPlan(eventAt, seconds, ftp) {
  const short = seconds < 2700,
    warm = short ? 25 : 15;
  const blocks = short
    ? [
        [10, 0.55],
        [6, 0.78],
        [1, 1.02],
        [3, 0.55],
        [1, 1.02],
        [4, 0.5],
      ]
    : [
        [8, 0.52],
        [4, 0.76],
        [3, 0.5],
      ];
  return {
    warmAt: eventAt - (warm + 10) * 60000,
    warm,
    blocks: blocks.map(([mins, f]) => ({ mins, power: Math.round(ftp * f) })),
    mealAt: eventAt - 3 * 3600000,
    feed: Array.from(
      { length: seconds >= 3600 ? Math.min(48, Math.floor((seconds - 600) / 1800)) : 0 },
      (_, i) => eventAt + (i + 1) * 1800000,
    ),
  };
}
// Group short adjacent cues to fit device limits. Each step uses distance,
// the power is averaged by time so resampling retains the original work.
export function pacingWorkout(snapshot) {
  const cues = snapshot.cues?.length ? snapshot.cues : snapshot.segments,
    steps = [];
  const stride = Math.ceil(cues.length / 50);
  let prior = 0;
  for (let i = 0; i < cues.length; i += stride) {
    const part = cues.slice(i, i + stride),
      end = Math.round(part.at(-1).endM);
    const duration = part.reduce((a, s) => a + s.timeS, 0);
    const watts = Math.round(part.reduce((a, s) => a + s.timeS * s.targetWatts, 0) / duration);
    if (!(duration > 0 && end > prior && watts >= 0 && watts < 3000))
      throw Error("This plan has a segment the device cannot use.");
    steps.push({
      name: watts ? watts + " W" : "Coast",
      metres: end - prior,
      from: watts / snapshot.options.ftpWatts,
      kind: watts ? "work" : "free",
    });
    prior = end;
  }
  return { name: "InFlite TT", sport: "ride", engine: "race-pacing", targetFtp: snapshot.options.ftpWatts, steps };
}

export function workerTask(data, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker("/api/fitness/time-trial/model", { type: "module" });
    const timer = setTimeout(() => finish(null, Error("The course took too long to calculate.")), 60000);
    const abort = () => finish(null, new DOMException("Cancelled", "AbortError"));
    function finish(value, error) {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      worker.terminate();
      if (error) reject(error);
      else resolve(value);
    }
    signal?.addEventListener("abort", abort, { once: true });
    worker.onerror = () => finish(null, Error("Reopen Race Centre with an active admin session."));
    worker.onmessage = ({ data: r }) => finish(r, r.error ? Error(r.error) : null);
    try {
      worker.postMessage(data);
    } catch (e) {
      finish(null, e);
    }
  });
}
export function courseImage(coords, bindPosition) {
  const box = h("div.f4-course");
  if (!coords?.length) return box;
  const track = geometry({ coords, start: coords[0] });
  const node = (tag, attrs) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const svg = node("svg", {
    viewBox: "0 0 300 300",
    role: "img",
    "aria-label": "Course outline with start and finish",
  });
  svg.append(
    node("path", {
      d: track.path,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 7,
      "stroke-linejoin": "round",
    }),
  );
  for (const [[cx, cy], fill, r] of [
    [track.positions[0], "currentColor", 13],
    [track.positions.at(-1), "white", 8],
  ]) {
    svg.append(node("circle", { cx, cy, fill, r, stroke: "currentColor", "stroke-width": 4 }));
  }
  if (bindPosition && track.metres > 0) {
    const marker = node("circle", {class:"tt-marker", r:13, fill:"var(--tint)", stroke:"var(--journal-paper)", "stroke-width":5});
    svg.append(marker);
    bindPosition(fraction => {
      const target = fraction * track.metres;
      let lo = 0, hi = track.distances.length - 1;
      while (hi - lo > 1) {
        const mid = (hi + lo) >> 1;
        if (track.distances[mid] <= target) lo = mid;
        else hi = mid;
      }
      const part = (target-track.distances[lo]) / (track.distances[hi]-track.distances[lo] || 1);
      const [x,y] = track.positions[lo], [endX,endY] = track.positions[hi];
      marker.setAttribute("cx", x + part * (endX-x));
      marker.setAttribute("cy", y + part * (endY-y));
    });
  }
  box.append(svg);
  if (!bindPosition && track.metres > 0 && coords.every((p) => Number.isFinite(p[2]))) {
    const heights = coords.map((p) => p[2]),
      lo = Math.min(...heights),
      hi = Math.max(...heights);
    const profile = node("svg", { viewBox: "0 0 300 70", role: "img", "aria-label": "Elevation along the course" });
    const points = heights
      .map(
        (z, i) =>
          ((300 * track.distances[i]) / track.metres).toFixed(1) +
          "," +
          (61 - (52 * (z - lo)) / Math.max(1, hi - lo)).toFixed(1),
      )
      .join(" ");
    profile.append(
      node("polygon", { points: "0,70 " + points + " 300,70", fill: "currentColor", opacity: 0.17 }),
      node("polyline", { points, fill: "none", stroke: "currentColor", "stroke-linejoin": "round", "stroke-width": 4 }),
    );
    box.append(profile);
  }
  return box;
}

const btn = (text, fn) => h("button.pill", { type: "button", text, onclick: fn });
const note = (text) => h("p.tt-sub", { text });
const line = (label, value) => h("div.f4-line", {}, h("span", { text: label }), h("b", { text: value }));
const field = (title, input) => h("label.tt-field", {}, h("span", { text: title }), input);
const option = (value, text) => h("option", { value, text });
const stamp = (t) =>
  new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const distance = (m, metric) => (m / (metric ? 1000 : 1609.344)).toFixed(1) + (metric ? " km" : " mi");
const select = (label) => h("select.field", { "aria-label": label });
const status = () => h("p.tt-sub", { role: "status" });
const details = (title, ...nodes) => h("details.tt-disclosure", {}, h("summary", { text: title }), nodes);
const input = (label, value, min, max, step) =>
  h("input.field", { type: "number", "aria-label": label, value, min, max, step, inputmode: "decimal" });

function preparation(snapshot) {
  const { eventAt, options, timeS } = snapshot;
  if (!eventAt) return null;
  const prep = startPlan(eventAt, timeS, options.ftpWatts);
  return details(
    "Warm-up and fuelling",
    line(stamp(prep.mealAt), "Familiar pre-race meal"),
    line(stamp(prep.warmAt), prep.warm + " min warm-up"),
    note(prep.blocks.map((b) => b.mins + " min at " + b.power + " W").join(" · ")),
    line(stamp(eventAt - 600000), "Roll to the start"),
    line(stamp(eventAt), "Start"),
    prep.feed.length
      ? prep.feed.map((t) => line(stamp(t), "Fuel and fluid check"))
      : note("For a short effort, arrive fuelled and have water available."),
    note("Practise your routine in training. Adjust for heat and what you tolerate."),
  );
}
function exportPlan(snapshot, current) {
  const msg = status(),
    source = select("Pacing workout source");
  source.append(option("saved", "Saved plan · " + timeText(snapshot.timeS)));
  let latest;
  const pick = field("Power targets", source);
  pick.hidden = true;
  const download = btn("Download pacing FIT", async () => {
    try {
      const updated = source.value === "weather";
      const plan = updated ? latest : snapshot;
      const { fitFromWorkout } = await import("./formats.js");
      if (!current()) return;
      const workout = pacingWorkout(plan);
      const url = URL.createObjectURL(new Blob([fitFromWorkout(workout)], { type: "application/octet-stream" }));
      const a = h("a", { href: url, download: updated ? "InFlite-TT-weather.fit" : "InFlite-TT.fit" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      msg.textContent =
        workout.steps.length + " distance steps · absolute watt targets. Check the imported steps before riding.";
    } catch (e) {
      msg.textContent = e.message;
    }
  });
  return {
    node: details(
      "Garmin and Wahoo",
      pick,
      note(
        "Structured workout for devices that support FIT distance steps with power targets. Import using your device’s supported file workflow.",
      ),
      download,
      msg,
    ),
    forecast(plan) {
      const first = !latest,
        prior = source.value;
      latest = plan;
      pick.hidden = false;
      source.options[1] = option("weather", "Latest forecast · " + timeText(plan.timeS));
      source.value = first ? "weather" : prior;
    },
  };
}
export function scenarios(snapshot, owner, current, signal) {
  const goal = h("input.field", {
    type: "text",
    value: snapshot.goalS ? timeText(snapshot.goalS) : "",
    placeholder: "22:00",
    maxlength: 10,
    "aria-label": "Target finish time",
  });
  const output = h("div"),
    msg = status(),
    list = select("Change to model"),
    buttons = h("div.f4-actions");
  list.append(
    option("drag", "Reduce CdA by 0.010 m²"),
    option("power", "Raise threshold by 10 W"),
    option("tyres", "Reduce Crr by 0.001"),
    option("mass", "Reduce kit by 1 kg"),
  );
  const bikes = new Map();
  raceItems(owner, "bike")
    .then((items) => {
      if (!current()) return;
      for (const { key, data } of items) {
        const id = "bike" + bikes.size;
        bikes.set(id, data);
        list.append(option(id, key[3]));
      }
    })
    .catch(() => {});
  const button = (caption, fn) =>
    btn(caption, async () => {
      if (!current()) return;
      for (const b of buttons.querySelectorAll("button")) b.disabled = true;
      msg.textContent = "Calculating…";
      try {
        const rows = await fn();
        if (current()) {
          output.replaceChildren(...rows);
          msg.textContent = "";
        }
      } catch (e) {
        if (current()) msg.textContent = e.message;
      } finally {
        for (const b of buttons.querySelectorAll("button")) b.disabled = false;
      }
    });
  const { options: o, coords } = snapshot;
  buttons.append(
    button("Compare", async () => {
      const label = list.selectedOptions[0].text;
      const selected = bikes.get(list.value);
      const patch = selected
        ? { cda: selected.cda, crr: selected.crr }
        : {
            drag: { cda: o.cda - 0.01 },
            power: {
              ftpWatts: o.ftpWatts + 10,
              ...(o.capacity ? { capacity: { ...o.capacity, cp: o.capacity.cp + 10 } } : {}),
            },
            tyres: { crr: o.crr - 0.001 },
            mass: { bikeKg: o.bikeKg - 1 },
          }[list.value];
      const { plan } = await workerTask({ coords, options: { ...o, ...patch } }, signal);
      return [
        line(label, timeText(plan.timeS)),
        line("Against prediction", signedTime(plan.timeS - snapshot.timeS)),
        note(
          selected
            ? "Applies the setup’s CdA and Crr. Total mass stays fixed."
            : "All other course and equipment assumptions stay fixed.",
        ),
      ];
    }),
    button("Estimate FTP", async () => {
      const target = asSeconds(goal.value);
      if (!target) throw Error("Enter a time such as 22:00 or 1:02:30.");
      const result = await workerTask({ action: "goal", coords, options: o, goal: target }, signal);
      return result.goal
        ? [
            line("FTP for " + timeText(target), result.goal.ftpWatts + " W"),
            note("FTP-only model, with the same course, conditions and position. This is an estimate."),
          ]
        : [note("Outside the model’s power range. Try a longer time.")];
    }),
    button("Standard distances", async () => {
      const { flats } = await workerTask({ action: "flats", options: o }, signal);
      return [
        note("Flat, still air, standing start"),
        ...flats.map((v, i) => line(["10 mi", "25 mi", "40 km", "50 mi"][i], timeText(v.timeS))),
      ];
    }),
  );
  return details(
    "Targets and equipment",
    snapshot.savedAt && note("Uses the original prediction and its saved conditions."),
    field("Compare a setup", list),
    field("Target finish · mm:ss or h:mm:ss", goal),
    buttons,
    msg,
    output,
  );
}

function aero({ recordings, loadRecording, profile, current, onEstimate }) {
  const rows = recordings()
    .filter((a) => a.sum?.avgPwr > 0)
    .sort((a, b) => b.start - a.start);
  const rides = select("Calibration ride"),
    speed = input("Wind speed in kilometres per hour", 0, 0, 108, 0.1),
    direction = input("Wind from", 0, 0, 360, 1),
    rho = input("Air density", 1.225, 0.8, 1.5, 0.001),
    msg = status(),
    out = h("div");
  for (const [i, a] of rows.entries()) rides.append(option(String(i), stamp(a.start) + " · " + a.name));
  const run = btn("Estimate CdA", async () => {
    const a = rows[+rides.value];
    const { riderKg, bikeKg, crr } = profile(),
      mass = riderKg + bikeKg;
    if (
      !a ||
      ![mass, crr].every(Number.isFinite) ||
      !speed.validity.valid ||
      !direction.validity.valid ||
      !rho.validity.valid
    ) {
      msg.textContent = "Check rider weight, bike weight, surface and wind.";
      return;
    }
    run.disabled = true;
    msg.textContent = "Checking steady sections…";
    out.replaceChildren();
    try {
      const full = await loadRecording(a);
      if (!current()) return;
      const result = estimateDrag(prepare(full), {
        mass,
        crr,
        density: rho.valueAsNumber,
        wind: speed.valueAsNumber / 3.6,
        from: direction.valueAsNumber,
      });
      if (!result)
        throw Error("Need at least five steady minutes with GPS, power, speed and elevation. Try a flatter solo ride.");
      msg.textContent =
        result.minutes + " steady minutes · " + (result.stable ? "consistent sample" : "limited consistency");
      out.append(
        line("Estimated CdA", result.cda.toFixed(3) + " m²"),
        line("Observed spread", result.low.toFixed(3) + "–" + result.high.toFixed(3)),
        note("Unmeasured wind, drafting and changes of position can distort the result."),
        btn("Use in this plan", () => {
          onEstimate(result.cda);
          msg.textContent = "Applied to the form. Generate a new plan to compare.";
          out.replaceChildren();
        }),
      );
    } catch (e) {
      if (current()) msg.textContent = e.message;
    } finally {
      run.disabled = false;
    }
  });
  return details(
    "Aerodynamic calibration",
    note(
      "Choose a solo ride in the same position. Enter the conditions on that day. Uses your rider and bike weight and rolling resistance below.",
    ),
    rows.length
      ? [
          field("Recorded ride", rides),
          h(
            "div.tt-fields",
            {},
            field("Wind · km/h", speed),
            field("From · degrees", direction),
            field("Air · kg/m³", rho),
          ),
          run,
          msg,
          out,
        ]
      : note("Import an outdoor ride with measured power to estimate drag."),
  );
}

export function raceCentre(context) {
  const { owner, current, metric, recordings, loadRecording, library, onSync } = context;
  const hero = h("div"),
    caption = h("h2", { text: "Saved races" }),
    switcher = select("Race to review"),
    host = h("section.card.glass.f4-races", { hidden: true }, caption, switcher, hero);
  let revision = 0,
    active,
    clockId,
    refreshId,
    controller;
  function stop() {
    controller?.abort();
    clearInterval(clockId);
    clearInterval(refreshId);
    revision++;
  }
  async function render(chosen) {
    stop();
    controller = new AbortController();
    const { signal } = controller,
      visit = revision;
    const live = () => visit === revision && current();
    const [races, results] = await Promise.all([raceItems(owner, "prediction"), raceItems(owner, "result")]);
    if (!live()) return;
    const now = Date.now();
    const upcoming = (r) => r.data.eventAt > now;
    races.sort((a, b) =>
      upcoming(a) !== upcoming(b)
        ? Number(upcoming(b)) - Number(upcoming(a))
        : upcoming(a)
          ? a.data.eventAt - b.data.eventAt
          : b.data.savedAt - a.data.savedAt,
    );
    host.hidden = !races.length;
    switcher.hidden = races.length < 2;
    if (!races.length) {
      switcher.replaceChildren();
      active = null;
      hero.replaceChildren();
      return;
    }
    const race = races.find((r) => r.data.savedAt === chosen) || races[0],
      s = race.data;
    active = s.savedAt;
    switcher.replaceChildren(
      ...races.map(({ key, data }) =>
        option(String(data.savedAt), key[4] + " · " + stamp(data.eventAt || data.savedAt)),
      ),
    );
    switcher.value = String(active);
    const event = s.eventAt,
      ready = h("small.f4-kicker"),
      forecast = status(),
      pred = h("strong.f4-time", { text: timeText(s.timeS) }),
      result = results.find((r) => r.key[3] === s.savedAt)?.data;
    const tick = () => {
      const t = (event - Date.now()) / 1000;
      ready.textContent = !event
        ? "Saved course"
        : t > 86400
          ? "In " + Math.ceil(t / 86400) + " days"
          : t > 0
            ? "Starts in " + timeText(t)
            : result
              ? "Race completed"
              : "Past start";
    };
    tick();
    if (event > Date.now())
      clockId = setInterval(() => {
        if (!live()) return stop();
        if (event <= Date.now()) {
          render(active).catch(fail);
          return;
        }
        if (!document.hidden && host.getClientRects().length) tick();
      }, 1000);
    const matched = races.filter((r) => sameCourse(r.data, s)).map((r) => r.data.savedAt);
    const pb = results
      .map((r) => r.data)
      .filter((r) => matched.includes(r.savedAt) && r.actual > 0 && r.savedAt !== s.savedAt)
      .sort((a, b) => a.actual - b.actual)[0];
    const captionTime = h("span.f4-caption", { text: "Predicted time" });
    const workout = exportPlan(s, live),
      paceInfo = h("div.f4-pace");
    const goalDelta = s.goalS
      ? line("Goal", timeText(s.goalS) + " · " + signedTime((result?.actual ?? s.timeS) - s.goalS))
      : null;
    function pace(plan) {
      const weighted = plan.segments.reduce((n, step) => n + step.timeS * step.targetWatts, 0);
      const watts = weighted / plan.timeS;
      const speed = (plan.distanceM / plan.timeS) * (metric ? 3.6 : 2.236936);
      paceInfo.replaceChildren(
        line("Target speed", speed.toFixed(1) + (metric ? " km/h" : " mph")),
        line("Average power", Math.round(watts) + " W"),
      );
      if (goalDelta && !result)
        goalDelta.lastElementChild.textContent = timeText(s.goalS) + " · " + signedTime(plan.timeS - s.goalS);
    }
    pace(s);
    const stats = h(
      "div.f4-stats",
      {},
      s.options.wind && line("Saved estimate", timeText(s.timeS)),
      goalDelta,
      pb && line("Previous best", timeText(pb.actual)),
      result && line("Recorded", timeText(result.actual) + " · " + signedTime(result.actual - s.timeS)),
      line("Course", distance(s.distanceM, metric)),
    );
    const actions = h(
      "div.f4-actions",
      {},
      btn("Open prediction", () => library.openSaved(race.key)),
      btn("Reuse course", () => {
        if (live()) context.reuse({ name: race.key[4], coords: s.coords, start: s.coords[0], metres: s.distanceM }, s.timeS);
      }),
    );
    if (context.onRaceQuestion) {
      const ask = btn("Ask Hive", async () => {
        ask.disabled = true;
        try {
          const result = await context.onRaceQuestion();
          if (live() && !result?.ok)
            question.textContent = result?.error || "Open Hive when your current draft is ready.";
        } catch {
          if (live()) question.textContent = "Couldn’t open Hive. Try again when connected.";
        } finally {
          ask.disabled = false;
        }
      });
      const question = status();
      actions.append(ask, question);
    }
    hero.replaceChildren(
      h(
        "div.f4-racehero",
        {},
        h("div", {}, ready, h("h3", { text: race.key[4] }), captionTime, pred, event && note(stamp(event))),
        courseImage(s.coords),
        paceInfo,
      ),
      stats,
      forecast,
      actions,
    );
    let busy = false;
    const update = async () => {
      if (
        !live() ||
        busy ||
        document.hidden ||
        !host.isConnected ||
        !host.getClientRects().length ||
        event <= Date.now()
      )
        return;
      if (event > Date.now() + 7 * 86400000) {
        forecast.textContent = "Forecast available within seven days of the start.";
        return;
      }
      busy = true;
      forecast.textContent = "Updating wind along the course…";
      try {
        const response = await fetch("/api/fitness/time-trial/wind", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...forecastLocations(geometry({ coords: s.coords, start: s.coords[0], metres: s.distanceM })),
            start: event,
          }),
        });
        const wind = await response.json();
        if (!response.ok || wind.start !== event) throw Error("No current forecast. Showing the last estimate.");
        const { plan } = await workerTask({ coords: s.coords, options: { ...s.options, wind } }, signal);
        if (!live()) return;
        pred.textContent = timeText(plan.timeS);
        captionTime.textContent = "Wind-adjusted time";
        pace(plan);
        workout.forecast({ ...plan, options: s.options });
        forecast.textContent =
          "Forecast at " +
          stamp(Date.now()) +
          " · " +
          signedTime(plan.timeS - s.timeS) +
          " against the saved estimate.";
      } catch {
        if (live()) forecast.textContent = "Forecast unavailable. Last estimate retained.";
      } finally {
        busy = false;
      }
    };
    if (event > now && s.options.wind) {
      actions.append(btn("Refresh wind", update));
      refreshId = setInterval(update, 30 * 60000);
      setTimeout(update, 250);
    }
    if (event && event <= now && !result) {
      const matchStatus = status();
      const match = async () => {
        if (!live() || busy) return;
        busy = true;
        try {
          const possible = recordings()
            .filter(
              (a) =>
                a.start >= event - 3 * 3600000 &&
                a.start <= event + 2 * 3600000 &&
                (!a.sum?.dist || a.sum.dist >= s.distanceM * 0.9),
            )
            .sort((a, b) => Math.abs(event - a.start) - Math.abs(event - b.start));
          matchStatus.textContent = "Looking for a matching ride…";
          const matches = [];
          for (const a of possible.slice(0, 5)) {
            if (!live()) return;
            try {
              const ride = await loadRecording(a);
              if (!live()) return;
              const { review } = await workerTask(
                { action: "review", activity: { sport: "ride", start: ride.start, s: ride.s }, snapshot: s },
                signal,
              );
              if (Math.abs(review.raceStart - event) < 3600000) matches.push({ review, a });
            } catch (e) {
              if (e.name === "AbortError") return;
            }
          }
          if (!live()) return;
          if (matches.length !== 1 || possible.length > 5) {
            matchStatus.textContent = matches.length
              ? "Multiple possible matches. Choose a FIT recording in Open prediction."
              : "No matching recording yet. Sync your ride or compare a FIT file.";
            return;
          }
          await library.match(s, matches[0].review);
          if (live()) render(active).catch(fail);
        } finally {
          busy = false;
        }
      };
      actions.append(btn("Check activities", () => match().catch(fail)));
      hero.append(matchStatus);
      match().catch(fail);
    }
    hero.append(preparation(s) || "", scenarios(s, owner, live, signal), workout.node);
  }
  function fail() {
    if (!current()) return;
    host.hidden = false;
    switcher.hidden = true;
    hero.replaceChildren(
      note("Couldn’t open the race library."),
      btn("Try again", () => render().catch(fail)),
    );
  }
  const reload = () => render(active).catch(fail);
  const sync = syncPanel(owner, current, async () => {
    await onSync();
    await reload();
  });
  switcher.onchange = () => render(Number(switcher.value)).catch(fail);
  const onSave = (e) => {
    if (e.detail.owner === owner) render(e.detail.at).catch(fail);
  };
  window.addEventListener("fx-race-entry", onSave);
  reload();
  return {
    host, tools: [sync.node, aero(context)],
    dispose() {
      stop();
      sync.dispose();
      window.removeEventListener("fx-race-entry", onSave);
    },
  };
}
