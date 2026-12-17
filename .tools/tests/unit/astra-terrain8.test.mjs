import test from "node:test";
import assert from "node:assert/strict";
import {landscape} from "../../../fitness/alpine-scene.js";
import {driftClouds} from "../../../fitness/alpine-light.js";
import {terrain} from "../../../fitness/alpine-land.js";
import {installCourse,windFlow} from "../../../fitness/alpine-course.js";

// Capture exactly the grid attributes transferred to WebGL. The skirt
// draws are independent of the indexed surface.
function tile(x,z,count,sample){
  const grid=[];
  const axis=base=>Array.from({length:count+1},(_,i)=>base+160*i/count);
  const mesh={
    quad(){},
    vertex(p,n,weights,tone,sky,kind){
      grid.push(Float32Array.of(...p,...n,...weights,tone,sky,kind));
    }
  };
  landscape(mesh,axis(x),axis(z),sample);
  assert.equal(grid.length,(count+1)**2);
  assert.equal(mesh.index.length,count*count*6);
  return (i,j)=>grid[j*(count+1)+i];
}

test("Summit samples reuse only their four ridge corners and retain fine relief when the course changes",t=>{
  t.after(()=>installCourse(null));
  const pass=y=>({name:"Test pass",key:"summit5",line:[[0,y,0],[30,y+50,-500],[0,y+80,-1000]]});
  const road=installCourse(pass(1200));
  // Count endpoint reads rather than relying on a wall-clock budget.
  let reads=0;
  const start=road.points[0],height=start.y;
  Object.defineProperty(start,"y",{get(){reads++;return height;}});
  const first=terrain(-110,-80);
  reads=0;
  assert.notEqual(terrain(-103,-73),first);
  assert.equal(reads,0,"no ridge reconstruction within the same 180 m cell");
  const east=terrain(25,-80),south=terrain(25,-250);
  assert.notEqual(east,south);
  assert.equal(terrain(25,-80),east);
  assert.equal(terrain(-110,-80),first);
  installCourse(pass(1450));
  assert(Math.abs(terrain(-110,-80)-first-250)<1e-8,"same grid coordinates on a different pass");
});

test("Moving horizons reuse exact survey points but rebuild erosion and lighting on the new grid",t=>{
  t.after(()=>installCourse(null));
  const pass=y=>({name:"Test pass",key:"summit5",line:[[0,y,0],[30,y+50,-500],[0,y+80,-1000]]});
  const first=installCourse(pass(1200)).points[0],height=first.y;
  let reads=0;
  Object.defineProperty(first,"y",{get(){reads++;return height;}});
  const horizon=axis=>{
    const vertices=[];
    landscape({vertex(...args){vertices.push(args);}},axis,axis);
    return vertices;
  };
  const a=[-768,-384,0,384,768],b=[-384,0,192,384,768];
  const initial=horizon(a),coldReads=reads;
  reads=0;
  assert.deepEqual(horizon(a),initial);
  assert.equal(reads,0,"no new elevation samples for an unchanged grid");
  const shifted=horizon(b);
  assert(reads>0&&reads<coldReads,"only the new row and column need fresh heights");
  installCourse(pass(1200));
  assert.deepEqual(horizon(b),shifted,"warm and cold normals, erosion and materials match");
  installCourse(pass(1450));
  assert.notEqual(horizon(b)[0][0][1],shifted[0][0][1],"a new road owns its own heights");
});

test("Runoff cuts converging gullies without lowering road shoulders, flat valleys or ridges",()=>{
  const center=(height,dist=40)=>tile(-80,-80,40,(x,z)=>({y:height(x,z),dist}))(20,20);
  const gully=(x,z)=>1800+.3*x+.95*Math.abs(z);
  const cut=center(gully);
  assert(cut[1]<1799.9&&cut[1]>gully(-4,0),"water must still be able to flow downhill");
  assert(cut[10]<1,"less skylight in the gully");
  assert.equal(center(gully,14)[1],1800);
  assert.equal(center((x,z)=>gully(x,z)-1720)[1],80);
  assert.equal(center((x,z)=>1800+.3*x-.95*Math.abs(z))[1],1800);
  assert.equal(center((x,z)=>1800+.95*Math.abs(z))[1],1800);
  const plane=center((x,z)=>1800+.3*x+.4*z);
  assert.equal(plane[1],1800);
  assert.equal(plane[10],1);
  assert(Math.abs(plane[4]-1/Math.hypot(.3,1,.4))<1e-6);
});

test("Streamed neighbours share eroded heights, normals and shading on both mesh budgets",()=>{
  const slope=(x,z)=>({dist:40,y:1700+.31*x+.2*z+1.3*Math.abs(x)+.93*Math.abs(z)});
  for(const count of [22,40]){
    const east=tile(0,-160,count,slope),north=tile(-160,0,count,slope);
    const west=tile(-160,-160,count,slope);
    for(let k=0;k<=count;k++){
      assert.deepEqual(east(0,k),west(count,k));
      assert.deepEqual(north(k,0),west(k,count));
      assert(west(count,k).every(Number.isFinite));
    }
    assert(west(count,1)[1]<slope(0,-160+160/count).y);
  }
});

test("Clouds travel the same distance across refresh rates, gusts and texture wraps",()=>{
  const wind=windFlow({dir:270,wind:36});
  function travel(hz){
    const offset=[.999,0];
    for(let i=0;i<6*hz;i++)driftClouds(offset,wind,1/hz);
    return offset;
  }
  const offset=travel(30);
  assert(offset[0]>0&&offset[0]<.01,"crossed the texture repeat");
  assert(Math.abs(offset[0]-travel(144)[0])<1e-12);
  const before=offset[0];
  driftClouds(offset,windFlow({dir:0,wind:18}),.25);
  assert.equal(offset[0],before,"a wind shift does not move the existing shadow sideways");
  assert(offset[1]>0);
});
