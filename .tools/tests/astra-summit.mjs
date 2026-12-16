// Exercise both the synchronous WKWebView path and transfer from the render worker.
// No account, geographic data, trainer or external requests.
import {chromium,webkit} from "playwright";
import assert from "node:assert/strict";

const browser=await (process.env.WEBKIT?webkit:chromium).launch(process.env.WEBKIT?{}:{
  executablePath:process.env.CHROMIUM,args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]
});
try{
  for(const worker of process.env.WEBKIT?[false]:[false,true]){
    const page=await browser.newPage({viewport:{width:844,height:440}});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*",route=>{
      const {origin,pathname}=new URL(route.request().url());
      if(origin!=="https://fitness.localhost")return route.abort();
      if(pathname==="/")return route.fulfill({contentType:"text/html",
        body:'<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'});
      if(!/^\/alpine-[a-z-]+\.js$/.test(pathname))return route.abort();
      const dir=process.env.ALPINE_MINIFIED?"min/fitness":"fitness";
      return route.fulfill({path:new URL("../../"+dir+pathname,import.meta.url).pathname});
    });
    await page.goto("https://fitness.localhost/");
    const result=await page.evaluate(async worker=>{
      const {createScene}=await import("/alpine-scene.js");
      const {spawn,roads}=await import("/alpine-course.js");
      const canvas=document.querySelector("canvas");
      if(!worker)canvas.transferControlToOffscreen=undefined;
      const st={...spawn("free"),edge:7,s:roads[7].climb-3,speed:8,capture:true,
        quality:"cinematic",pose:{angle:2.4,rpm:70,stand:.7,tuck:0,spin:0}};
      let fallback=false;
      const scene=createScene(canvas,null,()=>{fallback=true;});
      const people=Array.from({length:5},(_,i)=>({...st,s:st.s-2.1-i*.8,lane:i%2?-.5:2.8,id:"peer"+i,
        kit:i,label:"test name",pose:{...st.pose,angle:i*1.1}}));
      try{
        scene.render(st,people,"day",performance.now(),"hoods",16.67,false);
        const asyncFrame=scene.waiting===true;
        while(scene.waiting)await new Promise(resolve=>setTimeout(resolve,10));
        const shot=scene.takePhoto();
        if(!shot)throw Error("Missing summit capture");
        const out=document.createElement("canvas");
        out.width=shot.width;out.height=shot.height;
        const ctx=out.getContext("2d");
        ctx.drawImage(shot,0,0);
        shot.close?.();
        const rgba=ctx.getImageData(0,0,out.width,out.height).data;
        const colours=new Set();
        for(let i=0;i<rgba.length;i+=64)colours.add(rgba[i+1]);
        if(scene.takePhoto())throw Error("Replayed old snapshot");
        document.body.replaceChildren(out);
        return {asyncFrame,fallback,colours:colours.size,width:out.width};
      }finally{scene.destroy();}
    },worker);
    assert.equal(result.asyncFrame,worker);
    assert.equal(result.fallback,false);
    assert(result.colours>45&&result.width<=1440);
    if(process.env.ALPINE_SHOTS)await page.screenshot({path:process.env.ALPINE_SHOTS+"/summit-"+(worker?"worker":"main")+".png"});
    assert.deepEqual(errors,[]);
    console.log("PASS summit capture",result);
    await page.close();
  }
}finally{await browser.close();}
