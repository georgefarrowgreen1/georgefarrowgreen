import test from "node:test";
import assert from "node:assert/strict";
import {IMPORTED,at,installCourse} from "../../../fitness/alpine-course.js";
import {terrain,cover,biomeAt,snowRise,earthWater,earthTown,inWater,railwayNear} from "../../../fitness/alpine-land.js";
import {landmarks,verge,passFeatures} from "../../../fitness/alpine-scenery.js";
import {frontDrift} from "../../../fitness/alpine-light.js";
import {rideMix} from "../../../fitness/alpine-desktop.js";
import {conditions,roadClimate} from "../../../fitness/alpine.js";
import {continentCourse} from "../../../fitness/astra-continent.js";

test("Continental routes share sector ecology, coastline and dry verges in both directions",t=>{
  t.after(()=>installCourse(null));
  const road=installCourse(continentCourse("aurelia-free"));
  const {continent}=road.source;
  assert(road.source.earth?.fork);
  assert.equal(earthWater().y,0);
  const middle=continent.water[64];
  const sea=middle.map(v=>v*.96);
  assert(inWater(...sea));
  assert(terrain(...sea)<0);
  assert(earthTown(road,continent.towns[0]));
  for(let i=0;i<road.points.length;i+=41){
    const p=road.points[i],y=terrain(p.x,p.z);
    assert(!inWater(p.x,p.z));
    assert(y>0&&Number.isFinite(y));
    const mask=cover(p.x,p.z,y);
    assert(mask.every(v=>v>=0&&v<=1));
    assert(mask.reduce((a,b)=>a+b,0)<=1.00001);
  }
  // Project identical latitudes into the different sectors of the world.
  for(let k=0;k<16;k++){
    const point=angle=>[71000*Math.sin(angle),71000*Math.cos(angle)];
    const centre=point((k+.5)*Math.PI/8);
    assert.equal(biomeAt(...centre),continent.biomes[k]);
    const left=point(k*Math.PI/8-1e-9),right=point(k*Math.PI/8+1e-9);
    const a=cover(...left,210),b=cover(...right,210);
    assert(a.every((v,j)=>Math.abs(v-b[j])<.001),"no abrupt forest or crop boundaries");
  }
});

test("Mountain shelves follow the local survey instead of cutting a trench through both sides",t=>{
  t.after(()=>installCourse(null));
  const road=installCourse(continentCourse("eternel-skyline"));
  const sites=[...passFeatures(road).sites.values()].flat();
  assert(sites.some(p=>p.type==="pass"&&p.height===3450));
  const start=performance.now();
  let error=0,samples=0;
  for(let i=0;i<road.points.length;i+=7){
    const p=road.points[i];
    error+=Math.abs(terrain(p.x,p.z)-p.y);samples++;
  }
  t.diagnostic(samples+" ridge samples in "+(performance.now()-start).toFixed(1)+" ms, mean elevation error "+(error/samples).toFixed(2)+" m");
  assert(error/samples<1.5);
  const p=at({edge:IMPORTED,s:37580,dir:1});
  assert(Math.abs(terrain(p.x,p.z)-p.y)<2);
  assert.equal(cover(p.x,p.z,p.y)[0],0);
});

// Collect just the anchor vertices used to construct the streamed mesh.
class Capture{
  data=[];
  vertex(p,n,c,u=0,v=0,kind=0){this.data.push(...p,...n,...c,u,v,kind);}
  quad(a,b,c,d,col,n,kind){for(const p of [a,b,c,d])this.vertex(p,n||[0,1,0],col,0,0,kind);}
  tube(a,b,r,s,col){for(const p of [a,b])this.vertex(p,[0,1,0],col);}
  ball(p,r,col){this.vertex(p,[0,1,0],col);}
  rows(kind){
    const out=[];
    for(let i=0;i<this.data.length;i+=12)
      if(kind==null||Math.round(this.data[i+11])===kind)out.push(this.data.slice(i,i+12));
    return out;
  }
}
test("A roadside bell tower and animated walkers stay outside the lane on either side",t=>{
  t.after(()=>installCourse(null));
  const line=Array.from({length:600},(_,i)=>[5*i,20,71100]);
  const road=installCourse({name:"Town",line,continent:{terrain:"coast",towns:[{x:1170,z:71100}]}});
  const ground=(x,z)=>({dist:Math.abs(z-71100),y:20});
  // Lamp posts are vertical and outside the kerb. Do not transpose
  // the height of the lamp and its lateral displacement.
  const lamp=new Capture();
  verge(lamp,new Capture(),{edge:IMPORTED,i:207,a:road.points[206],b:road.points[207]},
    ground,()=>20,()=>.43,true);
  assert(lamp.rows(23).length);
  assert(lamp.rows().every(v=>Math.abs(v[2]-71100)>=4.58&&v[1]<24.5));
  for(const i of [204,272]){
    const segment={edge:IMPORTED,i,a:road.points[i-1],b:road.points[i]};
    const m=new Capture();
    landmarks(m,segment,ground,()=>.43,false);
    verge(m,new Capture(),segment,ground,()=>20,()=>.43,false);
    assert(m.data.every(Number.isFinite));
    const tower=m.rows().filter(p=>p[1]>33);
    assert(tower.length>0);
    assert(tower.every(p=>Math.abs(p[2]-71100)>16));
    if(i===204){
      const walkers=m.rows(62);
      assert(walkers.some(v=>v[10]<-.8)&&walkers.some(v=>v[10]>.8));
      assert(walkers.every(v=>Math.abs(v[2]-71100)>5.7));
    }
  }
});

test("Moving trains use the rendered circuit, with a Doppler shift and reversible stereo field",t=>{
  t.after(()=>installCourse(null));
  const r=installCourse(continentCourse("lowlands-coast"));
  const s=railwayNear(r,685);
  assert.equal(s,685);
  const hear=(seconds,dir=1,speed=10)=>rideMix({s,edge:IMPORTED,dir,speed},{},[],seconds).rail;
  const before=hear(19),after=hear(1);
  assert(before[0]>0&&hear(0)[0]>before[0]);
  assert(before[1]>1&&after[1]<1);
  assert(before[2]<0&&after[2]>0);
  assert.deepEqual(after,hear(1+2640));
  assert.equal(hear(1,-1)[2],-after[2]);
  assert.equal(hear(10)[0],0);
  assert.equal(hear(1,1,0)[0],0);
});

test("A late join sees the same live clouds, precipitation and sheltered grip after a U-turn",t=>{
  t.after(()=>installCourse(null));
  const r=installCourse(continentCourse("eternel-skyline")),epoch=1736700210;
  const a=[0,0],b=[.172,-.61];
  frontDrift(a,epoch);frontDrift(b,epoch);
  assert.deepEqual(a,b);
  frontDrift(b,epoch+1);
  assert((b[0]-a[0])*24576>7&&(b[1]-a[1])*24576< -5);
  let channel=0,lift=0,shadow=0;
  for(let s=400;s<r.length;s+=831){
    const sample=dir=>{
      const position={edge:IMPORTED,s,dir,season:"spring"};
      return conditions("live",null,at(position).y,epoch*1000,position);
    };
    const u=sample(1);
    assert.deepEqual(roadClimate(u,1,.1),roadClimate(sample(-1),0,20));
    assert([u.channel,u.lift,u.shadow,u.wet,u.film].every(v=>v>=0&&v<=1));
    channel=Math.max(channel,u.channel);lift=Math.max(lift,u.lift);shadow=Math.max(shadow,u.shadow);
  }
  assert(channel>.05&&lift>.05&&shadow>.05);
});

test("Calendar winter keeps Mediterranean and desert roads clear below their local snow lines",t=>{
  t.after(()=>installCourse(null));
  for(const [id,s] of [["aurelia-crossing",0],["roja-crossing",16000]]){
    const r=installCourse(continentCourse(id));
    const st={edge:IMPORTED,s,season:"winter",dir:1},p=at(st);
    assert(snowRise(r,p)+235>p.y);
    for(let i=0;i<40;i++){
      const climate=conditions("live",null,p.y,i*46000,st);
      assert(!climate.snow&&climate.temp>0);
    }
    assert(conditions("snow",null,p.y,0,st).snow);
  }
  const r=installCourse(continentCourse("eternel-skyline"));
  const p=at({edge:IMPORTED,s:r.climb,dir:1});
  assert.equal(snowRise(r,p),0);
  assert(p.y>snowRise(r,p)+485);
});
