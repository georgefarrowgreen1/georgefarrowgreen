import test from "node:test";
import assert from "node:assert/strict";
import {at,isLavaPass,portal,roads,VOLCANO,volcano,volcanoBridge} from "../../../fitness/alpine-course.js";
import {landmarks,verge,waterfront} from "../../../fitness/alpine-scenery.js";

const road=roads[VOLCANO];
class Mesh {
  vertices=[];
  beams=[];
  count=0;
  vertex(p,n,c,u=0,v=0,k=0){
    this.vertices.push({p,n,c,u,v,k});this.count++;
  }
  tube(a,b,r,t,c,n){this.beams.push([a,b,r,t]);this.count+=6*n;}
  quad(a,b,c,d,color,n,k){
    for(const p of [a,b,c,a,c,d])this.vertex(p,n,color,0,0,k);
  }
}

test("Both island crossings keep their load-bearing spans at either mesh budget",()=>{
  for(const low of [false,true]){
    const m=new Mesh();
    // Omit yachts to isolate the bridge from the moving-water fixtures.
    waterfront(m,()=>1,low);
    const towers=m.beams.filter(([a,b])=>b[1]-a[1]>50&&a[1]>1);
    assert.equal(towers.length,8);
    for(const [from,to] of volcano.bridges)for(const dir of [-1,1]){
      const p=at({edge:VOLCANO,s:(from+to)/2+volcano.pylonOffset*dir,dir:1});
      const legs=towers.filter(([a])=>Math.hypot(a[0]-p.x,a[2]-p.z)<9);
      assert.equal(legs.length,2);
      for(const [a,b,r] of legs){
        assert(Math.hypot(a[0]-p.x,a[2]-p.z)-r>5.5,"footings clear the roadway");
        assert(Math.hypot(b[0]-p.x,b[2]-p.z)<1,"mast legs meet overhead");
      }
    }
    assert(m.count<(low?12000:15000),"bridge horizon geometry stays bounded");
  }
});

test("Lava flows meet across tiles and keep every cascade and spark beyond the protective rail",()=>{
  const reject=()=>assert.fail("no crowds or random plants on the lava banks");
  for(const low of [true,false]){
    const spills=new Set();
    let lip,particles=0,count=0;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i];
      if(!isLavaPass(a.s)){lip=null;continue;}
      const seg={a,b,i,edge:VOLCANO},m=new Mesh();
      landmarks(m,seg,reject,reject,low);
      assert.equal(m.count,0);
      verge(m,null,seg,reject,reject,reject,low);
      count+=m.count;
      const section=station=>new Set(m.vertices.filter(v=>v.k===67&&v.u===station||v.k===68&&
        (v.u===-station||v.v===station)).map(v=>v.p.join(",")));
      // Rim vertices can change from basalt to molten rock at the lip.
      // The underlying cross-section must still be exactly the same.
      if(lip)assert.deepEqual(section(a.s),lip);
      lip=section(b.s);
      assert(lip.size>=14);
      for(const {p:[x,y,z],n,c,u,v,k} of m.vertices){
        const d=(z-a.z)*a.fx-(x-a.x)*a.fz;
        assert([x,y,z,...c,...n,u,v,k].every(Number.isFinite));
        assert(d>4.4,"leave the full lane clear at "+a.s);
        if(k===68&&y>a.y+12)for(const s of volcano.falls)if(Math.abs(s-a.s)<8)spills.add(s);
        if(k===70){
          particles++;
          const [seed,height,radius]=c;
          assert(seed>=0&&seed<1&&height>0&&radius>0&&n[1]>0);
          assert(d-Math.hypot(n[0],n[2])-radius>4.5,"even the landing is off-road");
        }
      }
    }
    assert.deepEqual([...spills],volcano.falls);
    assert(particles>0);
    assert(count<(low?65000:110000));
  }
});

test("Streamed volcano vaults meet at shared rims and leave a clear lane from bridge to bridge",()=>{
  const reject=()=>assert.fail("ordinary verge plants and crowds must stay off bridges and out of the bore");
  for(const low of [true,false]){
    let rim=null,collars=0,cascades=0,sections=0;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],inside=portal(VOLCANO,a.s)>0;
      if(!inside&&!volcanoBridge(a.s))continue;
      const seg={a,b,i,edge:VOLCANO},m=new Mesh();
      landmarks(m,seg,reject,reject,low);
      assert.equal(m.count,0);
      verge(m,null,seg,reject,reject,reject,low);
      assert(m.count>0&&m.count<1300);
      for(const {p:[x,y,z],k} of m.vertices){
        const offset=Math.abs((z-a.z)*a.fx-(x-a.x)*a.fz);
        assert(offset>4.25||y-a.y>5.5,"deck stays clear at "+a.s);
        if(k===68&&y-a.y>3)cascades++;
        if(!inside)assert(k!==67&&k!==68);
      }
      if(!inside)continue;
      if(m.vertices.some(v=>v.k===63))collars++;
      const section=s=>new Set(m.vertices.filter(v=>v.k===67&&v.u===s).map(v=>v.p.join(",")));
      if(rim)assert.deepEqual(section(a.s),rim);
      rim=section(b.s);
      assert(rim.size>=15);
      sections++;
    }
    assert.equal(collars,2);
    assert(sections>200&&cascades>0);
  }
});
