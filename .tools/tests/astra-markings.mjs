// Deterministic third-person visual probes. ALPINE_SHOTS writes PNGs.
// ALPINE_SOURCE points at a frozen fitness/ folder for before/after checks.
// ALPINE_FULL=1 exercises the full shader path on a software rasteriser.
// ALPINE_PROBES=name,name runs a subset for rapid before/after comparisons.
import {chromium} from "playwright";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

const shots=process.env.ALPINE_SHOTS,full=!!process.env.ALPINE_FULL;
const src=process.env.ALPINE_SOURCE||fileURLToPath(new URL(process.env.ALPINE_MINIFIED?
  "../../min/fitness":"../../fitness",import.meta.url));
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,
  args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const probes=[
  ["world-sign",7,-167,1],
  ["world-far",7,-126,1],
  ["world-near",7,-32,1],
  ["world-approach",7,-24,1],
  ["world-reverse",0,24,-1],
  ["world-fork",0,18,1],
  ["winter-fork",0,18,1],
  ["boardwalk",0,519,1,"Timber"],
  ["coast",3,1326,1],
  ["broken",0,1250,1],
  ["double-white",18,1240,1],
  ["double-yellow",20,1240,1],
  ["cobbles",26,490,1,"Cobbles"],
  ["gravel",27,820,1,"Gravel"],
  ["summit",30,16174,1],
  ["countryside",29,870,1],
  ["earth-far",24,-60,1],
  ["earth-near",24,-32,1],
  ["earth-approach",24,-22,1],
  ["earth-reverse",24,22,-1],
  ["earth-country",24,1200,1]
];
try{
  const page=await browser.newPage({viewport:{width:960,height:540}}),errors=[];
  const origin="https://fitness.localhost";
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>{
    const {origin:site,pathname}=new URL(route.request().url());
    if(site!==origin)return route.abort();
    if(pathname==="/")return route.fulfill({contentType:"text/html",body:
      '<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'});
    if(!/^\/(roof\/)?[a-z0-9-]+\.js$/.test(pathname))return route.abort();
    return route.fulfill({path:join(src,pathname)});
  });
  await page.goto(origin);
  await page.evaluate(async full=>{
    if(full){
      const proto=WebGL2RenderingContext.prototype,extension=proto.getExtension;
      proto.getExtension=function(name){
        return name==="WEBGL_debug_renderer_info"?null:extension.call(this,name);
      };
    }
    const {createScene}=await import("/alpine-scene.js");
    const {spawn,installCourse,roads,IMPORTED,roadSurface}=await import("/alpine-course.js");
    const {earthCourse}=await import("/astra-earth.js");
    const earth=await earthCourse("norfolk");
    Date.now=()=>1700000000000;
    let canvas=document.querySelector("canvas"),scene;
    window.probe=async([name,edge,s,dir],save)=>{
      if(edge===IMPORTED&&!roads[IMPORTED]){
        scene?.destroy();scene=null;
        const fresh=canvas.cloneNode(false);canvas.replaceWith(fresh);canvas=fresh;
        installCourse(earth);
      }
      canvas.transferControlToOffscreen=undefined;
      scene??=createScene(canvas,null);
      const road=roads[edge];
      if(edge===IMPORTED&&name!=="earth-country"){
        s+=road.points[earth.earth.fork.indices[dir>0?0:1]].s;
      }else if(s<0)s+=road.length;
      const st={...spawn(edge===IMPORTED?"imported":"free",dir),edge,s,speed:9,quality:"balanced",
        pose:{angle:.54,rpm:85,stand:0,tuck:0,spin:0},outfit:[0,0,4,0,2,1,0,0],style:{number:172}};
      if(name==="winter-fork"){st.conditions={snow:true,wet:.8};st.season="winter";}
      // Reset chase smoothing between independent locations.
      scene.render(st,[],"day",4000,"hoods",16.67,false);
      const gl=canvas.getContext("webgl2"),{width:w,height:h}=canvas;
      const pixels=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const colours=new Set();
      for(let i=0;i<pixels.length;i+=64)colours.add(pixels[i]*65536+pixels[i+1]*256+pixels[i+2]);
      return {surface:roadSurface(st),w,h,colours:colours.size,error:gl.getError(),
        image:save?canvas.toDataURL().split(",")[1]:null};
    };
    window.dispose=()=>scene?.destroy();
  },full);
  const filter=process.env.ALPINE_PROBES?.split(",");
  const selected=filter?filter.map(name=>probes.find(p=>p[0]===name)):probes;
  assert(selected.every(Boolean),"Unknown ALPINE_PROBES entry");
  for(const probe of selected){
    const [name,,,,expected="Asphalt"]=probe;
    const result=await page.evaluate(([probe,save])=>window.probe(probe,save),[probe,!!shots]);
    const {w,h,colours,surface,error,image}=result;
    assert.equal(error,0,name);
    assert.equal(surface,expected,name);
    assert(w>=480&&h>=265&&colours>256,name+" must show a populated scene");
    if(shots)await writeFile(join(shots,name+".png"),Buffer.from(image,"base64"));
    console.log(name,surface,w+"×"+h,colours,"colours");
  }
  await page.evaluate(()=>window.dispose());
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
