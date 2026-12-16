import test from "node:test";
import assert from "node:assert/strict";
import {at,spawn,roads,travel,roadGap,roadViewGap,riderMotion,riderPose,traffic,
  installCourse,earthJunction,applyEarthChoice} from "../../../fitness/alpine-course.js";
import {earthCourse} from "../../../fitness/astra-earth.js";
import {wheelMix,rideMix} from "../../../fitness/alpine-desktop.js";
import {bikeFrame} from "../../../fitness/alpine-scene.js";
import {metalPacket} from "../../astra-mac/Web/metal.js";

const me=dir=>({...spawn("lake",dir),s:320,speed:10,lane:1.5});
const meeting=(st,gap)=>({...travel({...st},gap),ambient:true,id:"road1",dir:-st.dir,lane:2.4,speed:8,coasting:true});
const pose=()=>({rpm:0,angle:0,spin:0,tuck:0,stand:0});

test("Oncoming riders follow the visible exit without becoming a draft target",()=>{
  for(const dir of [-1,1]){
    const st=me(dir);
    st.s=dir===1?roads[st.edge].length-3:3;
    st.pick=2;
    const oncoming=Object.freeze(meeting(st,8));
    assert.equal(roadGap(st,oncoming),null);
    assert.equal(roadViewGap(st,oncoming),8);
    assert.equal(roadViewGap({...st,pick:1},oncoming),null);
    assert.equal(wheelMix({...st,pick:1},[oncoming]).wheels.length,0);
    assert.equal(metalPacket({...st,pick:1},[oncoming],"day",0,false).actors.length,1);
    assert.equal(roadViewGap(st,{...oncoming,ambient:false}),null);
    assert.equal(roadViewGap(st,{...oncoming,dir}),8);
  }
});

test("On Earth roads, encounter distance follows the selected exit and wraps at the loop seam",async t=>{
  t.after(()=>installCourse(null));
  const route=installCourse(await earthCourse("norfolk"));
  for(const dir of [-1,1]){
    const st=spawn("imported",dir);
    const {distance,id,pick}=earthJunction(st);
    travel(st,distance-4);
    const straight={...st};
    assert(applyEarthChoice(st,id,1-pick));
    const approaching=meeting(st,10);
    assert(Math.abs(roadViewGap(st,approaching)-10)<1e-6);
    assert(Math.abs(roadViewGap(straight,approaching))>100);
    assert(Math.abs(roadViewGap({...st,s:route.length-2},{...approaching,s:3})-5*dir)<1e-6);
  }
});

test("WebGL and Metal face the oncoming cyclist down their lane in either direction",()=>{
  for(const dir of [-1,1]){
    const st=me(dir),other=meeting(st,0);
    const forward=r=>bikeFrame(at(r),pose(),r.speed).basis.slice(6);
    assert.deepEqual(forward(other),forward(st).map(x=>-x));
    const packet=metalPacket(st,[other],"day",0,false);
    assert.equal(packet.actors.length,2);
    const [local,pass]=packet.actors;
    assert(local[0]>1.45&&pass[0]<-2.35);
    assert(Math.abs(Math.abs(pass[3])-Math.PI)<1e-6);
    assert.equal(pass[4],-local[4]);
    assert(!JSON.stringify(packet).includes(other.id));
  }
});

test("Approaching wheels cross on the left, with summed closing velocity and audible freehub",()=>{
  for(const dir of [-1,1]){
    const st=me(dir),mix=d=>wheelMix(st,[meeting(st,d)]);
    const [before,beside,after]=[6,0,-6].map(d=>mix(d).wheels[0]);
    assert(before.pan<0&&beside.pan<before.pan&&after.pan<0);
    assert(mix(0).pass[0]>mix(6).pass[0]&&mix(0).pass[2]<0);
    const closing=(10+8)*6/Math.hypot(6,3.9,1);
    for(const k of ["tyre","hub"]){
      assert(before[k][1]>beside[k][1]&&beside[k][1]>after[k][1]);
      assert(Math.abs(before[k][1]/beside[k][1]-343/(343-closing))<1e-8);
      assert(beside[k][0]>after[k][0]&&after[k][0]>0);
    }
    assert.equal(mix(18).wheels.length,0);
    assert.equal(wheelMix(st,[{...meeting(st,3),opacity:0}]).wheels.length,0);
  }
});

test("Cyclists look over briefly, signal their own turn, and yield without crossing the centre line",()=>{
  const st=me(1),r=meeting(st,8),follow=riderMotion();
  const [approaching]=follow([r],0,st);
  assert(approaching.glance<0);
  assert.equal(riderPose(pose(),1,approaching,true).glance,0);
  const turn={...st,id:"road",ambient:true,edge:0,pick:2,s:roads[0].length-25};
  assert(riderPose(pose(),1,turn,false).signal>.99);
  assert.equal(riderPose(pose(),1,turn,true).signal,0);
  for(const fps of [30,60,120]){
    const predict=riderMotion(),left={...st,lane:-2.4},animated=pose();
    let last;
    for(let frame=0;frame<=fps*3;frame++){
      const time=frame/fps;
      const local=travel({...left},time*10);
      const [rider]=predict([meeting(local,18*(2-time))],time*1000,local);
      riderPose(animated,1/fps,rider,false);
      assert(rider.lane>=.5&&rider.lane<=3.25);
      if(last){
        assert(Math.abs(rider.lane-last.lane)<=1.66/fps);
        assert(last.s>rider.s);
      }
      if(frame===2*fps)assert(Math.abs(animated.line+local.lane)>.77);
      last=rider;
    }
  }
});

test("The same gap in the oncoming lane suppresses the car body and its audio",()=>{
  const st={...me(1),edge:29,s:2460};
  const t=(740*20-29*167-st.s)/10;
  const sound=gap=>rideMix(st,{},[meeting(st,gap)],t).traffic[0];
  assert.equal(traffic(st,t,[meeting(st,2)]),null);
  assert.equal(sound(2),0);
  assert(sound(22)>0&&sound(22)<sound(45));
  assert.equal(sound(45),rideMix(st,{},[],t).traffic[0]);
});
