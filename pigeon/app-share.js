// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// Send to a Friend: a card's links and its live Now, a letter's card, and the engine's own for the hub.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { liveKey, readShareHash } from "./cards.js";
import { ENGINE, esc, HUB, hubSite, MIN, now, S } from "./app-state.js";
import { DOW, fmtTime, MY_TZ, sameDay } from "./app-format.js";
import { partsOf } from "./app-views.js";

/* ============================================================
   Send to a Friend: cards in letters
   ============================================================
   Another of the site's apps (Weather, Fitness, Markets, Today) sends a card beside its words (#share=…&card=…,
   openLink). The card travels inside the sealed letter ({ t, c, ask?, plan?, ans?, re? }: pigeon/cards.js), padded
   to a size bucket, never in the clear, and t is always a sentence of its own, so an older Chat shows the words.
   Here: the sheet that picks who it goes to (ranked by pigeon/rank.js), sendLetter (one letter, taking nothing of
   the message box's), the card drawn in its letter with "When sent" and "Now" (pigeon/cardview.js), asking back
   ("How's yours?"), and plans made together, which go to each person's Fitness to add. */
const NO_SIGNAL = "No signal. Try again when you have some.";
// another of the site's apps, beside Chat (chat.<site> → weather.<site>); none where Chat's at another kind of address
const appOrigin = (name) => /(^|\.)inflite\.ai$/.test(location.hostname) ? `https://inflite.ai/${name === "finance" ? "markets" : name}` : (/^chat\./.test(location.host) ? location.origin.replace("//chat.", `//${name}.`) : null);
// (at the hub, the apps are its own pages, /weather/ and /markets/: the card's links are drawn for their own addresses,
// then made the hub's paths, in the same window, by linkActs)
const HUB_APP = { weather: "/weather/", finance: "/markets/" };
const hubOwn = (name) => /(^|\.)inflite\.ai$/.test(location.hostname) ? `https://inflite.ai${HUB_APP[name]?.slice(0, -1) || "/" + name}` : `${location.protocol}//${name}.${hubSite()}`;
// (none to Weather on the weather where a friend is, at the hub or off it: its place is that friend's Chat place, and
// Weather's address would carry it)
const cardLinks = (c) => {
  const l = HUB ? { weather: hubOwn("weather"), finance: hubOwn("finance") } : { weather: appOrigin("weather"), finance: appOrigin("finance") };
  return c?.there ? { ...l, weather: null } : l;
};
const cardLabel = (c) => ({ weather: `Weather · ${c.snap?.place || ""}`, fitness: `Fitness · ${c.snap?.name || ""}`, markets: `Markets · ${c.snap?.name || ""}`, streak: "Chat · Flight streak" })[c?.kind] || "Card";
// a card without its Fitness share id (a forwarded one, or one whose id couldn't be had: it shows "When sent" only)
const noRef = (c) => { if (!c || c.kind !== "fitness" || !c.ref) return c; const { ref, ...rest } = c; return rest; };
// a time on this phone's clock: "10:00" today, "Sat 10:00" another day
const clockSay = (ms) => (sameDay(ms, now()) ? fmtTime(ms) : `${DOW[new Date(ms).getDay()]} ${fmtTime(ms)}`);
const keptList = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || "[]"); return Array.isArray(v) ? v : []; } catch (_) { return []; } };
const keepIn = (k, id) => { const l = keptList(k); if (!l.includes(id)) l.push(id); try { localStorage.setItem(k, JSON.stringify(l.slice(-300))); } catch (_) {} };
// (any link in a card opens as a link, not the letter's menu)
// At the hub, a card's link to Weather or Markets is the hub's own page, opened in the same window, and never says a
// place by name (the square only: no Chat place in an address)
const linkActs = (h) => {
  const s = String(h || "").replace(/<a /g, '<a data-act="link" ');
  if (!HUB) return s;
  return s.replace(/<a ([^>]*?)href="([^"]*)"([^>]*)>/g, (all, a, href, b) => {
    const raw = href.replace(/&amp;/g, "&");
    for (const [name, path] of Object.entries(HUB_APP)) {
      const o = hubOwn(name) + "/";
      if (!raw.startsWith(o)) continue;
      let u; try { u = new URL(raw); } catch (_) { return all; }
      u.searchParams.delete("name");
      const to = path + (u.search || "") + (u.hash || "");
      return `<a ${a}href="${esc(to)}"${b.replace(/\s*target="_blank"/, "").replace(/\s*rel="noopener"/, "")}>`;
    }
    return all;
  });
};

/* ---------- the live "Now": asked of the server for the cards a chat (or a sheet) shows, kept in memory only ---------- */
const NOW_KEEP = { weather: 10 * MIN, markets: 2 * MIN, fitness: 5 * MIN };
const nowAsked = new Map();
const keyOfCard = (c) => { try { return liveKey(c) || null; } catch (_) { return null; } };
const nowHad = (c) => { const k = keyOfCard(c); return k ? S.cardNow.get(k) || null : null; };
// what a card's "Now" is: the answer, or "wait" (asked, or about to be)
const nowVal = (c) => nowHad(c)?.v ?? "wait";
// "Later": the invite's other times still ahead, as chips (where the invite doesn't draw them itself)
function laterChips(plan, id) {
  const opts = (plan.opts || []).filter((o) => o.start > now());
  return `<div class="laterpick">${opts.length ? opts.map((o) => `<button type="button" class="schip" data-act="planlater" data-id="${esc(id)}" data-t="${esc(o.start)}">${esc(clockSay(o.start))}</button>`).join("") : `<span>No other time is dry for you both.</span>`}</div>`;
}
// a friend's Yes to your own invite (or to your own "later"), once per phone
const offerBusy = new Set();
// one letter, as pigeon/digest.js reads it (its words and parts, and when it landed); null if it can't be read
function digestMsg(m, inGroup) {
  const p = S.plain.get(m.id); if (!p || p.bad) return null;
  const pp = partsOf(p, inGroup);
  return { text: typeof (pp?.t ?? p.t) === "string" ? (pp?.t ?? p.t) : "", card: pp?.card || null, plan: pp?.plan || null, when: pp?.when || null, ask: pp?.ask || null, ans: pp?.ans || null, at: m.deliverAt };
}
// A reply to a letter (an answer to a plan, or yours sent back) whose own reply never came: it may have gone, so a
// second tap sends it again as it was, with the same id ("That scroll was already sent." is then the one that went),
// never as a second letter: by the letter replied to ("ask:<id>" for yours sent back)
const replyUnsure = new Map();
const timeBody = (id, w, start, f, extra = {}) => ({ id, kind: w.kind, start, stop: start + w.mins * MIN, tz: w.tz || MY_TZ, with: f.id, ...extra });

/* ---------- the engine: Chat in a frame of another page of the hub, its window.IFLChat for that page (spec §8.2) ----------
   It loads the sign-in kept on this phone, runs one sync (sync?quiet=1: Today open isn't you seen in Chats) and none on
   a timer, then says it's ready on the page it's in (ifl-chat-ready). It draws only its send sheet, shown by the page
   over itself, and says so when it's sent (parent.IFL.hub.sent) or shut (closed). What's waiting for you is read here,
   in memory, and only the words the page will show go to it, through pigeon/digest.js: nothing marked read, nothing
   kept. */
const WAIT_KEY = "ifl-chat-wait";
// the page this engine is in, its own IFL.hub (null off the hub, or at the top)
const hubParent = () => { if (!ENGINE) return null; try { return parent.IFL?.hub || null; } catch (_) { return null; } };
// a card given to the engine, checked exactly as a #share= link's is (pigeon/cards.js readShareHash: normCard, from a
// link, so never with a Fitness share id), and its words. → { card, words } | null
function engineCard(words, packed) {
  const w = String(words ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, 500);
  const c = typeof packed === "string" && /^[A-Za-z0-9_-]+$/.test(packed) ? `&card=${packed}` : "";
  let r = null; try { r = readShareHash(`#share=${encodeURIComponent(w)}${c}`); } catch (_) {}
  return r?.card ? { card: r.card, words: typeof r.words === "string" ? r.words : w } : null;
}
// (the keyboard, for the engine's sheet: the page's own visual viewport, as a frame's own doesn't shrink for it)
function engineKeyboard() {
  let vv = null; try { vv = parent.visualViewport; } catch (_) {}
  if (!vv) return;
  const doc = document.documentElement, fit = () => {
    let h, ih; try { h = vv.height + vv.offsetTop; ih = parent.innerHeight; } catch (_) { return; }
    if (ih - h > 80) doc.style.setProperty("--app-h", `${Math.round(h)}px`); else doc.style.removeProperty("--app-h");
    doc.classList.toggle("kbup", ih - h > 80);
  };
  vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit);
}
// (the engine's own getters for the page's tap, taken as it starts, before anything of the page's could reach them)
const UA_GET = (() => { try { return Object.getOwnPropertyDescriptor(Navigator.prototype, "userActivation")?.get || null; } catch (_) { return null; } })();
const ACTIVE_GET = (() => { try { return Object.getOwnPropertyDescriptor(UserActivation.prototype, "isActive")?.get || null; } catch (_) { return null; } })();

export { ACTIVE_GET, appOrigin, cardLabel, cardLinks, clockSay, digestMsg, engineCard, engineKeyboard, hubParent,
  keepIn, keptList, keyOfCard, laterChips, linkActs, NO_SIGNAL, noRef, NOW_KEEP, nowAsked, nowHad, nowVal, offerBusy,
  replyUnsure, timeBody, UA_GET, WAIT_KEY };
