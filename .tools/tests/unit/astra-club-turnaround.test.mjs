import test from "node:test";
import assert from "node:assert/strict";
import {airflow,at,installCourse,roadGap,spawn,travel} from "../../../fitness/alpine-course.js";
import {livingRoads} from "../../../fitness/astra-expeditions.js";

for(const dir of [1,-1])test("A club stays joined across a compulsory turnaround in direction "+dir,t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Out and back",line:Array.from({length:101},(_,i)=>[0,0,i*10])});
  const me={...spawn("imported",dir),s:dir>0?950:50,speed:2,lane:1.41};
  const traffic=livingRoads(me,"quiet",{seed:3,epoch:1800000000});
  assert(traffic.join("0-0"));
  const rotation=traffic.rotation;
  function tick(){
    const before={...me};
    travel(me,.2);
    traffic.step(.1,before);
  }
  for(let i=0;i<200&&traffic.shelter.some(r=>r.dir===dir);i++)tick();
  assert.equal(me.dir,dir);
  assert.equal(traffic.partner?.club,"0-0","the last club wheel turned just ahead");
  assert(traffic.shelter.every(r=>r.dir===-dir));
  assert.equal(traffic.join("0-0"),false,"an oncoming club is not newly joinable");
  assert(traffic.approach(traffic.partner)>0);
  assert.equal(roadGap(me,traffic.partner),null);
  assert.equal(airflow(me,at(me),{},traffic.shelter).draft,0);
  for(let i=0;i<200&&me.dir===dir;i++)tick();
  assert.equal(me.dir,-dir);
  assert.equal(traffic.partner?.club,"0-0");
  assert.equal(traffic.rotation,rotation);
  assert(roadGap(me,traffic.partner)!=null);
  me.speed=0;
  for(let i=0;i<60&&traffic.partner;i++)traffic.step(.5);
  assert.equal(traffic.partner,null);
});
