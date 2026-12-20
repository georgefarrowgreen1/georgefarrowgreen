import { json, failed } from "../_auth.js";
import { HttpError, EMAIL_RE, clientIp, clientNet, limit } from "../_pigeon.js";
import { body as readBody } from "../_accountapi.js";
import { routes } from "../_routes.js";
import { saveMessage } from "../_messages.js";
import { emailReady, emailBody, sendEmail, linkOrigin, ukTime } from "../_email.js";

// Contact form. Saves to D1 (if bound) and/or emails via a provider:
//   WEB3FORMS_KEY   -> https://web3forms.com  (no domain verification needed)
//   RESEND_API_KEY  -> https://resend.com     (needs a verified sender domain; in the site's email look, functions/_email.js)
// Spam defenses: hidden honeypot field, 5 an hour from a network (an IPv6 /64 counts as one) and 10 a day from a wider
// one (an IPv6 /48), 150 a day kept in all and 60 a day emailed, counted in D1 in one step each (so a burst can't slip
// through), a body of 16 KB at most, and none from another site's page. (Every message is an email from the site's
// sender, which the accounts' emails share: a flood mustn't use that up. Past 60 a day a message is still kept; past
// 150 the form says it's busy and keeps nothing more that day, which takes 15 networks or more to reach.)

const MAX_PER_WINDOW = 5;
const WINDOW_SECONDS = 60 * 60; // 1 hour
const BUSY = "The form’s had a lot of messages today. Please try again tomorrow.";

// (no line breaks or other control characters: the name goes in a subject line)
function clip(s, n, lines = false) { return String(s == null ? "" : s).replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]+/g, " ").slice(0, n).trim(); }
const validEmail = (e) => EMAIL_RE.test(e);

async function notifyOwner(env, request, { name, email, message }) {
  const subject = `A message from ${name} via your site`;
  if (env.WEB3FORMS_KEY) {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ access_key: env.WEB3FORMS_KEY, subject, from_name: name, name, email, replyto: email, message }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok && (await res.json())?.success === true;
  }
  const to = env.CONTACT_TO || "georgefarrowgreen@icloud.com";
  const reply = `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}?subject=${encodeURIComponent("Re: your message")}`;
  const { text, html } = emailBody({ brand: "website", origin: linkOrigin(request), title: `A message from ${name}`, preheader: message.slice(0, 140),
    pill: ["mail", email], quote: message, rows: [["Sent", ukTime(Date.now())]], button: { label: `Reply to ${name.split(/\s+/)[0]}`, url: reply } });
  await sendEmail(env, { brand: "website", to, replyTo: email, subject, text, html }, { requireReceipt: true });
  return true;
}

// Anyone may send one (functions/_routes.js), from the site's own page: a page on another site can't send one (the
// site's own page says where it's from, and a tool says nothing). A body that isn't a small JSON object, of whatever
// kind, is "Invalid request." too.
const route = routes({
  origin: (request) => {
    const from = request.headers.get("Origin");
    if (from && from !== new URL(request.url).origin) throw new HttpError(403, "Invalid request.");
  },
  read: (request, max) => readBody(request, max).catch(() => { throw new HttpError(400, "Invalid request."); }),
  fail: failed,
});

export const onRequestPost = route({ access: "public", origin: true, body: { limit: 16 * 1024 } }, async ({ request, env, waitUntil, body }) => {

  // Honeypot: real users never fill this. Pretend success to waste bot time.
  if (clip(body.website, 100)) return json({ ok: true });

  const name = clip(body.name, 100);
  const email = clip(body.email, 200);
  const message = clip(body.message, 4000, true);

  if (!name || !message || !validEmail(email)) {
    return json({ error: "Please add your name, a valid email, and a message." }, 400);
  }

  // Rate limit: by network (an hour's, and a day's from a wider one, so one place can't fill the day alone), and what's
  // kept for the whole site (under the 200 Admin shows, so a day's flood can't push the real ones out of sight there)
  if (env.DB) {
    try { await limit(env, "contact:" + clientIp(request), MAX_PER_WINDOW, WINDOW_SECONDS * 1000); await limit(env, "contact:day:" + clientNet(request), 10, 24 * 3600e3); }
    catch (e) { if (e instanceof HttpError && e.status === 429) return json({ error: "You’ve sent a few already. Please try again later." }, 429); throw e; }
    try { await limit(env, "contact:store", 150, 24 * 3600e3); }
    catch (e) { if (e instanceof HttpError && e.status === 429) return json({ error: BUSY }, 429); throw e; }
  } else if (env.BIO_KV) {
    const key = `contact_rl:${clientIp(request)}`;
    const count = parseInt((await env.BIO_KV.get(key)) || "0", 10);
    if (count >= MAX_PER_WINDOW) {
      return json({ error: "You’ve sent a few already. Please try again later." }, 429);
    }
    await env.BIO_KV.put(key, String(count + 1), { expirationTtl: WINDOW_SECONDS });
  }

  // Persist to D1 (best effort — never block the user on this).
  let saved = false;
  if (env.DB) {
    try { await saveMessage(env, { name, email, body: message }); saved = true; } catch (_) {}
  }
  if (!env.WEB3FORMS_KEY && !emailReady(env, "website")) {
    return saved ? json({ ok: true }) : json({ error: "The contact form isn’t set up yet." }, 503);
  }
  // (the site's sender is shared by every app's email: past 60 a day, a message is kept but not emailed)
  if (env.DB) {
    try { await limit(env, "contact:all", 60, 24 * 3600e3); }
    catch (e) {
      if (saved) return json({ ok: true });
      if (e instanceof HttpError && e.status === 429) return json({ error: BUSY }, 429);
      throw e;
    }
  }

  const delivery = notifyOwner(env, request, {name, email, message}).catch(() => false);
  if (saved && waitUntil) {
    // The inbox already holds the message. Keep the notification alive after the response.
    waitUntil(delivery);
    return json({ ok: true });
  }
  const delivered = await delivery;
  return delivered || saved ? json({ ok: true }) : json({ error: "Couldn’t send right now. Please try again later." }, 502);
});

