import test from "node:test";
import assert from "node:assert/strict";
import {advance,spawn,travel,riderPhysics,roads,packetRiders,riderTimeline,installCourse} from "../../../fitness/alpine-course.js";
import {field,raceStep} from "../../../fitness/astra-expeditions.js";

const body=riderPhysics(72,178);
const rider=(dir=1)=>({...spawn("lake",dir),s:100,speed:10,lane:1.41,metres:0,seconds:0});
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+" vs "+b);

test("A moving wheel offers the same draft over a long update and consecutive 100 ms steps",()=>{
  for(const dir of [1,-1])for(const duration of [.5,1,3]){
    const a=rider(dir),b={...a},lead=travel({...a},1.5),copy={...lead};
    const distance=advance(a,duration,{pwr:175},body,0,{},[lead]);
    let total=0;
    for(let i=0;i<duration*10;i++){
      total+=advance(b,.1,{pwr:175},body,0,{},[travel({...lead},i)]);
    }
    assert(a.draft>.39);
    close(distance,total);close(a.speed,b.speed);close(a.draft,b.draft);
    assert.deepEqual(lead,copy);
  }
});

test("A wake crosses a shared junction and leaves immediately on a different branch",()=>{
  for(const dir of [1,-1]){
    const start=rider(dir);
    start.s=dir>0?roads[start.edge].length-4:4;
    const same={...start},split={...start};
    const lead=travel({...start},2);
    advance(same,.4,{pwr:175},body,0,{},[lead]);
    advance(split,.4,{pwr:175},body,0,{},[{...lead,pick:2}]);
    assert(same.draft>.36);
    assert.equal(split.draft,0);
    assert(same.speed>split.speed);
  }
});

test("A rider coming back down an imported road cannot tow a rider still heading out",t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Test hill",line:[[0,0,0],[0,0,100]]});
  const me={...spawn("imported"),s:96,speed:2,lane:1};
  const lead={...me,s:98,speed:10};
  advance(me,.1,{pwr:0},body,0,{},[lead]);
  assert(me.draft>0);
  advance(me,.4,{pwr:0},body,0,{},[travel({...lead},1)]);
  assert.equal(me.dir,1);
  assert.equal(me.draft,0);
});

test("A live rider behind never lends a draft, including when a packet arrives mid-step",()=>{
  const me=rider(),solo={...me};
  const row={...me,id:"alex",name:"Alex",s:79,updated:1000};
  const old=packetRiders([row],[],1000,0,0);
  const fresh=packetRiders([{...row,s:101.5,updated:3250}],old,3250,2250,0);
  const sample=riderTimeline(fresh,old);
  close(sample(2000)[0].s,99);
  close(sample(2300)[0].s,102);
  advance(me,.5,{pwr:175},body,0,{},t=>sample(2000+t*1000));
  advance(solo,.5,{pwr:175},body);
  assert.deepEqual(me,solo);
  assert.deepEqual(riderTimeline(fresh)(2000),[],"no position before joining");
  assert.deepEqual(riderTimeline([],fresh)(2300),[],"removed riders leave immediately");
  assert.equal(sample(7250)[0].speed,0);
  assert.deepEqual(sample(14250),[]);
});

test("Live and virtual wheels agree through a reordered update and a delayed duplicate",()=>{
  const me=rider(),paced={...me},lead=travel({...me},1.5);
  const row={...lead,id:"a",s:81.5,name:"Alex",updated:1000};
  const other={...row,id:"b",s:400,name:"Sam"};
  const old=packetRiders([row,other],[],1000,0,0);
  const next=packetRiders([other,{...row,s:104,updated:3250}],old,3300,2350,100);
  const sample=riderTimeline(next,old);
  advance(me,.5,{pwr:175},body,0,{},t=>sample(2000+t*1000));
  advance(paced,.5,{pwr:175},body,0,{},[lead]);
  close(me.speed,paced.speed);close(me.s,paced.s);close(me.draft,paced.draft);
  assert(me.draft>.39);
  const duplicate=packetRiders([other,{...row,s:104,updated:3250}],next,5700,5120,270);
  const stale=riderTimeline(duplicate,next);
  const behind={...me,s:141,speed:2};
  advance(behind,.1,{pwr:0},body,0,{},t=>stale(6900+t*1000));
  assert(behind.draft>0);
  advance(behind,.5,{pwr:0},body,0,{},t=>stale(7000+t*1000));
  assert.equal(behind.draft,0);
});

test("The peloton sees the rider at the start of the tick, never five metres into the future",()=>{
  const me=rider(),finished=travel({...me,metres:5,seconds:.5},5);
  const [peer]=field(me,200,1);
  peer.lane=me.lane;
  raceStep([peer],finished,.5,{},1000,me);
  assert.equal(peer.draft,0);
  close(peer.effort,peer.body.cp);
});
