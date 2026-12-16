import test from "node:test";
import assert from "node:assert/strict";
import {rideAudio,rideMix,roadAcoustics} from "../../../fitness/alpine-desktop.js";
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

test("Cuttings and tree cover soften wind noise without changing the pitch or wheel speed",()=>{
  const speed=19,crosswind=6;
  const exposed=listen({speed,crosswind},coast);
  const ridge=listen({speed,crosswind,conditions:{shelter:.58}},coast);
  const pines=listen({speed,crosswind,edge:27,s:415},coast);
  const covered=listen({speed,crosswind,edge:30,s:14800},coast);
  for(const mix of [ridge,pines,covered]){
    assert(mix.wind[0]>0&&mix.wind[0]<exposed.wind[0]);
    assert.equal(mix.wind[1],exposed.wind[1]);
    assert.deepEqual(mix.hub,exposed.hub);
    assert.equal(mix.tyre[1],exposed.tyre[1]);
  }
  assert(covered.wind[0]<ridge.wind[0]&&covered.wind[2]<ridge.wind[2]);
});

test("Bridge reflections are brief, galleries open-sided and tunnel returns favour the closer wall",()=>{
  const hear=(edge,s,lane=0)=>roadAcoustics({...bike,edge,s,lane});
  const open=hear(0,310),gallery=hear(11,700),vault=hear(30,14800);
  for(const edge of [1,7,21]){
    const deck=hear(edge,310),approach=hear(edge,302);
    assert(open.early<approach.early&&approach.early<deck.early);
    assert(deck.early<gallery.early&&deck.late<gallery.late);
    assert(hear(edge,336).early<approach.early);
  }
  assert(gallery.early<vault.early&&gallery.late<vault.late);
  assert(hear(30,14605).late<vault.late);
  assert.equal(hear(30,15110).late,0);
  assert.equal(hear(30,14800,3).bias,-hear(30,14800,-3).bias);
  assert.equal(hear(7,310,3).bias,0);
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
