import test from "node:test";
import assert from "node:assert/strict";
import {airflow,at,spawn,travel,roads,publicRoads,installCourse,IMPORTED,roadGap,roadViewGap} from "../../../fitness/alpine-course.js";
import {roadRiders} from "../../../fitness/astra-expeditions.js";
import {packScreen,rideScreen} from "../../../fitness/astra-club.js";

const local=(dir=1)=>({...spawn("lake",dir),s:510,speed:7,lane:1.41,conditions:{}});
function tick(st,field,dt=.1){
  const prior={...st};
  travel(st,dt*st.speed);
  field.step(dt,prior);
}
function valid(r){
  assert(r.s>=0&&r.s<=roads[r.edge].length,"valid chainage");
  assert(Number.isFinite(r.speed)&&r.speed>=0&&r.speed<=32);
  assert([1,-1].includes(r.dir));
  assert(r.lane>0&&r.lane<=3.25);
}

test("Local traffic is optional, bidirectional, varied, and excluded from closed roads and official fields",()=>{
  const st=local();
  for(const density of ["off","bogus","__proto__"])assert.equal(roadRiders(st,density),null);
  for(const flag of [{closedRoad:true},{tt:true},{stage:0}])assert.equal(roadRiders({...st,...flag},"busy"),null);
  // Compare the two profiles on the same form day. The seed alone
  // doesn't freeze the roster, and a rider can be on a recovery ride.
  const departure=Date.UTC(2026,11,18,14)/1000;
  const [quiet,regular,busy]=["quiet","regular","busy"].map(level=>roadRiders(st,level,27,departure));
  assert(quiet.nearby.length<regular.nearby.length&&regular.nearby.length<busy.nearby.length);
  for(const field of [quiet,regular,busy]){
    assert(field.nearby.some(r=>r.dir===-st.dir&&roadViewGap(st,r)>0));
    assert(field.nearby.some(r=>r.dir===st.dir&&roadGap(st,r)<0));
    assert(field.nearby.some(r=>r.dir===st.dir&&roadGap(st,r)>0));
    assert.equal(new Set(field.all.map(r=>r.id)).size,field.all.length);
    assert.equal(field.partner,null);
    field.all.forEach(valid);
  }
  assert.equal(new Set(regular.nearby.map(r=>r.kind)).size,8);
  const climber=regular.nearby.find(r=>r.kind==="Climber"),rouleur=regular.nearby.find(r=>r.kind==="Rouleur");
  assert(Math.abs(climber.form-rouleur.form)<1e-9);
  assert(climber.cruise<rouleur.cruise&&climber.cruise/climber.body.kg>rouleur.cruise/rouleur.body.kg);
  assert(new Set(busy.all.map(r=>r.edge)).size===publicRoads.length);
  const remote=busy.all.find(r=>r.remote),s=remote.s;
  busy.step(.1);
  assert.notEqual(remote.s,s);
  assert.equal(packScreen(st,"solo",busy.nearby),undefined);
  assert.deepEqual(rideScreen(st,{pwr:172},{turns:false,mode:"solo",others:busy.nearby}),
    rideScreen(st,{pwr:172},{turns:false,mode:"solo",others:[]}));
});

test("Rider specialities persist across four weeks of rotating shifts and recovery days",()=>{
  const start=Date.UTC(2026,11,17,4,50)/1000;
  const basePower=r=>r.cruise/(1+r.form);
  for(let shift=0;shift<28*8;shift++){
    const field=roadRiders(local(),"regular",27,start+shift*3*3600);
    const climber=field.nearby.find(r=>r.kind==="Climber");
    const rouleur=field.nearby.find(r=>r.kind==="Rouleur");
    assert(climber.cruise<rouleur.cruise);
    assert(basePower(climber)/climber.body.kg>basePower(rouleur)/rouleur.body.kg);
  }
});

test("An approaching cyclist passes independently, then becomes joinable only after our U-turn",()=>{
  for(const dir of [-1,1]){
    const me=local(dir),field=roadRiders(me,"regular",57);
    const r=field.nearby.find(r=>r.dir!==dir);
    assert.equal(field.join(r.id),false);
    assert.equal(airflow(me,at(me),{},[r]).draft,0);
    let previous=roadViewGap(me,r);
    for(let i=0;i<80&&previous>0;i++){
      tick(me,field);
      const d=roadViewGap(me,r);
      assert(d<previous);previous=d;
    }
    assert(previous<0&&field.nearby.includes(r));
    assert.equal(field.join(r.id),false);
    me.dir*=-1;
    assert.equal(field.join(r.id),true);
    assert(r.joined);
    field.leave();
    assert(!r.joined&&!field.partner);
    assert(!field.join("not-a-cyclist"));
  }
});

test("A partner trades pulls without moving our bike, changing our effort or jumping at different tick rates",()=>{
  for(const dt of [.1,.5]){
    const me=local(),field=roadRiders(me,"regular",87),r=field.candidates()[0];
    r.speed=7;
    assert(field.join(r.id));
    const gaps=[];
    for(let i=0;i<120/dt;i++){
      const old=r.s;
      tick(me,field,dt);
      assert(r.s>=old&&r.s-old<=12*dt);
      assert.equal(field.partner,r);
      if((i+1)%(20/dt)===0)gaps.push(roadGap(me,r));
    }
    assert(gaps[0]>2&&gaps[3]<-2&&gaps[5]>2);
    assert(airflow(me,at(me),{},[r]).draft>.08);
    assert(Math.abs(me.s-(510+120*7))<.00001);
    assert.deepEqual({...me,s:510},local());
    const before=structuredClone(me);
    field.leave();
    field.step(6);
    assert.deepEqual(me,before);
    assert(!r.joined);
  }
});

test("An agreed exit preserves the same wheel. A split or large gap ends the pairing",()=>{
  for(const dir of [1,-1]){
    const me=local(dir);
    me.s=dir===1?roads[me.edge].length-13:13;
    const field=roadRiders(me,"regular",4),r=field.candidates()[0];
    assert(field.join(r.id));
    r.speed=7;me.pick=2;
    for(let i=0;i<30;i++)tick(me,field);
    assert.equal(r.edge,me.edge);
    assert(r.edge>=16&&r.edge<24&&field.partner===r);
    r.s+=130*r.dir;
    field.step(.1);
    assert(!r.joined&&!field.partner);
  }
  const me=local(),field=roadRiders(me,"busy",1),r=field.candidates()[0];
  assert(field.join(r.id));
  r.edge=8;
  field.step(.1);
  assert(!field.partner&&!field.join(r.id));
});

test("Passing traffic replenishes on long rides and cannot leak onto a personal course or beyond its end",t=>{
  const me=local(-1),field=roadRiders(me,"busy",961);
  const original=new Set(field.all.map(r=>r.id));
  let encounters=0;
  const seen=new Set();
  for(let i=0;i<500;i++){
    tick(me,field,.5);
    assert(field.all.length<=publicRoads.length+26);
    for(const r of field.nearby){
      valid(r);
      if(!original.has(r.id)&&!seen.has(r.id)&&Math.abs(roadViewGap(me,r)??Infinity)<30){
        encounters++;seen.add(r.id);
      }
    }
  }
  assert(encounters>1);
  t.after(()=>installCourse(null));
  for(const loop of [false,true]){
    installCourse({line:[[0,0,0],[120,0,0],[120,0,100],[0,0,100],[0,0,0]],name:"Short course",loop});
    const st={...spawn("imported"),speed:8,lane:1.41};
    const bikes=roadRiders(st,"regular",42);
    assert(bikes.nearby.some(r=>r.dir!==st.dir));
    for(let i=0;i<170;i++){
      tick(st,bikes,.5);
      for(const r of bikes.all){valid(r);assert.equal(r.edge,IMPORTED);}
    }
  }
});
