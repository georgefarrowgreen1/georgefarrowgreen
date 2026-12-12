// Shared by Markets and its InFlite window. Everything here belongs to the
// rendered view. In particular no filter text or price history is persisted.
export function portfolioAxis(h, chart) {
  const axis = h("div.paxis.num");
  let shown;
  chart.labelRange = () => {
    const raw = chart.raw;
    if (!raw) { shown = null; axis.textContent = "Waiting for intraday prices"; return; }
    const { r, s: { T } } = raw;
    const key = [r, T[0], T.at(-1)].join(":");
    if (key === shown) return;
    shown = key;
    const fmt = new Intl.DateTimeFormat("en-GB", r === "1d" ? { hour: "2-digit", minute: "2-digit" }
      : r === "5d" ? { weekday: "short", day: "numeric" } : { day: "numeric", month: "short", timeZone: "UTC" });
    const start = fmt.format(T[0] * 1000), end = fmt.format(T.at(-1) * 1000);
    const middle = fmt.format((T[0] + T.at(-1)) * 500);
    // The middle tick is halfway across elapsed time, not halfway through
    // the samples. Market closures can make those very different.
    axis.replaceChildren(h("span", { text: start }), h("span", { text: middle === start || middle === end ? "" : middle }), h("span", { text: end }));
  };
  chart.labelRange();
  return axis;
}

// One full insight per snap point. Swiping, trackpads and the two buttons
// use the same measured distance, even after resizing a workspace window.
export function insightPages(h, box, still) {
  const title = h("h3.label", {}, "Worth knowing");
  const count = box.children.length;
  if (count < 2) return [title, box];
  const number = h("span#cardn", { "aria-live": "polite", "aria-atomic": "true", text: `1 of ${count}` });
  const step = () => box.children[1].offsetLeft - box.children[0].offsetLeft || 1;
  const index = () => Math.max(0, Math.min(count - 1, Math.round(box.scrollLeft / step())));
  const move = (by) => box.scrollTo({ left: ((index() + count + by) % count) * step(), behavior: still() ? "auto" : "smooth" });
  const arrow = (by) => h("button", { type: "button", "aria-label": by < 0 ? "Previous insight" : "Next insight", onclick: () => move(by) }, h("i"));
  title.append(h("span.pager", {}, arrow(-1), number, arrow(1)));
  box.addEventListener("scroll", () => {
    const label = `${index() + 1} of ${count}`;
    if (number.textContent !== label) number.textContent = label;
  }, { passive: true });
  return [title, box];
}

// Scope the query to the current list, preserving its order and row handlers.
// Reorder mode and drag sorting must always work against the full list.
export function listFilter(h, groups, state) {
  const input = h("input", { type: "search", "data-k": "filter-list", placeholder: "Filter by name or symbol",
    "aria-label": "Filter holdings and following", autocomplete: "off", spellcheck: "false", autocapitalize: "off" });
  const note = h("span", { role: "status" });
  const field = h("div.mk-filter", {}, input, note);
  const terms = new Map(groups.flatMap(([, , items]) => items.map((x) => [x.symbol, (x.name + " " + x.symbol).toLowerCase()])));
  const apply = () => {
    const query = input.value.trim().toLowerCase();
    state.filterText = input.value;
    let total = 0;
    for (const [title, list] of groups) {
      let matches = 0;
      for (const row of list.children) {
        row.hidden = !!query && !terms.get(row.dataset.sym)?.includes(query);
        if (!row.hidden) matches++;
      }
      list.hidden = title.hidden = !matches;
      list.classList.toggle("filtering", !!query);
      total += matches;
    }
    note.textContent = query ? total ? `${total} result${total === 1 ? "" : "s"}` : "No matching investments" : "";
  };
  input.value = state.filterText || "";
  input.addEventListener("input", apply);
  if (input.value) apply();
  return field;
}

// Offer a first step for people who only want to follow a price as well as
// people with positions to enter. The two shells own their search and sheets.
export function firstSteps(h, { add, cash, stock, label }) {
  const picks = [["RR.L", "Rolls-Royce"], ["AAPL", "Apple"], ["VUSA.L", "Vanguard S&P 500"], ["SMT.L", "Scottish Mortgage"], ["NVDA", "Nvidia"], ["TSCO.L", "Tesco"], ["BTC-USD", "Bitcoin"]];
  return h("div.empty.glass", {},
    h("h2", { text: "Start with what you own" }),
    h("p", { text: "Add shares, funds or cash to see how your portfolio changes. You can also follow prices without entering a balance." }),
    h("div.start-actions", {}, h("button.btn.go.press", { type: "button", onclick: add, text: label }),
      h("button.btn.press", { type: "button", onclick: cash, text: "Add cash" })),
    h("h3.label", { text: "Explore investments" }),
    h("div.chips", {}, picks.map(([s, n]) => h("button.chip.press", { type: "button", onclick: () => stock(s, { name: n }), text: n }))));
}
