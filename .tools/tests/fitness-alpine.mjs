// Two isolated browser contexts, two signed-in riders, one real SQLite presence store.
import {chromium} from "playwright";
import {existsSync} from "node:fs";
import assert from "node:assert/strict";
import {routeFitness,meAnswer} from "./mocks/fitnessmock.mjs";
import {serveKit,KIT} from "./roofkit/serve.mjs";
import {fixture} from "./unit/fixtures/fitness-social.mjs";
import {rideWorld} from "../../functions/_fit-social.js";
const desktop=!!process.env.ALPINE_DESKTOP;
const gpu=!!process.env.ALPINE_GPU, alex="u-kit-0001",maya="maya-internal";
const {env,sql,run}=await fixture(alex);
const names={[alex]:"Alex Jones",[maya]:"Maya Ellis"};
for(const id of [alex,maya])await run(id,"enable");
for(const [a,b] of [[alex,maya],[maya,alex]]){
  await run(a,"follow",{id:(await run(b)).me.id});
  await run(b,"approve",{id:(await run(a)).me.id});
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:gpu?["--enable-unsafe-swiftshader","--use-angle=swiftshader"]:["--disable-webgl"]});
const errors=[];
async function open(id,hub,width,theme){
  const base = hub ? KIT : "https://fitness.localhost";
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width, height: width < 700 ? 844 : desktop ? 900 : gpu ? 556 : 930 },
    colorScheme: theme,
    locale: "en-GB",
    isMobile: width < 700,
    hasTouch: width < 700,
  });
  await ctx.addInitScript(() => {
    localStorage.setItem("fitness:welcomed", "true");
    localStorage.setItem("fitness:asked", String(new Date().setHours(0, 0, 0, 0)));
  });
  if(!gpu)await ctx.addInitScript(()=>{
    // Chromium may enable acceleration on transferred canvases despite
    // --disable-webgl. Exercise the no-3D browser path deterministically.
    Object.defineProperty(HTMLCanvasElement.prototype,"transferControlToOffscreen",{value:undefined});
  });
  if (hub) await serveKit(ctx);
  else
    await ctx.route("**/*", (r) => {
      const { pathname, origin } = new URL(r.request().url());
      const path = new URL(
        "../../fitness/" + (pathname === "/" ? "index.html" : pathname.slice(1)),
        import.meta.url,
      ).pathname;
      if (pathname === "/version") return r.fulfill({ json: { build: null } });
      return origin === base && existsSync(path)
        ? r.fulfill({ path })
        : r.fulfill({ status: 404, body: "missing" });
    });
  if (process.env.ALPINE_MINIFIED) {
    const prefix = base + (hub ? "/fitness/" : "/");
    await ctx.route(prefix + "**", r => {
      const path = new URL(r.request().url()).pathname;
      const file = hub ? path.slice("/fitness/".length) : path.slice(1);
      const built = new URL("../../min/fitness/" + file, import.meta.url).pathname;
      if (!/^[a-z0-9/-]+\.(?:js|css)$/i.test(file) || !existsSync(built)) return r.fallback();
      return r.fulfill({ path: built });
    });
  }
  const state=await routeFitness(ctx,base,{me:{...meAnswer(),acts:[],name:names[id],id}});
  await ctx.route(base+"/api/session",r=>r.fulfill({json:{signedIn:true,user:{id,name:names[id]}}}));
  await ctx.route(base+"/api/fitness/ride-world",async r=>{
    try{
      assert.equal(r.request().headers()["x-inflite-route-owner"],id);
      const payload=r.request().postDataJSON();
      for(const key of Object.keys(payload))assert(["op","s","edge","dir","speed","session","pick"].includes(key));
      await r.fulfill({json:await rideWorld(env,id,payload)});
    }catch(e){errors.push(e.message);await r.fulfill({status:400,json:{error:e.message}});}
  });
  const p=await ctx.newPage();
  p.on("pageerror",e=>{errors.push(e.message);console.log(e.stack);});
  p.on("console",m=>{if(m.text().includes("3D view")||process.env.ALPINE_DEBUG)console.log(m.text().slice(0,220));});
  if(process.env.ALPINE_DEBUG)p.on("worker",w=>console.log("worker",w.url()));
  p.setDefaultTimeout(gpu?45000:16500);
  if(hub){
    await p.goto(KIT+"/?module=/fitness/roof/fitness.js&apps=weather,fitness");
    await p.waitForFunction(()=>!!window.kit?.ready);
    await p.evaluate(()=>window.kit.F.nav.go("/fitness/"));
  } else await p.goto(base+"/");
  const dialog=p.locator("dialog.rr[open]");
  const click=name=>dialog.getByRole("button",{name,exact:true}).click();
  const choose=(name,value)=>dialog.getByRole("combobox",{name,exact:true}).selectOption(value);
  await p.locator(hub?".fx-main-nav button":".tabbar button.tab:not(.side-only)").nth(2).click();
  await p.locator(".rr-launch").click().catch(async e=>{console.log(hub,(await p.locator("body").innerText()).slice(-360));throw e});
  await click("Indoor");
  await dialog.locator(".rr-alpine").click();
  await dialog.locator(".al-options").waitFor();
  const shot=async title=>{
    if(process.env.ALPINE_SHOTS)await p.screenshot({path:process.env.ALPINE_SHOTS+"/"+title+".png",caret:"initial"});
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  return {p,dialog,click,choose,state,shot};
}

async function desktopSetup({p,dialog,choose,shot}){
  const course=dialog.locator(".al-course"),gear=dialog.locator(".al-equipment");
  assert((await course.boundingBox()).x<(await gear.boundingBox()).x);
  await choose("Route","serra");
  const slider=dialog.getByRole("slider",{name:"Explore elevation along the route"});
  await slider.focus();
  await slider.press("ArrowRight");
  assert.match(await slider.getAttribute("aria-valuetext"),/Alta Serra · 0.1 km/);
  await slider.fill("115");
  await shot("climb");
  const atlas=dialog.locator(".al-atlas canvas");
  await atlas.hover();
  await p.mouse.wheel(0,-90);
  await p.waitForFunction(()=>document.querySelector(".al-map-tools button:not(:disabled)")?.getAttribute("aria-label")==="Zoom out");
  await choose("Route","free");
  await dialog.locator(".al-first button").last().click();
  assert.equal(await dialog.locator(".al-first button").last().getAttribute("aria-pressed"),"true");
}
async function desktopRide({p,dialog,shot,click}){
  const key=k=>p.keyboard.press(k);
  const watts=dialog.locator(".al-power b");
  await key("+");assert.equal(await watts.innerText(),"150");
  await key("-");assert.equal(await watts.innerText(),"140");
  await dialog.locator(".al-power-history").waitFor();
  await key("?");
  await dialog.locator(".al-help").waitFor();
  await key("Escape");
  assert(!await dialog.locator(".al-help").isVisible());
  await key("h");assert(!await dialog.locator(".al-crowd").isVisible());
  assert(await dialog.getByRole("button",{name:"Pause"}).isVisible());
  await shot("focus");
  await click("Focus mode");
  await dialog.locator(".al-self").waitFor();
  if(!gpu){
    // Resize while the roster is full. The fallback map is also resized here.
    for(const [width,height] of [[880,521],[2100,545],[1366,768],[1440,900]]){
      await p.setViewportSize({width,height});
      const list=await dialog.locator(".al-crowd").boundingBox();
      const actions=await dialog.locator(".al-buttons").boundingBox();
      assert(list.y+list.height<actions.y,"Nearby riders must leave Pause clear");
    }
  }
  if(gpu){
    await key("m");
    const atlas=dialog.locator(".al-hud .al-overview");
    await atlas.waitFor();
    assert((await atlas.boundingBox()).x>p.viewportSize().width/2);
    assert(await dialog.locator(".al-road").isVisible());
    await shot("map");
    await key("Escape");
    assert(!await atlas.isVisible());
  }
  if(await p.evaluate(()=>document.fullscreenEnabled)){
    await key("f");
    await p.waitForFunction(()=>document.fullscreenElement===document.documentElement);
    // The native state changes before the browser dispatches fullscreenchange.
    await dialog.getByRole("button",{name:"Exit full screen"}).waitFor({state:"visible"});
  }
  await p.waitForTimeout(1050);
  await key("l");
  await dialog.locator(".al-split").getByText("Lap 2").waitFor();
  await key("p");
  await dialog.getByText("Ride paused",{exact:true}).waitFor();
  await p.waitForFunction(()=>!document.fullscreenElement);
  await key("h");
  assert(await dialog.getByRole("button",{name:"Resume"}).isVisible());
}
try{
  if(gpu || desktop) {
    const a=await open(alex,desktop,desktop?1440:process.env.ALPINE_PHONE?390:894,"dark");
    if(desktop)await desktopSetup(a);
    assert.equal(await a.dialog.getByRole("combobox",{name:"Lighting"}).inputValue(),"day");
    if(process.env.ALPINE_LIGHT)await a.choose("Lighting",process.env.ALPINE_LIGHT);
    await a.choose("Ride with","pace");
    await a.dialog.getByLabel("Show frame rate").check();
    await a.shot("options");
    await a.click("Start ride");
    await a.dialog.locator(".al-load").waitFor({state:"hidden"});
    const road=a.dialog.locator("canvas.al-road");
    assert.equal(await road.isVisible(),gpu,(await a.dialog.innerText()).slice(-350));
    assert.equal(await a.dialog.getByRole("button",{name:/^(Camera|Vista|Rider)$/}).count(),0);
    await a.shot("road");
    if(gpu)assert.match(await a.dialog.locator(".al-source").innerText(),/fps/);
    assert.equal(await road.isVisible(),gpu,(await a.dialog.innerText()).slice(-260));
    if(desktop)await desktopRide(a);
    else await a.click("Pause");
    assert.deepEqual(errors,[]);
    console.log("PASS",gpu?"3D view":"Course map",desktop?"desktop setup, display and keyboard controls":"");
  } else {
    const [a,b]=await Promise.all([open(maya,false,390,"dark"),open(alex,true,1120,"light")]);
    const weight=a.dialog.getByLabel("Weight (kg)"),height=a.dialog.getByLabel("Height (cm)");
    assert.equal(await weight.inputValue(),"72");
    assert.equal(await height.inputValue(),"");
    await height.fill("23");
    await a.click("Start ride");
    assert.equal(await height.evaluate(node=>node.validity.rangeUnderflow),true);
    await height.fill("181");
    await weight.fill("74.5");
    await a.choose("Riding position","drops");
    await a.dialog.getByLabel("Save height and weight to Fitness").check();
    await a.choose("Route","serra");
    await a.choose("Lighting","gold");
    assert.equal(await height.inputValue(),"181");
    await a.dialog.getByText(/83.5 kg total/).waitFor();
    await a.shot("pass");
    await a.click("Explore route map");
    await a.dialog.getByText("Sand",{exact:true}).waitFor();
    const atlas=a.dialog.locator(".al-atlas canvas");
    await atlas.scrollIntoViewIfNeeded();
    await a.shot("atlas");
    await a.click("Locate");
    await a.click("Zoom in");
    const bounds=await atlas.boundingBox();
    const pan=async()=>{
      await a.p.mouse.move(bounds.x+130,bounds.y+108);await a.p.mouse.down();
      await a.p.mouse.move(bounds.x+218,bounds.y+170,{steps:4});await a.p.mouse.up();
    };
    await pan();
    await a.dialog.getByRole("button",{name:"Locate"}).waitFor();
    await a.shot("detail");
    await a.click("Explore route map");
    await a.choose("Route","free");
    await a.choose("Ride with","friends");
    await a.click("Start ride");
    await a.dialog.locator(".al-crowd").getByText("No friends riding yet").waitFor();
    await a.dialog.locator(".al-map-tools").waitFor();
    await a.click("World");
    await a.shot("overview");
    await a.click("Locate");
    await a.dialog.locator(".al-turn").getByText(/Orchard hills/).click();
    const flat=a.dialog.locator(".al-turn button").first();
    await a.p.keyboard.press("ArrowLeft");assert.equal(await flat.getAttribute("aria-pressed"),"true");
    await a.p.keyboard.press("ArrowRight");assert.equal(await flat.getAttribute("aria-pressed"),"false");
    assert.match(await a.dialog.locator(".al-heading").innerText(),/Next · Orchard hills/);
    await a.shot("phone");
    await b.choose("Ride with","friends");
    await b.dialog.getByText("Ride together").click();
    await b.click("Start ride");
    await b.dialog.locator(".al-crowd").getByText("Maya Ellis").waitFor();
    await a.dialog.locator(".al-crowd").getByText("Alex Jones").waitFor();
    await b.shot("desktop");
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_world").get().n,2);
    const profile=a.state.puts.at(-1)?.data?.profile;
    assert.equal(profile?.heightCm,181);
    assert.equal(profile?.weight,74.5);
    assert(profile.set.includes("heightCm"));
    assert(!b.state.puts.some(p=>p.data.profile?.set.includes("heightCm")));
    await a.click("U-turn");
    await a.click("Pause");
    await b.dialog.getByText("No friends riding yet").waitFor();
    await b.click("Pause");
    await a.click("Keep for later");
    await a.dialog.waitFor({state:"hidden"});
    await a.p.locator(".rr-launch").click();
    await a.dialog.getByText(/Recovered on this device/).waitFor();
    assert.equal(await height.inputValue(),"181");
    assert.equal(await a.dialog.getByLabel("Ride with").inputValue(),"solo");
    assert.equal(await a.dialog.getByRole("combobox",{name:"Lighting"}).inputValue(),"gold");
    await a.click("Resume");
    await a.dialog.locator(".al-map-tools").waitFor();
    assert.equal(await a.dialog.locator(".al-turn").isVisible(),false,"U-turn survived recovery");
    await a.click("Pause");
    await a.click("Finish");
    await a.click("Save ride");
    await a.dialog.waitFor({state:"hidden"});
    const [file]=a.state.uploads;
    assert(file.indoor && file.sum.dist>0);
    assert.equal(file.sum.avgPwr,undefined);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_world").get().n,0);
    assert.deepEqual(errors,[]);
    console.log("PASS simultaneous riders, turn choice, join, leave, FIT save");
  }
}finally{await browser.close();sql.close();}
