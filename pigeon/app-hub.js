// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// The hub's rules, which read nothing of the page.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
/* ---------- InFlite's hub: Chat as a page of inflite.ai (/chats/), and as the engine in a frame of another ----------
   At the hub (IFL.hub.on: the marker the hub's Worker puts on the page, never the address) Chat draws the hub's tab bar
   for its own, leaves notifications to the hub's own worker (You), signs in for the whole of InFlite and goes back to
   where it was asked from (then), and back to the page a card came from once it's sent (back). As /chats/?engine=1 in a
   frame of another page of the hub (ENGINE), it draws nothing of its own but its send sheet, and gives that page
   window.IFLChat: Today's words for who's waiting (read in memory, never kept), and any card sent without leaving.
   Off the hub, none of this: Chat is as it always was. */
// ==== the hub's rules (engine.test.mjs runs this block on its own: it reads nothing of the page) ====
// a path of this site's, for then= and back=: starts with /, not //, no : or \ (nor anything unseen), ≤ 200 characters
const hubPath = (p) => typeof p === "string" && p.length > 0 && p.length <= 200 && p[0] === "/" && p[1] !== "/" && !/[:\\\u0000-\u001f\u007f]/.test(p);
// (a hash's then= or back=, only ever as such a path)
const hashPath = (hash, key) => { try { const v = new URLSearchParams(String(hash || "").replace(/^#/, "")).get(key); return hubPath(v) ? v : null; } catch (_) { return null; } };
// The engine: at the hub, asked for (?engine=1), in a frame, of a page of this same site; never at the top, never
// across sites, never off the hub
function engineRule(on, search, win, par) {
  if (!on || !win || !par || par === win) return false;
  try { if (!new URLSearchParams(search || "").has("engine")) return false; } catch (_) { return false; }
  try { return par.location.origin === win.location.origin; } catch (_) { return false; }
}
// (the engine's sync, and Chats' at the top: the engine never says you've been seen just now, as Today being open isn't
// you in Chats; delivered ticks still happen)
const syncPath = (engine) => (engine ? "sync?quiet=1" : "sync");
// The page's tap (its user activation), read through this document's own getters (getUA: Navigator's userActivation,
// getActive: UserActivation's isActive), so nothing a script on the page sets on its navigator, or on its own copies of
// them, counts. (A script of the page's own could still do more than this: only the site's own scripts run on it, and
// that's the boundary; this only raises the bar.)
function tappedOn(nav, getUA, getActive) {
  try { const ua = typeof getUA === "function" ? getUA.call(nav) : null; return !!(ua && typeof getActive === "function" && getActive.call(ua) === true); } catch (_) { return false; }
}
// IFLChat, as the page the engine's in has it: these keys only. A card sent in one tap (sendTo) only from a tap on that
// page (its user activation, as the page's own Send button gives it); anything else is refused, and says why
function makeIFLChat(d) {
  return Object.freeze({
    get state() { return d.state(); },
    share(words, packed, { to } = {}) { return d.share(words, packed, { to }); },
    sendTo(id, words, packed) { return d.tapped() ? d.sendOne(id, words, packed) : Promise.resolve({ ok: false, why: "tap" }); },
    waiting({ ids, stocks } = {}) { return d.waiting({ ids, stocks }); },
    since(id, t) { return d.since(id, t); },
    // (a reply from Today's card: only where the engine can send one, from a real tap; else Today opens the chat)
    reply(id, text) { return !d.reply ? Promise.resolve({ ok: false, why: "engine" }) : d.tapped() ? d.reply(id, text) : Promise.resolve({ ok: false, why: "tap" }); },
    refresh() { return d.refresh(); },
    signOut() { return d.signOut(); },
  });
}
// ==== end of the hub's rules ====

export { engineRule, hashPath, hubPath, makeIFLChat, syncPath, tappedOn };
