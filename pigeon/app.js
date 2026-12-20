// Chat — the phone app. Everything readable is encrypted and decrypted
// here; the server (functions/api/pigeon) only ever sees ciphertext.
import { canForward, cardWords, isLive, liveItem, normCard, padPayload, readShareHash } from "./cards.js";
import { answerHtml, askHtml, cardHtml, inviteHtml, sideBySideHtml, whenHtml } from "./cardview.js";
import { b64url, E2E, fromB64url, rand, uuid } from "./crypto.js";
import { waitingDigest } from "./digest.js";
import { linksIn } from "./links.js";
import { nearestPlace, PLACES, snapTo, snapToMile } from "./places.js";
import { draftEntries, mergeDrafts, swapDraftEnvelope } from "./roof/idb.js";
import { IFL } from "./shared/menu.js";
import { hashPath, hubPath, makeIFLChat, syncPath, tappedOn } from "./app-hub.js";
import { $, $compose, $layer, $pop, $ta, $tabbar, $toast, $view, announce, ASK_NOTIFY, asSent, AUTH_VIEWS, chatOf,
  chatRp, DAY, defaultNext, domRefs, dumbText, durPad, endFor, ENGINE, esc, friend, group, HOUR, HUB, idb, IN_AT,
  IN_PAGE, KIND, kindOf, KINDS, kindsFor, linked, MIN, moonChat, mySpeed, NEW_HOME, nextOf, NIGHT_VIEWS, noteRp, now,
  ofRp, pad2, pigeonsOn, POLL_MS, root, RP_ID, S, seasonNow, SKINS, SPACE_KINDS, spaceMs, wayOf, whereOnEarth, worldOf,
  xhrFetch } from "./app-state.js";
import { BIRD, birdFor, birdReady, born, bornAt, chatKm, clockIn, cssVar, dayLabel, DOW, dtf, etaMs, first, flightMs,
  fmtDate, fmtDur, fmtLand, fmtMiles, fmtSeen, fmtShort, fmtTime, haversineKm, hue, I, initials, isOnline, kindPlans,
  memberKm, MON, MY_TZ, noShipOn, onlineDot, others, overWhere, PLAN_KEEP, plannedMs, prepImage, ROUTES, routeStyle,
  sameDay, STILL, WX, wxSay } from "./app-format.js";
import { accountPage, asking, deviceLabel, dusk, flyTo, handBack, handOff, keepAdd, keptAdd, nightSky, padlock,
  passkeysSupported, play, prfResult, rowsOnScreen, shackle, SIGNIN_KEY, skyCanvas, toAccount, toAuth, welcomeCta } from "./app-accounts.js";
import { base, CACHE_V, cacheSave, cacheTimer, chatDue, checkMyKey, ctxOf, isVerified, keepPlain, keepSay, kept, keyId,
  keysOf, landedSay, member, mergePins, msgSay, myKeyWarn, onceAgain, onceMissed, OPENED_KEY, openNote, orLand,
  pairFor, passing, personById, picGone, pubFromId, pulseHide, pulseOpen, pulseWanted, REACTIONS, seenPlain, shapeOK,
  trimPhotos, trustedPub, typingSay, typingSig, vanished, vanishSay, wasVerified } from "./app-sync.js";
import { ANDROID, animateNav, BACK_STEP, closeTop, EDGE, fitKeyboard, fitScreen, flashMsg, flick, freeze, ghostView,
  haptic, hapticsOn, hideToast, inField, kEases, KF, kPlay, kSig, kTag, kView, leftSpeed, lockPage, NAV_MS, navAt,
  navKind, playFresh, playKeyed, popKeys, pressFeedback, PTR_AT, renderOffline, SEND_MS, settle, sheetDrag, snapKeyed,
  speed, TABS, toast, toastSwipe, toastTimer, underlay, unstyle, zoomed } from "./app-ui.js";
import { airTrack, atShort, atTime, atWhen, backBtn, birdBtn, brandMark, cell, chatFilters, chatMoments, chatName,
  chatSub, chevSm, cityOptions, composeState, DOW_LONG, durShort, ferr, flockCount, flySub, flyTrack, fmtClip,
  fmtListTime, footHtml, friendWhere, gchatSub, geventLines, gpreview, heldRow, inbound, includeChat, JUMBO_RE,
  landHint, letterTimeHtml, lsSet, momOpen, momRun, nbtn, newPigeons, newPill, NEWS_ICON, NEWS_TINT, newsDay, noteCard,
  notifyCell, onceP, PAID, partsOf, peopleBtn, pg, pgm, picWord, pinChat, planBusy, pmDay, pmName, pmSeal,
  postmarkHtml, preview, quoteHtml, reactOf, reactsHtml, recallOnly, rootLine, runEnds, runMeta, schedFor, schedKind,
  seasonCard, seenLine, SHAPES, shapesLoad, shareable, shareNamePref, stampLines, statusLine, stopCard, STREAK_MIN,
  streakBadge, streakLeft, streakOf, streakRisk, tickHtml, tickState, toggleCell, typingHtml, typingOf, vanishLine,
  viaFor, WAVE_FOR, wayLines, wayPill, WEAR, wearOn, whoCls, whoDots, whoHasLabel, whoOrder, whoState, wxAdvice,
  wxPlanHtml } from "./app-views.js";
import { airDots, airFill, airGroupFill, airKey, airModels, airOrder, airTime, CHEER_EACH, cheerable, focusTitle, fold,
  hubTabs, keepGlides, look, moonOf, myLink, renderTabs, setProgress, SHEET_IN_MS, SHEET_ON_MS, SHEET_SLIDE_MS,
  skyRoutes, spaceSub, switchKey, switchStates } from "./app-sheets.js";
import { acting, attachText, AUTO_EVERY, AUTO_FRESH, AUTO_KM, busyBtn, flockFx, GIF_MAX, ONCE_ACTS, passkeyError,
  prepGif, shareHandle, showErr, smoothProgress } from "./app-actions.js";
import { drawLock, LOCK_AFTER, LOCK_KEY, lockCheck, lockPrefs, setLockPrefs } from "./app-lock.js";
import { VOICE_BARS, VOICE_MAX, voiceHtml, voiceMime, voiceOK, voicePlay, voiceShow } from "./app-voice.js";
import { outboxAdd, outboxBubbles, outboxRetry, outboxSave, outKey, pendingBubble } from "./app-outbox.js";
import { applyTheme, chosenTheme, keepTheme, theme, THEME_WAIT, themeDone, themeFade, THEMES, themeWaits } from "./app-theme.js";
import { isIOS, pushState, pushSupported, sameKey, standalone } from "./app-notify.js";
import { ACTIVE_GET, appOrigin, cardLabel, cardLinks, clockSay, digestMsg, engineCard, engineKeyboard, hubParent,
  keepIn, keptList, keyOfCard, laterChips, linkActs, NO_SIGNAL, noRef, NOW_KEEP, nowAsked, nowHad, nowVal, offerBusy,
  replyUnsure, timeBody, UA_GET, WAIT_KEY } from "./app-share.js";
import { moveIn, notAvailable, OLD_HOME, textSize } from "./app-start.js";

// Pigeon kinds: [id, name, speed, loft size]. Standard is free on your turn;
// swift, turbo and rocket fly any time and come from lofts that refill through the day.
const APP_VERSION = "2.21.2";            // shown in InFlite's menu
const APP_NEWS = "No visible change: Chat now loads in smaller parts, and its QR reader only when a scan needs it.";
// A private read/decrypt must never complete into a later account or sign-in lifetime.
let privacyEpoch = 0;
const privacyLease = () => ({ id: S.me?.id, token: S.token, priv: S.priv, pub: S.myPub, epoch: privacyEpoch });
const privacyLive = (lease) => !!lease.id && lease.epoch === privacyEpoch && lease.id === S.me?.id && lease.token === S.token && lease.priv === S.priv && lease.pub === S.myPub;
// A change to your settings sent (and when it's answered): a sync already on its way says what they were before it, so
// it's no reason to change them back (sync)
let meTurn = 0, meOut = 0;
async function api(path, { method = "GET", body, form, raw, blob, size, onProgress } = {}) {
  const headers = {};
  if (S.token) headers.Authorization = "Bearer " + S.token;
  let payload;
  if (form) payload = form;
  else if (blob) { headers["Content-Type"] = blob.type; payload = blob; }
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  let r;
  // nothing waits forever on a weak signal: a reply that hasn't come in 25 s (a minute for anything carrying a file) is treated as no signal
  // (a photo, GIF or voice pigeon fetched, raw, two minutes: the time covers reading it too, and a big GIF on a weak signal takes a while)
  const quit = !onProgress && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(payload instanceof Blob || payload instanceof FormData ? 90000 : raw ? 120000 : 25000) : undefined;
  const mine = path === "me" && method === "PATCH";
  if (mine) { meTurn++; meOut++; }
  try { r = onProgress ? await xhrFetch("/api/pigeon/" + path, { method, headers, body: payload, size, onProgress }) : await fetch("/api/pigeon/" + path, { method, headers, body: payload, signal: quit }); }
  catch (_) { S.offline = true; renderOffline(); throw Object.assign(new Error("You’re offline. Check your connection and try again."), { offline: true }); }
  finally { if (mine) { meTurn++; meOut--; } }
  if (S.offline) { S.offline = false; renderOffline(); }
  if (raw && r.ok) return r;
  // a page that isn't ours (a café's sign-in screen, a proxy) answering in our place isn't success
  if (r.ok && !/json/.test(r.headers.get("Content-Type") || "")) { S.offline = true; renderOffline(); throw Object.assign(new Error("You’re offline. Check your connection and try again."), { offline: true }); }
  let data = {};
  try { data = await r.json(); } catch (_) {}
  // only a sign-in that has ended signs you out (not a wrong password on a "confirm it's you")
  if (r.status === 401 && S.token && data.field === "session") { await forget(true); go("welcome"); announce("You’ve been signed out, as this sign-in was ended on another device or by a new password."); }
  // a reply with no message of ours came from somewhere in between: say which, so it can be traced
  if (!r.ok) throw Object.assign(new Error(data.error || `Something went wrong (error ${r.status}). Try again.`), { status: r.status, field: data.field });
  return data;
}

async function endChatSession() {
  if (!S.token) return;
  try {
    if ((await api("logout", { method: "POST" })).ok !== true) throw new Error("Couldn’t confirm sign-out. Try again.");
  } catch (error) {
    if (error.status !== 401 || error.field !== "session") throw error;
  }
}
// A person's picture if they have one (fetched with this phone's sign-in, then kept as a blob URL), else their initials.
// dot: show a green dot when they're online now
function avatar(person, size = "", dot = false, one = false) {
  const name = person?.name || person?.handle || "?";
  const url = person?.avatarAt ? avatarUrl(person) : "";
  return `<span class="av ${size}" data-c="${hue(name)}" aria-hidden="true">${url ? `<img src="${url}" alt=""${born(url) ? ` class="arrive" data-born="${born(url)}"` : ""}>` : esc(one ? initials(name).slice(0, 1) : initials(name))}${dot ? onlineDot(person) : ""}</span>`;
}
// A group's picture: two of its other members, overlapping.
function gavatar(g, size = "") {
  const two = others(g).slice(0, 2);
  if (two.length < 2) return avatar(two[0] || { name: g.name }, size);
  // one initial each, so neither is cut off; colours as everywhere else
  return `<span class="gav ${size}" aria-hidden="true">${avatar(two[0], "", false, true)}${avatar(two[1], "", false, true)}</span>`;
}
let avatarRender = 0;
function avatarUrl(p) {
  const key = `${p.id}:${p.avatarAt}`;
  if (S.avatars.has(key)) return S.avatars.get(key);
  S.avatars.set(key, "");
  api(`avatar/${encodeURIComponent(p.id)}?v=${p.avatarAt}`, { raw: true })
    .then((r) => r.blob())
    .then((b) => {
      S.avatars.set(key, URL.createObjectURL(b)); bornAt.set(S.avatars.get(key), Date.now());
      clearTimeout(avatarRender); avatarRender = setTimeout(() => { render(); if (S.sheet && S.sheet.type !== "map") renderSheet(true); }, 60);
    })
    .catch(() => { setTimeout(() => S.avatars.delete(key), 30e3); });    // (tried again in a while: it may have been the signal)
  return "";
}
function routePlanFor(chat, kind) {
  const bd = birdFor(), key = chat + ":" + (bd?.id || ""), p = S.routePlan;     // (who'd carry it: a named pigeon stops for breathers)
  const view = (d) => (d ? { ...d, pigeon: d.kinds?.[kind] ? kind : d.pigeon, plans: kindPlans(d, kind) || d.plans } : null);
  if (p?.key === key && (p.loading || now() - p.at < PLAN_KEEP)) return view(p.data);
  S.routePlan = { key, at: now(), loading: true, data: p?.key === key ? p.data : null };
  api(`route-plan?with=${encodeURIComponent(chat)}&pigeon=${encodeURIComponent(KIND[kind] ? kind : "standard")}${bd ? `&bird=${encodeURIComponent(bd.id)}` : ""}`).then((d) => {
    if (S.routePlan?.key !== key) return;
    S.routePlan = { key, at: now(), data: d.plans ? d : null };
    if (S.sheet?.type === "flysheet") renderSheet();
    if (S.chat === chat) renderCompose();
  }).catch(() => { if (S.routePlan?.key === key) S.routePlan = { key, at: now() - PLAN_KEEP + MIN, data: null }; });
  return view(S.routePlan.data);
}

/* ============================================================
   Keys and accounts
   ============================================================ */
// This phone's own public key comes from its private key, never from the
// server: safety numbers and "Your Encryption Key" are built from it, so a
// server that showed friends a different key for you couldn't hide it.
async function useKeys(token, me, privJwk) {
  const epoch = ++privacyEpoch;
  const current = () => { if (epoch !== privacyEpoch || S.token !== token || S.me?.id !== me.id) throw Object.assign(new Error("The signed-in account changed."), { name: "AbortError" }); };
  S.token = token; S.me = me; S.ended = null;
  S.secretJwk = privJwk;                          // memory only: lets a new passkey lock its own copy
  const priv = await E2E.importPriv(privJwk); current(); S.priv = priv;
  S.myPub = { kty: "EC", crv: "P-256", x: privJwk.x, y: privJwk.y };
  const fp = await E2E.fingerprint(S.myPub); current(); S.fp = fp;
  S.pairs = new Map(); S.plain = new Map(); S.msgs = new Map();
  const pins = (await idb.get("pins:" + me.id)) || {}; current(); S.pins = pins;
  await restorePins(); current();
  checkMyKey(me);
  const saved = await idb.set("session", { token, me, priv: S.priv, pub: S.myPub });
  if (saved === null) console.warn("Chat: couldn’t save the session on this phone; you’ll sign in again next time.");
}
// (ended: the server ended this sign-in, from another phone or with a new password, rather than you signing out here.
// Pigeons still waiting for signal, and what you'd started writing, stay on this phone, sealed as they are, for when
// you're back in as you (afterSignIn), and the welcome says why you're there)
async function forget(ended) {
  privacyEpoch++;
  if (ended && S.me) S.ended ||= { waiting: S.outbox.filter((o) => !o.err).length };
  S.photos.forEach((u) => URL.revokeObjectURL(u));
  S.avatars?.forEach((u) => { if (u) URL.revokeObjectURL(u); });
  clearTimeout(cacheTimer); clearTimeout(draftsTimer);
  // nothing of this account carries on into the next one: sound, the mic, location, drafts, searches, news
  try { S.player?.pause(); } catch (_) {}
  if (rec) recStop(false);
  stopLocWatch(); airEl = null;
  try { localStorage.removeItem(LOCK_KEY); localStorage.removeItem("inflight-badges"); localStorage.removeItem("inflight-pushsub"); localStorage.removeItem(OPENED_KEY); } catch (_) {}
  openedFor = null;
  if (S.me?.id) { await idb.del("cache:" + S.me.id).catch(() => {});
    if (!ended) { await idb.del("outbox:" + S.me.id).catch(() => {}); await idb.del("drafts:" + S.me.id).catch(() => {}); themeDone(); }
    if (await idb.get("pinsup:" + S.me.id).catch(() => null)) { await idb.del("pins:" + S.me.id).catch(() => {}); await idb.del("pinsup:" + S.me.id).catch(() => {}); } }
  S.outbox = [];
  S.raw = null; S.chatRaw = new Map(); S.skies = null; S.skiesAt = 0; S.fromCache = false; S.started = false; S.synced = false; S.locked = false;
  Object.assign(S, { token: null, me: null, priv: null, secretJwk: null, myPub: null, keyWarned: false, keyBad: false, fp: "", sessN: null, friends: [], groups: [], incoming: [], outgoing: [], blocked: [], passkeys: [],
    msgs: new Map(), plain: new Map(), notes: new Map(), photos: new Map(), photoGone: new Set(), pairs: new Map(), chat: null, sheet: null, drafts: new Map(), draftChanges: new Map(), gevents: new Map(),
    avatars: new Map(), viewedOnce: new Set(), q: "", fq: "", chatFilter: "all", news: null, newsAt: 0, replyTo: null, sched: null, via: null, pick: null, birdPick: null, player: null,
    syncSig: "", chatSigs: new Map(), syncFails: 0, birds: [], hall: [], feathers: 0, resumable: null, pinsWait: null });
  clearAttach();
  await idb.del("session");
}
// Signed in to the account elsewhere on the site, in this browser (functions/_account.js): who, to carry on as (on the
// account's page, showing it's you, as that's what unlocks the key here)
async function resumeCheck() {
  try { const r = await api("resume", { method: "POST", body: {} }); if (r.signedIn && !S.me) { S.resumable = r; if (S.view === "welcome") render(); } } catch (_) {}
}
// (then: at the hub, the page of it this sign-in was asked from, gone back to once it's done: a path of this site's only)
// (one trip at a time: a second tap while one is getting ready would write a new word over the first's, and whichever
// went would come back to the wrong one; free again if it doesn't go, or the browser brings this page back)
let signInGoing = false;
const freeSignIn = () => { signInGoing = false; if (S.signingIn && !S.me) { S.signingIn = false; if (S.view === "welcome") render(); } };
addEventListener("pageshow", (e) => { if (e.persisted) freeSignIn(); });
async function toAccountSignIn(e, mode, { then = null } = {}) {
  e?.preventDefault?.();
  if (signInGoing) return;
  signInGoing = true;
  const covered = handOff();      // (the page's sky comes in while the trip's got ready)
  try {
    const t = await E2E.handbackPair();
    localStorage.setItem(SIGNIN_KEY, JSON.stringify({ word: t.word, pub: t.pub, priv: t.priv, at: now(), link: S.pendingLink || null, ...(HUB && hubPath(then) ? { then } : {}) }));
    const back = location.origin + (location.pathname.startsWith("/pigeon/") ? "/pigeon/" : "/");
    await covered;
    const q = new URLSearchParams({ [mode]: "inflight", ask: t.ask, seal: t.pub, back });
    location.assign(toAuth(`#${q}`));
    // (and if the page never goes, as a page sometimes doesn't: free to try again, as the sky goes)
    setTimeout(() => { if (document.visibilityState === "visible") freeSignIn(); }, 15000);
  } catch (_) { handBack(); freeSignIn(); toast("This browser can’t sign in to Chat. Try Safari or Chrome."); }
}
// Back from the account's page with a code for the sign-in made there: swapped, with the word kept for it, for
// Chat's own sign-in, and the key unlocked with what the page sealed to this phone (the password's first half, or the
// PRF secret of a passkey with its own copy of the key). A code from anywhere else, or one that's run out, is used up
// and goes no further.
async function signInBack(code) {
  let k = null;
  try { k = JSON.parse(localStorage.getItem(SIGNIN_KEY) || "null"); localStorage.removeItem(SIGNIN_KEY); } catch (_) {}
  if (!k || now() - k.at > 30 * MIN) {
    api("handback", { method: "POST", body: { code, verifier: "" } }).catch(() => {});
    resumeCheck();
    arrival?.away();                       // (the account's page's sky clears to the welcome, which says why)
    return toast("That sign-in was started somewhere else. Sign in again here.");
  }
  S.signingIn = true; render();
  try {
    // (the code swapped already, if theme.js could start it on the first frame: its answer taken up here)
    const early = window.arvSwap?.code === code ? window.arvSwap.answer : null;
    window.arvSwap = null;
    const r = early ? await early.then((x) => {
      if (x.ok && x.json) return x.d;
      throw Object.assign(new Error(x.d?.error || `Something went wrong (error ${x.status}). Try again.`), { status: x.status, field: x.d?.field });
    }, () => { throw Object.assign(new Error("You’re offline. Check your connection and try again."), { offline: true }); })
      : await api("handback", { method: "POST", body: { code, verifier: k.word } });
    arrival?.me(r.me);                     // (who it is: their picture comes in)
    let ecdh;
    try {
      const got = await E2E.unseal(k.priv, k.pub, r.box);
      ({ ecdh } = got.lock ? await E2E.unlock(await E2E.lockKeyOf(got.lock), r.vault) : await E2E.unlock(await E2E.fromSecret(fromB64url(got.prf)), r.pkVault));
    } catch (_) { throw Object.assign(new Error("Signed in, but your key couldn’t be unlocked here. Sign in again."), { key: true }); }
    await useKeys(r.token, r.me, ecdh);
    if (k.link && !S.pendingLink) S.pendingLink = k.link;
    S.signingIn = false;
    // (asked from another page of the hub: back there, signed in for the whole of InFlite)
    const then = HUB && hubPath(k.then) ? k.then : null;
    if (then && then !== location.pathname) { location.replace(then); return; }
    if (!then && IN_PAGE) { location.replace("/pigeon/"); return; }
    await afterSignIn();
    arrival?.in();                         // (in: the sky clears to Chat, signed in)
  } catch (err) {
    // (at the hub, signed in but the key not unlocked here: Not Now goes back to where it was asked from, signed in to
    // the rest of InFlite by the site's own sign-in, and Chats asks for the key another time)
    S.notNow = err?.key && HUB && hubPath(k.then) ? k.then : null;
    S.signingIn = false; render(); resumeCheck();
    arrival?.away();
    toast(esc(err.message));
  }
}
addEventListener("pageshow", (e) => { if (e.persisted) handBack(); });

/* coming back from the account's page, signed in there: its last picture over Chat until Chat is in. (A
   sign-in that goes wrong, or is slow, clears it to the welcome; it never stays.) */
let arrival = null;
// (you: the initial the account's page sent; with it, you're there from the first frame, as the page left you, your
// photo too if it sent one: theme.js arvPhoto)
function arriving(you) {
  const still = STILL.matches, E = kEases(), box = document.createElement("div"), timers = [];
  // (not "arrive": that's a photo just come, fading in)
  box.className = "arrival"; box.setAttribute("aria-hidden", "true"); box.inert = true;
  box.innerHTML = `<div class="arv-sky"></div>`;
  let over = false, face = null, faceAt = 0, lock = null, held = false;
  if (you && [...you].length === 1) {
    face = document.createElement("div"); face.className = "arv-me"; face.textContent = you; held = true;
    if (window.arvPhoto) { const img = new Image(); img.alt = ""; img.src = window.arvPhoto; face.append(img); }
    box.append(face);
  }
  root().append(box);
  document.documentElement.classList.remove("arriving", "arv-face");
  const at = (ms, fn) => timers.push(setTimeout(() => { if (!over) try { fn(); } catch (_) {} }, ms));
  const end = () => {
    over = true; timers.forEach(clearTimeout); clearTimeout(late);
    root().classList.remove("unlocking"); box.remove(); lock?.remove();
    if (arrival === a) arrival = null;
  };
  // (a sign-in that's slow to come back: the welcome, which says it's signing in, rather than the sky for ever)
  const late = setTimeout(() => a.away(), 12000);
  const gone = (el, ms, to = "none") => play(el, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: still ? "none" : to }], { duration: still ? 200 : ms, easing: E.out, fill: "forwards" });
  const a = {
    // who it is, once the account's page's sign-in is Chat's: their picture comes into the sky (their initial,
    // and their photo once Chat, signed in, has fetched it)
    me(p) {
      try {
        if (over || !p || (face && (!held || face.querySelector("img")))) return;
        if (!face) {
          face = document.createElement("div"); face.className = "arv-me"; faceAt = performance.now();
          face.textContent = initials(p.name || p.handle || "?").slice(0, 1);
          box.append(face);
          play(face, still ? KF.fade : [{ opacity: 0, transform: "scale(.82)" }, { opacity: 1, transform: "none" }], { duration: still ? 200 : 460, easing: still ? "ease" : E.spring, fill: "backwards" });
        }
        const t0 = performance.now(), look = () => {
          if (over || performance.now() - t0 > 5000) return;
          const u = S.token && S.me?.id === p.id ? avatarUrl(S.me) : "";
          if (!u) { setTimeout(look, 90); return; }
          const img = new Image(); img.alt = "";
          img.onload = () => { if (!over && face?.isConnected) { face.append(img); play(img, KF.fade, { duration: 240, easing: "ease" }); } };
          img.src = u;
        };
        if (p.avatarAt) look();
      } catch (_) {}
    },
    // in: the sky clears to Chat (drawn under it already, the chats held back), a padlock opens in the middle, your
    // picture flies down into Account (which says welcome back), and your chats come in a row at a time. A new account
    // goes on to choose where it is: the sky just clears to that, your picture rising away with it.
    in() {
      try {
        if (over) return;
        clearTimeout(late);
        // (signed in at once: your picture, if it's only just come, still has a moment there first)
        const dwell = face && !held ? faceAt + (still ? 250 : 380) - performance.now() : 0;
        if (dwell > 20) { timers.push(setTimeout(() => a.in(), dwell)); return; }
        const list = S.view === "messages", onboarding = AUTH_VIEWS.has(S.view);
        // (the screen it came in on was drawn under the sky: no copy of the welcome left fading under it, and no slide)
        root().querySelectorAll(".nav-ghost").forEach((g) => g.remove());
        for (const el of [$view, $compose]) el.classList.remove("nav-push", "nav-pop", "nav-fade", "nav-tab-r", "nav-tab-l");
        if (list) root().classList.add("unlocking");
        applyTheme();
        for (const el of box.querySelectorAll(".arv-sky")) play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: still ? 250 : 420, easing: "ease", fill: "forwards" });
        setTimeout(end, 4000);                                       // (whatever happens below, it's all gone by then)
        if (onboarding) {
          at(still ? 100 : 260, () => face && gone(face, 420, "translateY(-10px) scale(.92)"));
          at(still ? 450 : 800, end);
          return;
        }
        if (list) {
          lock = padlock(root(), false, "Unlocking your messages");
          play(lock, still ? KF.fade : [{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "none" }], { duration: still ? 200 : 300, delay: still ? 0 : 60, easing: E.out, fill: "backwards" });
          at(still ? 350 : 300, () => {
            shackle(lock, true); haptic("tick");
            play($(".plring", lock), still ? [{ opacity: 0 }, { opacity: 0.6, offset: 0.3 }, { opacity: 0 }] : [{ opacity: 0.85, transform: "scale(1)" }, { opacity: 0, transform: "scale(2.2)" }], { duration: still ? 600 : 760, easing: E.out });
          });
          at(still ? 450 : 420, () => {
            const cap = $(".plcap", lock); cap.textContent = "Messages unlocked";
            play(cap, still ? KF.fade : [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: E.out });
          });
          at(still ? 950 : 860, () => gone(lock, 240, "scale(.96)"));
          // the chats, a row at a time, top first (or all at once if you've already gone elsewhere), as the padlock goes
          at(still ? 1000 : 900, () => {
            const rows = S.view === "messages" ? rowsOnScreen() : [];
            root().classList.remove("unlocking");
            rows.forEach((el, i) => kPlay(el, still ? KF.fade : [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 360, delay: Math.min(i, 10) * 45, easing: E.out, fill: "backwards" }));
          });
        }
        // your picture: down into Account, where Chat shows you, landing with a spring (or, where Account isn't in
        // sight, or with Reduce Motion, it fades where it is, and Account answers)
        at(still ? 600 : 240, () => {
          if (!face) return;
          const tab = !$tabbar.hidden && !S.sheet && !$pop.firstElementChild && $('.tab[data-id="account"] svg', $tabbar);
          if (!tab || still) { gone(face, 300, "scale(.9)"); if (tab) play(tab, KF.chg, { duration: 400, delay: 150, easing: E.out }); return; }
          if (!flyTo(face, tab, 720)) { gone(face, 300, "scale(.9)"); return; }
          // (as it lands, before the spring has quite settled: into Account, which springs too)
          at(440, () => {
            play(face, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "ease", fill: "forwards" });
            play(tab, [{ transform: "scale(1.3)" }, { transform: "none" }], { duration: 520, easing: E.bounce });
          });
        });
        at(still ? 1500 : list ? 1500 : 1250, end);
      } catch (_) { end(); }
    },
    // not in after all (a sign-in from elsewhere, or one that's run out, or went wrong): it clears to what's under it
    away() {
      try {
        if (over) return;
        over = true; timers.forEach(clearTimeout); clearTimeout(late);
        root().classList.remove("unlocking");
        for (const el of [box, lock]) if (el) play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: still ? 150 : 300, easing: "ease", fill: "forwards" });
        applyTheme();
        setTimeout(end, still ? 170 : 320);
      } catch (_) { end(); }
    },
  };
  return a;
}
function confirmIt() {
  return new Promise((resolve) => { S.sheet = asking({ type: "reauth", back: S.sheet }, resolve); renderSheet(); });
}
async function withFresh(fn) {
  try { return await fn(); }
  catch (e) {
    if (e.field !== "reauth") throw e;
    if (!(await confirmIt())) throw Object.assign(new Error("Cancelled."), { cancelled: true });
    return fn();
  }
}
// Save a passkey; if the phone supports PRF, give it its own locked copy of the key.
async function addPasskey() {
  const o = await api("passkey-options", { method: "POST", body: { mode: "register" } });
  const prfSalt = await E2E.prfSalt();
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: fromB64url(o.challenge), rp: { id: o.rpId, name: "Chat" },
    user: { id: fromB64url(o.user.id), name: o.user.name, displayName: o.user.displayName },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { residentKey: "required", requireResidentKey: true, userVerification: "required" },
    excludeCredentials: o.exclude.map((id) => ({ type: "public-key", id: fromB64url(id) })),
    attestation: "none", timeout: 120000, extensions: { prf: { eval: { first: prfSalt } } } } });
  const resp = cred.response;
  const spki = resp.getPublicKey?.(), alg = resp.getPublicKeyAlgorithm?.();
  if (!spki) throw new Error("This browser can’t save passkeys for Chat yet.");
  await api("passkey-register", { method: "POST", body: {
    challenge: o.challenge, id: cred.id, publicKey: b64url(spki), alg, clientDataJSON: b64url(resp.clientDataJSON), label: deviceLabel(),
    authenticatorData: resp.getAuthenticatorData ? b64url(resp.getAuthenticatorData()) : undefined } });
  noteRp(o.rpId);
  let secret = prfResult(cred);
  const ext = cred.getClientExtensionResults?.().prf;
  if (!secret && ext?.enabled) {
    // Some phones only hand over the PRF secret when the passkey is used, so use it once now.
    try {
      const a = await navigator.credentials.get({ publicKey: { challenge: rand(32), rpId: o.rpId, userVerification: "required",
        allowCredentials: [{ type: "public-key", id: cred.rawId }], extensions: { prf: { eval: { first: prfSalt } } } } });
      secret = a && prfResult(a);
    } catch (_) { /* the passkey still signs in; it just won't unlock messages by itself */ }
  }
  if (!secret) return false;
  const jwk = S.secretJwk || (await askPasswordForKey());
  if (!jwk) return false;
  await api("passkey-vault", { method: "POST", body: { id: cred.id, vault: await E2E.lock(await E2E.fromSecret(secret), { ecdh: jwk }) } });
  return true;
}
// After a reload the key is on the phone but not exportable, so linking a new
// passkey needs the password once to open the stored copy.
function askPasswordForKey() {
  return new Promise((resolve) => { S.sheet = asking({ type: "askpw" }, resolve); renderSheet(); });
}

/* ============================================================
   Sync with the server
   ============================================================ */
let syncing = null;
// What the server says (fresh, or the copy kept on this phone): friends,
// groups and each chat's last message, opened with the key on this phone.
async function applySync(d) {
  const lease = privacyLease();
  if (!privacyLive(lease) || d.me?.id !== lease.id) return;
  S.me = d.me; S.friends = d.friends; S.groups = d.groups || []; S.incoming = d.incoming; S.outgoing = d.outgoing; S.blocked = d.blocked || []; S.passkeys = d.passkeys; S.emailOn = !!d.emailOn; S.gifsOn = !!d.gifsOn; S.birds = d.birds?.birds || []; S.hall = d.birds?.hall || []; S.feathers = d.feathers ?? S.feathers ?? 0;
  // (Today First's: whether your notifications are held now (a ride, quiet hours), your calls and rides agreed with a
  // friend, for the held row at the hub and the send sheet's reasons)
  S.hold = d.hold && typeof d.hold === "object" ? d.hold : null; S.times = Array.isArray(d.times) ? d.times : []; S.rides = Array.isArray(d.rides) ? d.rides : [];
  syncTheme();
  for (const f of S.friends) {
    checkPin(f);
    if (f.last) await decrypt(f.id, f.last);
    if (!privacyLive(lease)) return;
    // a notice for pigeons that land while the app is open (not for ones already waiting at launch)
    if (f.last && !f.last.flying && !f.last.lost && !f.last.waiting && !S.seenLanded.has(f.last.id)) {
      S.seenLanded.add(f.last.id);                 // (one landing in front of you comes down on screen: playKeyed)
      const nm = esc(first(f.name));
      // a message: said in another chat (on the list, the row says so; in its own chat, it's there); a letter: as it lands
      if (S.started && f.last.from === f.id && !f.last.readAt && !(S.view === "chat" && S.chat === f.id)) {
        if (!f.last.instant) toast(pigeonsOn() ? `<b>${nm}</b><br>A pigeon just landed.` : `A letter from <b>${nm}</b> arrived.`, "Read", () => go("chat", f.id));
        else if (S.view === "chat") toast(`New message from <b>${nm}</b>`, "Open", () => go("chat", f.id));
      }
      else if (S.started && f.last.from === f.id && !f.last.readAt) announce(f.last.instant ? msgSay(first(f.name), f.last.id) : landedSay(first(f.name), f.last.id));     // (in it: comes down on screen, and said)
    }
  }
  for (const g of S.groups) {
    for (const p of g.members) if (p.id !== S.me.id) checkPin(p);
    const known = S.pins["g:" + g.id], ids = g.members.map((p) => p.id);
    if (!known) { S.pins["g:" + g.id] = ids; savePins(); }
    g.unseen = known ? ids.filter((id) => !known.includes(id)) : [];
    if (g.last) await decryptGroup(g, g.last);
    if (!privacyLive(lease)) return;
    const l = g.last;
    if (l && l.from !== S.me.id && !l.flying && !l.lost && !S.seenLanded.has(l.id)) {
      S.seenLanded.add(l.id);
      const who = esc(first(member(g, l.from)?.name || "someone"));
      if (S.started && !l.readAt && !(S.view === "chat" && S.chat === g.id)) {
        if (!l.instant) toast(`<b>${esc(g.name)}</b><br>${pigeonsOn() ? `A pigeon from ${who} just landed.` : `A letter from ${who} arrived.`}`, "Read", () => go("chat", g.id));
        else if (S.view === "chat") toast(`<b>${esc(g.name)}</b><br>New message from ${who}`, "Open", () => go("chat", g.id));
      }
      else if (S.started && !l.readAt) announce(l.instant ? msgSay(first(member(g, l.from)?.name || "someone"), l.id) : landedSay(first(member(g, l.from)?.name || "someone"), l.id));
    }
  }
}
// something set off, landed or was called back: the In the air strip catches up now, not 20 s later
function skiesFollow() {
  const sig = [...S.friends, ...S.groups].map((x) => (x.last ? `${x.last.id}:${x.last.flying ? 1 : 0}${x.last.lost ? "l" : ""}` : "")).join(",");
  if (sig === S.skySig) return;
  const first = S.skySig == null; S.skySig = sig;
  if (!first) loadSkies();
}
async function sync() {
  if (!S.token || !S.priv) return;
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      if (S.pinsWait) { await S.pinsWait; if (!S.token) return; }      // (the keys trusted before, still being fetched at the start: first)
      const tok = S.token, turn = meTurn, d = await api(syncPath(ENGINE));
      if (S.token !== tok) return;                // signed out (or in as someone else) meanwhile: not theirs to show
      if (!Number.isFinite(d.now) || !d.me || !Array.isArray(d.friends)) throw new Error("A sync came back incomplete.");
      // (a setting changed here while it was asked, or still being saved: what it says of you is from before, and this
      // phone's are newer, Appearance, Pigeon Death and the rest; the next sync has them as saved)
      if (S.me && (turn !== meTurn || meOut) && d.me.id === S.me.id) d.me = { ...d.me, ...S.me };
      S.skew = d.now - Date.now();
      checkMyKey(d.me);
      const caught = S.pinsUnread && await pinsCatchUp();      // (trusted keys it couldn't fetch at the start: now, before it trusts any shown here)
      if (S.token !== tok) return;                // (signed out while it asked: as above)
      // nothing new since last time: no redraw, no re-saving (an open app asks every 15 s)
      // (a friend's last-seen time moves once a minute while they're about: that alone is taken in quietly, and only
      // a change of who's online now redraws)
      const sig = JSON.stringify({ ...d, now: 0 }, (k, v) => (k === "seenAt" ? undefined : v)), same = sig === S.syncSig && S.synced && !caught;
      const onSig = d.friends.map((f) => (isOnline(f) ? f.id : "")).join(), seen = JSON.stringify(d.friends.map((f) => f.seenAt));
      const onlineMoved = onSig !== S.onSig, seenMoved = seen !== S.seenSig;
      S.syncSig = sig; S.onSig = onSig; S.seenSig = seen; S.syncFails = 0; S.lastSync = Date.now();
      if (!same) { S.raw = d; await applySync(d); skiesFollow(); }
      else if (seenMoved) { S.raw = d; for (const f of d.friends) { const o = S.friends.find((x) => x.id === f.id); if (o) o.seenAt = f.seenAt; } }
      // (an Appearance this phone couldn't save to your account yet goes again with any sync, not only one bringing news: syncTheme)
      if (same && themeWaits() && !themeSaving) saveTheme(theme());
      S.started = true;
      if (S.view === "chat" && S.chat && !S.locked && chatDue(S.chat)) await loadChat(S.chat).catch((e) => console.warn("chat", e.message));     // (locked: nothing is opened, or marked read; a slow chat doesn't hold up the rest)
      S.live.forceChat = false;
      if (S.token !== tok) return;
      // (the open Skies map keeps up every time; on Messages the strip does whenever the sync changed, a new landing
      // time say, and past that every couple of minutes, for what no sync shows)
      if ((S.sheet?.type === "map" && S.sheet.id === "skies") || (S.view === "messages" && (!same || Date.now() - (S.skiesAt || 0) > 120e3))) loadSkies();
      const wasCache = S.fromCache; S.fromCache = false;
      if (!AUTH_VIEWS.has(S.view) && (!same || wasCache || S.chatChanged || onlineMoved)) calmRender();
      S.chatChanged = false;
      S.synced = true;                            // from here on, what changes is news
      if (!same || seenMoved) cacheSave();
      if (S.outbox.length) outboxFlush();
    } catch (e) { if (e.status !== 401) { console.warn("sync", e.message); S.syncFails = (S.syncFails || 0) + 1; if (!S.started && S.syncFails === 1 && S.view === "messages") render(); } }
    finally { syncing = null; }
  })();
  return syncing;
}
// the copy on the server, opened (null: there's none, or it won't open, which asking again won't change; no answer throws)
async function serverPins() {
  const lease = privacyLease();
  if (!privacyLive(lease)) return null;
  const r = await api("pins");
  if (!privacyLive(lease)) return null;
  const p = r.pins ? await E2E.open(await pairFor(lease.pub), { type: "pins", id: "pins", from: lease.id, to: lease.id }, r.pins).catch(() => null) : null;
  if (!privacyLive(lease)) return null;
  return p?.pins && typeof p.pins === "object" ? p.pins : null;
}
let pinsTimer = 0;
function savePins() {
  const lease = privacyLease();
  if (!privacyLive(lease)) return;
  idb.set("pins:" + S.me.id, S.pins);
  clearTimeout(pinsTimer);
  pinsTimer = setTimeout(async () => {
    if (!privacyLive(lease) || S.pinsUnread) return;                    // (kept on the phone till then: pinsCatchUp saves it)
    try {
      const had = await serverPins();            // (what another of your phones saved since stays)
      if (!privacyLive(lease)) return;
      if (had) { S.pins = mergePins(S.pins, had); await idb.set("pins:" + S.me.id, S.pins); }
      if (!privacyLive(lease)) return;
      const pair = await pairFor(lease.pub);
      if (!privacyLive(lease)) return;
      const ct = await E2E.seal(pair, { type: "pins", id: "pins", from: lease.id, to: lease.id }, { pins: S.pins, at: Date.now() });
      if (!privacyLive(lease)) return;
      await api("pins", { method: "POST", body: { pins: ct } });
      if (!privacyLive(lease)) return;
      await idb.set("pinsup:" + lease.id, Date.now());
    } catch (_) {}
  }, 1500);
}
// Nothing trusted on this phone yet (a new phone, a reinstall): bring back what was saved
// (no answer: the next sync asks again, before it trusts anything it shows; noted on the
// phone, so a restart before then still does)
async function restorePins() {
  const lease = privacyLease(), id = S.me.id;
  const unread = !!(await idb.get("pinsunread:" + id).catch(() => null));
  if (!privacyLive(lease)) return;
  S.pinsUnread = unread;
  if (Object.keys(S.pins).length) return;
  let p;
  // (a sign-in that had ended signs out as it's asked: that's not "no answer", and start carries on to the welcome)
  try { p = await serverPins(); } catch (_) { if (privacyLive(lease)) { S.pinsUnread = true; await idb.set("pinsunread:" + id, 1); } return; }
  if (p && privacyLive(lease)) { S.pins = p; await idb.set("pins:" + id, S.pins); await idb.set("pinsup:" + id, Date.now()); }
}
// ...and once it answers, the server's copy wins for each friend's key, so one that changed meanwhile is
// flagged, with what this phone trusted meanwhile added. True once done.
async function pinsCatchUp() {
  const lease = privacyLease(); let p;
  try { p = await serverPins(); } catch (_) { return false; }
  if (!privacyLive(lease)) return false;
  S.pinsUnread = false; await idb.del("pinsunread:" + lease.id);
  if (!privacyLive(lease)) return false;
  if (p) S.pins = mergePins(p, S.pins);
  savePins();
  return true;
}         // verified, and their key has changed since
function checkPin(f) {
  const k = keyId(f.pub);
  if (!S.pins[f.id]) { S.pins[f.id] = k; savePins(); }
  f.keyChanged = S.pins[f.id] !== k;
}
async function trustNewKey(fid) {
  const f = friend(fid) || S.groups.map((g) => member(g, fid)).find(Boolean); if (!f) return;
  const old = S.pins[fid], hist = S.pins["old:" + fid] || [];
  if (old && old !== keyId(f.pub) && !hist.includes(old)) S.pins["old:" + fid] = [...hist, old];
  S.pins[fid] = keyId(f.pub); savePins();
  f.keyChanged = false;
  for (const x of [friend(fid), ...S.groups.map((g) => member(g, fid))]) if (x) x.keyChanged = false;   // the same person, wherever they appear
  for (const [id, p] of S.plain) if (p.unchecked) S.plain.delete(id);     // now they can be opened
  if (friend(fid)?.last) await decrypt(fid, friend(fid).last);
  for (const g of S.groups) if (g.last) await decryptGroup(g, g.last);
  if (S.view === "chat" && (S.chat === fid || group(S.chat))) await loadChat(S.chat).catch(() => {});
  render();
}
async function decrypt(fid, m, kind = m.stopover ? "via" : "msg") {
  const lease = privacyLease();
  if (!privacyLive(lease)) return;
  const ctx = ctxOf(kind, m, fid);
  if (!m.ct || seenPlain(m.id, ctx)) return;
  const f = friend(fid);
  const tries = keysOf(f);
  for (const k of tries) {
    if (!privacyLive(lease)) return;
    try {
      const o = await E2E.open(await pairFor(pubFromId(k)), { id: m.id, from: m.from, to: m.to, type: kind }, m.ct);
      if (!privacyLive(lease)) return;
      return keepPlain(m.id, ctx, shapeOK(kind, o) ? o : { t: "", bad: true });
    } catch (_) {}
  }
  if (!privacyLive(lease)) return;
  keepPlain(m.id, ctx, { t: "", bad: true, unchecked: !!f.keyChanged });
}
async function decryptGroup(g, m, kind = "msg") {
  const lease = privacyLease();
  if (!privacyLive(lease)) return;
  const ctx = ctxOf(kind, m, g.id);
  if (!m.body || !m.key || seenPlain(m.id, ctx)) return;
  const from = m.from === S.me.id ? { id: S.me.id, pub: S.myPub || S.me.pub } : member(g, m.from);
  const tries = !from ? [] : from.id === S.me.id ? [keyId(from.pub)] : keysOf(from);
  for (const k of tries) {
    if (!privacyLive(lease)) return;
    try {
      const w = await E2E.open(await pairFor(pubFromId(k)), { id: m.id, from: m.from, to: lease.id, type: "wrap" }, m.key);
      // the sender's sealed key vouches for the body (v2); an older body has no hash to check
      if (w.h ? (await E2E.hash(m.body)) !== w.h : JSON.parse(m.body).v !== 1) throw new Error("not the sender’s body");
      const o = await E2E.openGroup({ id: m.id, from: m.from, group: g.id, type: kind }, w.k, m.body);
      if (!privacyLive(lease)) return;
      return keepPlain(m.id, ctx, shapeOK(kind, o) ? o : { t: "", bad: true });
    } catch (_) {}
  }
  if (!privacyLive(lease)) return;
  keepPlain(m.id, ctx, { t: "", bad: true, unchecked: !!from?.keyChanged });
}
async function loadChat(fid, pre) {
  const g = group(fid), tok = S.token, tags = (S.chatTags ||= new Map());
  // (a chat that's here already says which copy it has: unchanged, the server just says so, rather than send it all again)
  const tag = S.msgs.has(fid) && tags.get(fid);
  const d = pre || await api((g ? "group-messages?id=" : "messages?with=") + encodeURIComponent(fid) + (tag ? "&tag=" + encodeURIComponent(tag) : ""));
  if (S.token !== tok) return;                     // signed out meanwhile
  S.skew = d.now - Date.now();
  // (what the next ask of only what's changed starts from, and when this chat was last fetched whole: the pulse)
  if (!g && Number.isFinite(d.now)) { S.live.after.set(fid, d.now); S.live.fullAt.set(fid, Date.now()); }
  if (d.same) { if (S.msgs.has(fid) && tags.get(fid) === d.tag) return fetchMedia(fid); tags.delete(fid); return loadChat(fid); }
  if (d.tag) tags.set(fid, d.tag); else tags.delete(fid);
  // the same as last time: nothing to open, draw or save again
  const sig = JSON.stringify({ ...d, now: 0 }), sigs = (S.chatSigs ||= new Map());
  if (sigs.get(fid) === sig && S.msgs.has(fid)) return fetchMedia(fid);
  sigs.set(fid, sig); S.chatChanged = true;
  S.chatRaw.delete(fid); S.chatRaw.set(fid, d); cacheSave();
  await applyChat(fid, d, true);
}
async function applyChat(fid, d, live) {
  // (a copy kept on this phone may have messages the server has since let go, after a month; a fresh one is as the server keeps it)
  if (!live && d.messages?.some((m) => kept(m))) d = { ...d, messages: d.messages.filter((m) => !kept(m)) };
  if (d.messages?.some((m) => vanished(m))) {
    for (const m of d.messages) if (vanished(m)) { S.plain.delete(m.id); S.pctx.delete(m.id); }
    d = { ...d, messages: d.messages.filter((m) => !vanished(m)) };
  }
  const g = group(fid), open = (m, kind) => (g ? decryptGroup(g, m, kind) : decrypt(fid, m, kind));
  if (!g && !friend(fid)) return;
  for (const r of d.reacts || []) await open(r, "react");
  for (const m of d.messages) {
    await open(m);
    if (!g && m.note && m.via) await openNote(m.id, m.via, S.me.id, m.note);
    if (!g && m.stopover && m.mine) await openNote(m.id, S.me.id, m.finalTo, m.mine);
  }
  if (!live && S.msgs.has(fid)) return;            // the fresh copy got here first
  if (!live) S.chatTags?.delete(fid);              // (what's shown now isn't the copy the server last named: loadChat)
  // (a group's fresh copy: a member whose new message is in it, their dots go at once)
  if (g && live && S.msgs.has(fid) && S.live.typingIn.has(fid)) {
    const L = S.live, tin = L.typingIn.get(fid), had = new Set(S.msgs.get(fid).map((m) => m.id));
    const by = new Set(d.messages.filter((m) => !had.has(m.id) && !m.flying).map((m) => m.from)), ids = tin.ids.filter((x) => !by.has(x));
    if (ids.length !== tin.ids.length) { if (ids.length) L.typingIn.set(fid, { ...tin, ids }); else L.typingIn.delete(fid); L.tsig = typingSig(); }
  }
  S.msgs.set(fid, d.messages); S.turns.set(fid, d.turn && { ...d.turn, at: d.now || 0 }); S.reacts.set(fid, d.reacts || []); if (!g) S.fly.set(fid, d.fly || []);
  if (!g) { S.lines.set(fid, Array.isArray(d.lines) ? d.lines.filter((x) => x && typeof x.by === "string" && Number.isFinite(x.at)) : []); const f = friend(fid); if (f && (d.way === "instant" || d.way === "pigeon")) f.way = d.way; if (f && (d.theirWay === "instant" || d.theirWay === "pigeon")) f.theirWay = d.theirWay; }
  if (g) { S.gevents.set(fid, d.events || []); if (live) (S.geventsLive ||= new Set()).add(fid); }
  for (const m of d.messages) if (m.photo === 2 && S.photos.has(m.id)) { URL.revokeObjectURL(S.photos.get(m.id)); S.photos.delete(m.id); }
  if (!live) return;
  fetchMedia(fid);
  const unread = (m) => (g ? m.from !== S.me.id : m.from === fid && !m.stopover) && !m.flying && !m.lost && !m.readAt;
  if (!S.locked && S.view === "chat" && S.chat === fid && document.visibilityState === "visible" && d.messages.some(unread)) {     // (only a chat you're looking at is read)
    api(g ? "group-read" : "read", { method: "POST", body: g ? { id: fid } : { with: fid } }).catch(() => {});
    for (const m of d.messages) if ((g ? m.from !== S.me.id : m.from === fid) && !m.flying && !m.lost) m.readAt = m.readAt || now();
    const x = g || friend(fid); if (x) x.unread = 0;
  }
}
// a pulse as soon as it may go (never within a second of the last one)
function pulseNow() {
  const L = S.live;
  if (L.busy) { L.again = true; return; }
  clearTimeout(L.timer);
  L.timer = setTimeout(pulse, Math.max(0, 1050 - (Date.now() - L.lastAt)));
}
async function pulse() {
  const L = S.live;
  clearTimeout(L.timer); L.timer = 0;
  if (L.busy || L.off || (!pulseWanted() && !(L.force && S.token && document.visibilityState === "visible"))) return;
  const forced = L.force; L.force = false;
  const open = pulseOpen(), body = { since: L.since, open }, ty = typingSay(open);
  // (a chat just opened, or back to the list, or back after being away: quiet from now, not from before)
  if (open !== L.quietFor) { L.quietFor = open; L.quietSince = Date.now(); }
  if (ty === "typing") { body.typing = open; L.typingOut = { chat: open, at: Date.now() }; L.quietSince = Date.now(); }
  else if (ty === "stop") { body.stop = L.typingOut.chat; L.typingOut = null; }
  L.busy = true; L.lastAt = Date.now();
  const tok = S.token;
  let wait = L.next || 3000;
  try {
    const r = await fetch("/api/pigeon/pulse", { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify(body),
      signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(15000) : undefined });
    if (S.token !== tok) return;
    if (r.status === 404) { L.off = true; return; }                                   // (no pulse on this server: the 15 s sync, as before)
    if (r.status === 429) {                                                           // (too soon: not a failure; a told-at-once one, or a stop, goes again)
      const d = await r.json().catch(() => ({})); wait = Math.max(250, Number(d.retry) || 1000);
      if (body.stop && !L.typingOut) L.typingOut = { chat: body.stop, at: 0 };
      if (forced) L.force = true;
      return;
    }
    if (!r.ok || !/json/.test(r.headers.get("Content-Type") || "")) throw new Error(`pulse ${r.status}`);
    const d = await r.json();
    L.fails = 0; L.okAt = Date.now();
    if (Number.isFinite(d.now)) L.since = d.now;
    if (Number.isFinite(d.next) && d.next >= 1000) L.next = d.next;
    wait = L.next;
    await pulseApply(d, open);
  } catch (_) {
    L.fails++;
    wait = Math.min(30000, (L.next || 3000) * 2 ** L.fails);
  } finally {
    L.busy = false;
    // (nothing either way for two minutes: every 10 s at most, until something changes or you type)
    if (Date.now() - L.quietSince > 120e3) wait = Math.max(wait, 10000);
    if (L.again) { L.again = false; wait = Math.min(wait, Math.max(0, 1050 - (Date.now() - L.lastAt))); }
    clearTimeout(L.timer); L.timer = 0;
    if (!L.off && S.token === tok && (pulseWanted() || (L.force && document.visibilityState === "visible"))) L.timer = setTimeout(pulse, wait);
  }
}
async function pulseApply(d, open) {
  const L = S.live;
  if (d.typing === null) { L.typingOk = false; L.typingOut = null; }          // (typing isn't on, on this server: not asked again)
  // the list's unread counts, at once (one to one; the chat you're in is read)
  let listMoved = false;
  if (d.unread && typeof d.unread === "object") for (const f of S.friends) {
    if (S.view === "chat" && S.chat === f.id) continue;
    const n = Math.max(0, Number(d.unread[f.id]) || 0);
    if ((f.unread || 0) !== n) { f.unread = n; listMoved = true; }
  }
  // what changed: the open chat, only what's new; any other, a sync (every 5 s at most on the list, 15 s in a chat)
  let other = false;
  for (const c of Array.isArray(d.changed) ? d.changed : []) {
    if (!c || typeof c.chat !== "string" || L.seen.get(c.chat) === c.at) continue;
    L.seen.set(c.chat, c.at); L.quietSince = Date.now();
    if (c.chat === open && friend(open)) deltaFetch(open);
    else if (c.chat === open && group(open)) groupLoad(open);
    else other = true;
  }
  if (other) syncSoon(S.view === "chat" ? 15e3 : 5e3);
  // who's typing (shown for 7 s at most without a fresh word: pulseTick)
  const ty = d.typing && typeof d.typing === "object" ? d.typing : {}, until = Date.now() + 7000, next = new Map();
  for (const [k, ids] of Object.entries(ty)) { const xs = Array.isArray(ids) ? ids.filter((x) => typeof x === "string" && x !== S.me?.id) : []; if (xs.length) next.set(k, { ids: xs, until }); }
  if (next.size) L.quietSince = Date.now();
  L.typingIn = next;
  const sig = typingSig();
  if (sig !== L.tsig || (listMoved && S.view === "messages")) { L.tsig = sig; if (S.view === "chat" || S.view === "messages") calmRender(); }
  else if (listMoved) renderTabs();
}
// every second: dots that have gone quiet go, and the pulse starts or stops as the screen changes
function pulseTick() {
  const L = S.live;
  if (L.typingIn.size) {
    for (const [k, v] of L.typingIn) if (v.until <= Date.now()) L.typingIn.delete(k);
    const sig = typingSig(); if (sig !== L.tsig) { L.tsig = sig; if (S.view === "chat" || S.view === "messages") calmRender(); }
  }
  if (pulseWanted()) { if (!L.timer && !L.busy) pulseNow(); }
  else { L.quietFor = null; if (L.timer && !L.force) { clearTimeout(L.timer); L.timer = 0; } }     // (no pulse here: back again, it starts afresh)
}
// a key in the message box: typing, said with the next pulse (sooner if it's due)
function typingKey() {
  const L = S.live; L.keyAt = Date.now();
  if (S.view !== "chat" || !S.chat) return;
  const ty = typingSay(S.chat);
  if (ty) { L.quietSince = Date.now(); pulseNow(); }
}
function syncSoon(gap) {
  const L = S.live, left = (S.lastSync || 0) + gap - Date.now();
  if (left <= 0) return sync();
  if (!L.syncTimer) L.syncTimer = setTimeout(() => { L.syncTimer = 0; sync(); }, left);
}
// a group that changed: fetched whole, once every 3 s at most
function groupLoad(gid) {
  const L = S.live, left = (L.lastGroupLoad.get(gid) || 0) + 3000 - Date.now();
  if (left > 0) { if (!L.gTimer) L.gTimer = setTimeout(() => { L.gTimer = 0; if (S.view === "chat" && S.chat === gid) groupLoad(gid); }, left); return; }
  L.lastGroupLoad.set(gid, Date.now());
  loadChat(gid).then(() => { if (S.view === "chat" && S.chat === gid) calmRender(); }).catch(() => {});
}
// a notification arrived while Chat's open: the chat it's for, if it's on screen, at once
function pushTag(tag) {
  if (typeof tag !== "string" || S.view !== "chat" || !S.chat || S.locked) return;
  if (tag === "msg-" + S.chat || tag === "from-" + S.chat) { if (friend(S.chat)) deltaFetch(S.chat); }
  else if ((tag === "gmsg-" + S.chat || tag === "group-" + S.chat) && group(S.chat)) groupLoad(S.chat);
}
// The open chat, only what's changed since its last answer (GET messages?with=&after=); whole when that's too old,
// it's not been fetched whole for a minute, or the server answers in full
async function deltaFetch(fid) {
  const L = S.live;
  if (L.deltaBusy) { L.deltaAgain = fid; return; }
  L.deltaBusy = true;
  try {
    const after = L.after.get(fid), whole = !after || !S.msgs.has(fid) || Date.now() - (L.fullAt.get(fid) || 0) >= 60e3 || now() - after > 590e3;
    if (whole) await loadChat(fid);
    else {
      const tok = S.token, d = await api(`messages?with=${encodeURIComponent(fid)}&after=${encodeURIComponent(after)}`);
      if (S.token !== tok) return;
      if (d.delta) await applyDelta(fid, d); else await loadChat(fid, d);
    }
    if (S.view === "chat" && S.chat === fid) calmRender();
  } catch (e) { if (!e.offline) console.warn("delta", e.message); }
  finally {
    L.deltaBusy = false;
    if (L.deltaAgain) { const x = L.deltaAgain; L.deltaAgain = null; if (S.view === "chat" && S.chat === x) deltaFetch(x); }
  }
}
// what changed, merged in: messages by id, those gone taken out, their reactions as they are now, new way lines
async function applyDelta(fid, d) {
  const f = friend(fid); if (!f || !Array.isArray(d.messages)) return;
  const L = S.live;
  if (Number.isFinite(d.now)) { S.skew = d.now - Date.now(); L.after.set(fid, d.now); }
  const list = [...(S.msgs.get(fid) || [])], at = new Map(list.map((m, i) => [m.id, i]));
  const gone = new Set(Array.isArray(d.gone) ? d.gone.filter((x) => typeof x === "string") : []);
  for (const r of d.reacts || []) await decrypt(fid, r, "react");
  for (const m of d.messages) {
    if (vanished(m)) { gone.add(m.id); S.plain.delete(m.id); S.pctx.delete(m.id); continue; }
    await decrypt(fid, m);
    if (m.note && m.via) await openNote(m.id, m.via, S.me.id, m.note);
    if (m.stopover && m.mine) await openNote(m.id, S.me.id, m.finalTo, m.mine);
    if (at.has(m.id)) list[at.get(m.id)] = m; else list.push(m);
    // (a message from them: their dots go at once)
    if (m.from === fid && L.typingIn.has(fid) && !m.flying) { L.typingIn.delete(fid); L.tsig = typingSig(); }
  }
  for (const id of gone) { S.plain.delete(id); S.pctx.delete(id); }
  S.msgs.set(fid, list.filter((m) => !gone.has(m.id)).sort((a, b) => a.sentAt - b.sentAt));
  const ids = new Set(d.messages.map((m) => m.id));
  S.reacts.set(fid, [...(S.reacts.get(fid) || []).filter((r) => !ids.has(r.msg) && !gone.has(r.msg)), ...(Array.isArray(d.reacts) ? d.reacts : [])]);
  // a line collapsed into a later one (a change undone within 10 minutes) replaces it
  const nl = (Array.isArray(d.lines) ? d.lines : []).filter((x) => x && typeof x.by === "string" && Number.isFinite(x.at));
  if (nl.length) {
    let have = S.lines.get(fid) || [];
    for (const x of nl) have = have.filter((y) => !(y.by === x.by && (y.at === x.at || (y.at < x.at && x.at - y.at < 600e3))));
    S.lines.set(fid, [...have, ...nl].sort((a, b) => a.at - b.at));
  }
  if (d.turn) S.turns.set(fid, { ...d.turn, at: d.now || 0 });
  if (d.way === "instant" || d.way === "pigeon") f.way = d.way;
  if (d.theirWay === "instant" || d.theirWay === "pigeon") f.theirWay = d.theirWay;
  S.chatChanged = true;
  // read, as a whole chat is: only one on screen
  const msgs = S.msgs.get(fid), unread = (m) => m.from === fid && !m.stopover && !m.flying && !m.lost && !m.readAt;
  if (!S.locked && S.view === "chat" && S.chat === fid && document.visibilityState === "visible" && msgs.some(unread)) {
    api("read", { method: "POST", body: { with: fid } }).catch(() => {});
    for (const m of msgs) if (m.from === fid && !m.flying && !m.lost) m.readAt = m.readAt || now();
    f.unread = 0;
  }
  fetchMedia(fid);
}
async function cacheLoad() {
  const lease = privacyLease();
  let c = null; const me = S.me;                   // (who's signed in, from the session: a bad copy mustn't change it)
  try { c = await idb.get("cache:" + S.me.id); } catch (_) {}
  if (!privacyLive(lease) || !c || c.v !== CACHE_V || !c.sync) return false;
  try {
    S.chatRaw = new Map(Array.isArray(c.chats) ? c.chats : []);
    if (c.skies) S.skies = c.skies;
    S.raw = c.sync;
    await applySync(c.sync);
  }
  catch (e) {
    // a saved copy this version can't read: start from the server instead of not at all
    if (!privacyLive(lease)) return false;
    console.warn("cache could not be restored"); S.me = me; idb.del("cache:" + me.id);
    Object.assign(S, { raw: null, friends: [], groups: [], incoming: [], outgoing: [], blocked: [], passkeys: [], birds: [], hall: [], chatRaw: new Map(), msgs: new Map() });
    return false;
  }
  if (!privacyLive(lease)) return false;
  S.fromCache = true;
  return true;
}
/* ---------- drafts: what you'd started writing, kept on this phone ----------
   Each chat's draft, and what's in the box of the one that's open, sealed with your own key (as the keys you've trusted
   are: never kept as words), so they outlast an update putting itself in, or iOS closing the app while it's away.
   Deleted on sign out (not when a sign-in is ended from elsewhere: forget). */
let draftsTimer = 0;
const draftsSoon = () => { clearTimeout(draftsTimer); draftsTimer = setTimeout(draftsSave, 800); };
function draftChanged(id, text) {
  const change = { text: text.trim() ? text : "" };
  if (change.text) S.drafts.set(id, change.text); else S.drafts.delete(id);
  S.draftChanges.set(id, change);
  draftsSoon();
}
async function openDrafts(lease, ct) {
  if (ct === undefined || !privacyLive(lease)) return [];
  const pair = await pairFor(lease.pub);
  if (!privacyLive(lease)) return [];
  return draftEntries(await E2E.open(pair, { type: "draft", id: "drafts", from: lease.id, to: lease.id }, ct));
}
async function draftsSave() {
  clearTimeout(draftsTimer);
  if (!S.me || !S.priv || !S.myPub || !S.draftChanges.size) return;
  const lease = privacyLease(), me = lease.id, key = "drafts:" + me;
  const live = () => privacyLive(lease);
  const meta = { type: "draft", id: "drafts", from: me, to: me };
  try {
    await mergeDrafts(key, S.draftChanges, {
      live, read: () => idb.get(key), open: (ct) => openDrafts(lease, ct),
      seal: async (d) => E2E.seal(await pairFor(lease.pub), meta, { d }),
      compare: (before, after) => idb.run("readwrite", (s) => swapDraftEnvelope(s, key, before, after, live)),
    });
  } catch (_) {}
}
async function draftsLoad() {
  const lease = privacyLease();
  if (!privacyLive(lease)) return;
  try {
    const values = await openDrafts(lease, await idb.get("drafts:" + lease.id));
    if (!privacyLive(lease)) return;
    for (const [id, v] of values) if (v.trim() && !S.draftChanges.has(id) && !S.drafts.has(id)) S.drafts.set(id, v);
  } catch (_) {}                                   // (one this key can't open: as if there were none)
}
let onceOpen = null;
let openedFor = null;
function opened() {
  if (S.me && openedFor !== S.me.id) {
    openedFor = S.me.id;
    try { const v = JSON.parse(localStorage.getItem(OPENED_KEY) || "null"); if (v?.uid === S.me.id) for (const id of v.ids || []) S.viewedOnce.add(id); } catch (_) {}
  }
  return S.viewedOnce;
}
const openedOnce = (id) => opened().has(id);
async function loadPhoto(fid, m, p) {
  S.photos.set(m.id, "");                         // loading
  let got = false;
  try {
    const r = await api((group(fid) ? "group-photo/" : "photo/") + m.id, { raw: true }), bytes = await r.arrayBuffer();
    got = true;
    const plain = p.v ? await E2E.openPhoto(m.id, p.v, bytes, "voice") : await E2E.openPhoto(m.id, p.p, bytes);
    S.photos.set(m.id, URL.createObjectURL(new Blob([plain], { type: p.p?.f ? "application/octet-stream" : p.v ? voiceMime(p.v.m) : p.p.m === "image/gif" ? "image/gif" : "image/jpeg" }))); bornAt.set(S.photos.get(m.id), Date.now());
    trimPhotos(fid);
  } catch (e) {
    S.photos.delete(m.id);
    // gone, or it can't be opened on this phone: don't fetch it again every time (no signal, the server busy, or a
    // download cut off or too slow: it will be, next time the chat is looked at: fetchMedia)
    if (got || !passing(e)) S.photoGone.add(m.id);
  }
  if (S.view === "chat" && S.chat === fid) render();
}
async function downloadAttachment(id){const lease=privacyLease(),chat=S.chat,m=(S.msgs.get(chat)||[]).find(v=>v.id===id),p=S.plain.get(id),live=()=>privacyLive(lease)&&S.view==='chat'&&S.chat===chat&&!S.locked;if(!live()||!m||!p?.p?.f||m.photo!==1||m.recalled||m.flying&&m.from!==lease.id)return;try{const r=await api((group(chat)?'group-photo/':'photo/')+encodeURIComponent(id),{raw:true}),bytes=await r.arrayBuffer();if(!live())return;const plain=await E2E.openPhoto(id,p.p,bytes);if(!live())return;const name=String(p.p.f.n||'Attachment').replace(/[\/\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'_').slice(0,180),url=URL.createObjectURL(new Blob([plain],{type:'application/octet-stream'})),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(_){if(live())toast('The attachment could not be downloaded. Try again.')}}
// the photos, GIFs and voice pigeons a chat should have and doesn't yet (none on its way, none gone): fetched
function fetchMedia(fid) {
  const g = group(fid);
  for (const m of S.msgs.get(fid) || []) {
    const p = S.plain.get(m.id), theirs = g ? m.from !== S.me.id : m.to === S.me.id;
    if (m.photo === 1 && (p?.p || p?.v) && !p.p?.f && !onceP(p) && !S.photos.has(m.id) && !S.photoGone.has(m.id) && !(theirs && (m.flying || m.lost))) loadPhoto(fid, m, p);
  }
}
/* ---------- swiping between the tabs ----------
   Drag Messages, Friends or Account sideways and the next tab comes in beside
   it under your finger, the tab bar's highlight sliding along, from anywhere
   on the screen. Anything that scrolls sideways (the In the air strip, once
   it has more cards than fit) scrolls instead. */
// A swipe between tabs that never finished (the touch was taken away mid-way: a
// screenshot, the app going to the background, a second finger) mustn't leave
// the next tab's preview, or the screen part-way across, behind.
let swipeLive = false;
function clearSwipes() {
  const left = document.querySelectorAll("main.tabpeek");
  if (swipeLive || !left.length) return;                 // (only ever a tab swipe's leftovers: a back swipe in a chat is left alone)
  left.forEach((p) => p.remove());
  root()?.classList.remove("swiping"); $(".tabs", $tabbar)?.classList.remove("paging");
  if ($view?.style.transform && !$view.classList.contains("nav-push") && !$view.classList.contains("nav-pop")) { $view.style.transition = "none"; $view.style.transform = ""; void $view.offsetWidth; $view.style.transition = ""; }
}
let swipeReset = () => {};
const swipeGone = () => { if (!swipeLive) return; swipeLive = false; swipeReset(); clearSwipes(); };
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") swipeGone(); });
// a new touch anywhere while one is still "swiping" means that one was taken away
document.addEventListener("touchstart", (e) => { if (swipeLive && e.touches.length === 1) swipeGone(); }, { capture: true, passive: true });
function tabSwipe() {
  if (HUB) return;                // (at the hub, the tabs are the hub's own pages: no swiping between Chat's)
  const r = root(), v = $view; let st = null;
  swipeReset = () => { st = null; };
  const tabs = () => $(".tabs", $tabbar);
  const sideways = (el) => { for (let n = el; n && n !== v; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return true; return false; };
  const place = (s) => {
    const side = s.dx < 0 ? 1 : s.dx > 0 ? -1 : 0, j = s.i + side, has = !!side && j >= 0 && j < s.ids.length;
    if (side !== s.side) { s.peek?.remove(); s.peek = has ? tabPeek(s.ids[j], side) : null; s.side = side; }
    const x = s.peek ? s.dx : s.dx * 0.25;                       // no tab that way: just a little give
    v.style.transform = `translateX(${x}px)`;
    if (s.peek) s.peek.style.transform = `translateX(${side * s.w + x}px)`;
    tabs()?.style.setProperty("--tab", String(Math.max(0, Math.min(s.ids.length - 1, s.i - x / s.w))));
  };
  v.addEventListener("touchstart", (e) => {
    st = null;
    const ids = TABS.map(([id]) => id), i = ids.indexOf(S.view), t = e.target;
    if (i < 0 || e.touches.length !== 1 || S.sheet || S.locked || $pop.firstElementChild || v.style.transform || zoomed()) return;
    if (t.closest?.("input:focus, textarea, select, .rail") || sideways(t)) return;   // (a search box you aren't typing in swipes too; the cards in the air never do, even when they all fit)
    const p = e.touches[0];
    st = { ids, i, x: p.clientX, y: p.clientY, lx: p.clientX, ly: p.clientY, lt: performance.now(), vx: 0, vy: 0, dx: 0, w: r.clientWidth, dir: null, side: 0, peek: null };
  }, { passive: true });
  v.addEventListener("touchmove", (e) => {
    if (!st) return;
    if (holding() && !st.dir) { st = null; return; }               // a hold opened a menu: this touch is spent
    const p = e.touches[0], dx = p.clientX - st.x, dy = p.clientY - st.y;
    if (!st.dir) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) <= Math.abs(dy)) { st = null; return; }    // up and down: it scrolls
      st.dir = "x"; swipeLive = true; r.classList.add("swiping"); v.style.transition = "none"; tabs()?.classList.add("paging");
    }
    e.preventDefault(); speed(st, p.clientX, p.clientY);
    st.dx = dx; place(st);
  }, { passive: false });
  const end = (cancel) => {
    if (!st) return; const s = st; st = null;
    if (!s.dir) return;
    const side = s.side, j = s.i + side;
    const commit = !cancel && !!s.peek && (Math.abs(s.dx) > s.w * 0.35 || (Math.abs(s.vx) > 0.35 && Math.sign(s.vx) === Math.sign(s.dx) && Math.abs(s.dx) > 20));
    const t = tabs();
    if (t) {                                                       // the highlight glides the rest of the way, its tab lighting up now
      t.classList.remove("paging"); t.style.setProperty("--tab", String(commit ? j : s.i));
      if (commit) { t.dataset.tab = String(j); t.querySelectorAll(".tab").forEach((b) => b.setAttribute("aria-current", String(b.dataset.id === s.ids[j]))); }
    }
    settle([[v, commit ? `translateX(${-side * 100}%)` : "translateX(0)"], [s.peek, commit ? "translateX(0)" : `translateX(${side * 100}%)`]], null, commit ? 280 : 220, () => {
      if (commit) { S.navQuiet = true; go(s.ids[j]); }           // the tab drawn for real, just where its preview was
      v.style.transition = "none"; v.style.transform = "";
      s.peek?.remove(); r.classList.remove("swiping"); swipeLive = false;     // (still "live" while it glides home, so nothing tidies it early)
      void v.offsetWidth; v.style.transition = "";
    });
  };
  v.addEventListener("touchend", () => end(false)); v.addEventListener("touchcancel", () => end(true));
}
/* ---------- hold a chat (or a message) for its menu ----------
   Hold a chat in Messages (or right-click it): the row sinks a little, then
   lifts above the blurred screen with a menu of what you'd do to it without
   opening it. Hold a message in a chat: its menu, as a tap gives (as on
   iPhone). The touch that opened the menu isn't also a tap, swipe or pull. */
let heldAt = 0;
const holding = () => Date.now() - heldAt < 30e3 && heldAt > 0;
function holdRows() {
  const v = $view; let sink = 0, timer = 0, row = null, x = 0, y = 0;
  const cancel = () => { clearTimeout(sink); clearTimeout(timer); row?.classList.remove("pressing"); row = null; };
  v.addEventListener("touchstart", (e) => {
    cancel(); heldAt = 0;
    const r = e.target.closest?.(".mlist .mrow, .msgs .b[data-act]"), msg = !!r?.classList.contains("b");
    if (!r || e.touches.length !== 1 || S.view !== (msg ? "chat" : "messages") || S.sheet || $pop.firstElementChild) return;
    if (msg && e.target.closest("button, a, audio, input") !== null && e.target.closest("button") !== r) return;    // a play button or link in it has its own
    row = r; x = e.touches[0].clientX; y = e.touches[0].clientY;
    sink = setTimeout(() => row?.classList.add("pressing"), 140);
    timer = setTimeout(() => { const r2 = row; cancel(); heldAt = Date.now(); if (msg) { haptic("tick"); r2.click(); } else rowMenu(r2); }, msg ? 420 : 480);
  }, { passive: true });
  v.addEventListener("touchmove", (e) => {
    if (holding()) { if (e.cancelable) e.preventDefault(); return; }   // the list stays put under the menu
    if (row && Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 8) cancel();
  }, { passive: false });
  v.addEventListener("touchend", (e) => { if (holding() && e.cancelable) e.preventDefault(); cancel(); }, { passive: false });   // (no tap after a hold)
  v.addEventListener("touchcancel", cancel);
  // a right-click, or the menu key on a chat that has focus
  v.addEventListener("contextmenu", (e) => {
    const r = e.target.closest?.(".mlist .mrow, .msgs .b[data-act]"); if (!r) return;
    e.preventDefault();
    if (!$(".menu-pop:not(.closing)", $pop)) { if (r.classList.contains("b")) r.click(); else rowMenu(r); }
  });
}
function rowMenu(r) {
  const id = r.dataset.id, g = group(id), f = g ? null : friend(id);
  if (!g && !f) return;
  haptic("tick");
  openMenu(r, [
    (g || f).unread ? { label: "Mark as Read", icon: I.check, act: "rowread", id } : null,
    g ? { label: g.muted ? "Unmute" : "Mute", icon: I.bell, act: "rowmute", id } : null,
    g ? { label: "Group Info", icon: I.info, act: "groupinfo", id } : { label: "Info", icon: I.info, act: "friendinfo", id },
    g ? { label: "Leave Group", icon: I.minusp, act: "groupleaveask", id, destructive: true } : { label: "Remove Friend", icon: I.minusp, act: "unfriendask", id, destructive: true },
  ].filter(Boolean));
  // the chat itself, lifted clear of the blur (tap it to open the chat)
  const box = root().getBoundingClientRect(), a = r.getBoundingClientRect(), c = r.cloneNode(true);
  c.classList.remove("pressing"); c.classList.add("lifted");
  c.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  c.style.top = `${a.top - box.top}px`; c.style.left = `${a.left - box.left}px`; c.style.width = `${a.width}px`; c.style.height = `${a.height}px`;
  $(".menu-scrim", $pop)?.classList.add("blur");
  $pop.insertBefore(c, $(".menu-pop", $pop));
}
// The tab beside this one, drawn as it will be (a lifeless copy) to slide in with the swipe.
function tabPeek(id, side) {
  const p = document.createElement("main");
  p.className = `view tabs-pad tabpeek${id === "messages" ? " plain" : ""}`; p.setAttribute("aria-hidden", "true"); p.inert = true;
  p.innerHTML = id === "friends" ? vFriends() : id === "account" ? vAccount() : vMessages();
  const slot = $(".airslot", p);
  if (slot) {
    if (airEl?.classList.contains("has")) { const a = airEl.cloneNode(true); a.querySelectorAll(".enter").forEach((c) => c.classList.remove("enter")); slot.replaceWith(a); }
    else slot.remove();
  }
  p.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  p.querySelectorAll("[data-eta]").forEach((e) => { e.textContent = fmtDur(+e.dataset.eta - now()); });
  for (const [list, q] of [["m", S.q], ["f", S.fq]]) {
    const term = q.trim().toLowerCase();
    if (term) p.querySelectorAll(`[data-list="${list}"] [data-find]`).forEach((row) => { row.hidden = !row.dataset.find.includes(term); });
  }
  p.style.top = `${$view.offsetTop}px`; p.style.height = `${$view.offsetHeight}px`; p.style.transform = `translateX(${side * 100}%)`;
  $view.after(p);
  setProgress(p);
  return p;
}
function pullToRefresh() {
  const v = $view, ind = $(".ptr", root()), bird = $(".ptrb", ind);
  let y0 = null, x0 = 0, down = false, pull = 0, ready = false, busy = false;
  const can = () => (S.view === "messages" || S.view === "friends") && !S.sheet && !busy && !zoomed();
  const show = (px, anim) => {
    for (const el of [v, ind]) { el.classList.toggle("ptr-anim", !!anim); el.style.transition = anim ? "" : "none"; }
    v.style.transform = px ? `translateY(${px}px)` : "";
    ind.style.transform = `translateY(${px / 2 - 19}px)`;                 // in the middle of the gap that opens
    ind.style.opacity = String(Math.min(1, px / 40));
    bird.style.setProperty("--w", String(0.35 + 0.65 * Math.min(1, px / PTR_AT)));
    bird.style.setProperty("--r", `${Math.min(1, px / PTR_AT) * -14}deg`);
  };
  v.addEventListener("touchstart", (e) => { y0 = e.touches.length === 1 && v.scrollTop <= 0 && can() ? e.touches[0].clientY : null; x0 = e.touches[0]?.clientX || 0; down = false; pull = 0; ready = false; }, { passive: true });
  v.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    if (holding() && !pull) { y0 = null; return; }
    const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (!down) {                                          // sideways is a swipe to the next tab, not a pull
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) >= Math.abs(dy)) { y0 = null; return; }
      down = true;
    }
    if (dy <= 0 || v.scrollTop > 0) { if (pull) { pull = 0; show(0); } return; }
    e.preventDefault();                                   // ours, not the page's own bounce
    pull = Math.min(130, dy * 0.5);
    if (!ready && pull >= PTR_AT) { ready = true; ind.classList.add("ready"); haptic("tick"); }
    else if (ready && pull < PTR_AT) { ready = false; ind.classList.remove("ready"); }
    show(pull);
  }, { passive: false });
  const end = async () => {
    if (y0 == null) return; y0 = null;
    ind.classList.remove("ready");
    if (pull < PTR_AT) { show(0, true); return; }
    busy = true; ind.classList.add("busy"); show(PTR_AT - 6, true);
    try { await Promise.all([sync(), new Promise((r) => setTimeout(r, 700))]); } catch (_) {}
    ind.classList.remove("busy"); busy = false; show(0, true);
  };
  v.addEventListener("touchend", end); v.addEventListener("touchcancel", end);
}
function edgeBack() {
  const r = root(); let st = null;
  const backBtn = () => (S.sheet || $pop.firstElementChild || S.locked || onceOpen ? null : $(".nb-left .nbtn.back", $view));
  const moving = () => [$view, $compose.hidden ? null : $compose];
  const place = (s2, dx) => {
    const p = Math.min(1, dx / s2.w);
    for (const el of moving()) if (el) el.style.transform = `translateX(${dx}px)`;
    // (the screen behind 28% aside and coming back, its box's edge at your finger)
    s2.box.style.transform = `translateX(${dx - s2.w}px)`; s2.box.firstChild.style.transform = `translateX(${0.72 * (s2.w - dx)}px)`;
    s2.box.lastChild.style.opacity = String(0.14 * (1 - p));
    const past = dx > s2.w * 0.35; if (past !== s2.past) { s2.past = past; if (past) haptic("tick"); }
  };
  r.addEventListener("touchstart", (e) => {
    st = null;
    const t = e.touches[0]; if (e.touches.length !== 1 || t.clientX - r.getBoundingClientRect().left > EDGE || zoomed()) return;
    const b = backBtn(); if (b) st = { b, x: t.clientX, y: t.clientY, lx: t.clientX, ly: t.clientY, lt: performance.now(), vx: 0, dx: 0, w: r.clientWidth, dir: null };
  }, { passive: true });
  r.addEventListener("touchmove", (e) => {
    if (!st) return;
    const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.dir) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (dx <= 0 || Math.abs(dy) > dx) { st = null; return; }
      st.dir = "x"; st.box = underlay(); r.classList.add("swiping");
      for (const el of moving()) if (el) { el.style.transition = "none"; el.classList.add("swiped"); }
    }
    e.preventDefault(); speed(st, t.clientX, t.clientY);
    st.dx = Math.max(0, dx); place(st, st.dx);
  }, { passive: false });
  const end = (cancel) => {
    if (!st) return; const s2 = st; st = null;
    if (!s2.dir) return;
    const vx = leftSpeed(s2, s2.vx), go = !cancel && (s2.dx > s2.w * 0.35 || (vx > 0.45 && s2.dx > 24));
    const els = moving(), f = go ? flick(s2.w - s2.dx, vx, 180, 360) : flick(s2.dx, -vx, 160, 300);
    const done = () => {
      if (go) { S.navQuiet = true; s2.b.click(); }
      // back in place in one step: the screen's own transition mustn't replay the slide
      for (const el of els) if (el) { el.style.transition = "none"; el.style.transform = el.style.opacity = ""; el.classList.remove("swiped"); }
      s2.box.remove(); r.classList.remove("swiping");
      void $view.offsetWidth;
      for (const el of els) if (el) el.style.transition = "";
    };
    settle([...els.map((el) => [el, go ? "translateX(100%)" : "translateX(0)"]), [s2.box, go ? "translateX(0)" : "translateX(-100%)"],
      [s2.box.firstChild, go ? "translateX(0)" : "translateX(72%)"], [s2.box.lastChild, null, go ? "0" : "0.14"]], f.ease, f.ms, done);
  };
  r.addEventListener("touchend", () => end(false)); r.addEventListener("touchcancel", () => end(true));
}
// the photo: swipe it away, up or down (not while it's enlarged, nor once a second finger comes: that's pinchZoom's)
function viewerDrag() {
  let st = null;
  $layer.addEventListener("touchstart", (e) => {
    const v = e.target.closest?.(".viewer"); st = null;
    if (v && e.touches.length === 1 && !zoomed() && !v.classList.contains("zoomed")) st = { v, img: $("img", v), y: e.touches[0].clientY, x: e.touches[0].clientX, ly: e.touches[0].clientY, lx: e.touches[0].clientX, lt: performance.now(), vy: 0, dy: 0, dir: null };
  }, { passive: true });
  $layer.addEventListener("touchmove", (e) => {
    if (!st) return;
    if (e.touches.length > 1) { if (st.dir) unstyle(st.img, st.v); st.v.style.backgroundColor = ""; st = null; return; }
    const t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
    if (!st.dir) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; if (Math.abs(dx) > Math.abs(dy)) { st = null; return; } st.dir = "y"; st.img.style.transition = st.v.style.transition = "none"; }
    e.preventDefault(); speed(st, t.clientX, t.clientY); st.dy = dy;
    st.img.style.transform = `translateY(${dy}px) scale(${1 - Math.min(0.2, Math.abs(dy) / 1500)})`;
    st.v.style.backgroundColor = `rgba(0,0,0,${Math.max(0.35, 1 - Math.abs(dy) / 500)})`;
  }, { passive: false });
  $layer.addEventListener("touchend", () => {
    if (!st) return; const s2 = st; st = null;
    if (!s2.dir) return;
    const vy = leftSpeed(s2, s2.vy), down = s2.dy > 0;
    if (Math.abs(s2.dy) > 90 || Math.abs(vy) > 0.7) {
      // away the way it was flicked, the black fading with it (Reduce Motion: it all fades where it is)
      if (STILL.matches) { S.sheet = null; return renderSheet(); }
      const f = flick(s2.v.clientHeight * 1.1 - Math.abs(s2.dy), down ? vy : -vy, 160, 320);
      settle([[s2.img, `translateY(${down ? "" : "-"}110vh)`], [s2.v, "", "0"]], f.ease, f.ms, () => { s2.v.style.animation = "none"; s2.v.style.opacity = "0"; S.sheet = null; renderSheet(); });
    } else {
      const f = flick(Math.abs(s2.dy), down ? -vy : vy, 160, 300);
      s2.v.style.setProperty("transition", `background-color ${STILL.matches ? 150 : f.ms}ms ease`, STILL.matches ? "important" : ""); s2.v.style.backgroundColor = "";
      settle([[s2.img, "translateY(0)"]], f.ease, f.ms, () => { unstyle(s2.img, s2.v); });
    }
  });
}
function navGestures() {
  edgeBack(); sheetDrag(); viewerDrag(); toastSwipe();
  // tapping somewhere empty puts the keyboard away
  document.addEventListener("click", (e) => {
    const a = document.activeElement;
    if (a === $ta && performance.now() - focusedAt < 700) return;          // a stray tap as the keyboard arrives isn't "put it away"
    if (!inField(a) || e.target === a || e.target.closest?.("input, textarea, select, button, a, label, [data-act], [contenteditable], .field-wrap, .compose, .fcell, .search")) return;
    a.blur();
  });
  // Escape: the menu or question first, then the sheet, then back
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    stepBack(true);
  });
  // …and Android's Back, the gesture or the button, the same (backStep)
  addEventListener("popstate", () => {
    if (!ANDROID) return;
    if (unwinding) { unwinding = false; return backStep(); }
    // (Back lands where the step was kept from; a link opened in place, #open=… say, moves history too, and isn't Back:
    // what it opens is its own to say, hashchange)
    if (location.href !== backFrom) return;
    stepBack(false); backStep();
  });
}
function stepBack(key) {
  if (!key && IFL.isOpen()) { IFL.close(); return; }     // (InFlite's menu answers Escape itself)
  if (onceOpen) { onceOpen.el.click(); return; }   // a view-once photo closes first
  if ($pop.firstElementChild) { closePop(); return; }
  if (S.sheet) { closeTop(); return; }
  if (key && inField(document.activeElement)) { document.activeElement.blur(); return; }     // (Android's Back puts the keyboard away itself)
  $(".nb-left .nbtn.back", $view)?.click();
}
let unwinding = false, backFrom = null;
function backStep() {
  if (!ANDROID || unwinding || !$view) return;
  const ours = history.state?.chatBack === BACK_STEP;
  const want = !S.locked && !!(IFL.isOpen() || onceOpen || $pop.querySelector(".menu-pop:not(.closing), .asheet:not(.closing)") || S.sheet || $(".nb-left .nbtn.back", $view));
  try {
    if (want && !ours) { backFrom = location.href; history.pushState({ chatBack: BACK_STEP }, ""); }
    else if (!want && ours) { unwinding = true; history.back(); }
  } catch (_) { unwinding = false; }
}
// The message box, to the touch: a tap anywhere on it (or just above it) puts
// you in it, even if the finger drifts a little, and a finger that drifts on
// it never drags the screen along. Only a long message scrolls, inside its box.
let focusedAt = 0;
function composeTouch() {
  const TAP = 30;
  let t0 = null;
  $compose.addEventListener("touchstart", (e) => {
    const p = e.touches[0];
    t0 = e.touches.length === 1 ? { x: p.clientX, y: p.clientY, at: performance.now(), scrolls: e.target === $ta && $ta.scrollHeight > $ta.clientHeight + 1, far: false, moved: false, select: false } : null;
  }, { passive: true });
  $compose.addEventListener("touchmove", (e) => {
    if (!t0) return;
    const p = e.touches[0], d = Math.hypot(p.clientX - t0.x, p.clientY - t0.y);
    // held still first, then moved in the words: that's choosing text or the caret, leave it be
    if (!t0.moved && d > 8) { t0.moved = true; t0.select = e.target === $ta && document.activeElement === $ta && performance.now() - t0.at > 350; }
    if (d > TAP) t0.far = true;
    if (!t0.scrolls && !t0.select && e.cancelable && !zoomed()) e.preventDefault();      // the screen stays where it is (pinched in, it moves: lockPage)
  }, { passive: false });
  $compose.addEventListener("touchend", (e) => {
    const s = t0; t0 = null;
    if (!s || s.far || $ta.disabled || $compose.hidden || !$(".crow", $compose)?.offsetParent) return;
    if (e.target.closest("button, a, input, select, label, .recbar")) return;
    if (e.target === $ta && document.activeElement === $ta) return;        // already typing: the caret goes where you tapped
    // Not yet typing: focus it here, inside the touch (iOS only shows the keyboard for that), and cancel the
    // phone's own tap that would follow. That late tap is hit-tested after the screen has shifted for the
    // keyboard, so it can land on the messages above and put the keyboard straight away again.
    e.preventDefault();
    focusedAt = performance.now();
    $ta.focus(); const n = $ta.value.length; $ta.setSelectionRange(n, n);
  }, { passive: false });
  $compose.addEventListener("touchcancel", () => { t0 = null; }, { passive: true });
  // the press that follows a tap (or a click) around the words never takes the focus out of them
  $compose.addEventListener("mousedown", (e) => {
    if (e.target === $ta || e.target.closest("button, a, input, select, label, .recbar")) return;
    e.preventDefault();
    if (document.activeElement !== $ta && !$ta.disabled && $(".crow", $compose)?.offsetParent) { $ta.focus(); const n = $ta.value.length; $ta.setSelectionRange(n, n); }
  });
  // iOS can leave the page nudged up once the keyboard has gone: put it back
  $ta.addEventListener("blur", () => setTimeout(() => { if (window.scrollY && document.activeElement !== $ta && !zoomed()) window.scrollTo(0, 0); }, 80));
}
function mount() {
  lockPage();
  setTimeout(() => { pullToRefresh(); tabSwipe(); holdRows(); navGestures(); });
  root().innerHTML = `
    <div class="offline" role="status" aria-hidden="true">You’re offline. Pigeons will wait.</div>
    <div class="ptr" aria-hidden="true"><span class="ptrb">${I.bird}</span></div>
    <main class="view"></main>
    <form class="compose" hidden data-form="compose">
      <div class="note" hidden></div>
      <div class="wxplan" hidden></div>
      <div class="attach" hidden></div>
      <div class="replybar" hidden></div>
      <div class="crow">
        <button type="button" class="plus" data-act="attachmenu" aria-label="${HUB ? "Add to Your Message" : "Add a photo"}">${I.plus}</button>
        <div class="field-wrap">
          <button type="button" class="mode" data-act="nextmode" data-next="now" hidden></button>
          <button type="button" class="kind" data-act="flysheet" aria-haspopup="dialog" hidden></button>
          <textarea rows="1" placeholder="Message" aria-label="Message" id="msg" maxlength="2000" enterkeyhint="enter"></textarea>
          <button type="button" class="mic" data-act="recstart" aria-label="Record a voice pigeon" hidden>${I.mic}</button>
        </div>
        <button type="submit" class="send" aria-label="Release the pigeon">${I.up}</button>
      </div>
      <div class="recbar" hidden role="group" aria-label="Recording a voice pigeon">
        <button type="button" class="reccancel" data-act="reccancel" aria-label="Cancel recording">${I.trash}</button>
        <span class="recdot" aria-hidden="true"></span><span class="rectime" aria-live="off">0:00</span>
        <span class="recwave" aria-hidden="true"></span>
        <button type="button" class="send recsend" data-act="recsend" aria-label="Send voice pigeon">${I.up}</button>
      </div>
    </form>
    <nav class="tabbar" aria-label="Sections"></nav>
    <input type="file" accept="image/*" id="file-lib" hidden>

    <div class="layer"></div>
    <div class="poplayer"></div>
    <div class="toasts" role="status" aria-live="polite"></div>
    <div class="sr said" role="status"></div>`;
  domRefs();
  pressFeedback($compose); composeTouch();
  // (once played, a badge's bounce and the highlight's squish are done: the bar coming back doesn't replay them)
  $tabbar.addEventListener("animationend", (e) => { if (e.target.classList.contains("badge")) e.target.classList.remove("new"); if (e.animationName === "squish") e.target.classList.remove("moving"); });
  $view.addEventListener("scroll", () => {
    const y = $view.scrollTop;
    const root = !!$view.querySelector(".navbar.root");      // its title shares the bar's row
    $view.classList.toggle("scrolled", y > (root ? 20 : 4));
    $view.classList.toggle("titled", y > (root ? 34 : 38));
    S.stick = $view.scrollHeight - y - $view.clientHeight < 40;
    if (S.stick) newPill(false);
  }, { passive: true });
  root().addEventListener("click", onClick);
  root().addEventListener("change", onChange);
  root().addEventListener("submit", onSubmit);
  root().addEventListener("input", onInput);
  $ta.addEventListener("input", () => { fitTa(); renderCompose(); if (S.view === "chat" && S.chat) draftChanged(S.chat, $ta.value); typingKey(); });
  // With the keyboard up the home bar is hidden, so drop its spacing and sit the
  // message box right on the keyboard. Touch screens only: there's no keyboard to clear otherwise.
  const touch = window.matchMedia?.("(pointer: coarse)").matches;
  const typing = (on) => { if (touch) root().classList.toggle("typing", on); };
  $ta.addEventListener("focus", () => { focusedAt = performance.now(); typing(true); });
  $ta.addEventListener("blur", () => typing(false));
  window.visualViewport?.addEventListener?.("resize", () => {          // keyboard closed without leaving the box
    if (window.innerHeight - window.visualViewport.height < 80 && document.activeElement !== $ta) typing(false);
  });
  fitKeyboard();
  fitScreen();
}
function fitTa() {
  if (!$ta.offsetParent) { $ta.style.height = ""; return; }       // hidden (not in a chat): nothing to measure yet
  // empty: one line, however long the hint ("Lands tomorrow 01:15" mustn't make the box two lines tall)
  $ta.style.height = "auto"; $ta.style.height = $ta.value ? Math.min(120, $ta.scrollHeight) + "px" : "";
  composeGlide();
}
// The composer grows or shrinks (a new line, a reply bar, a photo's card, the recording bar): it, and the chat above it
// when you're at the newest message, slide to their new places instead of jumping (and from where they are, if they
// were sliding already). In a redraw the chat's own glide covers its part (playKeyed), so only the composer moves then.
let composeH = 0, inRender = false;
function composeGlide() {
  if (!$compose) return;
  const h = $compose.hidden ? 0 : $compose.offsetHeight, was = composeH; composeH = h;
  if (!h || !was || h === was || Math.abs(h - was) > 240 || STILL.matches || $compose.classList.contains("nav-push")) return;
  const f = [{ transform: `translateY(${h - was}px)` }, { transform: "none" }], o = { duration: 280, easing: kEases().move };
  kPlay($compose, f, o);
  const m = !inRender && S.view === "chat" && S.stick && $(".msgs", $view); if (m) kPlay(m, f, o);
}

function go(view, chat) {
  const same = view === S.view && chat === S.chat, kind = !same && $view ? navKind(S.view, view) : null;
  if (!same && $view) S.nav = S.navQuiet ? null : kind;
  S.noRise = S.navQuiet; S.navQuiet = false;
  if (!S.locked) ghostView();   // copy the old screen now, before anything about it changes
  // going in: keep a still of this screen, to show under a swipe back, and remember where back goes
  if (kind === "push" && S.view !== "chat") {
    S.under = { from: S.view, node: $view.cloneNode(true), top: $view.scrollTop, plain: root().classList.contains("plain"), tabs: $tabbar.hidden ? null : $tabbar.cloneNode(true) };
    if (view === "chat") S.backTo = ["messages", "friends", "account"].includes(S.view) ? S.view : "messages";
  }
  const backTop = !same && S.under && view === S.under.from && S.view !== view ? S.under.top : null;
  if (!same && rec) recStop(false);                // a recording never carries on (or sends) after you leave its chat
  if (!same && S.chat) S.next.delete(S.chat);      // (Now, or by pigeon, chosen for the next message: for this visit only)
  if (!same) newPill(false);
  S.chatWas = S.chat;
  S.view = view; S.chat = chat ?? null; S.sheet = null; S.err = ""; S.stick = true;
  if (!same && TABS.some(([id]) => id === view) && S.token && Date.now() - (S.lastSync || 0) > 2000) setTimeout(sync, 0);   // a tab you switch to is up to date
  if (view !== "chat" || chat !== S.chatWas) clearAttach();      // (a photo you'd picked stays with its chat; one being sent goes on)
  if (!same && $ta) $ta.value = (view === "chat" && chat && S.drafts.get(chat)) || "";
  // (something another app sent here to be shared, as Markets's Send in Chat does: into the first chat you open)
  if (!same && $ta && view === "chat" && chat && S.share) { $ta.value = ($ta.value.trim() ? `${$ta.value.trimEnd()}\n` : "") + S.share; S.share = null; draftChanged(chat, $ta.value); }
  if (!same && view === "chat" && chat && S.cardWait && !S.cardWait.chat) S.cardWait.chat = chat;      // (and a card sent here the same way)
  closePop();
  if (!same && $view) { $view.scrollTop = 0; $view.classList.remove("scrolled", "titled"); }
  render();
  if (!same && $ta) fitTa();                                      // (after render: the composer is showing now)
  backStep();
  if (!same && !S.sheet && !AUTH_VIEWS.has(view)) focusTitle();
  if (!same && (view === "chat" || S.chatWas)) { S.live.force = true; pulseNow(); }    // (the chat on screen, or none: told at once, with typing stopped)
  if (backTop != null) { $view.scrollTop = backTop; S.under = null; }   // back where you were
  if (view === "chat" && chat && !S.msgs.has(chat) && S.chatRaw.has(chat)) applyChat(chat, S.chatRaw.get(chat), false).then(() => { if (S.view === "chat" && S.chat === chat) render(); });
  const shown = view === "chat" && chat && (S.msgs.get(chat) || []).length > 0;
  if (view === "chat" && chat) loadChat(chat).then(() => {
    // from the In the air strip: straight on to the map
    const id = S.mapNext; S.mapNext = null;
    if (id && S.chat === chat && (S.msgs.get(chat) || []).some((x) => x.id === id)) S.sheet = { type: "map", id };
    // (a chat already on screen gets its fresh copy once it has slid in: redrawing it mid-slide made it stutter)
    const wait = shown && !S.sheet ? NAV_MS + 20 - (performance.now() - navAt) : 0;
    if (wait > 0) setTimeout(() => { if (S.view === "chat" && S.chat === chat) render(); }, wait); else render();
  }).catch((e) => { if (!e.offline) toast(esc(e.message)); });    // (offline: the banner says so)
}
// A redraw that news brings (not one you asked for): held while a finger's down or the list is still gliding, so a
// scroll isn't stopped dead and a button isn't swapped out from under a tap; it follows as soon as that's over.
let touching = 0, glidedAt = 0, calmWait = null;
addEventListener("touchstart", () => { touching++; }, { passive: true, capture: true });
addEventListener("touchend", (e) => { touching = e.touches.length; }, { passive: true, capture: true });
addEventListener("touchcancel", (e) => { touching = e.touches.length; }, { passive: true, capture: true });
addEventListener("scroll", () => { glidedAt = performance.now(); }, { passive: true, capture: true });
// (and while words you've sent are rising out of the box: sendingAt)
let sendingAt = -1e9;
function calmRender() {
  if (calmWait) return;
  const busy = () => touching > 0 || performance.now() - glidedAt < 180 || performance.now() - navAt < NAV_MS + 40 || performance.now() - sendingAt < SEND_MS;
  if (!busy()) return render();
  const later = () => { if (busy()) { calmWait = setTimeout(later, 120); return; } calmWait = null; render(); };
  calmWait = setTimeout(later, 120);
}
let drawnView = null;            // (the screen render() last drew: a redraw of that one keeps its focus)
function render() {
  if (!$view) return;
  if (calmWait) { clearTimeout(calmWait); calmWait = null; }
  clearSwipes();
  // the engine: no screen of its own, only its sheet (and its lock, if it's locked), over the page it's in
  if (ENGINE) {
    $view.innerHTML = ""; drawnView = null; $compose.hidden = true; $tabbar.hidden = true;
    if (S.locked) { $layer.innerHTML = ""; syncInert(); drawLock(); return; }
    drawLock(); renderSheet(); return;
  }
  const auth = AUTH_VIEWS.has(S.view) || !S.me;
  const chat = !auth && S.view === "chat";
  root().classList.toggle("plain", chat || (!auth && S.view === "messages"));
  $view.classList.toggle("tabs-pad", !auth && !chat);
  if (auth) {
    const night = NIGHT_VIEWS.has(S.view);
    if (document.documentElement.classList.contains("night") !== night) { document.documentElement.classList.toggle("night", night); applyTheme(); }
    if (night) nightSky(skyCanvas());
    const box = S.view === "welcome" && !S.nav && $(".welcome .wcta", $view);
    if (box) {                                           // already up: just the words change
      // (showing already: the new ones fade in where they are; still to come: they keep the welcome's own timing)
      const a = box.getAnimations()[0], shown = +getComputedStyle(box).opacity > 0.05, left = a && !shown ? Math.max(0, (a.effect.getTiming().delay || 0) - (a.currentTime || 0)) : 0;
      box.outerHTML = welcomeCta();
      const nb = $(".welcome .wcta", $view);
      if (nb && shown) nb.classList.add("swap"); else if (nb && a) nb.style.animationDelay = `${left}ms`;
      return;
    }
    $view.innerHTML = vAuth(); drawnView = null; $compose.hidden = true; $tabbar.hidden = true; if (HUB) hubTabs(S.view === "welcome"); renderSheet(); animateNav();
    if (S.view === "welcome") S.welcomed = true;
    return;
  }
  if (document.documentElement.classList.contains("night")) { document.documentElement.classList.remove("night"); applyTheme(); }
  if (S.locked) { $view.innerHTML = ""; drawnView = null; $compose.hidden = true; $tabbar.hidden = true; if (HUB) hubTabs(false); $layer.innerHTML = ""; syncInert(); drawLock(); return; }
  drawLock();
  // (at the hub: the hub's tab bar for Chat's own, as on every page of it; none in a chat, nor on Chat's settings, which
  // open from You and go back to it)
  if (HUB) hubTabs(!chat && S.view !== "account");
  const tabsBack = !HUB && $tabbar.hidden && !chat;
  $tabbar.hidden = HUB || chat;
  // the tab bar rises back in, unless a swipe has already shown it there (a class left
  // on from last time would replay the rise as the bar unhides, so it always comes off)
  if (tabsBack) { $tabbar.classList.remove("rise", "back"); if (!S.noRise) { void $tabbar.offsetWidth; $tabbar.classList.add(S.nav === "pop" ? "back" : "rise"); } }
  S.noRise = false;
  // the same screen drawn again: what you'd reached by keyboard or VoiceOver (a switch you've just flipped, the search
  // box) keeps its focus, and a field its caret, as in a sheet (renderSheet)
  const fa = $view.contains(document.activeElement) ? document.activeElement : null, fAt = drawnView;
  const fid = fa?.id || "", fk = !fid && fa?.dataset?.act ? switchKey(fa) : null;
  const caret = fid && typeof fa.selectionStart === "number" ? [fa.selectionStart, fa.selectionEnd] : null;
  const keepTop = $view.scrollTop, switches = S.nav ? null : switchStates($view), was = snapKeyed();
  const recalledOpen = new Set([...$view.querySelectorAll("details.recall-run[open]")].map((el) => el.dataset.key));
  $view.innerHTML = chat ? vChat() : S.view === "friends" ? vFriends() : S.view === "account" ? vAccount() : vMessages();
  drawnView = kView();
  if (chat) for (const el of $view.querySelectorAll("details.recall-run")) el.open = recalledOpen.has(el.dataset.key);
  if (chat) $view.querySelectorAll("[data-ar]").forEach((el) => { el.style.aspectRatio = el.dataset.ar; });
  if (chat) $view.querySelectorAll("[data-h]").forEach((el) => { el.style.setProperty("--h", el.dataset.h); });
  if (chat && S.player) voiceShow();
  // down to the newest (what you've just sent rises into place itself: sendRise)
  if (chat && S.stick) $view.scrollTop = $view.scrollHeight;
  else if (Math.abs($view.scrollTop - keepTop) > 1) $view.scrollTop = keepTop;     // (left be when it's there already: setting it stops a glide)
  if (chat) newPigeons();
  if (chat) pinChat();
  if (switches?.size) keepGlides($view, switches);
  if (!chat && S.view === "messages") { airMount(); if (!S.listAt && $(".mlist:not(.skel)", $view)) S.listAt = performance.now(); }
  inRender = true; renderCompose(); inRender = false;
  renderTabs(); renderSheet(); live(); filterLists(); animateNav(); playFresh(); playKeyed(was);
  IFL.watch($view);                                              // (InFlite's header, compact as far as it's scrolled)
  // (only if nothing else has taken the focus since: the message box, a sheet's title. A card in the air is the same
  // one put back, airMount, so it has its focus back as it is)
  if (fa && fAt === drawnView && (!document.activeElement || document.activeElement === document.body)) {
    const back = fa.isConnected ? fa : fid ? document.getElementById(fid) : fk ? [...$view.querySelectorAll(`[data-act="${CSS.escape(fa.dataset.act)}"]`)].find((x) => switchKey(x) === fk) : null;
    if (back && $view.contains(back)) { try { back.focus({ preventScroll: true }); if (caret) back.setSelectionRange(...caret); } catch (_) {} }
  }
}

/* ---------- shared bits ---------- */
// root: a tab's top screen, whose large title shares the row with the buttons
// (and your photo at its left, signed in: InFlite's menu, the same in every app: youMenu)
// A tab's top screen, signed in: InFlite's header, the same in every app (your photo, the screen's name large with its
// line under it, its buttons in one capsule; compact as it's scrolled: IFL.watch($view))
const navbar = (title, { left = "", right = "", solid = false, root = false, titleHtml = null } = {}) => {
  if (root && S.me && !left) return IFL.headerHtml({ title, meAttrs: 'data-act="youmenu"', me: avatar(S.me, "s"), line: rootLine(title), cls: "chead" })
    .replace('<div class="ifh-acts"></div>', `<div class="ifh-acts">${right.replace(/class="nbtn( [^"]*)?"/g, (_, x) => `class="ifh-act${x || ""}"`)}</div>`);
  const me = root && S.me && !left;
  return `<div class="navbar${solid ? " solid" : ""}${root ? ` root b${(right.match(/class="nbtn/g) || []).length}` : ""}${me ? " me" : ""}"><div class="nb-left">${me ? meBtn() : left}</div><div class="nb-title one">${titleHtml ?? esc(title)}</div><div class="nb-right">${right}</div></div>`;
};
const meBtn = () => `<button type="button" class="nbtn mebtn" data-act="youmenu" aria-label="You and your apps" aria-haspopup="dialog">${avatar(S.me, "s")}</button>`;
// You and Chat's own few, from your photo: InFlite's menu. What's this phone's own (notifications, the lock, haptics,
// and encryption) is here, not in Account; its rows drawn again as one that turns on brings another (when it locks,
// a test notification). What opens over the page (a sheet, a choice, a word) closes the menu first
function youMenu(at) {
  const t = document.createElement("template"); t.innerHTML = avatar(S.me, "l").trim();
  const page = accountPage();
  IFL.menu(at, {
    app: "chat", build: APP_VERSION,
    me: { name: S.me.name, line: `@${S.me.handle}`, photo: t.content.firstElementChild },
    rows: phoneRows(),
    account: () => (page ? openAccount(null) : go("account")),
    signOut: () => doAct("signout"),
    onClose: () => backStep(),
  });
  backStep();
}
// (an act of the app's, as a tap on a row with it would be)
function openPreferences() {
    return go("account");
  }
const doAct = (name, id) => onClick1({ preventDefault() {} }, { dataset: { act: name, ...(id != null ? { id: String(id) } : {}) }, closest: () => null, getAttribute: () => null });
function phoneRows() {
  const ps = pushState(), lock = lockPrefs(), again = () => IFL.redraw(phoneRows());
  const pushFoot = { homescreen: "On iPhone, notifications need Chat on your Home Screen: tap Share, then Add to Home Screen.", denied: "Notifications are blocked for Chat. Turn them on in your phone’s Settings.",
    unsupported: "This browser can’t show notifications." }[ps];
  const changed = S.friends.filter((f) => f.keyChanged).length, ver = S.friends.filter(isVerified).length;
  return [
    // (what Chat tells you is set in your account, its Notifications page, every app's: here, only whether this phone's on;
    // where Chat has no account page, its own Notifications, as before)
    // (at the hub, every app's notifications come to InFlite, turned on in You: said so, and a tap goes there)
    HUB ? { key: "notify", icon: "bell", color: "red", label: "Notifications", value: "Set in You", open: () => location.assign("/#you") }
      : accountPage() ? { key: "notify", icon: "bell", color: "red", label: "Notifications", value: ps === "on" ? "On" : "Off here", warn: ps !== "on", open: () => openAccount("notify-inflight") }
      : pushFoot ? { key: "pushtoggle", icon: "bell", color: "red", label: "Push Notifications", value: "Off", open: () => toast(esc(pushFoot)) }
      : { key: "pushtoggle", icon: "bell", color: "red", label: "Push Notifications", on: ps === "on", disabled: S.pushBusy, toggle: async (next) => { await (next ? pushEnable() : pushDisable()); render(); again(); return !!S.pushOn; } },
    !accountPage() && ps === "on" && { key: "pushtest", icon: "send", color: "red", label: "Send a Test Notification", open: () => doAct("pushtest") },
    passkeysSupported() && { key: "applock", icon: "faceid", color: "green", label: "Lock Chat", on: !!lock, toggle: async () => {
      // (no passkey yet: Passkeys opens, to add one, so the menu goes first)
      if (!lock && !S.passkeys?.length) { IFL.close(); doAct("applock"); return false; }
      await doAct("applock"); again(); return !!lockPrefs();
    } },
    lock && { key: "lockafter", icon: "clock", color: "green", label: "Lock", value: LOCK_AFTER.find(([ms]) => ms === (lock.after || 0))?.[1] || "Immediately",
      open: () => openActions({ title: "When to lock", actions: LOCK_AFTER.map(([ms, l]) => ({ label: l, act: "lockpick", id: String(ms) })) }) },
    { key: "haptics", icon: "haptics", color: "indigo", label: "Haptics", on: hapticsOn(), toggle: (on) => { try { localStorage.setItem("inflight-haptics", on ? "1" : "0"); } catch (_) {} if (on) haptic("success"); return on; } },
    { key: "encryptionsheet", icon: "lock", color: "green", label: "Safety Numbers", value: changed ? `${changed} changed` : S.friends.length ? `${ver} of ${S.friends.length} verified` : "", warn: !!changed, open: () => doAct("encryptionsheet") },
    "-",
    // (the way friends find you, a tap from anywhere: your link, to share)
    { key: "share", icon: "link", color: "blue", label: "Share My Link", open: () => doAct("share") },
    "-",
    // (Chat's settings: the account's, on its page, opened signed in; where Chat has no account page, the Account tab)
    { key: "settings", icon: "sliders", color: "grey", label: "Settings", open: openPreferences },
  ];
}
function vMessages() {
  const on = pigeonsOn(), right = birdBtn() + (on ? nbtn("skies", I.globe, "The Skies: every pigeon in the air") : "") + (HUB ? peopleBtn() : "") + nbtn("newmsg", I.compose, "New message");
  const fr = [
    ...S.friends.map((f) => ({ f, ...preview(f) })).filter((x) => x.f.last || S.outbox.some((o) => o.to === x.f.id)),
    ...S.groups.map((g) => ({ f: g, g, ...gpreview(g) })),
  ].sort((a, b) => b.at - a.at);
  const names=new Set(), shared=new Set();
  for (const {f,g} of fr) if (!g) {
    const label=first(f.name).toLocaleLowerCase();
    if(names.has(label))shared.add(label);
    names.add(label);
  }
  const rows = fr.map(({ f, g, html, at }) => {
    // typing (one to one only); under the time: the unread count, else the ticks on your last message, else (pigeons on) the streak
    const ty = !g && typingOf(f.id).length > 0, l = f.last;
    const rt = f.unread ? `<span class="badge-n" aria-hidden="true">${f.unread}</span>` : l && l.from === S.me.id && l.instant && !l.waiting && !S.outbox.some((o) => o.to === f.id) ? tickHtml(tickState(l)) : g ? "" : streakBadge(f);
    const place = on && !g && f.place ? `<small class="mplace one">· ${esc(f.place.replace(/, (the Moon|Mars)$/, ""))}</small>` : "";
    return `<button data-unread="${!!f.unread}" class="mrow${g ? " grow" : ""}" data-key="r:${esc(f.id)}" data-act="open" data-id="${esc(f.id)}" data-find="${esc((g ? g.name + " " + g.members.map((p) => p.name).join(" ") : f.name + " " + f.handle).toLowerCase())}">
      ${f.unread ? `<span class="dot" data-key="d:${esc(f.id)}" data-in="pop" aria-hidden="true"></span><span class="sr">Unread</span>` : ""}
      ${g ? gavatar(g, "m") : avatar(f, "m", true)}
      <span class="mtext" data-key="t:${esc(f.id)}" data-sig="${kSig(`${at}|${html}|${S.drafts.get(f.id) || ""}|${ty}|${rt}`)}">
        <span class="mtop"><span class="mname one">${esc(g ? g.name : shared.has(first(f.name).toLocaleLowerCase()) ? f.name : first(f.name))}</span>${place}<time>${fmtListTime(at)}</time>${chevSm}</span>
        <span class="mprev"><span class="mpt">${ty ? `<span class="typingnow">typing…</span>` : S.drafts.get(f.id)?.trim() ? `<span class="draft">Draft:</span> ${esc(S.drafts.get(f.id).trim().replace(/\s+/g, " "))}` : html}</span>${rt ? `<span class="mrt">${rt}</span>` : ""}</span>
      </span>
    </button>`;
  }).join("");
  // nothing on this phone yet and the first sync couldn't come (the server, not the network: that's the offline pill):
  // said, with Try Again, not placeholder rows for ever
  if (!rows && !S.started && !S.fromCache && S.syncFails) return `${navbar("Messages", { root: true, titleHtml: brandMark() })}
    <p class="empty"><b>Couldn’t open your messages</b>Chat’s server didn’t answer just now. <br><button class="btn small" data-act="retrysync">Try Again</button></p>`;
  // nothing on this phone yet and the first sync still on its way: placeholder rows, not "No messages"
  if (!rows && !S.started && !S.fromCache) return `${navbar("Messages", { root: true, titleHtml: brandMark(), right })}
    <div class="search skp" aria-hidden="true"></div><div class="mlist skel" aria-busy="true" aria-label="Loading your messages">${'<div class="mrow"><span class="sk av"></span><span class="mtext"><span class="sk l1"></span><span class="sk l2"></span></span></div>'.repeat(4)}</div>`;
  const what = on ? "pigeon" : "message";
  const empty = S.friends.length
    ? `<p class="empty"><b>No messages yet</b>Tap the pencil to send your first ${what}.</p>`
    : S.outgoing.length || S.incoming.length
    ? `<p class="empty"><b>No messages yet</b>Once a friend says yes, send them your first ${what}.<br><button class="btn" data-act="tab" data-id="friends">Friends</button></p>`
    // brand new: the two ways to get a friend, right here
    : `<div class="firstrun"><div class="appicon">${I.bird}</div><h2>${on ? "Your loft is ready" : "Your chats are ready"}</h2>
        <p>${on ? "Pigeons fly between friends. Send your link to someone, or add them by their handle." : "Messages arrive as soon as you send them, end-to-end encrypted. Add a friend to start."}</p>
        <div class="stack"><button class="btn wide" data-act="share">${I.up}Share My Link</button><button class="btn wide plain" data-act="addfriend">Add a Friend by Handle</button></div>
        <p class="me">You’re <b>@${esc(S.me.handle)}</b></p></div>`;
  return `${navbar("Messages", { root: true, titleHtml: brandMark(), right })}
    ${myKeyWarn()}${heldRow()}${rows ? `<label class="search" data-key="search">${I.search}<input type="search" id="msearch" placeholder="Search" value="${esc(S.q)}" autocomplete="off" aria-label="Search messages"></label>` : ""}
    ${seasonCard()}${noteCard()}${on ? `<div class="airslot"></div>` : ""}
    ${fr.length>1||S.chatFilter!=="all" ? `<div class="ch-filters" role="group" aria-label="Filter chats" data-key="chat-filters">${chatFilters.map(([key,label])=>`<button type="button" data-act="chatfilter" data-id="${key}" aria-pressed="${S.chatFilter===key}">${label}</button>`).join("")}</div>` : ""}
    <div class="sres" aria-live="polite"></div>
    <p class="ch-filter-empty" role="status" hidden></p>
    <div class="mlist" data-list="m">${rows}</div>${rows ? "" : kTag(empty, "empty")}`;
}

/* ---------- friends' news: what their pigeons have been up to ---------- */
let newsLoading = null;
function loadNews(force) {
  if (newsLoading || (!force && S.newsAt && now() - S.newsAt < 60e3)) return newsLoading;
  newsLoading = api("news").then((r) => { S.news = r.news || []; S.newsAt = now(); if (S.view === "friends" || S.sheet?.type === "news") { render(); if (S.sheet?.type === "news") renderSheet(); } })
    .catch(() => {}).finally(() => { newsLoading = null; });
  return newsLoading;
}
function newsRow(x) {
  const f = friend(x.who.id) || x.who;
  return `<button type="button" class="cell nrow" data-act="open" data-id="${esc(x.who.id)}">${avatar(f, "s")}
    <span class="ctext"><span class="ntext">${esc(x.text)}</span><span class="csub">${esc(newsDay(x.at))}</span></span>
    <span class="nkind ${NEWS_TINT[x.kind] || "gray"}" aria-hidden="true">${(NEWS_ICON[x.kind] || (() => I.bird))(x)}</span></button>`;
}
function newsHtml() {
  if (S.me?.shareNews === false || !S.news?.length || !pigeonsOn()) return "";
  const shown = S.news.slice(0, 3);
  return `<div class="ghead" data-key="h:news">News${S.news.length > 3 ? ` <button type="button" class="link gmore" data-act="newsall">See All</button>` : ""}</div>
    <div class="group news" data-key="g:news" data-sig="${kSig(shown.map((x) => `${x.kind}${x.at}${x.who.id}`).join())}">${shown.map(newsRow).join("")}</div>`;
}
function vFriends() {
  const on = pigeonsOn();
  if (S.me && on) loadNews();
  const fr = [...S.friends].sort((a, b) => a.name.localeCompare(b.name));
  const inc = S.incoming.length, out = S.outgoing.length;
  const rows = fr.map((f) => { const sub = on ? friendWhere(f) : seenLine(f); return `<button class="cell" data-key="f:${esc(f.id)}" data-act="open" data-id="${esc(f.id)}" data-find="${esc((f.name + " " + f.handle).toLowerCase())}">${avatar(f, "s", true)}
      <span class="ctext"><span class="one">${esc(first(f.name))}</span>${sub ? `<span class="csub one">${sub}</span>` : ""}</span>${on && f.pigeons === false ? `<span class="uses">Messages only</span>` : ""}${chevSm}</button>`; }).join("");
  // (pigeons on: who has them off, and what that means for a letter to them)
  const offs = on ? fr.filter((f) => f.pigeons === false) : [], n1 = offs[0] && esc(first(offs[0].name));
  const offNote = !offs.length ? "" : offs.length === 1 ? `${n1} has pigeons off. Letters you send ${n1} still fly and land at their time; ${n1} sees when they’ll arrive, without the birds.`
    : "Some friends have pigeons off. Letters you send them still fly and land at their time; they see when they’ll arrive, without the birds.";
  // (at the hub, Friends is a page of Chats, opened from its people button: back to Chats from it)
  return `${navbar("Friends", { root: true, left: HUB ? backBtn("to", "messages", "Chats") : "", right: birdBtn() + nbtn("share", I.share, "Share your handle") + nbtn("addfriend", I.addp, "Add a friend") })}
    ${fr.length ? `<label class="search" data-key="search">${I.search}<input type="search" id="fsearch" placeholder="Search" value="${esc(S.fq)}" autocomplete="off" aria-label="Search friends"></label>` : ""}
    ${inc || out ? `<div class="group" data-key="g:req" data-sig="${inc}|${out}|${esc(S.incoming[0]?.id || "")}">${cell({ act: "requests", icon: I.addp, tile: "red", label: "Friend Requests", sub: inc ? esc(S.incoming[0].name) + (inc === 2 ? ` and ${esc(S.incoming[1].name)}` : inc > 2 ? ` and ${inc - 1} others` : " wants to be friends") : `${out} sent, waiting for a reply`, val: inc ? `<span class="badge-n">${inc}</span>` : "", chev: true })}</div>` : ""}
    ${newsHtml()}
    ${fr.length ? `<div class="ghead" data-key="h:fr" data-sig="${fr.length}">${fr.length} friend${fr.length === 1 ? "" : "s"}</div><div class="group" data-key="g:fr" data-list="f">${rows}</div>
      ${offNote ? `<div class="gfoot pgoff" data-key="ft:pg" data-sig="${kSig(offNote)}">${offNote}</div>` : ""}
      <div class="gfoot" data-key="ft:fr">Your handle is <b>@${esc(S.me.handle)}</b>. Share it so friends can add you.</div>`
      : `<p class="empty" data-key="empty"><b>No friends yet</b>Add someone by their handle, or share yours: @${esc(S.me.handle)}.<br><button class="btn" data-act="addfriend">Add a Friend</button></p>`}
    <div class="gap"></div>`;
}

/* ---------- Account ---------- */
function vAccount() {
  const u = S.me;
  // today's pigeons, one column each: how many are in your loft, and when the next hatches
  const col = (kind, name, short, x = "") => {
    const n = u[kind] || 0, full = n >= KIND[kind].max, at = u[kind + "NextAt"];
    return `<div class="lcol${n ? "" : " none"}" role="group" aria-label="${name}${x ? `, ${x} faster` : ""}: ${n} in your loft, ${full ? (kind === "mystery" ? "ready" : "full") : "next hatches soon"}">${pg(kind, kind === "mystery" || SPACE_KINDS.includes(kind) ? null : u.skin)}<b>${n}</b>
      <span class="lname">${short}${x ? ` <i>${x}</i>` : ""}</span><small class="lnext${full ? " full" : ""}">${full ? (kind === "mystery" ? "Ready" : "Full") : `<span data-eta="${at}"></span>`}</small></div>`;
  };
  // (the Moon's and Mars's pigeons, once you or a friend are there)
  const on = (b) => worldOf(u) === b || S.friends.some((f) => worldOf(f) === b) || S.groups.some((g) => g.members.some((p) => worldOf(p) === b));
  const earth = col("rocket", "Rocket", "Rocket", "9×") + col("turbo", "Turbo", "Turbo", "3×") + col("swift", "Swift", "Swift", "2×") + col("mystery", "Mystery", "Mystery");
  const pgOn = pigeonsOn(), nc = u.newChats === "instant" ? "instant" : "pigeon";
  const seg = (v, label) => `<button type="button" data-act="newchats" data-id="${v}" aria-pressed="${nc === v}">${label}</button>`;
  const pigeonsGroup = `<div class="group pgset mt" data-key="g:pg" data-sig="${pgOn}|${nc}">
      <button type="button" class="cell has-icon" id="pg-switch" role="switch" aria-checked="${pgOn}" data-act="pigeons"><span class="tile orange">${I.bird}</span><span class="ctext"><span>Pigeons</span><span class="csub">Letters that take real time to fly, with the map, birds and streaks</span></span><span class="switch${pgOn ? " on" : ""}" aria-hidden="true"></span></button>
      ${pgOn ? `<div class="cell wayrow"><span class="ctext"><span>New Chats Start As</span></span><span class="wayseg" role="group" aria-label="New chats start as">${seg("instant", "Instant")}${seg("pigeon", "By Pigeon")}</span></div>` : ""}</div>`;
  // (at the hub, Chat's settings open from You, Chat Settings: no tab bar, and back to You)
  return `${navbar("Account", { root: true, left: HUB ? `<button class="nbtn back" data-act="hubyou" aria-label="Back to You">${I.back}<span>You</span></button>` : "" })}
    ${NEW_HOME ? `<div class="group">${cell({ act: "moved", icon: I.globe, tile: "blue", label: "Chat Has Moved", sub: esc(NEW_HOME.replace(/^https?:\/\//, "")), chev: true })}</div>` : ""}
    ${pigeonsGroup}
    ${pgOn ? `<div class="ghead">Today’s Pigeons</div>
    ${((space) => `<div class="group loft">${space.length > 1 ? `<div class="lrow">${earth}</div><div class="lrow space"><span class="lcap">Space</span>${space.join("")}</div>` : `<div class="lrow five">${earth}${space[0]}</div>`}</div>`)(
      [col("orbital", "Orbital", "Orbital"), ...(on("moon") ? [col("lunar", "Lunar", "Lunar"), col("lunarx", "Lunar Express", "Express")] : []), ...(on("mars") ? [col("laser", "Laser", "Laser")] : [])])}
    <div class="gfoot">New ones hatch through the day: 1 rocket, 3 turbo, 9 swift, a mystery and 2 orbital, which go round the Earth.${on("moon") ? " Only lunar pigeons reach the Moon." : ""}${on("mars") ? " Only laser pigeons reach Mars." : ""} Standard pigeons are free and fly on your turn.</div>
    <div class="ghead">Your Loft</div>
    <div class="group">${cell({ act: "birds", icon: I.bird, tile: "orange", label: "Your Pigeons", sub: S.birds.length ? esc(S.birds.map((b) => b.name).join(", ")) : "Name them, and they build careers", chev: true })}
      ${cell({ act: "flightlog", icon: I.dist, tile: "teal", label: "Flight Log", sub: "Miles, passport, badges and looks", chev: true })}
      ${cell({ act: "feathers", icon: I.coin, tile: "yellow", label: "Coots", sub: "Your Coots Coins, for the shop", val: `<span class="fbal">${(S.feathers || 0).toLocaleString("en-GB")}</span>`, chev: true })}</div>
    <div class="ghead">Flying</div>
    <div class="group">${toggleCell({ act: "risky", icon: I.skull, tile: "red", label: "Pigeon Death", on: u.risky })}</div>
    <div class="gfoot">Every pigeon you send flies 1.25× faster, but 1 in 100 never arrives. You won’t know until it happens, and then it’s your turn again.</div>` : ""}
    <div class="ghead">Settings</div>
    <div class="group">${notifyCell(u)}${cell({ act: "securitysheet", icon: I.shield, tile: "green", label: "Privacy &amp; Security", chev: true })}
      ${cell({ act: "profile", icon: u.moon ? (worldOf(u) === "mars" ? I.up : I.moon) : I.pin, tile: u.moon ? (worldOf(u) === "mars" ? "red" : "indigo") : "teal", label: "Location", val: esc((u.place || "Not set").replace(/, (the Moon|Mars)$/, "")), chev: true })}
    </div>
    <p class="aver"><button type="button" class="alink" data-act="creditsheet">Map &amp; Weather Data</button></p>
    <div class="gap"></div>`;
}
async function setNotify(patch) {
  const before = S.me.notify;
  S.me.notify = { ...before, ...patch }; render(); renderSheet();            // feel instant
  try {
    const r = await api("me", { method: "PATCH", body: { notify: patch } });
    const same = JSON.stringify(r.me.notify) === JSON.stringify(S.me.notify);
    S.me = r.me;
    if (same) return;                 // already showing; redrawing would cut a switch off mid-glide
  } catch (err) { S.me.notify = before; toast(esc(err.message)); }
  render(); renderSheet();
}
// Several on their way at once (a group, or swifts one after another): one card, a row each (the card's key is its
// place among the chat's cards, so it stays the same card as its pigeons land one by one)
let runN = 0;
function flyRun(run, g) {
  const next = Math.min(...run.map((m) => m.deliverAt)), kinds = [...new Set(run.map((m) => kindOf(m)))];
  const rows = run.map((m) => {
    const who = g ? member(g, m.from) || { id: m.from, name: "Former member" } : null;
    const name = g ? esc(first(who.name)) : kindOf(m) === "standard" ? "Standard" : KIND[kindOf(m)].name;
    return `<button type="button" class="frr" data-key="m:${esc(m.id)}" data-sig="fly" data-in="land" data-act="map" data-id="${esc(m.id)}" aria-label="${name}${g ? "’s pigeon" : " pigeon"}, lands in ${esc(fmtDur(m.deliverAt - now()))}. Watch it on the map.">
      ${g ? avatar(who, "xs") : ""}${pgm(m)}<span class="n one">${name}</span>${flyTrack(m)}<b><span data-eta="${esc(m.deliverAt)}"></span></b></button>`;
  }).join("");
  return `<div class="flyrun" data-key="run:${runN++}" data-sig="${run.length}" role="group" aria-label="${run.length} pigeons on their way">
    <div class="frh"><span class="stack">${kinds.slice(0, 3).map((k) => pg(k)).join("")}</span><b>${run.length} on their way</b><small><span class="w">next in </span><span data-eta="${esc(next)}"></span></small></div>${rows}</div>`;
}
// in a group, "Landed for all · read by" sits under your latest landed message only (the older ones keep it if something's still to say)
let quietMeta = null;
// letters say so ("Letter · flew 1h 05m") only in a chat that has messages too: set as the chat is drawn
let ltagOn = false;
// (keyed by its place in the chat: a stretch whose first pigeon lands keeps its header, which changes its time)
let tsN = 0;
const stampHtml = (at) => `<div class="stamp" data-key="ts:${tsN++}" data-sig="${at}"><b>${dayLabel(at)}</b></div>`;
function recallRun(f, run, g) {
  return `<details class="recall-run" data-key="recalls:${esc(run[0].id)}"><summary>${I.homing}<span>${run.length} messages called back</span></summary><div class="recall-events">${run.map((m) => `<div><time>${dayLabel(m.sentAt)} ${fmtTime(m.sentAt)}</time>${bubble(g ? member(g, m.from) || { name: "Former member" } : f, m, false, g)}</div>`).join("")}</div></details>`;
}
function bubble(f, m, gapTop, g) {
  if (m.stopover) return stopCard(f, m);
  const mine = m.from === S.me.id, k = kindOf(m);
  const fresh = S.fresh.has(m.id) ? ` fresh" data-fresh="${esc(m.id)}` : "";
  // (its key, for a redraw: what it is now, and that it comes down to land)
  const st = m.recalled ? "back" : m.lost ? "lost" : m.flying ? "fly" : m.waiting ? "wait" : "in", kk = (sig = st, c = "") => ` data-key="m:${esc(m.id)}${c}" data-sig="${sig}" data-in="land"${m.instant ? ' data-instant="1"' : ""}`;
  const on = pigeonsOn(), who = esc(first(f.name));
  // pigeons off: letters shown simply, with no birds, maps or landing words: when they arrive, sealed until then
  if (!on && !m.instant) {
    if (m.recalled && (!mine || !g || !flockCount(m).landed)) return `<div class="lostnote homing${fresh}"${kk("back")}>${I.homing}<span>${mine ? "You called this letter back." : `${who} called their letter back.`}</span></div>`;
    if (m.lost && (!g || !mine)) return `<div class="lostnote${fresh}"${kk("lost")}>${I.warn}<span>${mine ? `Your letter to ${esc(first(friend(S.chat)?.name || "them"))} didn’t arrive.` : `A letter from ${who} didn’t arrive.`}</span></div>`;
    if (!mine && m.flying) return `<button type="button" class="sealedb${gapTop ? " gap-top" : ""}${fresh}"${kk("fly")} data-act="sealedtap" data-id="${esc(m.id)}" aria-label="A letter from ${who}, sealed until it arrives ${esc(atWhen(m.deliverAt))}">${I.lock}<span><b>A letter from ${who}</b><br>Arrives ${atWhen(m.deliverAt)}. Sealed until then.</span></button>`;
  }
  if (m.recalled && (!mine || !g || !flockCount(m).landed)) return `<div class="lostnote homing${fresh}"${kk("back")}>${I.homing}<span>${mine ? `You called ${g ? "these pigeons" : "this pigeon"} back.` : `${esc(first(f.name))} called their pigeon back.`}</span></div>`;
  if (!mine && m.lost) return `<div class="lostnote${fresh}"${kk("lost")}>${I.skull}<span>${esc(first(f.name))}’s pigeon was lost on the way.</span></div>`;
  if (!mine && m.flying) {
    // sealed until it lands: when, and its pigeon on the way
    const via = m.via ? ` via ${esc(first(friend(m.via)?.name || "a friend"))}` : "";
    return `<button type="button" class="b up sealed fly k-${k}${gapTop ? " gap-top" : ""}${fresh}"${kk("fly")} data-act="map" data-id="${esc(m.id)}" aria-label="${k === "standard" ? "A pigeon" : `A ${KIND[k].name.toLowerCase()} pigeon`} from ${esc(first(f.name))}${via}, sealed until it lands ${esc(atTime(m.deliverAt))}. Watch it on the map.">
      <span class="sl">${I.lock}<b>Sealed letter${via}</b></span><span class="sealed-time">Lands in <span data-eta="${esc(m.deliverAt)}">${esc(fmtDur(m.deliverAt - now()))}</span></span>${airTrack(m)}</button>`;
  }
  const p = S.plain.get(m.id) || { t: "" };
  const quote = p.q ? quoteHtml(p.q, g) : "";
  // a card, a request, an invite or an answer inside it (pigeon/cards.js), drawn under its words
  const cb = !p.p && !p.v && !p.bad ? cardBlock(f, m, p, g) : null;
  const jumbo = !cb && !p.p && !p.v && !p.q && !p.bad && !m.flying && !m.lost && JUMBO_RE.test(p.t || "");
  const text = p.bad ? `<span class="bad-scroll">${p.unchecked ? "Check the new safety number to open this message." : "This message couldn’t be opened on this phone."}</span>` : linked(p.t);
  // yours still to go (a message sent at a time, or with pigeons off, a letter yet to take off): it can be cancelled
  const toGo = mine && m.waiting && (m.instant || !on);
  // tap: your pigeon in the air → its flight (pigeons off, when it arrives); yours still to go → cancel it; anything that's arrived → react, reply or its flight
  const tapAct = toGo ? ` data-act="waitmenu" data-id="${esc(m.id)}" role="button" tabindex="0" aria-haspopup="menu"`
    : mine && m.flying ? ` data-act="${on ? "flymenu" : "lettertap"}" data-id="${esc(m.id)}" role="button" tabindex="0"${on ? ' aria-haspopup="menu"' : ""}`
    : !m.flying && !m.lost && !p.bad ? ` data-act="msgmenu" data-id="${esc(m.id)}" role="button" tabindex="0" aria-haspopup="menu"` : "";
  const up = mine && m.flying && !toGo, foot = toGo ? `<span class="ft">${I.clock}sends ${atShort(m.sentAt)}</span>` : !on && up && !g ? `<span class="ft">${I.clock}arrives ${atTime(m.deliverAt)}</span>` : footHtml(m, mine, g);
  // in the air (one to one): the way so far, then when it lands (pigeons off: when it arrives, no way drawn)
  const tail = up && !g && on ? `<span class="frow">${m.waiting ? "" : airTrack(m)}${foot}</span>` : foot;
  const cls = `${mine ? " me" : ""}${up ? ` up k-${k}` : ""}${m.waiting ? " waiting" : ""}${m.lost ? " lost" : ""}${gapTop ? " gap-top" : ""}${fresh}`;
  // a letter among messages says so (pigeons on, landed: how long it flew; pigeons off: just "Letter", and always on yours still to arrive)
  const lt = !m.instant && !m.lost && ((!on && mine && m.flying) || (ltagOn && (!on || !m.flying))) ? `<span class="ltag">${I.bird}${on ? `Letter · flew ${durPad(Math.max(MIN, m.deliverAt - m.sentAt))}` : "Letter"}</span>` : "";
  // who it's from, for VoiceOver (on screen, which side it's on, and its colour, say so): first in what it reads out
  const by = `<span class="sr">${mine ? "You" : esc(first(f.name))}: </span>`;
  let html;
  if (p.v) {
    const gone = m.photo === 2 || S.photoGone.has(m.id);
    html = `<div class="b voicem${cls}" data-mid="${esc(m.id)}"${kk(gone ? st + ":gone" : st)}${tapAct}>${by}${lt}${quote}${gone ? `<span class="vgone">${I.gone}${picWord(p, m)} expired</span>` : voiceHtml(m.id, p.v, mine, !!m.instant || !pigeonsOn())}${tail}</div>`;
  } else if (onceP(p)) {
    // view once: a pill to tap (theirs), what became of it (yours), the words below
    const gone = picGone(m), seen = (m.flock || []).filter((x) => x.viewedAt).length;
    const opened = mine ? (g ? seen > 0 : !!m.viewedAt) : !!(m.viewedAt || openedOnce(m.id)) && !onceAgain(m);
    const label = mine ? (g && seen ? `Opened by ${seen}` : opened ? "Opened" : gone ? "Photo expired" : "Photo") : opened ? "Opened" : gone ? "Photo expired" : "View photo";
    const can = !mine && !opened && !gone && !m.flying && !m.lost;
    const words = p.t || quote;
    html = can ? `<button type="button" class="b once live${cls}" data-mid="${esc(m.id)}"${kk(`${st}:${label}`)} data-act="viewonce" data-id="${esc(m.id)}" aria-label="${esc(first(f.name))}: View photo, once">${I.once}<b>${label}</b></button>`
      : `<div class="b once${opened || gone ? " done gone" : ""}${cls}" data-mid="${esc(m.id)}"${kk(`${st}:${label}`)}${tapAct}>${by}${I.once}<b>${label}</b>${words ? "" : tail}</div>`;
    if (words) html += `<div class="b ocap${cls}" data-mid="${esc(m.id)}"${kk(st, ":c")}${tapAct}>${by}${lt}${quote}${text}${tail}</div>`;
  } else if (p.p && picGone(m)) {
    // gone: a quiet outline of where it was, the time beside it; its words (if any) in their own bubble below
    const words = p.t || quote;
    html = `<div class="b gone${cls}" data-mid="${esc(m.id)}"${kk(st + ":gone")}${tapAct}>${by}<span class="gonel">${I.gone}${picWord(p)} expired</span>${words ? "" : tail}</div>`;
    if (words) html += `<div class="b ocap${cls}" data-mid="${esc(m.id)}"${kk(st, ":c")}${tapAct}>${by}${quote}${text}${tail}</div>`;
  } else if (p.p?.f) {
    const name=String(p.p.f.n||'Attachment').replace(/[\/\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'_').slice(0,180);
    html=`<div class="b${cls}" data-mid="${esc(m.id)}"${kk(st+":file")}>${by}${lt}${quote}<button type="button" class="pill" data-act="file-download" data-id="${esc(m.id)}">Download ${esc(name)}</button>${tail}</div>`;
  } else if (p.p) {
    let photo;
    // its real shape, known before it loads, so the chat doesn't jump as photos and GIFs appear
    const ar = p.p.w > 0 && p.p.h > 0 ? ` data-ar="${Math.max(0.4, Math.min(2.5, p.p.w / p.p.h)).toFixed(4)}"` : "";
    if (m.photo === 2 || S.photoGone.has(m.id)) photo = `<div class="ph">${I.gone}<span>${picWord(p)} expired</span></div>`;
    else if (S.photos.get(m.id)) { const b = born(S.photos.get(m.id)), c = [p.p.m === "image/gif" ? "gif" : "", b ? "arrive" : ""].filter(Boolean).join(" ");
      photo = `<img${c ? ` class="${c}"` : ""}${b ? ` data-born="${b}"` : ""}${ar} src="${S.photos.get(m.id)}" alt="${picWord(p)} from ${esc(first(mine ? S.me.name : f.name))}" data-act="view" data-id="${esc(m.id)}" role="button" tabindex="0">`; }
    else photo = `<div class="ph wait"${ar}>Opening photo…</div>`;
    // the time goes under its words, or over the picture when there are none
    html = `<div class="b pic${cls}" data-mid="${esc(m.id)}"${kk(st + (p.bad ? ":bad" : ""))}${tapAct}>${photo}${p.t || quote || up ? `<span class="ptxt">${quote}${text}${tail}</span>` : foot.replace('class="ft', 'class="ft over')}</div>`;
  } else if (cb) html = `<div class="b withcard${cls}" data-mid="${esc(m.id)}"${kk(`${st}:c${cb.sig}`)}${tapAct}>${by}${lt}${quote}${p.t ? text : ""}${cb.html}${tail}</div>`;
  else html = `<div class="b${jumbo && !lt ? " jumbo" : ""}${cls}" data-mid="${esc(m.id)}"${kk(st + (p.bad ? ":bad" : ""))}${tapAct}>${by}${lt}${quote}${text}${tail}</div>`;
  // a line added by the friend it stopped with on the way
  if (m.via && !mine && S.notes.get(m.id)) html += `<div class="vianote" data-key="vn:${esc(m.id)}"><b>${esc(first(friend(m.via)?.name || "A friend"))} added</b><span>${esc(S.notes.get(m.id))}</span></div>`;
  html += reactsHtml(m, mine);
  html += postmarkHtml(m, mine);
  const meta = [];
  if (g && mine && !m.instant) {
    // a dot for each of them, filling in as their pigeons land (and turning blue once they've read it); tap for who
    const c = flockCount(m), tap = (inner, cls = "") => `<button class="fl flock ${cls}" data-act="whohas" data-id="${esc(m.id)}" aria-label="${esc(whoHasLabel(m))}">${whoDots(m)}${inner}</button>`;
    if (m.flying) meta.push(tap(`${c.landed} of ${c.n} landed${c.lost ? ` · ${c.lost} lost` : ""} · next in <span data-eta="${esc(c.next)}"></span>`, k));
    else if (c.recalled) meta.push(tap(`Landed for ${c.landed} of ${c.n} · <span class="homing">${I.homing} ${c.recalled} called back</span>${c.lost ? ` · ${I.skull} ${c.lost} lost` : ""}`, "done"));
    else if (c.lost === c.n) meta.push(`<button class="fl lostm" data-act="whohas" data-id="${esc(m.id)}">${I.skull} Lost on the way · Pigeon Death</button>`);
    else if (c.lost) meta.push(tap(`Landed for ${c.landed} of ${c.n} · ${I.skull} ${c.lost} lost`, "done"));
    else if (!quietMeta?.has(m.id)) { const r = (m.flock || []).filter((x) => x.readAt).length; meta.push(tap(`${r === c.n ? `Read by all ${c.n}` : r ? `Landed for all ${c.n} · read by ${r}` : `Landed for all ${c.n}`}`, "done")); }
  }
  const onceDone = onceP(p) && (m.viewedAt || openedOnce(m.id) || (m.flock || []).some((x) => x.viewedAt));
  // once everyone who could open it has, there's nothing left to disappear
  const allSeen = onceP(p) && (g ? (m.flock || []).length > 0 && m.flock.every((x) => x.viewedAt) : !!m.viewedAt);
  if (p.p && m.photo === 1 && !m.flying && !picGone(m) && !(onceDone && !mine) && !(mine && allSeen)) meta.push(`<span class="fl exp">${onceP(p) ? (mine ? "View once · " : "Opens once · ") : ""}${picWord(p)} disappears in <span data-eta="${esc(m.expiresAt)}"></span></span>`);
  return html + (meta.length ? `<div class="meta${mine ? " me" : ""}" data-key="mt:${esc(m.id)}" data-sig="${kSig(meta.join(""))}">${meta.join("")}</div>` : "");
}
let shareUrls = [];
function openShare(id) {
  const m = (S.msgs.get(S.chat) || []).find((x) => x.id === id);
  if (!shareable(m)) return;
  shareUrls.forEach((u) => URL.revokeObjectURL(u)); shareUrls = [];
  S.sheet = { type: "shareflight", id, chat: S.chat, fmt: "postcard", name: shareNamePref(), urls: {}, blobs: {} };
  renderSheet(); shareRender(S.sheet);
}
const shareRender = viaLater("shareRender");
const openPassport = viaLater("openPassport");
/* ---------- Coots: the bank, and its Coots Coins (called feathers in the code and the database) ---------- */
async function walletData() { try { const r = await api("feathers"); S.feathers = r.feathers; return r; } catch (err) { if (S.sheet?.type === "feathers") S.sheet.err = err.message; else toast(esc(err.message)); return null; } }
// A friend's loft: their pigeons, badges and kit (fetched each time: it changes as they fly)
async function openLoft(id) {
  S.sheet = { type: "loft", id, data: null }; renderSheet();
  let r; try { r = await api("loft?id=" + encodeURIComponent(id)); } catch (e) { r = { error: e.message || "Try again in a moment." }; }
  if (S.sheet?.type === "loft" && S.sheet.id === id) { S.sheet.data = r; renderSheet(); }
}
async function openFeathers() {
  S.sheet = { type: "feathers", data: null }; renderSheet();
  const r = await walletData(); if (S.sheet?.type !== "feathers") return;
  if (r) { S.sheet.data = r; S.sheet.err = null; renderSheet(); render(); } else renderSheet();
}
function openReactMenu(anchor, id) {
  const mineNow = (S.reacts.get(S.chat) || []).find((r) => r.msg === id && r.from === S.me.id);
  const cur = mineNow && reactOf(mineNow), m = (S.msgs.get(S.chat) || []).find((x) => x.id === id);
  const flight = pigeonsOn() && m && !m.instant && !m.flying && !m.lost && (m.route || m.moon || m.flock?.some((x) => x.route || x.moon));
  const words = m && S.plain.get(id)?.t;
  // (each web address in it, to open: also what VoiceOver reaches them by, as a bubble's links are part of its button)
  const links = typeof words === "string" ? linksIn(words).slice(0, 3) : [];
  // a card in it, sent on to a friend: your own of any kind, a friend's only if it's public (cards.js canForward)
  const pc = m && !m.flying && !m.lost ? partsOf(S.plain.get(id))?.card : null;
  let fwd = false; try { fwd = !!pc && canForward(pc, { mine: m.from === S.me.id }); } catch (_) {}
  // (its reactions and its times at its head, there as it's placed, so it's placed whole)
  let head = `<div class="rrow" role="none">${REACTIONS.map((e) => `<button type="button" class="${e === cur ? "on" : ""}" data-act="react" data-id="${esc(id)}" data-e="${esc(e)}" role="menuitem" aria-label="React ${esc(e)}">${e}</button>`).join("")}</div>`;
  if (m) {
    const g = group(S.chat), mine = m.from === S.me.id, bits = [`Sent ${fmtShort(m.sentAt)}`];
    // (a message: sent, delivered, read; a letter: sent, landed, read)
    if (m.instant) { if (mine && !g && (m.delivered || m.readAt)) bits.push(m.gotAt ? `Delivered ${fmtShort(m.gotAt)}` : "Delivered"); }
    else if (!m.flying && !m.lost) bits.push(`${g && mine ? "First landed" : "Landed"} ${fmtShort(g && mine ? Math.min(...(m.flock || [{ deliverAt: m.deliverAt }]).map((x) => x.deliverAt || Infinity)) : m.deliverAt)}`);
    if (mine && !g && m.readAt) bits.push(`Read ${fmtShort(m.readAt)}`);
    head += `<div class="mtime" role="none">${bits.join(" · ")}</div>`;
  }
  openMenu(anchor, [{ label: "Reply", icon: I.reply, act: "reply", id },
    ...(fwd ? [{ label: "Send to a Friend", icon: I.share, act: "cardfwd", id }] : []),
    ...(typeof words === "string" && words.trim() ? [{ label: "Copy", icon: I.copy, act: "copymsg", id }] : []),
    ...links.map((u) => ({ label: "Open Link", sub: new URL(u).hostname.replace(/^www\./, ""), icon: I.globe, act: "openlink", id: u })),
    ...(flight ? [{ label: m.moon ? "Show the Trip" : "Show the Flight", sub: [m.km != null && !m.flock ? fmtMiles(m.km) : "", KIND[kindOf(m)].name, m.bird ? m.bird.name : ""].filter(Boolean).join(" · "), icon: m.moon ? I.moon : I.map, act: "map", id }] : [])], head);
}
async function sendReact(id, e) {
  haptic("tick");
  const g = group(S.chat), chat = S.chat, list = S.reacts.get(chat) || [];
  const mineNow = list.find((r) => r.msg === id && r.from === S.me.id);
  try {
    if (mineNow && reactOf(mineNow) === e) {          // the same one again takes it back
      await api("react", { method: "DELETE", body: { msg: id } });
      S.reacts.set(chat, list.filter((r) => r !== mineNow)); return render();
    }
    const m = (S.msgs.get(chat) || []).find((x) => x.id === id); if (!m) return;
    const rid = uuid(), payload = { r: e, m: id };
    let body;
    if (g) {
      const { body: sealed, key, h } = await E2E.sealGroup({ id: rid, from: S.me.id, group: g.id, type: "react" }, payload);
      const keys = {};
      for (const p of [{ id: S.me.id, pub: S.myPub || S.me.pub }, ...others(g)]) keys[p.id] = await E2E.seal(await pairFor(p.id === S.me.id ? p.pub : trustedPub(p)), { id: rid, from: S.me.id, to: p.id, type: "wrap" }, { k: key, h });
      body = { id: rid, msg: id, group: true, body: sealed, keys };
    } else {
      const to = m.from === S.me.id ? m.to : m.from;
      body = { id: rid, msg: id, ct: await E2E.seal(await base(chat), { id: rid, from: S.me.id, to, type: "react" }, payload) };
    }
    const r = await api("react", { method: "POST", body });
    S.plain.set(rid, payload);
    S.reacts.set(chat, [...list.filter((x) => x !== mineNow), r.react]);
    render();
  } catch (err) { toast(esc(err.message)); }
}
let wavedNow = null;                          // the one just waved at, for its little wave
function flyLines(f) {
  return (S.fly.get(f.id) || []).map((x) => {
    const name = esc(first(f.name)), can = !x.mine && !x.waved && now() - x.at < WAVE_FOR;
    const text = x.mine ? (x.waved ? `${name} waved at your pigeon${x.place ? ` over ${esc(x.place)}` : ""}` : `Your pigeon flew over ${name}${x.place ? ` in ${esc(x.place)}` : ""}`)
      : `${name}’s pigeon flew over you${x.waved ? " · you waved" : ""}`;
    return { at: x.at, html: `<div class="sysline fly${wavedNow === x.id ? " just" : ""}" data-key="fl:${esc(x.id)}" data-sig="${x.waved ? 1 : 0}">${I.wave}<span>${text}<span class="t"> · ${fmtTime(x.mine && x.waved ? x.waved : x.at)}</span></span>${can ? `<button type="button" class="wavebtn" data-act="wave" data-id="${esc(x.id)}">Wave</button>` : ""}</div>` };
  });
}
function vGroupChat(g) {
  const msgs = S.msgs.get(g.id);
  const evs = S.gevents.get(g.id) || [];
  // someone in it now whom no one was seen adding (the server alone says they're here): say so
  const added = new Set(evs.flatMap((e) => [e.who?.id, e.kind === "create" ? e.by?.id : null]).filter(Boolean));
  const told = msgs && S.geventsLive?.has(g.id);       // (only once its history has come from the server, not just this phone's copy)
  const ghosts = told ? (g.unseen || []).filter((id) => !added.has(id)) : [];
  if (told && g.unseen?.length) { S.pins["g:" + g.id] = [...new Set([...(S.pins["g:" + g.id] || []), ...g.members.map((p) => p.id)])]; g.unseen = []; savePins(); }
  if (ghosts.length) g.ghosts = [...new Set([...(g.ghosts || []), ...ghosts])];
  let body = "", lastAt = 0, prevFrom = null, ev = 0; runN = tsN = 0;
  const on = pigeonsOn(); ltagOn = (msgs || []).some((m) => m.instant);
  const stl = on ? stampLines(msgs).sort((a, b) => a.at - b.at) : []; let si = 0;
  const stampsTo = (at) => { let h = ""; while (si < stl.length && stl[si].at <= at) h += stl[si++].html; return h; };
  // the group's changes up to a moment, as lines
  const evsTo = (at) => { const k = ev; while (ev < evs.length && evs[ev].at <= at) ev++; return ev > k ? geventLines(evs.slice(k, ev)) : ""; };
  if (!msgs) body = `<p class="empty">Opening your messages…</p>`;
  else if (!msgs.length && (S.outbox.some((o) => o.to === g.id) || S.pending?.to === g.id)) body = "";
  else if (!msgs.length) body = `${evsTo(Infinity)}<p class="empty" data-key="empty"><b>Say hello</b>${on && wayOf(g) === "pigeon" ? `Each message flies to everyone in ${esc(g.name)} at once: one pigeon each, over the real distance to each of them.` : "Messages to the group are end-to-end encrypted."}</p>`;
  const landed = (msgs || []).filter((m) => m.from === S.me.id && !m.flying && !m.lost && !m.waiting && !m.recalled);
  quietMeta = new Set(landed.slice(0, -1).map((m) => m.id));
  if (msgs?.length) for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i], mine = m.from === S.me.id, at = mine || m.flying || m.lost ? m.sentAt : m.deliverAt;
    if (!sameDay(at, lastAt)) { body += stampHtml(at); prevFrom = null; }
    lastAt = at;
    const lines = evsTo(at) + stampsTo(at); if (lines) { body += lines; prevFrom = null; }
    // pigeons still flying to you, one after another: one card between them
    if (recallOnly(m, g)) {
      let end = i + 1;
      while (end < msgs.length && recallOnly(msgs[end], g) && (!evs[ev] || evs[ev].at > msgs[end].sentAt) && (!stl[si] || stl[si].at > msgs[end].sentAt)) end++;
      if (end - i > 1) { body += recallRun({ name: g.name }, msgs.slice(i, end), g); lastAt = msgs[end - 1].sentAt; i = end - 1; prevFrom = null; continue; }
    }
    let j = i; while (on && j < msgs.length && inbound(msgs[j])) j++;
    if (j - i >= 2) { body += flyRun(msgs.slice(i, j), g); i = j - 1; prevFrom = null; continue; }
    const who = member(g, m.from) || { id: m.from, name: "Former member" };
    if (!mine && prevFrom !== m.from && !m.lost) body += `<div class="who" data-key="wh:${esc(m.id)}">${avatar(who, "xs")}<span>${esc(first(who.name))}</span></div>`;
    body += bubble(who, m, prevFrom !== null && prevFrom !== m.from && (mine || m.lost), g);
    if (m.instant && !m.waiting && runEnds(msgs, i)) { body += runMeta(m); prevFrom = null; continue; }
    if (!m.instant && !m.recalled) body += letterTimeHtml(m);
    prevFrom = m.from;
  }
  if (msgs?.length) body += evsTo(Infinity) + stampsTo(Infinity);
  const flying = msgs && [...msgs].reverse().find((m) => m.flying && (m.route || m.flock?.some((x) => x.route)));
  const changed = others(g).filter((p) => p.keyChanged);
  const gh = (g.ghosts || []).map((id) => member(g, id)).filter(Boolean);
  const ghostWarn = gh.length ? `<div class="warn" data-key="warn:g"><span>${gh.map((p) => esc(first(p.name))).join(" and ")} ${gh.length > 1 ? "are" : "is"} now in this group, but no one was seen adding them. If that’s unexpected, don’t send anything private and check with the group.</span></div>` : "";
  const warn = myKeyWarn() + ghostWarn + (changed.length ? `<div class="warn" data-key="warn:k"><span>${changed.map((p) => esc(first(p.name))).join(" and ")}’s security key changed. This happens when someone makes a new account or resets their password. Check before you send anything private.</span><button class="btn small" data-act="safety" data-id="${esc(changed[0].id)}">Check</button></div>` : "");
  return `<div class="navbar solid chatnav">
      <div class="nb-left">${backBtn("tab", S.backTo || "messages")}</div>
      <button class="chatwho" data-act="groupinfo" data-id="${esc(g.id)}" aria-label="${esc(g.name)}: details">${gavatar(g, "s")}<span class="wt"><span class="nm"><span>${esc(g.name)}</span>${I.chev}</span>${gchatSub(g)}</span></button>
      <div class="nb-right">${on ? wayPill(g, true) : ""}${on && flying ? nbtn("map", I.map, "Watch the pigeons", `data-id="${esc(flying.id)}"`) : ""}${nbtn("groupmenu", I.more, "More")}</div>
    </div>
    <h1 class="sr">${esc(g.name)}</h1>${warn}${(liveSoon(g.id), "")}<div class="msgs">${vanishLine(g.vanish)}${body}${typingHtml(g.id, g)}${outboxBubbles(g.id)}</div>`;
}
function vChat() {
  if (group(S.chat)) return vGroupChat(group(S.chat));
  const f = friend(S.chat);
  if (!f) return `${navbar("", { left: backBtn("tab", S.backTo || "messages"), solid: true })}<p class="empty"><b>Not in your friends</b>This person isn’t in your friends any more.</p>`;
  const msgs = S.msgs.get(f.id);
  let body = "", lastAt = 0, prevFrom = null; runN = tsN = 0;
  const on = pigeonsOn(); ltagOn = (msgs || []).some((m) => m.instant);
  const lastLanded = [...(msgs || [])].reverse().find((m) => m.from === S.me.id && !m.flying && !m.lost && !m.waiting && !m.recalled)?.id;
  // (mid-air moments, flyovers and passport lines are the pigeons'; a change of way is anyone's)
  const moms = [...(on ? [...chatMoments(msgs, f.id), ...flyLines(f)] : []), ...wayLines(f)].sort((a, b) => a.at - b.at); let mo = 0;
  const momsTo = (at) => { const h = []; while (mo < moms.length && moms[mo].at <= at) h.push(moms[mo++]); return momRun(h); };
  if (!msgs) body = `<p class="empty">Opening your messages…</p>`;
  else if (!msgs.length && (S.outbox.some((o) => o.to === f.id) || S.pending?.to === f.id)) body = "";
  else if (!msgs.length) body = `${momsTo(Infinity)}<p class="empty" data-key="empty"><b>Say hello</b>Messages to ${esc(first(f.name))} are end-to-end encrypted${on && wayOf(f) === "pigeon" ? " and fly the real distance between you" : ""}.</p>`;
  else for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i], at = m.from === S.me.id || m.flying || m.lost ? m.sentAt : m.deliverAt;
    if (!sameDay(at, lastAt)) { body += stampHtml(at); prevFrom = null; }
    lastAt = at;
    const ml = momsTo(at); if (ml) { body += ml; prevFrom = null; }
    if (recallOnly(m, null)) {
      let end = i + 1;
      while (end < msgs.length && recallOnly(msgs[end], null) && (!moms[mo] || moms[mo].at > msgs[end].sentAt)) end++;
      if (end - i > 1) { body += recallRun(f, msgs.slice(i, end), null); lastAt = msgs[end - 1].sentAt; i = end - 1; prevFrom = null; continue; }
    }
    let j = i; while (on && j < msgs.length && inbound(msgs[j])) j++;
    if (j - i >= 2) { body += flyRun(msgs.slice(i, j), null); i = j - 1; prevFrom = null; continue; }
    body += bubble(f, m, prevFrom !== null && prevFrom !== m.from);
    if (m.instant && !m.waiting && runEnds(msgs, i)) { body += runMeta(m); prevFrom = null; continue; }
    if (!m.instant && !m.recalled) body += letterTimeHtml(m);
    if (m.id === lastLanded && !m.instant) body += statusLine(m);
    prevFrom = m.from;
  }
  if (msgs?.length) body += momsTo(Infinity);
  // a pigeon in the air either way: the map button sits beside the menu
  const flying = msgs && [...msgs].reverse().find((m) => m.flying && !m.waiting && m.route);
  const warn = f.keyChanged ? `<div class="warn${wasVerified(f) ? " strong" : ""}" data-key="warn:k"><span>${wasVerified(f) ? `You verified ${esc(first(f.name))} in person, and their security key has changed since. Verify again, together, before you send anything.` : `${esc(first(f.name))}’s security key changed. This happens when they make a new account or reset their password. Compare safety numbers before you send anything private.`}</span><button class="btn small" data-act="safety" data-id="${esc(f.id)}">Check</button></div>` : "";
  return `<div class="navbar solid chatnav">
      <div class="nb-left">${backBtn("tab", S.backTo || "messages")}</div>
      <button class="chatwho" data-act="friendinfo" data-id="${esc(f.id)}" aria-label="${esc(f.name)}: details">${avatar(f, "s", true)}<span class="wt"><span class="nm"><span>${esc(first(f.name))}</span>${I.chev}</span>${chatSub(f)}</span></button>
      <div class="nb-right">${on ? wayPill(f) : ""}${on && flying ? nbtn("map", I.map, "Watch the pigeon", `data-id="${esc(flying.id)}"`) : ""}${nbtn("chatmenu", I.more, "More")}</div>
    </div>
    <h1 class="sr">Chat with ${esc(first(f.name))}</h1>${myKeyWarn()}${warn}${(liveSoon(f.id), "")}<div class="msgs">${vanishLine(f.vanish)}${body}${typingHtml(f.id)}${outboxBubbles(f.id)}</div>`;
}
function vAuth() {
  switch (S.view) {
    case "loading": return `<div class="loading">Opening Chat…</div>`;
    case "welcome": return `<div class="auth welcome night ifl-in${S.welcomed ? " again" : ""}">
        <div class="wtop ifl-top">
          <div class="wlogo ifl-logo"><span class="appicon" aria-hidden="true">${I.bird}</span></div>
          <h1 class="wtitle ifl-title" aria-label="Chat">${[..."Chat"].map((c) => `<span aria-hidden="true">${c}</span>`).join("")}</h1>
          ${S.ended ? `<p class="winvite">You’ve been signed out, as this sign-in was ended on another device or by a new password.${S.ended.waiting ? ` Sign in again and ${S.ended.waiting === 1 ? "the pigeon" : `the ${S.ended.waiting} pigeons`} waiting for signal will still go.` : ""}</p>` : ""}
          ${S.pendingAdd ? `<p class="winvite">@${esc(S.pendingAdd)} asked you to join. Sign in or make your account, and their request is ready to send.</p>` : ""}
        </div>
        ${welcomeCta()}</div>`;
    case "locpick": return `<div class="auth">${navbar("")}
        <h1 class="large">Where are you?</h1>
        <p class="sub">${pigeonsOn() ? "Pigeons fly from here, so it sets how long your messages take." : "Friends see your town and local time, and letters sent to you by pigeon fly here."} It’s rounded to about a mile, and only your friends see it.</p>
        ${S.me?.place ? `<div class="group mt">${cell({ icon: I.check, tile: "green", label: esc(S.me.place), sub: "Your location" })}</div>` : ""}
        <div class="stack locfirst"><button class="btn wide" data-act="locate">${I.loc}${S.me?.place ? "Use my location again" : "Use my location"}</button></div>
        <div class="group">
          <label class="cell has-icon"><span class="tile gray">${I.map}</span><span class="ctext"><span>Choose a city instead</span></span>${chevSm}
            <select class="overlay" data-act="city" id="city" aria-label="Choose a city">${cityOptions()}</select></label>
          ${toggleCell({ act: "onbauto", icon: I.loc, tile: "green", label: "Keep it up to date", sub: pigeonsOn() ? "While Chat is open, so pigeons find you" : "While Chat is open", on: S.onbAuto !== false })}
        </div>${ferr}
        ${S.me?.place ? `<div class="stack"><button class="btn wide plain" data-act="locdone">Continue</button></div>` : ""}</div>`;
    case "pkoffer": return `<div class="auth"><div class="hero tall"><span class="big-ico">${I.face}</span>
        <h1>Sign in faster next time</h1><p>A passkey signs you in with Face ID, Touch ID or your device’s passcode, in every app on the site. On most newer phones it can also unlock your messages if you forget your password.</p></div>${ferr}
        <div class="stack"><button class="btn wide" data-act="pkadd" data-next="done">Add a passkey</button><button class="btn wide plain" data-act="onbdone">Not now</button></div></div>`;
  }
  return "";
}
async function planWx(id) {
  const have = S.wxPlan.get(id);
  if (planBusy.has(id) || (have && now() - have.at < 20 * MIN)) return;
  planBusy.add(id);
  try { const d = await api("wx-plan?with=" + encodeURIComponent(id)); S.wxPlan.set(id, { at: now(), d }); if (S.chat === id) renderCompose(); }
  catch (_) { S.wxPlan.set(id, { at: now(), d: null }); }
  finally { planBusy.delete(id); }
}
/* ---------- the composer: one row ----------
   +, then the message with its pigeon at the start (tap it for How It Flies)
   and when it would land as the hint, then send. A line above it only when
   something stops it flying. */
let planSoon = 0, planFor = "", saidErr = "";
function renderCompose() {
  const show = S.view === "chat" && !!S.chat && !!(friend(S.chat) || group(S.chat)) && !!S.me;
  $compose.hidden = !show; if (!show) { composeH = 0; return; }
  const c = composeState(), { g, f, dumb, sched, via, kind } = c;
  const note = $(".note", $compose), btn = $(".send", $compose), pill = $(".kind", $compose);
  const cw = S.cardWait && S.cardWait.chat === S.chat ? S.cardWait.card : null;     // (a card waiting to go with it: Send to a Friend)
  // the next message goes now (a message, there at once) or by pigeon (a letter): pigeons off, always now
  const on = pigeonsOn(), quick = nextOf(S.chat) === "now";
  const has = (quick ? $ta.value : dumb ?? $ta.value).trim() || S.attach || cw;
  S.sendKind = kind;
  // (the button that switches it, pigeons on: "Now" as a pill, or a round bolt beside the pigeon; drawn again only when it changes, as this runs every second)
  const mode = $(".mode", $compose), mk = on ? (quick ? "now" : "pigeon") : "";
  mode.hidden = !on;
  if (mode.dataset.k !== mk) {
    mode.dataset.k = mk; mode.dataset.next = quick ? "now" : "pigeon"; mode.classList.toggle("round", !quick);
    mode.innerHTML = quick ? `${I.bolt}<span>Now</span>` : I.bolt;
    mode.setAttribute("aria-label", quick ? "Next message goes now: send it by pigeon instead" : "Send this one now instead");
  }
  const hatch = () => fmtDur(Math.min(...["swiftNextAt", "turboNextAt", "rocketNextAt"].map((x) => S.me[x] || Infinity)) - now());
  let stop = "", blocked = true;
  if (f.keyChanged) stop = "Check the new safety number before sending.";
  else if (quick) blocked = false;            // (a message needs no location, turn, loft or time: only the key)
  else if (S.me.lat == null && !S.me.moon) stop = "Set your location in Account before sending.";
  else if (!kind && c.moon && !g) {
    const ks = c.kinds || [], mars = ks.includes("laser"), next = fmtDur(Math.min(...ks.map((k) => S.me[k + "NextAt"] || Infinity)) - now());
    stop = mars ? `Only a laser pigeon reaches ${worldOf(S.me) === "mars" && worldOf(f) === "mars" ? "across Mars" : "Mars or comes from it"}, and your laser loft is empty. The next one hatches in ${next}.`
      : `Only a lunar pigeon reaches ${S.me.moon && f.moon ? "across the Moon" : S.me.moon ? "Earth from the Moon" : "the Moon"}, and your lunar lofts are empty. The next one hatches in ${next}.`;
  }
  else if (!kind && sched) stop = `Scheduled pigeons are swift or faster, and your lofts are empty. The next one hatches in ${hatch()}.`;
  else if (!kind && dumb != null) stop = "Dumb pigeons wait their turn.";
  else if (!kind) stop = `It isn’t your turn, and your lofts are empty. The next pigeon hatches in ${hatch()}.`;
  else if (sched && sched.at - etaMs(c, kind) < now()) stop = `Too soon for a ${KIND[kind].name.toLowerCase()} pigeon: it takes ${fmtDur(etaMs(c, kind))} to get there. Pick a later time or a faster pigeon.`;
  else blocked = false;
  if (S.err) stop = S.err;
  note.hidden = !stop; note.className = "note stop";
  if (note.textContent !== stop) note.textContent = stop;
  if (S.err && S.err !== saidErr) announce(S.err);       // (what went wrong is said once; the rest, why it can't go yet, is only shown)
  saidErr = S.err;
  // its pigeon, at the start of the message: the named one carrying it, or its kind
  // (a moment after a chat opens, the planner's times, so the hint says what How It Flies will)
  const planKey = !quick && !g && !via && !sched && kind && KIND[kind] && !SPACE_KINDS.includes(kind) && f.lat != null && S.me.lat != null && !(S.routePlan?.key === f.id + ":" + (birdFor()?.id || "") && now() - S.routePlan.at < PLAN_KEEP) ? f.id + ":" + kind : "";
  if (planKey !== planFor) { clearTimeout(planSoon); planSoon = 0; planFor = planKey; }
  if (planKey && !planSoon) planSoon = setTimeout(() => { planSoon = -1; if (S.chat === f.id && S.view === "chat") routePlanFor(f.id, kind); }, 1200);   // (-1: asked, once, until the chat or pigeon changes)
  const here = S.me.lat != null || !!S.me.moon;
  const bd = kind && kind !== "dumb" && !SPACE_KINDS.includes(kind) ? birdFor() : null, hint = !quick && kind && !f.keyChanged && here ? landHint(c, kind) : "Message";
  pill.hidden = quick || !!f.keyChanged || !here;
  pill.classList.toggle("pigeon", !quick);
  pill.disabled = dumb != null;
  const pk = JSON.stringify([kind, bd?.id, bd?.name, bd?.wear, !!sched, !!via, S.me.skin]);
  if (pill.dataset.k !== pk) {
    pill.dataset.k = pk; pill.classList.toggle("named", !!bd);
    pill.innerHTML = `${kind ? `<span class="pgw">${pg(kind, S.me.skin)}${wearOn(bd?.wear)}</span>` : `<span class="pg none" aria-hidden="true">${I.bird}</span>`}<span class="kl">${esc(!kind ? "None" : bd ? bd.name : KIND[kind].name)}</span>${sched ? I.clock : via ? I.people : ""}${I.chev}`;
  }
  pill.setAttribute("aria-label", `${kind ? `${KIND[kind].name} pigeon${bd ? `, carried by ${bd.name}` : ""}${kind === "dumb" ? "" : `. ${hint}`}` : "No pigeon can fly yet"}. How it flies`);
  if ($ta.placeholder !== hint) { $ta.placeholder = hint; if (!$ta.value) fitTa(); }
  // the weather along the way, for a pigeon about to leave now (one to one)
  const wp = $(".wxplan", $compose), plan = !quick && !g && !c.moon && !blocked && !S.err && !sched && !via && kind && kind !== "dumb" && kind !== "mystery" && kind !== "orbital" && f.lat != null && S.me.lat != null;
  if (plan) planWx(f.id);
  const adv = plan ? wxAdvice(f, kind) : null, wk = adv ? JSON.stringify([adv, kind]) : "";
  if (wp.dataset.k !== wk) { wp.dataset.k = wk; wp.hidden = !adv; wp.classList.toggle("early", !!adv?.early); wp.innerHTML = adv ? wxPlanHtml(adv, kind) : ""; }
  btn.disabled = blocked || !has || S.busy;
  btn.classList.toggle("busy", !!S.busy);               // (a spinner in it, while what you sent goes up)
  // (now: an arrow, in blue; by pigeon: the bird, in the pigeons' orange)
  const bk = quick ? "now" : "pigeon";
  if (btn.dataset.k !== bk) { btn.dataset.k = bk; btn.classList.toggle("pigeon", !quick); btn.innerHTML = quick ? I.up : I.bird; btn.setAttribute("aria-label", quick ? "Send" : "Send by pigeon"); }
  // nothing typed: the send button becomes a microphone (voice messages)
  const mic = $(".mic", $compose), showMic = !has && !blocked && voiceOK() && (quick || dumb == null);
  mic.hidden = !showMic || !!S.busy; btn.hidden = showMic && !S.busy; mic.disabled = !!S.busy;
  const ml = quick ? "Record a voice message" : "Record a voice pigeon";
  if (mic.getAttribute("aria-label") !== ml) { mic.setAttribute("aria-label", ml); $(".recbar", $compose)?.setAttribute("aria-label", quick ? "Recording a voice message" : "Recording a voice pigeon"); $(".recsend", $compose)?.setAttribute("aria-label", quick ? "Send voice message" : "Send voice pigeon"); }
  // you can always delete a /dumb that can't fly; and the box you're typing in is never switched off under you
  // (iOS puts the keyboard away the moment a focused field is disabled; Send stays off instead)
  const off = blocked && !S.err && (quick || dumb == null);
  if (!off || document.activeElement !== $ta) $ta.disabled = off;
  const rb = $(".replybar", $compose), rt = S.replyTo && S.replyTo.chat === S.chat ? S.replyTo : null;
  rb.hidden = !rt;
  if (rt && rb.dataset.for !== rt.id) {
    rb.dataset.for = rt.id;
    const ro = (S.msgs.get(S.chat) || []).find((x) => x.id === rt.id);
    rb.innerHTML = `${I.reply}<span class="rtext"><b>Replying to ${esc(chatName(rt.from, g))}</b><span>${rt.p ? (rt.p === "gif" ? "GIF" : rt.p === "voice" ? (ro?.instant || !on ? "Voice message" : "Voice pigeon") : "Photo") + (rt.t ? ": " : "") : ""}${esc(rt.t)}</span></span><button type="button" data-act="unreply" aria-label="Cancel reply">${I.x}</button>`;
  }
  if (!rt && rb.dataset.for) { rb.dataset.for = ""; rb.innerHTML = ""; }
  const a = $(".attach", $compose);
  a.hidden = !S.attach;
  if (S.attach?.voice && a.dataset.for !== S.attach.preview) {
    a.dataset.for = S.attach.preview;
    a.innerHTML = `<span class="vthumb">${I.mic}</span><span class="ainfo"><b>Voice · ${fmtClip(S.attach.ms)}</b><span class="atext">${attachText()}</span><i class="upbar" aria-hidden="true"><b></b></i></span><button type="button" data-act="unattach" aria-label="Remove voice pigeon">${I.x}</button>`;
  } else if (S.attach && a.dataset.for !== S.attach.preview) {
    a.dataset.for = S.attach.preview;
    a.innerHTML = `<img src="${S.attach.preview}" alt=""><span class="ainfo"><b>${S.attach.gif ? "GIF" : "Photo"}</b><span class="atext">${attachText()}</span><i class="upbar" aria-hidden="true"><b></b></i></span><button type="button" data-act="unattach" aria-label="Remove photo">${I.x}</button>`;
  }
  if (!S.attach && a.dataset.for) { a.dataset.for = ""; a.innerHTML = ""; }
  // a card waiting to go with what's written (from Send to a Friend), above the message box like a photo, with its ✕
  let ca = $(".cardatt", $compose);
  if (!ca) { ca = document.createElement("div"); ca.className = "cardatt"; ca.hidden = true; a.before(ca); }
  const ck = cw ? kSig(JSON.stringify(cw)) : "";
  if (ca.dataset.k !== ck) {
    ca.dataset.k = ck; ca.hidden = !cw;
    ca.innerHTML = cw ? `<span class="cthumb" aria-hidden="true">${I.share}</span><span class="ainfo"><b>${esc(cardLabel(cw))}</b><span class="atext">${esc(cw.say || "")}</span></span><button type="button" data-act="cardrm" aria-label="Remove the card">${I.x}</button>` : "";
  }
  composeGlide();
}
function filterLists() {
  const run = (list, q) => {
    const el = $(`[data-list="${list}"]`); if (!el) return;
    q = q.trim().toLowerCase();
    let count = 0;
    for (const row of el.querySelectorAll("[data-find]")) {
      row.hidden = (!!q && !row.dataset.find.includes(q)) ||
        (list==="m" && !includeChat(row.classList.contains("grow"),row.dataset.unread==="true"));
      if (!row.hidden) count++;
    }
    if (list!=="m") return;
    for (const button of $view.querySelectorAll('[data-act=chatfilter]'))
      button.setAttribute('aria-pressed',String(button.dataset.id===S.chatFilter));
    const empty=$(".ch-filter-empty",$view);
    if (empty) {
      empty.hidden=!!(count || q || S.chatFilter==='all' || !el.children.length);
      empty.textContent=empty.hidden?'':S.chatFilter==='unread'?'All caught up':S.chatFilter==='group'?'No group chats yet':'No direct chats yet';
    }
  };
  run("m", S.q); run("f", S.fq);
  if (airEl) airEl.classList.toggle("q", !!S.q.trim());
  if (S.view === "messages") searchMessages(S.q);
}
let searchSeq = 0;
async function searchMessages(q) {
  const box = $(".sres", $view); if (!box) return;
  const term = fold(q.trim()), seq = ++searchSeq;
  if (term.length < 2) { box.innerHTML = ""; return; }
  // open the kept chats first (once), so they can be searched too
  for (const [fid, d] of S.chatRaw) if (!S.msgs.has(fid) && (friend(fid) || group(fid))) await applyChat(fid, d, false).catch(() => {});
  if (seq !== searchSeq) return;
  const hits = [], seen = new Set();
  const look = (chat, m) => {
    if (!m || seen.has(m.id)) return;
    const g = group(chat);
    if (!includeChat(!!g,!!(g||friend(chat))?.unread)) return;
    seen.add(m.id);
    const p = S.plain.get(m.id); if (!p || p.bad || typeof p.t !== "string" || !p.t) return;
    const at = fold(p.t).indexOf(term); if (at < 0) return;
    hits.push({ chat, m, p, at, when: m.from === S.me.id ? m.sentAt : m.deliverAt });
  };
  for (const [chat, list] of S.msgs) for (const m of list) look(chat, m);
  for (const f of S.friends) look(f.id, f.last);
  for (const g of S.groups) look(g.id, g.last);
  hits.sort((a, b) => b.when - a.when);
  const snip = (t, at) => {
    const a = Math.max(0, at - 28), b2 = Math.min(t.length, at + term.length + 60);
    return `${a ? "…" : ""}${esc(t.slice(a, at))}<mark>${esc(t.slice(at, at + term.length))}</mark>${esc(t.slice(at + term.length, b2))}${b2 < t.length ? "…" : ""}`;
  };
  const rows = hits.slice(0, 40).map(({ chat, m, p, at }) => {
    const g = group(chat), f = friend(chat), who = g ? gavatar(g, "s") : avatar(f || { name: "?" }, "s");
    const by = m.from === S.me.id ? "You" : g ? first(member(g, m.from)?.name || "Someone") : "";
    return `<button type="button" class="srow" data-act="searchopen" data-id="${esc(chat)}" data-m="${esc(m.id)}">${who}
      <span class="stext"><span class="stop"><b class="one">${esc(g ? g.name : first(f?.name || "Someone"))}</b><time>${fmtListTime(m.from === S.me.id ? m.sentAt : m.deliverAt)}</time></span>
      <span class="sbody">${by ? `<span class="sby">${esc(by)}: </span>` : ""}${snip(p.t.replace(/\s+/g, " "), fold(p.t.replace(/\s+/g, " ")).indexOf(term))}</span></span></button>`;
  }).join("");
  box.innerHTML = hits.length ? `<div class="ghead">Messages${hits.length > 40 ? " · newest 40" : ""}</div><div class="group">${rows}</div>`
    : `<p class="snone">No messages on this phone match “${esc(q.trim())}”.</p>`;
}
/* ---------- later.js: what's only needed after the first screen ----------
   Every sheet (renderSheet, drawSheet), the maps, a pigeon's flight card and Look Up, the share pictures and the
   passport, Send to a Friend, and the taps, fields and forms only those have (sheetClick, sheetInput, sheetSubmit), are
   in later.js: loaded the first time one is wanted, and at the first quiet moment once Chat is up (start), so a tap
   seldom waits for it and Chat's worker has a copy for opening with no signal. It imports nothing of this file: load()
   is given what it uses of it (laterKit), and hands back what this file calls of it (LATER). */
let LATER = null, laterP = null;
function later() {
  return (laterP ||= import("./later.js").then((m) => (LATER = m.load(laterKit())), (err) => { laterP = null; throw err; }));
}
// (one of later.js's, called from here: at once once it's here, else as soon as it is)
function viaLater(name) { return (...a) => (LATER ? LATER[name](...a) : later().then((L) => L[name](...a))); }
// (at the first quiet moment: the screen's up, and nothing's waiting on the network for it)
const laterSoon = () => { const go = () => later().catch(() => {}); window.requestIdleCallback ? requestIdleCallback(go, { timeout: 4000 }) : setTimeout(go, 1500); };
let sheetWaits = false;
function laterKit() {
  return {
    $, $compose, $layer, $ta, $tabbar, $view, BIRD, CHEER_EACH, DAY, DOW, DOW_LONG, ENGINE, HOUR, I, KIND, KINDS,
    LOCK_AFTER, MIN, MON, MY_TZ, NEW_HOME, NO_SIGNAL, OPENED_KEY, PAID, ROUTES, S, SHEET_IN_MS, SHEET_ON_MS,
    SHEET_SLIDE_MS, SKINS, SPACE_KINDS, STILL, STREAK_MIN, THEMES, WAIT_KEY, WEAR, WX, accountPage, airTime, api,
    appOrigin, asSent, atShort, atTime, avatar, backStep, base, birdFor, birdReady, busyBtn, cardLinks, cell, chatKm,
    chatOf, chatRp, cheerable, chevSm, cityOptions, clockIn, clockSay, closePop, closeTop, composeState, cssVar,
    defaultNext, digestMsg, doAct, dropRef, dtf, durPad, durShort, endFor, esc, etaMs, ferr, first, fitOffer, fitTa,
    flightMs, flockCount, fmtDate, fmtDur, fmtLand, fmtMiles, fmtSeen, fmtShort, fmtTime, focusTitle, freeze, friend,
    gavatar, go, group, haptic, hapticsOn, haversineKm, hubParent, isIOS, isOnline, isVerified, keepAdd, keepGlides,
    keepIn, keepSay, keepTheme, keyId, keyOfCard, kindOf, kindPlans, kindsFor, landHint, linkActs, loadChat,
    lockPrefs, look, member, memberKm, moonChat, moonOf, myLink, mySpeed, newsRow, noRef, noShipOn, noteRp, now,
    nowFor, nowHad, nowVal, ofRp, onceAgain, onceMissed, onceP, openAccount, openActions, openFlightLog, openMenu,
    opened, orLand, others, overWhere, pad2, pairFor, partsOf, passkeysSupported, personById, pg, pgm, picGone,
    pigeonsOn, plannedMs, pmDay, pmName, pmSeal, pushState, render, renderCompose, replyUnsure, root, routePlanFor,
    routeStyle, sameDay, savePins, saveTheme, schedFor, schedKind, setAttach, setAutoLocation, setEmailNotify,
    setLockPrefs, setNotify, shapesLoad, shareRef, shareable, showErr, skyRoutes, spaceMs, standalone, stopLocWatch,
    streakLeft, streakOf, streakRisk, switchKey, switchStates, sync, syncInert, theme, themeFade, timeBody, toast,
    toggleCell, trustNewKey, trustedPub, vanishSay, walletData, wasVerified, wayOf, wearOn, whereOnEarth, whoCls,
    whoDots, whoOrder, whoState, withFresh, worldOf, wxAdvice, wxSay, zoomed,
    get sheetFrom() { return sheetFrom; }, set sheetFrom(v) { sheetFrom = v; },
    get lastTap() { return lastTap; },
    get SHAPES() { return SHAPES; },
    get onceOpen() { return onceOpen; }, set onceOpen(v) { onceOpen = v; },
    get shareUrls() { return shareUrls; }
  };
}
function onInput(e) {
  if (e.target.id === "add-h" || e.target.id === "gif-q") return LATER?.sheetInput(e);    // (fields only later.js's sheets have)
  if (e.target.id === "f-sendwords" && S.sheet?.type === "send") { S.sheet.words = e.target.value.slice(0, 500); S.sheet.edited = true; return; }
  if (e.target.id === "f-askwords" && S.sheet?.type === "askback") { S.sheet.words = e.target.value.slice(0, 500); return; }
  if (e.target.id === "msearch") { S.q = e.target.value; filterLists(); }
  if (e.target.id === "fsearch") { S.fq = e.target.value; filterLists(); }
}
// Focus, for anyone moving through the app by keyboard or VoiceOver: a new screen starts at its title, and a sheet
// that closes hands focus back to the row or button it was opened from (or, that gone, the screen's title)
let lastTap = null, sheetFrom = null;
// what's under a sheet, or under a menu or question, can't be reached by Tab or Switch Control (as aria-modal says).
// (A menu opened with a tap while you're typing leaves the message box be, so the keyboard stays up under it.)
function syncInert() {
  if (!$view) return;
  const pop = !!$pop.querySelector(".menu-pop:not(.closing), .asheet:not(.closing)");
  const sheet = !!S.sheet && !!$layer.querySelector(".sheet:not(.closing), .viewer:not(.closing)");
  $view.inert = $tabbar.inert = sheet || pop;
  $compose.inert = sheet || (pop && !$compose.contains(document.activeElement));
  $layer.inert = pop;
  backStep();                    // (Android's Back: a step of history for each, while there's anything to close)
}
// Draws S.sheet, or puts the last one away: later.js's renderSheet. Asked for before later.js is here, the sheet's drawn
// as soon as it is; with no signal and no copy of it kept, it can't open, and says so
function renderSheet(refresh) {
  if (LATER) return LATER.renderSheet(refresh);
  // (none asked for, and none drawn yet: as its renderSheet does with none to put away)
  if (!S.sheet) { syncInert(); root().classList.remove("sheeted"); $layer.innerHTML = ""; return; }
  if (sheetWaits) return;
  sheetWaits = true;
  later().then(() => { sheetWaits = false; LATER.renderSheet(); }, () => {
    sheetWaits = false;
    const s = S.sheet; if (!s) return;
    S.sheet = null; if (s.resolve && !s.done) s.resolve(s.type === "reauth" ? false : null);
    toast(NO_SIGNAL);
  });
}
// (only ever a map sheet's, so later.js's: nothing to tick till it's here)
const tickMap = (every) => LATER?.tickMap(every);
/* ---------- In the air: every pigeon flying to or from you, at the top of Messages ----------
   One element that outlives re-renders (the list is redrawn on every sync), so
   cards keep their place, their scroll and their animations. Cards spring in,
   the pigeon on each track flaps along it, and on landing it hops onto a tick
   and the card folds away. */
let airEl = null, airQuiet = false, airSoon = 0;
function airMount() {
  const slot = $(".airslot", $view); if (!slot) return;
  if (!airEl) {
    airEl = document.createElement("section");
    airEl.className = "air"; airEl.setAttribute("aria-label", "Pigeons in the air");
    airEl.innerHTML = `<div class="airin"><div class="airhead"><b>In the air<span class="airn"></span></b><span class="airnext"></span></div><div class="rail" role="group" aria-label="Pigeons in the air"></div></div>`;
    // the pigeons already up are simply there when the list first draws: the
    // strip doesn't grow open under it, and the cards don't fly in
    airQuiet = true; airSync(); airQuiet = false;
  }
  const rail = $(".rail", airEl), x = rail.scrollLeft;
  slot.replaceWith(airEl);
  rail.scrollLeft = x;
  airSync();
  if (!S.skiesAt || Date.now() - S.skiesAt > 20e3) loadSkies();
}
function airCard(r) {
  const el = document.createElement("button");
  el.type = "button"; el.className = `acard k-${kindOf(r)}${r.out ? " mine" : ""}`;
  el.dataset.act = "airopen"; el.dataset.id = r.chat; el.dataset.m = String(r.id).split(":")[0]; el.dataset.k = airKey(r);
  el.innerHTML = `<span class="awho">${r.g && !r.who ? gavatar(r.g, "xs") : avatar(r.who || { name: "?" }, "xs")}<span class="one"></span></span>
    <span class="aeta"><span class="acd">${airTime(r.deliverAt - now())}</span><span class="aok">${I.check}Landed</span></span>
    <span class="atrack"><i></i><span class="abird">${I.bird}</span></span>
    <span class="asub"></span>`;
  return airFill(el, r);
}
function airGroupCard(m) {
  const el = document.createElement("button");
  el.type = "button"; el.className = `acard grp${m.out ? " mine" : ""}`;
  el.dataset.act = "airopen"; el.dataset.id = m.g.id; el.dataset.m = ""; el.dataset.k = m.k;
  el.innerHTML = `<span class="awho">${gavatar(m.g, "xs")}<span class="one"></span></span>
    <span class="aeta"><span class="acd"></span><span class="aok">${I.check}Landed</span></span>
    <span class="atrack dots"></span>
    <span class="asub"></span>`;
  el._pts = [];
  return airGroupFill(el, m);
}
// bring the cards in line with what's in the air
function airSync() {
  if (!airEl || S.view !== "messages") return;
  const rail = $(".rail", airEl), list = airModels();
  const want = new Map(list.map((m) => [m.k, m])), have = new Map([...rail.children].map((c) => [c.dataset.k, c]));
  // gone from the sky: landed (early too, cheered on or with the wind behind it), or called back or lost, when it drops
  // away; which, its message says (the time only when it isn't on this phone)
  for (const [k, c] of have) if (!want.has(k) && !c.classList.contains("landed") && !c.classList.contains("out")) {
    const x = friend(c.dataset.id) || group(c.dataset.id), m = x?.last?.id === c.dataset.m ? x.last : (S.msgs.get(c.dataset.id) || []).find((y) => y.id === c.dataset.m);
    if (c._pts ? c._pts.every((p) => p.lost || p.at <= now()) && c._pts.some((p) => !p.lost) : m ? !m.lost && !m.recalled : +c.dataset.at <= now()) airLand(c); else { c.classList.add("lost"); airFold(c, 700); }
  }
  const atStart = rail.scrollLeft < 8;
  let i = 0;
  for (const m of list) {
    if (have.has(m.k)) { const c = have.get(m.k); if (!c.classList.contains("landed") && !c.classList.contains("out")) m.g ? airGroupFill(c, m) : airFill(c, m.r); continue; }
    if (m.g ? m.pts.every((p) => p.at <= now()) : m.at <= now()) continue;    // landed before we saw it
    const c = m.g ? airGroupCard(m) : airCard(m.r);
    c.style.setProperty("--i", i++);
    if (!airQuiet) {
      c.classList.add("enter");
      c.addEventListener("animationend", (e) => { if (e.animationName === "acard-in") c.classList.remove("enter"); });
    }
    // keep them in landing order
    const after = [...rail.children].find((x) => +x.dataset.at > m.at && !x.classList.contains("out"));
    rail.insertBefore(c, after || null);
  }
  if (atStart && i) rail.scrollLeft = 0;        // (scroll snapping would hold on to the card that was first)
  airTick();
}
function airLand(c) {
  if (c.classList.contains("landed")) return;
  c.classList.add("landed"); c.classList.remove("soon");
  setTimeout(() => c.classList.add("settled"), 1050);   // played once: a re-render mustn’t replay it
  if (S.view === "messages" && !document.hidden) haptic("success");
  airFold(c, 1900);
  setTimeout(() => sync(), 1150);                // the chat below shows what landed (once the tick has played)
}
function airFold(c, after) {
  setTimeout(() => {
    c.style.setProperty("--w", c.offsetWidth + "px");
    c.classList.add("out");
    setTimeout(() => { c.remove(); airTick(); }, 520);
  }, after);
}
// once a second: the countdowns, the pigeons along their tracks, and landings
function airTick() {
  if (!airEl) return;
  const t = now(), cards = [...$(".rail", airEl).children], flying = cards.filter((c) => !c.classList.contains("landed") && !c.classList.contains("out") && !c.classList.contains("lost"));
  let n = 0;
  for (const c of cards) {
    if (c._pts) {                                 // a group
      if (c.classList.contains("landed") || c.classList.contains("lost") || c.classList.contains("out")) continue;
      const g = airDots(c, t);
      const up = g.n - g.done - g.lost, gone = g.lost ? ` · ${g.lost} ${g.back ? "called back" : "lost"}` : "";
      $(".asub", c).textContent = `${g.done} of ${g.n} landed${gone}`;
      c.setAttribute("aria-label", `${$(".awho .one", c).textContent}: ${up} pigeon${up === 1 ? "" : "s"} in the air, ${g.done} landed${g.lost ? `, ${g.lost} ${g.back ? "called back" : "lost"}` : ""}. Open the chat.`);
      if (g.next === Infinity) { if (g.done) airLand(c); else { c.classList.add("lost"); airFold(c, 700); } continue; }
      n += up; c.dataset.at = g.next;
      $(".acd", c).textContent = airTime(g.next - t);
      c.classList.toggle("soon", g.next - t < 10 * MIN);
      continue;
    }
    const at = +c.dataset.at, from = +c.dataset.from, f = Math.min(1, Math.max(0, (t - from) / Math.max(1, at - from)));
    // (moved only by as much as shows, a thousandth of the track: on a long flight that's every few seconds or more,
    // rather than a fresh second-long glide, and a redraw, every second for each card)
    const fv = f.toFixed(3); if (c._f !== fv) { c._f = fv; c.style.setProperty("--f", fv); }
    if (c.classList.contains("landed") || c.classList.contains("lost")) continue;
    if (at <= t) { airLand(c); continue; }
    n++;
    $(".acd", c).textContent = airTime(at - t);
    if (c._space) { const sub = $(".asub", c), v = spaceSub(c._space, from, at); if (sub.textContent !== v) sub.lastChild ? (sub.lastChild.textContent = v) : (sub.textContent = v); }
    c.classList.toggle("soon", at - t < 10 * MIN);
    c.classList.toggle("final", at - t < MIN);
  }
  airOrder($(".rail", airEl));
  const next = flying.map((c) => +c.dataset.at).filter((x) => x > t).sort((a, b) => a - b)[0];
  clearTimeout(airSoon); if (next && next - t < 1500) airSoon = setTimeout(airTick, next - t + 20);    // (it lands on the dot, not up to a second after "0:00")
  airEl.classList.toggle("has", cards.length > 0);
  $(".airn", airEl).textContent = n ? ` · ${n}` : "";
  $(".airnext", airEl).textContent = next ? (cards.length > 1 ? `Next lands in ${airTime(next - t)}` : "") : cards.length ? "Landed" : "";
}

// The Skies: every pigeon in the air to or from you, from every chat.
let skiesLoading = null;
function loadSkies() { return (skiesLoading ||= loadSkies1().finally(() => { skiesLoading = null; })); }
async function loadSkies1() {
  try {
    const first = !S.skiesAt; S.skies = await api("skies"); S.skiesAt = Date.now(); if (S.sheet?.id === "skies") tickMap();
    // (the first, just after the list first showed: the strip is simply there, open, its cards still)
    if (first && airEl && performance.now() - (S.listAt || 0) < 800) { airQuiet = true; airEl.classList.add("still"); airSync(); void airEl.offsetWidth; airEl.classList.remove("still"); airQuiet = false; }
    else airSync();
  }
  catch (err) { if (!S.skies && !err.offline) toast(esc(err.message)); S.skiesAt = Date.now(); }        // (tried: not again at once, and no banner on every redraw)
}
function openLook(id) {
  // (an iPhone asks before it shares its compass, and only from a tap: this one)
  const ask = typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function";
  const go = () => { S.sheet = { type: "lookup", id, chat: S.chat }; renderSheet(); };
  if (!ask) return go();
  DeviceOrientationEvent.requestPermission().then((r) => { look.denied = r !== "granted"; go(); }, () => { look.denied = true; go(); });
}
function live() {
  if (document.hidden) return;                       // nothing to see: nothing to redraw
  const r = root();
  r.querySelectorAll("[data-eta]").forEach((e) => { const v = fmtDur(+e.dataset.eta - now()); if (e.textContent !== v) e.textContent = v; });
  r.querySelectorAll("[data-clock]").forEach((e) => { const c = clockIn(now(), e.dataset.clock); if (e.textContent !== c) e.textContent = c; });
  setProgress(r);
  if (S.view === "messages") airTick();
  if (S.view === "chat") renderCompose();
  tickMap();
}

/* ---------- menus, action sheets and banners ---------- */
// iOS-style context menu anchored to a button. items: {label, sub, icon, act, id, destructive}
function openMenu(anchor, items, head = "") {
  haptic("tick");
  clearTimeout(popTimer);
  const box = root().getBoundingClientRect(), a = anchor.getBoundingClientRect();
  const up = a.top - box.top > box.height * 0.55;
  const right = a.left + a.width / 2 > box.left + box.width / 2;
  $pop.innerHTML = `<div class="menu-scrim" data-act="closepop"></div>
    <div class="menu-pop" role="menu">${head}${items.map((it) =>
      `<button class="mi${it.destructive ? " destructive" : ""}${it.sub ? " two" : ""}" role="menuitem" data-act="${it.act}"${it.id ? ` data-id="${esc(it.id)}"` : ""}><span>${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span>${it.icon || ""}</button>`).join("")}</div>`;
  const m = $(".menu-pop", $pop);
  // (beside the letter, on the side with room for the whole menu: a tall letter, a card in it, can leave room on
  // neither, and then the menu sits over the letter, held inside the screen, rather than running off its foot)
  const cs = getComputedStyle(root()), lo = box.top + (parseFloat(cs.paddingTop) || 0) + 8, hi = box.bottom - 12, h = m.offsetHeight;
  const below = hi - a.bottom - 6 >= h, above = a.top - 6 - lo >= h;
  const side = up ? (above ? "up" : below ? "down" : "over") : below ? "down" : above ? "up" : "over";
  if (side === "up") m.style.bottom = `${box.bottom - a.top + 6}px`;
  else if (side === "down") m.style.top = `${a.bottom - box.top + 6}px`;
  else { m.style.top = `${Math.max(lo, Math.min(hi - h, a.top + (a.height - h) / 2)) - box.top}px`; if (h > hi - lo) { m.style.maxHeight = `${hi - lo}px`; m.style.overflowY = "auto"; } }
  if (right) m.style.right = `${Math.max(8, box.right - a.right)}px`; else m.style.left = `${Math.max(8, a.left - box.left)}px`;
  m.style.setProperty("--origin", `${side === "up" ? "bottom" : side === "down" ? "top" : "center"} ${right ? "right" : "left"}`);
  popOpened($(".mi", m)); syncInert();
}
function openActions({ title, message, actions }) {
  clearTimeout(popTimer);
  $pop.innerHTML = `<div class="scrim" data-act="closepop"></div><div class="asheet" role="dialog" aria-modal="true" aria-label="${esc(title || "Confirm")}">
    <div class="grp">${title || message ? `<div class="msg" tabindex="-1">${title ? `<b>${esc(title)}</b>` : ""}${esc(message || "")}</div>` : ""}${actions.map((x) =>
      `<button class="ab${x.destructive ? " destructive" : ""}" data-act="${x.act}"${x.id ? ` data-id="${esc(x.id)}"` : ""}>${esc(x.label)}</button>`).join("")}</div>
    <button class="cancel" data-act="closepop">Cancel</button></div>`;
  popOpened($(".asheet .ab", $pop), $(".asheet .msg", $pop)); syncInert();
}
let popTimer = 0, popFrom = null, keyAt = -1e9;
// For a keyboard or VoiceOver: a menu or question opened with Enter or Space starts on its first choice, Up and Down
// (Home, End) move through them, and once it's closed (Escape, or a choice made) focus goes back to what opened it.
// Opened with a tap (VoiceOver's double tap is one), focus goes to it all the same, to the question first if it asks
// one, as what's behind is out of reach now: only the message box keeps it, so the keyboard stays up under a menu
document.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") keyAt = performance.now(); }, true);
document.addEventListener("pointerdown", () => { keyAt = -1e9; }, true);
function popOpened(first, lead) {
  const a = document.activeElement;
  if (a && a !== document.body && !$pop.contains(a)) popFrom = a;
  if (!$pop._keys) { $pop._keys = 1; $pop.addEventListener("keydown", popKeys); }
  if (performance.now() - keyAt < 600) first?.focus({ preventScroll: true });
  else if (!inField(a)) (lead || first)?.focus({ preventScroll: true });
}
function closePop() {
  if (!$pop || !$pop.firstElementChild) return;
  const live = $pop.querySelectorAll(".menu-pop:not(.closing), .asheet:not(.closing)");
  if (!live.length) return;
  // (from wherever it had got to, if it's still coming in; taken away once its exit has played: styles.css .asheet.closing)
  $pop.querySelectorAll(".menu-pop, .asheet, .scrim, .menu-scrim, .lifted").forEach((e) => { freeze(e); e.classList.add("closing"); });
  syncInert();
  clearTimeout(popTimer); popTimer = setTimeout(() => {
    // (focus that's fallen to the page is lost too: what opened it was made inert under it, and let it go. Not for a
    // field, though, whose keyboard has gone: that doesn't come back up unasked)
    const f = popFrom, a = document.activeElement, lost = $pop.contains(a) || ((!a || a === document.body) && !inField(f)); popFrom = null;
    $pop.innerHTML = "";
    if (lost && f?.isConnected) f.focus({ preventScroll: true });
  }, STILL.matches ? 220 : 320);
}
async function onClick(e) {
  const t = e.target.closest("[data-act]");
  if (!t) return;
  if (!t.closest(".layer, .poplayer")) lastTap = { act: t.dataset.act, id: t.dataset.id };     // (what a sheet opened from it gives focus back to)
  if (ONCE_ACTS.has(t.dataset.act)) {
    const key = `${t.dataset.act}:${t.dataset.id || ""}`;
    if (acting.has(key)) return;
    acting.add(key);
    try { return await onClick1(e, t); } finally { acting.delete(key); }
  }
  return onClick1(e, t);
}
async function onClick1(e, t) {
  const id = t.dataset.id;
  const inPop = !!t.closest(".poplayer") && t.dataset.act !== "closepop";
  if (inPop) closePop();
  if (t.getAttribute("role") === "switch" || t.dataset.act === "pigeon" || t.dataset.act === "schedpick" || t.dataset.act === "viapick") haptic("tick");
  switch (t.dataset.act) {
    case "tab": return go(id);
    // (at the hub: Chat's settings, opened from You, go back to it)
    case "hubyou": return location.assign("/#you");
    case "signinnotnow": { const to = S.notNow; S.notNow = null; return to && location.replace(to); }
    // Search, beside the tabs: Friends' search where you're on Friends, else Messages' (within the tap, so the keyboard comes)
    case "chatfilter": {
      if (chatFilters.some(([key])=>key===id)) { S.chatFilter=id; filterLists(); }
      return;
    }
    case "tabsearch": {
      if (S.view !== "friends" && S.view !== "messages") go("messages");
      const f = $(S.view === "friends" ? "#fsearch" : "#msearch", $view);
      if (!f) return toast(S.view === "friends" ? "No friends to search yet." : "No messages to search yet.");
      f.scrollIntoView({ block: "center", behavior: STILL.matches ? "auto" : "smooth" }); f.focus({ preventScroll: true });
      return;
    }
    case "youmenu": return youMenu(t);
    case "to": return go(id);
    case "open":
      if (holding() && Date.now() - heldAt < 800 && !inPop) return;   // the end of a hold, not a tap
      return go("chat", id);
    case "shareflight": return openShare(id || t.dataset.id);
    case "birds": S.sheet = { type: "birds" }; return renderSheet();
    case "feathers": return openFeathers();
    case "newsall": S.sheet = { type: "news" }; renderSheet(); return loadNews(true);
    case "loft": return openLoft(id);
    case "seasonhide": case "seasontry": { const s = seasonNow(); try { if (s) localStorage.setItem("inflight-season", s.key); } catch (_) {} render(); if (t.dataset.act === "seasontry") { haptic("tick"); return openFlightLog("skins"); } return; }
    case "bird": S.sheet = { type: "bird", id }; return renderSheet();
    case "momrun": {
      const box = t.closest(".momrun"), list = box?.querySelector(".momlist"); if (!list) return;
      const open = !momOpen.has(id); open ? momOpen.add(id) : momOpen.delete(id);
      haptic(); box.classList.toggle("open", open); t.setAttribute("aria-expanded", open); list.hidden = !open;
      box.classList.toggle("unfold", open); if (open) setTimeout(() => box.classList.remove("unfold"), 600);
      return;
    }
    case "wave": {
      const chat = S.chat, x = (S.fly.get(chat) || []).find((y) => y.id === id && !y.mine); if (!x || x.waved) return;
      t.disabled = true;
      try {
        const r = await api("wave", { method: "POST", body: { id } });
        haptic("success"); x.waved = r.waved; wavedNow = id; setTimeout(() => { if (wavedNow === id) wavedNow = null; }, 1500);
        if (S.chat === chat) render();
        toast(`You waved. ${esc(first(friend(chat)?.name || "They"))} will see it.`);
      } catch (err) { toast(esc(err.message)); t.disabled = false; }
      return;
    }
    case "lookup": return openLook(id);
    case "rowread": {
      const g = group(id), f = friend(id);
      if (g) { g.unread = 0; api("group-read", { method: "POST", body: { id } }).catch(() => {}); }
      else if (f) { f.unread = 0; api("read", { method: "POST", body: { with: id } }).catch(() => {}); }
      return render();
    }
    case "rowmute": {
      const g = group(id); if (!g) return;
      const on = !g.muted; g.muted = on; toast(on ? `${esc(g.name)} is muted.` : `${esc(g.name)} is unmuted.`);
      try { await api("group-mute", { method: "POST", body: { id, muted: on } }); }
      catch (err) { g.muted = !on; toast(esc(err.message)); }
      return;
    }
    case "newmsg": S.sheet = { type: "newmsg" }; return renderSheet();
    case "newgroup": S.sheet = { type: "newgroup", pick: new Set() }; renderSheet(); setTimeout(() => $("#f-gname", $layer)?.focus(), SHEET_SLIDE_MS); return;     // (once it's up: the keyboard doesn't rise while it slides)
    case "groupadd": S.sheet = { type: "groupadd", id: id || S.sheet?.id, pick: new Set() }; return renderSheet();
    case "groupinfo": S.sheet = { type: "groupinfo", id: id || S.sheet?.id || S.chat }; return renderSheet();
    case "groupmenu": {
      const g = group(S.chat); if (!g) return;
      return openMenu(t, [
        { label: "Group Info", icon: I.info, act: "groupinfo", id: g.id },
        { label: "Add People", icon: I.addp, act: "groupadd", id: g.id },
        { label: "Leave Group", icon: I.minusp, act: "groupleaveask", id: g.id, destructive: true },
      ]);
    }
    case "trustm": return trustNewKey(id);
    case "grouprename": S.sheet = { type: "grouprename", id }; return renderSheet();
    case "flightlog": return openFlightLog();
    case "passport": haptic("tick"); return openPassport(id || null);
    case "requests": S.sheet = { type: "requests" }; return renderSheet();
    case "addfriend": S.sheet = { type: "addfriend" }; return renderSheet();
    case "friendinfo": S.sheet = { type: "friendinfo", id: id || S.chat }; return renderSheet();
    case "close":
      if (S.sheet?.type === "askpw") S.sheet.resolve(null);
      // (a card another app sent, not sent from the sheet: it waits above the next chat's message box, as its words did)
      // (the engine's sheet: put away, the card left as it was; Chats' own, opened from another page of the hub: back there)
      if (S.sheet?.type === "send" && S.sheet.engine && !S.sheet.busy) { const en = S.sheet.engine; en.done?.({ ok: false, why: "closed" }); hubParent()?.closed?.(); S.sheet = null; renderSheet(); return; }
      if (S.sheet?.type === "send" && S.sheet.back && !S.sheet.busy) { const b = S.sheet.back; S.sheet = null; renderSheet(); return location.replace(b); }
      if (S.sheet?.type === "send" && S.sheet.link && !S.sheet.busy) { const w = S.sheet.edited ? S.sheet.words.trim() : S.sheet.base; S.cardWait = { chat: null, card: S.sheet.card }; S.share = w && w !== S.sheet.card.say ? w : null; }
      if (S.sheet?.type === "reauth") { const r = S.sheet.resolve; S.sheet = S.sheet.back || null; renderSheet(); return r(false); }
      S.sheet = null; return renderSheet();
    case "closepop": return closePop();
    case "submit": return $("#" + id, $layer)?.requestSubmit();
    case "map": S.sheet = { type: "map", id }; return renderSheet();
    case "skies": S.sheet = { type: "map", id: "skies" }; renderSheet(); return loadSkies();
    case "airopen": haptic("tick"); S.mapNext = t.dataset.m; return go("chat", id);
    case "msgmenu": return openReactMenu(t, id);
    case "cardfwd": return cardFwd(id);
    case "cardrm": S.cardWait = null; return renderCompose();
    case "link": return;                 // (a link in a message: the browser opens it, and the message's menu doesn't)
    case "openlink": { const u = linksIn(id)[0]; if (u) window.open(u, "_blank", "noopener,noreferrer"); return; }
    case "react": return sendReact(id, t.dataset.e);
    case "reply": {
      const m = (S.msgs.get(S.chat) || []).find((x) => x.id === id), p = m && S.plain.get(id); if (!p) return;
      S.replyTo = { chat: S.chat, id, from: m.from, t: String(p.t || "").replace(/\s+/g, " ").slice(0, 90), p: p.v ? "voice" : p.p ? (p.p.m === "image/gif" ? "gif" : "photo") : "" };
      renderCompose(); $ta.focus(); return;
    }
    case "unreply": S.replyTo = null; return renderCompose();
    case "copymsg": {     // (the words are copied, not the page: copying is otherwise kept to the fields)
      const t = S.plain.get(id)?.t; if (typeof t !== "string" || !t) return;
      try { await navigator.clipboard.writeText(t); haptic("tick"); toast("Copied."); } catch (_) { toast("Couldn’t copy that here."); }
      return;
    }
    case "tonew": $view.scrollTo({ top: $view.scrollHeight, behavior: STILL.matches ? "auto" : "smooth" }); return newPill(false);
    case "searchopen": {
      const mid = t.dataset.m; S.q = ""; go("chat", id);
      const jump = () => { const el = $(`[data-mid="${CSS.escape(mid)}"]`, $view); if (!el) return false; S.stick = false; el.scrollIntoView({ block: "center" }); flashMsg(el, mid); return true; };
      if (!jump()) { let n = 0; const iv = setInterval(() => { if (jump() || ++n > 30) clearInterval(iv); }, 150); }
      return;
    }
    case "jumpto": {
      const el = $(`[data-mid="${CSS.escape(id)}"]`, $view); if (!el) return;
      el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      flashMsg(el, id); return;
    }
    case "applock": {
      if (lockPrefs()) { setLockPrefs(null); haptic("tick"); toast("Chat won’t lock."); render(); return renderSheet(); }
      if (!S.passkeys?.length) { toast("Add a passkey first: it’s what unlocks Chat."); S.sheet = { type: "passkeys" }; return renderSheet(); }
      try { await lockCheck(); } catch (_) { return toast("Couldn’t check it’s you, so Chat won’t lock yet."); }
      setLockPrefs({ on: true, after: 0 }); haptic("success"); toast("Chat locks when you leave it."); render(); return renderSheet();
    }
    case "unlock": return unlock();
    case "lockout": return openActions({ message: "Sign out of Chat on this phone? You’ll need your password or a passkey to sign in again.", actions: [{ label: "Sign Out", act: "signoutgo", destructive: true }] });
    case "recstart": return recStart();
    case "reccancel": return recStop(false);
    case "recsend": return recStop(true);
    case "vplay": return voicePlay(id);
    case "outmenu": {
      const o = S.outbox.find((x) => x.id === id); if (!o) return;
      return openMenu(t, [{ label: o.err ? "Try Again" : "Send Now", icon: I.up, act: "outretry", id }, { label: "Delete", icon: I.trash, act: "outdel", id, destructive: true }]);
    }
    case "outretry": {
      closePop(); const o = S.outbox.find((x) => x.id === id);
      if (o) {
        try { if (o.err) await outboxRetry(o); o.err = null; }
        catch (e) { o.err = e.message || "This pigeon couldn’t be sealed again. Delete it and send it again."; await outboxSave(); return render(); }
        await outboxSave(); render();
      }
      return outboxFlush(true);
    }
    case "outdel": { closePop(); S.outbox = S.outbox.filter((x) => x.id !== id); await outboxSave(); haptic("tick"); return render(); }
    case "whohas": haptic("tick"); S.sheet = { type: "whohas", id }; return renderSheet();
    case "flymenu": {
      const m = (S.msgs.get(S.chat) || []).find((x) => x.id === id); if (!m || !m.flying) return;
      if (m.waiting) return openMenu(t, [{ label: "Cancel Pigeon", sub: `${m.bird ? `${m.bird.name} · ` : ""}takes off in ${fmtDur(m.sentAt - now())}`, icon: I.x, act: "recallask", id, destructive: true }]);
      const lunar = !!moonOf(m), onMap = lunar || m.route || m.flock?.some((x) => x.route), c = lunar ? { can: false } : cheerable(m);
      return openMenu(t, [...(onMap ? [{ label: lunar ? "Watch Its Trip" : "Watch on Map", sub: flySub(m), icon: lunar ? I.moon : I.map, act: "map", id }] : []),
        ...(c.can ? [{ label: `Cheer ${c.them ? "Them" : "It"} On`, sub: `${c.them ? "They land" : "It lands"} a little sooner${c.left < CHEER_EACH ? ` · ${c.left} left` : ""}`, icon: I.wind, act: "cheer", id }] : []),
        { label: "Call It Back", icon: I.homing, act: "recallask", id, destructive: true }]);
    }
    case "file-download": return downloadAttachment(id);
    case "view": S.sheet = { type: "view", id }; return renderSheet();
    case "chatmenu": {
      const f = friend(S.chat); if (!f) return;
      return openMenu(t, [
        { label: "Contact Info", icon: I.info, act: "friendinfo", id: f.id },
        { label: "Safety Number", icon: I.shield, act: "safety", id: f.id },
        { label: "Remove Friend", icon: I.minusp, act: "unfriendask", id: f.id, destructive: true },
        { label: "Block", icon: I.block, act: "blockask", id: f.id, destructive: true },
      ]);
    }
    // The +: at the hub, Photo and GIF and the cards that fit this chat, from your apps (openFromApps). Off it, as it
    // was: the phone's own picker already offers Photo Library, Take Photo and Choose File, so straight to it rather
    // than a menu of ours in front of it (or Photo and GIF)
    case "attachmenu":
      if (HUB) { haptic("tick"); return openFromApps(S.chat); }
      if (!S.gifsOn) { haptic("tick"); return $("#file-lib")?.click(); }
      return openMenu(t, [{ label: "Photo", icon: I.photo, act: "pick", id: "file-lib" }, { label: "GIF", icon: `<span class="gifico" aria-hidden="true">GIF</span>`, act: "gifs" }]);
    case "pick": return $("#" + id)?.click();
    case "trust": return trustNewKey(id);
    case "share": return shareHandle();
    case "unattach": if (S.busy) return; return clearAttach();
    case "toast": { hideToast(); const fn = S.toastFn; S.toastFn = null; return fn && fn(); }
    case "locate": {
      const found = await locate(t);
      // signing up: keep it fresh (unless switched off), then on to the next step by itself
      if (found && S.view === "locpick") { if (S.onbAuto !== false) setAutoLocation(true); setTimeout(() => { if (S.view === "locpick") onbNext(); }, 650); }
      return;
    }
    case "onbauto": S.onbAuto = S.onbAuto === false; return render();
    case "locdone": return onbNext();
    case "onbdone": return finishOnboarding();
    case "pkadd":
      try {
        const unlocks = await busyBtn(t, "Waiting for your passkey…", () => withFresh(addPasskey));
        await sync();
        if (t.dataset.next === "done") finishOnboarding(); else if (t.dataset.next) go(t.dataset.next); else renderSheet();
        toast(unlocks ? "Passkey saved. It can sign you in and unlock your messages." : "Passkey saved. On a new phone you’ll also need your password once.");
      } catch (err) { if (!err.cancelled && err.name !== "NotAllowedError" && err.name !== "AbortError") showErr(passkeyError(err)); }
      return;
    case "acctsignin": return toAccountSignIn(e, "signin", { then: S.notNow || S.thenTo });
    case "retrysync": S.syncFails = 0; render(); return sync().then(() => { if (!S.started) render(); });
    case "acctjoin": return toAccountSignIn(e, "join");
    case "signout": {
      const waiting = S.outbox.filter((o) => !o.err).length;
      return openActions({ message: `You’ll need your password or a passkey to sign in again.${waiting ? ` ${waiting === 1 ? "One pigeon is" : `${waiting} pigeons are`} still waiting for signal and won’t be sent.` : ""}`, actions: [{ label: "Sign Out", act: "signoutgo", destructive: true }] });
    }
    case "moved": return movedNote(true);
    case "pigeon": S.pick = id; renderCompose(); if (S.sheet?.type === "flysheet") renderSheet(); return;
    case "flysheet": haptic("tick"); S.sheet = { type: "flysheet", chat: S.chat }; return renderSheet();
    // the message box's Now button: the next message goes now, or by pigeon (this chat, this message)
    case "nextmode": { const k = S.chat; if (!k || !pigeonsOn()) return; S.next.set(k, nextOf(k) === "now" ? "pigeon" : "now"); haptic("tick"); renderCompose(); return pulseNow(); }
    case "vianote": S.sheet = { type: "vianote", id, chat: S.chat }; return renderSheet();
    case "via": S.sheet = { type: "via", chat: S.chat, ids: null }; renderSheet();
      try { const r = await api("mutuals?with=" + encodeURIComponent(S.chat)); if (S.sheet?.type === "via") { S.sheet.ids = r.ids; renderSheet(); } } catch (err) { if (S.sheet?.type === "via") { S.sheet.err = err.message; renderSheet(); } }
      return;
    case "schedule": S.sheet = { type: "schedule", chat: S.chat }; return renderSheet();
    case "wxwait": S.sched = { chat: S.chat, at: +id }; S.pick = t.dataset.kind; S.via = null; haptic("tick"); return renderCompose();
    case "risky": return setRisky(!S.me.risky);
    // a chat's way (its header's pill): the sheet, and a choice in it
    case "waysheet": if (!pigeonsOn()) return; haptic("tick"); S.sheet = { type: "way", id: id || S.chat }; return renderSheet();
    // pigeons off: a letter in the air, either way, says when (nothing to watch)
    case "sealedtap": case "lettertap": {
      const m = (S.msgs.get(S.chat) || []).find((x) => x.id === id); if (!m) return;
      haptic("tick"); return toast(t.dataset.act === "sealedtap" ? `It opens ${esc(atWhen(m.deliverAt))}.` : `It arrives ${esc(atWhen(m.deliverAt))}.`);
    }
    // yours still to go: a message sent at a time, or (pigeons off) a letter yet to take off, cancelled
    case "waitmenu": {
      const m = (S.msgs.get(S.chat) || []).find((x) => x.id === id); if (!m || !m.waiting) return;
      return openMenu(t, [{ label: m.instant ? "Cancel Message" : "Cancel Letter", sub: `sends ${atShort(m.sentAt)}`, icon: I.x, act: "cancelwait", id, destructive: true }]);
    }
    case "pigeons": case "pgtipon": return setPigeons(t.dataset.act === "pgtipon" ? true : !pigeonsOn());
    case "pgtipoff": lsSet("inflight-pgtip", "off"); haptic("tick"); return render();
    case "hubnoteok": lsSet("inflight-hubnote", "done"); haptic("tick"); return render();
    case "hubnotelock": lsSet("inflight-hubnote", "done"); render(); return doAct("applock");
    case "pgtipok": lsSet("inflight-pgtipon", null); haptic("tick"); return render();
    case "newchats": return setNewChats(id);
    case "noteinstant": case "notekeep": return noteAnswer(t.dataset.act === "noteinstant");
    case "pushtoggle": return S.pushOn ? pushDisable() : pushEnable();
    case "signoutgo": {
      if (!STILL.matches) await new Promise((r) => setTimeout(r, 280));    // (the action card goes first; then dusk, to the welcome)
      try { await endChatSession(); }
      catch (error) { return toast(esc(error.offline ? "Reconnect to finish signing out." : error.message)); }
      const night = dusk();
      try {
        await Promise.all([night.dark, pushDisable(true, true)]);
        await forget(); S.navQuiet = true; go("welcome");                  // (under the night: no change of screen of its own)
      } finally { night.done(); }
      // (and on to the sign-in page, which says so and offers the way back; none locally)
      if (accountPage() && !/\.localhost[:/]/.test(accountPage())) location.assign(toAuth(`#${new URLSearchParams({ signout: "inflight", back: location.origin + "/" })}`));
      return;
    }
    case "profile": S.sheet = { type: "profile" }; return renderSheet();
    case "ifsettings": return openAccount("inflight");
    default: return LATER ? LATER.sheetClick(e, t, id, inPop) : later().then((L) => L.sheetClick(e, t, id, inPop));
  }
}

async function onChange(e) {
  const el = e.target;
  if (el.id === "file-lib" && el.files[0]) { const f = el.files[0]; el.value = ""; return setAttach(f); }
  if (el.dataset.act === "quiethour") return setNotify({ [el.dataset.id]: Number(el.value) });
  // (A Time to Talk: its day, or its time of day, chosen; the other times offered start again from the new one)
  if ((el.id === "f-ttday" || el.id === "f-tttime") && S.sheet?.type === "timetalk") {
    const s = S.sheet, d = new Date(s.start); d.setHours(0, 0, 0, 0);
    const day = el.id === "f-ttday" ? Number(el.value) : d.getTime(), q = el.id === "f-tttime" ? Number(el.value) : new Date(s.start).getHours() * 60 + new Date(s.start).getMinutes();
    if (!Number.isFinite(day) || !Number.isFinite(q)) return;
    const at = new Date(day); at.setHours(Math.floor(q / 60), q % 60, 0, 0);
    s.start = Math.max(at.getTime(), Math.ceil((now() + 15 * MIN) / (15 * MIN)) * 15 * MIN); s.opts = [];
    return renderSheet();
  }
  if (el.dataset.act === "lockafter") { const lp = lockPrefs(); if (lp) setLockPrefs({ ...lp, after: Number(el.value) || 0 }); render(); return renderSheet(); }
  if (el.dataset.act === "city" && el.value) {
    const p = PLACES.find((x) => x[0] === el.value);
    if (p) await savePlace(p[1], p[2], p[0]);
    if (p && S.view === "locpick" && S.me?.place) setTimeout(() => { if (S.view === "locpick") onbNext(); }, 650);   // signing up: straight on
  }
}
// Pigeons on or off (your account's, so the same on every phone): the screen changes at once, a little flock crosses it,
// and it's saved. Turning them off brings nothing down: letters in the air still land
async function setPigeons(on) {
  if (S.pgBusy || !S.me) return;
  S.pgBusy = true;
  const was = S.me;
  S.me = { ...S.me, pigeons: on }; lsSet("inflight-pgtipon", on ? "1" : null);
  render(); if (S.sheet) renderSheet();
  flockFx(on);
  try {
    const r = await api("me", { method: "PATCH", body: { pigeons: on } });
    S.me = r.me; haptic("success");
    toast(on ? "Pigeons on. Any message can fly now." : "Pigeons off. Letters in the air still land.");
    render(); await sync();
  } catch (err) { S.me = was; lsSet("inflight-pgtipon", null); render(); toast(esc(err.message)); }
  finally { S.pgBusy = false; }
}
// how new chats start (pigeons on): instant, or by pigeon
async function setNewChats(v) {
  if (!["instant", "pigeon"].includes(v) || !S.me || S.me.newChats === v) return;
  const was = S.me.newChats;
  S.me = { ...S.me, newChats: v }; render(); haptic("tick");
  try { const r = await api("me", { method: "PATCH", body: { newChats: v } }); S.me = r.me; render(); }
  catch (err) { S.me = { ...S.me, newChats: was }; render(); toast(esc(err.message)); }
}
// The one-time note's buttons: every chat instant (and new ones), or nothing changes. Either way it's seen
async function noteAnswer(instant) {
  if (!S.me || S.noteBusy) return;
  S.noteBusy = true;
  const was = S.me;
  S.me = { ...S.me, noted: true }; render();
  try {
    const r = await api("me", { method: "PATCH", body: instant ? { noted: true, allChats: "instant", newChats: "instant" } : { noted: true } });
    S.me = r.me; haptic("success");
    toast(instant ? "Your chats are instant now. A letter by pigeon is a tap away in the message box." : "Your chats still go by pigeon. Change any chat from its name.");
    render(); await sync();
  } catch (err) { S.me = was; render(); toast(esc(err.message)); }
  finally { S.noteBusy = false; }
}
async function setRisky(on) {
  S.me = { ...S.me, risky: on }; render();             // the switch moves straight away
  try { const r = await api("me", { method: "PATCH", body: { risky: on } }); const same = !!r.me.risky === on; S.me = r.me; if (!same) render(); }
  catch (err) { S.me = { ...S.me, risky: !on }; render(); toast(esc(err.message)); }
}
async function setAutoLocation(on, btn) {
  S.me = { ...S.me, autoLocation: on }; render(); refreshProfile();       // the switch moves straight away
  try { const r = await api("me", { method: "PATCH", body: { autoLocation: on } }); const same = !!r.me.autoLocation === on; S.me = r.me; if (!same) { render(); refreshProfile(); } }
  catch (err) { S.me = { ...S.me, autoLocation: !on }; render(); refreshProfile(); return toast(esc(err.message)); }
  if (on) autoLocate(true); else stopLocWatch();
}
// While Chat is open (and you've turned it on) the phone watches your
// location: iPhone asks once a session, then reports as you move. The minute
// timer saves what it last heard (a new square mile at once; otherwise a
// "still here" every ten minutes, timed on this phone: the server's "Updated"
// moves only when you do), and asks directly if the watch goes quiet.
// (Safari often says permission is only "prompt" even once allowed, so only a
// clear "denied" stops it.)
let locWatch = null, lastFix = null, lastFixAt = 0, lastSave = 0, saving = false;
function stopLocWatch() { if (locWatch != null) { navigator.geolocation.clearWatch(locWatch); locWatch = null; } }
async function autoLocate(ask) {
  if (!S.me?.autoLocation || !navigator.geolocation) return stopLocWatch();
  if (document.visibilityState !== "visible") return;
  if (!ask) { try { if ((await navigator.permissions?.query({ name: "geolocation" }))?.state === "denied") return stopLocWatch(); } catch (_) { /* can't tell: try */ } }
  const opts = { enableHighAccuracy: false, timeout: 30000, maximumAge: 30e3 };
  const fail = (err) => { if (err.code === 1) { stopLocWatch(); if (ask) toast("Location is off for this site. Allow it in your phone’s settings to update automatically."); } };
  if (locWatch == null) locWatch = navigator.geolocation.watchPosition((pos) => { lastFix = pos; lastFixAt = Date.now(); saveFix(); }, fail, opts);
  // quiet for two minutes (or just switched on): ask once directly
  if (ask || Date.now() - lastFixAt > 2 * MIN) navigator.geolocation.getCurrentPosition((pos) => { lastFix = pos; lastFixAt = Date.now(); saveFix(true); }, fail, opts);
  else saveFix();
}
async function saveFix(force) {
  if (!lastFix || !S.me?.autoLocation || S.me.moon || saving) return;
  const { lat, lon } = snapToMile(lastFix.coords.latitude, lastFix.coords.longitude);     // the exact spot never leaves the phone
  // (with Approximate Location the server keeps the 10 km square it's in: that's what's compared, like with like)
  const at = S.me.approxLocation ? snapTo(lat, lon, 10) : { lat, lon };
  const moved = S.me.lat == null || haversineKm(S.me.lat, S.me.lon, at.lat, at.lon) >= AUTO_KM;
  if (!moved && Date.now() - lastSave < AUTO_FRESH) return;
  if (!force && Date.now() - lastSave < 20e3) return;                                       // a burst of fixes saves once
  // still here: keep the spot (and its name), so a pigeon held back from turning can catch up
  const body = moved ? { lat, lon, place: nearestPlace(lat, lon) } : { lat: S.me.lat, lon: S.me.lon, place: S.me.place };
  const before = S.me.place, was = JSON.stringify(S.me);
  saving = true; lastSave = Date.now();
  try {
    // (redrawn only if something changed, and calmly: never under a scroll or a tap)
    const r = await api("me", { method: "PATCH", body }); S.me = r.me; if (moved || JSON.stringify(r.me) !== was) { calmRender(); refreshProfile(); }
    if (moved && r.me.place !== before) toast(`Location updated to ${esc(r.me.place)}.`);
  } catch (_) { /* try again next time */ }
  saving = false;
}
// My Profile holds name and handle (saved with Done) next to settings that save
// as soon as they change (location, notifications, security).
// Your account's page, opened signed in as you: a code good once, for a minute, handed over in the address's # (the
// page swaps it for a sign-in of its own, in whichever browser it opens in, and takes it out of the address). The window's
// opened at once, from the tap (a phone won't open one later), and sent on when the code's back.
// (its Notifications folder, with them off here and askable: asks=1, so the account's Turn On closes that window and
// comes back, and they're asked for once Chat's in sight again, within a quarter of an hour; Not Now lets them be)
let ASK_BACK = 0;
async function openAccount(open) {
  const page = accountPage(); if (!page) return;
  const w = window.open("", "_blank");
  const asks = open === "notify-inflight" && pushState() === "off" ? { asks: "1" } : {};
  if (asks.asks) ASK_BACK = Date.now();
  try {
    const { code } = await api("account-link", { method: "POST" });
    const url = `${page}#${new URLSearchParams({ handoff: code, from: "inflight", ...(open ? { open } : {}), ...asks })}`;
    if (w && !w.closed) w.location.href = url; else location.href = url;
  } catch (err) { w?.close(); toast(esc(err.message)); }
}
const refreshProfile = () => { if (S.sheet?.type === "profile") renderSheet(true); };
async function savePlace(lat, lon, place) {
  try {
    const r = await api("me", { method: "PATCH", body: { lat, lon, place } }); S.me = r.me;
    // signing up, it moves straight on: the button says where you are, rather than the screen re-laying itself out
    const b = S.view === "locpick" && S.me.place && $("[data-act=locate]", $view);
    if (b) { b.classList.add("done"); b.disabled = true; b.innerHTML = `${I.check}${esc(S.me.place)}`; } else render();
    refreshProfile();
  } catch (err) { showErr(err.message); }
}
function locate(btn) {
  if (!navigator.geolocation) return showErr("This browser can’t share your location. Choose a city instead.");
  return busyBtn(btn, "Finding you…", () => new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude } = pos.coords;
      const { lat, lon } = snapToMile(latitude, longitude);     // the exact spot never leaves the phone
      await savePlace(lat, lon, nearestPlace(lat, lon));
      resolve(!!S.me?.place);
    }, (err) => {
      showErr(err.code === 1 ? "Location is off for this site. Choose a city instead, or allow location in your browser settings." : "Couldn’t find your location. Choose a city instead.");
      resolve(false);
    }, { enableHighAccuracy: false, timeout: 20000, maximumAge: 10 * MIN });
  }));
}
async function onSubmit(e) {
  e.preventDefault();
  const form = e.target, kind = form.dataset.form;
  if (kind !== "compose") {
    if (form.dataset.busy) return;                // already on its way (a second Go on the keyboard, a double tap)
    form.dataset.busy = "1";
    try { return await submitForm(e, form, kind); } finally { delete form.dataset.busy; }
  }
  return submitForm(e, form, kind);
}
async function submitForm(e, form, kind) {
  if (kind === "compose") return send();
  return (LATER || (await later())).sheetSubmit(e, form, kind);
}
// Sign-up's last steps: the passkey offer (where it works), then your first screen
// (not to an account that has one already, added on the account's page as you signed in, say)
function onbNext() { if (passkeysSupported() && !S.passkeys?.length) go("pkoffer"); else finishOnboarding(); }
function finishOnboarding() {
  S.started = true;                               // a brand new account: nothing to wait for
  if (S.pendingAdd) { go("friends"); S.sheet = { type: "addfriend" }; return renderSheet(); }   // came from a friend's link
  go("messages");
}
async function afterSignIn() {
  await sync();
  // (back in after a sign-in of yours here was ended: what was waiting to go goes, and your drafts are back: forget)
  await outboxLoad(); await draftsLoad(); outboxFlush();
  refreshPush(); autoLocate();
  if (ASK_NOTIFY) setTimeout(askNotify, 600);
  if (S.me.lat == null && !S.me.moon) return go("locpick");
  if (S.pendingAdd) { go("friends"); S.sheet = { type: "addfriend" }; return renderSheet(); }
  go("messages");
  if (S.pendingLink) { const h = S.pendingLink; S.pendingLink = null; openLink(h); }   // the link you came in on
}
async function setAttach(blob) {
  clearAttach();
  try {
    const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    const gif = head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38;      // "GIF8"
    S.attach = gif ? await prepGif(blob) : await prepImage(blob); S.err = "";
  } catch (e) { S.err = e.big ? `That GIF is too big to send. Choose one under ${GIF_MAX / 1024 / 1024} MB.` : "That file couldn’t be opened as a photo."; }
  renderCompose();
}
function clearAttach() {
  if (S.attach && S.attach === S.sending) { S.attach = null; if ($compose) renderCompose(); return; }    // (send() keeps it, and tidies it)
  if (S.attach) URL.revokeObjectURL(S.attach.preview); S.attach = null; if ($compose) renderCompose();
}
let upAnim = null;
function showUpload(stage, f = 0) {
  const a = $(".attach", $compose); if (!a || !S.attach) return;
  const txt = $(".atext", a), bar = $(".upbar b", a);
  a.classList.toggle("uploading", !!stage);
  a.classList.toggle("sealing", stage === "seal");
  if (!stage) { upAnim?.stop(); upAnim = null; bar.style.transform = "scaleX(0)"; txt.textContent = attachText(); return; }
  // (said as each stage starts: the percentage as it climbs is only shown)
  if (stage === "seal") { txt.textContent = "Encrypting…"; announce("Encrypting…"); return; }
  if (!upAnim) {
    announce("Sending…");
    upAnim = smoothProgress((x) => {
      bar.style.transform = `scaleX(${x})`;
      txt.textContent = x >= 1 ? "Finishing up…" : `Sending… ${Math.floor(x * 100)}%`;
    });
  }
  upAnim.set(f);
}
async function unlock() {
  if (S.unlocking) return; S.unlocking = true;
  try { await lockCheck(); S.locked = false; haptic("success"); drawLock(); render(); backStep(); sync(); }      // (Android's Back: the chat you're back in has its step again)
  // (on inflite.ai the passkey is the home site's, and the browser asks that site before it will take one: with no
  // signal it can't, so it's said, not "try again" with no end)
  catch (_) { toast(navigator.onLine === false && chatRp() !== location.hostname.split(".").slice(-2).join(".") && RP_ID !== location.hostname ? "Unlocking needs a connection here. Try again once you’re online." : "Couldn’t unlock. Try again."); }
  finally { S.unlocking = false; }
}
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  const lp = lockPrefs(); if (!lp) return;
  if (document.visibilityState === "hidden") { hiddenAt = Date.now(); root()?.classList.add("veiled"); return; }
  root()?.classList.remove("veiled");
  if (!S.locked && hiddenAt && Date.now() - hiddenAt >= (lp.after || 0)) {
    // (and nothing left over the lock, or showing through it as it goes: a chat's menu with its row lifted, InFlite's
    // menu, a banner)
    S.locked = true; closePop(); $pop.innerHTML = ""; IFL.close(true);
    clearTimeout(toastTimer); $toast.innerHTML = ""; S.toastFn = null;
    S.sheet = null; render();
  }
});

let rec = null;
let recAsking = false;
async function recStart() {
  if (rec || recAsking || S.busy) return;
  let stream; const chat = S.chat;
  recAsking = true;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { return toast(e?.name === "NotAllowedError" ? `Chat needs the microphone for voice ${pigeonsOn() ? "pigeons" : "messages"}. You can allow it in Settings.` : "Couldn’t use the microphone."); }
  finally { recAsking = false; }
  if (S.view !== "chat" || S.chat !== chat || S.busy || S.attach) { stream.getTracks().forEach((t) => t.stop()); return; }   // (left, or busy, while it asked)
  const mime = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find((m) => window.MediaRecorder.isTypeSupported?.(m)) || "";
  let mr;
  try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined); }
  catch (_) { stream.getTracks().forEach((t) => t.stop()); return toast("Couldn’t record on this phone."); }
  const AC = window.AudioContext || window.webkitAudioContext, ac = AC ? new AC() : null, an = ac ? ac.createAnalyser() : null;
  if (ac) { an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an); }
  rec = { chat: S.chat, stream, mr, ac, an, chunks: [], levels: [], t0: performance.now(), mime: (mr.mimeType || mime || "audio/webm").split(";")[0], buf: an ? new Float32Array(an.fftSize) : null };
  mr.ondataavailable = (e) => { if (e.data?.size) rec?.chunks.push(e.data); };
  mr.start(250);
  haptic("tick");
  $(".crow", $compose).hidden = true; $(".recbar", $compose).hidden = false; $(".recwave", $compose).innerHTML = ""; composeGlide();
  requestAnimationFrame(recFrame);
}
function recFrame() {
  if (!rec) return;
  const ms = performance.now() - rec.t0;
  if (rec.an) {
    rec.an.getFloatTimeDomainData(rec.buf);
    let sum = 0; for (const v of rec.buf) sum += v * v;
    rec.levels.push(Math.min(1, Math.sqrt(sum / rec.buf.length) * 4));
  }
  $(".rectime", $compose).textContent = fmtClip(ms);
  // the live waveform: the last few seconds, newest on the right
  const w = $(".recwave", $compose), n = Math.max(12, Math.floor(w.clientWidth / 5)), lv = rec.levels.slice(-n * 3);
  const bars = Array.from({ length: n }, (_, i) => { const a = lv.slice(i * 3, i * 3 + 3); return a.length ? Math.max(...a) : 0; });
  while (w.children.length < n) w.appendChild(document.createElement("i"));
  while (w.children.length > n) w.lastChild.remove();
  bars.forEach((h, i) => w.children[i].style.setProperty("--h", (0.12 + 0.88 * h).toFixed(2)));
  if (ms >= VOICE_MAX) return recStop(true);
  requestAnimationFrame(recFrame);
}
async function recStop(keep) {
  const r = rec; if (!r) return;
  rec = null;
  const ms = Math.min(VOICE_MAX, performance.now() - r.t0);
  await new Promise((res) => { r.mr.onstop = res; try { r.mr.state !== "inactive" ? r.mr.stop() : res(); } catch (_) { res(); } });
  r.stream.getTracks().forEach((t) => t.stop()); r.ac?.close().catch(() => {});
  { const row = $(".crow", $compose); $(".recbar", $compose).hidden = true; row.hidden = false; row.classList.remove("back"); void row.offsetWidth; row.classList.add("back"); composeGlide(); }
  if (keep && (S.view !== "chat" || S.chat !== r.chat)) keep = false;      // its chat isn't open any more: it goes nowhere
  if (!keep) { haptic("tick"); return renderCompose(); }
  if (ms < 800 || !r.chunks.length) { toast("Hold on a little longer to record."); return renderCompose(); }
  const blob = new Blob(r.chunks, { type: r.mime }), bytes = new Uint8Array(await blob.arrayBuffer());
  // the shape: 40 bars over the whole recording, scaled to its loudest
  const lv = r.levels.length ? r.levels : [0.3], step = lv.length / VOICE_BARS, top = Math.max(0.05, ...lv);
  const wave = Array.from({ length: VOICE_BARS }, (_, i) => { const a = lv.slice(Math.floor(i * step), Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step))); return Math.round(15 * Math.min(1, Math.max(...a) / top)).toString(16); }).join("");
  S.attach = { voice: true, bytes, mime: r.mime, ms: Math.round(ms), wave, preview: URL.createObjectURL(blob) };
  renderCompose();                                // (now there's something to send)
  await send();
}
async function outboxLoad() {
  const lease = privacyLease();
  if (!privacyLive(lease)) return;
  let list = [];
  try { list = (await idb.get(outKey())) || []; } catch (_) {}
  if (!privacyLive(lease)) return;
  S.outbox = list.filter((o) => o && o.id);
  for (const o of S.outbox) { try { await outboxOpen(o); } catch (e) { console.warn("outbox", e?.message); o.err = o.err || "This pigeon couldn’t be opened on this phone."; } }
}
// what one says, opened again with this phone's key (after a reload)
async function outboxOpen(o) {
  const lease = privacyLease();
  if (!privacyLive(lease)) return;
  if (!S.plain.has(o.id)) {
    const g = group(o.to);
    if (g) await decryptGroup(g, { id: o.id, from: S.me.id, body: o.meta.body, key: o.meta.keys[S.me.id] });
    else if (friend(o.to)) await decrypt(o.to, { id: o.id, from: S.me.id, to: o.to, ct: o.meta.ct });
  }
  if (!privacyLive(lease)) return;
  const p = S.plain.get(o.id);
  if (o.blob && (p?.p || p?.v) && !S.photos.has(o.id)) {
    try {
      const plain = p.v ? await E2E.openPhoto(o.id, p.v, o.blob, "voice") : await E2E.openPhoto(o.id, p.p, o.blob);
      if (!privacyLive(lease)) return;
      S.photos.set(o.id, URL.createObjectURL(new Blob([plain], { type: p.p?.f ? "application/octet-stream" : p.v ? voiceMime(p.v.m) : p.p.m === "image/gif" ? "image/gif" : "image/jpeg" })));
    } catch (_) {}
  }
}
let flushing = null;
// (a photo, GIF or voice pigeon whose upload was cut off, signal or not: tried again less often each time, from 30 s up to
// 10 minutes apart, rather than started afresh with every sync on an uplink too slow for it; Try Again, or the phone
// coming back online, tries straight away)
let outRest = { n: 0, until: 0 };
async function outboxFlush(force) {
  if (!S.me || !S.outbox.length || flushing) return flushing;
  if (navigator.onLine === false && !force) return;
  flushing = (async () => {
    let sent = 0, sentInst = 0;
    for (const o of [...S.outbox]) {
      if (o.err && !force) continue;
      if (!S.outbox.some((x) => x.id === o.id)) continue;      // (deleted while the one before it went: it doesn't go)
      if (o.blob && !force && Date.now() < outRest.until) break;
      try {
        if (o.blob) {
          const form = new FormData();
          form.append("meta", JSON.stringify(o.meta));
          form.append("photo", new Blob([o.blob], { type: "application/octet-stream" }), "photo.bin");
          // (as one sent there and then goes: given longer the bigger it is, not a fixed minute and a half: xhrFetch)
          await api(o.path, { method: "POST", form, size: o.blob.size ?? o.blob.byteLength, onProgress: () => {} });
          outRest = { n: 0, until: 0 };
        } else await api(o.path, { method: "POST", body: o.meta });
        sent++; if (o.meta?.instant) sentInst++;
      } catch (e) {
        if (e.offline && o.blob) { outRest.n++; outRest.until = Date.now() + Math.min(10 * MIN, 15e3 * 2 ** outRest.n); }
        if (e.offline) break;                                   // still no signal: try again later
        // a hiccup (the server busy, too many at once): it stays waiting and goes next time; only a real "no" stops it
        if (!e.status || e.status >= 500 || e.status === 408 || e.status === 429) break;
        if (e.status !== 409 || !/already sent/.test(e.message)) { o.err = e.message; await outboxSave(); continue; }
      }
      S.outbox = S.outbox.filter((x) => x.id !== o.id); await outboxSave();   // (on screen, it turns from waiting to flying)
    }
    if (sent) {
      haptic("success");
      const msgs = sentInst, birds = sent - sentInst, said = (n, one, many) => (n === 1 ? one : many.replace("N", n));
      toast(!birds ? said(msgs, "Sent.", "N messages sent.") : !msgs ? said(birds, "Your pigeon took off.", "N pigeons took off.")
        : `${said(birds, "Your pigeon took off", "N pigeons took off")}, and ${said(msgs, "a message was sent.", "N messages were sent.")}`);
    }
    if (sent || S.outbox.some((o) => o.err)) { for (const id of new Set([S.chat])) if (id && S.view === "chat") await loadChat(id).catch(() => {}); render(); }
  })();
  try { await flushing; } finally { flushing = null; }
}
window.addEventListener("online", () => { S.offline = false; renderOffline(); outRest.until = 0; outboxFlush(); sync(); });
// What you've sent rises out of the box into its place by itself. It's added to the chat as it is, rather than the chat
// being drawn again (on a phone that took a frame or several, with the bubble already moving: and three times over, as
// it went up and its answer and the sync came back); the chat is at its foot at once, and the bubble starts from the box.
// A redraw that would come meanwhile waits until it's there (calmRender), and so do notices (afterRise).
function sendRise(id) {
  sendingAt = performance.now();
  const box = $(".field-wrap", $compose)?.getBoundingClientRect(), list = $(".msgs", $view);
  // (an empty chat, its "say hello" to go: drawn anew)
  if (!list || $(".msgs > .empty", $view) || S.view !== "chat") render();
  else { list.insertAdjacentHTML("beforeend", pendingBubble(S.pending)); renderCompose(); $view.scrollTop = $view.scrollHeight; }
  const el = $(`[data-fresh="${CSS.escape(id)}"]`, $view);
  if (el && box && !STILL.matches) { const d = Math.max(0, Math.round(box.bottom - el.getBoundingClientRect().bottom)); S.rise.set(id, d); el.style.setProperty("--rise", `${d}px`); }
}
// once what you've sent is in its place (a notice before then would land on top of it moving)
const afterRise = () => new Promise((res) => setTimeout(res, Math.max(0, sendingAt + SEND_MS - performance.now()) + 120));

async function send() {
  // now (a message, there at once) or by pigeon (a letter), as the message box says (a /dumb pigeon is a letter's)
  const instant = !!S.chat && nextOf(S.chat) === "now";
  const raw = $ta.value, text = (instant ? raw : dumbText() ?? raw).trim();
  // a card waiting above the box (Send to a Friend) goes with it, and with no words its own line is what it says
  // (not with a photo or a voice pigeon, which draw no card: it stays waiting, to go next on its own)
  const cw = S.cardWait && S.cardWait.chat === S.chat && !S.attach ? S.cardWait : null, words = text || (cw ? String(cw.card.say || cardWords(cw.card) || "").slice(0, 500) : "");
  if ((!text && !S.attach && !cw) || S.busy || $(".send", $compose).disabled) return;
  // (the weather where a friend is: only ever to that friend, one to one, as canForward says)
  if (cw?.card?.there && (group(S.chat) || !canForward(cw.card, { mine: true, to: S.chat }))) { S.err = `Only for ${first(friend(cw.card.ref?.friend)?.name || "the friend it’s about")}.`; renderCompose(); return; }
  if (!instant && S.sendKind === "standard" && S.outbox.some((o) => o.to === S.chat && o.kind === "standard" && !o.err)) { S.err = "Your pigeon is still waiting for signal. A swift, turbo or rocket can go too."; renderCompose(); return; }
  S.busy = true; S.err = "";
  if (S.attach) renderCompose();          // (words alone: the box drawn once, cleared, as they go up: sendRise)
  // what's being sent belongs to this chat, even if you leave it before it's gone
  const lease = privacyLease(), to = S.chat, att = S.attach, here = () => S.view === "chat" && S.chat === to;
  S.sendingTo = to; S.sending = att;
  // words alone show straight away, waiting at the foot of the chat as they go up, and the box is clear for the next
  // (a photo or a voice pigeon shows its own progress, in its card)
  const id = uuid(), rt = S.replyTo && S.replyTo.chat === to ? S.replyTo : null, kind = instant ? "instant" : S.sendKind;   // (taken now: a /dumb pigeon's comes from the box)
  const chose = S.next.get(to);
  S.next.delete(to);                              // (Now, or by pigeon, was for this one: the next goes the chat's usual way)
  if (!att) {
    S.pending = { id, to, t: words, kind, instant, q: rt && { id: rt.id, from: rt.from, t: rt.t, ...(rt.p ? { p: rt.p } : {}) } };
    S.fresh.set(id, Date.now()); S.replyTo = null; $ta.value = ""; fitTa(); S.stick = true; sendRise(id); draftChanged(to, "");
  }
  const tidy = () => {
    if (!att || !privacyLive(lease)) return; // (words alone left the box as they went up)
    if (att.preview && !(att.gif || att.voice)) URL.revokeObjectURL(att.preview); if (S.attach === att) S.attach = null;
    if (here()) { $ta.value = ""; fitTa(); }
    draftChanged(to, "");
  };
  let ref = null;
  try {
    const mc = !instant && !group(to) && moonChat(friend(to)), sc = !instant && !mc && schedFor(to), vi = !instant && !mc && !sc && viaFor(to);    // (a lunar pigeon goes straight there, now; a message, at once)
    const payload = { t: words };
    // (a Fitness card one to one gets its share id now, at Send; in a group it shows "When sent" only)
    if (cw) { const sr = group(to) ? { card: noRef(cw.card), id: null } : await shareRef(cw.card); ref = sr.id; payload.c = sr.card; }
    if (rt) payload.q = { id: rt.id, from: rt.from, t: rt.t, ...(rt.p ? { p: rt.p } : {}) };      // sealed with the rest
    let blob = null;
    if (att?.voice) {
      showUpload("seal");
      const sealed = await E2E.sealPhoto(id, att.bytes, "voice");
      payload.v = { k: sealed.k, iv: sealed.iv, m: att.mime, d: att.ms, w: att.wave };
      blob = sealed.data;
    } else if (att) {
      showUpload("seal");
      const sealed = await E2E.sealPhoto(id, att.bytes);
      payload.p = { k: sealed.k, iv: sealed.iv, w: att.w, h: att.h, ...(att.gif ? { m: "image/gif" } : {}) };
      blob = sealed.data;
    }
    const once = !!blob && !att?.voice && !att?.gif;            // photos are view-once; GIFs and voice pigeons aren't
    const g = group(to), bd = instant || kind === "dumb" ? null : birdFor(), carry = { ...(bd ? { bird: bd.id } : {}), ...(blob ? { once } : {}) };
    let meta;
    const route = routeStyle() === "fastest" ? {} : { route: routeStyle() };   // the way it goes
    if (g) {
      // sealed once; its key sealed for each member (and for me, so my other phones can read it)
      const { body, key, h } = await E2E.sealGroup({ id, from: S.me.id, group: g.id, type: "msg" }, padPayload({ ...payload }));      // (padded to a size bucket: cards.js)
      const keys = {};
      for (const p of [{ id: S.me.id, pub: S.myPub || S.me.pub }, ...others(g)]) keys[p.id] = await E2E.seal(await pairFor(p.id === S.me.id ? p.pub : trustedPub(p)), { id, from: S.me.id, to: p.id, type: "wrap" }, { k: key, h });
      meta = instant ? { id, group: g.id, body, keys, instant: true, ...(blob ? { once } : {}) } : { id, group: g.id, body, keys, pigeon: kind, ...carry, ...route };
    } else if (instant) meta = { id, to, ct: await E2E.seal(await base(to), { id, from: S.me.id, to, type: "msg" }, padPayload({ ...payload })), instant: true, ...(blob ? { once } : {}) };
    else meta = { id, to, ct: await E2E.seal(await base(to), { id, from: S.me.id, to, type: "msg" }, padPayload({ ...payload })), pigeon: kind, ...carry, ...(vi ? {} : route), ...(sc ? { landAt: sc.at } : {}),
      ...(!vi && !sc && noShipOn() && kind === "standard" ? { noShip: true } : {}),
      // a stopover: the friend on the way gets their own sealed copy (words only; photos stay between you two)
      ...(vi ? { via: vi.id, viaCt: await E2E.seal(await base(vi.id), { id, from: S.me.id, to: vi.id, type: "via" }, { t: words, ...(blob ? { ph: 1 } : {}) }) } : {}) };
    const path = g ? "group-messages" : "messages";
    // no signal: it waits on the perch (sealed already) and takes off once there is
    const queue = async () => {
      await outboxAdd({ id, to, path, meta, blob, kind, at: Date.now() });
      S.pending = null;                // (the same pigeon, waiting on the perch now)
      S.plain.set(id, payload); if (cw && S.cardWait === cw) S.cardWait = null;
      if (att && !once) { S.photos.set(id, att.preview); att.preview = null; }
      tidy();
      if (rt) S.replyTo = null;
      if (sc) S.sched = null; if (vi) S.via = null; S.noShip = null;
      S.pick = null; S.stick = true; showUpload(null);
      haptic("tick"); render(); announce(instant ? "You’re offline. It’ll send when there’s signal." : "You’re offline. Your pigeon will wait for signal.");
    };
    if (navigator.onLine === false) { await queue(); S.busy = false; renderCompose(); return; }
    let r;
    try {
    if (blob) {
      const form = new FormData();
      form.append("meta", JSON.stringify(meta));
      form.append("photo", new Blob([blob], { type: "application/octet-stream" }), "photo.bin");
      showUpload("send", 0);
      r = await api(path, { method: "POST", form, size: blob?.size ?? blob?.byteLength, onProgress: (f) => showUpload("send", f) });
      showUpload("send", 1); await new Promise((res) => setTimeout(res, 300));   // let the bar finish its glide
      upAnim?.stop(); upAnim = null;
    } else r = await api(path, { method: "POST", body: meta });
    } catch (e) { if (!e.offline) throw e; upAnim?.stop(); upAnim = null; await queue(); S.busy = false; renderCompose(); return; }
    S.pick = null;                    // next time, back to the default
    if (!instant) { const f = friend(to), was = f?.streak, s = r.streak;
      if (f && s) { f.streak = s; if (s.n >= STREAK_MIN && (!was || !was.today || was.n < s.n)) afterRise().then(() => toast(`${I.flame} ${s.n}-day streak with ${esc(first(f.name))}`)); } }
    if (!instant && r.message.mystery) {
      const k = kindOf(r.message), word = { rocket: "A rocket pigeon!", turbo: "A turbo pigeon!", swift: "A swift pigeon.", standard: "A standard pigeon.", dumb: "A dumb pigeon…" }[k];
      if (r.me) S.me = r.me;
      afterRise().then(() => toast(`${pg(k, S.me.skin)} ${word} ${r.message.flock ? "Off it goes." : `It lands ${esc(atTime(r.message.deliverAt))}.`}`));
      if (k === "rocket") haptic("success");
    }
    S.birdPick = null; const flew = r.message.bird?.id && S.birds.find((b) => b.id === r.message.bird.id); if (flew) flew.state = "flying";
    haptic("success");
    if (rt) S.replyTo = null;
    if (sc) { S.sched = null; if (r.me) S.me = r.me; afterRise().then(() => toast(`Scheduled. It lands ${fmtLand(r.message.deliverAt)}.`)); }
    S.noShip = null;
    if (vi) { S.via = null; afterRise().then(() => toast(`It’ll stop with ${esc(first(friend(vi.id)?.name || "your friend"))} on the way.`)); }
    S.plain.set(id, payload); if (cw && S.cardWait === cw) S.cardWait = null;
    if (att && !once) { S.photos.set(id, att.preview); att.preview = null; }   // keep the preview as our own copy (not of a view-once photo)
    tidy(); S.stick = true; S.pending = null;
    if (att) announce("Sent.");
    // (the pulse's delta may have brought it already, while the answer was on its way: kept once, as the delta has it,
    // which is newer: delivered, or read, since)
    const list = S.msgs.get(to) || [];
    if (!list.some((x) => x.id === r.message.id)) list.push(r.message);
    S.msgs.set(to, list);
    if (att) S.fresh.set(r.message.id, Date.now());        // (words were up already: they just take off)
    if (!instant) loadSkies();        // it's in the air now: ready for the strip on Messages
    if (S.live.typingOut) pulseNow();  // (and the dots go, for them)
    // shown now (on a slow connection the sync below can outlast the pop): words that went up already, once they're in place
    if (att) render(); else calmRender();
    await sync();
    await afterRise(); offerNotify(instant);
  } catch (err) {
    // (the browser's own errors, a key it can't use, can come with no words: never a silent nothing)
    dropRef(ref);                      // (a share id made for a card that didn't go: gone again)
    const say = err.message || "Couldn’t seal this pigeon. Try again, or check their safety number.";
    if (here()) S.err = say; else toast(esc(say)); showUpload(null);
    // (it didn't go: Now, or by pigeon, if chosen for it, is still the choice for the next try, in this visit to the chat)
    if (chose && here() && !S.next.has(to)) S.next.set(to, chose);
    // words that were up already come back down into the box (or its draft), with what they replied to
    if (!att && privacyLive(lease) && S.pending?.id === id) {
      S.pending = null;
      const d = here() ? $ta.value : S.drafts.get(to), restored = d?.trim() ? `${raw}\n${d}` : raw;
      if (here()) { $ta.value = restored; fitTa(); }
      draftChanged(to, restored);
      if (rt && !S.replyTo) S.replyTo = rt;
      if (here()) render();
    }
  }
  if (att?.preview && S.attach !== att) URL.revokeObjectURL(att.preview);     // (left behind when you left its chat, and not kept)
  S.busy = false; S.sendingTo = null; S.sending = null; renderCompose();
}
$(".page").addEventListener("keydown", (e) => {
  const f = e.target.closest?.("form[data-form=signup], form[data-form=signin]");
  if (f && e.key === "Enter" && e.target.tagName === "INPUT") {
    const ins = [...f.querySelectorAll("input")], i = ins.indexOf(e.target);
    if (i < ins.length - 1) { e.preventDefault(); ins[i + 1].focus(); return; }
  }
  if (e.target.id === "msg" && e.key === "Enter" && !e.shiftKey && !/iPhone|iPad|Android/.test(navigator.userAgent)) { e.preventDefault(); send(); }
});
let themeSaving = null;
function saveTheme(t, say) {
  try { localStorage.setItem(THEME_WAIT, S.me.id); } catch (_) {}
  const p = themeSaving = api("me", { method: "PATCH", body: { appearance: t } })
    .then(() => { if (theme() === t) themeDone(); })          // (another chosen since: that one's own save clears it)
    .catch((e) => {
      // (one the account turned down stays as the account has it; anything else goes again)
      if (e.status && e.status < 500 && ![408, 429].includes(e.status)) { themeDone(); if (say) toast(esc(e.message)); }
      else if (say) toast("Couldn’t save that to your account just now. It’s set on this phone, and Chat will save it to your account as soon as it can.");
    })
    .finally(() => { if (themeSaving === p) themeSaving = null; });
}
// After each sync: the account's choice wins; an account that has never
// chosen takes this phone's, if it was chosen here (not just the default: the
// account's appearance is every app's on the site, so only a choice is kept).
function syncTheme() {
  if (!S.me) return;
  globalThis.InFliteAppearance?.fromApp(S.me);
  const mine = S.me.appearance;
  // (one chosen here that the account hasn't had yet: this phone's stands, and goes again)
  if (themeWaits()) { if (!themeSaving) saveTheme(theme()); return; }
  if (THEMES.includes(mine)) { if (mine !== theme()) themeFade(() => { keepTheme(mine); if (S.view === "account" || S.sheet?.type === "appearance") { render(); renderSheet(); } }); }
  else if (!S.themeSent && chosenTheme()) { S.themeSent = true; api("me", { method: "PATCH", body: { appearance: theme() } }).then((r) => { S.me = r.me; }).catch(() => {}); }
}
async function pushSub(ask) {
  const reg = await navigator.serviceWorker.register("/pigeon/sw.js", { scope: "/pigeon/" });
  await navigator.serviceWorker.ready;
  const { key } = await api("push-key");
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null; }
  if (!sub && !ask) return null;
  sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(key) });
  // told the server about this one lately (same account, same phone): no need again on every launch
  const mark = `${S.me?.id}|${sub.endpoint}`;
  let last = null; try { last = JSON.parse(localStorage.getItem("inflight-pushsub") || "null"); } catch (_) {}
  if (ask || !last || last.k !== mark || Date.now() - last.at > DAY) {
    await api("push-sub", { method: "POST", body: sub.toJSON() });
    try { localStorage.setItem("inflight-pushsub", JSON.stringify({ k: mark, at: Date.now() })); } catch (_) {}
  }
  return sub;
}
async function pushEnable() {
  if (HUB) return location.assign("/#you");          // (the hub's notifications are You's: one subscription, the hub's own)
  if (pushState() !== "off") return;
  S.pushBusy = true; render();
  try {
    const perm = await Notification.requestPermission();    // first, while the tap still counts
    if (perm !== "granted") { if (perm === "denied") toast("Notifications are blocked. Turn them on for Chat in your phone’s Settings."); return; }
    S.pushOn = !!(await pushSub(true));
    if (S.pushOn) toast("Notifications are on. You’ll hear when a pigeon lands.");
  } catch (err) { console.warn("push", err); toast("Couldn’t turn on notifications on this phone."); }
  finally { S.pushBusy = false; render(); if (S.sheet?.type === "notifications") renderSheet(); }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !ASK_BACK) return;
  const fresh = Date.now() - ASK_BACK < 15 * 60e3; ASK_BACK = 0;
  if (fresh && pushState() === "off" && S.me) setTimeout(askNotify, 400);
});
// Notifications on this phone, in one tap (from the account's Notifications page, #notify): asked as Chat's ready
function askNotify() {
  const ps = pushState();
  if (ps === "on") return toast("Notifications are already on on this phone.");
  if (ps !== "off") return toast(esc({ homescreen: "On iPhone, notifications need Chat on your Home Screen: tap Share, then Add to Home Screen.", denied: "Notifications are blocked for Chat. Turn them on in your phone’s Settings.", unsupported: "This browser can’t show notifications." }[ps] || "Notifications can’t be turned on here."));
  IFL.allow("chat", "Chat tells you when a pigeon lands, and when friends ask. What it tells you is set in your account.", async () => { await pushEnable(); return !!S.pushOn; });
}
async function pushDisable(quiet, sessionEnded = false) {
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/pigeon/");
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) {
      if (!sessionEnded) await api("push-sub", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => {});
      await sub.unsubscribe();
    }
  } catch (_) { /* nothing to undo */ }
  S.pushOn = false;
  if (!quiet) { toast("Notifications are off on this phone."); render(); if (S.sheet?.type === "notifications") renderSheet(); }
}
// On launch: if this phone already has push on, make sure the server knows it (and for this sign-in).
async function refreshPush() {
  // quiet hours follow the phone's time zone
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (tz && S.me?.notify && S.me.notify.tz !== tz) api("me", { method: "PATCH", body: { notify: { tz } } }).then((r) => { S.me = r.me; }).catch(() => {});
  // (at the hub, Chat's own push stands down: the hub's worker holds the one subscription, written for Chat only from
  // You's Get Every App's Notifications Here; never asked for, re-sent or registered here)
  if (HUB || !pushSupported() || Notification.permission !== "granted") { S.pushOn = false; return; }
  try { S.pushOn = !!(await pushSub(false)); } catch (_) { S.pushOn = false; }
  if (S.view === "account") render();
  if (S.sheet?.type === "notifications") renderSheet();
}
async function confirmEmail(token) {
  try {
    const r = await api("confirm-email", { method: "POST", body: { token } });
    haptic("success"); toast(`Email confirmed for @${esc(r.handle)}.`);
    if (S.me && S.me.handle === r.handle) { S.me.emailOk = true; if (S.sheet) renderSheet(); }
  } catch (err) { toast(esc(err.message)); }
}
async function setEmailNotify(on) {
  try { const r = await api("me", { method: "PATCH", body: { notifyEmail: on } }); S.me = r.me; render(); if (S.sheet?.type === "notifications") renderSheet(); toast(!on ? "Emails are off." : S.me.emailOk === false ? `Confirm ${esc(S.me.email)} first: tap the link we emailed you.` : `We’ll email ${esc(S.me.email)} when a pigeon has been waiting a while.`); }
  catch (err) { toast(esc(err.message)); }
}
// After someone's first pigeon: offer to tell them when the reply lands. Asked once per phone.
async function offerNotify(instant) {
  if (HUB) return;
  if (S.pushOn || S.me?.notifyEmail || S.notifyAsked) return;
  S.notifyAsked = true;
  if (await idb.get("notify-asked")) return;
  await idb.set("notify-asked", true);
  const ps = pushState(), when = instant ? "they reply" : "the reply lands";
  if (ps === "off") toast(`Want to hear when ${when}?`, "Notify Me", () => pushEnable());
  else if (S.emailOn) toast(`Want an email when ${when}?`, "Email Me", () => setEmailNotify(true));
  // (How: the steps, there and then; the Account tab has none to show where Chat has an account page)
  else if (ps === "homescreen") toast(`Add Chat to your Home Screen to get notified when ${when}.`, "How", () => toast("Tap Share, then Add to Home Screen, and open Chat from there."));
}
async function openFlightLog(at) {
  const sh = S.sheet = { type: "flightlog", data: null }; renderSheet();
  try {
    sh.data = await api("flight-log"); if (S.sheet !== sh) return;
    shapesLoad();                       // (the passport's country outlines, fetched now: it opens as a book straight away)
    renderSheet();
    // straight to the looks, once they're drawn (that can wait until the sheet is up)
    if (at === "skins") { const t0 = performance.now(), go = () => { const el = $(".badges.skins", $layer)?.previousElementSibling; if (el) return setTimeout(() => el.scrollIntoView({ block: "start", behavior: "smooth" }), 150); if (performance.now() - t0 < 2000 && S.sheet) setTimeout(go, 100); }; go(); }
  }
  catch (err) { if (S.sheet === sh) { S.sheet = null; renderSheet(); } toast(esc(err.message)); }
}
// Links from notifications and emails: #open=<friend> opens that chat,
// #requests the friend requests, #account the Account tab, #flightlog your
// Flight Log; and from the site's other apps, #share=<words>, to send to a
// friend (it waits in the message box of the next chat you open). Opened
// while signed out, they wait until you've signed in. With a card beside the
// words (&card=, pigeon/cards.js), Send to a Friend opens with it instead.
function openLink(hash) {
  const o = /#open=([0-9a-f-]{36})/.exec(hash || ""), rq = /#requests/.test(hash || ""), acc = /#account\b/.test(hash || ""), log = /#flightlog\b/.test(hash || "");
  let sh = null, card = null;
  try { sh = /#share=/.test(hash || "") ? (new URLSearchParams(String(hash).slice(1)).get("share") || "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, 500) : null; } catch (_) {}
  // (the card never trusted: unpacked and checked field by field, any Fitness share id dropped, and only ever filling in the sheet)
  if (sh != null) try { const r = readShareHash(String(hash)); card = r?.card || null; if (typeof r?.words === "string") sh = r.words; } catch (_) { card = null; }
  if (!o && !rq && !acc && !log && !sh && !card) return false;
  if (location.hash) history.replaceState(null, "", location.pathname);
  if (!S.me) { S.pendingLink = hash; return true; }
  closePop(); S.sheet = null; renderSheet();
  // (sent from another page of the hub: back= that page, a path of this site's only, gone back to once it's sent)
  const back = HUB ? hashPath(hash, "back") : null;
  if (card) { go("messages"); openSendSheet(card, { words: sh || "", link: true, back }); return true; }
  if (sh) { S.share = sh; go("messages"); toast("Pick who to send it to. It’s waiting in the message box."); return true; }
  if (log) { go("account"); openFlightLog(); }
  else if (acc) go("account");
  else if (o && (friend(o[1]) || group(o[1]))) go("chat", o[1]);
  else { go("friends"); if (S.incoming.length) { S.sheet = { type: "requests" }; renderSheet(); } }
  return true;
}
let nowBusy = false, nowFailAt = -1e9, nowSoon = 0, nowNext = null;
async function nowFor(cards) {
  // (asked while another is on its way: asked again as soon as that one's answered, so a sheet opened meanwhile still fills)
  if (nowBusy) { nowNext = [...(nowNext || []), ...cards].slice(-24); return; }
  if (document.hidden || Date.now() - nowFailAt < 60e3) return;
  const items = new Map(); let fit = 0;
  for (const c of cards) {
    const k = keyOfCard(c), had = k && S.cardNow.get(k);
    if (!k || items.has(k) || (had && now() - had.at < (NOW_KEEP[c.kind] || 5 * MIN))) continue;
    let it = null; try { it = liveItem(c); } catch (_) {}
    if (!it || (c.kind === "fitness" && ++fit > 4)) continue;
    items.set(k, it); if (items.size >= 12) break;
  }
  if (!items.size) return;
  nowBusy = true;
  try {
    const r = await api("card-now", { method: "POST", body: { items: [...items.values()] } }), ks = [...items.keys()], t = now();
    (Array.isArray(r.now) ? r.now : []).forEach((v, i) => { if (ks[i] && v && typeof v === "object" && !v.quiet) S.cardNow.set(ks[i], { at: t, v }); });
    if (S.view === "chat") render();
    if (S.sheet?.type === "send" || S.sheet?.type === "askback") renderSheet();
  } catch (_) { nowFailAt = Date.now(); }
  finally { nowBusy = false; }
  const next = nowNext; nowNext = null;
  if (next) nowFor(next);
}
// A chat drawn: its live cards (newest first, a dozen at most), asked for together, once in 30 s, not while hidden
function liveSoon(chat) {
  if (!chat || document.hidden || now() - (nowAsked.get(chat) || 0) < 30e3) return;
  clearTimeout(nowSoon);
  nowSoon = setTimeout(() => {
    if (S.view !== "chat" || S.chat !== chat || !S.me) return;
    const g = group(chat), cards = [], t = now();
    for (const m of [...(S.msgs.get(chat) || [])].reverse()) {
      if ((m.flying && m.from !== S.me.id) || m.lost || m.recalled) continue;
      const c = partsOf(S.plain.get(m.id))?.card;
      if (!c || (g && c.kind === "fitness")) continue;
      let live = false; try { live = isLive(c, { landedAt: m.deliverAt, mine: m.from === S.me.id, now: t }); } catch (_) {}
      if (live) cards.push(c);
      if (cards.length >= 24) break;
    }
    if (!cards.length) return;
    nowAsked.set(chat, t); nowFor(cards);
  }, 400);
}

/* ---------- a card in its letter ---------- */
// The card part of a letter (its card, a request, an invite, an answer), drawn by pigeon/cardview.js: { html, sig },
// or null for words only (and words only, never a blank, if drawing it fails)
function cardBlock(f, m, p, g) {
  const pp = partsOf(p, !!g); if (!pp || !(pp.card || pp.plan || pp.ans || pp.when)) return null;
  try {
    const mine = m.from === S.me.id, who = first(f?.name || "A friend"), t = now(), tz = MY_TZ, id = m.id;
    const list = S.msgs.get(S.chat) || [];
    const any = (fn) => list.some((x) => x.id !== id && fn(x, partsOf(S.plain.get(x.id), !!g)));
    // (answered by you: a ride's invite by its letter's id (re), a time to talk by its own (id))
    const answered = () => any((x, q) => x.from === S.me.id && (q?.ans?.re === id || q?.ans?.id === id));
    // (the weather where a friend is: "Where Leo is" on yours, "Where you are" only on that friend's own phone)
    const one = (c, mineC, landedAt) => {
      const live = !(g && c.kind === "fitness") && isLive(c, { landedAt, mine: mineC, now: t });
      return { live, html: cardHtml(c, { now: live ? nowVal(c) : null, viewAt: t, sentAt: m.sentAt, live, mine: mineC, links: cardLinks(c), tz, who: mineC ? who : "", me: S.me.id }), sig: live ? `${nowHad(c)?.at || "w"}` : "s" };
    };
    let html = "", sig = `${Math.floor(t / 600e3)}`;            // (phrased for when it's seen: "Rain due 15:00", then "Rain was due 15:00")
    if (pp.when && !pp.ans) {
      // a time to talk (one to one only): Yes, Another Time (its other times), No; and once a friend's said Yes to yours,
      // it's in your Today, as theirs is (time-offer: the backstop for an invite whose Yes came before yours was written)
      const done = !mine && answered();
      html = whenHtml(pp.when, { mine, who, id, canAnswer: !g && !mine && !done, tz, viewAt: t, showLater: S.laterOpen === id });
      sig += `w${done ? 1 : 0}${S.laterOpen === id ? "l" : ""}`;
    } else if (pp.ans) {
      const done = !mine && answered();
      html = answerHtml(pp.ans, { mine, who, id, canAnswer: !g && !mine && !done && pp.ans.a === "later" && pp.ans.plan?.start > t, tz, viewAt: t });
      sig += `a${done ? 1 : 0}`;
      if (!g && !mine && pp.ans.a === "yes" && pp.ans.plan) offerSoon(m, pp.ans, f);
      else if (!g && mine && pp.ans.a === "yes" && pp.ans.plan) answerArrived(m, pp.ans, f);
      else if (!g && !mine && pp.ans.a === "yes" && pp.ans.id) timeSoon(m, pp.ans, f);
    } else if (pp.plan) {
      const done = !mine && answered();
      if (pp.card) { const c = one(pp.card, mine, m.deliverAt); html += c.html; sig += c.sig; }
      html += inviteHtml(pp.plan, { mine, who, id, canAnswer: !g && !mine && !done, tz, viewAt: t, showLater: S.laterOpen === id });
      if (S.laterOpen === id && !done && !mine && !/planlater|cd-later/.test(html)) html += laterChips(pp.plan, id);
      sig += `p${done ? 1 : 0}${pp.plan.start < t ? "x" : ""}${S.laterOpen === id ? "l" : ""}`;
    } else {
      // (only with the request it answers: a letter that asked, of this kind, from the other one of you two)
      const c = pp.card, orig = pp.re && list.find((x) => x.id === pp.re.ask && x.from !== m.from), op = orig && partsOf(S.plain.get(orig.id));
      const oc = op?.ask && op.card && op.ask.kind === c.kind && op.card.kind === c.kind ? op.card : null;
      if (oc && !g) {
        // a "How's yours?" answered: both, side by side, you on the left (on both phones)
        const origMine = orig.from === S.me.id, [mc, tc] = origMine ? [oc, c] : [c, oc], [ma, ta] = origMine ? [orig, m] : [m, orig];
        const lm = isLive(mc, { landedAt: ma.deliverAt, mine: true, now: t }), lt = isLive(tc, { landedAt: ta.deliverAt, mine: false, now: t });
        html = sideBySideHtml(mc, tc, { nowMine: lm ? nowVal(mc) : null, nowTheirs: lt ? nowVal(tc) : null, who, viewAt: t, tz });
        sig += `b${lm ? nowHad(mc)?.at || "w" : ""}${lt ? nowHad(tc)?.at || "w" : ""}`;
      } else {
        const one1 = one(c, mine, m.deliverAt); html = one1.html; sig += one1.sig;
        if (pp.ask && !g) {
          const state = mine ? (any((x, q) => x.from !== S.me.id && q?.re?.ask === id) ? "sent" : "open")
            : any((x, q) => x.from === S.me.id && q?.re?.ask === id) ? "sent" : keptList("inflight-askno").includes(id) ? "declined" : "open";
          html += askHtml(pp.ask, { mine, who, state, id });
          sig += state;
        }
      }
    }
    return html ? { html: linkActs(html), sig } : null;
  } catch (e) { console.warn("card", e?.message); return null; }
}
// A plan said yes to, in each person's Fitness to add (nothing changes in anyone's plan until they add it there)
// (extra: with, the friend's id, so the server knows which friend it's with, once it's checked you're friends; re, the
// invite a Yes answers; state "pending" and opts, the inviter's own record as the invite goes)
const fitOffer = (id, plan, f, role, extra = {}) => api("fit-offer", { method: "POST", body: { id, start: plan.start, stop: plan.end, tz: plan.tz || MY_TZ, sport: plan.sport, wid: plan.wid, name: plan.name, secs: plan.secs, who: first(f?.name || "A friend").slice(0, 40), role, far: !!plan.far, dry: !!plan.dry, ...extra } });
// (only what your own letter offered: its workout, at its time or one of its other times; never what the answer says of its own)
function offerSoon(m, ans, f) {
  if (group(S.chat) || m.from === S.me.id) return;
  const o = (S.msgs.get(S.chat) || []).find((x) => x.id === ans.re), op = o && o.from === S.me.id ? partsOf(S.plain.get(o.id)) : null;
  const mineP = op?.plan || (op?.ans?.a === "later" ? op.ans.plan : null), a = ans.plan;
  const w = mineP && [mineP, ...(op.plan ? mineP.opts || [] : [])].find((x) => x.start === a.start && x.end === a.end);
  if (!w || !(w.end > now()) || offerBusy.has(m.id) || keptList("inflight-offered").includes(m.id)) return;
  offerBusy.add(m.id);
  // (the backstop, for every invite: the server agrees nothing twice, and this is what an invite from an older Chat has)
  setTimeout(() => fitOffer(m.id, { ...mineP, start: w.start, end: w.end, dry: w.dry === true }, f, "asked", { with: f.id, re: ans.re }).then(() => { keepIn("inflight-offered", m.id); toast("In Fitness, to add to your plan."); }, () => {}), 0);
}

// your own Yes whose reply never came, seen in the chat after all (it reached the server, and the chat now has it): it's
// in your Fitness as a tap again would have put it, as its buttons are gone
function answerArrived(m, ans, f) {
  const u = replyUnsure.get(ans.re); if (!u || u.id !== m.id || offerBusy.has(m.id)) return;
  replyUnsure.delete(ans.re); offerBusy.add(m.id);
  setTimeout(() => fitOffer(m.id, ans.plan, f, "answered", { with: f.id, re: ans.re }).then(() => toast("In Fitness, to add to your plan."), () => {}), 0);
}

/* ---------- sending one letter ---------- */
// A Fitness share id for a card about to go (made now, at Send, never before): the card with it, or without one
async function shareRef(card) {
  if (card?.kind !== "fitness") return { card, id: null };
  const sn = card.snap || {};
  try {
    const r = await api("fit-share", { method: "POST", body: { day: sn.day, tz: sn.tz || MY_TZ, sport: sn.sport } });
    if (typeof r.id === "string" && /^[A-Za-z0-9_-]{22}$/.test(r.id)) return { card: { ...card, ref: { share: r.id } }, id: r.id };
  } catch (_) {}
  return { card: noRef(card), id: null };
}
const dropRef = (id) => { if (id) api("fit-share", { method: "POST", body: { drop: id } }).catch(() => {}); };
const openSendSheet = viaLater("openSendSheet");
// (the engine's, which has later.js before it's ready)
const sendRows = (s) => LATER?.sendRows(s) || [];
const sendRun = viaLater("sendRun");
// A card in a letter, sent on: your own of any kind; a friend's only if it's public (a forecast, a stock's move)
function cardFwd(id) {
  const m = (S.msgs.get(S.chat) || []).find((x) => x.id === id), c = m && partsOf(S.plain.get(id))?.card;
  let ok = false; try { ok = !!c && canForward(c, { mine: m.from === S.me.id }); } catch (_) {}
  if (ok) openSendSheet(noRef(c), { words: c.say || "" });
}
const openFromApps = viaLater("openFromApps");
// a friend's Yes to your own time to talk, seen: the server told it's agreed (the backstop: for an invite written
// before its Yes, or from an older Chat; the server changes nothing that's agreed already). Once per phone
function timeSoon(m, ans, f) {
  if (group(S.chat) || m.from === S.me.id || !f) return;
  const o = (S.msgs.get(S.chat) || []).find((x) => x.id === ans.id), w = o && o.from === S.me.id ? partsOf(S.plain.get(o.id), false)?.when : null;
  if (!w || !Number.isFinite(ans.start) || ![w.start, ...(w.opts || [])].includes(ans.start) || !(ans.start + w.mins * MIN > now())) return;
  const k = `${ans.id}:${m.id}`;
  if (offerBusy.has(k) || keptList("inflight-timed").includes(k)) return;
  offerBusy.add(k);
  setTimeout(() => api("time-offer", { method: "POST", body: timeBody(ans.id, w, ans.start, f, { role: "asked" }) }).then(() => keepIn("inflight-timed", k), () => offerBusy.delete(k)), 0);
}
let engineKey = false;
const engineState = () => (!S.token || !S.me || !S.priv ? (engineKey ? "key" : "signin") : S.locked ? "locked" : "ready");
// share: the send sheet over the page, with the card; → once it's sent ({ ok: true, say }), shut ({ ok: false, why }),
// or refused (false: not ready, or no card that passes)
// (bySendTo: the sheet sendTo opened for a friend it couldn't send to in one tap; once it's sent, the page's sendTo says
// so from the answer, so the engine doesn't say it too)
function engineShare(words, packed, { to } = {}, bySendTo = false) {
  if (engineState() !== "ready") return Promise.resolve(false);
  const x = engineCard(words, packed); if (!x) return Promise.resolve(false);
  return new Promise((ok) => {
    const en = { finished: false, bySendTo, done: (r) => { if (en.finished) return; en.finished = true; ok(r); } };
    closePop();
    openSendSheet(x.card, { words: x.words, link: true, engine: en, to: typeof to === "string" ? to : null });
    if (S.sheet?.engine !== en) en.done(false);
  });
}
// sendTo: one tap, to one friend whose key you trust and that hasn't changed (or a group, every one of theirs so),
// as the sheet's Send would; anyone else, the sheet with them chosen
async function engineSendOne(id, words, packed) {
  if (engineState() !== "ready") return { ok: false, why: engineState() };
  const x = engineCard(words, packed); if (!x) return { ok: false, why: "card" };
  const f = friend(id), g = !f && group(id);
  if ((!f && !g) || f?.keyChanged || (g && others(g).some((p) => p.keyChanged))) return engineShare(words, packed, { to: id }, true);
  const s = { type: "send", card: x.card, base: String(x.words || x.card.say || cardWords(x.card) || "").trim().slice(0, 500), words: "", edited: false, link: true, engine: null, back: null,
    pick: [], when: "now", ask: false, plan: false, together: null, win: 0, rain: null, seen: new Map(), asked: [], busy: false, progress: null, err: "", note: "" };
  if (!sendRows(s).some((r) => r.id === id && r.can)) return engineShare(words, packed, { to: id }, true);
  s.pick = [id];
  const r = await sendRun(s);
  if (!r) return { ok: false, why: s.err || "offline" };
  if (r.failed.length) return { ok: false, why: "failed", say: r.results.find((x) => !x.ok)?.err || "Couldn’t send it." };
  sync().catch(() => {});
  return { ok: true, say: r.say || "Sent" };
}
// one chat's messages from them since your last (5 at most), read and opened here, in memory: nothing marked read,
// nothing kept. after: only those that landed at or after it. → digest.js's item | null
async function waitingItem(id, after = -Infinity) {
  const f = friend(id), g = !f && group(id); if (!f && !g) return null;
  // (quiet=1, as the engine's sync: Today being open isn't a day you used Chats, where the server reads it)
  const d = await api(f ? `messages?with=${encodeURIComponent(id)}&quiet=1` : `group-messages?id=${encodeURIComponent(id)}&quiet=1`);
  const list = Array.isArray(d.messages) ? d.messages : [];
  let i = list.length - 1; while (i >= 0 && list[i].from !== S.me.id) i--;
  const theirs = list.slice(i + 1).filter((m) => m.from !== S.me.id && !m.flying && !m.lost && !m.waiting && (m.deliverAt || 0) >= after).slice(-5);
  if (!theirs.length) return null;
  for (const m of theirs) { try { if (g) await decryptGroup(g, m); else await decrypt(id, m); } catch (_) {} }
  const msgs = theirs.map((m) => digestMsg(m, !!g)).filter(Boolean);
  return msgs.length ? { id, first: g ? g.name : first(f.name), at: theirs.at(-1).deliverAt, msgs } : null;
}
async function engineWaiting({ ids, stocks } = {}) {
  if (engineState() !== "ready") return [];
  if (Array.isArray(stocks)) S.stocks = stocks.filter((x) => x && typeof x === "object" && (typeof x.sym === "string" || typeof x.name === "string"))
    .slice(0, 50).map((x) => ({ sym: typeof x.sym === "string" ? x.sym.slice(0, 12) : undefined, name: typeof x.name === "string" ? x.name.slice(0, 60) : undefined }));
  const want = [...new Set((Array.isArray(ids) ? ids : []).filter((x) => typeof x === "string" && x.length <= 64))].slice(0, 6), items = [];
  for (const id of want) { try { const it = await waitingItem(id); if (it) items.push(it); } catch (_) {} }
  try { return waitingDigest(items, { stocks: S.stocks || [], now: Date.now() }); } catch (_) { return []; }
}
// their messages delivered at or after t, the same way: → { said, at } | null
async function engineSince(id, t) {
  if (engineState() !== "ready" || typeof id !== "string" || !Number.isFinite(t)) return null;
  try {
    const it = await waitingItem(id, t); if (!it) return null;
    const d = waitingDigest([it], { stocks: S.stocks || [], now: Date.now() })[0];
    return d ? { said: d.said, at: d.at } : null;
  } catch (_) { return null; }
}
async function engineSignOut() {
  await endChatSession();
  await forget(true);
  engineKey = false;
  return true;
}
function engineReady() {
  window.IFLChat = makeIFLChat({ state: engineState, share: engineShare, sendOne: engineSendOne, waiting: engineWaiting, since: engineSince,
    refresh: () => (S.token && S.priv ? sync().then(() => true, () => false) : Promise.resolve(false)), signOut: engineSignOut,
    tapped: () => { try { return tappedOn(parent.navigator, UA_GET, ACTIVE_GET); } catch (_) { return false; } } });
  try { parent.dispatchEvent(new parent.Event("ifl-chat-ready")); } catch (_) {}
}
// At the top, at the hub: a card handed over by the engine's Write More in the Chat (this tab's own storage, once, for
// ten minutes), waiting above that chat's box, checked again as any card is. Kept till the chat it's for is known here
function takeWait() {
  if (!HUB || ENGINE) return;
  let w = null; try { w = JSON.parse(sessionStorage.getItem(WAIT_KEY) || "null"); } catch (_) {}
  if (!w) return;
  const drop = () => { try { sessionStorage.removeItem(WAIT_KEY); } catch (_) {} };
  if (typeof w.chat !== "string" || !(Date.now() - w.at < 10 * MIN)) return drop();
  if (!chatOf(w.chat)) return;
  drop();
  let card = null; try { card = normCard(w.card, { from: "hash" }); } catch (_) {}
  if (!card || (card.there && (group(w.chat) || !canForward(card, { mine: true, to: w.chat })))) return;
  S.cardWait = { chat: w.chat, card };
  if (S.view === "chat") renderCompose();
}
async function engineStart() {
  // (a computer: Chat doesn't run there, so the page sends through Chats' own address at once, which says so)
  if (document.documentElement.dataset.device === "computer") return engineReady();
  // (its one sheet is later.js's: loaded alongside, and there before it says it's ready)
  const sheets = later().catch(() => {});
  engineKeyboard();
  try {
    const saved = await idb.get("session");
    if (saved?.token && saved.priv) {
      S.token = saved.token; S.me = saved.me; S.priv = saved.priv; S.myPub = saved.pub || saved.me.pub;
      S.fp = await E2E.fingerprint(S.myPub);
      S.pins = (await idb.get("pins:" + saved.me.id)) || {};
      if (Object.keys(S.pins).length) await restorePins(); else S.pinsWait = restorePins().catch(() => {}).finally(() => { S.pinsWait = null; });
      if (lockPrefs()) S.locked = true;
      S.view = "engine"; render();
      await sync();
    } else {
      // (signed in to InFlite by the site's cookie, with Chat's key not on this phone yet: key; else signed out)
      const r = await api("resume", { method: "POST", body: {} }).catch(() => null);
      engineKey = !!r?.signedIn;
    }
  } catch (e) { console.warn("engine", e?.message); }
  await sheets;
  engineReady();
}

// At the old address: say where Chat went (at most once a day, and from Account any time)
function movedNote(force) {
  if (!NEW_HOME) return;
  try { const last = Number(localStorage.getItem("inflight-movednote") || 0); if (!force && Date.now() - last < DAY) return; localStorage.setItem("inflight-movednote", String(Date.now())); } catch (_) {}
  if (!force && (S.locked || S.sheet)) return;
  S.sheet = { type: "moved" }; renderSheet();
}

async function start() {
  // the engine: in a frame of another page of the hub, its own start (no screen, no timers, one quiet sync)
  if (ENGINE) { mount(); return engineStart(); }
  if (document.documentElement.dataset.device === "computer") {
    // (a sign-in handed back is no use here: out of the address, and so out of the code to scan)
    if (/^#signin=/.test(location.hash)) history.replaceState(null, "", location.pathname);
    return notAvailable();
  }
  // at the old address, signed out in a browser: straight to the new one, with whatever link
  // brought you (an invite, a reset); a Home Screen app stays, to say how to move (movedNote)
  if (NEW_HOME && !standalone() && !(await idb.get("session"))?.token) return location.replace(`${NEW_HOME}/${location.hash}`);
  mount();
  textSize(); window.addEventListener("focus", textSize);
  // back from signing in on the account's page, with the code it handed back (taken out of the address at once)
  const signedBack = /^#signin=([A-Za-z0-9_-]{20,64})(?:&|$)/.exec(location.hash)?.[1];
  const you = signedBack ? new URLSearchParams(location.hash.slice(1)).get("f") : null;
  if (signedBack) history.replaceState(null, "", location.pathname);
  // (it comes in under the account's page's last picture, which theme.js has drawn already: app.js's own copy now)
  if (signedBack) arrival = arriving(you); else document.documentElement.classList.remove("arriving");
  if (/#(open=|requests|account\b|flightlog\b|share=)/.test(location.hash)) { S.pendingLink = location.hash; history.replaceState(null, "", location.pathname); }
  // signing in for the whole of InFlite, asked from another page of the hub (Today's Sign In: #signin-start&then=/):
  // straight to the sign-in page, and back to that page once it's done (then, a path of this site's only)
  const startIn = /^#signin-start(?:&|$)/.test(location.hash), thenTo = startIn && HUB ? hashPath(location.hash, "then") : null;
  if (startIn) history.replaceState(null, "", location.pathname);
  // (its welcome, while the trip gets ready, says "Signing in…" and takes no tap; then kept for the visit, so a sign-in
  // tried again by hand, back from the account's page say, still ends where it was asked from)
  if (startIn) { S.signingIn = true; S.thenTo = thenTo; }
  navigator.serviceWorker?.addEventListener?.("message", (e) => { if (e.data?.inflight === "open") openLink(e.data.hash); else if (e.data?.inflight === "sync" && S.me) { sync(); pushTag(e.data.tag); } });
  const m = /#add=([A-Za-z0-9_]{3,20})/.exec(location.hash);
  if (m) { keepAdd(m[1].toLowerCase()); history.replaceState(null, "", location.pathname); }
  else S.pendingAdd = keptAdd();                 // (a friend's link from before, still to use: making the account on its page in between)
  // a confirm-your-email link: works signed in or not, on any phone
  const cf = /#verify=([A-Za-z0-9_-]{40,50})/.exec(location.hash);
  if (cf) { history.replaceState(null, "", location.pathname); confirmEmail(cf[1]); }
  // an invite, or a reset link (from before they were the account's page's): passed on to it
  const away = /#(invite|reset)=([A-Za-z0-9_-]{40,50})/.exec(location.hash);
  if (away) return location.replace(toAccount(`#${away[1]}=${away[2]}`));
  if (!window.crypto?.subtle || !window.indexedDB) { S.signingIn = false; S.view = "welcome"; render(); arrival?.away(); return toast("This browser can’t run Chat’s encryption. Try Safari or Chrome."); }
  // the old address asked for what it kept: signed in here already, that's only clearing it, done alongside; signed out,
  // the welcome is up while it's asked (what it hands over, a sign-in, is taken up below)
  if ((await idb.get("session"))?.token) moveIn().catch(() => {});
  else {
    let fresh = false; try { fresh = !!OLD_HOME && !localStorage.getItem("inflight-movedin"); } catch (_) {}
    if (fresh) { S.view = "welcome"; render(); }
    await moveIn().catch(() => {});
  }
  const saved = await idb.get("session");
  if (saved?.token && saved.priv) {
    S.token = saved.token; S.me = saved.me; S.priv = saved.priv;
    S.myPub = saved.pub || saved.me.pub;          // sessions saved before this kept the key as it was at sign-in
    if (!saved.pub) idb.set("session", { ...saved, pub: S.myPub });
    S.fp = await E2E.fingerprint(S.myPub);
    S.pins = (await idb.get("pins:" + saved.me.id)) || {};
    // (none on the phone yet, a friendless account say: the copy on the server is asked for once the screen's up, below)
    const had = Object.keys(S.pins).length;
    if (had) { await restorePins(); if (!S.pinsUnread && !(await idb.get("pinsup:" + saved.me.id).catch(() => null))) savePins(); }      // trusted before backups: save them now
    // (that sign-in ended while the app was closed, signed out elsewhere: the welcome, as from the start)
    if (!S.token) { movedNote(); if (signedBack) signInBack(signedBack); else if (startIn) toAccountSignIn(null, "signin", { then: thenTo }); else resumeCheck(); } else {
    S.signingIn = false;
    // (a code for a sign-in, signed in already: one from elsewhere, used up and no more)
    if (signedBack) {
      try { localStorage.removeItem(SIGNIN_KEY); } catch (_) {}
      // (swapped already on the first frame: the sign-in it made, not wanted here, signed out again; else used up)
      if (window.arvSwap?.code === signedBack) window.arvSwap.answer.then((x) => { if (x.ok && x.d?.token) fetch("/api/pigeon/logout", { method: "POST", headers: { Authorization: "Bearer " + x.d.token } }).catch(() => {}); }, () => {});
      else api("handback", { method: "POST", body: { code: signedBack, verifier: "" } }).catch(() => {});
      window.arvSwap = null;
    }
    // (signed in here already, and asked to sign in from another page of the hub: back there, nothing to do)
    if (startIn && thenTo && thenTo !== location.pathname) return location.replace(thenTo);
    if (IN_PAGE && !signedBack && !startIn && !/^#(signin|verify=|invite=|reset=|account\b)/.test(IN_AT)) return location.replace("/pigeon/" + IN_AT);
    S.view = S.pendingAdd ? "friends" : "messages";
    if (lockPrefs()) S.locked = true;               // the app lock: locked before anything is drawn
    await cacheLoad();                             // what you saw last time, at once
    await outboxLoad();
    await draftsLoad();
    render();
    // (nothing trusted on this phone yet: the copy on the server, fetched now, and waited for by any sync before it
    // trusts a key it shows, not by what's drawn above)
    if (!had) S.pinsWait = restorePins().catch(() => {}).finally(() => { S.pinsWait = null; });
    arrival?.away();                               // (and the account's page's sky it came in under clears to it)
    // (the app is up by now: anything below going wrong mustn't stop the polling and the rest)
    try {
      // back from an update: the chat you were in (if it was moments ago: IFL.updates)
      const here = IFL.here("chat");
      if (here?.chat && !S.pendingLink && (friend(here.chat) || group(here.chat))) S.pendingLink = "#open=" + here.chat;
      takeWait();
      // a chat to open (a notification, or the one you were in) that's already on this phone: at once, not after the network
      if (S.pendingLink && !S.locked) { const id = /#open=([\w-]+)/.exec(S.pendingLink)?.[1]; if (id && (friend(id) || group(id))) { const h = S.pendingLink; S.pendingLink = null; openLink(h); } }
      await sync();
      outboxFlush();
      takeWait();
      if (S.me && S.me.lat == null && !S.me.moon) go("locpick");
      else if (S.pendingAdd) { S.sheet = { type: "addfriend" }; renderSheet(); }
      else if (S.pendingLink) { const h = S.pendingLink; S.pendingLink = null; openLink(h); }
      refreshPush(); autoLocate(); movedNote();
      if (ASK_NOTIFY) setTimeout(askNotify, 600);
      // (an old Home Screen icon, off the hub: once, that InFlite is one app now, and notifications here can be turned off)
      if (!HUB) IFL.hub?.moved?.("chat", { off: () => pushDisable(true) });
    } catch (e) { console.error("start", e); }
    }
  } else {
    if (S.view !== "welcome") go("welcome"); movedNote();
    if (signedBack) signInBack(signedBack);
    else if (startIn) toAccountSignIn(null, "signin", { then: thenTo });
    else resumeCheck();
  }
  // (Chat as it was before you went to sign in, brought back by the browser: anew, if you're signed in now)
  addEventListener("pageshow", (e) => { if (e.persisted && !S.me) idb.get("session").then((x) => (x?.token ? location.reload() : resumeCheck()), () => {}); });
  // an add-a-friend link opened while Chat is already open in this tab (an invite or a reset link: passed on)
  window.addEventListener("hashchange", async () => {
    if (openLink(location.hash)) return;
    const away = /#(invite|reset)=([A-Za-z0-9_-]{40,50})/.exec(location.hash);
    if (away) { history.replaceState(null, "", location.pathname); return location.assign(toAccount(`#${away[1]}=${away[2]}`)); }
    const cf = /#verify=([A-Za-z0-9_-]{40,50})/.exec(location.hash);
    if (cf) { history.replaceState(null, "", location.pathname); return confirmEmail(cf[1]); }
    const a = /#add=([A-Za-z0-9_]{3,20})/.exec(location.hash);
    if (!a) return;
    history.replaceState(null, "", location.pathname);
    keepAdd(a[1].toLowerCase()); if (S.me) { go("friends"); S.sheet = { type: "addfriend" }; renderSheet(); }
  });
  setInterval(() => { if (!AUTH_VIEWS.has(S.view) && $view) live(); flightCheck(); pulseTick(); }, 1000);
  // every 15 s while open; after failures, less often (up to every 2 minutes) until one works
  let skipped = 0;
  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    const every = Math.min(8, 2 ** Math.max(0, (S.syncFails || 0) - 1));
    if (++skipped < every) return;
    skipped = 0; sync();
  }, POLL_MS);
  window.addEventListener("online", () => { S.syncFails = 0; S.live.fullAt.clear(); S.live.fails = 0; sync(); pulseNow(); });
  window.addEventListener("offline", () => S.live.fullAt.clear());
  setInterval(() => { if (document.visibilityState === "visible") autoLocate(); }, AUTO_EVERY);
  laterSoon();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { sync(); autoLocate(); pulseNow(); } else { stopLocWatch(); if (rec) recStop(false); draftsSave(); pulseHide(); } });     // (a recording stops when you leave the app; what's in the box is kept)
}

/* ---------------- updates ----------------
   A new version's put in by itself, the same in every app (InFlite's menu: IFL.updates): never while you're writing,
   recording, sending, playing a voice note, signing in or in a sheet; the chat you were in kept for it, and opened
   again (start). */
if (!ENGINE) IFL.updates({ app: "chat", build: APP_VERSION,
  busy: () => !!(S.sheet || S.attach || ($ta && $ta.value.trim()) || (AUTH_VIEWS.has(S.view) && S.view !== "welcome") || $(".asheet, .menu-pop")
    || inField(document.activeElement) || rec || onceOpen || (S.player && !S.player.paused) || S.busy),
  save: () => (S.me && S.view === "chat" && S.chat ? { chat: S.chat } : null) });
// (and its version, kept for your account's page, and said once if it's new since last time, with what's new)
if (!ENGINE) IFL.built("chat", APP_VERSION, APP_NEWS);
// When a pigeon you can see lands, fetch it straight away instead of waiting for the next poll.
let nextLanding = 0;
function flightCheck() {
  if (!S.me) return;
  const t = now();
  const lands = [];
  for (const f of S.friends) if (f.last?.flying) lands.push(f.last.deliverAt);
  // (only the chat on screen: sync fetches no other, so a chat you've left keeps the copy it had, its pigeons still "flying")
  const open = S.view === "chat" && S.chat && !S.locked ? S.msgs.get(S.chat) : null;
  for (const m of open || []) if (m.flying) lands.push(m.waiting ? m.sentAt : m.deliverAt);
  const due = lands.filter((x) => x <= t);
  if (due.length && Date.now() > nextLanding) { nextLanding = Date.now() + 5000; setTimeout(() => { S.live.forceChat = true; sync(); }, 1500); }
}
// if starting goes wrong, say so and offer a way out, rather than "Opening Chat…" for ever
function bootFail(err) {
  console.error("start", err);
  document.documentElement.classList.remove("arriving"); arrival?.away();      // (never the account's page's sky over what went wrong)
  if (S.view !== "loading" && $view?.firstElementChild && !$(".loading", root())) return;
  try { if (S.me?.id) idb.del("cache:" + S.me.id); } catch (_) {}
  const scr = root(); if (!scr) return;
  scr.innerHTML = `<div class="bootfail" role="alert"><div class="appicon">${I.bird}</div><h1>Chat couldn’t open</h1>
    <p>Something on this phone got in the way. Your messages are safe: they’re on the server, and your key is still here.</p>
    <button type="button" class="btn wide" id="bootretry">Try Again</button></div>`;
  $("#bootretry")?.addEventListener("click", () => location.reload());
}
window.addEventListener("unhandledrejection", (e) => { if (S.view === "loading") bootFail(e.reason); });
// the copy of the app kept for opening with no signal (and notifications) live in the service worker
// (never the engine's: the page it's in has its own, and the hub's worker holds its notifications)
if (!ENGINE && "serviceWorker" in navigator && !IN_PAGE && document.documentElement.dataset.device !== "computer") navigator.serviceWorker.register("/pigeon/sw.js", { scope: "/pigeon/" }).catch(() => {});
start().catch(bootFail);
