import test from "node:test";
import assert from "node:assert/strict";
import {routeChoices,matchRoutes} from "../../../fitness/astra-deck.js";
import {courseMarks} from "../../../fitness/alpine-land.js";
import {survey} from "../../../fitness/alpine-desktop.js";
import {initialView} from "../../../fitness/alpine.js";
import {at,circuits,roads,plan,installCourse,IMPORTED,spawn,travel} from "../../../fitness/alpine-course.js";
import {summits,summitCourse} from "../../../fitness/astra-expeditions.js";
import {continentRoutes,continentCourse} from "../../../fitness/astra-continent.js";

const ids=rows=>rows.map(row=>row.id);
const near=(a,b)=>assert(Math.abs(a-b)<.01,a+" vs "+b);

test("All ride types can be discovered without installing courses, with varied terrain up front",()=>{
  const choices=routeChoices();
  const expected=[...Object.keys(circuits),...summits.map(r=>r.key),...ids(continentRoutes)];
  assert.equal(choices.length,expected.length);
  assert.deepEqual(ids(choices).sort(),expected.sort());
  assert.deepEqual(choices.slice(0,4).map(r=>r.terrain),["free","flat","rolling","climb"]);
  assert.equal(choices[0].selected,true);
  assert.equal(roads[IMPORTED],undefined);
  for(const {id,profile,length,gain,grade} of choices.slice(1)){
    assert(length>0&&gain>=0,id);
    if(grade){
      near(length*grade,gain);
      continue;
    }
    assert.equal(profile[0][0],0,id);
    assert.equal(profile.at(-1)[0],1,id);
    assert(profile.every(([x,y],i)=>Number.isFinite(y)&&(!i||x>profile[i-1][0])),id);
  }
});

test("Search recognises accents, punctuation, regions and terrain together",()=>{
  const choices=routeChoices();
  assert.deepEqual(ids(matchRoutes(choices,"lumiere COL ","climb")),["summit1"]);
  assert.deepEqual(ids(matchRoutes(choices,"lumière","flat")),[]);
  assert.deepEqual(ids(matchRoutes(choices,"Azur Corniche","rolling")),["region4"]);
  assert.deepEqual(ids(matchRoutes(choices,"Corniche d'Azur")),["region4"]);
  assert.deepEqual(ids(matchRoutes(choices,"Lake Alba","flat")),["lake"]);
  assert(ids(matchRoutes(choices,"Lago Alba","flat")).includes("pass0"));
  assert(ids(matchRoutes(choices,"Costa Aurelia")).includes("aurelia-coast"));
  assert(ids(matchRoutes(choices,"Costa Aurelia")).includes("lua-double-0"));
  assert.deepEqual(matchRoutes(choices,"","favorites"),[]);
});

test("Favourites keep both directions distinct, and current and saved rides come first",()=>{
  const saved=[{route:"summit1",dir:-1},{route:"pass0",dir:1},{route:"pass0",dir:-1}];
  const choices=routeChoices("summit1",1,saved);
  assert.equal(choices[0].id,"summit1");
  assert.equal(choices[0].selected,true);
  assert.equal(choices[0].favorite,false);
  assert.deepEqual(matchRoutes(choices,"","favorites"),choices.slice(1,4));
  assert.deepEqual(matchRoutes(choices,"bay","favorites").map(r=>r.dir),[1,-1]);
  const descent=matchRoutes(choices,"lumiere","favorites")[0];
  assert.equal(descent.gain,0);
  assert.equal(descent.grade,-.074);
  assert.equal(descent.selected,false);
  assert.equal(routeChoices("free",-1).find(r=>r.id==="lake").dir,-1);
});

test("Distances, ascent and directional previews match installed ride geometry",t=>{
  t.after(()=>installCourse(null));
  for(const id of ["pass0","summit1","aurelia-coast","eternel-bay"]){
    const publicCircuit=id==="pass0";
    if(!publicCircuit)installCourse(id==="summit1"?summitCourse(1):continentCourse(id));
    for(const dir of [-1,1]){
      const r=routeChoices(id,dir)[0];
      const actual=plan(publicCircuit?id:"imported",dir);
      assert.equal(r.id,id);
      assert.equal(r.dir,dir);
      near(r.length,actual.length);
      near(r.gain,actual.gain);
      if(r.profile){
        const road=actual.list[0];
        near(r.profile[0][1],at({edge:road.id,dir,s:dir===1?0:road.length}).y);
      }
    }
  }
});

test("Browsing leaves an installed private ride alone and excludes it when inactive",t=>{
  t.after(()=>installCourse(null));
  const privateTrack={name:"Fixture track",line:[[0,8,0],[0,10,20],[0,9,40]]};
  const original=installCourse(privateTrack);
  const active=routeChoices("imported",-1);
  assert.deepEqual(ids(matchRoutes(active,"fixture track")),["imported"]);
  assert.equal(active[0].selected,true);
  assert.equal(active[0].gain,1);
  assert.equal(active[0].profile[0][1],9);
  assert.equal(active[0].profile.at(-1)[1],8);
  assert.deepEqual(matchRoutes(routeChoices("free"),"fixture track"),[]);
  assert.equal(roads[IMPORTED],original);
  assert.equal(roads[IMPORTED].source,privateTrack);
});

test("Kilometre and mile marks follow the chosen direction and the actual start without moving the rider",()=>{
  for(const dir of [1,-1]){
    const st=travel(spawn("serra",dir),1130);
    const before={...st},route=plan(st.name,dir);
    for(const metric of [false,true]){
      const marks=courseMarks(st,route,10,metric);
      assert(marks.length>5&&marks.length<301);
      near(marks[0].distance,metric?1000:1609.344);
      assert.equal(marks[0].text,metric?"1 km":"1 mi");
      for(const {point,distance} of marks){
        const expected=at(travel({...st},distance));
        near(point.x,expected.x);near(point.z,expected.z);
      }
    }
    assert.deepEqual(st,before);
  }
});

test("A reverse summit, final 2 km and coastal stage use the correct endpoints, distances and elevation",t=>{
  t.after(()=>installCourse(null));
  for(const course of [summitCourse(1),continentCourse("aurelia-coast")]){
    installCourse(course);
    for(const dir of [1,-1]){
      const route=plan("imported",dir);
      const st=travel(spawn("imported",dir),route.length-2000);
      const before={...st};
      const samples=survey("imported",dir,route.length,360,st);
      const marks=courseMarks(st,route,3,true);
      assert.deepEqual(marks.map(m=>m.text),["500 m","1 km","1.5 km"]);
      near(samples[0].y,at(st).y);
      near(samples.at(-1).distance,2000);
      near(samples.at(-1).y,route.list[0].points.at(dir===1?-1:0).y);
      near(samples[180].y,marks[1].point.y);
      assert.deepEqual(before,st);
      for(const [w,h] of [[288,160],[360,311],[608,221]]){
        const {x,z,fit}=initialView(route,w,h);
        for(const point of route.list[0].points){
          assert(Math.abs(point.x-x)*fit<=w/2-27);
          assert(Math.abs(point.z-z)*fit<=h/2-26);
        }
      }
    }
  }
});
