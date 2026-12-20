import { failed, json } from "../_auth.js";
import { siteRoute } from "../_siteroute.js";
import { getHistory, saveContent } from "../_content.js";

// The words as they were before each of the last saves (the owner only).
export const onRequestGet = siteRoute({ access: "owner", write: false }, async ({ env }) => {
  const history = await getHistory(env);
  return json({ versions: history.map((h, i) => ({ index: i, savedAt: h.savedAt, name: h.content && h.content.name })) });
});

// Back to one of them (0: as they were before the last save, which is the home page's Undo). What's there now is
// kept first, so going back can be undone too.
export const onRequestPost = siteRoute({ access: "owner", body: { lazy: true } }, async ({ env, readBody }) => {
  if (!env.BIO_KV) return json({ error: "Storage not configured (BIO_KV)." }, 503);
  let body = {};
  try { body = await readBody(); } catch (e) { return failed(e); }
  const index = typeof body.index === "string" && /^(0|[1-9]\d*)$/.test(body.index) ? Number(body.index) : body.index;
  if (!Number.isSafeInteger(index) || index < 0) return json({ error: "Choose a saved version." }, 400);
  const entry = (await getHistory(env))[index];
  if (!entry) return json({ error: "Version not found." }, 404);
  return json({ ok: true, content: await saveContent(env, entry.content) });
});
