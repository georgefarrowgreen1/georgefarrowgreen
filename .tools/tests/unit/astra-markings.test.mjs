import test from "node:test";
import assert from "node:assert/strict";
import {publicRoads,markingProfile,markings,IMPORTED,installCourse,roadSurface,roads} from "../../../fitness/alpine-course.js";
import {summitCourse} from "../../../fitness/astra-expeditions.js";
import {earthCourse} from "../../../fitness/astra-earth.js";

function at(id,s=525){
  const road=roads[id];
  const a=road.points.find(p=>p.s>=s),b=road.points[road.points.indexOf(a)+1];
  assert.equal(roadSurface({edge:id,s:a.s}),"Asphalt");
  const profile=markingProfile(road,{a,b});
  assert.equal(profile,markingProfile(road,{a:b,b:a}),"Road paint must agree in both directions");
  return profile;
}

test("Every Astra district uses a known marking pattern, with continuous centre lines through galleries",()=>{
  const profiles=new Set();
  for(const road of publicRoads){
    const middle=road.points[Math.floor(road.points.length/2)];
    profiles.add(markingProfile(road,{a:road.points[0],b:middle}));
  }
  assert.deepEqual(profiles,new Set(Object.values(markings)));
  assert.equal(at(20),markings.doubleYellow);
  assert.equal(at(18),markings.doubleWhite);
  assert.equal(at(29),markings.local);
  assert.equal(at(10,1900),markings.broken);
  assert.equal(at(10,2350),markings.solid);
  assert.equal(at(10,2600),markings.broken);
});

test("A new Earth loop or summit gets its own road style even when reusing the imported road slot",async t=>{
  t.after(()=>installCourse(null));
  for(const [place,style] of Object.entries({norfolk:"local",suffolk:"warning",alps:"solid",
    pyrenees:"solid",mallorca:"broken",lakes:"doubleWhite"})){
    installCourse(await earthCourse(place));
    assert.equal(at(IMPORTED),markings[style],place);
  }
  for(const [i,style] of [[8,"doubleYellow"],[6,"doubleWhite"],[1,"solid"]]){
    installCourse(summitCourse(i));
    assert.equal(at(IMPORTED),markings[style]);
  }
});
