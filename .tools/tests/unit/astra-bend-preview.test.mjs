import test from "node:test";
import assert from "node:assert/strict";
import {at,bendPreview,earthJunction,installCourse,roads,spawn,travel} from "../../../fitness/alpine-course.js";
import {summits,summitCourse} from "../../../fitness/astra-expeditions.js";
import {passFeatures} from "../../../fitness/alpine-scenery.js";
import {earthCourse} from "../../../fitness/astra-earth.js";
import {regions} from "../../../fitness/astra-earth-data.js";

const near=(a,b)=>assert(Math.abs(a-b)<1e-5,`${a} vs ${b}`);

test("the bend preview counts down to every numbered summit apex in either direction",t=>{
  t.after(()=>installCourse(null));
  for(const i of summits.keys()){
    const r=installCourse(summitCourse(i));
    for(const p of passFeatures(r).turns)for(const dir of [1,-1]){
      const st={...spawn("imported",dir),s:p.s-110*dir,speed:20};
      const before={...st},hint=bendPreview(st);
      assert.equal(hint.direction,p.bend*dir<0?"Left":"Right");
      near(hint.distance,110);
      near(hint.speed,at({...st,s:p.s}).limit);
      assert.deepEqual(st,before);
      travel(st,43);
      near(bendPreview(st).distance,67);
      travel(st,68);
      assert.equal(bendPreview(st),null);
    }
  }
});

test("the cue uses the actual line, road and weather, and never applies the brake",t=>{
  t.after(()=>installCourse(null));
  const apex=passFeatures(installCourse(summitCourse(2))).turns[2];
  const st={...spawn("imported",-1),s:apex.s+80,speed:20};
  const dry=bendPreview(st);
  const wet=bendPreview({...st,conditions:{damp:1}});
  const frost=bendPreview({...st,conditions:{ice:1}});
  assert(frost.speed<wet.speed&&wet.speed<dry.speed);
  assert(bendPreview({...st,surface:"Gravel"}).speed<dry.speed);
  assert(bendPreview({...st,lane:Math.sign(apex.bend)*2}).speed>dry.speed);
  assert.equal(dry.brake,false);
  assert.equal(frost.brake,true);
  travel(st,55);
  assert.equal(bendPreview(st).brake,true);
  assert.equal(st.brake,undefined);
  assert.equal(bendPreview({...st,brake:true}).brake,false);
  assert.equal(bendPreview({...st,speed:dry.speed}).brake,false);
  assert.equal(bendPreview({...st,speed:0}),null);
});

test("junction advice follows selected exits in the world and both approaches on Earth",async t=>{
  t.after(()=>installCourse(null));
  const st={name:"free",edge:0,dir:1,s:roads[0].length-40,speed:20};
  assert.equal(bendPreview({...st,pick:0}),null);
  assert.equal(bendPreview({...st,pick:2}).direction,"Right");
  assert.equal(bendPreview({...st,pick:3}).direction,"Left");
  for(const {id} of regions){
    const road=installCourse(await earthCourse(id));
    for(const dir of [1,-1])for(const exit of road.exits[0].options){
      const start={...spawn("imported",dir),s:exit.s-9*dir,speed:20};
      const j=earthJunction(start),pick=1-j.pick;
      const hint=bendPreview({...start,pick});
      assert.equal(hint.direction,j.angles[pick]>0?"Right":"Left");
      near(hint.distance,9);
      near(hint.speed,Math.sqrt(4.3*12/Math.abs(j.angles[pick])));
    }
  }
});

test("a short out and back warns of its own turnaround while a short loop crosses the seam",t=>{
  t.after(()=>installCourse(null));
  const source={name:"Test",line:[[0,0,0],[5,0,0],[10,0,0]]};
  installCourse(source);
  for(const dir of [1,-1]){
    const hint=bendPreview({...spawn("imported",dir),speed:12});
    assert.equal(hint.direction,"Turnaround");
    assert.equal(hint.brake,true);
    near(hint.distance,10);
  }
  installCourse({...source,loop:true,line:[...source.line,[15,0,0],[20,0,0],[20,0,5],[20,0,10],[20,0,15],[0,0,0]]});
  const start={...spawn("imported"),speed:14};
  const hint=bendPreview(start);
  assert.equal(hint.direction,"Right");
  near(hint.distance,20);
  const before={...start,s:roads[start.edge].length-1};
  near(bendPreview(before).distance,hint.distance+1);
});
