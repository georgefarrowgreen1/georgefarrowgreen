// Fitness Max: Ride. One job: getting out to ride. Three ways out of the door (record outside or on the trainer, Astra's
// world, a route to plan) and the route planner under them. The rides you've done are You's; today's session is
// Today's. Built by app.js renderStandaloneRoutes (and the roof's maxview.js), which mount the planner into `host`.

import { top } from "./max-shell.js";
import { h, icon } from "./max-host.js";

export function rideScreen({ record, host }) {
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  // (compact: an icon, a name and a line; Record a ride the one in the accent, the other two side by side under it on a
  // phone, all three in a row wider)
  const pad = (cls, ic, title, said, onclick) => h("button.mx-pad.mx-go" + cls, { type: "button", onclick },
    h("span.mx-pad-ico", {}, icon(ic, 20, 2.2)), h("span.mx-go-t", {}, h("b", { text: title }), h("small", { text: said })),
    cls && h("span.mx-go-chev", {}, icon("chev", 16, 2.4)));
  const launch = h("section.mx-launch.mx-launch-hero", { "aria-label": "Ways to ride" },
    pad(".mx-primary", "record", "Record a ride", "Outdoors or on a smart trainer", () => record()),
    pad("", "mountain", "Astra", "A virtual world", () => record("astra")),
    pad("", "pin", "Plan a route", "Pins or a loop", () => host.scrollIntoView({ behavior: smooth() })));
  const planner = h("section.mx-section", { id: "ride-routes" }, h("div.mx-section-h", {}, h("div", {}, h("h2", { text: "Routes" }), h("p", { text: "Plan one to ride, send to your device, or take into Astra" }))), host);
  return [top("Ride", "Out of the door, on the trainer, or somewhere new"), launch, planner];
}
