import {test} from "node:test";
import assert from "node:assert/strict";
import {adaptiveDisplay} from "../../../fitness/alpine-scene.js";
import {dashboardProfile,spawn,roads} from "../../../fitness/alpine-course.js";

test("Mac profile follows the chosen exit in both directions without moving the rider",()=>{
  for(const dir of [-1,1]){
    const st=spawn("free",dir);
    st.edge=dir===1?0:2;
    st.s=dir===1?roads[st.edge].length-20:20;
    st.pick=1;
    const before={...st},profile=dashboardProfile(st);
    assert.match(profile,/^\d{66}$/);
    assert.deepEqual(st,before);
    assert.notEqual(profile,dashboardProfile({...st,pick:0}));
  }
});
test("Mac pacing adapts to sustained misses, recovery and monitor changes",()=>{
  const pacer=adaptiveDisplay();
  let t=0;
  function seconds(hz,fps,n){
    let drawn=0;
    for(let i=0;i<n*hz;i++)if(pacer(t+=1000/hz,hz,fps))drawn++;
    return drawn;
  }
  assert.equal(seconds(120,119,2),240);
  seconds(120,82,4);
  assert.ok(Math.abs(seconds(120,60,2)-120)<=1);
  seconds(120,60,13);
  seconds(120,120,3);
  assert.equal(seconds(120,120,1),120);
  assert.equal(seconds(60,60,1),60);
  assert.equal(seconds(90,90,1),90);
  assert.ok(Math.abs(seconds(240,120,1)-120)<=1);
});
