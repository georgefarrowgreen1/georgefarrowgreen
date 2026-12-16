import test from "node:test";
import assert from "node:assert/strict";
import {installCourse,spawn,travel} from "../../../fitness/alpine-course.js";
import {field,raceStep} from "../../../fitness/astra-expeditions.js";

const rider=()=>({...spawn("lake"),s:300,speed:10,seconds:32,metres:0,lane:1.41});
const tick=(rows,me,length=5000)=>raceStep(rows,me,.1,{},length);

test("One fresh attacker can launch and spend real reserve, even after a saved race is reopened",()=>{
  const me=rider(),rows=field(me,230,20);
  tick(rows,me);
  const attackers=rows.filter(r=>r.tactic==="Attack");
  assert.equal(attackers.length,1);
  const [r]=attackers;
  assert.equal(r.role,4);
  assert(r.effort>r.body.cp&&r.reserve<r.body.capacity);
  const restored=JSON.parse(JSON.stringify(rows)).reverse();
  for(let i=0;i<20;i++){
    me.seconds+=.1;
    tick(rows,me);tick(restored,me);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(rows)),JSON.parse(JSON.stringify(restored.reverse())));
  assert(rows.every(r=>r.effort<=2000&&r.reserve>=0));
});

test("Rivals chase an escape and counter when it is caught, without the escapee's team helping",()=>{
  const me=rider(),fieldRows=field(me,232,15);
  const rows=[4,2,3,7,8,9,12].map(i=>fieldRows[i]);
  // First rider is away. Their two teammates head the group, followed
  // by two fresh helpers on rival teams and a rested attacker.
  for(const [i,r] of rows.entries()){
    const metres=i?50-i*2.8:70;
    Object.assign(r,{s:me.s+metres,metres,lane:i%2?1:-1});
  }
  tick(rows,me);
  const [leader,teammate,second,helper,next,attacker]=rows;
  assert.equal(leader.tactic,"Breakaway");
  assert.equal(teammate.tactic,"");
  assert.equal(second.tactic,"");
  assert.equal(helper.tactic,"Chase");
  assert.equal(next.tactic,"Chase");
  assert.equal(next.trainWheel,helper.slot);
  // The fixture advances to the instant when the bunch is on the wheel.
  me.seconds+=5;
  Object.assign(leader,{s:teammate.s+3,metres:teammate.metres+3});
  tick(rows,me);
  assert.equal(attacker.tactic,"Counterattack");
  assert.notEqual(leader.tactic,"Attack");
  assert.equal(rows.filter(r=>r.tactic==="Counterattack").length,1);
});

test("The local rider can provoke a chase but never receives a team instruction",()=>{
  const me=rider(),rows=field(me,245,15);
  travel(me,35);me.metres=35;
  const original=structuredClone(me);
  tick(rows,me);
  const pursuit=rows.filter(r=>r.tactic==="Chase");
  assert(pursuit.length>0&&pursuit.every(r=>r.team!==0));
  assert.deepEqual(me,original);
});

test("A spent field does not launch an attack or invent reserve",()=>{
  const me=rider(),rows=field(me,245,15);
  for(const r of rows)r.reserve=0;
  tick(rows,me);
  assert(rows.every(r=>!r.tactic&&r.effort<=r.body.cp));
});

test("A sprinter with no space to pass lifts off instead of riding into the wheel",()=>{
  const me=rider(),rows=field(me,310,4);
  for(const [i,r] of rows.entries()){
    const metres=i===0?42:40;
    Object.assign(r,{s:me.s+metres,metres,lane:[0,0,-.94,.94][i]});
  }
  tick(rows,me,135);
  const [leader,sprinter]=rows;
  assert.equal(sprinter.tactic,"Sprint");
  assert.equal(sprinter.effort,0);
  assert(leader.s-sprinter.s>1.9);
});

test("A team shelters its sprinter through two lead-out turns and releases the final kick",()=>{
  for(const intermediate of [false,true]){
    const me=rider(),length=intermediate?3000:1000;
    if(intermediate)me.attempt={gates:[{name:"Sprint",from:700,to:1000}]};
    const rows=field(me,310,14).slice(11),[sprinter,second,first]=rows;
    function place(distance){
      me.seconds+=10;
      for(const [i,r] of rows.entries()){
        const metres=1000-distance+3.4*i;
        Object.assign(r,{s:me.s+metres,metres,lane:0,speed:10});
      }
      tick(rows,me,length);
    }
    place(600);
    assert.equal(first.tactic,"Lead-out");
    assert.equal(second.tactic,"Lead-out");
    assert.equal(second.following,first.slot);
    assert.equal(sprinter.tactic,"On wheel");
    assert.equal(sprinter.following,second.slot);
    assert(first.effort>sprinter.effort);
    place(320);
    assert.equal(first.tactic,"Saving legs");
    assert.equal(second.tactic,"Lead-out");
    assert.equal(sprinter.following,second.slot);
    place(80);
    assert.equal(sprinter.tactic,"Sprint");
    assert(sprinter.effort>1000);
  }
});

test("Climbers save their legs before a sustained ramp, without affecting time trials or partner rides",t=>{
  t.after(()=>installCourse(null));
  installCourse({name:"Ramp",line:[[0,0,0],[0,0,450],[0,22,780],[0,70,1500],[0,80,2800]]});
  const me={...spawn("imported"),s:120,speed:9,lane:1.41,metres:0,seconds:35};
  const rows=field(me,220,8);
  tick(rows,me,2200);
  const climber=rows[0];
  assert.equal(climber.tactic,"Saving legs");
  assert(climber.effort<=.82*climber.body.cp);
  assert(!rows.some(r=>r.tactic==="Attack"));
  for(const [state,n] of [[me,1],[{...me,tt:true},8]]){
    const peers=field(state,220,n);
    tick(peers,state,2200);
    assert(!peers.some(r=>r.tactic));
  }
});
