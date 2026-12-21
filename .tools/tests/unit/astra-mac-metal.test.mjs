import test from "node:test";
import assert from "node:assert/strict";
import {validChase} from "../../../fitness/astra-contract.js";
import {metalPacket} from "../../astra-mac/Web/metal.js";
import {spawn,travel} from "../../../fitness/alpine-course.js";

// The Mac host closes the Metal mirror for the rest of a ride on one packet
// outside its bounds. Local values the ride doesn't own must stay inside.
test("A saved camera, speed or distance outside the host's bounds never closes the Metal mirror",()=>{
  const base={...spawn("free"),metres:120,pose:{angle:1,spin:2,stand:0,tuck:0,line:1.41}};
  const riders=Array.from({length:4},(_,i)=>travel({...base},i*3+4));
  for(const chase of [{distance:5,height:-3},{distance:-9,height:9},{distance:NaN,height:Infinity},{distance:"far"}]){
    for(const speed of [-4,0,9,400,NaN]){
      for(const metres of [-5,0,4096,1e7,Infinity,NaN]){
        const st={...base,chase,speed,metres};
        const packet=JSON.parse(JSON.stringify(metalPacket(st,riders,"day",100,false)));
        assert(validChase(packet),JSON.stringify({chase,speed,metres}));
        assert(packet.metres>=0&&packet.metres<4096);
      }
    }
  }
  const near=metalPacket({...base,chase:{distance:-.4,height:-.2},speed:11},riders,"day",100,false);
  assert.deepEqual(near.view,[-.4,-.2,.5]);
});
