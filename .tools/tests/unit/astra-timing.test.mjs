import test from "node:test";
import assert from "node:assert/strict";
import {advance,IMPORTED,installCourse,plan,publicRoads,riderPhysics,roads} from "../../../fitness/alpine-course.js";
import {createTiming} from "../../../fitness/astra-timing.js";

const body=riderPhysics(75,175);
test("Four north shore alternatives stay within 2% of full 60 Hz rides",()=>{
  // From rest at Glass beach. Dry, still air, constant measured 150/200/250 W.
  // Use recorded seconds to avoid integrating nearly 15 hours in every CI run.
  const actual={lake:[2585,2311,2123],region4:[3321,2864,2569],serra:[6384,5261,4574],pass4:[8360,6814,5869]};
  const time=createTiming(body);
  for(const [name,times] of Object.entries(actual)){
    const {list}=plan(name);
    for(const [i,watts] of [150,200,250].entries()){
      const seconds=list.reduce((sum,r)=>sum+time(r.id,1,watts),0);
      assert(Math.abs(seconds/times[i]-1)<.02,name+" at "+watts+" W took "+seconds);
    }
  }
});

test("Reverse Corniche timing follows live braking, weather and bike physics",()=>{
  const rider=riderPhysics(92,175,"hoods",9,{frame:4,psi:52}),time=createTiming(rider);
  const wind={wind:26,dir:220,wet:.4,ice:.1,temp:5},power=225;
  const st={name:"region4",edge:28,s:roads[28].length,dir:-1,speed:9,ascent:0,pick:null};
  const estimate=time(28,-1,power,{wind});
  let t=0;
  while(st.edge===28&&t<1500){advance(st,1,{pwr:power},rider,0,wind);t++;}
  assert.notEqual(st.edge,28);
  assert(Math.abs(estimate/t-1)<.02);
});

test("A split leg near any junction adds up to the same time in either direction",()=>{
  const time=createTiming(body);
  for(const {id,length} of publicRoads)for(const dir of [1,-1]){
    const s=dir>0?length-.5:.5;
    const whole=time(id,dir,200),a=time(id,dir,200,{to:s}),b=time(id,dir,200,{from:s});
    assert(Number.isFinite(whole)&&a>0&&b>0);
    assert(Math.abs(whole-a-b)<1e-8);
    assert.equal(time(id,dir,200,{from:s,to:s}),0);
    assert.equal(time(id,dir,200,{to:dir>0?length+1:-1}),whole);
    assert(time(id,dir,2000)<whole);
  }
});

test("Wind, rider and direction change the forecast without changing ride state",()=>{
  const before=structuredClone(body),time=createTiming(body),heavy=createTiming(riderPhysics(106,175));
  const climb=roads[12].climb,up=time(12,1,200,{to:climb}),down=time(12,-1,200,{from:climb});
  assert(up>down&&heavy(12,1,200,{to:climb})>up);
  const still=time(0,1,200);
  assert(time(0,1,200,{wind:5})>still&&time(0,1,200,{wind:-5})<still);
  assert(time(0,1,200,{wind:{wind:20,dir:90}})>still);
  assert(time(0,-1,200,{wind:{wind:20,dir:90}})<still);
  assert(time(0,1,200,{wind:{wet:1}})>still);
  for(let p=100;p<240;p++)time(0,1,p);
  assert.equal(time(0,1,200),still);
  assert.deepEqual(body,before);
});

test("Private, invalid or stalled legs cannot supply a misleading arrival time",()=>{
  const time=createTiming(body);
  installCourse({name:"Local test",line:[[0,0,0],[100,0,0]]});
  try{assert.equal(time(IMPORTED,1,200),Infinity);}finally{installCourse(null);}
  for(const args of [[0,0,200],[0,1,NaN],[0,1,Infinity],[0,1,-200],[0,1,0],[roads.length,-1,200],
    [0,-1,200,{from:100,to:200}],[0,1,200,{from:NaN}],[12,1,75]])assert.equal(time(...args),Infinity);
  assert(Number.isFinite(time(12,1,75,{from:roads[12].climb})));
  assert.equal(time(0,1,4000),time(0,1,2000));
});
