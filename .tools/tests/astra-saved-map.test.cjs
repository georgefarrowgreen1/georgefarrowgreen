const { test } = require("node:test");
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { chromium, webkit } = require("playwright");

test("Monte Fiamma maps show two bridges and a broken tunnel in both directions, only on supported public roads", async () => {
  const { serveKit, KIT } = await import("./roofkit/serve.mjs");
  const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const context = await browser.newContext();
    await serveKit(context, { ifl:resolve(process.env.ROOF_IFL || __dirname+"/../../../inflite")+"/" });
    const page = await context.newPage();
    await page.goto(KIT + "/fitness/");
    const { maps, legacy, privateMap, flows } = await page.evaluate(async () => {
      const { drawMap } = await import("/fitness/alpine-land.js");
      const { spawn, at, plan, installCourse, VOLCANO, volcano } = await import("/fitness/alpine-course.js");
      const canvas = document.body.appendChild(document.createElement("canvas"));
      canvas.style.cssText = "width:390px;height:350px";
      const ctx = canvas.getContext("2d",{ willReadFrequently:true });
      const names = [], fill = ctx.fillText.bind(ctx);
      ctx.fillText = (text,...args) => { names.push(text); fill(text,...args); };
      const render = state => {
        names.length = 0;
        const view = { x:0, z:0, fit:.04, metric:true, route:plan(state.name,state.dir) };
        drawMap(canvas,state,[],"full",view);
        // Sample the projected centreline, allowing for arrows and distance pins.
        const { width:w, height:h } = canvas, scale = w/canvas.clientWidth/view.units;
        const image = ctx.getImageData(0,0,w,h).data;
        const highlight = ([a,b]) => {
          let count = 0;
          for(let i=0;i<100;i++) {
            const {x,z} = at({edge:VOLCANO,s:a+(b-a)*(.1+i*.008),dir:1});
            const p = 4*(Math.floor(h/2+z*scale)*w+Math.floor(w/2+x*scale));
            if(image[p]>230 && image[p+1]>110 && image[p+1]<195 && image[p+2]<120)count++;
          }
          return count;
        };
        // The vent remains visible on both sides of the highlighted tunnel.
        let lava = 0;
        for(let j=-12;j<=12;j++)for(let i=-12;i<=12;i++){
          const p=4*((Math.floor(h/2+volcano.z*scale)+j)*w+Math.floor(w/2+volcano.x*scale)+i);
          if(image[p]>220 && image[p+1]<95 && image[p+2]<60)lava++;
        }
        return { labels:names.filter(t=>t==="Monte Fiamma").length,lava,
          spans:volcano.bridges.map(highlight), tunnel:highlight(volcano.tunnel) };
      };
      const maps = [1,-1].map(dir=>render(spawn("volcano",dir)));
      const free = {...spawn("free"),pick:3,paths:4,volcano:true};
      maps.push(render(free));
      const legacy = render({...free,volcano:false});
      const flows = volcano.flows.map(([a,b],i)=>{
        names.length=0;
        const {x,z}=at({edge:VOLCANO,s:(a+b)/2,dir:1});
        drawMap(canvas,spawn("volcano"),[],"full",{x,z,level:3,fit:.04,metric:true,route:plan("volcano")});
        return names.includes(volcano.flowNames[i]);
      });
      installCourse({name:"Private",line:[[-700,12,-900],[0,20,0],[350,15,250]]});
      const privateMap = render(spawn("imported"));
      return {maps,legacy,privateMap,flows};
    });
    assert.deepEqual(flows,[true,true]);
    for(const map of maps) {
      assert.equal(map.labels,1);
      assert.ok(map.lava>15,JSON.stringify(map));
      assert.ok(map.spans.every(n=>n>70),JSON.stringify(map));
      assert.ok(map.tunnel>25 && map.tunnel<85,JSON.stringify(map));
    }
    for(const map of [legacy,privateMap]) {
      assert.equal(map.labels,0);
      assert.equal(map.lava,0);
      assert.deepEqual(map.spans,[0,0]);
    }
  } finally {
    await browser.close();
  }
});

test("Only public Astra tracks opt into share cards and only valid outlines are saved", async () => {
  const { withActivityRoute } = await import("../../fitness/activity-overview.js");
  const route = [5, 38, 95, 47];
  const formats = { routeShape: () => null };
  const ride = { indoor:true, device:"InFlite · Astra", sport:"ride", astraRoute:route };
  assert.deepEqual(withActivityRoute({}, ride, formats), {route});
  assert.deepEqual(withActivityRoute({}, {...ride, astraMap:true}, formats), {route, astraMap:true});
  for(const bad of [[1,2],[0,0,1,2,3],[100,0,1,101],[2,5,NaN,2],Array(98).fill(1)]) {
    assert.deepEqual(withActivityRoute({}, {...ride, astraMap:true, astraRoute:bad}, formats), {});
  }
});

test("Astra outlines survive a private library reload and display without GPS or map tiles", async () => {
  const { serveKit, KIT } = await import("./roofkit/serve.mjs");
  const { meAnswer, rideFit, routeFitness } = await import("./mocks/fitnessmock.mjs");
  const { activityFromFit, fitFromActivity } = await import("../../fitness/formats.js");
  const root = resolve(__dirname, "../..");
  const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 850 }, colorScheme: "dark", reducedMotion: "reduce", serviceWorkers: "block"
    });
    const me = meAnswer();
    const route = [7, 15, 16, 28, 12, 52, 32, 70, 52, 60, 94, 88];
    const ride = { ...me.acts[0], sport:"ride", indoor:true, device:"Astra for Mac", name:"Astra test ride",
      start: new Date().setHours(9, 30, 0, 0), file:"astratest.fit", gz:false, sum:{ moving:120, secs:120, dist:900, route, xv:2 } };
    const newer = {...ride,id:"astraSavedV1",name:"Astra recorded sections",start:ride.start-180000};
    newer.sum={...ride.sum,astraRidden:{v:1,paths:[[20,40,350,350],[670,760,950,790]],native:[-13650,18210,3500,7]}};
    const untracked={...ride,id:"astraNoTrace",name:"Astra without route",start:ride.start-360000,sum:{secs:50}};
    me.acts = [ride,newer,untracked];
    me.offers = [];
    me.times = [];
    me.data.prefs = { ...me.data.prefs, onboarded:true, ask:false, examples:false, maps:"always" };
    const origin = new URL(KIT).origin;
    await context.route("**/*", r => new URL(r.request().url()).origin === origin ? r.fallback() : r.abort());
    await serveKit(context, { main:root+"/", ifl:resolve(process.env.ROOF_IFL || root + "/../inflite")+"/" });
    await routeFitness(context, KIT, {me});
    const [activity] = activityFromFit(rideFit(ride.start+7200e3,{minutes:2}),ride.file);
    activity.indoor = true;
    activity.virtual = true;
    activity.s.lat = activity.s.lon = null;
    const recording = Buffer.from(fitFromActivity(activity));
    for(const entry of me.acts)await context.route(KIT + "/api/fitness/acts/" + entry.id, r => r.fulfill({contentType:"application/octet-stream",body:recording}));
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));
    page.setDefaultTimeout(12000);
    await page.goto(KIT + "/?module=/fitness/roof/fitness.js&apps=weather,fitness");
    await page.waitForFunction(() => window.kit?.ready);
    await page.evaluate(() => kit.F.nav.go("/fitness/"));
    await page.locator("[data-destination=today]").click();
    await page.getByRole("button", {name:"Open Astra ride"}).waitFor({timeout:5000});
    await page.locator('[data-destination=you]').click();
    await page.locator(".fx-personal [data-personal=activities]").click();
    const row = page.locator('[data-k=act][data-id="'+ride.id+'"]');
    await row.locator(".tile.route svg path").waitFor();
    await row.click();
    const sheet = page.locator("dialog[data-sheet=act][open]");
    const map = sheet.getByRole("img", {name:"Saved Astra route outline"});
    await map.waitFor();
    if(process.env.ALPINE_SHOTS) await map.screenshot({path:resolve(process.env.ALPINE_SHOTS,"saved-astra.png")});
    assert.equal(await map.locator("polyline").last().evaluate(node=>node.points.numberOfItems),route.length/2);
    assert.equal(await sheet.locator(".map-gl,.map-credit,.map-show").count(),0);
    // A loop must retain its start underneath the chequered finish in both views.
    const markers = await page.evaluate(async () => {
      const { astraActivityMap } = await import("/fitness/activity-overview.js");
      const { drawMap } = await import("/fitness/alpine-land.js");
      const { spawn } = await import("/fitness/alpine-course.js");
      const loop = astraActivityMap([5,50,95,50,5,50]);
      const [start,finish] = loop.querySelectorAll("circle");
      const canvas = document.createElement("canvas");
      canvas.width = 960;
      canvas.height = 424;
      const paths = [[{x:0,z:0},{x:50,z:0},{x:0,z:0}]];
      drawMap(canvas,spawn("free"),[],"review",{trail:{paths,x:0,z:0,width:100,height:1}});
      const pixel = (x,y) => Array.from(canvas.getContext("2d").getImageData(480+x,212+y,1,1).data);
      return [start.r.baseVal.value > finish.r.baseVal.value + 2, pixel(0,-21), pixel(4,-4), pixel(4,4)];
    });
    assert.deepEqual(markers,[true,[97,255,219,255],[255,255,255,255],[16,43,63,255]]);
    await sheet.press("Escape");
    await page.locator('[data-k=act][data-id="'+newer.id+'"]').click();
    const newMap=sheet.getByRole("img",{name:"Route ridden in Astra"});
    await sheet.locator(".fa-astra-ridden canvas").waitFor();
    await newMap.waitFor();
    assert.equal(await sheet.locator(".map-gl,.map-credit,.map-show").count(),0);
    await sheet.press("Escape");
    await page.locator('[data-k=act][data-id="'+untracked.id+'"]').click();
    await sheet.getByText("No virtual route was saved for this Astra ride.").waitFor();
    assert.equal(await sheet.locator(".fa-astra-ridden").count(),0);
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
});
