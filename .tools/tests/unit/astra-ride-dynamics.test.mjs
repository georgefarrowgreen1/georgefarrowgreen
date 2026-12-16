import test from "node:test";
import assert from "node:assert/strict";
import {
  advance,airflow,at,bikes,installCourse,outfit,paceGroup,pedalStroke,riderMotion,
  riderPhysics,riderPose,roads,spawn,travel,tyreContact
} from "../../../fitness/alpine-course.js";
import {field,raceStep,recordRace} from "../../../fitness/astra-expeditions.js";
import {pickLine} from "../../../fitness/astra-racing.js";

const rider=gear=>riderPhysics(75,175,"hoods",9,{ftp:245,...gear});
const bike=()=>({...spawn("lake"),speed:10,s:130,lane:1.41,metres:0,seconds:0});
const pose=()=>({rpm:0,angle:0,tuck:0,spin:0,stand:0});

test("Endurance geometry and saddle affect fit without changing equal equipment races",()=>{
  assert.equal(bikes[6].name,"Endurance");
  assert.equal(outfit([0,0,0,6])[3],6);
  assert.equal(outfit([0,0,0,7])[3],0);
  const road=rider(),tour=rider({frame:6});
  assert(tour.nominal<road.nominal&&tour.base>road.base);
  assert(tyreContact(tour,"Cobbles").rolling<tyreContact(road,"Cobbles").rolling);
  assert(rider({geometry:1}).front<rider({geometry:2}).front);
  assert(rider({saddle:1}).heightAboveRoad<rider({saddle:2}).heightAboveRoad);
  assert.deepEqual(rider({equal:true,frame:6,bars:1,geometry:2,saddle:1}),road);
});

test("CdA depends only on rider measurements and the selected frame",()=>{
  const check=(body,expected)=>assert(Math.abs(body.cda-expected)<1e-9,body.cda+" vs "+expected);
  const road=.33114575655;
  check(riderPhysics(100,175),.37421238530);
  check(riderPhysics(75,190),.35148999665);
  check(riderPhysics(15,90),.13836940570);
  check(riderPhysics(300,265),.68401287400);
  for(const [frame,offset] of [0,-.009,.003,-.019,.008,-.006,.005].entries()){
    for(const position of ["hoods","tops","drops"])for(const wheel of [0,1,2,3]){
      const gear={frame,wheel,bars:1,geometry:2,saddle:1,psi:55};
      check(riderPhysics(75,175,position,6,gear),road+offset);
      check(riderPhysics(75,175,position,15,{...gear,equal:true}),road);
    }
  }
});

test("Wheel choice changes inertia but adds no crosswind drag",()=>{
  const coast=wheel=>{
    const st=bike();
    // Keep both moments of inertia fixed to isolate the aerodynamic effect.
    advance(st,.1,{pwr:0},{...rider(),wheel},0,{wind:27,dir:180});
    assert(Math.abs(st.crosswind)>1);
    return st.speed;
  };
  assert.equal(coast(0),coast(2));
});

test("A tuck keeps drag steady on a fast descent and unwinds under braking",t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Descent",line:[[0,180,0],[0,90,1000],[0,0,2000]]});
  const st={...spawn("imported"),speed:17,s:5};
  advance(st,3,{pwr:0},rider());
  assert(st.tuck>.99);
  const upright={...st,tuck:0};
  advance(st,.1,{pwr:0},rider());
  advance(upright,.1,{pwr:0},rider());
  assert.equal(st.speed,upright.speed);
  const initial=st.frontLoad;
  st.brake=true;
  advance(st,2,{pwr:0},rider());
  assert(st.tuck<.02&&st.frontLoad>initial&&st.frontLoad<=1);
});

test("Retained road water and ice affect load transfer after precipitation stops",()=>{
  const stop=conditions=>{
    const st={...bike(),brake:true};
    advance(st,.3,{pwr:0},rider(),0,conditions);
    return st;
  };
  const dry=stop({}),rain=stop({wet:.9}),damp=stop({wet:0,damp:.9}),ice=stop({damp:.9,ice:.9});
  assert.deepEqual(rain,damp);
  assert(ice.speed>damp.speed&&damp.speed>dry.speed);
  assert(ice.frontLoad<damp.frontLoad&&damp.frontLoad<dry.frontLoad);
  const snow=tyreContact(rider(),"Asphalt",1,.25,1);
  const wet=tyreContact(rider(),"Asphalt",1);
  assert(snow.grip<wet.grip&&snow.rolling>wet.rolling);
});

test("Only a virtual rider's physical size changes its wake. Cosmetic styling cannot buy a draft",()=>{
  const st=bike(),lead=travel(bike(),2);
  const wake=other=>airflow(st,at(st),{},[{...lead,...other}]).draft;
  assert(wake({body:riderPhysics(94,190)})>wake({body:riderPhysics(59,165)}));
  assert.equal(wake({style:{build:2}}),wake({style:{build:1}}));
  assert(wake({tuck:1})<wake({}));
});

test("The inside foot lifts in a turn, while cadence sensors remain authoritative",t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Corner",line:[[0,0,0],[0,0,10],[0,0,20],[-10,0,20],[-20,0,20]]});
  for(const dir of [1,-1]){
    const st={...spawn("imported",dir),speed:8,s:20};
    const stopped=riderPose(pose(),2,st,false,0,false,0);
    assert(Math.sin(stopped.angle)*dir<-.999);
    const pedalling=riderPose(pose(),2,st,false,82,true,210);
    assert(Math.abs(pedalling.rpm-82)<.001);
  }
});

test("Gear selection changes simulated cadence, moves the chain and lets the wheel freewheel",()=>{
  const spin=(gear,cad)=>riderPose(pose(),2,{...bike(),virtualGear:gear},false,cad,true,200);
  const a=spin(5),b=spin(10);
  assert(a.rpm>b.rpm);
  assert.equal(spin(5,92).rpm,spin(10,92).rpm);
  assert.equal(spin(5,0).rpm,0);
  const ratio=48/(34-2*4);
  const p={...pose(),angle:6.2,rpm:60};
  pedalStroke(p,.05,7,0,60,true,200,0,0,5);
  assert(Math.abs(p.cassette-Math.PI*.1*ratio)<1e-9,"passing 2π mustn't reverse the freehub");
  riderPose(a,.06,{...bike(),virtualGear:10},false,83,true,200);
  assert(a.gear===10&&a.sprocket>4&&a.sprocket<9&&a.shift>.9);
  riderPose(a,3,{...bike(),virtualGear:10},false,0,false,0);
  const {cassette,spin:wheel}=a;
  riderPose(a,.1,{...bike(),virtualGear:10},false,0,false,0);
  assert(Math.abs(cassette-a.cassette)<1e-6&&a.spin!==wheel);
});

test("Virtual riders signal planned exits, look across when passing and honour reduced motion",()=>{
  const r={...bike(),role:2,id:"ai2",s:roads[0].length-25,pick:2};
  assert(riderPose(pose(),1,r,false).signal>.99);
  assert(riderPose(pose(),1,{...r,pick:3},false).signal<-.99);
  assert.equal(riderPose(pose(),1,r,true).signal,0);
  assert.equal(riderPose(pose(),1,{...r,role:null},false).signal,0);
  assert.equal(riderPose(pose(),1,{...r,s:roads[0].length-3},false).signal,0);
  const warning=riderPose(pose(),1,{...r,s:288},false);
  assert(warning.hazard>.99&&warning.signal>.99);
  assert.equal(riderPose(pose(),1,{...r,s:313},false).hazard,0);
  const [alongside]=riderMotion()([{...r,lane:0}],0,{...r,id:"self"});
  assert(alongside.glance>0);
  assert.equal(riderPose(pose(),1,alongside,true).glance,0);
});

test("Two rotating pacelines smoothly exchange leaders and leave room for the rider",()=>{
  const anchor=bike(),leaders=new Set();
  let prior;
  for(let t=0;t<60;t+=.5){
    const group=paceGroup(anchor,t);
    leaders.add(group.at(-1).id);
    for(const [i,r] of group.entries()){
      const last=prior?.find(p=>p.id===r.id);
      if(last)assert(Math.hypot(last.s-r.s,last.lane-r.lane)<.32);
      assert(Math.abs(r.lane-anchor.lane)>.65);
      for(const o of group.slice(0,i))assert(Math.abs(o.s-r.s)>1.9||Math.abs(o.lane-r.lane)>.74);
    }
    prior=group;
  }
  assert(leaders.size>=6);
});

test("Taking a wheel honours wake angle and avoids an approaching pass",()=>{
  const st={...bike(),crosswind:1.5},front=travel(bike(),6);
  assert(Math.abs(pickLine(st,[front],"wheel")-(front.lane-.9))<1e-8);
  const rear={...bike(),s:bike().s-5,speed:16,lane:.5};
  assert.equal(pickLine(st,[front,rear],"wheel"),null);
  assert.notEqual(pickLine(st,[front,{...rear,speed:7}],"wheel"),null);
});

test("The same field makes identical decisions in either array order, and tired sprinters fade",()=>{
  const st={...bike(),seconds:21},group=field(st,310,8),reversed=structuredClone(group).reverse();
  const input=structuredClone(st);
  for(const bunch of [group,reversed])raceStep(bunch,st,.5,{wind:18,dir:165},95);
  assert.deepEqual(group,reversed.reverse());
  assert.deepEqual(st,input);
  const sprinter=group[1];
  assert(sprinter.effort>1000&&sprinter.stand>.8);
  const empty=field(st,310,8);
  empty[1].reserve=0;
  raceStep(empty,st,.5,{wind:18,dir:165},95);
  assert(empty[1].effort<=empty[1].body.cp&&empty[1].cadence<sprinter.cadence);
  assert(empty[1].fatigue>sprinter.fatigue);
});

test("Only classified races develop bounded returning opponents, keeping partner training independent",()=>{
  const st=bike(),book={};
  const results=Array.from({length:21},(_,i)=>({seconds:i+100,id:(i+1)%21}));
  st.attempt={results,valid:true,finish:120,assisted:true};
  recordRace(book,st);
  assert.equal(book.form,undefined);
  st.attempt.assisted=false;
  for(let i=0;i<20;i++)recordRace(book,st);
  const fresh=field(st,200,20),returning=field(st,200,20,book);
  assert.equal(book.form.length,20);
  assert(returning[0].body.cp>fresh[0].body.cp&&returning.at(-1).body.cp<fresh.at(-1).body.cp);
  assert(returning.every((r,i)=>Math.abs(r.form)<=.045&&r.label===fresh[i].label));
  assert.deepEqual(field(st,200,1,book),field(st,200,1));
});
