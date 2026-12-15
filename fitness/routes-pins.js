// A draft belongs to this Routes instance and its signed-in owner. Only a
// successful route matching the current draft can enter review or be saved.
import { routePlaces } from "./routes-account.js";
import { icon } from "./ui.js";
import { MAX_ROUTE_PINS, RIDE_TYPES, estimate, geometry, metresBetween, pointOK, profile, routeLabel } from "./routes-geometry.js";

const loadMap = async (...args) => (await import("./routes-pin-map.js")).mountPinMap(...args);
const pointName = index => index === 0 ? "Start" : "Pin " + index;
const coordsText = p => p[1].toFixed(5) + ", " + p[0].toFixed(5);
const sameDraft = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function draftFrom(route) {
  return {
    mode: "pins",
    start: route?.start?.slice(0, 2) || null,
    pins: route?.pins?.map(p => p.slice()) || [],
    returnToStart: route?.returnToStart === true,
    surface: route?.surface || "road",
    roadPreference: route?.roadPreference || "main",
    avoidUnpaved: route?.avoidUnpaved !== false,
  };
}

// One distance-based profile for the draft. Only rebuild its path when the router
// returns new geometry. Keyboard and pointer selection use the same checkpoints.
function checkpointProfile(e, svg, km, up, choose) {
  const panel = e("section", "card glass fr-pin-profile");
  const header = e("header", "fr-pin-section-head"), readout = e("span", "fr-pin-count");
  header.append(e("h3", "", "Elevation"), readout);
  const chart = svg("svg", { viewBox: "0 0 600 120", preserveAspectRatio: "none", class: "fr-pin-chart",
    role: "slider", tabindex: 0, "aria-label": "Select a checkpoint on the elevation profile", "aria-valuemin": 0 });
  const fill = svg("path", { class: "fr-profile-area" }), line = svg("path", { class: "fr-profile-line" });
  const selection = svg("rect", { class: "fr-pin-profile-leg", y: 0, height: 120 });
  const cursor = svg("line", { class: "fr-profile-cursor", y1: 0, y2: 120 });
  const ticks = svg("g", { class: "fr-pin-profile-ticks" });
  const empty = e("p", "fr-demo-foot", "Elevation data is unavailable for this route.");
  chart.append(fill, selection, line, ticks, cursor);
  panel.append(header, chart, empty);
  let current = null, stops = [], selected = 0;
  chart.onkeydown = event => {
    const next = { ArrowLeft: selected - 1, ArrowDown: selected - 1, ArrowRight: selected + 1,
      ArrowUp: selected + 1, Home: 0, End: stops.length - 1 }[event.key];
    if (next == null) return;
    event.preventDefault();
    choose(Math.max(0, Math.min(stops.length - 1, next)));
  };
  chart.onclick = event => {
    const bounds = chart.getBoundingClientRect();
    if (!bounds.width || !stops.length) return;
    const x = (event.clientX - bounds.left) / bounds.width * 600;
    let nearest = 0;
    for (let i = 1; i < stops.length; i++) if (Math.abs(stops[i].x - x) < Math.abs(stops[nearest].x - x)) nearest = i;
    choose(nearest);
  };
  function draw(route, index) {
    panel.hidden = !route;
    if (!route) { current = null; return; }
    chart.toggleAttribute("hidden", !route.elevation);
    empty.hidden = !!route.elevation;
    if (!route.elevation) { current = null; readout.textContent = ""; return; }
    if (current !== route) {
      const shape = geometry(route), p = profile(route);
      const indices = [0, ...route.pinIndices];
      if (route.returnToStart) indices.push(route.coords.length - 1);
      stops = indices.map(i => ({ x: shape.distances[i] / shape.metres * 600, distance: shape.distances[i], elevation: route.coords[i][2] }));
      line.setAttribute("d", p.path);
      fill.setAttribute("d", p.path + " L600,120 L0,120 Z");
      ticks.replaceChildren(...stops.map(({x}) => svg("line", { x1: x, x2: x, y1: 106, y2: 120 })));
      chart.setAttribute("aria-valuemax", String(stops.length - 1));
      current = route;
    }
    selected = index;
    const stop = stops[index], from = stops[Math.max(0, index - 1)].x;
    const label = index > route.pins.length ? "Finish" : pointName(index);
    readout.textContent = label + " · " + km(stop.distance) + " · " + up(stop.elevation);
    chart.setAttribute("aria-valuenow", String(index));
    chart.setAttribute("aria-valuetext", readout.textContent);
    cursor.setAttribute("x1", stop.x); cursor.setAttribute("x2", stop.x);
    selection.setAttribute("x", from); selection.setAttribute("width", stop.x - from);
  }
  return { panel, draw };
}

export function createPinPlanner({ e, svg, outline, owner, alive, generate, pinMap = loadMap, light, km, up, duration, speed, onSocial, onReview }) {
  let draft = draftFrom(null), confirmed = null, confirmedDraft = null;
  let release = null, selected = 0, previous = null;
  const emptyCoordinates = [];
  function restore(route) {
    if (!sameDraft(draft, draftFrom(route))) { previous = null; selected = 0; }
    draft = draftFrom(route);
    confirmed = route;
    confirmedDraft = draft;
  }
  function mount(parent) {
    release?.();
    const life = new AbortController();
    const current = () => !life.signal.aborted && alive() && parent.isConnected;
    let request = null, timer = null, gpsTurn = 0, locating = false;
    let map = null, mapLife = null, pendingCenter = null, editing = null;
    let expanded = false;
    let routing = false, routeError = "", errorField = "", inputMessage = "", showEditor = null;
    const resolved = () => confirmed && sameDraft(draft, confirmedDraft) ? confirmed : null;
    const model = () => {
      const route = resolved();
      const snaps = route ? [route.coords[0], ...route.pinIndices.map(i => route.coords[i])] : [];
      const indices = route ? [0, ...route.pinIndices, ...(route.returnToStart ? [route.coords.length - 1] : [])] : [];
      return { start: draft.start, pins: draft.pins, coords: route?.coords || emptyCoordinates, snaps, selected: selected > draft.pins.length ? 0 : selected,
        legStart: indices[Math.max(0, selected - 1)], legEnd: indices[selected] };
    };
    function button(text, action, cls = "pill") {
      const b = e("button", cls, text);
      b.type = "button";
      b.onclick = () => { if (current()) action(); };
      return b;
    }
    function namedButton(text, action, iconName) {
      const b = button(text, action, "fr-pin-action");
      if (iconName) b.prepend(icon(iconName, 15));
      return b;
    }
    const layout = e("div", "fr-pin-layout"), mapCard = e("section", "card glass fr-pin-main");
    const mapHead = e("header", "fr-pin-head"), title = e("h2", "", "Plan a ride"), hint = e("p", "fr-pin-hint");
    const search = e("form","fr-place-search"), field = e("input"), placeResults = e("div","fr-place-results");
    const lookup = e("button");
    field.type = "search"; field.placeholder = "Search UK towns"; field.maxLength = 60;
    field.required = true; field.minLength = 2;
    field.setAttribute("aria-label","Search UK towns");
    lookup.type = "submit"; lookup.setAttribute("aria-label","Search map"); lookup.append(icon("lookup",20));
    search.append(lookup,field);
    if (onSocial) {
      const saved = button("Saved",onSocial,"fr-place-saved");
      saved.setAttribute("aria-label","Saved Fitness + routes");
      saved.prepend(icon("bookmark",18));
      search.append(saved);
    }
    placeResults.setAttribute("aria-live","polite");
    let placeRequest;
    const clearPlaces = () => {
      placeRequest?.abort(); placeResults.replaceChildren(); search.removeAttribute("aria-busy");
    };
    field.oninput = clearPlaces;
    search.onsubmit = async event => {
      event.preventDefault();
      if (!current()) return;
      clearPlaces();
      const name = field.value.trim();
      if (name.length < 2) return;
      placeRequest = new AbortController();
      const {signal} = placeRequest;
      search.setAttribute("aria-busy","true");
      placeResults.textContent="Searching…";
      try {
        const places = await routePlaces(name,owner,signal);
        if (!current() || signal.aborted) return;
        placeResults.replaceChildren(...places.filter(item=>pointOK(item.point)).map(({label,point})=>{
          const pick=button(label,()=>{
            if (!place(point,editing)) return;
            center(point); field.value=""; clearPlaces(); field.focus({preventScroll:true});
          },"fr-place");
          pick.prepend(icon("pin",18));
          return pick;
        }));
        if (!placeResults.children.length) placeResults.textContent="No match. Try another UK town.";
        else placeResults.prepend(e("small","",editing!==null?"Move "+pointName(editing):draft.start?"Add a pin":"Set start"));
        placeResults.append(e("small","","Places · Open-Meteo / GeoNames"));
      } catch(err) {
        if (current() && !signal.aborted) placeResults.textContent = err.message;
      } finally {
        if(!signal.aborted)search.removeAttribute("aria-busy");
      }
    };
    mapHead.append(search, placeResults);
    const frame = e("div", "fr-pin-frame"), canvas = e("div", "fr-pin-map"), mapFallback = e("div", "fr-pin-map-state");
    canvas.setAttribute("aria-label", "Cycling route map");
    const outlineHost = e("div", "fr-pin-fallback-outline");
    let drawnOutline = null, outlineCursor = null;
    const mapStatus = e("span"), retryMap = button("Retry map", startMap);
    mapStatus.setAttribute("role", "status"); mapFallback.append(outlineHost, mapStatus, retryMap); frame.append(canvas, mapFallback);
    const mapActions = e("div", "fr-pin-tools");
    const gps = button("Use current location", locate), fit = button("Fit route", () => map?.fit());
    mapActions.append(gps, fit);
    const coordinateEntry = e("details", "fr-pin-disclosure"), coordToggle = e("summary", "", "Enter coordinates");
    const form = e("form", "fr-pin-coordinates"), lat = coordinateInput("Latitude", -85, 85), lon = coordinateInput("Longitude", -180, 180);
    function coordinateInput(label, min, max) {
      const field = e("label"), input = e("input");
      field.append(e("span", "", label), input);
      input.type = "number"; input.step = "any"; input.required = true;
      input.inputMode = "decimal"; input.min = min; input.max = max;
      form.append(field);
      return input;
    }
    const add = e("button", "pill", "Add point"); add.type = "submit";
    form.append(add);
    form.onsubmit = ev => {
      ev.preventDefault();
      if (!current() || !form.reportValidity()) return;
      const point = [lon.valueAsNumber, lat.valueAsNumber];
      if (place(point, editing)) { center(point); form.reset(); }
    };
    coordinateEntry.append(coordToggle, form);
    const editCancel = button("Cancel move", () => {
      editing = null; inputMessage = ""; form.reset(); render();
    }, "link fr-pin-cancel");
    const description = e("div","fr-pin-description");
    description.append(title,hint);
    mapCard.append(mapHead, frame, mapActions, description, editCancel);
    const tools = e("section", "card glass fr-pin-entry");
    tools.append(coordinateEntry);

    const side = e("div", "fr-pin-side"), stops = e("section", "card glass fr-pin-stops");
    const stopHead = e("header", "fr-pin-section-head"), count = e("span", "fr-pin-count");
    const toggleStops = button("Show all stops", () => { expanded = !expanded; render(); }, "link fr-pin-list-toggle");
    stopHead.append(e("h3", "", "Checkpoints"), count, toggleStops);
    const list = e("ol", "fr-pin-list");
    function switchTrack(input) {
      const wrap = e("span", "fr-road-switch"), track = e("span", "fr-road-track");
      track.setAttribute("aria-hidden", "true");
      wrap.append(input, track);
      return wrap;
    }
    const returnField = e("label", "fr-pin-return"), round = e("input");
    round.type = "checkbox"; round.onchange = () => change({ returnToStart: round.checked });
    returnField.append(e("span", "", "Return to start"), switchTrack(round));
    stops.append(stopHead, list);

    const preferences = e("details", "card glass fr-pin-preferences");
    const prefTitle = e("summary", "", "Ride preferences"), prefFields = e("div", "fr-pin-fields");
    function selectField(label, choices, key) {
      const field = e("label"), input = e("select");
      for (const [value, text] of choices) {
        const option = e("option", "", text); option.value = value; input.append(option);
      }
      input.onchange = () => change({ [key]: input.value });
      field.append(e("span", "", label), input); prefFields.append(field);
      return input;
    }
    const ride = selectField("Ride type", RIDE_TYPES.map(r => [r, routeLabel(r)]), "surface");
    const roads = selectField("Roads", [["main", "Main roads"], ["quiet", "Quiet lanes"]], "roadPreference");
    const pavedLabel = e("label", "fr-pin-return"), paved = e("input");
    paved.type = "checkbox"; paved.onchange = () => change({ avoidUnpaved: paved.checked });
    pavedLabel.append(e("span", "", "Avoid unpaved roads"), switchTrack(paved));
    prefFields.append(pavedLabel); preferences.append(prefTitle, prefFields);

    const results = e("div", "fr-pin-results");
    const summary = e("dl", "fr-pin-summary"), values = ["Distance", "Ascent", "Est. time"].map(label => {
      const item = e("div"), value = e("dd");
      item.append(e("dt", "", label), value); summary.append(item); return value;
    });
    const feedback = e("p", "fr-pin-feedback");
    feedback.setAttribute("role", "status");
    const review = button("Review route", () => { const r = resolved(); if (r) onReview(r); }, "btn");
    const retry = button("Retry route", () => schedule(0));
    function restoreDraft(value, index) {
      gpsTurn++; locating = false;
      draft = value; selected = index; previous = null;
      editing = null; showEditor = null; inputMessage = ""; form.reset(); schedule();
    }
    const restoreRoute = button("Restore previous route", () => {
      restoreDraft(confirmedDraft, Math.min(selected, confirmedDraft.pins.length));
      map?.fit();
    });
    const undo = button("Undo move", () => {
      if (!previous) return;
      confirmed = previous.route; confirmedDraft = previous.confirmedDraft;
      restoreDraft(previous.draft, previous.index);
      revealSelection();
    }, "link fr-pin-undo");
    const movePin = button("Move pin", () => {
      const point = pointAt(selected);
      if (point && selected <= draft.pins.length) editPoint(selected, point);
    }, "link");
    const editBar = e("div", "fr-pin-editbar");
    editBar.append(movePin, undo);
    results.append(summary, feedback, retry, restoreRoute, review);
    stops.append(editBar, returnField, results);
    const elevation = checkpointProfile(e, svg, km, up, index => select(index, true));
    side.append(stops, preferences, tools); layout.append(mapCard, side, elevation.panel); parent.append(layout);

    function pointAt(index) {
      return index === 0 || (draft.returnToStart && index === draft.pins.length + 1) ? draft.start : draft.pins[index - 1];
    }
    function revealSelection() {
      const point = pointAt(selected);
      if (point) map?.reveal?.(point);
    }
    function select(index, reveal) {
      if (!pointAt(index)) return;
      if (selected !== index) { editing = null; inputMessage = ""; showEditor = null; form.reset(); }
      selected = index;
      render(); map?.update(model());
      if (reveal) revealSelection();
    }

    function center(point) {
      if (map) map.center(point); else pendingCenter = point;
    }
    function place(point, index) {
      if (!current()) return false;
      if (!pointOK(point)) { inputMessage = "Enter a valid latitude and longitude."; render(); return false; }
      if (index === null && !draft.start) index = 0;
      if (index === null && draft.pins.length >= MAX_ROUTE_PINS) {
        inputMessage = "You have eight pins. Move or remove a pin to continue."; render(); return false;
      }
      if (index !== null && (!Number.isInteger(index) || index < 0 || index > draft.pins.length)) return false;
      const p = point.slice(0, 2).map(x => +x.toFixed(6));
      const oldPoint = index == null ? null : pointAt(index);
      const moved = oldPoint && (p[0] !== oldPoint[0] || p[1] !== oldPoint[1]);
      const beforeMove = moved ? { draft, index, route: confirmed, confirmedDraft } : null;
      selected = index ?? draft.pins.length + 1;
      editing = null; showEditor = null;
      if (index === 0) change({ start: p });
      else {
        const pins = draft.pins.slice();
        pins[index === null ? pins.length : index - 1] = p;
        change({ pins });
      }
      if (beforeMove) { previous = beforeMove; render(); }
      return true;
    }
    function change(fields) {
      if (!current()) return;
      gpsTurn++; locating = false; inputMessage = "";
      previous = null;
      draft = { ...draft, ...fields };
      if (!pointAt(selected)) selected = draft.start ? 0 : (draft.pins.length ? 1 : 0);
      schedule();
    }
    function locate() {
      const geolocation = parent.ownerDocument.defaultView.navigator.geolocation;
      const turn = ++gpsTurn;
      const failed = err => {
        if (!current() || turn !== gpsTurn) return;
        locating = false;
        inputMessage = err?.code === 1 ? "Location access is off. Tap the map to choose your start." : "Couldn’t locate you. Tap the map to choose your start.";
        render();
      };
      if (!geolocation) { failed(); return; }
      locating = true; inputMessage = ""; render();
      try {
        geolocation.getCurrentPosition(pos => {
          if (!current() || turn !== gpsTurn) return;
          const p = [pos.coords.longitude, pos.coords.latitude];
          if (!pointOK(p) || !Number.isFinite(pos.coords.accuracy) || pos.coords.accuracy > 200) { failed(); return; }
          if (place(p, 0)) center(p);
        }, failed, { timeout: 15000, maximumAge: 30000, enableHighAccuracy: true });
      } catch { failed(); }
    }

    function schedule(delay = 400) {
      clearTimeout(timer); request?.abort(); request = null;
      routeError = ""; errorField = "";
      routing = !!draft.start && !!draft.pins.length && !resolved();
      render(); map?.update(model());
      if (!routing) return;
      const next = draft, controller = new AbortController();
      request = controller;
      timer = setTimeout(async () => {
        try {
          const [route] = await generate(next, { owner, signal: controller.signal });
          if (!current() || controller.signal.aborted || draft !== next) return;
          if (!route || route.source !== "map-pins") throw Error("A cycling route could not be found through these pins.");
          confirmed = route; confirmedDraft = next;
        } catch (err) {
          if (!current() || controller.signal.aborted) return;
          routeError = err?.message || "Couldn’t calculate the route. Move a pin or try again.";
          errorField = err?.field || "";
        } finally {
          if (current() && request === controller) {
            request = null; routing = false; render(); map?.update(model());
          }
        }
      }, delay);
    }

    function startMap() {
      mapLife?.abort(); map?.destroy(); map = null;
      const controller = new AbortController();
      mapLife = controller;
      const liveMap = () => current() && !controller.signal.aborted;
      canvas.replaceChildren();
      mapStatus.textContent = "Loading map…"; mapFallback.hidden = false; retryMap.hidden = true; outlineHost.hidden = true;
      function unavailable() {
        if (!liveMap()) return;
        controller.abort(); map = null;
        mapStatus.textContent = "Street map unavailable. You can still enter coordinates.";
        retryMap.hidden = false; mapFallback.hidden = false; coordinateEntry.open = true; render();
      }
      Promise.resolve().then(() => {
        if (!liveMap()) return null;
        return pinMap(canvas, {
          ...model(), light: typeof light === "function" ? light() : !!light, signal: controller.signal,
          onTap: point => {
            if (!liveMap()) return;
            const choosingStart = !draft.start;
            if (place(point, editing) && choosingStart) center(point);
          },
          onSelect: index => { if (liveMap()) select(index, false); },
          onMove: (index, point) => { if (liveMap()) place(point, index); },
          onReady: () => { if (liveMap()) mapFallback.hidden = true; },
          onError: unavailable,
        });
      }).then(result => {
        if (!result) return;
        if (!liveMap()) { result.destroy(); return; }
        map = result; map.update(model());
        if (pendingCenter) { map.center(pendingCenter); pendingCenter = null; }
        render();
      }).catch(unavailable);
    }

    function editPoint(index, point) {
      selected = index; editing = index; showEditor = null; inputMessage = "";
      lat.value = String(point[1]); lon.value = String(point[0]); center(point); render();
      if (coordinateEntry.open) lat.focus();
      else {
        mapCard.scrollIntoView({ block: "nearest" });
        const target = canvas.querySelector("canvas") || hint;
        if (target === hint) hint.tabIndex = -1;
        target.focus({ preventScroll: true });
      }
      map?.update(model());
    }
    function shift(index, step) {
      const pins = draft.pins.slice(), from = index - 1, to = from + step;
      if (from < 0 || to < 0 || to >= pins.length) return;
      [pins[from], pins[to]] = [pins[to], pins[from]];
      selected = to + 1; showEditor = selected; editing = null; change({ pins });
      list.querySelector('[data-pin-row="' + (to + 1) + '"] summary')?.focus({preventScroll:true});
    }
    function remove(index) {
      selected = index === 0 ? (draft.pins.length ? 1 : 0) : Math.min(index, draft.pins.length - 1);
      editing = null; showEditor = null;
      if (index === 0) change({ start: null });
      else change({ pins: draft.pins.filter((_, i) => i !== index - 1) });
      (list.querySelector('[data-pin-row="' + Math.min(index, draft.pins.length) + '"] summary') || gps).focus({preventScroll:true});
    }
    let lastListKey = "";
    function updateList(r) {
      const key = JSON.stringify([draft.start, draft.pins, draft.returnToStart, r?.id, errorField, editing, showEditor, r?.metres]);
      if (lastListKey === key) return;
      lastListKey = key;
      const hasFocus = list.contains(parent.ownerDocument.activeElement);
      const focusIndex = hasFocus && parent.ownerDocument.activeElement.closest("[data-pin-row]")?.dataset.pinRow;
      list.replaceChildren();
      const distances = r ? geometry(r).distances : null;
      const points = [draft.start, ...draft.pins];
      points.forEach((point, index) => {
        if (!point) return;
        const name = pointName(index), last = index === points.length - 1 && !draft.returnToStart;
        const row = e("li"); row.dataset.pinRow = index;
        const options = e("details"), top = e("summary"), badge = e("span", "fr-pin-badge", index || "S"), copy = e("span", "fr-pin-stop-copy");
        options.open = showEditor === index;
        top.setAttribute("aria-label", "Edit " + name);
        badge.setAttribute("aria-hidden", "true");
        const routeIndex = index === 0 ? 0 : r?.pinIndices?.[index - 1];
        const arrival = r?.coords?.[routeIndex];
        const offset = arrival && Math.round(metresBetween(point, arrival));
        const sub = distances && arrival ? (index === 0 ? "Departure" : km(distances[routeIndex]) + " into ride") + (offset > 15 ? " · " + up(offset) + " from pin" : "") : coordsText(point);
        copy.append(e("b", "", name + (index > 0 && last ? " · Finish" : "")), e("small", "", sub));
        top.append(badge, copy, icon("chev", 15));
        const actions = e("div", "fr-pin-row-actions");
        function action(short, label, fn, glyph) {
          const b = namedButton(short, fn, glyph); b.setAttribute("aria-label", label); actions.append(b); return b;
        }
        action("Move", "Move " + name + " on map", () => editPoint(index, point), "edit");
        if (index > 0 && draft.pins.length > 1) {
          action("Earlier", "Move " + name + " earlier", () => shift(index, -1)).disabled = index === 1;
          action("Later", "Move " + name + " later", () => shift(index, 1)).disabled = index === draft.pins.length;
        }
        action("Remove", "Remove " + name, () => remove(index), "trash");
        options.ontoggle = () => {
          if (!options.isConnected) return;
          if (options.open) {
            showEditor = index;
            for (const other of list.querySelectorAll("details[open]")) if (other !== options) other.open = false;
            if (selected !== index) {
              selected = index; editing = null; form.reset(); inputMessage = "";
              render(); map?.update(model()); revealSelection();
            }
          } else if (showEditor === index) showEditor = null;
        };
        if (errorField === (index === 0 ? "start" : "pins." + (index - 1))) row.dataset.invalid = "true";
        options.append(top, actions); row.append(options); list.append(row);
      });
      if (draft.returnToStart && draft.start && draft.pins.length) {
        const row = e("li"), index = draft.pins.length + 1;
        row.dataset.pinRow = index;
        const finish = button("Return to start", () => select(index, true), "fr-pin-finish");
        finish.prepend(e("span", "fr-pin-badge", "F"));
        if (r) finish.append(e("small", "", km(r.metres)));
        row.append(finish); list.append(row);
      }
      if (focusIndex !== false && focusIndex !== undefined) list.querySelector('[data-pin-row="' + focusIndex + '"] summary')?.focus({preventScroll:true});
    }

    function refreshSelection(r) {
      for (const row of list.children) {
        const active = Number(row.dataset.pinRow) === selected;
        row.dataset.selected = String(active);
        (row.querySelector("summary") || row.querySelector("button")).setAttribute("aria-current", active ? "step" : "false");
      }
      movePin.hidden = !pointAt(selected) || selected > draft.pins.length || editing !== null;
      undo.hidden = !previous;
      elevation.draw(r, selected);
      const fallbackRoute = !retryMap.hidden ? r : null;
      outlineHost.hidden = !fallbackRoute;
      if (drawnOutline !== fallbackRoute) {
        drawnOutline = fallbackRoute;
        outlineHost.replaceChildren();
        if (fallbackRoute) {
          const drawing = outline(r);
          outlineCursor = svg("circle", { class: "fr-pin-outline-cursor", r: 12 });
          drawing.append(outlineCursor); outlineHost.append(drawing);
        }
      }
      if (fallbackRoute) {
        const i = selected === 0 ? 0 : r.pinIndices[selected - 1] ?? r.coords.length - 1;
        const [x, y] = geometry(r).positions[i];
        outlineCursor.setAttribute("cx", x); outlineCursor.setAttribute("cy", y);
        mapStatus.textContent = "Route outline · Street map unavailable.";
      } else if (!retryMap.hidden) mapStatus.textContent = "Street map unavailable. You can still enter coordinates.";
    }
    function render() {
      const r = resolved(), n = draft.pins.length;
      title.textContent = r?.name || "Plan a ride";
      hint.textContent = editing !== null ? "Tap a new position for " + pointName(editing).toLowerCase() + " or enter its coordinates." :
        !draft.start ? "Tap the map to set your start, or search for a town." :
        !n ? "Tap the map to add your first destination." :
        n === MAX_ROUTE_PINS ? "All eight pins are placed. Drag a pin to adjust it." :
        "Tap to add another stop. Drag a pin to move it.";
      count.textContent = n + (n === 1 ? " pin" : " pins");
      toggleStops.hidden = n + Number(!!draft.start) < 2;
      toggleStops.textContent = expanded ? "Show selected" : "Show all stops";
      toggleStops.setAttribute("aria-expanded", String(expanded));
      stops.dataset.expanded = String(expanded);
      layout.dataset.moving = String(editing !== null);
      editCancel.hidden = editing === null;
      add.textContent = editing === null ? "Add point" : "Move point";
      add.disabled = !!draft.start && n >= MAX_ROUTE_PINS && editing === null;
      gps.disabled = locating; gps.textContent = locating ? "Finding location…" : "Use current location";
      fit.disabled = !map || (!draft.start && !n);
      round.checked = draft.returnToStart; paved.checked = draft.avoidUnpaved;
      ride.value = draft.surface; roads.value = draft.roadPreference;
      roads.parentNode.hidden = pavedLabel.hidden = draft.surface !== "road";
      list.hidden = !draft.start && !n;
      updateList(r); refreshSelection(r);
      summary.hidden = !r;
      if (r) {
        values[0].textContent = km(r.metres);
        values[1].textContent = r.ascent == null ? "—" : up(r.ascent);
        values[2].textContent = duration(estimate(r, speed));
      }
      feedback.textContent = [inputMessage, routeError || (routing ? "Calculating cycling route…" : "")].filter(Boolean).join(" ");
      retry.hidden = !routeError; restoreRoute.hidden = !routeError || !confirmedDraft;
      review.disabled = !r;
      results.hidden = !n && !inputMessage;
      stops.hidden = !draft.start && !n && !inputMessage;
    }
    release = () => {
      placeRequest?.abort(); life.abort(); gpsTurn++; clearTimeout(timer); request?.abort(); mapLife?.abort(); map?.destroy();
      release = null;
    };
    schedule(); startMap();
  }
  return { mount, restore, hide: () => release?.() };
}
