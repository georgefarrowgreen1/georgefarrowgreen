import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra,astraCourses,rideWorld} from "../../../functions/_fit-social.js";
import {handoff} from "../../../functions/_astra-handoff.js";
import {cleanAct} from "../../../functions/_fitness.js";
import {riddenPath} from "../../../fitness/alpine-land.js";
import {rideScreen} from "../../../fitness/astra-club.js";
import {spawn,plan,travel,roads,VOLCANO,IMPORTED} from "../../../fitness/alpine-course.js";

const a="alex-internal",b="maya-internal",current={paths:4,volcano:true};
async function setup(t){
  const {env,sql,run}=await fixture();
  t.after(()=>sql.close());
  for(const id of [a,b])await run(id,"enable");
  for(const [src,dst] of [[a,b],[b,a]]){
    await run(src,"follow",{id:(await run(dst)).me.id});
    await run(dst,"approve",{id:(await run(src)).me.id});
  }
  return env;
}

test("The island, entrance and summit pin reach current friends without exposing unknown roads to older rosters",async t=>{
  const env=await setup(t);
  const join={...current,op:"join",s:10,dir:1,speed:8,edge:7,pick:3,meet:VOLCANO};
  const {session}=await rideWorld(env,a,join);
  const move=pose=>rideWorld(env,a,{...join,op:"move",session,...pose});
  const roster=flags=>rideWorld(env,b,{op:"list",paths:4,...flags}).then(r=>r.riders);
  assert.equal((await roster(current))[0].pick,3);
  assert.deepEqual(await roster(),[]);
  await move({edge:VOLCANO,pick:0});
  assert.equal((await rideWorld(env,b,{...join,edge:VOLCANO,pick:0})).riders[0].meet,VOLCANO);
  assert.deepEqual(await roster(),[]);
  await move({edge:1,dir:-1});
  assert.deepEqual(await roster(),[]);
  await move({edge:7,pick:0});
  const legacy=await rideWorld(env,b,{op:"join",paths:4,edge:7,s:20,dir:1,speed:8,pick:0});
  assert.equal(legacy.riders[0].edge,7);
  assert.equal(legacy.riders[0].meet,undefined);
  for(const bad of [{edge:33},{edge:IMPORTED},{edge:VOLCANO,course:"a".repeat(32)},
    {edge:VOLCANO,volcano:"true"},{edge:VOLCANO,paths:3},{pick:4}]){
    await assert.rejects(move({...bad,meet:undefined}),{status:400});
  }
});

test("Companion takes either approach to Volcano Circuit and preserves telemetry for older phones",async t=>{
  const env=await setup(t);
  const send=params=>astra(env,a,{op:"companion",...params});
  const read=async flags=>(await send({action:"read",paths:4,...flags})).data;
  for(const dir of [1,-1]){
    const edge=dir===1?7:1,s=dir===1?roads[edge].length-40:40;
    const st={...spawn("free"),edge,s,dir,metres:4800,seconds:500,speed:8};
    const frame=()=>rideScreen(st,{pwr:213},{turns:true,mode:"solo"});
    const clubs=[[0,0,VOLCANO,125,dir,0,8,30,0],[1,0,edge,2,dir,3,7,12,0],[2,0,1,50,dir,0,8,6,0]];
    const homeGuide={minutes:27,budget:60,options:[0,1,2,3].map(pick=>({pick,minutes:27+pick}))};
    const command={kind:"turn",edge,dir,pick:3};
    const {id}=await send({action:"open",data:{...frame(),volcano:false}});
    await assert.rejects(send({action:"command",id,...command}),{status:409});
    const update=(data,ack)=>send({action:"update",id,data,ack});
    await update({...frame(),clubs,homeGuide});
    assert.deepEqual((await read(current)).homeGuide,homeGuide);
    assert.deepEqual((await read(current)).clubs,clubs);
    assert.deepEqual((await read()).clubs,clubs.slice(2));
    assert.equal((await read()).homeGuide.options.length,3);
    const {seq}=await send({action:"command",id,...command});
    assert.deepEqual((await update(frame())).command,command);
    st.pick=3;
    await update(frame(),seq);
    assert.equal((await read()).turns,false);
    travel(st,65);
    await update(frame());
    assert.equal((await read(current)).edge,VOLCANO);
    const old=await read();
    assert.equal(old.edge,IMPORTED);
    assert.equal(old.pwr,213);
    assert.equal(old.turns,false);
    assert.ok(!("s" in old));
    await send({action:"command",id,kind:"turn",edge:VOLCANO,dir,pick:0});
    await assert.rejects(update({...frame(),volcano:false}),{status:400});
  }
});

test("Volcano Circuit uses the generated distance and public route ID for events and private handoff",async t=>{
  const env=await setup(t),course="volcano";
  assert.equal(astraCourses[course],Math.round(plan(course).length));
  const {pending}=await handoff(env.DB,a,{action:"send",course,dir:-1});
  assert.deepEqual(await handoff(env.DB,a,{action:"accept",id:pending.id}),{course,dir:-1});
  const {id}=await astra(env,a,{op:"create",scope:"friends",kind:"group",title:"Island spin",course,start:Date.now()});
  assert.deepEqual((await astra(env,b,{op:"events"})).events,[]);
  assert.equal((await astra(env,b,{op:"events",volcano:true})).events[0].id,id);
  await astra(env,b,{op:"enter",id,team:1});
  const pose={...current,op:"join",room:id,edge:VOLCANO,s:0,speed:0,pick:0,dir:1};
  await rideWorld(env,a,pose);
  assert.equal((await rideWorld(env,b,pose)).riders[0].edge,VOLCANO);
});

test("A saved Volcano Circuit retains a continuous ride outline across both bridge landings",()=>{
  for(const dir of [1,-1]){
    const st=spawn("volcano",dir),replay=[],length=plan(st.name,dir).length;
    for(let metres=0;metres<length;metres+=10){
      replay.push([metres/10,st.edge,st.s,dir,10,metres]);
      travel(st,10);
    }
    const {route,paths}=riddenPath(replay);
    assert.equal(paths.length,1);
    assert.equal(paths[0].length,replay.length);
    assert.equal(route.length,96);
    const sum={route,astraMap:true};
    for(const device of ["Astra for Mac","InFlite · Astra"]){
      const ride={id:"island",start:Date.UTC(2025,0,1),sport:"ride",indoor:true,device,sum};
      assert.deepEqual(cleanAct(ride).sum,sum);
    }
  }
});
