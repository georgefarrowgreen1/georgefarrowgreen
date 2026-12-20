import test from "node:test";
import assert from "node:assert/strict";
import {holdCadence,terrainLoad,roadSlope} from "../../../fitness/ride-recorder.js";

// A crude rider at steady power: cadence falls as the load rises.
function ride(profile,seconds,{start=6,spin=100,log}={}){
  let state=null,terrain=null,gear=start,cad=88,shifts=0,low=999,high=0,load=0;
  for(let t=0;t<=seconds*2;t++){
    const grade=profile(t/2);
    terrain=terrainLoad(terrain,t*500,{grade,strength:100,gear,trim:state?.trim});
    load=terrain.grade;
    cad+=(spin-6*load-cad)*.35;
    state=holdCadence(state,{cad,gear,now:t*500,slope:roadSlope(grade,100,false)});
    if(state.gear!==gear)shifts++;
    gear=state.gear;
    if(t>40){low=Math.min(low,cad);high=Math.max(high,cad);}
    log?.(t/2,{grade,load,cad,gear,trim:state.trim});
  }
  return {cad,gear,trim:state.trim,shifts,low,high,load};
}
test("Cadence settles between 80 and 95 rpm on descents, flats and climbs up to 14%",()=>{
  for(const grade of [-.08,-.04,0,.03,.06,.1,.14]){
    const {cad,gear}=ride(()=>grade,90);
    assert.ok(cad>=79&&cad<=96,`cadence ${cad.toFixed(1)} at ${grade*100}% in gear ${gear}`);
  }
});
test("A ramp is met as it arrives: cadence stays in the band and the climb is never easier than the flat",()=>{
  let flat=null,least=99;
  const out=ride(t=>t<30?0:t<40?(t-30)*.008:.08,90,{log:(t,{load})=>{if(t===29)flat=load;if(t>30)least=Math.min(least,load);}});
  assert.ok(out.low>=78&&out.high<=97,`cadence ${out.low.toFixed(1)}–${out.high.toFixed(1)}`);
  assert.ok(least>=flat-.35,`load on the climb ${least.toFixed(2)} against ${flat.toFixed(2)} on the flat`);
});
test("A hill leaves the flat as it found it: no gear pinned at either end",()=>{
  const before=ride(()=>0,60);
  const after=ride(t=>t<60?0:t<70?(t-60)*.008:t<100?.08:t<110?.08-(t-100)*.008:0,170);
  assert.ok(Math.abs(after.gear-before.gear)<=2,`gear ${after.gear} against ${before.gear}`);
  assert.ok(Math.abs(after.load-before.load)<1,`load ${after.load.toFixed(2)} against ${before.load.toFixed(2)}`);
});
test("Rolling terrain does not make the gears hunt",()=>{
  const {shifts,low,high}=ride(t=>.04*Math.sin(t*2*Math.PI/50),200);
  assert.ok(shifts<=40,shifts+" shifts in 200 s");
  assert.ok(low>=76&&high<=99,`cadence ${low.toFixed(1)}–${high.toFixed(1)}`);
});
test("A rider who prefers another cadence keeps real resistance",()=>{
  // Spins at 70 rpm even with almost nothing to push against.
  const slow=ride(()=>0,240,{spin:68});
  assert.ok(slow.load>=-1.6,`load ${slow.load.toFixed(2)}`);
  const fast=ride(()=>0,240,{spin:150});
  assert.ok(fast.load<=7.1,`load ${fast.load.toFixed(2)}`);
});
test("Gears hold steady inside the band, while coasting and without a cadence or a slope",()=>{
  for(const cad of [80,88,95,20,0,null,undefined,NaN]){
    let state=null;
    for(let t=0;t<=20;t++)state=holdCadence(state,{cad,gear:6,now:t*500,slope:0});
    assert.deepEqual([state.gear,state.trim],[6,0]);
  }
  let state=null;
  for(let t=0;t<=6;t++)state=holdCadence(state,{cad:110,gear:6,now:t*500});
  assert.deepEqual([state.gear,state.trim],[6,0],"no slope, no shifting");
  // A dip is answered at once, and not again while the trainer responds.
  state=holdCadence(null,{cad:88,gear:6,now:0,slope:0});
  state=holdCadence(state,{cad:70,gear:6,now:500,slope:0});
  const eased=state.load;
  assert.ok(eased<0);
  for(let t=2;t<=4;t++)state=holdCadence(state,{cad:70,gear:state.gear,now:t*500,slope:0});
  assert.equal(state.load,eased);
});
test("The road's share ignores bike feel and halves descents only where there is a feel model",()=>{
  assert.equal(roadSlope(.05,100,true),5);
  assert.equal(roadSlope(-.04,100,true),-2);
  assert.equal(roadSlope(-.04,100,false),-4);
  assert.equal(roadSlope(NaN,100,true),0);
});
