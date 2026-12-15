// Live Routes uses Fitness's own surfaces and controls. No sample geometry or forecast.
import { icon, sportIcon } from "./ui.js";
import { geometry, profile, estimate, toGPX, pointOK, RIDE_TYPES, routeLabel } from "./routes-geometry.js";
import { createPinPlanner } from "./routes-pins.js";
import { generateRoutes, readRoutePlan, saveRoutePlan } from "./routes-account.js";

const rideOptions = RIDE_TYPES.map(type => [type, routeLabel(type)]);
const terrainDescriptions = {
  gravel: "Firm unpaved tracks and gravel, linked by quieter roads.",
  mtb: "Off-road trails and tracks, with roads between them.",
};

function createLiveRoutes(root, opts = {}) {
  const doc = root.ownerDocument, owner = opts.owner, metric = opts.metric !== false, speed = opts.speed || 22;
  const e = (t, c, text) => {
    const n = doc.createElement(t);
    if (c) n.className = c;
    if (text != null) n.textContent = text;
    return n;
  };
  const svg = (t, attrs) => {
    const n = doc.createElementNS("http://www.w3.org/2000/svg", t);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };
  const alive = () => !dead && root.isConnected && opts.current?.() !== false;
  const km = (m) => `${(m / (metric ? 1e3 : 1609.344)).toFixed(1)} ${metric ? "km" : "mi"}`, up = (m) => `${Math.round(metric ? m : m * 3.28084)} ${metric ? "m" : "ft"}`;
  const longestStretch = route => route.longestTerrainMetres >= 500
    ? `Longest mapped ${route.surface === "mtb" ? "trail" : "gravel or firm track"} stretch · ${km(route.longestTerrainMetres)}` : "";
  const duration = (n) => n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ""}` : `${n} min`;
  const localDay = (n = Date.now()) => {
    const d = new Date(n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  let dead = false, drawn = false, ticket = 0, abort = null, loc = null, locAt = 0, routes = [], active = null, map = null, mapTicket = 0, mapTimer = 0, mapCursor = null, distance = metric ? 40 : 25, surface = "road", roadPreference="main", avoidUnpaved=true, pending = false, saving = false, dirty = false, notice = "", saved = null;
  let draftDay = null, draftTime = null, plannerMode = "pins", visible = true, savedSlot = null, repaintOpenWatch = null;
  let trialPanel = null, trialCourse = null, setTrialCourse = null, disposeTrial = null, trialBack = null;
  let trialAccess = null, planRead = null, paintTrialAction = null;
  const pins = createPinPlanner({
    e, svg, outline, owner, alive, generate: opts.generate || generateRoutes, pinMap: opts.pinMap,
    light: opts.light, km, up, duration, speed, onSocial:opts.onSocial, onReview: route => open(route),
  });
  const events = new AbortController();
  let lastSeed = -1;
  function btn(text, fn, cls = "pill") {
    const b = e("button", cls, text);
    b.type = "button";
    b.addEventListener("click", () => {
      if (alive()) fn();
    }, { signal: events.signal });
    return b;
  }
  function title(text, name) {
    const h = e("h3", "k", text);
    h.prepend(icon(name, 15, 2));
    return h;
  }
  function outline(r, mini = false) {
    const g = geometry(r), s = svg("svg", { viewBox: "0 0 300 300", class: mini ? "fr-mini-route" : "fr-route-outline", "aria-hidden": "true" });
    s.append(svg("path", { d: g.path, class: "fr-route-halo" }), svg("path", { d: g.path, class: "fr-route-line" }), svg("circle", { cx: g.positions[0][0], cy: g.positions[0][1], r: 6, class: "fr-route-start" }));
    if (!mini && r.source === "map-pins") {
      r.pinIndices.forEach((index, i) => {
        const [x, y] = g.positions[index];
        const label = svg("text", { x, y, class: "fr-outline-pin-label" });
        label.textContent = String(i + 1);
        s.append(svg("circle", { cx: x, cy: y, r: 8, class: "fr-outline-pin" }), label);
      });
    }
    return s;
  }
  let openPicker = null;
  const closePicker = () => { if (openPicker?.matches(":popover-open")) openPicker.hidePopover(); };
  const viewport = doc.defaultView;
  viewport.addEventListener("resize", closePicker, { signal: events.signal });
  viewport.visualViewport?.addEventListener("resize", closePicker, { signal: events.signal });
  doc.addEventListener("scroll", event => {
    if (openPicker && !openPicker.contains(event.target)) closePicker();
  }, { capture: true, passive: true, signal: events.signal });

  function pick(label, values, value, change) {
    const choose = (next, trigger) => {
      closePicker();
      if (next !== value) {
        change(next);
        dirty = true;
        notice = routes.length ? "Preferences changed. Find new loops to update your routes." : "";
        showList();
      }
      (trigger.isConnected ? trigger : root.querySelector(`[data-route-picker="${label}"]`))?.focus({ preventScroll: true });
    };
    if (typeof viewport.HTMLElement.prototype.showPopover === "function") {
      const row = e("div", "row plain fr-field"), tx = e("span", "tx");
      const selected = values.find(([key]) => key === value)[1];
      const trigger = e("button", "pick fr-picker", selected);
      const menu = e("div", "fr-picker-menu");
      trigger.type = "button";
      trigger.disabled = pending;
      trigger.dataset.routePicker = label;
      trigger.setAttribute("aria-label", `${label}: ${selected}`);
      trigger.setAttribute("aria-haspopup", "menu");
      trigger.setAttribute("aria-expanded", "false");
      trigger.append(icon("chev", 14, 2));
      menu.popover = "auto";
      trigger.popoverTargetElement = menu;
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-label", label);
      const options = values.map(([key, text]) => {
        const option = btn("", () => choose(key, trigger), "fr-picker-option");
        const checked = key === value, mark = e("span", "fr-picker-mark");
        option.setAttribute("role", "menuitemradio");
        option.setAttribute("aria-checked", String(checked));
        option.tabIndex = -1;
        option.autofocus = checked;
        if (checked) mark.append(icon("check", 14, 2));
        mark.setAttribute("aria-hidden", "true");
        option.append(mark, e("span", "", text));
        return option;
      });
      menu.append(...options);
      menu.addEventListener("beforetoggle", event => {
        const opened = event.newState === "open";
        trigger.setAttribute("aria-expanded", String(opened));
        if (!opened) {
          if (openPicker === menu) openPicker = null;
          return;
        }
        openPicker = menu;
        const anchor = trigger.getBoundingClientRect(), visual = viewport.visualViewport;
        const left = visual?.offsetLeft ?? 0, top = visual?.offsetTop ?? 0;
        const right = left + (visual?.width ?? viewport.innerWidth);
        const bottom = top + (visual?.height ?? viewport.innerHeight);
        const width = Math.min(Math.max(196, anchor.width), right - left - 16);
        const height = options.length * 44 + 14;
        const below = bottom - anchor.bottom, above = anchor.top - top;
        const down = below >= height + 14 || below >= above;
        menu.style.width = width + "px";
        menu.style.left = Math.max(left + 8, Math.min(anchor.right, right - 8) - width) + "px";
        menu.style.maxHeight = Math.max(44, (down ? below : above) - 14) + "px";
        menu.style.top = (down ? anchor.bottom + 6 : Math.max(top + 8, anchor.top - height - 6)) + "px";
      });
      menu.addEventListener("keydown", event => {
        const index = options.indexOf(doc.activeElement);
        const direction = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
        if (!direction && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        const next = direction ? (index + direction + options.length) % options.length
          : event.key === "Home" ? 0 : options.length - 1;
        options[next].focus();
      });
      tx.append(e("b", "", label));
      row.append(tx, trigger, menu);
      return row;
    }
    const row = e("label", "row plain fr-field"), tx = e("span", "tx"), wrap = e("span", "pick"), select = e("select");
    tx.append(e("b", "", label));
    select.setAttribute("aria-label", label);
    for (const [v, text] of values) {
      const o = e("option", "", text);
      o.value = v;
      select.append(o);
    }
    select.value = String(value);
    select.disabled = pending;
    select.dataset.routePicker = label;
    select.addEventListener("change", () => choose(select.value, select), { signal: events.signal });
    wrap.append(select, icon("chev", 14, 2));
    row.append(tx, wrap);
    return row;
  }
  let dataPopup = null;
  function closeMapData() {
    const popup = dataPopup; dataPopup = null;
    if (popup?.now) popup.now(); else popup?.close();
  }
  function mapData() {
    closeMapData();
    const wrap = e("div", "m-fitness"), content = e("div", "fr-map-data"), sources = e("div", "group glass");
    for (const [name, label, href, branded] of [
      ["InFlite Routing System", "Cycling route planning", "https://inflite.ai/", true],
      ["© OpenStreetMap contributors", "Map and route data · ODbL", "https://www.openstreetmap.org/copyright"],
      ["OpenFreeMap", "Street maps", "https://openfreemap.org/"]
    ]) {
      const link = e("a", "row fr-data-source"), copy = e("span", "tx");
      link.href = href; link.target = "_blank"; link.rel = "noopener";
      if (branded) {
        const logo = e("img", "fr-data-logo");
        logo.src = "/fitness/inflite.svg"; logo.alt = ""; logo.width = 36; logo.height = 36;
        link.append(logo);
      }
      copy.append(e("b", "", name), e("small", "", label));
      link.append(copy, icon("chev", 16, 2)); sources.append(link);
    }
    content.append(sources); wrap.append(content);
    const opener = doc.activeElement;
    const dismissed = () => { dataPopup = null; const target = opener?.isConnected ? opener : root.querySelector(".fr-powered"); if (alive() && root.getClientRects().length) target?.focus({preventScroll:true}); };
    if (opts.openMapData) { dataPopup = opts.openMapData(wrap, dismissed); return; }
    // Standalone preview uses a native modal; the app supplies its shared sheet above.
    const dialog = e("dialog", "fr-map-data-dialog"), header = e("header"), heading = e("h2", "", "Map and Data"), host = e("div", "m-fitness");
    dialog.setAttribute("aria-label", "Map and Data"); heading.tabIndex = -1;
    let finished = false;
    const finish = () => { if (finished) return; finished = true; if (dialog.open) dialog.close(); host.remove(); dismissed(); };
    const close = btn("", finish, "pill fr-data-close"); close.setAttribute("aria-label", "Close"); close.append(icon("x", 18, 2));
    header.append(heading, close); dialog.append(header, wrap); host.append(dialog); doc.body.append(host);
    dataPopup = {el:dialog,close:finish};
    dialog.addEventListener("close", finish, {once:true});
    dialog.addEventListener("click", event => {if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)finish();});
    dialog.showModal(); heading.focus({preventScroll:true});
  }
  function poweredBy() {
    const button = btn("", mapData, "pill fr-powered"), logo = e("img");
    logo.src = "/fitness/inflite.svg"; logo.alt = ""; logo.width = 22; logo.height = 22;
    button.setAttribute("aria-haspopup", "dialog"); button.title = "Map and Data";
    button.append(logo, e("span", "", "Powered by InFlite"), icon("info", 14, 2));
    return button;
  }
  function clearMap() {
    mapTicket++;
    clearTimeout(mapTimer);
    map?.remove();
    map = null;
    mapCursor = null;
  }
  function cancel() {
    ticket++;
    abort?.abort();
    abort = null;
    pending = false;
  }
  function locationError(err) {
    return err?.code === 1 ? "Location access is off. Allow location for this site in your browser settings, then try again." : err?.code === 3 ? "Your location took too long to arrive. Try again with a clearer signal." : err?.message || "Your location could not be found. Please try again.";
  }
  const validDistance = () => Number.isInteger(distance) && distance >= 5 && distance <= (metric ? 120 : 70);
  async function find(update = false) {
    if (pending || !alive() || !validDistance()) return;
    cancel();
    const turn = ticket;
    abort = new AbortController();
    const signal = abort.signal;
    pending = true;
    if (routes.length) dirty = true;
    notice = "Finding your current location…";
    showList();
    try {
      if (update || !loc || Date.now() - locAt > 6e4) {
        if (!globalThis.navigator?.geolocation) throw Error("This browser cannot share your location. Open Fitness in a browser with location access.");
        const pos = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15e3, maximumAge: 3e4 }));
        if (!alive() || ticket !== turn) return;
        const start = [pos.coords.longitude, pos.coords.latitude];
        if (!pointOK(start) || !Number.isFinite(pos.coords.accuracy) || pos.coords.accuracy > 200) throw Error("Your location is not precise enough yet. Try again with a clearer GPS signal.");
        loc = start;
        locAt = Date.now();
      }
      if (!alive() || ticket !== turn) return;
      notice = "Finding cycling loops back to your start…";
      showList();
      const randomSeed = Math.floor(Math.random() * 1e6);
      lastSeed = randomSeed === lastSeed ? (lastSeed + 1) % 1e6 : randomSeed;
      const found = await (opts.generate || generateRoutes)({ start: loc, metres: Math.round(distance * (metric ? 1000 : 1609.344)), surface, ...(surface==="road"?{roadPreference,avoidUnpaved}:{}), seed: lastSeed }, { signal, owner });
      if (!alive() || ticket !== turn) return;
      routes = found;
      dirty = false;
      notice = found.length < 3 ? "These are the suitable loops found nearby." : "";
    } catch (err) {
      if (alive() && ticket === turn && !signal.aborted) notice = locationError(err);
    } finally {
      if (alive() && ticket === turn) {
        pending = false;
        abort = null;
        showList();
      }
    }
  }
  function showSaved(slot) {
    slot.replaceChildren(); slot.hidden = !saved;
    if (!saved) return;
    const plan = saved;
    if (plannerMode === "trial") {
      const use = btn("Use planned route", () => chooseTrialCourse(plan.route));
      slot.append(e("span", "", plan.route.name), use);
      return;
    }
    slot.append(title("Planned route", "ride"), btn(`${plan.route.name} · ${km(plan.route.metres)}`, () => open(plan.route, plan), "link"));
    if (plan.canWatch && opts.onWatch) slot.append(watchButton(plan));
  }
  function watchButton(plan) {
    return btn("Plan and watch in Hive", () => {
      if (saved?.canWatch && saved.route.id === plan.route.id && saved.version === plan.version) opts.onWatch();
    });
  }
  function modeControl() {
    const group = e("div", "fr-mode glass");
    group.setAttribute("role", "group"); group.setAttribute("aria-label", "Route planning mode");
    for (const [mode, label, glyph] of [["pins", "Map pins", "pin"], ["loops", "Find a loop", "loop"], ["trial", "Time trial", "gauge"]]) {
      if (mode === "trial" && !trialAccess) continue;
      const choice = btn(label, () => {
        if (plannerMode === mode || (mode === "trial" && !trialAccess)) return;
        cancel(); notice = ""; plannerMode = mode; showList();
        root.querySelector(".fr-mode [aria-pressed=true]")?.focus({preventScroll:true});
      }, "fr-mode-button");
      choice.prepend(icon(glyph, 16));
      choice.setAttribute("aria-pressed", String(mode === plannerMode)); group.append(choice);
    }
    return group;
  }
  function chooseTrialCourse(route) {
    trialCourse = route;
    setTrialCourse?.(route);
  }
  async function loadTrial(panel) {
    panel.replaceChildren(e("p", "about", "Loading time trial planner…"));
    const current = () => alive() && trialAccess === true && panel === trialPanel;
    try {
      const [{mountTimeTrialPlanner}, {readPacingCourse}] = await Promise.all([
        import("./tt-pacing-view.js"), import("./roof/route-files.js")
      ]);
      if (!current()) return;
      disposeTrial = mountTimeTrialPlanner(panel, {
        route: trialCourse, owner, metric, onRaceQuestion:opts.onRaceQuestion, ...opts.pacingProfile?.(), importRoute: readPacingCourse,
        isCurrent: current, onReady: select => { setTrialCourse = select; },
        onPlanCourse: () => {
          if (!current()) return;
          cancel(); notice = ""; plannerMode = "pins"; showList(true);
        }
      });
    } catch {
      if (current()) panel.replaceChildren(e("p", "about", "The time trial planner couldn’t load."),
        btn("Try again", () => loadTrial(panel)));
    }
  }
  function showTrial() {
    if (trialBack) {
      const {route, mode} = trialBack;
      root.append(btn("‹ Back to route", () => {
        plannerMode = mode; open(route);
      }, "link fr-back"));
    }
    savedSlot = e("div", "fr-trial-saved");
    showSaved(savedSlot);
    if (!trialPanel) {
      trialPanel = e("div", "fr-trial-panel");
      loadTrial(trialPanel);
    }
    root.append(savedSlot, trialPanel);
  }
  function showList(focus = false) {
    if (!alive() || !visible) return;
    opts.onTitle?.(plannerMode === "trial" && trialAccess ? "Time trial" : undefined);
    paintTrialAction = null;
    pins.hide(); savedSlot = null;
    closePicker();
    clearMap();
    active = null;
    repaintOpenWatch = null;
    drawn = true;
    root.classList.add("fr-routes");
    root.replaceChildren(modeControl());
    if (opts.onSocial && plannerMode === "loops") root.append(btn("Saved Fitness + routes", opts.onSocial, "link fr-back"));
    if (plannerMode === "trial") {
      if (!trialAccess) return;
      showTrial();
      if (focus) root.querySelector(".fr-mode [aria-pressed=true]")?.focus({preventScroll:true});
      return;
    }
    trialBack = null;
    if (plannerMode === "pins") {
      const panel = e("div", "fr-pin-panel");
      savedSlot = e("section", "card glass fr-saved-link");
      root.append(panel, savedSlot, poweredBy());
      showSaved(savedSlot); pins.mount(panel);
      if (focus) root.querySelector(".fr-mode [aria-pressed=true]")?.focus({preventScroll:true});
      return;
    }
    const overview = e("div", "cols fr-overview"), context = e("section", "card glass fr-context");
    context.append(title(opts.workout ? "Your ride" : "Your next ride", "ride"));
    const row = e("div", "fr-workout-row"), tile = e("span", "tile s-ride"), copy = e("div", "fr-workout-copy");
    tile.append(sportIcon("ride", 20));
    copy.append(e("b", "", opts.workout?.name || "A ride from here"), e("span", "", opts.workout ? `${duration(opts.workout.minutes)} planned` : "A cycling loop back to where you start"));
    row.append(tile, copy);
    const terrainDescription = surface === "road"
      ? avoidUnpaved ? "Paved roads, lanes and cycleways." : "Roads and lanes, with some unpaved sections possible."
      : terrainDescriptions[surface];
    context.append(row, e("p", "fr-location", terrainDescription));
    const controls = e("div", "group glass fr-filters");
    const rowDistance = e("label", "row plain fr-field"), txDistance = e("span", "tx"), wrapDistance = e("span", "pick fr-distance"), input = e("input");
    txDistance.append(e("b", "", "Distance"));
    input.type = "number"; input.inputMode = "numeric"; input.min = "5"; input.max = metric ? "120" : "70"; input.step = "1";
    input.value = Number.isFinite(distance) ? String(distance) : "";
    input.setAttribute("aria-label", metric ? "Distance in kilometres" : "Distance in miles");
    input.setAttribute("aria-invalid", String(!validDistance()));
    input.disabled = pending;
    input.addEventListener("input", () => {
      distance = input.value === "" ? NaN : Number(input.value);
      dirty = true;
      notice = validDistance() ? routes.length ? "Distance changed. Find new loops to update your routes." : "" : `Choose a distance from 5 to ${metric ? "120 km" : "70 mi"}.`;
      input.setAttribute("aria-invalid", String(!validDistance()));
      status.textContent = notice; status.hidden = !notice;
      findButton.disabled = !validDistance();
      const previous = root.querySelector(".fr-suggestions .aside");
      if (previous) previous.textContent = "Previous results";
    }, {signal:events.signal});
    wrapDistance.append(input, e("span", "", metric ? "km" : "mi"));
    rowDistance.append(txDistance, wrapDistance);
    controls.append(rowDistance, pick("Ride type", rideOptions, surface, v => { surface = v; }));
    if(surface==="road"){
      controls.append(pick("Roads",[["main","Main roads"],["quiet","Quiet lanes"]],roadPreference,v=>{roadPreference=v;}));
      const row=e("label","row plain fr-field fr-paved-toggle"),copy=e("span","tx"),toggle=e("span","fr-road-switch"),input=e("input"),track=e("span","fr-road-track");
      copy.append(e("b","","Avoid unpaved"));input.type="checkbox";input.checked=avoidUnpaved;input.disabled=pending;input.setAttribute("role","switch");input.setAttribute("aria-label","Avoid unpaved roads");track.setAttribute("aria-hidden","true");
      input.addEventListener("change",()=>{avoidUnpaved=input.checked;dirty=true;notice=routes.length?"Road preferences changed. Find new loops to update your routes.":"";showList();root.querySelector('[role="switch"]')?.focus({preventScroll:true});},{signal:events.signal});
      toggle.append(input,track);row.append(copy,toggle);controls.append(row);
    }
    overview.append(context, controls);
    root.append(overview);
    const locate = e("section", "card glass fr-locate");
    locate.append(title("Start & finish", "today"), e("p", "about", loc ? "Current location selected" : "Find a loop from your location"));
    const findButton = btn(pending ? "Finding loops…" : loc ? "Find new loops" : "Use current location", () => find(!loc), "btn");
    findButton.disabled = pending || !validDistance();
    findButton.setAttribute("aria-busy", String(pending));
    locate.append(findButton);
    if (loc && !pending) locate.append(btn("Update current location", () => find(true), "link fr-location-update"));
    if (pending) locate.append(btn("Cancel", () => {
      cancel();
      notice = "Route planning cancelled.";
      showList();
    }, "pill"));
    const status = e("p", "fr-demo-foot", notice);
    if (pending) {
      const loading = e("div", "fr-loading"), animation = svg("svg", {viewBox:"0 0 120 84", "aria-hidden":"true"});
      const d = "M24 56C7 39 20 12 43 22S83 8 99 30S88 70 66 62S38 76 24 56Z";
      animation.append(svg("path", {d, class:"fr-loading-track"}), svg("path", {d, pathLength:100, class:"fr-loading-sweep"}), svg("circle", {cx:24,cy:56,r:4,class:"fr-loading-start"}));
      const copy = e("div", "fr-loading-copy");
      copy.append(e("b", "", "Planning your loop"), e("span", "", `Around ${distance} ${metric ? "km" : "mi"} · ${routeLabel(surface)}`));
      loading.append(animation, copy);
      locate.append(loading);
    }
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.hidden = !notice;
    locate.append(status);
    root.append(locate);
    if (saved) {
      const card = e("section", "card glass fr-saved-link");
      showSaved(card);
      root.append(card);
    }
    if (routes.length) {
      const section = e("section", "section fr-suggestions"), h = e("h3", "", "Suggested routes"), list = e("div", "group glass fr-route-list");
      h.append(e("span", "aside", dirty ? "Previous results" : "From your location"));
      list.setAttribute("aria-label", "Suggested routes");
      routes.forEach(r => {
        const b = btn("", () => open(r), "row fr-route-card");
        b.dataset.route = r.id;
        const tx = e("span", "tx fr-route-copy"), name = e("span", "fr-route-name"), meta = e("span", "fr-route-meta");
        name.append(e("b", "", r.name));
        meta.append(e("span", "fr-surface", routeLabel(r.surface)));
        if (r.surface === "gravel" && r.terrain) meta.append(e("span", "fr-surface", `${r.terrain.gravel}% gravel and firm track`));
        if (r.surface === "mtb" && r.terrain) meta.append(e("span", "fr-surface", `${r.terrain.trail}% mapped trail`));
        if(r.surface==="road"&&r.roadPreference)meta.append(e("span","fr-surface",r.roadPreference==="quiet"?"Quiet lanes":"Main roads"));
        if(r.targetMetres){const error=Math.abs(r.metres-r.targetMetres)/r.targetMetres;meta.append(e("span","fr-surface",`Within ${error<=.05?5:10}% of ${km(r.targetMetres)}`));}
        tx.append(name, e("small", "", `${km(r.metres)} · ${r.ascent == null ? "Elevation unavailable" : "↑ " + up(r.ascent)} · ≈ ${duration(estimate(r, speed))}`), meta);
        if (longestStretch(r)) tx.append(e("small", "fr-surface", longestStretch(r)));
        const chevron = e("span", "chev");
        chevron.append(icon("chev", 17, 2.4));
        b.append(outline(r, true), tx, chevron);
        list.append(b);
      });
      section.append(h, list);
      root.append(section);
      if (focus) {
        h.tabIndex = -1;
        h.focus({ preventScroll: true });
      }
    }
    root.append(poweredBy());
  }
  function setupMap(r, host, fallback, message, retry) {
    if (!opts.map) return;
    const turn = ++mapTicket;
    message.textContent = "Loading street map…";
    retry.hidden = true;
    const fail = () => {
      if (turn !== mapTicket || !alive()) return;
      mapTicket++;
      clearTimeout(mapTimer);
      map?.remove();
      map = null;
      host.replaceChildren();
      fallback.hidden = false;
      message.textContent = "Street map unavailable. The route outline and GPX still work.";
      retry.hidden = false;
    };
    mapTimer = setTimeout(fail, 12e3);
    const pins = r.source === "map-pins" ? r.pinIndices.map(i => r.coords[i].slice(0, 2)) : undefined;
    Promise.resolve().then(() => opts.map(host, { coords: r.coords.map((c) => c.slice(0, 2)), pins, explore: true, tint: "#ef704d" })).then((m) => {
      if (turn !== mapTicket || !alive()) {
        m?.remove();
        return;
      }
      map = m;
      const ready = () => {
        if (turn !== mapTicket || !alive()) return;
        clearTimeout(mapTimer);
        fallback.hidden = true;
        message.textContent = "Street map · OpenFreeMap / OpenStreetMap";
        if (mapCursor) Promise.resolve(map?.at?.(mapCursor)).catch(() => {
        });
      };
      if (m.map?.loaded?.()) ready();
      else if (m.map?.once) m.map.once("load", ready);
      else ready();
    }).catch(fail);
  }
  function open(r, plan) {
    if (plan) { saved = plan; draftDay = plan.day; draftTime = plan.time; }
    if (!alive()) return;
    opts.onTitle?.();
    closeMapData();
    pins.hide(); savedSlot = null;
    cancel();
    clearMap();
    active = r;
    if (r.source === "map-pins") { plannerMode = "pins"; pins.restore(r); }
    root.classList.add("fr-routes");
    root.replaceChildren(btn("‹ All routes", () => showList(true), "link fr-back"));
    const layout = e("div", "cols fr-detail-grid"), main = e("div", "fr-detail-main"), aside = e("div", "fr-detail-aside"), hero = e("section", "card glass session fr-route-hero"), kind = e("span", "sport"), tile = e("i", "s-ride");
    tile.append(sportIcon("ride", 14));
    kind.append(tile, doc.createTextNode(r.source === "imported-gpx" ? "Ride · Imported GPX" : `Ride · ${routeLabel(r.surface)}`));
    const heading = e("div", "fr-detail-title"), h = e("h2", "", r.name);
    heading.append(kind, h);
    if (longestStretch(r)) heading.append(e("p", "about", longestStretch(r)));
    if (r.source === "imported-gpx") heading.append(e("p", "about", "Review your imported route before planning the ride."));
    hero.append(heading);
    main.append(hero);
    layout.append(main, aside);
    root.append(layout);
    const mapBox = e("div", "map fr-map"), canvas = e("div", "fr-map-canvas"), fallback = e("div", "fr-map-fallback"), foot = e("div", "fr-map-foot"), message = e("span", "", "Route outline"), retry = btn("Retry map", () => {
      clearMap();
      setupMap(r, canvas, fallback, message, retry);
    }, "pill fr-small");
    retry.hidden = true;
    fallback.append(outline(r));
    foot.append(message, retry);
    mapBox.append(canvas, fallback, foot);
    hero.append(mapBox);
    const mins = estimate(r, speed), stats = e("div", "stats fr-stats");
    for (const [label, value, unit] of [["Distance", (r.metres / (metric ? 1e3 : 1609.344)).toFixed(1), metric ? "km" : "mi"], ["Climbing", r.ascent == null ? "—" : Math.round(metric ? r.ascent : r.ascent * 3.28084), metric ? "m" : "ft"], ["Est. time", `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}`, "h"]]) {
      const stat = e("div", "stat"), b = e("b", "", value);
      b.append(e("u", "", unit));
      stat.append(e("small", "", label), b);
      stats.append(stat);
    }
    hero.append(stats);
    if (r.terrain) {
      const { paved, gravel, unpaved, unknown } = r.terrain;
      const surfaces = [[paved, "paved"], [gravel, "gravel or firm track"], [unpaved, "other unpaved"], [unknown, "surface unknown"]];
      const summary = surfaces.filter(([percent]) => percent > 0).map(([percent, label]) => `${percent}% ${label}`).join(" · ");
      hero.append(e("p", "fr-surface-info", summary));
    }
    const note = e("p", "fr-fit-note");
    note.append(icon("today", 15, 2), e("span", "", r.source === "imported-gpx" ? "Imported GPX · Road access, surface and cycling suitability have not been checked." : r.source === "map-pins" ? r.returnToStart ? "Follows your pins in order and returns to the start." : "Follows your pins in order and finishes at the last pin." : r.snap > 15 ? `Starts and finishes ${r.snap} m from your selected location.` : "Starts and finishes near your selected location."));
    hero.append(note);
    const exportButton = btn("Export GPX", () => {
      const url = URL.createObjectURL(new Blob([toGPX(r)], { type: "application/gpx+xml" })), a = e("a");
      a.href = url;
      a.download = `inflite-${r.id}.gpx`;
      root.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15e3);
    });
    exportButton.prepend(icon("download", 17, 2));
    const acts = e("div", "acts");
    const trialAction = btn("Time trial pacing", () => {
      if (!trialAccess) return;
      trialBack = { route: r, mode: plannerMode };
      chooseTrialCourse(r);
      plannerMode = "trial";
      showList(true);
    });
    paintTrialAction = () => {
      if (trialAccess) acts.prepend(trialAction);
      else trialAction.remove();
    };
    paintTrialAction();
    if (r.source === "map-pins") acts.append(btn("Edit pins", () => showList(true)));
    acts.append(exportButton);
    if (typeof opts.onWeather === "function") acts.append(btn("Check weather", () => opts.onWeather(r, saved?.route.id === r.id ? saved.day : localDay())));
    hero.append(acts);
    const elev = e("section", "card glass fr-elevation");
    elev.append(title("Elevation", "mountain"));
    if (r.elevation) {
      const g = geometry(r), p = profile(r), chart = svg("svg", { viewBox: "0 0 600 130", class: "fr-profile", "aria-hidden": "true" }), cursor = svg("line", { x1: 0, x2: 0, y1: 0, y2: 130, class: "fr-profile-cursor" });
      chart.append(svg("path", { d: p.path + "L600,130L0,130Z", class: "fr-profile-area" }), svg("path", { d: p.path, class: "fr-profile-line" }), cursor);
      const scrub = e("input", "fr-scrub"), readout = e("output", "fr-profile-readout"), marker = svg("circle", { r: 7, class: "fr-route-marker" });
      scrub.type = "range";
      scrub.min = 0;
      scrub.max = r.coords.length - 1;
      scrub.step = 1;
      scrub.value = 0;
      scrub.setAttribute("aria-label", "Inspect route distance");
      fallback.querySelector("svg").append(marker);
      const move = () => {
        const i = +scrub.value, [x, y] = g.positions[i], at = g.distances[i] / g.metres * 600;
        marker.setAttribute("cx", x);
        marker.setAttribute("cy", y);
        cursor.setAttribute("x1", at);
        cursor.setAttribute("x2", at);
        readout.textContent = `${km(g.distances[i])} into the route · ${up(r.coords[i][2])} elevation`;
        scrub.setAttribute("aria-valuetext", readout.textContent);
        mapCursor = r.coords[i].slice(0, 2);
        Promise.resolve(map?.at?.(mapCursor)).catch(() => {
        });
      };
      scrub.addEventListener("input", move, { signal: events.signal });
      move();
      elev.append(chart, scrub, readout);
    } else elev.append(e("p", "fr-demo-foot", "Elevation data is unavailable for this route."));
    main.append(elev);
    if (r.source === "map-pins") {
      const stops = e("section", "card glass fr-pin-itinerary"), list = e("ol", "fr-pin-list");
      const distances = geometry(r).distances;
      const arrival = (label, index, badge) => {
        const row = e("li", "fr-pin-arrival");
        row.append(e("span", "fr-pin-badge", badge), e("b", "", label), e("span", "", km(distances[index])));
        return row;
      };
      stops.append(title("Stops", "list"), list); list.append(arrival("Start", 0, "S"));
      r.pinIndices.forEach((index, i) => list.append(arrival("Pin " + (i + 1) + (!r.returnToStart && i === r.pinIndices.length - 1 ? " · Finish" : ""), index, i + 1)));
      if (r.returnToStart) list.append(arrival("Return to start", r.coords.length - 1, "S"));
      main.append(stops);
    }
    const form = e("form", "card glass fr-planner");
    form.append(title("Plan this ride", "calendar"));
    const fields = e("div", "group fr-plan-fields"), date = e("input"), time = e("input");
    date.type = "date";
    date.required = true;
    date.min = localDay();
    date.max = localDay(Date.now() + 30 * 864e5);
    date.value = draftDay >= localDay() ? draftDay : saved?.day >= localDay() ? saved.day : localDay();
    time.type = "time";
    time.required = true;
    time.value = draftTime || saved?.time || "09:00";
    date.addEventListener("change", () => { draftDay = date.value; }, { signal: events.signal });
    time.addEventListener("input", () => { draftTime = time.value; }, { signal: events.signal });
    for (const [label, input] of [["Ride day", date], ["Departure", time]]) {
      const row = e("label", "row plain fr-field"), tx = e("span", "tx");
      tx.append(e("b", "", label));
      row.append(tx, input);
      fields.append(row);
    }
    form.append(fields);
    const save = e("button", "btn", "Save planned route"), status = e("p", "fr-feedback"), next = btn("Open Fitness Today", () => opts.onToday?.());
    save.type = "submit";
    status.setAttribute("role", "status");
    next.hidden = true;
    form.append(save, next, status, e("p", "fr-demo-foot", "Your planned route syncs across devices. Saving replaces your current planned route and leaves your training session unchanged."));
    const paintWatch = () => {
      form.querySelector('[data-ride-watch]')?.remove();
      if (opts.onWatch && saved?.canWatch && saved.route.id === r.id) {
        const action = watchButton(saved);
        action.dataset.rideWatch = "";
        status.before(action);
      }
    };
    repaintOpenWatch = paintWatch;
    paintWatch();
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!alive() || saving) return;
      saving = true;
      opts.onBusy?.(true);
      save.disabled = true;
      status.textContent = "Saving your route…";
      try {
        const plan = { route: r, day: date.value, time: time.value, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" };
        const kept = await (opts.save || saveRoutePlan)(owner, plan);
        if (!alive()) return;
        saved = kept;
        paintWatch();
        opts.onSaved?.(kept);
        status.textContent = "Route saved to your account.";
        save.textContent = "Update planned route";
        next.hidden = !opts.onToday;
      } catch (err) {
        if (alive()) status.textContent = err.message || "Your route could not be saved. Please try again.";
      } finally {
        saving = false;
        opts.onBusy?.(false);
        if (alive()) save.disabled = false;
      }
    }, { signal: events.signal });
    aside.append(form);
    root.append(poweredBy());
    setupMap(r, canvas, fallback, message, retry);
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
  function clearTrial() {
    disposeTrial?.();
    disposeTrial = null; setTrialCourse = null; trialPanel = null; trialCourse = null; trialBack = null;
  }
  function setTrialAccess(granted) {
    if (trialAccess === granted) return;
    const wasTrial = plannerMode === "trial";
    trialAccess = granted;
    if (!granted) {
      clearTrial();
      if (wasTrial) plannerMode = "pins";
    }
    if (active) paintTrialAction?.();
    else if (wasTrial) showList();
    else root.querySelector(".fr-mode")?.replaceWith(modeControl());
  }
  function refreshPlan() {
    if (planRead) return;
    const read = {};
    planRead = read;
    const current = () => planRead === read && visible && alive();
    (opts.read || readRoutePlan)(owner, {
      force: trialAccess === null,
      onTimeTrialAccess: granted => { if (current()) setTrialAccess(granted === true); }
    }).then(p => {
      if (!current()) return;
      const changed = saved?.version !== p?.version || saved?.canWatch !== p?.canWatch || saved?.route.id !== p?.route.id ||
        saved?.day !== p?.day || saved?.time !== p?.time;
      saved = p;
      if (active && changed) repaintOpenWatch?.();
      if (changed && !active && !pending && visible) {
        if (savedSlot?.isConnected) showSaved(savedSlot); else showList();
      }
    }).catch(() => { if (current()) setTrialAccess(false); })
      .finally(() => { if (planRead === read) planRead = null; });
  }
  return { draw() {
    if (!alive()) return;
    const show = !drawn || !visible;
    visible = true;
    if (show) { if (active) open(active); else showList(); }
    refreshPlan();
  }, resume() {
    if (!alive()) return;
    const show = !drawn || !visible;
    visible = true;
    if (show) { if (active) open(active); else showList(); }
    refreshPlan();
  }, hide() {
    // A cached plan or a previous visit cannot authorise a new visit.
    planRead = null; trialAccess = null;
    trialPanel?.remove();
    if (!disposeTrial) trialPanel = null;
    paintTrialAction?.();
    visible = false; pins.hide();
    closePicker();
    closeMapData();
    const wasPending = pending;
    cancel();
    if (wasPending) { notice = "Route planning cancelled."; root.querySelector(".fr-loading")?.remove(); }
    clearMap();
  }, destroy() {
    opts.onTitle?.();
    pins.hide();
    closePicker();
    closeMapData();
    dead = true;
    planRead = null; paintTrialAction = null;
    clearTrial();
    cancel();
    clearMap();
    events.abort();
    root.replaceChildren();
  }, open, get active() {
    return active?.id || null;
  } };
}
export {
  createLiveRoutes
};
