import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from './fixtures/migrations.mjs';
import { fitdb } from '../../../functions/_fitness.js';
import { rideComparison, reviewRecordedRide } from '../../../functions/_hive-ride-review.js';

const start = Date.parse('2026-07-01T23:15:00Z');
const watch = {start, end:start + 7200000, timezone:'Europe/London'};
const now = watch.end + 6 * 3600000;
const row = {id:'outdoors',name:'Evening ride',start,sum:JSON.stringify({secs:7500,moving:6700,dist:41000,avgPwr:160})};

test('the review uses elapsed time for finish and only reports recorded measures', () => {
  const result = rideComparison(row, now);
  assert.equal(result.end, start + 7500000);
  assert.equal(result.stoppedSeconds,800);
  assert.equal(result.avgPower,160);
  assert.equal(result.avgHeartRate,null);
  assert.equal(result.avgCadence,null);
  const partial = rideComparison({...row, sum:JSON.stringify({moving:2700})}, now);
  assert.equal(partial.end,null);
  assert.equal(partial.stoppedSeconds,null);
});

test('recording selection uses the route time zone, signed-in owner and outdoor cycling sport', async () => {
  const sqlite = migrate(new DatabaseSync(':memory:'));
  const statement = (sql, values = []) => ({sql,bind:(...args)=>statement(sql,args),
    first:async()=>sqlite.prepare(sql).get(...values)??null,all:async()=>({results:sqlite.prepare(sql).all(...values)}),
    run:async()=>({meta:{changes:sqlite.prepare(sql).run(...values).changes}})});
  const env = {DB:{prepare:sql=>statement(sql),batch:async batch=>Promise.all(batch.map(query=>query.all()))}};
  await fitdb(env);
  const put = sqlite.prepare('INSERT INTO fx_acts(user_id,id,start,sport,indoor,name,type,size,sum,added) VALUES(?,?,?,?,?,?,?,?,?,?)');
  const insert = (owner,id,when,sport,inside) => put.run(owner,id,when,sport,inside,row.name,'fit',5,row.sum,now);
  insert('admin','outdoors',start,'ride',0);
  insert('another','private',start,'ride',0);
  insert('admin','earlier',start - 1800000,'ride',0); // Yesterday in London, same UTC date.
  insert('admin','indoors',start,'ride',1);
  insert('admin','swim',start,'swim',0);
  const listing = await reviewRecordedRide(env,'admin',watch,undefined,now);
  assert.deepEqual(listing.activities.map(activity=>activity.id),['outdoors']);
  assert.equal(listing.comparison,null);
  assert.equal((await reviewRecordedRide(env,'admin',watch,'outdoors',now)).comparison.elapsedSeconds,7500);
  for (const id of ['private','earlier','indoors','swim'])
    await assert.rejects(reviewRecordedRide(env,'admin',watch,id,now),{status:404});
  await assert.rejects(reviewRecordedRide(env,'admin',watch,undefined,start),{status:409});
  sqlite.close();
});
