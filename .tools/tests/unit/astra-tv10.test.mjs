import test from "node:test";
import assert from "node:assert/strict";
import {rideMoments,highlights,instantReplay} from "../../../fitness/astra-tv.js";
import {installCourse,spawn,travel,roads} from "../../../fitness/alpine-course.js";

const broadcast=(ms,id="rider")=>({...spawn("free"),edge:0,s:ms/100,speed:10,lane:1.4,id,
  label:"Test rider",standing:ms>2500,broadcast:{metres:ms/100,seconds:Math.floor(ms/1000)}});

test("Astra TV discovers chapters from recorded motion without needing telemetry or inventing a result",t=>{
  t.after(()=>installCourse(null));
  const course=installCourse({name:"Private track",line:[[0,0,0],[0,50,500],[0,0,1000]]});
  const samples=Array.from({length:101},(_,i)=>{
    const shot=i>85?[[1,0,0,1,1,9,i<92?i*10+2:i*10-2,0,"Test rival"]]:null;
    return [i,course.id,i*10,1,i===30?16:7,i*10,1,null,shot,i>=68&&i<=72];
  });
  const before=structuredClone(samples);
  const moments=rideMoments(samples);
  assert.deepEqual(moments.map(m=>[m.time,m.label]),[[0,"Start"],[30,"Top speed"],[50,"High point"],
    [68,"Out of the saddle"],[92,"Overtake"],[100,"Finish"]]);
  assert.doesNotMatch(JSON.stringify(moments),/Private|Test rival/);
  const cuts=highlights(samples,moments);
  assert(cuts.length>=3&&cuts.every(([lo,hi],i)=>lo>=0&&hi<=100&&lo<hi&&(!i||lo>cuts[i-1][1])));
  assert(moments.every(m=>cuts.some(([lo,hi])=>m.time>=lo&&m.time<=hi)));
  assert.deepEqual(before,samples);
  assert.deepEqual(rideMoments([]),[]);
  assert.deepEqual(rideMoments([[0,0,0,1,0],[2,0,5,1,2]]).map(m=>m.label),["Start","Finish"]);
});

test("Live rewind keeps only ten seconds of motion, interpolates at render time and uses current permissions",()=>{
  const buffer=instantReplay();
  assert.equal(buffer.rewind(0),false);
  for(let ms=0;ms<=40000;ms+=10){
    const rider={...broadcast(ms),label:"Stale name",style:{primary:"#eeeeee"},privateData:"not retained"};
    const rows=[rider];assert.equal(buffer.sample(rows,ms),rows);
  }
  assert.equal(buffer.seconds,10);
  assert(buffer.rewind(40000));
  const now=broadcast(40050);
  const [past]=buffer.sample([now],40050);
  assert.equal(past.s,300.5);
  assert.equal(past.broadcast.metres,300.5);
  assert.equal(past.label,now.label);
  assert.equal(past.style,undefined);
  assert.equal(past.privateData,undefined);
  assert.equal(now.s,400.5);
  assert(buffer.playing);
  const latest=[broadcast(50000)];
  assert.equal(buffer.sample(latest,50000),latest);
  assert.equal(buffer.playing,false);
  assert.equal(buffer.seconds,0);
});

test("A spectator loses the rewind immediately when any broadcast ends, changes rider or restarts",()=>{
  for(const next of [[],[broadcast(5000)],[broadcast(5000),broadcast(5000,"other")],
    [broadcast(5000),broadcast(0,"friend")]]){
    const buffer=instantReplay();
    for(let ms=0;ms<=4000;ms+=100)buffer.sample([broadcast(ms),broadcast(ms,"friend")],ms);
    assert(buffer.rewind(4000));
    assert.equal(buffer.sample(next,5000),next);
    assert.equal(buffer.playing,false);
    assert.equal(buffer.seconds,0);
  }
  const buffer=instantReplay();
  for(let ms=0;ms<=4000;ms+=100)buffer.sample([broadcast(ms)],ms);
  buffer.clear();
  assert.equal(buffer.rewind(4000),false);
});

test("Live rewind follows the signposted road at a junction and never bridges a relocation",()=>{
  const buffer=instantReplay(),start={...broadcast(0),s:roads[0].length-.5,pick:2};
  for(let ms=0;ms<=3000;ms+=100){
    const rider=travel({...start},ms/100);
    if(ms>=2000)rider.s+=800;
    buffer.sample([rider],ms);
  }
  assert(buffer.rewind(3000));
  const sample=ms=>buffer.sample([broadcast(ms)],ms)[0];
  const corner=sample(3075);
  assert.equal(corner.edge,17);
  assert(Math.abs(corner.s-.25)<1e-6);
  assert(sample(4950).s<30);
  assert(sample(5050).s>800);
});
