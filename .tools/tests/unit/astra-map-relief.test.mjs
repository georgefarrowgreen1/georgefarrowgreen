import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {installCourse,spawn,travel} from "../../../fitness/alpine-course.js";
import {drawMap} from "../../../fitness/alpine-land.js";
import {summitCourse} from "../../../fitness/astra-expeditions.js";

// A canvas that remembers the pixels put into it, and a context that records
// which tile was drawn where. Nothing here needs a browser.
function studio(){
  const made=[];
  const context=owner=>new Proxy({},{get:(t,k)=>
    k==="createImageData"?(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}):
    k==="putImageData"?image=>{owner.pixels=createHash("sha1").update(image.data).digest("hex");}:
    k==="drawImage"?(tile,...at)=>{owner.drawn.push({tile,at:at.map(v=>Math.round(v*1000)/1000)});}:
    k==="measureText"?()=>({width:40}):k==="createRadialGradient"?()=>({addColorStop(){}}):
    typeof k==="string"?()=>{}:undefined,set:()=>true});
  const canvas=(width=0,height=0)=>{
    const c={width,height,drawn:[]};
    c.getContext=()=>context(c);
    return c;
  };
  return {made,canvas,createElement:()=>{const c=canvas();made.push(c);return c;}};
}
function browser(t){
  const room=studio(),idle=[];
  const before={document:globalThis.document,Path2D:globalThis.Path2D,requestIdleCallback:globalThis.requestIdleCallback};
  globalThis.document={createElement:room.createElement};
  globalThis.Path2D=class{moveTo(){}lineTo(){}addPath(){}closePath(){}};
  globalThis.requestIdleCallback=fn=>idle.push(fn);
  // A clock that moves a tenth of a millisecond each time it is read, so
  // that a slice is the same number of rows on any machine.
  const clock={now:1000};
  t.mock.method(performance,"now",()=>clock.now+=.1);
  t.after(()=>{Object.assign(globalThis,before);installCourse(null);});
  // Run the idle periods the page would offer until the builder asks for no more.
  const settle=(limit=Infinity)=>{
    let slices=0;
    while(idle.length&&slices<limit){slices++;idle.shift()({timeRemaining:()=>0});}
    return slices;
  };
  return {...room,idle,settle,clock};
}
const picture=canvas=>canvas.drawn.map(d=>d.tile.pixels+"@"+d.at.join(","));

test("The ride's mini map draws stand-ins at once and shades the full relief in idle slices",t=>{
  const page=browser(t);
  installCourse(summitCourse(3));
  const st={...spawn("imported"),speed:10};
  let told=0;
  const view={stream:()=>{told++;}};
  const first=page.canvas(382,254);
  drawMap(first,st,[],"mini",view);
  // Only quarter-detail tiles were shaded while drawing: 20 cells and a gutter, not 80.
  assert(first.drawn.length>=9);
  assert(first.drawn.every(d=>d.tile.width===22),"a full tile was shaded during the draw");
  assert(page.made.every(c=>c.width===22));
  assert.equal(page.idle.length,1);
  const slices=page.settle();
  // Each period shades a few rows of one tile (84 rows sampled, then 82 shaded): several periods a tile.
  const full=page.made.filter(c=>c.width===82);
  assert(full.length>first.drawn.length,"the margin around the view was not shaded ahead");
  assert(slices>=full.length*5&&slices<=full.length*12,`${slices} idle periods for ${full.length} tiles`);
  assert(told>=1,"the map was not asked to draw again");
  assert.equal(page.idle.length,0);
  const settled=page.canvas(382,254);
  drawMap(settled,st,[],"mini",view);
  assert.equal(settled.drawn.length,first.drawn.length);
  assert(settled.drawn.every(d=>d.tile.width===82));
  // Riding into the shaded margin needs no stand-in and no new work while drawing.
  const made=page.made.length,next={...st};
  travel(next,150);
  const moved=page.canvas(382,254);
  drawMap(moved,next,[],"mini",view);
  assert(moved.drawn.every(d=>d.tile.width===82));
  assert.equal(page.made.length,made);
  page.settle();
  // The same course drawn in one go (a setup map, or a caller that does not stream) is pixel for pixel the same.
  installCourse(summitCourse(3));
  const whole=page.canvas(382,254);
  drawMap(whole,st,[],"mini");
  assert.deepEqual(picture(whole),picture(settled));
  assert.equal(page.idle.length,0);
});

test("Relief queued for one course is dropped when another is installed, and a tile begun is finished by a map that needs it now",t=>{
  const page=browser(t);
  installCourse(summitCourse(3));
  const st={...spawn("imported"),speed:10};
  drawMap(page.canvas(382,254),st,[],"mini",{stream(){}});
  page.settle(3);
  const begun=page.made.filter(c=>c.width===82).length;
  // A map that does not stream takes over the tile in progress and shades the rest itself.
  const whole=page.canvas(382,254);
  drawMap(whole,st,[],"mini");
  assert(whole.drawn.every(d=>d.tile.width===82));
  assert.equal(new Set(whole.drawn.map(d=>d.tile)).size,whole.drawn.length);
  const made=page.made.length;
  assert(made>begun);
  installCourse(summitCourse(5));
  page.settle();
  assert.equal(page.made.length,made,"a tile was shaded for a course that is no longer installed");
  assert.equal(page.idle.length,0);
});

test("A mini map that is no longer drawn stops shading relief",t=>{
  const page=browser(t);
  installCourse(summitCourse(6));
  drawMap(page.canvas(382,254),{...spawn("imported"),speed:10},[],"mini",{stream(){}});
  page.settle(2);
  assert.equal(page.idle.length,1);
  const made=page.made.length;
  page.clock.now+=6000;
  page.settle();
  assert.equal(page.made.length,made);
  assert.equal(page.idle.length,0);
});
