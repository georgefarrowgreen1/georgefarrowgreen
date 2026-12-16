import assert from "node:assert/strict";
import {test} from "node:test";
import {openDestination,passport} from "../Web/launch.js";
import {installMetal,metalPacket} from "../Web/metal.js";
import {spawn,travel,installCourse,roads,IMPORTED} from "../../../fitness/alpine-course.js";

test("Astra home opens only requested ride sections, preserving recovery and offline privacy",()=>{
  const called=[];
  const target=name=>({textContent:name,dataset:{astraDeck:name},isConnected:true,
    getAttribute:()=>null,click(){called.push(name);},focus(){},scrollIntoView(){}});
  const elements={
    ".ax-deck":{},
    '.as-nav button[aria-controls="as-Garage"]':target("Garage"),
    "button.as-explore-earth":target("Earth"),
    ".ae-region select":target("Region")
  };
  const dialog={querySelector:q=>elements[q],querySelectorAll:()=>["Grand Tour","Events","Passport"].map(target)};
  for(const dest of ["ride","race","progress","explore","garage","clubhouse","unexpected"])openDestination(dialog,dest,false);
  openDestination(dialog,"clubhouse",true);
  delete elements[".ax-deck"];
  openDestination(dialog,"race",false);
  assert.deepEqual(called,["Grand Tour","Passport","Earth","Garage","Events"]);
  assert.deepEqual(passport({rides:3,distance:160934.4,peaks:["a","b"],club:{name:"private"}},true),
    {rides:3,distance:100,peaks:2,imperial:true});
  assert.deepEqual(passport(null),{rides:0,distance:0,peaks:0,imperial:false});
});

test("Local chase packets retain animated poses and respect the selected junction",()=>{
  const start={...spawn("free"),metres:4620,pose:{angle:2,spin:4,stand:0.5,tuck:0.1,line:1.55},outfit:[2,3,2,3,4]};
  const riders=Array.from({length:20},(_,i)=>({...travel({...start},i*2+3),label:"private"}));
  const packet=metalPacket(start,riders,"day",100,false);
  const next=metalPacket({...start,pick:1},riders,"day",100,false);
  assert.equal(packet.actors.length,12);
  assert.equal(packet.actors[0].length,13);
  assert.deepEqual(packet.actors[0].slice(5,13),[2,4,0.5,0.1,0,2,3,4]);
  assert.equal(packet.road.length,67*4);
  assert(packet.road.every(Number.isFinite));
  assert(Math.abs(packet.road[10])<0.01);
  assert(packet.road[14]<-3.9);
  assert(!JSON.stringify(packet).includes("private"));
  assert.notDeepEqual(packet.road,next.road);
  assert.equal(start.metres,4620);
  const high=metalPacket(spawn("grandTour",-1),[],"cycle",250,true);
  assert(high.road[14]<0);
  assert(high.light.every(Number.isFinite));
});

test("An imported GPX turn stays inside the native sample bounds and keeps its GPS private",()=>{
  installCourse({line:[[10,0,0],[10,0,180],[10,10,360]],name:"private",place:[15,21]});
  try{
    const input={...spawn("imported"),s:roads[IMPORTED].length-14};
    const packet=metalPacket(input,[],"gold",100,false);
    assert.equal(packet.road.length,268);
    assert(packet.road.at(-2)<-240);
    assert(!JSON.stringify(packet).includes("private"));
    assert.equal(packet.place,undefined);
  }finally{installCourse(null);}
});

test("Metal mirror is opt-in, single-flight and self-isolates from the WebGL ride on error",async()=>{
  const previous=globalThis.window;
  const w=globalThis.window={};
  try{
    const writes=[];
    let done;
    installMetal((key,data)=>{writes.push(key);return new Promise(resolve=>{done=resolve});},()=>true);
    const st=spawn("free"),draw=t=>w.astraMetalFrame(st,[],"day",t,false);
    draw(5);assert.equal(writes.length,0);
    w.astraMetalEnable(true);draw(10);draw(30);draw(50);
    assert.equal(writes.length,1);
    done(true);await new Promise(resolve=>setImmediate(resolve));
    draw(70);done(false);
    await new Promise(resolve=>setImmediate(resolve));
    draw(90);
    assert.deepEqual(writes,["metalFrame","metalFrame"]);
    w.astraMetalEnable(true);w.astraMetalStop();
    assert.equal(writes[2],"metalStop");
  }finally{
    if(previous===undefined)delete globalThis.window;else globalThis.window=previous;
  }
});
