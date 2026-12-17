import test from "node:test";
import assert from "node:assert/strict";
import {VOLCANO,volcano,roads,at,installCourse,portal,volcanoBridge} from "../../../fitness/alpine-course.js";
import {terrain,cover,basalt} from "../../../fitness/alpine-land.js";

const point=s=>at({edge:VOLCANO,s,dir:1});
const {x,z,bridges,tunnel}=volcano;

test("Monte Fiamma has an intact crater rim and forested lower slopes",()=>{
  const floor=terrain(x,z);
  assert.equal(basalt(x,z,floor),1);
  assert.equal(cover(x,z,floor)[0],0);
  let woods=0;
  for(let i=0;i<32;i++){
    const u=Math.sin(i*Math.PI/16),v=Math.cos(i*Math.PI/16);
    const rim=terrain(x+u*280,z+v*280);
    assert(rim>floor+130);
    const X=x+u*1150,Z=z+v*1150,h=terrain(X,Z);
    assert(h<floor);
    if(cover(X,Z,h)[0]>.5)woods++;
  }
  assert(woods>8,"trees recolonise the outer slopes");
});

test("The island shelf follows the open road, clears both spans and leaves rock over the bore",()=>{
  for(const p of roads[VOLCANO].points){
    if(p.s<bridges[0][1]||p.s>bridges[1][0]||portal(VOLCANO,p.s))continue;
    assert(Math.abs(terrain(p.x,p.z)-p.y)<1,"misaligned verge at "+p.s);
  }
  for(const [a,b] of bridges){
    for(let s=a+60;s<b-60;s+=21){
      assert(volcanoBridge(s));
      const p=point(s);
      for(const d of [-10,0,10])
        assert(terrain(p.x-d*p.fz,p.z+d*p.fx)<0,"water under bridge at "+s);
    }
  }
  for(let s=tunnel[0]+50;s<tunnel[1]-50;s+=16){
    const p=point(s);
    for(const d of [-6,0,6])
      assert(terrain(p.x-d*p.fz,p.z+d*p.fx)>p.y+20,"exposed tunnel at "+s);
  }
});

test("An imported route through the same coordinates keeps its own landscape",t=>{
  t.after(()=>installCourse(null));
  const height=terrain(x,z);
  installCourse({name:"Test",line:[[x-100,20,z],[x,20,z],[x+100,20,z]]});
  assert(terrain(x,z)<60);
  assert.equal(basalt(x,z,height),0);
  installCourse(null);
  assert.equal(terrain(x,z),height);
});
