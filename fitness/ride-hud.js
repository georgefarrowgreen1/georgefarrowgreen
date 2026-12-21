// The ride screen's shared pieces: the glass instrument bar, Pulses (floating
// insights that arrive, count down and dismiss themselves) and controls that
// only show while the pointer moves. Astra, Fitness indoor rides and the Mac
// app's web views all use these so every ride screen looks and moves alike.
import { h, svg } from "./ui.js";

const TONES = {
  amber: ["#ffc56b33", "#ffc56b"], mint: ["#8ef5cf2e", "#8ef5cf"],
  sky: ["#8cc8ff33", "#8cc8ff"], rose: ["#ff8fa333", "#ff8fa3"],
};
const GLYPHS = {
  climb: "M3 19l6-9 4 5 3-4 5 8z", clock: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 7v5l3 2",
  draft: "M3 8h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 18h7",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  gear: "M12 8.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
  link: "M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4",
  fork: "M12 21V11M12 11C12 7 8 7 8 3M12 11c0-4 4-4 4-8", check: "M5 12.5l4.5 4.5L19 7.5",
  bolt: "M13 2L4 14h7l-1 8l9-12h-7z", flag: "M5 21V4h11l-2 4l2 4H5", info: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 11v5M12 8h.01",
  descend: "M3 5l6 9 4-5 3 4 5-8z", cafe: "M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3",
};
const glyph = name => svg(`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${GLYPHS[name] || GLYPHS.info}"/></svg>`);

// --rh-k grows the bar and Pulses with the screen: 1 up to a 1680 × 945
// window, then in step with it (1.14 at 1920 × 1080, 1.52 at 2560 × 1440),
// held to the shorter side so an ultra-wide window keeps its road clear.
export const HUD_CSS = `
:root{--rh-k:1}
@media (min-width:2000px) and (min-height:1125px){:root{--rh-k:1.2}}
@media (min-width:2560px) and (min-height:1440px){:root{--rh-k:1.5}}
@supports (scale:tan(atan2(1px,1px))){:root{--rh-k:clamp(1,tan(atan2(min(100vw,177.78vh),1680px)),1.75)}}
:root{--rh-lg-fill:linear-gradient(180deg,#ffffff26,#ffffff0a 38%,#ffffff05 70%,#ffffff10),#121b2e7a;
 --rh-lg-blur:blur(22px) saturate(1.8) brightness(.94) contrast(.96);--rh-lg-rim:#ffffff40;
 --rh-lg-shadow:inset 0 1.5px 0 #ffffff80,inset 0 -1px 0 #ffffff1a,inset 0 0 0 .5px #ffffff2e,inset 0 0 24px #ffffff0d,0 22px 50px -24px #000b}
.rh-bar,.rh-pulse{text-shadow:0 1px 8px #00000070}
:root[data-glass="off"]{--rh-lg-fill:#0d1526;--rh-lg-blur:none}
@media (prefers-reduced-transparency:reduce){:root{--rh-lg-fill:#0d1526;--rh-lg-blur:none}}
@media (prefers-contrast:more){:root{--rh-lg-fill:#0a1020;--rh-lg-rim:#ffffffaa;--rh-lg-blur:none}}
.rh-pulses{position:absolute;left:50%;top:var(--rh-top,20px);transform:translateX(-50%) scale(var(--rh-k,1));transform-origin:50% 0;z-index:6;display:flex;flex-direction:column;align-items:center;gap:10px;width:max-content;max-width:calc(100% - 24px);pointer-events:none}
.rh-pulse{pointer-events:auto;position:relative;overflow:hidden;display:flex;align-items:center;gap:13px;min-width:min(420px,calc(100vw - 24px));max-width:560px;padding:11px 18px 11px 11px;border-radius:22px;color:#f2f6ff;
 background:var(--rh-lg-fill);-webkit-backdrop-filter:var(--rh-lg-blur);backdrop-filter:var(--rh-lg-blur);border:1px solid var(--rh-lg-rim);box-shadow:var(--rh-lg-shadow);transform-origin:50% 0}
.rh-pulse .rh-ic{flex:none;width:44px;height:44px;border-radius:14px;display:grid;place-items:center}
.rh-pulse b{display:block;font-size:15px;font-weight:720;letter-spacing:-.01em}.rh-pulse span{display:block;font-size:13px;color:#c6d3ea;margin-top:2px}
.rh-pulse button{margin-left:auto;flex:none;border:0;padding:8px 14px;border-radius:999px;font:700 13px/1 inherit;color:inherit;background:#ffffff1f;box-shadow:inset 0 1px 0 #ffffff40,inset 0 0 0 .5px #ffffff26;cursor:pointer}
.rh-pulse button{transition:scale var(--ifl-dur-press,.16s) var(--ifl-ease-spring,ease-out),background-color .2s}.rh-pulse button:hover{background:#ffffff2e}.rh-pulse button:active{scale:var(--ifl-press-scale,.96)}
.rh-pulse button:focus-visible{outline:2px solid #8ef5cf;outline-offset:2px}
.rh-pulse i.rh-t{position:absolute;left:0;right:0;bottom:0;height:3px;transform-origin:0 50%}
.rh-bar{position:absolute;left:0;right:0;margin-inline:auto;width:fit-content;bottom:var(--rh-base,18px);scale:var(--rh-k,1);transform-origin:50% 100%;z-index:4;display:flex;align-items:stretch;padding:0 8px;border-radius:26px;color:#f2f6ff;max-width:calc(100% - 20px);
 background:var(--rh-lg-fill);-webkit-backdrop-filter:var(--rh-lg-blur);backdrop-filter:var(--rh-lg-blur);border:1px solid var(--rh-lg-rim);box-shadow:var(--rh-lg-shadow);font-variant-numeric:tabular-nums}
.rh-bar .rh-prof{position:absolute;left:18px;right:18px;bottom:8px;height:34px;pointer-events:none}
.rh-bar .rh-prof svg{display:block;width:100%;height:100%;overflow:visible}
.rh-prof span{position:absolute;bottom:100%;margin-bottom:1px;font-size:10px;font-weight:700;letter-spacing:.04em;color:#aab8d3;white-space:nowrap}
.rh-prof .rh-past{left:0}.rh-prof .rh-next{right:0;color:#dce6f8}.rh-prof .rh-next:empty,.rh-prof .rh-past:empty{display:none}
.rh-cell{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;width:150px;padding:14px 10px 56px;box-sizing:border-box;text-align:center}
.rh-cell+.rh-cell:before{content:"";position:absolute;left:0;top:18%;bottom:46%;width:1px;background:linear-gradient(transparent,#ffffff29,transparent)}
.rh-cell.rh-main:before,.rh-cell.rh-main+.rh-cell:before{display:none}
.rh-cell small{font-size:10.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#aab8d3}
.rh-cell .rh-v{display:flex;align-items:baseline;gap:3px;margin-top:3px;line-height:1}.rh-cell .rh-v b{font-size:40px;font-weight:780;letter-spacing:-.025em}.rh-cell .rh-v em{font-style:normal;font-size:12.5px;font-weight:650;color:#aab8d3}
.rh-cell p{margin:7px 0 0;font-size:11.5px;font-weight:620;color:#aab8d3;white-space:nowrap}.rh-cell p strong{font-weight:720}
.rh-cell.rh-main{width:auto;min-width:220px;padding-inline:34px;padding-top:10px;background:radial-gradient(60% 55% at 50% 45%,#ffffff0d,transparent)}.rh-cell.rh-main .rh-v b{font-size:64px;line-height:.95}.rh-cell.rh-main .rh-v em{font-size:16px}
.rh-meter{position:relative;width:92px;height:4px;border-radius:4px;margin-top:9px;background:#ffffff24;overflow-x:clip;overflow-clip-margin:4px}
.rh-main .rh-meter{width:170px;height:5px}
.rh-meter.rh-zones{background:linear-gradient(90deg,#5fb2ff 0 20%,#6fe3c0 20% 40%,#ffd36b 40% 62%,#ff9d5c 62% 82%,#ff6b7d 82%)}
.rh-meter .rh-band{position:absolute;top:0;bottom:0;border-radius:4px;background:#8ef5cf}
.rh-meter .rh-at{position:absolute;inset:-4px 0;transform:translateX(var(--at,50%));transition:transform .5s var(--ifl-ease-spring,cubic-bezier(.2,.9,.3,1));pointer-events:none}
.rh-meter .rh-at:before{content:"";position:absolute;top:0;left:-1.5px;width:3px;height:12px;border-radius:2px;background:#fff;box-shadow:0 0 6px #0006}
.rh-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.rh-roll{display:inline-flex;align-items:baseline}
.rh-d,.rh-c{position:relative;display:inline-block;font-style:normal}
.rh-d{clip-path:inset(-.04em -.12em)}
.rh-d:after{content:"0";content:"0"/"";visibility:hidden}.rh-c:after{content:attr(data-c);content:attr(data-c)/""}
.rh-d:before{content:"0\\A 1\\A 2\\A 3\\A 4\\A 5\\A 6\\A 7\\A 8\\A 9\\A 0";content:"0\\A 1\\A 2\\A 3\\A 4\\A 5\\A 6\\A 7\\A 8\\A 9\\A 0"/"";position:absolute;left:0;top:0;width:100%;white-space:pre;text-align:left;
 translate:0 calc(var(--d,0)*-1lh);transition:translate var(--rh-roll,.45s) var(--rh-ease,cubic-bezier(.2,1.05,.3,1))}
.rh-d.rh-snap:before{transition:none}
.rh-cell .rh-glow{position:absolute;inset:6px 4px 50px;border-radius:20px;opacity:0;pointer-events:none}
.rh-cell[hidden]{display:none}
.rh-dock{transition:opacity .45s ease,translate var(--ifl-dur-spring,.46s) var(--ifl-ease-spring,cubic-bezier(.2,.9,.3,1))}
.rh-sleep .rh-dock{opacity:0;translate:0 14px;pointer-events:none}
.rh-sleep .rh-dock:focus-within{opacity:1;translate:0;pointer-events:auto}
@media (max-width:600px){
 .rh-bar{flex-wrap:wrap;left:10px;right:10px;width:auto;max-width:none;padding:0;border-radius:26px}
 .rh-cell{width:auto;flex:1 1 25%;padding:9px 2px 10px}.rh-cell .rh-v b{font-size:24px}.rh-cell .rh-v em{font-size:10px}.rh-cell small{font-size:8.5px;letter-spacing:.08em}.rh-cell p{font-size:9.5px;margin-top:4px}
 .rh-cell.rh-long:not(.rh-main) .rh-v b{font-size:19px;line-height:24px;letter-spacing:-.04em}
 .rh-cell.rh-main{order:-1;flex:1 1 100%;padding-top:12px}.rh-cell.rh-main .rh-v b{font-size:60px}.rh-cell.rh-main+.rh-cell:before{display:none}
 .rh-meter{width:50px}.rh-main .rh-meter{width:190px}.rh-cell.rh-wide{display:none}.rh-bar{padding-bottom:50px}.rh-bar .rh-prof{left:14px;right:14px;height:24px}
 .rh-pulse{min-width:0;width:calc(100vw - 24px);padding:9px 13px 9px 9px}.rh-pulse b{font-size:14px}.rh-pulse span{font-size:12px}.rh-pulse .rh-ic{width:38px;height:38px}
}
@media (min-width:600px) and (max-width:1100px){.rh-cell{width:120px}.rh-cell .rh-v b{font-size:32px}.rh-cell.rh-main .rh-v b{font-size:54px}.rh-cell.rh-wide{display:none}}
@media (max-width:1700px){.rh-cell.rh-wide{display:none}}
@media (prefers-reduced-motion:reduce){.rh-dock{transition:opacity .2s}.rh-sleep .rh-dock{translate:0}.rh-meter .rh-at{transition:none}.rh-d:before{transition:none}}
@media (pointer:coarse){.rh-pulse button{min-height:44px;padding-inline:16px}}
`;

// Ride pages send style-src 'self': inline <style> and style attributes are
// refused there, so the sheet is adopted and styles go through the CSSOM.
const adopted = new WeakSet();
export function hudStyles(doc = document) {
  if (adopted.has(doc) || doc.getElementById("rh-css")) return;
  adopted.add(doc);
  try {
    const sheet = new doc.defaultView.CSSStyleSheet();
    sheet.replaceSync(HUD_CSS);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
  } catch {
    doc.head.append(Object.assign(doc.createElement("style"), { id: "rh-css", textContent: HUD_CSS }));
  }
}
// h() with a style string applied through the CSSOM rather than an attribute.
const hs = (spec, { style, ...props } = {}, ...kids) => {
  const el = h(spec, props, ...kids);
  if (style) el.style.cssText = style;
  return el;
};

let calmQuery;
const calm = () => {
  calmQuery ??= globalThis.matchMedia?.("(prefers-reduced-motion: reduce)") || null;
  return !!calmQuery?.matches;
};
// The shared easings (interface.css's motion tokens), read once; close
// cubic-bezier stand-ins where the page doesn't carry them or can't do linear().
// exit is the token for leaving: it accelerates away.
let springs;
export function spring(kind = "spring") {
  if (!springs) {
    const fall = { spring: "cubic-bezier(.2,1.05,.3,1)", bounce: "cubic-bezier(.2,1.35,.35,1)", smooth: "cubic-bezier(.2,.9,.3,1)", exit: "cubic-bezier(.4,0,.9,.4)" };
    springs = { ...fall };
    try {
      const css = getComputedStyle(document.documentElement);
      for (const k of Object.keys(fall)) {
        const v = css.getPropertyValue("--ifl-ease-" + k).trim();
        if ((k === "exit" ? v.startsWith("cubic-bezier(") : v.startsWith("linear(")) && CSS.supports("transition-timing-function", v)) springs[k] = v;
      }
    } catch {}
  }
  return springs[kind] || springs.spring;
}
const play = (el, frames, opts) => (typeof el.animate === "function" ? el.animate(frames, opts) : null);

// Pulses: show(d) with {key, tone, icon, title, text, action, onAction, ttl, cell}.
// At most two are on screen; the newer waits smaller behind, with its clock held.
// A pulse with the same key as one showing or queued replaces its text instead.
export function pulses(host, { limit = 2, glow } = {}) {
  hudStyles(host.ownerDocument);
  const el = h("div.rh-pulses", { role: "region", "aria-label": "Ride insights", "aria-live": "polite" });
  host.append(el);
  const live = [], queue = [];
  const rects = () => live.map(p => [p.el, p.el.getBoundingClientRect()]);
  const flip = before => {
    // (the column is drawn larger on a very large screen: a distance measured on
    // screen is that much longer than one set inside it)
    const drawn = el.offsetHeight ? el.getBoundingClientRect().height / el.offsetHeight || 1 : 1;
    for (const [node, was] of before) {
      if (!node.isConnected) continue;
      const dy = (was.top - node.getBoundingClientRect().top) / drawn;
      if (Math.abs(dy) >= 1) play(node, [{ translate: `0 ${dy}px` }, { translate: "0 0" }], { duration: calm() ? 0 : 520, easing: spring() });
    }
  };
  const rank = () => live.forEach((p, i) => {
    const back = i > 0;
    if (p.back === back) return;
    p.back = back;
    play(p.el, [{ scale: back ? 1 : .94, opacity: back ? 1 : .72 }, { scale: back ? .94 : 1, opacity: back ? .72 : 1 }],
      { duration: calm() ? 0 : 420, easing: spring(), fill: "forwards" });
    if (back) p.clock?.pause(); else if (!p.hover) p.clock?.play();
  });
  function hide(p) {
    if (p.gone) return;
    p.gone = true;
    p.clock?.cancel();
    const done = () => {
      const before = rects().filter(([n]) => n !== p.el);
      live.splice(live.indexOf(p), 1);
      p.el.remove();
      flip(before); rank();
      if (queue.length && live.length < limit) setTimeout(() => queue.length && show(queue.shift()), 240);
    };
    const out = play(p.el, calm() ? [{ opacity: 1 }, { opacity: 0 }] :
      [{ opacity: 1, transform: "none", filter: "blur(0)" }, { opacity: 0, transform: "translateY(-22px) scale(.93)", filter: "blur(8px)" }],
      { duration: calm() ? 160 : 340, easing: spring("exit"), fill: "forwards" });
    if (out) out.onfinish = done; else done();
  }
  function fill(p, d) {
    p.title.textContent = d.title || "";
    p.text.textContent = d.text || "";
    p.text.hidden = !d.text;
    p.d = d;
  }
  function show(d) {
    if (!d?.title) return null;
    const same = d.key && (live.find(p => p.d.key === d.key) || queue.find(q => q.key === d.key));
    if (same && same.el) { fill(same, d); same.clock && (same.clock.currentTime = 0); return same; }
    if (same) { Object.assign(same, d); return same; }
    if (live.length >= limit) { queue.push(d); if (queue.length > 4) queue.shift(); return null; }
    const [wash, ink] = TONES[d.tone] || TONES.mint;
    const title = h("b"), text = h("span"), bar = hs("i.rh-t", { style: `background:${ink}` });
    // (announced once, by the region's own polite live region: no nested status)
    const node = h("div.rh-pulse", {},
      hs("div.rh-ic", { style: `background:${wash};color:${ink}` }, glyph(d.icon)), h("div.rh-tx", {}, title, text));
    const p = { el: node, title, text, back: false, d };
    fill(p, d);
    if (d.action) {
      const act = h("button", { type: "button", text: d.action, onclick: () => {
        act.textContent = "✓"; play(act, [{ scale: .8 }, { scale: 1 }], { duration: 420, easing: spring("bounce") });
        try { d.onAction?.(); } finally { setTimeout(() => hide(p), 480); }
      } });
      node.append(act);
    }
    node.append(bar);
    const before = rects();
    el.append(node); live.push(p); flip(before);
    if (calm()) play(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    else {
      // Floats down into place on a spring, the icon pops, the words follow.
      play(node, [{ transform: "translateY(-30px) scale(.9)", filter: "blur(10px)" }, { transform: "none", filter: "blur(0)" }],
        { duration: 640, easing: spring("bounce") });
      play(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
      play(node.firstChild, [{ transform: "scale(.4) rotate(-18deg)", opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 620, delay: 120, easing: spring("bounce"), fill: "backwards" });
      [title, text, node.querySelector("button")].filter(Boolean).forEach((n, i) =>
        play(n, [{ opacity: 0, transform: "translateY(7px)" }, { opacity: 1, transform: "none" }], { duration: 460, delay: 180 + i * 60, easing: spring(), fill: "backwards" }));
    }
    p.clock = play(bar, [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: d.ttl || 6000, easing: "linear", fill: "forwards" });
    if (p.clock) p.clock.onfinish = () => hide(p);
    else setTimeout(() => hide(p), d.ttl || 6000);
    node.onmouseenter = () => { p.hover = true; p.clock?.pause(); };
    node.onmouseleave = () => { p.hover = false; if (!p.back && !p.gone) p.clock?.play(); };
    rank();
    if (d.cell && glow) setTimeout(() => glow(d.cell, ink), 380);
    return p;
  }
  return {
    el, show,
    dismiss: key => live.filter(p => p.d.key === key).forEach(hide),
    clear() { queue.length = 0; live.slice().forEach(hide); },
    get count() { return live.length + queue.length; },
  };
}

// Rolling digits. Each digit stays its real character (so the text, copying
// and screen readers get the plain value) and is drawn as a clipped 0–9
// column that rolls, like a watch, to the new digit. Leading digits appear
// only when the value has them; ":", "." and "—" stay still.
const isDigit = ch => ch >= "0" && ch <= "9";
// A value's size, whatever its sign: a descent steepening from −9 to −10
// carries its units forward exactly as a climb from 9 to 10 does.
const amount = s => Number(String(s).replace(/[^\d]/g, ""));
export const rollsUp = (prev, next) => amount(next) >= amount(prev);
// For each character of next, the character in the same place of prev,
// counting from the right so units stay over units (9:59 → 10:00).
export function digitColumns(prev, next) {
  const a = [...String(prev ?? "")], b = [...String(next ?? "")], shift = a.length - b.length;
  return b.map((ch, i) => ({ ch, was: a[i + shift] ?? null, digit: isDigit(ch) }));
}
// How a change should move: "quiet" for a nudge, "big" for a jump (a power
// surge or a reading arriving), "roll" otherwise and for clocks.
export function rollTier(prev, next) {
  const plain = /^-?\d+(\.\d+)?$/;
  if (!plain.test(String(prev)) || !plain.test(String(next))) return "roll";
  const a = Number(prev), b = Number(next), d = Math.abs(b - a), base = Math.max(Math.abs(a), 1);
  if (d > 60 || d / base > .25) return "big";
  if (d / base <= .03) return "quiet";
  return "roll";
}
const TIERS = { quiet: [".32s", "smooth"], roll: [".45s", "spring"], big: [".7s", "bounce"] };
// A digit is an empty slot (sized by an invisible 0, the tabular width) whose
// column is drawn by CSS; other characters are drawn by CSS too. Only the
// visually hidden copy of the value is text, so it reads and copies plainly.
function makeSlot(ch) {
  const digit = isDigit(ch), el = h(digit ? "i.rh-d" : "i.rh-c");
  if (digit) el.style.setProperty("--d", ch);
  else el.dataset.c = ch;
  return { ch, el, at: digit ? +ch : null };
}
// Place a digit's column without a transition (style is flushed for this
// one element only, never layout).
function snap(slot, at) {
  slot.el.classList.add("rh-snap");
  slot.el.style.setProperty("--d", at);
  getComputedStyle(slot.el, "::before").translate;
  slot.el.classList.remove("rh-snap");
  slot.at = at;
}
// Write text into a value element, touching only the digits that changed.
export function rollText(state, text) {
  const prev = state.text;
  if (prev === text) return;
  state.text = text;
  const box = state.el;
  if (!state.copy) {
    state.copy = document.createTextNode("");
    state.row = h("span.rh-roll", { "aria-hidden": "true" });
    box.replaceChildren(h("span.rh-sr", {}, state.copy), state.row);
  }
  state.copy.data = text;
  const old = state.slots || [], still = calm();
  if (!still) {
    const tier = rollTier(prev, text);
    if (state.tier !== tier) {
      state.tier = tier;
      box.style.setProperty("--rh-roll", TIERS[tier][0]);
      box.style.setProperty("--rh-ease", spring(TIERS[tier][1]));
    }
  }
  const up = rollsUp(prev, text);
  const cols = digitColumns(prev, text), shift = old.length - cols.length;
  const slots = cols.map(({ ch, digit }, i) => {
    const was = old[i + shift];
    if (was && was.ch === ch) return was;
    if (was && digit && isDigit(was.ch)) {
      const d = +ch;
      if (still) { was.el.style.setProperty("--d", d); was.at = d; }
      else {
        if (was.at === 10) snap(was, 0);
        let to = d;
        if (up && was.ch === "9" && d === 0) to = 10;
        else if (!up && was.ch === "0" && d === 9) snap(was, 10);
        was.el.style.setProperty("--d", to);
        was.at = to;
      }
      was.ch = ch;
      return was;
    }
    const made = makeSlot(ch);
    if (was) was.el.replaceWith(made.el);
    return made;
  });
  for (let i = 0; i < shift; i++) old[i].el.remove();
  const fresh = slots.slice(0, Math.max(0, -shift)).map(s => s.el);
  if (fresh.length) state.row.prepend(...fresh);
  state.slots = slots;
}

// The instrument bar. cells: [{k, label, unit, main, wide, meter:"zones"|"band", band:[from,to]}]
export function hudBar(cells) {
  hudStyles();
  const parts = {};
  const prof = h("div.rh-prof", { "aria-hidden": "true" });
  const el = h("section.rh-bar", { "aria-label": "Ride data" }, prof);
  for (const c of cells) {
    const value = h("b"), unit = h("em", { text: c.unit || "" }), sub = h("p");
    const cell = h(`div.rh-cell${c.main ? ".rh-main" : ""}${c.wide ? ".rh-wide" : ""}`, { "data-k": c.k },
      h("small", { text: c.label }), h("div.rh-v", {}, value, unit));
    let at = null;
    if (c.meter) {
      const meter = h(`div.rh-meter${c.meter === "zones" ? ".rh-zones" : ""}`);
      if (c.meter === "band") meter.append(hs("i.rh-band", { style: `left:${(c.band?.[0] ?? .3) * 100}%;right:${(1 - (c.band?.[1] ?? .7)) * 100}%` }));
      at = hs("i.rh-at", { style: "--at:50%" });
      meter.append(at); cell.append(meter);
    }
    cell.append(sub);
    sub.hidden = true;
    el.append(cell);
    parts[c.k] = { cell, value, unit, sub, at, roll: { el: value } };
    rollText(parts[c.k].roll, "—");
  }
  const glowCell = (k, ink) => {
    const p = parts[k];
    if (!p || calm()) return;
    let g = p.cell.querySelector(".rh-glow");
    if (!g) { g = h("i.rh-glow"); p.cell.prepend(g); }
    g.style.background = `radial-gradient(closest-side,${ink}55,transparent)`;
    play(g, [{ opacity: 0, scale: .8 }, { opacity: 1, scale: 1.05, offset: .3 }, { opacity: 0, scale: 1.15 }], { duration: 1500, easing: "ease-out" });
    play(p.value, [{ scale: 1 }, { scale: 1.07, offset: .25 }, { scale: 1 }], { duration: 700, easing: spring("bounce") });
    play(p.value, [{ translate: "0 0" }, { translate: "0 -2px", offset: .25 }, { translate: "0 0" }], { duration: 700, easing: spring("bounce"), composite: "add" });
  };
  let shape = "";
  return {
    el, glow: glowCell,
    part: k => parts[k],
    text: k => parts[k]?.roll.text ?? "",
    set(k, value, { unit, sub, at, hidden, tone } = {}) {
      const p = parts[k];
      if (!p) return;
      const text = value == null || value === "" ? "—" : String(value);
      rollText(p.roll, text);
      // (a clock past the hour, 1:00:00, is drawn smaller in a phone's narrow cell)
      const long = text.length > 6;
      if (p.long !== long) { p.long = long; p.cell.classList.toggle("rh-long", long); }
      if (unit != null && p.unit.textContent !== unit) p.unit.textContent = unit;
      if (sub !== undefined) {
        const s = sub || "";
        if (p.sub.dataset.s !== s) {
          p.sub.dataset.s = s;
          if (tone && s.includes(" · ")) { const [a, ...b] = s.split(" · "); p.sub.replaceChildren(hs("strong", { style: `color:${tone}`, text: a }), " · " + b.join(" · ")); }
          else p.sub.textContent = s;
          p.sub.hidden = !s;
        }
      }
      if (p.at && at != null && Number.isFinite(at)) {
        const mark = (Math.max(0, Math.min(1, at)) * 100).toFixed(1) + "%";
        if (p.mark !== mark) { p.mark = mark; p.at.style.setProperty("--at", mark); }
      }
      if (hidden != null && p.cell.hidden !== hidden) p.cell.hidden = hidden;
    },
    // heights: elevations sampled evenly along the road, past then ahead;
    // done: 0..1 where the rider is. past/next: short captions for each end.
    profile(heights, done, { past = "", next = "" } = {}) {
      if (!heights?.length) { if (shape) { prof.replaceChildren(); shape = ""; } return; }
      const top = Math.max(...heights), bottom = Math.min(...heights), span = Math.max(12, top - bottom), n = heights.length - 1;
      const lo = (top + bottom - span) / 2; // a flat road draws mid-strip
      const key = heights.map(v => Math.round(v * 2)).join(",") + ":" + Math.round((done || 0) * 400) + past + next;
      if (key === shape) return;
      shape = key;
      const pts = heights.map((y, i) => `${(i / Math.max(1, n) * 1000).toFixed(1)} ${(94 - (y - lo) / span * 80).toFixed(1)}`);
      const cut = Math.max(0, Math.min(1, done || 0)) * 1000, line = "M" + pts.join("L"), fill = line + "V100H0Z";
      const here = pts[Math.round(Math.max(0, Math.min(1, done || 0)) * n)].split(" ")[1];
      prof.replaceChildren(svg(`<svg viewBox="0 0 1000 100" preserveAspectRatio="none"><defs><clipPath id="rh-done"><rect width="${cut.toFixed(1)}" height="100"/></clipPath><clipPath id="rh-todo"><rect x="${cut.toFixed(1)}" width="1000" height="100"/></clipPath>
<linearGradient id="rh-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8ef5cf" stop-opacity=".5"/><stop offset="1" stop-color="#8ef5cf" stop-opacity=".04"/></linearGradient>
<linearGradient id="rh-ahead" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity=".03"/></linearGradient></defs>
<g clip-path="url(#rh-todo)"><path d="${fill}" fill="url(#rh-ahead)"/><path d="${line}" fill="none" stroke="#ffffffb0" stroke-width="1.6" vector-effect="non-scaling-stroke"/></g>
<g clip-path="url(#rh-done)"><path d="${fill}" fill="url(#rh-fill)"/><path d="${line}" fill="none" stroke="#8ef5cf" stroke-width="2" vector-effect="non-scaling-stroke"/></g>
<line x1="${cut.toFixed(1)}" x2="${cut.toFixed(1)}" y1="${here}" y2="100" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`),
        h("span.rh-past", { text: past }), h("span.rh-next", { text: next }));
    },
  };
}

// Controls that only show while the pointer moves (or keyboard focus is in them).
// Browsers driven by automation never sleep the controls: a hidden dock
// cannot be clicked. Pass force to test the sleeping state itself.
export function idleControls(panel, { ms = 2600, force = false } = {}) {
  let timer = 0;
  const never = !force && !!globalThis.navigator?.webdriver;
  const sleep = () => { if (!never) panel.classList.add("rh-sleep"); };
  const wake = () => { panel.classList.remove("rh-sleep"); clearTimeout(timer); timer = setTimeout(sleep, ms); };
  const events = new AbortController();
  for (const type of ["pointermove", "pointerdown", "keydown", "touchstart"])
    panel.addEventListener(type, wake, { passive: true, signal: events.signal });
  wake();
  return { wake, stop() { clearTimeout(timer); events.abort(); panel.classList.remove("rh-sleep"); } };
}

// Zone position (0..1 along a five-zone bar) for a share of FTP.
export function zoneAt(ratio) {
  if (!Number.isFinite(ratio)) return null;
  const edges = [[0, 0], [.55, .2], [.75, .4], [.9, .62], [1.05, .82], [1.5, 1]];
  for (let i = 1; i < edges.length; i++) if (ratio <= edges[i][0]) {
    const [a, x] = edges[i - 1], [b, y] = edges[i];
    return x + (y - x) * (ratio - a) / (b - a);
  }
  return 1;
}
export function zoneName(ratio) {
  if (!Number.isFinite(ratio)) return null;
  return ratio < .55 ? ["Z1 recovery", "#5fb2ff"] : ratio < .75 ? ["Z2 endurance", "#6fe3c0"] : ratio < .9 ? ["Z3 tempo", "#ffd36b"] :
    ratio < 1.05 ? ["Z4 threshold", "#ff9d5c"] : ["Z5 VO₂", "#ff6b7d"];
}
