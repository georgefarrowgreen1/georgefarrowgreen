import test from "node:test";
import assert from "node:assert/strict";
import {at,installCourse,publicRoads,portal} from "../../../fitness/alpine-course.js";
import {summits,summitCourse} from "../../../fitness/astra-expeditions.js";
import {passFeatures,summitBend,landmarks,verge} from "../../../fitness/alpine-scenery.js";

test("Each summit sign leads into a measured apex, including uneven switchbacks and descents",t=>{
  t.after(()=>installCourse(null));
  for(const [index,summit] of summits.entries()){
    const road=installCourse(summitCourse(index));
    const {turns,sites}=passFeatures(road);
    assert.equal(turns.length,summit.turns);
    assert(turns.every((p,i)=>!i||p.s-turns[i-1].s>320&&p.bend*turns[i-1].bend<0));
    const signs=Array.from(sites.values()).flat().filter(s=>s.type==="bend");
    assert.equal(signs.length,summit.turns*2,summit.name);
    for(const site of signs){
      const {s,dir,number,side}=site;
      const apex=turns[dir>0?number-1:turns.length-number];
      assert.equal(portal(road.id,s),0);
      assert((apex.s-s)*dir>=45.99);
      assert.equal(side,-Math.sign(apex.bend)*dir);
      assert.equal(summitBend(road,s,dir),number);
      assert.equal(summitBend(road,apex.s+dir,dir),Math.min(number+1,turns.length));
    }
  }
});

test("Every distance stone counts road kilometres to the pass and measures the next kilometre",t=>{
  t.after(()=>installCourse(null));
  const directions=new Set();
  for(const r of publicRoads){
    for(const [i,sites] of passFeatures(r).sites){
      for(const {type,s,km,grade,dir} of sites){
        assert(r.points[i-1].s<=s&&r.points[i].s>s);
        if(type!=="stone")continue;
        directions.add(dir);
        assert(Math.abs((r.climb-s)*dir-km*1000)<.001);
        const height=s=>at({edge:r.id,s,dir}).y;
        assert.equal(grade,Math.round((height(s+dir*1000)-height(s))/10));
      }
    }
  }
  assert.equal(directions.size,2);
  const privateRoad=installCourse({name:"Test",line:[[0,100,10],[0,500,3010]]});
  assert.equal(passFeatures(privateRoad).sites.size,0);
});

class Mesh {
  data=[];
  vertex(p,n,c,u=0,v=0,k=0){this.data.push(...p,...n,...c,u,v,k);}
  quad(a,b,c,d,col,n,k){for(const p of [a,b,c,d])this.vertex(p,n||[0,1,0],col,0,0,k);}
  tube(a,b,r,s,col){for(const p of [a,b])this.vertex(p,[0,1,0],col);}
  ball(p,r,col){this.vertex(p,[0,1,0],col);}
  points(kind){
    const output=[];
    for(let i=0;i<this.data.length;i+=12)if(this.data[i+11]===kind)output.push(this.data.slice(i,i+12));
    return output;
  }
}
test("Summit flags and turnaround stay on both tiers, the sailplane is one rigid high-detail assembly",t=>{
  t.after(()=>installCourse(null));
  const r=installCourse(summitCourse(3)),points=r.points;
  for(const economy of [true,false]){
    const m=new Mesh();
    for(let i=points.length-28;i<points.length;i++){
      const a=points[i-1],b=points[i];
      landmarks(m,{edge:r.id,a,b,i},()=>({y:a.y,dist:8}),()=>.5,economy);
    }
    assert(m.data.every(Number.isFinite));
    assert.equal(m.points(39).length,16*3);
    const flags=m.points(48);
    assert(flags.length>0);
    assert(flags.every(v=>v[9]>=0&&v[9]<=1&&v[10]>=0&&v[10]<=1));
    assert.equal(new Set(m.points(50).map(v=>v.slice(9,11).join(","))).size,economy?0:1);
  }
});

test("A flock uses four independent anchors and leaves the inside of an adjacent lane free",()=>{
  const road=publicRoads[0],i=220,a=road.points[i-1],b=road.points[i];
  for(const dist of [3,7]){
    const m=new Mesh();
    verge(m,new Mesh(),{edge:0,a,b,i},()=>({dist,y:a.y}),()=>a.y,()=>.63,false);
    const birds=m.points(49),anchors=new Set(birds.map(v=>v.slice(0,3).join(",")));
    assert.equal(anchors.size,dist===3?0:4);
    for(const [x,,z] of birds)assert(Math.hypot(x-a.x,z-a.z)>5.4);
  }
});
