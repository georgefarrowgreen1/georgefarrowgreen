// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// What taps do with: errors said, busy buttons, places, GIFs and uploads.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { $, $layer, esc, MIN, root, S } from "./app-state.js";
import { fmtBytes, I, prepImage, STILL } from "./app-format.js";
import { toast } from "./app-ui.js";
import { myLink } from "./app-sheets.js";

/* ============================================================
   Actions
   ============================================================ */
function showErr(msg, field) {
  const scope = S.sheet && $("form", $layer) ? $layer : root();
  scope.querySelectorAll(".fcell.bad").forEach((e) => e.classList.remove("bad"));
  const f = field && $(`#f-${field}`, scope)?.closest(".fcell");
  if (f) { f.classList.add("bad"); $("input, textarea", f)?.focus(); }
  const g = $(".ferr", scope); if (g) { g.textContent = msg; g.hidden = false; } else toast(esc(msg));
}
// (the button's words fade to what it's doing, and back, and it keeps at least the width it had: nothing beside it jumps)
async function busyBtn(btn, label, fn) {
  const old = btn?.innerHTML, fade = (b) => { if (!STILL.matches) b.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 200, easing: "ease" }); };
  if (btn) { btn.style.minWidth = `${btn.offsetWidth}px`; btn.disabled = true; btn.textContent = label; fade(btn); }
  // (one that has become what it found, the place you're in, stays as it is)
  try { return await fn(); } finally { if (btn && btn.isConnected && !btn.classList.contains("done")) { btn.disabled = false; btn.innerHTML = old; btn.style.minWidth = ""; fade(btn); } }
}
// Buttons that ask the server for something only go once until it has answered
// (a double tap can't accept twice, buy twice or send two emails).
const ONCE_ACTS = new Set(["noteinstant", "notekeep", "setway", "cancelwait", "acctsignin", "acctjoin", "accept", "declinego", "cancelreq", "unblock", "sessend", "sessothersgo", "confirmsend", "pushtest", "buyitem", "wearon", "birdretirego", "wave", "cheer", "resetkeep", "resetfresh", "planans", "planlater", "asksend", "sendgo", "whenans", "ttsend"]);
const acting = new Set();
const passkeyError = (err) => err.name === "InvalidStateError" ? "This phone already has a passkey for your account." : err.name === "SecurityError" ? "Passkeys only work on inflite.ai." : err.message || "The passkey didn’t work. Try again.";
// Opt-in: keep your location fresh while Chat is open (a web page can't
// look in the background), so pigeons on their way can follow you. It never
// asks for permission by itself (only when you turn it on). It checks every
// minute, saves when you've moved to a new square mile, and otherwise just
// says every ten minutes that you're still there (so a pigeon the server held
// back from turning, as it turns one at most every ten minutes, still turns).
const AUTO_EVERY = MIN, AUTO_KM = 1, AUTO_FRESH = 10 * MIN;
// a few pigeons cross the screen as they come (or fly off up it as they go); not with reduced motion
function flockFx(on) {
  if (STILL.matches || !root()) return;
  const w = root().clientWidth, f = document.createElement("div");
  f.className = `flockfx${on ? "" : " away"}`; f.setAttribute("aria-hidden", "true");
  f.innerHTML = Array.from({ length: 7 }, () => `<span class="fb">${I.bird}</span>`).join("");
  // (placed from here: the page allows no inline styles in its markup)
  [...f.children].forEach((b, i) => { const st = b.style; st.top = `${18 + ((i * 37) % 55)}%`; st.setProperty("--w", `${w}px`); st.setProperty("--d", `${(1.5 + (i % 3) * 0.35).toFixed(2)}s`); st.setProperty("--dl", `${(i * 0.09).toFixed(2)}s`); st.setProperty("--x", `${20 + ((i * 23) % 60)}%`); });
  root().append(f);
  setTimeout(() => f.remove(), 2800);
}
async function shareHandle() {
  const url = myLink();
  const text = `Send me a pigeon on Chat: @${S.me.handle}`;
  try {
    if (navigator.share) await navigator.share({ title: "Chat", text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); toast("Link copied."); }
  } catch (_) { /* share sheet closed */ }
}
// Animated GIFs keep every frame: they're sent as they are (sealed like any
// photo) instead of being redrawn as a still JPEG. Only the picture, its timing
// and looping are kept; comments and other extra blocks, which can carry
// details nobody meant to share, are dropped.
const GIF_MAX = 7 * 1024 * 1024;
function cleanGif(u) {
  const sig = String.fromCharCode(...u.slice(0, 6));
  if (u.length < 14 || (sig !== "GIF89a" && sig !== "GIF87a")) return null;
  const w = u[6] | (u[7] << 8), h = u[8] | (u[9] << 8);
  let i = 13 + (u[10] & 0x80 ? 3 * (2 << (u[10] & 7)) : 0);
  const keep = [u.subarray(0, i)];
  // a run of data sub-blocks ends with an empty one; returns where the next block starts
  const skip = (j) => { while (j < u.length && u[j] !== 0) j += u[j] + 1; return j < u.length ? j + 1 : -1; };
  while (i < u.length) {
    const t = u[i];
    if (t === 0x3b) break;                                         // the end
    let j;
    if (t === 0x2c) {                                              // a frame: descriptor, colours, then its pixels
      if (i + 10 >= u.length) return null;
      j = skip(i + 10 + (u[i + 9] & 0x80 ? 3 * (2 << (u[i + 9] & 7)) : 0) + 1);
      if (j < 0) return null;
      keep.push(u.subarray(i, j));
    } else if (t === 0x21) {                                       // an extension block
      const label = u[i + 1];
      j = skip(i + 2); if (j < 0) return null;
      const app = label === 0xff && u[i + 2] === 11 ? String.fromCharCode(...u.slice(i + 3, i + 14)) : "";
      if (label === 0xf9 || label === 0x01 || app === "NETSCAPE2.0" || app === "ANIMEXTS1.0") keep.push(u.subarray(i, j));   // timing, text, looping
    } else return null;
    i = j;
  }
  keep.push(new Uint8Array([0x3b]));
  const out = new Uint8Array(keep.reduce((n, x) => n + x.length, 0));
  let o = 0; for (const x of keep) { out.set(x, o); o += x.length; }
  return { bytes: out, w, h };
}
async function prepGif(blob) {
  const g = cleanGif(new Uint8Array(await blob.arrayBuffer()));
  if (!g) return prepImage(blob);                                  // not a GIF we can read: send it as a still
  if (g.bytes.length > GIF_MAX) throw Object.assign(new Error("big"), { big: true });
  return { ...g, gif: true, preview: URL.createObjectURL(new Blob([g.bytes], { type: "image/gif" })) };
}
// Upload progress glides: the browser reports progress in uneven jumps, so the
// shown figure eases towards the real one every frame instead of leaping.
function smoothProgress(draw) {
  let target = 0, shown = 0, raf = 0, last = 0;
  const step = (ts) => {
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 1 / 60; last = ts;
    shown += (target - shown) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - shown) < 0.002) shown = target;
    draw(shown);
    raf = shown === target ? 0 : requestAnimationFrame(step);
  };
  return {
    set(f) { target = Math.max(target, Math.min(1, f)); if (!raf) { last = 0; raf = requestAnimationFrame(step); } },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
}
// The photo's upload, shown on its card: only once Send is pressed.
const attachText = () => `${fmtBytes(S.attach.bytes.length)} · End-to-end encrypted`;

export { acting, attachText, AUTO_EVERY, AUTO_FRESH, AUTO_KM, busyBtn, flockFx, GIF_MAX, ONCE_ACTS, passkeyError,
  prepGif, shareHandle, showErr, smoothProgress };
