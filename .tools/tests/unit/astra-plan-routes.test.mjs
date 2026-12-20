import test from "node:test";
import assert from "node:assert/strict";
import {planTarget,suggestRoutes} from "../../../fitness/astra-planner.js";
import {routeChoices} from "../../../fitness/astra-deck.js";
import {createTiming} from "../../../fitness/astra-timing.js";
import {riderPhysics} from "../../../fitness/alpine-course.js";
import {WORKOUTS} from "../../../fitness/workouts.js";

const rider={...riderPhysics(75,178),cp:250},timing=createTiming(rider),rows=routeChoices();

test("A planned ride becomes its time and average power",()=>{
  const steady={sport:"ride",name:"Steady",steps:[{secs:3600,from:.7}]};
  assert.deepEqual(planTarget(steady,250),{name:"Steady",minutes:60,watts:175,style:"endurance"});
  const blocks={sport:"ride",name:"Blocks",steps:[{secs:600,from:.5,to:.7},{repeat:2,steps:[{secs:600,from:1},{secs:300,from:.5}]},{secs:600,kind:"free"}]};
  const t=planTarget(blocks,200);
  assert.equal(t.minutes,50);
  assert.equal(t.watts,Math.round((.6*600+1*1200+.5*600+.55*600)/3000*200));
  assert.equal(planTarget({sport:"run",steps:[{secs:3600,from:.7}]},250),null);
  assert.equal(planTarget(steady,null),null);
  assert.equal(planTarget({sport:"ride",steps:[{secs:120,from:1}]},250),null);
});

test("Astra suggests loops that take about the planned time at the planned power",()=>{
  for(const w of WORKOUTS.filter(w=>w.sport==="ride").slice(0,8)){
    const target=planTarget(w,250);
    const fits=suggestRoutes(rows,timing,target);
    assert(fits.length<=3);
    for(const r of fits){
      assert(Math.abs(r.estimate-target.minutes)<=target.minutes*.2,`${w.name}: ${r.name} ${r.estimate}`);
      assert.notEqual(r.id,"free");
    }
    // Ranked by plan fit: the time first, then the roads the session wants.
    for(let i=1;i<fits.length;i++)assert(fits[i].score>=fits[i-1].score);
    for(const r of fits)assert(r.score>=r.off-.2&&r.score<=r.off+.3&&typeof r.reason==="string");
  }
  // Harder riding covers more road in the same time.
  const easy=suggestRoutes(rows,timing,{name:"x",minutes:90,watts:150},1)[0];
  const hard=suggestRoutes(rows,timing,{name:"x",minutes:90,watts:300},1)[0];
  assert(easy&&hard&&hard.length>easy.length);
  assert.deepEqual(suggestRoutes(rows,timing,null),[]);
});
