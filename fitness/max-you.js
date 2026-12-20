// Fitness Max: You. One job: your record. What you've ridden this week, month and year and your streak, every activity
// by month, and the numbers everything is worked out from. What those rides say about you is the Lab's. And a ride's
// deep dive: its verdict, its W′ story (the matches burned), what was left late on, how heart rate held to power, and
// its traces. Drawn by app.js render; the dive is a sheet over any screen.

import { analysis, top, panel, panelWith, fig, figs, btn, num, signedNum, hm, X, seg } from "./max-shell.js";
import { lines, trace, bars } from "./max-charts.js";
import { S, P, TODAY, h, icon, go, sumOf, load, perSecond, openSheet, dist, dayShort, sportIcon, youMenu, numbers, store, redraw, wide, face, sheetW, openAct, upload } from "./max-host.js";

export function maxYou() {
  const A = analysis(), p = P(), acts = A.acts, now = new Date(TODAY);
  const since = acts.length ? new Date(Math.min(...acts.map((a) => a.start))).getFullYear() : null;
  const out = [top("You", "Your record",
    btn("Upload", () => upload(), { kind: "quiet", ic: "upload", small: true, cls: "mx-host-has" }),
    h("button.mx-btn.mx-quiet.mx-small.mx-host-has", { type: "button", onclick: (e) => youMenu(e.currentTarget), "aria-label": "Settings and your account" }, icon("sliders", 16, 2.2), "Settings"))];
  // (your riding, three spans and a streak: rides only, as the Lab analyses them)
  const rides = acts.filter((a) => a.sport === "ride");
  const span = (from) => X.totals(rides, from, Infinity);
  const week = span(TODAY - ((now.getDay() + 6) % 7) * 864e5), month = span(new Date(now.getFullYear(), now.getMonth(), 1).getTime()), year = span(new Date(now.getFullYear(), 0, 1).getTime());
  const streak = X.streak(acts, TODAY);
  // (one span at a time, chosen above its four figures: the week, the month or the year)
  const spans = [["week", "This week", week], ["month", now.toLocaleDateString("en-GB", { month: "long" }), month], ["year", String(now.getFullYear()), year]];
  let cur = spans.some(([k]) => k === store.get("mx-you-span")) ? store.get("mx-you-span") : "month";
  const figsBox = h("div.mx-tally-figs", { "aria-live": "polite" });
  const paint = () => { const t = spans.find(([k]) => k === cur)[2]; figsBox.replaceChildren(h("dl.mx-figs.mx-figs-4", {}, fig("Distance", num(t.km), "km"), fig("Climbing", num(t.climb), "m"), fig("Time", hm(t.hours * 3600)), fig("Rides", num(t.rides)))); };
  const pick = seg("Totals for", spans.map(([k, l]) => [k, l]), cur, (v) => {
    cur = v; store.set("mx-you-span", v); paint();
    pick.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(spans[i][0] === v)));
  });
  paint();
  out.push(h("section.mx-hero.mx-you-hero", { "aria-label": "Your riding" },
    h("div.mx-id", {}, h("span.mx-avatar", {}, face()),
      h("div", {}, h("p.mx-kicker", { text: since ? `Riding with Fitness since ${since}` : "Welcome" }), h("h2", { text: S.me?.name || "You" }),
        S.me?.handle && h("p.mx-handle", { text: `@${S.me.handle}` }))),
    h("div.mx-tally", {}, pick, figsBox),
    h("div.mx-you-foot", {},
      h("span", {}, icon("calendar", 18, 2), h("b", { text: num(streak) }), streak === 1 ? " day in a row" : " days in a row"),
      h("span", {}, icon("pulse", 18, 2), h("b", { text: num(acts.length) }), acts.length === 1 ? " activity" : " activities"))));
  out.push(h("div.mx-grid", {}, log(acts),
    h("section.mx-panel.mx-s4", {},
      h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "Your numbers" }), h("p", { text: "What every zone, target and stress score is worked out from" })),
        btn("Change", () => numbers(), { kind: "quiet", small: true })),
      h("dl.mx-figs", {}, fig("FTP", num(p.ftp), "W"), fig("Weight", num(p.weight, 1), "kg"), fig("Threshold HR", num(p.lthr), "bpm"), fig("Max HR", num(p.maxHr), "bpm")),
      zoneTable(p.ftp))));
  return out;
}

function zoneTable(ftp) {
  const tops = [0.55, 0.75, 0.9, 1.05, 1.2, 1.5];
  return h("div.mx-split", { vars: { "margin-top": "18px", height: "30px" }, role: "img", "aria-label": "Your seven power zones" },
    [0.55, 0.2, 0.15, 0.15, 0.15, 0.3, 0.3].map((share, i) => h("i.mx-z" + (i + 1), { vars: { "--v": share }, title: `Zone ${i + 1}: ${i ? Math.round(tops[i - 1] * ftp) : 0}–${i < 6 ? Math.round(tops[i] * ftp) + " W" : "up"}` })));
}

// Everything you've done, by month, each with its zone split; filtered by sport
function log(acts) {
  const sport = store.get("mx-log-sport", "all"), shown = acts.filter((a) => sport === "all" || a.sport === sport);
  const months = new Map();
  for (const a of shown.slice(0, Math.max(40, S.actShow || 40))) {
    const k = new Date(a.start).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    if (!months.has(k)) months.set(k, []);
    months.get(k).push(a);
  }
  return h("section.mx-panel.mx-acts.mx-s8", {},
    h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "Activities" }), h("p", { text: `${shown.length} in all` })),
      seg("Sport", [["all", "All"], ["ride", "Rides"], ["run", "Runs"], ["swim", "Swims"]], sport, (v) => { store.set("mx-log-sport", v); redraw(); })),
    [...months].map(([m, xs]) => h("div", {}, h("h3.mx-note", { text: m, vars: { margin: "18px 0 4px", "font-weight": "600" } }),
      h("div.mx-list", {}, xs.map(actRow)))),
    shown.length > (S.actShow || 40) && btn("Show more", () => { S.actShow = (S.actShow || 40) + 60; redraw(); }, { kind: "quiet" }));
}
function actRow(a) {
  const s = sumOf(a) || a.sum || {}, z = s.zones, tot = z ? z.reduce((x, y) => x + y, 0) : 0;
  return h("button.mx-row", { type: "button", onclick: () => openDive(a) },
    h("span.mx-ico", {}, sportIcon(a.sport, 20)),
    h("span.mx-row-t", {}, h("b", { text: a.name || "Activity" }), h("small", { text: `${dayShort(a.start)}, ${hm(s.moving)}${s.dist ? ", " + dist(s.dist) : ""}` }),
      tot ? h("span.mx-zbar", {}, z.map((v, i) => v > 0 && h("i.mx-z" + (i + 1), { vars: { "--v": v / tot } }))) : null),
    h("span.mx-row-v", {}, s.tss ? `${Math.round(s.tss)}` : "—", h("small", { text: s.np ? `${Math.round(s.np)} W NP` : "TSS" })));
}

// ---- a ride's deep dive ----
const DW = () => Math.max(260, (sheetW() || 500) - 44);
export function openDive(a) {
  const body = h("div.mx-dive", {}, h("p.mx-note", { role: "status", text: "Reading the ride…" }));
  openSheet(() => ({ title: a.name || "Activity", body: [body] }), { tall: true });
  fill(a, body).catch((e) => body.replaceChildren(h("p.mx-note", { text: e?.message || "That ride couldn’t be read." }),
    btn("The classic view", () => openAct(a), { kind: "quiet" })));
}
async function fill(a, body) {
  const s = sumOf(a) || a.sum || {}, A = analysis(), ftp = P().ftp;
  const cp = A.model?.cp || Math.round(ftp * 1.04), wPrime = A.model?.wPrime || 20000;
  let x = null;
  try { x = await load(a); } catch (_) { x = null; }
  const ps = x ? perSecond(x) : null, pwr = ps?.pwr ? Array.from(ps.pwr, (v) => (Number.isFinite(v) ? v : 0)) : null, hr = ps?.hr ? Array.from(ps.hr) : null;
  const wb = pwr ? X.wPrimeBalance(pwr, cp, wPrime) : null, fr = pwr ? X.fatigueResistance(pwr) : null, dec = pwr && hr ? X.decoupling(pwr, hr) : null;
  const v = X.rideVerdict(s, wb, ftp);
  const kids = [
    h("div.mx-verdict", {}, h("small.mx-note", { text: `${new Date(a.start).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}` }), h("b", { text: v?.kind || a.name }), h("span", { text: v?.line || "" })),
    h("section.mx-panel", {}, figs(4, fig("Moving", hm(s.moving)), fig("Distance", s.dist ? dist(s.dist) : "—"), fig("Stress", num(s.tss), "TSS"), fig("Intensity", num(s.iF, 2), "IF"),
      fig("Normalized", num(s.np), "W"), fig("Average", num(s.avgPwr), "W"), fig("Work", num(s.kj), "kJ"), fig("Heart rate", num(s.avgHr), "bpm"))),
  ];
  if (wb && pwr) {
    const n = pwr.length, hours = n / 3600, xt = [];
    for (let t = 0; t <= n; t += hours > 3 ? 3600 : hours > 1.2 ? 1800 : 600) xt.push([t, t >= 3600 ? `${Math.floor(t / 3600)}h${t % 3600 ? String((t % 3600) / 60).padStart(2, "0") : ""}` : `${t / 60}m`]);
    kids.push(h("section.mx-panel", {},
      h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "W′ balance" }), h("p", { text: `Your ${Math.round(wPrime / 100) / 10} kJ above CP (${cp} W) spent and won back. ${wb.matches.length ? `${wb.matches.length} ${wb.matches.length === 1 ? "match" : "matches"} burned, deepest to ${Math.round(Math.min(...wb.matches.map((m) => m.low)) * 100)}%.` : "No deep efforts."}` }))),
      trace({ n, layers: [{ v: Array.from(wb.bal, (b) => (b / wPrime) * 100), cls: "mx-wbal", area: true }], spans: wb.matches.map((m) => ({ a: m.at, b: m.at + m.secs })), yMax: 100, w: DW(), h: 150, yFmt: (v) => `${v}%`, xTicks: xt, label: "W′ balance through the ride" }),
      trace({ n, layers: [{ v: pwr, cls: "mx-pwr", area: true }, ...(hr ? [{ v: hr.map((b) => (Number.isFinite(b) ? b * (Math.max(...pwr) / 200) : NaN)), cls: "mx-hr" }] : [])], w: DW(), h: 130, yFmt: (v) => `${v}`, xTicks: xt, label: "Power and heart rate through the ride" }),
      h("div.mx-legend", {}, h("span", {}, h("i", { vars: { background: "var(--mx-lead)" } }), "W′ left"), h("span", {}, h("i", { vars: { background: "var(--z5)" } }), "Power"), hr && h("span", {}, h("i", { vars: { background: "var(--mx-fat)" } }), "Heart rate"), h("span", {}, h("i", { vars: { background: "var(--mx-bad)" } }), "Matches"))));
  }
  if (fr?.length > 1) {
    const cols = [60, 300, 1200].filter((L) => fr.some((r) => r.best[L]));
    kids.push(h("section.mx-panel", {},
      h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "What was left late on" }), h("p", { text: "Your best power after each amount of work: how well you resist fatigue" }))),
      bars({ data: fr.map((r) => ({ label: r.kj ? `after ${r.kj / 1000}k kJ` : "fresh", stack: cols.map((L, i) => ({ v: r.best[L] || 0, cls: ["mx-z6", "mx-z5", "mx-z4"][i] })), title: cols.map((L) => `${X.lenSaid(L)} ${r.best[L] ?? "—"} W`).join(", ") })), w: DW(), h: 170, yFmt: (v) => `${v}` }),
      h("div.mx-legend", {}, cols.map((L, i) => h("span", {}, h("i.mx-z" + [6, 5, 4][i]), `Best ${X.lenSaid(L)}`))),
      (() => { const f = fr[0].best[300], l = fr.at(-1).best[300]; return f && l ? h("p.mx-note", { text: `Best 5 minutes ${Math.round((l / f) * 100)}% of fresh after ${fr.at(-1).kj / 1000}k kJ. Above 95% is durable; long rides with late efforts build it.` }) : null; })()));
  }
  if (dec != null) kids.push(h("section.mx-panel", {}, figs(2, fig("Decoupling", signedNum(dec, 1), "%", dec < 5 ? "Heart rate held to power: aerobically fit for this" : "Heart rate drifted: more long Zone 2 rides", dec < 5 ? "mx-up" : "mx-down"),
    fig("Efficiency", s.np && s.avgHr ? num(s.np / s.avgHr, 2) : "—", "EF", "Watts per heartbeat"))));
  if (!pwr) kids.push(h("p.mx-note", { text: "No power in this ride: its W′ and fatigue story need a power meter." }));
  kids.push(h("div.mx-hero-acts", {}, btn("Map, laps and files", () => openAct(a), { kind: "quiet", ic: "explore" })));
  body.replaceChildren(...kids);
}
