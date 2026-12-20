import test from "node:test";
import assert from "node:assert/strict";
import {breathing,rideStep,simulate,snapshot,trainerFeel} from "../../../fitness/astra-ride-core.js";
import {advance,riderPhysics,spawn} from "../../../fitness/alpine-course.js";

const rider={...riderPhysics(72,175),cp:250};
const steady=(w,s)=>[[0,w],[s,w]];

test("The core rides a power trace headless, and the same input gives the same ride",()=>{
  const a=simulate(spawn("free"),rider,steady(220,300));
  const b=simulate(spawn("free"),rider,steady(220,300));
  assert.equal(a.seconds.toFixed(6),"300.000000");
  assert.equal(a.metres,b.metres);
  assert.deepEqual(a.trace,b.trace);
  assert.equal(a.trace.length,300);
  assert(a.metres>1500&&a.metres<4000,String(a.metres));
});

test("More power covers more road, and a stop in power slows the bike",()=>{
  const easy=simulate(spawn("free"),rider,steady(150,240)).metres;
  const hard=simulate(spawn("free"),rider,steady(300,240)).metres;
  assert(hard>easy*1.15);
  const coast=simulate(spawn("free"),rider,[[0,250],[120,0],[180,0]]);
  const at=t=>coast.trace.find(r=>Math.abs(r[0]-t)<1e-6)[2];
  assert(at(180)<at(120));
});

test("A live step is the course's own equation of motion plus breathing",()=>{
  const a={...spawn("free"),speed:8,breath:0},b={...spawn("free"),speed:8};
  const input={pwr:260,cad:90};
  const metres=rideStep(a,.1,{input,rider,effort:260});
  assert.equal(metres,advance(b,.1,input,rider,0,{},[]));
  assert.equal(a.speed,b.speed);
  assert(a.breath>0);
  assert.equal(breathing(0,0,rider.cp,1),0);
  assert(breathing(0,350,250,30)>.9);
});

test("Snapshots are plain numbers and trainer feel reads the core state",()=>{
  const st={...spawn("free"),speed:9,accel:.2,draft:.3,headwind:2,air:1.15,seconds:5,metres:40,hook:()=>1};
  const shot=snapshot(st);
  assert.deepEqual(JSON.parse(JSON.stringify(shot)),shot);
  assert(!("hook" in shot));
  assert.deepEqual(trainerFeel(st,rider),{speed:9,accel:.2,draft:.3,head:2,air:1.15,cda:rider.cda,mass:rider.mass+(rider.inertiaMass||0)});
  assert.equal(trainerFeel(null,rider),null);
});
