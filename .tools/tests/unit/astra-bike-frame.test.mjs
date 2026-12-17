import test from "node:test";
import assert from "node:assert/strict";
import {bikeFrame} from "../../../fitness/alpine-scene.js";

test("Each rider keeps an independent tilted frame after steering on a graded road",()=>{
  const dot=(a,b)=>a.reduce((sum,n,i)=>sum+n*b[i],0);
  const near=(a,b)=>assert(Math.abs(a-b)<1e-12,`${a} != ${b}`);
  const pose={angle:.8,stand:.4,rpm:90,lean:.23,bank:-.04,curvature:.014};
  const frames=[];
  for(const dir of [1,-1])for(const yaw of [0,.082,-.13])for(const grade of [-.18,0,.24]){
    const road={fx:.6*dir,fz:.8*dir,grade,bend:.025};
    const frame=bikeFrame(road,{...pose,yaw},12,true);
    frames.push({frame,road,yaw});
  }
  // Contacts are computed for the whole group before any rider's shadow.
  // A shared scratch array would make earlier riders inherit the last pose.
  for(const {frame:{basis,normal,steer},road,yaw} of frames){
    const right=basis.slice(0,3),up=basis.slice(3,6),along=basis.slice(6);
    const side=[-road.fz,0,road.fx],tilt=pose.lean+pose.bank;
    near(dot(normal,normal),1);
    near(dot(normal,along),0);
    near(dot(side,along),Math.sin(yaw));
    near(along[1],road.grade*Math.cos(yaw)/Math.hypot(1,road.grade));
    near(dot(normal,right),-Math.sin(tilt));
    near(dot(normal,up),Math.cos(tilt));
    near(dot(side,right),Math.cos(yaw)*Math.cos(tilt));
    near(dot(right,up),0);
    near(steer,Math.atan(1.01*(road.bend+pose.curvature)));
  }
});
