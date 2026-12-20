// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// The way in, signing in and out in motion, the sky behind them, and passkeys.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { IFL } from "./shared/menu.js";
import { $, $tabbar, $view, DAY, esc, HUB, hubSite, root, S } from "./app-state.js";
import { cssVar, first, STILL } from "./app-format.js";
import { haptic, kEases, KF, kPlay } from "./app-ui.js";
import { drawLock } from "./app-lock.js";
import { applyTheme } from "./app-theme.js";

/* ---------- the way in: signing in to the georgefarrowgreen.com account ----------
   Accounts are made, and forgotten passwords reset, on the account's own page (account.inflite.ai), not
   here: an invite or a reset link that comes here is passed on to it. */
// a friend's link (#add=handle): kept for a day, so it's still there after the account is made on its own page
function keepAdd(h) {
  S.pendingAdd = h;
  try { if (h) localStorage.setItem("inflight-add", JSON.stringify({ h, at: Date.now() })); else localStorage.removeItem("inflight-add"); } catch (_) {}
}
function keptAdd() {
  try { const k = JSON.parse(localStorage.getItem("inflight-add") || "null"); if (k && /^[a-z0-9_]{3,20}$/.test(k.h) && Date.now() - k.at < DAY) return k.h; localStorage.removeItem("inflight-add"); } catch (_) {}
  return null;
}
const toAccount = (hash = "") => (accountPage() || "https://inflite.ai/account/") + hash;
// (signing in, making an account and signing out: on the sign-in page beside it, auth.<site>; locally, the account's)
const toAuth = (hash = "") => { if (/(^|\.)inflite\.ai$/.test(location.hostname)) return "https://inflite.ai/auth/" + hash; const p = accountPage() || "https://inflite.ai/auth/"; return (/\.localhost[:/]/.test(p) ? p : p.replace("//account.", "//auth.")) + hash; };
// (InFlite, whose one account signs you in to every app: its mark and name, over Sign in)
const brandLine = `<p class="wbrand ifl-brand"><img src="inflite.svg" alt="" width="22" height="22">Powered by InFlite</p>`;
const newHere = () => `<p class="wnew ifl-new"><a href="${esc(toAuth("#join"))}" data-act="acctjoin">Create an account</a></p>`;
// the sky: one canvas behind the screen, under every screen before you're in
const skyCanvas = () => $(".nightsky", root()) || (root().prepend(Object.assign(document.createElement("canvas"), { className: "nightsky", ariaHidden: "true" })), $(".nightsky", root()));
// (signed in to the account elsewhere on the site, in this browser: carrying on as them; back from signing in, a moment
// while it's taken up)
function welcomeCta() {
  IFL.warm();                    // (Sign in's connection to the sign-in page made ahead, while it's on the screen)
  const r = S.resumable;
  if (S.signingIn) return `<div class="wcta ifl-cta">${brandLine}<button class="btn wide wglow ifl-go" disabled>Signing in…</button></div>`;
  // (at the hub, the key couldn't be unlocked here just now: Not Now, back where it was asked from, signed in to the rest)
  const later = S.notNow ? `<button class="btn wide plain ifl-notnow" data-act="signinnotnow">Not Now</button><p class="wnew">Today, Apps and You are signed in. Chats needs your key here: sign in again when you’re ready.</p>` : "";
  if (r) return `<div class="wcta ifl-cta">${brandLine}<button class="btn wide wglow ifl-go" data-act="acctsignin">Continue as ${esc(first(r.name))}</button>${later}</div>`;
  return `<div class="wcta ifl-cta">${brandLine}<button class="btn wide wglow ifl-go" data-act="acctsignin">Sign in</button>${later || newHere()}</div>`;
}
// Signing in is on the account's own page (account.<site>), where every app on the site signs in: there with a word for
// the sign-in, and a key pair for what unlocks the key here (pigeon/crypto.js handbackPair: kept on this phone, with the
// link you came in on, for half an hour or until it's used; on the phone, not just the tab, as a Home Screen app can
// open the account's page in a view of its own), and back with a code for it (signInBack).
const SIGNIN_KEY = "inflight-signin";
// (one started and never finished, its word and key not kept past a couple of hours)
try { const k = JSON.parse(localStorage.getItem(SIGNIN_KEY) || "null"); if (k && !(Math.abs(Date.now() - k.at) < 2 * 3600e3)) localStorage.removeItem(SIGNIN_KEY); } catch (_) {}

/* ---------- signing in and out, in motion ----------
   Signing in is on the account's page, so going there and coming back are one movement. Going, what you tapped grows
   into that page's sky (handOff). Coming back, Chat starts from the page's last picture: its sky and a dawn along
   the bottom, waiting while the sign-in is taken up (arriving). Your picture comes into it, where the page had it; the
   sky clears to Chat with a padlock opening in the middle; your picture flies down into Account; and
   your chats come in, a row at a time. Signing out goes the other way (dusk). With Reduce Motion each part fades where
   it is instead, and none of it ever catches a tap or stays over the screen. */
const acctSky = () => cssVar(document.documentElement, "--acct-sky") || (matchMedia("(prefers-color-scheme: dark)").matches ? "#0a0f26" : "#f3f0fb");
// (an animation that can't go wrong: none at all where this browser won't play it)
const play = (el, frames, o) => { try { return el?.animate(frames, o) || null; } catch (_) { return null; } };
// (once it has played, or ms have gone by, whichever is first)
const played = (a, ms) => new Promise((done) => { const t = setTimeout(done, ms); a?.finished.then(() => { clearTimeout(t); done(); }, () => { clearTimeout(t); done(); }); });
// The account page's sky, coming in over everything, so the page opens on what was last in sight. Opacity only, so a
// busy phone doesn't stutter it.
// → a promise for when the sky is all there is (at most ~700 ms, whatever becomes of the animation)
let handing = null;
function handOff() {
  handBack();
  const still = STILL.matches, el = document.createElement("div"), anims = [];
  el.className = "handoff"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<i class="hsky"></i>`;
  handing = { el, anims };
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", acctSky());     // (the browser's bar too)
  // (and if the page never goes, as a page sometimes doesn't, the sky doesn't stay)
  setTimeout(() => { if (handing?.el === el && document.visibilityState === "visible") handBack(); }, 15000);
  try {
    document.body.append(el);
    const sky = play($(".hsky", el), [{ opacity: 0 }, { opacity: 1 }], { duration: still ? 150 : 480, easing: "ease", fill: "forwards" });
    anims.push(sky);
    return played(sky, 700);
  } catch (_) { return Promise.resolve(); }
}
// The sky taken away again: the trip didn't start, or Chat came back from the browser's back-forward cache as it was
// when you left it
function handBack() {
  const h = handing; handing = null; if (!h) return;
  h.el.remove(); for (const a of h.anims) a?.cancel();
  applyTheme();
}

// A padlock on a disc in the middle of the screen (in `into`), shut or open, with a line under it if there's one to say.
// Open, its shackle is up and swung out on its right leg, which stays in the lock.
const LOCK_OPEN = "translateY(-2.6px) rotate(24deg)";
function padlock(into, open, words) {
  const el = document.createElement("div");
  el.className = "padlock";
  el.innerHTML = `<span class="plring" aria-hidden="true"></span><span class="pldisc" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="plshackle" d="M8.2 11V7.8a3.8 3.8 0 0 1 7.6 0v5.7"/>`
    + `<rect class="plbody" x="5.2" y="10.4" width="13.6" height="10.2" rx="2.8"/><circle class="plhole" cx="12" cy="15.4" r="1.4"/></svg></span>${words ? `<p class="plcap" role="status">${esc(words)}</p>` : ""}`;
  if (open) $(".plshackle", el).style.transform = LOCK_OPEN;
  into.append(el);
  return el;
}
// The shackle opening (or shutting): lifting, then swinging out on the spring (or back, and down with a click). Reduce
// Motion: it fades from one to the other where it is. → a promise for when it's done
function shackle(el, open) {
  const sh = $(".plshackle", el), E = kEases(), to = open ? LOCK_OPEN : "";
  if (STILL.matches) {
    const out = play(sh, [{ opacity: 1 }, { opacity: 0 }], { duration: 100, fill: "forwards" });
    return played(out, 160).then(() => { sh.style.transform = to; out?.cancel(); return played(play(sh, KF.fade, { duration: 160, easing: "ease" }), 260); });
  }
  sh.style.transform = to;
  return played(play(sh, open ? [{ transform: "none", easing: "cubic-bezier(.3,0,.2,1)" }, { transform: "translateY(-2.6px)", offset: 0.32, easing: E.spring }, { transform: LOCK_OPEN }]
    : [{ transform: LOCK_OPEN, easing: "cubic-bezier(.4,0,.2,1)" }, { transform: "translateY(-2.6px)", offset: 0.6, easing: E.easeIn }, { transform: "none" }], { duration: open ? 560 : 420 }), 700);
}
// A gentle curve from where `el` is onto the middle of `to`, shrinking to its size as it goes: out past that side
// first, then down onto it, on the spring (--ease-spring), so it lands with a little give. → the animation
function flyTo(el, to, ms) {
  const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const cx = x1 + Math.sign(x1 - x0 || 1) * Math.max(36, Math.abs(x1 - x0) * 0.5), cy = y0 + (y1 - y0) * 0.2, s1 = Math.max(0.15, b.width / a.width);
  const frames = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, m = 1 - u, x = m * m * x0 + 2 * m * u * cx + u * u * x1, y = m * m * y0 + 2 * m * u * cy + u * u * y1;
    frames.push({ transform: `translate(${(x - x0).toFixed(1)}px,${(y - y0).toFixed(1)}px) scale(${(1 + (s1 - 1) * u).toFixed(3)})` });
  }
  return play(el, frames, { duration: ms, easing: kEases().spring, fill: "forwards" });
}
// Messages' rows under its title, those on screen, in order (its list a row at a time)
function rowsOnScreen() {
  const vr = $view.getBoundingClientRect();
  return [...$view.querySelectorAll(":scope > .brandh ~ *")].flatMap((el) => (el.matches(".mlist") ? [...el.children] : [el]))
    .filter((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > vr.top && r.top < vr.bottom; });
}

/* going: signing out, the other way. The screen's rows fall away (the last first), a padlock shuts in the middle, and
   night comes in over it all; under the night the welcome is drawn, and the night clears to it. → { dark: a promise
   for when it's dark (what's under it can change then), done(): the welcome is there, so the night can go } */
function dusk() {
  const still = STILL.matches, E = kEases(), box = document.createElement("div"), timers = [];
  box.className = "dusk"; box.setAttribute("aria-hidden", "true"); box.inert = true;
  const at = (ms, fn) => timers.push(setTimeout(() => { try { fn(); } catch (_) {} }, ms));
  let rows = [], lock = null;
  try {
    root().append(box);
    if (!S.locked) {
      // (a lifeless copy of the screen as it is, as under a swipe back: its rows can go without the app redrawing them)
      const c = document.createElement("div"), v = $view.cloneNode(true), top = $view.scrollTop;
      c.className = `dusk-copy${root().classList.contains("plain") ? " plain" : ""}`; c.style.top = `${$view.offsetTop}px`;
      v.classList.remove("nav-push", "nav-pop", "nav-fade", "nav-tab-r", "nav-tab-l"); c.append(v);
      const tb = !$tabbar.hidden && $tabbar.cloneNode(true);
      if (tb) { tb.classList.remove("rise", "back"); c.append(tb); }
      c.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
      box.append(c); v.scrollTop = top;
      const vr = v.getBoundingClientRect();
      rows = [...v.children].filter((el) => !el.matches(".navbar, .gap")).flatMap((el) => (el.matches(".mlist") ? [...el.children] : [el]))
        .filter((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > vr.top && r.top < vr.bottom; }).reverse();
      if (tb) rows.unshift($(".tabs", tb));
      lock = padlock(box, true);
    }
  } catch (_) {}
  const night = document.createElement("div"); night.className = "dusk-night"; box.append(night);
  rows.forEach((el, i) => el && kPlay(el, still ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(12px)" }],
    { duration: still ? 200 : 260, delay: still ? 0 : Math.min(i, 10) * 35, easing: still ? "ease" : E.easeIn, fill: "forwards" }));
  if (lock) {
    play(lock, still ? KF.fade : [{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "none" }], { duration: still ? 200 : 300, delay: still ? 0 : 120, easing: E.out, fill: "backwards" });
    at(still ? 300 : 400, () => shackle(lock, false).then(() => {
      if (still) return;
      haptic("tick");
      play($(".pldisc", lock), [{ transform: "scale(.93)" }, { transform: "none" }], { duration: 420, easing: E.bounce });
    }));
  }
  const dark = new Promise((res) => {
    at(still ? (lock ? 450 : 150) : lock ? 720 : 300, () => played(play(night, [{ opacity: 0 }, { opacity: 1 }], { duration: still ? 250 : 380, easing: "ease", fill: "forwards" }), 700).then(res));
    setTimeout(res, 2500);
  });
  return {
    dark,
    done() {
      try {
        timers.forEach(clearTimeout);
        drawLock();                                                   // (a lock screen signed out from goes with the rest)
        box.querySelectorAll(".dusk-copy, .padlock").forEach((e) => e.remove());
        played(play(box, [{ opacity: 1 }, { opacity: 0 }], { duration: still ? 250 : 480, easing: "ease", fill: "forwards" }), 800).then(() => box.remove());
      } catch (_) { box.remove(); }
    },
  };
}

/* ---------- the welcome sky ----------
   Night: a quiet field of stars, breathing slowly. (Still, for anyone who asks for less motion.) */
let skyLoop = 0, skyOn = null;
function nightSky(cv) {
  if (!cv || skyOn === cv) return;            // already shining: it carries on
  cancelAnimationFrame(skyLoop); skyOn = cv;
  const g = cv.getContext("2d"), still = STILL.matches, t0 = performance.now();
  let W = 0, H = 0, dpr = 1, stars = [], last = 0;
  const seed = (n) => { let x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); };
  const size = () => {
    const w = cv.clientWidth, h = cv.clientHeight; if (w === W && h === H) return;
    W = w; H = h; dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr;
    stars = Array.from({ length: Math.round((W * H) / 3400) }, (_, i) => ({ x: seed(i) * W, y: seed(i + 500) * H, r: 0.35 + seed(i + 900) ** 3 * 1.3,
      p: seed(i + 1300) * 6.28, s: 0.3 + seed(i + 1700) * 0.9, b: 0.3 + seed(i + 2100) * 0.6 }));
  };
  const frame = (now) => {
    if (!cv.isConnected || !document.documentElement.classList.contains("night")) { skyOn = null; return; }
    // 20 frames a second is plenty for stars breathing; while you type (the keyboard up), fewer still
    const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || "");
    if (!still && now - last < (typing ? 120 : 48)) { skyLoop = requestAnimationFrame(frame); return; }
    last = now;
    size();
    const t = now - t0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // drawn in a dozen or so batches, by brightness, not one by one
    const lit = new Map();
    for (const s of stars) {
      const tw = still ? s.b : s.b * (0.6 + 0.4 * Math.sin(s.p + (t / 1000) * s.s)), a = Math.round(tw * 20) / 20;
      let path = lit.get(a); if (!path) lit.set(a, (path = new Path2D()));
      path.moveTo(s.x + s.r, s.y); path.arc(s.x, s.y, s.r, 0, 6.29);
    }
    g.fillStyle = "#dfe8ff";
    for (const [a, path] of lit) { g.globalAlpha = a; g.fill(path); }
    g.globalAlpha = 1;
    if (!still) skyLoop = requestAnimationFrame(frame);
  };
  skyLoop = requestAnimationFrame(frame);
}
// "Confirm it's you": the few things a stolen sign-in mustn't be enough for ask
// for your password (or a passkey) if you haven't shown it in 10 minutes.
// (answered once: if something else takes its place first, it answers "no" so nothing waits for ever)
const asking = (sheet, resolve) => { sheet.resolve = (v) => { if (sheet.done) return; sheet.done = true; resolve(v); }; return sheet; };
const passkeysSupported = () => !!(window.PublicKeyCredential && navigator.credentials?.create);
function deviceLabel() {
  const ua = navigator.userAgent;
  const d = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android phone" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows PC" : "Device";
  return d;
}
const prfResult = (cred) => { const r = cred.getClientExtensionResults?.().prf; return r?.results?.first ? new Uint8Array(r.results.first) : null; };
// The account's own page (account.<site>, beside chat.<site>), where your password, passkeys and devices are for every
// app on the site; none where Chat's served at an address of another kind
const accountPage = () => /(^|\.)inflite\.ai$/.test(location.hostname) ? "https://inflite.ai/account/" : location.hostname.startsWith("chat.") ? `${location.origin.replace("//chat.", "//account.")}/`
  // (at the hub, the account's page beside it: account.<site>, a deliberate pop-up)
  : HUB ? `${location.protocol}//account.${hubSite()}/`
  : location.hostname === "georgefarrowgreen.com" ? "https://inflite.ai/account/"
  : /(^|\.)localhost$/.test(location.hostname) ? `${location.protocol}//account.localhost${location.port ? ":" + location.port : ""}/` : null;

export { accountPage, asking, deviceLabel, dusk, flyTo, handBack, handOff, keepAdd, keptAdd, nightSky, padlock,
  passkeysSupported, play, prfResult, rowsOnScreen, shackle, SIGNIN_KEY, skyCanvas, toAccount, toAuth, welcomeCta };
