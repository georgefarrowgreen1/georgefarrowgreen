import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {rideScreen,clubMarkers,clubMeeting} from "../../../fitness/astra-club.js";
import {createPeloton} from "../../../fitness/astra-peloton.js";
import {spawn,roads,installCourse} from "../../../fitness/alpine-course.js";

const start=()=>({...spawn("free"),speed:10,metres:150,seconds:18});

test("A full virtual world arrives as compact public markers, separate from friends, commands and accounts",async t=>{
  const {env,sql}=await fixture();
  t.after(()=>sql.close());
  const send=(params,owner="alex-internal")=>astra(env,owner,{op:"companion",...params});
  const st=start(),peloton=createPeloton(st,"busy"),clubs=peloton.leaders;
  const real={...st,s:st.s+7,id:"Private",label:"Private"};
  const data=()=>rideScreen(st,{pwr:130},{mode:"friends",clubs,social:true,turns:true,others:[real,...clubs]});
  const sent=data();
  assert.equal(sent.clubs.length,42);
  assert(JSON.stringify(sent.clubs).length<1800);
  assert.deepEqual(sent.pack,{mode:"friends",wheels:[{gap:7,speed:10}],count:1});
  for(const r of [real,...clubs])assert(!JSON.stringify(sent).includes(r.label));
  const {id}=await send({action:"open",data:sent});
  const read=async()=> (await send({action:"read",paths:4,volcano:true})).data;
  const frame=await read();
  assert.deepEqual(frame.clubs,sent.clubs);
  assert.equal((await send({action:"read"})).data.clubs,undefined);
  assert.deepEqual(await send({action:"read",paths:4},"maya-internal"),{});
  const earlier=clubMarkers(frame);
  for(const [i,r] of earlier.entries()){
    const q=clubs[i];
    for(const k of ["clubName","clubSize","club","kit","ambient","captain","dir","pick","edge","exit"])
      assert.equal(r[k],q[k],k);
    assert(Math.abs(q.s-r.s)<.51&&Math.abs(q.speed-r.speed)<.051&&Math.abs(q.eta-r.eta)<1);
  }
  assert.equal(clubMeeting(st,earlier).kind,"near");
  peloton.step(4);
  clubs[0].joined=true;
  const result=await send({action:"update",id,data:data()});
  assert(!result.command);
  const moving=clubMarkers(await read());
  assert.notEqual(moving[0].s,earlier[0].s);
  assert.equal(clubMeeting(st,moving).kind,"joined");
  await send({action:"update",id,data:rideScreen(st,{},{mode:"solo"})});
  assert.equal((await read()).clubs,undefined);
});

test("Invalid markers cannot leak strings, private geometry or event positions",async t=>{
  const {env,sql}=await fixture();
  t.after(()=>{sql.close();installCourse(null);});
  const send=params=>astra(env,"alex-internal",{op:"companion",...params});
  const st=start(),clubs=createPeloton(st,"quiet").leaders,make=(overrides={},opts={})=>
    rideScreen({...st,...overrides},{},{mode:"solo",clubs,turns:true,social:false,sim:true,...opts});
  const sent=make(),row=sent.clubs[0];
  const {id}=await send({action:"open",data:sent});
  for(const invalid of ["private",[null],[row,row],Array(43).fill(row),[[...row,"private"]],
     ...[5,-1,24,Infinity,0,4,80,-1,"private"].map((x,i)=>[row.with(i,x)])]){
    await assert.rejects(send({action:"update",id,data:{...sent,clubs:invalid}}));
  }
  for(const data of [make({tt:true}),make({stage:0}),make({closedRoad:true}),make({},{mode:"pace"}),make({},{eventKind:"group"})])
    assert.equal(data.clubs,undefined);
  installCourse({name:"Private",loop:false,line:[[0,0,0],[500,0,0],[1000,0,0]]});
  const route=make({...spawn("imported"),s:250});
  assert.equal(route.clubs,undefined);
  await send({action:"update",id,data:{...route,clubs:sent.clubs}});
  const reply=(await send({action:"read",paths:4})).data;
  assert(!("clubs" in reply||"s" in reply));
});

test("Club suggestions predict same-way approaches, shared junctions and optional exits without changing direction",()=>{
  for(const dir of [-1,1]){
    const p={...start(),dir,edge:2,pick:0,turns:true,s:dir>0?roads[2].length-1000:1000};
    const group=(gap,speed,other={})=>({...p,s:p.s+gap*dir,speed,eta:140,...other});
    const ahead=group(200,7),behind=group(-200,14),opposite=group(10,12,{dir:-dir});
    assert.equal(clubMeeting(p,[opposite]).kind,"oncoming");
    assert.equal(clubMeeting(p,[group(34,12),ahead,behind]).kind,"near");
    assert.equal(clubMeeting(p,[opposite,ahead,behind]).kind,"overtake");
    const meet=clubMeeting(p,[ahead]);
    assert.equal(meet.kind,"catch");
    assert.equal(meet.seconds,200/3);
    assert.equal(clubMeeting(p,[group(200,7,{eta:15})]).kind,"gap");
    assert.equal(clubMeeting(p,[group(200,9)]).kind,"gap");
    const otherBranch=group(200,10,{edge:10,eta:103,pick:2,exit:"Next road"});
    assert.equal(clubMeeting(p,[otherBranch]).kind,"junction");
    assert.equal(clubMeeting(p,[{...otherBranch,eta:88}]).kind,"elsewhere");
    assert.equal(clubMeeting({...p,turns:false},[otherBranch]).kind,"elsewhere");
    assert.equal(clubMeeting({...p,speed:0},[otherBranch]).kind,"elsewhere");
    const edge=p.edge+dir+8;
    const next=group(200,4,{edge,s:dir>0?10:roads[edge].length-10,eta:300});
    assert.equal(clubMeeting(p,[next]).via,roads[edge].name);
    assert.equal(clubMeeting({...p,turns:false},[next]).kind,"elsewhere");
    assert.equal(p.pick,0);
  }
});
