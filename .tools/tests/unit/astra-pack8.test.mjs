import test from "node:test";
import assert from "node:assert/strict";
import {spawn,lineClear,roadGap,paceGroup} from "../../../fitness/alpine-course.js";
import {field,raceStep} from "../../../fitness/astra-expeditions.js";

const rider=()=>({...spawn("lake"),s:300,lane:1.41,speed:10,seconds:0,metres:0});

test("A boxed-in rider absorbs a slowdown with progressively lighter braking",()=>{
  for(const dt of [.1,.5]){
    const me=rider(),original=structuredClone(me);
    const bunch=field(me,240,4),[lead,chaser]=bunch;
    for(const [i,r] of bunch.entries()){
      const metres=i===0?40:36;
      Object.assign(r,{s:me.s+metres,metres,lane:[0,0,-.94,.94][i],speed:i===0?9:12});
    }
    let brake=1;
    for(let tick=0;tick<1/dt;tick++){
      raceStep(bunch,me,dt,{},6000);
      assert(chaser.brake>0&&chaser.brake<brake);
      brake=chaser.brake;
      assert.equal(chaser.effort,0);
      assert.equal(chaser.cadence,0);
      assert.equal(chaser.joules,0);
      assert(roadGap(chaser,lead)>2);
    }
    assert(chaser.speed<10);
    assert.deepEqual(me,original);
  }
});

test("Riders competing for the same gap reserve only one line, regardless of roster order",()=>{
  const me=rider(),bunch=field(me,240,3);
  for(const [i,r] of bunch.entries()){
    const metres=i===0?40:36;
    Object.assign(r,{s:me.s+metres,metres,lane:[0,-1,1][i]});
  }
  const reversed=structuredClone(bunch).reverse();
  for(const rows of [bunch,reversed])raceStep(rows,me,1,{},6000);
  assert.deepEqual(bunch,reversed.reverse());
  assert(bunch[2].lane-bunch[1].lane>=.76);
  const wheel={lane:1,targetLane:0,gap:.2,closing:0};
  assert(!lineClear(-1,0,[wheel]));
  assert(lineClear(-1,-1.5,[wheel]));
});

test("A leader against the verge can peel off without the next rider chasing their wheel",()=>{
  const me=rider(),bunch=field(me,240,2),[lead,next]=bunch;
  Object.assign(lead,{lane:-3,s:340,metres:40,pull:12});
  Object.assign(next,{lane:-3,s:336.8,metres:36.8});
  for(let tick=0;tick<120;tick++){
    me.seconds+=.1;
    raceStep(bunch,me,.1,{},6000);
    if(tick===15){
      assert(lead.lane>-2.1);
      assert.equal(next.lane,-3);
    }
    assert(Math.abs(roadGap(next,lead))>1.9||Math.abs(next.lane-lead.lane)>.76);
  }
  assert(next.s>lead.s);
});

test("Rotating pacers leave extra room at speed and on wet roads, and hold still at rest",()=>{
  const spread=rows=>rows.at(-1).gap-rows[0].gap;
  const slow=paceGroup({...rider(),speed:5},15,{});
  const fast=paceGroup({...rider(),speed:14},15,{});
  const wet=paceGroup({...rider(),speed:14},15,{damp:1});
  assert(spread(wet)>spread(fast)+.8&&spread(fast)>spread(slow)+.8);
  const anchor=rider(),before=paceGroup(anchor,10,{wind:16,dir:100});
  anchor.speed=0;
  const stopped=paceGroup(anchor,12,{});
  assert.deepEqual(stopped,paceGroup(anchor,20,{}));
  for(const [i,r] of stopped.entries()){
    assert.equal(r.lane,before[i].lane);
    assert.equal(r.gap,before[i].gap);
  }
});
