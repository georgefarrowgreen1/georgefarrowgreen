import test from "node:test";
import assert from "node:assert/strict";
import {at,spawn} from "../../../fitness/alpine-course.js";
import {conditions,roadClimate} from "../../../fitness/alpine.js";
import {cameraPose} from "../../../fitness/alpine-scene.js";
import {rideMix} from "../../../fitness/alpine-desktop.js";

const rider={...spawn("free"),s:125,speed:12,lane:1.4,pose:{angle:0,rpm:92,stand:0}};
const p=at(rider),rig=(change,pack=0,reduced=false)=>cameraPose({...rider,...change},p,null,0,false,reduced,pack).rig;

test("The chase rig widens for traffic and accelerations while Comfort locks the horizon and lens",()=>{
  const steady=rig({}),pack=rig({},10),sprint=rig({pose:{rpm:110,stand:1}});
  assert(steady.rear<pack.rear && steady.rear<sprint.rear);
  assert(pack.high>steady.high && pack.fy<steady.fy);
  const chase={height:.62,distance:1.6,comfort:true};
  const view=rig({chase},13);
  assert(view.high>steady.high && view.rear>steady.rear && view.bank===0);
  assert.deepEqual(view,rig({chase,speed:2},0));
  assert.deepEqual(view,rig({chase:{...chase,comfort:false}},13,true));
  for(const portrait of [true,false]){
    for(const distance of [-.4,0,1.6])for(const height of [-.2,0,.62]){
      const {eye,forward,up,fy}=cameraPose({...rider,chase:{distance,height}},p,null,0,portrait,false);
      for(const [along,y] of [[-.8,.05],[.29,1.92]]){
        const offset=[p.x-rider.lane*p.fz+p.fx*along-eye[0],p.y+y+along*p.grade-eye[1],p.z+rider.lane*p.fx+p.fz*along-eye[2]];
        const dot=v=>offset.reduce((sum,n,i)=>sum+n*v[i],0);
        assert(dot(forward)>2.5 && Math.abs(fy*dot(up)/dot(forward))<.98,"Both wheels and helmet stay framed");
      }
    }
  }
});

test("Surface water accumulates, freezes and evaporates independently of falling rain",()=>{
  const clear=conditions("clear",null,12),storm=conditions("rain",null,42);
  const damp=roadClimate(storm,0,7);
  assert(damp.damp>0&&damp.damp<storm.wet&&damp.ice===0);
  const wet=roadClimate(clear,damp.damp,5);
  assert(wet.damp>0 && wet.damp<damp.damp && wet.wet===0);
  assert(roadClimate({...clear,temp:-5},wet.damp,12).ice>0);
  assert(roadClimate(clear,wet.damp,1800).damp<.001);
  const winter={...rider,season:"winter"};
  assert(conditions("live",null,2000,4200,winter).temp<conditions("live",null,20,4200,winter).temp);
  assert(Math.abs(roadClimate(clear,roadClimate(clear,.8,3).damp,3).damp-roadClimate(clear,.8,6).damp)<1e-10);
});

test("Rain hits the helmet only under open sky. Wheel spray persists and breath responds to exertion",()=>{
  const mix=(change,input={})=>rideMix({...rider,...change},input,[],2);
  const rain=mix({conditions:{wet:.9}}),drying=mix({conditions:{wet:0,damp:.6}});
  assert(rain.rain[0]>0 && drying.rain[0]===0 && drying.spray[0]>0);
  assert(mix({outfit:[0,0,0,0,0,2]}).hub[1]>mix({}).hub[1]);
  assert(mix({breath:.9}).breath[0]>mix({breath:.25}).breath[0]);
  const pass=(s,ghost=false)=>rideMix(rider,{},[{...rider,lane:2,s,speed:18,ghost}],2);
  assert(pass(123).bunch[1]>pass(127).bunch[1]);
  assert(pass(123).pass[0]>0 && pass(123).pass[2]>0);
  assert.equal(pass(123,true).pass[0],0);
});
