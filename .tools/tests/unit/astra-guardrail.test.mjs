import test from "node:test";
import assert from "node:assert/strict";
import {installCourse} from "../../../fitness/alpine-course.js";
import {summitCourse} from "../../../fitness/astra-expeditions.js";
import {guardRail} from "../../../fitness/alpine-scenery.js";

function section(a,b,i,side=1,economy=false,joint){
  const faces=[];
  const mesh={quad(p,q,r,s,colour,n,kind){
    faces.push({p,q,r,s,n,kind});
  }};
  guardRail(mesh,{a,b,i,joint},side,economy);
  return faces;
}

test("guardrail folds meet across a curved, graded tile seam with separate sky and road shading",t=>{
  t.after(()=>installCourse(null));
  const {points}=installCourse(summitCourse(1));
  const [a,b,c]=points.slice(134,137);
  for(const side of [-1,1])for(const economy of [false,true]){
    const first=section(a,b,135,side,economy),second=section(b,c,136,side,economy);
    for(let j=0;j<(economy?2:5);j++){
      const {q,r,n}=first[j];
      assert.deepEqual(q,second[j].p);
      assert.deepEqual(r,second[j].s);
      assert(Math.abs(Math.hypot(...n)-1)<1e-6);
      assert((n[0]*b.fz-n[2]*b.fx)*side>0);
    }
    if(!economy)assert(first[0].n[1]<0&&first[1].n[1]>0);
    for(const {p,q,r,s} of first)for(const [x,,z] of [p,q,r,s]){
      assert(((z-a.z)*a.fx-(x-a.x)*a.fz)*side>4.29);
    }
  }
});

test("reflectors face both approaches and maintain the economy triangle budget",()=>{
  const sample=i=>({x:0,y:i*.25,z:-4*i,fx:0,fz:-1,grade:.0625});
  for(const economy of [true,false]){
    const faces=Array.from({length:6},(_,i)=>section(sample(i),sample(i+1),i,1,economy)).flat();
    assert.deepEqual(faces.filter(q=>q.kind===23).map(q=>q.n[2]),[1,-1]);
    assert(faces.length*2<=6*(economy?9:15));
    const p=sample(0),q=sample(1);
    assert.deepEqual(section(p,q,0,1,economy,{shared:true}),[]);
    assert.deepEqual(section(p,{...q,fz:1},0,1,economy),[]);
    assert.deepEqual(section(p,{...q,z:1},0,1,economy),[]);
  }
});
