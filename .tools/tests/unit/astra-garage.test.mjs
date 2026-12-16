import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra,rideWorld,exportSocialData} from "../../../functions/_fit-social.js";
import {visibleStyle} from "../../../fitness/astra-identity.js";
import {garageData,suggestLook} from "../../../fitness/astra-garage.js";
import {cafes,cafeAt} from "../../../fitness/alpine-land.js";
import {roads,bikes,kitSizes} from "../../../fitness/alpine-course.js";

test("Astra Garage reads old kits and limits stored outfits to three independent slots",()=>{
  const legacy=[6,2,3,1,0,1,0,1],style={number:413,build:1,face:2,glasses:1,beard:1,primary:"#ef8833",secondary:"#270D13"};
  const before=garageData(legacy);
  assert.deepEqual(before.kit,legacy);
  assert.equal(before.psi,0);
  assert.equal(garageData({kit:legacy,psi:700}).psi,0);
  const data=garageData({kit:legacy,slots:Array(6).fill({kit:legacy,style,psi:60}),style});
  assert.equal(data.slots.length,3);
  assert.deepEqual(data.style,style);
  data.kit[0]=9;data.style.number=13;
  assert.deepEqual(data.slots[0],{kit:legacy,style,psi:60});
  assert.deepEqual(visibleStyle({primary:"rgb(0,0,0)",secondary:"#333",build:3,beard:-1,number:1000,face:null,weight:71}),{});
});

test("One-off avatar fitting returns categorical presets without profile values",()=>{
  assert.equal(suggestLook({weight:62}),null);
  assert.deepEqual(suggestLook({heightCm:162}),{stature:1});
  assert.deepEqual(suggestLook({heightCm:176,weight:72}),{stature:0,build:0});
  assert.deepEqual(suggestLook({heightCm:185,weight:66}),{stature:2,build:1});
  assert.deepEqual(suggestLook({heightCm:180,weight:100}),{stature:0,build:2});
  assert.deepEqual(visibleStyle({weight:62,heightCm:166,age:1,stature:3,framePaint:"#abcd",
    helmetPaint:"red",geometry:1.3,bars:36,finish:-1,hairTint:8,saddle:0,hair:"1"}),{});
});

test("Astra never broadcasts custom kit names, actual measurements or past efforts",async t=>{
  const {env,sql,run}=await fixture();
  t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal";
  await run(a,"enable");await run(b,"enable");
  const A=(await run(a)).me.id,B=(await run(b)).me.id;
  await run(a,"follow",{id:B});await run(b,"approve",{id:A});
  await run(b,"follow",{id:A});await run(a,"approve",{id:B});
  const style={number:86,face:2,secondary:"#776655",geometry:1,bars:2,finish:1,ageLook:2,stature:1,
    hair:1,hairTint:2,saddle:1,framePaint:"#de3210",helmetPaint:"#70aa88"};
  assert.equal(bikes[6].name,"Endurance");
  assert.equal(kitSizes[3],bikes.length);
  const kit=[0,1,0,6,0,1,2,0],join={op:"join",edge:1,s:100,dir:1,pick:0,speed:4};
  await assert.rejects(rideWorld(env,a,{...join,kit:[0,0,0,kitSizes[3],0,0,0,0]}),{status:400});
  await rideWorld(env,a,{...join,kit,style:{...style,ftp:300,weight:72,heightCm:166,age:59,lat:30,club:"Private"}});
  const {riders}=await rideWorld(env,b,{op:"list"});
  assert.deepEqual(riders[0].style,style);
  assert.deepEqual(riders[0].outfit,kit);
  assert.deepEqual(JSON.parse(sql.prepare("SELECT scene FROM fs_world_view").get().scene),{style});
});

test("Club meeting places are on the map, club-managed and expire with membership",async t=>{
  const {env,sql,run}=await fixture();t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal";
  await run(a,"enable");await run(b,"enable");
  const {id}=await run(a,"createClub",{name:"The Loops",place:"Holt",sport:"ride",about:"Open club",goal:200});
  const set=(who,cafe)=>astra(env,who,{op:"base",club:id,cafe});
  const read=async who=>(await astra(env,who,{op:"bases"})).clubs;
  for(const c of cafes){
    assert(c.s>20&&roads[c.edge].length>c.s+20);
    assert.equal(cafeAt(c.edge,c.s),c);
    await set(a,c.edge);
    assert.equal((await read(a))[0].cafe,c.edge);
  }
  await assert.rejects(set(a,24),{status:400});
  assert.deepEqual(await read(b),[]);
  await run(b,"joinClub",{id});
  await assert.rejects(set(b,3),{status:404});
  await set(b,null);
  assert.equal((await read(b))[0].cafe,cafes.at(-1).edge);
  assert.deepEqual((await exportSocialData(env,b)).astraBases,[]);
  assert.equal((await exportSocialData(env,a)).astraBases[0].club,id);
  await run(b,"leaveClub",{id});
  assert.deepEqual(await read(b),[]);
  await set(a,null);
  assert.equal((await read(a))[0].cafe,null);
  await set(a,7);
  sql.prepare("DELETE FROM pg_users WHERE id=?").run(a);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_astra_bases").get().n,0);
});
