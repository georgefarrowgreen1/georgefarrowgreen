import assert from "node:assert/strict";
import test from "node:test";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {rideScreen,packScreen,turnAlerts,roadPreview,turnFeedback,junctionChoices} from "../../../fitness/astra-club.js";
import {spawn,installCourse,applyEarthChoice,travel,publicRoads,at,turnBearing,turnAngles,turnHint} from "../../../fitness/alpine-course.js";
import {continentCourse} from "../../../fitness/astra-continent.js";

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

test("Companion distinguishes laps from turnarounds in both directions without sending the route",async t=>{
  t.after(()=>installCourse(null));
  const call=await remote(t);
  for(const name of ["aurelia-bay","aurelia-coast","aurelia-free"]){
    const course=continentCourse(name),road=installCourse(course);
    for(const dir of [1,-1]){
      const st=travel({...spawn("imported",dir),seconds:40,metres:road.length-23},road.length-23);
      const data=rideScreen(st,{pwr:200},{turns:false});
      await call("open",{data});
      const frame=(await call("read",{paths:4})).data;
      assert.equal(frame.circuit,name==="aurelia-bay"?true:undefined);
      assert.equal(!!frame.earth,name==="aurelia-free");
      assert.equal(frame.remaining,23);
      assert.equal(travel(st,38).dir,course.loop?dir:-dir);
      for(const key of ["s","name","code","line","place","continent"])assert(!(key in frame));
    }
  }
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

test("Delayed turn frames neither buzz nor consume or reset a fresh approach",()=>{
  for(const earth of [false,true]){
    const signal=turnAlerts();
    const send=(distance,age)=>signal("ride",earth?
      {edge:24,dir:-1,earth:{id:2,distance}}:{edge:7,dir:1,remaining:distance},age);
    for(const age of [2500,4900,NaN,-1])assert.equal(send(120,age),undefined);
    assert.equal(send(120,2499),70);
    assert.equal(send(28,3100),undefined);
    assert.deepEqual(send(23,40),[60,70,90]);
    assert.equal(send(210,3100),undefined);
    assert.equal(send(20,40),undefined);
  }
});

test("Signs and screen arrows follow the incoming road in both directions, including all-right forks",()=>{
  for(const path of publicRoads)for(const dir of [-1,1]){
    const rider={...spawn("free",dir),edge:path.id,s:dir>0?path.length-35:35};
    const a=at(rider),b=at(travel({...rider},35)),choices=junctionChoices(rider);
    const heading=(p,q)=>Math.atan2(q.z-p.z,q.x-p.x);
    for(const [i,c] of choices.entries()){
      const end=at(travel({...rider,pick:c.pick},90));
      const delta=heading(b,end)-heading(a,b);
      assert(Math.abs(c.bearing-Math.atan2(Math.sin(delta),Math.cos(delta)))<1e-7);
      assert.equal(turnBearing({...rider,s:0},c.pick),c.bearing);
      assert.equal(c.hint,turnHint(c.angle));
      assert(c.bearing*c.angle>=0);
      if(i)assert(c.angle-choices[i-1].angle>.38);
    }
    assert.deepEqual(turnAngles(choices.map(c=>c.bearing).reverse()).reverse(),choices.map(c=>c.angle));
    if(choices.length===4)assert.equal(junctionChoices({...rider,paths:3}).some(c=>c.pick===3),false);
  }
  const allRight=junctionChoices({...state(),edge:23,dir:1,volcano:false});
  assert(allRight.every(c=>c.angle>0));
  const island=turnBearing({edge:7,dir:1},3);
  assert(island<-.55&&island>-Math.PI/2,"a clear left turn without doubling back");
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
  assert.deepEqual(frame.earth.angles,[turnBearing(st,0),turnBearing(st,1)]);
  const legacy=structuredClone(frame);
  delete legacy.earth.angles;
  await call("update",{id,data:legacy});
  assert.equal((await call("read")).data.earth.angles,undefined);
  for(const angles of [[0],[0,null],[0,4],[1,2,3],"invalid"]){
    await assert.rejects(call("update",{id,data:{...frame,earth:{...frame.earth,angles}}}));
  }
  await call("update",{id,data:frame});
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

test("Companion relays only bounded environmental and virtual gear readings",async t=>{
  const call=await remote(t);
  const st={...spawn("free"),seconds:10,metres:110,virtualGear:6,headwind:-3.4,
    conditions:{temp:2,damp:.8,station:"private",place:[123,45]}};
  const data=rideScreen(st,{pwr:120},{turns:true,sim:false,social:false});
  const {id}=await call("open",{data});
  const frame=(await call("read")).data;
  assert.deepEqual([frame.gear,frame.headwind,frame.temperature,frame.grip],[6,-3.4,2,"Wet"]);
  assert.equal(frame.conditions,undefined);
  assert(!JSON.stringify(frame).includes("private"));
  for(const bad of [{gear:0},{gear:13},{gear:2.5},{headwind:111},{temperature:180},{grip:"nearby"}])
    await assert.rejects(call("update",{id,data:{...data,...bad}}));
  await call("close",{id});
});

test("Companion sends only the current climb gap and ramp and clears them past the crest",async t=>{
  const call=await remote(t),st=state();
  const frame=climbInfo=>rideScreen(st,{pwr:205},{mode:"solo",climbInfo});
  const info={remaining:3200.2,gap:-7.5,elapsed:125,trace:[[0,0],[120,100]],
    ramp:{grade:.0832,distance:1432.1,length:250,name:"Private"}};
  const sent=frame(info),pacing={remaining:3201,gap:-8,ramp:{grade:.083,distance:1432}};
  assert.deepEqual(sent.pacing,pacing);
  const {id}=await call("open",{data:{...sent,pacing:{...pacing,trace:info.trace,ramp:{...pacing.ramp,name:"Private"}}}});
  assert.deepEqual((await call("read")).data.pacing,pacing);
  assert.deepEqual(await call("read",{},"maya-internal"),{});
  for(const invalid of [{remaining:Infinity},{gap:"7"},{gap:90000},{ramp:{grade:.5,distance:300}},
    {ramp:{grade:.07,distance:3400}},{ramp:{grade:.08,distance:-1}}]){
    await assert.rejects(call("update",{id,data:{...sent,pacing:{...pacing,...invalid}}}));
  }
  await call("update",{id,data:frame({...info,gap:null})});
  assert.deepEqual((await call("read")).data.pacing,{remaining:3201,ramp:pacing.ramp});
  await call("update",{id,data:frame({remaining:3,gap:0,ramp:null})});
  assert.deepEqual((await call("read")).data.pacing,{remaining:3,gap:0});
  await call("update",{id,data:frame(null)});
  assert.equal((await call("read")).data.pacing,undefined);
});
