import test from "node:test";
import assert from "node:assert/strict";
import {at,installCourse,roads,publicRoads} from "../../../fitness/alpine-course.js";
import {cafes,roadJunctions,earthCrossing,earthWater,inWater,terrain} from "../../../fitness/alpine-land.js";
import {landmarks,verge,waterfront} from "../../../fitness/alpine-scenery.js";
import {earthCourse} from "../../../fitness/astra-earth.js";
import {regions} from "../../../fitness/astra-earth-data.js";

// Capture the material and animation attributes written by the scenery
// builder without needing WebGL on a unit-test runner.
class Capture {
  data=[];
  vertex(p,n,c,u=0,v=0,k=0){
    this.data.push(...p,...n,...c,u,v,k);
  }
  quad(a,b,c,d,col,n,k){
    for(const p of [a,b,c,d])this.vertex(p,n||[0,1,0],col,0,0,k);
  }
  tube(a,b,r,s,col){
    for(const p of [a,b])this.vertex(p,[0,1,0],col);
  }
  ball(p,r,col){this.vertex(p,[0,1,0],col);}
  points(kind){
    const points=[];
    for(let j=0;j<this.data.length;j+=12)if(this.data[j+11]===kind)points.push(this.data.slice(j,j+12));
    return points;
  }
}

test("Every café has exactly one pair of approach signs clear of the road, including economy mode",()=>{
  const {spans}=roadJunctions(publicRoads);
  for(const c of cafes)for(const economy of [true,false]){
    const m=new Capture(),{edge}=c,p=at({...c,dir:1}),pts=roads[edge].points;
    const n=pts.findIndex(q=>q.s>c.s);
    if(c.name==="Harbour Café")assert.ok(spans.get(edge).get(n)?.shared);
    for(let i=n-1;i<=n+1;i++){
      landmarks(m,{edge,a:pts[i-1],b:pts[i],i,joint:spans.get(edge).get(i)},()=>({dist:22,y:p.y}),()=>.5,economy);
    }
    assert(m.data.every(Number.isFinite),c.name);
    const signs=m.points(40);
    assert.equal(signs.length,12,c.name);
    for(const [x,y,z] of signs){
      assert(((x-p.x)*-p.fz+(z-p.z)*p.fx)*c.side>4.5,c.name);
      assert(y-p.y>2.4,c.name);
    }
    const facing=signs.map(v=>v[3]*p.fx+v[5]*p.fz);
    assert(Math.min(...facing)<-.98&&Math.max(...facing)>.98);
  }
});

test("Sheep graze on finite ground at the spot that was probed beside the road",()=>{
  let flocks=0;
  for(const edge of [2,3,18,19]){
    const pts=roads[edge].points;
    for(let i=43;i<pts.length;i+=43){
      const a=pts[i-1],b=pts[i];
      if(a.y>=670)continue;
      const m=new Capture(),probes=[];
      landmarks(m,{edge,a,b,i},(x,z)=>(probes.push([x,z]),{dist:22,y:a.y-3}),()=>.5,false);
      const head=m.points(22);
      if(!head.length)continue;
      flocks++;
      assert(m.data.every(Number.isFinite),`road ${edge} segment ${i}`);
      // The probe that placed the sheep is 14.5 m out; the animal stands on it.
      const [px,pz]=probes.find(([x,z])=>Math.abs(Math.hypot(x-a.x,z-a.z)-14.5)<1);
      for(const [x,y,z] of head){
        assert(Math.hypot(x-px,z-pz)<.6,`road ${edge} segment ${i}`);
        assert(y>a.y-3&&y<a.y-2,`road ${edge} segment ${i}`);
      }
    }
  }
  assert(flocks>8);
});

test("A third lane at a fork keeps both verges free of grass on the carriageway",()=>{
  for(const edge of [0,8,16]){
    const [a,b]=roads[edge].points,grass=new Capture();
    verge(new Capture(),grass,{edge,a,b,i:1},()=>({dist:2,y:a.y}),()=>a.y,()=>.25,false);
    assert.equal(grass.data.length,0);
  }
});

test("Yachts only set sail with a clear channel and rotate about a stable water anchor",()=>{
  const m=new Capture();
  waterfront(m,terrain);
  assert(m.data.every(Number.isFinite));
  for(const kind of [37,38]){
    const points=m.points(kind);
    assert(points.length>100);
    for(const [x,,z,,,,,,,u,v] of points)assert(Math.hypot(u-x,v-z)<17);
  }
  const harbour=new Capture(),[u,v]=m.points(38)[0].slice(9,11);
  waterfront(harbour,(x,z)=>Math.hypot(x-u,z-v)<1?-10:1);
  assert(harbour.points(37).length>0);
  assert.equal(harbour.points(38).length,0);
  const launch=m.points(41);
  assert.equal(new Set(launch.map(v=>v[9])).size,3);
  assert(launch.every(v=>v[1]>30&&v[10]>=0&&v[10]<=25));
});

test("A concave shoreline preserves dry peninsulas, ignores repeated nodes and supports separate lakes",t=>{
  t.after(()=>installCourse(null));
  const inlet=[[0,0],[80,0],[80,160],[60,160],[60,50],[20,50],[20,160],[0,160],[0,0]];
  const pool=[[-100,80],[-20,80],[-20,120],[-100,120]];
  installCourse({name:"Inlet",line:[[0,11,-8],[50,12,-8]],earth:{terrain:"lakes",water:inlet,lakes:[inlet,pool]}});
  const {y,quads}=earthWater();
  assert.equal(quads.length,4);
  assert(inWater(40,10)&&inWater(10,100)&&inWater(70,100)&&inWater(-40,90));
  assert(!inWater(40,100)&&!inWater(79,180));
  assert(terrain(-40,90)<y&&terrain(40,100)>y);
  installCourse(null);
  assert.equal(earthWater(),null);
  assert(!inWater(40,10));
});

test("Earth packs keep both junction entries clear and all reflective surfaces below the measured road",async t=>{
  t.after(()=>installCourse(null));
  for(const region of regions){
    const road=installCourse(await earthCourse(region.id));
    const water=earthWater();
    for(const i of road.source.earth.fork.indices)assert(earthCrossing(road,road.points[i]));
    assert(road.points.every(p=>p.y>water.y),region.id);
    assert(water.quads.flat(2).every(Number.isFinite),region.id);
    for(const [a,b,c,d] of water.quads){
      const x=(a[0]+b[0]+c[0]+d[0])/4,z=(a[2]+d[2])/2;
      if(Math.abs(b[0]-a[0])+Math.abs(c[0]-d[0])>.001){
        assert(inWater(x,z),region.id);
        assert(terrain(x,z)<water.y,region.id);
      }
    }
  }
});
