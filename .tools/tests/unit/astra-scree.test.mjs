import test from "node:test";
import assert from "node:assert/strict";
import {scree} from "../../../fitness/alpine-scenery.js";

const surface=(x,z)=>1800+.27*x-.1*z;
function rock(seed,radius=1.5){
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const sides=[],caps=[],shade=[];
  scree({quad(...q){sides.push(q);},vertex(...q){caps.push(q);}},{vertex(...q){shade.push(q);}},0,1800,0,radius,.84,surface,rng);
  // Each side is two quads and a cap. The cap is one triangle to the centre:
  // read it as the face it replaced, whose last two corners met.
  assert.equal(caps.length*2,sides.length*3);
  const faces=[];
  for(let i=0;i<caps.length;i+=3){
    const [[a,n,tint,u,v,kind],[b,...same],[c,...too]]=caps.slice(i,i+3);
    assert.deepEqual([same,too],[[n,tint,u,v,kind],[n,tint,u,v,kind]]);
    assert.deepEqual([u,v],[0,0]);
    assert.ok(Math.abs(Math.hypot(...n)-1)<1e-9);
    faces.push(sides[i/3*2],sides[i/3*2+1],[a,b,c,c,tint,null,kind]);
  }
  return {faces,shade};
}

test("alpine slabs are stable, rooted in the grade and have finite cap normals",()=>{
  assert.deepEqual(rock(123),rock(123));
  assert.notDeepEqual(rock(123),rock(456));
  for(let seed=0;seed<200;seed++){
    const {faces,shade}=rock(seed*33211);
    assert.ok([15,18,21].includes(faces.length));
    assert.equal(shade.length,faces.length);
    for(const [i,[a,b,c,d,tint,,kind]] of faces.entries()){
      assert.equal(kind,19);
      assert.ok([...a,...b,...c,...d,...tint].every(Number.isFinite));
      const [x,y,z]=b.map((v,k)=>v-a[k]),[u,v,w]=c.map((v,k)=>v-a[k]);
      assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-8);
      if(i%3===0){
        assert.ok(a[1]<=surface(a[0],a[2])-.84*1.5);
        assert.deepEqual(d,faces[(i+3)%faces.length][0]);
      }
    }
    for(const [[x,y,z],,,s,t,kind] of shade){
      assert.equal(kind,7);
      const lift=s===0&&t===0?.045:.035;
      assert.ok(Math.abs(y-surface(x,z)-lift)<1e-8);
    }
  }
  assert.equal(rock(81,.24).shade.length,0);
});
