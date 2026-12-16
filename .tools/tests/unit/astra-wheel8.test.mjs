import test from "node:test";
import assert from "node:assert/strict";
import {wheelLines,wheelControl} from "../../../fitness/astra-club.js";
import {airflow,at,spawn} from "../../../fitness/alpine-course.js";

const rider=()=>({...spawn("lake"),s:900,lane:.5,speed:9,watts:189});
const friend=(id,gap,extra={})=>({...rider(),s:900+gap,lane:1.2,label:id,id,received:1000,sampleMs:50,...extra});

// Drive the actual mounted controls with a local clock and roster.
function fixture(t,rows){
  const prior=globalThis.document;
  t.after(()=>prior?globalThis.document=prior:delete globalThis.document);
  globalThis.document={createElement:()=>({
    children:[],value:"",append(...kids){this.children.push(...kids);},
    replaceChildren(...kids){this.children=kids;},
    addEventListener(k,fn){this[k]=fn;},setAttribute(k,v){this[k]=v;}
  })};
  let now=1000;
  t.mock.method(performance,"now",()=>now);
  const st=rider(),messages=[],wheel=wheelControl(st,()=>rows,msg=>messages.push(msg),true);
  wheel.refresh();
  const [select,toggle,hint]=wheel.el.children;
  return {wheel,select,toggle,hint,st,messages,step(ms){now=ms;wheel.step(now);}};
}

test("The target tracks the physical wake on either side and avoids crossing traffic",()=>{
  const me=rider(),p=at(me),lead=friend("Sam",5);
  const dir=Math.atan2(-p.fz,-p.fx)*180/Math.PI;
  for(const sign of [-1,1]){
    const weather=me.conditions={wind:7.2,dir:dir+(sign<0?180:0)};
    const [{lane}]=wheelLines(me,[lead],1000);
    assert((lead.lane-lane)*sign>1);
    const draft=x=>airflow({...me,lane:x},p,weather,[lead]).draft;
    assert(draft(lane)>draft(lead.lane)*2);
    const passing=friend("Passing",-3,{lane,speed:15});
    assert.equal(wheelLines(me,[lead,passing],1000)[0].lane,null);
  }
  me.conditions={wind:60,dir};
  const [choice]=wheelLines(me,[lead],1000);
  assert.equal(choice.score,0);
  assert.equal(choice.lane,lead.lane);
});

test("Auto chooses a reachable draft once and keeps the same rider when a better option appears",t=>{
  const rows=[friend("Pulling away",4,{speed:16}),friend("Steady",6),friend("Slowing",5,{speed:7})];
  const {wheel,select,toggle,st,step}=fixture(t,rows);
  const before=structuredClone(st);
  toggle.click();
  assert.equal(select.value,"Steady");
  assert.equal(st.targetLane,1.2);
  rows.push(friend("Closer",3,{lane:.5}));
  step(2000);
  assert.equal(select.value,"Steady");
  wheel.release();
  assert.deepEqual(st,before);
  assert.equal(select.value,"");
  toggle.click();
  assert.equal(select.value,"Closer");
});

test("Manual selection waits for a decelerating wheel, then warns once as the gap opens",t=>{
  const rows=[friend("Chosen",6,{speed:7}),friend("Near",4)];
  const {wheel,select,toggle,st,step,hint,messages}=fixture(t,rows);
  select.value="Chosen";select.change();toggle.click();
  assert(wheel.active&&wheel.suspended);
  assert.equal(st.targetLane,undefined);
  rows[0]=friend("Chosen",10,{speed:10.2});
  step(1500);
  assert.equal(st.targetLane,1.2);
  assert(wheel.warning&&!wheel.suspended);
  assert.match(hint.textContent,/Gap opening/);
  rows[0].speed=9.2;
  step(2000);
  assert(wheel.warning);
  assert.equal(messages.filter(m=>m==="Gap opening").length,1);
  rows[0].speed=9;
  step(2500);
  assert(!wheel.warning);
  assert.equal(st.watts,189);
});

test("A stale forecast stops steering until a fresh sample from the same eligible rider",t=>{
  const rows=[friend("Chosen",6)];
  const {wheel,select,toggle,st,step}=fixture(t,rows);
  toggle.click();
  step(4499);
  assert.equal(st.targetLane,1.2);
  rows[0].speed=0;
  rows.push(friend("Other",4,{received:4500}));
  step(4500);
  assert(wheel.active&&wheel.suspended&&!wheel.warning);
  assert.equal(st.targetLane,undefined);
  assert.equal(select.value,"");
  rows[0]=friend("Chosen",8,{received:6200,lane:-1});
  step(6200);
  assert(wheel.active&&!wheel.suspended);
  assert.equal(select.value,"Chosen");
  assert.equal(st.targetLane,-1);
});

test("A lost wheel cannot restore after release, revocation, a wrong exit, expiry or manual steering",async t=>{
  for(const why of ["release","revoked","wrong road","expired","steering"])await t.test(why,t=>{
    const rows=[friend("Chosen",7)];
    const {wheel,select,toggle,st,step}=fixture(t,rows);
    toggle.click();step(4900);
    assert(wheel.suspended);
    if(why==="release")toggle.click();
    if(why==="revoked")rows.length=0;
    if(why==="wrong road")rows[0]=friend("Chosen",7,{received:5200,dir:-1});
    if(why==="steering")st.targetLane=.95;
    step(why==="expired"?10100:5200);
    assert(!wheel.active);
    if(why==="revoked")assert(!select.children.some(option=>option.value==="Chosen"));
    rows[0]=friend("Chosen",6,{received:10200});
    step(10200);wheel.refresh();
    assert(!wheel.active);
    assert.equal(st.targetLane,why==="steering"?.95:undefined);
  });
});
