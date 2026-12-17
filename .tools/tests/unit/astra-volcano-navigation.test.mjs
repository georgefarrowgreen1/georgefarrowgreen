import test from "node:test";
import assert from "node:assert/strict";
import {IMPORTED,VOLCANO,volcano,roads,plan,spawn,travel,left,riderPhysics} from "../../../fitness/alpine-course.js";
import {courseList,routeChoices,matchRoutes,islandFeature} from "../../../fitness/astra-deck.js";
import {publicRoute,ridePreferences} from "../../../fitness/astra-identity.js";
import {beginAttempt,trackAttempt,scoreRide,ghostAt} from "../../../fitness/astra-expeditions.js";
import {regular,rosterSlot} from "../../../fitness/astra-regulars.js";
import {junctionChoices,rideScreen,clubMeeting} from "../../../fitness/astra-club.js";
import {replayTravel,rideMoments} from "../../../fitness/astra-tv.js";
import {returnEstimate,timePlan,timedLoops} from "../../../fitness/astra-return.js";
import {createTiming} from "../../../fitness/astra-timing.js";

test("The island is searchable and keeps its saved direction, stats and return estimate",async()=>{
  const route="volcano",name="Volcano Circuit",timing=createTiming(riderPhysics(72,175,"hoods",9));
  assert(publicRoute(route));
  assert.deepEqual(courseList().find(([id])=>id===route),[route,name]);
  const favorites=[{route,name,dir:-1},{route,name,dir:1}];
  const prefs=await ridePreferences({get:async()=>({favorites,last:favorites[0]})},"fixture");
  assert.deepEqual(prefs.last,favorites[0]);
  const rows=routeChoices("free",1,prefs.favorites);
  for(const query of ["lava tunnel","Lava falls","Ember gorge","island bridges","Monte Fiamma","volcano Lago Alba"]){
    assert.deepEqual(matchRoutes(rows,query,"favorites").map(r=>r.dir),[-1,1]);
  }
  for(const dir of [1,-1]){
    const row=rows.find(r=>r.id===route&&r.dir===dir),itinerary=plan(route,dir);
    assert.equal(row.name,name);
    assert.equal(row.place,"Monte Fiamma");
    assert.equal(row.length,itinerary.length);
    assert.equal(row.gain,itinerary.gain);
    assert.equal(row.terrain,"rolling");
    const rider={...spawn(route,dir),homePlan:timePlan(route,dir,90,200)};
    const [option]=timedLoops([row],timing,200,90);
    assert.equal(returnEstimate(rider,timing,200).minutes,option.estimate);
  }
});

test("The public turn at Harbour is only offered for compatible recorders in either direction",()=>{
  for(const dir of [1,-1]){
    const st={...spawn("free",dir),speed:12,pick:3,seconds:1,metres:1};
    const frame=rideScreen(st,{},{mode:"solo",turns:true});
    assert.equal(frame.volcano,true);
    assert.equal(frame.pick,3);
    assert.equal(junctionChoices(frame).find(c=>c.pick===3).name,"Monte Fiamma");
    for(const compat of [{volcano:false},{paths:3}]){
      assert.equal(junctionChoices({...frame,...compat}).some(c=>c.pick===3),false);
    }
    const end=travel({...st},left(st)+10);
    const replay=replayTravel({...st,pick:null},[2,end.edge,end.s],left(st)+10,1);
    assert.equal(end.edge,VOLCANO);
    assert.deepEqual(replay,end);
    const club={...end,speed:6,eta:100};
    assert.equal(clubMeeting({...st,turns:false},[club]).via,"Monte Fiamma");
  }
});

test("Rider and Companion see the same flow names only alongside the lava",()=>{
  for(const [i,name] of ["Lava falls","Ember gorge"].entries()){
    const [start,end]=volcano.flows[i];
    for(const dir of [1,-1]){
      const st={...spawn("volcano",dir),edge:VOLCANO,s:start,speed:10};
      assert.equal(islandFeature(st),name);
      assert.equal(islandFeature(rideScreen(st,{},{mode:"solo",turns:true})),name);
      assert.equal(islandFeature({...st,s:end}),undefined);
    }
  }
});

test("Island replay creates one chapter per landmark type",()=>{
  for(const dir of [1,-1]){
    const st=spawn("volcano",dir),samples=[];
    for(let i=0;i<roads[VOLCANO].length/10;i++){
      samples.push([i,st.edge,st.s,dir,10,i*10]);
      travel(st,10);
    }
    const chapters=rideMoments(samples);
    for(const [label,camera,location] of [
      ["Island crossing","wide",/bridge$/],
      ["Lava flows","wide",/^(Lava falls|Ember gorge)$/],
      ["Lava tunnel","chase",/^Lava tunnel$/]
    ]){
      const matching=chapters.filter(m=>m.label===label);
      assert.equal(matching.length,1);
      assert.equal(matching[0].camera,camera);
      const [,edge,s]=samples[matching[0].time];
      assert.match(islandFeature({edge,s}),location);
      assert.equal(islandFeature({edge:IMPORTED,s}),undefined);
    }
  }
});

test("A full forward lap awards the road and ascent, with a playable personal ghost in the tunnel",()=>{
  const st={...spawn("volcano"),metres:0,seconds:0};
  st.attempt=beginAttempt(st);
  while(st.metres<=plan("volcano").length){
    const s=st.s;
    travel(st,10);st.metres+=10;st.seconds++;
    trackAttempt(st.attempt,st,s,1,1,10);
  }
  const book=scoreRide(null,st);
  assert(book.roads.includes("Monte Fiamma"));
  assert(book.peaks.includes("Monte Fiamma"));
  const midpoint=(volcano.tunnel[0]+volcano.tunnel[1])/2;
  const ghost=ghostAt(book.records.volcano.trace,midpoint/10,spawn("volcano"));
  assert.equal(islandFeature(ghost),"Lava tunnel");
});

test("The eight island regulars complete the 256-rider roster without shifting previous home roads",()=>{
  const seen=new Set();
  for(let i=0;i<32;i++)for(let ability=0;ability<8;ability++){
    const slot=rosterSlot(i,ability),rider=regular(slot);
    seen.add(rider.regularId);
    assert.equal(rider.preference,ability);
    assert.equal(rider.home,i>=24?i+1:i);
    if(i<31)assert.equal(slot%31,i);
  }
  assert.equal(seen.size,256);
});
