// Shared presentation for the Weather site and the InFlite Weather module.
// Forecast timestamps are local wall-clock values. Only convert to UTC at a cross-app boundary.
import { compass, HOUR } from "./format.js";
import { label } from "./codes.js";
const number = Number.isFinite;
const chance = p => number(p) ? Math.round(p) + "%" : "–";

export function hourCopy(hour, current, f, metric) {
  const rain = chance(hour.pop), temp = f.temp(current?.temp ?? hour.temp);
  const wind = f.wind(hour.wind), from = number(hour.dir) ? compass(hour.dir) : "";
  const values = metric === "wind" ? [wind, from] : metric === "rain" ? [rain, temp] : [temp, rain];
  return { values, summary: [label(current?.code ?? hour.code, current?.isDay ?? hour.isDay), temp,
    number(hour.pop) ? rain + " chance of rain" : null, number(hour.wind) ? [wind,from].filter(Boolean).join(" ") : null,
    number(hour.gust) ? "gusts " + f.wind(hour.gust) : null].filter(Boolean).join(" · ") };
}

export function connectHours(strip, hours, current, f, metric) {
  if (!strip.ownerDocument?.createElement || !strip.parentElement) return;
  const panel = strip.parentElement;
  let reading = panel.querySelector(".outlook-reading");
  if (!reading) {
    reading = strip.ownerDocument.createElement("p");
    reading.className = "outlook-reading";
    reading.setAttribute("role","status");
    reading.hidden = true;
    strip.after(reading);
  }
  const items = Array.from(strip.children).filter(el => el.classList.contains("hour") && !el.classList.contains("sunev") && !el.hasAttribute("aria-hidden")).slice(0,hours.length);
  const selected = Number(reading.dataset.selected);
  let valid = false;
  strip.dataset.measure = metric;
  for (const [i, el] of items.entries()) {
    const x = hours[i], {values,summary} = hourCopy(x, i ? x : current, f, metric);
    const when = f.dayShort(x.t) + " " + f.time(x.t);
    el.querySelector(".h-temp").textContent = values[0];
    el.querySelector(".h-pop").textContent = values[1];
    el.setAttribute("role","button");
    el.setAttribute("aria-label", (i ? when : "Now") + " · " + summary);
    el.tabIndex = -1;
    const selectedHere = x.t === selected;
    el.setAttribute("aria-pressed",String(selectedHere));
    const say = () => { reading.textContent = when + " · " + summary; reading.hidden = false; };
    if (selectedHere) { valid = true; say(); }
    el.onclick = () => {
      const activate = el.getAttribute("aria-pressed") !== "true";
      for (const other of items) other.setAttribute("aria-pressed", String(other === el && activate));
      if (activate) { reading.dataset.selected = String(x.t); say(); }
      else { reading.hidden = true; delete reading.dataset.selected; }
    };
    el.onkeydown = event => {
      if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
        event.preventDefault(); event.stopPropagation(); el.click();
      }
    };
  }
  if (!valid) { reading.hidden=true; delete reading.dataset.selected; }
  // Hours become buttons. Keep sunrise and sunset as named, non-interactive
  // landmarks inside the same group, without leaving orphaned list items.
  for (const el of strip.children) if (el.classList.contains("sunev")) el.setAttribute("role","img");
  strip.setAttribute("role","group");
}

// One precise time window. Keep the original wording for complicated stop/restart events.
export function rainSummary(nc, f) {
  if (!nc || nc.now || !number(nc.startsAt) || !nc.kind) return nc?.text || "";
  const what = nc.kind[0].toUpperCase() + nc.kind.slice(1);
  return what + " around " + f.time(nc.startsAt) + (number(nc.endsAt) ? ", clearing around " + f.time(nc.endsAt) : "") + ".";
}

export function windowDetails(wx, w, f) {
  if (!number(w?.start) || !number(w?.end) || w.end <= w.start) return "";
  const hours = wx.hourly.filter(h => h.t < w.end && h.t + HOUR > w.start);
  if (!hours.length) return "";
  const peak = key => hours.every(h=>number(h[key])) ? Math.max(...hours.map(h=>h[key])) : null;
  const p = peak("pop"), wind = peak("wind"), gust = peak("gust");
  return [number(p) ? "Peak rain chance " + chance(p) : "", number(wind) ? "Wind up to " + f.wind(wind) : "",
    number(gust) ? "Gusts up to " + f.wind(gust) : ""].filter(Boolean).join(" · ");
}

// Preserve the chosen activities and their configured duration. Show one suggestion
// up front, leaving all other activities and poor windows available below.
export function focusWindows(grid, list, wx, f, options = {}) {
  if (!grid.ownerDocument?.createElement || !grid.children?.length) return;
  const usable = list.filter(w=>w.rating !== "Poor");
  const featured = usable.find(w=>w.icon==="bike") || usable[0];
  const slot = usable.indexOf(featured);
  if (slot < 0) return;
  const first = grid.children[slot];
  if (!first) return;
  const el = (tag, text, cls) => {
    const node = grid.ownerDocument.createElement(tag);
    node.textContent=text; node.className=cls; return node;
  };
  first.classList.add("outlook-best");
  const details = windowDetails(wx, featured, f);
  if (details) {
    const label = el("summary","See details","outlook-action");
    const box = el("details","","outlook-window");
    box.open=!!options.open;
    box.append(label,el("p",details,"outlook-reading"));
    first.append(box);
  }
  if (options.review) first.append(options.review);
  if (grid.children.length > 1) {
    const toggle=el("button","","outlook-toggle");
    toggle.type="button";
    const set = open => {
      grid.classList.toggle("outlook-compact", !open);
      toggle.textContent=open ? "Show fewer activities" : "All activities (" + grid.children.length + ")";
      toggle.setAttribute("aria-expanded", String(open));
    };
    toggle.onclick=()=>set(toggle.getAttribute("aria-expanded")!=="true");
    set(!!options.expanded);
    grid.after(toggle);
  }
}
