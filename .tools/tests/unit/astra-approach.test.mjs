import test from "node:test";
import assert from "node:assert/strict";
import {at,clamp,fork,IMPORTED,installCourse,left,publicRoads,travel,turnAngles,turnBearing,VOLCANO} from "../../../fitness/alpine-course.js";
import {destinationAtlas,guideRoad,guideArrows,landmarks} from "../../../fitness/alpine-scenery.js";
import {tileAhead,tilePatch} from "../../../fitness/alpine-scene.js";

const approach=(road,dir,d)=>({name:"free",edge:road.id,dir,s:dir>0?road.length-d:d});
// Test the actual mesh and its text coordinates without a canvas or GPU.
function signs(road,dir,ground){
  const vertices=[],m={data:[],ball(){},tube(){},quad(){},vertex(p,n,c,u,v,k){
    if(k===66)vertices.push({p,n,c,u,v});
  }};
  const {s}=approach(road,dir,56),pts=road.points,j=pts.findIndex(p=>p.s>s);
  for(let i=j-1;i<=j+1;i++)landmarks(m,{edge:road.id,a:pts[i-1],b:pts[i],i},ground,()=>.5,true);
  return vertices;
}

test("Every public entrance has one shared destination sign and uses the rider’s own bearings",()=>{
  const boards=new Map();
  for(const road of publicRoads)for(const dir of [-1,1]){
    const site=approach(road,dir,56),p=at(site),key=dir*(road.id+1);
    const vertices=signs(road,dir,()=>({dist:8,y:p.y}));
    if(guideRoad(road.id,dir)!==road.id){
      assert.equal(vertices.length,0,"no duplicate boards on merging lanes");
      continue;
    }
    const options=fork(site).options;
    assert.equal(vertices.length,options.length*12);
    assert.equal(signs(road,dir,()=>({dist:4,y:p.y})).length,0,"reject obstructed verges");
    for(const {p:[x,y,z],n,c:[id,row,angle],u,v} of vertices){
      assert.equal(id,key);
      assert(y>p.y+.95&&Math.abs((z-p.z)*p.fx-(x-p.x)*p.fz)>5.35);
      assert(n[0]*p.fx+n[2]*p.fz<-.97);
      if(row>0){
        const cell=Math.floor((u*1024-256)/192)+4*Math.floor((v*1024-768)/32);
        if(cell===IMPORTED)assert(u*1024>=292,"island name leaves space for the turn arrow");
        assert.equal(cell===IMPORTED?VOLCANO:cell,options[row-1].id);
      }else{
        assert.equal(angle,guideArrows(site)[-row-1]);
        assert(Math.hypot(u,v)<16,"rotating the arrow stays inside its own cell");
      }
    }
    boards.set(key,options);
  }
  assert.equal(boards.size,44);
  for(const road of publicRoads)for(const dir of [-1,1]){
    const st=approach(road,dir,56),options=boards.get(dir*(1+guideRoad(st.edge,dir)));
    assert.deepEqual(guideArrows(st),turnAngles(options.map((_,i)=>turnBearing(st,i))));
    for(const [pick,option] of options.entries())
      assert.equal(travel({...st,pick},57).edge,option.id);
  }
});

test("Only public names can enter the destination texture, including while a private road is loaded",t=>{
  t.after(()=>installCourse(null));
  const road=installCourse({name:"Test private track",line:Array.from({length:150},(_,i)=>[i*4,16,0])});
  const labels=[];
  destinationAtlas({save(){},restore(){},lineTo(){},closePath(){},beginPath(){},fill(){},scale(){},translate(){},
    fillText(name,x,y,w){assert(x>=256&&x+w<=1024&&y>=768&&y<=1024);labels.push(name);}});
  assert.deepEqual(labels,publicRoads.map(r=>r.name));
  assert.equal(guideArrows({edge:IMPORTED}),undefined);
  for(const dir of [-1,1])assert.deepEqual(signs(road,dir,()=>({dist:8,y:16})),[]);
});

test("Compact forecast preserves the full frustum priority at every exit and on late changes",t=>{
  let full=0,compact=0,cases=0;
  const unique=rows=>[...new Set(rows.map(t=>t.key))];
  for(const road of publicRoads)for(const dir of [-1,1]){
    for(const [distance,speed,lens] of [[14,30,1.1],[52,14,3.4],[91,8,1],[24,22,1.65],[134,24,1.38],[544,25,1.18]]){
      const st={...approach(road,dir,distance),speed},reach=clamp(speed*7,96,240);
      const view=(pick,d)=>{
        const p=at(travel({...st,pick},d));
        return tilePatch(p,p.fx,p.fz,-p.fz,p.fx,lens,42).sort((a,b)=>a.d-b.d);
      };
      const options=fork(st).options;
      for(const [pick] of options.entries()){
        const ahead=[.25,.55,1].map(f=>view(pick,f*reach)),other=[];
        if(left(st)<=reach)for(const [i] of options.entries())
          if(i!==pick)other.push(...view(i,left(st)+70).slice(0,4));
        const all=[...ahead.map(a=>a[0]),...other,...view(pick,10),...ahead.flat()];
        const forecast=tileAhead({...st,pick},lens);
        assert.deepEqual(unique(forecast),unique(all));
        assert.deepEqual(forecast.slice(0,3).map(r=>r.key),ahead.map(a=>a[0].key));
        full+=all.length;compact+=forecast.length;cases++;
      }
    }
  }
  t.diagnostic(`${cases} forecasts, ${full} original rows and ${compact} compact rows`);
  assert(compact<full*.4);
});
