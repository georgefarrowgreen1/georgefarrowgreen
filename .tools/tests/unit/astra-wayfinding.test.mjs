import test from "node:test";
import assert from "node:assert/strict";
import {at,IMPORTED,publicRoads,installCourse,turnAngles,turnBearing,wrap} from "../../../fitness/alpine-course.js";
import {landmarks} from "../../../fitness/alpine-scenery.js";
import {earthCourse} from "../../../fitness/astra-earth.js";
import {regions} from "../../../fitness/astra-earth-data.js";

// Capture only the arrowheads and rim. Reflective material 23 is also
// used by waterfront flags, which have no triangular ends.
function boards(road,site,ground,economy){
  const arrows=[],paint=[];
  const mesh={data:[],vertex(){},ball(){},tube(){},quad(a,b,c,d,color,n,kind){
    if(kind!==23)return;
    if(c===d)arrows.push({point:c,n});
    if(n)paint.push(a,b,c,d);
  }};
  const points=road.points,index=points.findIndex(p=>p.s>site.s);
  for(let i=index-1;i<=index+1;i++)
    landmarks(mesh,{edge:road.id,a:points[i-1],b:points[i],i},ground,()=>.5,economy);
  return {arrows,paint};
}
// Project against every nearby segment, including other carriageways.
function roadSurface(network,p){
  const segments=[];
  for(const r of network)for(let i=1;i<r.points.length;i++){
    const a=r.points[i-1],b=r.points[i];
    if(Math.abs(p.x-a.x)<25&&Math.abs(p.z-a.z)<25)segments.push([a,b]);
  }
  return (x,z)=>{
    let dist=Infinity,y;
    for(const [a,b] of segments){
      const dx=b.x-a.x,dz=b.z-a.z;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
      const d=Math.hypot(x-a.x-dx*t,z-a.z-dz*t);
      if(d<dist){dist=d;y=a.y+t*(b.y-a.y)-.13;}
    }
    return {dist,y};
  };
}
function checkSite(road,dir,s,network,count){
  const site={edge:road.id,s,dir},p=at(site);
  const ground=roadSurface(network,p),context=road.name+" "+dir+" "+s;
  const angles=turnAngles(Array.from({length:count},(_,i)=>turnBearing(site,i)));
  for(const economy of [false,true]){
    const {arrows,paint}=boards(road,site,ground,economy);
    assert.equal(arrows.length,count,context);
    for(const [i,{point:[x,y,z],n}] of arrows.entries()){
      assert(n[0]*p.fx+n[2]*p.fz<-.97,context);
      const lateral=((z-p.z)*p.fx-(x-p.x)*p.fz)/Math.hypot(p.fx,p.fz)-6.6;
      assert(Math.abs(Math.atan2(lateral,y-p.y-2.16)-angles[i])<.001,context);
    }
    for(const [x,y,z] of paint){
      assert(ground(x,z).dist>5.3,context);
      assert(y>=p.y+1.2&&y<=p.y+3.1,context);
    }
    assert.equal(boards(road,site,()=>({dist:4,y:p.y}),economy).arrows.length,0,context);
  }
}
test("Every public approach has one correctly oriented board with clear shoulders",()=>{
  const junctions=new Set();
  for(const r of publicRoads)for(const dir of [-1,1]){
    const next=wrap(r.id+dir);
    junctions.add(next);
    checkSite(r,dir,dir>0?r.length-145:145,publicRoads,next?4:3);
  }
  assert.equal(junctions.size,8);
});
test("Each Earth crossing uses its own approach. Private routes never advertise exits",async t=>{
  t.after(()=>installCourse(null));
  for(const {id} of regions){
    const road=installCourse(await earthCourse(id));
    for(const {s} of road.exits[0].options)for(const dir of [1,-1])
      checkSite(road,dir,wrap(s-dir*46,road.length),[road],2);
  }
  const road=installCourse({name:"Private",line:Array.from({length:200},(_,i)=>[i*3,16,0])});
  for(const s of [46,145,road.length-145,road.length-46]){
    const packet=boards(road,{edge:IMPORTED,dir:1,s},()=>({dist:6.6,y:16}),false);
    assert.equal(packet.arrows.length,0);
  }
});
