// Your account, in Markets: signing in (on the account's own page, where every app on the site signs in, and handed back
// here: functions/_handback.js), and your list kept with it, the same on every phone and computer you're signed in on
// (functions/_markets.js). The page never holds the sign-in itself (the browser keeps it, out of any page's reach); it
// asks with it.

const API = "/api/markets";
if (typeof AbortSignal !== "undefined" && !AbortSignal.timeout) AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
async function call(path, { method = "GET", body, wait = 30000 } = {}) {
  let r;
  try {
    r = await fetch(`${API}/${path}`, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(wait) });
  } catch (e) {
    // (no answer in time, though this phone's online: Markets is slow just now, not you)
    if (navigator.onLine !== false && /^(TimeoutError|AbortError)$/.test(e?.name || "")) throw Object.assign(new Error("Markets is slow to answer just now. Try again in a minute."), { offline: true, slow: true });
    throw Object.assign(new Error("You’re offline. Try again when you’re back online."), { offline: true });
  }
  return answer(r);
}
async function answer(r) {
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `Something went wrong (${r.status}).`), { status: r.status, field: j.field });
  return j;
}
const list = (syms) => syms.map(encodeURIComponent).join(",");
// who's signed in, your list, its prices and the markets' (the one theme.js asked for as the page was read: taken up once)
export function me() {
  const early = globalThis.mkEarly;
  globalThis.mkEarly = null;
  if (early) return early.then((r) => answer(r), () => call("me"));
  return call("me");
}
export const quotes = (syms) => call(`quotes?s=${list(syms)}`);
export const chart = (sym, r) => call(`chart?s=${encodeURIComponent(sym)}&r=${r}`);
export const years = (syms) => call(`years?s=${list(syms)}`, { wait: 60000 });
export const news = (syms, markets = true) => call(`news?s=${list(syms)}${markets ? "" : "&m=0"}`);
// a story's preview (its page's title, summary and picture), and that picture, passed through Markets (k: the story's
// key, as the news gave it: functions/_markets.js storyKey)
export const story = (u, k) => call(`story?${new URLSearchParams({ u, k: k || "" })}`, { wait: 12000 });
export const picUrl = (u, s, k) => `${API}/pic?${new URLSearchParams({ u, s: s || "", k: k || "" })}`;
export const search = (q) => call(`search?q=${encodeURIComponent(q)}`);
export const cash = () => call("cash");
export const putCash = (holding) => call("cash", { method: "PUT", body: holding });
export const dropCash = (id) => call(`cash?id=${encodeURIComponent(id)}`, { method: "DELETE" });
export const putHolding = (h) => call("holding", { method: "PUT", body: h });
export const dropHolding = (sym) => call(`holding?s=${encodeURIComponent(sym)}`, { method: "DELETE" });
export const order = (symbols) => call("order", { method: "PUT", body: { symbols } });
export const setAlert = (symbol, on, pct = 3) => call("alert", { method: "PUT", body: { symbol, on, pct } });
export const setIsa = (paid) => call("isa", { method: "PUT", body: { paid } });
export const setWrap = (on) => call("wrap", { method: "PUT", body: { on } });
export const buys = (sym) => call(`buys?s=${encodeURIComponent(sym)}`);
export const paid = () => call("paid", { wait: 60000 });
export const income = () => call("income", { wait: 60000 });
export const divs = (sym) => call(`divs?s=${encodeURIComponent(sym)}`);
export const addBuy = (b) => call("buy", { method: "POST", body: b });
export const dropBuy = (id) => call(`buy?id=${encodeURIComponent(id)}`, { method: "DELETE" });
export const pushKey = () => call("push-key");
export const pushOn = (sub) => call("push", { method: "POST", body: { sub } });
export const pushOff = (endpoint) => call("push", { method: "DELETE", body: { endpoint } });

// ---- the account's own page ----
// (beside this app's own address: finance.<site> → account.<site>; nowhere else is there one to sign in on)
// Open the full desktop chart in its own tab, preserving the current section.
export function deskPage() {
  const here = globalThis.location;
  if (!here) return null;
  const host = here.hostname.replace(/^os\./, "");
  if (host === "inflite.ai") return "https://finance.inflite.ai/";
  return host.endsWith(".test") || host === "localhost" ? here.protocol + "//finance." + here.host + "/" : null;
}
export const accountPage = () => /(^|\.)inflite\.ai$/.test(location.hostname) ? "https://inflite.ai/account/" : (location.hostname.startsWith("finance.") ? `${location.origin.replace("//finance.", "//account.")}/` : null);
// At InFlite's hub (inflite.ai/markets/: IFL.hub.on, the marker the hub's server puts on the page, never the address)
// there's no account page beside it: a signed-out Markets signs in through Chats there, and comes back to this page
// (IFL.hub.signIn: /chats/#signin-start&then=/markets/…). The hub is handed over once, as the app starts (app.js)
let hub = null;
export const atHub = (h) => { hub = h?.on ? h : null; };
// signed out at the hub: on to the hub's sign-in → true; anywhere else nothing done → false (the account's page, above)
export const hubSignIn = () => (hub ? hub.signIn() === true : false);
// (and the sign-in page beside it, auth.<site>, where every sign-in and sign-out on the site happens; none locally)
export const authPage = () => { const p = accountPage(); return p && !/\.localhost[:/]/.test(p) ? p.replace("account", "auth") : null; };
// signed out here: on to the sign-in page, which says so and offers the way back (app: this one's name there)
export const outVia = (app) => { const p = authPage(); if (p) location.assign(`${p}#${new URLSearchParams({ signout: app, back: `${location.origin}/` })}`); };
// and Chat, beside it, for sending a stock to a friend
export const chatPage = () => /(^|\.)inflite\.ai$/.test(location.hostname) ? "https://inflite.ai/chats/" : (location.hostname.startsWith("finance.") ? `${location.origin.replace("//finance.", "//chat.")}/` : null);
export const accountLink = () => call("account-link", { method: "POST", body: {} });
export const signOut = () => call("signout", { method: "POST", body: {} });
export const photoUrl = (at) => `${API}/me/photo?v=${at}`;

// ---- signing in, on the account's page ----
// A word for this sign-in, kept on this device till it's used: its hash (ask) goes to the account's page, and the code
// that comes back is good only with the word itself (functions/_handback.js)
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function signInWord() {
  const word = b64url(crypto.getRandomValues(new Uint8Array(32)));
  return { word, ask: b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(word))) };
}
export const handback = (code, verifier) => call("handback", { method: "POST", body: { code, verifier } });
