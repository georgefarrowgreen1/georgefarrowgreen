import test from "node:test";
import assert from "node:assert/strict";
import {at} from "../../../fitness/alpine-course.js";
import {roadArrows} from "../../../fitness/alpine-land.js";

const rider={ambient:true,edge:14,s:330,dir:1};
const centre=[180,125];

test("Passing cyclists stay on opposite sides of the player, even after a U-turn",()=>{
  for(const dir of [1,-1]){
    const local={...rider,dir},p=at(local);
    const rotation=-Math.atan2(p.fx,-p.fz);
    const [ahead,incoming]=roadArrows([local,{...rider,dir:-dir}],dir,()=>centre,rotation,centre,360,250);
    assert.ok(!ahead.oncoming&&incoming.oncoming);
    assert.ok(Math.cos(ahead.angle)>.999&&Math.cos(incoming.angle)<-.999);
    assert.ok(ahead.x>centre[0]+24&&incoming.x<centre[0]-24);
  }
});

test("North-up road arrows follow the local tangent and keep the chosen rider at world scale",()=>{
  const others=[rider,{...rider,joined:true,s:337},{...rider,dir:-1}];
  const arrows=roadArrows(others,1,()=>centre,0,centre,360,250);
  assert.equal(arrows.length,2);
  assert.ok(arrows[0].joined&&arrows[1].oncoming);
  const p=at(others[1]);
  assert.equal(arrows[0].angle,Math.atan2(p.fx,-p.fz));
});

test("Panning away hides road arrows and live friends keep their own marker",()=>{
  assert.deepEqual(roadArrows([rider],1,()=>[430,12],0,centre,360,250),[]);
  assert.deepEqual(roadArrows([{...rider,ambient:false}],1,()=>centre,0,centre,360,250),[]);
});
