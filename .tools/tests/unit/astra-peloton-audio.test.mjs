import test from "node:test";
import assert from "node:assert/strict";
import {wheelMix,rideMixer} from "../../../fitness/alpine-desktop.js";

const bike={name:"free",edge:0,s:100,dir:1,speed:12,lane:1.4,closedRoad:true};
const club=(slot,extra)=>({...bike,id:"club:bay:"+slot,ambient:true,club:"bay",cadence:0,...extra});

test("Air follows each passing rider, including a slower rider we overtake",()=>{
  const pass=(speed,s,dir=1)=>wheelMix(bike,[club(1,{speed,s,dir,lane:2.4})]).wheels[0];
  assert.equal(pass(12,100).air[0],0);
  for(const [speed,dir,sign] of [[6,1,1],[18,1,-1],[15,-1,1]]){
    const approach=pass(speed,100+sign*3,dir),beside=pass(speed,100,dir),away=pass(speed,100-sign*3,dir);
    assert(approach.air[0]>0&&approach.air[0]<beside.air[0]);
    assert(away.air[0]>approach.air[0]&&away.air[0]<beside.air[0]);
    assert(approach.air[1]>beside.air[1]&&beside.air[1]>away.air[1]);
    assert.equal(Math.sign(beside.pan),dir);
  }
  const pair=wheelMix(bike,[club(1,{speed:6,lane:.4}),club(2,{speed:18,lane:2.4})]);
  assert(pair.wheels.every(w=>w.air[0]>0));
  assert(pair.wheels[0].pan*pair.wheels[1].pan<0);
});

test("Coasting voices keep their timbre and a pack's rolling pitch follows the moving wheels",()=>{
  const group=[club(1),club(2)];
  const {wheels}=wheelMix(bike,group);
  assert.notEqual(wheels[0].tone,wheels[1].tone);
  const reordered=wheelMix(bike,[club(2,{speed:15}),club(1,{s:104})]).wheels;
  for(const w of wheels)assert.equal(w.tone,reordered.find(v=>v.id===w.id).tone);
  const rate=speed=>wheelMix(bike,group.map(r=>({...r,speed}))).bunch[1];
  assert(rate(16)>rate(8));
});

test("Only extra coasting wheels feed the diffuse ratchet layer",()=>{
  const close=Array.from({length:4},(_,i)=>club(i,{s:100+.1*i}));
  const extra=club(5,{s:103,lane:.4});
  const bed=r=>wheelMix(bike,[...close,r]).freewheels;
  assert.equal(wheelMix(bike,close).freewheels[0],0);
  for(const change of [{cadence:81},{ghost:true},{opacity:0},{edge:4},{s:120}])
    assert.equal(bed({...extra,...change})[0],0);
  assert(bed(extra)[0]>0&&bed(extra)[2]<0);
  assert.deepEqual(bed(extra),wheelMix(bike,[extra,...close]).freewheels);
  const crowd=Array.from({length:100},(_,i)=>club(i));
  assert(wheelMix(bike,crowd).freewheels[0]<.18);
  assert.equal(wheelMix({...bike,speed:0},crowd).freewheels[0],0);
});

test("Recurring groups reuse four stereo air voices and fade to silence on departure",()=>{
  const sources=[],param=()=>({setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;}});
  const node=()=>({connect(target){this.target=target;}});
  const ctx={currentTime:0,createGain:()=>({...node(),gain:param()}),createDelay:()=>({...node(),delayTime:param()}),
    createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),createStereoPanner:()=>({...node(),pan:param()}),
    createBufferSource:()=>({...node(),playbackRate:param(),start(){sources.push(this);}})};
  const mixer=rideMixer(ctx,{tyre:"tyre",hub:"hub",pass:"pass",freewheels:"freewheels"});
  const first=sources.length;
  for(let i=0;i<20;i++){
    const riders=Array.from({length:30},(_,j)=>club(i*30+j,{s:100+j*.4,speed:16,lane:j%2?.4:2.4}));
    mixer.update(bike,{},riders);
    assert.equal(sources.length,first+4*3);
    const air=sources.slice(first).filter(s=>s.buffer==="pass");
    assert.equal(air.length,4);
    assert(air.every(s=>s.target.gain.value>0));
    const pans=air.map(s=>s.target.target.target.pan.value);
    assert(Math.min(...pans)<0&&Math.max(...pans)>0);
    mixer.update(bike,{},[]);
    assert(sources.slice(first).every(s=>s.target.gain.value===0));
    assert(sources.filter(s=>["pass","freewheels"].includes(s.buffer)).every(s=>s.target.gain.value===0));
  }
});
