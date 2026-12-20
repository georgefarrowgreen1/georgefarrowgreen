// The same calendar and workout summary are used inside InFlite and by standalone Fitness.
import { h, icon, dur } from "./ui.js";
import { addDays, mondayOf } from "./workouts.js";

const shortDate = day => new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const dayName = day => new Date(day).toLocaleDateString("en-GB", { weekday: "long" });

export function trainingCalendar({ selected, today, compact, state, describe, select, dragProps, minutes, time }) {
  const monday = mondayOf(today), first = selected < monday ? addDays(monday, -7) : monday;
  const end = addDays(first, 13), range = shortDate(first) + " – " + shortDate(end);
  const days = Array.from({length: 14}, (_, i) => addDays(first, i));
  const open = !compact || !!state.trainingCalendarOpen;
  const choose = (day) => { state.agenda = false; select(day); };
  const infoByDay = days.map(describe);
  const cells = days.map((day,i) => {
    const info = infoByDay[i];
    const status = info.done ? "Completed" : info.missed ? "Missed" : "";
    const label = [dayName(day) + " " + shortDate(day), info.title, status, info.duration].filter(Boolean).join(", ");
    return h("button.gday.sday" + (info.done ? ".did" : "") + (day < today ? ".past" : "") + (day === selected ? ".on" : "") + (day === today ? ".today" : ""), {
      type: "button", "data-k": "day", "data-day": info.key, "aria-current": day === today ? "date" : null,
      "aria-label": label, title: label, "aria-pressed": String(day === selected), onclick: () => choose(day), ...dragProps(day, info),
    }, h("b", {text: new Date(day).getDate()}), info.done ? icon("check", 14, 2.5) : info.shape || h("small", {text: info.missed ? "×" : "–"}));
  });
  const previous = first === monday;
  const toggle = compact && h("button.training-calendar-toggle", {type:"button", "aria-expanded":String(open), "aria-controls":"fitness-training-dates", onclick: e => {
    state.trainingCalendarOpen = !state.trainingCalendarOpen;
    panel.hidden = !state.trainingCalendarOpen;
    e.currentTarget.setAttribute("aria-expanded", String(state.trainingCalendarOpen));
  }}, icon("calendar", 18), h("b", {text:"Training calendar"}), h("small", {text:range}), icon("chev", 15));
  const nav = h("div.strip-top.training-calendar-nav", {},
    h("button.strip-step", {type:"button", disabled:!previous, "aria-label":"The week before", onclick:()=>choose(addDays(monday, -7))}, icon("back", 14)),
    h("b", {text:previous ? "This week and next" : "Last week and this week"}),
    h("button.strip-step", {type:"button", disabled:previous, "aria-label":"The week after", onclick:()=>choose(today)}, icon("chev", 14)),
    h("button.strip-all", {type:"button", "aria-expanded":String(!!state.agenda), onclick:()=>{ state.agenda=!state.agenda; select(selected); }}, icon("list", 15), state.agenda ? "Hide list" : "Day list"));
  const roster = state.agenda && h("div.agenda", {}, days.map((day,i) => h("button.row.ag-row" + (day===today?".today":""), {type:"button", onclick:()=>choose(day)},
    h("span.tx", {}, h("small", {text:dayName(day) + " " + shortDate(day)}), h("b", {text:[infoByDay[i].title, infoByDay[i].duration].filter(Boolean).join(" · ")})))));
  const availability = time ? `Scheduled ${time}` : minutes == null ? null : minutes > 0 ? `${dur(minutes * 60)} available for training` : "No training time set";
  const panel = h("div.training-calendar-body", {id:"fitness-training-dates", hidden:!open},
    h("div.training-date-grid.strip-days", {}, days.slice(0,7).map(day => h("span", {text:dayName(day).slice(0,2), "aria-hidden":"true"})), cells),
    availability && h("div.training-availability", {}, icon("today", 17), h("span", {}, h("b",{text:shortDate(selected)}), availability)), nav, roster);
  return h("nav.wgrid.glass.training-calendar", {"aria-label":"Training calendar"},
    toggle || h("div.training-calendar-title", {}, h("h2", {text:"Training calendar"}), h("small", {text:range})), panel);
}

export function workoutProfile(w, measured, ftp, chart) {
  const steps = measured.steps;
  const work = steps.filter(s => s.kind === "work" || s.kind === "steady");
  const first = work[0];
  const repeated = first && work.every(s => s.name === first.name && s.secs === first.secs);
  const heading = repeated && work.length > 1 ? `${work.length} × ${dur(first.secs)} ${first.name || "effort"}` : "Workout profile";
  let target = "";
  if (w.sport === "ride" && work.length) {
    const scale = ftp || 100;
    const low = Math.round(Math.min(...work.map(s => Math.min(s.from, s.to))) * scale);
    const high = Math.round(Math.max(...work.map(s => Math.max(s.from, s.to))) * scale);
    if (Number.isFinite(low) && Number.isFinite(high)) target = `${low}${low===high?"":"–" + high}${ftp?" W":"% FTP"}`;
  }
  return h("div.profile.training-profile", {}, h("div.training-profile-head", {}, h("b",{text:heading}), target && h("small",{text:target})), chart);
}

// Reading a FIT can redraw Today before the review dialog opens. Preserve only the
// pending button for this account, recording and day. Leaving the day detaches it.
const pendingReviews = new WeakMap();
export function cancelDayReview(scope) {
  const pending = pendingReviews.get(scope);
  if (!pending) return;
  pendingReviews.delete(scope);
  if (pending.row.isConnected) pending.row.replaceWith(pending.reset());
}
export function dayAction(label, day, open, scope, key) {
  const previous = scope && pendingReviews.get(scope);
  if (previous && previous.key === key && previous.row.isConnected) return previous.row;
  const row = h("div.training-action", {}, h("button.pill.primary", {type:"button", onclick:async event => {
    const button = event.currentTarget;
    if (!scope) return open(button);
    if (button.disabled) return;
    button.disabled = true;
    pendingReviews.set(scope, {key, row, reset:() => dayAction(label, day, open, scope, key)});
    try { await open(button); }
    finally {
      button.disabled = false;
      if (pendingReviews.get(scope)?.row === row) pendingReviews.delete(scope);
    }
  }}, label, icon("chev", 15)), h("small", {text:dayName(day).slice(0,3) + " " + shortDate(day)}));
  return row;
}

// ——— Fitness+ group rides in Astra ———
// Fitness+ group rides in Astra, on Today: the next one you could ride with others (your clubs', your friends', the
// public's), joined from here, and ridden in Astra. Astra's own Clubhouse (astra-club.js eventBrowser) schedules them;
// this only shows the next one. Asked for at most every two minutes however often Today is drawn, and drawn from what
// was last heard in between, so a redraw never waits on it. Nothing shown when Astra can't be reached.

const STALE = 120e3, SOON = 7 * 864e5;
const FORMATS = { group: "Group ride", friends: "Friends", race: "Race", team: "Team time trial", relay: "Relay", tt: "Time trial", hill: "Hill climb", endurance: "Endurance", series: "Championship" };
const SCOPES = { friends: "Mutual friends", club: "Club", public: "Public" };
let heard = null, asking = null;

const ask = (owner, op, params = {}) => fetch("/api/fitness/astra", {
  method: "POST", headers: { "Content-Type": "application/json", "X-Inflite-Route-Owner": owner },
  body: JSON.stringify({ op, ...params }), signal: AbortSignal.timeout(8500),
}).then(async res => { const data = await res.json(); if (!res.ok) throw Error(data.error || "Astra is offline."); return data; });

// The next ride: one you've joined first, else the soonest; started up to half an hour ago still counts. → event | null
export function nextRide(events, now) {
  const soon = (Array.isArray(events) ? events : []).filter(e => e && Number.isFinite(e.start) && e.start > now - 30 * 60e3 && e.start < now + SOON)
    .sort((a, b) => a.start - b.start);
  return soon.find(e => e.team) || soon[0] || null;
}

function refresh(owner) {
  if (asking || (heard?.owner === owner && Date.now() - heard.at < STALE)) return asking;
  asking = ask(owner, "events", { volcano: true })
    .then(({ events, now }) => { heard = { owner, at: Date.now(), events, skew: (now || Date.now()) - Date.now() }; })
    .catch(() => { heard = { owner, at: Date.now(), events: [], skew: 0 }; })
    .finally(() => { asking = null; });
  return asking;
}

// → the card, hidden until there's a ride to show. owner: the account's id; openAstra: opens Astra's ride setup.
export function groupRideCard({ owner, openAstra, toast = () => {} }) {
  const el = h("section.card.glass.group-ride", { hidden: true, "aria-label": "Next group ride" });
  if (!owner) return el;
  const draw = () => {
    const e = heard?.owner === owner ? nextRide(heard.events, Date.now() + heard.skew) : null;
    el.hidden = !e;
    if (!e) return el.replaceChildren();
    const when = new Date(e.start).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const join = async (button) => {
      button.disabled = true;
      try { await ask(owner, "enter", { id: e.id, team: 1 }); e.team = 1; toast(`You’re in: ${e.title}`); draw(); }
      catch (err) { button.disabled = false; toast(err.message, true); }
    };
    el.replaceChildren(
      h("small.gr-kicker", {}, icon("team", 14, 2.4), `${FORMATS[e.kind] || "Group ride"} in Astra · ${when}`),
      h("b.gr-title", { text: e.title }),
      h("small.gr-sub", { text: [e.creator, SCOPES[e.scope], e.team ? "You’re going" : null].filter(Boolean).join(" · ") }),
      h("div.gr-acts", {},
        e.team ? h("button.pill.small.primary", { type: "button", onclick: () => openAstra() }, "Open Astra")
          : h("button.pill.small.primary", { type: "button", onclick: ev => join(ev.currentTarget) }, "Join"),
        e.team ? h("small", { text: "Choose it in Astra’s Clubhouse at the start." }) : null));
  };
  draw();
  refresh(owner)?.then(draw);
  return el;
}
