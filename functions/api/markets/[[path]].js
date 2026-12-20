import { schemaContext } from "../../_schema.js";
import { appearanceOf } from "../../_appearance.js";
// Markets's own API, at finance.inflite.ai only, and only signed in with the site's account (the site's cookie, from
// Markets's own pages: functions/_markets.js has what's kept and where the prices come from).
//   GET    /api/markets/me            who's signed in, what you own and follow, their prices, the markets', and the day's rates
//   GET    /api/markets/quotes?s=A,B  prices again (as the app keeps them fresh, each cached for 15 seconds)
//   GET    /api/markets/chart?s=A&r=1d|5d|1mo|1y|5y   a chart over a range
//   GET    /api/markets/years?s=A,B   each one's year: its week, its dividends, its high and low (for what's worth knowing)
//   GET    /api/markets/news?s=A,B    the news about them, newest first (each story with its key, k: to read it by)
//   GET    /api/markets/story?u=&k=   a story's preview, from its page (one the news gave, with its key)
//   GET    /api/markets/pic?u=&s=&k=  a story's picture, passed through
//   GET    /api/markets/search?q=     things to add, by name or symbol
//   GET/PUT/DELETE /api/markets/cash  cash balances and annual interest rates, scoped to your account
//   PUT    /api/markets/holding       added or changed: { symbol, name?, qty?, cost?, account? } → your list
//   DELETE /api/markets/holding?s=A   taken off your list → your list
//   PUT    /api/markets/order         your list in a new order: { symbols } → your list
//   PUT    /api/markets/alert         an alert on or off: { symbol, on, pct? } → your list
//   PUT    /api/markets/isa           what you've paid into your ISA this tax year: { paid } → { isa }
//   PUT    /api/markets/wrap          the evening wrap on or off: { on } → { wrap }
//   GET    /api/markets/buys?s=A      a holding's buys and sales, and what they come to (how many, the average cost)
//   POST   /api/markets/buy           one more: { symbol, qty, price?, at, sold? } → them, and your list
//   DELETE /api/markets/buy?id=       one taken off → them, and your list
//   GET    /api/markets/push-key      the key push subscriptions are made with
//   POST   /api/markets/push          alerts on this phone: { sub }
//   POST   /api/markets/push-move     the browser renewed its subscription: { was, sub } (markets/sw.js)
//   DELETE /api/markets/push          and off again: { endpoint }
//   POST   /api/markets/tick          the site's scheduler's turn (workers/ticker), with its secret: the alerts that are due,
//                                     and the evening wraps
//   POST   /api/markets/handback      signed in on the account's page, for Markets: its code swapped for the sign-in
//   POST   /api/markets/account-link  the account's page, opened signed in as you
//   POST   /api/markets/signout       and the profile (your photo, name and handle), as on every page of the site
import { tickHost } from "../../_sites.js";
import { HttpError, db, hex, sha256, limit, randomToken, issueSession, logError, pace } from "../../_pigeon.js";
import { cookieUser, sameOrigin, withCookie, withSession } from "../../_account.js";
import { takeHandback } from "../../_handback.js";
import { accountRoutes, json, body, signedIn, cookieGuards } from "../../_accountapi.js";
import { routes } from "../../_routes.js";
import { isMarkets } from "../../_mktapp.js";
import { tickAuthOk, vapid } from "../../_notify.js";
import { holdings, putHolding, dropHolding, orderHoldings, setAlert, quotes, chart, yearOf, news, search, rates, INDICES, RANGE_NAMES, cleanSymbol, keepPush, dropPhone, movePhone, alertTick, wrapTick, alertsOf, mkdb, isaOf, setIsa, setWrap, buysOf, addBuy, dropBuy, paidOf, incomeOf, dividends, story, storyKey, storyKeyOk, picture, fewAtATime } from "../../_markets.js";

import { cashHoldings, putCash, dropCash } from "../../_marketcash.js";

// (prices for a request that's waiting: by eight seconds, what's kept given for any the source is slow with, so a slow
// source is never taken for no connection)
const ANSWER_BY = 8000;
// The account as Markets shows it: who, what you own and follow, and every price it needs to draw your day
async function view(env, u) {
  const [list, cash] = await Promise.all([holdings(env, u.id), cashHoldings(env, u.id)]), by = Date.now() + ANSWER_BY;
  const q = await quotes(env, [...INDICES, ...list.map((h) => h.symbol)], by);
  const fx = await rates(env, Object.values(q).map((x) => x.cur), by);
  const D = await mkdb(env), phone = await D.prepare("SELECT 1 FROM mk_off WHERE user_id = ?").bind(u.id).first(), wrap = await D.prepare("SELECT off FROM mk_wrap WHERE user_id = ?").bind(u.id).first();
  return { signedIn: true, id: u.id, name: u.name, handle: u.handle, photoAt: u.avatar_at || null, holdings: list, cash, quotes: q, rates: fx, indices: INDICES, alertsOff: !!phone, wrap: !wrap?.off, isa: await isaOf(env, u.id), at: Date.now(),
    ...appearanceOf(u) };
}
// a few symbols from the address (s=A,B,C)
const symbolsOf = (request, max = 70) => {
  const s = new URL(request.url).searchParams.get("s") || "";
  const list = s.split(",").map((x) => x.trim()).filter(Boolean);
  if (!list.length || list.length > max) throw new HttpError(400, "Bad request.");
  return list.map(cleanSymbol);
};
// (each symbol a request has to ask Yahoo for, not kept or kept too long, counted to the account: a few dozen symbols
// a request, at the route's pace, would otherwise be thousands of Yahoo's a minute, for symbols no one else asks for.
// A list of 60 and the three indices, refreshed every 15 seconds, asks for about 15,120 an hour. Past it, what's kept, or nothing, till it's
// earned again)
const yahoo = (env, u) => ({ ask: () => pace(env, `mkyahoo:${u.id}`, 18000, 3600e3).then(() => true, () => false) });
// (the markets' answers: kept by the browser a little, as they're the same for everyone for 15 seconds)
const shared = (o, secs) => { const r = json(o); r.headers.set("Cache-Control", `private, max-age=${secs}`); return r; };

// Markets' routes: the site's cookie, and the scheduler's secret
const route = routes({ ...cookieGuards(), server: ({ request, env }) => tickAuthOk(request, env) });

export const ROUTES = {
  // (anyone: signed out is an answer too)
  "GET me": route({ access: "public" }, async ({ request, env }) => {
    const u = await cookieUser(request, env);
    if (!u) return json({ signedIn: false });
    return withCookie(json(await view(env, u)), request, env, u.token);
  }),
  "GET quotes": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkquotes:${u.id}`, 600, 3600e3);
    const by = Date.now() + ANSWER_BY, q = await quotes(env, symbolsOf(request, 64), by, yahoo(env, u));
    return shared({ quotes: q, rates: await rates(env, Object.values(q).map((x) => x.cur), by), at: Date.now() }, 10);
  }),
  "GET chart": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkchart:${u.id}`, 600, 3600e3);
    const p = new URL(request.url).searchParams, [s] = symbolsOf(request, 1), r = p.get("r") || "1d";
    if (!RANGE_NAMES.includes(r)) throw new HttpError(400, "Bad request.");
    const c = await chart(env, s, r);
    if (!c) throw new HttpError(404, "Couldn’t find that one.");
    return shared({ symbol: s, range: r, t: c.t, c: c.c, base: c.base, prev: c.prev, price: c.price, cur: c.cur, tz: c.tz, divs: c.divs, v: c.v, o: c.o, h: c.h, l: c.l }, r === "1d" ? 10 : 300);
  }),
  "GET years": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkyears:${u.id}`, 120, 3600e3);
    const list = symbolsOf(request, 64), out = {}, opt = yahoo(env, u);
    (await fewAtATime(list, (s) => yearOf(env, s, opt))).forEach((y, i) => { if (y) out[list[i]] = y; });
    return shared({ years: out }, 600);
  }),
  "GET news": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mknews:${u.id}`, 240, 3600e3);
    // (m=0: only what's about these, not the markets' too; each story with its key, to read it by: storyKey)
    const r = await news(env, symbolsOf(request, 12), { markets: new URL(request.url).searchParams.get("m") !== "0" });
    return shared({ ...r, news: await Promise.all(r.news.map(async (n) => ({ ...n, k: await storyKey(env, n.link) }))) }, 120);
  }),
  "GET search": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mksearch:${u.id}`, 300, 3600e3);
    return shared({ results: await search(env, new URL(request.url).searchParams.get("q")) }, 600);
  }),
  // a story's preview, from its page (its title, summary and picture, as it gives them for link previews): only one
  // the news gave, with its key (k)
  "GET story": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkstory:${u.id}`, 300, 3600e3);
    const p = new URL(request.url).searchParams, link = p.get("u") || "";
    if (!/^https?:\/\//.test(link) || link.length > 2048 || !(await storyKeyOk(env, link, p.get("k")))) throw new HttpError(400, "Bad request.");
    return json({ story: await story(env, link) });
  }),
  // its picture, passed through: one of the search's own, or the one its preview gave (its story's key with it, k)
  "GET pic": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkpic:${u.id}`, 900, 3600e3);
    const p = new URL(request.url).searchParams, src = p.get("u") || "", link = p.get("s") || "";
    if (!/^https?:\/\//.test(src) || src.length > 2048 || link.length > 2048) throw new HttpError(400, "Bad request.");
    const pic = await picture(env, src, link && (await storyKeyOk(env, link, p.get("k"))) ? link : "");
    if (!pic) return new Response(null, { status: 404, headers: { "Cache-Control": "private, max-age=3600" } });
    return new Response(pic.body, { headers: { "Content-Type": pic.type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "same-origin" } });
  }),
  "GET cash": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkcash:${u.id}`, 600, 3600e3);
    return json({ cash: await cashHoldings(env, u.id) });
  }),
  "PUT cash": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    await pace(env, `mkcashwrite:${u.id}`, 300, 3600e3);
    return json({ cash: await putCash(env, u.id, await readBody()) });
  }),
  "DELETE cash": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    await pace(env, `mkcashwrite:${u.id}`, 300, 3600e3);
    return json({ cash: await dropCash(env, u.id, new URL(request.url).searchParams.get("id")) });
  }),
  "PUT holding": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    await pace(env, `mkput:${u.id}`, 600, 3600e3);
    return json({ holdings: await putHolding(env, u.id, await readBody()) });
  }),
  "DELETE holding": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    const [s] = symbolsOf(request, 1);
    return json({ holdings: await dropHolding(env, u.id, s) });
  }),
  "PUT order": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    return json({ holdings: await orderHoldings(env, u.id, (await readBody()).symbols) });
  }),
  "GET buys": route({ access: "session" }, async ({ request, env, user: u }) => {
    const [s] = symbolsOf(request, 1);
    return json(await buysOf(env, u.id, s));
  }),
  // every dividend one has paid, as far back as they go
  "GET divs": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkdivs:${u.id}`, 240, 3600e3);
    const [s] = symbolsOf(request, 1);
    return shared({ symbol: s, divs: (await dividends(env, s)) || [] }, 3600);
  }),
  // what each holding's paid you since you bought it (its dividends)
  "GET paid": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkpaid:${u.id}`, 120, 3600e3);
    return json({ paid: await paidOf(env, u.id) });
  }),
  // your income's history: each holding's dividends over the years, and each that's paid you (the Income sheet)
  "GET income": route({ access: "session" }, async ({ request, env, user: u }) => {
    await pace(env, `mkincome:${u.id}`, 120, 3600e3);
    return json({ income: await incomeOf(env, u.id) });
  }),
  "POST buy": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    await pace(env, `mkbuy:${u.id}`, 300, 3600e3);
    const b = await addBuy(env, u.id, await readBody());
    return json({ ...b, holdings: await holdings(env, u.id) });
  }),
  "DELETE buy": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    const b = await dropBuy(env, u.id, new URL(request.url).searchParams.get("id"));
    return json({ ...b, holdings: await holdings(env, u.id) });
  }),
  "PUT wrap": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    return json(await setWrap(env, u.id, !!(await readBody()).on));
  }),
  "PUT isa": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    return json({ isa: await setIsa(env, u.id, (await readBody()).paid) });
  }),
  "PUT alert": route({ access: "session", origin: true, body: {} }, async ({ request, env, body: b, user: u }) => {
    return json({ holdings: await setAlert(env, u.id, b.symbol, !!b.on, b.pct ?? 3) });
  }),
  "GET push-key": route({ access: "public" }, async ({ env }) => json({ key: (await vapid(env)).pub })),
  "POST push": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    await pace(env, `mkpush:${u.id}`, 60, 3600e3);
    // (as InFlite's one device route keeps one too: functions/_devices.js; the answer as it always was)
    await keepPush(env, u, (await readBody()).sub);
    return json({ on: true });
  }),
  "POST push-move": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    return json(await movePhone(env, u, await readBody()));
  }),
  "DELETE push": route({ access: "session", origin: true, body: { lazy: true } }, async ({ request, env, user: u, readBody }) => {
    await dropPhone(env, u.id, (await readBody()).endpoint);
    return json({ on: false });
  }),
  "GET alerts": route({ access: "session" }, async ({ env, user }) => json(await alertsOf(env, user.id))),
  "POST tick": route({ access: "server" }, async ({ env }) => {
    // (the wraps have their turn even where the alerts' fails: that failure's the answer then, once they've had it)
    let failed = null;
    const a = await alertTick(env).catch((e) => { failed = e; return { alerts: 0, sent: 0 }; }), w = await wrapTick(env).catch((e) => ({ wraps: 0, error: String(e?.message || e) }));
    if (failed) throw failed;
    return json({ ...a, ...w });
  }),
  // Signed in on the account's page, for Markets (functions/_handback.js): as Fitness's
  "POST handback": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, readBody }) => {
    const { row, u, authAt } = await takeHandback(env, request, "markets", await readBody());
    const c = await cookieUser(request, env).catch(() => null);
    if (c && c.sessionHash === row.session) return withCookie(json(await view(env, c)), request, env, c.token);
    const token = await issueSession(env, u.id, request, authAt, row.session);
    return withSession(json(await view(env, u)), request, env, hex(await sha256(token)), true);
  }),
  "POST account-link": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
    const D = await db(env), t = Date.now();
    await limit(env, "handoff:" + u.id, 30, 15 * 60e3);
    const code = randomToken(24);
    await D.batch([D.prepare("DELETE FROM pg_handoff WHERE expires < ?").bind(t),
      D.prepare("INSERT INTO pg_handoff (hash, user_id, session, expires) VALUES (?, ?, ?, ?)").bind(hex(await sha256(code)), u.id, u.sessionHash, t + 60e3)]);
    return json({ code });
  }),
  ...accountRoutes(view, { signIn: false }),
};

export async function onRequest(context) {
  const ctx = schemaContext(context);
  const url = new URL(ctx.request.url), parts = [].concat(ctx.params.path || []);
  const route = ROUTES[`${ctx.request.method} ${parts.join("/")}`];
  // (only at Markets's own address; the scheduler's turn at the site's own, as the other apps' are)
  const tick = parts[0] === "tick" && tickHost(url.hostname, ctx.env);
  if (!route || !(isMarkets(url, ctx.env) || tick)) return json({ error: "Not found." }, 404);
  // (what's fetched for everyone is written down for the other copies of the server after the answer's gone: its
  // waitUntil, carried with the environment for functions/_markets.js cached())
  try { return await route(ctx.waitUntil ? { ...ctx, env: { ...ctx.env, waitUntil: (p) => ctx.waitUntil(p) } } : ctx); }
  catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, field: e.field }, e.status);
    const code = await logError(ctx.env, "markets api", e);
    return json({ error: "Something went wrong. Try again in a moment.", code }, 500);
  }
}
