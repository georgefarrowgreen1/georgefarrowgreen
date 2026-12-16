import test from "node:test";
import assert from "node:assert/strict";
import {wheelLines} from "../../../fitness/astra-club.js";
import {advance,riderPhysics,riderTimeline,spawn,travel} from "../../../fitness/alpine-course.js";

const me={...spawn("free"),speed:9,lane:.5};
const friend=(gap,extra={})=>travel({...me,id:"alex",label:"Alex",received:1000,lane:1.5,...extra},gap);

test("A wheel follows the chosen exit in both directions, never an adjacent branch",()=>{
  for(const dir of [1,-1]){
    const before=travel({...me,...spawn("free",dir),speed:9,pick:1},120);
    const after=travel({...before,id:"sam",received:1000},8);
    assert.notEqual(before.edge,after.edge);
    assert.equal(wheelLines(before,[after],1000)[0].gap,8);
    assert.deepEqual(wheelLines({...before,pick:0},[after],1000,"sam"),[]);
    assert.deepEqual(wheelLines(before,[{...after,dir:-dir}],1000,"sam"),[]);
  }
});

test("Wheel choices are ordered by road gap and limited to live, reachable friends",()=>{
  const riders=[friend(9),friend(4,{id:"bea"}),friend(-3),friend(1),friend(6,{speed:0}),
    friend(7,{ghost:true}),friend(7,{received:2001}),friend(19,{id:"jo"})];
  const before=structuredClone(riders);
  assert.deepEqual(wheelLines(me,riders,2000).map(r=>r.id),["bea","alex"]);
  assert.deepEqual(wheelLines(me,riders,2000,"jo").map(r=>r.id),["bea","alex","jo"]);
  assert.deepEqual(wheelLines(me,[friend(21)],2000,"alex"),[]);
  assert.deepEqual(wheelLines(me,riders,8000,"alex"),[]);
  assert.deepEqual(wheelLines({...me,brake:true},riders,2000,"alex"),[]);
  assert.deepEqual(wheelLines({...me,tt:true},riders,2000),[]);
  assert.deepEqual(riders,before);
});

test("A passing wheel or a rapidly closing gap suspends the line change",()=>{
  const passing=friend(-6,{id:"bea",speed:16,lane:1.1});
  assert.equal(wheelLines(me,[friend(7),passing],2000)[0].lane,null);
  assert.equal(wheelLines(me,[friend(4,{speed:5})],2000)[0].lane,null);
  assert.equal(wheelLines(me,[friend(7)],2000)[0].lane,1.5);
});

test("Out-of-phase two-second updates retain the selection until the live forecast stops",()=>{
  const group=riderTimeline([friend(9)]);
  const rider=travel({...me},36);
  assert.equal(wheelLines(rider,group(5000),5000,"alex")[0].id,"alex");
  assert.deepEqual(wheelLines(rider,group(6000),6000,"alex"),[]);
});

test("Holding a wheel steers at the normal rate with the same physics as a manual line",()=>{
  const riders=[friend(7,{lane:3.45})],body=riderPhysics(73,177),effort={pwr:178,cad:86};
  const before={...me},target=wheelLines(me,riders,2000)[0].lane;
  assert.deepEqual(me,before);
  assert.equal(target,3.2);
  const held={...me,targetLane:target},manual={...me,targetLane:3.2};
  for(let i=0;i<4;i++){
    advance(held,.5,effort,body,0,{},riders);
    advance(manual,.5,effort,body,0,{},riders);
    assert.deepEqual(held,manual);
    assert.ok(held.lane>me.lane&&held.lane-me.lane<=1.35*.5*(i+1)+1e-6);
  }
});
