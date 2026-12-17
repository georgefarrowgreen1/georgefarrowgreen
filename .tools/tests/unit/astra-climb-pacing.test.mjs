import { test } from "node:test";
import assert from "node:assert/strict";
import {at,roads,travel,spawn,installCourse} from "../../../fitness/alpine-course.js";
import {beginAttempt,climbPacing,climbLabel,crossesSummit,scoreRide,summits,summitCourse,trackAttempt} from "../../../fitness/astra-expeditions.js";

function start(st){
  const rider={...st,metres:0,ascent:0};
  rider.attempt=beginAttempt(rider);
  return rider;
}
function step(st,metres,dt=metres/5){
  const {s,dir}=st;
  travel(st,metres);
  st.metres+=metres;
  trackAttempt(st.attempt,st,s,dir,dt,metres);
}
const near=m=>Math.round(m)+" m",far=m=>(m/1000).toFixed(1)+" km";
const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,a+" vs "+b);

test("live summit pacing inverts the rider's own time trace by distance, including rests",t=>{
  t.after(()=>installCourse(null));
  const road=installCourse(summitCourse(1));
  const previous=start(spawn("imported"));
  step(previous,50,10);
  step(previous,0,10);
  step(previous,50,10);
  step(previous,road.length-99);
  const book=scoreRide(null,previous);
  const st=start(spawn("imported"));
  step(st,50,11);
  close(climbPacing(st,book).gap,1);
  assert.match(climbLabel(climbPacing(st,book),near,far),/^1s behind PB · Max /);
  step(st,25,10);
  close(climbPacing(st,book).gap,-4);
  assert.match(climbLabel(climbPacing(st,book),near,far),/^4s ahead of PB · Max /);
  for(const what of [{},null,{records:{summit1:{trace:[[0,0],[10,5]]}}}]){
    assert.equal(climbPacing(st,what).gap,null);
    assert.doesNotMatch(climbLabel(climbPacing(st,what),near,far),/PB/);
  }
  st.attempt.assisted=true;
  assert.equal(climbPacing(st,book).gap,null);
  const partial=start({...spawn("imported"),s:road.length-2000});
  assert.equal(climbPacing(partial,book).gap,null);
  step(partial,2010);
  assert.equal(climbPacing(partial,book),null);
  assert.deepEqual(scoreRide(null,partial).records,{});
});

test("partial Companion cues omit missing data and delegate units to the viewer",()=>{
  assert.equal(climbLabel({gap:69},near,far),"1:09 behind PB");
  assert.equal(climbLabel({gap:-.15},near,far),"On PB pace");
  assert.equal(climbLabel({gap:null,ramp:null},near,far),"");
  assert.equal(climbLabel({ramp:{grade:.10,distance:5}},near,far),"Max 10.0% now");
  assert.equal(climbLabel({ramp:{grade:.10,distance:1610}},near,()=>"1 mi"),"Max 10.0% in 1 mi");
});

test("the steepest remaining ramp follows the road ahead and drops out on descent",t=>{
  t.after(()=>installCourse(null));
  assert.equal(climbPacing(spawn("lake")),null);
  for(const i of summits.keys()){
    const r=installCourse(summitCourse(i));
    const st=spawn("imported");
    for(const s of [0,r.length*.53,r.length-87]){
      st.s=s;
      const {remaining,ramp}=climbPacing(st);
      close(remaining,r.length-s);
      close(ramp.length,Math.min(250,remaining));
      assert.ok(ramp.distance>=0&&ramp.distance+ramp.length<=remaining+.0001);
      const grade=d=>{
        const dy=at({...st,s:d+ramp.length}).y-at({...st,s:d}).y;
        return dy/Math.sqrt(ramp.length**2-dy**2);
      };
      close(grade(s+ramp.distance),ramp.grade);
      for(let d=s;d+ramp.length<=r.length;d+=5)assert.ok(grade(d)<=ramp.grade+.0005);
    }
    assert.equal(climbPacing({...st,dir:-1}),null);
  }
  installCourse({...summitCourse(0),code:null});
  assert.equal(climbPacing(spawn("imported")),null);
});

test("free rides compare like sides of a pass and keep the fastest complete ascent only",()=>{
  const r=roads[9];
  const begin=(dir=1)=>start({name:"free",edge:r.id,s:dir>0?0:r.length,dir,pick:null});
  const st=begin();
  step(st,100,21);
  assert.equal(climbPacing(st).gap,null);
  assert.equal(scoreRide(null,st).climbs,undefined);
  step(st,r.climb-90);
  const first=scoreRide(null,st);
  close(first.climbs["9:1"].seconds,1+r.climb/5);
  assert.equal(climbPacing(st,first),null);
  assert.deepEqual(first.records,{});
  const again=begin();
  step(again,50,9);
  close(climbPacing(again,first).gap,-1.5);
  step(again,r.climb,3000);
  assert.deepEqual(scoreRide(first,again).climbs,first.climbs);
  const back=begin(-1);
  step(back,100,17);
  const reverse=climbPacing(back,first);
  assert.equal(reverse.gap,null);
  close(reverse.remaining,r.length-r.climb-100);
  step(back,r.length-r.climb-90);
  const book=scoreRide(first,back);
  close(book.climbs["9:-1"].seconds,(r.length-r.climb)/5-3);
  assert.equal(climbPacing(back,book),null);
  assert.deepEqual(Object.keys(book.climbs["9:-1"]),["seconds","trace"]);
});

test("a junction splits the tick across roads and a U-turn, jump or group assist invalidates the ascent",()=>{
  const arrive=()=>{
    const st=start({name:"free",edge:0,s:roads[0].length-12,dir:1,pick:1});
    step(st,20,4);
    assert.equal(st.edge,9);
    close(climbPacing(st).elapsed,1.6);
    return st;
  };
  const valid=arrive();
  step(valid,roads[9].climb);
  close(scoreRide(null,valid).climbs["9:1"].seconds,roads[9].climb/5);
  for(const kind of ["turn","jump","assist"]){
    const st=arrive();
    if(kind==="turn"){st.dir=-1;step(st,3);st.dir=1;}
    if(kind==="jump")st.s+=300;
    if(kind==="assist")st.attempt.assisted=true;
    step(st,roads[9].climb);
    assert.equal(scoreRide(null,st).climbs,undefined);
  }
});

test("a clockwise pass earns the same passport stamps as the opposite ascent, without a course medal",()=>{
  const road=roads[9];
  const st=start(spawn("cervo",-1));
  step(st,road.length-road.climb-1);
  assert.deepEqual(st.attempt.peaks,[]);
  assert.equal(crossesSummit(road,st.s,st.dir,1),true);
  step(st,1);
  assert.equal(crossesSummit(road,st.s,st.dir,1),false);
  const book=scoreRide(null,st);
  assert.deepEqual(book.peaks,[road.name]);
  assert.deepEqual(book.roads,[]);
  assert.ok(book.climbs["9:-1"]);
  step(st,road.climb+5);
  assert.equal(st.edge,0);
  step(st,roads[0].length);
  const finished=scoreRide(null,st);
  assert.deepEqual(finished.roads,[road.name,roads[0].name]);
  assert.deepEqual(finished.records,{});
  assert.deepEqual(finished.weeks,{});
  const again=start(spawn("cervo"));
  step(again,road.length+2);
  const both=scoreRide(finished,again);
  assert.deepEqual(both.peaks,[road.name]);
  assert.deepEqual(both.roads,finished.roads);
  assert.deepEqual(Object.keys(both.climbs).sort(),["9:-1","9:1"]);
});

test("clockwise passport stamps require an unassisted ride from the road entrance",()=>{
  const road=roads[9];
  for(const kind of ["late","summit","jump","turn","assist"]){
    const st=start({...spawn("cervo",-1),s:kind==="late"?road.length-300:kind==="summit"?road.climb:road.length});
    if(kind==="jump")st.s-=1000;
    if(kind==="turn"){st.dir=1;step(st,0,1);st.dir=-1;}
    if(kind==="assist")st.attempt.assisted=true;
    step(st,st.s+1);
    const book=scoreRide(null,st);
    assert.deepEqual(book.peaks,[],kind);
    assert.deepEqual(book.roads,[],kind);
  }
});

test("clockwise junctions start a new passport road and a fresh climb clock",()=>{
  const st=start({name:"free",edge:2,s:5,dir:-1,pick:1});
  step(st,10);
  assert.equal(st.edge,9);
  close(climbPacing(st).elapsed,1);
  step(st,st.s+1);
  const book=scoreRide(null,st);
  assert.deepEqual(book.roads,[roads[9].name]);
  assert.deepEqual(book.peaks,[roads[9].name]);
});

test("starting at the top of a signature climb cannot award the ascent on the return",t=>{
  t.after(()=>installCourse(null));
  const road=installCourse(summitCourse(1));
  const st=start(spawn("imported",-1));
  assert.equal(crossesSummit(road,st.s,st.dir,10),false);
  step(st,road.length+1);
  step(st,road.length+1);
  const book=scoreRide(null,st);
  assert.deepEqual(book.peaks,[]);
  assert.deepEqual(book.roads,[]);
  assert.deepEqual(book.records,{});
});
