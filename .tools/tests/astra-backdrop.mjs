// Real studio stylesheet, isolated from the account and ride recorder.
import assert from "node:assert/strict";
import {chromium,webkit} from "playwright";

const browser=await (process.env.WEBKIT?webkit:chromium).launch(process.env.WEBKIT?{}:
  {executablePath:process.env.CHROMIUM,args:["--disable-webgl"]});
try{
  const page=await browser.newPage();
  const root="https://fitness.localhost",errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  await page.route("**/*",r=>{
    const {origin,pathname}=new URL(r.request().url());
    if(origin!==root)return r.abort();
    if(pathname==="/")return r.fulfill({contentType:"text/html",body:
      '<!doctype html><link rel="stylesheet" href="/alpine.css"><style>body{margin:0}.as-lobby::before{display:none}</style><section class="as-lobby"></section>'});
    if(!/^\/[a-z0-9-]+\.(js|css)$/.test(pathname))return r.abort();
    const dir=process.env.ALPINE_MINIFIED?"min/fitness":"fitness";
    return r.fulfill({path:new URL("../../"+dir+pathname,import.meta.url).pathname});
  });
  await page.goto(root);
  for(const [w,h] of [[1400,1000],[390,844]]){
    await page.setViewportSize({width:w,height:h});
    const sky=[];
    for(const theme of ["day","dusk"]){
      const stats=await page.evaluate(async light=>{
        const {alpineBackdrop}=await import("/astra-deck.js");
        const t=performance.now(),art=alpineBackdrop(light);
        const initial=Math.round(performance.now()-t);
        document.querySelector(".as-lobby").replaceChildren(art);
        const rect=art.getBoundingClientRect(),css=getComputedStyle(art);
        const scale=Math.max(rect.width/1600,rect.height/1000);
        const offset=(rect.width-1600*scale)*parseFloat(css.objectPosition)/100;
        const sample=(canvas,x,y)=>Array.from(canvas.getContext("2d").getImageData(
          Math.floor(canvas.width*x/1600),Math.floor(canvas.height*y/1000),1,1).data);
        const copy=alpineBackdrop(light);
        return {initial,sun:sample(art,364,245),sky:sample(art,330,8),lake:sample(art,412,610),
          cached:art!==copy&&sample(art,530,230).join()===sample(copy,530,230).join(),
          full:rect.width===innerWidth&&rect.height===innerHeight&&css.objectFit==="cover",
          framed:[364,526].every(x=>x*scale+offset>30&&x*scale+offset<innerWidth-30),
          decorative:art.getAttribute("aria-hidden")==="true"&&css.pointerEvents==="none",
          width:art.width};
      },theme==="day");
      assert(stats.width>=w&&stats.width<=2560);
      assert(stats.full&&stats.framed&&stats.decorative&&stats.cached,JSON.stringify(stats));
      assert(stats.sun.every(v=>v>225)&&stats.lake[2]>stats.lake[0],JSON.stringify(stats));
      sky.push(stats.sky[1]);
      if(process.env.ALPINE_SHOTS)await page.screenshot({path:process.env.ALPINE_SHOTS+"/backdrop-"+w+"-"+theme+".png"});
      console.log("Astra backdrop",theme,w,h,stats.initial+"ms");
    }
    assert(sky[0]>sky[1]+30);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
