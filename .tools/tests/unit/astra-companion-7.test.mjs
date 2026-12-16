import assert from "node:assert/strict";
import test from "node:test";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {rideScreen,packScreen,turnAlerts,roadPreview,turnFeedback} from "../../../fitness/astra-club.js";
import {spawn,installCourse,applyEarthChoice,travel} from "../../../fitness/alpine-course.js";

const state=()=>({...spawn("free"),speed:8,seconds:23,metres:200});
const remote=async t=>{
  const {env,sql}=await fixture();
  t.after(()=>sql.close());
  return (action,q={},owner="alex-internal")=>astra(env,owner,{op:"companion",action,...q});
};
test("Close wheels are anonymous and ignore ghosts, other roads and riders coming the other way",async t=>{
  const st=state(),call=await remote(t);
  const peer=(gap,extra)=>({...st,label:"Private",s:st.s+gap,id:"Private",...extra});
  const others=[peer(2,{ghost:true}),peer(9,{gesture:"nice"}),peer(1,{dir:-1}),peer(-14),peer(4,{edge:2})];
  const next=rideScreen(st,{pwr:234},{others,mode:"friends",social:true,turns:true,sim:false});
  assert.deepEqual(next.pack,{mode:"friends",count:4,wheels:[{gap:9,speed:8,signal:"nice"},{gap:-14,speed:8}]});
  assert(!JSON.stringify(next).includes("Private"));
  const pack=structuredClone(next.pack);
  Object.assign(pack.wheels[1],{s:123,id:"Private",signal:"Private",name:"Private"});
  const {id}=await call("open",{data:{...next,pack}});
  assert.deepEqual((await call("read")).data.pack,next.pack);
  assert.deepEqual(await call("read",{},"maya-internal"),{});
  for(const damaged of [{count:0},{wheels:Array(5).fill(pack.wheels[0])},{place:6},{mode:"Private"},{wheels:[{gap:1e9}]}]){
    await assert.rejects(call("update",{id,data:{...next,pack:{...pack,...damaged}}}));
  }
  await call("update",{id,data:rideScreen(st,{pwr:240},{mode:"solo"})});
  assert.equal((await call("read")).data.pack,undefined);
});

test("Companion separates local field placings from live events and previews sprint gates",()=>{
  const st={...state(),attempt:{valid:true,length:9200,gates:[{name:"Sprint",from:250,to:550}]}};
  const riders=[{...st,s:st.s+5,metres:205},{...st,s:st.s-6,metres:190}];
  assert.equal(packScreen(st,"friends",riders,"race").place,undefined);
  const race=packScreen(st,"race",riders);
  assert.equal(race.place,2);
  assert.equal(race.left,9000);
  assert.deepEqual(race.gate,{kind:"Sprint",metres:50,active:false});
  assert.equal(packScreen(st,"friends",riders,"qualifier").left,800);
  assert.equal(packScreen(st,"friends",riders,"track").gate,undefined);
  // On imported venues the course edge is one lap, not the entire event.
  assert.equal(packScreen(state(),"friends",[],"track").left,3800);
  assert.equal(packScreen({...state(),raceGoal:1540},"friends",[],"hill").left,1340);
  assert.equal(packScreen({...st,metres:280},"race",riders).gate.active,true);
  assert.equal(packScreen({...st,metres:560},"race",riders).gate,undefined);
});

test("Junction alerts fire once per distance band, even across repeated telemetry frames",()=>{
  const signal=turnAlerts(),send=(d,st={})=>signal("same",{edge:7,dir:1,remaining:d,...st});
  assert.equal(send(151),undefined);
  assert.equal(send(140),70);
  assert.equal(send(130,{pick:1}),undefined);
  assert.deepEqual(send(39),[60,70,90]);
  assert.equal(send(39),undefined);
  assert.equal(send(105,{dir:-1}),70);
  assert.equal(send(90,{edge:24}),undefined);
  assert.equal(send(2000,{edge:24,earth:{distance:130,id:1}}),70);
});

test("Elevation preview separates climbing metres and reports the steepest 100 m",()=>{
  const points=Array.from({length:41},(_,i)=>[0,i*25,i<10?0:i<=14?(i-10)*2:i>30?38-i:8]);
  assert.deepEqual(roadPreview(points),{rise:8,loss:10,steepest:8,start:250,sections:[0,3.2,0,-4]});
});

test("Earth fork choices are bound to their public junction and expire when the recorder passes it",async t=>{
  const call=await remote(t);
  t.after(()=>installCourse(null));
  installCourse({name:"Private",loop:true,earth:{fork:{id:1,indices:[1,3],names:["Private A","Private B"]}},
    line:[[0,0,0],[400,0,0],[400,0,400],[400,0,0],[0,0,0]]});
  const st={...spawn("imported"),s:300,seconds:20,metres:300},data=()=>rideScreen(st,{pwr:220},{turns:false,sim:false,social:false});
  const {id}=await call("open",{data:data()});
  const frame=(await call("read")).data;
  assert.equal(frame.earth.distance,100);
  assert(!("s" in frame));assert(!JSON.stringify(frame).includes("Private"));
  const turn={id,kind:"earth",junction:1,pick:1,dir:1};
  for(const bad of [{junction:2},{pick:2},{dir:-1}]){
    await assert.rejects(call("command",{...turn,...bad}));
  }
  const {seq}=await call("command",turn);
  const {command}=await call("update",{id,data:data()});
  assert(applyEarthChoice(st,command.junction,command.pick));
  await call("update",{id,ack:seq,data:data()});
  const reply=await call("read");
  assert.equal(reply.ack,seq);
  assert.match(turnFeedback(turn,reply.data),/^Turn set/);
  const other=await call("command",{...turn,pick:0});
  travel(st,105);
  assert.equal((await call("update",{id,data:data()})).command,null);
  assert.equal((await call("read")).expired,other.seq);
  await assert.rejects(call("command",turn));
  assert.equal(turnFeedback(turn,data()),"Junction passed.");
});
