// Exercise the shared WebGL rider and scenery without a login, sensors or
// real ride data. Use WEBKIT=1 for WebKit, ALPINE_MINIFIED=1 after a build.
import {chromium,webkit} from "playwright";
import assert from "node:assert/strict";

const browser=await (process.env.WEBKIT?webkit:chromium).launch(process.env.WEBKIT?{}:{
  executablePath:process.env.CHROMIUM,args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]
});
try{
  const page=await browser.newPage({viewport:{width:720,height:414}});
  const errors=[],origin="https://fitness.localhost";
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==="/")return route.fulfill({contentType:"text/html",
      body:'<!doctype html><style>body{margin:0;background:#394956}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'});
    if(!/^\/alpine-[a-z-]+\.js$/.test(url.pathname))return route.abort();
    const dir=process.env.ALPINE_MINIFIED?"min/fitness":"fitness";
    return route.fulfill({path:new URL("../../"+dir+url.pathname,import.meta.url).pathname});
  });
  await page.goto(origin);
  const shot=async name=>{
    if(process.env.ALPINE_SHOTS)await page.screenshot({path:process.env.ALPINE_SHOTS+"/living-"+name+".png"});
  };
  const camera=await page.evaluate(async()=>{
    const {garageView}=await import("/alpine-scene.js");
    const {makeProgram,vertex,fragment}=await import("/alpine-light.js");
    const canvas=document.querySelector("canvas");
    const kit=[0,0,4,0,2,1,0,0],style={number:172,primary:"#38ee94",secondary:"#bf2766",build:2,face:1,beard:2,glasses:1};
    const model=garageView(canvas,kit,style,0);
    if(!model)throw Error("Garage renderer did not start");
    const gl=canvas.getContext("webgl2");
    // Ensure both hardware and software versions link on this engine.
    for(const fs of [fragment,fragment.replace("#version 300 es","#version 300 es\n#define SOFTWARE")])
      gl.deleteProgram(makeProgram(gl,vertex,fs));
    const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const sample=()=>{
      const pixels=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if(gl.getError()!==gl.NO_ERROR)throw Error("Garage GL error");
      return new Uint32Array(pixels.buffer);
    };
    const change=(a,b)=>a.reduce((total,p,i)=>total+Number(p!==b[i]),0);
    model.update(kit,style,0);
    await nextFrame();
    const back=sample();
    model.update(kit,{...style,number:816},0);
    await nextFrame();
    const swapped=sample();
    model.update(kit,style,55);
    await nextFrame();
    const side=sample();
    // Keep paint, camera and illumination fixed. Each finish must change
    // the reflected light on the tubes without recolouring the rider.
    const finish=[];
    for(const choice of [1,2,0]){
      model.update(kit,{...style,finish:choice},55);
      await nextFrame();
      finish.push(sample());
    }
    const satin=change(side,finish[0]),matte=change(finish[0],finish[1]);
    if(satin<100||matte<100||change(side,finish[2])>0)throw Error("Frame finish did not update deterministically");
    window.studio={model,kit,style};
    return {painted:back.filter(Boolean).length,bib:change(back,swapped),turned:change(back,side),satin,matte};
  });
  assert(camera.painted>5000&&camera.bib>25&&camera.turned>5000,JSON.stringify(camera));
  await shot("studio");
  for(const angle of [90,270]){
    const counts=await page.evaluate(async degrees=>{
      const {model,kit}=window.studio;
      const gl=document.querySelector("canvas").getContext("webgl2");
      const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
      const frame=async rim=>{
        model.update([...kit.slice(0,3),1,1,rim,0,0],{framePaint:"#52e5df"},degrees,"bike");
        await new Promise(resolve=>requestAnimationFrame(resolve));
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if(gl.getError()!==gl.NO_ERROR)throw Error("Bike GL error");
        let ink=0,carbon=0;
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i+3]<200)continue;
          if(pixels[i]>164&&pixels[i+1]<95&&pixels[i+2]>65)ink++;
          if(pixels[i]<62&&pixels[i+1]<62&&pixels[i+2]<72)carbon++;
        }
        return {ink,carbon};
      };
      return [await frame(0),await frame(1)];
    },angle);
    assert(counts[0].ink>120&&counts[1].carbon>counts[0].carbon+600,JSON.stringify({angle,counts}));
    await shot("aero-"+angle);
  }
  await page.evaluate(async()=>{
    const old=document.querySelector("canvas"),canvas=old.cloneNode(false);
    window.studio.model.destroy();old.replaceWith(canvas);
    const {createScene,garageView}=await import("/alpine-scene.js");
    const {spawn}=await import("/alpine-course.js");
    const {kit,style}=window.studio;
    if(garageView({getContext:()=>null,removeEventListener(){}},kit,style)!==null)
      throw Error("Expected the 2D fallback without WebGL");
    // Force the WKWebView render path to inspect GL errors directly.
    canvas.transferControlToOffscreen=undefined;
    const scene=createScene(canvas,null),st={...spawn("free"),s:2505,speed:9,style,outfit:kit,conditions:{temp:-4},
      pose:{angle:.54,rpm:85,stand:0,tuck:0,spin:0,breath:Math.PI,load:.76}};
    window.ride={scene,canvas,st};
  });
  const brightness=[];
  for(const light of ["day","night"]){
    const luma=await page.evaluate(async mode=>{
      const {scene,canvas,st}=window.ride;
      const gl=canvas.getContext("webgl2");
      await new Promise(resolve=>requestAnimationFrame(resolve));
      scene.render(st,[],mode,performance.now(),"hoods",16.67,false);
      const data=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
      if(gl.getError()!==gl.NO_ERROR)throw Error("World GL error");
      let total=0;
      for(let i=0;i<data.length;i+=4)total+=data[i+1];
      return Math.round(4*total/data.length);
    },light);
    brightness.push(luma);
    await shot(light);
  }
  // After the rain stops there is no falling water. Freeze the camera,
  // sun and movement so only the road film can change the image.
  const road=await page.evaluate(async()=>{
    const {scene,canvas,st}=window.ride;
    const gl=canvas.getContext("webgl2");
    const inspect=async(damp,ice)=>{
      await new Promise(resolve=>requestAnimationFrame(resolve));
      st.conditions={wet:0,damp,ice,temp:-2};
      scene.render(st,[],"day",90000,"hoods",16.67,true);
      const w=Math.floor(canvas.width*.42),h=Math.floor(canvas.height*.2);
      const data=new Uint8Array(w*h*4);
      gl.readPixels(Math.floor((canvas.width-w)*.5),0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
      if(gl.getError()!==gl.NO_ERROR)throw Error("Road GL error");
      return new Uint32Array(data.buffer);
    };
    const dry=await inspect(0,0),damp=await inspect(.92,0),ice=await inspect(.92,.92);
    const change=(a,b)=>a.reduce((n,p,i)=>n+Number(p!==b[i]),0)/a.length;
    return {damp:change(dry,damp),ice:change(damp,ice)};
  });
  assert(road.damp>.35&&road.ice>.05,JSON.stringify(road));
  await shot("ice");
  await page.evaluate(()=>window.ride.scene.destroy());
  assert(brightness[1]>5&&brightness[0]>brightness[1]+20,JSON.stringify(brightness));
  assert.deepEqual(errors,[]);
  console.log("Astra WebGL",camera,"day/night green-channel means",brightness,"road response",road);
}finally{await browser.close();}
