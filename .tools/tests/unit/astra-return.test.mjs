import test from "node:test";
import assert from "node:assert/strict";
import {guideRide,returnEstimate,timePlan,timedLoops,shortcut} from "../../../fitness/astra-return.js";
import {circuits,spawn,riderPhysics,plan,roads,fork,travel,left,IMPORTED} from "../../../fitness/alpine-course.js";
import {createTiming} from "../../../fitness/astra-timing.js";
import {routeChoices} from "../../../fitness/astra-deck.js";

const rider=riderPhysics(75,175,"hoods",9);
function start(id,dir=1){
  return {...spawn(id,dir),seconds:0,homePlan:timePlan(id,dir,60,200)};
}
const ten=(edge,dir,watts,{from})=>(from==null?roads[edge].length:dir>0?roads[edge].length-from:from)/10;

test("Offer public loops only and leave a five-minute buffer before calling one a good fit",()=>{
  const rows=routeChoices("free",1),timing=createTiming(rider);
  const loops=timedLoops(rows,timing,200,90);
  assert.equal(loops.length,Object.keys(circuits).filter(k=>k!=="free"&&k!=="imported").length);
  assert.equal(loops.find(r=>r.id==="serra").spare,2);
  assert.equal(loops[0].estimate,Math.max(...loops.map(r=>r.spare>=5?r.estimate:0)));
  for(const id of ["free","imported","summit1","toString","__proto__","aurelia-bay"])
    assert.equal(timePlan(id,1,60,200),null);
  for(const bad of [[1,0,200],[0,60,200],[-1,45,"200"],[1,45,Infinity]])
    assert.equal(timePlan("lake",...bad),null);
  assert.deepEqual(timedLoops(rows,()=>Infinity,150,90),[]);
});

test("Every loop in both directions counts each remaining leg exactly once, through the last junction",()=>{
  for(const id of Object.keys(circuits))for(const dir of [1,-1]){
    if(!timePlan(id,dir,60,200))continue;
    const st=start(id,dir),{length,list}=plan(id,dir);
    let done=0;
    for(const [index,r] of list.entries()){
      assert.equal(st.edge,r.id);
      const g=returnEstimate(st,ten,200);
      assert.equal(g.minutes,Math.ceil((length-done)/600),id+" leg "+index+" direction "+dir);
      assert.equal(g.options.length,index===7?0:fork(st).options.length);
      if(index!==7)assert.equal(g.options.find(o=>o.pick===fork(st).choice).minutes,g.minutes);
      const d=left(st)+.01;
      travel(st,d);done+=d;
    }
  }
});

test("A different fork shows the time for the actual free-ride path, without modifying speed or choosing it",()=>{
  for(const dir of [1,-1]){
    const st=start("traverse",dir);
    st.speed=10;travel(st,left(st)-60);
    const before=structuredClone(st);
    const g=returnEstimate(st,ten,200);
    assert.deepEqual(st,before);
    const flat=g.options.find(o=>o.pick===0);
    assert.ok(flat.minutes<g.minutes);
    st.pick=0;st.name="free";
    assert.equal(returnEstimate(st,ten,200).minutes,flat.minutes);
    const ride=guideRide(st,rider);
    const old=st.edge;
    travel(st,80);st.seconds+=8;ride.step(8,200,old,80);
    assert.equal(st.homePlan.detours,1);
    assert.equal(st.speed,10);
    assert.notEqual(st.edge,old);
    assert.equal(st.homeGuide.options.length,fork(st).options.length);
  }
});

test("A recovered U-turn guides to the original start, then stops updating without ending the ride",()=>{
  for(const dir of [1,-1]){
    const st=start("region4",dir);
    travel(st,200);st.speed=9;st.seconds=20;
    const ride=guideRide(st,rider);
    assert.ok(st.homeGuide.minutes>30);
    st.dir=-dir;st.name="free";st.homePlan.turned=true;ride.update();
    assert.equal(st.homeGuide.minutes,1);
    assert.deepEqual(st.homeGuide.options,[]);
    const saved=JSON.parse(JSON.stringify(st));
    assert.ok(!("homeGuide" in saved));
    const resumed=guideRide(saved,rider);
    const old=saved.edge;
    assert.equal(saved.homeGuide.minutes,1);
    travel(saved,210);saved.seconds=41;resumed.step(21,200,old,210);
    assert.equal(saved.homePlan.arrived,40);
    assert.equal(saved.homeGuide,null);
    saved.seconds=55;resumed.step(14,200,saved.edge,140);
    assert.equal(saved.homePlan.arrived,40);
    assert.equal(saved.speed,9);
  }
});

test("A short kick and missing samples do not count as a sustained change in pace",()=>{
  const st=start("lake"),ride=guideRide(st,rider);
  const initial=st.homeGuide.minutes;
  const step=(t,w)=>{st.seconds+=t;ride.step(t,w,st.edge,0);};
  step(1,1500);
  assert.equal(st.homeGuide.minutes,initial);
  const prev=st.homePlan.average;
  step(10,null);
  assert.equal(st.homePlan.average,prev);
  for(let i=0;i<90;i++)step(1,100);
  assert.ok(st.homeGuide.minutes>initial);
  assert.equal(st.homeGuide.budget,59);
  assert.equal(st.homePlan.watts,200);
});

test("Malformed plans and imported roads clear any stale guidance before recovery",()=>{
  for(const bad of [{homePlan:{id:"lake"}},{homePlan:{...timePlan("lake",1,60,200),start:7}},{edge:IMPORTED}]){
    const st={...start("lake"),homeGuide:{minutes:31},...bad};
    assert.equal(guideRide(st,rider),null);
    assert.ok(!st.homeGuide&&!st.homePlan);
  }
});

test("Only suggest a faster road near a fork if running tight, and respect a rider's choice",()=>{
  const st=start("traverse");
  st.homeGuide=returnEstimate(st,ten,200);
  assert.equal(shortcut(st),undefined);
  travel(st,left(st)-300);
  st.homeGuide=returnEstimate(st,ten,200);
  const saved=shortcut(st);
  assert.equal(saved.name,roads[1].name);
  assert.ok(saved.saved>2);
  assert.equal(st.pick,null);
  st.homeGuide.budget=st.homeGuide.minutes+5;
  assert.equal(shortcut(st),undefined);
  st.pick=0;st.name="free";
  st.homeGuide=returnEstimate(st,ten,200);
  assert.equal(shortcut(st),undefined);
});
