import assert from "node:assert/strict";
import test from "node:test";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {rideScreen} from "../../../fitness/astra-club.js";
import {spawn,installCourse,roads,riderPhysics} from "../../../fitness/alpine-course.js";
import {guideRide,timePlan} from "../../../fitness/astra-return.js";

const guide={minutes:48,budget:60,options:[{pick:0,minutes:39},{pick:3,minutes:48}]};
const start={...spawn("lake"),edge:3,s:2600,pick:3,metres:2600,seconds:300,speed:8,homeGuide:guide};
const screen=(state={},opts={})=>rideScreen({...start,...state},{pwr:201},{turns:true,mode:"solo",...opts});
async function setup(t){
  const {sql,env}=await fixture();
  t.after(()=>sql.close());
  const send=(params,owner="alex-internal")=>astra(env,owner,{op:"companion",...params});
  const {id}=await send({action:"open",data:screen()});
  const update=data=>send({action:"update",id,data});
  const read=async()=> (await send({action:"read",paths:4})).data;
  return {send,read,update};
}
test("Companion shares only public exit minutes with this rider and clears stale estimates",async t=>{
  const {read,send,update}=await setup(t);
  const extra={...guide,watts:250,name:"Private ride",options:guide.options.map(o=>({...o,gain:500,location:[1,2]}))};
  const frame=screen({homeGuide:extra},{mode:"friends"});
  assert.deepEqual(frame.homeGuide,guide);
  await update({...frame,homeGuide:extra});
  assert.deepEqual((await read()).homeGuide,guide);
  for(const mode of ["pace","partner","race","twin"]){
    await update(screen({},{mode}));
    assert.deepEqual((await read()).homeGuide,guide);
  }
  assert.equal((await send({action:"read"})).data.homeGuide,undefined);
  assert.deepEqual(await send({action:"read",paths:4},"maya-internal"),{});
  const reversed={minutes:3,budget:-1,options:[]};
  await update(screen({dir:-1,homeGuide:reversed}));
  assert.deepEqual((await read()).homeGuide,reversed);
  await update(screen({homeGuide:null}));
  assert.equal((await read()).homeGuide,undefined);
});
test("Companion rejects malformed or ambiguous return estimates without losing a valid frame",async t=>{
  const {read,update}=await setup(t);
  const exit=guide.options[0];
  for(const invalid of [{minutes:0},{minutes:1441},{budget:1.2},{budget:-1441},{budget:"1"},
    {options:"private"},{options:[null]},{options:[exit,exit]},{options:[{pick:4,minutes:3}]},
    {options:[{pick:0,minutes:0}]},{options:Array(5).fill(exit)}]){
    await assert.rejects(update({...screen(),homeGuide:{...guide,...invalid}}),{status:400});
  }
  // A pre-island ride screen has no fourth branch here, even in reverse.
  const reversed=screen({edge:1,pick:0,dir:-1});
  await assert.rejects(update({...reversed,volcano:false}),{status:400});
  assert.deepEqual((await read()).homeGuide,guide);
});
test("A U-turn back to the start clears the phone's outgoing branches and keeps its new ETA",async t=>{
  const {read,update}=await setup(t);
  const st={...spawn("region4"),speed:10,metres:4000,seconds:601,homePlan:timePlan("region4",1,60,200)};
  st.s=roads[st.edge].length-90;
  const ride=guideRide(st,riderPhysics(75,175,"hoods",9));
  const publish=()=>update(rideScreen(st,{pwr:201},{turns:true,mode:"solo"}));
  await publish();
  const outbound=await read();
  assert.equal(outbound.homeGuide.options.length,4);
  assert.equal(outbound.homeGuide.minutes,outbound.homeGuide.options.find(o=>o.pick===outbound.pick).minutes);
  assert(!("homePlan" in outbound));
  st.dir=-1;
  st.name="free";
  ride.update();
  await publish();
  const returning=await read();
  assert.deepEqual(returning.homeGuide.options,[]);
  assert.equal(returning.homeGuide.minutes,st.homeGuide.minutes);
  assert(returning.homeGuide.minutes<outbound.homeGuide.minutes);
});
test("Imported tracks, locked courses and race events never relay a return guide",async t=>{
  const {read,update}=await setup(t);
  installCourse({name:"Private track",loop:false,line:[[0,0,0],[500,0,0],[1000,0,0]]});
  t.after(()=>installCourse(null));
  for(const data of [screen(spawn("imported")),screen({},{turns:false}),screen({},{eventKind:"group"})]){
    assert.equal(data.homeGuide,undefined);
    await update({...data,homeGuide:guide});
    assert.equal((await read()).homeGuide,undefined);
  }
});
