// Astra's renderer, counted: what one frame of the deterministic ride costs on each backend, in numbers that do not
// depend on the GPU (the headless one is a software rasteriser, so its timings say little about real hardware).
// Per drawn frame: draw calls, vertices, state changes, uniform and buffer uploads (calls and bytes), render passes,
// resources created, JavaScript heap allocated by render() and its CPU time. A second scenario rides forward, so
// terrain uploads and sun-map refreshes are counted too.
//   CHROMIUM=/opt/pw-browsers/chromium node .tools/tests/astra-gfx-bench.mjs [json-out]
//   ONLY=webgl|webgpu, ECONOMY=1 (the software path as well), FRAMES=n, MOVING=n, STEADY=1 (no ride forward), PACK=n riders
import {chromium} from "playwright";
import {existsSync,writeFileSync} from "node:fs";

const ROOT=process.env.FITNESS_ROOT||new URL("../../fitness/",import.meta.url).pathname;
const base="https://fitness.localhost";
const swiftshader=["--enable-unsafe-swiftshader","--use-angle=vulkan","--enable-features=Vulkan","--use-vulkan=swiftshader","--ignore-gpu-blocklist"];
const harness=`<!doctype html><meta charset=utf-8><body style="margin:0;background:#000">
<canvas class="al-road" width=640 height=360 style="width:640px;height:360px;display:block"></canvas>
<script type=module>
import {createScene} from "/alpine-scene.js";
import {spawn,travel,riderPose} from "/alpine-course.js";
const pose=(r,i)=>riderPose({angle:1.1+i*.7,rpm:0,spin:i,stand:0,tuck:0},.2,r,true,82,true,210);
function world(pack,light){
  const st={...spawn("free"),speed:9,kit:0,outfit:[0,1,3,0,3,0,1,0],conditions:{temp:18,wet:0,mist:0},quality:"high"};
  travel(st,40);st.pose=pose(st,0);
  const riders=[];
  for(let i=1;i<=pack;i++){
    const r={...st,id:"r"+i,kit:i%9,outfit:[i%9,i%6,i%9,i%5,(i*3)%9,i%4,i%3,i%2],lane:1.41+(i%3-1)*.55,speed:9,opacity:i===4?.55:1};
    travel(r,2.2*Math.ceil(i/3)+.4*(i%3));r.pose=pose(r,i);riders.push(r);
  }
  return {st,riders};
}
// A frame was drawn when the backend submitted it (a call that finds the GPU still busy returns early).
let submitted=0;
{
  const P=WebGL2RenderingContext.prototype,fence=P.fenceSync;
  P.fenceSync=function(a,b){submitted++;return fence.call(this,a,b);};
  const Q=globalThis.GPUQueue?.prototype;
  if(Q){const submit=Q.submit;Q.submit=function(a){submitted++;return submit.call(this,a);};}
}
// Count calls by name on a prototype; sizes of uploads where the arguments say.
const C={};
const bump=(k,n=1)=>{C[k]=(C[k]||0)+n;};
function wrap(proto,prefix,sizes={}){
  if(!proto)return;
  for(const name of Object.getOwnPropertyNames(proto)){
    const d=Object.getOwnPropertyDescriptor(proto,name);
    if(!d||typeof d.value!=="function"||name==="constructor")continue;
    const f=d.value,size=sizes[name];
    proto[name]=function(){
      bump(prefix+name);
      if(size)size(arguments);
      return f.apply(this,arguments);
    };
  }
}
function instrument(){
  const bytes=a=>a?.byteLength??0;
  wrap(globalThis.WebGL2RenderingContext?.prototype,"gl.",{
    bufferData:a=>bump("bytes",typeof a[1]==="number"?a[1]:bytes(a[1])),
    bufferSubData:a=>bump("bytes",bytes(a[2])),
    texSubImage2D:a=>bump("bytes",bytes(a[8])),
    texImage2D:a=>bump("bytes",bytes(a[8])),
    drawArrays:a=>bump("vertices",a[2]),
    drawElements:a=>bump("vertices",a[1]),
    drawArraysInstanced:a=>bump("vertices",a[2]*a[3]),
    drawElementsInstanced:a=>bump("vertices",a[1]*a[4])});
  wrap(globalThis.GPURenderPassEncoder?.prototype,"pass.",{
    draw:a=>bump("vertices",a[0]*(a[1]??1)),
    drawIndexed:a=>bump("vertices",a[0]*(a[1]??1))});
  wrap(globalThis.GPUQueue?.prototype,"queue.",{
    writeBuffer:a=>bump("bytes",a[4]!==undefined?a[4]*(a[2].BYTES_PER_ELEMENT||1):bytes(a[2])-(a[3]||0)*(a[2].BYTES_PER_ELEMENT||1)),
    writeTexture:a=>bump("bytes",bytes(a[1]))});
  wrap(globalThis.GPUCommandEncoder?.prototype,"encoder.");
  wrap(globalThis.GPUDevice?.prototype,"device.");
  wrap(globalThis.GPUTexture?.prototype,"texture.");
}
// One line of totals from the per-name counts.
function summary(c,frames){
  const sum=test=>Object.entries(c).reduce((s,[k,v])=>s+(test(k)?v:0),0)/frames;
  const round=x=>Math.round(x*10)/10;
  return {
    draws:round(sum(k=>/^(gl\\.draw|pass\\.draw)/.test(k))),
    vertices:Math.round((c.vertices||0)/frames),
    passes:round(sum(k=>k==="encoder.beginRenderPass"||k==="gl.bindFramebuffer")),
    uniformCalls:round(sum(k=>/^gl\\.uniform/.test(k))),
    stateCalls:round(sum(k=>/^gl\\.(enable|disable|blend|depth|stencil|viewport|useProgram|activeTexture|bind|isEnabled|clear|getUniformLocation|getParameter)/.test(k)||/^pass\\.set/.test(k))),
    uploads:round(sum(k=>/^(queue\\.write|gl\\.bufferData|gl\\.bufferSubData|gl\\.texSubImage2D|gl\\.texImage2D)/.test(k))),
    uploadBytes:Math.round((c.bytes||0)/frames),
    created:round(sum(k=>/^(device\\.create|texture\\.createView|gl\\.create)/.test(k))),
    calls:round(sum(k=>/^(gl|pass|queue|encoder|device|texture)\\./.test(k)))};
}
let scene,canvas;
window.open3d=async({renderer,economy})=>{
  canvas=document.querySelector("canvas");
  {const fresh=canvas.cloneNode(false);fresh.style.cssText="width:640px;height:360px;display:block";canvas.replaceWith(fresh);canvas=fresh;}
  canvas.transferControlToOffscreen=undefined;
  scene=createScene(canvas,null,fresh=>{canvas=fresh;},{renderer,forced:economy==null?{}:{economy}});
};
window.close3d=()=>{const backend=scene.backend;scene.destroy();scene=null;return backend;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Frames of the same instant (steady), or riding forward 1 m a frame (moving).
window.run=async({pack=21,frames=20,moving=false,counted=false,light="day"})=>{
  const {st,riders}=world(pack,light);
  let now=1000;
  const go=()=>scene.render(st,riders,light,now,"hoods",16,true,640,360,1);
  for(let i=0;i<600&&!go();i++)await sleep(50);
  for(let i=0;i<4;i++){go();await sleep(30);}
  for(const k in C)delete C[k];
  const times=[],heap=[],periods=[];let n=0,last=0;
  const mem=()=>performance.memory?.usedJSHeapSize??0;
  for(const end=performance.now()+150000;n<frames&&performance.now()<end;){
    const before={...C},was=submitted;
    globalThis.gc?.();
    const h=mem(),t=performance.now();
    go();
    const spent=performance.now()-t,grew=mem()-h;
    // A call that found the GPU busy drew nothing: its counts are taken back.
    if(submitted!==was){
      n++;times.push(spent);if(grew>=0)heap.push(grew);
      if(last)periods.push(t-last);
      last=t;
      // The next frame is 1 m further on, a display frame later (so the quality governor stays neutral).
      if(moving){travel(st,1);for(const r of riders)travel(r,1);now+=16;}
    }else if(counted){for(const k in C)if(before[k]===undefined)delete C[k];else C[k]=before[k];}
    await sleep(4);
  }
  const median=a=>a.length?a.slice().sort((x,y)=>x-y)[a.length>>1]:0;
  return {frames:n,ms:median(times),heap:median(heap),period:median(periods),counts:counted?{...C}:null,summary:counted?summary(C,n):null};
};
window.instrument=instrument;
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
  p.on("console",m=>{if(m.type()==="error"||process.env.DEBUG)console.log("console:",m.text().slice(0,300));});
  p.on("pageerror",e=>console.log("pageerror:",e.message));
  await p.goto(base+"/harness.html");
  return p;
}
const frames=Number(process.env.FRAMES)||16,pack=Number(process.env.PACK)||21;
const variants=[];
for(const renderer of ["webgl","webgpu"]){
  if(process.env.ONLY&&process.env.ONLY!==renderer)continue;
  variants.push([renderer,false]);
  if(process.env.ECONOMY)variants.push([renderer,true]);
}
const results=[];
for(const [renderer,economy] of variants){
  const name=renderer+(economy?" economy":" full");
  const row={name};
  // Uncounted first (the counters allocate), then counted in a fresh page.
  for(const counted of [false,true]){
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
      args:[...swiftshader,"--enable-unsafe-webgpu","--enable-precise-memory-info","--js-flags=--expose-gc"]});
    try{
      const p=await page(browser);
      if(counted)await p.evaluate(()=>window.instrument());
      await p.evaluate(o=>window.open3d(o),{renderer,economy});
      for(const moving of [false,true]){
        if(process.env.STEADY&&moving)continue;
        const r=await p.evaluate(o=>window.run(o),{pack,frames:moving?Number(process.env.MOVING)||Math.max(frames,44):frames,moving,counted});
        const key=moving?"moving":"steady";
        row[key]={...row[key],frames:r.frames};
        if(counted)Object.assign(row[key],r.summary,{counts:r.counts});
        else Object.assign(row[key],{ms:Number(r.ms.toFixed(2)),heap:r.heap,period:Math.round(r.period)});
      }
      row.backend=await p.evaluate(()=>window.close3d());
    }finally{await browser.close();}
  }
  results.push(row);
  for(const key of ["steady","moving"]){
    const s=row[key];
    if(!s)continue;
    console.log(`${name} (${row.backend}) ${key}: ${s.draws} draws, ${s.vertices} vertices, ${s.passes} passes, `+
      `${s.stateCalls} state calls, ${s.uniformCalls} uniform calls, ${s.uploads} uploads of ${s.uploadBytes} bytes, `+
      `${s.created} objects created, ${s.calls} API calls; render() ${s.ms} ms, ${s.heap} bytes of heap, a frame every ${s.period} ms (${s.frames} frames)`);
  }
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(results,null,1));
