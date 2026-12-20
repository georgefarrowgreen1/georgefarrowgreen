import test from "node:test";
import assert from "node:assert/strict";
import {publicRoads,installCourse,projectCourse,span,shore} from "../../../fitness/alpine-course.js";
import {pointAt} from "../../../fitness/alpine-scenery.js";
import {roadJunctions,roadLift,terrain} from "../../../fitness/alpine-land.js";
import {earthCourse} from "../../../fitness/astra-earth.js";
import {regions} from "../../../fitness/astra-earth-data.js";

const key=p=>p.map(v=>Math.round(v*10000)).join(":");
const edge=(a,b)=>[key(a.pos),key(b.pos)].sort().join(" ");

// Count edges after the positions have been converted to GPU coordinates.
// Every triangle edge must be shared, be part of a visible verge or match
// a cross-section of an unmodified road exactly.
function inspect(network,arms){
  const {spans,faces,skirts,buried}=roadJunctions(network);
  const open=new Set(),counts=new Map();
  // A buried border is paved over by a rounded corner instead of a verge.
  for(const [a,b] of [...skirts,...buried])open.add(edge(a,b));
  let entries=0;
  for(const r of network){
    const mask=spans.get(r.id);
    assert.ok(mask?.size);
    for(const [i,s] of mask){
      if(s.shared)continue;
      assert.ok(Number.isFinite(s.start)&&Number.isFinite(s.end));
      assert.ok(s.start*s.end>=0&&Math.max(Math.abs(s.start),Math.abs(s.end))<=250);
      if(s.start!==0&&s.end!==0)continue;
      const approach=s.end===0;
      assert.equal(mask.get(i+(approach?1:-1))?.shared,true);
      assert.ok(approach?s.start>0:s.end<0);
      const p=r.points[approach?i:i-1],v=d=>({pos:pointAt(p,roadLift(r.id),d)});
      open.add(edge(v(-4.5),v(0)));open.add(edge(v(0),v(4.5)));
      entries++;
    }
  }
  assert.equal(entries,arms);
  for(const face of faces){
    const [a,b,c]=face.map(v=>v.pos.map(Math.fround));
    const [x,y,z]=b.map((p,i)=>p-a[i]),[u,v,w]=c.map((p,i)=>p-a[i]);
    const area=x*w-z*u;
    assert.ok(area>.001,"collapsed or inverted junction triangle");
    assert.ok(Math.hypot(y*w-z*v,x*v-y*u)/area<.3,"vertical step in the carriageway");
    for(let i=0;i<3;i++){
      const first=face[i],other=face[(i+1)%3],k=edge(first,other);
      assert.ok(Math.abs(first.u)<=4.5&&first.d>=0);
      assert.ok(first.seam>=0&&first.seam<=4.5);
      if(first.u)assert.equal(first.seam,4.5,"a verge must not carry internal lane dashes");
      counts.set(k,(counts.get(k)||0)+1);
    }
  }
  for(const [k,n] of counts){
    assert.equal(n,open.has(k)?1:2,"hole, exposed interior seam or overlapping face at "+k);
    open.delete(k);
  }
  assert.equal(open.size,0,"junction must meet every arm and expose only outside curbs");
  return spans;
}

test("A single continuous road surface meets all 64 approaches to the eight world junctions",()=>{
  const spans=inspect(publicRoads,64);
  for(const r of publicRoads){
    const mask=spans.get(r.id);
    assert.ok(mask.get(1).shared&&mask.get(r.points.length-1).shared);
    for(const [i,slot] of mask){
      if(!slot.shared)continue;
      const p=r.points[i];
      assert.ok(Math.min(p.s,r.length-p.s)<140);
    }
  }
  // The Opal Bay roads run together for almost 100 m. A fixed-size
  // exclusion around the centre would still leave intersecting kerbs.
  assert.ok(spans.get(0).get(15).shared);
});

test("Earth's four approaches are welded at the surveyed fork, never at the arbitrary lap seam",async t=>{
  t.after(()=>installCourse(null));
  for(const pack of regions){
    const r=installCourse(await earthCourse(pack.id)),spans=inspect([r],4).get(r.id);
    const a=spans.get(1),b=spans.get(r.points.length-1);
    assert.ok(!a.shared&&!b.shared&&a.start>0);
    assert.ok(Math.abs(a.start-b.end)<.001);
  }
});

test("Private routes and dedicated circuits do not acquire false junctions",async t=>{
  t.after(()=>installCourse(null));
  const course=await projectCourse([[1,51,15],[1,51.01,17],[1.01,51,17],[1,51,15]],"Fixture");
  for(const loop of [true,false]){
    const r=installCourse({...course,loop});
    assert.deepEqual(roadJunctions([r]),{spans:new Map(),faces:[],skirts:[],buried:[],corners:[],kerbs:[]});
  }
});

test("The beach shelf blends across every district boundary at a coastal junction",()=>{
  for(let i=0;i<8;i++){
    const bearing=i*span;
    for(const setback of [16,30,48,72]){
      const r=shore(bearing)-setback;
      const height=a=>terrain(r*Math.sin(a),r*Math.cos(a));
      assert.ok(Math.abs(height(bearing-.000001)-height(bearing+.000001))<.1);
    }
  }
});
