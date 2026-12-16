import test from "node:test";
import assert from "node:assert/strict";
import {installCourse,riderPose,spawn} from "../../../fitness/alpine-course.js";
import {cyclingRig} from "../../../fitness/alpine-scene.js";

const pose=(routine=0)=>({routine,angle:0,rpm:88,spin:0,tuck:0,stand:0});
const point=(rig,i,y=0,z=0)=>[0,1,2].map(d=>rig[i*16+d+12]+y*rig[i*16+d+4]+z*rig[i*16+d+8]);
const gap=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const contact=(a,b)=>assert(gap(a,b)<1e-6,`Contact gap ${gap(a,b)} m`);
function straight(t){
  installCourse({name:"Test straight",line:Array.from({length:40},(_,i)=>[0,0,-10*i])});
  t.after(()=>installCourse(null));
  return {...spawn("imported"),s:50,speed:7};
}

test("Breathing follows effort with a slower recovery at every display rate",t=>{
  const rider=straight(t);
  let reference;
  for(const hz of [30,60,90,120,144]){
    const p=pose();
    for(let i=0;i<4*hz;i++)riderPose(p,1/hz,rider,false,88,true,530);
    const peak=p.ventilation;
    assert(peak>.63&&peak<.64);
    for(let i=0;i<4*hz;i++)riderPose(p,1/hz,rider,false,0,false,0);
    assert(p.ventilation<peak&&p.ventilation>peak*.7);
    reference??=p.breath;
    assert(Math.abs(reference-p.breath)<1e-8);
  }
  const fresh=cyclingRig(pose()),tired=cyclingRig({...pose(),fatigue:1});
  assert(point(tired,1)[1]<point(fresh,1)[1]-.025);
  for(const i of [4,7,10,13])contact(point(fresh,i),point(tired,i));
});

test("Shoulder checks turn the chest without swinging the pelvis or lifting either hand",()=>{
  const still=cyclingRig(pose());
  for(const [routine,d] of [[54.8,1],[111.8,-1]]){
    const p={...pose(routine),ease:1};
    const rig=cyclingRig(p);
    assert(d*rig[24]>.95);
    assert(d*(point(rig,2)[2]-point(rig,8)[2])>.03);
    for(const i of [0,4,7,10,13])contact(point(still,i),point(rig,i));
    const quiet=cyclingRig(p,{},0,{reduced:true});
    assert.equal(quiet[24],0);
  }
  for(const [routine,hand] of [[25,10],[28,4]]){
    const p={...pose(routine),ease:1},rig=cyclingRig(p);
    assert(Math.abs(point(rig,hand)[0])<.13);
    contact(point(rig,14-hand),point(still,14-hand));
    for(const tuck of [-.115,.113])
      contact(point(cyclingRig(p,{},0,{tuck}),hand),point(cyclingRig(pose(),{},0,{tuck}),hand));
  }
});

test("The hand collects the bottle before lifting, then returns it through the same arc on braking",t=>{
  const rider=straight(t),p=pose(77),still=cyclingRig(p);
  const cage=point(still,14);
  let previous=cage;
  for(let i=0;i<6*60;i++){
    rider.brake=i>=5*60;
    riderPose(p,1/60,rider,false,88,true,195);
    const rig=cyclingRig(p,{},0,{speed:7}),bottle=point(rig,14);
    contact(point(rig,4),point(still,4));
    contact(point(rig,9,-.29),point(rig,10));
    assert(point(rig,9)[0]>.1,"Right elbow stays outside the chest");
    assert(gap(bottle,previous)<.065);
    if(gap(bottle,cage)>1e-6)contact(point(rig,10),point(rig,14,.061));
    if(i===5*60-1){
      contact(point(rig,14,.11),point(rig,1,-.052,.101));
      riderPose(p,0,rider,false,88,true,195);
      const paused=cyclingRig(p,{},0,{time:600,speed:7});
      contact(point(paused,14),bottle);
    }
    previous=bottle;
  }
  contact(previous,cage);
  contact(point(cyclingRig(p),10),point(still,10));
});

test("Skip a drink before bends and on unstable approaches, including after reduced motion changes",t=>{
  const rider=straight(t);
  const sample=(changes={},reduced=false,watts=195)=>{
    const p=pose(77);
    const r={...rider,...changes};
    for(let i=0;i<150;i++)riderPose(p,1/30,r,reduced,88,true,watts);
    return p;
  };
  for(const change of [{standing:true},{brake:true},{autoBraking:true},{speed:14},{surface:"Gravel"},{glance:1}])
    assert.equal(sample(change).bottle,0);
  assert.equal(sample({},false,1100).bottle,0);
  assert.equal(sample({},true).bottle,0);
  const p=sample();
  assert.equal(p.bottle,1);
  riderPose(p,1/30,rider,true,88,true,195);
  riderPose(p,1/30,rider,false,88,true,195);
  assert.equal(p.bottle,0);
  installCourse({name:"Corner",line:[[0,0,0],[0,0,-60],[0,0,-80],[10,0,-80],[150,0,-80]]});
  assert.equal(sample().bottle,0);
});

test("A live friend's coasting flag beats slope estimates but never a measured cadence",t=>{
  const rider=straight(t);
  const rpm=(coasting,cadence)=>riderPose(pose(),2,{...rider,coasting},false,cadence).rpm;
  assert(rpm(true)<.01);
  assert(Math.abs(rpm(true,80)-80)<.01);
  installCourse({name:"Descent",line:[[0,10,0],[0,5,-50],[0,0,-100]]});
  rider.speed=12;
  assert(rpm(undefined)<.01);
  assert(rpm(false)>85);
  assert(rpm(false,0)<.01);
});
