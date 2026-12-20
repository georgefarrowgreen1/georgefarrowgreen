// Shared online view. Static icons are local. Every dynamic value is escaped by html().
import { trainingWeeks, watchFriends } from "./ui.js";

const glyphs = {
  flame:'<path fill="currentColor" d="M12 22a8 8 0 0 1-8-8c0-3.4 2-5 3-7 0 2.2 1 3.6 2.5 4 2-2.7 3.2-5 2-9 5 2.6 8.5 7.8 8.5 12a8 8 0 0 1-8 8Z"/>',
  today: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5v6l4 2"/>',
  training:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 2.5 2.5L16 13"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h.5m3.5 0h.5m3.5 0h.5"/>',
  activities: '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  social:
    '<circle cx="9" cy="7.5" r="3.5"/><path d="M2 20v-1.5C2 15.7 5 14 9 14s7 1.7 7 4.5V20M16 4a3.5 3.5 0 0 1 0 7m2 3c2.5.6 4 2.5 4 5v1"/>',
  routes:
    '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M9 6h8a3 3 0 0 1 0 6H6a3 3 0 0 0 0 6h9"/>',
  progress: '<path d="M3 19 10 12l4 3 7-9m-6 0h6v6"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  minus: '<path d="M4 12h16"/>',
  search: '<circle cx="10.7" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  bell: '<path d="M9.5 20c.5 2 4.5 2 5 0M5.3 10a6.7 6.7 0 1 1 13.4 0c0 4.8 2 5.2 2 6.8 0 .7-.5 1-1.6 1H4.9c-1.1 0-1.6-.3-1.6-1 0-1.6 2-2 2-6.8Z"/>',
  heart:
    '<path d="M20.9 5.4c-2.5-2.5-6.3-2.3-8.9.7-2.6-3-6.4-3.2-8.9-.7C.5 8.1 1.8 12 4 14.3l8 7 8-7c2.2-2.3 3.5-6.2.9-8.9Z"/>',
  comment:
    '<path d="M21.4 11.6c0 4.8-4.2 8.6-9.4 8.6-1.6 0-3.3-.3-4.5-1l-5.2 1.7 1.6-4.8a8 8 0 0 1-1.3-4.5C2.6 6.7 6.8 3 12 3s9.4 3.7 9.4 8.6Z"/>',
  save: '<path d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.5L5 21Z"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></g>',
  ride: '<circle cx="5.3" cy="16.5" r="4"/><circle cx="18.7" cy="16.5" r="4"/><path d="m5.3 16.5 4-8 3.2 8H5.3m7.2 0L16 9H9.5M19 16.5 15 5h3m-11 1h3"/>',
  run: '<circle cx="15.9" cy="3.6" r="1.6"/><path d="m4 10 4-3 4.8.3L16 11l4-1m-7-2.5-3 5.8 5 2.1 1.5 5.6M11 12l-4 6H2"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  close: '<path d="M6 6l12 12m0-12L6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  map: '<path d="m2.5 5.5 6-2.5 7 2.5 6-2.5v15.5l-6 2.5-7-2.5-6 2.5zM8.5 3v15.5m7-13V21"/>',
  photo:
    '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.6"/><path d="m21 15-4-4a1.6 1.6 0 0 0-2.3 0L6 20"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  send: '<path d="M12 19V5m-7 7 7-7 7 7"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2.3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2"/>',
  globe: '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M3 12h18"/>',
  trophy:
    '<path d="M6.5 4h11v4c0 6-2.4 8-5.5 8s-5.5-2-5.5-8ZM6 6H2.5c0 4 1.5 6 4.4 6M18 6h3.5c0 4-1.5 6-4.4 6M12 16v4m-4 1h8"/>',
  gear: '<path d="m9.5 4 .6-2h3.8l.6 2 2 .9 2-.8 2.4 2.5-.8 2 .9 2 1.5.5v3l-2 .8-.7 1.9.8 1.7-2.4 2.3-2-.8-2 .8-.6 1.5h-3.5l-.6-1.8-2.1-.8-1.9.8-2.3-2.4.8-1.9-.9-2L1.5 14v-3.2l2-.9.8-2-.7-1.7L6 4l1.8.8Z"/><circle cx="12" cy="12" r="3.5"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',
  filter:
    '<path d="M3 7h9m5 0h4M3 17h4m5 0h9"/><circle cx="14.5" cy="7" r="2.5"/><circle cx="9.5" cy="17" r="2.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1.8v2.4m0 15.6v2.4M1.8 12h2.4m15.6 0h2.4M5 5l1.7 1.7m10.6 10.6L19 19M5 19l1.7-1.7M17.3 6.7 19 5"/>',
  moon: '<path d="M20.7 15.1A9.2 9.2 0 0 1 9 3.3C.2 6.4 1.4 20.8 12.3 21a9.3 9.3 0 0 0 8.4-5.9Z"/>',
  mountain: '<path d="m2 19 8-14 4.2 7 2.6-4 5.4 11H2Zm5-9 3 1.8 2.6-2"/>',
  eye: '<path d="M1.8 12s3.3-7 10.2-7 10.2 7 10.2 7-3.3 7-10.2 7S1.8 12 1.8 12Z"/><circle cx="12" cy="12" r="3"/>',
  flag: '<path d="M5 21V4c5-5 8 4 15 0v10c-7 4-10-5-15 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1c0-7 16-7 16 0v1"/>',
  shield:
    '<path d="M12 2c3 2.2 6 3 8 3v7c0 4-3 7.5-8 10-5-2.5-8-6-8-10V5q4 0 8-3Z"/><path d="m8.5 12 2.5 2.5 5-5"/>',
  repeat: '<path d="M21 12a9 9 0 1 1-3-6l2.5 2M21 3v5.5h-5.5"/>',
  share: '<path d="M5 10v9q0 2 2 2h10q2 0 2-2v-9M12 15V2M7 7l5-5 5 5"/>',
  cloud: '<path d="M6 19a4.5 4.5 0 1 1 .3-9A6.5 6.5 0 0 1 19 11a4 4 0 1 1 0 8Z"/>',
};

class Fragment {
  constructor(value) {
    this.value = value;
  }
}
const escape = (value) =>
  value instanceof Fragment
    ? value.value
    : Array.isArray(value)
      ? value.map(escape).join("")
      : value == null || value === false
        ? ""
        : String(value).replace(
            /[&<>"']/g,
            (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
          );
const html = (parts, ...args) =>
  new Fragment(parts.reduce((s, part, i) => s + part + (i < args.length ? escape(args[i]) : ""), ""));
const paint = (el, content) => {
  el.innerHTML = escape(content);
};
const icon = (name, size = 20) =>
  html`<svg class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${new Fragment(glyphs[name] || glyphs.social)}</svg>`;
const button = (action, label, cls = "soft", title = "", extra = null) =>
  html`<button type="button" data-do="${action}" class="${cls}" ${title && html`aria-label="${title}" title="${title}"`} ${extra}>${label}</button>`;
const round = (act, key, label, cls = "") => button(act, icon(key), "round " + cls, label);
const primary = (act, label, ic) => button(act, [ic && icon(ic, 18), label], "primary wide");
const simple = (act, label) => button(act, label, "textbtn");
const row = (act, ic, title, desc = "", end = icon("chev", 17)) =>
  button(
    act,
    [
      typeof ic === "string" ? icon(ic) : ic,
      html`<span class="grow"><strong>${title}</strong>${desc && html`<small>${desc}</small>`}</span>`,
      end,
    ],
    "row",
  );
const hint = (s, ic = "lock") => html`<p class="hint">${icon(ic, 17)}<span>${s}</span></p>`;
const block = (...children) => html`<section class="block">${children}</section>`;
const heading = (t) => html`<h3 class="section-title">${t}</h3>`;
const line = (a, b) => html`<div class="line"><div class="grow">${a}</div>${b}</div>`;
const field = (title, control) => html`<label class="field"><strong>${title}</strong>${control}</label>`;
const input = (name, label, value = "", max = 70, placeholder = "") =>
  field(
    label,
    html`<input name="${name}" maxlength="${max}" value="${value}" placeholder="${placeholder}" autocomplete="off">`,
  );
const notes = (name, label, value = "", max = 360) =>
  field(label, html`<textarea name="${name}" rows="2" maxlength="${max}">${value}</textarea>`);
const select = (name, label, choices, selected) =>
  field(
    label,
    html`<select name="${name}">${choices.map(([k, v]) => html`<option value="${k}" ${k === selected ? "selected" : ""}>${v}</option>`)}</select>`,
  );
const toggle = (name, title, help, on) =>
  html`<label class="row checklabel"><span class="grow"><b>${title}</b><small>${help}</small></span><input type="checkbox" name="${name}" ${on ? "checked" : ""}></label>`;
const sports = [
  ["ride", "Ride"],
  ["run", "Run"],
];
const allPosts = { source: "all", sport: "all" };
const sources = { all: "Friends & me", following: "Friends", clubs: "My clubs", mine: "Only me" };
const activities = { all: "All", ride: "Rides", run: "Runs" };
const cursor = (post) => post ? { before: post.made, beforeId: post.id } : {};
const byId = (list, id) => list?.find((x) => x.id === id);
const day = (t, long = false) =>
  new Date(t).toLocaleDateString("en-GB", {
    weekday: long ? "long" : "short",
    day: "numeric",
    month: long ? "long" : "short",
  });
const time = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const when = (t) => day(t) + " · " + time(t);
const postTime = (made) => {
  const mins = Math.floor((Date.now() - made) / 60000);
  const label = mins < 1 ? "Just now" : mins < 60 ? mins + "m" : mins < 1440
    ? Math.floor(mins / 60) + "h"
    : new Date(made).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return html`<time datetime="${new Date(made).toISOString()}" title="${when(made)}" aria-label="Posted ${when(made)}">${label}</time>`;
};
const activityTime = (p) => {
  if (p.recorded) return when(p.recorded);
  if (p.date) return day(new Date(p.date + "T12:00:00").getTime());
  return postTime(p.made);
};
const duration = (s) =>
  Number.isFinite(s)
    ? s >= 3600
      ? Math.floor(s / 3600) + "h " + Math.round((s % 3600) / 60) + "m"
      : Math.floor(s / 60) + "m " + Math.round(s % 60) + "s"
    : "—";
const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
const crest = (sport) => html`<span class="crest ${sport === "ride" ? "nv" : "rr"}">${icon(sport, 18)}</span>`;
const art = (sport) =>
  html`<img class="cover" alt="" loading="lazy" src="${new URL(sport === "ride" ? "./social-ride.jpg" : sport === "run" ? "./social-run.jpg" : "./social-hills.jpg", import.meta.url).href}">`;
function trace(points, small = false, astra = false) {
  if (!points?.length) return null;
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
    cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const k = Math.min(
    205 / (Math.max(...xs) - Math.min(...xs) || 1),
    128 / (Math.max(...ys) - Math.min(...ys) || 1),
  );
  const project = ([x,y]) => [(180 + (x-cx)*k).toFixed(1), (90 + (y-cy)*k).toFixed(1)];
  const path = points.map(project).join(" ");
  const marker = (point, fill, radius) => {
    const [x,y] = project(point);
    return html`<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="#0c181a" stroke-width="2"/>`;
  };
  return html`<svg class="${small ? "trace" : "map course"}" role="img" aria-label="${astra ? "Astra ride map" : "Route outline"}" viewBox="0 0 360 180" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <polyline points="${path}" stroke="#0c181ae0" stroke-width="${small ? 12 : 7}"/><polyline points="${path}" stroke="${small ? "white" : "#ff805c"}" stroke-width="${small ? 8 : 4}"/>
    ${astra && !small && [marker(points[0], "#7af5cd", 6),marker(points.at(-1), "#fff", 4)]}</svg>`;
}
async function encodePhoto(file) {
  if (file.size > 16000000) throw Error("Choose a photo smaller than 16 MB.");
  const img = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 540;
    const ctx = canvas.getContext("2d", { alpha: false }),
      k = Math.max(900 / img.width, 540 / img.height);
    ctx.drawImage(img, (900 - img.width * k) / 2, (540 - img.height * k) / 2, img.width * k, img.height * k);
    for (const q of [0.83, 0.65, 0.48]) {
      const url = canvas.toDataURL("image/jpeg", q);
      if (url.startsWith("data:image/jpeg;base64,") && url.length <= 240000) return url.split(",")[1];
    }
    throw Error("This browser couldn’t prepare the photo. Try a smaller image or share without it.");
  } finally {
    img.close();
  }
}
const views = new WeakMap();
export function back(el) {
  return views.get(el)?.back() || false;
}
export function view(el, ctx, extra = {}) {
  const owner = ctx.fw.session.user.id,
    hold = Symbol("social");
  return mountSocial(el, {
    owner,
    state: ctx,
    account: ctx.S,
    openActivity: (id) => ctx.open.act(id),
    upload: ctx.upload,
    current: () => ctx.fw.session.user?.id === owner && ctx.S.me?.id === owner && !ctx.fw.signal?.aborted,
    metric: ctx.core.U.metric !== false,
    theme: () => ctx.fw.theme(),
    busy: (on) => ctx.core.hold(hold, on),
    go: ctx.goFitness,
    rideMap: (id, o) => ctx.core.rideMapPicture?.(id, o),
    integrated: true,
    ...extra,
  });
}
export function mountSocial(el, opts) {
  const doc = el.ownerDocument,
    host = doc.createElement("div"),
    root = host.attachShadow({ mode: "open" });
  const sheetURL = new URL("./social.css", import.meta.url);
  const link = doc.createElement("link");
  link.rel = "stylesheet";
  link.href = sheetURL.href;
  const shell = doc.createElement("div"),
    sheet = doc.createElement("dialog"),
    notice = doc.createElement("div");
  shell.id = "app";
  sheet.id = "sheet";
  sheet.setAttribute("aria-labelledby", "sheet-title");
  notice.id = "notice";
  notice.setAttribute("role", "status");
  const panel = doc.createElement("div");
  panel.id = "view";
  sheet.append(panel);
  root.append(link, shell, sheet, notice);
  host.setAttribute("data-context", opts.integrated ? "hub" : "app");
  el.replaceChildren(host);
  const $ = (s) => root.querySelector(s),
    mode = matchMedia("(prefers-color-scheme: dark)"),
    stop = new AbortController();
  const listen = (target, type, fn) => target?.addEventListener(type, fn, { signal: stop.signal });
  const theme = () => {
    const chosen = opts.theme?.() || doc.documentElement.dataset.theme;
    host.dataset.mode = ["dark", "light"].includes(chosen) ? chosen : mode.matches ? "dark" : "light";
  };
  const watcher = new MutationObserver(theme);
  watcher.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "class", "data-appearance"],
  });
  listen(mode, "change", theme);
  theme();
  const metric = opts.metric,
    unit = metric ? "km" : "mi",
    metres = metric ? 1000 : 1609.344;
  const distance = (m) => (m == null ? "—" : Number((m / metres).toFixed(2)) + " " + unit);
  const climb = (m) =>
    m == null ? "—" : Math.round(metric ? m : m * 3.28084).toLocaleString("en-GB") + (metric ? " m" : " ft");
  // (a ride without a recorded climb says how quick it was, not a dash)
  const speed = (p) => (p.distance / metres / (p.seconds / 3600)).toFixed(1) + (metric ? " km/h" : " mph");
  const pace = (p) =>
    p.distance && p.seconds
      ? new Date(Math.round((p.seconds * metres) / p.distance) * 1000)
          .toISOString()
          .slice(14, 19)
          .replace(/^0/, "") +
        "/" +
        unit
      : "—";
  const drafts = new Map(),
    replies = new Map(),
    forms = new Map(),
    swapped = new Set(),
    pages = [],
    positions = {};
  let pending = null,
    data = null,
    tab = "feed",
    feed = allPosts,
    paging = false,
    kind = "ride",
    shown = false,
    loading = false,
    background = false,
    working = false,
    dead = false;
  let timer,
    undo,
    searchTimer,
    opener,
    requestId = 0,
    fetchId = 0,
    threadId = 0,
    ready = false,
    lastFeedRead = 0,
    lastActivity = "",
    error = "";
  function activityStamp() {
    const records = opts.account?.acts || [];
    const latest = records[0];
    return [records.length, latest?.id, latest?.start, latest?.name].join("|");
  }
  const top = () => pages.at(-1);
  const filtered = () => feed.source !== "all" || feed.sport !== "all";
  const live = () => !dead && opts.current() && el.isConnected;
  const active = () => shown && live();
  const self = () => data?.me;
  // Only the current account uses its private photo. Other members retain
  // their Fitness + initials, including in the post and comment previews.
  function person(p,big=false) {
    const mine = p.id === "local" || p.id === self()?.id;
    const at = mine && opts.account?.me?.photoAt;
    const tone = mine ? "ownPortrait" : "tone"+(p.id.charCodeAt(0)%5);
    const initials = p.name.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join("").toUpperCase();
    return html`<span aria-hidden="true" class="portrait ${tone} ${big?"large":""}">${initials}${at && html`<img alt="" loading="lazy" src="/api/fitness/me/photo?v=${encodeURIComponent(at)}">`}</span>`;
  }
  root.addEventListener("error", event=>{
    if(event.target.matches?.(".ownPortrait img"))event.target.remove();
  },{capture:true,signal:stop.signal});
  const club = (id) => byId(data.clubs, id);
  const focus = (key, base = root) =>
    [...base.querySelectorAll("[data-do]")]
      .find((b) => b.dataset.do === key && b.getClientRects().length)
      ?.focus({ preventScroll: true });
  const scroll = () => {
    for (let p = el.parentElement; p; p = p.parentElement)
      if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.clientHeight && p.scrollHeight > p.clientHeight) return p;
    return doc.scrollingElement;
  };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  async function api(op, values = {}) {
    if (!live()) throw Error("Reopen Fitness to refresh your account.");
    const ctrl = new AbortController(),
      timeout = setTimeout(() => ctrl.abort(), 15000),
      abort = () => ctrl.abort();
    stop.signal.addEventListener("abort", abort, { once: true });
    try {
      const res = await fetch("/api/fitness/social", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, op, owner: opts.owner }),
      });
      const json = await res.json().catch(() => null);
      if (
        !live() ||
        res.status === 401 ||
        (res.status === 409 && json?.error?.includes("account has changed"))
      ) {
        destroy();
        throw Error("Reopen Fitness to refresh your account.");
      }
      if (!res.ok || !json) throw Object.assign(Error(json?.error || "Fitness + couldn’t load. Try again."), { status: res.status });
      for (const group of [json.clubs, json.events]) {
        for (const item of group || []) {
          item.mine = !!item.mine;
          item.joined = !!item.joined;
        }
      }
      if (json.me) json.me.notices = !!json.me.notices;
      return json;
    } catch (e) {
      if (e.name === "AbortError" || e instanceof TypeError)
        throw Error("Check your connection and refresh to see the latest changes.");
      throw e;
    } finally {
      clearTimeout(timeout);
      stop.signal.removeEventListener("abort", abort);
    }
  }
  function clearToast() {
    clearTimeout(timer);
    undo = null;
    for (const item of [notice, $(".pop")]) {
      item?.classList.remove("visibleNotice");
      item?.replaceChildren();
    }
  }
  function toast(text, action) {
    if (!active()) return;
    clearToast();
    const target = sheet.open ? $(".pop") : notice;
    target.textContent = text;
    if (action) {
      undo = action;
      const btn = doc.createElement("button");
      btn.textContent = "Undo";
      btn.dataset.do = "undo";
      target.append(btn);
    }
    target.classList.add("visibleNotice");
    timer = setTimeout(clearToast, action ? 6500 : 3200);
  }
  const scope = (p) =>
    p.scope === "friends"
      ? "Approved followers"
      : p.scope === "club"
        ? club(p.club)?.name || "Club members"
        : "Only me";
  const sharing = (p) =>
    p.scope === "friends"
      ? "Everyone you approve, including future followers, can see this post."
      : p.scope === "club"
        ? "All current and future members of " + scope(p) + " can see this post."
        : "Only you can see this on your profile.";
  const stat = (k, v) => html`<div><small>${k}</small><b>${v}</b></div>`;
  // Your own rides on a real map (outdoors: the map's tiles; Astra: its land), from the host's rideMap(activity, { light })
  // → an image URL: asked for as a card comes near the screen, kept by activity and look, so a card drawn again has it at
  // once; the route's outline meanwhile, and where there's no map to be had
  const maps = new Map(), asked = new Set();
  const look = () => host.dataset.mode === "dark" ? "dark" : "light";
  const mapUrl = (id) => id && opts.rideMap ? maps.get(id + "|" + look()) : null;
  const rideMap = (p, id) => {
    const url = mapUrl(id);
    if (url) return html`<img class="rideMap" alt="${p.astra ? "Astra map of the ride" : "Map of the ride"}" src="${url}">`;
    return html`<span class="rideMapSlot" ${id && opts.rideMap ? html`data-ride-map="${id}"` : ""}>${trace(p.shape, false, p.astraMap)}</span>`;
  };
  const putMap = (slot, url) => {
    const img = doc.createElement("img");
    img.className = "rideMap"; img.alt = "Map of the ride"; img.src = url;
    const show = () => { if (slot.isConnected) slot.replaceWith(img); };
    img.decode ? img.decode().then(show, show) : show();
  };
  const askMap = (slot) => {
    const id = slot.dataset.rideMap, k = id + "|" + look();
    if (maps.has(k)) return putMap(slot, maps.get(k));
    if (asked.has(k)) return;
    asked.add(k);
    Promise.resolve(opts.rideMap(id, { light: look() === "light" })).then((url) => {
      if (!url || stop.signal.aborted) return;
      maps.set(k, url);
      for (const el of shell.querySelectorAll("[data-ride-map]")) if (el.dataset.rideMap === id) putMap(el, url);
    }).catch(() => {});
  };
  const near = "IntersectionObserver" in globalThis ? new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { near.unobserve(e.target); askMap(e.target); }
  }, { rootMargin: "500px 0px" }) : null;
  let mapsT = 0;
  const watchMaps = () => {
    cancelAnimationFrame(mapsT);
    mapsT = requestAnimationFrame(() => { for (const el of shell.querySelectorAll("[data-ride-map]")) near ? near.observe(el) : askMap(el); });
  };
  if (opts.rideMap) {
    const cards = new MutationObserver(watchMaps);
    cards.observe(shell, { childList: true, subtree: true });
    stop.signal.addEventListener("abort", () => { cards.disconnect(); near?.disconnect(); cancelAnimationFrame(mapsT); });
  }
  const stats = (p) =>
    p.sport === "strength" ? html`<div class="stats">${stat("Duration", duration(p.seconds))}</div>` :
    html`<div class="stats">${stat("Distance", distance(p.distance))}${stat("Moving time", duration(p.seconds))}${p.sport === "run" ? stat("Avg pace", pace(p)) : p.ascent == null && p.distance && p.seconds ? stat("Avg speed", speed(p)) : stat("Elevation", climb(p.ascent))}</div>`;
  const eventTime = (e) => when(e.start) + "–" + time(e.end);
  function personalCard(p) {
    const author = self() || { id:"local", name:opts.account?.me?.name || "You" };
    const label = p.astra ? "Astra" : { ride:"Ride", run:"Run", swim:"Swim", walk:"Walk", row:"Row", strength:"Strength" }[p.sport] || "Activity";
    const canPost = p.sport === "ride" || p.sport === "run";
    const action = "recording " + p.activity;
    return html`<article class="post card personalRide" data-slot="${p.slot}" data-recording="${p.activity}">
      <div class="posttop"><div class="author">${person(author)}
        <span class="by"><span class="postName"><b>${author.name}</b><span class="activityTime">${when(p.recorded)}</span></span>
          <small>${icon(p.astra ? "mountain" : canPost ? p.sport : "activities", 16)}${label}${!data.offline && html`<i></i><span class="privateLabel">${icon("lock", 13)}Only you</span>`}</small>
        </span></div></div>
      <div class="postintro"><h2>${p.title}</h2></div>
      ${stats(p)}
      ${(p.shape || mapUrl(p.activity)) && html`<div class="media showmap">${button(action, rideMap(p, p.activity), "visual", "Open " + p.title)}</div>`}
      <div class="actions">${button(action, [icon("activities", 19), "View activity"], "action")}
      <span class="grow"></span>${!data.offline && canPost && button("shareRecording " + p.activity, [icon("share",18),"Share"], "action")}</div>
    </article>`;
  }
  function postCard(p, preview = false) {
    const own = p.author.id === self().id,
      photo = p.photoData
        ? "data:image/jpeg;base64," + p.photoData
        : p.photo
          ? "/api/fitness/social/photo?id=" + p.id + "&v=" + p.version
          : null;
    const asMap = !!p.shape && (!photo || (!preview && swapped.has(p.id)));
    const audience = own || p.scope === "club" ? scope(p) : "";
    const by = [
      person(p.author),
      html`<span class="by"><span class="postName"><b>${p.author.name}</b>${!preview && html`<span class="activityTime">${activityTime(p)}</span>`}</span><small>${icon(p.astra ? "mountain" : p.sport, 16)}${p.astra ? "Astra" : p.sport === "run" ? "Run" : "Ride"}${audience && html`<i></i><span class="postSource">${audience}</span>`}</small></span>`,
    ];
    const media = asMap
      ? rideMap(p, own ? p.activity : null)
      : photo &&
        html`<img class="cover" loading="lazy" alt="Activity photo" src="${photo}">${trace(p.shape, true, p.astraMap)}`;
    return html`<article class="post card" data-slot="${p.slot}" data-post="${p.id}">
      <div class="posttop">${preview ? html`<div class="author">${by}</div>` : [button("profile " + p.author.id, by, "author"), round("more " + p.id, "more", "Options for " + p.title, "dots")]}</div>
      <div class="postintro"><h2>${p.title}</h2></div>${p.caption && html`<p class="captionText">${p.caption}</p>`}
      ${stats(p)}
      ${
        media &&
        html`<div class="media ${asMap ? "showmap" : ""}">${preview ? media : button("detail " + p.id, media, "visual", "View " + p.title)}
        ${!preview && p.shape && photo && round("swap " + p.id, asMap ? "photo" : "map", asMap ? "Show photo" : "Show route", "swap")}</div>`
      }
      ${!preview && html`<div class="actions">${postActions(p)}</div>`}
    </article>`;
  }
  const postActions = (p) => html`
    ${button("heart " + p.id, [icon("heart", 21), p.likes], "action cheer " + (p.liked ? "on" : ""), (p.liked ? "Remove cheer" : "Cheer") + " · " + p.likes, html`aria-pressed="${String(p.liked)}"`)}
    ${button("comments " + p.id, [icon("comment"), p.comments], "action", p.comments + (p.comments === 1 ? " comment on " : " comments on ") + p.title)}<span class="grow"></span>
    ${p.activity && p.author.id === self().id
      ? button("recording " + p.activity, [icon("activities", 19), "View activity"], "action")
      : p.shape && !p.astraMap ? saveButton(p) : button("detail " + p.id, [icon("eye", 18), "Details"], "action")}`;
  // Keep older pages, keyboard focus and the current scroll position when reacting.
  function updatePost(id, update) {
    const cached = book.get(id), item = byId(data.posts, id);
    for (const post of new Set([cached, item])) if (post) update(post);
    if (!item) return;
    const actions = shell.querySelector(`[data-post="${id}"] .actions`);
    if (!actions) return;
    const key = actions.contains(root.activeElement) && root.activeElement.dataset.do;
    paint(actions, postActions(item));
    if (key) focus(key, actions);
  }
  const saveButton = (p) =>
    button(
      "save " + p.id,
      [icon("save"), p.saved ? "Saved" : "Save route"],
      "action save " + (p.saved ? "on" : ""),
      p.saved ? "Remove saved route" : "Save route",
      html`aria-pressed="${String(!!p.saved)}"`,
    );
  const empty = (title, desc, actions) =>
    html`<section class="card emptyState"><h3>${title}</h3><p>${desc}</p><div class="options">${actions}</div></section>`;
  function outingCard(e, compact = false) {
    const date = new Date(e.start);
    return html`<article class="card eventCard ${compact ? "compact" : ""}">
      ${button("event " + e.id, [e.shape ? trace(e.shape) : art(e.sport), html`<span class="eventDate"><b>${date.getDate()}</b>${date.toLocaleDateString("en-GB", { weekday: "short" })}</span>`], "eventMap", "View " + e.title)}
      <div class="eventcontent">${button("club " + e.club, [crest(e.sport), e.clubName], "host")}
        ${button("event " + e.id, html`<h3>${e.title}</h3>`, "postlink")}
        <p class="eventmeta">${when(e.start)} · ${e.place}</p>
        <p class="pace">${distance(e.distance)} · ${e.pace}</p>
        <div class="rsvp">${icon("social", 19)} <span>${e.count} going</span>${button("event " + e.id, e.joined ? [icon("check", 16), "Going"] : e.sport === "ride" ? "Join ride" : "Join run", e.joined ? "soft yes" : "primary")}</div>
      </div></article>`;
  }
  function clubCard(c) {
    return html`<article class="card clubcard">
      ${button("club " + c.id, [art(c.sport), crest(c.sport)], "clubCover", "View " + c.name)}
      <div class="eventcontent">${line(button("club " + c.id, html`<h3>${c.name}</h3>`, "postlink"), button((c.joined ? "club " : "joinClub ") + c.id, c.joined ? [icon("check", 16), "Joined"] : "Join club", c.joined ? "soft" : "primary"))}
      <small>${c.sport === "ride" ? "Cycling" : "Running"} · ${c.place} · ${c.members} ${c.members === 1 ? "member" : "members"}</small>
      <p>${c.about}</p>${c.joined && challengeCard(c)}</div></article>`;
  }
  const challengeCard = (c) =>
    button(
      "board " + c.id,
      [
        html`<span class="trophy">${icon("trophy")}</span><span class="grow"><b>${new Date().toLocaleString("en-GB", { month: "long" })} · ${distance(c.goal * 1000)}</b><small>${c.name} · ${c.month === data.month ? "Joined" : "Monthly challenge"}</small></span>`,
        icon("chev", 16),
      ],
      "challenge card",
    );
  const profileRow = (p) =>
    row(
      "profile " + p.id,
      person(p),
      p.name,
      "@" + p.handle,
      p.following === 1 ? icon("check") : p.following === 0 ? "Requested" : icon("chev", 16),
    );
  // This week so far, in three figures: what the streak's dots are made of.
  function weekTotals(days) {
    const from = +days[0].date, acts = (opts.account?.acts || []).filter(a => !a.sample && a.start >= from && a.start <= Date.now());
    if (!acts.length) return null;
    const dist = acts.reduce((t, a) => t + (a.sum?.dist || 0), 0), secs = acts.reduce((t, a) => t + (a.sum?.moving ?? a.sum?.secs ?? 0), 0);
    const fig = (v, k) => html`<div><b>${v}</b><small>${k}</small></div>`;
    return html`<div class="weekTotals" aria-label="This week">${fig(acts.length, acts.length === 1 ? "activity" : "activities")}${dist > 0 && fig(Math.round(dist / metres).toLocaleString("en-GB") + " " + unit, "distance")}${secs > 0 && fig(duration(secs), "moving")}</div>`;
  }
  function week() {
    const now = new Date(), { days, streak } = trainingWeeks(opts.account.acts, now, 1);
    return html`<section class="streak card" aria-label="Weekly streak">
      <header>${button("progress", ["Your streak",icon("chev",16)], "streakLink", "View your weekly progress")}
        ${self() && round("reloadFeed","refresh","Refresh feed")}</header>
      ${weekTotals(days)}
      <div class="week">
        <div class="count">${icon("flame",35)}<strong>${streak}</strong><small>${streak===1?"week":"weeks"}</small></div>
        ${days.map(({date,done},i)=>html`<div class="weekday" ${date.toDateString()===now.toDateString() && html`aria-current="date"`}>
          <small>${"MTWTFSS"[i]}</small><span class="${done?"done":""}" aria-label="${date.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})+(done?", active":"")}">${date.getDate()}</span>
        </div>`)}
      </div></section>`;
  }
  function tabs() {
    // (Club: the feed, its clubs and their events, one switch between them; the week's streak under the feed)
    const nav = html`<nav class="tabs" aria-label="Club">${[["feed","Feed"],["clubs","Clubs"],["events","Events"]].map(([id,label]) =>
      button("tab " + id,label,"tab " + (tab === id ? "active" : ""),"",tab===id && html`aria-current="page"`))}
      ${tab === "clubs" ? data.clubs.length > 0 && simple("newClub", "Create club")
        : tab === "events" && data.clubs.some((c) => c.mine) && simple("newEvent", "Create event")}</nav>`;
    return tab === "feed" && !opts.noStreak ? [nav, week()] : nav;
  }
  function dashboard() {
    const requests = data.people.filter((p) => p.follower === 0),
      unread = requests.length || (self().notices && data.notices.some((x) => x.made > self().seen));
    const tools = html`<div class="top">
      <div class="grow">${!opts.integrated && !opts.noTitle && html`<h1>Club</h1>`}
      ${tab==="feed" ? button("filter", [sources[feed.source], icon("down", 15)], "feedChoice", "Filter feed · " + sources[feed.source])
        : button("profile "+self().id,[person(self()),"Profile"],"headSelf","Your profile")}</div>
      <div class="tools">${round("search", "search", "Find people and clubs")}
      ${button("notifications", [icon("bell", 21), unread && html`<i class="dot"></i>`], "round", unread ? "Notifications, unread" : "Notifications")}
      ${tab === "feed" && button("compose", [icon("plus", 21), html`<span>Share activity</span>`], "primary share", "Share activity")}</div></div>`;
    let content;
    const upcoming = data.events.filter((e) => e.end > Date.now()).sort((a, b) => a.start - b.start);
    const next = upcoming.find((e) => e.joined) || upcoming[0],
      joined = data.clubs.find((c) => c.joined);
    const upNext =
      next &&
      html`<div class="upcoming mobile"><div class="inlineTitle"><h3>${next.joined ? "Your next outing" : "Up next"}</h3>${simple("tab events", "All events")}</div>${outingCard(next)}</div>`;
    if (tab === "feed") {
      const posts = data.posts;
      const summary = feed.sport !== "all" && activities[feed.sport];
      content = [
        summary && button("clearFeed", [summary, icon("close", 16)], "soft applied", "Clear filters · " + summary),
        posts.length
          ? posts.map((p) => p.personal ? personalCard(p) : postCard(p))
          : filtered()
            ? empty("No matching activities", "Try another filter or return to your feed.",
                button("clearFeed", "Show feed", "primary"))
            : [
                empty("Your feed starts here", "Add an activity or follow friends to see what they’ve shared.", [
                  button("search", "Find friends", "primary"),
                  button("upload", "Add activity"),
                ]),
                upNext,
              ],
        data.more && button("morePosts", "Load earlier activities"),
        button("saved","Saved routes","textbtn savedOnPhone"),
      ];
    } else if (tab === "clubs") {
      content = [
        data.clubs.length
          ? data.clubs.map(clubCard)
          : empty(
              "Start a local club",
              "Bring people together for group outings and a monthly distance challenge.",
              button("newClub", "Create a club", "primary"),
            ),
      ];
    } else {
      const events = upcoming.filter((e) => (kind === "going" ? e.joined : e.sport === kind));
      content = [
        html`<div class="segment" role="group" aria-label="Show events">${[
          ["ride", "Rides"],
          ["run", "Runs"],
          ["going", "Going"],
        ].map(([k, v]) =>
          button(
            "kind " + k,
            [icon(k === "going" ? "check" : k, 18), v],
            "",
            "",
            html`aria-pressed="${String(k === kind)}"`,
          ),
        )}</div>`,
        events.length
          ? events.map((e) => outingCard(e))
          : empty(
              kind === "going" ? "No plans yet" : "No upcoming " + (kind === "ride" ? "rides" : "runs"),
              kind === "going"
                ? "Join an outing to see it here."
                : "Club organisers can publish group outings here.",
              button(
                kind === "going" ? "kind ride" : "tab clubs",
                kind === "going" ? "Find rides" : "Explore clubs",
                "primary",
              ),
            ),
      ];
    }
    const suggestion = data.people.filter((p) => p.following == null && !p.muted).slice(0, 3);
    const rail = html`<aside class="rail">
      ${tab !== "events" && next && html`<div class="railHead"><h3>${next.joined ? "Your next outing" : "Up next"}</h3>${simple("tab events", "All events")}</div>${outingCard(next, true)}`}
      ${joined && tab !== "clubs" && challengeCard(joined)}
      ${suggestion.length > 0 && html`<section class="card suggestions">${line(html`<h3>People to follow</h3>`, simple("search", "See all"))}${suggestion.map(profileRow)}</section>`}
      <section class="card suggestions">${row("saved", "save", "Saved routes")}${row("profile " + self().id, "user", "Your profile")}</section></aside>`;
    return html`${tools}<div class="columns"><section class="timeline">${tabs()}${tab === "feed" && html`<div id="updates" role="status"></div>`}<div class="feed" ${tab === "feed" && html`role="region" aria-label="Activity feed"`}>${content}</div></section>${rail}</div>`;
  }

  const book = new Map(),
    rides = new Map(),
    people = new Map(),
    community = new Map();
  function index(result) {
    for (const c of result.clubs || []) community.set(c.id, c);
    for (const p of result.people || []) people.set(p.id, p);
    for (const p of result.posts || []) {
      if (p.personal) continue;
      book.set(p.id, p);
      if (!people.has(p.author.id)) people.set(p.author.id, p.author);
    }
    for (const e of result.events || []) rides.set(e.id, e);
  }
  function clearData() {
    book.clear();
    rides.clear();
    people.clear();
    community.clear();
    drafts.clear();
    forms.clear();
    replies.clear();
    swapped.clear();
  }
  function privateFeed() {
    if (opts.state.groups) return empty("Train with friends", "Join Fitness + to follow friends, find clubs and plan group workouts.", button("joinPlus","Get started","primary"));
    const posts = data.posts || [];
    return html`<div class="personalFeed">
      <div class="top"><div class="grow">${opts.integrated ? html`<b class="profileName">Your activities</b>` : html`<h1>Club</h1>`}</div>
        <div class="tools">${button("joinPlus", [icon("social",18),"Find friends"],"soft friends")}${round("upload","plus","Add activity")}</div></div>
      ${week()}
      <div class="feed" role="region" aria-label="Activity feed">
        ${data.offline && line(html`<small>Showing activities on this device. Reconnect to see friends and sharing status.</small>`, simple("refresh", "Retry"))}
        ${posts.length ? posts.map(personalCard) : empty("Your first activity", "Import a workout or connect a device. Your activities start private.", [
          button("upload", "Add activity", "primary"), button("activities", "Activities")])}
        ${data.more && button("morePosts", "Load earlier activities")}
      </div></div>`;
  }
  const astraRide = (a) => !!a.indoor && a.sport === "ride" && ["InFlite · Astra", "Astra for Mac"].includes(a.device);
  function localMap(a) {
    const r = a.sum?.route;
    if (!astraRide(a) ||
        !Array.isArray(r) || r.length < 4 || r.length > 96 || r.length % 2 ||
        !r.every(v => Number.isFinite(v) && v >= 0 && v <= 100)) return {};
    return { astraMap:true, shape:Array.from({ length:r.length/2 }, (_,i) => [r[2*i],r[2*i+1]]) };
  }
  function localFeed() {
    const posts = (opts.account?.acts || []).filter(a => !a.sample && a.start <= Date.now())
      .sort((a,b) => b.start - a.start).slice(0, 40).map(a => ({
        personal:true, activity:a.id, recorded:a.start, title:a.name, sport:a.sport, ...localMap(a), ...(astraRide(a) ? { astra:true } : {}),
        distance:a.sum?.dist, seconds:a.sum?.moving ?? a.sum?.secs, ascent:a.sum?.ascent,
      }));
    return { me:null, posts, offline:true };
  }
  const unseen = new Set();
  function updateBadge() {
    const bar = $("#updates");
    if (!bar) return;
    const n = unseen.size;
    if (n && scroll().scrollTop < 80) unseen.clear();
    const label = unseen.size ? "↑ " + n + (n === 1 ? " new activity" : " new activities") : "";
    if (bar.textContent !== label) paint(bar, label && button("newPosts", label, "primary"));
  }
  doc.addEventListener("scroll", () => {
    if (unseen.size && active() && tab === "feed") updateBadge();
  }, { capture:true, passive:true, signal:stop.signal });

  // Reconcile in place. Inserting an activity must not reload photos, reset
  // the route/photo switch or move the card someone is currently reading.
  function reconcile(content) {
    const template = doc.createElement("template");
    paint(template, content);
    const list = shell.querySelector(".feed"), scroller = scroll();
    const old = new Map([...list.querySelectorAll("[data-slot]")].map(node => [node.dataset.slot, node]));
    const anchors = [];
    if (scroller.scrollTop >= 80) {
      const edge = (scroller === doc.scrollingElement ? 0 : scroller.getBoundingClientRect().top)
        + (parseFloat(getComputedStyle($("#updates")).top) || 0);
      for (const node of old.values()) {
        const rect = node.getBoundingClientRect();
        if (rect.bottom > edge) anchors.push([node.dataset.slot,rect.top]);
        if (rect.top > innerHeight) break;
      }
    }
    for (const selector of [".top", ".streak", ".rail"]) {
      const node = shell.querySelector(selector), next = template.content.querySelector(selector);
      if (node && next && !node.isEqualNode(next)) node.replaceWith(next); // (no streak where it's left out: opts.noStreak)
    }
    for (const node of [...list.children]) if (!old.has(node.dataset.slot)) node.remove();
    const fresh = new Map();
    let cursor = list.firstElementChild, leading = anchors.length > 0;
    for (const next of [...template.content.querySelector(".feed").children]) {
      const slot = next.dataset.slot;
      let node = old.get(slot);
      if (node) {
        if (anchors.some(([id]) => id === slot)) leading = false;
        const actions = node.querySelector(".actions"), changed = next.querySelector(".actions");
        if (actions && changed && !actions.isEqualNode(changed)) actions.replaceWith(changed.cloneNode(true));
        if (!node.isEqualNode(next)) {
          node.replaceWith(next);
          if (cursor === node) cursor = next;
          node = next;
        }
      } else {
        if (leading && slot) unseen.add(slot);
        node = next;
      }
      if (slot) fresh.set(slot,node);
      if (node !== cursor) list.insertBefore(node,cursor);
      cursor = node.nextElementSibling;
    }
    while (cursor) {
      const next = cursor.nextElementSibling;
      cursor.remove();
      cursor = next;
    }
    for (const slot of unseen) if (!fresh.has(slot)) unseen.delete(slot);
    for (const [slot,y] of anchors) {
      const node = fresh.get(slot);
      if (!node) continue;
      scroller.scrollTop += node.getBoundingClientRect().top - y;
      break;
    }
  }
  function draw(sync = false) {
    if (!active()) return;
    if (!data) {
      paint(
        shell,
        error
          ? empty("Fitness + couldn’t load", error, button("refresh", "Try again", "primary"))
          : html`<p role="status" class="loading">Loading Fitness +…</p>`,
      );
      return;
    }
    const focused = root.activeElement, key = focused?.dataset?.do;
    const content = data.me ? dashboard() : privateFeed();
    if (sync && data.me && tab === "feed" && $("#updates")) reconcile(content);
    else paint(shell, content);
    updateBadge();
    if (!sheet.open && key && !focused.isConnected) focus(key, shell);
  }
  const feedInterval = () => data?.posts?.length > 160 ? 60000 : 20000;
  const friendProfile = v => v?.name === "profile" && v.id !== self()?.id;
  const friends = watchFriends(opts.owner, stop.signal, () => {
    if (!active()) return;
    if (loading || working || paging || top()?.reading) return friends.wake();
    if (friendProfile(top())) return hydrate(top(), false, true);
    if (sheet.open && !["followers","notifications","profile"].includes(top()?.name)) {
      if ($(".thread")) loadMessages(top());
      return;
    }
    refresh(false, feed, true);
  });
  function cancelBackground() {
    if (!background) return;
    fetchId++;
    background = loading = false;
  }
  async function refresh(force = false, query = feed, quiet = false) {
    if (!active() || (loading && !force)) return;
    const id = ++fetchId, view = top(), stamp = activityStamp();
    const sync = query === feed && !!data?.me;
    const size = sync ? data.posts.length : 0;
    const current = () => active() && fetchId === id && (!quiet || (view === top() && !doc.hidden));
    let failed = false;
    friends.pause();
    loading = true;
    background = quiet;
    if (!quiet) host.classList.add("refreshing");
    error = "";
    try {
      const result = await api("read", {
        ...query, home:true, watch:true, loaded:size,
        revision:sync && stamp === lastActivity && !pending ? data.revision : undefined,
      });
      if (!current()) return;
      lastFeedRead = Date.now();
      if (result.unchanged) return true;
      // Re-check the loaded window, including its tail if new posts displaced
      // the last visible activities. Never append unverified cached posts.
      if (result.me && size && result.more) {
        const tail = data.posts.at(-1).slot;
        const known = new Set(result.posts.map(p => p.slot));
        const reading = tab === "feed" && scroll().scrollTop >= 80;
        while (result.more && (result.posts.length < size ||
            (reading && result.posts.length === size && !known.has(tail)))) {
          const page = await api("feed", { ...query, home:true, after:result.posts.at(-1).slot });
          if (!current()) return;
          const extra = page.posts.filter(p => !known.has(p.slot));
          if (!extra.length) break;
          // Keep through the previous last card, without growing the feed
          // by an entire page each time a single friend posts.
          const end = extra.findIndex(p => p.slot === tail);
          const count = end < 0 ? Math.max(0, size - result.posts.length) : end + 1;
          const added = extra.slice(0,count);
          for (const p of added) known.add(p.slot);
          result.posts.push(...added);
          result.more = page.more || added.length < extra.length;
          delete result.revision;
          if (added.length < extra.length || end >= 0) break;
        }
      }
      lastActivity = stamp;
      if (!result.me) {
        close();
        clearData();
        tab = opts.state.groups ? "clubs" : "feed";
        feed = allPosts;
      } else if (!sheet.open) {
        book.clear();
        rides.clear();
        people.clear();
        community.clear();
      }
      if (!sync || !result.me) unseen.clear();
      data = result.posts ? result : localFeed();
      if (result.me) {
        feed = query;
        index(data);
        people.set(self().id, self());
      }
      draw(sync);
      if (quiet && view && view === top()) show(true);
      ready = true;
      if (pending && !sheet.open) {
        const request = pending;
        pending = null;
        if (data.me) followRequest(request);
        else visit("joinPlus", "", { request });
      }
      return true;
    } catch (e) {
      if (!active() || fetchId !== id) return;
      failed = true;
      error = e.message;
      if (!data || data.offline) {
        data = localFeed();
        draw();
      } else if (!quiet) toast("Refresh failed. Try again.");
      return false;
    } finally {
      if (fetchId === id) {
        loading = background = false;
        host.classList.remove("refreshing");
        if (active() && (failed || self())) friends.next(!failed, feedInterval());
      }
    }
  }
  function followRequest(request) {
    if (request?.profile) {
      if (request.profile === self().id) return visit("profile",request.profile);
      visit("search","",{profile:request.profile});
    }
    else if (request?.saved) visit("saved");
    else if (request?.people) visit("followers");
    else if (request?.search) visit("search");
    else if (request?.compose) visit("compose");
    else if (request?.activity) choose(request.activity).catch((e) => problem(e.message));
  }
  async function updateFeed(query) {
    close();
    if (await refresh(true, query)) {
      positions.feed = 0;
      if (tab === "feed" && !sheet.open) {
        scroll().scrollTop = 0;
        focus("filter", shell);
      }
    }
  }
  async function loadEarlier() {
    if (paging || !data.more) return;
    cancelBackground();
    if (loading) return;
    const current = data;
    const id = fetchId;
    const btn = $('[data-do="morePosts"]');
    paging = true;
    if (btn) btn.textContent = "Loading…";
    try {
      const result = await api("feed", { ...feed, home:true, after:data.posts.at(-1)?.slot });
      if (!active() || id !== fetchId || current !== data) return;
      index(result);
      const known = new Set(data.posts.map((p) => p.slot));
      data.posts.push(...result.posts.filter((x) => !known.has(x.slot)));
      data.more = result.more;
      delete data.revision;
      draw(!!self());
    } finally {
      paging = false;
      if (active() && self()) friends.next(true);
      if (btn) btn.textContent = "Load earlier activities";
    }
  }
  function profileScreen(id, v) {
    const own = id === self().id,
      p = own ? self() : people.get(id);
    if (!p) return lost();
    const items = (v.items || data.posts).map((x) => book.get(x.id)).filter((x) => x?.author.id === id);
    const requests = data.people.filter((x) => x.follower != null);
    return [
      own ? "Your profile" : "Profile",
      html`<div class="profile">${person(p, true)}<h2>${p.name}</h2><small>@${p.handle}</small></div>
      ${
        own
          ? block(
              row(
                "followers",
                "social",
                "Followers and requests",
                requests.length + (requests.length === 1 ? " person" : " people"),
              ),
              row("saved", "save", "Saved routes"),
              row("settings", "gear", "Fitness + settings", "Privacy and notifications"),
            )
          : block(
              row(
                (p.following != null ? "withdraw " : "follow ") + id,
                "user",
                p.following === 1
                  ? "Unfollow"
                  : p.following === 0
                    ? "Cancel follow request"
                    : "Request to follow",
              ),
              row("mute " + id, "eye", p.muted ? "Unmute" : "Mute", "Control what appears in your feed"),
            )
      }
      ${heading(own ? "Your posts" : "Shared activities")}
      ${items.length ? items.map((q) => row("detail " + q.id, q.sport, q.title, scope(q) + " · " + distance(q.distance))) : hint("No visible activities yet.")}
      ${v.more && simple("older", "Load earlier posts")}`,
      own && primary("compose", "Share activity", "plus"),
    ];
  }
  function follower(p) {
    return html`<div class="personRow">${profileRow(p)}<div class="options">${p.follower === 0 ? button("approve " + p.id, "Approve", "primary") : null}
      ${button("decline " + p.id, p.follower === 0 ? "Decline" : "Remove")}</div></div>`;
  }
  function clubScreen(c, v) {
    if (!c) return lost();
    const events = data.events.filter((e) => e.club === c.id),
      posts = (v.items || data.posts)
        .map((x) => book.get(x.id))
        .filter((x) => x?.club === c.id && x.scope === "club");
    return [
      "Club",
      html`<div class="landClub">${art(c.sport)}${crest(c.sport)}</div><div class="intro"><h2>${c.name}</h2><small>${c.place} · ${c.members} ${c.members === 1 ? "member" : "members"}</small></div>
      <p class="bodyText">${c.about}</p>
      ${c.joined && challengeCard(c)}${heading("Upcoming outings")}
      ${events.length ? events.map((e) => row("event " + e.id, e.sport, e.title, eventTime(e))) : hint("No outings planned yet.", "calendar")}
      ${c.mine && simple("newEvent " + c.id, "Create event")}
      ${
        c.joined
          ? [
              heading("Club activities"),
              posts.length
                ? posts.map((p) =>
                    row("detail " + p.id, p.sport, p.title, p.author.name + " · " + distance(p.distance)),
                  )
                : hint("No activities shared here yet."),
              v.more && simple("older", "Load earlier posts"),
            ]
          : hint("Members can see club posts. Joining won’t share your activity history.")
      }
      ${c.mine && simple("closeClub " + c.id, "Close club")}`,
      c.joined
        ? [button("compose", "Share activity", "primary"), !c.mine && button("leaveClub " + c.id, "Leave club")]
        : primary("joinClub " + c.id, "Join club", "plus"),
    ];
  }
  function board(c, v) {
    if (!c?.joined) return lost();
    const joined = c.month === data.month;
    return [
      "Club challenge",
      html`<div class="profile"><span class="trophy big">${icon("trophy", 30)}</span>
      <h2>${new Date().toLocaleString("en-GB", { month: "long" })} · ${distance(c.goal * 1000)}</h2><small>${c.name} · ${c.sport === "ride" ? "Cycling" : "Running"}</small></div>
      ${heading("Standings")}
      ${!v.results ? hint("Checking distances…", "trophy") : v.results.length ? block(v.results.map((p, i) => html`<div class="rank"><span>${i + 1}</span>${person(p)}<strong class="grow">${p.id === self().id ? "You" : p.name}</strong><b>${distance(p.metres)}</b></div>`)) : hint("Be the first to join this month.", "trophy")}
      ${hint("Joining shares this month’s total distance for this sport with club members, including earlier sessions. It resets each month at midnight UTC. Your activities remain private.")}`,
      primary("compete " + c.id, joined ? "Leave challenge" : "Join challenge", joined ? "close" : "trophy"),
    ];
  }
  const planDetails = (p) =>
    html`<div class="miniFull">${trace(p.shape)}</div>${hint("The full planned route, including both endpoints, can be downloaded by everyone on Fitness +. Never include a home address.", "pin")}`;
  const planControl = (p, f) =>
    p
      ? [
          toggle(
            "shareTrack",
            "Include " + p.name,
            distance(p.distance) + " · Uses the planned distance.",
            !!f.shareTrack && f.routeVersion === p.version,
          ),
          planDetails(p),
        ]
      : hint(
          p === undefined ? "Checking planned route…" : "To add a course, save a route in Fitness first.",
          "routes",
        );
  function composeEvent(v) {
    const f = forms.get("event") || {},
      p = v.plan,
      own = data.clubs.filter((c) => c.mine);
    if (!own.length) return lost();
    return [
      "New event",
      html`<form id="eventForm">
      ${select(
        "club",
        "Club",
        own.map((c) => [c.id, c.name]),
        f.club || v.id,
      )}
      ${select("sport", "Activity", sports, f.sport || club(v.id)?.sport)}
      ${input("title", "Title", f.title, 70, "Sunday coast loop")}
      ${input("place", "Meeting place", f.place, 120, "A public landmark")}
      ${field("Start · " + tz, html`<input name="start" type="datetime-local" value="${f.start || ""}">`)}
      ${field("Duration in minutes", html`<input type="number" name="minutes" inputmode="numeric" min="1" max="1440" value="${f.minutes ?? 90}">`)}
      ${field("Distance in " + unit, html`<input type="number" name="distance" min="0.1" step="any" inputmode="decimal" value="${f.distance || ""}">`)}
      ${input("pace", "Pace and regrouping", f.pace, 42, "24–26 km/h · No drop")}
      ${notes("description", "Details", f.description, 400)}
      <div id="eventPlan">${planControl(p, f)}</div>
      ${hint("The event and meeting place will be visible to everyone on Fitness +. You’ll be added as the organiser.", "social")}</form>`,
      primary("createEvent", "Publish event", "calendar"),
    ];
  }
  function eventScreen(e, v) {
    if (!e) return lost();
    const type = e.sport === "ride" ? "ride" : "run",
      past = e.end <= Date.now(),
      joined = !!e.joined,
      wx = v.forecast;
    const weather =
      wx && Number.isFinite(wx.temp)
        ? html`<div class="row weather">${icon("cloud", 24)}<div class="grow"><b>${Math.round(wx.temp)}°C · Route start</b><small>${wx.pop != null ? wx.pop + "% rain · " : ""}${wx.wind != null ? Math.round(metric ? wx.wind : wx.wind * 0.62137) + (metric ? " km/h" : " mph") + " wind" : ""}</small></div></div>`
        : e.shape &&
          hint(
            v.forecast === undefined ? "Checking the route forecast…" : "No forecast for this start time yet.",
            "cloud",
          );
    return [
      "Group " + type,
      html`<div class="eventSummary">
      <div class="fullmap">${e.shape ? trace(e.shape) : art(e.sport)}${button("club " + e.club, [crest(e.sport), e.clubName], "host mapHost")}</div>
      <div class="eventHeading"><h2>${e.title}</h2>${e.shape && saveButton(e)}</div>
      <div class="summaryRow">${icon("calendar", 17)}${eventTime(e)}</div><div class="summaryRow">${icon("pin", 17)}${e.place}</div>
      <div class="tripNumbers">${stat("Distance", distance(e.distance))}${stat(type === "ride" ? "Speed" : "Pace", e.pace)}${e.ascent != null && stat("Elevation", climb(e.ascent))}</div>
      <div class="line attendees"><div>${icon("social", 18)}<b>${e.count} going</b></div>${joined && html`<strong class="yes">${icon("check", 16)}You’re going</strong>`}</div>
      <p>${e.description}</p>${e.shape && simple("track " + e.id, "Download GPX")}</div>
      ${
        !past &&
        html`<div class="eventExtras">${weather}${
          joined
            ? row(
                "calendar " + e.id,
                "calendar",
                e.inCalendar ? "In Calendar" : "Add to Calendar",
                e.inCalendar ? "Personal edits will be kept." : "Your training plan won’t change.",
                e.inCalendar ? "Remove" : "Add",
              )
            : toggle("calendar", "Add to Calendar", "Your training plan won’t change.", !!v.calendar)
        }</div>`
      }
      ${joined && !past && button((e.mine ? "cancel " : "leave ") + e.id, e.mine ? "Cancel event" : "Leave " + type, "textbtn danger leaveLink")}`,
      past
        ? null
        : joined
          ? primary("chat " + e.id, "Open " + type + " chat", "comment")
          : html`<div class="confirmArea">${primary("join " + e.id, "Confirm place", "check")}<small>${icon("social", 14)}Attendees can see your name in the group chat.</small></div>`,
    ];
  }
  function editor(v) {
    const d = drafts.get(v.id),
      a = byId(data.activities, d?.activity);
    if (!a || !d) return lost();
    const choices = [
      ["private", "Only me"],
      ["friends", "Approved followers"],
      ...data.clubs.filter((c) => c.joined).map((c) => [c.id, c.name]),
    ];
    if (d.scope === "club" && !club(d.club)?.joined) {
      d.scope = "private";
      d.club = null;
    }
    const image = d.photoData
      ? "data:image/jpeg;base64," + d.photoData
      : d.photo
        ? "/api/fitness/social/photo?id=" + d.id + "&v=" + d.version
        : null;
    return [
      d.id ? "Edit post" : "Share activity",
      html`<div class="workoutSource"><span>${icon(a.sport, 23)}</span><div class="grow"><b>${a.title}</b><small>${distance(a.distance)} · ${duration(a.seconds)} · ${day(a.start)}</small></div>${round("discard", "repeat", "Discard changes")}</div>
      <form id="editForm">${input("title", "Title", d.title)}${notes("caption", "Caption", d.caption)}
      ${select("audience", "Who can see this?", choices, d.club || d.scope)}
      <small id="audienceNote">${sharing(d)}</small>
      <div class="picture">${image ? html`<img alt="Photo preview" src="${image}">${simple("removePhoto", "Remove photo")}` : html`<label>${icon("photo", 18)} Add a photo<input type="file" name="picture" accept="image/jpeg,image/png,image/webp,image/avif"></label>`}</div>
      ${a.shape ? [
        a.astraMap ? toggle("plot", "Show Astra map", "Include the full virtual path you rode.", d.plot)
          : toggle("plot", "Show trimmed map", "Both ends of the route stay hidden.", d.plot),
        html`<div id="mapPreview" ${!d.plot && "hidden"}><div class="miniFull">${trace(a.shape, false, a.astraMap)}</div>
          ${!a.astraMap && hint("A partial route may still reveal familiar roads.", "pin")}</div>`
      ] : hint("No suitable route outline for this activity.", "map")}
      ${hint("Shared activities show the date. Your exact start time, heart rate, power and original file stay private. Check your title, caption and photo for location clues.")}</form>`,
      primary("preview", "Preview post", "eye"),
    ];
  }
  function preview(v) {
    const d = drafts.get(v.id),
      a = byId(data.activities, d?.activity);
    if (!a || !d) return lost();
    const p = { ...a, ...d, author: self(), shape: d.plot ? a.shape : null };
    return [
      "Preview post",
      html`${postCard(p, true)}
      <div class="previewScope"><div>${icon(d.scope === "private" ? "lock" : "social", 19)}<b>${scope(p)}</b>${simple("back", "Edit")}</div>
        <small>${sharing(p)} ${!d.plot ? "The route is hidden." : a.astraMap ? "The full virtual route is included." : "Only a trimmed route outline is included."}</small></div>`,
      primary(
        "post",
        d.id ? "Save changes" : d.scope === "private" ? "Save privately" : "Share post",
        d.scope === "private" ? "lock" : "share",
      ),
    ];
  }
  function conversation(v) {
    const chat = v.name === "chat",
      item = chat ? rides.get(v.id) : book.get(v.id);
    if (!item || (chat && !item.joined)) return lost();
    const saved = replies.get(v.id) || "";
    return [
      chat ? "Group chat" : "Comments",
      html`<div class="topic"><b>${item.title}</b><small>${chat ? item.count + " going · " + when(item.start) : item.author.name}</small></div>
      ${chat && hint("Only attendees can read this event chat, including anyone joining later.", "social")}
      <div class="thread" aria-live="polite">${threadBody(v)}</div>`,
      html`<form class="reply" id="reply">${person(self())}<textarea name="reply" id="replyBox" maxlength="360" rows="1" aria-label="${chat ? "Group message" : "Comment"}" placeholder="${chat ? "Message the group…" : "Add a comment…"}">${saved}</textarea>
       <button type="submit" class="primary" aria-label="Send" ${!saved.trim() && "disabled"}>${icon("send", 19)}</button></form>`,
    ];
  }
  function threadBody(v) {
    if (!v.messages) return hint("Loading messages…", "comment");
    if (!v.messages.length) return hint("Start the conversation.", "comment");
    return v.messages.map(
      (
        m,
      ) => html`<div class="message">${person(m.author)}<div class="grow"><b>${m.author.id === self().id ? "You" : m.author.name}</b>
      <small>${when(m.made)}</small><p>${m.body}</p></div>${m.author.id === self().id && round("removeMessage " + m.id, "close", "Remove message", "dim")}</div>`,
    );
  }
  const resultList = (v) => [
    v.hits?.clubs.length
      ? [heading("Clubs"), v.hits.clubs.map((c) => row("club " + c.id, crest(c.sport), c.name, c.place))]
      : null,
    v.hits?.people.length ? [heading("People"), v.hits.people.map(profileRow)] : null,
    !v.hits
      ? hint("Searching…", "search")
      : !v.hits.people.length &&
        !v.hits.clubs.length &&
        hint("No matches yet. Only people who join Fitness + appear here.", "search"),
  ];
  const lost = () => [
    "Unavailable",
    hint("This item is no longer available. Close and refresh Fitness +."),
    primary("close", "Close"),
  ];
  const confirmAction = (title, note, act, label) => [
    title,
    hint(note, "shield"),
    [button("back", "Cancel"), button(act, label, "primary")],
  ];

  function screen(v) {
    const { name, id } = v;
    const p = book.get(id),
      c = community.get(id);
    const requests = data.people?.filter((u) => u.follower === 0) || [];
    switch (name) {
      case "joinPlus":
        return [
          "Join Fitness +",
          html`<div class="welcomePhoto">${art("hills")}<span>${icon("social",32)}</span></div>
            <div class="intro"><h3>Train with friends</h3><p>See activities friends share, join clubs and plan group rides and runs.</p></div>
            ${block(row("privacy", "lock", "You choose what to share", "Your activities stay private until you share them."))}
            ${hint("Joining makes your name and @handle searchable. You approve each follower. You can leave from your profile.", "user")}`,
          primary("enable", "Join Fitness +", "social"),
        ];
      case "privacy":
        return [
          "Your privacy",
          [
            block(
              row(
                "close",
                "user",
                "Followers need your approval",
                "Your name and handle appear in searches once you join.",
              ),
            ),
            hint(
              "Activities start private. Your audience can include approved followers or everyone in a club, including future members.",
            ),
            hint(
              "Public events and any planned course you choose to include are visible to everyone in Fitness +.",
              "calendar",
            ),
            hint(
              "Event chat is stored by InFlite for attendees. Keep sensitive details out of chat.",
              "comment",
            ),
          ],
          primary("close", "Done"),
        ];
      case "profile":
        return profileScreen(id, v);
      case "followers":
        return [
          "Followers",
          [
            requests.length ? [heading("Requests"), requests.map(follower)] : null,
            heading("Approved followers"),
            data.people.some((u) => u.follower === 1)
              ? data.people.filter((u) => u.follower === 1).map(follower)
              : hint("Nobody approved yet."),
            heading("Following"),
            data.people.filter((u) => u.following != null).map(profileRow),
          ],
          primary("search", "Find people", "search"),
        ];
      case "settings":
        return [
          "Fitness + settings",
          [
            block(
              row("privacy", "lock", "Sharing and privacy"),
              row("notices", "bell", "Activity notification dot", self().notices ? "On" : "Off"),
            ),
            hint(
              "Follower requests always appear in Notifications. Your theme and units follow Fitness.",
              "gear",
            ),
            heading("Muted people"),
            data.people.filter((u) => u.muted).map(profileRow),
            simple("disable", "Turn off Fitness +"),
          ],
        ];
      case "disable":
        return confirmAction(
          "Turn off Fitness +?",
          "This permanently removes your Fitness + profile, posts, clubs you manage, memberships, messages and reactions. Your original activities and personal Calendar entries stay in place. Cancel upcoming events you organise first.",
          "doDisable",
          "Turn off",
        );
      case "search":
        return [
          "Find people & clubs",
          html`<label class="searchBar">${icon("search")}<input type="search" name="search" aria-label="Search" maxlength="64" placeholder="Name, @handle, club or town" value="${v.query || ""}"></label><div id="results">${resultList(v)}</div>`,
        ];
      case "notifications":
        return [
          "Notifications",
          [
            requests.length ? [heading("Follower requests"), requests.map(follower)] : null,
            data.notices.length
              ? [
                  heading("Recent messages"),
                  data.notices.map((n) =>
                    row(
                      n.post ? "comments " + n.post : "chat " + n.outing,
                      "comment",
                      n.name + " · " + n.title,
                      when(n.made),
                    ),
                  ),
                ]
              : null,
            !data.notices.length && !requests.length && hint("You’re all caught up.", "bell"),
          ],
          simple("settings", "Fitness + settings"),
        ];
      case "filter": {
        const options = (name, choices) => Object.entries(choices).map(([id, label]) =>
          html`<label><input type="radio" name="${name}" value="${id}" ${feed[name] === id && "checked"}><span>${label}</span></label>`,
        );
        return [
          "Filter feed",
          html`<form id="feedForm">
            <fieldset><legend>Posts from</legend><div class="sourceGrid">${options("source", sources)}</div></fieldset>
            <fieldset><legend>Activity</legend><div>${options("sport", activities)}</div></fieldset>
          </form>`,
          [simple("clearFeed", "Reset"), primary("applyFeed", "Show activities")],
        ];
      }
      case "newClub": {
        const f = forms.get("club") || {};
        return [
          "New club",
          html`<form id="clubForm">${input("name", "Club name", f.name, 54)}${input("place", "Town or region", f.place, 70)}
          ${select(
            "sport",
            "Main activity",
            [
              ["ride", "Cycling"],
              ["run", "Running"],
            ],
            f.sport,
          )}
          ${field("Monthly challenge · " + unit, html`<input type="number" min="1" step="any" inputmode="decimal" name="goal" value="${f.goal ?? 100}">`)}
          ${notes("about", "About the club", f.about, 280)}${hint("Anyone on Fitness + can find and join this club. You’ll manage its events. Use a public place, not a home address.", "social")}</form>`,
          primary("createClub", "Create club", "plus"),
        ];
      }
      case "club":
        return clubScreen(c, v);
      case "leaveClub":
        return confirmAction(
          "Leave " + c?.name + "?",
          "Your posts for this club will become private. Your event bookings will stay in place.",
          "doLeaveClub " + id,
          "Leave club",
        );
      case "closeClub":
        return confirmAction(
          "Close club?",
          "Cancel any upcoming events first. Closing removes this club, its members, events and standings. Club posts become private.",
          "doCloseClub " + id,
          "Close club",
        );
      case "board":
        return board(c, v);
      case "newEvent":
        return composeEvent(v);
      case "event":
        return eventScreen(rides.get(id), v);
      case "leave":
        return confirmAction(
          "Leave this outing?",
          "Group chat access ends and your unedited Calendar entry will be removed. Messages you already sent remain visible.",
          "doLeave " + id,
          "Leave",
        );
      case "cancel":
        return confirmAction(
          "Cancel this event?",
          "This removes the event, group chat, and unedited Calendar entries for all attendees.",
          "doCancel " + id,
          "Cancel event",
        );
      case "compose":
        return [
          "Share activity",
          [
            hint("Recent completed rides and runs from your account. You choose the audience before sharing."),
            data.activities.length
              ? block(
                  data.activities.map((a) =>
                    row(
                      "choose " + a.id,
                      a.sport,
                      a.title,
                      day(a.start) + " · " + distance(a.distance),
                      drafts.has(a.id)
                        ? html`<span class="draftBadge">Draft</span>`
                        : a.post
                          ? "Edit"
                          : icon("chev", 17),
                    ),
                  ),
                )
              : empty(
                  "No rides or runs yet",
                  "Import a completed activity in Fitness to get started.",
                  button("activities", "Activities", "primary"),
                ),
            hint("Drafts stay in this tab until you reload, sign out or close Fitness.", "today"),
          ],
        ];
      case "edit":
        return editor(v);
      case "preview":
        return preview(v);
      case "discard":
        return confirmAction(
          "Discard changes?",
          "This clears your draft. Your original activity and any published post won’t change.",
          "resetDraft",
          "Discard",
        );
      case "detail":
        return p
          ? [
              "Activity",
              [
                postCard(p, true),
                hint(
                  p.astraMap ? "Astra shows the virtual path ridden, without GPS coordinates." : p.shape
                    ? "Only a trimmed outline is available. It contains no GPS coordinates."
                    : "Route hidden.",
                  "map",
                ),
                self().id === p.author.id && hint(sharing(p)),
                p.shape && !p.astraMap && self().id !== p.author.id && saveButton(p),
              ],
              [
                button("more " + id, self().id === p.author.id ? "Manage post" : "Options"),
                button("comments " + id, "Comments", "primary"),
              ],
            ]
          : lost();
      case "more":
        return !p
          ? lost()
          : p.author.id === self().id
            ? [
                "Post options",
                [
                  row("detail " + id, "eye", "View shared post", scope(p)),
                  row("choose " + p.activity, "share", "Edit post or audience"),
                  p.scope !== "private" &&
                    row("onlyMe " + id, "lock", "Make private", "Only you will see this activity"),
                  row("delete " + id, "close", "Remove post", "Keep the original activity"),
                ],
              ]
            : [
                "Post options",
                [
                  row("profile " + p.author.id, person(p.author), p.author.name, "View profile"),
                  row("mute " + p.author.id, "eye", "Mute " + p.author.name, "Hide their posts from your feed"),
                  row("report " + id, "flag", "Report and hide post"),
                ],
              ];
      case "delete":
        return confirmAction(
          "Remove this post?",
          "Comments and cheers will be deleted. The original activity will stay in Fitness.",
          "removePost " + id,
          "Remove",
        );
      case "report":
        return [
          "Report post",
          [
            notes("reason", "Tell us what’s wrong", "", 180),
            hint("This will hide the post and record a report for review.", "flag"),
          ],
          primary("doReport " + id, "Report and hide", "flag"),
        ];
      case "comments":
      case "chat":
        return conversation(v);
      case "saved":
        return [
          "Saved routes",
          !v.saved
            ? hint("Loading routes…", "routes")
            : [
                heading("Event courses"),
                v.saved.events.map((e) => row("event " + e.id, e.sport, e.title, distance(e.distance))),
                heading("Shared outlines"),
                v.saved.posts.map((p) =>
                  row("detail " + p.id, p.sport, p.title, p.author.name + " · " + distance(p.distance)),
                ),
                hint(
                  "Saved outlines follow the author’s sharing choices. Only event courses can be downloaded.",
                  "routes",
                ),
              ],
        ];
      default:
        return lost();
    }
  }
  const align = () => {
    if (!sheet.open) return;
    const vp = globalThis.visualViewport;
    const keyboard =
      vp &&
      vp.scale < 1.06 &&
      (innerHeight - vp.height > 105 || (innerHeight < 500 && root.activeElement?.matches("input,textarea")));
    host.classList.toggle("typing", !!keyboard);
    sheet.style.setProperty("--usable", vp?.scale === 1 ? vp.height + "px" : "100dvh");
    sheet.style.setProperty(
      "--lift",
      keyboard ? Math.max(0, innerHeight - vp.height - vp.offsetTop) + "px" : "0px",
    );
    if (keyboard && root.activeElement?.closest(".scroll"))
      root.activeElement.scrollIntoView({ block: "nearest" });
  };
  function sizeReply() {
    const input = $("#replyBox");
    if (!input) return;
    input.style.height = "auto";
    input.style.height = Math.min(108, input.scrollHeight + 2) + "px";
    $("#reply button").disabled = working || !input.value.trim();
  }
  function show(keep = false) {
    if (!active() || !top()) return;
    const v = top(),
      visible = sheet.open;
    const y = keep ? $(".scroll")?.scrollTop || 0 : v.scroll || 0,
      key = keep ? root.activeElement?.dataset?.do : v.focus;
    const [title, body, foot] = screen(v);
    panel.dataset.screen = v.name;
    paint(
      panel,
      html`<div class="sheetHead"><span class="grip"></span>${pages.length > 1 && round("back", "back", "Back")}
      <h2 id="sheet-title" tabindex="-1">${title}</h2><div class="pop" role="status"></div>${round("close", "close", "Close")}</div>
      <div class="scroll">${body}</div><div class="problem" role="alert" hidden></div>${foot && html`<div class="sheetFoot">${foot}</div>`}`,
    );
    if (!visible) sheet.showModal();
    $(".scroll").scrollTop = y;
    sizeReply();
    align();
    if (key) focus(key, panel);
    else $("#sheet-title").focus({ preventScroll: true });
  }
  function problem(message) {
    if (!active()) return;
    if (!sheet.open) return toast(message);
    const box = $(".problem");
    box.hidden = false;
    box.textContent = message;
  }
  function visit(name, id = "", extra = {}) {
    if (!active()) return;
    cancelBackground();
    if (!sheet.open) opener = root.activeElement?.dataset?.do;
    if (top()) {
      top().scroll = $(".scroll").scrollTop;
      top().focus = root.activeElement?.dataset?.do;
    }
    clearToast();
    friends.pause();
    const v = { name, id, ...extra };
    pages.push(v);
    show();
    hydrate(v);
    if (["followers","notifications","profile"].includes(name) && !friendProfile(v)) friends.wake();
  }
  function close() {
    if (!sheet.open) return;
    cancelBackground();
    clearTimeout(searchTimer);
    clearToast();
    const sharing = ["compose", "edit", "preview"].includes(top()?.name);
    pages.length = 0;
    sheet.close();
    panel.replaceChildren();
    host.classList.remove("typing");
    focus(opener, shell);
    if (active() && self()) {
      // Closing a share preview leaves the feed unchanged. Keep the original
      // refresh deadline, including an immediate catch-up after a long edit.
      const remaining = lastFeedRead + feedInterval() - Date.now();
      if (sharing && remaining > 0) friends.next(true, remaining);
      else friends.wake();
    }
  }
  function pop() {
    if (!sheet.open) return false;
    if (pages.length === 1) close();
    else {
      cancelBackground();
      clearToast();
      pages.pop();
      show();
      hydrate(top());
      if (!$(".thread") && !friendProfile(top())) friends.wake();
    }
    return true;
  }
  async function loadMessages(v, move = false) {
    if (doc.hidden || !active() || top() !== v) return;
    if (v.reading && !move && !working) return;
    const seq = ++threadId;
    v.reading = true;
    friends.pause();
    try {
      const { messages } = await api("thread", { id: v.id, event: v.name === "chat" });
      if (seq !== threadId || !active() || top() !== v || !$(".thread")) return;
      const list = $(".scroll"),
        pinned = list.scrollHeight - list.scrollTop <= list.clientHeight + 40;
      if (v.readError && $(".problem").textContent === v.readError) $(".problem").hidden = true;
      v.readError = null;
      if (JSON.stringify(v.messages) !== JSON.stringify(messages)) {
        v.messages = messages;
        paint($(".thread"), threadBody(v));
      }
      if (move || pinned) list.scrollTop = list.scrollHeight;
      friends.next(true,12000);
    } catch (e) {
      if (seq !== threadId || top() !== v || !active()) return;
      if (e.status === 403 || e.status === 404) {
        v.messages = null;
        close();
        toast(e.message);
        return;
      }
      // Leave the last conversation and unsent reply intact during a dropout.
      v.readError = "Reconnecting…";
      problem(v.readError);
      friends.next(false,12000);
    } finally {
      if (seq === threadId) v.reading = false;
    }
  }
  async function search(v) {
    const seq = ++requestId;
    try {
      const r = await api("search", v.profile ? {profile:v.profile} : {q:v.query || ""});
      if (!active() || top() !== v || seq !== requestId) return;
      index(r);
      if (v.profile) {
        const id = v.profile;
        v.profile = null;
        if (people.has(id) && r.people.some(p=>p.id===id)) {
          close();
          return visit("profile",id);
        }
        problem("This profile is unavailable.");
      }
      v.hits = r;
      paint($("#results"), resultList(v));
    } catch (e) {
      if (top() === v && seq === requestId) problem(e.message);
    }
  }
  async function hydrate(v, more = false, quiet = false) {
    const profile = friendProfile(v);
    const request = ++requestId;
    const current = () => active() && top() === v && request === requestId;
    if (profile) {
      v.reading = request;
      friends.pause();
    }
    let failed = false;
    try {
      if (v.name === "search") {
        await search(v);
        return;
      }
      if (v.name === "chat" || v.name === "comments") {
        await loadMessages(v, true);
        return;
      }
      if (v.name === "newEvent") {
        const { plan } = await api("plan");
        if (!current()) return;
        v.plan = plan;
        paint($("#eventPlan"), planControl(plan, forms.get("event") || {}));
        return;
      }
      if (v.name === "event" && rides.get(v.id)?.shape) {
        const { forecast } = await api("forecast", { id: v.id }).catch(() => ({ forecast: null }));
        if (current()) {
          v.forecast = forecast;
          show(true);
        }
        return;
      }
      if (v.name === "board") {
        const result = await api("board", { id: v.id });
        if (current()) {
          v.results = result.standings;
          show(true);
        }
      }
      if (v.name === "saved") {
        const saved = await api("saved");
        if (current()) {
          index(saved);
          v.saved = saved;
          show(true);
        }
      }
      if (v.name === "profile" || v.name === "club") {
        const loaded = quiet ? v.items?.length || 0 : 0;
        const result = await api("feed", {
          [v.name === "profile" ? "person" : "club"]: v.id,
          ...(profile && !more ? {watch:true, loaded, revision:quiet ? v.revision : undefined} : {}),
          ...(more ? cursor(v.items?.at(-1)) : {}),
        });
        if (!current() || result.unchanged) return;
        while (result.more && result.posts.length < loaded) {
          const page = await api("feed", {person:v.id,...cursor(result.posts.at(-1))});
          if (!current()) return;
          result.posts.push(...page.posts);
          result.more = page.more;
          delete result.revision;
        }
        if (current()) {
          if (profile && result.people?.length === 0) people.delete(v.id);
          v.revision = result.revision;
          index(result);
          v.items = [...(more ? v.items || [] : []), ...result.posts];
          v.more = result.more;
          show(true);
        }
      }
    } catch (e) {
      failed = true;
      if (profile && current() && e.status === 403) close();
      else if (current() && !quiet) problem(e.message);
    } finally {
      if (profile && v.reading === request) {
        v.reading = null;
        if (current()) friends.next(!failed);
      }
    }
  }

  async function change(op, body = {}, done) {
    if (working) return;
    cancelBackground();
    if (friendProfile(top())) requestId++;
    working = true;
    opts.busy(true);
    host.toggleAttribute("aria-busy", true);
    clearToast();
    const v = top();
    try {
      const result = await api(op, body);
      friends.announce();
      if (data) delete data.revision;
      if (!active()) return;
      if (op === "heart" || (op === "save" && !body.event)) {
        updatePost(body.id, (post) => {
          if (op === "save") post.saved = body.on;
          else if (post.liked !== body.on) {
            post.liked = body.on;
            post.likes = Math.max(0, post.likes + (body.on ? 1 : -1));
          }
        });
        if (v === top()) done?.(result);
        return;
      }
      if (op === "send" || op === "removeMessage") {
        if (v !== top()) return;
        if (op === "send") {
          const field = $("#replyBox");
          v.message = null;
          if (field.value.trim() === body.body) {
            field.value = "";
            replies.delete(v.id);
          }
          sizeReply();
          field.focus({ preventScroll: true });
        }
        const removed = op === "removeMessage" && byId(v.messages, body.id);
        await loadMessages(v, op === "send");
        if (!active() || top() !== v) return;
        if (v.name === "comments") {
          updatePost(v.id, (post) => {
            post.comments = Math.max(0, post.comments + (op === "removeMessage" ? -1 : 1));
          });
        }
        if (removed)
          toast("Message removed", () =>
            change("send", { id: v.id, event: v.name === "chat", message: body.id, body: removed.body }),
          );
        return;
      }
      const ok = await refresh(true, op === "post" || op === "disable" ? allPosts : feed);
      if (!active()) return;
      if (!ok) {
        close();
        data = null;
        draw();
        return;
      }
      if (v === top() || op === "disable") await done?.(result);
    } catch (e) {
      if (active() && v === top()) problem(e.message);
    } finally {
      working = false;
      if (active() && self() && (!sheet.open || friendProfile(top()))) friends.next(true);
      opts.busy(false);
      host.removeAttribute("aria-busy");
      sizeReply();
    }
  }
  function switchTab(next) {
    close();
    const scroller = scroll();
    positions[tab] = scroller.scrollTop;
    if ((next !== "feed") !== !!opts.state.groups) {
      opts.state.pendingGroup = next;
      return opts.go(next === "feed" ? "feed" : "groups");
    }
    const same = next === tab;
    tab = next;
    draw();
    scroller.scrollTop = same ? 0 : positions[tab] || 0;
    focus(tab === "feed" ? "filter" : "tab " + tab, shell);
    if (same && !working) refresh();
  }
  async function choose(id) {
    const v = top();
    let a = byId(data.activities, id),
      p = book.get(a?.post);
    if (!a || (a.post && !p)) {
      const result = await api("source", { activity: id });
      if (top() !== v || !active()) return;
      a = result.activity;
      data.activities = [a, ...data.activities.filter((x) => x.id !== a.id)];
      p = result.post;
      if (p) book.set(p.id, p);
    }
    if (!drafts.has(id))
      drafts.set(id, {
        activity: id,
        id: p?.id,
        version: p?.version,
        title: p?.title || a.title.slice(0, 70),
        caption: p?.caption || "",
        scope: p?.scope || (v?.club ? "club" : "private"),
        club: p ? p.club : v?.club || null,
        plot: !!p?.shape,
        photo: !!p?.photo,
      });
    visit("edit", id);
  }
  function formValues(name) {
    const form = $("#" + name + "Form"),
      values = Object.fromEntries(new FormData(form));
    if (name === "event" && values.shareTrack) values.routeVersion = top().plan?.version;
    forms.set(name, values);
    return values;
  }
  function act(action) {
    const [op, id] = action.split(" "),
      v = top(),
      p = book.get(id),
      e = rides.get(id),
      c = community.get(id),
      user = people.get(id);
    const again = () => {
      if (top()) {
        show(true);
        hydrate(top());
      }
    };
    const exit = (notice) => {
      close();
      toast(notice);
    };
    const move = (target) => {
      close();
      opts.go(target);
    };
    if (op === "close") {
      close();
      return;
    }
    if (op === "back") {
      pop();
      return;
    }
    if (working) return;
    if (op === "refresh") {
      close();
      draw();
      return refresh(true);
    }
    if (op === "enable") return change("enable", {}, () => {
      close();
      if (v?.request) followRequest(v.request);
      else visit("search");
    });
    if (op === "upload") return opts.upload();
    if (op === "recording") return opts.openActivity(id);
    if (op === "shareRecording") return self() ? choose(id) : visit("joinPlus", "", { request:{activity:id} });
    if (op === "doDisable") return change("disable", {}, () => exit("Fitness + turned off"));
    if (op === "tab") return switchTab(id);
    if (op === "kind" || op === "going") {
      kind = id || "going";
      return switchTab("events");
    }
    if (op === "reloadFeed") return !paging && (!loading || background) && refresh(true);
    if (op === "newPosts") {
      unseen.clear();
      updateBadge();
      scroll().scrollTop = 0;
      return focus("filter", shell);
    }
    if (op === "clearFeed") return updateFeed(allPosts);
    if (op === "applyFeed") return updateFeed(Object.fromEntries(new FormData($("#feedForm"))));
    if (op === "progress") return move("progress");
    if (op === "activities") return move("activities");
    if (op === "undo") {
      const f = undo;
      clearToast();
      return f?.();
    }
    if (op === "older") return hydrate(v, true);
    if (op === "morePosts") return loadEarlier();
    if (op === "notifications") {
      visit(op);
      self().seen = Date.now();
      draw();
      return api("seen").then(() => friends.announce());
    }
    if (op === "notices") return change(op, { on: !self().notices }, again);
    if (op === "swap") {
      if (swapped.has(id)) swapped.delete(id);
      else swapped.add(id);
      return draw();
    }
    if (op === "follow" || op === "withdraw")
      return change(op, { id }, () => {
        again();
        toast(op === "follow" ? "Request sent" : "Updated");
      });
    if (op === "approve" || op === "decline") return change(op, { id }, again);
    if (op === "mute") {
      const muted = !!user?.muted;
      return change(muted ? "unmute" : "mute", { id }, () => {
        close();
        toast(muted ? "Unmuted" : "Muted", () => change(muted ? "mute" : "unmute", { id }));
      });
    }
    if (op === "heart") return change("heart", { id, on: !p.liked }, again);
    if (op === "save") {
      const item = p || e,
        on = !item.saved;
      return change("save", { id, on, event: !!e }, () => {
        item.saved = on;
        again();
        toast(
          on ? "Saved to Routes" : "Route removed",
          on ? null : () => change("save", { id, on: true, event: !!e }, again),
        );
      });
    }
    if (op === "compose") return visit(op, id, { club: v?.name === "club" ? v.id : null });
    if (op === "choose") return choose(id);
    if (op === "removePhoto") {
      Object.assign(drafts.get(v.id), { photo: false, photoData: null });
      return show(true);
    }
    if (op === "preview") {
      const d = drafts.get(v.id);
      if (!d.title.trim()) return problem("Enter a title.");
      return visit("preview", v.id);
    }
    if (op === "resetDraft") {
      const source = pages.at(-2).id;
      drafts.delete(source);
      pop();
      return pop();
    }
    if (op === "post") {
      const d = drafts.get(v.id);
      return change(
        "post",
        {
          activity: d.activity,
          id: d.id,
          version: d.version,
          title: d.title,
          caption: d.caption,
          scope: d.scope,
          club: d.club,
          plot: d.plot,
          photo: d.photoData,
        },
        () => {
          drafts.delete(v.id);
          positions.feed = 0;
          switchTab("feed");
          if (d.scope === "private") visit("profile", self().id);
          toast(
            d.scope === "private"
              ? "Saved privately"
              : d.id
                ? "Post updated"
                : d.scope === "friends"
                  ? "Shared with approved followers"
                  : "Shared with " + scope(d),
          );
        },
      );
    }
    if (["removePost", "onlyMe", "doReport"].includes(op)) {
      return change(
        op === "doReport" ? "report" : op,
        { id, reason: panel.querySelector('[name="reason"]')?.value },
        () => {
          if (p?.activity) drafts.delete(p.activity);
          if (op !== "onlyMe") book.delete(id);
          exit(
            op === "removePost"
              ? "Post removed"
              : op === "doReport"
                ? "Reported and hidden"
                : "Only you can see this post",
          );
        },
      );
    }
    if (op === "createClub") {
      const f = formValues("club");
      return change(op, { ...f, goal: Math.round((Number(f.goal) * metres) / 1000) }, (r) => {
        forms.delete("club");
        switchTab("clubs");
        visit("club", r.id);
      });
    }
    if (op === "joinClub")
      return change(op, { id }, () => {
        again();
        toast("Joined " + c.name);
      });
    if (op === "doLeaveClub" || op === "doCloseClub") {
      return change(op === "doLeaveClub" ? "leaveClub" : "closeClub", { id }, () => {
        for (const d of drafts.values())
          if (d.club === id) {
            d.club = null;
            d.scope = "private";
          }
        exit(op === "doLeaveClub" ? "Left club" : "Club closed");
      });
    }
    if (op === "compete") {
      const on = c.month !== data.month;
      return change(op, { id, on }, () => {
        again();
        toast(on ? "Challenge joined" : "Challenge left", () => change(op, { id, on: !on }, again));
      });
    }
    if (op === "createEvent") {
      const f = formValues("event"),
        start = new Date(f.start).getTime();
      const route = f.shareTrack && v.plan;
      return change(
        op,
        {
          ...f,
          start,
          end: start + Number(f.minutes) * 60000,
          distance: Math.round(Number(f.distance) * metres),
          route: route?.id,
          shareTrack: !!route,
          routeVersion: route?.version,
        },
        (r) => {
          forms.delete("event");
          kind = "going";
          switchTab("events");
          visit("event", r.id);
        },
      );
    }
    if (op === "join" || op === "calendar") {
      const calendar = op === "join" ? !!v.calendar : !e.inCalendar;
      return change(op, { id, calendar, timezone: tz }, (result) => {
        show(true);
        if (result.calendarFull)
          return problem("You’re going, but Calendar is full. Free up space and add it again.");
        if (op === "calendar")
          toast(calendar ? "Added to Calendar" : "Removed from Calendar", () =>
            change("calendar", { id, calendar: !calendar, timezone: tz }, again),
          );
      });
    }
    if (op === "doLeave" || op === "doCancel")
      return change(op === "doLeave" ? "leave" : "cancel", { id }, () => {
        replies.delete(id);
        exit(op === "doLeave" ? "You’ve left the outing" : "Event cancelled");
      });
    if (op === "track")
      return api("track", { id }).then(({ coords }) => {
        if (!active() || v !== top()) return;
        const gpx =
          '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="InFlite Fitness" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>' +
          escape(e.title) +
          "</name><trkseg>" +
          coords.map(([lon, lat]) => '<trkpt lat="' + Number(lat) + '" lon="' + Number(lon) + '"/>').join("") +
          "</trkseg></trk></gpx>";
        const url = URL.createObjectURL(new Blob([gpx], { type: "application/gpx+xml" }));
        const a = doc.createElement("a");
        a.href = url;
        a.download = "fitness-event.gpx";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      });
    if (op === "removeMessage") return change(op, { id });
    visit(op, id);
  }
  function dispatch(action) {
    Promise.resolve()
      .then(() => act(action))
      .catch((e) => problem(e.message));
  }
  listen(root, "click", (event) => {
    const btn = event.target.closest("[data-do]");
    if (btn) {
      event.preventDefault();
      dispatch(btn.dataset.do);
    } else if (event.target === sheet) close();
  });
  listen(sheet, "cancel", (event) => {
    event.preventDefault();
    pop();
  });
  listen(root, "submit", (event) => {
    event.preventDefault();
    const v = top();
    if (event.target.id !== "reply" || !v) return;
    const body = $("#replyBox").value.trim();
    if (!body || working) return;
    if (v.waiting !== body) {
      v.message = token();
      v.waiting = body;
    }
    change("send", { id: v.id, body, event: v.name === "chat", message: v.message || token() });
  });
  listen(root, "keydown", (event) => {
    if (!sheet.open) return;
    event.stopPropagation();
    if (
      event.target.id === "replyBox" &&
      event.key === "Enter" &&
      !event.isComposing &&
      !event.shiftKey &&
      (!navigator.maxTouchPoints || event.ctrlKey || event.metaKey)
    ) {
      event.preventDefault();
      $("#reply").requestSubmit();
    }
  });
  function editInput(t) {
    const v = top();
    if (!v) return;
    if (t.name === "reply") {
      replies.set(v.id, t.value);
      sizeReply();
    }
    if (t.name === "search") {
      v.profile = null;
      v.query = t.value;
      requestId++;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => search(v), 190);
    }
    if (t.name === "calendar") v.calendar = t.checked;
    if (t.form?.id === "clubForm") formValues("club");
    if (t.form?.id === "eventForm") formValues("event");
    if (t.form?.id !== "editForm") return;
    const d = drafts.get(v.id);
    if (t.name === "caption" || t.name === "title") d[t.name] = t.value;
    if (t.name === "audience") {
      d.club = ["private", "friends"].includes(t.value) ? null : t.value;
      d.scope = d.club ? "club" : t.value;
      $("#audienceNote").textContent = sharing(d);
    }
    if (t.name === "plot") {
      d.plot = t.checked;
      $("#mapPreview").hidden = !t.checked;
      if (t.checked) $("#mapPreview").scrollIntoView({ block: "nearest" });
    }
  }
  listen(root, "input", (e) => editInput(e.target));
  listen(root, "change", async (e) => {
    const t = e.target,
      v = top();
    editInput(t);
    if (t.name !== "picture" || !t.files?.[0]) return;
    const d = drafts.get(v.id);
    working = true;
    opts.busy(true);
    try {
      d.photoData = await encodePhoto(t.files[0]);
      if (active() && top() === v) show(true);
    } catch (err) {
      if (active() && top() === v) {
        problem(err.message);
        t.value = "";
      }
    } finally {
      working = false;
      opts.busy(false);
    }
  });
  listen(globalThis.visualViewport, "resize", align);
  listen(globalThis.visualViewport, "scroll", align);
  listen(globalThis, "resize", align);
  listen(root, "focusin", () => requestAnimationFrame(align));
  listen(root, "focusout", () => requestAnimationFrame(align));
  let drag = null;
  listen(panel, "pointerdown", (e) => {
    if (
      innerWidth > 700 ||
      e.pointerType === "mouse" ||
      e.target.closest("button") ||
      !e.target.closest(".sheetHead")
    )
      return;
    drag = { y: e.clientY, t: performance.now() };
    panel.setPointerCapture(e.pointerId);
  });
  listen(panel, "pointermove", (e) => {
    if (drag) sheet.style.translate = "0 " + Math.max(0, e.clientY - drag.y) + "px";
  });
  for (const type of ["pointerup", "pointercancel"])
    listen(panel, type, (e) => {
      if (!drag) return;
      const d = e.clientY - drag.y,
        elapsed = performance.now() - drag.t;
      drag = null;
      sheet.style.translate = "";
      if (type === "pointerup" && (d > 95 || (d > 38 && elapsed < 240))) close();
    });
  function resume() {
    if (!live()) return;
    if (opts.state?.socialRequest) {
      pending = opts.state.socialRequest;
      opts.state.socialRequest = null;
    }
    const next = opts.state.groups ? (opts.state.pendingGroup || (tab==="feed" ? "clubs" : tab)) : "feed";
    opts.state.pendingGroup = null;
    const changed = next !== tab;
    if (changed) { close(); tab = next; }
    const first = !shown;
    shown = true;
    theme();
    if (!ready || changed || first) draw();
    if (pending) refresh(true);
    else if (first || !ready || (!working && !sheet.open && lastActivity !== activityStamp())) refresh(false,feed,ready);
    else if (changed) friends.wake();
  }
  function hide() {
    shown = false;
    friends.pause();
    unseen.clear();
    close();
    tab = "feed";
    clearToast();
    fetchId++;
    host.classList.remove("refreshing");
    loading = background = false;
  }
  function destroy() {
    if (dead) return;
    hide();
    dead = true;
    watcher.disconnect();
    stop.abort();
    clearData();
    data = null;
    host.remove();
    opts.busy(false);
    views.delete(el);
  }
  const controller = { draw: resume, resume, hide, destroy, back: pop, inSheet: () => sheet.open };
  views.set(el, controller);
  return controller;
}
