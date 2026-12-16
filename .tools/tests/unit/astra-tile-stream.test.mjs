import test from "node:test";
import assert from "node:assert/strict";
import {at,fork,installCourse,roads,spawn,travel} from "../../../fitness/alpine-course.js";
import {summitCourse} from "../../../fitness/astra-expeditions.js";
import {cameraPose,streaming,tileAhead,tilePatch} from "../../../fitness/alpine-scene.js";

const cell=x=>Math.floor(x/160);
const key=({x,z})=>cell(x)*100000+cell(z);


function fixture(tiles){
  const previous=globalThis.Worker,jobs=[];
  let worker;
  globalThis.Worker=class {
    constructor(){worker=this;}
    postMessage(job){if(job.key!=null)jobs.push(job);}
    terminate(){this.done=true;}
  };
  try{
    const stream=streaming(tiles,false);
    const finish=()=>{
      assert.equal(jobs.length,1);
      const data=jobs.shift();
      worker.onmessage({data});
      return data;
    };
    return {stream,worker,jobs,finish};
  }finally{
    if(previous)globalThis.Worker=previous;
    else delete globalThis.Worker;
  }
}

test("Predictions follow each chosen road in either direction and cover late turns",()=>{
  for(const dir of [1,-1]){
    const st={...spawn("free"),edge:dir===1?0:2,dir,s:dir===1?roads[0].length-24:24,speed:25};
    for(const [pick] of fork(st).options.entries()){
      const rider={...st,pick},before={...rider},keys=tileAhead(rider).map(t=>t.key);
      assert.deepEqual(keys.slice(0,3),[43.75,96.25,175].map(d=>key(at(travel({...rider},d)))));
      for(const [alt] of fork(st).options.entries())assert(keys.includes(key(at(travel({...st,pick:alt},94)))));
      assert.deepEqual(rider,before);
    }
  }
});

test("A late exit takes priority immediately after one in-flight job, even for tile zero",()=>{
  const {stream,worker,finish,jobs}=fixture(new Map()),st=spawn("free");
  const tile=k=>({key:k,x:0,z:k,d:k});
  stream.prime(st,0,0,at(st),[tile(1),tile(0)],1);
  assert.equal(jobs[0].key,0);
  st.pick=1;
  stream.prime(st,1,0,at(st),[tile(44)],1);
  finish();
  assert.equal(jobs[0].key,44);
  assert.equal(stream.take(44),undefined);
  assert.deepEqual(finish(),stream.take(44));
  assert.equal(stream.take(44),undefined);
  worker.onerror();
  assert(!stream.active&&worker.done);
  finish();
  assert.equal(jobs.length,0);
});

test("Fast switchback descent keeps the visible road ready with a 100 ms landscape worker",t=>{
  const road=installCourse(summitCourse(1)),tiles=new Map();
  const {stream,jobs,finish}=fixture(tiles);
  t.after(()=>{stream.close();installCourse(null);});
  const st={...spawn("imported",-1),s:road.length-20,speed:25};
  let loads=0,misses=0,peak=0,rig,origin,hills=0,busy=0;
  for(let n=0;n<=4800;n++){
    const p=at(st),tx=cell(p.x),tz=cell(p.z);
    const camera=cameraPose(st,p,rig,.05,false,false,8);
    rig=camera.rig;
    const {forward:f,right:r,fy}=camera,lens=fy*9/16;
    const visible=tilePatch(p,f[0],f[2],r[0],r[2],lens);
    for(const [k,row] of tiles)if(Math.abs(row.x-tx)>2||Math.abs(row.z-tz)>2)tiles.delete(k);
    if(jobs.length&&++busy===2){finish();busy=0;}
    const moved=origin?Math.hypot(p.x-origin.x,p.z-origin.z):Infinity;
    stream.prime(st,n*50,moved,p,visible,lens);
    if(!n)while(jobs.length)finish();
    if(moved>620){
      origin=stream.take("hills");
      assert(origin&&Math.hypot(p.x-origin.x,p.z-origin.z)<375);
      hills++;
    }
    let uploads=0;
    for(const row of visible)if(!tiles.has(row.key)){
      const ready=stream.take(row.key);
      if(!ready)misses++;
      tiles.set(row.key,ready||row);
      uploads++;
      loads++;
    }
    if(!uploads){
      const warm=stream.warm(tx,tz);
      if(warm){tiles.set(warm.key,warm);loads++;}
    }
    peak=Math.max(peak,tiles.size);
    travel(st,1.25);
  }
  t.diagnostic(`6 km at 90 km/h, ${loads} uploads, ${hills} horizons, ${misses} synchronous misses, ${peak} peak resident tiles`);
  assert(peak<=25&&loads>30);
  assert.equal(misses,0);
});
