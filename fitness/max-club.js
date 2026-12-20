// Fitness Max: Club. The month's classification in your club's distance challenge (the leader in the yellow, you
// marked), your month against your own months before, and Fitness +'s feed, clubs and events below (social.js, in its
// own shadow root, mounted into `host` by app.js renderSocial).

import { cw, analysis, top, panelWith, fig, figs, num, X } from "./max-shell.js";
import { bars } from "./max-charts.js";
import { S, TODAY, h, icon } from "./app.js";

export function clubScreen({ host }) {
  const A = analysis(), now = new Date(TODAY);
  const standings = h("div", {}, h("p.mx-note", { role: "status", text: "Loading your club's standings…" }));
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const from = new Date(now.getFullYear(), now.getMonth() - i, 1).getTime(), to = new Date(now.getFullYear(), now.getMonth() - i + 1, 1).getTime();
    months.push({ from, t: X.totals(A.acts, from, to) });
  }
  const mine = months.at(-1).t, best = Math.max(...months.map((m) => m.t.km));
  const hero = h("section.mx-hero", { "aria-label": "Club standings" },
    h("div.mx-hero-top", {},
      h("div.mx-hero-t", {}, h("p.mx-kicker", { text: `${now.toLocaleDateString("en-GB", { month: "long" })} classification` }), h("h2.mx-club-title", { text: "The standings" }),
        h("p.mx-hero-why", { text: "Your club's distance challenge for the month: the leader wears yellow." })),
      figs(3, fig("Your month", num(mine.km), "km"), fig("Rides", num(mine.rides)), fig("Climbing", num(mine.climb), "m"))),
    h("div.mx-hero-acts", { vars: { display: "block" } }, standings));
  loadStandings(standings, hero);
  const self = h("div.mx-grid", { vars: { "margin-top": "18px" } },
    panelWith("mx-s8", "You against yourself", mine.km >= best && mine.km > 0 ? "Your biggest month of the last six" : `Your best of the last six months: ${num(best)} km`, null,
      bars({ data: months.map((m, i) => ({ label: new Date(m.from).toLocaleDateString("en-GB", { month: "short" }), stack: [{ v: m.t.km, cls: "mx-bar" }], title: `${num(m.t.km)} km` })), highlightLast: true, w: cw(8), h: 200, yFmt: (v) => `${v}` })),
    panelWith("mx-s4", "Streak", null, null, h("div.mx-challenge", {}, h("span.mx-big", {}, String(X.streak(A.acts, TODAY)), h("small", { text: "days" })), h("p.mx-note", { text: "Days in a row with an activity. Rest days are training too: a streak isn't the goal." }))));
  const feed = h("section.mx-section.mx-club-feed", {}, h("div.mx-section-h", {}, h("div", {}, h("h2", { text: "Feed" }), h("p", { text: "Rides from people you follow, your clubs and events" }))), host);
  return [top("Club", "Ride together, even apart"), hero, self, feed];
}

// The month's board of the first club you're in (Fitness +'s own answers: feed for your clubs, board for its standings)
async function loadStandings(el, hero) {
  const ask = async (op, v = {}) => {
    const r = await fetch("/api/fitness/social", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...v, op, owner: S.me?.id }) });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  };
  try {
    const feed = await ask("feed");
    const club = (feed.clubs || []).find((c) => c.joined || c.mine);
    if (!club) { el.replaceChildren(h("p.mx-note", { text: "Join a club below and its monthly standings show here." })); return; }
    hero.querySelector(".mx-club-title").textContent = club.name;
    const { standings = [] } = await ask("board", { id: club.id });
    const me = S.me?.handle;
    el.replaceChildren(h("table.mx-gc", {},
      h("thead", {}, h("tr", {}, h("th", { text: "" }), h("th", { text: "Rider" }), h("th", { text: "Distance" }), h("th", { text: "Gap" }))),
      h("tbody", {}, standings.slice(0, 10).map((r, i) => h("tr" + (r.handle === me ? ".mx-you" : ""), {},
        h("td", { text: String(i + 1) }),
        h("td", {}, i === 0 ? h("span.mx-jersey", { title: "Leader" }) : null, r.name || r.handle),
        h("td", { text: `${num((r.metres || 0) / 1000)} km` }),
        h("td", { text: i ? `−${num(((standings[0].metres || 0) - (r.metres || 0)) / 1000)} km` : "" }))))));
  } catch (_) {
    el.replaceChildren(h("p.mx-note", { text: "Standings couldn’t load. The feed below may still have them." }));
  }
}
