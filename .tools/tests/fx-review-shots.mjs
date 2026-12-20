// Screenshots of Fitness for a design review: standalone and inside InFlite's shell, phone and desktop.
//   SHOTS=dir node .tools/tests/fx-review-shots.mjs   (TABS="Today,Plan,..." to choose tabs)
import {chromium} from "playwright";
import {existsSync,mkdirSync} from "node:fs";
import {routeFitness,meAnswer} from "./mocks/fitnessmock.mjs";
import {serveKit,KIT} from "./roofkit/serve.mjs";
const out=process.env.SHOTS||"/tmp/fx-shots";mkdirSync(out,{recursive:true});
const only=process.env.ONLY;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const sizes=[["phone",390,844],["desktop",1360,900]];
for(const hub of [false,true]){
  if(only&&only!==(hub?"hub":"standalone"))continue;
  for(const [label,width,height] of sizes)for(const theme of (process.env.THEMES||"dark,light").split(",")){
    const base=hub?KIT:"https://fitness.localhost";
    const ctx=await browser.newContext({viewport:{width,height},colorScheme:theme,locale:"en-GB",isMobile:width<700,hasTouch:width<700,serviceWorkers:"block",deviceScaleFactor:1});
    await ctx.addInitScript(()=>{localStorage.setItem("fitness:welcomed","true");localStorage.setItem("fitness:asked",String(new Date().setHours(0,0,0,0)));});
    if(hub)await serveKit(ctx);
    else await ctx.route("**/*",r=>{
      const {pathname,origin}=new URL(r.request().url());
      const path=new URL("../../fitness/"+(pathname==="/"?"index.html":pathname.slice(1)),import.meta.url).pathname;
      if(pathname==="/version")return r.fulfill({json:{build:null}});
      return origin===base&&existsSync(path)?r.fulfill({path}):r.fulfill({status:404,body:"missing"});
    });
    await routeFitness(ctx,base,{me:{...meAnswer(),name:"Sam Taylor"}});
    await ctx.route(base+"/api/session",r=>r.fulfill({json:{signedIn:true,user:{id:"u-kit-0001",name:"Sam Taylor"}}}));
    if(process.env.ASTRA_EVENTS)await ctx.route(base+"/api/fitness/astra",r=>r.fulfill({json:{now:Date.now(),clubs:[],series:[],events:[
      {id:"ev-1",title:"Saturday Volcano Loop",kind:"group",start:Date.now()+26*3600e3,scope:"club",club:"c1",creator:"Alex Morgan",team:0}]}}));
    const p=await ctx.newPage();
    p.on("pageerror",e=>console.log("pageerror",e.message));
    if(hub){
      await p.goto(KIT+"/?module=/fitness/roof/fitness.js&apps=weather,fitness");
      await p.waitForFunction(()=>!!window.kit?.ready);
      await p.evaluate(()=>window.kit.F.nav.go("/fitness/"));
    }else await p.goto(base+"/");
    await p.waitForTimeout(2500);
    const tag=`${hub?"hub":"standalone"}-${label}-${theme}`;
    await p.screenshot({path:`${out}/${tag}-0.png`});
    if(process.env.FULL)await p.screenshot({path:`${out}/${tag}-0-full.png`,fullPage:true});
    const names=(process.env.TABS||"Plan,Activities,Progress,Routes,Settings").split(",");
    let i=1;
    for(const name of names){
      const tab=p.getByRole("link",{name,exact:true}).or(p.getByRole("button",{name,exact:true})).or(p.getByRole("tab",{name,exact:true})).first();
      if(!await tab.count()){console.log(tag,"no tab",name);continue;}
      await tab.click().catch(e=>console.log(tag,name,e.message.split("\n")[0]));
      await p.waitForTimeout(1500);
      await p.screenshot({path:`${out}/${tag}-${i}-${name}.png`});
      if(process.env.FULL)await p.screenshot({path:`${out}/${tag}-${i}-${name}-full.png`,fullPage:true});
      i++;
    }
    await ctx.close();
  }
}
await browser.close();
