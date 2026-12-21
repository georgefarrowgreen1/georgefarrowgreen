// The core of Astra's renderer: the pieces that can be checked without a GPU.
import test from "node:test";
import assert from "node:assert/strict";
import {frameQuality} from "../../../fitness/alpine-scene.js";
import {postProcess} from "../../../fitness/alpine-post.js";

// A WebGL 2 context that records which texture unit each texture was bound on.
function fakeGL(){
  globalThis.WebGLRenderbuffer??=class WebGLRenderbuffer{};
  const TEXTURE0=0x84C0,binds=[],constants=new Map();
  let active=TEXTURE0;
  const own={
    getExtension:()=>({}),getInternalformatParameter:()=>[4],
    createTexture:()=>({}),createFramebuffer:()=>({}),createVertexArray:()=>({}),createProgram:()=>({}),createShader:()=>({}),
    createRenderbuffer:()=>new WebGLRenderbuffer(),
    getShaderParameter:()=>true,getProgramParameter:()=>true,getUniformLocation:(program,name)=>({name}),
    isEnabled:()=>false,
    activeTexture(unit){active=unit;},
    bindTexture(){binds.push(active-TEXTURE0);}
  };
  const gl=new Proxy(own,{get(target,key){
    if(key in target)return target[key];
    if(typeof key!=="string")return undefined;
    const unit=key.match(/^TEXTURE(\d+)$/);
    if(unit)return TEXTURE0+Number(unit[1]);
    if(/^[A-Z][A-Z0-9_]*$/.test(key)){
      if(!constants.has(key))constants.set(key,0x9000+constants.size);
      return constants.get(key);
    }
    return ()=>{};
  }});
  return {gl,binds};
}

test("WebGL post-processing keeps its textures off the scene's sampler units",()=>{
  // The renderer leaves unit 3 (the skyline that lakes, wet roads and paint reflect) active after
  // uploading it. Targets made on the active unit took the skyline's place under its sampler.
  for(const economy of [false,true]){
    const {gl,binds}=fakeGL();
    const post=postProcess(gl,economy);
    assert.equal(post.hdr,!economy);
    gl.activeTexture(gl.TEXTURE3);
    post.begin(640,360);
    post.finish({lens:[1.1,2]},{});
    gl.activeTexture(gl.TEXTURE3);
    post.begin(582,327);           // a step of dynamic resolution
    post.finish({lens:[1.1,2],glow:[1,.9,.8]},{});
    assert(binds.length>=2,"targets were made");
    assert.deepEqual(binds.filter(unit=>unit<8),[],economy?"software path":"full path");
  }
});

// A display that keeps time up to `capacity` of full size and misses every other slot above it.
function ride(quality,{hz=60,capacity,seconds,ceiling=1,from=0}){
  const budget=1000/hz,log={changes:0,late:0,stressed:0,sizes:new Set(),size:1};
  let size=1;
  for(let t=0;t<seconds*1000;){
    const ms=size>capacity?2*budget:budget;
    t+=ms;
    const next=quality.sample(ms,budget,ceiling);
    if(t>=from*1000){
      if(next!==size)log.changes++;
      if(ms>budget)log.late+=ms;
      if(quality.stress>.01)log.stressed+=ms;
      log.sizes.add(next);
    }
    size=next;
  }
  log.size=size;
  return log;
}

test("Resolution settles one step under what the display can keep up with, instead of climbing and falling",()=>{
  for(const [hz,capacity] of [[60,.9],[60,.62],[120,.8],[144,.97],[240,.7]]){
    const q=frameQuality();
    const settled=ride(q,{hz,capacity,seconds:120,from:60});
    // The second minute: the largest size that keeps time, and one look at the step above it.
    assert(settled.size<=capacity&&settled.size>capacity-.046,`${hz} Hz at ${capacity}: holds ${settled.size}`);
    assert(settled.changes<=2,`${hz} Hz at ${capacity}: ${settled.changes} changes of size in a minute`);
    assert(settled.sizes.size<=2);
    assert(settled.late<600,`${hz} Hz at ${capacity}: ${settled.late} ms of late frames in a minute`);
    assert.equal(settled.stressed,0,"a failed step costs resolution only, never effects");
  }
});

test("A step up that fails is undone within a few frames and retried at widening intervals",()=>{
  const q=frameQuality(),budget=1000/60,capacity=.9;
  let size=1,t=0,high=0;const tries=[];
  while(t<200000){
    const ms=size>capacity?2*budget:budget;
    t+=ms;
    const next=q.sample(ms,budget);
    if(t>10000){
      if(next>capacity&&size<=capacity){tries.push(t);high=0;}
      if(size>capacity)high++;
      if(next<=capacity&&size>capacity){
        assert(high<=7,"back within "+high+" frames");
        assert(Math.abs(next-(size-.045))<1e-9,"back to the size that held, not a fifth below it");
      }
    }
    size=next;
  }
  const gaps=tries.slice(1).map((at,i)=>at-tries[i]);
  assert(gaps.length>=4&&gaps.length<=8,gaps.length+" tries in three minutes");
  for(let i=1;i<gaps.length;i++)assert(gaps[i]>=gaps[i-1]-2100,"never sooner than the last wait");
  assert(gaps.at(-1)>60000&&gaps.at(-1)<70000,"at most about once a minute");
});

test("Headroom that returns is found again, and a new display starts afresh",()=>{
  const q=frameQuality();
  ride(q,{capacity:.9,seconds:90});
  // The scene lightens: the next look at the step above succeeds, and the climb resumes at its usual pace.
  const eased=ride(q,{capacity:2,seconds:90});
  assert.equal(eased.size,1);
  // A real overload away from any step still drops quickly, as before.
  const heavy=frameQuality(),budget=1000/60;
  for(let i=0;i<200;i++)heavy.sample(budget,budget);
  let dropped=1;
  for(let i=0;i<20;i++)dropped=heavy.sample(2*budget,budget);
  assert(Math.abs(dropped-.79)<1e-9);
  // Moving to another display forgets the limit learned on the first.
  const moved=frameQuality();
  ride(moved,{hz:60,capacity:.9,seconds:60});
  const second=ride(moved,{hz:120,capacity:2,seconds:20});
  assert.equal(second.size,1);
});
