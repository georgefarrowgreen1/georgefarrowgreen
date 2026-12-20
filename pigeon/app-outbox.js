// Chat's app.js, in parts (pigeon/app-*.js, each brought in by it).
// The outbox: pigeons waiting for signal, and the keys that work buttons.
// (Moved from app.js as it was, word for word: what it uses of the rest it imports, what the rest uses of it is at its foot.
// app.js keeps what's drawn and done together, render, sync and the sheets, which every part here is called from.)
import { E2E } from "./crypto.js";
import { $, $layer, esc, group, idb, linked, now, pigeonsOn, S } from "./app-state.js";
import { I, others, STILL } from "./app-format.js";
import { pairFor, trustedPub } from "./app-sync.js";
import { renderOffline } from "./app-ui.js";
import { quoteHtml } from "./app-views.js";
import { voiceHtml } from "./app-voice.js";

/* ---------- the outbox: pigeons waiting for signal ----------
   A message sent with no connection is already sealed; it waits here (in
   IndexedDB, as ciphertext, never as words) and takes off by itself once the
   phone is back online. The server takes each id once, so sending one twice
   is harmless. If the server turns one down (not your turn any more, say) it
   stays, marked, for you to retry or delete. */
const outKey = () => "outbox:" + S.me.id;
async function outboxSave() { try { await idb.set(outKey(), S.outbox.map(({ id, to, path, meta, blob, kind, at, err }) => ({ id, to, path, meta, blob, kind, at, err }))); } catch (_) {} }
async function outboxAdd(o) { S.outbox.push(o); await outboxSave(); }
// Try Again, on one the server turned down: a group's may have changed since it was sealed, so the same key is
// wrapped again for whoever's in it now (the sealed words and photo stay as they are); one told when to land can't
// land in the past. (Only once you've seen why it didn't go: nothing is ever re-addressed by itself.)
async function outboxRetry(o) {
  if (o.meta?.landAt && o.meta.landAt <= now()) throw new Error("Its landing time has passed. Delete it and send it again.");
  const g = group(o.to); if (!g || !o.meta?.keys) return;
  const mine = { id: S.me.id, pub: S.myPub || S.me.pub };
  const w = await E2E.open(await pairFor(mine.pub), { id: o.id, from: S.me.id, to: S.me.id, type: "wrap" }, o.meta.keys[S.me.id]).catch(() => null);
  if (!w?.k) throw new Error("This pigeon couldn’t be sealed again. Delete it and send it again.");
  const keys = {};
  for (const p of [mine, ...others(g)]) keys[p.id] = await E2E.seal(await pairFor(p.id === S.me.id ? p.pub : trustedPub(p)), { id: o.id, from: S.me.id, to: p.id, type: "wrap" }, { k: w.k, h: w.h });
  o.meta = { ...o.meta, keys };
}
window.addEventListener("offline", () => { S.offline = true; renderOffline(); });
// yours on its way to the server: an outline at the foot of the chat, "Sending…", until it takes off (send)
// (in its shape once it's in the air, to a friend: its track there from the start, "Sending…" where it'll say when it lands,
// so the bubble doesn't change its size as it goes up)
const pendingBubble = (p) => p.instant ? `<div class="b me pending${S.fresh.has(p.id) ? ` fresh" data-fresh="${esc(p.id)}` : ""}" data-key="m:${esc(p.id)}" data-sig="pending" data-instant="1">${p.q ? quoteHtml(p.q, group(p.to)) : ""}${linked(p.t)}<span class="pclock" aria-label="Sending">${I.clock}</span></div>` : `<div class="b me sending k-${esc(p.kind || "standard")}${S.fresh.has(p.id) ? ` fresh" data-fresh="${esc(p.id)}` : ""}" data-key="m:${esc(p.id)}" data-sig="pending">${p.q ? quoteHtml(p.q, group(p.to)) : ""}${linked(p.t)}${group(p.to) ? `<span class="ft">Sending…</span>` : `<span class="frow"><span class="trk" aria-hidden="true"><i></i><b class="cb">${I.bird}</b></span><span class="ft">Sending…</span></span>`}</div>`;
// a waiting pigeon in its chat: your message, with a badge
function outboxBubbles(chat) {
  return S.outbox.filter((o) => o.to === chat).map((o) => {
    const p = S.plain.get(o.id) || { t: "" }, ph = S.photos.get(o.id);
    const pic = p.v ? voiceHtml(o.id, p.v, true, !!o.instant || !pigeonsOn()) : p.p ? `<div class="ph"${ph ? "" : ' data-empty="1"'}>${ph ? `<img src="${esc(ph)}" alt="${p.p.m === "image/gif" ? "GIF" : "Photo"}">` : `<span>${p.p.m === "image/gif" ? "GIF" : "Photo"}</span>`}</div>` : "";
    return `<div class="b me pending${o.err ? " failed" : ""}" data-key="m:${esc(o.id)}" data-sig="wait${o.err ? "!" : ""}" data-mid="${esc(o.id)}">${pic}${linked(p.t || "")}</div>
      <div class="meta me" data-key="mt:${esc(o.id)}" data-sig="${o.err ? "!" : ""}"><button type="button" class="fl outq${o.err ? " bad" : ""}" data-act="outmenu" data-id="${esc(o.id)}">${o.err ? `${I.warn} Not sent · ${esc(o.err)}` : `${I.clock} Waiting for signal`}</button></div>`;
  }).join("") + (S.pending?.to === chat ? pendingBubble(S.pending) : "");
}
// Drawn buttons (a passport's stamps: SVG, not <button>) answer Enter and Space too; the passport turns with the arrow keys
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && !(e.target instanceof HTMLButtonElement) && e.target.getAttribute("role") === "button" && e.target.dataset?.act) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", { bubbles: true })); return; }
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && S.sheet?.type === "passport" && !/INPUT|TEXTAREA/.test(e.target.tagName)) {
    const book = $(".ppbook", $layer); if (book) { e.preventDefault(); book.scrollBy({ left: (e.key === "ArrowRight" ? 1 : -1) * book.clientWidth, behavior: STILL.matches ? "auto" : "smooth" }); }
  }
});

export { outboxAdd, outboxBubbles, outboxRetry, outboxSave, outKey, pendingBubble };
