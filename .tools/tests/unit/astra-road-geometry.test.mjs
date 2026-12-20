import test from "node:test";
import assert from "node:assert/strict";
import {publicRoads,roads,at,travel,spawn} from "../../../fitness/alpine-course.js";
import {camber,pointAt,spread} from "../../../fitness/alpine-scenery.js";
import {roadJunctions} from "../../../fitness/alpine-land.js";

// Curvature from three consecutive centreline points, in radians per metre.
function curvature(points){
  const k=[];
  for(let j=1;j<points.length-1;j++){
    const a=points[j-1],b=points[j],c=points[j+1];
    const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-b.x,vz=c.z-b.z;
    const turn=Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz);
    k.push({k:turn/((Math.hypot(ux,uz)+Math.hypot(vx,vz))/2),s:b.s});
  }
  return k;
}

test("Mountain roads turn on spirals: curvature changes gradually, with no step into a bend",()=>{
  const rates=[];
  for(const r of publicRoads){
    if(r.id<8)continue;
    const k=curvature(r.points);
    let worst=0;
    for(let j=1;j<k.length;j++)worst=Math.max(worst,Math.abs(k[j].k-k[j-1].k)/Math.max(.5,k[j].s-k[j-1].s));
    // The quadratic corners reached 0.016 /m². The tightest spiral, on a
    // short coastal corner of about 8 m radius, takes 8 m to wind in.
    assert.ok(worst<.014,`road ${r.id} curvature rate ${worst}`);
    rates.push(worst);
  }
  rates.sort((a,b)=>a-b);
  assert.ok(rates[rates.length>>1]<.0012,"most roads wind in gently");
  // Switchback roads still hairpin: well over 90 degrees within 120 m.
  const pass=roads[12].points;
  assert.ok(pass.some(p=>Math.abs(p.bend)>.035));
});

test("Riders and the chase camera turn smoothly: heading has no kink between samples",()=>{
  const st={...spawn("free",1),edge:12,s:300,dir:1};
  let last=at(st);
  for(let m=0;m<6000;m+=2){
    const p=at(travel(st,2));
    const turn=Math.abs(Math.atan2(last.fx*p.fz-last.fz*p.fx,last.fx*p.fx+last.fz*p.fz));
    assert.ok(turn<.12,"heading jumps by "+turn+" at "+st.s);
    last=p;
  }
});

test("Switchbacks bank towards the inside, within road limits, and widen on the inside",()=>{
  let banked=0;
  for(const r of publicRoads)for(const p of r.points){
    assert.ok(Math.abs(p.bank)<=.1&&Math.abs(p.widen)<=1.3);
    if(Math.abs(p.bend)>.03&&Math.abs(p.bank)>.04){
      banked++;
      // A right-hand bend (bend > 0) raises the left (outside) edge.
      assert.equal(Math.sign(p.bank),-Math.sign(p.bend));
      if(p.widen)assert.equal(Math.sign(p.widen),Math.sign(p.bend));
    }
  }
  assert.ok(banked>100);
  const apex=roads[13].points.reduce((a,p)=>Math.abs(p.bend)>Math.abs(a.bend)?p:a);
  const inside=Math.sign(apex.bend);
  // The inside edge is the pivot. The outside edge is higher and the
  // inside edge is further out than on a straight.
  const lo=pointAt(apex,0,inside*4.5),hi=pointAt(apex,0,-inside*4.5);
  assert.ok(hi[1]-lo[1]>.5);
  assert.ok(Math.hypot(lo[0]-apex.x,lo[2]-apex.z)>5.3);
  assert.equal(spread(apex.widen,-inside*4.5),-inside*4.5);
  assert.equal(camber(apex.bank,inside*(4.5+Math.abs(apex.widen)),apex.widen),0);
});

test("Hairpins ease their grade at the apex and keep every route's distance and climb",()=>{
  const apex=roads[12].points.filter(p=>p.s>2300&&p.s<2700).reduce((a,p)=>Math.abs(p.bend)>Math.abs(a.bend)?p:a);
  // The quadratic corner reached 15.8% here; the legs climb at under 5%.
  assert.ok(apex.grade<.1);
  assert.equal(Math.round(roads[22].length),57319);
  assert.equal(Math.round(roads[22].gain),2441);
  assert.equal(Math.round(roads[12].length),17359);
});

test("Junction corners are rounded and their tarmac never overlaps",()=>{
  const {faces,corners,kerbs}=roadJunctions(publicRoads);
  assert.ok(kerbs.length>300);
  // Consecutive kerb segments of a corner turn by only a few degrees.
  for(let j=1;j<kerbs.length;j++){
    const [a,b]=kerbs[j-1],[c,d]=kerbs[j];
    if(b!==c)continue;
    const u=[b.pos[0]-a.pos[0],b.pos[2]-a.pos[2]],v=[d.pos[0]-c.pos[0],d.pos[2]-c.pos[2]];
    const turn=Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]));
    assert.ok(turn<.4,"a kerb corner kinks by "+turn);
  }
  // Rounded corners pave the ground between two kerbs once. Measure the
  // area of corner triangles whose centre lies inside another corner.
  const cells=new Map(),key=(x,z)=>Math.floor(x/8)*100003+Math.floor(z/8);
  const centre=f=>f.map(v=>v.pos).reduce((s,p)=>s.map((w,k)=>w+p[k]/3),[0,0,0]);
  const area=f=>{const [a,b,c]=f.map(v=>v.pos);return Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))/2;};
  for(const f of corners){
    const [x,,z]=centre(f);
    if(!cells.has(key(x,z)))cells.set(key(x,z),[]);
    cells.get(key(x,z)).push(f);
  }
  const inside=(f,x,z)=>{
    const [a,b,c]=f.map(v=>v.pos),d=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
    const u=((x-a[0])*(c[2]-a[2])-(z-a[2])*(c[0]-a[0]))/d,v=((b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0]))/d;
    return u>.02&&v>.02&&u+v<.98;
  };
  let total=0,folded=0;
  for(const f of corners){
    const [x,,z]=centre(f);
    total+=area(f);
    search:for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
      for(const g of cells.get(key(x+8*i,z+8*j))||[])if(g!==f&&inside(g,x,z)){folded+=area(f);break search;}
  }
  assert.ok(faces.length>1000&&total>1000);
  assert.ok(folded<total*.05,`${folded} of ${total} m² of corner paving overlaps`);
});

test("The same world every time: geometry is a pure function of the road graph",async()=>{
  const again=await import("../../../fitness/alpine-course.js?again");
  for(const r of publicRoads){
    const other=again.roads[r.id];
    assert.equal(other.points.length,r.points.length);
    for(const k of [0,Math.floor(r.points.length/3),r.points.length-1]){
      const p=r.points[k],q=other.points[k];
      for(const key of ["x","y","z","s","bank","widen","bend"])assert.equal(q[key],p[key]);
    }
  }
});
