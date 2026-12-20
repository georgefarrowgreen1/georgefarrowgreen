// Renders Astra's real scene at a fixed moment, for like-for-like comparisons.
// ?light=day|gold|dusk|dawn|night  &at=<metres along the course>  &view=chase|side  &frames=N
// &course=<circuit>  &wet=0..1  &mist=0..1
import {spawn,travel,at,riderPose,circuits} from "../../../fitness/alpine-course.js";
import {createScene} from "../../../fitness/alpine-scene.js";

const q=new URLSearchParams(location.search);
// Render on the main thread so the page can be inspected and screenshotted directly.
HTMLCanvasElement.prototype.transferControlToOffscreen=undefined;
const canvas=document.getElementById("c");
const course=q.get("course")||"free",metres=+(q.get("at")||900),light=q.get("light")||"day";
const kits=[0,3,1,5,2,4,6,7];
function rider(offset,lane,kit,speed=9.2){
  const r={...spawn(course,1),lane,speed,outfit:[kit,kit%4,kit,kit%5,kit,0,kit%3,0],kit,id:"r"+kit+offset,style:{}};
  travel(r,metres+offset);
  r.pose=riderPose({rpm:86,angle:kit*1.3,spin:kit,stand:0,tuck:0},0,r,false,86,true,220);
  for(let i=0;i<20;i++)riderPose(r.pose,.05,r,false,86,true,220);
  return r;
}
const me=rider(0,1.41,0);
if(q.get("camera"))me.camera=q.get("camera");
me.seconds=metres/9;me.metres=metres;me.quality=q.get("quality")||"ultra";
me.conditions={wet:+(q.get("wet")||0),mist:+(q.get("mist")||0),temp:16};
const others=[[3.2,.55,3],[6.5,1.9,1],[9.8,.9,5],[-2.6,.5,2],[14,1.5,4],[20,.7,6],[28,1.6,7]].map(([o,l,k])=>{
  const r=rider(o,l,k,9+k*.05);r.conditions=me.conditions;r.label=null;return r;
});
const scene=createScene(canvas,null);
const frames=+(q.get("frames")||6);let n=0;const t0=performance.now();
function frame(now){
  const t=12000+n*33;
  for(const r of [me,...others])riderPose(r.pose,.033,r,false,86,true,220);
  scene.render(me,others,light,t,"hoods",33,false);
  if(++n<frames){requestAnimationFrame(frame);return;}
  window.__stats={ms:performance.now()-t0,frames:n,w:canvas.width,h:canvas.height};
  document.title="done";
}
requestAnimationFrame(frame);
