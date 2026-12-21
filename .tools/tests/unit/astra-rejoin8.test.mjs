import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {liveGroup} from "../../../fitness/alpine.js";
import {riderMotion,riderTimeline,spawn} from "../../../fitness/alpine-course.js";

const epoch=1_800_000_000_000,session="1".repeat(32),room="2".repeat(32);
const friend={id:"friend",edge:0,dir:1,s:500,speed:0,pick:0,lane:1,standing:false,sampleMs:0};
const offline={transport:"offline",rtt:null};
const settle=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};

// Drive the real client with controlled HTTP completions, relay events and
// monotonic time. Never open a socket or send a rider to a live service.
function fixture(t){
  const original=globalThis.document;
  globalThis.document={hidden:false};
  t.after(()=>original===undefined?delete globalThis.document:globalThis.document=original);
  let now=0,timer;
  const requests=[],sockets=[],state={...spawn("lake"),speed:10,lane:1,s:200,progress:8,raceSensor:true};
  t.mock.method(performance,"now",()=>now);
  t.mock.method(AbortSignal,"timeout",timeout=>({timeout}));
  t.mock.method(globalThis,"setTimeout",(run,delay)=>timer={run,at:now+delay});
  t.mock.method(globalThis,"clearTimeout",()=>{timer=null;});
  t.mock.method(globalThis,"fetch",(path,opts)=>{
    assert.equal(path,"/api/fitness/ride-world");
    const pending=Promise.withResolvers();
    requests.push({...JSON.parse(opts.body),at:now,timeout:opts.signal.timeout,...pending});
    return pending.promise;
  });
  function connect(owner,token){
    const ws={token,readyState:1,protocol:"astra-v1",send(data){this.frame=JSON.parse(data);},
      close(){this.readyState=3;this.onclose?.();},
      emit(data){this.onmessage({data:JSON.stringify({updated:epoch+now,...data})});}};
    sockets.push(ws);
    return ws;
  }
  const group=liveGroup("fixture",()=>true,()=>state,()=>{},{room,connect,sampledAt:()=>now});
  function pulse(){
    assert.ok(timer&&timer.at>=now);
    const {run,at}=timer;
    timer=null;now=at;run();
    return requests.at(-1);
  }
  async function reply(data={},delay=100,request=requests.at(-1)){
    now+=delay;
    const stamp=epoch+now-delay/2;
    const packet={session,now:stamp,riders:[{...friend,updated:stamp}],...data};
    request.resolve({ok:true,json:async()=>packet});
    await settle();
  }
  async function timeout(){
    const req=requests.at(-1);
    now+=req.timeout;
    req.reject(Error("No reply"));
    await settle();
  }
  return {group,state,sockets,requests,pulse,reply,timeout,wait:ms=>now+=ms,
    get scheduled(){return !!timer;},get now(){return now;}};
}

test("slow rendering never hides a moving pack, while stale live data still fades",()=>{
  const draw=riderMotion();
  for(let i=0;i<5;i++){
    const now=i*1500;
    const rider={...friend,s:500+i*12,speed:8};
    const poses=draw([rider,{...rider,id:"live",received:now},{...friend,id:"lost",received:0}],now);
    const opacity=id=>poses.find(p=>p.id===id).opacity;
    assert.equal(opacity("friend"),1);
    assert.equal(opacity("live"),1);
    if(i===4)assert.equal(opacity("lost"),0);
  }
});

test("a hand signal is sent once, never replayed after a timeout or saved in a checkpoint",async t=>{
  const f=fixture(t);
  await f.reply();
  f.group.signal("left");
  f.group.signal("right");
  assert.equal(f.pulse().gesture,"right");
  assert(!("gesture" in f.state));
  f.group.signal("hazard");
  await f.timeout();
  assert.equal(f.pulse().gesture,undefined);
  await f.reply();
  f.group.signal("slow");
  assert.equal(f.pulse().gesture,"slow");
  await f.timeout();
  assert.equal(f.pulse().gesture,undefined);
  f.group.close();
});

test("only a current ACK marks a link live and fallback uses the same session and latest race position",async t=>{
  const f=fixture(t),{group,state,sockets}=f;
  assert.deepEqual(group.health(),{transport:"connecting",rtt:null});
  await f.reply({relay:"a".repeat(96)},120);
  const [old]=sockets;
  group.tick();
  const fallback={transport:"fallback",rtt:120};
  assert.deepEqual(group.health(),fallback);
  f.wait(44);
  old.emit({ack:99,now:epoch+142});
  assert.deepEqual(group.health(),fallback);
  old.emit({ack:old.frame.seq,now:epoch+142});
  assert.deepEqual(group.health(),{transport:"live",rtt:44});
  old.emit({...friend,s:506});
  old.close();
  assert.deepEqual(group.health(),fallback);
  assert.equal(group.all()[0].s,506);
  state.s=225;state.progress=33;
  const req=f.pulse();
  assert.deepEqual([req.op,req.session,req.room,req.progress,req.relay],["move",session,room,33,1]);
  await f.reply({relay:"b".repeat(96)});
  const next=sockets[1];
  assert.notEqual(old.token,next.token);
  group.tick();
  assert.equal(next.frame.s,225);
  f.wait(52);
  old.emit({ack:next.frame.seq,now:epoch+f.now-26});
  old.emit({...friend,s:990});
  old.onerror();
  assert.deepEqual(group.health(),{transport:"fallback",rtt:100});
  assert.equal(group.all()[0].s,500);
  next.emit({ack:next.frame.seq,now:epoch+f.now-26});
  next.emit({...friend,s:512});
  assert.deepEqual(group.health(),{transport:"live",rtt:52});
  assert.equal(group.all()[0].s,512);
  assert.equal(f.pulse().relay,2);
  await f.reply({riders:[]});
  assert.equal(next.readyState,3);
  next.emit({...friend,s:514});
  assert.deepEqual(group.all(),[]);
  assert.equal(group.session,session);
  assert.equal(state.progress,33);
  group.close();
});

test("two lost HTTP replies still leave time for the original event session to recover",async t=>{
  const f=fixture(t),{group,state,requests}=f;
  await f.reply({relay:"a".repeat(96)});
  const [socket]=f.sockets;
  group.tick();f.wait(30);
  socket.emit({ack:socket.frame.seq,now:epoch+115});
  for(let i=0;i<2;i++){
    f.pulse();
    await f.timeout();
    assert.equal(group.session,session);
    assert.equal(group.all().length,1);
    assert.deepEqual(group.health(),offline);
  }
  socket.emit({...friend,s:932});
  assert.equal(group.all()[0].s,500);
  state.s+=84;state.progress+=84;
  const req=f.pulse();
  assert.deepEqual(requests.map(r=>r.at),[0,1600,5050,8500]);
  assert.ok(requests.slice(1).every(r=>r.op==="move"&&r.session===session&&r.room===room));
  assert.equal(req.s,state.s);assert.equal(req.progress,state.progress);
  await f.reply();
  assert.deepEqual(group.health(),{transport:"fallback",rtt:100});
  assert.equal(group.session,session);
  group.close();
});

test("a partial poll cannot erase a session or extend the lifetime of its roster",async t=>{
  const f=fixture(t),{group}=f;
  await f.reply({relay:"a".repeat(96)});
  const [socket]=f.sockets;
  f.pulse();
  socket.emit({...friend,s:520});
  await f.reply({session:null});
  assert.equal(group.session,session);
  assert.equal(group.all()[0].s,520);
  while(f.now<12000){
    assert.equal(f.pulse().op,"move");
    await f.timeout();
  }
  assert.deepEqual(group.all(),[]);
  assert.equal(group.publishing,false);
  assert.deepEqual(group.health(),offline);
  const last=f.pulse();
  assert.equal(last.session,session);
  await f.reply({session:"3".repeat(32)});
  assert.equal(group.session,"");
  assert.equal(f.scheduled,false);
  assert.deepEqual(group.all(),[]);
});

test("a repeated roster response cannot open a socket, restore a rider or renew the grant",async t=>{
  const f=fixture(t);
  await f.reply({riders:[]});
  f.pulse();
  await f.reply({now:epoch+50,relay:"a".repeat(96)});
  assert.equal(f.sockets.length,0);
  assert.deepEqual(f.group.all(),[]);
  assert.deepEqual(f.group.health(),offline);
  assert.equal(f.pulse().session,session);
  await f.reply({relay:"b".repeat(96)});
  assert.equal(f.sockets[0].token,"b".repeat(96));
  assert.equal(f.group.all().length,1);
  f.group.close();
});

for(const status of [401,403,409])test(`HTTP ${status} ends presence even with a non-JSON error and no extra race write`,async t=>{
  const f=fixture(t);
  await f.reply({relay:"a".repeat(96)});
  f.pulse().resolve({ok:false,status,json:async()=>{throw SyntaxError();}});
  await settle();
  assert.deepEqual(f.requests.map(r=>r.op),["join","move"]);
  assert.equal(f.sockets[0].readyState,3);
  assert.equal(f.scheduled,false);
  assert.equal(f.group.session,"");
  assert.deepEqual(f.group.all(),[]);
  assert.deepEqual(f.group.health(),offline);
});

test("a delayed move after pausing cannot flush the race twice or restart the socket",async t=>{
  const f=fixture(t);
  await f.reply();
  const pending=f.pulse();
  f.group.close();
  await f.reply();
  await f.reply({relay:"a".repeat(96)},100,pending);
  assert.deepEqual(f.requests.map(r=>r.op),["join","move","move","leave"]);
  assert.equal(f.sockets.length,0);
  assert.equal(f.scheduled,false);
});

test("a late first join is released once without fabricating a final event move",async t=>{
  const f=fixture(t);
  f.group.close();
  await f.reply({relay:"a".repeat(96)});
  assert.deepEqual(f.requests.map(r=>r.op),["join","leave"]);
  assert.equal(f.requests[1].session,session);
  assert.equal(f.sockets.length,0);
});

test("a coasting rider fades back on their recorded line without a catch-up sprint",()=>{
  for(const hz of [30,60,120]){
    const first=Object.freeze({...friend,speed:10,received:0,updated:epoch,metres:100});
    const back=Object.freeze({...first,s:565,received:6500,updated:epoch+6500,metres:165});
    const sample=riderTimeline([back],[first]),draw=riderMotion();
    let alpha=1;
    for(let i=0;i<=7*hz;i++){
      const now=1000*i/hz,rows=sample(now);
      const [r]=draw(rows,now);
      if(now<=3500)assert.equal(r.opacity,1);
      if(now<6500)assert.ok(r.opacity<=alpha);
      if(now>=5000&&now<=6500)assert.equal(r.opacity,0);
      if(now>=6500){
        assert.ok(r.opacity>=alpha);
        assert.ok(Math.abs(r.s-rows[0].s)<1e-7);
        assert.ok(Math.abs(r.speed-10)<1e-7);
      }
      assert.equal(rows[0].metres,now<6500?100:165);
      assert.equal(rows[0].opacity,undefined);
      alpha=r.opacity;
    }
    assert.equal(alpha,1);
  }
});

const expired=request=>request.resolve({ok:false,status:409,json:async()=>({error:"Live ride expired. Reconnect from the pause screen."})});

test("presence that lapsed over a long silence is renewed by one join from where the rider is now",async t=>{
  const f=fixture(t),{group,state,requests,sockets}=f;
  await f.reply({relay:"a".repeat(96)});
  // A suspended tab or a long outage: twelve seconds pass with no grant
  // while the recorder carries on.
  while(f.now<12000){
    assert.equal(f.pulse().op,"move");
    await f.timeout();
  }
  assert.equal(group.publishing,false);
  state.s=260;state.progress=68;
  expired(f.pulse());
  await settle();
  assert.equal(group.session,"");
  assert.equal(group.message,"Reconnecting…");
  assert.deepEqual(group.health(),offline);
  const before=f.now,join=f.pulse();
  assert.equal(f.now-before,1000);
  assert.deepEqual([join.op,join.session,join.room,join.s,join.progress],["join","",room,260,68]);
  const renewed="4".repeat(32);
  await f.reply({session:renewed,relay:"b".repeat(96)});
  assert.equal(group.session,renewed);
  assert.equal(group.publishing,true);
  assert.equal(group.all().length,1);
  assert.equal(sockets.at(-1).token,"b".repeat(96));
  assert.deepEqual(requests.filter(r=>r.op==="leave"),[]);
  // The renewed grant is fresh: a refusal now means another screen took
  // the session, which still ends presence without a second join.
  const move=f.pulse();
  assert.deepEqual([move.op,move.session],["move",renewed]);
  expired(move);
  await settle();
  assert.equal(f.scheduled,false);
  assert.equal(group.session,"");
  assert.equal(group.message,"Live ride expired. Reconnect from the pause screen.");
  assert.deepEqual(requests.map(r=>r.op).slice(-3),["move","join","move"]);
});

test("a refused rejoin is final and an unanswered one keeps the normal backoff",async t=>{
  const f=fixture(t),{group,requests}=f;
  await f.reply();
  while(f.now<12000){f.pulse();await f.timeout();}
  expired(f.pulse());
  await settle();
  assert.equal(f.pulse().op,"join");
  await f.timeout();
  // Still joining, still spaced out: never a burst of joins.
  const at=f.now,again=f.pulse();
  assert.equal(again.op,"join");
  assert.equal(f.now-at,1600);
  again.resolve({ok:false,status:409,json:async()=>({error:"This event has not started yet."})});
  await settle();
  assert.equal(f.scheduled,false);
  assert.equal(group.session,"");
  assert.equal(group.message,"This event has not started yet.");
  assert.deepEqual(requests.filter(r=>r.op==="leave"),[]);
});

// A hidden or covered window keeps recording (a hidden tab no longer pauses
// the ride), so friends must keep seeing its rider. The ride's own group once
// counted "not hidden" as part of being active: it left at the next heartbeat
// and never came back until pause and resume.
test("a hidden or covered window keeps its rider among friends",async t=>{
  const f=fixture(t),{group,state,requests}=f;
  await f.reply();
  globalThis.document.hidden=true;
  for(let i=1;i<=4;i++){
    state.s=200+i*15;
    const move=f.pulse();
    assert.deepEqual([move.op,move.session,move.s],["move",session,state.s]);
    await f.reply();
    assert.equal(group.publishing,true);
  }
  assert.deepEqual(requests.filter(r=>r.op==="leave"),[]);
  const source=await readFile(new URL("../../../fitness/alpine.js",import.meta.url),"utf8");
  const ride=source.match(/group=liveGroup\(owner,\(\)=>([^,]+),\(\)=>state,/);
  assert.ok(ride,"the ride's own live group");
  assert.match(ride[1],/\bactive\b/);
  assert.doesNotMatch(ride[1],/hidden|visibility/,"presence follows the ride, not the window");
});
