import test from "node:test";
import assert from "node:assert/strict";
import {at,IMPORTED,installCourse,roadGap,roadId,roadPick,roads,spawn,travel,turnBearing,VOLCANO,volcano} from "../../../fitness/alpine-course.js";
import {cameraPose} from "../../../fitness/alpine-scene.js";

test("The island joins both banks without a hairpin, a private-road alias or a lost wheel",t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Fixture",line:[[0,10,0],[500,10,0]]});
  assert.equal(roadId(0,3),VOLCANO);
  assert.equal(roadPick(VOLCANO),3);
  for(const dir of [-1,1]){
    const edge=dir===1?7:1;
    const rider={...spawn("free",dir),edge,s:dir===1?roads[edge].length-4:4,pick:3};
    const bearing=turnBearing(rider,3);
    assert(Math.abs(bearing)<Math.PI/2&&Math.abs(bearing)>.6);
    const wheel=travel({...rider},6);
    assert.equal(wheel.edge,VOLCANO);
    assert.equal(roadGap(rider,wheel),6);
    assert.equal(roadGap({...rider,pick:0},wheel),null);
    assert.equal(roadGap(wheel,{...wheel,edge:IMPORTED,s:1}),null);
  }
});

test("The straight tunnel stays centred in the terrain cut, including at both collars",()=>{
  const [start,end]=volcano.tunnel;
  const centre=at({edge:VOLCANO,dir:1,s:(start+end)/2});
  for(let s=start;s<=end;s+=2){
    const q=at({edge:VOLCANO,dir:1,s}),x=q.x-centre.x,z=q.z-centre.z;
    assert(Math.abs(z*centre.fx-x*centre.fz)<.1);
    assert(Math.abs(q.y-centre.y-(x*centre.fx+z*centre.fz)*centre.grade)<.1);
  }
});

test("Live, replay and aerial cameras clear the lava tunnel in either direction and recover their height",()=>{
  const [start,end]=volcano.tunnel;
  for(const dir of [1,-1])for(const portrait of [true,false])for(const camera of ["wide","aerial","heli","roadside"]){
    const st={...spawn("volcano",dir),speed:24,camera,lane:1.45,pose:{angle:0,rpm:85}};
    let frame;
    for(let i=-150;i<=end-start+200;i+=2){
      st.s=dir===1?start+i:end-i;
      const p=at(st);
      frame=cameraPose(st,p,frame?.rig,2/st.speed,portrait,false);
      if(i<0||i>end-start)continue;
      const [x,y,z]=frame.eye;
      const across=(z-p.z)*p.fx-(x-p.x)*p.fz;
      const above=y-p.y-((x-p.x)*p.fx+(z-p.z)*p.fz)*p.grade;
      assert(Math.hypot(across,Math.max(0,above-2.4))<5.55&&above>0,"camera clipped at "+st.s);
    }
    assert.equal(st.camera,camera);
    if(camera==="heli"||camera==="aerial")assert(frame.rig.high>14);
  }
});
