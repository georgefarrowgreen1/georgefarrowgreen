import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrateAround } from './fixtures/migrations.mjs';
import { readFileSync } from 'node:fs';
import { saveRoutePlan, routePlan } from '../../../functions/_fitroutes.js';
import { saveRecord, getRecord, organisedb } from '../../../functions/_organise400.js';
import { readRideWatch, commitRideWatch, stopRideWatch, keepRideWatch, updateRideWatch, dueRideOwners, readRideReceipt } from '../../../functions/_hive-ride-store.js';
import { HIVE_RIDE_WATCH_TABLE, HIVE_RIDE_RECEIPTS_TABLE } from '../../../functions/_hive-compat.js';

const route = JSON.parse(readFileSync(new URL('../fixtures/cycling-loop.json', import.meta.url)));
const now = Date.UTC(2026,10,29,7), start=now+25*3600000, end=start+2*3600000;
async function setup(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE pg_users(id TEXT PRIMARY KEY,delete_at INTEGER); INSERT INTO pg_users VALUES ('rider',NULL),('other',NULL)");
  migrateAround(sql);   // (the rest of the schema, around that smaller pg_users)
  let inject;
  const statement = (query,args=[])=>({
    query,bind:(...next)=>statement(query,next),
    first:async()=>sql.prepare(query).get(...args) ?? null, all:async()=>({results:sql.prepare(query).all(...args)}),
    execute:()=>({meta:{changes:sql.prepare(query).run(...args).changes}}),run:async()=>statement(query,args).execute()
  });
  const DB={prepare:statement,batch:async statements=>{
    if(inject && statements[0].query.startsWith(`INSERT INTO ${HIVE_RIDE_WATCH_TABLE}`)) { const fn=inject;inject=null;fn(); }
    sql.exec('BEGIN IMMEDIATE');
    try { const result=statements.map(item=>item.execute());sql.exec('COMMIT');return result; }
    catch(error){sql.exec('ROLLBACK');throw error;}
  }};
  const env={DB},plan=await saveRoutePlan(env,'rider',{route,day:'2026-11-30',time:'09:00',tz:'Europe/London'},{now});
  const input={routeVersion:plan.version,start,end,timezone:plan.tz,minutes:120,mode:'auto',maxEarlier:30,returnBy:'12:00',expiresAt:start,
    expectedRevision:0,calendarVersion:0,calendarFingerprint:'',operationId:crypto.randomUUID(),
    forecastBaseline:{rainChance:10,gust:12,daylight:true,warnings:0}};
  return {env,sql,input,plan,race:fn=>{inject=fn;},commit:(values=input,options={})=>commitRideWatch(env,'rider',values,{now,...options})};
}

test('paired save and retry use one native event; even concurrent confirmations cannot duplicate it',async t=>{
  const {env,sql,input,commit}=await setup(t);
  const [a,b]=await Promise.all([commit(),commit()]);
  assert.deepEqual(a,b);
  assert.equal(a.routeId,route.id);assert.deepEqual(a.forecastBaseline,input.forecastBaseline);
  assert.equal(a.routeMetres,(await routePlan(env,'rider')).route.metres);assert.ok(a.routeMetres>0);assert.equal(a.coords,undefined);
  assert.equal((await routePlan(env,'rider')).time,'08:00');
  assert.equal((await getRecord(env,'rider',{kind:'calendar',id:a.calendarId})).record.start,start);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM ifl_records").get().n,1);
  assert.equal(await readRideWatch(env,'other'),null);
  assert.equal(await readRideReceipt(env,'other',input.operationId),null);
  await assert.rejects(commit({...input,start:start+60000,end:end+60000}),{status:409});
  assert.deepEqual(await dueRideOwners(env,now+16*60000),['rider']);
  const stopped=await stopRideWatch(env,'rider',a.revision);
  assert.equal(stopped.status,'stopped');
  assert.deepEqual(await stopRideWatch(env,'rider',a.revision),stopped);
  assert.deepEqual(await dueRideOwners(env,end+1),[]);
  assert.equal((await getRecord(env,'rider',{kind:'calendar',id:a.calendarId})).record.deleted,false);
  sql.prepare('DELETE FROM pg_users WHERE id=?').run('rider');
  assert.equal(sql.prepare(`SELECT COUNT(*) n FROM ${HIVE_RIDE_RECEIPTS_TABLE}`).get().n,0);
  assert.equal(sql.prepare(`SELECT COUNT(*) n FROM ${HIVE_RIDE_WATCH_TABLE}`).get().n,0);
});

test('an intervening busy event or changed external calendar aborts the whole paired write',async t=>{
  const {env,sql,input,plan,race,commit}=await setup(t);
  race(()=>sql.prepare('INSERT INTO ifl_records VALUES(?,?,?,?,?,1,0,0,0)').run('rider','calendar','b'.repeat(32),'Meeting',JSON.stringify({allDay:false,start:start+3600000,end:end+3600000})));
  await assert.rejects(commit(),{status:409});
  assert.equal((await routePlan(env,'rider')).version,plan.version);
  assert.equal(await readRideWatch(env,'rider'),null);
  sql.exec('DELETE FROM ifl_records');
  race(()=>sql.prepare("INSERT INTO ifl_calendars VALUES('rider',?,'Cal','','Empty',1,0,1,'UTC')").run('e'.repeat(32)));
  await assert.rejects(commit(),{status:409});
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM ifl_records').get().n,0);
  const watch=await commit({...input,calendarFingerprint:'e'.repeat(32)+':1:1'});
  assert.equal(watch.revision,1);
});

test('manual edits require a new review; event titles, links and notes survive approved moves',async t=>{
  const {env,input,commit}=await setup(t),a=await commit(),event=(await getRecord(env,'rider',{kind:'calendar',id:a.calendarId})).record;
  const saved=await saveRecord(env,'rider',{id:event.id,kind:'calendar',version:event.version,operationId:'a'.repeat(32),deleted:false,
    value:{title:'My café ride',description:'Pack a lock',start,end,timezone:event.timezone,allDay:false,links:[...event.links,{app:'weather'}]}});
  const move={...input,operationId:crypto.randomUUID(),routeVersion:a.routeVersion,start:start-15*60000,end:end-15*60000,
    expiresAt:start-15*60000,expectedRevision:a.revision,calendarVersion:a.calendarVersion};
  await assert.rejects(commit(move),{status:409});
  await assert.rejects(commit({...move,calendarVersion:saved.record.version},{automatic:true}),{status:409});
  const updated=await commit({...move,calendarVersion:saved.record.version}),r=(await getRecord(env,'rider',{kind:'calendar',id:a.calendarId})).record;
  assert.equal(a.calendarId,updated.calendarId);
  assert.equal(r.title,'My café ride');assert.equal(r.description,'Pack a lock');assert.deepEqual(r.links,saved.record.links);
  assert.equal(r.start,move.start);
});

test('bounded automatic moves share the original anchor; keep suppresses the current suggestion', async t=>{
  const {env,input,commit}=await setup(t),a=await commit();
  const move={...input,operationId:crypto.randomUUID(),routeVersion:a.routeVersion,start:start-15*60000,end:end-15*60000,
    expiresAt:start-15*60000,expectedRevision:a.revision,calendarVersion:a.calendarVersion};
  const m=await commit(move,{automatic:true});
  assert.equal(m.originalStart,start);assert.equal(m.pendingAlert,'moved-'+move.start);
  await assert.rejects(commit({...move,operationId:crypto.randomUUID(),routeVersion:m.routeVersion,start:start-40*60000,end:end-40*60000,
    expectedRevision:m.revision,calendarVersion:m.calendarVersion,expiresAt:start-40*60000},{automatic:true}),{status:409});
  const suggestion=await updateRideWatch(env,'rider',m.revision,{status:'suggestion',suggestion:{fingerprint:'rain'},pendingAlert:'rain'});
  assert.equal(await updateRideWatch(env,'rider',m.revision,{status:'stopped'}),null);
  const kept=await keepRideWatch(env,'rider',suggestion.revision);
  assert.equal(kept.status,'watching');assert.equal(kept.suggestion,null);assert.equal(kept.lastAlert,'rain');
});

test('native all-day conflicts respect the calendar time zone',async t=>{
  const {env,input,commit}=await setup(t);
  await saveRecord(env,'rider',{kind:'calendar',id:'d'.repeat(32),version:0,operationId:'c'.repeat(32),deleted:false,
    value:{title:'Busy in Auckland',allDay:true,startDate:'2026-12-01',endDate:'2026-12-02',timezone:'Pacific/Auckland'}});
  const evening=Date.UTC(2026,10,30,14);
  await assert.rejects(commit({...input,start:evening,end:evening+120*60000,returnBy:null}),{status:409});
  assert.equal(await readRideWatch(env,'rider'),null);
});

test('a failed Calendar write rolls back both the route change and the watch receipt',async t=>{
  const {env,input,plan,sql,commit}=await setup(t);
  // Set up the Calendar table before installing the simulated storage failure.
  await organisedb(env);
  sql.exec("CREATE TRIGGER simulate_full BEFORE INSERT ON ifl_records BEGIN SELECT RAISE(ABORT,'failure'); END");
  await assert.rejects(commit(),/failure/);
  assert.equal(await readRideWatch(env,'rider'),null);
  assert.equal(await readRideReceipt(env,'rider',input.operationId),null);
  assert.equal((await routePlan(env,'rider')).version,plan.version);
  sql.exec('DROP TRIGGER simulate_full');
  const repaired=await commit();
  assert.equal(repaired.calendarVersion,1);
});
