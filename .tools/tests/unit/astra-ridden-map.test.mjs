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
