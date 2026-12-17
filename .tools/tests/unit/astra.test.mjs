import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra,rideWorld,astraCourses} from "../../../functions/_fit-social.js";
import {summits,summitCourse,ghostAt,scoreRide,beginAttempt,trackAttempt,field,raceStep} from "../../../fitness/astra-expeditions.js";
import {courseList,distanceOf} from "../../../fitness/astra-deck.js";
import {teamTimes} from "../../../fitness/astra-club.js";
import {relayStart} from "../../../fitness/astra-racing.js";
import {director,highlights} from "../../../fitness/astra-tv.js";
import {installCourse,spawn,travel,pedalStroke,advance,riderPhysics} from "../../../fitness/alpine-course.js";

test("Five calibrated climbs, full-course medals and replayable personal bests",t=>{
  t.after(()=>installCourse(null));
  assert.deepEqual(Object.fromEntries(courseList().map(([id])=>[id,Math.round(distanceOf(id))])),astraCourses);
  for(const [i,s] of summits.entries()){
    const r=installCourse(summitCourse(i));
    assert(Math.abs(r.gain/r.length-s.grade)<.00001);
    assert.equal(Math.round(r.peak),s.peak);
    assert.equal(Math.round(r.length),s.length);
    const st=spawn("imported");st.attempt=beginAttempt(st);st.metres=0;
    for(let k=0;k<s.length;k+=40){
      const old=st.s;st.metres+=40;travel(st,40);
      trackAttempt(st.attempt,st,old,1,4,40);
    }
    const book=scoreRide(null,st);
    assert.equal(book.records[s.key].seconds,s.length/10);
    assert.deepEqual(book.peaks,[s.key]);
    const rival=ghostAt(book.records[s.key].trace,111,spawn("imported"),"PB");
    assert.equal(rival.s,1110);
    assert.equal(beginAttempt(travel(spawn("imported"),1)).valid,false);
  }
});
test("A full Monte Astra effort crosses the summit, turns downhill and keeps the finish time",t=>{
  t.after(()=>installCourse(null));
  const road=installCourse(summitCourse(0)),st={...spawn("imported"),metres:0,seconds:0,lane:.7};
  st.attempt=beginAttempt(st);
  const rider=riderPhysics(72,176,"hoods",8,{ftp:260});
  let finish;
  for(let i=0;i<5000;i++){
    const old=st.s,dir=st.dir;
    const metres=advance(st,3,{pwr:dir>0?240:75},rider,0,{wind:14,dir:20,temp:6});
    st.metres+=metres;st.seconds+=3;
    trackAttempt(st.attempt,st,old,dir,3,metres);
    assert(Number.isFinite(st.speed)&&st.speed>=0);
    if(st.dir<0)finish??=st.attempt.finish;
    if(st.metres>road.length*1.85)break;
  }
  assert(finish>3600);assert.equal(st.attempt.finish,finish);
  assert(st.metres>road.length*1.85);
  assert.deepEqual(st.attempt.peaks,["summit0"]);
  assert(st.attempt.trace.every(([time],i,list)=>!i||time>list[i-1][0]));
});
test("Shifts settle while coasting, highlights merge and the director recognises a breakaway",()=>{
  const pose={angle:0,rpm:80,spin:0,tuck:0,stand:0};
  pedalStroke(pose,.1,6,0,80);
  const gear=pose.gear;
  pedalStroke(pose,.1,9,0,80);
  assert(pose.gear>gear&&pose.shift>.9);
  pedalStroke(pose,1,10,0,0,false);
  assert(pose.shift<.001);
  const leader={...travel(spawn("lake"),31),speed:11,label:"Rae"};
  const shot=director(spawn("lake"),[leader],9);
  assert.equal(shot.leader,leader);assert.equal(shot.camera,"heli");
  assert.deepEqual(highlights([[0,0,0,1,2],[20,0,120,1,6]]),[[0,20]]);
  const reel=highlights([[0,0,0,1,2],[32,0,130,1,10],[82,0,530,1,4]]);
  assert(reel.length>=2&&reel.every(([lo,hi],i)=>hi>lo&&(!i||lo>reel[i-1][1])));
});
test("The bunch splits into independent efforts and lanes over a long run",()=>{
  const s={...spawn("lake"),lane:1,seconds:0,metres:0,speed:8};
  const bunch=field(s,215,20);
  for(let i=0;i<360;i++){
    s.metres+=8;s.seconds++;travel(s,8);raceStep(bunch,s,1,{wind:25,dir:40},3300);
  }
  assert(bunch.every(r=>Number.isFinite(r.speed)&&Math.abs(r.lane)<=3.2&&r.reserve>=0));
  assert(new Set(bunch.map(r=>Math.ceil(r.metres))).size>10);
  assert(new Set(bunch.map(r=>r.role)).size===5);
});
const a="maya-internal",b="alex-internal",c="leo-internal";
async function setup(t){
  const f=await fixture();t.after(()=>f.sql.close());
  for(const id of [a,b,c])await f.run(id,"enable");
  const A=(await f.run(a)).me.id,B=(await f.run(b)).me.id;
  await f.run(a,"follow",{id:B});await f.run(b,"approve",{id:A});
  await f.run(b,"follow",{id:A});await f.run(a,"approve",{id:B});
  return {...f,A,B,call:(user,op,args)=>astra(f.env,user,{op,...args})};
}
const pos={op:"join",edge:0,s:10,dir:1,pick:0,speed:10};
test("Events isolate public, private, withdrawn and blocked riders",async t=>{
  const {env,call,sql}=await setup(t);
  const make={kind:"race",scope:"friends",course:"lake",title:"Lake",start:Date.now()};
  const {id}=await call(a,"create",make);
  assert.equal((await call(c,"events")).events.length,0);
  await assert.rejects(call(c,"enter",{id,team:1}));
  await call(b,"enter",{id,team:1});
  const {session}=await rideWorld(env,a,{...pos,room:id});
  assert.equal((await rideWorld(env,b,{op:"list"})).riders.length,0);
  assert.equal((await rideWorld(env,b,{op:"list",room:id})).riders.length,1);
  await rideWorld(env,a,{...pos,op:"move",room:id,session,progress:35});
  assert.equal((await call(a,"results",{id})).rows[0].metres,35);
  await assert.rejects(rideWorld(env,a,{...pos,op:"move",session}));
  await call(b,"exit",{id});await assert.rejects(rideWorld(env,b,{...pos,room:id}));
  await call(a,"cancel",{id});
  await assert.rejects(rideWorld(env,a,{...pos,op:"move",session,room:id}));
  const race=await call(a,"create",{...make,scope:"public"});
  await call(c,"enter",{id:race.id,team:2});
  sql.prepare("INSERT INTO fs_mutes(src,dst) VALUES(?,?)").run(c,a);
  assert.equal((await call(c,"events")).events.length,0);
});
test("Relay handoff waits for the first leg and team results use second finisher",async t=>{
  const {env,call,sql}=await setup(t);
  const {id}=await call(a,"create",{scope:"public",course:"lake",kind:"relay",title:"Duo",start:Date.now()});
  sql.prepare("UPDATE fs_astra_entries SET joined=joined-400000 WHERE event=?").run(id);
  sql.prepare("UPDATE fs_astra_events SET start=start-400000 WHERE id=?").run(id);
  await call(b,"enter",{id,team:1});
  await rideWorld(env,b,{...pos,room:id,progress:500});
  let result=await call(b,"results",{id});
  assert.equal(result.rows[1].metres,0);
  await rideWorld(env,a,{...pos,room:id,progress:10900});
  await rideWorld(env,b,{...pos,room:id,progress:10900});
  result=await call(b,"results",{id});
  assert.equal(teamTimes("relay",result.rows)[0].metres,21800);
  assert(teamTimes("team",result.rows)[0].time>=400000);
});
test("Only consented virtual times and distance splits are available to the chosen audience",async t=>{
  const {call,A}=await setup(t);
  const run={course:"lake",scope:"friends",trace:[[0,0],[32000,21800]]};
  await call(a,"share",run);
  assert.equal((await call(c,"board",{course:"lake"})).times.length,0);
  const item={id:A,course:"lake"};
  assert.deepEqual((await call(b,"ghost",item)).trace,run.trace);
  await assert.rejects(call(c,"ghost",item));
  await assert.rejects(call(a,"share",{...run,trace:[[0,0],[100,21800]]}));
  await call(a,"remove",{course:"lake"});await assert.rejects(call(b,"ghost",item));
});
test("Only opted-in, mutually approved active friends may exchange call setup",async t=>{
  const {env,call,A,B,sql}=await setup(t);
  const voice=async user=>({session:(await rideWorld(env,user,pos)).session,on:true});
  const x=await voice(a),y=await voice(b),z=await voice(c);
  await call(a,"voice",x);await call(c,"voice",z);
  const offer={...x,type:"offer",sdp:"v=0",to:B};
  await assert.rejects(call(a,"signal",offer));
  assert.deepEqual((await call(b,"voice",y)).peers,[A]);
  await call(a,"signal",offer);
  assert.equal((await call(b,"voice",y)).signals[0].id,A);
  await call(a,"signal",offer);
  await rideWorld(env,a,{op:"leave",session:x.session});
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fs_astra_signals").get().n,0);
});

test("A relay reserves exactly two legs per team and reopens a vacated place",async t=>{
  const {call}=await setup(t);
  const {id}=await call(a,"create",{scope:"public",course:"lake",kind:"relay",title:"Duo",start:Date.now()});
  const joins=await Promise.allSettled([b,c].map(rider=>call(rider,"enter",{id,team:1})));
  assert.equal(joins.filter(j=>j.status==="fulfilled").length,1);
  const i=joins.findIndex(j=>j.status==="rejected");
  assert.match(joins[i].reason.message,/Both relay legs/);
  const waiting=[b,c][i],entered=[c,b][i];
  await call(entered,"enter",{id,team:1});
  await call(waiting,"enter",{id,team:2});
  assert.deepEqual((await call(a,"results",{id})).rows.map(r=>r.team).sort(),[1,1,2]);
  await call(waiting,"exit",{id});
  await call(entered,"exit",{id});
  await call(waiting,"enter",{id,team:1});
  assert.equal((await call(waiting,"results",{id})).rows.find(r=>r.mine).team,1);
});

test("Relay riders joining on one clock tick score in handoff order",async t=>{
  const {env,call}=await setup(t);
  const start=Date.now();
  let now=start;
  t.mock.method(Date,"now",()=>now);
  const {id}=await call(a,"create",{scope:"public",course:"lake",kind:"relay",title:"Duo",start});
  await call(b,"enter",{id,team:1});
  now+=400000;
  await rideWorld(env,b,{...pos,room:id,progress:500});
  const first=await call(b,"results",{id});
  assert.equal(first.rows.find(r=>r.mine).metres,0);
  assert(!first.rows[0].mine);
  await rideWorld(env,a,{...pos,room:id,progress:10900});
  await rideWorld(env,b,{...pos,room:id,progress:500});
  assert.equal((await call(b,"results",{id})).rows.find(r=>r.mine).metres,500);
});

test("A private relay start follows the handoff even when the first rider is hidden",async t=>{
  const {env,call,sql}=await setup(t);
  const {id}=await call(a,"create",{scope:"public",course:"lake",kind:"relay",title:"Duo",start:Date.now()});
  await call(b,"enter",{id,team:2});
  await call(c,"enter",{id,team:2});
  sql.prepare("UPDATE fs_astra_events SET start=start-400000 WHERE id=?").run(id);
  sql.prepare("INSERT INTO fs_mutes(src,dst) VALUES(?,?)").run(c,b);
  const read=async user=>(await call(user,"results",{id})).rows;
  const before=await read(c);
  assert.equal(before.filter(r=>r.team===2).length,1);
  assert.equal(before.find(r=>r.mine).relaySlot,"waiting");
  assert.deepEqual(relayStart(before,before.find(r=>r.mine)),{leg:null,message:"Waiting for the first leg"});
  assert.equal((await read(b)).find(r=>r.mine).relaySlot,"first");
  assert.equal((await read(a)).find(r=>r.mine).relaySlot,"first");
  assert((await read(a)).every(r=>r.mine||r.relaySlot==null));
  await rideWorld(env,b,{...pos,room:id,progress:10900});
  const after=await read(c);
  assert.equal(after.filter(r=>r.team===2).length,1);
  assert.equal(after.find(r=>r.mine).relaySlot,"second");
  assert.deepEqual(relayStart(after,after.find(r=>r.mine)),{leg:1,message:""});
  const legacy=[{team:1},{team:1,mine:1}];
  assert.equal(relayStart(legacy,legacy[1]).leg,null);
  legacy[0].finish=400000;
  assert.equal(relayStart(legacy,legacy[1]).leg,1);
});
