import test from "node:test";
import assert from "node:assert/strict";
import {at,installCourse,pedalStroke,riderPose,spawn} from "../../../fitness/alpine-course.js";
import {cyclingRig} from "../../../fitness/alpine-scene.js";

const pose=()=>({angle:.01,rpm:0,stand:0,spin:0,tuck:0});
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const body=(rig,joint)=>Array.from(rig.slice(16*joint+12,16*joint+15));

test("coasting settles onto level pedals without kicking forward or lifting repeatedly",()=>{
  for(const hz of [30,60,144,240]){
    const p=pose();
    for(let i=0;i<3*hz;i++){
      const before=p.angle;
      pedalStroke(p,1/hz,16,-.1,0,false);
      assert((p.angle-before)*hz<9.25);
    }
    near(p.angle,Math.PI);
    for(const turn of [1.22,1.12,1.27,1.04]){
      pedalStroke(p,2,14,-.08,0,false,0,0,turn);
      near(Math.sin(p.angle),-1);
    }
    pedalStroke(p,3,14,-.08,0,false,0,0,.3);
    near(Math.sin(p.angle),0);
  }
});

test("look through an approaching bend over a crest, keep eyes level and respect reduced motion",t=>{
  t.after(()=>installCourse(null));
  for(const sign of [-1,1]){
    installCourse({name:"Crest",line:[[0,0,0],[0,1,-10],[0,2,-20],[0,3,-30],[0,2,-40],
      [sign*10,1,-40],[sign*20,0,-40],[sign*30,-1,-40],[sign*40,-2,-40]]});
    const st={...spawn("imported"),s:18,speed:14};
    const p=riderPose(pose(),1,st,false,75,true,215);
    near(at(st).bend,0);
    assert(p.gaze*sign>.23&&p.sight>.05);
    const head=cyclingRig(p);
    assert(head[24]*sign>.2);
    st.s=40;
    riderPose(p,2,st,false);
    assert(p.lean*sign>.25);
    assert(cyclingRig(p)[20]*sign<-.08);
    assert(p.rpm<.01,"a replay without cadence can coast");
    riderPose(p,2,st,false,84,true,214);
    near(Math.round(p.rpm),84);
    riderPose(p,.016,st,true);
    assert.equal(p.gaze,0);
    assert.equal(p.sight,0);
    near(cyclingRig(p,{},0,{reduced:true})[20],0);
  }
});

test("sit back before taking weight and brace without moving hands or cleats",()=>{
  const rider={...pose(),angle:1.7,rpm:71};
  const rig=(stand,brace=0)=>cyclingRig({...rider,stand,brace},{},0,{steer:.1});
  const up=rig(1),half=rig(.5),seated=rig(0),braking=rig(0,1);
  const progress=i=>(up[i]-half[i])/(up[i]-seated[i]);
  assert(progress(14)>progress(13));
  assert(braking[14]<seated[14]&&braking[29]>seated[29]);
  for(const joint of [4,7,10,13]){
    for(const r of [up,half,braking])assert.deepEqual(body(r,joint),body(seated,joint));
  }
});
