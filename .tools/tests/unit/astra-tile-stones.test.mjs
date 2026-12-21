// Streamed terrain tiles, built the way the landscape worker builds them: nothing solid on the tarmac,
// no vertex without a position, and stones that close without collapsed triangles.
import test from "node:test";
import assert from "node:assert/strict";

// alpine-scene.js answers tile requests when it finds itself in a worker.
globalThis.WorkerGlobalScope=class{};
let posted=[];
globalThis.self=Object.assign(Object.create(WorkerGlobalScope.prototype),{postMessage:m=>posted.push(m)});
const {at,roads}=await import("../../../fitness/alpine-course.js");
await import("../../../fitness/alpine-scene.js");
const {boulder}=await import("../../../fitness/alpine-scenery.js");
const {Mesh}=await import("../../../fitness/alpine-mesh.js");

async function tileAt(edge,s,economy=false){
  const p=at({edge,s,dir:1}),x=Math.floor(p.x/160),z=Math.floor(p.z/160);
  posted=[];
  await self.onmessage({data:{key:x*100000+z,x,z,economy}});
  return posted[0];
}
// Offset across and height above the nearest point of a road's centreline.
function beside(edge,x,z){
  let best,near=Infinity;
  for(const p of roads[edge].points){const d=(p.x-x)**2+(p.z-z)**2;if(d<near){near=d;best=p;}}
  const along=(x-best.x)*best.fx+(z-best.z)*best.fz;
  return {off:(z-best.z)*best.fx-(x-best.x)*best.fz,y:best.y+best.grade*along,away:Math.sqrt(near)};
}
const area=(d,a)=>{
  const ux=d[a+12]-d[a],uy=d[a+13]-d[a+1],uz=d[a+14]-d[a+2],vx=d[a+24]-d[a],vy=d[a+25]-d[a+1],vz=d[a+26]-d[a+2];
  return Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;
};

test("A boulder beside the road never spreads onto the tarmac",async()=>{
  // The two places where a three metre slab used to be dropped six metres from the centreline.
  let stones=0;
  for(const [edge,s] of [[2,721],[3,373]])for(const economy of [false,true]){
    const {m}=await tileAt(edge,s,economy),d=m.data;
    for(let k=m.gridCount*12;k<d.length;k+=12){
      if(Math.floor(d[k+11])!==19)continue;
      const {off,y,away}=beside(edge,d[k],d[k+2]);
      if(away>30)continue;
      stones++;
      assert(Math.abs(off)>4.5||d[k+1]<y+.15,`road ${edge} near ${s} m: rock ${off.toFixed(2)} m from the centreline, ${(d[k+1]-y).toFixed(2)} m up`);
    }
  }
  assert(stones>100);
});

test("Tiles with sheep, stones and a junction hold only finite numbers",async()=>{
  for(const [edge,s] of [[2,175],[18,362],[2,721],[0,20]]){
    const tile=await tileAt(edge,s);
    for(const name of ["m","shadow","grass"]){
      const d=tile[name].data;
      for(let k=0;k<d.length;k++)assert(Number.isFinite(d[k]),`road ${edge} at ${s} m: ${name} vertex ${Math.floor(k/12)} field ${k%12}`);
    }
  }
});

test("Stones close on a point with one triangle a side, in tiles and alone",async()=>{
  const {m}=await tileAt(2,721),d=m.data;
  let faces=0;
  for(let a=m.gridCount*12;a+36<=d.length;a+=36){
    if(Math.floor(d[a+11])!==19)continue;
    faces++;
    assert(area(d,a)>1e-9,`collapsed stone triangle at vertex ${a/12}`);
  }
  assert(faces>50);
  // A plain boulder has four rings of its six to eight sides: three of quads and a cap of triangles.
  for(let seed=1;seed<60;seed++){
    let n=seed*7919;
    const rng=()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296);
    const rock=new Mesh();
    boulder(rock,10,5,-20,.5+seed*.05,seed%2===0,rng);
    const sides=rock.data.length/12/21;
    assert([6,7,8].includes(sides),`seed ${seed}: ${rock.data.length/12} vertices`);
    for(let a=0;a<rock.data.length;a+=36){
      assert(area(rock.data,a)>1e-9,`seed ${seed}`);
      const normal=Math.hypot(rock.data[a+3],rock.data[a+4],rock.data[a+5]);
      assert(Math.abs(normal-1)<1e-6,`seed ${seed}`);
    }
  }
});
