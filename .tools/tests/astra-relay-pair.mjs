// node .tools/tests/astra-relay-pair.mjs
// Real liveGroup clients, the SQLite-backed rideWorld roster and workerd
// sockets. Only the signed-in test identities and HTTP transport are fixtures.
import {test} from "node:test";
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
import {build} from "esbuild";
import {Miniflare,convertV4MiniflareOptions} from "miniflare";
import {liveGroup} from "../../fitness/alpine.js";
import {spawn,roads,travel,roadGap,VOLCANO} from "../../fitness/alpine-course.js";
import {rideWorld} from "../../functions/_fit-social.js";
import {fixture} from "./unit/fixtures/fitness-social.mjs";

test("two riding clients take different turns, fall back to HTTP and rejoin the relay",{timeout:25000},async t=>{
  const {env,sql,run}=await fixture();
  const a="alex-internal",b="maya-internal";
  for(const id of [a,b])await run(id,"enable");
  const A=(await run(a)).me.id,B=(await run(b)).me.id;
  for(const [src,dst,id,who] of [[a,b,B,A],[b,a,A,B]]){
    await run(src,"follow",{id});
    await run(dst,"approve",{id:who});
  }
  const bundle=await build({
    stdin:{resolveDir:import.meta.dirname,contents:`
      import {upgrade} from "../workers/astra-relay.js";
      export {AstraRelay} from "../workers/astra-relay.js";
      export default {fetch:upgrade};
    `},bundle:true,write:false,format:"esm",target:"es2022"
  });
  const mf=new Miniflare(convertV4MiniflareOptions({
    modules:true,script:bundle.outputFiles[0].text,compatibilityDate:"2026-06-17",
    durableObjects:{ASTRA_RELAY:{className:"AstraRelay",useSQLite:true}}
  }));
  const previous=globalThis.document,links=new Map(),clients=[],errors=[],pending=new Set();
  let barrier;
  t.after(async()=>{
    barrier?.resolve();
    for(const c of clients)c.group.close();
    await Promise.allSettled(pending);
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
    await mf.dispose();
    sql.close();
  });
  env.ASTRA_RELAY=await mf.getDurableObjectNamespace("ASTRA_RELAY");
  globalThis.document={hidden:false};
  const track=p=>{
    pending.add(p);
    p.catch(e=>errors.push(e)).finally(()=>pending.delete(p));
    return p;
  };
  async function until(label,ready){
    const deadline=performance.now()+8000;
    while(!ready()){
      if(errors.length)throw errors[0];
      assert.ok(performance.now()<deadline,"Timed out waiting for "+label);
      await wait(15);
    }
    if(errors.length)throw errors[0];
  }
  t.mock.method(globalThis,"fetch",(path,init)=>track((async()=>{
    assert.equal(path,"/api/fitness/ride-world");
    const owner=init.headers["X-Inflite-Route-Owner"],payload=JSON.parse(init.body);
    assert.ok(owner===a||owner===b);
    if(payload.op==="move"&&barrier)await barrier.promise;
    return Response.json(await rideWorld(env,owner,payload));
  })()));

  // Adapt Miniflare's async upgrade to the browser's synchronous constructor.
  function connect(owner,token){
    let wire;
    const ws={readyState:0,bufferedAmount:0,send:data=>wire.send(data),close(){
      if(ws.readyState===3)return;
      ws.readyState=3;
      wire?.close();
      ws.onclose?.();
    }};
    links.set(owner,ws);
    track((async()=>{
      const res=await mf.dispatchFetch("https://fitness.inflite.ai/api/fitness/ride-stream",{headers:{
        Origin:owner===a?"https://inflite.ai":"https://fitness.inflite.ai",
        Upgrade:"websocket","Sec-WebSocket-Protocol":"astra-v1, a"+token
      }});
      assert.equal(res.status,101);
      wire=res.webSocket;
      wire.addEventListener("message",event=>ws.onmessage?.(event));
      wire.addEventListener("close",()=>ws.close());
      wire.accept();
      if(ws.readyState===3)return wire.close();
      ws.protocol=res.headers.get("Sec-WebSocket-Protocol");
      ws.readyState=1;
      ws.onopen?.();
    })());
    return ws;
  }
  function join(id){
    const state={...spawn("free"),edge:7,s:roads[7].length-1,speed:0,lane:0};
    const group=liveGroup(id,()=>true,()=>state,()=>{},{connect,sampledAt:()=>performance.now()});
    const client={state,group,peer:()=>group.all()[0]};
    clients.push(client);
    return client;
  }
  const bothOpen=()=>[a,b].every(id=>links.get(id)?.readyState===1);
  const alex=join(a);
  await until("first roster",()=>alex.group.session);
  const maya=join(b);
  await until("two authorised sockets",bothOpen);
  const sessions=clients.map(c=>c.group.session);

  // Hold HTTP moves so only a delivered frame can reveal a new road.
  barrier=Promise.withResolvers();
  for(const [client,pick] of [[alex,3],[maya,0]]){
    client.state.pick=pick;
    travel(client.state,5);
    client.state.speed=11+pick;
    client.group.tick();
  }
  await until("separate exits",()=>alex.peer()?.edge===0&&maya.peer()?.edge===VOLCANO);
  assert.equal(roadGap(alex.state,alex.peer()),null);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM fs_world WHERE edge=7").get().n,2);

  // Fail both links while the recorder remains active. The two sessions
  // continue on the normal roster path, then receive fresh one-use tickets.
  for(const link of links.values())link.close();
  alex.state.speed=7;
  maya.state.speed=9;
  barrier.resolve();barrier=null;
  await until("fallback positions",()=>maya.peer()?.speed===7&&alex.peer()?.speed===9);
  assert.equal(maya.peer().edge,VOLCANO);
  await until("reconnected sockets",bothOpen);
  assert.deepEqual(clients.map(c=>c.group.session),sessions);

  barrier=Promise.withResolvers();
  alex.state.speed=15;
  alex.group.tick();
  await until("post-reconnect surge",()=>maya.peer()?.speed===15);
  assert.equal(sql.prepare("SELECT speed FROM fs_world WHERE rider=?").get(a).speed,7);
});
