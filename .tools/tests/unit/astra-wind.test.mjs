import assert from "node:assert/strict";
import test from "node:test";
import {roads} from "../../../fitness/alpine-course.js";
import {tuft,verge} from "../../../fitness/alpine-scenery.js";

test("Wind pennants keep a narrow fly, fixed sites and clear shoulders in both detail tiers",()=>{
  for(const edge of [0,12,16,22]){
    const fabric=(economy,dist=6.3,shared=false)=>{
      const posts=new Map(),points=roads[edge].points;
      for(let i=1;points[i]&&points[i].s<3000;i++){
        const a=points[i-1],b=points[i];
        const m={tube(){},quad(){},vertex(p,n,c,u,v,kind){
          if(kind!==48)return;
          assert(Math.hypot(p[0]-a.x,p[2]-a.z)>6);
          assert(p[1]-a.y>=3);
          if(!posts.has(a.s))posts.set(a.s,[]);
          posts.get(a.s).push({u,v});
        }};
        verge(m,m,{edge,a,b,i,joint:{shared}},()=>({dist,y:a.y}),()=>a.y,()=>.4,economy);
      }
      return posts;
    };
    const high=fabric(false),low=fabric(true);
    assert.deepEqual([...high.keys()],[...low.keys()]);
    assert(high.size>=2&&high.size<=9);
    assert.equal(fabric(true,3).size,0);
    assert.equal(fabric(true,6.3,true).size,0);
    for(const points of high.values()){
      const span=t=>Math.max(...points.filter(p=>p.u===t).map(p=>Math.abs(p.v-.5)));
      assert(span(0)>2*span(1)&&span(1)>0);
      assert(points.length<=144);
    }
  }
});

test("Grass tips and flowers carry the blade height while roots stay pinned",()=>{
  const mesh=[];
  tuft({vertex:(p,n,c,u,v,kind)=>mesh.push({y:p[1],u,v,kind})},0,0,0,.44,false,()=>.2);
  for(let i=0;i<mesh.length;i+=3){
    const [a,b,c]=mesh.slice(i,i+3);
    assert.equal(c.kind,9);
    if(a.v===0){
      assert.equal(a.u,0);assert.equal(b.u,0);
      assert.equal(c.u,c.y);assert.equal(c.v,1);
    }else{
      assert.equal(a.u,mesh[i-1].u);
      assert.equal(a.u,b.u);assert.equal(b.u,c.u);
    }
  }
});
