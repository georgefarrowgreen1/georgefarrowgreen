// The signed-in account's photo, for the home page's top bar (functions/api/me): this site's pages only.
import { cookieUser } from "../../_account.js";
import { photoOf } from "../../_profile.js";
import { json } from "../../_auth.js";
import { siteRoute } from "../../_siteroute.js";

// (anyone: a photo only for someone signed in, theirs)
export const onRequestGet = siteRoute({ access: "public" }, async ({ request, env }) => {
  const u = await cookieUser(request, env).catch(() => null);
  // The same URL may be opened after sign-out or an account switch. Recheck the session for every image.
  const res = u && (await photoOf(env, u.id, { "Cross-Origin-Resource-Policy": "same-origin" }));
  return res || json({ error: "No photo." }, 404);
});
