import {test} from "node:test";
import assert from "node:assert/strict";
import {adaptiveDisplay,suspension} from "../../../fitness/alpine-scene.js";
import {advance,at,dashboardProfile,installCourse,IMPORTED,plan,portal,publicRoads,riderPhysics,roads,roadSurface,spawn,traffic,travel} from "../../../fitness/alpine-course.js";
import {terrain} from "../../../fitness/alpine-land.js";
import {rideMix} from "../../../fitness/alpine-desktop.js";
import {junctionChoices,rideScreen} from "../../../fitness/astra-club.js";
import {conditions} from "../../../fitness/alpine.js";
import {astra,rideWorld} from "../../../functions/_fit-social.js";
import {fixture} from "./fixtures/fitness-social.mjs";

test("Mac profile follows the chosen exit in both directions without moving the rider",()=>{
  for(const dir of [-1,1]){
    const st=spawn("free",dir);
    st.edge=dir===1?0:2;
    st.s=dir===1?roads[st.edge].length-20:20;
    st.pick=1;
    const before={...st},profile=dashboardProfile(st);
    assert.match(profile,/^\d{66}$/);
    assert.deepEqual(st,before);
    assert.notEqual(profile,dashboardProfile({...st,pick:0}));
  }
});
test("Mac pacing adapts to sustained misses, recovery and monitor changes",()=>{
  const pacer=adaptiveDisplay();
  let t=0;
  function seconds(hz,fps,n){
    let drawn=0;
    for(let i=0;i<n*hz;i++)if(pacer(t+=1000/hz,hz,fps))drawn++;
    return drawn;
  }
  assert.equal(seconds(120,119,2),240);
  seconds(120,82,4);
  assert.ok(Math.abs(seconds(120,60,2)-120)<=1);
  seconds(120,60,13);
  seconds(120,120,3);
  assert.equal(seconds(120,120,1),120);
  assert.equal(seconds(60,60,1),60);
  assert.equal(seconds(90,90,1),90);
  assert.ok(Math.abs(seconds(240,120,1)-120)<=1);
});

test("Seven regions are routable in both directions and survive replacing a private GPX",t=>{
  t.after(()=>installCourse(null));
  const original=publicRoads.slice();
  assert.equal(IMPORTED,24);
  assert(!original.some(r=>r.id===24));
  assert(publicRoads.reduce((n,r)=>n+r.length,0)>518000);
  installCourse({name:"Fixture",line:[[0,1,2],[0,2,8],[0,1,15]]});
  assert.equal(roads[24].name,"Fixture");
  installCourse(null);
  assert.equal(roads[24],undefined);
  for(const r of original)assert.equal(roads[r.id],r);
  for(const dir of [-1,1]){
    const st=spawn("grandTour",dir),segments=plan("grandTour",dir).list;
    assert.equal(segments.filter(r=>r.id>24).length,7);
    for(const segment of segments){
      assert.equal(st.edge,segment.id);
      assert(segment.length<61000);
      assert(Math.max(segment.up,segment.down)<.156);
      travel(st,segment.length+.01);
    }
    assert.equal(st.edge,segments[0].id);
    assert(Math.abs(st.s-(dir>0?0:segments[0].length))<.09);
  }
  assert(Math.max(roads[29].up,roads[29].down)<.04);
  const shore=at({edge:29,s:10200,dir:1});
  assert(terrain(shore.x-shore.fz*100,shore.z+shore.fx*100)<0);
  assert(roads[30].peak>2400);
});

test("Riding the seven-region loop closes at the same fork with the advertised ascent",()=>{
  const rider=riderPhysics(72,175);
  for(const dir of [1,-1]){
    const st=spawn("grandTour",dir),route=plan(st.name,dir),visited=[];
    let distance=0;
    for(let second=0;distance<route.length&&second<60000;second++){
      if(st.edge!==visited.at(-1))visited.push(st.edge);
      const pwr=second%500<6?2000:230;
      distance+=advance(st,1,{pwr,cad:85},rider,0,{wet:(second%300)/300,dir:202,wind:15});
    }
    assert(distance>=route.length);
    assert.deepEqual(visited,route.list.map(r=>r.id));
    assert.equal(st.edge,visited[0]);
    assert(Math.abs(st.ascent-route.gain)<1);
  }
});

test("Surface displacement reacts to fork compliance, braking, speed and reduced motion",()=>{
  const rider={...spawn("region2"),s:384,speed:10};
  assert.equal(roadSurface(rider),"Cobbles");
  assert.equal(roadSurface({...rider,edge:27}),"Gravel");
  const response=suspension(rider,0,false);
  assert.notEqual(response[0],response[1]);
  assert(Math.abs(response[1])>Math.abs(suspension(rider,4,false)[1]));
  assert(suspension({...rider,brake:true},4,false)[1]<suspension(rider,4,false)[1]);
  assert.deepEqual(suspension(rider,0,true),[0,0]);
  assert.deepEqual(suspension({...rider,speed:0},0,false),[0,0]);
});

test("Echo, calls, falls, cheering and storms follow road positions and weather",()=>{
  const audio=(edge,s,extra={})=>rideMix({edge,s,speed:11,dir:1,...extra},{cad:83,pwr:256},[],0);
  const rain={conditions:{wet:1,thunder:true}};
  assert.equal(portal(30,14580),0);assert.equal(portal(30,14800),1);assert.equal(portal(30,15110),0);
  assert(audio(30,14800).wind[0]<audio(30,14580).wind[0]);
  assert.equal(audio(30,14800,rain).spray[0],0);
  assert(audio(29,10210).surf[0]>audio(29,320).surf[0]);
  assert(audio(29,10210).gulls[0]>0&&audio(29,320).fans[0]>0);
  assert(audio(31,415).falls[0]>audio(31,650).falls[0]);
  assert.equal(audio(31,415).falls[2],-audio(31,415,{dir:-1}).falls[2]);
  assert(audio(27,1800).birds[0]>0);
  assert.equal(audio(27,1800,{light:"night"}).birds[0],0);
  assert(audio(26,317).cobbles[0]>0);
  assert.equal(audio(26,317).thunder[0],0);
  assert(audio(26,317,rain).thunder[0]>0);
  assert(conditions("thunder",[],22).thunder);
  const forecast=conditions("forecast",[{t:0,code:95,rain:3}],12,45);
  assert(forecast.thunder);
  assert.equal(forecast.label,"Thunderstorm");
  for(const edge of [25,26,27,28,29,30,31]){
    const mix=audio(edge,415,{...rain,speed:0});
    for(const [gain,rate] of Object.values(mix))assert(gain===0&&rate>0);
  }
});

test("Passing traffic uses the opposite lane and shares its clock with the audio mix",()=>{
  for(const dir of [-1,1]){
    const st={edge:29,dir,s:2460,speed:10};
    const t=(740*20-29*167-st.s*dir)/10;
    const before=traffic(st,t-1),car=traffic(st,t),after=traffic(st,t+1);
    assert.equal(car.dir,-dir);
    assert(before.gap>0&&after.gap<0);
    assert.equal(car.s,st.s);
    const sound=dt=>rideMix(st,{},[],t+dt).traffic;
    assert(sound(0)[0]>sound(-1)[0]&&sound(-1)[1]>sound(1)[1]);
    assert.equal(traffic({...st,closedRoad:true},t),null);
    assert.equal(traffic({...st,edge:27},t),null);
    assert.equal(traffic({...st,edge:24},t),null);
  }
});

test("A fourth exit reaches Companion and live friends without exposing unknown edges to previous clients",async t=>{
  const {env,sql,run}=await fixture();t.after(()=>sql.close());
  const a="alex-internal",b="maya-internal";
  for(const id of [a,b])await run(id,"enable");
  for(const [one,two] of [[a,b],[b,a]]){
    await run(one,"follow",{id:(await run(two)).me.id});
    await run(two,"approve",{id:(await run(one)).me.id});
  }
  const call=(action,q={})=>astra(env,a,{op:"companion",action,...q});
  const st={...spawn("lake"),edge:4,s:roads[4].length-32,metres:100,seconds:30,speed:8};
  const frame=()=>rideScreen(st,{pwr:215},{turns:true});
  const {id}=await call("open",{data:frame()});
  const cmd={kind:"turn",edge:4,dir:1,pick:3};
  await call("command",{id,...cmd});
  assert.deepEqual((await call("update",{id,data:frame()})).command,cmd);
  st.pick=3;travel(st,42);
  assert.equal(st.edge,29);
  await call("update",{id,data:frame()});
  const current=(await call("read",{paths:4})).data;
  assert.equal(current.edge,29);assert.equal(junctionChoices(current).length,4);
  const legacy=(await call("read")).data;
  assert.equal(legacy.turns,false);assert.equal(legacy.edge,24);assert(!("s" in legacy));
  const position={op:"join",edge:29,dir:1,s:10,speed:8,pick:3,paths:4};
  await rideWorld(env,a,position);
  assert.equal((await rideWorld(env,b,{op:"list",paths:4})).riders[0].edge,29);
  assert.equal((await rideWorld(env,b,{op:"list"})).riders.length,0);
  for(const edge of [7,24,31,32])await assert.rejects(rideWorld(env,a,{...position,edge}));
  await assert.rejects(call("update",{id,data:{...frame(),volcano:false,edge:31,pick:3}}));
  await assert.rejects(call("command",{id,...cmd,edge:24}));
});
