import test from "node:test";
import assert from "node:assert/strict";
import {livingRoads} from "../../../fitness/astra-expeditions.js";
import {encounterBook} from "../../../fitness/astra-regulars.js";
import {at,airflow,roadGap,roads,spawn,travel} from "../../../fitness/alpine-course.js";
import {rideScreen} from "../../../fitness/astra-club.js";

const start=()=>({...spawn("free"),speed:8,lane:1.41,metres:0,seconds:0,conditions:{}});
test("A club shelters only the rider who joined. A different exit releases the wheel without rerouting the club",()=>{
  const me=start(),before=structuredClone(me),history=encounterBook();
  const field=livingRoads(me,"regular",{seed:5,history});
  assert.equal(field.shelter.length,0);
  assert.equal(field.join("4-0"),false);
  assert.equal(field.join("0-0"),true);
  const r=field.partner;
  assert.equal(field.shelter.length,4);
  assert(field.shelter.every(r=>r.joined&&r.club==="0-0"));
  assert.equal(field.leaders.filter(r=>r.joined).length,1);
  assert.deepEqual(me,before);
  const screen=()=>rideScreen(me,{}, {clubs:field.leaders,others:field.nearby,mode:"solo"});
  assert.equal(screen().clubs.filter(row=>row[8]).length,1);
  assert.equal(screen().pack,undefined);
  me.s=r.s-3;me.lane=r.lane;
  assert(airflow(me,at(me),{},field.shelter).draft>.08);
  field.leave();
  assert.equal(airflow(me,at(me),{},field.shelter).draft,0);
  assert(!screen().clubs.some(row=>row[8]));
  assert(field.join("0-0"));
  const ahead=field.partner;
  assert.notEqual(ahead.pick,1);
  me.pick=1;me.s=roads[me.edge].length-1;
  travel(me,4);
  field.step(.25);
  assert.equal(field.partner,null);
  assert(!field.all.some(r=>r.joined));
  assert.equal(me.pick,null);
  assert.equal(me.edge,8);
  assert.equal(encounterBook(history.snapshot()).read(r).together,1);
});

test("Friends wait for the server clock, move in sync between grants and rejoin the current group after a clock gap",()=>{
  let now=null;
  const me=start(),a=livingRoads(me,"regular",{now:()=>now});
  assert.deepEqual(a.all,[]);
  now=1800000000;
  a.step(.1);
  const lead=a.leaders[0];
  const other={...me,edge:lead.edge,s:lead.s,dir:lead.dir,pick:lead.pick};
  const b=livingRoads(other,"regular",{now:()=>now});
  assert(b.join(lead.club));
  assert(roadGap(other,b.partner)<=1);
  const unchanged=structuredClone(other);
  const position=r=>[r.id,r.edge,r.dir,r.s,r.speed,r.lane];
  for(let i=0;i<5;i++){
    now+=.5;a.step(.5);b.step(.5);
    assert.deepEqual(a.leaders.map(position),b.leaders.map(position));
    assert(!a.leaders.some(q=>q.joined));
    assert.equal(b.partner.club,lead.club);
  }
  assert.deepEqual(other,unchanged);
  const last=position(lead);
  now=null;a.step(.5);
  assert.notDeepEqual(position(lead),last);
  now=1800000120;a.step(.5);
  const c=livingRoads(other,"regular",{now:()=>now});
  assert.deepEqual(a.leaders.map(position),c.leaders.map(position));
  assert.deepEqual(a.all.filter(q=>!q.club).map(position),c.all.filter(q=>!q.club).map(position));
});

test("Joining a roaming group is optional and never enters time trials, events, stages or closed roads",()=>{
  for(const extra of [{stage:0},{closedRoad:true},{tt:true}]){
    for(const now of [undefined,()=>1800000000])assert.equal(livingRoads({...start(),...extra},"busy",{now}),null);
  }
  assert.equal(livingRoads(start(),"off"),null);
  const field=livingRoads(spawn("region6"),"busy");
  assert(field.visible.length<=44);
  assert(field.all.length>field.visible.length);
  assert(!field.nearby.some(q=>q.joined));
  assert(field.groups().some(g=>g.clubSize===30));
});

test("A club can take the turn first without cancelling the invitation or drafting through a fork",()=>{
  const me=start(),field=livingRoads(me,"quiet",{seed:9});
  assert(field.join("0-0"));
  me.s=roads[me.edge].length-48;
  me.pick=1;
  for(let i=0;i<260&&field.partner?.edge===me.edge;i++)field.step(.1);
  assert(field.partner);
  assert.equal(field.partner.edge,16);
  assert.equal(field.exit(),2);
  assert.equal(roadGap(me,field.partner),null);
  assert(field.approach(field.partner)>48);
  assert.equal(airflow(me,at(me),{},field.shelter).draft,0);
  me.pick=field.exit();
  travel(me,49);field.step(.1);
  assert.equal(field.partner.edge,me.edge);
  me.dir*=-1;
  field.step(.1);
  assert.equal(field.partner,null);
  assert.equal(field.shelter.length,0);
});
