import test from "node:test";
import assert from "node:assert/strict";
import {validChase} from "../../../fitness/astra-contract.js";
import {installMetal,metalPacket} from "../../astra-mac/Web/metal.js";
import {spawn,travel} from "../../../fitness/alpine-course.js";

// The Mac host closes the Metal mirror for the rest of a ride on one packet
// outside its bounds. Local values the ride doesn't own must stay inside.
test("A saved camera, speed or distance outside the host's bounds never closes the Metal mirror",()=>{
  const base={...spawn("free"),metres:120,pose:{angle:1,spin:2,stand:0,tuck:0,line:1.41}};
  const riders=Array.from({length:4},(_,i)=>travel({...base},i*3+4));
  for(const chase of [{distance:5,height:-3},{distance:-9,height:9},{distance:NaN,height:Infinity},{distance:"far"}]){
    for(const speed of [-4,0,9,400,NaN]){
      for(const metres of [-5,0,4096,1e7,Infinity,NaN]){
        const st={...base,chase,speed,metres};
        const packet=JSON.parse(JSON.stringify(metalPacket(st,riders,"day",100,false)));
        assert(validChase(packet),JSON.stringify({chase,speed,metres}));
        assert(packet.metres>=0&&packet.metres<4096);
      }
    }
  }
  const near=metalPacket({...base,chase:{distance:-.4,height:-.2},speed:11},riders,"day",100,false);
  assert.deepEqual(near.view,[-.4,-.2,.5]);
});

// The host drops its skyline when no frame arrives for two seconds (the ride
// window was covered, so the page stopped drawing) and shows plain foothills.
// A sweep is sent once, so without a fresh one the foothills stayed until the
// rider was 32 m further on: for as long as they stood still.
test("After a stall the Metal mirror sends the skyline again, from the same bearing",async()=>{
  const prior=globalThis.window,w=globalThis.window={};
  try{
    const packets=[];
    installMetal(async(_,{packet})=>{packets.push(packet);return true;},()=>true);
    w.astraMetalEnable(60);
    const me=spawn("lake");
    let now=0;
    const step=async(count,gap=17)=>{
      for(let i=0;i<count;i++){
        now+=gap;
        w.astraMetalFrame(me,[],"day",now,false);
        await new Promise(resolve=>setImmediate(resolve));
      }
    };
    await step(32);
    const first=packets.at(-1).ridge;
    assert.equal(first?.length,64);
    // Standing still, an unbroken feed never repeats the sweep.
    await step(40);
    assert.equal(packets.filter(p=>p.ridge).length,1);
    // A pause shorter than the host's two seconds changes nothing either.
    await step(1,1500);
    await step(40);
    assert.equal(packets.filter(p=>p.ridge).length,1);
    // Past it, the same skyline arrives again within 32 frames, not turned.
    await step(1,2500);
    await step(30);
    assert.equal(packets.filter(p=>p.ridge).length,1);
    await step(1);
    assert.deepEqual(packets.at(-1).ridge,first);
    assert(packets.every(p=>p.turn===0));
    assert.equal(packets.length,32+40+1+40+1+30+1);
  }finally{
    if(prior===undefined)delete globalThis.window;else globalThis.window=prior;
  }
});

// Moving the mirror's window to a display with another refresh rate reports
// the new rate. That used to start the skyline from a new bearing while the
// host still showed the old sweep, so the mountains jumped sideways for half
// a second whenever the rider had turned since.
test("A new refresh rate keeps the Metal skyline's bearing; a mirror switched back on starts afresh",async()=>{
  const prior=globalThis.window,w=globalThis.window={};
  try{
    const packets=[];
    installMetal(async(_,{packet})=>{packets.push(packet);return true;},()=>true);
    w.astraMetalEnable(60);
    const me=spawn("lake");
    let now=0;
    const step=async count=>{
      for(let i=0;i<count;i++){
        now+=17;
        w.astraMetalFrame(me,[],"day",now,false);
        await new Promise(resolve=>setImmediate(resolve));
      }
    };
    await step(32);
    const first=packets.at(-1).ridge;
    assert.equal(first?.length,64);
    me.dir*=-1;
    await step(1);
    const turned=packets.at(-1).turn;
    assert(Math.abs(Math.abs(turned)-Math.PI)<1e-5);
    w.astraMetalEnable(120);
    await step(1);
    assert.equal(packets.at(-1).turn,turned,"the sweep on the host keeps its bearing");
    await step(31);
    assert.deepEqual(packets.at(-1).ridge,first,"and the same sweep is sent again");
    assert.equal(packets.filter(p=>p.ridge).length,2);
    // Covered, then visible again: the host cleared its skyline, so this is a new bearing.
    w.astraMetalEnable(0);
    w.astraMetalEnable(60);
    await step(1);
    assert.equal(packets.at(-1).turn,0);
    await step(31);
    assert.equal(packets.at(-1).ridge?.length,64);
    assert.notDeepEqual(packets.at(-1).ridge,first);
  }finally{
    if(prior===undefined)delete globalThis.window;else globalThis.window=prior;
  }
});
