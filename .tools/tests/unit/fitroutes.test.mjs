import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import { migrate } from './fixtures/migrations.mjs';
import {cleanRoute,metresBetween,toGPX,geometry,estimate} from '../../../fitness/routes-geometry.js';
import {cleanQuery,waypoints,generateRoutes,cleanRoutePlan,saveRoutePlan,routePlan,dropRoutePlan,exportRouteData,deleteRouteData} from '../../../functions/_fitroutes.js';
import {onRequest} from '../../../functions/api/fitness/[[path]].js';
import {db,issueSession,hex,sha256} from '../../../functions/_pigeon.js';
import {fitdb} from '../../../functions/_fitness.js';
const route=JSON.parse(readFileSync(new URL('../fixtures/cycling-loop.json',import.meta.url))),query={start:route.start,metres:33000,surface:'road',seed:1};
const sql=migrate(new DatabaseSync(':memory:')),val=a=>a.map(x=>x===undefined?null:x);
const st=(q,a=[])=>({sql:q,bind:(...b)=>st(q,b),first:async()=>sql.prepare(q).get(...val(a))??null,all:async()=>({results:sql.prepare(q).all(...val(a)),meta:{}}),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...val(a)).changes)}})});
const env={DB:{prepare:q=>st(q),batch:async list=>{const out=[];for(const s of list)out.push(/^\s*(INSERT|UPDATE|DELETE)/i.test(s.sql)?await s.run():await s.all());return out;}},FITNESS_HOST:'fitness.localhost',ROUTING_APP:{fetch:request=>globalThis.fetch(request)}};
await db(env);await fitdb(env);
const FIT='http://fitness.localhost',cookies={};
for(const id of ['ann','bo']){sql.prepare('INSERT INTO pg_users (id,handle,name,email,pub,salt,proof_hash,vault,swift,swift_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id,id,id,id+'@example.com','{}','s','p','v',9,0,0);const h=hex(await sha256(await issueSession(env,id,new Request(FIT+'/api/fitness/me'))));cookies[id]=('f'+id).padEnd(43,'x');sql.prepare('UPDATE pg_sessions SET site_hash = ? WHERE hash = ?').run(hex(await sha256(cookies[id])),h);}
const api=(method,path,{who='ann',origin=FIT,data,headers={}}={})=>onRequest({env,params:{path:path.split('/')},waitUntil(){},request:new Request(FIT+'/api/fitness/'+path,{method,headers:{...(who?{Cookie:'account='+cookies[who]}:{}),...(origin?{Origin:origin}:{}),'Content-Type':'application/json',...headers},...(data?{body:JSON.stringify(data)}:{})})}).then(async r=>({status:r.status,body:await r.json()}));
const day=new Date(Date.now()+86400e3).toISOString().slice(0,10),plan={route,day,time:'09:00',tz:'UTC'};
test('time trial capability and model access follow the current administrator even with no saved course', async t => {
  const privatePath = '/private-assets/fitness/time-trial/model.js';
  const assetReads = [];
  const source = 'self.onmessage = () => {};\n';
  const assets = {fetch: async request => {
    const path = new URL(request.url ?? request).pathname;
    assetReads.push(path);
    return new Response(path === privatePath ? source : null, {
      status: path === privatePath ? 200 : 404,
      headers: {'Content-Type': 'application/javascript', 'Cache-Control': 'public, max-age=3600'}
    });
  }};
  const model = who => onRequest({
    env: {...env, ASSETS: assets}, params: {path: ['time-trial', 'model']}, waitUntil() {},
    request: new Request(FIT + '/api/fitness/time-trial/model', {headers: {
      ...(who ? {Cookie: 'account=' + cookies[who]} : {}),
      'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Dest': 'worker'
    }})
  });
  const setAdmin = sql.prepare("INSERT OR REPLACE INTO pg_meta(k,v) VALUES('admin_user',?)");
  const original = sql.prepare("SELECT v FROM pg_meta WHERE k='admin_user'").get();
  t.after(() => {
    if (original) setAdmin.run(original.v);
    else sql.prepare("DELETE FROM pg_meta WHERE k='admin_user'").run();
  });
  setAdmin.run('ann');

  assert.equal((await api('GET','routes/plan',{who:null})).status, 401);
  assert.deepEqual((await api('GET','routes/plan',{who:'bo'})).body, {plan:null});
  const available = await api('GET','routes/plan',{who:'ann'});
  assert.equal(available.status, 200);
  assert.equal(available.body.plan, null);
  assert.equal(available.body.canTimeTrial, true);

  for (const module of ['simulation.js','comparison.js']) {
    assert.equal((await api('GET','time-trial/'+module,{who:null})).status,401);
    assert.equal((await api('GET','time-trial/'+module,{who:'bo'})).status,403);
  }
  assert.equal((await model(null)).status, 401);
  assert.equal((await model('bo')).status, 403);
  assert.deepEqual(assetReads, []);
  const allowed = await model('ann');
  assert.equal(allowed.status, 200);
  assert.match(allowed.headers.get('content-type') || '', /javascript/i);
  const cache = allowed.headers.get('cache-control') || '';
  assert.match(cache, /\bprivate\b/i);
  assert.match(cache, /\bno-store\b/i);
  assert.ok((await allowed.text()).includes(source.trim()));
  assert.deepEqual(assetReads, [privatePath]);

  // The existing cookies stay signed in while the site's administrator changes.
  setAdmin.run('bo');
  assert.equal((await model('ann')).status, 403);
  assert.deepEqual(assetReads, [privatePath]);
  assert.deepEqual((await api('GET','routes/plan',{who:'ann'})).body, {plan:null});
  assert.equal((await model('bo')).status, 200);
});

test('the private time trial worker source cannot be requested from either public static host', async () => {
  const {onRequest: middleware} = await import('../../../functions/_middleware.js');
  const sourcePath = '/private-assets/fitness/time-trial/model.js';
  for (const site of [FIT, 'https://www.example.test']) {
    const response = await middleware({
      env: {...env, ASSETS: {fetch() { assert.fail('private source reached the public assets binding'); }}},
      request: new Request(site + sourcePath, {headers: {Accept: 'application/javascript'}}),
      next() { assert.fail('private source reached the public asset handler'); }
    });
    assert.equal(response.status, 404);
  }
});

test('location and route filters are bounded; each waypoint loop starts and ends at the requested GPS point',()=>{
 assert.deepEqual(cleanQuery(query),{...query,roadPreference:"main",avoidUnpaved:true});for(const b of [{start:[181,51]},{metres:0},{metres:120001},{metres:5.5},{surface:'motorcar'},{seed:-1},{start:['-0.2',51]}])assert.throws(()=>cleanQuery({...query,...b}),{status:400});
 for(const bearing of [0,90,180,270]){const w=waypoints(query,bearing);assert.deepEqual(w[0],query.start);assert.deepEqual(w.at(-1),query.start);assert.equal(w.length,5);assert.ok(metresBetween(w[0],w[1])>1000);}
});
test('generated tracks are closed, near the GPS origin, continuous and carry real GPX elevations without recorded timestamps',()=>{
 const r=cleanRoute(route);assert.ok(r);assert.equal(r.snap,0);assert.ok(estimate(r)>0);assert.equal(geometry(r).coords.length,r.coords.length);const gpx=toGPX({...r,name:'My & <route>'});assert.match(gpx,/My &amp; &lt;route&gt;/);assert.equal((gpx.match(/<trkpt /g)||[]).length,r.coords.length);assert.ok(!gpx.includes('<time>'));
 for(const bad of [{start:[0,0]},{coords:r.coords.slice(0,-50)},{coords:[[Infinity,51],...r.coords.slice(1)]},{coords:[r.coords[0],[20,52,1],...r.coords.slice(2)]}])assert.equal(cleanRoute({...r,...bad}),null);
 const twoD=cleanRoute({...r,coords:r.coords.map(c=>c.slice(0,2))});assert.equal(twoD.elevation,false);assert.equal(twoD.ascent,null);assert.ok(!toGPX(twoD).includes('<ele>'));
});
test('provider requests follow fixed bicycle profiles and return validated geometry; failures and unsuitable loops stay explicit',async()=>{
 const calls=[],fetcher=async(url,opts)=>{calls.push({url:new URL(url),opts,form:new URLSearchParams(opts.body)});return Response.json({features:[{geometry:{type:'LineString',coordinates:route.coords}}]});};
 const got=await generateRoutes(query,{fetcher});assert.equal(calls.length,6);assert.equal(got.routes.length,1,'duplicate candidates are removed');assert.equal(got.partial,true);assert.equal(calls[0].url.origin,'https://routing.internal');assert.equal(calls[0].form.get('profile'),'road-paved');assert.equal(calls[0].url.search,'');assert.equal(calls[0].opts.method,'POST');assert.equal(got.routes[0].name,'Recommended loop');
 await generateRoutes({...query,surface:'mixed'},{fetcher});assert.equal(calls[6].form.get('profile'),'mixed');
 await assert.rejects(generateRoutes(query,{fetcher:async()=>new Response('unavailable',{status:503})}),{status:503});
 await assert.rejects(generateRoutes(query,{fetcher:async()=>Response.json({features:[]})}),{status:422});
 await assert.rejects(generateRoutes({...query,start:[2.35,48.85]},{fetcher}),{status:422});
 const c=new AbortController();c.abort();await assert.rejects(generateRoutes(query,{signal:c.signal,fetcher}),{status:503});
});
test('route generation requires the signed-in account and own origin; malformed input never reaches a provider',async()=>{
 assert.equal((await api('POST','routes/generate',{who:null,data:query})).status,401);assert.equal((await api('POST','routes/generate',{origin:'http://elsewhere.localhost',data:query})).status,403);assert.equal((await api('POST','routes/generate',{origin:null,data:query})).status,403);assert.equal((await api('POST','routes/generate',{data:{...query,metres:0}})).status,400);
});
test('real route plans sync per account without changing training state; stale removal cannot erase a replacement',async()=>{
 const first=await api('PUT','routes/plan',{data:plan});assert.equal(first.status,200);assert.equal((await api('GET','routes/plan')).body.plan.route.id,route.id);assert.equal((await api('GET','routes/plan',{who:'bo'})).body.plan,null);
 assert.equal((await api('PUT','routes/plan',{who:null,data:plan})).status,401);assert.equal((await api('PUT','routes/plan',{origin:'http://elsewhere.localhost',data:plan})).status,403);
 const newer={...plan,route:{...route,id:'r-replacement-loop'}};const replacement=await saveRoutePlan(env,'ann',newer);await api('DELETE','routes/plan',{data:{id:route.id,version:first.body.plan.version}});assert.equal((await routePlan(env,'ann')).route.id,newer.route.id);
 const changed=await saveRoutePlan(env,'ann',{...newer,time:'10:00'});await api('DELETE','routes/plan',{data:{id:newer.route.id,version:replacement.version}});assert.equal((await routePlan(env,'ann')).time,'10:00');
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM fx_acts').get().n,0);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM fx_state').get().n,0);
 const gone=await api('DELETE','routes/plan',{data:{id:newer.route.id,version:changed.version}});assert.equal(gone.status,200);assert.equal(gone.body.plan,null);
});
test('planned routes validate dates, geometry and time zones, and are included in export and account deletion',async()=>{
 for(const b of [{day:'2026-02-30'},{time:'25:00'},{tz:'Missing/Zone'},{route:{...route,start:[0,0]}},{day:'2000-01-01'}])assert.throws(()=>cleanRoutePlan({...plan,...b}),{status:400});
 await saveRoutePlan(env,'ann',plan);await saveRoutePlan(env,'bo',plan);assert.equal((await exportRouteData(env,'ann')).route.id,route.id);await deleteRouteData(env,'ann');assert.equal(await routePlan(env,'ann'),null);assert.ok(await routePlan(env,'bo'));await dropRoutePlan(env,'bo');
});


test('the signed-in generation endpoint bounds provider load and refuses duplicate concurrent work',async()=>{
 const native=globalThis.fetch;let providerCalls=0,started,release;
 const begun=new Promise(r=>started=r);
 globalThis.fetch=async()=>{providerCalls++;if(providerCalls===1){started();await new Promise(r=>release=r);}return Response.json({features:[{geometry:{type:'LineString',coordinates:route.coords}}]});};
 try {
  const first=api('POST','routes/generate',{data:query});await begun;
  assert.equal((await api('POST','routes/generate',{data:query})).status,409);
  release();const result=await first;assert.equal(result.status,200);assert.equal(providerCalls,6);assert.equal(result.body.routes[0].coords.length,route.coords.length);
  assert.equal(sql.prepare("SELECT count FROM pg_limits WHERE key = 'fxroutes:ann'").get().count,1);
  sql.prepare("UPDATE pg_limits SET count = 12 WHERE key = 'fxroutes:ann'").run();
  assert.equal((await api('POST','routes/generate',{data:query})).status,429);assert.equal(providerCalls,6,'a quota refusal never reaches the provider');
 } finally {globalThis.fetch=native;}
});

test('a new search replaces an interrupted request even when its provider ignores cancellation', async () => {
 const native = globalThis.fetch;
 const firstStarted = Promise.withResolvers(), nextStarted = Promise.withResolvers();
 const oldProvider = Promise.withResolvers(), newProvider = Promise.withResolvers();
 const reply = () => Response.json({features:[{geometry:{type:'LineString',coordinates:route.coords}}]});
 let calls = 0;
 globalThis.fetch = async () => {
   if (++calls === 1) { firstStarted.resolve(); return oldProvider.promise; }
   if (calls === 2) { nextStarted.resolve(); return newProvider.promise; }
   return reply();
 };
 const search = seed => api('POST','routes/generate',{who:'bo',data:{...query,seed}});
 try {
   const old = search(41);
   await firstStarted.promise;
   const next = search(42);
   await nextStarted.promise;
   const stopped = await old;
   assert.equal(stopped.status,409);
   assert.match(stopped.body.error,/newer route search/);
   oldProvider.resolve(reply());
   assert.equal((await search(42)).status,409,'the superseded request cannot unlock its replacement');
   newProvider.resolve(reply());
   assert.equal((await next).status,200);
   assert.equal((await search(43)).status,200,'completed work leaves the next search free');
 } finally { oldProvider.resolve(reply());newProvider.resolve(reply());globalThis.fetch=native; }
});

test('an expired search can be retried even if its request cleanup never ran', async t => {
 t.mock.timers.enable({apis:['Date'],now:Date.now()});
 const native=globalThis.fetch, started=Promise.withResolvers(), stalled=Promise.withResolvers();
 const reply=()=>Response.json({features:[{geometry:{type:'LineString',coordinates:route.coords}}]});
 let calls=0;
 globalThis.fetch=async()=>{if(++calls===1){started.resolve();return stalled.promise;}return reply();};
 const search=()=>api('POST','routes/generate',{who:'bo',data:query});
 try {
   const old=search();await started.promise;
   t.mock.timers.tick(81000);
   assert.equal((await search()).status,200);
   stalled.resolve(reply());
   assert.equal((await old).status,409);
 } finally { stalled.resolve(reply());globalThis.fetch=native; }
});

test('a suitable loop is returned promptly when the search for alternatives stalls', async t => {
 t.mock.timers.enable({apis:['Date','setTimeout'],now:Date.now()});
 let calls=0;
 const waiting=Promise.withResolvers();
 const pending=generateRoutes(query,{fetcher:async()=>{
   if(++calls===1)return Response.json({features:[{geometry:{type:'LineString',coordinates:route.coords}}]});
   waiting.resolve();return new Promise(()=>{});
 }});
 await waiting.promise;
 t.mock.timers.tick(12001);
 const result=await pending;
 assert.equal(result.routes.length,1);assert.equal(result.partial,true);assert.equal(calls,2);
});

test('finding a slow loop leaves the engine free for the next ride', async t => {
 t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
 let calls=0;
 const found=generateRoutes(query,{fetcher:async()=>{
   calls++;t.mock.timers.tick(11000);
   return Response.json({features:[{geometry:{type:'LineString',coordinates:route.coords}}]});
 }});
 assert.equal((await found).routes.length,1);
 assert.equal(calls,1,'a measured 11-second search cannot reliably fit the remaining alternative window');
});

test('temporary capacity failures leave time for an earlier calculation to finish', async t => {
 t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
 const calls=[], started=Date.now();
 const search=generateRoutes(query,{fetcher:async()=>{
   calls.push(Date.now()-started);
   if(calls.length<=2)return new Response(null,{status:503});
   return Response.json({features:[{geometry:{type:'LineString',coordinates:route.coords}}]});
 }});
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 await settle();assert.deepEqual(calls,[0]);
 t.mock.timers.tick(750);await settle();assert.deepEqual(calls,[0,750]);
 t.mock.timers.tick(1500);assert.equal((await search).routes.length,1);
 assert.equal(calls[2],2250);
});

test('distance drives recalibration and rejects candidates outside ten percent',async()=>{
 const legacy=cleanQuery({start:query.start,minutes:90,speed:22,surface:'road',seed:1});assert.equal(legacy.metres,31167);
 assert.deepEqual(cleanQuery({...query,speed:10,minutes:240}),cleanQuery(query));
 assert.deepEqual(waypoints(cleanQuery({...query,speed:40}),90),waypoints(query,90));
 const coords=(factor,z=1)=>route.coords.map(c=>[query.start[0]+(c[0]-query.start[0])*factor,query.start[1]+(c[1]-query.start[1])*factor,c[2]*z]);
 const calls=[];let n=0;
 const got=await generateRoutes(query,{fetcher:async(url,init)=>{calls.push(new URLSearchParams(init.body).get('lonlats').split('|').map(p=>p.split(',').map(Number)));return Response.json({features:[{geometry:{type:'LineString',coordinates:coords(query.metres/route.metres*(n++===0?1.18:1.02))}}]});}});
 assert.equal(got.routes.length,1);assert.ok(Math.abs(got.routes[0].metres-query.metres)/query.metres<.05);
 assert.ok(calls.length<=9);assert.ok(metresBetween(calls[1][0],calls[1][1])<metresBetween(calls[0][0],calls[0][1]),'an overlong candidate shrinks the next attempt');
 assert.equal(got.routes[0].targetMetres,query.metres);
 await assert.rejects(generateRoutes({...query,metres:5000},{fetcher:async()=>Response.json({features:[{geometry:{type:'LineString',coordinates:route.coords}}]})}),{status:422});
});

test('imported A-to-B GPX routes retain actual geometry and provenance through real account save, export and delete',async()=>{
 const coords=route.coords.slice(0,45).map(c=>c.slice()), imported=cleanRoute({...route,id:'r-imported-route-1',source:'imported-gpx',name:'Imported coast route',coords,start:coords[0].slice(0,2)});
 assert.ok(imported);assert.equal(imported.provider,'Imported GPX');assert.equal(imported.source,'imported-gpx');assert.ok(metresBetween(imported.coords[0],imported.coords.at(-1))>25);
 assert.equal(imported.targetMetres,undefined);assert.equal(cleanRoute({...imported,source:undefined}),null,'import does not weaken generated loop validation');
 const out=await api('PUT','routes/plan',{data:{...plan,route:imported}});assert.equal(out.status,200);assert.equal(out.body.plan.route.provider,'Imported GPX');
 const kept=(await api('GET','routes/plan')).body.plan;assert.deepEqual(kept.route.coords,coords);assert.equal(kept.route.source,'imported-gpx');
 const xml=toGPX(kept.route);assert.ok(!xml.includes('BRouter'));assert.match(xml,/Route imported from a GPX file/);assert.equal((xml.match(/<trkpt /g)||[]).length,coords.length);
 assert.deepEqual((await exportRouteData(env,'ann')).route.coords,coords);
 for(const change of [{coords:[[0,0],[1,1]]},{coords:[[0,0],[0,0]]},{start:[0,0]}])assert.equal(cleanRoute({...imported,...change}),null);
 await dropRoutePlan(env,'ann');
});


test('captured route owners reject cookie-only account swaps before reading geometry, parsing input or writing another account',async()=>{
 const kept=await saveRoutePlan(env,'bo',plan),headers={'X-Inflite-Route-Owner':'ann'};
 for(const method of ['GET','PUT','DELETE']){
  const r=await api(method,'routes/plan',{who:'bo',headers,data:method==='GET'?undefined:{...plan,route:{...route,name:'Old account geometry'}}});
  assert.equal(r.status,401,method);assert.equal(r.body.field,'session');
 }
 assert.equal((await routePlan(env,'bo')).version,kept.version);
 const own=await api('GET','routes/plan',{who:'bo',headers:{'X-Inflite-Route-Owner':'bo'}});assert.equal(own.status,200);assert.equal(own.body.plan.version,kept.version);
 assert.equal((await api('GET','routes/plan',{who:'bo',headers:{'X-Inflite-Route-Owner':''}})).status,401);
 await dropRoutePlan(env,'bo');
});

test('ordered map pins use the private signed-in endpoint and survive account save, export and delete', async t => {
  const start = [-0.3, 51.45], pin = [-0.29, 51.45], coords = [start, [-0.296, 51.452], pin];
  const data = { mode:'pins', start, pins:[pin], surface:'road' };
  const headers = { 'X-Inflite-Route-Owner':'ann' };
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async request => {
    calls++;
    assert.equal(request.url,'https://routing.internal/route');
    assert.equal(new URLSearchParams(await request.text()).get('mode'),'pins');
    return Response.json({features:[{geometry:{type:'LineString',coordinates:coords}}]});
  });
  assert.equal((await api('POST','routes/generate',{who:null,data})).status,401);
  assert.equal((await api('POST','routes/generate',{origin:'http://elsewhere.localhost',data})).status,403);
  assert.equal((await api('POST','routes/generate',{who:'bo',headers,data})).status,401);
  const bad = await api('POST','routes/generate',{headers,data:{...data,pins:[[2.3,48.8]]}});
  assert.equal(bad.status,422); assert.equal(bad.body.field,'pins.0');
  assert.equal(calls,0);
  const capacity = sql.prepare("SELECT count FROM pg_limits WHERE key='fxroutes:capacity'").get()?.count || 0;
  const generated = await api('POST','routes/generate',{headers,data});
  assert.equal(generated.status,200);
  assert.equal(calls,1);
  assert.equal(sql.prepare("SELECT count FROM pg_limits WHERE key='fxroutes:capacity'").get().count,capacity+1);
  const ride = generated.body.routes[0];
  assert.equal(ride.source,'map-pins');
  const saved = await api('PUT','routes/plan',{headers,data:{...plan,route:ride}});
  assert.equal(saved.status,200);
  const kept = (await api('GET','routes/plan',{headers})).body.plan.route;
  assert.deepEqual(kept.pins,[pin]); assert.deepEqual(kept.pinIndices,[2]); assert.equal(kept.returnToStart,false);
  assert.deepEqual((await exportRouteData(env,'ann')).route,kept);
  assert.equal((await api('GET','routes/plan',{who:'bo'})).body.plan,null);
  await api('DELETE','routes/plan',{headers,data:{id:ride.id,version:saved.body.plan.version}});
  assert.equal(await routePlan(env,'ann'),null);
  sql.prepare("UPDATE pg_limits SET count=60 WHERE key='fxpins:ann'").run();
  assert.equal((await api('POST','routes/generate',{headers,data})).status,429);
  assert.equal(calls,1);
});

test('older native departure edits preserve the owner’s complete checkpoint ride and cannot restore a changed ride', async () => {
  const start = [-0.3, 51.45], pin = [-0.29, 51.45];
  const ride = { id: 'r-legacy-ios-pins', name: 'Pinned ride', source: 'map-pins', surface: 'road', start,
    coords: [[...start, 21.25], [-0.296, 51.452, null], [...pin, 30]], pins: [pin], pinIndices: [2],
    returnToStart: false, roadPreference: 'quiet', avoidUnpaved: true, generatedAt: 123 };
  const saved = await saveRoutePlan(env, 'ann', { ...plan, route:ride });
  const { pins, pinIndices, returnToStart, elevation, snap, ...native } = saved.route;
  const data = { ...plan, route: native, time: '11:45' };
  const result = await api('PUT','routes/plan',{data});
  assert.equal(result.status,200);
  assert.equal(result.body.plan.time,'11:45');
  assert.deepEqual(result.body.plan.route, saved.route);
  assert.notEqual(result.body.plan.version, saved.version);
  assert.equal((await api('PUT','routes/plan',{who:'bo',data})).status,409);
  assert.equal(await routePlan(env,'bo'),null);
  for (const change of [{ id:'r-other-pins-123' }, { start:pin }, { coords: native.coords.map(c => c.slice(0,2)) }]) {
    assert.equal((await api('PUT','routes/plan',{data:{...data, route:{...native, ...change}}})).status,409);
  }
  for (const change of [{ pins }, { returnToStart:null }, { pinIndices }]) {
    assert.equal((await api('PUT','routes/plan',{data:{...data, route:{...native, ...change}}})).status,400);
  }
  assert.equal((await routePlan(env,'ann')).version, result.body.plan.version);
  const race = await Promise.allSettled(['12:00','12:30'].map(time => saveRoutePlan(env,'ann',{...data,time})));
  assert.equal(race.filter(result => result.status === 'fulfilled').length,1);
  assert.equal(race.find(result => result.status === 'rejected').reason.status,409);
  await dropRoutePlan(env,'ann');
  assert.equal((await api('PUT','routes/plan',{data})).status,409);
  assert.equal(await routePlan(env,'ann'),null);
});

test('the Hive entry is granted by the server only for a saved route belonging to the current administrator with a passkey', async () => {
 const original=sql.prepare("SELECT v FROM pg_meta WHERE k='admin_user'").get()?.v;
 sql.prepare("INSERT OR REPLACE INTO pg_meta (k,v) VALUES ('admin_user','ann')").run();
 try {
  const withoutPasskey=await api('PUT','routes/plan',{data:{...plan, canWatch:true}});
  assert.equal(withoutPasskey.status,200);
  assert.equal(withoutPasskey.body.plan.canWatch,undefined);
  sql.prepare("INSERT INTO pg_passkeys (id,user_id,public_key,alg,created_at) VALUES ('watch-key','ann','{}',-7,0)").run();
  assert.equal((await api('GET','routes/plan')).body.plan.canWatch,true);
  const regular=await api('PUT','routes/plan',{who:'bo',data:{...plan,canWatch:true}});
  assert.equal(regular.status,200);
  assert.equal(regular.body.plan.canWatch,undefined);
  assert.equal((await routePlan(env,'ann')).canWatch,undefined);
 } finally {
  sql.prepare("DELETE FROM pg_passkeys WHERE id='watch-key'").run();
  sql.prepare("DELETE FROM pg_meta WHERE k='admin_user'").run();
  if(original)sql.prepare("INSERT INTO pg_meta(k,v) VALUES ('admin_user',?)").run(original);
 }
});

test('wind forecasts require a same-origin admin session before reading course locations', async t => {
  const old = sql.prepare("SELECT v FROM pg_meta WHERE k='admin_user'").get();
  const set = sql.prepare("INSERT OR REPLACE INTO pg_meta(k,v) VALUES('admin_user',?)");
  t.after(() => old ? set.run(old.v) : sql.prepare("DELETE FROM pg_meta WHERE k='admin_user'").run());
  set.run('ann');
  for (const [who, origin, status] of [[null, FIT, 401], ['bo', FIT, 403], ['ann', null, 403], ['ann', FIT, 400]]) {
    assert.equal((await api('POST', 'time-trial/wind', {who, origin, data:{points:[]}})).status, status);
  }
  const start = Date.now() + 3600000, hour = Math.floor(start / 3600000) * 3600;
  const requests = [];
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(new URL(url));
    return Response.json({hourly:{time:[hour], wind_speed_10m:[16], wind_direction_10m:[270]}});
  });
  const response = await api('POST', 'time-trial/wind', {
    who:'ann', data:{start, points:[[1,52],[1.1,52.1],[1,52]]}
  });
  assert.equal(response.status, 200);
  assert.equal(requests.length, 2);
  assert.ok(requests.every(url => url.searchParams.get('wind_speed_unit') === 'kmh'));
  assert.deepEqual(response.body.stations[1], [{t:hour*1000, speed:16, from:270}]);
});

test('course wind uses coarse cells, shares loop lookups and rejects an unavailable forecast', async () => {
  const { timeTrialWind } = await import('../../../functions/_fit-tt-wind.js');
  const start = Date.UTC(2026, 11, 10, 9), points = [[1.002, 52.003], [1.1, 52.2], [1.001, 52.003]];
  const calls = [];
  const forecast = async (_, lat, lon) => {
    calls.push([lat, lon]);
    return {hours:[{t:start, wind:14, dir:5, gust:27, temp:0}]};
  };
  const result = await timeTrialWind({}, {start, points}, forecast, start - 60000);
  assert.deepEqual(calls, [[52, 1], [52.2, 1.1]]);
  assert.deepEqual(result, {start,stations:Array(3).fill([{t:start,speed:14,from:5}])});
  await assert.rejects(timeTrialWind({}, {start, points}, async () => ({hours:[]}), start), { status:422 });
  await assert.rejects(timeTrialWind({}, {start, points}, async () => {throw Error();}, start), { status:503 });
  await assert.rejects(timeTrialWind({}, {start, points}, forecast, start + 3600000), { status:400 });
});

test('Fitness 4 sync is admin-only, bound to the active account and revisioned; Hive only sees aggregates',async t=>{
  const {cyclingSummary}=await import("../../../functions/_hive-fitness.js");
  const set=sql.prepare("INSERT OR REPLACE INTO pg_meta(k,v) VALUES('admin_user',?)");
  const old=sql.prepare("SELECT v FROM pg_meta WHERE k='admin_user'").get();
  t.after(()=>{
    if(old)set.run(old.v);else sql.prepare("DELETE FROM pg_meta WHERE k='admin_user'").run();
    sql.exec("DELETE FROM fx_acts WHERE id='test-summary'");
  });
  set.run('ann');
  const send=(data,who='ann',owner=who)=>api('POST','time-trial/library',{data,who,headers:{'X-Inflite-Route-Owner':owner}});
  assert.equal((await send({op:'list'},'bo')).status,403);
  assert.equal((await send({op:'list'},'ann','bo')).status,401);
  assert.equal((await send({op:'save',key:['bike','invalid'],value:{cda:123},revision:0})).status,400);
  const now=Date.now(),key=['prediction',now,'Private road name'];
  const value={savedAt:now,eventAt:now+3600000,bike:"My private bike",coords:[[1,52],[1,52.1]],
    distanceM:11119,timeS:1011,options:{cda:.245,ftpWatts:250,crr:.0038},segments:[{targetWatts:269,endM:11119,timeS:1011}]};
  const result={savedAt:now,actual:1002,raceStart:now+3600000,review:{splits:[]}};
  const save={op:'save',revision:0,key,value};
  const first=await send(save);
  assert.equal(first.status,200,JSON.stringify(first.body));assert.equal(first.body.revision,1);
  assert.equal((await send(save)).status,409);
  assert.equal((await send({op:'read',key})).body.value.bike,value.bike);
  assert.equal((await send({op:'save',key:['result',now],value:result,revision:0})).body.revision,1);
  set.run('bo');
  assert.deepEqual((await send({op:'list'},'bo')).body.entries,[]);
  assert.equal((await send({op:'read',key},'bo')).status,404);
  assert.equal((await send({op:'list'})).status,403);
  set.run('ann');
  sql.prepare("INSERT INTO fx_acts(user_id,id,sport,type,start,size,name,sum,added) VALUES('ann','test-summary','ride','fit',?,999,'Test activity',?,?)")
    .run(now-20000,JSON.stringify({moving:2400,avgPwr:202,curve:{1200:239}}),now);
  const ordinary=await cyclingSummary(env,"ann",{now});
  assert.equal(ordinary.syncedTimeTrials,undefined);
  assert.equal(ordinary.week,undefined);
  const weekly=await cyclingSummary(env,"ann",{week:true,now});
  assert.equal(weekly.week.recent.best20minWatts,239);
  assert.equal(weekly.week.previous.rides,0);
  const evidence=await cyclingSummary(env,"ann",{race:true,now});
  assert.equal(evidence.history[0].recent.best20minWatts,239);
  assert.equal(evidence.syncedTimeTrials[0].actualSeconds,1002);
  assert.doesNotMatch(JSON.stringify(evidence),/coords|private|test activity/i);
  assert.deepEqual((await cyclingSummary(env,"bo",{race:true,now})).syncedTimeTrials,[]);
  assert.equal((await send({op:'delete',key,revision:1})).body.revision,2);
  assert.equal((await send({...save,revision:1})).status,409);
  assert.equal((await send({op:'read',key})).body.value,null);
  assert.equal((await send({op:'list'})).body.entries.find(r=>r.key[0]==='prediction').deleted,true);
});
