import test from "node:test";
import assert from "node:assert/strict";
import {riddenPath} from "../../../fitness/alpine-land.js";
import {installCourse,IMPORTED} from "../../../fitness/alpine-course.js";
import {summitCourse} from "../../../fitness/astra-expeditions.js";
import {cleanAct} from "../../../functions/_fitness.js";

test("finish shows the ridden 20 metres of Col de Lumière and follows reversals", t=>{
  installCourse(summitCourse(1));
  t.after(()=>installCourse(null));
  const out=[[0,IMPORTED,0,1,0,0],[13,IMPORTED,20,1,1,20]];
  const trail=riddenPath(out);
  assert.ok(Math.max(trail.width,trail.height)<21);
  assert.equal(trail.route.length,4);
  const back=riddenPath([...out,[25,IMPORTED,0,-1,1,40]]);
  assert.deepEqual(back.route,[...trail.route,...trail.route.slice(0,2)]);
  assert.equal(riddenPath([null,out[0],out[0],[1,999,0,1,0,0]]),null);
});

test("the saved outline keeps switchbacks and never connects a relocation", t=>{
  installCourse(summitCourse(1));
  t.after(()=>installCourse(null));
  const full=Array.from({length:2701},(_,i)=>[i,IMPORTED,i*8,1,8,i*8]);
  const {route}=riddenPath(full);
  assert.equal(route.length,96);
  assert.ok(route.every(n=>Number.isInteger(n)&&n>=0&&n<=100));
  const part=full.slice(0,30);
  const jump=[31,IMPORTED,20000,1,8,240];
  assert.deepEqual(riddenPath([...part,jump]),riddenPath(part));
  const moved=riddenPath([...part,jump,[32,IMPORTED,20008,1,8,248]]);
  assert.equal(moved.paths.length,2);
  assert.deepEqual(moved.route,riddenPath(part).route);
});

test("only an explicitly marked indoor Astra ride with a valid outline retains the map flag", ()=>{
  const sum={route:[6,36,94,56],astraMap:true};
  const activity={id:"test",start:Date.UTC(2025,0,1),sport:"ride",indoor:true,device:"Astra for Mac",sum};
  for(const device of ["Astra for Mac","InFlite · Astra"]) assert.deepEqual(cleanAct({...activity,device}).sum,sum);
  for(const override of [{indoor:false},{device:"Other"},{sport:"run"},{sum:{...sum,route:[6,36,94,101]}},{sum:{route:sum.route}}])
    assert.equal(cleanAct({...activity,...override}).sum.astraMap,undefined);
});

test("saved finish map keeps each ridden section, without adding a connecting road",async ()=>{
  const {saveAstraRidden,unpackAstraRidden}=await import("../../../fitness/routes-geometry.js");
  const trail={x:50,z:50,width:100,height:100,paths:[
    [{x:0,z:0},{x:30,z:10},{x:35,z:10}],
    [{x:55,z:85},{x:75,z:75},{x:100,z:100}]
  ]};
  const snap=saveAstraRidden(trail,7);
  assert.deepEqual(unpackAstraRidden(snap),trail);
  const sum={route:[0,0,60,60],astraMap:true,astraRidden:snap};
  const activity={id:"test",start:Date.UTC(2025,0,1),sport:"ride",indoor:true,device:"InFlite · Astra",sum};
  assert.deepEqual(cleanAct(activity).sum,sum);
  assert.equal(cleanAct({...activity,device:"Other"}).sum.astraRidden,undefined);
  assert.equal(cleanAct({...activity,sum:{...sum,astraRidden:{...snap,paths:[[0,0,-1,1000]]}}}).sum.astraRidden,undefined);
  assert(!("native" in saveAstraRidden(trail,null)));
});

test("explicit regroup breaks are respected even for relocations under eight metres",t=>{
  installCourse(summitCourse(1));
  t.after(()=>installCourse(null));
  const route=[[0,IMPORTED,0,1,4,0],[3,IMPORTED,12,1,4,12],
    [3,IMPORTED,17,1,4,12,1.4,0,null,false,true],[6,IMPORTED,29,1,4,24]];
  const snap=riddenPath(route);
  assert.equal(snap.paths.length,2);
  assert(snap.paths.every(p=>p.length===2));
  assert.equal(riddenPath(route.map(row=>row.slice(0,10))).paths.length,1);
});

test("assisted rides retain mileage but cannot earn personal records or course medals",async()=>{
  const {scoreRide,emptyBook}=await import("../../../fitness/astra-expeditions.js");
  const st={metres:5000,ascent:200,seconds:700,joules:70000,attempt:{assisted:true,valid:false,roads:[],peaks:[],finish:700,key:"test",
    climbs:{hill:{seconds:150}},trace:[]}};
  const next=scoreRide(emptyBook(),st);
  assert.equal(next.distance,5000);
  assert.equal(next.records.test,undefined);
  assert.equal(next.climbs?.hill,undefined);
});
