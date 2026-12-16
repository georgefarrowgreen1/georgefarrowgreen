import test from "node:test";
import assert from "node:assert/strict";
import {bikeGeometry} from "../../../fitness/alpine-scene.js";

for(const low of [false,true]){
  test("Astra "+(low?"pack":"close")+" bike clears the tyres on every frame profile",()=>{
    const {data,index}=bikeGeometry(low);
    assert(data.every(Number.isFinite),"non-finite position or normal on the swept mesh");
    assert(data.length/12<65536&&index.every(i=>i>=0&&i<data.length/12),"16-bit mesh indices");
    let frame=0,fork=0;
    for(let i=0;i<data.length;i+=12){
      const [x,y,z,nx,ny,nz,,,,u,v,id]=data.slice(i,i+12);
      if(id!==53&&id!==60)continue;
      assert(Math.abs(Math.hypot(nx,ny,nz)-1)<.001);
      if(Math.abs(x)>.015)continue;
      if(id===60)fork++;
      else frame++;
      // Only the frame morphs. Fork vertices are in bike space already.
      for(const scale of id===60?[1]:[.72,1,1.12,1.35,1.51]){
        const h=id===60?y:u+scale*(y-u),l=id===60?z:v+scale*(z-v);
        for(const axle of [-.428,.582])assert(Math.hypot(h-.342,l-axle)>.346,"blade clips the tyre");
      }
    }
    assert(frame>20&&fork>0,"missing frame or fork near the tyre centreline");
  });
}

test("The down tube, seat tube and top tube share a closed skin without open edges",()=>{
  const {data,index}=bikeGeometry();
  const neighbours=new Map(),edges=new Map();
  let seed;
  for(let i=0;i<index.length;i+=3){
    const face=index.slice(i,i+3);
    if(data[12*face[0]+11]!==53)continue;
    for(let j=0;j<3;j++){
      const a=face[j],b=face[(j+1)%3],k=a*12;
      if(data[k+1]>.79)seed=a;
      if(!neighbours.has(a))neighbours.set(a,[]);
      neighbours.get(a).push(b);
      const edge=Math.min(a,b)*65536+Math.max(a,b);
      edges.set(edge,(edges.get(edge)||0)+1);
    }
  }
  assert(seed!=null);
  const shell=new Set([seed]);
  for(const a of shell)for(const b of neighbours.get(a)){
    shell.add(b);
    assert.equal(edges.get(Math.min(a,b)*65536+Math.max(a,b)),2);
  }
  for(const [y,z] of [[.277,0],[.768,-.154],[.785,.412]]){
    assert([...shell].some(i=>Math.hypot(data[i*12+1]-y,data[i*12+2]-z)<.05),"missing junction");
  }
});

test("Hoods, hooks and brake levers form mirrored, continuous curves",()=>{
  const {data}=bikeGeometry();
  for(const d of [-1,1]){
    const vertices=[];
    let elbowPad=false;
    for(let i=0;i<data.length;i+=12){
      const x=data[i]*d,y=data[i+1],z=data[i+2],part=data[i+11];
      if([51,56,57].includes(part)&&x>.165)vertices.push(data.slice(i,i+3));
      // A time-trial pad accidentally left in the fixed group floats
      // alongside the stem on every road bike.
      if(x>.045&&x<.13&&y>.855&&z>.43&&z<.48){
        assert.equal(part,52);
        elbowPad=true;
      }
    }
    assert(elbowPad);
    function check(x,y,z,r){
      assert(vertices.some(p=>Math.hypot(p[0]-x*d,p[1]-y,p[2]-z)<r),"cockpit gap at "+[x,y,z]);
    }
    for(let i=0;i<=32;i++){
      const a=i*Math.PI/32;
      check(.206,.81+.057*Math.cos(a),.579+.056*Math.sin(a),.022);
    }
    for(const [h,l] of [[.898,.639],[.875,.652],[.85,.664],[.81,.672],[.77,.678]])check(.204,h,l,.017);
    check(.212,.746,.492,.018);
  }
});
