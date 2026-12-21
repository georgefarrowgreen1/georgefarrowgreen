import test from "node:test";
import assert from "node:assert/strict";
import {rideWorld} from "../../../functions/_fit-social.js";
import {fixture} from "./fixtures/fitness-social.mjs";

// The service's half of a renewed presence (fitness/alpine.js liveGroup):
// twelve silent seconds end a session, its next move is refused, and only a
// new join from the rider's current position puts them back among friends.
test("a lapsed session refuses its move, and a new join restores the rider for mutual friends",async t=>{
  const {env,run,sql}=await fixture();t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal";
  for(const id of [a,b])await run(id,"enable");
  const A=(await run(a)).me.id,B=(await run(b)).me.id;
  for(const [src,dst,id,who] of [[a,b,B,A],[b,a,A,B]]){
    await run(src,"follow",{id});await run(dst,"approve",{id:who});
  }
  let now=Date.now();
  t.mock.method(Date,"now",()=>now);
  const at=s=>({edge:0,s,dir:1,speed:12,pick:0});
  const first=await rideWorld(env,a,{op:"join",...at(1000)});
  const friend=await rideWorld(env,b,{op:"join",...at(900)});
  assert.deepEqual(friend.riders.map(r=>r.id),[A]);
  // Maya's tab is suspended; Alex keeps riding.
  now+=6000;
  assert.equal((await rideWorld(env,b,{op:"move",session:friend.session,...at(972)})).riders.length,1);
  now+=6001;
  assert.deepEqual((await rideWorld(env,b,{op:"move",session:friend.session,...at(1044)})).riders,[]);
  await assert.rejects(rideWorld(env,a,{op:"move",session:first.session,...at(1150)}),{status:409});
  assert.deepEqual((await rideWorld(env,b,{op:"move",session:friend.session,...at(1050)})).riders,[]);
  const renewed=await rideWorld(env,a,{op:"join",...at(1150)});
  assert.notEqual(renewed.session,first.session);
  assert.deepEqual(renewed.riders.map(r=>r.id),[B]);
  const [back]=(await rideWorld(env,b,{op:"move",session:friend.session,...at(1056)})).riders;
  assert.deepEqual([back.id,back.s],[A,1150]);
  // The session it replaced stays dead: a late pulse cannot move the rider.
  await assert.rejects(rideWorld(env,a,{op:"move",session:first.session,...at(5)}),{status:409});
  assert.equal(sql.prepare("SELECT metres FROM fs_world WHERE rider=?").get(a).metres,1150);
});
