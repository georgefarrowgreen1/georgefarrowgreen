// Fitness Max: Ride. One job: getting out to ride. Three ways out of the door (record outside or on the trainer, Astra's
// world, a route to plan) and the route planner under them. The rides you've done are You's; today's session is
// Today's. Built by app.js renderStandaloneRoutes (and the roof's maxview.js), which mount the planner into `host`.

import { top } from "./max-shell.js";
import { h, icon } from "./max-host.js";

export function rideScreen({ record, host }) {
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  const pad = (cls, ic, size, title, said, onclick) => h("button.mx-pad" + cls, { type: "button", onclick },
    h("span.mx-pad-ico", {}, icon(ic, size, 2)), h("span", {}, h("b", { text: title }), h("small", { text: said })));
  const launch = h("section.mx-launch.mx-launch-hero", { "aria-label": "Ways to ride" },
    pad(".mx-primary", "record", 30, "Record a ride", "Outdoors with your phone, or indoors on a smart trainer: power, heart rate and the map as you go", () => record()),
    pad("", "mountain", 26, "Astra", "Ride a living world on your trainer, alone or with friends", () => record("astra")),
    pad("", "pin", 26, "Plan a route", "Pins on a map, or a loop found for you, to ride or send to your device", () => host.scrollIntoView({ behavior: smooth() })));
  const planner = h("section.mx-section", { id: "ride-routes" }, h("div.mx-section-h", {}, h("div", {}, h("h2", { text: "Routes" }), h("p", { text: "Plan one to ride, send to your device, or take into Astra" }))), host);
  return [top("Ride", "Out of the door, on the trainer, or somewhere new"), launch, planner];
}
