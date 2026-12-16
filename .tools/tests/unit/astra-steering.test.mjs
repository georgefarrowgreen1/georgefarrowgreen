import test from "node:test";
import assert from "node:assert/strict";
import { at, riderMotion, riderPose, spawn, travel } from "../../../fitness/alpine-course.js";
import { bikeFrame, cameraPose } from "../../../fitness/alpine-scene.js";

const bike=(dir=1)=>({...spawn("lake",dir),speed:10,lane:1.41});
const seated=()=>({rpm:80,angle:0,spin:0,stand:0,tuck:0});
const close=(a,b,eps=1e-9)=>assert(Math.abs(a-b)<eps,`${a} vs ${b}`);
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);

function changeLine(hz,side=1,dir=1){
  const r=bike(dir),pose=seated(),frames=[];
  for(let i=0;i<=hz*2;i++){
    r.lane=1.41+side*Math.min(.45,1.35*i/hz);
    if(i)travel(r,r.speed/hz);
    frames.push({...riderPose(pose,i?1/hz:0,r,false,80)});
  }
  return frames;
}

test("The bike turns into a line change, countersteers and settles on the requested line",()=>{
  for(const dir of [-1,1])for(const side of [-1,1]){
    const frames=changeLine(60,side,dir),start=frames[10],finish=frames[30],last=frames.at(-1);
    assert(start.yaw*side>.04 && start.bank*side>.08 && start.curvature*side>.02);
    assert(finish.yaw*side>0 && finish.bank*side<0 && finish.curvature*side<0);
    for(let i=1;i<frames.length-1;i++){
      const v=(frames[i+1].line-frames[i-1].line)*30;
      assert((frames[i].line-frames[i-1].line)*side>=-1e-12);
      close(frames[i].yaw,Math.atan2(v,10),.001);
    }
    close(last.line,1.41+.45*side);
    for(const key of ["bank","yaw","curvature"])close(last[key],0,1e-7);
  }
});

test("The same steering path plays at 30 to 144 Hz, including across a pause",()=>{
  const base=changeLine(60);
  for(const hz of [30,90,120,144]){
    const frames=changeLine(hz);
    for(let i=1;i<=12;i++)for(const key of ["line","yaw","curvature","bank"])
      close(frames[i*hz/6][key],base[i*10][key]);
  }
  const pose={...base[10]},r={...bike(),lane:base[10].lineTarget};
  for(let i=0;i<30;i++)riderPose(pose,0,r,false,80);
  for(const key of ["line","yaw","curvature","bank"])close(pose[key],base[10][key]);
});

test("The frame stays tangent on steep roads and steering never rolls the chase camera",()=>{
  const pose=changeLine(60)[10];
  for(const grade of [-.18,.18]){
    const p={fx:.6,fz:-.8,grade,bend:-.015};
    const {basis,normal,steer}=bikeFrame(p,pose,10);
    const right=basis.slice(0,3),up=basis.slice(3,6),along=basis.slice(6);
    for(const v of [right,up,along])close(Math.hypot(...v),1);
    close(dot(right,up),0);close(dot(up,along),0);close(dot(right,along),0);
    close(dot(normal,along),0);
    close(dot(along,[-p.fz,0,p.fx]),Math.sin(pose.yaw));
    close(Math.tan(steer),1.01*(p.bend+pose.curvature));
  }
  const r=bike(),p=at(r);
  for(const portrait of [true,false]){
    const camera=st=>cameraPose(st,p,null,0,portrait,false);
    assert.deepEqual(camera({...r,pose}),camera({...r,lane:pose.line}));
  }
});

test("Half-second recorder jumps are eased, while cuts, U-turns and reconnects reset steering",()=>{
  for(const reset of [{lane:-2},{dir:-1},{opacity:0},{}]){
    const r=bike(),pose=riderPose(seated(),0,r,false);
    r.lane+=.45;
    for(let i=0;i<8;i++)riderPose(pose,1/60,r,false);
    assert(pose.line>1.41 && pose.line<1.46 && pose.yaw>0);
    const next={...r,...reset};
    riderPose(pose,Object.keys(reset).length?1/60:.25,next,false);
    close(pose.line,next.lane);
    for(const key of ["yaw","bank","curvature"])close(pose[key],0);
  }
});

test("Reversing a line command mid-turn transfers weight gradually and returns to the start",()=>{
  const r=bike(),pose=riderPose(seated(),0,r,false);
  let minYaw=0,maxYaw=0;
  for(let i=1;i<=120;i++){
    r.lane=i<=15?1.86:1.41;
    const previous=pose.bank;
    riderPose(pose,1/60,r,false);
    assert(Math.abs(pose.bank-previous)<.06);
    assert(pose.line>=1.41-1e-9 && pose.line<=1.86);
    minYaw=Math.min(minYaw,pose.yaw);
    maxYaw=Math.max(maxYaw,pose.yaw);
  }
  assert(minYaw<-.06 && maxYaw>.06);
  close(pose.line,1.41,1e-6);
  close(pose.bank,0,1e-6);
});

test("When a friend clears overlapping wheels only the drawing moves, with no extra bank in reduced motion",()=>{
  const follow=riderMotion(),r=bike(),other=Object.freeze({...r,id:"test",lane:r.lane});
  const pose=seated(),quiet=seated();
  for(let i=0;i<=12;i++){
    const [peer]=follow([other],i*1000/60,i?r:null);
    riderPose(pose,1/60,peer,false);
    riderPose(quiet,1/60,peer,true);
  }
  assert(pose.bank>0 && pose.line>other.lane && pose.yaw>0);
  close(quiet.bank,0);close(quiet.line,pose.line);close(quiet.yaw,pose.yaw);
  close(other.lane,r.lane);
  const stopped=Object.freeze({...r,speed:0});
  riderPose(pose,1/60,stopped,false);
  for(const key of ["yaw","bank","curvature"])close(pose[key],0);
});
