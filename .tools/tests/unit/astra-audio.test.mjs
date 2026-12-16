import test from "node:test";
import assert from "node:assert/strict";
import {rideAudio,rideMix} from "../../../fitness/alpine-desktop.js";
import {spawn,crankRPM} from "../../../fitness/alpine-course.js";

const bike={...spawn("lake"),edge:0,s:100,speed:10,lane:1.4};
const pedal={cad:85,pwr:240},coast={cad:0,pwr:0};
const listen=(state={},input=pedal,peers=[])=>rideMix({...bike,...state},input,peers);

test("Astra drivetrain follows the cranks under load and the rear wheel on the freewheel",()=>{
  const steady=listen(),sprint=listen({stand:1},{pwr:2000,cad:115});
  assert(steady.chain[0]>0&&steady.hub[0]===0);
  assert(sprint.chain[0]>steady.chain[0]&&sprint.chain[1]>steady.chain[1]);
  assert.equal(listen({},{pwr:250}).chain[1],crankRPM(bike.speed,null,true)/90);
  assert.equal(listen({},{cad:54}).chain[1],54/90);
  for(const stopped of [coast,{cad:0,pwr:300},{pwr:0,spd:12},{}]){
    const rolling=listen({},stopped);
    assert.equal(rolling.chain[0],0);
    assert(rolling.tyre[0]>0&&rolling.hub[0]>0);
    assert.equal(listen({speed:20},stopped).hub[1],2*rolling.hub[1]);
  }
});

test("Apparent wind, shelter, spray, timber joints, loose stones and brakes change the ride mix",()=>{
  const steady=listen();
  assert(listen({headwind:5}).wind[0]>steady.wind[0]);
  assert(listen({headwind:-5}).wind[0]<steady.wind[0]);
  assert(listen({draft:.4}).wind[0]<steady.wind[0]);
  assert.equal(listen({draft:.4}).tyre[0],steady.tyre[0]);
  assert(listen({crosswind:3}).wind[2]>0&&listen({crosswind:-3}).wind[2]<0);
  assert(listen({conditions:{wet:.7}}).spray[0]>0);
  assert.equal(listen({conditions:{wet:.7,snow:true}}).spray[0],0);
  assert.equal(steady.gravel[0]+steady.timber[0]+steady.brake[0],0);
  assert(listen({edge:4,s:990}).gravel[0]>0);
  assert(listen({s:420}).timber[0]>0);
  assert.equal(listen({s:420,speed:5}).timber[1]*2,listen({s:420}).timber[1]);
  assert(listen({brake:true}).brake[0]>0);
});

test("Nearby wheels pan across the lane, excluding ghosts and riders off this road",()=>{
  const pack=(...others)=>listen({},pedal,others.map(r=>({...bike,...r}))).bunch;
  assert.equal(pack({edge:4},{dir:-1},{ghost:true},{speed:0},{s:130})[0],0);
  assert(pack({s:102})[0]>pack({s:108})[0]);
  assert(pack({lane:2.4})[2]>0&&pack({lane:.4})[2]<0);
  assert(pack(...Array(40).fill({}))[0]<.4);
});

test("Stopping silences every layer, even on a wet, windy road with nearby riders",()=>{
  for(const input of [pedal,coast]){
    const mix=listen({speed:0,brake:true,headwind:12,crosswind:6,conditions:{wet:1}},input,[bike]);
    for(const [gain,rate] of Object.values(mix)){
      assert.equal(gain,0);
      assert(rate>0&&Number.isFinite(rate));
    }
  }
});

test("Muted starts need no playback device and a missing audio API cannot block a ride",()=>{
  let notices=0;
  const sound=rideAudio(()=>notices++);
  sound.volume(0);
  sound.update(bike,pedal,[]);
  assert.equal(notices,0);
  sound.volume(60);
  assert.equal(notices,1);
  sound.update(bike,coast,[]);
  sound.close();sound.close();
  assert.equal(notices,1);
});
