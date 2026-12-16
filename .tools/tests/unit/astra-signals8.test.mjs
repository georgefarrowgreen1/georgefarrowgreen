import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {rideWorld} from "../../../functions/_fit-social.js";
import {reactions,spatialVoice,voiceField} from "../../../fitness/astra-club.js";
import {riderPose,showHandSignal,spawn} from "../../../fitness/alpine-course.js";
import {cyclingRig} from "../../../fitness/alpine-scene.js";

const bike={...spawn("free"),s:110,speed:9,lane:1};
const row=(id,gap,extra)=>({...bike,s:bike.s+gap,id,received:1000,...extra});
const pose=()=>({angle:0,rpm:88,spin:0,stand:0,tuck:0});
const wrist=(p,side)=>cyclingRig(p).slice(16*(side<0?4:10)+12,16*(side<0?4:10)+15);
const frame=(p,r=bike,n=60,reduced=false)=>{
  for(let i=0;i<n;i++)riderPose(p,1/60,r,reduced,86,true,180);
  return p;
};

test("Hand signals are short-lived social metadata and never steer the bike",async t=>{
  const {run,env,sql}=await fixture();t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal",c="leo-internal";
  for(const id of [a,b,c])await run(id,"enable");
  for(const [src,dst] of [[a,b],[b,a]]){
    await run(src,"follow",{id:(await run(dst)).me.id});
    await run(dst,"approve",{id:(await run(src)).me.id});
  }
  const pos={edge:0,dir:1,s:12,pick:0,speed:6};
  const {session}=await rideWorld(env,a,{op:"join",...pos});
  const send=gesture=>rideWorld(env,a,{op:"move",session,gesture,...pos});
  const list=async id=>(await rideWorld(env,id,{op:"list"})).riders;
  await send("arbitrary text");
  assert.equal((await list(b))[0].gesture,undefined);
  for(const kind of ["left","right","hazard","slow"]){
    await send(kind);
    const [other]=await list(b);
    assert.equal(other.gesture,kind);
    assert(other.sent>0&&reactions[kind]);
    assert.equal(other.pick,0);
    assert.deepEqual(await list(c),[]);
  }
  sql.prepare("UPDATE fs_astra_wave SET sent=sent-7000").run();
  assert.equal((await list(b))[0].gesture,undefined);
});

test("The local and remote rigs lift one wrist, point down at hazards and sweep twice to slow",()=>{
  for(const [kind,side] of [["left",-1],["right",1]]){
    const p=pose();
    showHandSignal(p,kind);
    frame(p);
    assert(wrist(p,side)[0]*side>.68);
    assert.deepEqual(wrist(p,-side),wrist({...p,signal:0},-side));
    const remote=frame(pose(),row("friend",1,{gesture:kind,sent:1000}));
    assert.deepEqual(wrist(p,side),wrist(remote,side));
    const low=frame(pose(),row("friend",1,{gesture:"hazard",sent:1000,lane:side}));
    assert(wrist(low,side)[1]<wrist(remote,side)[1]-.32);
  }
  const p=pose(),friends=row("friend",1,{gesture:"slow",sent:1234});
  const height=n=>wrist(frame(p,friends,n),1)[1];
  const down=height(43),up=height(38),again=height(37);
  assert(down+.14<up&&again+.14<up);
  assert.equal(p.glance,0);
});

test("Replayed packets do not retrigger gestures, and braking or reduced motion keeps hands down",()=>{
  const r=row("friend",1,{gesture:"left",sent:1250});
  const p=frame(pose(),r,260);
  assert(Math.abs(p.signal)<.001);
  assert(Math.abs(frame(p,{...r,sent:1000}).signal)<.001);
  assert(frame(p,{...r,sent:1340}).signal<-.99);
  assert.equal(frame(p,r,1,true).signal,0);
  assert.equal(frame(pose(),{...r,brake:true}).signal,0);
  assert.equal(frame(pose(),{...r,standing:true}).signal,0);
  assert.equal(frame(pose(),{...r,gesture:"unknown"}).signal,0);
  assert.equal(frame(pose(),{...r,speed:0}).signal,0);
});

test("Direct speech follows the nearest four approved riders and stops at stale data or split roads",()=>{
  const riders=[row("far",90),row("right",0,{lane:2}),row("behind",-6),row("left",0,{lane:0}),
    row("ahead",6),row("other",1,{edge:4}),row("ghost",1,{ghost:true}),row("back",1,{dir:-1})];
  const peers=riders.map(r=>r.id);
  const near=voiceField(bike,[...riders,row("no-consent",0)],peers,1500);
  assert.deepEqual(near.map(v=>v.id),["left","right","ahead","behind"]);
  assert(near[0].pan<0&&near[1].pan===-near[0].pan);
  assert(near[0].gain>near[2].gain&&near[2].cutoff>near[3].cutoff);
  assert.deepEqual(voiceField(bike,riders,peers,5500),[]);
  assert.deepEqual(voiceField(bike,[row("far",1,{received:undefined})],peers,1100),[]);
  assert.deepEqual(voiceField(bike,[row("far",120)],peers,1100),[]);
});

const flush=()=>new Promise(resolve=>setImmediate(resolve));
// Exercise the real opt-in button with disposable local tracks. Neither a
// microphone nor an account or network connection is used.
function voiceFixture(t,{permission,confirm,connected=true}={}){
  const win=new EventTarget(),doc=new EventTarget(),pcs=[],calls=[],notices=[];
  doc.createElement=()=>({append(text){this.textContent=text;},setAttribute(){},addEventListener(k,f){this[k]=f;}});
  const track=new EventTarget();track.readyState="live";
  track.stop=()=>{track.readyState="ended";};
  const audio={getTracks:()=>[track],getAudioTracks:()=>[track]};
  const stream={publishing:true,session:"test-session",rows:[row("b",3)],all(){return this.rows;}};
  const node=()=>({connect(){},disconnect(){},gain:{setTargetAtTime(){}},frequency:{setTargetAtTime(){}},Q:{}});
  class AudioContext{
    createBiquadFilter=node;
    createGain=node;
    async resume(){}
    async close(){}
  }
  class PC{
    constructor(){pcs.push(this);}
    iceGatheringState="complete";
    connectionState=connected?"connected":"new";
    addTrack(){}
    async setLocalDescription(){this.localDescription={type:"offer",sdp:"v=0"};}
    close(){this.closed=true;}
  }
  const globals={window:win,document:doc,AudioContext,Audio:class{pause(){}},RTCPeerConnection:PC,
    navigator:{mediaDevices:{getUserMedia:async()=>{await permission;return audio;}}}};
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  t.mock.timers.enable({apis:["setTimeout","setInterval"]});
  let now=1000;
  t.mock.method(performance,"now",()=>now);
  const api=async(op,data)=>{
    calls.push({op,...data});
    if(op==="voice"&&data.on)await confirm;
    return {peers:["b"],signals:[],id:"a"};
  };
  const voice=spatialVoice(api,()=>stream,()=>bike,msg=>notices.push(msg));
  t.after(()=>voice.close());
  return {voice,pcs,track,stream,doc,calls,notices,click:async()=>{voice.toggle.click();await flush();},
    tick(ms){now+=ms;t.mock.timers.tick(ms);}};
}

test("Voice drops both directions on separation and releases the mic immediately on hiding",async t=>{
  const {click,stream,pcs,track,tick,doc,calls,voice}=voiceFixture(t);
  assert.deepEqual(calls,[]);
  await click();tick(200);
  assert.equal(pcs.length,1);
  assert.match(voice.toggle.textContent,/Voice on · 1/);
  stream.rows=[];tick(200);
  assert(pcs[0].closed);
  doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(voice.toggle.textContent,"Voice off");
  assert.equal(track.readyState,"ended");
  assert.equal(calls.at(-1).on,false);
  const n=calls.length;
  tick(12000);await flush();
  assert.equal(calls.length,n);
});

test("Cancelling permission prevents a late microphone grant from starting voice",async t=>{
  const {promise,resolve}=Promise.withResolvers();
  const {click,track,calls,voice}=voiceFixture(t,{permission:promise});
  await click();
  assert.equal(voice.toggle.textContent,"Cancel voice");
  await click();resolve();await flush();
  assert.equal(track.readyState,"ended");
  assert.deepEqual(calls,[]);
});

test("A stalled consent refresh releases the microphone before the server lease expires",async t=>{
  const {promise,resolve}=Promise.withResolvers();
  const {click,track,tick,pcs,calls}=voiceFixture(t,{confirm:promise});
  await click();tick(7000);
  assert.equal(track.readyState,"ended");
  resolve();await flush();
  assert.equal(pcs.length,0);
  assert.deepEqual(calls.map(c=>c.on),[true,false]);
});

test("An unreachable peer cannot keep the microphone open indefinitely",async t=>{
  const {click,track,tick,pcs,stream,notices}=voiceFixture(t,{connected:false});
  await click();
  for(let i=1;i<=9;i++){
    stream.rows[0].received=1000+i*2400;
    tick(2400);await flush();
  }
  assert.equal(track.readyState,"ended");
  assert(pcs.length>0&&pcs.every(pc=>pc.closed));
  assert.match(notices[0],/directly.*microphone off/);
});

test("Consent does not follow a user into a new ride session",async t=>{
  const {click,track,tick,pcs,stream,calls}=voiceFixture(t);
  await click();
  stream.session="new-session";
  tick(200);await flush();
  assert.equal(track.readyState,"ended");
  assert(pcs[0].closed);
  assert(calls.every(c=>c.session==="test-session"));
});
