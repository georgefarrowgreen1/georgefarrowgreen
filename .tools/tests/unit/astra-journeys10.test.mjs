import test from "node:test";
import assert from "node:assert/strict";
import {recoveryCourse,restoreCourse,itinerary,markJourney,recordJourney,publicJourney,journeyCue} from "../../../fitness/astra-journeys.js";
import {continentCourse} from "../../../fitness/astra-continent.js";
import {roadDistances,rideSection,offlineRoad} from "../../../fitness/astra-earth.js";
import {projectCourse} from "../../../fitness/alpine-course.js";

test("Resuming multiple saved days cannot gain distance by turning back, skipping or replaying a finish",()=>{
  const book={};
  assert.equal(itinerary(book,"skyline").total,1374000);
  const tour=itinerary(book,"grand"),{id,length}=tour.route,course=continentCourse(id);
  assert.equal(tour.total,850000);
  const st={metres:1000,seconds:150,ascent:50,expedition:{route:id,id:"grand",progress:0}};
  markJourney(st,0,1,800,length);
  markJourney(st,800,-1,100,length);
  markJourney(st,700,1,100,length);
  markJourney(st,length-10,1,50,length);
  assert.equal(st.expedition.progress,800);
  assert(!st.expedition.finish);
  const at=new Date(2027,0,2);
  recordJourney(book,st,course,at);
  assert.equal(itinerary(book,"grand").progress,800);
  assert.equal(book.years[2027].regions.length,1);
  assert.equal(book.years[2027].roads.length,0);
  assert.equal(itinerary(book,"skyline").covered,0);
  const resumed={metres:length-795,expedition:structuredClone(st.expedition)};
  markJourney(resumed,800,1,length-795,length);
  recordJourney(book,resumed,structuredClone(course),at);
  assert.equal(book.years[2027].days.length,1);
  assert.equal(book.years[2027].roads[0],id);
  assert.equal(itinerary(book,"grand").index,1);
  assert.equal(itinerary(book,"grand").covered,length);
  recordJourney(book,resumed,course,at);
  assert.equal(itinerary(book,"grand").index,1);
  assert.match(journeyCue({s:length,dir:-1,expedition:resumed.expedition},course,String).next,/complete/);
});
test("Tour completion, a second year and an older passport",()=>{
  const book={rides:10};
  for(const route of itinerary(book,"grand").stages){
    const st={metres:route.length,expedition:{id:"grand",route:route.id,progress:0}};
    markJourney(st,0,1,route.length,route.length);
    recordJourney(book,st,continentCourse(route.id),new Date(2027,5,1));
  }
  assert.equal(book.years[2027].roads.length,16);
  assert.equal(book.years[2027].regions.length,16);
  assert.equal(itinerary(book,"grand").index,16);
  assert.equal(itinerary(book,"grand").covered,850000);
  recordJourney(book,{metres:1500},{name:"Secret starting location",place:[52,1]},new Date(2028,0,1));
  assert.equal(book.years[2028].metres,1500);
  assert.doesNotMatch(JSON.stringify(book),/Secret|place/);
});
test("A cropped road is private, local and repeatable with a new origin and fresh digest",async()=>{
  const src=await projectCourse([[1,52,3],[1,52.01,7],[1,52.019,3]],"Home");
  const cut=await rideSection(src,170,450,"Hill");
  assert.equal(cut.name,"Hill");
  assert(Math.abs(roadDistances(cut.line).at(-1)-280)<.001);
  assert.equal(cut.line[0][0],0);assert.equal(cut.line[0][2],0);
  assert(!("place" in cut));
  assert.notEqual(src.code,cut.code);
  assert.equal((await rideSection(src,170,450)).code,cut.code);
  assert.equal(offlineRoad(cut).code,cut.code);
  await assert.rejects(rideSection(src,0,90));
  const spoof=structuredClone(continentCourse(itinerary({},"grand").route.id));
  spoof.line[2][0]+=10;
  assert.equal(publicJourney(spoof),false);
  assert.throws(()=>offlineRoad(spoof));
});
test("Public draft reload is deterministic and private drafts keep their own geometry",()=>{
  const track=continentCourse(itinerary({},"skyline").route.id);
  const saved=recoveryCourse(track);
  assert(JSON.stringify(saved).length<110);
  assert.deepEqual(restoreCourse(JSON.parse(JSON.stringify(saved))),track);
  assert.throws(()=>restoreCourse({...saved,code:"newer"}));
  const personal={line:[[0,3,0],[120,5,1]],code:"private"};
  assert.equal(restoreCourse(recoveryCourse(personal)),personal);
});
test("Reverse visits add places to the map without advancing an expedition",()=>{
  const book={},tour=itinerary(book,"grand"),road=continentCourse(tour.route.id),peak=road.continent.climbs[0];
  const st={metres:50,expedition:{id:"grand",route:tour.route.id,progress:0}};
  markJourney(st,peak.s+10,-1,50,tour.route.length,road.continent);
  recordJourney(book,st,road,new Date(2028,0,1));
  assert.equal(itinerary(book,"grand").covered,0);
  assert.deepEqual(book.years[2028].peaks,[peak.id]);
  assert.equal(book.years[2028].regions.length,1);
  assert.equal(book.years[2028].roads.length,0);
});
