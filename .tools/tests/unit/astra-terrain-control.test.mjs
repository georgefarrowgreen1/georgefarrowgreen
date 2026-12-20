import test from "node:test";
import assert from "node:assert/strict";
import {Trainer,terrainLoad,trainerCommand} from "../../../fitness/ride-recorder.js";

const packet=state=>trainerCommand("terrain",state.grade,true,state.rolling).target;

test("A sharp crest releases resistance progressively as the front wheel approaches",()=>{
  const grade=t=>t<2.5 ? .06 : -.07;
  const samples=[],loads=[];
  let state={time:0,grade:6,rolling:45};
  for(let t=.5;t<2.5;t+=.5){
    state=terrainLoad(state,t*1000,{grade:grade(t),strength:100,
      ahead:seconds=>{samples.push(seconds);return grade(t+seconds);}});
    loads.push(packet(state));
  }
  assert.deepEqual(samples.slice(0,4),[.5,1,1.5,2]);
  assert.deepEqual(loads,[5.9,5.8,5.5,5.1]);
  // A late change of exit can withdraw the hint immediately.
  const other=terrainLoad(state,2500,{grade:.06,strength:100,ahead:()=>.12});
  assert(other.grade>state.grade&&other.grade<=6);
});

test("A steep approach stays flat until the climb starts, then eases into the ramp",()=>{
  const road={grade:0,strength:100,ahead:()=>.16};
  let state=terrainLoad(null,0,road);
  state=terrainLoad(state,500,road);
  assert.equal(packet(state),0);
  road.grade=.16;
  state=terrainLoad(state,1000,road);
  assert.equal(packet(state),.3);
  state=terrainLoad(state,1500,road);
  assert.equal(packet(state),.9);
  // A late acknowledgement cannot store up more than a second of load.
  state=terrainLoad(state,4300,road);
  assert.equal(packet(state),2.1);
});

test("An exit, U-turn or shift cannot preview a future uphill or exceed the FTMS envelope",()=>{
  for(const strength of [0,50,100]){
    let time=0,state=terrainLoad(null,time,{grade:0});
    for(let i=0;i<120;i++){
      time+=[400,500,602,1800][i%4];
      const dt=Math.min(1,(time-state.time)/1000);
      const road={grade:i%40<20 ? .25 : -.25,strength,gear:i%40<20?12:1};
      const next=terrainLoad(state,time,{...road,ahead:s=>s===1?NaN:-road.grade});
      assert(next.grade<=terrainLoad(state,time,road).grade+1e-9);
      assert(next.grade-state.grade<=1.2*dt+1e-9);
      // An easier gear may drop the load at once, by at most two points.
      assert(state.grade-next.grade<=1.8*dt+2+1e-9);
      assert(packet(next)>=-8&&packet(next)<=10);
      state=next;
    }
  }
});

test("Terrain preview cannot claim control or restart a dropped trainer",async t=>{
  const writes=[],point=new EventTarget();
  point.writeValueWithResponse=bytes=>{
    writes.push([...bytes]);
    point.value=new DataView(Uint8Array.of(128,bytes[0],1).buffer);
    point.dispatchEvent(new Event("characteristicvaluechanged"));
  };
  const pair=()=>new Trainer(point,{terrain:true},assert.fail);
  let time=0,reading=0;
  t.mock.method(performance,"now",()=>time);
  const trainer=pair(),road={grade:.12,ahead:()=>.12,strength:100};
  await trainer.follow(road,time);
  assert.deepEqual(writes,[]);
  await trainer.begin({reading:()=>reading});
  await trainer.follow(road,time);
  time=500;
  await trainer.follow(road,time);
  assert.deepEqual(writes.map(w=>w[0]),[0,7,17,17]);
  time=10000;
  await trainer.follow(road,time);
  reading=time=10500;
  await trainer.follow(road,time);
  assert(trainer.dataExpired);
  await trainer.stop();
  trainer.disconnect();
  const replacement=pair();
  await replacement.follow(road,11000);
  assert.deepEqual(writes.map(w=>w[0]),[0,7,17,17,8]);
  await replacement.begin();
  await replacement.follow(road,11500);
  assert.deepEqual(writes.at(-1),[17,0,0,0,0,45,34]);
  await replacement.stop();
  replacement.disconnect();
});
