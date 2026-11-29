import { test } from "node:test";
import assert from "node:assert/strict";
import { rideOverview } from "../../../functions/_atlas-ride-planner.js";
import { rideDepartures } from "../../../functions/_ride-departures.js";
import { parseCalendar } from "../../../functions/_calendar410.js";

const hour = 3600000, minute = 60000, day = "2026-11-25", owner = "rider";
const at = clock => Date.parse(day + "T" + clock + "Z");
const route = { id: "r-example1234", name: "Coast loop", coords: [[1.2,52.9],[1.23,52.9],[1.25,52.9]],
  start: [1.2,52.9], pins: [[1.23,52.9]], pinIndices: [1], metres: 3600, surface: "road" };
const plan = { route, day, time: "10:08", tz: "Europe/London", version: "v1" };
const bound = { routeId: route.id, calendarId: "linked", start: at("10:08"), end: at("11:08"), revision: 3, minutes: 60 };
const okWarnings = async () => ({ warnings: [] });
const forecast = async () => ({hours:Array.from({ length: 11 }, (_, i) => ({
  t: at("06:00") + i * hour, day: true, pop: i < 4 ? 5 : 50, gust: 12,
}))});

function context(extra = {}) {
  return {
    routePlan: async (_, id) => { assert.equal(id, owner); return plan; },
    readRideWatch: async () => bound,
    personalEvents: async () => [],
    calendarEvents: async () => ({ events: [], warnings: [], calendars: [] }),
    linkedEvent: async () => null,
    rideDepartures: (env, saved, options) => rideDepartures(env, saved, {...options, forecast, warnings: okWarnings}),
    ...extra
  };
}
const overview = (options, overrides) => rideOverview({}, owner, { now: at("06:00"), ...options }, context(overrides));

test("forecast windows retain an off-grid start and nearby 15/30-minute shifts, with full route point coverage", async () => {
  const result = await overview({ returnBy: "11:15" });
  assert.equal(result.state,"ready");
  assert.equal(result.warningCoverage,"complete");
  assert.equal(result.expectedRevision,3);
  assert.equal(result.route.pins[0].lat,52.9);
  assert.deepEqual(result.route.line,route.coords);
  const starts = result.choices.map(a => a.start);
  assert.ok([at("09:38"),at("09:53"),at("10:08")].every(v => starts.includes(v)));
  assert.ok(result.choices.every(v => v.end <= at("11:15")));
  assert.equal(result.choices[0].rainChance,5);
  assert.equal(result.currentChoice.rainChance,50);
  assert.equal(result.currentChoice.afterReturnBy,false);
  assert.equal(result.currentChoice.calendarConflict,false);
});

test("manual and imported busy intervals are half-open and an active ride excludes only its linked personal event", async () => {
  const linked = { id:"linked", version:5, start:at("08:00"), end:at("14:00") };
  const privateEvent = { id:"other", title:"never leak this", start:at("11:08"), end:at("12:00") };
  const io = {
    linkedEvent:async () => linked,
    personalEvents:async () => [linked, privateEvent],
    calendarEvents:async () => ({events:[{id:"linked", start:at("09:00"),end:at("10:08")}],warnings:[],
      calendars:[{id:"b",version:3,syncedAt:12},{id:"a",version:1,syncedAt:9}]}),
  };
  const result = await overview({returnBy:"12:00"},io);
  assert.equal(result.calendarVersion,5);
  assert.equal(result.calendarFingerprint,"a:1:9,b:3:12");
  assert.equal(result.currentChoice.calendarConflict,false);
  assert.ok(result.choices.some(v=>v.start === at("10:08")));
  assert.ok(!result.choices.some(v=>v.start === at("10:15")));
  assert.ok(!JSON.stringify(result).includes("never leak this"));
  const blocked = await overview({returnBy:"12:00"}, {...io, linkedEvent:async () => null});
  assert.equal(blocked.calendarVersion,null);
  assert.equal(blocked.currentChoice.calendarConflict,true);
});

test("all-day conflicts use the calendar event time zone and the exclusive end date", async () => {
  const dateBlock = { allDay:true, startDate:day, endDate:"2026-11-26", timezone:"America/Los_Angeles" };
  const result = await overview({minutes:30,returnBy:"10:00"},{
    calendarEvents:async () => ({events:[dateBlock],warnings:[],calendars:[]}),
  });
  // The local all-day block starts at 08:00 UTC. A ride may get back at exactly 08:00.
  assert.ok(result.choices.some(v=>v.start === at("07:30")));
  assert.ok(result.choices.every(v=>v.end <= at("08:00")));
});

test("a past watch for the same route starts a new ride with fresh constraints", async () => {
  const result = await overview({}, {
    readRideWatch:async () => ({...bound,end:at("05:00"),minutes:180,returnBy:"06:01"}),
    linkedEvent:async (_, __, watch) => { assert.equal(watch,null); return null; }
  });
  assert.equal(result.state,"ready");
  assert.equal(result.calendarVersion,null);
  assert.equal(result.expectedRevision,3);
  assert.equal(result.returnBy,null);
  assert.notEqual(result.minutes,180);
});

test("incomplete calendars and changed linked records cannot claim availability", async () => {
  const incomplete = await overview({}, {calendarEvents:async () => ({events:[],warnings:["unexpanded rule"],calendars:[]})});
  assert.equal(incomplete.state,"calendar-unavailable");
  assert.deepEqual(incomplete.choices,[]);
  const changed = await overview({}, {personalEvents:async()=>[{id:"linked",version:2}],linkedEvent:async()=>({id:"linked",version:3})});
  assert.equal(changed.state,"calendar-unavailable");
});

test("absent routes, unknown coverage and times outside forecast remain distinguishable", async () => {
  assert.equal((await overview({}, {routePlan:async()=>null})).state,"no-route");
  assert.equal((await overview({}, {routePlan:async()=>({...plan,version:null})})).state,"route-needs-saving");
  assert.equal((await overview({day:"2026-12-01"})).state,"outside-forecast");
  const noWindow = await overview({returnBy:"06:05"});
  assert.equal(noWindow.state,"no-window");
  assert.equal(noWindow.currentChoice.afterReturnBy,true);
  const partial = await overview({}, {rideDepartures:(env, saved, options)=>rideDepartures(env,saved,
    {...options,forecast:async (_,lat,lon)=>lon>1.24?null:forecast(),warnings:async()=>({uncovered:true,warnings:[]})})});
  assert.equal(partial.warningCoverage,"partial");
  assert.ok(partial.choices.every(v=>v.forecastPartial));
});

test("an explicitly invalid day, duration or return time is not silently corrected", async () => {
  await assert.rejects(overview({day:"2026-13-01"}),{status:400});
  await assert.rejects(overview({minutes:0}),{status:400});
  await assert.rejects(overview({returnBy:"24:00"}),{status:400});
});

test("repeated DST hour keeps the saved fold while all returned slots are unique on the Fitness wall clock", async () => {
  const clock = new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const midnight = Date.parse("2026-10-25T00:00Z");
  const result = await rideDepartures({}, {...plan,day:"2026-10-25",time:"01:15"}, {fullDay:true, now:midnight, minutes:30,
    savedStart:midnight+hour+15*minute, forecast:async()=>({hours:[0,1,2,3].map(h=>({t:midnight+h*hour,day:true,pop:5,gust:3}))}),warnings:okWarnings});
  const labels = result.departures.map(v=>clock.format(v.start));
  assert.equal(new Set(labels).size,labels.length);
  assert.equal(result.departures.find(v=>v.planned).start,midnight+hour+15*minute);
});

test("transparent subscribed events remain in Calendar but do not consume ride availability", () => {
  const ics = ["BEGIN:VCALENDAR","BEGIN:VEVENT","UID:a","DTSTART:20261125T090000Z","DTEND:20261125T100000Z","SUMMARY:Work from home","TRANSP:TRANSPARENT","END:VEVENT","END:VCALENDAR"].join("\r\n");
  const range = {from:at("06:00"),to:at("12:00")};
  assert.equal(parseCalendar(ics,range).events.length,1);
  assert.equal(parseCalendar(ics,{...range,busyOnly:true}).events.length,0);
});
