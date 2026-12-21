// WebGPU against WebGL 2: the same deterministic ride frame (fixed clock, reduced motion, a pack of riders on
// terrain with shadows) drawn by each backend in headless Chromium, compared pixel by pixel; then the fallbacks:
// no WebGPU at all, and a WebGPU device lost mid-ride, must both keep a working WebGL canvas.
//   CHROMIUM=/opt/pw-browsers/chromium node .tools/tests/astra-webgpu.mjs [out-dir]
// Images (webgpu.png, webgl.png, diff.png per variant) are written to the out dir (default .state/out/astra-webgpu).
import {chromium} from "playwright";
import {existsSync,mkdirSync,writeFileSync,readFileSync} from "node:fs";
import assert from "node:assert/strict";

const ROOT=process.env.FITNESS_ROOT||new URL("../../fitness/",import.meta.url).pathname;
const OUT=process.argv[2]||new URL("./.state/out/astra-webgpu/",import.meta.url).pathname;
mkdirSync(OUT,{recursive:true});
const base="https://fitness.localhost";
// ANGLE on SwiftShader Vulkan: with ANGLE's own SwiftShader GL, WebGPU canvases cannot present (the device is lost).
const swiftshader=["--enable-unsafe-swiftshader","--use-angle=vulkan","--enable-features=Vulkan","--use-vulkan=swiftshader","--ignore-gpu-blocklist"];
const harness=`<!doctype html><meta charset=utf-8><body style="margin:0;background:#000">
<canvas class="al-road" width=640 height=360 style="width:640px;height:360px;display:block"></canvas>
<script type=module>
import {createScene,garageView} from "/alpine-scene.js";
import {spawn,travel,riderPose} from "/alpine-course.js";
const pose=(r,i)=>riderPose({angle:1.1+i*.7,rpm:0,spin:i,stand:0,tuck:0},.2,r,true,82,true,210);
function world(pack){
  const st={...spawn("free"),speed:9,kit:0,outfit:[0,1,3,0,3,0,1,0],conditions:{temp:18,wet:0,mist:0},quality:"high"};
  travel(st,40);st.pose=pose(st,0);
  const riders=[];
  for(let i=1;i<=pack;i++){
    // One rider fading in, so the blended (single) draws are compared too.
    const r={...st,id:"r"+i,kit:i%9,outfit:[i%9,i%6,i%9,i%5,(i*3)%9,i%4,i%3,i%2],lane:1.41+(i%3-1)*.55,speed:9,opacity:i===4?.55:1};
    travel(r,2.2*Math.ceil(i/3)+.4*(i%3));r.pose=pose(r,i);riders.push(r);
  }
  return {st,riders};
}
window.frame=async({renderer,economy,pack=7,lose=false,local=false,width=640,height=360,dpi=1})=>{
  let canvas=document.querySelector("canvas");
  {const fresh=canvas.cloneNode(false);fresh.style.cssText="width:"+width+"px;height:"+height+"px;display:block";canvas.replaceWith(fresh);canvas=fresh;}
  const first=canvas;
  if(local)canvas.transferControlToOffscreen=undefined;
  const forced={...(economy==null?{}:{economy}),...(lose&&{loseDevice:2})};
  const scene=createScene(canvas,null,fresh=>{canvas=fresh;},{renderer,forced});
  const {st,riders}=world(pack);
  st.capture=true;
  let photo=null,frames=0,backends=[];
  const until=performance.now()+(lose?90000:60000);
  while(performance.now()<until){
    try{scene.render(st,riders,"day",1000,"hoods",16,true,width,height,dpi);}catch(e){return {error:e.message+" "+e.stack};}
    await new Promise(r=>setTimeout(r,40));
    const shot=scene.takePhoto();
    if(shot){frames++;photo?.close?.();photo=shot;backends.push(scene.backend);}
    if(frames>=(lose?12:3))break;
  }
  if(!photo)return {error:"no frame",backend:scene.backend};
  const c=document.createElement("canvas");c.width=photo.width;c.height=photo.height;
  c.getContext("2d").drawImage(photo,0,0);
  const backend=scene.backend;scene.destroy();
  return {backend,backends,png:c.toDataURL("image/png"),replaced:first!==document.querySelector("canvas"),
    road:document.querySelectorAll("canvas.al-road").length};
};
// Draw calls and CPU time of render() per frame, on the main thread (no worker), once the backend has drawn.
window.perf=async({renderer,pack=21,frames=40,economy})=>{
  let canvas=document.querySelector("canvas");
  {const fresh=canvas.cloneNode(false);fresh.style.cssText="width:640px;height:360px;display:block";canvas.replaceWith(fresh);canvas=fresh;}
  canvas.transferControlToOffscreen=undefined;
  const count=(proto,names)=>{for(const n of names){const f=proto?.[n];if(f&&!f.counted){proto[n]=function(...a){window.draws++;return f.apply(this,a);};proto[n].counted=true;}}};
  count(globalThis.GPURenderPassEncoder?.prototype,["draw","drawIndexed"]);
  count(WebGL2RenderingContext.prototype,["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"]);
  const scene=createScene(canvas,null,fresh=>{canvas=fresh;},{renderer,forced:economy==null?{}:{economy}});
  const {st,riders}=world(pack);
  const go=()=>scene.render(st,riders,"day",1000,"hoods",16,true,640,360,1);
  for(let i=0;i<300&&!go();i++)await new Promise(r=>setTimeout(r,50));
  for(let i=0;i<5;i++){go();await new Promise(r=>setTimeout(r,30));}
  // Only calls that drew a frame count (the others found the GPU still busy with the last one).
  let n=0,total=0;const times=[];
  for(const end=performance.now()+120000;n<frames&&performance.now()<end;){
    window.draws=0;
    const t=performance.now();
    go();
    const spent=performance.now()-t;
    if(window.draws){n++;times.push(spent);total+=window.draws;}
    await new Promise(r=>setTimeout(r,20));
  }
  const backend=scene.backend;scene.destroy();
  times.sort((a,b)=>a-b);
  return {backend,frames:n,draws:total/n,ms:times[n>>1]};
};
// The garage (studio) view: a rider and bike on the floor, drawn once.
window.garage=async({renderer,lose=false})=>{
  let canvas=document.querySelector("canvas");
  const fresh=canvas.cloneNode(false);fresh.style.cssText="width:900px;height:600px;display:block;background:#2a3038";
  canvas.replaceWith(fresh);canvas=fresh;
  let told=0;
  canvas.addEventListener("webglcontextlost",()=>told++);
  const view=garageView(canvas,[2,1,3,4,2,1,0,0],{number:27,primary:"#d8442b"},35,"all",{renderer,...(lose&&{forced:{loseDevice:1}})});
  for(let i=0;i<100&&!view.backend;i++)await new Promise(r=>setTimeout(r,100));
  await new Promise(r=>setTimeout(r,1500));
  if(lose){
    // Later changes are ignored rather than thrown.
    let error=null;
    try{view.update([1,1,1,1,1,1,0,0],{},90,"bike");await new Promise(r=>setTimeout(r,200));}catch(e){error=e.message;}
    const out={backend:view.backend,told,hidden:canvas.hidden,error};
    canvas.hidden=false;
    return out;
  }
  return view.backend;
};
window.compare=async(a,b)=>{
  const load=src=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=src;});
  const [x,y]=await Promise.all([load(a),load(b)]);
  const w=x.width,h=x.height,c=document.createElement("canvas");c.width=w;c.height=h;
  const g=c.getContext("2d");
  g.drawImage(x,0,0);const p=g.getImageData(0,0,w,h).data;
  g.drawImage(y,0,0);const q=g.getImageData(0,0,w,h).data;
  const out=g.createImageData(w,h),diffs=new Float32Array(w*h);let sum=0;
  for(let i=0;i<w*h;i++){
    const d=(Math.abs(p[4*i]-q[4*i])+Math.abs(p[4*i+1]-q[4*i+1])+Math.abs(p[4*i+2]-q[4*i+2]))/3;
    diffs[i]=d;sum+=d;
    const v=Math.min(255,d*8);out.data.set([v,v,v,255],4*i);
  }
  g.putImageData(out,0,0);
  const sorted=diffs.slice().sort();
  return {mean:sum/(w*h),p95:sorted[Math.floor(w*h*.95)],p99:sorted[Math.floor(w*h*.99)],size:[w,h],
    lum:[0,1].map(k=>{let s=0;const d=k?q:p;for(let i=0;i<w*h;i++)s+=d[4*i]+d[4*i+1]+d[4*i+2];return s/(3*w*h);}),
    diff:c.toDataURL("image/png")};
};
</script>`;
async function page(browser){
  const ctx=await browser.newContext({viewport:{width:640,height:360},serviceWorkers:"block"});
  await ctx.route("**/*",r=>{
    const {pathname,origin}=new URL(r.request().url());
    if(origin!==base)return r.fulfill({status:404,body:""});
    if(pathname==="/harness.html")return r.fulfill({body:harness,contentType:"text/html"});
    const path=ROOT+pathname.slice(1);
    return existsSync(path)?r.fulfill({path}):r.fulfill({status:404,body:"missing"});
  });
  const p=await ctx.newPage();
  p.on("console",m=>{if(m.type()!=="log"||process.env.DEBUG)console.log("console:",m.text().slice(0,300));});
  p.on("pageerror",e=>console.log("pageerror:",e.message));
  p.on("worker",w=>w.on?.("console",m=>{if(m.type()!=="log"||process.env.DEBUG)console.log("worker:",m.text().slice(0,300));}));
  await p.goto(base+"/harness.html");
  return p;
}
const save=(name,url)=>writeFileSync(OUT+name,Buffer.from(url.split(",")[1],"base64"));
let failures=0;
async function check(name,fn){
  try{await fn();console.log("PASS",name);}
  catch(e){failures++;console.log("FAIL",name,e.message);}
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:[...swiftshader,"--enable-unsafe-webgpu"]});
const p=await page(browser);
// Economy (SwiftShader, both backends' software path) and the full path (HDR, bloom, occlusion) forced on.
for(const [variant,economy] of [["economy",undefined],["full",false]]){
  await check(`WebGPU matches WebGL (${variant}, a pack of riders, terrain, shadows)`,async()=>{
    const gpu=await p.evaluate(o=>window.frame(o),{renderer:"webgpu",economy,local:!!process.env.LOCAL});
    const gl=await p.evaluate(o=>window.frame(o),{renderer:"webgl",economy,local:!!process.env.LOCAL});
    if(gpu.png)save(`${variant}-webgpu.png`,gpu.png);
    if(gl.png)save(`${variant}-webgl.png`,gl.png);
    assert(!gpu.error&&!gl.error,JSON.stringify({gpu:gpu.error,gl:gl.error}));
    assert.equal(gpu.backend,"webgpu","WebGPU drew the frame: "+gpu.backends);
    assert.equal(gl.backend,"webgl");
    const d=await p.evaluate(([a,b])=>window.compare(a,b),[gpu.png,gl.png]);
    save(`${variant}-diff.png`,d.diff);
    console.log(`  ${variant}: mean ${d.mean.toFixed(2)}, p95 ${d.p95.toFixed(1)}, p99 ${d.p99.toFixed(1)} (0–255), luminance ${d.lum.map(x=>x.toFixed(1)).join(" vs ")}, ${d.size.join("×")}`);
    assert(d.lum[0]>20,"the frame is not blank");
    assert(d.mean<3,"mean difference "+d.mean);
    assert(d.p95<12,"95th percentile difference "+d.p95);
  });
}
await check("A WebGPU device lost mid-ride rebuilds the ride on WebGL in a fresh canvas.al-road",async()=>{
  const r=await p.evaluate(o=>window.frame(o),{renderer:"webgpu",lose:true});
  assert(!r.error,r.error);
  assert(r.backends.includes("webgpu"),"started on WebGPU: "+r.backends);
  assert.equal(r.backend,"webgl","finished on WebGL: "+r.backends);
  assert(r.replaced,"the canvas was replaced");
  assert.equal(r.road,1,"exactly one canvas.al-road");
  save("lost-webgl.png",r.png);
});
await check("A WebGPU device lost in the garage closes the model and tells its page, as a lost WebGL context does",async()=>{
  const r=await p.evaluate(o=>window.garage(o),{renderer:"webgpu",lose:true});
  assert.equal(r.backend,"webgpu","the garage started on WebGPU");
  assert.equal(r.told,1,"webglcontextlost was raised once on the canvas: "+r.told);
  assert(r.hidden,"the dead canvas is hidden");
  assert.equal(r.error,null);
});
await check("A canvas too small for a single pixel keeps WebGPU",async()=>{
  // Half a device pixel to a CSS pixel (a page zoomed out), one CSS pixel high.
  const r=await p.evaluate(o=>window.frame(o),{renderer:"webgpu",width:640,height:1,dpi:.5});
  assert(!r.error,r.error);
  assert.equal(r.backend,"webgpu","still on WebGPU: "+r.backends);
  assert(!r.replaced,"the canvas was kept");
});
if(process.env.PERF){
  for(const renderer of ["webgpu","webgl"]){
    const r=await p.evaluate(o=>window.perf(o),{renderer,economy:false});
    console.log(`  ${renderer}: ${r.backend}, a full peloton (22 riders): ${r.draws.toFixed(0)} draw calls a frame, render() ${r.ms.toFixed(2)} ms CPU (median of ${r.frames} frames)`);
  }
}
// Pairs at 1440 × 900 to look at (and the garage), when SHOTS names a folder.
if(process.env.SHOTS){
  const dir=process.env.SHOTS.replace(/\/?$/,"/");mkdirSync(dir,{recursive:true});
  await p.setViewportSize({width:1440,height:900});
  const lines=[];
  for(const [name,economy] of [["road",false],["road-economy",undefined]]){
    const gpu=await p.evaluate(o=>window.frame(o),{renderer:"webgpu",economy,pack:9,width:1440,height:900});
    const gl=await p.evaluate(o=>window.frame(o),{renderer:"webgl",economy,pack:9,width:1440,height:900});
    writeFileSync(dir+name+"-webgpu.png",Buffer.from(gpu.png.split(",")[1],"base64"));
    writeFileSync(dir+name+"-webgl.png",Buffer.from(gl.png.split(",")[1],"base64"));
    const d=await p.evaluate(([a,b])=>window.compare(a,b),[gpu.png,gl.png]);
    writeFileSync(dir+name+"-diff.png",Buffer.from(d.diff.split(",")[1],"base64"));
    lines.push(`${name} ${d.size.join("x")} (${gpu.backend} vs ${gl.backend}): mean abs diff ${d.mean.toFixed(2)}/255, p99 ${d.p99.toFixed(1)}`);
  }
  for(const renderer of ["webgpu","webgl"]){
    const backend=await p.evaluate(o=>window.garage(o),{renderer});
    await p.locator("canvas").screenshot({path:dir+`garage-${renderer}.png`});
    lines.push(`garage-${renderer}: drawn by ${backend}`);
  }
  const url=f=>"data:image/png;base64,"+readFileSync(dir+f).toString("base64");
  const g=await p.evaluate(([a,b])=>window.compare(a,b),[url("garage-webgpu.png"),url("garage-webgl.png")]);
  writeFileSync(dir+"garage-diff.png",Buffer.from(g.diff.split(",")[1],"base64"));
  lines.push(`garage: mean abs diff ${g.mean.toFixed(2)}/255, p99 ${g.p99.toFixed(1)}`);
  writeFileSync(dir+"lines.txt",lines.join("\n")+"\n");
  console.log(lines.join("\n"));
}
await browser.close();
// Without WebGPU at all, Automatic draws with WebGL.
const plain=await chromium.launch({executablePath:process.env.CHROMIUM,args:[...swiftshader,"--disable-features=WebGPU"]});
const q=await page(plain);
await check("Without WebGPU, Automatic draws with WebGL",async()=>{
  const r=await q.evaluate(o=>window.frame(o),{renderer:"auto",pack:2});
  assert(!r.error,r.error);
  assert.equal(r.backend,"webgl");
  assert.equal(r.road,1);
});
await plain.close();
console.log("FAILS",failures);
process.exit(failures?1:0);
