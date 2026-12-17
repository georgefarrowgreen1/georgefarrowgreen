// Real Today entry page, local paired assets and synthetic signed-in cards.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { KIT, PAGE_HEADERS, serveKit } from "./roofkit/serve.mjs";
import { spawn, travel } from "../../fitness/alpine-course.js";
import { riddenPath } from "../../fitness/alpine-land.js";
import { saveAstraRidden } from "../../fitness/routes-geometry.js";

const IFL = process.env.IFL_ROOT || new URL("../../../inflite/", import.meta.url).pathname;
const fixture = name => JSON.parse(readFileSync(new URL(`./mocks/today/${name}.json`, import.meta.url)));
const day = fixture("cards.midday");
const view = fixture("session");
const start = spawn("lake");
const samples = [0, 300, 600, 970, 1240, 1510, 1810].map((m,i)=>{
  const r=travel({...start},m);
  return [i*20,r.edge,r.s,r.dir,9,m];
});
const trail = riddenPath(samples);
const rich = {astraRoute:trail.route,astraRidden:saveAstraRidden(trail,start.edge)};
day.cards.fitness = {
  state:"ok",kind:"done",day:"2026-11-02",href:"https://fitness.inflite.ai/#today",
  done:{name:"Astra · Lake Alba",start:day.at-500000,sport:"ride",secs:480,dist:3550,tss:8},
};
const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
const shots=process.env.ASTRA_MAP_SHOTS;
if(shots) mkdirSync(shots,{recursive:true});
try{
  for (const [width,height,variant] of [[390,844,"rich"],[1440,900,"rich"],[390,844,"legacy"],[390,844,"offline"]]){
    const ctx=await browser.newContext({viewport:{width,height},colorScheme:"dark",locale:"en-GB",timezoneId:"Europe/London",serviceWorkers:"block"});
    await serveKit(ctx,{ifl:IFL});
    await ctx.route(`${KIT}/`,r=>r.fulfill({headers:{...PAGE_HEADERS,"content-type":"text/html"},body:readFileSync(IFL+"today/public/index.html","utf8")}));
    const cards=structuredClone(day);
    Object.assign(cards.cards.fitness,variant==="legacy"?{astraRoute:rich.astraRoute}:rich);
    await ctx.route(u=>u.origin===KIT&&u.pathname.startsWith("/api/"),r=>{
      const path=new URL(r.request().url()).pathname;
      if(path==="/api/today/boot") return r.fulfill({json:{view,cards}});
      if(path==="/api/session") return r.fulfill({json:view});
      if(path==="/api/today") return r.fulfill({json:cards});
      if(path==="/api/hub") return r.fulfill({json:{ready:true,roof:true}});
      return r.fulfill({json:{}});
    });
    if(variant==="offline")await ctx.route(`${KIT}/fitness/activity-overview.js`,r=>r.abort());
    await ctx.route(u=>u.origin!==KIT,r=>r.abort());
    const page=await ctx.newPage(),assets=[];
    page.on("request",r=>{if(new URL(r.url()).pathname.startsWith("/fitness/")) assets.push(r.url());});
    await page.clock.setFixedTime(new Date(day.at));
    await page.goto(KIT+"/");
    const card=page.locator('article[data-app="fitness"]');
    await card.getByText("Done today").waitFor();
    await card.getByRole("heading",{name:"Astra · Lake Alba"}).waitFor();
    if(variant==="rich"){
      const canvas=card.locator("canvas[aria-label='Route ridden in Astra']");
      await canvas.waitFor();
      assert(await canvas.evaluate(el=>{
        const d=el.getContext("2d").getImageData(0,0,el.width,el.height).data;
        let emerald=0,variety=new Set();
        for(let i=0;i<d.length;i+=4){
          if(d[i]===97&&d[i+1]===255&&d[i+2]===219) emerald++;
          if(!(i%1000)) variety.add(`${d[i]} ${d[i+1]} ${d[i+2]}`);
        }
        return emerald>50&&variety.size>30;
      }));
      await card.getByText("Route ridden",{exact:true}).waitFor();
      if(shots)await card.screenshot({path:`${shots}/astra-today-ridden-${width}.png`});
    }else{
      await card.getByRole("img",{name:"Astra ride map"}).waitFor();
      assert.equal(await card.locator("canvas").count(),0);
      if(variant==="legacy")assert(!assets.some(url=>url.endsWith("/activity-overview.js")));
      if(shots&&variant==="legacy")await card.screenshot({path:`${shots}/astra-today-legacy-${width}.png`});
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await ctx.close();
    console.log(`PASS Today Astra map ${variant} ${width}`);
  }
}finally{await browser.close();}
