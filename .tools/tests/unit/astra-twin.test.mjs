import test from "node:test";
import assert from "node:assert/strict";
import {twinForms,spawnTwin,stepTwin,twinGap} from "../../../fitness/astra-twin.js";
import {spawn,advance,riderPhysics,tyreContact,travel,airflow,at,installCourse} from "../../../fitness/alpine-course.js";
import {rideMix} from "../../../fitness/alpine-desktop.js";
import {suspension} from "../../../fitness/alpine-scene.js";

const day=86400000,now=Date.UTC(2026,10,17,12);
const recent={sport:"ride",id:"private-record",name:"Home address",start:now-7*day,indoor:true,
  sum:{avgPwr:175,avgCad:78,moving:10800,late20:204,curve:{5:870,120:390,300:300,600:270,1200:255}}};
const older={sport:"ride",start:now-160*day,
  sum:{avgPwr:205,avgCad:94,moving:3600,curve:{5:1080,120:480,300:390,600:360,1200:345}}};
const body=riderPhysics(75,175);
const forms=twinForms([older,recent],275,now);
const rider=()=>({...spawn("lake"),seconds:0,metres:0,lane:1.41,attempt:{valid:true}});
const twin=(me,settings={})=>spawnTwin(me,body,forms,settings);

test("Twin estimates power, durability and weighted cadence from recorded cycling summaries only",()=>{
  const history=[older,recent,{...older,sample:true},{...older,sport:"run"},{...older,start:now+day},
    {...older,sum:{avgPwr:Infinity,curve:{60:2001}}},{...older,sum:{}},null];
  const prior=structuredClone(history);
  assert.deepEqual(twinForms(history,275,now),forms);
  assert.deepEqual(history,prior);
  assert.deepEqual(forms.map(f=>f.key),["recent","latest","best","2026-Q4","2026-Q2"]);
  const [f,latest,best,,past]=forms;
  assert.equal(latest.cp,240);
  assert.equal(f.cp,240);
  assert.equal(f.climb,300);
  assert.equal(f.sprint,870);
  assert.equal(f.cadence,78);
  assert.equal(f.capacity,18000);
  assert(Math.abs(f.fade-.2)<1e-8);
  assert.equal(best.cadence,82);
  assert.equal(best.sprint,1080);
  assert.equal(past.cp,330);
  assert.equal(best.count,2);
  assert.doesNotMatch(JSON.stringify(forms),/private-record|Home address|avgPwr|curve/);
});

test("Short and missing rides give honest, bounded estimates",()=>{
  const [short]=twinForms([{...recent,sum:{avgPwr:180,avgCad:400,curve:{5:2000}}}],250,now);
  assert.equal(short.cp,180);
  assert.equal(short.sprint,2000);
  assert.equal(short.cadence,85);
  const none=twinForms([],235,now);
  const estimate=spawnTwin(rider(),body,none,{twinForm:"missing"});
  assert.equal(estimate.label,"FTP estimate");
  assert.equal(estimate.body.cp,235);
  assert.equal(estimate.form.count,0);
  assert.equal(twinForms(undefined,null,now)[0].label,"Example rider");
});

test("The fitter historical twin wins the same race, without moving its opponent",()=>{
  const me=rider(),initial=structuredClone(me);
  function finish(twinForm){
    const t=twin(me,{twinForm});
    assert.equal(t.body.cp,t.form.cp);
    assert.equal(t.body.psi,body.psi);
    for(let i=0;i<480&&!t.finish;i++)stepTwin(t,me,.5,{},1100);
    assert(t.finish>90&&t.finish<170);
    assert(t.reserve>=0&&t.reserve<t.form.capacity);
    assert(t.effort<=t.form.sprint&&t.effort>t.form.cp);
    return t.finish;
  }
  assert(finish("2026-Q2")<finish("latest"));
  assert.deepEqual(me,initial);
});

test("Twin climbs, coasts, fades with work, and recovers a paused sprint deterministically",()=>{
  const me=rider(),fresh=twin(me),tired=twin(me);
  tired.joules=2*3600*tired.form.cp;
  for(const t of [fresh,tired])stepTwin(t,me,.5,{},5000);
  assert(tired.effort<fresh.effort&&tired.cadence<fresh.cadence);
  const hill={...me,...travel(spawn("bianca"),1200),speed:8};
  const climbing=twin(hill);
  stepTwin(climbing,hill,.5,{},5000);
  assert(climbing.effort>fresh.effort&&climbing.cadence<fresh.cadence);
  hill.dir=-1;hill.speed=15;
  const coasting=twin(hill);
  stepTwin(coasting,hill,.5,{},5000);
  assert.equal(coasting.effort,0);
  assert.equal(coasting.cadence,0);
  fresh.speed=10;
  stepTwin(fresh,me,.5,{},40);
  assert.equal(fresh.effort,fresh.form.sprint);
  const resume=structuredClone(fresh);
  stepTwin(resume,me,10,{},40);
  assert.deepEqual(resume,fresh);
  for(const t of [fresh,resume])stepTwin(t,me,.5,{},40);
  assert.deepEqual(resume,fresh);
});

test("Ride together chases the wheel or waits by braking, without snapping to the rider",()=>{
  const me={...rider(),s:100,speed:9,metres:100};
  const chase=twin(me,{twinPace:"ride"});
  chase.s=94;chase.metres=94;
  stepTwin(chase,me,.1,{},2000);
  assert.equal(chase.targetLane,me.lane);
  assert(chase.s>94&&chase.s<95);
  const waiting=twin(me,{twinPace:"ride"});
  waiting.s=112;waiting.metres=112;waiting.speed=11;
  stepTwin(waiting,me,.1,{},2000);
  assert(waiting.brake&&waiting.speed<11&&waiting.s>112);
  assert.equal(waiting.effort,0);
  assert.equal(twinGap(me,waiting,true),"Twin 13 m ahead");
  assert.equal(twinGap(me,waiting,false),"Twin 14 yd ahead");
  waiting.finish=108.25;
  assert.equal(twinGap(me,waiting,true),"Twin finished first");
  me.attempt.finish=108;
  assert.equal(twinGap(me,waiting,true),"You won by 0.25 s");
});

test("Wheel inertia slows launches independently of system mass and equal equipment removes overrides",()=>{
  const wheel=w=>riderPhysics(75,175,"hoods",9,{wheel:w});
  const shallow=wheel(0),disc=wheel(2);
  assert.equal(shallow.mass,disc.mass);
  assert(shallow.rearInertia<disc.rearInertia);
  const launch=body=>{
    const st={...rider(),speed:4};
    advance(st,.1,{},body,340);
    return st.speed;
  };
  assert(launch(shallow)>launch(disc));
  const standard=riderPhysics(75,175,"hoods",6,{equal:true,frame:4,wheel:2,psi:110});
  assert.deepEqual(standard,body);
});

test("Cobbles reward lower pressure, road sound and fork motion follow tyre vibration",()=>{
  const bike=psi=>riderPhysics(75,175,"hoods",9,{psi});
  const soft=tyreContact(bike(50),"Cobbles"),hard=tyreContact(bike(110),"Cobbles");
  assert(soft.rolling<hard.rolling&&soft.grip>hard.grip);
  assert(tyreContact(body,"Asphalt").rolling<tyreContact(bike(50),"Asphalt").rolling);
  assert(tyreContact(body,"Cobbles",1).grip<tyreContact(body,"Cobbles").grip);
  const state={...spawn("region2"),s:401,speed:10};
  const low={...state,tyreBuzz:soft.buzz},high={...state,tyreBuzz:hard.buzz};
  assert(rideMix(high,{}).cobbles[0]>rideMix(low,{}).cobbles[0]);
  assert(Math.abs(suspension(high,0,false)[0])>Math.abs(suspension(low,0,false)[0]));
  assert.deepEqual(suspension(high,0,true),[0,0]);
});

test("Wet corners leave less grip for braking, and automatic braking loads the front fork",t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Bend",line:[[0,0,0],[0,0,10],[0,0,20],[10,0,20],[20,0,20]]});
  const enter=(wet,brake)=>{
    const st={...spawn("imported"),s:5,speed:18,brake};
    advance(st,.1,{},body,0,{wet});
    return st;
  };
  assert(enter(1,true).speed>enter(0,true).speed);
  const auto=enter(0,false),off={...auto,autoBraking:false};
  assert(auto.autoBraking&&auto.speed<18);
  assert(rideMix(auto,{}).brake[0]>rideMix(off,{}).brake[0]);
  assert(suspension(auto,0,false)[1]<suspension(off,0,false)[1]);
});

test("Draft remains on a steady slope but falls away over a crest",t=>{
  t.after(()=>installCourse(null));
  const slipstream=heights=>{
    const line=[0,5,10,20,40].map((s,i)=>[0,heights[i],s]);
    installCourse({name:"Crest",line});
    const st={...spawn("imported"),s:5,speed:10,lane:1};
    const lead=travel({...st},12);
    return airflow(st,at(st),{},[lead]).draft;
  };
  const flat=slipstream([0,0,0,0,0]);
  assert(flat>0);
  assert(Math.abs(flat-slipstream([0,1,2,4,8]))<1e-8);
  assert(slipstream([0,1,2,0,-4])<flat*.1);
});
