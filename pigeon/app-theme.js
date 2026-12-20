// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// The appearance, Light, Dark or Auto (theme.js applies it before the page draws).
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { S } from "./app-state.js";

/* ============================================================
   Appearance (theme.js applies it before the page draws)
   ============================================================ */
const THEMES = ["light", "dark", "auto"];
// (nothing chosen: Light, or at InFlite's hub the phone's, as Today has it, theme.js)
const THEME_DEFAULT = typeof document !== "undefined" && document.querySelector?.('meta[name="ifl-hub"]') ? "auto" : "light";
function theme() { try { const t = localStorage.getItem("inflight-theme"); return THEMES.includes(t) ? t : THEME_DEFAULT; } catch (_) { return THEME_DEFAULT; } }
// One that couldn't be saved to your account yet (no signal, say) waits on this phone, marked as whose it is, and goes
// again with each sync until it's saved, rather than the account's old one being taken back (syncTheme)
const THEME_WAIT = "inflight-theme-wait";
const themeWaits = () => { try { return !!S.me && localStorage.getItem(THEME_WAIT) === S.me.id; } catch (_) { return false; } };
const themeDone = () => { try { localStorage.removeItem(THEME_WAIT); } catch (_) {} };
function keepTheme(t) {
  try { localStorage.setItem("inflight-theme", t); } catch (_) { /* this visit only */ }
  applyTheme(t);
}
// Light to Dark (or back): the whole app cross-fades to its new colours, rather than changing in one frame
// (a cross-fade is what Reduce Motion keeps too: shorter, styles.css)
function themeFade(go) { if (document.startViewTransition && !document.hidden) { const t = document.startViewTransition(go); t.ready.catch(() => {}); t.finished.catch(() => {}); } else go(); }
function chosenTheme() { try { return THEMES.includes(localStorage.getItem("inflight-theme")); } catch (_) { return false; } }
function applyTheme(t = theme()) {
  document.documentElement.setAttribute("data-theme", t);
  const dark = t === "dark" || (t === "auto" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#101210" : "#f8f9f6");   // (the sky at its top: styles.css --sky-top)
}
window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => applyTheme());

export { applyTheme, chosenTheme, keepTheme, theme, THEME_WAIT, themeDone, themeFade, THEMES, themeWaits };
