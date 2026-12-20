import test from "node:test";
import assert from "node:assert/strict";
import {holdCadence,terrainLoad} from "../../../fitness/ride-recorder.js";

// A crude rider: cadence falls as the load rises and recovers as it eases.
function ride(grade,seconds,start=6){
  let state=null,terrain=null,gear=start,cad=88,shifts=0;
  for(let t=0;t<=seconds*2;t++){
    terrain=terrainLoad(terrain,t*500,{grade,strength:100,gear,trim:state?.trim});
    const load=terrain.grade;
    cad+=(100-6*load-cad)*.35;
    state=holdCadence(state,{cad,gear,now:t*500,slope:terrain.grade-terrain.assist});
    if(state.gear!==gear)shifts++;
    gear=state.gear;
  }
  return {cad,gear,trim:state.trim,shifts};
}
test("Automatic gears bring the cadence back between 80 and 95 rpm on descents, flats and climbs up to 14%",()=>{
  for(const grade of [-.08,-.04,0,.03,.06,.1,.14]){
    const {cad,gear}=ride(grade,90);
    assert.ok(cad>=79&&cad<=96,`cadence ${cad.toFixed(1)} at ${grade*100}% in gear ${gear}`);
  }
});
test("A steep ramp is eased once the easiest gear is not enough, and the relief is returned first",()=>{
  let state={gear:1,trim:0,at:0};
  for(let t=1;t<=10;t++)state=holdCadence(state,{cad:62,gear:1,now:t*500});
  assert.equal(state.gear,1);
  assert.ok(state.trim<-1&&state.trim>=-6);
  const eased=state.trim;
  for(let t=11;t<=20;t++)state=holdCadence(state,{cad:104,gear:1,now:t*500});
  assert.ok(state.trim>eased);
  assert.equal(state.gear,1);
  const settled=road=>{let load=null;for(let t=0;t<=20;t++)load=terrainLoad(load,t*500,road);return load.grade;};
  assert.ok(settled({grade:.1,strength:100,gear:1,trim:-3})<settled({grade:.1,strength:100,gear:1})-2.5);
});
test("Gears hold steady inside the band, while coasting and without a cadence reading",()=>{
  for(const cad of [80,88,95,20,0,null,undefined,NaN]){
    let state=null;
    for(let t=0;t<=20;t++)state=holdCadence(state,{cad,gear:6,now:t*500});
    assert.deepEqual([state.gear,state.trim],[6,0]);
  }
  // A dip is answered at once, with one shift, and not again while the trainer responds.
  let state=holdCadence(null,{cad:88,gear:6,now:0});
  state=holdCadence(state,{cad:76,gear:6,now:500});
  const shifted=state.gear;
  assert.ok(shifted<6);
  for(let t=2;t<=4;t++)state=holdCadence(state,{cad:76,gear:state.gear,now:t*500});
  assert.equal(state.gear,shifted);
});
test("A ramp that knocks the cadence down is answered within a few seconds, without hunting",()=>{
  let state=null,terrain=null,gear=6,cad=88,back=null,shifts=0,worst=99;
  for(let t=0;t<=120;t++){
    const grade=t<20?0:.07;
    terrain=terrainLoad(terrain,t*500,{grade,strength:100,gear,trim:state?.trim});
    cad+=(100-6*terrain.grade-cad)*.35;
    state=holdCadence(state,{cad,gear,now:t*500,slope:terrain.grade-terrain.assist});
    worst=Math.min(worst,cad);
    if(state.gear!==gear&&t>80)shifts++;
    gear=state.gear;
    if(t>20&&cad<80)back=null;else if(t>20&&back==null)back=t;
  }
  assert.ok(cad>=80&&cad<=95,"cadence "+cad.toFixed(1));
  assert.ok(worst>=70,"cadence never fell below 70: "+worst.toFixed(1));
  assert.ok(back!=null&&(back-20)/2<=8,"back in the band after "+(back-20)/2+" s");
  assert.ok(shifts<=1,"settled, not hunting: "+shifts+" late shifts");
});
