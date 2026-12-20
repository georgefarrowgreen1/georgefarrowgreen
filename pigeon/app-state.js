// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// Where Chat is (the hub, the engine, its own page), its kinds of pigeon and of chat, its state (S) and what reads it,
// the passkeys' site, and the phone's own storage (idb).
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { fromB64url } from "./crypto.js";
import { linkParts } from "./links.js";
import { placeAt } from "./placegrid.js";
import { spaceFlight, spaceKinds } from "./space.js";
import { IFL } from "./shared/menu.js";
import { engineRule } from "./app-hub.js";

const HUB = !!IFL.hub?.on;
const ENGINE = engineRule(HUB, location.search, window, window.parent);
// Chat's own page at InFlite's /chats/in/ (One roof stage 3, S3-D8: signing in, unlocking and keys, while Chats is a
// module of InFlite's page at /chats/): no worker of its own registered there; signed in with nowhere asked to go back
// to, back to /chats/; and found signed in with no sign-in under way, on to /chats/ with its link (never all of Chat in
// that page). Written as /pigeon/in/ so each address says it as its own (functions/_app.js atRoot); nowhere else.
const IN_PAGE = ["/pigeon/in/", "/pigeon/in/index.html"].includes(location.pathname), IN_AT = IN_PAGE ? location.hash : "";
if (ENGINE) document.documentElement.classList.add("engine");
// the site, with the hub's next. or os. prefix taken off, for the account's page beside it
const hubSite = () => location.host.replace(/^(next|os)\./, "");
// (opened from the account's Notifications page to turn them on here: #notify, asked as soon as Chat's ready; never at
// the hub, where notifications are You's)
const ASK_NOTIFY = IFL.wantsAllow() && !HUB;

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const SPEED_KMH = 80, SWIFT_MAX = 9, TURBO_MAX = 3, ROCKET_MAX = 1;       // (said once it's in)
const KINDS = [["standard", "Standard", 1, 0], ["swift", "Swift", 2, SWIFT_MAX], ["turbo", "Turbo", 3, TURBO_MAX], ["rocket", "Rocket", 9, ROCKET_MAX]];
const KIND = Object.fromEntries(KINDS.map(([id, name, speed, max]) => [id, { name, speed, max }]));
// Rare pigeons: a look for your pigeons, unlocked by an achievement (the colour still says the kind)
const SKINS = {
  golden: { name: "Golden", badge: "Fleet", ring: "#f5c542" },
  midnight: { name: "Midnight", badge: "Long Haul", ring: "#8fa2ff" },
  storm: { name: "Storm", badge: "Tailwind Rider", ring: "#8ea3b8" },
  ember: { name: "Ember", badge: "Daredevil", ring: "#ff8a00" },
  comet: { name: "Comet", badge: "Rocket Mail", ring: "#7ad7ff" },
  rainbow: { name: "Rainbow", badge: "Around the World", ring: "#c86bff" },
  // seasonal: anyone's while the season lasts; ten pigeons in it and it's yours to keep
  spring: { name: "Blossom", badge: "Spring Migration", ring: "#ff8fb4", season: true },
  summer: { name: "Sunny", badge: "Summer Flyer", ring: "#ffc233", season: true },
  autumn: { name: "Russet", badge: "Autumn Leaves", ring: "#c8622a", season: true },
  winter: { name: "Frosty", badge: "Winter Wings", ring: "#9fd8ff", season: true },
};
// the seasons, as the server has them: [id, look, emoji, words, from [m, d], to [m, d]] (UTC days)
const SEASONS = [["spring", "Blossom", "🌸", "Spring migration", [3, 20], [4, 30]], ["summer", "Sunny", "☀️", "Summer", [6, 21], [8, 31]],
  ["autumn", "Russet", "🍂", "Autumn", [10, 1], [11, 15]], ["winter", "Frosty", "❄️", "Winter", [12, 1], [1, 6]]];
function seasonNow(t = now()) {
  const y = new Date(t).getUTCFullYear();
  for (const s of SEASONS) for (const sy of [y - 1, y]) {
    const from = Date.UTC(sy, s[4][0] - 1, s[4][1]), to = Date.UTC(s[5][0] < s[4][0] ? sy + 1 : sy, s[5][0] - 1, s[5][1]) + DAY;
    if (t >= from && t < to) return { id: s[0], look: s[1], emoji: s[2], words: s[3], from, to, key: `${s[0]}-${sy}` };
  }
  return null;
}
KIND.dumb = { name: "Dumb", speed: 1 / 3, max: 0 };
// a mystery pigeon: one a day, from no loft and on no one's turn; its kind is drawn as it takes off
KIND.mystery = { name: "Mystery", speed: 1, max: 1 };        // a secret: start a message with /dumb
// lunar pigeons (pigeon/moon.js): the only ones to, from or across the Moon, from lofts of their own
KIND.lunar = { name: "Lunar", speed: 1, max: 3 }; KIND.lunarx = { name: "Lunar Express", speed: 1, max: 1 };
// and the rest of the space pigeons (pigeon/space.js): laser to or from Mars, orbital round the Earth
KIND.laser = { name: "Laser", speed: 1, max: 5 }; KIND.orbital = { name: "Orbital", speed: 1, max: 2 };
const SPACE_KINDS = ["lunar", "lunarx", "laser", "orbital"];
// someone off the Earth (the Moon, or Mars): where (their end of a flight), and whether a chat with them is a space one
const endFor = (p) => (p?.moon ? { b: p.moon.b === "mars" ? "mars" : "moon", lat: p.moon.lat, lon: p.moon.lon, place: p.place } : p?.lat != null ? { b: "earth", lat: p.lat, lon: p.lon, place: p.place } : null);
const moonChat = (f) => !!f && !!(S.me?.moon || f.moon);
const kindsFor = (f) => spaceKinds(endFor(S.me), endFor(f)) || [];
const worldOf = (p) => (p?.moon ? (p.moon.b === "mars" ? "mars" : "moon") : p?.offEarth || "earth");
// how long a space pigeon takes now (Pigeon Death only hurries a lunar one: light and orbits don't)
// (an Earth end to the half degree, as the server keeps it: an orbit's pass can turn on a few miles)
const asSent = (e) => (e?.b === "earth" ? { ...e, lat: Math.round(e.lat * 2) / 2, lon: Math.round(e.lon * 2) / 2 } : e);
const spaceMs = (k, a, b) => spaceFlight(k, asSent(a), asSent(b), now(), S.me?.risky && k.startsWith("lunar") ? RISKY_SPEED : 1).ms;
// a name for a spot on Earth, for an orbit's path ("the North Atlantic", "France")
const whereOnEarth = (la, lo) => { const p = placeAt(la, lo); return p && p !== "land" ? p : null; };
const DUMB = /^\/dumb(?:\s+|$)/i;
// Pigeon Death (Account → Pigeons): 1.25× faster, but 1 in 100 is lost on the way
const RISKY_SPEED = 1.25;
const mySpeed = (kind) => KIND[kind].speed * (S.me?.risky ? RISKY_SPEED : 1);
const dumbText = () => DUMB.test($ta.value) ? $ta.value.replace(DUMB, "") : null;
const kindOf = (m) => (m && Object.hasOwn(KIND, m.pigeon) ? m.pigeon : m?.swift ? "swift" : "standard");
/* ---------- pigeons: a switch on each account ----------
   Off, Chat is a quick messenger: messages arrive as soon as they're sent, with no birds, maps or landing times. On,
   any one message can go by pigeon (the Now button in the message box), or a whole chat (its way, from its name).
   A copy of you from before the switch (no pigeons at all) counts as on. */
const pigeonsOn = () => S.me?.pigeons !== false;
const chatOf = (key) => friend(key) || group(key);
// a chat's usual way for what you send (a copy from before ways, with none: by pigeon, so nothing goes instant by mistake)
const wayOf = (c) => (c?.way ?? S.me?.newChats ?? "pigeon") === "instant" ? "instant" : "pigeon";
// how a chat's next message goes when nothing's been chosen for it with the button: its usual way (pigeons off: now)
const defaultNext = (c) => (pigeonsOn() && wayOf(c) === "pigeon" ? "pigeon" : "now");
// how this chat's next message goes: a choice made with the message box's button (S.next), else its usual way
const nextOf = (key) => (!pigeonsOn() ? "now" : S.next.get(key) ?? defaultNext(chatOf(key)));
// a time as "1h 05m" (or "45m", "1d 3h"), for how long a letter takes
const durPad = (ms) => { const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / HOUR), m = Math.round((ms % HOUR) / MIN); return d ? `${d}d ${h}h` : h ? `${h}h ${pad2(m)}m` : `${Math.max(1, m)}m`; };
const POLL_MS = 15000;
const AUTH_VIEWS = new Set(["welcome", "locpick", "pkoffer"]);
// before you're in: all under the welcome's night sky, which carries on from one to the next
const NIGHT_VIEWS = new Set(["welcome"]);

/* ---------------- state ---------------- */
const S = {
  token: null, me: null, priv: null, secretJwk: null, fp: "",
  friends: [], groups: [], incoming: [], outgoing: [], blocked: [], passkeys: [], skew: 0,
  view: "loading", chat: null, sheet: null, flash: "", err: "",
  msgs: new Map(), turns: new Map(), plain: new Map(), notes: new Map(), photos: new Map(), photoGone: new Set(),
  pairs: new Map(), pins: {}, attach: null, busy: false, stick: true,
  chatRaw: new Map(), outbox: [], viewedOnce: new Set(), pctx: new Map(), pendingAdd: null, offline: false, seenLanded: new Set(), fresh: new Map(), rise: new Map(), nav: null,
  avatars: new Map(), q: "", fq: "", chatFilter: "all", addMsg: null,
  reacts: new Map(), fly: new Map(), wxPlan: new Map(), gevents: new Map(), drafts: new Map(), draftChanges: new Map(), replyTo: null,
  birds: [], hall: [], birdPick: null,       // your named pigeons, your Hall of Fame, and the one picked to carry the next message ("none": unnamed)
  cardNow: new Map(), cardWait: null, laterOpen: null,   // cards' live "Now" (memory only), a card waiting above a chat's message box, an invite's other times shown
  next: new Map(), lines: new Map(),          // a chat's next message, as chosen with the message box's button ("now" | "pigeon"); a chat's way changes, as lines
  // the pulse (section "the pulse"): what's changed, typing, and when to ask next
  live: { since: Date.now(), seen: new Map(), typingIn: new Map(), typingOut: null, typingOk: true, quietSince: Date.now(), timer: 0, fails: 0, off: false,
    lastSync: 0, lastGroupLoad: new Map(), busy: false, again: false, lastAt: 0, next: 3000, okAt: 0, keyAt: 0, after: new Map(), fullAt: new Map(), tsig: "" },
};
const now = () => Date.now() + S.skew;
const $ = (sel, root = document) => root.querySelector(sel);
// passkeys belong to georgefarrowgreen.com, which lets Chat's address on inflite.ai use them (as the server has it: rpIdFor)
const RP_ID = /(^|\.)(georgefarrowgreen\.com|inflite\.ai)$/.test(location.hostname) ? "georgefarrowgreen.com" : location.hostname;
// (and from now on, a passkey made at Chat's address on inflite.ai is inflite.ai's own, needing nothing of the home site,
// with or without a signal: each saved passkey says whose it is (rp). The one this phone made or used last is noted, so
// its lock and "it's you" ask that site's, and name only that site's passkeys: a browser asks one site at a time)
const RP_NOTE = "inflight-rp";
function chatRp() {
  try { const r = localStorage.getItem(RP_NOTE); if (r) return r; } catch (_) {}
  const rps = new Set((S.passkeys || []).map((p) => p.rp || RP_ID));
  return rps.size === 1 ? [...rps][0] : RP_ID;
}
const noteRp = (rp) => { try { if (rp) localStorage.setItem(RP_NOTE, rp); } catch (_) {} };
const ofRp = (rp) => (S.passkeys || []).filter((p) => (p.rp || RP_ID) === rp).map((p) => ({ type: "public-key", id: fromB64url(p.id) }));
// where Chat is, as you'd type it: "georgefarrowgreen.com/pigeon" or "chat.inflite.ai"
// Chat lives at chat.inflite.ai now. At its old address (georgefarrowgreen.com/pigeon)
// this is where it went; null at the new address. (Locally, tests turn the old address on.)
const NEW_HOME = (() => {
  if (/^chat\./.test(location.host)) return null;
  let test = false; try { test = location.hostname === "localhost" && !!localStorage.getItem("inflight-test-moved"); } catch (_) {}
  return location.hostname === "georgefarrowgreen.com" || test ? `${location.protocol}//chat.${location.host}` : null;
})();
const HERE = () => `${location.host}${location.pathname.replace(/\/(index\.html)?$/, "").replace(/\/+$/, "")}`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// What's written, as it's shown: its lines kept, and its web addresses links that open outside Chat, in the browser
// (pigeon/links.js: only ever a web page)
const linked = (t) => linkParts(t).map((x) => (x.href ? `<a class="lnk" href="${esc(x.href)}" target="_blank" rel="noopener noreferrer" data-act="link">${esc(x.text)}</a>` : esc(x.text))).join("").replace(/\n/g, "<br>");

/* ---------------- this phone's storage (IndexedDB) ----------------
   Holds the session token and the private key as a non-extractable CryptoKey:
   usable by this app, but not readable even by its own code. */
const idb = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      // (iOS can leave an open hanging after a resume: give up after a few seconds rather than never start)
      const late = setTimeout(() => rej(new Error("This phone’s storage didn’t answer.")), 6000);
      const r = indexedDB.open("inflight", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => {
        clearTimeout(late); const db = r.result;
        db.onclose = () => { if (this.db === db) this.db = null; };   // dropped in the background: open it again next time
        // (and let go when another page needs it gone: the old address's copy, cleared from the new one)
        db.onversionchange = () => { try { db.close(); } catch (_) {} if (this.db === db) this.db = null; };
        res((this.db = db));
      };
      r.onerror = () => { clearTimeout(late); rej(r.error); };
    });
  },
  async run(mode, fn, again = true) {
    const db = await this.open();
    try {
      return await new Promise((res, rej) => {
        const tx = db.transaction("kv", mode), req = fn(tx.objectStore("kv"));
        tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error("Storage write was cancelled."));       // a full phone aborts, it doesn't error
      });
    } catch (e) {
      if (again && e?.name === "InvalidStateError") { this.db = null; return this.run(mode, fn, false); }   // the connection was lost: once more, fresh
      throw e;
    }
  },
  get(k) { return this.run("readonly", (s) => s.get(k)).catch(() => null); },
  set(k, v) { return this.run("readwrite", (s) => s.put(v, k)).catch(() => null); },
  del(k) { return this.run("readwrite", (s) => s.delete(k)).catch(() => null); },
};

/* ---------------- server ---------------- */
// fetch can't report upload progress; XMLHttpRequest can, so photo uploads use it
function xhrFetch(url, { method, headers, body, size, onProgress }) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(method, url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => resolve(new Response(x.responseText, { status: x.status, headers: { "Content-Type": x.getResponseHeader("Content-Type") || "application/json" } }));
    x.onerror = x.onabort = x.ontimeout = () => reject(new TypeError("Network error"));
    x.timeout = 120000 + (size ?? body?.size ?? 0) / 20;          // a stalled upload gives up (a big one gets longer: ~20 KB/s at worst)
    x.send(body);
  });
}

/* ---------------- formatting ---------------- */
const pad2 = (n) => String(n).padStart(2, "0");
function friend(id) { return S.friends.find((f) => f.id === id); }
/* ---------- groups ----------
   Everyone in a group gets their own pigeon, flying their own distance, so a
   message lands for each person at a different time. */
function group(id) { return S.groups.find((g) => g.id === id); }

/* ============================================================
   Rendering
   ============================================================ */
const root = () => $("#screen");
let $view, $compose, $tabbar, $layer, $pop, $toast, $ta;
// (the page's own parts, found as it mounts)
function domRefs() { $view = $(".view"); $compose = $(".compose"); $tabbar = $(".tabbar"); $layer = $(".layer"); $pop = $(".poplayer"); $toast = $(".toasts"); $ta = $("#msg"); $said = $(".said"); }
// Said to VoiceOver (and the like), with nothing shown: the stages of a send, a pigeon landing in the chat you're in, why
// one couldn't go. (Emptied first, so the same words twice are said twice; nothing's said over the lock)
let $said = null, saidTimer = 0;
function announce(words) {
  if (!$said || S.locked) return;
  clearTimeout(saidTimer); $said.textContent = "";
  saidTimer = setTimeout(() => { $said.textContent = words; }, 80);
}

export { $, $compose, $layer, $pop, $ta, $tabbar, $toast, $view, announce, ASK_NOTIFY, asSent, AUTH_VIEWS, chatOf,
  chatRp, DAY, defaultNext, domRefs, dumbText, durPad, endFor, ENGINE, esc, friend, group, HERE, HOUR, HUB, hubSite,
  idb, IN_AT, IN_PAGE, KIND, kindOf, KINDS, kindsFor, linked, MIN, moonChat, mySpeed, NEW_HOME, nextOf, NIGHT_VIEWS,
  noteRp, now, ofRp, pad2, pigeonsOn, POLL_MS, root, RP_ID, S, seasonNow, SEASONS, SKINS, SPACE_KINDS, spaceMs,
  SPEED_KMH, wayOf, whereOnEarth, worldOf, xhrFetch };
