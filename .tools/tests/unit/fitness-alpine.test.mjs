import test from "node:test";
import assert from "node:assert/strict";
import { initialView } from "../../../fitness/alpine.js";
import { boardwalk, camber, verge, waterfront } from "../../../fitness/alpine-scenery.js";
import { lighting } from "../../../fitness/alpine-light.js";
import { frameQuality, cameraPose } from "../../../fitness/alpine-scene.js";
import { cover, terrain } from "../../../fitness/alpine-land.js";
import { fixture } from "./fixtures/fitness-social.mjs";
import { rideWorld } from "../../../functions/_fit-social.js";
import { cleanState } from "../../../functions/_fitness.js";
import { powerWindow, survey } from "../../../fitness/alpine-desktop.js";
import { publicRoads,roads, circuits, at, travel, spawn, plan, left, fork, roadGap, riderPhysics, advance, pedalStroke, paceGroup } from "../../../fitness/alpine-course.js";
import { appendSample, asActivity, newRide, trainerCommand } from "../../../fitness/ride-recorder.js";
import { readFit, SUB } from "../../../fitness/fit.js";
import { fitFromActivity, activityFromFit } from "../../../fitness/formats.js";

test("Astra setup fits the chosen route to the map and starts free rides at the junction",()=>{
  const position=at(spawn("free"));
  assert.deepEqual(initialView({position},350,300),{level:3,x:position.x,z:position.z});
  for(const name of Object.keys(circuits).filter(id=>id!=="free")){
    for(const dir of [1,-1]){
      const route=plan(name,dir);
      for(const [w,h] of [[288,159],[320,355],[533,170],[840,330]]){
        const {level,x,z,fit}=initialView(route,w,h);
        assert.equal(level,0,"Zoom out always returns to the full itinerary");
        assert(fit>0);
        let extent=0;
        for(const road of route.list)for(const p of road.points){
          extent=Math.max(extent,Math.abs(p.x-x)*fit/(w/2-28),Math.abs(p.z-z)*fit/(h/2-27));
        }
        assert(Math.abs(extent-1)<1e-6,name+" uses the available space without clipping the road or pins");
      }
    }
  }
});

test("All tours join continuously in both directions, with flat roads, long climbs and hairpins",()=>{
  assert.equal(publicRoads.length,32);
  assert(roads.slice(0,8).every(r=>r.points.every(p=>p.grade===0 && p.y===16)));
  assert(plan("traverse").gain>2200 && plan("lake").length>21000);
  assert(plan("bianca").climb>7000 && plan("lungo").climb>6500);
  const pass=roads[12].points;
  // Switchbacks are spiral-arc-spiral bends of about 25 m radius.
  assert(pass.some(p=>p.forward<11 && p.bend<-.035));
  assert(pass.some(p=>p.forward<11 && p.bend>.035));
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
  for(const r of publicRoads)for(let i=0;i<r.points.length;i+=50){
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
  assert.equal(ride(riderPhysics(75,175,"tops")).speed,ride(rider).speed);
  assert.equal(ride(riderPhysics(75,175,"drops")).speed,ride(rider).speed);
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
  for(const standing of [true,false]){
    await rideWorld(env,a,{...pulse,standing,pwr:2000,cad:105});
    const [peer]=await query();
    assert.equal(peer.standing,standing);
    assert(!("scene" in peer||"pwr" in peer||"cad" in peer||"broadcast" in peer));
  }
  await assert.rejects(rideWorld(env,a,{...pulse,standing:{pwr:2000}}),{status:400});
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
    assert(pose.stand<.01,"a short steep ramp stays seated");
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

test("The chase camera stays behind the complete bike on climbs, hairpins and reversals",()=>{
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  for(const portrait of [true,false])for(const reduced of [false,true]){
    let was;
    for(const dir of [1,-1])for(const edge of [7,9,12,14]){
      const st={...spawn("free",dir),edge,speed:7};
      for(const sample of roads[edge].points.filter((p,i)=>i%34===0 || Math.abs(p.bend)>.05)){
        st.s=sample.s;
        const p=at(st),v=cameraPose(st,p,was,1/120,portrait,reduced);
        const axis=[p.fx,0,p.fz];
        const offset=[p.x-v.eye[0],p.y-v.eye[1],p.z-v.eye[2]];
        assert(dot(offset,axis)>4);
        assert(v.eye[1]>p.y+1);
        assert(Math.abs(Math.hypot(...v.up)-1)<1e-6);
        assert(Math.abs(Math.hypot(...v.right)-1)<1e-6);
        if(reduced)assert.equal(v.rig.bank,0);
        if(was && was.dir===dir && !reduced && Math.hypot(p.x-was.x,p.z-was.z)<=10)
          assert(Math.abs(was.bank-v.rig.bank)<.012);
        // Project the back tyre and helmet after the actual chase adjustment.
        const frame=v;
        if(was && Math.hypot(p.x-was.x,p.z-was.z)>10)
          assert.deepEqual(v.rig,cameraPose(st,p,null,0,portrait,reduced).rig);
        for(const [z,y] of [[-.77,.1],[.35,1.77]]){
          const a=[offset[0]+p.fx*z-1.41*p.fz,offset[1]+y+z*p.grade+camber(p.bank,1.41),offset[2]+p.fz*z+1.41*p.fx];
          const depth=dot(a,frame.forward);
          assert(depth>2.9);
          assert(Math.abs(dot(a,frame.up)*frame.fy/depth)<.93);
          assert(Math.abs(dot(a,frame.right)*frame.fy/depth)<(portrait?.4:1));
        }
        was=v.rig;
      }
    }
  }
});

test("Every light preset has a usable sun direction and a distinct sky",()=>{
  const presets=Object.values(lighting);
  assert.deepEqual(presets.map(l=>l.name),["Alpine day","Golden hour","Blue hour","Moonlight","First light"]);
  assert.equal(new Set(presets.map(l=>l.sky.join())).size,presets.length);
  for(const {sun,twilight,fill,beam} of presets){
    assert(sun[1]>0 && Math.hypot(sun[0],sun[2])>.05);
    assert(twilight>=0 && twilight<=1);
    assert([...fill,...beam].every(v=>Number.isFinite(v) && v>0));
  }
});

test("The virtual group holds staggered lines and follows a chosen fork both ways",()=>{
  for(const dir of [1,-1]){
    const st=travel(spawn("free",dir),117);
    st.pick=1;st.speed=8;
    const snapshot={...st};
    for(const seconds of [0,5,12,57]){
      const group=paceGroup(st,seconds);
      assert.equal(group.length,15);
      assert(group.every(r=>Math.abs(r.lane-1.41)>.54 && Math.abs(r.lane)<3.45));
      assert.equal(group[0].edge,st.edge);
      assert.equal(group.at(-1).edge,fork(st).high.id);
      for(const r of group){
        assert.equal(r.speed,st.speed);
        assert.equal(r.dir,st.dir);
        assert(Number.isFinite(at(r).x));
      }
    }
    assert.deepEqual(st,snapshot);
  }
});
test("Roadside meshes remain finite and arch over the rider lane",()=>{
  const check=v=>{assert.equal(v.length,3);assert(v.every(Number.isFinite));};
  let arches=0,boats=0;
  const mesh={
    quad(a,b,c,d,col,n,k){
      for(const p of [a,b,c,d,col])check(p);
      if(k===11){
        const floor=Math.min(a[1],b[1],c[1],d[1]);
        assert(floor>start.y+2);
        arches++;
      }
      if(a[1]<2)boats++;
    },
    tube(a,b){check(a);check(b);},
    vertex(p,n){check(p);check(n);}
  };
  const start=roads[12].points.find(p=>p.s>=5820),i=roads[12].points.indexOf(start);
  verge(mesh,mesh,{a:start,b:roads[12].points[i+1],i,edge:12},()=>({dist:8,y:start.y}),()=>start.y,()=>.45,false);
  assert(arches>=6);
  assert(boardwalk(0,530) && !boardwalk(0,303) && !boardwalk(12,530));
  waterfront(mesh,terrain);
  assert(boats>20);
});

test("The desktop elevation chart follows the whole circuit in either direction",()=>{
  for(const name of ["lake","serra","traverse"])for(const dir of [-1,1]){
    const route=plan(name,dir);
    const samples=survey(name,dir,route.length);
    assert.equal(samples[0].distance,0);
    assert.equal(samples.at(-1).distance,route.length);
    for(const sample of samples){
      const expected=at(travel(spawn(name,dir),sample.distance));
      assert(Math.hypot(sample.x-expected.x,sample.y-expected.y,sample.z-expected.z)<.001);
      assert(Math.abs(sample.grade-expected.grade)<.001);
    }
    assert.deepEqual(new Set(samples.map(p=>p.road)),new Set(route.list.map(r=>r.name)));
  }
});

test("Rider gaps follow the road through hairpins and only bridge a shared fork",()=>{
  for(const dir of [1,-1]){
    // Ride the same hairpin section from both ends, avoiding the straight descent.
    const a=spawn("serra",dir);
    if(dir<0)a.s=3500;
    const b=travel({...a},3500);
    assert.equal(roadGap(a,b),3500);
    assert.equal(roadGap(b,a),-3500);
    assert(Math.hypot(at(a).x-at(b).x,at(a).z-at(b).z)<2000);
    assert.equal(roadGap(a,{...b,dir:-dir}),null);
    const before={...spawn("free",dir),pick:1},after=travel({...before},135);
    assert.equal(roadGap(before,after),135);
    assert.equal(roadGap(after,before),-135);
    assert.equal(roadGap({...before,pick:0},after),null);
    assert.equal(roadGap(before,travel({...before},135+roads[after.edge].length)),null);
  }
});

test("The power chart samples ride seconds once, includes zeroes and ignores sensor gaps",()=>{
  const sample=powerWindow();
  assert.equal(sample(0,undefined).avg,null);
  sample(2,150);
  assert.equal(sample(2,180).avg,180);
  assert.equal(sample(3,0).avg,90);
  assert.equal(sample(4,null).avg,90);
  assert.equal(sample(61,120).avg,100);
  assert.equal(sample(62,undefined).avg,60);
  assert.equal(sample(63,null).avg,120);
  assert.equal(sample(150,null).readings.length,0);
  for(let i=151;i<260;i++)sample(i,150);
  assert.equal(sample(260,100).readings.length,60);
});

test("Desktop resolution increases only on stable frames and drops on overload or resize",()=>{
  const quality=frameQuality(),budget=1000/60;
  for(let i=0;i<119;i++)assert.equal(quality.sample(budget,budget,1.3),1);
  const raised=quality.sample(budget,budget,1.3);
  assert(raised>1 && raised<1.1);
  for(let i=0;i<1200;i++)assert(quality.sample(budget,budget,1.3)<=1.3);
  assert.equal(quality.sample(0,budget,1.3),1.3);
  assert.equal(quality.sample(0,budget),1);
  for(let i=0;i<20;i++)quality.sample(3*budget,budget,1.3);
  assert(quality.sample(0,budget,1.3)<1);
});

import {projectCourse,installCourse,IMPORTED,windFlow,airflow,roadSurface,outfit} from "../../../fitness/alpine-course.js";
import {dayCycle} from "../../../fitness/alpine-light.js";
import {conditions} from "../../../fitness/alpine.js";
test("Astra links six extra mountain roads and both bay arenas in either direction",()=>{
  assert(roads.reduce((n,r)=>n+r.length,0)>340000);
  assert(roads.filter(r=>r.peak>1500).length>=3);
  assert(roads[22].climb>20000);
  for(let i=16;i<24;i++){
    assert(roads[i].up<.18&&roads[i].down<.18);
    assert(roads[i].length<61000);
    const route=plan("pass"+(i-16));
    assert.equal(route.list[0].id,i);
    for(const dir of [-1,1]){
      const s=spawn("free",dir);
      s.edge=(i-dir+8)%8;s.s=dir===1?roads[s.edge].length-1:1;
      s.pick=2;
      const before=at(s),after=at(travel(s,2));
      assert.equal(s.edge,i);
      assert(Math.hypot(before.x-after.x,before.z-after.z)<2.01);
    }
  }
});
test("Alpine relief stays within the road cut on each high pass",()=>{
  for(const id of [17,18,19,20,22,23,25,26,27,28,29,30,31]){
    const {points,name}=roads[id];
    // The local road mesh meets the distant relief 36 metres out. A
    // misaligned pass creates vertical walls or a floating horizon here.
    for(let j=0;j<points.length;j+=7){
      const p=points[j];
      if(p.y<600&&id<25)continue;
      assert(Math.abs(terrain(p.x,p.z)-p.y)<20,name+" at "+Math.round(p.s)+" m");
      for(const side of [-36,36]){
        const y=terrain(p.x-p.fz*side,p.z+p.fx*side);
        assert(Math.abs(y-p.y)<40,name+" verge at "+Math.round(p.s)+" m");
      }
    }
  }
});
test("Imported courses handle dateline, climbs, missing heights and automatic turnarounds",async t=>{
  t.after(()=>installCourse(null));
  const input=[[179.998,0,10],[-179.999,0,null],[-179.997,0,44]];
  const course=await projectCourse(input,"Hills");
  const copy=await projectCourse(input,"A different name");
  assert.equal(copy.code,course.code);
  assert.equal(course.flat,false);
  assert.equal(course.code.length,32);
  const r=installCourse(course);
  assert(r.length>550 && r.length<560);
  assert.equal(plan("imported").gain,34);
  assert(Math.abs(plan("imported",-1).gain)<.001);
  const s=spawn("imported");
  assert.equal(s.edge,IMPORTED);
  assert(Math.abs(at(s).grade-.061)<.005);
  s.speed=4.5;
  travel(s,r.length+14);
  assert.equal(s.dir,-1);
  assert.equal(s.speed,4.5,"The automatic turn itself preserves approach speed");
  assert(Math.abs(left(s)-(r.length-14))<.001);
  assert(Number.isFinite(terrain(at(s).x,at(s).z)));
  assert.equal((await projectCourse(input.map(v=>v.slice(0,2)),"Flat")).flat,true);
  await assert.rejects(projectCourse([[0,0],[0,.1]],""),/gap/);
  await assert.rejects(projectCourse([[0,1],[0,1]],""),/100 m/);
  await assert.rejects(projectCourse([[2,1],[NaN,2]],""),/Invalid/);
});
test("Wind cues point downwind in world space and agree with drag on either side of a turn",()=>{
  const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+" vs "+b);
  for(const [dir,x,z] of [[0,0,1],[90,-1,0],[180,0,-1],[270,1,0],[405,-Math.SQRT1_2,Math.SQRT1_2]]){
    const weather={wind:36,dir},flow=windFlow(weather);
    near(flow.dx,x);near(flow.dz,z);near(flow.speed,10);
    for(const [fx,fz] of [[0,-1],[.6,.8],[-.6,-.8]]){
      const {head,side}=airflow({speed:7},{fx,fz},weather);
      near(-head*fx+side*fz,10*x);
      near(-head*fz-side*fx,10*z);
    }
  }
  assert.equal(windFlow({}).speed,0);
});

test("A single windsock stands clear of traffic on shore, bay and summit approaches in both detail tiers",()=>{
  const samples=[[7,spawn("free").s],[16,550],[22,roads[22].climb]];
  for(const [edge,start] of samples)for(const economy of [false,true]){
    const points=roads[edge].points,index=points.findIndex(p=>p.s>start);
    const fabric=[];
    const render=dist=>{
      for(let i=index;points[i].s<start+75;i++){
        const a=points[i-1];
        const mesh={tube(){},quad(){},vertex(p,n,c,u,v,k){
          if(k===28&&u>=0)fabric.push({a,p,n,u,v});
        }};
        verge(mesh,mesh,{edge,a,b:points[i],i},()=>({dist,y:a.y}),()=>a.y,()=>.4,economy);
      }
    };
    render(3);assert.equal(fabric.length,0,"another road occupies this shoulder");
    render(6);
    assert(fabric.length>0&&fabric.length<=660);
    assert.equal(new Set(fabric.map(v=>v.p.join())).size,1);
    const {p:[x,y,z],a:post}=fabric[0];
    assert(post.s>start+35,"allow time to see the wind before passing the post");
    assert(Math.hypot(x-post.x,z-post.z)>6&&y-post.y>4);
    assert(fabric.every(v=>[...v.n,v.u,v.v].every(Number.isFinite)));
    assert(fabric.find(v=>v.u===0).v>fabric.find(v=>v.u===1).v,"the sleeve tapers downwind");
  }
});

test("Draft, wind and line choice affect drag, braking and reserve preserve real efforts",()=>{
  const st={...spawn("lake"),speed:10,lane:1};
  const p=at(st),leader=travel({...st},2);
  const wake=airflow(st,p,{},[leader]).draft;
  assert(wake>.3&&wake<=.46);
  assert(airflow(st,p,{},[{...leader,lane:-2}]).draft<.005);
  assert.equal(airflow(st,p,{},[{...leader,dir:-1}]).draft,0);
  const athlete=riderPhysics(70,174,"drops",8,{ftp:210});
  const result=(weather,others=[])=>{
    const copy={...st};
    advance(copy,2,{pwr:210},athlete,0,weather,others);
    return copy.speed;
  };
  assert(result({},[leader])>result({}));
  assert(result({wind:22,dir:90})<result({wind:22,dir:270}));
  const stop={...st,brake:true};advance(stop,1,{},athlete,200);
  assert(stop.speed<6);
  const sim={...st,reserve:0},real={...sim};
  advance(sim,3,{},athlete,450);advance(real,3,{pwr:450},athlete);
  assert(real.speed>sim.speed&&real.reserve===0);
  assert.equal(roadSurface({edge:4,s:999}),"Gravel");
  assert.equal(roadSurface({edge:0,s:408}),"Timber");
  const neutral=riderPhysics(77,180,"hoods",9,{equal:true});
  assert.deepEqual(neutral,riderPhysics(77,180,"hoods",7,{equal:true,frame:3,wheel:2}));
  assert.deepEqual(outfit([9,2,99,1,-1]),[9,2,0,1,0,0,0,0]);
});
test("Conditions use the forecast hour when available, with a shared cycle and simulated fallback",()=>{
  assert.deepEqual(dayCycle(0),dayCycle(2880000));
  assert(dayCycle(0).sky[2]>dayCycle(1440000).sky[2]);
  const hour={wind:17,dir:309,t:13000,temp:-2,code:75,rain:1};
  const weather=conditions("forecast",[hour],220,14000);
  assert(weather.snow&&weather.wet>0&&weather.wind===17&&weather.dir===309);
  assert.match(conditions("forecast",[hour],220,5200000).label,/Simulated/);
  assert.equal(conditions("clear",null,320).wind,0);
});
test("Watching requires mutual approval, explicit broadcast, matching course and an active session",async t=>{
  const {env,sql,run}=await fixture();
  t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal";
  await run(a,"enable");await run(b,"enable");
  const A=(await run(a)).me.id,B=(await run(b)).me.id;
  const course="a".repeat(32);
  const watch=async (code=course)=>(await rideWorld(env,b,{op:"watch",course:code})).riders;
  const pos={edge:IMPORTED,s:45,dir:1,speed:7,pick:0,course,kit:[4,1,3,2,0,0,1,2],lane:.64};
  const broadcast={metres:92,seconds:13};
  const scene={light:"gold",weather:"rain"};
  const {session}=await rideWorld(env,a,{op:"join",...pos,broadcast,standing:true,scene:{...scene,lat:53}});
  assert.deepEqual(await watch(),[]);
  await run(a,"follow",{id:B});await run(b,"approve",{id:A});
  await run(b,"follow",{id:A});await run(a,"approve",{id:B});
  assert.deepEqual(await watch("b".repeat(32)),[]);
  const [r]=await watch();
  assert.deepEqual(r.broadcast,broadcast);assert.deepEqual(r.scene,scene);assert.equal(r.standing,true);
  assert.deepEqual(r.outfit,pos.kit);assert.equal(r.lane,pos.lane);
  assert(!("course" in r||"session" in r||"place" in r));
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_world").get().n,1);
  await rideWorld(env,a,{op:"move",session,...pos});
  assert.deepEqual(await watch(),[]);
  for(const light of ["night","dawn"]){
    await rideWorld(env,a,{op:"move",session,...pos,broadcast,scene:{light,weather:"rain"}});
    assert.equal((await watch())[0].scene.light,light);
  }
  for(const bad of [{kit:[0]},{kit:[10,0,0,0,0,0,0,0]},{broadcast:{seconds:7}},{broadcast,scene:{light:"unknown",weather:"rain"}},{course:"foo"},{lane:5},{edge:17}])
    await assert.rejects(rideWorld(env,a,{op:"move",session,...pos,...bad}),{status:400});
  await rideWorld(env,a,{op:"move",session,...pos,broadcast});
  await run(b,"mute",{id:A});assert.deepEqual(await watch(),[]);
  sql.exec("DELETE FROM fs_mutes");
  sql.exec("UPDATE fs_world SET updated=0");
  assert.deepEqual(await watch(),[]);
  await assert.rejects(rideWorld(env,a,{op:"move",session,...pos,broadcast}),{status:409});
  assert.deepEqual(await watch(),[]);
});
