const { test } = require("node:test");
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { chromium, webkit } = require("playwright");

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
    me.acts = [ride];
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
    await context.route(KIT + "/api/fitness/acts/" + ride.id, r => r.fulfill({contentType:"application/octet-stream",body:recording}));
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
    const map = sheet.getByRole("img", {name:"Astra virtual ride route"});
    await map.waitFor();
    if(process.env.ALPINE_SHOTS) await map.screenshot({path:resolve(process.env.ALPINE_SHOTS,"saved-astra.png")});
    assert.equal(await map.locator("polyline").evaluate(node=>node.points.numberOfItems),route.length/2);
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
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
});
