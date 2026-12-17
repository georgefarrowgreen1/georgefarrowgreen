import test from "node:test";
import assert from "node:assert/strict";
import {forkRejoin,rollingRegroup,wheelLines} from "../../../fitness/astra-club.js";
import {airflow,at,IMPORTED,left,packetRiders,publicRoads,riderTimeline,roads,spawn,travel} from "../../../fitness/alpine-course.js";

const leg=(edge,dir,remaining,speed=10)=>({...spawn("free",dir),edge,
  s:dir>0?roads[edge].length-remaining:remaining,speed,lane:1.3,pick:0});
const friend=(edge,dir,metres,speed)=>({...leg(edge,dir,metres,speed),
  id:"friend",label:"Maya",received:1000,sampleMs:50});

test("Every parallel branch rejoins at its shared exit, with no draft or steering across the fork",()=>{
  for(const dir of [1,-1])for(const a of publicRoads)for(const b of publicRoads){
    if(a.id===b.id||a.id%8!==b.id%8)continue;
    const me=leg(a.id,dir,10),other=friend(b.id,dir,5);
    const before=structuredClone([me,other]);
    const join=forkRejoin(me,[other],2000);
    assert.equal(join.road,roads[(a.id+dir+8)%8].name);
    assert.equal(join.distance,10);
    assert.equal(join.gap,-.5);
    assert.equal(airflow(me,at(me),{},[other]).draft,0);
    assert.deepEqual(wheelLines(me,[other],2000),[]);
    assert.deepEqual([me,other],before);
    travel(me,12);
    travel(other,12);
    assert.equal(forkRejoin(me,[other],2000),undefined);
    assert(airflow(me,at(me),{},[other]).draft>0);
    assert.equal(wheelLines(me,[other],2000)[0].gap,5);
  }
});

test("The closest arrival uses fresh friend positions, independent of poll order and branch lengths",()=>{
  const st=leg(12,1,500);
  const near=friend(28,1,600),far={...friend(4,1,500,5),id:"far"};
  const tied={...friend(4,1,400),id:"second"};
  for(const group of [[near,far,tied],[tied,far,near]]){
    const join=forkRejoin(st,group,2200);
    assert.equal(join.friend,near);
    assert.equal(join.gap,10);
    assert.equal(join.remaining,600);
  }
  for(const overrides of [{dir:-1},{pick:1},{edge:13},{edge:12},{edge:IMPORTED},{ghost:true},
    {ambient:true},{id:""},{received:NaN},{received:2201},{s:-1},{s:Infinity},{speed:Infinity}]){
    assert.equal(forkRejoin(st,[{...near,...overrides}],2200),undefined);
  }
  assert.equal(forkRejoin({...st,tt:true},[near],2000),undefined);
  assert.equal(forkRejoin({...st,edge:IMPORTED},[near],2000),undefined);
  assert.equal(forkRejoin(st,[near],4500),undefined);
  assert.equal(forkRejoin(st,[{...near,sampleMs:undefined}],4000),undefined);
  assert.equal(forkRejoin(st,[{...near,speed:0}],2000).gap,null);
  assert.equal(forkRejoin(leg(12,1,7000),[near],2000).gap,null);
});

test("Arrivals update from the forecast, and a vanished rider cannot retain a meeting",()=>{
  const st=leg(12,-1,500),peer=friend(28,-1,300);
  const poll=packetRiders([{...peer,name:"Maya",updated:1000}],[],1000,1000,0);
  const live=riderTimeline(poll);
  assert.equal(forkRejoin(st,live(1950),1950).gap,-21);
  assert.equal(forkRejoin(st,riderTimeline([],poll)(2000),2000),undefined);
});

test("Friends can choose a shared stop after the junction while keeping estimates and invitations private",t=>{
  const prior=globalThis.document;
  t.after(()=>prior?globalThis.document=prior:delete globalThis.document);
  globalThis.document={createElement:()=>({
    children:[],append(...kids){this.children.push(...kids);},
    addEventListener(k,fn){this[k]=fn;},setAttribute(k,v){this[k]=v;}
  })};
  t.mock.method(performance,"now",()=>2000);
  for(const dir of [1,-1]){
    const st={...spawn("serra",dir),speed:10},peer=friend(28,dir,600);
    const rows=[peer],control=rollingRegroup(st,()=>rows,()=>{},true);
    const [status,toggle,arrival]=control.el.children;
    control.refresh();
    const pin=dir>0?-7:-3;
    assert.match(status.textContent,dir>0?/Harbour Café/:/Cypress Café/);
    assert.doesNotMatch(arrival.textContent,/at this pace/);
    assert.equal(control.point,undefined);
    travel(st,left(st)-500);
    control.refresh();
    assert.match(arrival.textContent,/Maya arrives about 10 s later/);
    assert.equal(control.label,"Rejoin · 500 m");
    toggle.click();
    assert.equal(control.point,pin);
    assert.match(control.label,/^Regroup · /);
    toggle.click();
    peer.meet=pin;
    control.refresh();
    assert.equal(toggle.textContent,"Join regroup");
    toggle.click();
    assert.equal(control.point,undefined);
    rows.length=0;
    control.refresh();
    assert.equal(arrival.hidden,true);
    assert.equal(arrival.textContent,"");
    assert.doesNotMatch(status.textContent,/Maya/);
    st.dir*=-1;
    control.refresh();
    assert.equal(control.label,"");
  }
});
