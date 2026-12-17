import test from "node:test";
import assert from "node:assert/strict";
import {cyclingRig} from "../../../fitness/alpine-scene.js";

const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test("Reused arm and leg matrices keep their thickness, handedness and bend plane as the rider moves",()=>{
  const palette=new Float32Array(15*16),cockpit=new Float32Array(4);
  for(const build of [0,1,2])for(let k=0;k<24;k++){
    const angle=k*Math.PI/12,stand=(1-Math.cos(angle))/2;
    const pose={angle,rpm:88,stand,greeting:k===2?-1:0,signal:k===19?1:0};
    const style={stature:build,build,parts:{crank:165+5*build}};
    const width=[1,.91,1.115][build];
    cyclingRig(pose,style,k%7,{steer:.14*Math.sin(angle)},palette,cockpit);
    for(const joint of [2,3,5,6,8,9,11,12]){
      const col=c=>palette.subarray(joint*16+4*c,joint*16+4*c+3);
      const x=col(0),y=col(1),z=col(2);
      // Local Y points up the limb. Cloth and skin share the same
      // lateral axis, including through a one-handed signal.
      near(Math.hypot(...x),width);
      near(Math.hypot(...z),width);
      near(dot(x,y),0);near(dot(x,z),0);near(dot(y,z),0);
      near(z[0],0);
      assert(y[1]*z[2]-y[2]*z[1]>0);
      assert(x[0]>0);
      assert.equal(palette[joint*16+15],1);
    }
  }
});
