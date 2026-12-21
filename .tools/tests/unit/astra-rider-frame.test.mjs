// The per-frame rider path (fitness/alpine-rider.js): the rig is solved in shared scratch storage and the actor
// record is rewritten in place, so neither may carry anything over from one rider, or one frame, to the next.
import test from "node:test";
import assert from "node:assert/strict";
import {cyclingRig,chainPath,actorValues,packActor,unpackActor,ACTOR_STRIDE,kits} from "../../../fitness/alpine-rider.js";

// Each row: name, pose, style, frame, options, then for the fifteen bones the origin and the long axis,
// in hundredths of a millimetre, as solved before the rig stopped allocating.
const riders=[
  ["seated on the hoods",{"angle":1.1,"stand":0,"rpm":88,"load":0.4,"breath":2},{},0,{"time":12.5,"kit":3,"steer":0.05,"speed":9},
    [89,101423,-16400,383,87212,48928,393,152501,32357,0,99639,8490,-15498,134666,19391,7875,84278,-56217,-17939,108540,36818,4263,67378,-83323,-19175,89000,60982,0,100000,0,-8211,101423,-16400,10546,69501,-124047,-11480,79878,22055,-4069,88319,124150,-10300,43029,-7802,0,94814,31787,16102,134597,19267,-10964,90121,-45642,19501,106660,33416,-5081,60895,-88129,20975,89000,58973,0,100000,0,8389,101423,-16400,-6587,112712,-87074,10431,66483,10593,452,148882,32617,10300,12371,7802,0,96201,27301,0,55200,12000,0,75836,65183]],
  ["standing sprint",{"angle":2.6,"stand":1,"rpm":110,"load":1,"fatigue":0.6,"lean":-0.4},{"stature":2,"build":2,"bars":2},4,{"time":40,"kit":1,"steer":-0.1,"speed":14},
    [-1189,115169,-1900,-343,81896,64231,-1607,159927,56391,14944,97422,16899,-19121,143690,39966,25777,100335,21293,-27111,112586,33366,-10869,65774,-89521,-23959,93512,59327,0,100000,0,-10443,115169,-1900,6164,95206,-116167,-12354,85655,34112,-7082,132286,90948,-10300,36567,14738,0,96997,24323,16111,143562,40318,-23483,102629,10034,23391,111746,37208,11556,62877,-91494,20040,93512,63741,0,100000,0,8066,115169,-1900,-7652,146649,-32130,10438,69707,8060,476,132858,90386,10300,18833,-14738,0,85026,52636,0,55200,12000,0,75836,65183]],
  ["drinking, looking back",{"angle":4,"stand":0,"rpm":70,"bottle":0.8,"checkShoulder":-0.7,"lean":0.3},{"stature":1,"build":1,"saddle":1,"geometry":1},6,{"time":5,"kit":7,"speed":8},
    [-76,95256,-16400,-353,80648,52708,-5996,141278,31737,3852,98640,-15977,-16606,126069,18135,12356,93360,-26749,-20436,97127,26428,-1160,19721,-101415,-20100,91408,55838,0,100000,0,-7629,95256,-16400,7939,93526,-97925,-10090,66263,13957,725,141023,33721,-10300,14683,11243,0,97139,23750,11825,122976,21796,-38579,89577,-8475,23785,95207,24423,62755,-65670,-49241,5586,114252,38703,0,99071,-13602,7477,95256,-16400,-11826,70559,-115244,11143,73383,19326,2908,73142,125167,10300,40717,-11243,0,93582,35247,6389,112518,44496,-13170,28424,-94966]],
  ["signalling from the drops",{"angle":5.5,"stand":0,"rpm":95,"signal":1,"hazard":0.5,"greeting":-1,"salute":0.4,"brace":0.5},{"parts":{"crank":175,"size":58,"stem":120}},0,{"time":99,"kit":9,"tuck":-0.1,"speed":12},
    [-71,101601,-17000,101,82166,56998,60,147812,36392,-4070,99639,7450,-15771,131244,21779,84399,42156,-37747,-41935,118176,33480,3228,-89063,-59650,-42871,144004,50779,60112,5178,-79748,-8371,101601,-17000,7880,120009,-76583,-10813,64399,6741,-1770,128148,82493,-10300,15353,-12402,0,90408,42737,15828,131281,21670,-65499,69643,34424,36133,109692,10998,-85157,43141,-48867,60828,97181,25170,0,100000,0,8229,101601,-17000,-9039,40303,-136467,11031,89107,25305,2522,134436,71768,10300,40047,12402,0,98748,15776,0,55200,12000,0,75836,65183]],
  ["time trial",{"angle":0.3,"stand":0,"rpm":100,"regrip":0.6},{"saddle":2,"geometry":2,"bars":1},3,{"time":7,"kit":0,"tuck":0.05,"speed":13},
    [30,103848,-16400,377,83239,55418,371,151070,36099,0,99639,8490,-15524,134251,21846,-15770,70627,-82471,-10635,112356,47412,-16674,74676,-87200,-5800,90700,72700,0,100000,0,-8270,103848,-16400,10115,104116,-96885,-11406,71572,13634,-3814,92997,120693,-10300,32783,-16432,0,90958,41553,16075,134186,21655,16664,70082,-82782,10910,112461,47317,17619,74100,-87528,5800,90972,72700,0,100000,0,8330,103848,-16400,-7380,89761,-110534,10617,76022,17866,1094,149063,31763,10300,22617,16432,0,98533,17064,0,55200,12000,0,75836,65183]],
];
const joints=out=>{
  const v=[];
  for(let b=0;b<15;b++)for(const k of [12,13,14,4,5,6])v.push(out[b*16+k]*1e5);
  return v;
};
const bits=a=>Array.from(new Uint32Array(a.buffer,a.byteOffset,a.length));

test("The solved rig is where it was: every joint of five riders, to a hundredth of a millimetre",()=>{
  for(const [name,pose,style,frame,options,want] of riders){
    const got=joints(cyclingRig(pose,style,frame,options));
    assert.equal(got.length,want.length);
    for(let i=0;i<want.length;i++)assert(Math.abs(got[i]-want[i])<=.51,`${name}: bone ${Math.floor(i/6)} value ${i%6} is ${got[i]}, not ${want[i]}`);
  }
});

test("Riders solved one after another leave nothing of themselves in the next",()=>{
  const alone=riders.map(([,pose,style,frame,options])=>bits(cyclingRig(pose,style,frame,options)));
  const cockpits=riders.map(([,pose,style,frame,options])=>{
    const cockpit=new Float32Array(4);
    cyclingRig(pose,style,frame,options,new Float32Array(240),cockpit);
    return bits(cockpit);
  });
  // Every ordered pair, sharing one output: the second rider must not depend on the first.
  const out=new Float32Array(240),cockpit=new Float32Array(4);
  for(let a=0;a<riders.length;a++)for(let b=0;b<riders.length;b++){
    const [,poseA,styleA,frameA,optionsA]=riders[a],[name,pose,style,frame,options]=riders[b];
    cyclingRig(poseA,styleA,frameA,optionsA,out,cockpit);
    cyclingRig(pose,style,frame,options,out,cockpit);
    assert.deepEqual(bits(out),alone[b],`${name} after ${riders[a][0]}`);
    assert.deepEqual(bits(cockpit),cockpits[b],`${name} after ${riders[a][0]}`);
  }
  // The inputs are read, never written.
  const pose=Object.freeze({angle:1,stand:0,rpm:90}),style=Object.freeze({}),options=Object.freeze({time:3,kit:2});
  cyclingRig(pose,style,0,options);
});

const person=(i,more={})=>({
  r:{speed:8+i,kit:i,outfit:i?[i,2,4,i%7,5,1,2,1]:undefined,parts:more.parts,
    style:{primary:i===1?"#3366cc":undefined,secondary:i===2?"#FFaa00":undefined,helmetPaint:i===2?"not a colour":undefined,number:10+i,...more.style},
    pose:{angle:.7*i,stand:0,rpm:90,spin:i,gear:3+i,load:.5,breath:i,...more.pose}},
  kit:i,tuck:0,depth:4*i,opacity:i===3?.5:undefined,
  frame:{basis:[1,0,0,0,.99,.1,0,-.1,.99],normal:[0,.99,.1],steer:.02*i},foot:[i,1,-i]});
const storage=()=>({bones:new Float32Array(240),cockpit:new Float32Array(4)});
const record=values=>bits(packActor(new Float32Array(ACTOR_STRIDE),0,values));

test("A record written into the renderer's storage packs exactly as one built from nothing",()=>{
  const slot=storage(),options={time:12.5,shadeRange:60};
  for(let pass=0;pass<2;pass++)for(let i=0;i<5;i++){
    const fresh=record(actorValues(person(i),options));
    assert.deepEqual(record(actorValues(person(i),{...options,palette:slot})),fresh,`rider ${i}, pass ${pass}`);
  }
  // The values of one record are the same object each time, rewritten: nothing is allocated for a frame.
  const first=actorValues(person(1),{...options,palette:slot}),jersey=Array.from(first.jersey),drive=first.drive;
  const second=actorValues(person(4),{...options,palette:slot});
  assert.equal(second,first);
  assert.equal(second.drive,drive);
  assert.deepEqual(jersey,[0x33/255,0x66/255,0xcc/255]);
  assert.deepEqual(Array.from(second.jersey),kits[4]);
  // Without storage every call stands alone.
  const a=actorValues(person(1),options),b=actorValues(person(4),options);
  assert.notEqual(a,b);
  assert.notEqual(a.drive,b.drive);
  assert.notEqual(a.chain,b.chain);
  assert.deepEqual(Array.from(a.jersey),jersey);
  // An unreadable colour falls back every time it is asked for, and a readable one is never confused with it.
  for(let k=0;k<3;k++){
    assert.deepEqual(Array.from(actorValues(person(2),options).helmet),Array.from(actorValues(person(2,{style:{helmetPaint:undefined}}),options).helmet));
    assert.deepEqual(Array.from(actorValues(person(2,{style:{helmetPaint:"#102030"}}),options).helmet),[0x10/255,0x20/255,0x30/255]);
    assert.deepEqual(actorValues(person(2),options).trim,[1,0xaa/255,0,1]);
  }
});

test("The chain in a record follows the gear, the chainring and the cassette",()=>{
  const slot=storage(),chain=(more)=>Array.from(actorValues(person(1,more),{palette:slot}).chain);
  const traced=(gear,parts)=>Array.from(chainPath(gear,parts));
  const compact={ring:34,large:34,small:11},race={ring:52,large:28,small:11},wide={ring:52,large:34,small:11};
  // The same gear twice, then each thing the chain wraps changed alone, a fractional shift, and back again.
  for(const [gear,parts] of [[4,undefined],[4,undefined],[9,undefined],[9,compact],[9,race],[9,wide],[9.5,wide],[1,wide],[4,undefined]]){
    assert.deepEqual(chain({parts,pose:{gear}}),traced(gear,parts),`gear ${gear}, ring ${parts?.ring}, ${parts?.large}`);
    assert.deepEqual(chain({parts,pose:{gear:undefined,sprocket:gear-1}}),traced(gear,parts));
  }
});

test("Packing copies typed and plain arrays alike, and never past a field",()=>{
  const values=actorValues(person(2),{time:1});
  const typed=record(values);
  const plain=record({...values,bones:Array.from(values.bones),chain:Array.from(values.chain),cockpit:Array.from(values.cockpit),cogs:Array.from(values.cogs)});
  assert.deepEqual(plain,typed);
  const out=new Float32Array(ACTOR_STRIDE*2).fill(7);
  packActor(out,0,{chain:new Float32Array(40).fill(3),cockpit:new Float32Array(2).fill(5)});
  const got=unpackActor(out,0);
  assert.deepEqual(Array.from(got.chain),Array(32).fill(3));
  assert.deepEqual(Array.from(got.cogs),Array(12).fill(0));
  assert.deepEqual(Array.from(got.cockpit),[5,5,0,0]);
  assert(out.subarray(ACTOR_STRIDE).every(v=>v===7));
});
