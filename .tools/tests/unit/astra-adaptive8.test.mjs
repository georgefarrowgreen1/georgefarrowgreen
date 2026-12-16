import test from "node:test";
import assert from "node:assert/strict";
import {frameQuality,framePacer,displayBudget,renderRanges,riderCoverage} from "../../../fitness/alpine-scene.js";

const panels=[59.94,60,75,90,120,144,165,240];

test("Matching display cadence and fractional frame caps never shed scene detail",()=>{
  for(const hz of panels)for(const cap of [0,60,90,120,144,165,240]){
    const quality=frameQuality(),present=framePacer(cap),measure=displayBudget(cap);
    let previous=0;
    for(let frame=0;frame<hz*6;frame++){
      const now=frame*1000/hz,budget=measure(now);
      if(!present(now))continue;
      assert.equal(quality.sample(now-previous,budget),1);
      assert.equal(quality.stress,0,hz+" Hz at "+cap+" fps");
      previous=now;
    }
  }
});

test("Sustained worker misses ease out reflections, terrain, shadows and then distant riders on a wall clock",()=>{
  for(const hz of panels){
    const quality=frameQuality(),budget=1000/hz;
    let first,lowest,stable,restored,prior=0;
    for(let frame=1;frame<=hz*2;frame++){
      quality.sample(2*budget,budget);
      const load=quality.stress;
      assert(load>=prior&&load-prior<.071);
      if(load>0)first??=frame*2*budget;
      if(load===3)lowest??=frame*2*budget;
      const range=renderRanges("auto",load);
      if(range.shadows>0)assert.equal(range.reflections,1);
      if(range.far<145)assert.equal(range.shadows,1);
      prior=load;
    }
    assert(first>=490&&first<=560,hz+" Hz onset");
    assert(lowest>1900&&lowest<2200,hz+" Hz full response");
    for(let frame=1;frame<=hz*10;frame++){
      quality.sample(budget,budget);
      if(quality.stress<3)stable??=frame*budget;
      if(quality.stress===0)restored??=frame*budget;
    }
    assert(stable>=2400&&stable<2900,hz+" Hz recovery hold");
    assert(restored>8200&&restored<9200,hz+" Hz recovered");
  }
});

test("Brief spikes, tab restores and moving to a slower monitor do not compound",()=>{
  const q=frameQuality(),b=1000/120;
  for(let i=0;i<60;i++)q.sample(i===20?800:b,b);
  assert.equal(q.stress,0);
  for(let i=0;i<16;i++)q.sample(2*b,b);
  q.sample(3500,b);
  for(let i=0;i<16;i++)q.sample(2*b,b);
  for(let i=0;i<8;i++)q.sample(4*b,2*b);
  for(let i=0;i<120;i++)q.sample(2*b,2*b);
  assert.equal(q.stress,0);
});

test("Reduced motion eases quality more slowly and manual graphics limits remain ceilings",()=>{
  const q=frameQuality(),reduced=frameQuality();
  for(let i=0;i<26;i++){
    q.sample(1000/30,1000/60);
    reduced.sample(1000/30,1000/60,1,true);
  }
  assert(reduced.stress>0&&reduced.stress<q.stress);
  for(const [name,economy,grass,detail,capacity] of [
    ["cinematic",false,70,14,22],["auto",false,70,9.5,22],
    ["balanced",false,58,6,22],["performance",false,48,5,16],
    ["cinematic",true,40,5,8]
  ])for(let i=0;i<=60;i++){
    const r=renderRanges(name,i/20,economy);
    assert(r.detail<=detail&&r.grass<=grass);
    assert.equal(r.capacity,capacity);
    assert(r.limit<=capacity);
    if(!i)assert.deepEqual([r.grass,r.detail,r.limit],[grass,detail,capacity]);
  }
});

test("Fading distant riders preserves nearby wheels and the label corridor",()=>{
  const full=renderRanges("auto",0),light=renderRanges("auto",3);
  assert.equal(riderCoverage(full,110,21),1);
  assert.equal(riderCoverage(light,110,1),0);
  assert.equal(riderCoverage(light,62,1),1);
  assert.equal(riderCoverage(light,16,21),1);
  assert.equal(riderCoverage(light,45,21),0);
  const swapped=riderCoverage(light,45,21,1,180);
  assert(swapped>=.85&&swapped<1);
  assert(riderCoverage(light,45,21,1,180,true)>swapped);
  let fade=swapped;
  for(let i=0;i<10;i++)fade=riderCoverage(light,45,21,fade,32);
  assert.equal(fade,0);
  for(const depth of [72,104,133]){
    let previous=riderCoverage(full,depth,14);
    for(let i=0;i<=300;i++){
      const alpha=riderCoverage(renderRanges("auto",i/100),depth,14);
      assert(alpha<=previous&&previous-alpha<.1);
      previous=alpha;
    }
    assert.equal(previous,0);
  }
});
