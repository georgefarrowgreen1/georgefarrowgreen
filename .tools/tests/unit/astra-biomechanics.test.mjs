import test from "node:test";
import assert from "node:assert/strict";
import {cyclingRig} from "../../../fitness/alpine-scene.js";

const point=(rig,i,x=0,y=0,z=0)=>[0,1,2].map(d=>{
  const j=16*i+d;
  return rig[j]*x+rig[j+4]*y+rig[j+8]*z+rig[j+12];
});
function contact(actual,goal){
  const gap=Math.hypot(...goal.map((v,i)=>v-actual[i]));
  assert(gap<.00001,"Joint gap in metres: "+gap);
}
const ride={angle:0,rpm:92,stand:0,tuck:0};
test("Cleats, articulated ankles and wrists remain attached through the full pedal and stance cycle",()=>{
  const bones=new Float32Array(15*16),cockpit=new Float32Array(4);
  for(let k=0;k<36;k++)for(const stand of [0,.46,1])for(const stature of [0,1,2]){
    const angle=k*Math.PI/18;
    const calf=.06+.27*stand;
    const style={stature,saddle:stature,bars:stature,geometry:stature};
    const steer=.14*Math.sin(angle);
    const rig=cyclingRig({...ride,angle,stand},style,0,{steer},bones,cockpit);
    assert.equal(bones,rig);
    assert(rig.every(Number.isFinite));
    for(const d of [-1,1]){
      const i=d<0?2:8;
      for(const j of [i,i+3]){
        contact(point(rig,j,0,-.31),point(rig,j+1));
      }
      contact(point(rig,i+1,0,-.29),point(rig,i+2));
      contact(point(rig,i+4,0,-.29),point(rig,i+5,0,.087,-.094));
      contact(point(rig,i+5),[d*.103,.277-.172*d*Math.sin(angle),.172*d*Math.cos(angle)]);
      const dx=d*.201*cockpit[2],dz=.18+cockpit[1];
      contact(point(rig,i+2),[Math.cos(steer)*dx+Math.sin(steer)*dz,.89+cockpit[3],.42+Math.cos(steer)*dz-Math.sin(steer)*dx]);
      assert(Math.abs(rig[(i+5)*16+6]-Math.sin(calf+.072*d*Math.sin(angle)))<1e-6);
    }
  }
});
test("Stature and saddle position change the seated fit while the feet stay on the same pedals",()=>{
  const seated=cyclingRig(ride);
  const tall=cyclingRig(ride,{stature:2,saddle:2});
  const short=cyclingRig(ride,{stature:1,saddle:1});
  assert(point(tall,1)[1]>point(seated,1)[1]&&point(short,1)[1]<point(seated,1)[1]);
  contact(point(tall,7),point(short,7));
  assert(point(cyclingRig({...ride,stand:1}),0)[1]>point(seated,0)[1]+.075);
  const drops=cyclingRig(ride,{},0,{tuck:-.115});
  const tt=cyclingRig(ride,{},3);
  assert(point(tt,10)[0]<.065);
  assert(point(drops,10)[1]<point(seated,10)[1]-.12);
  assert(point(drops,1)[1]<point(seated,1)[1]-.09);
});
test("One-handed signals override drinking, and reduced motion or a sprint keeps the bottle in its cage",()=>{
  const conditions={speed:7,time:82};
  const still=cyclingRig(ride),sip=cyclingRig(ride,{},0,conditions);
  contact(point(sip,14,0,.11),point(sip,1,0,-.052,.101));
  contact(point(sip,10),point(sip,14,0,.061));
  contact(point(sip,4),point(still,4));
  for(const d of [-1,1]){
    const wave=cyclingRig({...ride,signal:d},{},0,conditions);
    const hand=d>0?10:4;
    assert(point(wave,hand)[0]*d>.65);
    const warn=cyclingRig({...ride,signal:d,hazard:1},{},0,conditions);
    assert(point(warn,hand)[1]<point(wave,hand)[1]-.34);
    contact(point(wave,14),point(still,14));
    contact(point(wave,14-hand),point(still,14-hand));
  }
  const quiet=cyclingRig({...ride,signal:1},{},0,{...conditions,reduced:true});
  const sprint=cyclingRig({...ride,stand:1,load:1},{},0,conditions);
  for(const rig of [quiet,sprint])for(const bone of [4,10,14])contact(point(rig,bone),point(still,bone));
});
