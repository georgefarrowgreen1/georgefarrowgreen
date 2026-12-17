import assert from "node:assert/strict";
import test from "node:test";
import {regions,earthLabels} from "../../../fitness/astra-earth-data.js";
import {earthCourse,earthConnections,offlineRoad} from "../../../fitness/astra-earth.js";
import {packScreen,voiceField} from "../../../fitness/astra-club.js";
import {continentCourse} from "../../../fitness/astra-continent.js";
import {spawn,travel,at,roadGap,airflow,earthJunction,applyEarthChoice,installCourse,projectCourse,
  canExtendCourse,connectingLoop,extendCourse,dashboardProfile,fork} from "../../../fitness/alpine-course.js";

const near=(a,b)=>assert.ok(Math.abs(a-b)<.001,`${a} differs from ${b}`);

test("Six offline regions have closed roads, valid relief and a real shared junction",async t=>{
  t.after(()=>installCourse(null));
  assert.deepEqual(regions.map(r=>r.id),["norfolk","suffolk","alps","pyrenees","mallorca","lakes"]);
  const hashes=new Set(),ids=new Set();
  let total=0;
  for(const pack of regions){
    const course=await earthCourse(pack.id),r=installCourse(course);
    hashes.add(course.code);
    assert.equal(course.code,(await earthCourse(pack.id)).code);
    assert.deepEqual(course.line[0],course.line.at(-1));
    const [a,b]=course.earth.fork.indices;
    assert.deepEqual(course.line[a],course.line[b]);
    assert.equal(course.line[a][0],0);
    assert.equal(course.line[a][2],0);
    assert.ok(r.points.every(p=>Number.isFinite(p.bend)&&Math.abs(p.grade)<.25));
    assert.ok(r.gain>10&&Math.abs(pack.metres-r.length)<pack.metres*.005);
    total+=r.length;
    for(const dir of [-1,1]){
      const st=spawn("imported",dir),next=earthJunction(st);
      ids.add(next.id);
      assert.deepEqual(next.options.map(o=>o.name),earthLabels(next.id));
      near(next.options[0].length+next.options[1].length,r.length);
      if(dir===1)assert.ok(next.distance>150&&next.distance<180);
      travel(st,r.length+.2);
      assert.equal(st.dir,dir);
      near(st.s,dir===1?.2:r.length-.2);
    }
  }
  assert.equal(hashes.size,6);
  assert.equal(ids.size,12);
  assert.ok(total>130000);
  await assert.rejects(earthCourse("unknown"));
});

test("Earth steering works in both directions, keeps overshoot and follows the selected wheel",async t=>{
  t.after(()=>installCourse(null));
  const r=installCourse(await earthCourse("norfolk"));
  for(const dir of [-1,1]){
    const st=spawn("imported",dir);
    const {id,distance,pick,options}=earthJunction(st);
    travel(st,distance-4);
    assert.equal(applyEarthChoice(st,id+1,1-pick),false);
    assert.equal(applyEarthChoice(st,id,2),false);
    const original={...st};
    assert.equal(applyEarthChoice(st,id,1-pick),true);
    assert.equal(fork(st).choice,1-pick);
    assert.ok(at(st).limit<at(original).limit,"slow before taking the side road");
    assert.match(dashboardProfile(st),/^\d{66}$/);
    assert.notEqual(dashboardProfile(st),dashboardProfile(original));
    const ahead=travel({...st},10);
    near(roadGap(st,ahead),10);
    near(roadGap(ahead,st),-10);
    assert.ok(Math.abs(roadGap(original,ahead))>100);
    assert.ok(Math.abs(roadGap(st,travel({...original},10)))>100);
    const atFork=travel(st,earthJunction(st).distance);
    assert.deepEqual([at(atFork).x,at(atFork).z],[0,0]);
    near(earthJunction(st).distance,options[1-pick].length);
    assert.equal(st.pick,null);
    assert.equal(applyEarthChoice(st,id,pick),false);
    travel(st,6);
    near(st.s,ahead.s);
    near(roadGap({...st,s:r.length-2},{...st,s:3}),5*dir);
  }
});

test("A friend's gap follows the chosen road from selection through the entire Earth approach",async t=>{
  t.after(()=>installCourse(null));
  for(const source of [await earthCourse("norfolk"),continentCourse("aurelia-free")]){
    const r=installCourse(source);
    for(const dir of [-1,1])for(const node of r.exits[0].options){
      const rider={...spawn("imported",dir),speed:10,s:(node.s-249*dir+r.length)%r.length};
      const {id,pick}=earthJunction(rider);
      assert(applyEarthChoice(rider,id,1-pick));
      const lead=travel({...rider,id:"friend",received:0},253);
      for(const moved of [0,148,150]){
        const me=travel({...rider},moved),gap=253-moved;
        near(roadGap(me,lead),gap);
        near(roadGap(lead,me),-gap);
        assert.equal(packScreen(me,"friends",[lead]).wheels[0].gap,gap);
        const audible=voiceField(me,[lead],["friend"],0);
        if(gap<120)near(audible[0].distance,gap);
        else assert.deepEqual(audible,[]);
        assert.deepEqual(voiceField({...me,pick},[lead],["friend"],0),[]);
      }
    }
  }
});

test("Draft stops at the fork when the lead keeps straight and the follower turns",async t=>{
  t.after(()=>installCourse(null));
  const r=installCourse(await earthCourse("norfolk"));
  for(const dir of [-1,1])for(const node of r.exits[0].options){
    const me={...spawn("imported",dir),speed:10,s:(node.s-2*dir+r.length)%r.length};
    const turn={...me,pick:1-earthJunction(me).pick};
    const lead=travel({...me},1.8);
    const draft=(rider,elapsed)=>airflow(rider,at(rider),{},[lead],elapsed).draft;
    assert.ok(draft(turn,0)>0);
    assert.ok(draft(me,.04)>0);
    assert.equal(draft(turn,.04),0);
    travel(lead,.2);
    assert.ok(draft(me,0)>0);
    assert.equal(draft(turn,0),0);
  }
});

test("Private rides accept a reversed connecting GPX locally and reject a distant one",async t=>{
  t.after(()=>installCourse(null));
  const first=await projectCourse([[1,52.00001,40],[1,52.01,45]],"Home","Past ride");
  const extra=[[1,52.02,50],[1,52.01002,45]];
  assert.equal(canExtendCourse(first),true);
  const extended=await extendCourse(first,extra);
  assert.equal(extra[0][1],52.02);
  assert.equal(extended.kind,"Extended ride");
  assert.notEqual(extended.code,first.code);
  assert.equal(extended.line.at(-1)[1],50);
  await assert.rejects(extendCourse(first,[[1,52.1],[1,52.2]]),/within 35 m/);
  const saved=offlineRoad({...extended,device:"private",owner:"alex",id:42});
  assert.deepEqual(Object.keys(saved).sort(),["code","flat","kind","line","name","surface"]);
  assert.equal(canExtendCourse(saved),false);
  assert.throws(()=>offlineRoad({...extended,line:[[0,0,0],[1,NaN,2]]}));
  assert.throws(()=>offlineRoad({...extended,loop:true}));
  const r=installCourse(saved),st=spawn("imported");
  assert.equal(earthJunction(st),null);
  travel(st,r.length+2);
  assert.equal(st.dir,-1);
  near(st.s,r.length-2);
});

test("Near a real junction the next loop can extend a private ride without changing the public pack",async t=>{
  t.after(()=>installCourse(null));
  const {id,origin:[x,y],names}=regions[0];
  const {code}=await earthCourse(id);
  const ride=await projectCourse([[x,y-.005,208],[x,y,202]],"Offline");
  const nearby=earthConnections(ride);
  assert.deepEqual(nearby.map(m=>m.name),names);
  const next=await extendCourse(ride,nearby[0].coords);
  assert.ok(!next.earth&&!next.loop);
  assert.notEqual(next.code,code);
  near(next.line.at(-1)[1],202);
  const road=installCourse(next);
  assert.ok(road.length>6000&&road.points.every(p=>Math.abs(p.grade)<.25));
  assert.equal((await earthCourse(id)).code,code);
  assert.deepEqual(earthConnections(offlineRoad(next)),[]);
  assert.deepEqual(earthConnections(await projectCourse([[1,51],[1,51.005]])),[]);
  const connection=connectingLoop(ride,[[x-.003,y,12],[x+.003,y,16],[x,y+.002,19],[x-.003,y,12]]);
  near(connection[0][2],14);
  assert.deepEqual(connection[0],connection.at(-1));
});
