import test from "node:test";
import assert from "node:assert/strict";
import { frameQuality, cameraPose } from "../../../fitness/alpine-scene.js";
import { cover, terrain } from "../../../fitness/alpine-land.js";
import { fixture } from "./fixtures/fitness-social.mjs";
import { rideWorld } from "../../../functions/_fit-social.js";
import { cleanState } from "../../../functions/_fitness.js";
import { roads, circuits, at, travel, spawn, plan, left, fork, riderPhysics, advance, pedalStroke } from "../../../fitness/alpine-course.js";
import { appendSample, asActivity, newRide, trainerCommand } from "../../../fitness/ride-recorder.js";
import { readFit, SUB } from "../../../fitness/fit.js";
import { fitFromActivity, activityFromFit } from "../../../fitness/formats.js";

test("All tours join continuously in both directions, with flat roads, long climbs and hairpins",()=>{
  assert.equal(roads.length,16);
  assert(roads.slice(0,8).every(r=>r.points.every(p=>p.grade===0 && p.y===16)));
  assert(plan("traverse").gain>2200 && plan("lake").length>21000);
  assert(plan("bianca").climb>7000 && plan("lungo").climb>6500);
  const pass=roads[12].points;
  assert(pass.some(p=>p.forward<7 && p.bend<-.05));
  assert(pass.some(p=>p.forward<7 && p.bend>.05));
  for(const name of Object.keys(circuits))for(const dir of [-1,1]){
    const st=spawn(name,dir), start=at(st);
    if(name==="free"){
      assert.equal(left(st),125);
      st.pick=1;
      const road=fork(st).high;
      travel(st,127);
      assert.equal(st.edge,road.id);
      assert.equal(st.pick,null);
      assert.equal(fork(st).choice,0);
      st.dir*=-1;
      travel(st,127);
    }else{
      const loop=plan(name,dir);
      for(const segment of loop.list) {
        assert.equal(st.edge,segment.id);
        const before=at(travel(st,left(st)-.01)),after=at(travel(st,.02));
        assert(Math.hypot(before.x-after.x,before.y-after.y,before.z-after.z)<.021);
      }
    }
    const finish=at(st);
    assert(Math.hypot(start.x-finish.x,start.y-finish.y,start.z-finish.z)<.02);
  }
});

test("The same map and scene land cover includes woods, farmland, snow, sand and water",()=>{
  assert(terrain(1200,-1400)<0);
  const sample=(x,z)=>cover(x,z,terrain(x,z));
  assert(sample(-1280,-3290)[2]>.8);
  assert(sample(-4200,-610)[0]>.8);
  assert(sample(1300,3910)[1]>.8);
  let trees=0,fields=0,rock=0;
  for(const r of roads)for(let i=0;i<r.points.length;i+=50){
    const {x,z}=r.points[i];
    const [forest,crop,beach]=sample(x,z);
    assert(forest>=-1e-8 && forest+crop+beach<=1.00001);
    if(forest>.55)trees++;
    if(crop>.6)fields++;
    if(terrain(x*2.3,z*2.3)>1500)rock++;
  }
  assert(trees>8 && fields>8 && rock>8);
});

test("Private body measurements and kit drive drag, acceleration, climbing and coasting",()=>{
  const profile={heightCm:183.3,weight:74.5,set:["heightCm","weight"]};
  assert.deepEqual(cleanState({profile}).profile,profile);
  assert.deepEqual(cleanState({profile:{weight:-2,heightCm:296}}).profile,{});
  const ride=(rider,name="lake",dir=1,watts=220)=>{
    const st=travel(spawn(name,dir),1200);
    for(let i=0;i<45;i++)advance(st,1,{pwr:watts},rider);
    return st;
  };
  const rider=riderPhysics(75,175);
  assert.equal(rider.mass,84);
  assert(rider.cda>.32 && rider.cda<.34);
  assert(ride(riderPhysics(75,185)).speed<ride(riderPhysics(75,165)).speed);
  assert(ride(riderPhysics(75,175,"tops")).speed<ride(rider).speed);
  assert(ride(rider).speed<ride(riderPhysics(75,175,"drops")).speed);
  const climbing=ride(rider,"bianca");
  assert(ride(riderPhysics(60,175),"bianca").speed>climbing.speed);
  assert(ride(riderPhysics(75,175,"hoods",16),"bianca").speed<climbing.speed);
  assert(climbing.ascent>8 && climbing.speed>2.8 && climbing.speed<3.1);
  const descent=travel(spawn("bianca"),1200);
  descent.dir=-1;
  for(let i=0;i<12;i++) advance(descent,1,{pwr:0},rider);
  assert(descent.speed>7 && descent.ascent===0);
  assert.equal(ride(rider,"lake",1,0).speed,0);
  assert.equal(ride(rider,"bianca",1,0).speed,0);
});

test("Power has priority, sensor estimates stay out of recordings, gaps cannot advance the bike",()=>{
  const a=spawn("lake"),b=spawn("lake"),rider=riderPhysics(72,172);
  advance(a,1,{pwr:140,spd:34,cad:140},rider,50);
  for(let j=0;j<10;j++)advance(b,.1,{},rider,140);
  assert(Math.abs(a.s-b.s)<1e-6);
  assert(advance(spawn("lake"),1,{spd:6},rider)>0);
  assert(advance(spawn("lake"),1,{cad:80},rider)>0);
  assert.equal(advance(spawn("lake"),1,{pwr:0,spd:20,cad:70},rider,100),0);
  const before={...a};
  assert.equal(advance(a,60,{pwr:300},rider),0);
  assert.deepEqual(a,before);
  const ride=newRide(true,Date.now());
  ride.physics=rider;
  ride.world=a;
  for(let i=0;i<=10;i++){
    if(i)ride.distance+=advance(a,1,{},rider,180);
    appendSample(ride,i,{spd:a.speed,ele:at(a).y});
  }
  const act=asActivity(ride,"Lake Alba");
  assert(!act.physics && !act.world && !act.s.pwr && !act.s.lat && !act.s.lon);
  const file=fitFromActivity(act,{dist:ride.distance,moving:10});
  assert.equal(readFit(file).messages.session[0].subSport,SUB.virtual);
  const [saved]=activityFromFit(file,"alba.fit");
  assert(saved.indoor && saved.virtual && saved.s.dist.at(-1)>0 && !saved.s.pwr);
});

test("FTMS gradients are signed hundredths of a percent, limited on climbs and descents",()=>{
  const slope=n=>[...trainerCommand("terrain",n,true).bytes];
  assert.deepEqual(slope(21),[17,0,0,232,3,45,34]);
  assert.deepEqual(slope(-13),[17,0,0,224,252,45,34]);
  assert.deepEqual(slope(4.3),[17,0,0,174,1,45,34]);
  assert.throws(()=>trainerCommand("terrain",3,false));
});

test("Live positions require mutual approval and exclude private details, muted and blocked friends",async t=>{
  const {sql,env,run}=await fixture();
  t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal";
  const query=async()=> (await rideWorld(env,b,{op:"list"})).riders;
  const pos={edge:7,s:65,dir:-1,speed:8,pick:0};
  await assert.rejects(query(),{status:403});
  await run(a,"enable");await run(b,"enable");
  const A=(await run(a)).me.id,B=(await run(b)).me.id;
  await assert.rejects(rideWorld(env,a,{op:"join",...pos,dir:2}),{status:400});
  await run(b,"follow",{id:A});await run(a,"approve",{id:B});
  const session=(await rideWorld(env,a,{op:"join",...pos,weight:60,lat:45})).session;
  assert.deepEqual(await query(),[]);
  await run(a,"follow",{id:B});await run(b,"approve",{id:A});
  const [row]=await query();
  assert.equal(row.id,A);
  assert.deepEqual(Object.keys(row).sort(),["id","name","handle","updated",...Object.keys(pos)].sort());
  const pulse={op:"move",session,...pos,s:60};
  await rideWorld(env,a,pulse);
  assert.equal((await query())[0].s,60);
  await run(b,"mute",{id:A});
  assert.deepEqual(await query(),[]);
  sql.exec("DELETE FROM fs_mutes");
  sql.prepare("INSERT INTO pg_links(a,b,status,created_at) VALUES(?,?,'blocked',?)").run(a,b,Date.now());
  assert.deepEqual(await query(),[]);
  sql.exec("DELETE FROM pg_links");
  const next=await rideWorld(env,a,{op:"join",...pos});
  await rideWorld(env,a,{op:"leave",session});
  await assert.rejects(rideWorld(env,a,pulse),{status:409});
  assert.equal((await query()).length,1);
  await rideWorld(env,a,{op:"leave",session:next.session});
  await assert.rejects(rideWorld(env,a,{...pulse,session:next.session}),{status:409});
  assert.deepEqual(await query(),[]);
  await rideWorld(env,a,{op:"join",...pos});
  sql.exec("UPDATE fs_world SET updated=updated-13000");
  assert.deepEqual(await query(),[]);
  await rideWorld(env,a,{op:"join",...pos});
  await run(a,"disable");
  assert.equal(sql.prepare("SELECT count(*) n FROM fs_world").get().n,0);
});

test("Frame pacing responds to the display budget and recovers quality gradually",()=>{
  for(const hz of [60,90,120,144]){
    const timing=frameQuality(),budget=1000/hz;
    for(let i=0;i<200;i++)assert.equal(timing.sample(budget,budget),1);
    for(let i=0;i<20;i++)timing.sample(2*budget,budget);
    const reduced=timing.sample(budget,budget);
    assert(reduced<1 && reduced>.5);
    for(let i=0;i<750;i++)timing.sample(budget,budget);
    assert.equal(timing.sample(budget,budget),1);
  }
});

test("Frame rate does not change travel or crank speed. Freewheeling levels the cranks and leaves wheels turning",()=>{
  const rider=riderPhysics(72,178);
  const trial=hz=>{
    const pose={angle:.1,spin:0,rpm:83,stand:0,tuck:0},st=spawn("lake");
    for(let i=0;i<hz*4;i++){
      advance(st,1/hz,{pwr:212},rider);
      pedalStroke(pose,1/hz,st.speed,.105,83);
    }
    assert(pose.stand>.99);
    return {pose,st};
  };
  const a=trial(60);
  for(const hz of [90,120,144]){
    const b=trial(hz);
    assert(Math.abs(a.st.s-b.st.s)<.05);
    assert(Math.abs(a.pose.angle-b.pose.angle)<.0001);
  }
  const spin=a.pose.spin;
  for(let i=0;i<360;i++)pedalStroke(a.pose,1/120,17,-.08,0,false);
  assert(a.pose.tuck>.98 && a.pose.stand<.01 && a.pose.rpm<1);
  assert(Math.abs(Math.sin(a.pose.angle))<.001);
  assert.notEqual(a.pose.spin,spin);
});

test("Camera roll, lookahead and changes of view are continuous on tight bends",()=>{
  const st=spawn("serra");
  const bend=roads[st.edge].points.find(p=>p.bend>.05);
  st.s=bend.s;st.speed=7;
  const p=at(st),chase=cameraPose(st,p,null,0,0,false,false);
  const next=cameraPose(st,p,chase.rig,1,1/120,false,false);
  assert(chase.rig.bank>0);
  assert(next.rig.rear<chase.rig.rear && next.rig.rear>3.8);
  const cockpit=cameraPose(st,p,chase.rig,1,1/120,false,true);
  assert(cockpit.cockpit && cockpit.rig.bank===0);
  for(const v of [chase,next,cockpit]){
    assert(Math.abs(Math.hypot(...v.up)-1)<1e-6);
    assert(Math.abs(Math.hypot(...v.right)-1)<1e-6);
    assert(v.eye.every(Number.isFinite));
  }
});
