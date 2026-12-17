import test from "node:test";
import assert from "node:assert/strict";
import {createPeloton,clubs} from "../../../fitness/astra-peloton.js";
import {livingRoads} from "../../../fitness/astra-expeditions.js";
import {earthCourse} from "../../../fitness/astra-earth.js";
import {IMPORTED,installCourse,fork,roads,roadGap,spawn,outfit,earthJunction} from "../../../fitness/alpine-course.js";

const epoch=1800000000;
function valid(r){
  assert(r.ambient&&r.s>=0&&r.s<=roads[r.edge].length&&r.speed>=0&&r.speed<=30);
  assert(r.lane>=.5&&r.lane<=3.25);
  assert(Number.isFinite(r.eta)&&r.eta>=0);
  if(r.edge!==IMPORTED)assert.equal(fork(r).options[r.pick].name,r.exit);
}
function signature(r){
  return [r.id,r.edge,r.s,r.dir,r.pick,r.speed,r.lane,r.eta,r.label,r.outfit];
}

test("Five recognisable clubs roll out alongside solo riders in either direction",()=>{
  for(const flag of [{closedRoad:true},{tt:true},{stage:0}])assert.equal(createPeloton({...spawn("lake"),...flag},"busy"),null);
  for(const key of ["off","invalid","constructor"])assert.equal(createPeloton(spawn("lake"),key),null);
  assert.deepEqual(clubs.map(c=>c.size).sort((a,b)=>a-b),[4,8,12,14,30]);
  assert.equal(new Set(clubs.map(c=>c.kit)).size,5);
  for(const dir of [1,-1])for(const route of ["lake","free","pass0","pass6","region6","cervo","volcano"]){
    const me=Object.freeze(spawn(route,dir)),field=createPeloton(me,"regular");
    const target=field.nearby.find(r=>r.dir===dir&&r.edge===me.edge&&r.captain);
    assert(target);
    const members=field.nearby.filter(r=>r.club===target.club);
    assert.equal(members.length,target.clubSize);
    assert.equal(new Set(members.map(r=>r.label)).size,members.length);
    assert(members.some(r=>Math.abs(roadGap(me,r))<=100));
    assert(field.nearby.some(r=>r.dir!==dir));
    for(const r of members){
      valid(r);
      assert.equal(r.clubName,clubs[r.clubIndex].name);
      assert.equal(r.kit,target.kit);
      assert.deepEqual(outfit(r.outfit),r.outfit);
    }
    assert.equal(new Set(field.all.map(r=>r.id)).size,field.all.length);
  }
});

test("The server clock fixes identities and positions regardless of join time, cadence, rider location and traffic density",()=>{
  const me={...spawn("free"),conditions:{wind:0}};
  const a=createPeloton(me,"quiet",{shared:true,time:epoch});
  const b=createPeloton({...spawn("region6",-1),conditions:{wind:35,dir:180}},"busy",{shared:true,time:epoch-75});
  assert.equal(a.leaders.length,10);
  assert.equal(b.leaders.length,42);
  const snapshot=a.leaders;
  for(let i=0;i<120;i++)a.step(epoch+i/12);
  for(const time of [epoch+10,epoch+2507,epoch+8753,epoch+777777,epoch]){
    a.step(time);b.step(time);
    assert.equal(a.leaders,snapshot);
    for(const r of a.leaders){
      valid(r);
      assert.deepEqual(r,b.leaders.find(q=>q.id===r.id));
    }
  }
  // The individual riders share the clock too. A participant can have a
  // different density without replacing the people both riders can see.
  const now=()=>epoch;
  const one=livingRoads(me,"quiet",{now}),two=livingRoads({...me,dir:-1},"busy",{now});
  const rows=new Map(two.all.filter(r=>!r.club).map(r=>[r.id,r]));
  assert.equal(rows.size,256);
  for(const r of one.all.filter(r=>!r.club)){
    valid(r);
    assert.deepEqual(signature(r),signature(rows.get(r.id)));
  }
});

test("Timetable cursors match a fresh join across turnarounds, lap seams and clock corrections",t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Shuttle",loop:false,line:[[0,0,0],[360,0,0]]});
  const me={...spawn("imported"),s:180,speed:9,lane:1.5};
  let time=epoch;
  const join=()=>livingRoads(me,"busy",{now:()=>time});
  const field=join(),headings=new Set();
  for(const start of [epoch,epoch+10000,epoch-3600]){
    for(let tick=1;tick<=960;tick++){
      time=start+tick/8;
      field.step(.125);
      headings.add(field.leaders[0].dir);
      if(tick===1||tick%53===0)assert.deepEqual(field.all.map(signature),join().all.map(signature));
    }
  }
  assert.equal(headings.size,2);
});

test("Pacelines trade pulls, shear with the wind, look back and keep wheels apart even through a junction",()=>{
  const me={...spawn("lake"),conditions:{wind:35,dir:90}};
  const field=createPeloton(me,"quiet");
  const captain=field.nearby.find(r=>r.captain&&r.dir===1);
  const members=field.nearby.filter(r=>r.club===captain.club);
  const initial=members.map(r=>r.lane);
  me.conditions.dir=270;
  field.step(0);
  assert(members.some((r,i)=>Math.abs(r.lane-initial[i])>.4));
  const leaders=new Set();
  let glanced=false;
  for(let i=1;i<=700;i++){
    const prior=members.map(r=>({...r}));
    field.step(i*.5);
    me.edge=captain.edge;me.s=captain.s;
    let front=captain;
    for(const [j,r] of members.entries()){
      valid(r);
      const d=roadGap(prior[j],r);
      assert(d>0&&d<15);
      if(roadGap(front,r)>0)front=r;
      if(r.glance>.5)glanced=true;
      for(let k=0;k<j;k++){
        const q=members[k];
        assert(Math.abs(roadGap(q,r))>=2.25||Math.abs(r.lane-q.lane)>=.77);
      }
    }
    leaders.add(front.id);
  }
  assert(glanced);
  assert(leaders.size>=6);
  assert.equal(captain.edge,1);
});

test("A climb splits the bunch, trailing strings chase, then regroup at the summit before the descent",()=>{
  const me=spawn("pass6"),field=createPeloton(me,"quiet");
  const captain=field.nearby.find(r=>r.captain&&r.dir===1);
  const crest=roads[me.edge].climb;
  let ascent=0,top=Infinity,chased=false,descent=0;
  for(let t=0;t<12000;t+=10){
    field.step(t);
    me.s=captain.s;
    if(me.s<crest-800)continue;
    const bunch=field.nearby.filter(r=>r.club===captain.club);
    const length=Math.max(...bunch.map(r=>r.s))-Math.min(...bunch.map(r=>r.s));
    if(me.s<crest-150)ascent=Math.max(ascent,length);
    if(Math.abs(me.s-crest)<90)top=Math.min(top,length);
    if(bunch.some(r=>r.chasing))chased=true;
    if(me.s>crest+250){descent=captain.speed;break;}
  }
  assert(ascent-top>10&&chased&&descent>8);
});

test("Personal route groups stay on their own loop or reverse at its endpoints without leaking to public roads",t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Tiny",line:[[0,0,0],[40,0,0]]});
  assert.equal(createPeloton(spawn("imported"),"regular"),null);
  for(const loop of [false,true]){
    installCourse({name:"Local",loop,line:[[0,0,0],[500,0,0],[500,0,500],[0,0,500],[0,0,0]]});
    const me=spawn("imported"),field=createPeloton(me,"regular"),leader=field.leaders[0];
    const headings=new Set();
    for(let t=0;t<500;t+=2){
      field.step(t);
      headings.add(leader.dir);
      for(const r of field.all){
        valid(r);
        assert.equal(r.edge,IMPORTED);
        assert.equal(r.exit,loop?"Next lap":"Turnaround");
      }
    }
    assert.equal(headings.size,loop?1:2);
  }
});

test("An Earth group rides both loops, announcing the right exit and ETA at each approach",async t=>{
  t.after(()=>installCourse(null));
  const road=installCourse(await earthCourse("norfolk"));
  for(const dir of [1,-1]){
    const me=spawn("imported",dir),field=createPeloton(me,"regular");
    const r=field.leaders.find(q=>q.dir===dir);
    const exits=new Set();
    for(let seconds=0;seconds<=6000&&exits.size<2;seconds+=2){
      const previous={...r};
      field.step(seconds);
      const turn=earthJunction({...r,pick:null});
      assert.equal(r.pick,turn.pick);
      assert.equal(r.exit,turn.options[turn.pick].name);
      assert(r.eta>0&&r.eta<road.length);
      assert(Math.abs(roadGap(previous,r))<60);
      if(r.exit!==previous.exit)assert(previous.eta<6);
      exits.add(r.pick);
    }
    assert.equal(exits.size,2);
  }
});
