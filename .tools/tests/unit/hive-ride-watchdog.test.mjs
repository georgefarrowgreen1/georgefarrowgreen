import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrateAround } from "./fixtures/migrations.mjs";
import { rideWatchTick } from "../../../functions/_hive-ride-watchdog.js";
import { tddb } from "../../../functions/_today.js";

const minute = 60000;
const start = Date.parse("2026-12-05T09:30Z"), initial = start - 95 * minute;

function fixture(changes = {}) {
  let watch = { id: "watch-1", status: "watching", revision: 1, nextCheck: initial, day: "2026-12-05",
    routeId: "route", routeVersion: "a", calendarVersion: 2, timezone: "Europe/London", start,
    end: start + 2 * 60 * minute, originalStart: start, expiresAt: start, minutes: 120, returnBy: "12:00",
    mode: "suggest", maxEarlier: 0, forecastBaseline:{rainChance:30,gust:20,daylight:true,warnings:0}, ...changes };
  const f = { now: initial, sent: [], commits: [], previews: 0, get watch() {return watch;} };
  const slot = (s, chance) => ({start: s, end:s + 120 * minute, rainChance:chance, gust:20, warnings:[],
    forecastPartial:false, daylight:true, calendarConflict:false, afterReturnBy:false});
  f.preview = {state:"ready",route:{id:"route", version:"a"}, currentChoice: slot(start,70), choices:[slot(start - 30 * minute,20)],
    calendarFingerprint:"", calendarVersion:2, warningCoverage:"complete"};
  f.io = {
    due: async () => ["owner"], read: async () => ({...watch}), allowed: async () => true,
    overview: async () => {f.previews++;return f.preview;},
    recipients: async () => ({devices:[{}], details:true}), clock: () => f.now,
    push: async (_env,_device,note) => {f.sent.push(note);return "sent";},
    update: async (_env,_owner,rev,patch) => {
      if (rev!==watch.revision) return null;
      watch={...watch,...patch,revision:rev+1};
      return {...watch};
    },
    commit: async (_env,_owner,input,options) => {
      if (input.expectedRevision!==watch.revision) throw Object.assign(Error(),{status:409});
      f.commits.push({input,options});
      watch={...watch,...input,nextCheck:f.now+15*minute,pendingAlert:"moved-"+input.start,revision:watch.revision+1};
      return {...watch};
    },
  };
  f.tick = () => rideWatchTick({},f.now,f.io);
  return f;
}

test("one contextual Today notification, persistent suggestion and Keep across repeated/concurrent ticks", async () => {
  const f = fixture();
  await Promise.all([f.tick(),f.tick()]);
  assert.equal(f.watch.status,"suggestion");
  assert.equal(f.watch.suggestion.start,start-30*minute);
  assert.match(f.watch.suggestion.reason,/70% to 20%/);
  assert.equal(f.sent.length,1);
  assert.equal(f.sent[0].url,"/hive/#ride-watch");
  assert.equal(f.commits.length,0);
  f.now=f.watch.nextCheck;
  await f.tick();
  assert.equal(f.watch.status,"suggestion");
  assert.equal(f.sent.length,1);
  await f.io.update({}, "owner",f.watch.revision,{status:"watching",suggestion:null});
  f.now=f.watch.nextCheck;
  await f.tick();
  assert.equal(f.watch.status,"watching");
  assert.equal(f.sent.length,1);
});

test("closed app auto rule moves both only within the original allowance and works for native-only Calendar", async () => {
  const f=fixture({mode:"auto",maxEarlier:30});
  await f.tick();
  assert.equal(f.commits.length,1);
  const {input, options}=f.commits[0];
  assert.equal(options.automatic,true);
  assert.equal(input.calendarFingerprint,"");
  assert.equal(input.calendarVersion,2);
  assert.equal(input.routeVersion,"a");
  assert.equal(input.start,start-30*minute);
  assert.equal(input.expiresAt,input.start);
  assert.match(f.sent[0].body,/09:00/);
  f.preview.currentChoice={...f.preview.currentChoice,start:input.start,end:input.end};
  f.preview.choices=[{...f.preview.choices[0],start:input.start-15*minute,end:input.end-15*minute}];
  f.now=f.watch.nextCheck;
  await f.tick();
  assert.equal(f.commits.length,1);
  assert.equal(f.watch.status,"suggestion");
});

test("changed routes and events pause the watch without writing, and notify only once", async () => {
  for (const change of [{route:{id:"other",version:"b"}}, {calendarVersion:3}, {calendarVersion:null}]) {
    const f=fixture({mode:"auto",maxEarlier:30});
    Object.assign(f.preview,change);
    await f.tick();
    assert.equal(f.watch.status,"changed");
    assert.equal(f.commits.length,0);
    assert.equal(f.sent.length,1);
    f.now=f.watch.nextCheck;
    await f.tick();
    assert.equal(f.previews,1);
    assert.equal(f.sent.length,1);
  }
});

test("incomplete forecasts and Calendar conflicts cannot trigger automatic changes", async () => {
  for (const change of [
    f=>{f.preview.warningCoverage="partial";}, f=>{f.preview.choices[0].forecastPartial=true;},
    f=>{f.preview.currentChoice.calendarConflict=true;}, f=>{f.preview.choices[0].calendarConflict=true;},
    f=>{f.preview.state="calendar-unavailable"; f.preview.calendarVersion=null;},
    f=>{f.preview.choices[0].warnings=[{event:"Warning"}];}, f=>{f.preview.choices[0].daylight=false;},
    f=>{delete f.preview.calendarFingerprint;},
  ]) {
    const f=fixture({mode:"auto",maxEarlier:30});
    change(f); await f.tick();
    assert.equal(f.commits.length,0);
    assert.notEqual(f.watch.status,"changed");
  }
});

test("an unchanged forecast honours the departure selected over an already drier option; legacy watches build a baseline first", async () => {
  for (const forecastBaseline of [null,{rainChance:70,gust:20,daylight:true,warnings:0}]) {
    const f=fixture({mode:"auto",maxEarlier:30,forecastBaseline});
    await f.tick();
    assert.equal(f.commits.length,0);
    assert.equal(f.sent.length,0);
    assert.deepEqual(f.watch.forecastBaseline,{rainChance:70,gust:20,daylight:true,warnings:0});
    f.preview.currentChoice.rainChance=85;
    f.now=f.watch.nextCheck;
    await f.tick();
    assert.equal(f.commits.length,1);
    assert.equal(f.commits[0].input.forecastBaseline.rainChance,20);
  }
});

test("stopped/expired/revoked watches never request a forecast; a stop during forecasting invalidates its write", async () => {
  for (const change of [{status:"stopped"}, {expiresAt:initial}, {revoked:true}]) {
    const f=fixture({mode:"auto",maxEarlier:30,...change});
    if (change.revoked) f.io.allowed=async()=>null;
    await f.tick();
    assert.equal(f.previews,0);
    assert.equal(f.commits.length,0);
    assert.equal(f.sent.length,0);
  }
  const f=fixture({mode:"auto",maxEarlier:30});
  f.io.overview=async()=>{await f.io.update({},"owner",f.watch.revision,{status:"stopped",pendingAlert:null});return f.preview;};
  assert.deepEqual(await f.tick(),{due:1,errors:0});
  assert.equal(f.watch.status,"stopped");
  assert.equal(f.sent.length,0);
  assert.equal(f.commits.length,0);
});

test("notifications held in quiet hours or by transient push failures can retry; a stop cancels pending delivery", async () => {
  const f=fixture();
  f.io.recipients=async()=>({devices:[]});
  await f.tick();
  assert.ok(f.watch.pendingAlert);
  f.now=f.watch.nextCheck;
  f.io.recipients=async()=>({devices:[{}],details:false});
  f.io.push=async()=>"error";
  await f.tick();
  assert.ok(f.watch.pendingAlert);
  f.now=f.watch.nextCheck;
  f.io.push=async(_e,_d,note)=>{f.sent.push(note);return "sent";};
  await f.tick();
  assert.equal(f.watch.pendingAlert,null);
  assert.equal(f.sent[0].body,"Open Hive to review your ride.");
  const g=fixture();
  g.io.recipients=async()=>{await g.io.update({},"owner",g.watch.revision,{status:"stopped",pendingAlert:null});return {devices:[{}],details:true};};
  await g.tick();
  assert.equal(g.sent.length,0);
});

test("production recipient lookup selects only opted-in, live owner sessions, including linked-session revocation", async t => {
  const sql = new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  const prepare = (query,args=[]) => ({
    bind:(...values)=>prepare(query,values), run:async()=>sql.prepare(query).run(...args),
    first:async()=>sql.prepare(query).get(...args), all:async()=>({results:sql.prepare(query).all(...args)}),
  });
  const env = {DB:{prepare,batch:statements=>Promise.all(statements.map(x=>x.run()))}};
  sql.exec("CREATE TABLE pg_users(id TEXT PRIMARY KEY, notify_prefs TEXT, delete_at INTEGER); CREATE TABLE pg_sessions(hash TEXT PRIMARY KEY, user_id TEXT, created_at INTEGER, seen_at INTEGER, parent TEXT);");
  migrateAround(sql);   // (the rest of the schema, around those smaller two)
  await tddb(env);
  sql.exec(`INSERT INTO pg_users VALUES('owner','{"names":true}',NULL),('other','{}',NULL);
    INSERT INTO td_prefs(user_id,updated,push_on,push_every) VALUES('owner',0,1,0),('other',0,1,1);`);
  const session = sql.prepare("INSERT INTO pg_sessions VALUES(?,?,?,?,?)"), device=sql.prepare("INSERT INTO td_push(endpoint,user_id,p256dh,auth,session,added) VALUES(?,?,'test','test',?,0)");
  for (const [id,owner,at,parent] of [["phone","owner",initial,null],["old","owner",0,null],
    ["revoked-parent","owner",initial,"missing"],["wrong","other",initial,null]]) {
    session.run(id,owner,at,at,parent); device.run("push-"+id,owner,id);
  }
  const f=fixture(), endpoints=[];
  delete f.io.recipients;
  f.io.push=async(_env,d,note)=>{endpoints.push(d.endpoint);assert.equal(note.app,"hive");return "sent";};
  await rideWatchTick(env,f.now,f.io);
  assert.deepEqual(endpoints,[]);
  sql.exec("UPDATE td_prefs SET push_every=1 WHERE user_id='owner'");
  f.now=f.watch.nextCheck;
  await rideWatchTick(env,f.now,f.io);
  assert.deepEqual(endpoints,["push-phone"]);
});
