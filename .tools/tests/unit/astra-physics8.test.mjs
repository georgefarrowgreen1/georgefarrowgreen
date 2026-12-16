import test from "node:test";
import assert from "node:assert/strict";
import {advance,at,physicsHz,riderPhysics,roads,spawn} from "../../../fitness/alpine-course.js";
import {rideStream} from "../../../fitness/astra-club.js";
import {Sensors} from "../../../fitness/ride-recorder.js";

const rider=riderPhysics(73,179,"hoods",8,{ftp:300});
const bike=()=>({...spawn("lake"),s:904,speed:11,lane:1.4});
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+" vs "+b);

test("Astra integrates the same sixty forces per second in small and delayed input windows",()=>{
  assert.equal(physicsHz,60);
  const ride=windows=>{
    const st={...bike(),targetLane:-1},steps=[];
    let time=0;
    for(const dt of windows){
      advance(st,dt,{pwr:2000},rider,0,{wind:15,dir:74},t=>{steps.push(time+t);return [];});
      time+=dt;
    }
    assert.equal(steps.length,60);
    steps.forEach((t,i)=>close(t,i/60));
    close(st.joules,2000);
    return st;
  };
  const reference=ride([1]);
  for(const hz of [2,10,30,60]){
    const st=ride(Array(hz).fill(1/hz));
    for(const field of ["s","speed","lane","reserve","stand","ascent","frontLoad","fatigue"])
      close(st[field],reference[field]);
  }
  const before={...reference};
  assert.equal(advance(reference,5.01,{pwr:2000},rider),0);
  assert.deepEqual(reference,before);
});

test("Sub-window trainer surges and a final partial window preserve real work, including coasting",()=>{
  const sensors=new Sensors(),item={values:{}},st=bike();
  sensors.devices.set("trainer",item);
  const notify=(t,w)=>sensors.read(item,"trainer",new DataView(Uint8Array.of(65,0,w&255,w>>8).buffer),t);
  let last=0;
  function tick(t){
    const {watts}=sensors.powerWindow(last,t);
    advance(st,(t-last)/1000,{pwr:watts},rider);
    last=t;
  }
  notify(0,180);notify(78,2000);tick(99);
  notify(134,0);tick(207);tick(251);
  close(st.joules,.078*180+.056*2000);
  for(const pressure of [.25,.5,1]){
    const slow={...st,brake:pressure},fast={...st,brake:pressure/2};
    advance(slow,.1,{pwr:0},rider);advance(fast,.1,{pwr:0},rider);
    assert(slow.speed<fast.speed);
  }
});

test("Steady 2 Hz poses burst at 10 Hz for attacks, braking, turns and steering without exposing sensors",t=>{
  let now=0;
  t.mock.method(performance,"now",()=>now);
  const frames=[];
  const ws={readyState:1,protocol:"astra-v1",bufferedAmount:0,
    send(data){
      assert(data.length<=256);
      const frame=JSON.parse(data);
      assert.deepEqual(Object.keys(frame).sort(),["coasting","dir","edge","lane","pick","s","sampleMs","seq","speed","standing"]);
      frames.push({now,frame});
    },close(){}};
  const stream=rideStream("test",()=>true,()=>ws);
  stream.roster([{id:"friend"}],"a".repeat(96),0,0);
  const st=bike();
  assert(Math.abs(at(st).bend)*st.speed<.09);
  function tick(watts=190,coasting=false){
    stream.tick(st,now,watts,coasting);
    if(frames.at(-1)?.now===now)ws.onmessage({data:JSON.stringify({ack:frames.at(-1).frame.seq,now})});
    now+=100;
  }
  for(let i=0;i<11;i++)tick();
  assert.deepEqual(frames.map(f=>f.now),[0,500,1000]);
  for(let i=0;i<8;i++)tick(925);
  assert.deepEqual(frames.slice(3).map(f=>f.now),[1100,1200,1300,1400,1500,1600,1700,1800]);
  for(let i=0;i<5;i++)tick(925);
  assert.equal(frames.at(-1).now,2300);
  for(const change of [{brake:true},{lane:1.3},{pick:1},{speed:10.7}]){
    Object.assign(st,change);
    tick(925);
    assert.equal(frames.at(-1).now,now-100);
    st.brake=false;
    for(let i=0;i<12;i++)tick(925);
  }
  tick(925,true);
  assert.equal(frames.at(-1).frame.coasting,true);
  assert.equal(frames.at(-1).now,now-100);
  st.edge=spawn("bianca").edge;
  const bend=roads[st.edge].points.find(p=>Math.abs(p.bend)*st.speed>.09);
  assert(bend);
  st.s=bend.s;
  for(let i=0;i<20;i++){
    tick(925,true);
    assert.equal(frames.at(-1).now,now-100);
  }
  ws.bufferedAmount=100;
  const n=frames.length;
  tick();tick();
  assert.equal(frames.length,n);
  ws.bufferedAmount=0;
  tick();
  assert.equal(frames.length,n+1);
  stream.close();
});
