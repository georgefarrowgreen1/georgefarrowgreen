import test from "node:test";
import assert from "node:assert/strict";
import {nextRegroup} from "../../../fitness/astra-club.js";
import {installCourse,spawn,travel,roads,publicRoads} from "../../../fitness/alpine-course.js";
import {cafes} from "../../../fitness/alpine-land.js";
import {summitCourse} from "../../../fitness/astra-expeditions.js";
import {rideWorld} from "../../../functions/_fit-social.js";
import {fixture} from "./fixtures/fitness-social.mjs";

test("Rolling regroup follows the selected road and direction without moving the rider",()=>{
  const st={...spawn("free"),speed:10,lane:1.7,pick:1},before={...st};
  assert.equal(nextRegroup(st).name,"Harbour Café");
  assert.deepEqual(st,before);
  const past=travel({...st},40);
  assert.equal(nextRegroup(past,-7),undefined);
  assert.equal(nextRegroup({...past,dir:-1}).point,-7);
  assert.equal(nextRegroup({...past,tt:true}),undefined);
  const hill=spawn("serra"),peak=nextRegroup(hill);
  assert.equal(peak.point,12);
  assert.equal(peak.distance,roads[12].climb);
  // The café and the summit share this road. Whichever comes first wins.
  const pass={...hill,edge:30,s:15500};
  assert.equal(nextRegroup(pass).point,-30);
  assert.equal(nextRegroup({...pass,s:16400}).point,30);
  assert.equal(nextRegroup({...pass,s:16400,dir:-1}).point,-30);
  const fork={...hill,edge:11,s:roads[11].length-200,pick:1};
  assert.ok(Math.abs(nextRegroup(fork,12).distance-peak.distance-200)<.001);
  assert.equal(nextRegroup({...fork,pick:0},12),undefined);
});

test("Only official summit courses have a rolling regroup on the imported road",t=>{
  t.after(()=>installCourse(null));
  const source=summitCourse(1);
  installCourse(source);
  const st=spawn("imported");
  assert.equal(nextRegroup(st).point,24);
  assert.equal(nextRegroup({...st,dir:-1}),undefined);
  installCourse({...source,code:"f".repeat(32)});
  assert.equal(nextRegroup(st),undefined);
});

test("A regroup pin exists only for current riding friends, never spectators, private routes or lists",async t=>{
  const {run,env,sql}=await fixture();t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal",c="leo-internal";
  for(const id of [a,b,c])await run(id,"enable");
  const A=(await run(a)).me.id,B=(await run(b)).me.id;
  for(const [src,dst,id,who] of [[a,b,B,A],[b,a,A,B]]){
    await run(src,"follow",{id});await run(dst,"approve",{id:who});
  }
  const pos={op:"join",paths:4,volcano:true,edge:7,dir:1,s:984,pick:0,speed:7};
  const pin={...pos,meet:-7,broadcast:{metres:94,seconds:15}};
  for(const meet of [0,5,"-7",24,-30.1,{name:"Café"},1000]){
    await assert.rejects(rideWorld(env,a,{...pos,meet}),{status:400});
  }
  for(const {id,gain} of publicRoads)if(gain>60)await rideWorld(env,a,{...pos,edge:id,meet:id});
  for(const {edge} of cafes)await rideWorld(env,a,{...pos,edge,meet:-edge});
  const summit={...pos,edge:24,course:summitCourse(1).code,meet:24};
  await assert.rejects(rideWorld(env,a,{...summit,course:"a".repeat(32)}),{status:400});
  await assert.rejects(rideWorld(env,a,{...summit,dir:-1}),{status:400});
  await rideWorld(env,a,summit);
  assert.equal((await rideWorld(env,b,summit)).riders[0].meet,24);
  const {session}=await rideWorld(env,a,pin);
  for(const op of ["list","watch"]){
    const {riders}=await rideWorld(env,b,{op});
    assert.equal(riders.length,1);
    assert.equal("meet" in riders[0],false);
    assert.equal(riders[0].scene,undefined);
  }
  assert.equal((await rideWorld(env,c,pos)).riders.length,0);
  assert.equal((await rideWorld(env,b,pos)).riders[0].meet,-7);
  await rideWorld(env,a,{...pos,op:"move",session});
  assert.equal((await rideWorld(env,b,pos)).riders[0].meet,undefined);
  await rideWorld(env,a,{...pin,op:"move",session});
  await rideWorld(env,a,{op:"leave",session});
  assert.equal((await rideWorld(env,b,pos)).riders.length,0);
});
