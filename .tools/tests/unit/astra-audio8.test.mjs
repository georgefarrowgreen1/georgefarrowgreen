import test from "node:test";
import assert from "node:assert/strict";
import {rideMix,rideMixer,roadAcoustics,wheelMix} from "../../../fitness/alpine-desktop.js";

const bike={name:"free",edge:0,s:100,dir:1,speed:10,lane:1,closedRoad:true};
const peer=(id,change)=>({...bike,id,...change});
const wheel=change=>wheelMix(bike,[peer("test",change)]).wheels[0];

test("A passing wheel moves into the near ear, then recedes and loses pitch",()=>{
  const pass=s=>wheel({s,lane:2,speed:17,coasting:true});
  const behind=pass(96),alongside=pass(100),ahead=pass(104);
  assert(behind.pan>0&&alongside.pan>behind.pan&&ahead.pan<alongside.pan);
  assert(alongside.tyre[0]>behind.tyre[0]&&alongside.hub[0]>ahead.hub[0]);
  assert(behind.cutoff<ahead.cutoff);
  for(const key of ["tyre","hub"])assert(behind[key][1]>alongside[key][1]&&alongside[key][1]>ahead[key][1]);
  assert.equal(wheel({lane:0}).pan,-alongside.pan);
  const group=wheelMix(bike,[peer("pass",{lane:0,speed:16}),peer("steady",{lane:2})]);
  assert(group.pass[2]<0,"the faster rider owns the passing sound");
});

test("A friend's coasting bit drives only their own freehub, with older and simulated riders supported",()=>{
  const a=peer("left",{coasting:true,lane:0});
  const b=peer("right",{coasting:false,lane:2});
  const [left,right]=wheelMix(bike,[a,b]).wheels;
  assert(left.hub[0]>0&&right.hub[0]===0);
  assert(left.tyre[0]===right.tyre[0]&&right.tyre[0]>0);
  assert.equal(wheel({coasting:true,outfit:[0,0,0,0,0,2]}).hub[1],left.hub[1]*2);
  assert.equal(wheel({}).hub[0],0);
  assert(wheel({effort:0}).hub[0]>0);
  assert(wheel({cadence:0,effort:150}).hub[0]>0);
  assert.equal(wheel({cadence:83,effort:0}).hub[0],0);
});

test("The loudest four moving wheels stay audible independently of field order",()=>{
  const group=Array.from({length:70},(_,i)=>peer(i,{s:100+i*.15,coasting:true}));
  const ids=list=>wheelMix(bike,list).wheels.map(w=>w.id);
  assert.deepEqual(ids(group),[0,1,2,3]);
  assert.deepEqual(ids(group.reverse()),[0,1,2,3]);
  for(const change of [{ghost:true},{dir:-1},{edge:4},{speed:0},{s:126},{s:NaN}])assert.equal(wheel(change),undefined);
  assert.deepEqual(wheelMix({...bike,speed:0},group).wheels,[]);
});

test("Wind follows apparent angle, rubber follows lateral load, and snow muffles asphalt",()=>{
  const mix=(change={},input={})=>rideMix({...bike,...change},input);
  assert(mix({crosswind:4}).wind[2]>mix({headwind:9,crosswind:4}).wind[2]);
  assert.equal(mix({crosswind:-4}).wind[2],-mix({crosswind:4}).wind[2]);
  const turn=bend=>rideMix(bike,{},[],0,{...roadAcoustics(bike),bend}).scrub;
  assert.equal(turn(0)[0],0);
  assert(turn(.06)[0]>turn(.01)[0]&&turn(.06)[2]===-turn(-.06)[2]);
  assert(mix({brake:1}).brake[0]>mix({brake:.35}).brake[0]);
  const snow=mix({conditions:{wet:1,snow:true}});
  assert(snow.tyre[0]<mix().tyre[0]&&snow.crunch[0]>0);
  assert.equal(snow.spray[0]+snow.rain[0],0);
  const easy=mix({},{pwr:120}).breath,hard=mix({},{pwr:350}).breath;
  assert(hard[0]>easy[0]&&hard[1]>easy[1]);
  assert(mix({breath:.8},{pwr:0}).breath[0]>easy[0],"recovery persists after an effort");
});

// Count actual loop allocations and inspect scheduled targets without opening
// a device. A graph with no StereoPanner must also work in mono.
test("Pack changes reuse the same voices, fade departed riders and respect sound preferences",()=>{
  const sources=[],param=()=>({setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;}});
  const node=()=>({connect(target){this.target=target;}});
  const ctx={
    currentTime:0,createGain:()=>({...node(),gain:param()}),createDelay:()=>({...node(),delayTime:param()}),
    createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
    createBufferSource:()=>({...node(),playbackRate:param(),start(){sources.push(this);}})
  };
  const mixer=rideMixer(ctx,{tyre:"tyre",hub:"hub",breath:"breath"},{mono:true,breath:false});
  const update=group=>mixer.update({...bike,breath:1},{cad:80},group,5);
  update([]);
  assert.equal(sources.length,3);
  assert.equal(sources.find(s=>s.buffer==="breath").target.gain.value,0);
  const group=Array.from({length:25},(_,i)=>peer(i,{s:100+i*.2,coasting:true}));
  update(group);
  const voices=sources.slice(3);
  assert.equal(voices.length,8);
  assert(voices.every(v=>v.target.gain.value>0));
  update([{...group[1],s:100,coasting:false},{...group[0],s:101}]);
  assert.deepEqual(voices.filter(v=>v.buffer==="hub").map(v=>v.target.gain.value>0),[true,false,false,false]);
  update([]);
  assert(voices.every(v=>v.target.gain.value===0));
  update(group.map(r=>({...r,id:r.id+25})));
  assert.equal(sources.length,11);
});
