// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// What's read from the server and kept: keys and pins, decrypting, what's vanished, typing, the cache, drafts, what's
// been opened, and photos.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { E2E } from "./crypto.js";
import { $ta, AUTH_VIEWS, DAY, ENGINE, friend, group, idb, MIN, nextOf, now, pigeonsOn, S } from "./app-state.js";
import { first } from "./app-format.js";
import { toast } from "./app-ui.js";

// (what's said of one landing in the chat you're in: who from, and its words, as they're on screen)
const msgSay = (who, id) => { const t = (S.plain.get(id)?.t || "").trim(); return `Message from ${who}${t ? `: ${t.length > 280 ? t.slice(0, 280) + "…" : t}` : "."}`; };
const landedSay = (who, id) => { const t = (S.plain.get(id)?.t || "").trim(); return `A pigeon from ${who} just landed${t ? `: ${t.length > 280 ? t.slice(0, 280) + "…" : t}` : "."}`; };
// The server should show everyone the key this phone holds. If it ever says otherwise, say so: on Messages and in every
// chat for as long as it does (myKeyWarn), and once as it's found (if it can be: nothing shows over the lock)
function checkMyKey(me) {
  S.keyBad = !!(S.myPub && me?.pub && keyId(me.pub) !== keyId(S.myPub));
  if (!S.keyBad || S.keyWarned || S.locked) return;
  S.keyWarned = true;
  toast("<b>Your security key doesn’t match</b><br>The server is showing a different key for you than the one on this phone. Don’t send anything private, and sign out and back in.");
}
const myKeyWarn = () => (S.keyBad ? `<div class="warn strong" data-key="warn:me"><span><b>Your security key doesn’t match.</b> The server is showing a different key for you than the one on this phone. Don’t send anything private, and sign out and back in.</span><button class="btn small" data-act="signout">Sign Out</button></div>` : "");
// First key seen for a friend is remembered on this phone; a later change is flagged.
// Keys this phone trusted before are kept too, so scrolls sealed with them stay readable
// after a friend resets. Only keys this phone has seen are ever tried: a key named by the
// server alone could have been made by the server.
const keyId = (pub) => `${pub.x}.${pub.y}`;
const pubFromId = (k) => { const [x, y] = k.split("."); return { kty: "EC", crv: "P-256", x, y }; };
// The keys you've trusted also go to the server, sealed so only your own key can
// open them: on a new phone (or after this one forgets), they come back, and a
// key the server swapped in while you weren't looking is still caught, as long as
// the server hands the copy back (it can always say there's none). Each save adds
// to the copy there rather than replacing it, so one phone's Verified marks and old
// keys aren't lost to another's; and a phone that couldn't fetch it saves nothing
// over it until it has.
// Two sets of trusted keys as one: `mine` wins wherever both have something (a Verified
// mark turned off is kept as "", so it stays off); keys trusted before and a group's
// members seen are kept from both; a Verified mark only `theirs` has, only for the key
// trusted now.
function mergePins(mine, theirs) {
  const out = { ...theirs, ...mine };
  for (const [k, v] of Object.entries(theirs)) {
    if (/^(old|g):/.test(k) && Array.isArray(v) && Array.isArray(mine[k])) out[k] = [...new Set([...mine[k], ...v])];
    else if (k.startsWith("v:") && !(k in mine) && v && v !== out[k.slice(2)]) delete out[k];
  }
  return out;
}
const isVerified = (p) => !!p?.pub && !p.keyChanged && S.pins["v:" + p.id] === keyId(p.pub);
const wasVerified = (p) => !!p?.keyChanged && !!S.pins["v:" + p.id];
// a friend, or someone in one of your groups
const personById = (id) => friend(id) || S.groups.map((g) => member(g, id)).find((p) => p && p.id !== S.me.id) || null;
function pairFor(pub) {
  const k = keyId(pub);
  if (!S.pairs.has(k)) S.pairs.set(k, E2E.pair(S.priv, pub));
  return S.pairs.get(k);
}
// Sealing to someone uses their key only if it hasn't changed since you last
// checked: everything that's sealed (messages, reactions, stopover copies and
// notes, group keys) goes through here, so nothing slips out to a new key.
function trustedPub(p) {
  if (!p?.pub) throw new Error("They’re not in your friends any more.");
  if (p.keyChanged) throw new Error(`${first(p.name || "Their")}’s security key changed. Check their safety number first.`);
  return p.pub;
}
const base = (fid) => pairFor(trustedPub(friend(fid)));
// Keys to try for someone's messages: theirs now (once checked), then ones this phone pinned before.
// A key the server says changed isn't used until you've checked it.
const keysOf = (p) => [p.keyChanged ? null : keyId(p.pub), S.pins[p.id], ...(S.pins["old:" + p.id] || [])].filter((k, i, a) => k && a.indexOf(k) === i);
// What a decrypted thing must look like, by what it is: a reaction is one of
// the reactions (and the id of the message it's on: reactOf) and nothing else;
// a message (or a stopover's copy) has words.
// Anything else is treated as unreadable, whatever the server sent.
const shapeOK = (kind, o) => !!o && typeof o === "object" && !Array.isArray(o) && (kind === "react"
  ? REACTIONS.includes(o.r) && (Object.keys(o).length === 1 || (Object.keys(o).length === 2 && typeof o.m === "string"))
  : typeof o.t === "string" && !("r" in o) && !("k" in o));
// Each id belongs to one conversation (and one kind of thing): if the same id
// turns up somewhere else, neither is shown as the other.
const ctxOf = (kind, m, scope) => `${kind}|${scope}|${m.from}|${m.to || ""}`;
function keepPlain(id, ctx, o) {
  const had = S.pctx.get(id);
  if (had && had !== ctx) { S.plain.set(id, { t: "", bad: true }); return; }
  S.pctx.set(id, ctx); S.plain.set(id, o);
}
const seenPlain = (id, ctx) => S.plain.has(id) && (!S.pctx.has(id) || S.pctx.get(id) === ctx);
const member = (g, id) => g?.members.find((p) => p.id === id);
// One chat's messages, opened. A copy from this phone (live = false) only
// fills in until the fresh one arrives, and never tells the server anything.
// Disappearing messages (functions/_vanish.js): one whose time is up, after it was read
// (in a group, by everyone it flew to). The server wipes it within a minute; this hides
// it at once, even from a copy saved on the phone: one to one, and your own in a group
// (someone else's in a group goes when the server wipes it: only it knows when everyone has read it).
const vanishSay = (ms) => (ms ? `${ms / DAY} day${ms === DAY ? "" : "s"}` : "off");
// Messages are kept for 30 days after they land (or are lost), then go for everyone (functions/_retention.js)
const KEEP_MS = 30 * DAY, keepSay = () => (pigeonsOn() ? "Messages are kept for 30 days after they land, then deleted for everyone. Your Flight Log, passport and badges keep every flight." : "Messages are kept for 30 days after they arrive, then deleted for everyone.");
// (what disappearing messages wait for, besides being read)
const orLand = () => (pigeonsOn() ? "(or land, if read receipts are off)" : "(or arrive, if read receipts are off)");
const kept = (m, t = now()) => { const end = m.lost ? m.lostAt || m.deliverAt : m.deliverAt; return !!end && end + KEEP_MS < t && !(m.flock || []).some((x) => !x.lost && x.deliverAt + KEEP_MS >= t); };
function vanished(m, t = now()) {
  if (!m?.vanish) return false;
  if (m.vanishAt) return m.vanishAt <= t;          // (read receipts off: the server says when, read or not)
  if (m.flock) { const fl = m.flock.filter((x) => !x.lost); return fl.length > 0 && fl.every((x) => x.readAt) && Math.max(...fl.map((x) => x.readAt)) + m.vanish <= t; }
  if (m.gid) return false;                         // (someone else's in a group: your own read isn't the rule)
  return !!m.readAt && m.readAt + m.vanish <= t;
}

/* ---------- the pulse: what's changed, typing, delivered and read, while Chat is open ----------
   A small ask every few seconds (the server says how often: next) while a chat or Messages is on screen. It says which
   chat is open (so a notification for it isn't sent), whether you're typing (only when the next message goes now), and
   marks what's reached this phone as delivered. Its answer: which chats changed (the open one fetches only what changed),
   unread counts for the list, and who's typing. No pulse while hidden, locked, offline, or on Friends or Account. */
const pulseOpen = () => (S.view === "chat" && S.chat ? S.chat : "");
function pulseWanted() {
  const L = S.live;
  if (ENGINE || L.off || !S.token || !S.me || !S.priv || S.locked || AUTH_VIEWS.has(S.view) || document.visibilityState !== "visible" || navigator.onLine === false) return false;
  return (S.view === "chat" && !!S.chat) || (S.view === "messages" && !S.sheet);
}
// what this pulse says of typing: "typing" (the box has words, the next message goes now, a key since: every 3 s at most),
// "stop" (it was, and isn't now, or it's another chat), or nothing
function typingSay(open) {
  const L = S.live, out = L.typingOut;
  const can = !!open && S.view === "chat" && L.typingOk && S.me?.showTyping !== false && document.visibilityState === "visible" && !S.locked && nextOf(open) === "now" && !!$ta?.value.trim();
  if (can && L.keyAt > (out?.at || 0) && (!out || out.chat !== open || Date.now() - out.at >= 3000)) return "typing";
  if (out && (!can || out.chat !== open)) return "stop";
  return null;
}
const typingSig = () => [...S.live.typingIn].map(([k, v]) => `${k}:${v.ids.join(",")}`).sort().join("|");
// going away: one last word, that nothing's open now and you've stopped typing (it outlives the page if it must)
function pulseHide() {
  const L = S.live;
  clearTimeout(L.timer); L.timer = 0; L.quietFor = null;
  L.fullAt.clear();                               // (back again, the open chat is fetched whole: anything may have changed)
  if (L.off || !S.token || !(S.view === "chat" || S.view === "messages")) return;
  const body = { since: L.since, open: "" };
  if (L.typingOut) { body.stop = L.typingOut.chat; L.typingOut = null; }
  L.lastAt = Date.now();
  try { fetch("/api/pigeon/pulse", { method: "POST", keepalive: true, headers: { Authorization: "Bearer " + S.token, "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {}); } catch (_) {}
}
// the open chat's full fetch: on opening, after being away, every 60 s, or when asked; between, the pulse brings what changed
// (a group's, every sync as before; no pulse working, every sync too)
function chatDue(id) {
  const L = S.live, live = !L.off && Date.now() - L.okAt < 20e3;
  return !live || !!group(id) || !!L.forceChat || Date.now() - (L.fullAt.get(id) || 0) >= 60e3;
}

/* ---------- the last-known state, kept on this phone so Chat opens at once ----------
   What the server last sent (message contents still sealed; they open with the
   key that's already on this phone) and the last few chats you opened. Shown
   straight away at launch while the fresh copy loads; deleted on sign out. */
const CACHE_V = 1, CACHE_CHATS = 12;
let cacheTimer = 0;
function cacheSave() {
  if (ENGINE) return;                // (the engine keeps nothing: Chats' own copy is Chats')
  clearTimeout(cacheTimer);
  cacheTimer = setTimeout(() => {
    if (!S.me || !S.raw) return;
    idb.set("cache:" + S.me.id, { v: CACHE_V, at: Date.now(), sync: S.raw, skies: S.skies || null, chats: [...S.chatRaw].slice(-CACHE_CHATS) }).catch(() => {});
  }, 600);
}
// A stopover's line is sealed between the friend it stopped with and the recipient.
async function openNote(id, from, to, ct) {
  if (S.notes.has(id)) return;
  const other = friend(from === S.me.id ? to : from); if (!other) return;
  // with keys you've trusted (as for messages), never a changed one unchecked
  for (const k of keysOf(other)) {
    try { const o = await E2E.open(await pairFor(pubFromId(k)), { id: id + ":via", from, to, type: "note" }, ct); if (typeof o?.t === "string") S.notes.set(id, o.t); return; } catch (_) {}
  }
}
// The ones you've opened are kept on this phone too (just their ids), so the
// button never comes back: not on a fresh start from the cache, not before the
// server's word arrives.
const OPENED_KEY = "inflight-opened";
// past its time it's gone, even before the server has tidied it away
const picGone = (m) => m.photo === 2 || S.photoGone.has(m.id) || (m.expiresAt != null && now() >= m.expiresAt);
// A view-once photo whose download didn't arrive (no signal, cut off, the server busy) may still have been counted as
// opened by the server, which says so with the next sync: it lets who it was for ask again for a few minutes after the
// first ask (functions/_pigeon.js ONCE_AGAIN), so till then it's still there to tap here (not quite all of them: the
// asking takes a moment too)
const ONCE_RETRY = 4 * MIN, onceMissed = new Map();
const onceAgain = (m) => onceMissed.has(m.id) && now() - (m.viewedAt || onceMissed.get(m.id)) < ONCE_RETRY;
const passing = (e) => e.offline || !e.status || e.status >= 500 || [408, 425, 429].includes(e.status);
// opened photos and voice notes are kept for the chats you've been in, up to a point: the oldest from other chats go first
function trimPhotos(fid) {
  const MAX = 80; if (S.photos.size <= MAX) return;
  const here = new Set((S.msgs.get(fid) || []).map((m) => m.id));
  for (const [id, url] of S.photos) {
    if (S.photos.size <= MAX) break;
    if (here.has(id) || !url || S.player?.id === id) continue;
    URL.revokeObjectURL(url); S.photos.delete(id);
  }
}

/* ---------- replies and reactions ---------- */
const REACTIONS = ["❤️", "👍", "😂", "😮", "😢", "🙏"];

export { base, CACHE_V, cacheSave, cacheTimer, chatDue, checkMyKey, ctxOf, isVerified, keepPlain, keepSay, kept, keyId,
  keysOf, landedSay, member, mergePins, msgSay, myKeyWarn, onceAgain, onceMissed, OPENED_KEY, openNote, orLand,
  pairFor, passing, personById, picGone, pubFromId, pulseHide, pulseOpen, pulseWanted, REACTIONS, seenPlain, shapeOK,
  trimPhotos, trustedPub, typingSay, typingSig, vanished, vanishSay, wasVerified };
