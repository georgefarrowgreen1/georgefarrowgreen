import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra,rideWorld,exportSocialData} from "../../../functions/_fit-social.js";
import {visibleStyle} from "../../../fitness/astra-identity.js";
import {garageData} from "../../../fitness/astra-garage.js";
import {cafes,cafeAt} from "../../../fitness/alpine-land.js";
import {roads} from "../../../fitness/alpine-course.js";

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

test("Astra never broadcasts custom kit names, actual measurements or past efforts",async t=>{
  const {env,sql,run}=await fixture();
  t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal";
  await run(a,"enable");await run(b,"enable");
  const A=(await run(a)).me.id,B=(await run(b)).me.id;
  await run(a,"follow",{id:B});await run(b,"approve",{id:A});
  await run(b,"follow",{id:A});await run(a,"approve",{id:B});
  const style={number:86,face:2,secondary:"#776655"};
  await rideWorld(env,a,{op:"join",edge:1,s:100,dir:1,pick:0,speed:4,style:{...style,ftp:300,weight:72,lat:30,club:"Private"}});
  const {riders}=await rideWorld(env,b,{op:"list"});
  assert.deepEqual(riders[0].style,style);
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
