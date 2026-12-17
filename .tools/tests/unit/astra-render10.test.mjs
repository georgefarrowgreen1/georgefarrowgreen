import test from "node:test";
import assert from "node:assert/strict";
import {bikeParts,partChoices,rearTeeth,TAU} from "../../../fitness/alpine-course.js";
import {bikeGeometry,chainPath,cyclingRig,elbowCue,riderGeometry} from "../../../fitness/alpine-scene.js";

const near=(a,b,tol=.000002)=>assert(Math.abs(a-b)<=tol,`${a} != ${b}`);
const point=(bones,i)=>bones.slice(16*i+12,16*i+15);
const ride={angle:1.2,stand:0,rpm:92};

test("Configured cranks, stem and frame keep shoes and hands attached in the garage and the moving group",()=>{
  const bones=new Float32Array(240),fit=new Float32Array(4);
  for(const [size,stem,crank] of [[48,80,160],[54,100,172.5],[60,130,175]]){
    const parts=bikeParts({size,stem,crank});
    for(let n=0;n<16;n++)for(const stand of [0,.6,1]){
      const angle=n*TAU/16,steer=.17*Math.sin(angle),pose={...ride,stand,angle};
      const rig=cyclingRig(pose,{},0,{steer,parts},bones,fit);
      assert.deepEqual(cyclingRig(pose,{parts},0,{steer}),rig);
      near(fit[1],(size-54)*.003+(stem-100)*.001);
      near(fit[3],(size-54)*.006);
      for(const side of [-1,1]){
        const foot=point(rig,side>0?13:7),hand=point(rig,side>0?10:4);
        near(foot[1],.277-side*.001*crank*Math.sin(angle));
        near(foot[2],side*.001*crank*Math.cos(angle));
        near(hand[0],side*.201*Math.cos(steer)+(.18+fit[1])*Math.sin(steer));
        near(hand[1],.89+fit[3]);
        near(hand[2],.42+(.18+fit[1])*Math.cos(steer)-side*.201*Math.sin(steer));
      }
    }
  }
  const drops={tuck:-.115};
  const held=cyclingRig({...ride,brace:1},{},0,drops);
  const free=cyclingRig(ride,{},0,drops);
  for(const i of [4,10])near(point(held,i)[2]-point(free,i)[2],.042);
  assert.deepEqual(cyclingRig({...ride,brace:1},{},0,{...drops,reduced:true}),
    cyclingRig(ride,{},0,{...drops,reduced:true}));
});

test("Club pull ends with two one-sided elbow flicks while both hands stay on the hoods",()=>{
  const base=cyclingRig(ride);
  for(const gestureSide of [-1,1]){
    const rider={gesture:"peel",gestureSide};
    const elbow=gestureSide>0?9:3;
    for(const [gesturePhase,amount] of [[0,0],[.24,1],[.44,0],[.66,.78],[1,0]]){
      rider.gesturePhase=gesturePhase;
      near(elbowCue(rider),amount*gestureSide);
      near(elbowCue(rider,3),0);
      near(elbowCue(rider,0,true),0);
      const moving=cyclingRig(ride,{},0,{rider});
      for(const joint of [0,1,4,10,12-elbow,7,13])assert.deepEqual(point(moving,joint),point(base,joint));
      const travel=(point(moving,elbow)[0]-point(base,elbow)[0])*gestureSide;
      if(amount)assert(travel>.05&&travel<.1);
      else near(travel,0);
    }
  }
});

test("The chain stays tangent and holds its length across every cassette, ring and fractional shift",()=>{
  const guide=new Float32Array(32);
  for(const ring of partChoices.ring)for(const teeth of partChoices.cassettes){
    const parts={ring,large:teeth[0],small:teeth[11]};
    let length;
    for(let step=0;step<=88;step++){
      const gear=1+step/8,q=chainPath(gear,parts,guide);
      assert.equal(q,guide);
      near(q[3],ring*.0127/TAU);
      near(q[15],rearTeeth(gear,parts)*.002);
      near(q[12],.025+(gear-1)*.0033);
      near(q[4],q[12]);near(q[8],q[12]);
      near(Math.hypot(q[5]-q[9],q[6]-q[10]),Math.hypot(.065,.066));
      for(let i=0;i<16;i+=4){
        const j=(i+4)%16,angle=q[16+i]+q[17+i];
        assert(q[i+3]*q[17+i]>0&&Math.abs(q[17+i])<Math.PI*1.4);
        near((q[j+1]-q[i+1])*Math.cos(angle)+(q[j+2]-q[i+2])*Math.sin(angle),q[i+3]-q[j+3]);
        near(Math.cos(angle),Math.cos(q[16+j]));near(Math.sin(angle),Math.sin(q[16+j]));
        if(j)near(q[18+j],q[18+i]+q[i+3]*q[17+i]+q[19+i]);
      }
      const run=q[30]+q[15]*q[29]+q[31];
      length??=run;
      near(run,length);
    }
  }
});

test("The WebGL stream packs four vec3 attributes without iterating the input vectors or duplicating triangle indices",()=>{
  const mesh=bikeGeometry(true,true);
  const start=mesh.data.length/12,offset=mesh.index.length;
  const p=[.18,.4,-.05],n=[0,0,-1],c=[-2,.375,.625];
  let iterators=0;
  for(const a of [p,n,c])a[Symbol.iterator]=function(){
    iterators++;
    return Array.prototype.values.call(this);
  };
  mesh.vertex(p,n,c,4,-1,39);
  assert.deepEqual(mesh.data.slice(-12),[.18,.4,-.05,0,0,-1,-2,.375,.625,4,-1,39]);
  assert.deepEqual(mesh.index.slice(offset),[start]);
  // A four-sided tube contributes two vertices per station but builds
  // its own eight triangles. The unindexed scenery after a grid contributes none.
  mesh.tube([0,0,0],[0,1,0],.01,.02,c,4);
  assert.equal(mesh.index.length,offset+1+8*3);
  assert.equal(mesh.data.length,12*(start+1+10));
  assert.deepEqual(mesh.data.slice(-6),[-2,.375,.625,0,0,0]);
  mesh.gridCount=mesh.data.length/12;
  mesh.vertex(p,n,c);
  assert.equal(mesh.index.length,offset+1+8*3);
  assert.deepEqual(mesh.data.slice(-12),[.18,.4,-.05,0,0,-1,-2,.375,.625,0,0,0]);
  assert.equal(iterators,0);
});

test("Chase meshes retain articulated hardware and full finger contact within the ride triangle budget",()=>{
  const bike=bikeGeometry(false,true),body=riderGeometry(false,true);
  const triangles=(bike.index.length+body.index.length)/3;
  assert(triangles<48000); // The garage mesh exceeded 64k per nearby rider.
  const groups=new Set(),arcs=new Set(),hands=new Set();
  let levers=0;
  for(const mesh of [bike,body]){
    assert(mesh.data.every(Number.isFinite));
    assert(mesh.data.length/12<65536&&mesh.index.every(i=>i>=0&&i<mesh.data.length/12));
    for(let i=0;i<mesh.data.length;i+=12){
      const part=mesh.data[i+11],u=mesh.data[i+9];
      if(mesh===bike){
        groups.add(part);
        if(part===36)arcs.add(u);
        if(part===51&&u<0)levers++;
      }else if((u===4||u===10)&&mesh.data[i+10]!==0)hands.add(u);
    }
  }
  assert.deepEqual([...hands],[4,10]);
  assert.deepEqual([...arcs],[0,1,2,3,4]);
  assert(levers>0);
  for(const id of [35,36,37,38,39,53,54,55,56,57,58,59,60])assert(groups.has(id));
});
