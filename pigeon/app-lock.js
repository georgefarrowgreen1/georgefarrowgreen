// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// The app lock's settings, and its padlock.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { rand } from "./crypto.js";
import { $, chatRp, HOUR, ofRp, root, S } from "./app-state.js";
import { I, STILL } from "./app-format.js";
import { isIOS } from "./app-notify.js";

/* ---------- the app lock ----------
   Optional, per phone: Chat locks when you leave it (straight away, or
   after a minute, 15 minutes or an hour), and opens with Face ID, Touch ID
   or the phone's passkey. The check is the phone's own (a user-verified
   passkey assertion). (On inflite.ai the browser first asks
   georgefarrowgreen.com that its passkeys may be used there, so it needs a signal.) While locked nothing
   from your chats is drawn, and it's blurred in the app switcher. */
const LOCK_KEY = "inflight-lock", LOCK_AFTER = [[0, "Immediately"], [60e3, "After 1 Minute"], [15 * 60e3, "After 15 Minutes"], [HOUR, "After 1 Hour"]];
function lockPrefs() { try { const v = JSON.parse(localStorage.getItem(LOCK_KEY) || "null"); return v && S.me && v.uid === S.me.id && v.on ? v : null; } catch (_) { return null; } }
function setLockPrefs(v) { try { if (v) localStorage.setItem(LOCK_KEY, JSON.stringify({ ...v, uid: S.me.id })); else localStorage.removeItem(LOCK_KEY); } catch (_) {} }
// a user-verified passkey check, on this phone
async function lockCheck() {
  const rp = chatRp();
  const a = await navigator.credentials.get({ publicKey: { challenge: rand(32), rpId: rp, userVerification: "required", timeout: 60000,
    allowCredentials: ofRp(rp) } });
  const ad = a && new Uint8Array(a.response.authenticatorData);
  if (!ad || !(ad[32] & 0x04)) throw new Error("not verified");           // the UV flag: Face ID, Touch ID or the passcode was used
  return true;
}
function drawLock() {
  let el = $(".lockscreen", root());
  // unlocked: it fades away over the app, which render() has drawn underneath already
  if (!S.locked) { if (el && !el.classList.contains("out")) { el.classList.add("out"); el.inert = true; setTimeout(() => { if (el.classList.contains("out")) el.remove(); }, STILL.matches ? 220 : 360); } return; }
  if (el?.classList.contains("out")) { el.classList.remove("out"); el.inert = false; }     // (locked again as it went)
  if (!el) {
    el = document.createElement("div"); el.className = "lockscreen"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Chat is locked");
    el.innerHTML = `<div class="lockin"><div class="appicon">${I.bird}</div><h2>Chat is locked</h2><p>Unlock with ${isIOS() ? "Face ID or Touch ID" : /Android/.test(navigator.userAgent) ? "your fingerprint or face" : "your passkey"}.</p>
      <button type="button" class="btn wide" data-act="unlock">${I.face}Unlock</button><button type="button" class="link" data-act="lockout">Sign Out Instead</button></div>`;
    root().appendChild(el);
  }
}

export { drawLock, LOCK_AFTER, LOCK_KEY, lockCheck, lockPrefs, setLockPrefs };
