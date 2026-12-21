// Fitness Max: Club. One job: other people. The feed, clubs and events, with no heading of its own over them
// (social.js, in its own shadow root, mounted into `host` by app.js renderSocial). Your own totals are You's.

import { top } from "./max-shell.js";
import { h } from "./max-host.js";

export function clubScreen({ host }) {
  const feed = h("section.mx-section.mx-club-feed", { "aria-label": "Feed" }, host);
  return [top("Club", "Riding with other people"), feed];
}
