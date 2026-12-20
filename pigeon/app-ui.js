// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// The page's parts (domRefs), gestures (swiping, holding, pulling, the edge back), haptics, the keyboard, the motion
// between screens, the keys of menus, and toasts.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { $, $compose, $layer, $pop, $ta, $tabbar, $toast, $view, AUTH_VIEWS, esc, pigeonsOn, root, S } from "./app-state.js";
import { cssVar, I, STILL } from "./app-format.js";

// No copying (outside the fields), and no zoom, by a pinch or a double tap (the map and a photo pinch themselves).
const inField = (t) => !!t?.closest?.("input, textarea, [contenteditable]");
/* ---------- pull to refresh (Messages and Friends) ----------
   Pull down from the top: a pigeon drops in, its wings opening as you pull.
   Let go past the line and it flaps while everything syncs. */
const PTR_AT = 70;
// Haptics: a tap of feedback. iPhone's Safari has no vibration API, but
// flipping a switch control gives the system's own tick (iOS 18 and later),
// so a hidden one is flipped; elsewhere, navigator.vibrate. Off in Appearance.
let hapticEl = null;
const hapticsOn = () => { try { return localStorage.getItem("inflight-haptics") !== "0"; } catch (_) { return true; } };
function haptic(kind = "tick") {
  if (!hapticsOn()) return;
  try {
    if (navigator.vibrate && !/iPhone|iPad/.test(navigator.userAgent)) { navigator.vibrate(kind === "success" ? [10, 70, 16] : kind === "heavy" ? [22, 40, 22] : 8); return; }
    if (!hapticEl) { hapticEl = document.createElement("label"); hapticEl.className = "hapt"; hapticEl.setAttribute("aria-hidden", "true"); hapticEl.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.appendChild(hapticEl); }
    // (flipping it would take the focus: it goes straight back to wherever it was, for a keyboard or VoiceOver)
    const tap = () => { const a = document.activeElement; hapticEl.click(); if (a && a !== document.body && a !== document.activeElement && a.isConnected) a.focus({ preventScroll: true }); };
    tap();
    if (kind === "success" || kind === "heavy") setTimeout(tap, kind === "heavy" ? 60 : 110);
  } catch (_) { /* no haptics here */ }
}
/* ---------- getting around by touch ----------
   As on iPhone: swipe in from the left edge to go back (the screen you came
   from shows underneath as you go), swipe a sheet down to close it, swipe a
   photo away, flick a banner up, and tap any empty space to put the keyboard
   away. Escape closes whatever is on top, for a keyboard. */
const EDGE = 28;                                                   // how near the left edge a back swipe starts
const speed = (st, x, y) => { const t = performance.now(), dt = Math.max(1, t - st.lt); st.vx = (x - st.lx) / dt; st.vy = (y - st.ly) / dt; st.lx = x; st.ly = y; st.lt = t; };
// A finger lets go of what it was moving: it carries on where it was going on the sheets' curve (--nav), as long as it
// takes to start at about the finger's own speed: a flick quickly, a slow push gently (within lo to hi ms), the
// curve's first handle tilted to match (--nav is .32,.72,0,1: it starts at 2.25 times its average pace), so nothing
// lurches as it's let go. left: px still to go; v: px/ms towards there.
const flick = (left, v, lo = 180, hi = 380) => {
  const d = Math.abs(left), u = Math.max(0, v), ms = Math.round(Math.min(hi, Math.max(lo, d > 1 ? (2.25 * d) / Math.max(0.05, u) : lo)));
  return { ms, ease: `cubic-bezier(.32,${(d > 1 ? Math.min(1, Math.max(0.12, (0.32 * u * ms) / d)) : 0.72).toFixed(3)},0,1)` };
};
// (the finger held still a moment before it let go: no speed left in it)
const leftSpeed = (st, v) => (performance.now() - st.lt > 80 ? 0 : v);
// ease: the curve (--nav if none). Reduce Motion: a short settle into place, not a jump (marked important: past the
// rule that stops every transition)
const settle = (els, ease, ms, then) => {
  const quick = STILL.matches, t = quick ? "transform 150ms ease-out, opacity 150ms ease" : `transform ${ms}ms ${ease || cssVar(document.documentElement, "--nav") || "ease-out"}, opacity ${ms}ms ease`;
  for (const [el, tf, op] of els) { if (!el) continue; el.style.setProperty("transition", t, quick ? "important" : ""); el.style.transform = tf; if (op != null) el.style.opacity = op; }
  setTimeout(then, (quick ? 150 : ms) + 30);                       // (a beat over, so the last frame has landed)
};
const unstyle = (...els) => { for (const el of els) if (el) { el.style.transition = el.style.transform = el.style.opacity = el.style.animation = ""; } };
// what you'd see behind the screen you're on: the one you came from, as you left it
function underlay() {
  const u = S.under, box = document.createElement("div"), inner = document.createElement("div");
  box.className = `under${u?.plain ? " plain" : ""}`; box.setAttribute("aria-hidden", "true"); box.inert = true;
  // (the screen in a box of its own inside: the outer one is cut off at the edge of the screen you're swiping, styles.css)
  inner.className = "ghost-in"; box.append(inner);
  if (u) {
    // copies (not re-parsed HTML), so the page's own styling comes along
    const v = u.node.cloneNode(true); v.classList.remove("nav-push", "nav-pop", "nav-fade", "swiped"); v.style.transform = "";
    v.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id")); inner.append(v);
    if (u.tabs) { const t = u.tabs.cloneNode(true); t.hidden = false; inner.append(t); }
    requestAnimationFrame(() => { v.scrollTop = u.top; });
  }
  const dim = document.createElement("div"); dim.className = "under-dim"; box.append(dim);
  root().prepend(box);
  return box;
}
function sheetDrag() {
  let st = null;
  $layer.addEventListener("touchstart", (e) => {
    st = null;
    const sh = e.target.closest?.(".sheet"), t = e.touches[0];
    if (!sh || sh.classList.contains("closing") || e.touches.length !== 1 || zoomed()) return;
    const body = $(".body", sh), head = !!e.target.closest(".grab, .sheet > header");
    // from its top, or anywhere once it's scrolled to the top (not on the map, a field or a list that slides sideways)
    if (!head && (!body || body.classList.contains("flush") || body.scrollTop > 0 || e.target.closest("input, textarea, select, canvas, .gifgrid"))) return;
    st = { sh, body, head, scrim: $(".scrim", $layer), y: t.clientY, x: t.clientX, lx: t.clientX, ly: t.clientY, lt: performance.now(), vy: 0, dy: 0, h: sh.offsetHeight, dir: null };
  }, { passive: true });
  $layer.addEventListener("touchmove", (e) => {
    if (!st) return;
    const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.dir) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (dy <= 0 || Math.abs(dx) > dy || (!st.head && st.body.scrollTop > 0)) { st = null; return; }
      st.dir = "y"; st.sh.style.transition = "none"; if (st.scrim) st.scrim.style.transition = "none";
      document.activeElement?.blur?.();
    }
    e.preventDefault(); speed(st, t.clientX, t.clientY);
    st.dy = Math.max(0, dy);
    st.sh.style.transform = `translateY(${st.dy}px)`;
    if (st.scrim) st.scrim.style.opacity = String(Math.max(0, 1 - st.dy / st.h));
  }, { passive: false });
  const end = (cancel) => {
    if (!st) return; const s2 = st; st = null;
    if (!s2.dir) return;
    const vy = leftSpeed(s2, s2.vy), go = !cancel && (s2.dy > s2.h * 0.25 || (vy > 0.6 && s2.dy > 40));
    // (Reduce Motion: it fades from where it's been dragged to, as the ✕ does: styles.css)
    if (go && STILL.matches) return closeTop();
    const f = go ? flick(s2.h - s2.dy, vy) : flick(s2.dy, -vy, 160, 320);
    settle([[s2.sh, go ? "translateY(100%)" : "translateY(0)"], [s2.scrim, "", go ? "0" : "1"]], f.ease, f.ms, () => {
      if (!go) { unstyle(s2.sh, s2.scrim); return; }
      // already out of sight: closing shouldn't play its own slide again
      s2.sh.style.animation = "none"; if (s2.scrim) s2.scrim.style.animation = "none";
      closeTop();
    });
  };
  $layer.addEventListener("touchend", () => end(false)); $layer.addEventListener("touchcancel", () => end(true));
}
// a banner: flick it up and it goes
function toastSwipe() {
  let st = null;
  $toast.addEventListener("touchstart", (e) => {
    const t = e.target.closest?.(".toast"); st = t && e.touches.length === 1 && !zoomed() ? { t, y: e.touches[0].clientY, ly: e.touches[0].clientY, lx: 0, lt: performance.now(), vy: 0, dy: 0 } : null;
    if (st) clearTimeout(toastTimer);
  }, { passive: true });
  $toast.addEventListener("touchmove", (e) => {
    if (!st) return;
    const y = e.touches[0].clientY; speed(st, 0, y); st.dy = y - st.y;
    if (Math.abs(st.dy) < 4) return;
    e.preventDefault(); st.t.style.animation = "none"; st.t.style.transition = "none";
    st.t.style.transform = `translateY(${st.dy < 0 ? st.dy : st.dy * 0.2}px)`;
  }, { passive: false });
  $toast.addEventListener("touchend", () => {
    if (!st) return; const s2 = st; st = null;
    if (s2.dy < -24 || s2.vy < -0.4) settle([[s2.t, "translateY(-160%)", "0"]], null, 200, () => s2.t.remove());
    // (back where it was: its drop-in mustn't play again, so only the drag's own styles come off)
    else { settle([[s2.t, "translateY(0)"]], null, 200, () => { s2.t.style.transition = s2.t.style.transform = ""; }); toastTimer = setTimeout(hideToast, 3000); }
  });
}
// close the sheet on top the way its ✕ would (so drafts, questions and Back all behave)
function closeTop() {
  const sc = $(".sheet ~ .scrim, .scrim", $layer);
  if (sc) return sc.click();
  const b = document.createElement("button"); b.hidden = true; b.dataset.act = "close"; root().append(b); b.click(); b.remove();
}
// Android's Back goes back through the page's history, and Chat's screens aren't pages: so while there's something to step
// back from (a menu, a sheet, a photo, a chat), one step of history is kept for it, which Back takes (popstate, as
// Escape); still more to close, it's kept again; nothing left, it's taken away, so Back from Messages leaves Chat as it
// should. (Each page's own steps only: one left from before a reload isn't this page's to take back)
const ANDROID = /Android/.test(navigator.userAgent), BACK_STEP = Math.random().toString(36).slice(2);
function lockPage() {
  document.addEventListener("touchstart", () => {}, { passive: true });    // lets :active press states show on iPhone
  // (two fingers zoom nothing: InFlite's menu stops every app's page being pinched; the map and a photo pinch themselves)
  // a quick second tap in the same spot zooms on older iOS: stop that, and only that.
  // (Not after a scroll or a tap somewhere else, and never on anything you can
  // tap: those taps are meant, and touch-action already keeps them from zooming.)
  let last = null, start = null;
  document.addEventListener("touchstart", (e) => { const t = e.touches[0]; start = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true, capture: true });
  document.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0], now = Date.now(), tap = !!start && !!t && Math.hypot(t.clientX - start.x, t.clientY - start.y) < 10;
    if (tap && last && now - last.at < 300 && Math.hypot(t.clientX - last.x, t.clientY - last.y) < 30
      && !e.target.closest?.(".map, input, textarea, select, button, label, a, [data-act], [role=button]")) e.preventDefault();
    last = tap && t ? { at: now, x: t.clientX, y: t.clientY } : null;
  }, { passive: false });
  for (const n of ["copy", "cut", "contextmenu", "selectstart", "dragstart"]) document.addEventListener(n, (e) => { if (!inField(e.target)) e.preventDefault(); });
}
// pinched in: a finger moves you round the bigger page, so the app's own swipes and pulls wait till it's back to size
const zoomed = () => (window.visualViewport?.scale || 1) > 1.01;
// What you press shows it at once (a little smaller and a shade deeper, .down),
// and long enough to see on a quick tap: the phone's own pressed look comes late,
// or not at all, for a tap that's over in a moment.
function pressFeedback(el) {
  let held = null, at = 0;
  const release = () => { const b = held; if (!b) return; held = null; setTimeout(() => b.classList.remove("down"), Math.max(0, 120 - (performance.now() - at))); };
  el.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled || !el.contains(b)) return;
    release(); held = b; at = performance.now(); b.classList.add("down");
  }, { passive: true });
  for (const n of ["pointerup", "pointercancel"]) el.addEventListener(n, release, { passive: true });
  window.addEventListener("blur", release);
}
// On the Home Screen, running up behind the status bar, iOS can lay the page out shorter than the screen (by the
// status bar's height, or a Safari toolbar's), and change its mind on its own (after a while away, or the keyboard),
// so the list stops short with a band under it: there (an iPhone or iPad, filling the screen), Chat is sized to the
// screen itself, as Mail is (styles.css html.fullscreen-fix; the keyboard's own height still wins while it's up)
let screenFitted = false;
function fitScreen() {
  if (screenFitted || navigator.standalone !== true || !screen.width || !screen.height) return;
  screenFitted = true;
  const doc = document.documentElement;
  const behindBar = () => { if (!matchMedia("(orientation: portrait)").matches) return true; const p = document.createElement("div"); p.style.cssText = "position:fixed;top:0;left:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none"; document.body.appendChild(p); const t = p.offsetHeight; p.remove(); return t > 0; };
  const fit = () => {
    const portrait = matchMedia("(orientation: portrait)").matches;
    const w = portrait ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    const h = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    // (only when the window is the whole screen, not an iPad window beside another app)
    // (and only when the page itself fills it, running up behind the status bar: a link from another Home Screen app
    // opens in iOS's own small browser, still "standalone" but under its bar, with no status bar inset, where sized
    // to the screen the page ran off its foot, Sign in with it)
    const whole = Math.abs(window.innerWidth - w) < 2 && behindBar();
    doc.classList.toggle("fullscreen-fix", whole);
    if (whole) doc.style.setProperty("--screen-h", `${h}px`);
    if (window.scrollY) window.scrollTo(0, 0);
  };
  fit();
  for (const ev of ["resize", "pageshow", "focus"]) window.addEventListener(ev, fit);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && fit());
  window.addEventListener("orientationchange", () => setTimeout(fit, 300));
}
// iOS doesn't shrink the page for the keyboard: it slides the whole page up
// under it, taking the chat's header and Back off the top of the screen. So
// while the keyboard is up, the app is made exactly as tall as the space above
// it, and the page is put back at the top whenever iOS nudges it; the message
// box then sits right on the keyboard and everything above stays in view.
function fitKeyboard() {
  // (any pointer that's a finger: an iPad with a trackpad says its own pointer is a fine one, and its keyboard can come off)
  const vv = window.visualViewport; if (!vv || !matchMedia("(any-pointer: coarse)").matches) return;
  const doc = document.documentElement;
  let raf = 0, was = false;
  const fit = () => {
    raf = 0;
    // (pinched in, the page is where you've moved it: fitted again once it's back to size; and a finger on the message
    // box moves it too, styles.css html.zoomed)
    if (doc.classList.toggle("zoomed", zoomed())) return;
    // (up when the visible part is well short of the page, or, where iOS shrinks the page itself for the keyboard as
    // newer ones do on the Home Screen, well short of the screen: else the box kept the home bar's spacing above it)
    const portrait = matchMedia("(orientation: portrait)").matches, tall = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    const kb = inField(document.activeElement) && (window.innerHeight - vv.height > 80 || (tall > 0 && tall - vv.height > 260));
    if (kb) doc.style.setProperty("--app-h", `${Math.round(vv.height)}px`); else doc.style.removeProperty("--app-h");
    doc.classList.toggle("kbup", kb);
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
    // the newest message stays in sight as the keyboard comes up (if that's where you were)
    if (kb && !was && S.view === "chat" && S.stick && $view) $view.scrollTop = $view.scrollHeight;
    was = kb;
  };
  const soon = () => { if (!raf) raf = requestAnimationFrame(fit); };
  vv.addEventListener("resize", soon); vv.addEventListener("scroll", soon);
  window.addEventListener("scroll", soon, { passive: true });
  document.addEventListener("focusin", () => { soon(); setTimeout(fit, 350); });     // (and once the keyboard has finished arriving)
  document.addEventListener("focusout", () => setTimeout(fit, 60));
}
function renderOffline() {
  const o = $(".offline"); if (!o) return;
  o.classList.toggle("on", !!S.offline); o.setAttribute("aria-hidden", String(!S.offline));
  const w = !S.me || pigeonsOn() ? "You’re offline. Pigeons will wait." : "You’re offline. Messages will wait.";
  if (o.textContent !== w) o.textContent = w;
}

// How the screen changes, as on iPhone: a chat pushes in from the side and pops
// back; auth steps push forward (back to the start pops); tabs slide a touch
// toward the one you picked as they cross-fade.
function navKind(from, to) {
  if (!from || from === "loading") return null;
  if (to === "chat") return "push";
  if (from === "chat") return "pop";
  if (AUTH_VIEWS.has(to) && AUTH_VIEWS.has(from)) return to === "welcome" ? "pop" : "push";
  const a = TABS.findIndex(([id]) => id === from), b = TABS.findIndex(([id]) => id === to);
  if (a >= 0 && b >= 0) return b > a ? "tab-r" : "tab-l";
  return "fade";
}
let navAt = -1e9;                                  // when the last push or pop began (styles.css: .5s)
const NAV_MS = 500;
// For a push or pop, the old screen stays for a moment as a lifeless copy: it
// slides aside under a new chat, or slides away to reveal the screen behind.
function ghostView() {
  const tab = S.nav === "tab-r" || S.nav === "tab-l", fade = S.nav === "fade";
  if (S.nav !== "push" && S.nav !== "pop" && !tab && !fade) return;
  if (STILL.matches) return;                       // less motion: no copy left sliding (it would only sit there, frozen)
  $(".nav-ghost", root())?.remove();
  // the whole old screen: its list or chat, and the tab bar or composer that belongs to it (a tab: just its list,
  // under the new one as it fades in, the tab bar staying where it is)
  const g = document.createElement("div"), inner = document.createElement("div"), v = $view.cloneNode(true), top = $view.scrollTop;
  g.className = `nav-ghost nav-ghost-${tab || fade ? "tab" : S.nav}${root().classList.contains("plain") ? " plain" : ""}`; g.setAttribute("aria-hidden", "true"); g.inert = true;
  inner.className = "ghost-in"; g.append(inner);          // (going under a new chat, cut off at its edge: styles.css)
  v.classList.remove("nav-push", "nav-pop", "nav-fade", "nav-tab-r", "nav-tab-l"); inner.append(v);
  if (!tab && !$compose.hidden) { const c = $compose.cloneNode(true), t = $("textarea", c); if (t && $ta) t.value = $ta.value; inner.append(c); }
  if (!tab && !$tabbar.hidden) { const t = $tabbar.cloneNode(true); t.classList.remove("rise", "back"); inner.append(t); }
  g.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  g.style.top = `${$view.offsetTop}px`;
  $view.before(g); v.scrollTop = top;
  g.addEventListener("animationend", (e) => { if (e.target === g) g.remove(); });
  setTimeout(() => g.remove(), 900);
}
function animateNav() {
  const kind = S.nav; S.nav = null;
  if (!kind) return;
  const els = kind === "push" && S.view === "chat" ? [$view, $compose] : [$view];
  navAt = performance.now();                       // (news waits for any change of screen to finish: calmRender)
  for (const el of els) {
    el.classList.remove("nav-push", "nav-pop", "nav-fade", "nav-tab-r", "nav-tab-l"); void el.offsetWidth;
    el.classList.add("nav-" + kind);
    if (STILL.matches) continue;                                     // (no animation runs, so nothing would ever end it)
    el.addEventListener("animationend", function done(e) { if (e.target === el) { el.classList.remove("nav-" + kind); el.removeEventListener("animationend", done); } });
  }
}
// A message picked out (a search result, a quote's original) flashes; a redraw mid-flash carries it on (playFresh)
function flashMsg(el, id) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); S.flashMid = { id, at: Date.now() }; }
// New bubbles pop in once; if the list redraws mid-animation, carry on from where it was.
function playFresh() {
  const t = Date.now();
  for (const [id, at] of S.fresh) if (t - at > 700) { S.fresh.delete(id); S.rise.delete(id); }
  $view.querySelectorAll("[data-fresh]").forEach((el) => {
    const at = S.fresh.get(el.dataset.fresh); if (!at) { el.classList.remove("fresh"); return; }
    el.style.animationDelay = `${at - t}ms`;
    const r = S.rise.get(el.dataset.fresh); if (r != null) el.style.setProperty("--rise", `${r}px`);
  });
  $view.querySelectorAll("img.arrive[data-born]").forEach((el) => { el.style.animationDelay = `${+el.dataset.born - t}ms`; });
  const f = S.flashMid, el = f && t - f.at < 1100 && S.view === "chat" && $(`[data-mid="${CSS.escape(f.id)}"]`, $view);
  if (el) { el.classList.add("flash"); el.style.animationDelay = `${f.at - t}ms`; }
}
/* ---------- a redraw that moves ----------
   render() draws the screen anew, so on its own a row that moved up, a pigeon that landed or a count that went up
   would just be there. What matters carries a key (data-key), what it says (data-sig) and how it arrives (data-in): just
   before a redraw where each is on screen is noted, and after it what moved glides from where it was (from where it is
   now, if it was still gliding), what's new fades in (dots and pills pop), what changed dissolves into its new self, a
   pigeon that's landed comes down, and what went fades out where it was. A list that moved as one glides as one. */
// (the key on a piece of markup's first element)
const kTag = (html, k, sig) => html.replace(/^(\s*<[a-z]+)/, `$1 data-key="${k}"${sig != null ? ` data-sig="${sig}"` : ""}`);
const kSig = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36); };
let kEase = null;
const kEases = () => kEase ||= { move: cssVar(document.documentElement, "--nav") || "cubic-bezier(.32,.72,0,1)", bounce: cssVar(document.documentElement, "--bouncy") || "cubic-bezier(.3,1.35,.45,1)", out: cssVar(document.documentElement, "--ease-out") || "ease-out",
  // (and by the names the site's other pages use: signing in and out, which goes between them)
  glide: cssVar(document.documentElement, "--ease-glide") || "cubic-bezier(.32,.72,0,1)", spring: cssVar(document.documentElement, "--ease-spring") || "cubic-bezier(.2,1.1,.4,1)", easeIn: cssVar(document.documentElement, "--ease-in") || "ease-in" };
const kView = () => `${S.view}|${S.chat || ""}`;
const kOn = (r, vr) => (r.width || r.height) && r.bottom > vr.top && r.top < vr.bottom;
function snapKeyed() {
  if (!$view || S.nav || S.locked) return null;
  const vr = $view.getBoundingClientRect(), h = vr.height, m = new Map();
  for (const el of $view.querySelectorAll("[data-key]")) {
    const r = el.getBoundingClientRect();
    if (!(r.width || r.height) || r.bottom < vr.top - h || r.top > vr.bottom + h) continue;
    const p = el.parentElement.closest("[data-key]"), box = el.parentElement.getBoundingClientRect();
    m.set(el.dataset.key, { el, top: r.top, h: r.height, sig: el.dataset.sig || "", pk: p && $view.contains(p) ? p.dataset.key : null, box: [box.left, box.width], cls: el.parentElement === $view ? "" : el.parentElement.className });
  }
  return { at: kView(), m, n: $view.querySelectorAll("[data-key]").length };
}
// one animation for the look (opacity, which only replaces) and one for the movement (added to any already running)
function kPlay(el, frames, o) {
  try {
    const op = frames.map((f) => ("opacity" in f ? { opacity: f.opacity } : null)), tf = frames.map((f) => ("transform" in f ? { transform: f.transform } : null));
    if (op.every(Boolean)) el.animate(op, o);
    if (tf.every(Boolean)) el.animate(tf, { ...o, composite: "add" });
  } catch (_) {}
}
const KF = {
  in: [{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }],
  pop: [{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "none" }],
  land: [{ opacity: 0.55, transform: "translateY(-12px) scale(.96)" }, { opacity: 1, transform: "none" }],
  landme: [{ opacity: 0.6, transform: "scale(.95)" }, { opacity: 1, transform: "none" }],
  chg: [{ opacity: 0.35 }, { opacity: 1 }],
  fade: [{ opacity: 0 }, { opacity: 1 }],
};
function playKeyed(was) {
  if (!was || was.at !== kView() || S.nav || !$view) return;
  const still = STILL.matches, E = kEases(), vr = $view.getBoundingClientRect(), all = [...$view.querySelectorAll("[data-key]")];
  // the first of this screen's content (after "Opening…", or the placeholder rows): it fades in, a row at a time
  if (!was.n) {
    let i = 0;
    for (const el of all) if (!el.parentElement.closest("[data-key]") && kOn(el.getBoundingClientRect(), vr) && !el.closest(".fresh"))
      kPlay(el, still ? KF.fade : [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 320, delay: Math.min(i++, 8) * 28, easing: E.out, fill: "backwards" });
    return;
  }
  const now = new Set(), boxes = new Map();
  let landed = false;
  for (const el of all) {
    const k = el.dataset.key, r = el.getBoundingClientRect();
    now.add(k);
    if (!kOn(r, vr) || el.closest(".fresh")) continue;          // (off screen; or popping in by itself)
    const o = was.m.get(k), p = el.parentElement.closest("[data-key]"), pk = p && $view.contains(p) ? p.dataset.key : null, how = el.dataset.in || "in";
    if (!o) {
      if (pk && !was.m.has(pk)) continue;                     // (it came with what it's in, which arrives as a whole)
      kPlay(el, still ? KF.fade : how === "pop" ? KF.pop : KF.in, { duration: how === "pop" ? 420 : 320, delay: still ? 0 : 60, easing: how === "pop" && !still ? E.bounce : E.out, fill: "backwards" });
      continue;
    }
    // moved: by itself, or (inside something that moved too) only by its own share of it
    let dy = o.top - r.top;
    const inner = !!pk && o.pk === pk;
    if (inner) { const po = was.m.get(pk); if (po) dy -= po.top - p.getBoundingClientRect().top; }
    const b = boxes.get(el.parentElement) || boxes.set(el.parentElement, { moved: [], stayed: 0, inner }).get(el.parentElement);
    if (still || Math.abs(dy) < 1) b.stayed++; else b.moved.push([el, dy]);
    const sig = el.dataset.sig || "";
    // what you sent, now in the air: drawn in that shape already, so only its "Sending…" becomes when it lands
    if (o.sig === "pending" && sig !== "pending") { const ft = $(".ft", el); if (ft && !still) ft.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "ease" }); }
    else if (o.sig !== sig) {
      // a pigeon that was in the air and is here now comes down to land (on its sender's side); else it dissolves in
      const land = !still && how === "land" && o.sig === "fly" && /^in/.test(sig), mine = el.classList.contains("me");
      if (land) { el.style.transformOrigin = mine ? "100% 100%" : "0 100%"; if (!mine) landed = true; }
      kPlay(el, still ? KF.chg : land ? (mine ? KF.landme : KF.land) : how === "pop" ? KF.pop : KF.chg,
        { duration: land ? 560 : how === "pop" && !still ? 420 : 280, easing: land || (how === "pop" && !still) ? E.bounce : E.out });
    }
  }
  // what moved: a list whose every item on screen moved the same way glides as one (with what's between them); else
  // each from where it was
  const dur = (d) => Math.min(560, 360 + Math.abs(d) * 0.2);
  for (const [box, { moved, stayed, inner }] of boxes) {
    if (!moved.length) continue;
    const dy = moved[0][1];
    if (box !== $view && !inner && !stayed && moved.length > 1 && moved.every(([, d]) => Math.abs(d - dy) < 1)) kPlay(box, [{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: dur(dy), easing: E.move });
    else for (const [el, d] of moved) kPlay(el, [{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: dur(d), easing: E.move });
  }
  // what went: a lifeless copy of it fades out where it was, as the list closes up (whole items only, not their parts)
  const rr = root().getBoundingClientRect();
  for (const [k, o] of was.m) {
    if (now.has(k) || o.pk || o.top + o.h < vr.top || o.top > vr.bottom) continue;
    const g = document.createElement("div"), el = o.el;
    for (const x of [el, ...el.querySelectorAll("[id],[data-act],[data-key]")]) { x.removeAttribute("id"); x.removeAttribute("data-act"); x.removeAttribute("data-key"); }
    el.style.margin = "0"; el.style.animation = "none";
    g.className = `kgone ${o.cls}`; g.setAttribute("aria-hidden", "true"); g.inert = true;
    g.style.cssText = `top:${o.top - rr.top}px;left:${o.box[0] - rr.left}px;width:${o.box[1]}px`;
    g.append(el); $view.after(g);
    const end = () => g.remove();
    try { g.animate([{ opacity: 1 }, { opacity: 0, transform: still ? "none" : "scale(.97)" }], { duration: 200, easing: "ease-in", fill: "forwards" }).finished.then(end, end); } catch (_) { end(); }
    setTimeout(end, 500);
  }
  if (landed) haptic("tick");
}
const SEND_MS = 560;
const TABS = [["messages", "Messages", "bubble"], ["friends", "Friends", "people"], ["account", "Account", "person"]];
// Something closed while it was still coming in (or being dragged) goes away from where it is, not from fully open:
// where it's got to, read off it now, for the exit's keyframes (styles.css: down, fade-out, menu-out)
const freeze = (e) => { const cs = getComputedStyle(e), m = new DOMMatrix(cs.transform === "none" ? undefined : cs.transform); e.style.setProperty("--y0", `${m.m42}px`); e.style.setProperty("--s0", String(m.a)); e.style.setProperty("--o0", cs.opacity); };
function popKeys(e) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  const items = [...$pop.querySelectorAll(".menu-pop:not(.closing) .mi, .asheet:not(.closing) button")], n = items.length; if (!n) return;
  const i = items.indexOf(document.activeElement);
  e.preventDefault();
  items[e.key === "Home" ? 0 : e.key === "End" ? n - 1 : e.key === "ArrowDown" ? (i + 1) % n : i < 0 ? n - 1 : (i - 1 + n) % n].focus({ preventScroll: true });
}
let toastTimer = 0;
function toast(html, btn, fn) {
  if (!$toast || S.locked) return;                 // nothing shows over the lock
  const inner = `<span class="ticon" aria-hidden="true">${I.bird}</span><span>${html}</span>${btn ? `<button type="button" class="btn small" data-act="toast">${esc(btn)}</button>` : ""}`;
  // one already showing takes the new words where it is (they rise into place); else a new one drops in
  const cur = $(".toast:not(.out)", $toast);
  if (cur) { cur.innerHTML = inner; cur.classList.remove("swap"); void cur.offsetWidth; cur.classList.add("swap"); }
  else $toast.insertAdjacentHTML("beforeend", `<div class="toast">${inner}</div>`);
  S.toastFn = fn;
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, btn ? 5000 : 3500);
}
function hideToast() {
  const t = $(".toast:not(.out)", $toast); if (!t) return;
  clearTimeout(toastTimer); t.style.animation = ""; t.classList.add("out");     // (a swipe that let it go back left its own)
  setTimeout(() => { if (t.isConnected) t.remove(); }, STILL.matches ? 220 : 380);
}

export { ANDROID, animateNav, BACK_STEP, closeTop, EDGE, fitKeyboard, fitScreen, flashMsg, flick, freeze, ghostView,
  haptic, hapticsOn, hideToast, inField, kEases, KF, kPlay, kSig, kTag, kView, leftSpeed, lockPage, NAV_MS, navAt,
  navKind, playFresh, playKeyed, popKeys, pressFeedback, PTR_AT, renderOffline, SEND_MS, settle, sheetDrag, snapKeyed,
  speed, TABS, toast, toastSwipe, toastTimer, underlay, unstyle, zoomed };
