import test from "node:test";
import assert from "node:assert/strict";
import {continentRegions,continentRoutes,continentCourse,grandCrossing,summitsTour,verifyContinent} from "../../../fitness/astra-continent.js";
import {installCourse,IMPORTED,spawn,travel,earthJunction,applyEarthChoice,at,fork} from "../../../fitness/alpine-course.js";
import {earthLabels} from "../../../fitness/astra-earth-data.js";
import {rideScreen} from "../../../fitness/astra-club.js";
import {validPosition} from "../../../functions/_astra-stream.js";

const near=(a,b)=>assert(Math.abs(a-b)<.01,a+" vs "+b);
const plans=new Map(continentRoutes.map(r=>[r.id,r]));

test("Every catalogue entry follows connected roads and fits the live imported-course protocol",()=>{
  assert.equal(continentRegions.length,16);
  assert(plans.size>=250);
  const paths=new Set(),codes=new Set();
  for(const r of continentRoutes){
    assert.equal(r.region,r.sections[0].region);
    assert.equal(r.from,r.sections[0].from);
    assert.equal(r.to,r.sections.at(-1).to);
    assert.equal(r.loop,r.from===r.to);
    assert.match(r.code,/^[0-9a-f]{32}$/);
    assert(validPosition({edge:IMPORTED,s:r.length,dir:1,speed:10,pick:0},r.code));
    codes.add(r.code);
    paths.add(r.sections.map(s=>s.id+"/"+s.dir).join(","));
    let town=r.from,s=0;
    for(const part of r.sections){
      assert(plans.has(part.id));
      assert.equal(part.from,town);assert.equal(part.start,s);
      s+=part.length;town=part.to;
      assert.equal(s,part.end);
    }
    assert.equal(s,r.length);
  }
  assert.equal(paths.size,plans.size);
  assert.equal(codes.size,plans.size);
  assert.throws(()=>continentCourse("missing"),/Choose/);
});

test("48 independent roads meet at exact capitals, with two unbroken transcontinental tours",t=>{
  t.after(()=>installCourse(null));
  const hubs=new Map(),peaks=new Map(),places=new Set();
  let total=0,grand=0,segments=0;
  function register(town,p){
    if(hubs.has(town))assert.deepEqual(p,hubs.get(town));
    hubs.set(town,p);
  }
  for(const r of continentRoutes.filter(r=>r.sections.length===1)){
    const course=continentCourse(r.id);
    assert(verifyContinent(course));
    register(r.from,course.line[0]);register(r.to,course.line.at(-1));
    const g=installCourse(course);
    assert.equal(g.id,IMPORTED);
    near(g.length,r.length);near(g.gain,r.gain);near(g.peak,r.peak);
    assert(g.up<.15&&g.down<.15,r.id);
    assert(g.points.every((p,j)=>Number.isFinite(p.bend)&&(!j||Math.abs(p.s-g.points[j-1].s-5)<.08)),r.id);
    total+=g.length;segments++;
    if(grandCrossing.includes(r.id))grand+=g.length;
    for(const p of course.continent.towns)places.add(p.name);
    for(const p of course.continent.climbs){
      assert.equal(p.region,r.region);
      const pos=at({edge:IMPORTED,s:p.s,dir:1});
      // The five-metre stationing rounds the inside of bends slightly.
      assert(Math.hypot(pos.x-p.x,pos.z-p.z)<1);
      near(pos.y,p.y);
      peaks.set(p.name,p);
    }
  }
  assert.equal(hubs.size,16);assert.equal(segments,48);
  assert(total>2500000);near(grand,850000);
  assert(places.size>=80);assert(peaks.size>=100);
  assert([...peaks.values()].filter(p=>p.y>=2000).length>=25);
  assert.equal(peaks.get("Mont Éternel").s,42000);near(peaks.get("Mont Éternel").y,3450);
  assert(plans.get("lowlands-coast").gain<20);
  for(const tour of [grandCrossing,summitsTour]){
    assert.equal(new Set(tour).size,16);
    tour.forEach((id,i)=>assert.equal(plans.get(id).to,plans.get(tour[(i+1)%16]).from));
  }
});

test("Both choices at every continental hub steer through one shared point in either direction",t=>{
  t.after(()=>installCourse(null));
  const ids=new Set();
  for(const plan of continentRoutes.filter(r=>r.free)){
    const src=continentCourse(plan.id),g=installCourse(src);
    near(g.length,plan.length);
    assert.deepEqual(src.line[0],src.line.at(-1));
    for(const dir of [1,-1]){
      const st=spawn("imported",dir);
      st.metres=0;st.seconds=0;
      let j=earthJunction(st);
      ids.add(j.id);
      assert(j.id>=20&&j.id<52);
      assert.deepEqual(earthLabels(j.id),j.options.map(o=>o.name));
      travel(st,j.distance-5);j=earthJunction(st);
      const pick=1-j.pick;
      assert(!applyEarthChoice(st,j.id+1,pick));
      assert(applyEarthChoice(st,j.id,pick));
      const frame=rideScreen(st,{},{mode:"solo",others:[]});
      assert.equal(frame.earth.pick,pick);
      assert.equal(frame.s,undefined);
      assert.deepEqual(Object.keys(frame.earth).sort(),["angles","distance","id","options","pick"]);
      assert(frame.earth.options.every(o=>o.length<=100000&&o.gain<=6000&&o.grade<=35));
      assert(validPosition({...st,pick:fork(st).choice},src.code));
      const start=at(st);
      travel(st,5);
      const end=at(st);
      near(earthJunction(st).distance,j.options[pick].length);
      assert(Math.hypot(end.x-start.x,end.z-start.z)<=5.01);
      assert.equal(st.pick,null);
    }
  }
  assert.equal(ids.size,32);
});

test("Circuits and long traverses keep their profile, public identity and real road samples",t=>{
  t.after(()=>installCourse(null));
  for(const id of ["eternel-ridge","aurelia-bay","lua-treble-1","dolomira-quad-2"]){
    const r=plans.get(id),course=continentCourse(id),g=installCourse(course);
    near(g.length,r.length);near(g.gain,r.gain);near(g.peak,r.peak);
    assert(g.points.every(p=>Number.isFinite(p.bend)&&Math.abs(p.grade)<.15));
    const st=spawn("imported");
    travel(st,g.length+10);
    assert.equal(st.dir,r.loop?1:-1);
    near(st.s,r.loop?10:g.length-10);
  }
  const r=continentCourse("aurelia-coast");
  const clone=structuredClone(r);
  assert(verifyContinent(clone));assert(verifyContinent(clone));
  assert(!verifyContinent({...r,code:"0000"}));
  assert(!verifyContinent({...r,place:[0,0]}));
  const spoof=structuredClone(r);
  spoof.line[24][0]++;
  assert(!verifyContinent(spoof));
  delete spoof.line[24];
  assert(!verifyContinent(spoof));
});
