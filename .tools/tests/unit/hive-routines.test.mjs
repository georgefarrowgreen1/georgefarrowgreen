import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrateAround } from './fixtures/migrations.mjs';
import {routines,routineTick} from '../../../functions/_hive-routines.js';
async function setup(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE pg_users(id TEXT PRIMARY KEY,delete_at INTEGER); INSERT INTO pg_users VALUES ('rider',NULL),('other',NULL)");
  migrateAround(sql);   // (the rest of the schema, around that smaller pg_users)
  const statement = (query,args=[])=>({
    query,bind:(...next)=>statement(query,next),
    first:async()=>sql.prepare(query).get(...args) ?? null, all:async()=>({results:sql.prepare(query).all(...args)}),
    execute:()=>({meta:{changes:sql.prepare(query).run(...args).changes}}),run:async()=>statement(query,args).execute()
  });
  const DB={prepare:statement,batch:async statements=>{
    sql.exec('BEGIN IMMEDIATE');
    try { const result=statements.map(item=>item.execute());sql.exec('COMMIT');return result; }
    catch(error){sql.exec('ROLLBACK');throw error;}
  }};
  return {DB};
}
const input={op:'save',kind:'training',weekday:0,minute:18*60,zone:'Europe/London',version:''};
const now=Date.parse('2026-06-07T17:00:00Z');
test('Hive routines are limited, versioned, expiring and account scoped',async t=>{
  const env=await setup(t);
  for(const patch of [{weekday:9},{kind:'constructor'},{zone:'none'},{minute:1440},{prompt:'text'}]) await assert.rejects(routines(env,'rider',{...input,...patch},now));
  const {items:[item]}=await routines(env,'rider',input,now);
  assert.deepEqual((await routines(env,'other',{op:'list'})).items,[]);
  await assert.rejects(routines(env,'rider',input,now));
  await routines(env,'rider',{...input,version:item.version},now);
  await assert.rejects(routines(env,'rider',{op:'remove',kind:input.kind,version:item.version}));
  await routineTick(env,now+91*86400000);
  assert.deepEqual((await routines(env,'rider',{op:'list'})).items,[]);
});
test('Hive schedules use local time, respect quiet hours and hide details, one delivery per day',async t=>{
  const env=await setup(t), sent=[];
  await routines(env,'rider',input,now);
  const deps={allowed:async()=>({id:'rider'}),recipients:async()=>({devices:[{}],details:false}),brief:async()=>assert.fail(),push:async(e,d,n)=>{sent.push(n);return 'sent';}};
  await routineTick(env,now-60000,deps);
  await routineTick(env,now,{...deps,recipients:async()=>({devices:[]})});
  assert.equal(sent.length,0);
  await Promise.all([routineTick(env,now,deps),routineTick(env,now,deps)]);
  assert.equal(sent.length,1);
  assert.equal(sent[0].title,'Hive');
  assert.equal(sent[0].url,'/hive/#routine-training');
});
