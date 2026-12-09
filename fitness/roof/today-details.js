import { TODAY, addDays, closeSheet, dayLong, openSheet, rhDay, rhythmOn, toast, C, S, Sheet, card, h, icon, keep, nightsFrom, nightsSeries, plural, redraw, section, sheetW } from "./x.js";

// Your nights, in full: the last two months, what Rhythm does with them (today's in colour), and where they come from
export function nightsView(lastNight, sourceLabels) {
  const src = nightsFrom(), ser = nightsSeries(60), n = lastNight()?.n, had = ser.filter((x) => x.hrv != null || x.rhr != null || x.sleep != null).length;
  const both = (S.health?.well?.length || 0) > 0 && (S.garmin?.well?.length || 0) > 0;
  const rule = (on, tint, ic, t, sub) => h("div.row.plain.n-rule" + (on ? ".on" : ""), {}, h("span.ic." + (on ? tint : "grey"), {}, icon(ic, 16, 2.2)), h("span.tx", {}, h("b", { text: t }), h("small", { text: sub })), on && h("span.val.n-today", { text: "Today" }));
  const opts = [["auto", "Automatic"], ["apple", "Apple Watch"], ["garmin", "Garmin"]], cur = S.nightsFrom || "auto", at = opts.findIndex(([k]) => k === cur);
  return { title: "Your nights", body: [
    h("div.sheet-top", {}, h("h1", { text: "Your nights" }), h("div.sub", { text: src ? `${sourceLabels[src]} · ${plural(had, "night")} in the last two months` : "None yet" })),
    had > 1 ? card("nights-big", null, C.nightsChart(ser, { W: sheetW() }), h("div.n-key", {}, h("span", {}, h("i.k-band"), "Your usual range"), h("span", {}, h("i.k-trend"), "The week’s average"), h("span", {}, h("i.k-short"), "Under six hours")))
      : card(null, null, h("p.line-said", { text: "Your nights draw here as they come in." })),
    section("What Rhythm does with them", h("div.group", {},
      rule(n?.hrvLow, "amber", "pulse", "HRV under its usual range", "Eases the day: the ride stays, the intensity goes."),
      rule(n?.trendLow, "amber", "trend", "HRV under its usual most of the week", "No hard days till it’s back; with a low night too, a rest day."),
      rule(n?.rhrUp, "amber", "heart", "Resting heart rate up 5 or more", "Eases the day, as heavy legs do."),
      rule(n?.short || n?.debt, "amber", "moon", "Under six hours, or three short nights", "Eases the day, unless your check-in says you slept well."),
      rule(n?.green, "green", "check", "A good night", "Usual HRV and resting heart rate, with seven hours’ sleep: hard training may continue further into fatigue."))),
    both && section("Nights from", h("div.seg.wide", { vars: { "--n": 3, "--at": at }, role: "group", "aria-label": "Nights from" }, opts.map(([k, l]) =>
      h("button", { type: "button", "aria-pressed": String(cur === k), onclick: () => { S.nightsFrom = k; keep("prefs"); Sheet.redraw(); redraw(); } }, l))),
      h("p.foot", { text: "Watch and Garmin HRV stay separate. Automatic uses the source with more nights this month." })),
    section(null, h("p.foot", { text: "Your baseline uses the past month, or Garmin’s HRV range when provided. Nights are read the next morning." })),
  ] };
}

// The day's check-in: sleep, legs and motivation, a tap each; with Rhythm, today and the days after follow it
export function openCheckIn(ws) {
  const f = { ...(ws && !S.feel[TODAY] ? { sleep: ws.v } : {}), ...(S.feel[TODAY] || {}) };
  try { localStorage.setItem("fitness:asked", String(TODAY)); } catch (_) {}
  const before = rhythmOn() ? JSON.stringify([rhDay(TODAY)?.id, rhDay(addDays(TODAY, 1))?.id]) : null;
  const view = () => {
    const seg = (k, opts) => { const at = opts.findIndex(([v]) => v === f[k]);
      return h("div.seg" + (at < 0 ? ".none" : ""), { vars: { "--n": opts.length, "--at": Math.max(0, at) }, role: "group", "aria-label": k },
        opts.map(([v, label]) => h("button", { type: "button", "aria-pressed": String(f[k] === v), onclick: () => { f[k] = v; Sheet.redraw(); } }, label))); };
    const all = ["sleep", "legs", "mood"].every((k) => f[k] != null);
    const save = () => {
      S.feel[TODAY] = { ...f }; keep("feel"); closeSheet(); redraw();
      const after = rhythmOn() ? JSON.stringify([rhDay(TODAY)?.id, rhDay(addDays(TODAY, 1))?.id]) : null;
      toast(before && after !== before ? "Rhythm has changed your plan to suit" : "Thanks: today stands");
    };
    return { title: dayLong(TODAY), right: h("button.link.r", { type: "button", onclick: closeSheet }, "Not now"), body: [
      h("div.sheet-top", {}, h("h1", { text: "How are you today?" }), h("div.sub", { text: rhythmOn() ? "Today’s session, and the next days, follow what you say." : "So today’s riding suits how you are." })),
      h("div.checkin-q", {}, h("b", {}, "How did you sleep?", ws && h("span.from-watch", { text: ws.said })), seg("sleep", [[0, "Poorly"], [1, "OK"], [2, "Well"]])),
      h("div.checkin-q", {}, h("b", { text: "How are your legs?" }), seg("legs", [[0, "Heavy"], [1, "Normal"], [2, "Fresh"]])),
      h("div.checkin-q", {}, h("b", { text: "How motivated are you?" }), seg("mood", [[0, "Low"], [1, "OK"], [2, "High"]])),
      h("button.btn", { type: "button", disabled: !all, onclick: save }, "Done")] };
  };
  openSheet(view, { sheet: "checkin" });
}
