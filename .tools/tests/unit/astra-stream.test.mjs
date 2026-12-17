import test from "node:test";
import assert from "node:assert/strict";
import {rideWorld} from "../../../functions/_fit-social.js";
import {rideStream} from "../../../fitness/astra-club.js";
import {riderTimeline,spawn} from "../../../fitness/alpine-course.js";
import {fixture} from "./fixtures/fitness-social.mjs";
import {upgrade} from "../../workers/astra-relay.js";

const ticket="f".repeat(96);
const alex="alex-internal",maya="maya-internal",other="leo-internal";
const pose={edge:0,s:600,dir:1,speed:12,pick:0,lane:1,standing:false,sampleMs:50};

test("relay membership comes from the signed ride roster, including removals and opt-out",async t=>{
  const {env,sql,run}=await fixture();
  t.after(()=>sql.close());
  const grants=[];
  const room="d".repeat(64);
  env.ASTRA_RELAY={
    idFromName(name){assert.equal(name,"astra:v1::");return room;},
    get(){return {async fetch(url,init){
      const grant=JSON.parse(init.body);
      grants.push(grant);
      return Response.json(grant.ticket?{ticket:"f".repeat(32)}:{});
    }};}
  };
  for(const id of [alex,maya,other])await run(id,"enable");
  const A=(await run(alex)).me.id,B=(await run(maya)).me.id,C=(await run(other)).me.id;
  for(const [src,dst,id,who] of [[alex,maya,B,A],[maya,alex,A,B]]){
    await run(src,"follow",{id});await run(dst,"approve",{id:who});
  }
  const join={op:"join",...pose,relay:1};
  await rideWorld(env,other,join);
  await rideWorld(env,maya,join);
  for(const op of ["watch","list"])assert.equal((await rideWorld(env,alex,{op,relay:1})).relay,undefined);
  assert.equal(grants.length,0);
  const first=await rideWorld(env,alex,{...join,id:C,peers:[C]});
  assert.equal(first.relay,room+"f".repeat(32));
  assert.deepEqual(grants,[{id:A,session:first.session,now:first.now,course:"",peers:[B],ticket:true}]);
  assert.ok(!JSON.stringify(first.riders).includes(first.session));
  const move={...join,op:"move",session:first.session,relay:2};
  await assert.rejects(rideWorld(env,alex,{...move,session:"0".repeat(32)}),{status:409});
  assert.equal(grants.length,1);
  await run(maya,"mute",{id:A});
  const second=await rideWorld(env,alex,move);
  assert.deepEqual(second.riders,[]);
  assert.deepEqual(grants.at(-1).peers,[]);
  assert.equal(grants.at(-1).ticket,false);
  await rideWorld(env,alex,{op:"leave",session:first.session,relay:2});
  assert.equal(grants.at(-1).leave,first.session);
  await run(maya,"unmute",{id:A});
  env.ASTRA_RELAY.get=()=>{throw Error("No relay");};
  const fallback=await rideWorld(env,alex,join);
  assert.equal(fallback.relay,undefined);
  assert.equal(fallback.riders[0].id,B);
  assert.ok(fallback.session);
});

test("only the exact socket upgrade reaches the object and it gets no account headers",async()=>{
  const url="https://fitness.inflite.ai/api/fitness/ride-stream";
  const headers={Origin:"https://inflite.ai",Upgrade:"websocket","Sec-WebSocket-Protocol":"astra-v1, a"+ticket,
    Cookie:"private",Authorization:"private","X-Inflite-Route-Owner":"private"};
  let sent;
  const ns={idFromString:id=>id,get(id){
    return {fetch(path,init){sent={path,id,...init};return new Response(null,{status:204});}};
  }};
  const attempt=(endpoint,patch={},extra={})=>upgrade(new Request(endpoint,{headers:{...headers,...patch}}),{ASTRA_RELAY:ns,...extra});
  for(const [endpoint,change] of [[url+"?ticket="+ticket,{}],[url.replace("fitness.",""),{}],[url,{Origin:"null"}],
    [url,{Origin:"https://astra.inflite.ai.example"}],[url.replace("fitness.","astra."),{Origin:"https://astra.inflite.ai"}],
    [url,{Origin:"https://example.com"}],[url,{Upgrade:"h2c"}],[url,{"Sec-WebSocket-Protocol":"astra-v1"}]]){
    assert.equal((await attempt(endpoint,change)).status,403);
  }
  assert.equal((await attempt(url,{}, {RL40:{limit:async()=>({success:false})}})).status,429);
  assert.equal((await attempt(url,{}, {ASTRA_RELAY_OFF:"1"})).status,503);
  assert.equal(sent,undefined);
  assert.equal((await attempt(url,{Origin:"https://astra.inflite.ai"})).status,204);
  assert.equal((await attempt(url)).status,204);
  assert.deepEqual(sent,{path:"https://astra/connect",id:ticket.slice(0,64),headers:{
    Upgrade:"websocket","Sec-WebSocket-Protocol":"astra-v1","X-Astra-Ticket":ticket.slice(64)
  }});
});

test("a dropped or stalled link cannot replay efforts or deliver late frames into a new ride",t=>{
  let now=1000,active=true;
  t.mock.method(performance,"now",()=>now);
  const sockets=[],sent=[];
  const stream=rideStream("owner",()=>active,()=>{
    const ws={readyState:1,protocol:"astra-v1",send:text=>sent.push(JSON.parse(text)),close(){this.readyState=3;}};
    sockets.push(ws);return ws;
  });
  const peer={id:"friend",name:"Test"},rider={...spawn("lake"),s:60,lane:1,pwr:307,hr:129};
  const roster=()=>stream.roster([peer],ticket,50000,50);
  assert.equal(stream.request,1);roster();
  const ws=sockets[0];ws.onopen();
  assert.equal(stream.request,2);
  stream.tick(rider,now);
  assert.deepEqual(Object.keys(sent[0]).sort(),["dir","edge","lane","pick","s","sampleMs","seq","speed","standing"]);
  now+=500;stream.tick(rider,now);
  assert.equal(sent.length,1,"no backlog before acknowledgement");
  ws.onmessage({data:JSON.stringify({ack:0,now:51400})});
  stream.tick(rider,now);
  assert.equal(sent.length,1);
  now+=2600;stream.tick(rider,now);
  assert.equal(ws.readyState,3);
  assert.equal(stream.request,undefined);
  now+=1600;assert.equal(stream.request,1);
  roster();
  assert.equal(sockets.length,2);
  ws.onmessage({data:JSON.stringify({...pose,id:peer.id,updated:now+50000})});
  assert.deepEqual(stream.poses.get(peer.id),[]);
  rider.s=134;
  stream.tick(rider,now);
  assert.deepEqual(sent.map(r=>r.s),[60,134]);
  active=false;
  stream.tick(rider,now);
  assert.equal(sockets[1].readyState,3);
  stream.close();
  assert.equal(stream.poses.size,0);
});

test("each friend's live timeline supersedes older polls, retains metadata and yields to newer polls",t=>{
  let now=1500;
  t.mock.method(performance,"now",()=>now);
  const ws={readyState:1,protocol:"astra-v1",close(){}};
  const stream=rideStream("owner",()=>true,()=>ws);
  const rows=["a","b"].map(id=>({...pose,id,s:490,received:1000,updated:11000,label:"Friend",gesture:"wave",speed:0}));
  stream.roster(rows,ticket,10000,50);
  function frame(id,s,updated=now+9950){
    ws.onmessage({data:JSON.stringify({...pose,id,s,speed:0,updated,gesture:"wait",label:"forged"})});
  }
  frame("a",501);frame("b",610);frame("unlisted",5);
  now+=500;
  frame("a",507);frame("b",611);frame("a",498,11450);
  const at=riderTimeline(rows,[],stream.poses);
  assert.deepEqual(at(1400).map(p=>p.s),[490,490]);
  assert.deepEqual(at(1800).map(p=>p.s),[501,610]);
  assert.deepEqual(at(2000).map(p=>[p.s,p.label,p.gesture]),[[507,"Friend","wave"],[611,"Friend","wave"]]);
  assert.equal(stream.poses.size,2);
  const polled={...rows[0],updated:12100,received:2100,s:509};
  stream.roster([polled],undefined,10000,50);
  assert.equal(stream.poses.has("b"),false);
  const sample=riderTimeline([polled],rows,stream.poses);
  assert.equal(sample(2000)[0].s,507);
  assert.equal(sample(2200)[0].s,509);
  stream.close();
});
