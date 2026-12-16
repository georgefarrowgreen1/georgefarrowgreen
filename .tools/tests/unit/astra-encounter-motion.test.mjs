import test from "node:test";
import assert from "node:assert/strict";
import {spawn,installCourse,riderPose} from "../../../fitness/alpine-course.js";
import {cyclingRig,packRoadContacts,renderRanges,riderGeometry} from "../../../fitness/alpine-scene.js";
import {contactLimit} from "../../../fitness/alpine-light.js";
import {roadLift} from "../../../fitness/alpine-land.js";

function straight(t){
  installCourse({name:"Promenade",line:Array.from({length:100},(_,i)=>[0,0,-10*i])});
  t.after(()=>installCourse(null));
  return {...spawn("imported"),ambient:true,s:112,speed:8,lane:1.5,gesturePhase:.5};
}
const start=()=>({angle:0,rpm:86,spin:0,stand:0,tuck:0,routine:0});
const animate=(pose,r,frames=60,dt=1/60,reduced=false)=>{
  for(let i=0;i<frames;i++)riderPose(pose,dt,r,reduced,86,true,175);
  return cyclingRig(pose,{},0,{speed:r.speed,reduced});
};
const point=(rig,j,y=0,z=0)=>[0,1,2].map(axis=>rig[j*16+12+axis]+y*rig[j*16+4+axis]+z*rig[j*16+8+axis]);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const attached=(a,b)=>assert(distance(a,b)<1e-6);

test("Road greetings open a glove, distinct from the lower arm of a turn or hazard",t=>{
  const r=straight(t),neutral=animate(start(),r);
  for(const side of [-1,1]){
    const hand=side<0?4:10;
    const wave=animate(start(),{...r,gesture:"wave",gestureSide:side});
    const turn=animate(start(),{...r,gesture:side<0?"left":"right"});
    assert(point(wave,hand)[1]>point(wave,hand-2)[1]+.09);
    assert(point(wave,hand)[1]>point(turn,hand)[1]+.2);
    assert(side*point(turn,hand)[0]>.68);
    attached(point(wave,14-hand),point(neutral,14-hand));
    attached(point(wave,hand-1,-.29),point(wave,hand));
    for(const j of [7,13,14])attached(point(wave,j),point(neutral,j));
    assert(wave[16*hand+1]*side>.96,"Extended fingers point up");
  }
  const hazard=animate(start(),{...r,gesture:"hazard"});
  assert(point(hazard,10)[1]<point(neutral,10)[1]-.06);
  const {data}=riderGeometry();
  const hands=[0,0];
  for(let i=0;i<data.length;i+=12){
    const joint=data[i+9];
    if((joint===4||joint===10)&&Math.abs(data[i+10])>.08)hands[joint===4?0:1]++;
  }
  assert(hands.every(n=>n>=28),"All four fingers have extended positions on each hand");
});

test("Club changes and overtaking checks leave the wheels and opposing grip alone",t=>{
  const r=straight(t),base=animate(start(),r);
  for(const side of [-1,1]){
    for(const change of [{gesture:"look",gestureSide:side},{club:"club:1-4",glance:side}]){
      const rig=animate(start(),{...r,...change});
      assert(rig[24]*side>.95);
      assert((point(rig,2)[2]-point(rig,8)[2])*side>.03);
      for(const j of [0,4,7,10,13])attached(point(rig,j),point(base,j));
    }
    const hand=side<0?4:10;
    const shift=animate(start(),{...r,gesture:"shift",gestureSide:side});
    assert(Math.abs(point(shift,hand)[0])<.13);
    assert(point(shift,1)[1]>point(base,1)[1]+.02);
    attached(point(shift,14-hand),point(base,14-hand));
  }
});

test("A three-second arrival into a shared drink matches its observer, then yields to braking",t=>{
  const r={...straight(t),gesture:"drink"},p=start();
  for(let i=0;i<=180;i++){
    r.gesturePhase=i/348;
    animate(p,r,1);
  }
  const live=cyclingRig(p),joined=animate(start(),r,1);
  assert.equal(p.bottle,1);
  for(const rig of [live,joined]){
    attached(point(rig,14,.11),point(rig,1,-.052,.101));
    attached(point(rig,10),point(rig,14,.061));
  }
  let previous=point(live,14);
  for(let i=0;i<61;i++){
    const rig=animate(p,{...r,brake:true},1),next=point(rig,14);
    assert(distance(previous,next)<.065);
    previous=next;
  }
  attached(previous,point(cyclingRig(start()),14));
  // The same club seen on two devices must never trigger two autonomous
  // drinks just because a local idle timer passed the old threshold.
  const idle={...start(),routine:77};
  animate(idle,{...r,gesture:undefined,gesturePhase:0},270);
  assert.equal(idle.bottle,0);
});

test("Gestures use riding time, keep both wrists down when motion is reduced and never affect friends",t=>{
  const r=straight(t),base=animate(start(),r);
  for(const gesture of ["wave","look","shift","drink","left","right","hazard"]){
    const cue={...r,gesture};
    for(const rig of [animate(start(),cue,60,1/60,true),animate(start(),{...cue,ambient:false}),animate(start(),{...cue,brake:true})]){
      for(const j of [4,10,14])attached(point(rig,j),point(base,j));
    }
  }
  const a=start(),b=start();
  animate(a,{...r,gesture:"wave",angle:.23},30,1/30);
  animate(b,{...r,gesture:"wave",angle:1.23},120,1/120);
  assert(Math.abs(a.greeting-b.greeting)<1e-7);
  assert(Math.abs(a.breath-b.breath)>.9,"Bunch breaths should be staggered");
  const before=cyclingRig(a);
  const after=animate(a,{...r,gesture:"wave",gesturePhase:.8},5,0);
  attached(point(before,4),point(after,4));
});

test("One bounded pass anchors both tyre patches to the steered road plane and wets only exposed lamps",()=>{
  const p={x:7,y:21,z:-3,fx:0,fz:-1,bend:.025,grade:.09};
  const r={pose:{...start(),yaw:.12,lean:.24},edge:10,s:2120,speed:8};
  const rider={r,p,depth:6,lane:1.4,opacity:.67};
  const range=renderRanges("cinematic",0);
  const buffer=new Float32Array(contactLimit*12);
  const list=[{...rider,depth:0},{...rider,r:{...r,ghost:true}},{...rider,opacity:0},rider,
    {...rider,r:{...r,s:2360}},{...rider,depth:range.shade+1}];
  assert.equal(packRoadContacts(buffer,list,range,{damp:.83},false),2);
  assert(buffer.every(Number.isFinite));
  assert(distance([...buffer.slice(0,3)],[8.4,21+roadLift(10)+.006,-3])<1e-6);
  assert(Math.abs(buffer[3]-.67)<1e-6);
  const dot=buffer[4]*buffer[8]+buffer[5]*buffer[9]+buffer[6]*buffer[10];
  assert(Math.abs(dot)<1e-6&&buffer[4]>.1,"Yaw steers the contact axis within the grade");
  assert(Math.abs(buffer[11]-Math.sin(.24))<1e-6);
  assert(buffer[7]>.8&&buffer[19]===0,"Covered lamps have no wet streak");
  for(const weather of [{},{wet:.8,ice:1},{wet:.5,damp:0}]){
    packRoadContacts(buffer,[rider],range,weather,false);
    assert.equal(buffer[7],0);
  }
  assert.equal(packRoadContacts(buffer,Array(32).fill(rider),renderRanges("cinematic",2),{wet:.8},false),contactLimit);
  assert.equal(buffer[7],0,"Contact under GPU pressure stays, while reflections fade");
});
