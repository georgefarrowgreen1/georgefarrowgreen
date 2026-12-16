import test from "node:test";
import assert from "node:assert/strict";
import {conditions,frontAt,roadClimate} from "../../../fitness/alpine.js";
import {at,roads} from "../../../fitness/alpine-course.js";

const point=(edge,s,season="summer")=>({edge,s,season,dir:1});
const weather=(pos,phase)=>{
  const p=at(pos),utc=1000*(phase-frontAt(p.x,p.z,0).t);
  return conditions("live",null,p.y,utc,pos);
};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" vs "+b);

test("a warped rain front travels 11 m/s to the ENE with an upwind curtain normal",()=>{
  for(const [x,z,t] of [[0,0,0],[-4200,2010,372],[6410,185,720]]){
    const a=frontAt(x,z,t),b=frontAt(x+8.8*90,z-6.6*90,t+90);
    near(a.t,b.t);near(a.west,b.west);near(a.south,b.south);
    near(Math.hypot(a.west,a.south),1);
    assert.ok(a.west*.8-a.south*.6<-.8);
  }
  const now=conditions("live",null,20,0),soon=conditions("live",null,20,100000);
  assert.equal(now.wet,0);
  assert.ok(now.incoming>.6&&soon.range<now.range);
  const behind=conditions("live",null,20,620000);
  assert.equal(behind.incoming,0);
  near(behind.range,2600);
});

test("clock and location determine precipitation, ice and wind independent of heading and previous rider",()=>{
  for(const pos of [point(5,480),point(13,1220),point(14,1500,"winter")]){
    for(const phase of [200,350,460,725]){
      const a=weather(pos,phase),b=weather({...pos,dir:-1},phase);
      assert.deepEqual(roadClimate(a,.95,.01),roadClimate(b,0,30));
      assert.ok(a.film>=0&&a.film<=1&&a.range>=180&&a.range<=2600);
      assert.ok(a.dir>=0&&a.dir<360);
    }
  }
});

test("galleries block spray and wind, and their entrances blend with the open road",()=>{
  const open=weather(point(10,2300),180);
  const edge=weather(point(10,2306.5),180);
  const inside=weather(point(10,2340),180);
  assert.ok(open.wet>edge.wet&&edge.wet>0);
  assert.ok(open.wind>edge.wind&&edge.wind>0);
  assert.equal(inside.wet,0);
  assert.equal(inside.wind,0);
  assert.equal(roadClimate(inside,1,1).damp,0);
  assert.equal(inside.snow,false);
});

test("after the same shower, exposed tarmac dries first and cold high passes hold ice",()=>{
  // Match the two sections by elapsed front time, independent of longitude.
  const sunny=point(6,1320),wooded=point(6,220);
  const a=weather(sunny,725),b=weather(wooded,725);
  assert.equal(a.wet,0);assert.equal(b.wet,0);
  assert.ok(b.shelter>a.shelter&&b.film>a.film&&a.film>0);
  assert.ok(weather(sunny,540).film>a.film);
  const summit=point(22,roads[22].climb,"winter");
  const cold=weather(summit,180),residue=weather(summit,350);
  assert.ok(cold.snow&&cold.temp<0&&cold.wet>0);
  assert.equal(residue.wet,0);
  assert.ok(roadClimate(residue,0,.5).ice>0);
  assert.equal(weather(sunny,180).snow,false);
});

test("presets and real forecast hours never inherit simulated precipitation history",()=>{
  const tunnel=point(10,2340);
  for(const sky of ["clear","rain","snow","thunder"]){
    const a=conditions(sky,null,500,0,tunnel);
    assert.deepEqual(a,conditions(sky,null,500,500000,point(10,1600)));
    assert.equal(a.film,undefined);
    assert.equal(a.wet,sky==="clear"?0:sky==="thunder"?1:.86);
  }
  const real=conditions("forecast",[{t:0,code:71,temp:-3,wind:25,dir:170,rain:1}],120,90,tunnel);
  assert.deepEqual(real,{wet:.88,snow:true,thunder:false,mist:.88*.62,wind:25,dir:170,temp:-3,label:"Snow"});
});

test("road profiles can be sampled repeatedly without scanning an entire route",t=>{
  const pos=point(6,1320),p=at(pos);
  const initial=conditions("live",null,p.y,0,pos);
  const start=performance.now();
  let film=0;
  for(let i=0;i<1000;i++)film+=conditions("live",null,p.y,500*i,pos).film;
  t.diagnostic("1,000 local weather samples in "+(performance.now()-start).toFixed(1)+" ms");
  assert.ok(film>0&&film<=1000);
  assert.deepEqual(initial,conditions("live",null,p.y,0,pos));
});
