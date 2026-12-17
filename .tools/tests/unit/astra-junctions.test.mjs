import test from "node:test";
import assert from "node:assert/strict";
import {roads,spawn,travel,wrap,IMPORTED} from "../../../fitness/alpine-course.js";
import {junctionChoices} from "../../../fitness/astra-club.js";

function approach(i,dir){
  const edge=wrap(i-dir);
  return {...spawn("free",dir),edge,s:dir>0?0:roads[edge].length};
}

test("Astra shows the road riders will actually take in each direction at all eight forks",()=>{
  for(let i=0;i<8;i++){
    const forward=junctionChoices(approach(i,1));
    const reverse=junctionChoices(approach(i,-1));
    assert.deepEqual(forward.map(r=>r.pick),i===0?[3,2,0,1]:i===5?[2,0,1,3]:[1,4,7].includes(i)?[3,0,1,2]:[0,1,2,3]);
    for(const [index,r] of forward.entries()){
      const back=reverse.at(-1-index),road=roads[i===0&&r.pick===3?32:i+8*r.pick];
      assert.equal(r.name,road.name);
      assert.equal(back.name,r.name);
      for(const dir of [1,-1]){
        const rider=approach(i,dir);
        rider.pick=r.pick;
        assert.equal(travel(rider,roads[rider.edge].length+1).edge,road.id);
      }
      assert.equal(r.grade,road.up);
      assert.equal(back.grade,road.down);
      assert(r.profile.every(h=>h>=0&&h<=1));
      assert(r.profile.every((h,k)=>Math.abs(h-back.profile.at(-1-k))<1e-8));
      assert.equal(r.profile.some(h=>h>0),r.pick!==0);
    }
  }
});

test("Road profiles share a height scale, with distance and climbing in the rider's units",()=>{
  const state=approach(6,1);
  const [flat,hill,pass,glacier]=junctionChoices(state);
  assert.equal(flat.name,"Silver cove");
  assert.equal(pass.name,"Cima Stellare");
  assert.equal(pass.distance,"57.3 km");
  assert.equal(pass.gain,"2441 m");
  assert(Math.max(...glacier.profile)>.98);
  assert(Math.max(...pass.profile)>.90&&Math.max(...pass.profile)<.95);
  assert(Math.max(...hill.profile)<.26);
  const imperial=junctionChoices(state,false)[2];
  assert.deepEqual(imperial.profile,pass.profile);
  assert.equal(imperial.distance,"35.6 mi");
  assert.equal(imperial.gain,Math.round(roads[22].gain*3.28084)+" ft");
  assert.deepEqual(junctionChoices({edge:IMPORTED}),[]);
});
