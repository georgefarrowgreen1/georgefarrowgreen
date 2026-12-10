// A single 28-day summary for the journal on phones, desktops and workspace panes.
import { distNum, dur, h, height, hm } from "./ui.js";
import { addDays } from "./workouts.js";

const dateLabel = day => new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function activityOverview(activities, today, ready, summaryOf, extended = false) {
  const boundaries = Array.from({ length: 9 }, (_, i) => addDays(today, -55 + 7 * i));
  const current = { time: 0, distance: 0, ascent: 0, stress: 0 };
  const previous = { ...current }, weeks = [0, 0, 0, 0];
  const weekEnds = boundaries.slice(5);
  for (const activity of activities) {
    if (activity.start < boundaries[0] || activity.start >= boundaries[8]) continue;
    const s = summaryOf(activity);
    if (!s) continue;
    const period = activity.start < boundaries[4] ? previous : current;
    period.time += s.moving || 0;
    period.distance += s.dist || 0;
    period.ascent += s.ascent || 0;
    period.stress += s.tss || 0;
    if (period === current) {
      const index = weekEnds.findIndex(end => activity.start < end);
      weeks[index] += s.moving || 0;
    }
  }
  const value = (key, label, [number, unit]) => {
    const change = extended && previous[key] > 0 && ready
      ? Math.round((current[key] / previous[key] - 1) * 100) : null;
    return h("div", {}, h("dt", { text: label }), h("dd", {}, ready ? number : "–", ready && unit && h("small", { text: " " + unit })),
      change != null && h("small.journal-change", { text: (change > 0 ? "+" : "") + change + "% vs prior 4 weeks" }));
  };
  const max = Math.max(1, ...weeks);
  return h("section.card.glass.journal-overview", {},
    h("header.journal-heading", {}, h("h2", { text: "The last four weeks" }),
      h("span", { text: dateLabel(boundaries[4]) + " – " + dateLabel(today) })),
    h("dl.journal-metrics", {}, value("time", "Time", [hm(current.time), current.time >= 3600 && "h"]),
      value("distance", "Distance", distNum(current.distance)), value("ascent", "Climbing", height(current.ascent)),
      extended && value("stress", "Training stress", [Math.round(current.stress), "TSS"])),
    ready ? h("figure.journal-trend", {}, h("figcaption", { text: "Moving time by week" }),
      h("ol", {}, weeks.map((seconds, i) => h("li", {},
        h("span", { text: dateLabel(boundaries[4 + i]) }), h("span.journal-track", { "aria-hidden": "true" },
          h("i", { vars: { width: (seconds / max * 100) + "%" } })), h("b", { text: dur(seconds) })))))
      : h("p.journal-loading", { role: "status", text: "Calculating activity totals…" }));
}

export function emptyActivityResults(message, action, reset) {
  return h("div.card.glass.journal-empty", {}, h("p", { text: message, role: "status" }),
    h("button.pill", { type: "button", onclick: reset }, action));
}
