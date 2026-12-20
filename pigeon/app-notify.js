// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// What the phone can do for notifications.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { b64url } from "./crypto.js";
import { S } from "./app-state.js";

/* ============================================================
   Notifications
   ============================================================ */
// Push needs a service worker, and on iPhone only works once Chat is on the Home Screen.
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const standalone = () => !!(window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone);
function pushState() {
  if (!pushSupported()) return isIOS() && !standalone() ? "homescreen" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return S.pushOn ? "on" : "off";
}
const sameKey = (sub, key) => { const k = sub.options?.applicationServerKey; return !!k && b64url(new Uint8Array(k)) === key; };

export { isIOS, pushState, pushSupported, sameKey, standalone };
