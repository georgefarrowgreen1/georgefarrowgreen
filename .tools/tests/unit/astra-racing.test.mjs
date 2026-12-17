import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra, rideWorld, exportSocialData} from "../../../functions/_fit-social.js";
import {at, installCourse, spawn, travel, roadGap} from "../../../fitness/alpine-course.js";
import {classify, championshipTable, venues, eventLength} from "../../../fitness/astra-race-rules.js";
import {raceCourse, raceSetup, raceProgress, raceHUD, pickLine, raceRows} from "../../../fitness/astra-racing.js";
import {Sensors} from "../../../fitness/ride-recorder.js";

const alex="alex-internal",maya="maya-internal",leo="leo-internal";
async function setup(t){
  const f=await fixture();
  t.after(()=>f.sql.close());
  const ids={};
  for(const rider of [alex,maya,leo]){await f.run(rider,"enable");ids[rider]=(await f.run(rider)).me.id;}
  for(const [a,b] of [[alex,maya],[maya,alex]]){
    await f.run(a,"follow",{id:ids[b]});await f.run(b,"approve",{id:ids[a]});
  }
  const call=(rider,op,params={})=>astra(f.env,rider,{op,...params});
  const race=(params={})=>call(alex,"create",{kind:"series",title:"Spring series",course:"lake",scope:"friends",start:Date.now(),...params});
  return {...f,call,race,ids};
}
function ride(env,id,rider,kind){
  let session;
  const venue=venues[kind];
  return async(progress,sensor=true,more={})=>{
    const packet=await rideWorld(env,rider,{op:session?"move":"join",room:id,session,edge:24,dir:1,
      pick:0,speed:10,course:venue.code,s:progress%venue.lap,progress,sensor,...more});
    session=packet.session;
    return packet;
  };
}
test("Track and criterium use different closing geometries, continuous laps and a rider clock",t=>{
  t.after(()=>installCourse(null));
  assert.equal(raceCourse({kind:"tt"}),null);
  for(const [kind,venue] of Object.entries(venues)){
    const event={kind,course:"lake",grid:2,series:"private"};
    const road=installCourse(raceCourse(event));
    assert.equal(Math.round(road.length),venue.lap);
    assert(road.points.every(p=>Number.isFinite(p.bend)&&Number.isFinite(p.grade)));
    assert.equal(road.points[0].y,road.points.at(-1).y);
    const st={...spawn("imported"),metres:0,seconds:0};
    raceSetup(st,event,false);
    assert.equal(st.tt,kind==="qualifier");
    assert(st.lane<0);
    travel(st,road.length-3);
    assert.equal(Math.round(roadGap(st,travel({...st},6))),6);
    assert(at(st).limit>10);
    travel(st,6);
    assert.equal(st.dir,1);
    assert(Math.abs(st.s-3)<.01);
    st.metres=road.length+3;
    st.seconds=20;
    raceProgress(st,event,false,{pwr:250});
    assert.match(raceHUD(st,event),/Lap 2/);
    assert.equal(st.raceSensor,true);
    st.seconds=32;
    raceProgress(st,event,false,{cad:78});
    assert.equal(st.raceSensor,false);
    st.metres=eventLength(kind)+3;
    raceProgress(st,event,false,{pwr:400});
    assert.match(raceHUD(st,event),/Open · Finish/);
  }
});
test("Championship scoring uses the first returning power packet, even across a source change",()=>{
  const event={kind:"qualifier",course:"lake",series:"series"};
  for(const gap of [9999,10000,10001,10350]){
    const st={metres:0,seconds:0},sensors=new Sensors(),meter={values:{}},trainer={values:{}};
    sensors.devices.set("power",meter);
    sensors.devices.set("trainer",trainer);
    const data=(...values)=>new DataView(Uint8Array.from(values).buffer);
    raceSetup(st,event,false);
    // Meter wins the power calculation, but the trainer is still reporting.
    sensors.read(meter,"power",data(0,0,225,0),50);
    sensors.read(trainer,"trainer",data(65,0,210,0),100);
    for(let t=500;t<=11000;t+=500){
      if(t===10500){
        // The first returning packet is a genuine zero. The meter then
        // takes priority, but must not move the end of the interruption.
        sensors.read(trainer,"trainer",data(65,0,0,0),100+gap);
        sensors.read(meter,"power",data(0,0,230,0),10490);
      }
      st.seconds=t/1000;
      const power=sensors.powerWindow(t-500,t,true);
      raceProgress(st,event,false,sensors.metrics(t,2100),power?.age,power?.firstAge);
    }
    assert.equal(st.raceSensor,gap<=10000,"gap of "+gap+" ms");
    assert.equal(st.lastRacePower,10.49);
  }
});

test("Cooling down or resuming after the finish preserves the round's power classification",()=>{
  const event={kind:"qualifier",course:"lake",series:"series"};
  for(const manual of [false,true]){
    const st={metres:0,seconds:0};
    raceSetup(st,event,manual);
    st.metres=1000;st.seconds=90;
    raceProgress(st,event,manual,{pwr:300});
    const label=manual?"Open · Finish · Qualifying":"Finish · Qualifying";
    assert.equal(raceHUD(st,event),label);
    st.metres+=100;st.seconds+=15;
    raceProgress(st,event,manual);
    assert.equal(raceHUD(st,event),label);
    raceSetup(st,event,true);
    assert.equal(raceHUD(st,event),label);
  }
});

test("Tactical wheel selection follows the lee side without crossing another rider or borrowing their power",()=>{
  const self={...spawn("lake"),speed:9,lane:0,crosswind:2};
  const ahead={...self,s:6,lane:0};
  const before=structuredClone(self);
  assert(pickLine(self,[ahead],"wheel")<0);
  assert(pickLine({...self,crosswind:-3},[ahead],"wheel")>0);
  assert.equal(pickLine(self,[{...ahead,ghost:true}],"wheel"),null);
  assert.equal(pickLine(self,[{...ahead,dir:-1}],"wheel"),null);
  assert(pickLine(self,[ahead],"peel")>0);
  assert.equal(pickLine(self,[ahead,{...self,lane:1},{...self,lane:-1}],"peel"),null);
  assert.deepEqual(self,before);
});
test("Four events share one enrolment, club standings, qualifying order and revocable rulings",async t=>{
  const {env,call,race,ids,sql}=await setup(t);
  const {id}=await race();
  const initial=await call(maya,"events");
  assert.equal(initial.events.length,4);
  assert.equal(initial.series.length,1);
  assert.deepEqual(initial.events.map(e=>e.kind),["qualifier","crit","hill","race"]);
  assert(initial.events.every(r=>r.series===id));
  assert.equal((await call(leo,"events")).series.length,0);
  await assert.rejects(call(leo,"championship",{id}));
  await assert.rejects(call(leo,"enter",{id,team:1}));
  const next=initial.events[1].id;
  await call(maya,"enter",{id:next,team:2});
  assert((await call(maya,"events")).events.every(e=>e.team===2));
  await assert.rejects(call(maya,"cancel",{id}));
  await assert.rejects(call(alex,"ruling",{id,rider:ids[maya],reason:"equipment"}));
  const setFinish=(event,rider,ms,eligible=1)=>{
    sql.prepare("UPDATE fs_astra_entries SET finish=? WHERE event=? AND rider=?").run(ms,event,rider);
    sql.prepare("INSERT INTO fs_astra_timing VALUES(?,?,?,?)").run(event,rider,Date.now(),eligible);
  };
  setFinish(id,alex,105000);setFinish(id,maya,104000);
  assert.equal((await call(alex,"results",{id:next})).rows.find(r=>r.mine).grid,2);
  setFinish(next,alex,550123);setFinish(next,maya,550120);
  const table=await call(maya,"championship",{id});
  assert.deepEqual(table.teamTotals,[15,20]);
  assert.equal(table.ranking[0].id,ids[maya]);
  assert.equal(table.ranking[0].mine,1);
  assert(!JSON.stringify(table).includes("internal"));
  const ranked=classify((await call(maya,"results",{id:next})).rows);
  assert.equal(ranked[1].gap,3);
  const ruling={id:next,rider:ids[maya],reason:"equipment"};
  await assert.rejects(call(maya,"ruling",ruling));
  await assert.rejects(call(alex,"ruling",{...ruling,reason:"other"}));
  await call(alex,"ruling",ruling);
  assert.deepEqual((await call(maya,"championship",{id})).teamTotals,[20,0]);
  assert.equal((await exportSocialData(env,maya)).astraRulings[0].reason,"equipment");
  await call(alex,"ruling",{...ruling,reason:""});
  assert.deepEqual((await call(maya,"championship",{id})).teamTotals,[15,20]);
  sql.prepare("INSERT INTO fs_mutes VALUES(?,?)").run(alex,maya);
  await assert.rejects(call(maya,"championship",{id}));
  assert.equal((await call(alex,"championship",{id})).ranking.length,1);
  sql.prepare("DELETE FROM fs_mutes").run();
  await call(maya,"exit",{id:next});
  assert.equal((await call(alex,"championship",{id})).ranking.length,1);
  await call(alex,"cancel",{id:next});
  for(const table of ["events","entries","timing","decisions","rounds"])
    assert.equal(sql.prepare("SELECT count(*) n FROM fs_astra_"+table).get().n,0);
});
test("Clock interpolates close finishes and separates simulated rides even after reconnect",async t=>{
  const {env,call,race}=await setup(t);
  t.mock.timers.enable({apis:["Date"],now:Date.now()});
  const {id}=await race();
  await call(maya,"enter",{id,team:2});
  let m=ride(env,id,maya,"qualifier");
  const a=ride(env,id,alex,"qualifier");
  await assert.rejects(a(0,true,{course:venues.crit.code}));
  await assert.rejects(a(900));
  await assert.rejects(a(0,1));
  await assert.rejects(a(0,true,{s:100}));
  await a(0);
  await m(0,false);
  for(let i=1;i<8;i++){
    t.mock.timers.tick(10000);
    await a(i*120);
    await m(i*120);
  }
  t.mock.timers.tick(10000);
  await a(980,true,{gesture:"lead"});
  const view=await m(980);
  assert.equal(view.riders[0].gesture,"lead");
  assert.equal(view.riders[0].sensor,undefined);
  assert.equal(view.riders[0].progress,undefined);
  m=ride(env,id,maya,"qualifier");
  await m(980);
  t.mock.timers.tick(2000);
  await a(1020);
  await m(1005);
  const {rows}=await call(alex,"results",{id});
  assert.equal(rows.find(r=>r.mine).finish,81000);
  assert.equal(rows.find(r=>!r.mine).sensor,0);
  assert.equal((await call(alex,"championship",{id})).ranking.length,1);
  assert.equal(raceRows({series:id},rows)[1].label,"Open");
  t.mock.timers.tick(10000);
  await a(1050,false);
  assert.equal((await call(alex,"results",{id})).rows.find(r=>r.mine).finish,81000);
  t.mock.timers.tick(48*3600000);
  assert.equal((await call(alex,"championship",{id})).ranking.length,1);
  await assert.rejects(a(1060));
});
test("Course restrictions and tied points respect classifications and team scoring",async t=>{
  const {race}=await setup(t);
  for(const kind of ["private","qualifier","hill","endurance","constructor"])await assert.rejects(race({kind}));
  await assert.rejects(race({kind:"track",course:"pass0"}));
  for(const [kind,course] of [["track","lake"],["crit","lake"],["hill","summit1"],["tt","lake"],["endurance","classics"]])
    assert((await race({kind,course})).id);
  const rows=[10,10,11,12,13].map((finish,id)=>({round:1,team:id<3?1:2,id,finish,sensor:1}));
  rows[4].ruling="equipment";
  assert.deepEqual(classify(rows).map(r=>r.place),[1,1,3,4]);
  assert.deepEqual(championshipTable(rows).teamTotals,[40,10]);
});
test("Promotion and relegation follow classified stage results, ties and corrections",()=>{
  const stage=(round,finishes)=>finishes.map((finish,id)=>({id,round,finish,team:id%2+1,sensor:1}));
  const first=stage(1,[111,112,113,114]),second=stage(2,[114,112,113,110]);
  const one=championshipTable(first);
  assert.deepEqual(one.ranking.map(r=>r.division),["Elite","Club","Club","Sport"]);
  const two=championshipTable([...first,...second]);
  assert.deepEqual(two.ranking.map(r=>r.division),["Club","Club","Club","Club"]);
  assert.equal(two.ranking.find(r=>r.id===0).change,-1);
  assert.equal(two.ranking.find(r=>r.id===3).change,1);
  const ties=championshipTable(stage(1,[110,110,120,120]));
  assert.deepEqual(ties.ranking.map(r=>r.rank),[1,1,3,3]);
  assert(ties.ranking.every(r=>r.division==="Club"));
  first[0].ruling="equipment";
  assert(championshipTable(first).ranking.every(r=>r.division==="Club"));
});
test("Captaincy is scoped to the championship and plans stay within the appointed team",async t=>{
  const {env,call,race,ids,sql}=await setup(t);
  const {id}=await race({scope:"public"});
  const other=await race({scope:"public"});
  await call(maya,"enter",{id,team:1});
  await call(leo,"enter",{id,team:2});
  const captain={id,rider:ids[maya],team:1};
  const plan={id,action:"sprint"};
  await assert.rejects(call(leo,"captain",captain));
  await assert.rejects(call(alex,"captain",{...captain,team:2}));
  await assert.rejects(call(alex,"captain",{...captain,id:other.id}));
  await assert.rejects(call(maya,"plan",plan));
  await call(alex,"captain",captain);
  await assert.rejects(call(maya,"plan",{id,action:"private medical details"}));
  await call(maya,"plan",plan);
  await assert.rejects(call(alex,"plan",plan));
  const home=await call(alex,"results",{id});
  assert.match(home.plan,/sprinter/);
  assert.equal(home.rows.find(r=>r.id===ids[maya]).captain,1);
  const away=await call(leo,"results",{id});
  assert.equal(away.plan,"");
  assert(!JSON.stringify(away).includes("sprint"));
  assert.equal((await exportSocialData(env,maya)).astraPlan[0].action,"sprint");
  assert.equal((await call(maya,"results",{id:other.id})).plan,"");
  const round=(await call(maya,"championship",{id})).rounds[1].id;
  assert.equal((await call(maya,"results",{id:round})).plan,"");
  await call(maya,"plan",{id:round,action:"break"});
  await call(alex,"captain",{...captain,rider:ids[alex]});
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_astra_orders").get().n,0);
  await assert.rejects(call(maya,"plan",plan));
  await call(alex,"plan",plan);
  await call(alex,"captain",{...captain,rider:null});
  await assert.rejects(call(alex,"plan",plan));
  await call(alex,"captain",captain);
  await call(maya,"plan",plan);
  sql.prepare("INSERT INTO fs_mutes VALUES(?,?)").run(alex,maya);
  assert.equal((await call(alex,"results",{id})).plan,"");
  await call(maya,"exit",{id:round});
  for(const table of ["orders","captains"])
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_astra_"+table).get().n,0);
});
test("Series route checks agree with summit turnarounds and every Lake junction",async t=>{
  const {env,call,race}=await setup(t);
  t.mock.timers.enable({apis:["Date"],now:Date.now()});
  const {id}=await race();
  const {rounds}=await call(alex,"championship",{id});
  const {summitCourse}=await import("../../../fitness/astra-expeditions.js");
  t.after(()=>installCourse(null));
  for(const round of rounds.slice(2)){
    const course=round.kind==="hill"?summitCourse(6):null;
    installCourse(course);
    const st=spawn(course?"imported":"lake");
    raceSetup(st,round,false);
    t.mock.timers.tick(round.start-Date.now());
    let session;
    async function tick(progress,override={}){
      const packet=await rideWorld(env,alex,{room:round.id,op:session?"move":"join",session,
        course:course?.code,edge:st.edge,s:st.s,dir:st.dir,speed:22,pick:0,sensor:true,progress,...override});
      session=packet.session;
    }
    await assert.rejects(tick(0,{s:50}));
    if(!course)await assert.rejects(tick(0,{edge:8}));
    await tick(0);
    for(let metres=220;metres<st.raceGoal+220;metres+=220){
      t.mock.timers.tick(10000);
      travel(st,220);
      await tick(metres);
    }
    assert((await call(alex,"results",{id:round.id})).rows[0].finish>0);
  }
});
