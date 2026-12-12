// Weather's connector (One roof, §6.1, D5): what Weather shares with InFlite, read by the framework without loading
// the module. ≤ 4096 bytes raw, comments included (roofcontract.test); no imports. Shape and `shares` frozen by B0.
export const CONNECTOR = 1;

const SECTIONS = [["now", "Now"], ["days", "16 Days"], ["radar", "Radar"], ["warnings", "Warnings"]];
const near = (s) => String(s ?? "").toLowerCase();

export const connector = {
  app: "weather",
  name: "Weather",
  shares: {
    cards: "Today’s weather card, rain on your ride, warnings",
    search: "Your saved places, on this phone",
    notifications: "Rain alerts, warnings, the morning briefing and sunshine for your panels, through InFlite",
    actions: "Open Now, 16 Days, Radar or Warnings; send the forecast",
    screens: "Now · 16 Days · Radar · Warnings",
  },
  sections: SECTIONS,
  aliases: { day: "days", settings: "now" },
  // files: weather.js's static import graph and its stylesheets; never vendor/, the radar stack or the
  // rain files. lazy (C4): the fw.lazy(() => import()) closure less files and NET, kept only on the Home Screen.
  files: [
    "/weather/roof/weather.js", "/weather/roof/connector.js", "/weather/roof/core.js", "/weather/roof/sync.js",
    "/weather/roof/now.js", "/weather/roof/wxui.js", "/weather/roof/wxwarn.js",
    "/weather/outlook.js", "/weather/outlook.css", "/weather/location.js", "/weather/data.js", "/weather/insights.js", "/weather/format.js", "/weather/codes.js", "/weather/climate.js",
    "/weather/sky.js", "/weather/skill.js", "/weather/solar.js", "/weather/official.js", "/weather/agree.js",
    "/weather/account.js", "/weather/send.js", "/weather/charts.js", "/weather/icons.js",
    "/weather/roof/weather.css", "/weather/roof/wxcore.css", "/weather/roof/wxsettings.css", "/weather/roof/radar.css",
  ],
  lazy: ["/weather/roof/radarview.js", "/weather/roof/days.js", "/weather/roof/warnings.js", "/weather/roof/places.js", "/weather/roof/wxsettings.js", "/weather/roof/wxdetail.js", "/weather/roof/workspace.js", "/weather/roof/workspace.css", "/weather/roof/forecast-detail.css"],
  // Five hourly rain probabilities and the time of the next rain.
  mini(answer) {
    const c = answer?.cards?.weather;
    if (!c || c.state !== "ok" || typeof c.now?.temp !== "string") return null;
    const bars = (Array.isArray(c.hours?.list) ? c.hours.list : []).slice(0, 5).map((h) => Math.max(0, Math.min(100, Math.round(Number(h?.pop) || 0))));
    while (bars.length < 5) bars.push(0);
    const r = c.rain, d = Number.isFinite(r?.at) && new Date(r.at + (Number(c.offset) || 0) * 1000);
    const hh = d && d.getUTCHours(), mm = d && String(d.getUTCMinutes()).padStart(2, "0");
    const at = d && (c.clock === "12" ? `${hh % 12 || 12}:${mm}${hh < 12 ? "am" : "pm"}` : `${String(hh).padStart(2, "0")}:${mm}`);
    return { kind: "num-bars", num: c.now.temp, bars, label: r?.now ? "Raining now" : at ? `Rain from ${at}` : "" };
  },
  // search(q) → [{ title, sub, icon: "weather", href }]: wx:places whose name has q (any case), ≤ 8, then "Weather
  // Settings". On this device only: q never leaves the page (D16).
  search(q, { userId } = {}) {
    const s = near(q).trim();
    if (!s) return [];
    let places = [];
    try {
      const storage = globalThis.localStorage;
      const owner = JSON.parse(storage?.getItem("wx:acct") || "null")?.id;
      if (owner == null || owner === userId) places = JSON.parse(storage?.getItem("wx:places") || "[]");
    } catch (_) {}
    const out = (Array.isArray(places) ? places : []).filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && near(p.name).includes(s)).slice(0, 8)
      .map((p) => ({ title: String(p.name), sub: String(p.region || ""), icon: "weather", href: `/weather/?${new URLSearchParams({ lat: p.lat, lon: p.lon, name: p.name })}` }));
    if ("weather settings".includes(s)) out.push({ title: "Weather Settings", sub: "Weather", icon: "weather", href: "/weather/#settings" });
    return out;
  },
};
