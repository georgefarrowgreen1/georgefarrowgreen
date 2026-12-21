// Fitness Max: Club. One job: other people. The feed, clubs and events (social.js, in its own shadow root, mounted into
// `host` by app.js renderSocial). Your own totals are You's.

import { top } from "./max-shell.js";
import { h } from "./max-host.js";

export function clubScreen({ host }) {
  const feed = h("section.mx-section.mx-club-feed", {}, h("div.mx-section-h", {}, h("div", {}, h("h2", { text: "Feed" }), h("p", { text: "Rides from people you follow, your clubs and events" }))), host);
  return [top("Club", "Riding with other people"), feed];
}
