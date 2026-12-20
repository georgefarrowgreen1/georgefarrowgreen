// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// The start: Dynamic Type, Chat not here, and moving in from the old address.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { qrSvg } from "./qr.js";
import { $, HERE, idb, NEW_HOME } from "./app-state.js";
import { applyTheme } from "./app-theme.js";

/* ============================================================
   Start
   ============================================================ */
// Dynamic Type: iPhones set the reading size in Settings; message text, chat
// rows and the message box follow it (the rest stays put, so nothing breaks)
function textSize() {
  const probe = document.createElement("span"); probe.className = "tsprobe"; probe.textContent = "x"; document.body.appendChild(probe);
  const px = parseFloat(getComputedStyle(probe).fontSize); probe.remove();
  const ts = px > 0 && CSS.supports?.("font", "-apple-system-body") ? Math.min(1.6, Math.max(0.85, px / 17)) : 1;
  document.documentElement.style.setProperty("--ts", ts.toFixed(3));
}
// A computer: the page says Chat isn't available (theme.js decided, before
// anything was drawn), with a code to scan that opens this same link on a phone.
// Nothing else runs: no session, no sync, nothing stored.
function notAvailable() {
  const site = $(".na-site"); if (site) site.textContent = NEW_HOME ? NEW_HOME.replace(/^https?:\/\//, "") : HERE();
  const box = $(".na-qr"); if (!box) return;
  const link = /#(add|reset|verify|open|invite)=/.test(location.hash);
  box.innerHTML = `${qrSvg(NEW_HOME ? `${NEW_HOME}/${location.hash}` : location.href, { title: link ? "QR code for this link" : "QR code for Chat" })}<small>${link ? "Scan with your phone’s camera to open this link there." : "Scan with your phone’s camera to open it there."}</small>`;
  box.hidden = false;
}
// The move to chat.inflite.ai: the first time Chat starts at the new
// address on a phone, it brings over what the phone kept at the old one (the sign-in,
// unsent pigeons, trusted keys, settings) from a hidden page there (pigeon/handover.js),
// so nobody has to sign in again. Once only: signing out here doesn't bring it back.
// Then, signed in here, what was kept there is cleared (once, for a phone that moved before
// too), so the key isn't left at an address the home page shares.
// (Chat's on a site of its own now, inflite.ai, whose pages can't see what the old one kept: there's no handing over
// from there any more, so this is off. Signing in brings the key back, with a passkey or the password.)
const OLD_HOME = null;
async function moveIn() {
  const DONE = "inflight-movedin", CLEARED = "inflight-oldcleared";
  let moved, cleared;
  try { moved = localStorage.getItem(DONE); cleared = localStorage.getItem(CLEARED); } catch (_) { return; }
  if (!OLD_HOME || (moved && cleared)) return;
  const here = !!(await idb.get("session"))?.token;
  if (!here && moved) return;                              // (signed out here since: nothing to bring, and nothing to clear for)
  const f = document.createElement("iframe");
  const ask = (wanted, ms, post) => new Promise((res) => {
    const done = (v) => { clearTimeout(late); removeEventListener("message", on); res(v); };
    const on = (e) => { if (e.origin === OLD_HOME && e.source === f.contentWindow && e.data?.inflight === wanted) done(e.data); };
    const late = setTimeout(() => done(null), ms);       // (the old address not answering: try again next time)
    addEventListener("message", on);
    post();
  });
  const got = await ask("handover", 5000, () => {
    f.hidden = true; f.title = "Chat’s old address"; f.src = new URL("pigeon/handover", OLD_HOME + "/").href;   // (written so: the new address rewrites "/pigeon/…" paths to its root)
    document.body.append(f);
  });
  if (!got) return f.remove();
  if (!moved && !here) {
    const kv = got.kv && typeof got.kv === "object" ? got.kv : {}, ls = got.ls && typeof got.ls === "object" ? got.ls : {};
    // signed in there (with the key it signs in with): that sign-in, and all that goes with it
    if (kv.session?.token && kv.session.priv instanceof CryptoKey) for (const [k, v] of Object.entries(kv)) await idb.set(k, v);
    try {
      // (the old address's note of its push subscription is the old address's; this one makes its own)
      for (const [k, v] of Object.entries(ls)) if (/^inflight-[\w-]+$/.test(k) && k !== "inflight-pushsub" && typeof v === "string" && localStorage.getItem(k) == null) localStorage.setItem(k, v);
      localStorage.setItem(DONE, String(Date.now()));
    } catch (_) {}
    applyTheme();
  }
  // signed in here now: the old address's copy cleared
  if ((await idb.get("session"))?.token && await ask("handover-cleared", 3000, () => f.contentWindow?.postMessage({ inflight: "handover-clear" }, OLD_HOME)))
    try { localStorage.setItem(CLEARED, String(Date.now())); } catch (_) {}
  f.remove();
}

export { moveIn, notAvailable, OLD_HOME, textSize };
