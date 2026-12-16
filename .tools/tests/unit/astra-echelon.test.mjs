import {test} from "node:test";
import assert from "node:assert/strict";
import {airflow,at,paceGroup,roadGap,spawn,travel} from "../../../fitness/alpine-course.js";
import {field,raceStep} from "../../../fitness/astra-expeditions.js";

const rider=()=>({...spawn("lake"),speed:10,s:300,lane:1.41,seconds:0,metres:0});
// Derive the wind bearing from the local road tangent, independent of heading.
function crosswind(st,side){
  const p=at(st);
  const wind={wind:24,dir:Math.atan2(-p.fz,-p.fx)*180/Math.PI+(side<0?180:0)};
  assert.ok(airflow(st,p,wind).side*side>6);
  return wind;
}

test("windward pacers lead and the rolling line fans out toward shelter",()=>{
  for(const dir of [-1,1])for(const side of [-1,1]){
    const anchor={...rider(),dir},before=structuredClone(anchor);
    const group=paceGroup(anchor,10,crosswind(anchor,side));
    const left=group.filter(r=>r.lane<1.41),right=group.filter(r=>r.lane>1.41);
    assert.equal(left.length,8);
    assert.equal(right.length,7);
    const mean=rs=>rs.reduce((sum,r)=>sum+r.gap,0)/rs.length;
    assert.ok(side*(mean(right)-mean(left))>3.7);
    const shear=left.reduce((sum,r)=>sum+r.lane*(r.gap-mean(left)),0);
    assert.ok(shear*side>10);
    assert.deepEqual(anchor,before);
  }
});

test("a wind reversal preserves the rider channel and separates wheels through multiple rotations",()=>{
  const anchor=rider(),a=crosswind(anchor,1),b=crosswind(anchor,-1);
  let previous;
  for(let tick=0;tick<=600;tick++){
    const rows=paceGroup(anchor,tick*.1,tick<250?a:b);
    for(const [i,r] of rows.entries()){
      assert.ok(Math.abs(r.lane-1.41)>.65&&Math.abs(r.lane)<3.4);
      const old=previous?.find(o=>o.id===r.id);
      if(old){
        assert.ok(Math.abs(r.lane-old.lane)<.1);
        assert.ok(Math.abs(r.gap-old.gap)<.14);
      }
      for(const other of rows.slice(0,i)){
        assert.ok(Math.abs(r.gap-other.gap)>1.9||Math.abs(r.lane-other.lane)>.76);
      }
    }
    previous=rows;
  }
});

test("a sheltered rider follows the leeward side and resists an abrupt gust",()=>{
  for(const side of [-1,1]){
    const st=rider(),bunch=field(st,240,2);
    const [leader,follower]=bunch;
    Object.assign(leader,{lane:0,s:330,metres:30});
    Object.assign(follower,{lane:0,s:326,metres:26});
    raceStep(bunch,st,.5,crosswind(st,side),5000);
    assert.ok(leader.lane*side>.2);
    assert.ok(follower.lane*side<-.2);
    const before=follower.lane;
    raceStep(bunch,st,.1,crosswind(st,-side),5000);
    assert.ok(follower.lane*side<0);
    assert.ok(Math.abs(follower.lane-before)<=.13501);
  }
});

test("the race bunch eases off before overlapping wheels in a steady crosswind",()=>{
  const st=rider(),bunch=field(st,228,20);
  let overlaps=0;
  for(let n=0;n<120;n++){
    const wind=crosswind(st,1);
    st.seconds+=.5;st.metres+=5;travel(st,5);
    raceStep(bunch,st,.5,wind,6000);
    for(const [i,r] of bunch.entries())for(const other of bunch.slice(0,i)){
      const gap=roadGap(r,other);
      if(gap!=null&&Math.abs(gap)<1.9&&Math.abs(r.lane-other.lane)<.65)overlaps++;
    }
  }
  assert.equal(overlaps,0);
});
