import test from "node:test";
import assert from "node:assert/strict";
import {IMPORTED,outfit,publicRoads,roadViewGap,spawn,travel} from "../../../fitness/alpine-course.js";
import {livingRoads,roadRiders} from "../../../fitness/astra-expeditions.js";
import {regular,encounterBook,reactionsOnRoad,scheduledGesture} from "../../../fitness/astra-regulars.js";

const road={bend:0,grade:0};
const rider=(index=0)=>({...regular(index),ambient:true,edge:0,s:1200,dir:1,speed:8,lane:1.5});

test("Every district has regulars for all eight abilities with stable independent equipment",()=>{
  const roster=Array.from({length:256},(_,i)=>regular(i));
  assert.equal(new Set(roster.map(r=>r.label)).size,256);
  assert.equal(new Set(roster.map(r=>r.personality)).size,4);
  for(const route of publicRoads){
    const locals=roster.filter(r=>r.home===route.id);
    assert.equal(new Set(locals.map(r=>r.preference)).size,8);
    assert.equal(new Set(locals.map(r=>r.personality)).size,4);
  }
  for(const r of roster){
    assert.notEqual(r.home,IMPORTED);
    assert.equal(r.kit,r.outfit[0]);
    assert.deepEqual(outfit(r.outfit),r.outfit);
    assert.deepEqual(regular(r.regularId),r);
  }
  roster[0].style.face=99;
  assert.notEqual(regular(0).style.face,99);
});

test("Shared actions use the same road clock regardless of arrival and stop under braking",()=>{
  const one=rider(),two=rider(),epoch=192*9000000-one.angle*31;
  for(const [time,action] of [[2.9,"drink"],[11,undefined],[33,"shift"],[161,"shift"]]){
    scheduledGesture(one,road,epoch+time);
    const late={...two};
    scheduledGesture(late,road,epoch+time);
    assert.deepEqual(one,late);
    assert.equal(one.gesture,action);
    if(action)assert(Math.abs(one.gesturePhase-.5)<1e-6);
  }
  for(const changes of [{speed:1},{speed:13},{autoBraking:true},{stand:1},{s:450},{glance:.6}]){
    const other={...two,...changes};
    scheduledGesture(other,road,epoch+2.9);
    assert.equal(other.gesture,undefined);
  }
});

test("A passing cyclist checks over the intended shoulder, a sociable cyclist greets an approaching rider once",()=>{
  const me=Object.freeze({dir:1,speed:7,lane:1.41});
  const behind={...rider(),speed:10},oncoming={...rider(),dir:-1,personality:"Sociable"};
  for(let i=0;i<10;i++){
    reactionsOnRoad(behind,me,road,-11+i*.3,.1,i*.1);
    reactionsOnRoad(oncoming,me,road,28-i*1.5,.1,i*.1);
  }
  assert.equal(behind.gesture,"look");
  assert.equal(behind.gestureSide,1);
  assert.equal(oncoming.gesture,"wave");
  assert.equal(oncoming.gestureSide,-1);
  assert(oncoming.gesturePhase>.5&&oncoming.gesturePhase<1);
  reactionsOnRoad(oncoming,me,road,2,.1,1.8);
  assert.notEqual(oncoming.gesture,"wave");
  reactionsOnRoad(behind,me,{...road,bend:.06},-7,.1,1);
  assert.notEqual(behind.gesture,"look");
});

test("Attacks trigger a limited chase followed by recovery, never a free tow or changed player input",()=>{
  for(const hz of [2,10,60]){
    const keen={...rider(),personality:"Competitive"};
    const tired={...keen,fatigue:.8},far={...keen},calm={...keen,personality:"Cautious"};
    const values=[];
    for(let i=0;i<=45*hz;i++){
      const time=i/hz,me=Object.freeze({speed:8+Math.min(time,2),dir:1});
      const step=(r,gap)=>reactionsOnRoad(r,me,road,gap,1/hz,time);
      const response=step(keen,-4);
      if(time===4||time===20||time===45)values.push(response);
      assert(step(tired,-4)<1);
      assert.equal(step(far,-70),1);
      assert.equal(step(calm,-4),1);
    }
    assert(values[0]>1.4&&values[0]<1.7);
    assert(values[1]<1);
    assert.equal(values[2],1);
    assert.equal(keen.speed,8);
  }
});

test("Passport counts each encounter once per saved ride, including a later decision to ride together",()=>{
  const first=encounterBook(),npc=rider(0);
  const club={ambient:true,id:"club:4-11:27",club:"4-11",joined:true};
  first.meet(npc);
  first.meet({...npc,joined:true});
  first.meet(npc);
  first.meet(club);
  assert.equal(first.read(npc).count,0);
  const summary=first.snapshot();
  assert.equal(summary.length,2);
  assert.deepEqual(summary,first.snapshot());
  const second=encounterBook(JSON.parse(JSON.stringify(summary)));
  const prior=second.read({...npc,id:"road333"});
  assert.equal(prior.count,1);
  assert(prior.last>0&&prior.last<=Date.now());
  assert.equal(prior.together,1);
  assert.equal(second.read(club).together,1);
  second.meet(npc);
  assert.deepEqual(second.read(npc),prior);
  const third=encounterBook(second.snapshot());
  assert.equal(third.read(npc).count,2);
  assert.equal(third.read(npc).together,1);
  assert.equal(third.read(club).count,1);
});

test("A local regular is recognised on a later visit even when their traffic slot changes",()=>{
  const me={...spawn("lake"),s:510,speed:7,lane:1.41,conditions:{}};
  const history=encounterBook(),first=livingRoads(me,"regular",{seed:207,history});
  const partner=first.candidates()[0];
  assert(first.join(partner.id));
  const next=encounterBook(history.snapshot());
  const later=livingRoads(me,"regular",{seed:1,history:next});
  const friend=later.nearby.find(r=>r.regularId===partner.regularId);
  assert.notEqual(friend.id,partner.id);
  assert.equal(friend.label,partner.label);
  assert.deepEqual(friend.outfit,partner.outfit);
  assert.equal(next.read(friend).together,1);
  assert.equal(next.read(later.nearby.find(r=>r.id===partner.id)).together,0);
  assert.equal(next.read(later.all.find(r=>r.remote)).count,0);
});

test("Busier roads introduce visitors without recycling riders who just passed",()=>{
  const me={...spawn("lake"),s:510,speed:8,lane:1.41,conditions:{}};
  const field=roadRiders(me,"busy",207),seen=new Map();
  for(let i=0;i<300;i++){
    const before={...me};
    travel(me,4);
    field.step(.5,before);
    for(const r of field.nearby){
      if(Math.abs(roadViewGap(me,r)??Infinity)>10)continue;
      // The same cyclist may fairly overtake again. Respawning in a
      // different traffic slot almost immediately breaks that continuity.
      if(seen.has(r.regularId))assert.equal(r.id,seen.get(r.regularId),r.label+" at "+i/2+" s");
      seen.set(r.regularId,r.id);
    }
  }
  assert(seen.size>12);
});

test("Only bounded anonymous counters survive, excluding live users and invalid records",()=>{
  const book=encounterBook([null,[0,1,-1,0],[1,1,100,3],["club:7-10:2",1,100,0],["test-user",2,100,1]]);
  book.meet({id:"test-user",label:"Private",regularId:1});
  book.meet({id:"club:4-11:27",club:"4-11"});
  book.meet({ambient:true,id:"test-user",club:"4-11"});
  book.meet({ambient:true,regularId:-1});
  assert.deepEqual(book.snapshot(),[]);
  for(let i=0;i<256;i++)book.meet({...rider(i),track:"Private",hr:144});
  const saved=book.snapshot();
  assert.equal(saved.length,128);
  assert(saved.every(row=>row.length===4&&row.every(Number.isSafeInteger)));
  assert.equal(encounterBook(saved).read(rider(0)).count,0);
  assert.equal(encounterBook(saved).read(rider(255)).count,1);
});
