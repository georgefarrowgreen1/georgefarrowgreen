// Two isolated browser contexts, two signed-in riders, one real SQLite presence store.
import {chromium,webkit} from "playwright";
import {existsSync} from "node:fs";
import assert from "node:assert/strict";
import {routeFitness,meAnswer} from "./mocks/fitnessmock.mjs";
import {serveKit,KIT} from "./roofkit/serve.mjs";
import {fixture} from "./unit/fixtures/fitness-social.mjs";
import {rideWorld,astra as eventAction} from "../../functions/_fit-social.js";
const desktop=!!process.env.ALPINE_DESKTOP;
const gpu=!!process.env.ALPINE_GPU, alex="u-kit-0001",maya="maya-internal";
const {env,sql,run}=await fixture(alex);
const names={[alex]:"Alex Jones",[maya]:"Maya Ellis"};
for(const id of [alex,maya])await run(id,"enable");
for(const [a,b] of [[alex,maya],[maya,alex]]){
  await run(a,"follow",{id:(await run(b)).me.id});
  await run(b,"approve",{id:(await run(a)).me.id});
}
// ALPINE_RENDERER=webgpu|webgl picks the 3D backend (Automatic otherwise). Headless WebGPU presents only through
// ANGLE on SwiftShader's Vulkan; with plain --use-angle=swiftshader its canvas is lost and the ride falls back to WebGL.
const renderer=process.env.ALPINE_RENDERER;
const gpuArgs=renderer==="webgl"?["--enable-unsafe-swiftshader","--use-angle=swiftshader"]:
  ["--enable-unsafe-swiftshader","--enable-unsafe-webgpu","--use-angle=vulkan","--enable-features=Vulkan","--use-vulkan=swiftshader","--ignore-gpu-blocklist"];
const browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM,args:gpu?gpuArgs:["--disable-webgl","--disable-features=WebGPU"]});
const errors=[];
// (a test's own changes to the account as the app first loads it: ASTRA_FEATURES's plan for today)
let mePatch=null;
// A Zwift Play controller, by Web Bluetooth: window.zwift.press(bytes) sends a button report.
function fakeZwift(){
  const listeners=new Set();
  window.zwift={press(bytes){const value=new DataView(Uint8Array.from(bytes).buffer);for(const f of listeners)f({target:{value}});}};
  const ch={addEventListener:(_,f)=>listeners.add(f),removeEventListener:(_,f)=>listeners.delete(f),startNotifications:async()=>{},writeValueWithoutResponse:async()=>{}};
  const device=new EventTarget();
  Object.assign(device,{id:"zwift-play-left",name:"Zwift Play"});
  device.gatt={connected:false,async connect(){this.connected=true;return this;},async getPrimaryService(){return {getCharacteristic:async()=>ch};},disconnect(){this.connected=false;}};
  Object.defineProperty(navigator,"bluetooth",{value:{async requestDevice(){return device;}}});
}
async function open(id,hub,width,theme,astra=false,acts=[],sensor){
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
  if(sensor==="zwift")await ctx.addInitScript(fakeZwift);
  else if(sensor)await ctx.addInitScript(fakeSensor,sensor);
  if(gpu&&renderer)await ctx.addInitScript(r=>localStorage.setItem("astra:renderer",r),renderer);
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
  const known=meAnswer();
  const state=await routeFitness(ctx,base,{me:{...known,acts,name:names[id],id,...(mePatch?.(known)||{})}});
  await ctx.route(base+"/api/session",r=>r.fulfill({json:{signedIn:true,user:{id,name:names[id]}}}));
  await ctx.route(base+"/api/fitness/ride-world",async r=>{
    try{
      assert.equal(r.request().headers()["x-inflite-route-owner"],id);
      const payload=r.request().postDataJSON();
      for(const key of Object.keys(payload))assert(["op","paths","volcano","s","edge","dir","speed","session","pick","course","kit","lane","standing","broadcast","scene","room","progress","gesture","style","sensor","meet","sampleMs"].includes(key));
      if(payload.sampleMs!=null){
        assert(["join","move"].includes(payload.op));
        assert(Number.isInteger(payload.sampleMs)&&payload.sampleMs>=0&&payload.sampleMs<=750);
      }
      if(payload.meet!=null)assert(Number.isInteger(payload.meet));
      if(payload.standing!=null)assert.equal(typeof payload.standing,"boolean");
      await r.fulfill({json:await rideWorld(env,id,payload)});
    }catch(e){errors.push(e.message);await r.fulfill({status:400,json:{error:e.message}});}
  });
  await ctx.route(base+"/api/fitness/astra",async r=>{
    try{
      assert.equal(r.request().headers()["x-inflite-route-owner"],id);
      await r.fulfill({json:await eventAction(env,id,r.request().postDataJSON())});
    }catch(e){errors.push(e.message);console.error(e.message);await r.fulfill({status:400,json:{error:e.message}});}
  });
  const p=await ctx.newPage();
  p.on("pageerror",e=>{errors.push(e.message);console.log(e.stack);});
  p.on("console",m=>{if(m.text().includes("3D view")||process.env.ALPINE_DEBUG)console.log(m.text().slice(0,220));});
  p.on("worker",w=>{
    if(process.env.ALPINE_DEBUG)console.log("worker",w.url());
    w.on?.("console",m=>{if(m.text().includes("3D view")||process.env.ALPINE_DEBUG)console.log("worker:",m.text().slice(0,220));});
  });
  p.setDefaultTimeout(gpu?45000:16500);
  if(hub){
    await p.goto(KIT+"/?module=/fitness/roof/fitness.js&apps=weather,fitness");
    await p.waitForFunction(()=>!!window.kit?.ready);
    await p.evaluate(()=>window.kit.F.nav.go("/fitness/"));
  } else await p.goto(base+"/");
  const dialog=p.locator("dialog.rr[open]");
  const click=name=>dialog.getByRole("button",{name,exact:true}).click();
  const choose=async(name,value)=>{
    if(name!=="Route")return dialog.getByRole("combobox",{name,exact:true}).selectOption(value);
    await click("Change route");
    const picker=p.getByRole("dialog",{name:"Choose a route"});
    const {titleOf}=await import("../../fitness/astra-deck.js");
    await picker.getByRole("searchbox",{name:"Search routes"}).fill(titleOf(value));
    await picker.locator('button[data-route="'+value+'"]').click();
  };
  await p.locator(hub?".fx-main-nav button":".tabbar button.tab:not(.side-only)").filter({hasText:"Ride"}).first().click();
  // (Fitness 12's Ride: "Record a ride" and "Astra", fitness/max-ride.js)
  if(astra)await p.locator(".mx-pad:visible").filter({hasText:"Astra"}).first().click();
  else {
  await p.locator(".mx-pad.mx-primary:visible").click().catch(async e=>{console.log(hub,(await p.locator("body").innerText()).slice(-360));throw e});
  await click("Indoor");
  await dialog.locator(".rr-alpine").click();
  }
  await dialog.locator(".al-options").waitFor();
  const shot=async title=>{
    if(process.env.ALPINE_SHOTS)await p.screenshot({path:process.env.ALPINE_SHOTS+"/"+title+".png",caret:"initial"});
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  return {p,dialog,click,choose,state,shot};
}

// Zwift controller buttons, plan-fit turns and lock-screen alerts on a ride
// mounted in the page: the controller's own bytes go through the decoder and
// press timing into the ride's button handler, which picks a junction's road;
// today's hill session marks the climb; with the page hidden, the junction
// ahead is shown as a notification (its words only).
async function controllerTurn(p){
  const result=await p.evaluate(async()=>{
    const {createWorld}=await import("/fitness/alpine.js");
    const {spawn,roads,fork}=await import("/fitness/alpine-course.js");
    const {zwiftKeys,buttonPresses,buttonMap}=await import("/fitness/ride-recorder.js");
    const {WORKOUTS}=await import("/fitness/workouts.js");
    const state=spawn("free"),ride={world:state,mode:"solo"};
    const plannedRide=WORKOUTS.find(w=>w.id==="hill-6x3");
    const world=createWorld({current:()=>true,metric:true,offline:true,profile:{},restored:{ride},plannedRide,ftp:250});
    const host=document.createElement("div");
    const shown=[],acts={pause:0,lap:0};
    let sink=null;
    const hidden=Object.getOwnPropertyDescriptor(Document.prototype,"hidden");
    const reg=navigator.serviceWorker?.getRegistration;
    try{
      world.setup(true,false);
      world.start(ride,false);
      const update=world.mount(host,{control:"free",pause(){acts.pause++;},lap(){acts.lap++;},buttons:fn=>{sink=fn;return()=>{sink=null;};}});
      state.s=roads[state.edge].length-200;
      update({});
      const roadsShown=[...host.querySelectorAll(".al-turn button.ac-road")];
      const names=roadsShown.map(b=>b.querySelector("strong").textContent);
      const plan=host.querySelector('.al-turn button[data-plan="fit"]');
      const fit={road:plan?.querySelector("strong").textContent,badge:plan?.querySelector(".ac-plan-fit")?.textContent,
        why:host.querySelector(".al-plan-why").textContent,said:plan?.getAttribute("aria-description")};
      const presses=buttonPresses(()=>buttonMap(null));
      let t=0;
      const report=bytes=>{t+=120;for(const e of presses.feed(zwiftKeys(new DataView(Uint8Array.from(bytes).buffer)),t))sink?.(e.action,e);};
      const chosen=()=>fork(state).options[fork(state).choice].name;
      const picked=()=>host.querySelector('.al-turn button[data-button="picked"] strong')?.textContent;
      const start=chosen();
      // Click −: a short press (it has a long press) steps one road left.
      report([0x37,8,1,0x10,0]);report([0x37,8,1,0x10,1]);
      const left={road:chosen(),lit:picked()};
      // Play's right pad: A takes the suggested road (the plan's).
      const right=a=>[0x07,8,0,0x10,1,0x18,1,0x20,a?0:1,0x28,1,0x30,1,0x38,1,0x40,0];
      report(right(true));report(right(false));
      const confirmed={road:chosen(),lit:picked()};
      // Y: the next camera.
      const chase=()=>JSON.stringify(state.chase);
      const camera=chase();
      report([0x07,8,0,0x10,0,0x18,1,0x20,1,0x28,1,0x30,1,0x38,1,0x40,0]);report(right(false));
      const cameraChanged=chase()!==camera;
      // Click + held: a U-turn, as the hold passes.
      const dir=state.dir;
      report([0x37,8,0,0x10,1]);
      t+=700;for(const e of presses.tick(t))sink?.(e.action,e);
      report([0x37,8,1,0x10,1]);
      const turned=state.dir===-dir;
      // Lock-screen alert while the page is hidden: the junction ahead.
      localStorage.setItem("astra:ride-alerts","on");
      Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});
      const fake={showNotification:async(title,o)=>shown.push({title,body:o.body,tag:o.tag})};
      if(navigator.serviceWorker)navigator.serviceWorker.getRegistration=async()=>fake;
      else Object.defineProperty(navigator,"serviceWorker",{configurable:true,value:{getRegistration:async()=>fake}});
      const permission=Object.getOwnPropertyDescriptor(Notification,"permission");
      Object.defineProperty(Notification,"permission",{configurable:true,get:()=>"granted"});
      state.dir=dir;state.s=roads[state.edge].length-230;
      // (the ride looks ahead once a second)
      await new Promise(r=>setTimeout(r,1100));
      update({});
      await new Promise(r=>setTimeout(r,1100));
      update({});
      await new Promise(r=>setTimeout(r,50));
      if(permission)Object.defineProperty(Notification,"permission",permission);else delete Notification.permission;
      return {names,fit,start,left,confirmed,cameraChanged,turned,shown,acts};
    }finally{
      world.stop();
      localStorage.removeItem("astra:ride-alerts");
      delete document.hidden;
      if(navigator.serviceWorker&&reg)navigator.serviceWorker.getRegistration=reg;
      else if(!reg)delete navigator.serviceWorker;
    }
  });
  assert.deepEqual(result.names,["Monte Fiamma","Opal Bay","Alba Marina","Orchard hills"]);
  assert.match(result.fit.said,/(^|\. )Plan: Climbs 199 m for your Hill repeats 6 × 3$/);
  assert.deepEqual({...result.fit,said:undefined},{road:"Monte Fiamma",badge:"Plan",why:"Plan · Climbs 199 m for your Hill repeats 6 × 3",said:undefined});
  const order=result.names,step=order[Math.max(0,order.indexOf(result.start)-1)];
  assert.deepEqual(result.left,{road:step,lit:step},"Click − takes the road to the left and lights it up");
  assert.deepEqual(result.confirmed,{road:"Monte Fiamma",lit:"Monte Fiamma"},"A takes the plan's road");
  assert(result.cameraChanged,"Y changes camera");
  assert(result.turned,"holding + turns round");
  assert.equal(result.shown.length,1,"one notification while hidden");
  assert.equal(result.shown[0].tag,"astra-ride");
  assert.match(result.shown[0].title,/^Junction in \d+ m$/);
  assert.match(result.shown[0].body,/Monte Fiamma.*\nSuggested: Monte Fiamma · Climbs 199 m/s);
  assert.doesNotMatch(JSON.stringify(result.shown),/"x"|"z"|lat|lon/);
  console.log("PASS controller buttons pick a junction's road, plan-fit badge, hidden-page junction alert");
}

// ASTRA_FEATURES=<folder>: the controller, plan and alert features in the
// real ride, with screenshots: the remap settings, a road picked by a
// controller button, the plan-fit badge and a lock-screen alert's preview.
async function featureShots(dir){
  const {mkdirSync}=await import("node:fs");
  const {ridePayload}=await import("../../functions/_fitpush.js");
  mkdirSync(dir,{recursive:true});
  mePatch=m=>({data:{...m.data,swaps:{...m.data.swaps,[m.at]:"hill-6x3"}}});
  const {p,dialog,click}=await open(alex,false,1280,"dark",true,[],"zwift");
  try{
    await p.context().grantPermissions(["notifications"]);
    await click("Devices");
    const pads=dialog.locator("details.rr-buttons");
    await pads.locator("summary").click();
    await click("Pair Zwift controller");
    await pads.getByText(/Connected: Zwift Play/).waitFor();
    // Remap: Y's long press marks a lap; kept as the ride's other options are.
    await pads.getByRole("combobox",{name:"Y · long press",exact:true}).selectOption("lap");
    assert.deepEqual(JSON.parse(await p.evaluate(()=>localStorage.getItem("astra:buttons"))),{y:["camera","lap"]});
    await pads.scrollIntoViewIfNeeded();
    await pads.screenshot({path:dir+"/remap-settings.png"});
    await p.screenshot({path:dir+"/remap-settings-page.png"});
    await click("Start ride");
    await dialog.locator(".al-load").waitFor({state:"hidden"});
    const watts=dialog.getByLabel("Simulated power in watts");
    if(await watts.count()){await watts.fill("0");await watts.press("Enter");}
    const turn=dialog.locator(".al-turn");
    await turn.waitFor();
    // The page hidden, lock-screen alerts on: the junction ahead, as a notification.
    const shown=await p.evaluate(async()=>{
      localStorage.setItem("astra:ride-alerts","on");
      const got=[];
      const fake={showNotification:async(title,o)=>got.push({title,body:o.body,tag:o.tag})};
      if(navigator.serviceWorker)navigator.serviceWorker.getRegistration=async()=>fake;
      else Object.defineProperty(navigator,"serviceWorker",{configurable:true,value:{getRegistration:async()=>fake}});
      Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});
      for(let i=0;i<40&&!got.length;i++)await new Promise(r=>setTimeout(r,150));
      delete document.hidden;
      return got;
    });
    assert.equal(shown.length,1,"one alert while hidden");
    assert.match(shown[0].title,/^Junction in \d+ m$/);
    const fit=turn.locator('button[data-plan="fit"]');
    await fit.waitFor();
    assert.equal(await fit.locator("strong").innerText(),"Monte Fiamma");
    assert.match(await turn.locator(".al-plan-why").innerText(),/Plan · Climbs 199 m for your Hill repeats 6 × 3/);
    await turn.screenshot({path:dir+"/plan-fit-badge.png"});
    await p.screenshot({path:dir+"/plan-fit-ride.png"});
    // The left pad's ◀: one road to the left, lit as it's taken.
    const pad=held=>[0x07,8,1,0x10,1,0x18,held?0:1,0x20,1,0x28,1,0x30,1,0x38,1,0x40,0];
    const before=await turn.locator('button[aria-pressed="true"] strong').innerText();
    await p.evaluate(b=>window.zwift.press(b),pad(true));
    await p.evaluate(b=>window.zwift.press(b),pad(false));
    const lit=turn.locator('button[data-button="picked"]');
    await lit.waitFor();
    const picked=await lit.locator("strong").innerText();
    assert.equal(await lit.getAttribute("aria-pressed"),"true");
    assert.notEqual(picked,before,"◀ chose another road");
    await p.screenshot({path:dir+"/chooser-button-pick.png"});
    await turn.screenshot({path:dir+"/chooser-button-pick-close.png"});
    // The right pad's A: the plan's road.
    const right=a=>[0x07,8,0,0x10,1,0x18,1,0x20,a?0:1,0x28,1,0x30,1,0x38,1,0x40,0];
    await p.evaluate(b=>window.zwift.press(b),right(true));
    await p.evaluate(b=>window.zwift.press(b),right(false));
    await turn.locator('button[data-button="picked"][data-plan="fit"][aria-pressed="true"]').waitFor();
    await p.screenshot({path:dir+"/chooser-plan-confirm.png"});
    // Z's long press is "Pause or resume": it pauses, and the same press brings the ride back.
    const z=held=>[0x07,8,0,0x10,1,0x18,held?0:1,0x20,1,0x28,1,0x30,1,0x38,1,0x40,0];
    const paused=dialog.getByText("Ride paused",{exact:true});
    await p.evaluate(b=>window.zwift.press(b),z(true));
    await paused.waitFor();
    await p.evaluate(b=>window.zwift.press(b),z(false));
    await p.evaluate(b=>window.zwift.press(b),z(true));
    await paused.waitFor({state:"hidden"});
    await dialog.getByRole("button",{name:"Pause",exact:true}).waitFor();
    await p.evaluate(b=>window.zwift.press(b),z(false));
    const push=ridePayload(shown[0]);
    const page=await p.context().newPage();
    await page.setViewportSize({width:430,height:400});
    const esc=t=>t.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
    await page.setContent(`<body style="margin:0;background:linear-gradient(160deg,#1b2b4a,#0b1220);font:15px system-ui;color:#fff;height:100vh">
      <div style="text-align:center;padding-top:26px;font-size:54px;font-weight:300">9:41</div>
      <div style="margin:22px 14px;padding:12px 14px;border-radius:18px;background:#ffffff2e;backdrop-filter:blur(18px)">
        <div style="display:flex;gap:8px;align-items:center;font-size:12px;opacity:.85"><span style="width:20px;height:20px;border-radius:5px;background:#2fd3a7;display:inline-block"></span>FITNESS · now</div>
        <div style="font-weight:700;margin-top:6px">${esc(push.title)}</div>
        <div style="margin-top:3px;line-height:1.3">${esc(push.body)}</div>
      </div>
      <div style="margin:0 14px;font:11px ui-monospace,monospace;opacity:.7">push payload: ${esc(JSON.stringify(push))}</div></body>`);
    await page.screenshot({path:dir+"/notification-preview.png"});
    console.log("notification",JSON.stringify(push));
    assert.deepEqual(errors,[]);
    console.log("PASS controller pairing and remap, button pick at a junction, plan-fit badge, lock-screen alert");
  }finally{await p.context().close();mePatch=null;}
}

// Read world positions straight from the ride vertex shader. This catches
// camera-relative wind, inverted bearings and motion in clear, calm weather.
async function checkWind(p){
  const {calm,later,east,west,half,gust,wrapped,error}=await p.evaluate(async root=>{
    const {makeProgram,vertex}=await import(root+"alpine-light.js");
    const gl=document.createElement("canvas").getContext("webgl2");
    const program=makeProgram(gl,vertex,"#version 300 es\nprecision highp float; out vec4 c; void main(){c=vec4(0.);}");
    gl.transformFeedbackVaryings(program,["point"],gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(program);gl.useProgram(program);
    const loc=k=>gl.getUniformLocation(program,k);
    gl.uniform3f(loc("right"),0,0,1);
    gl.vertexAttrib3f(1,0,1,0);
    // Canopy, short blade, root, windsock tail, tall blade and flag (mast, fly).
    const samples=new Float32Array([0,1,6, .2,1,9, 0,0,9, 1,.19,28, .53,1,9, 0,.5,48, 1,.5,48]);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,samples,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,3,gl.FLOAT,false,0,0);
    const out=gl.TRANSFORM_FEEDBACK_BUFFER;
    gl.bindBufferBase(out,0,gl.createBuffer());
    gl.bufferData(out,samples.byteLength,gl.STREAM_READ);
    gl.enable(gl.RASTERIZER_DISCARD);
    function sample(dx,strength,time,travel=0){
      gl.uniform2f(loc("windTravel"),travel,0);
      gl.uniform2f(loc("downwind"),dx,0);gl.uniform4f(loc("weather"),0,0,0,strength);
      gl.uniform1f(loc("time"),time);
      gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,samples.length/3);gl.endTransformFeedback();
      gl.getBufferSubData(out,0,samples);
      return Array.from(samples);
    }
    const result={calm:sample(1,0,1),later:sample(1,0,2),east:sample(1,1,1),
      west:sample(-1,1,1),half:sample(1,.5,1),gust:sample(1,1,1,4),
      wrapped:sample(1,1,1,128*Math.PI),error:gl.getError()};
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return result;
  },desktop?"/fitness/":"/");
  assert.equal(error,0);
  assert.deepEqual(calm,later);
  assert.deepEqual(calm.slice(0,9),Array(9).fill(0));
  for(const x of [0,3,9,12,18])assert(east[x]>0&&west[x]<0);
  assert.deepEqual(east.slice(6,9),[0,0,0]);
  assert(calm[10]<half[10]&&half[10]<east[10]&&east[9]>3);
  assert(east[12]>east[3]&&Math.abs(gust[12]-east[12])>.02,"tall stems flex more as a gust passes");
  assert.deepEqual(gust.slice(15,18),east.slice(15,18),"the hoist stays on the pole");
  assert(east[19]>calm[19]+1.2,"the free edge lifts in a strong wind");
  assert(east.every((n,i)=>Math.abs(n-wrapped[i])<.0001),"no jump at a wind travel wrap");
}

// Sample the actual fragment shader with fixed aggregate. Only the material,
// slope, light, moisture and position across the lane vary between pixels.
async function checkRoadFilm(p){
  const sample=await p.evaluate(async root=>{
    const {makeProgram,fragment}=await import(root+"alpine-light.js");
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=1;
    const gl=canvas.getContext("webgl2",{antialias:false});
    const program=makeProgram(gl,`#version 300 es
      precision highp float;
      out vec3 point,N,tint,localPos;
      out vec2 uv;
      flat out int kind;
      uniform int surface;
      uniform vec3 road;
      void main(){
        kind=surface;uv=vec2(road.x,150.);N=normalize(vec3(0.,1.,road.y));
        point=localPos=vec3(0.);tint=vec3(1.,0.,80.);
        gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
      }`,fragment.slice(0,fragment.lastIndexOf("void main"))+`
      uniform vec3 road;
      void main(){
        float worn=0.;
        if(kind==5||kind==32)asphalt(vec3(0.,-1.,0.),N,worn);
        pixel=vec4(roadMoisture(N,road.z,worn),1.);
      }`);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([148,128,128,128]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    const loc=k=>gl.getUniformLocation(program,k);
    const result=[];
    for(const [surface,x,grade=0,water=1,exposure=1,ice=0] of [
      [5,1.08],[32,-2.59],[5,3.31],[5,0],[5,1.08,.09],[5,1.08,0,0],[5,1.08,0,1,1,1],
      [16,1.08],[20,1.08],[29,1.08],[39,1.08],
      [5,1.08,0,.25],[5,1.08,0,.25,0],[5,3.7,0,.25]
    ]){
      gl.uniform1i(loc("surface"),surface);
      gl.uniform3f(loc("road"),x,grade,exposure);
      gl.uniform3f(loc("roadFilm"),water,ice,12);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const pixel=new Uint8Array(4);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      result.push([...pixel]);
    }
    if(gl.getError())throw Error("Road surface shader failed");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return result;
  },desktop?"/fitness/":"/");
  const pool=sample.map(p=>p[1]),wet=sample.map(p=>p[2]);
  assert(pool.slice(0,3).every(v=>v>150),"wet wheel ruts and gutters collect water");
  assert(pool.slice(3).every(v=>v<2),"water drains off the crown, steep roads and permeable surfaces");
  assert.equal(wet[5],0,"no water film on a dry road");
  assert(wet[11]<wet[12]&&wet[11]<wet[13],"exposed tyre tracks dry before shade and shoulders");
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
  await p.waitForFunction(()=>document.querySelector(".al-map-tools button:not(:disabled):not([aria-disabled=true])")?.getAttribute("aria-label")==="Zoom out");
  await choose("Route","free");
  const first=dialog.locator(".al-first");
  assert.equal(await first.locator(".ac-ridge").count(),4);
  assert.equal(await first.getByRole("button",{name:/^Straight, Alba Marina, 2.8 km, Flat/}).getAttribute("aria-pressed"),"true");
  await dialog.locator(".al-first button").last().click();
  assert.equal(await dialog.locator(".al-first button").last().getAttribute("aria-pressed"),"true");
}
// Put a local restored ride at a junction without waiting for an entire climb.
async function plannedTurn(p){
  const reversal=await p.evaluate(async()=>{
    const {createWorld}=await import("/fitness/alpine.js");
    const {spawn,travel}=await import("/fitness/alpine-course.js");
    const state={...spawn("lake"),s:230,speed:10},ride={world:state,mode:"solo"};
    const world=createWorld({current:()=>true,metric:true,offline:true,profile:{},restored:{ride}});
    const host=document.createElement("div");
    let coast;
    try{
      world.setup(true,false);
      world.start(ride,true);
      world.mount(host,{control:"free",pause(){},lap(){}});
      const turn=[...host.querySelectorAll("button")].find(b=>b.textContent==="U-turn");
      travel(state,2);
      Object.assign(state,{seconds:.2,metres:2,speed:10});
      turn.click();turn.click();turn.click(); // One position for this physics tick.
      coast=world.step(.1,{pwr:0,cad:0});
    }finally{world.stop();}
    return {coast,replay:ride.replay.map(([time,,s,dir,speed,metres])=>[time,s,dir,speed,metres])};
  });
  const [start,turn,after]=reversal.replay;
  assert.deepEqual(start,[0,230,1,0,0],"Resuming a ride still starts from rest");
  assert.deepEqual(turn,[.2,232,-1,10,2],"U-turns keep speed and wheel position, including repeated taps");
  assert.equal(reversal.replay.length,3);
  assert(reversal.coast>.95&&reversal.coast<1.05,"Carry 36 km/h into the first 100 ms of coasting");
  assert.equal(after[2],-1);
  assert(Math.abs(after[1]-(232-reversal.coast))<1e-6&&after[3]>9.5&&after[4]===2+reversal.coast,
    "The replay continues from the turn in the opposite direction without losing distance");
  const result=await p.evaluate(async()=>{
    const {createWorld}=await import("/fitness/alpine.js");
    const {spawn,roads,travel,fork}=await import("/fitness/alpine-course.js");
    const state=spawn("traverse"),ride={world:state,mode:"pace"};
    const world=createWorld({current:()=>true,metric:true,offline:true,profile:{},restored:{ride}});
    const host=document.createElement("div");
    try{
      world.setup(true,false);
      world.start(ride,false);
      const update=world.mount(host,{control:"free",pause(){},lap(){}});
      state.s=roads[state.edge].length-120;
      update({});
      const message=()=>host.querySelector(".al-turn-status").textContent;
      const initial=message();
      state.s+=5;
      update({});
      const quiet=initial.includes("Passo del Cervo")&&initial===message();
      const range=host.querySelector(".al-turn .al-remaining").textContent;
      const pick=()=>host.querySelector('.al-turn button[aria-pressed="true"]');
      pick().click();
      const confirmed=[state.name,ride.pack.name,state.attempt.valid];
      travel(state,121);
      update({});
      const next=fork(state).choice;
      state.s=roads[state.edge].length-120;
      update({});
      // The fixture skips a climb. Put the pace group at that fork too.
      Object.assign(ride.pack,{edge:state.edge,s:state.s});
      const exits=host.querySelectorAll(".al-turn button").length;
      document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"4",bubbles:true}));
      const regional=state.pick===3&&ride.pack.pick===3&&pick().textContent.includes("Koppenberg");
      const named=host.querySelector(".al-exit").textContent===pick().querySelector("strong").textContent;
      const changed=[state.name,state.attempt.valid];
      // An upcoming stage junction gives directions without offering a way
      // off the course. The prompt clears at the far side of the crossing.
      travel(state,125);update({});
      state.stage=0;
      state.s=roads[state.edge].length-35;
      update({});
      const heading=host.querySelector(".al-heading"),badge=heading.querySelector(".al-automatic");
      const path=fork(state);
      const guided=!badge.hidden&&host.querySelector(".al-turn").hidden&&
        heading.textContent.includes(path.options[path.choice].name)&&message().includes("35 m");
      document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"4",bubbles:true}));
      const locked=fork(state).choice===path.choice;
      travel(state,36);update({});
      const cleared=badge.hidden&&message()==="";
      return {confirmed,next,exits,regional,changed,quiet,range,named,guided,locked,cleared};
    }finally{world.stop();}
  });
  assert.deepEqual(result,{confirmed:["traverse","traverse",true],next:1,exits:4,regional:true,changed:["free",false],
    quiet:true,range:"115 m",named:true,guided:true,locked:true,cleared:true});
}
// Exercise the browser's PCM renderer, not just the target gains. Use the
// loudest control setting and a full group on a fast, wet descent.
async function checkRideSounds(p){
  const result=await p.evaluate(async()=>{
    const {rideMixer,prepareRideAudio}=await import("/fitness/alpine-desktop.js");
    const hz=44100,ctx=new OfflineAudioContext(2,hz*8,hz);
    const mixer=rideMixer(ctx,await prepareRideAudio());
    const bike={speed:11,dir:1,edge:0,s:100};
    const fast={...bike,edge:4,s:1300,speed:31,conditions:{wet:1},brake:true,crosswind:10};
    const pack=Array(20).fill(fast);
    mixer.volume(100,0);
    mixer.update(bike,{pwr:220,cad:85},[],5,1);
    mixer.update({...bike,s:420},{pwr:2000,cad:110},[],8,2);
    mixer.update(fast,{pwr:0,cad:0},pack,8,3);
    mixer.update({...fast,edge:26,s:415,conditions:{wet:.95,thunder:true}}, {pwr:352,cad:97},[],6,4);
    mixer.update({...bike,edge:30,s:14850},{cad:0,pwr:0},[],6,5);
    mixer.update({...bike,edge:31,s:415},{cad:86,pwr:236},[],7,6);
    mixer.volume(0,7);
    const pcm=await ctx.startRendering();
    return [0,1].map(channel=>{
      const x=pcm.getChannelData(channel),peak=Array(8).fill(0);
      for(let i=0;i<x.length;i++){
        const second=Math.floor(i/hz);
        if(second!==7||i>7.25*hz)peak[second]=Math.max(peak[second],Math.abs(x[i]));
      }
      return peak;
    });
  });
  for(const peak of result){
    assert.equal(peak[0],0);
    assert(peak.slice(1,7).every(v=>v>.04&&v<1),"Audible with headroom on both channels");
    assert(peak[7]<1e-5,"Mute fades to silence");
  }
}

async function desktopRide({p,dialog,shot,click}){
  const key=k=>p.keyboard.press(k);
  await checkRideSounds(p);
  const speaker=dialog.getByRole("button",{name:"Ride sounds",exact:true});
  await key("s");
  assert.equal(await speaker.getAttribute("aria-pressed"),"false");
  await speaker.click();
  assert.equal(await speaker.getAttribute("aria-pressed"),"true");
  await click("Race controls");
  const level=dialog.getByRole("slider",{name:"Ride volume"});
  await level.fill("38");
  await level.press("ArrowRight");
  assert.equal(await level.inputValue(),"39");
  await click("Race controls");
  const watts=dialog.locator(".rh-cell[data-k=power] b");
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
  await click("Display");
  assert.equal(await dialog.getByRole("slider",{name:"Ride volume"}).inputValue(),"39");
  await p.waitForFunction(()=>!document.fullscreenElement);
  await key("h");
  assert(await dialog.getByRole("button",{name:"Resume"}).isVisible());
}
// ASTRA_RECONNECT=1. The trainer browser supports saved grants, while
// the power meter browser only has the device picked for the current ride.
function fakeSensor(kind){
  const trainer=kind==="trainer";
  const device=Object.assign(new EventTarget(),{id:kind,name:"Test "+kind});
  const radio=window.radio={
    pickers:0,attempts:[],watts:trainer?null:215,
    drop(){this.droppedAt=performance.now();device.gatt.disconnect();}
  };
  device.gatt={
    connected:false,
    async connect(){
      radio.attempts.push(performance.now());
      if(radio.attempts.length===2)throw new DOMException("Out of range","NetworkError");
      if(radio.attempts.length>2){
        await new Promise(resolve=>{radio.release=resolve;});
        delete radio.release;
        radio.watts=null;
      }
      this.connected=true;
      return this;
    },
    async getPrimaryService(id){
      if(id!==(trainer?0x1826:0x1818))throw new DOMException("No other services","NotFoundError");
      return this;
    },
    async getCharacteristic(id){
      if(id!==(trainer?0x2ad2:0x2a63))throw new DOMException("Data only","NotFoundError");
      const ch=new EventTarget();
      ch.startNotifications=async()=>{
        const update=()=>{
          const w=radio.watts;
          // A turbo can wake up with speed-only FTMS reports before watts.
          if(w==null&&!trainer)return;
          const packet=w==null?[0,0,0,0]:trainer?[68,0,16,14,180,0,w,0]:[0,0,w,0];
          ch.value=new DataView(Uint8Array.from(packet).buffer);
          ch.dispatchEvent(new Event("characteristicvaluechanged"));
        };
        update();this.timer=setInterval(update,150);
      };
      return ch;
    },
    disconnect(){
      if(!this.connected)return;
      this.connected=false;
      clearInterval(this.timer);
      device.dispatchEvent(new Event("gattserverdisconnected"));
    }
  };
  radio.gatt=device.gatt;
  const bluetooth={async requestDevice(){radio.pickers++;return device;}};
  if(trainer)bluetooth.getDevices=async()=>radio.pickers?[device]:[];
  Object.defineProperty(navigator,"bluetooth",{value:bluetooth});
}
async function reconnectRide(kind,width){
  const {p,dialog,click,shot}=await open(alex,false,width,"dark",true,[],kind);
  await click("Devices");
  if(kind==="trainer")assert(!await dialog.getByRole("checkbox",{name:/approved sensors|remember.*sensors/i}).isChecked());
  const row=dialog.locator('[data-sensor="'+kind+'"]');
  const meter=dialog.locator('[data-sensor="power"]');
  const integrated=meter.getByText(/From smart trainer/i);
  await row.click();
  await row.getByText("Disconnect").waitFor();
  if(kind==="trainer"){
    // The first watts can arrive well after service discovery and pairing.
    await meter.getByText("Pair",{exact:true}).waitFor();
    assert(!await integrated.isVisible(),"Speed alone is not a power measurement");
    await p.evaluate(()=>radio.watts=215);
    await integrated.filter({hasText:"215 W"}).waitFor();
    await meter.getByText("Change",{exact:true}).waitFor();
    assert.equal(await p.evaluate(()=>radio.pickers),1,"Trainer power needs no second picker");
    await shot("trainer-power");
  }
  await click("Start ride");
  const power=dialog.locator(".rh-cell[data-k=power] b"),source=dialog.locator(".al-source");
  // Radio retries run on timers even while a software renderer is busy.
  const waitRadio=fn=>p.waitForFunction(fn,null,{polling:50,timeout:6000});
  const check=async(status,pattern,watts)=>{
    await source.locator('[role=status]').filter({hasText:pattern}).waitFor();
    assert.equal(await source.getAttribute("data-link"),status);
    assert.equal(await power.innerText(),watts);
    assert.doesNotMatch(await source.innerText(),/Live sensors|Simulated|Trainer stale/i);
    assert(await source.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"HUD sensor label fits");
    await shot(kind+"-"+status);
  };
  await power.filter({hasText:"215"}).waitFor();
  await dialog.locator(".al-load").waitFor({state:"hidden"});
  await p.evaluate(()=>radio.drop());
  await waitRadio(()=>!!radio.release);
  const delay=await p.evaluate(()=>Math.round(radio.attempts[1]-radio.droppedAt));
  assert(delay<1000,"Retry promptly on link loss");
  await check("reconnecting",kind==="trainer"?/Reconnecting trainer/i:/Reconnecting power meter/i,"—");
  // Stale age starts on the new connection, even deep into a ride.
  if(kind==="trainer")await waitRadio(()=>performance.now()-radio.droppedAt>4100);
  await p.evaluate(()=>radio.release());
  await check("waiting",/Waiting for power/i,"—");
  await p.evaluate(()=>radio.watts=231);
  await check("restored",/back|restored|reconnected/i,"231");
  if(kind==="power"){
    // A stalled stream does not fire gattserverdisconnected.
    await p.evaluate(()=>radio.watts=null);
    await source.locator('[role=status]').filter({hasText:/No power meter data|Reconnecting/i}).waitFor({timeout:6500});
    assert.equal(await power.innerText(),"—");
    await waitRadio(()=>!!radio.release);
    await p.evaluate(()=>radio.release());
    await waitRadio(()=>radio.gatt.connected);
    await p.evaluate(()=>radio.watts=174);
    await power.filter({hasText:"174"}).waitFor();
    await click("Pause");
    await click("Devices");
    await row.getByText("Disconnect").click();
    await row.getByText("Pair",{exact:true}).waitFor();
    // Allow the first and second retry deadlines to pass while paused.
    await p.waitForTimeout(1100);
  }else{
    await click("Pause");
    await click("Devices");
    await integrated.filter({hasText:"231 W"}).waitFor();
    // The trainer is the only source. Its power must disappear with it.
    await p.evaluate(()=>radio.drop());
    await row.getByText("Stop retrying").waitFor();
    await meter.getByText("Pair",{exact:true}).waitFor();
    assert(!await integrated.isVisible(),"Disconnected trainer cannot supply power");
    await waitRadio(()=>!!radio.release);
    // Pair on another row, pressed meanwhile, says why it has to wait.
    await meter.getByText("Pair",{exact:true}).click();
    await dialog.locator(".rr-note").filter({hasText:"Smart trainer is reconnecting. Try again in a moment"}).waitFor();
    // A reconnect still waiting for its trainer must not hold the ride up.
    await click("Resume");
    await source.locator('[role=status]').filter({hasText:/Reconnecting trainer/i}).waitFor();
    assert(await p.evaluate(()=>!!radio.release),"The same attempt is still waiting");
    await click("Pause");
    await dialog.getByText("Ride paused",{exact:true}).waitFor();
    // Closing the ride before a delayed connect returns must release it.
  }
  await click("Keep for later");
  await dialog.waitFor({state:"hidden"});
  if(kind==="trainer"){
    await p.evaluate(()=>radio.release());
    await waitRadio(()=>!radio.release&&!radio.gatt.connected);
  }
  assert.deepEqual(await p.evaluate(()=>[radio.pickers,radio.attempts.length,radio.gatt.connected]),[1,4,false]);
  await p.context().close();
  console.log("PASS "+kind+" automatic reconnect, first retry after "+delay+" ms, fresh telemetry, one picker, teardown");
}
// Measuring the button alone misses lines of text that spill out of a
// compressed row and cover the next route. Check the rendered text boxes.
async function checkRouteText(buttons,width){
  const overflow=await buttons.evaluateAll(nodes=>nodes.filter(button=>{
    const box=button.getBoundingClientRect();
    const walker=document.createTreeWalker(button,NodeFilter.SHOW_TEXT);
    const range=document.createRange();
    while(walker.nextNode()){
      range.selectNodeContents(walker.currentNode);
      for(const r of range.getClientRects())
        if(r.width&&r.height&&(r.top<box.top-1||r.bottom>box.bottom+1||r.left<box.left-1||r.right>box.right+1))return true;
    }
    return false;
  }).map(button=>button.dataset.route||button.innerText));
  assert.deepEqual(overflow,[],"Text fits inside each route button at "+width);
}

// Real Chromium touch dispatch through the same canvas used when WebGL is
// unavailable mid-ride. Cover the setup atlas too, including fit-level zoom.
async function mapPinchFlow(){
  for(const [width,height] of [[320,568],[390,844]]){
    const {p,dialog,choose,click,shot}=await open(alex,false,width,"dark",true);
    const session=await p.context().newCDPSession(p);
    const dispatch=(type,points=[])=>session.send("Input.dispatchTouchEvent",{type,
      touchPoints:points.map(([x,y],id)=>({x,y,id}))});
    async function pinch(map,from,to,x,y,finish="touchEnd"){
      const box=await map.boundingBox(),cx=Math.round(box.x+box.width*x),cy=Math.round(box.y+box.height*y);
      for(const d of [from,to])for(const sign of [-1,1]){
        assert(await map.evaluate((el,[x,y])=>document.elementFromPoint(x,y)===el,[cx+d*sign,cy]),"pinch on map rather than on ride controls");
      }
      await dispatch("touchStart",[[cx-from,cy],[cx+from,cy]]);
      for(let step=1;step<=4;step++){
        const d=Math.round(from+(to-from)*step/4);
        await dispatch("touchMove",[[cx-d,cy],[cx+d,cy]]);
      }
      await dispatch(finish);
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    }
    const snapshot=map=>map.evaluate(el=>el.toDataURL());
    const scale=()=>p.evaluate(()=>visualViewport.scale);
    try{
      await p.setViewportSize({width,height});
      await choose("Route","volcano");
      const atlas=dialog.locator(".al-route-atlas");
      const routeMap=atlas.locator("canvas");
      await routeMap.scrollIntoViewIfNeeded();
      const out=atlas.getByRole("button",{name:"Zoom out"});
      assert(await out.isDisabled());
      const slider=dialog.getByRole("slider",{name:"Explore elevation along the route"});
      const selected=await slider.inputValue(),fit=await snapshot(routeMap);
      await pinch(routeMap,21,58,.48,.47);
      assert(!await out.isDisabled(),"a pinch zooms from fit");
      assert.notEqual(await snapshot(routeMap),fit);
      assert.equal(await slider.inputValue(),selected,"no elevation probe after pinch");
      assert.equal(await scale(),1,"never zoom the page");
      await out.click();
      if(!await out.isDisabled())await out.click();
      assert(await out.isDisabled(),"buttons still return to fit after fractional zoom");

      await click("Start ride");
      const fallback=dialog.locator(".al-hud.al-fallback");
      await fallback.waitFor();
      // (on a phone the ride controls are a bottom sheet over the map, out from the start in automated browsers: put it away)
      await click("Close panel");
      await fallback.locator(".al-sheet").waitFor({state:"hidden"});
      const rideMap=fallback.locator("canvas.al-overview");
      const before=await snapshot(rideMap);
      if(width===390)await shot("astra-live-map-390-before-pinch");
      await pinch(rideMap,24,92,.5,.54);
      const after=await snapshot(rideMap);
      assert.notEqual(after,before,"spread zooms in on the live ride map");
      if(width===390)await shot("astra-live-map-390-after-pinch");
      const inButton=fallback.getByRole("button",{name:"Zoom in"});
      assert(!await inButton.isDisabled(),"fractional pinch below the upper bound");
      await inButton.click();
      assert(await inButton.isDisabled(),"button still reaches the upper bound");
      await pinch(rideMap,88,22,.5,.54,"touchCancel");
      assert(!await inButton.isDisabled(),"pinch in reduces map zoom");
      assert.equal(await scale(),1);
      const b=await rideMap.boundingBox(),x=Math.round(b.x+b.width*.47),y=Math.round(b.y+b.height*.55);
      const pan=await snapshot(rideMap);
      await dispatch("touchStart",[[x,y]]);
      await dispatch("touchMove",[[x+35,y+20]]);
      await dispatch("touchEnd");
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.notEqual(await snapshot(rideMap),pan,"single finger can pan after a cancelled pinch");
      await click("Ride controls");
      await click("Pause");
      console.log("PASS setup pinch, live pinch, zoom buttons, cancellation and one-finger pan at "+width);
    }finally{
      await session.detach();
      await p.context().close();
    }
  }
  assert.deepEqual(errors,[]);
}

// ASTRA_ISLAND_UI=1. The island shortcut is independent of ordinary map
// zoom, and keyboard zoom does not throw focus away at either limit.
async function islandMapUi(){
  const failures=[];
  for(const [width,height] of [[320,568],[390,844],[1440,900]]){
    const {p,dialog,choose,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    try{
      await p.setViewportSize({width,height});
      await choose("Route","volcano");
      const atlas=dialog.locator(".al-explore .al-atlas");
      const button=name=>atlas.getByRole("button",{name,exact:true});
      const guide=dialog.locator(".as-island-guide button");
      const zoomIn=button("Zoom in"),zoomOut=button("Zoom out");
      await zoomIn.click();
      await guide.scrollIntoViewIfNeeded();
      await shot("island-"+width+"-manual-zoom");
      const expectAt=(received,wanted,label)=>{
        if(received!==wanted)failures.push(width+" "+label+": expected "+wanted+", got "+received);
      };
      expectAt(await guide.innerText(),"View island","shortcut after ordinary zoom");
      // Reset the baseline so both implementations can demonstrate the bounds.
      if((await guide.innerText())!=="View island")await guide.click();
      await guide.click();
      expectAt(await guide.innerText(),"Full route","shortcut from island view");
      await zoomIn.focus();
      for(let i=0;i<4;i++)await p.keyboard.press("Enter");
      expectAt(await zoomIn.isDisabled(),true,"zoom-in bound is announced");
      expectAt(await zoomIn.evaluate(el=>document.activeElement===el),true,"zoom-in retains keyboard focus");
      await p.keyboard.press("Enter");
      expectAt(await zoomIn.isDisabled(),true,"extra zoom-in has no effect");
      await zoomOut.focus();
      for(let i=0;i<5;i++)await p.keyboard.press("Enter");
      expectAt(await zoomOut.isDisabled(),true,"zoom-out bound is announced");
      expectAt(await zoomOut.evaluate(el=>document.activeElement===el),true,"zoom-out retains keyboard focus");
      expectAt(await guide.innerText(),"View island","zooming all the way out resets shortcut");
      await guide.click();
      await button("Locate").click();
      expectAt(await guide.innerText(),"View island","locating the start leaves island view");
      await button("Fit route").click();
      expectAt(await guide.innerText(),"View island","fitting the route leaves island view");
      console.log("Checked Volcano Circuit map at "+width);
    }finally{await p.context().close();}
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
}

// ASTRA_ROUTES=1. Browse through the same entry point on touch and keyboard.
// Dismissing a picker must not lose the workout or the chosen starting point.
async function browseRoutes(){
  for(const [width,height] of [[390,844],[320,568],[1440,900]]){
    const hub=width>=1200;
    const {p,dialog,click,choose,shot}=await open(alex,hub,width,width===320?"light":"dark",true);
    await p.setViewportSize({width,height});
    const field=name=>dialog.getByRole("combobox",{name,exact:true});
    const change=dialog.getByRole("button",{name:"Change route",exact:true});
    const route=dialog.locator(".as-route-name h3");
    const picker=p.getByRole("dialog",{name:"Choose a route",exact:true});
    const search=picker.getByRole("searchbox",{name:"Search routes"});
    const choice=key=>picker.locator('button[data-route="'+key+'"]');
    const control=name=>picker.getByRole("button",{name,exact:true});
    const checkText=buttons=>checkRouteText(buttons,width);
    const rows=picker.locator("button[data-route]");
    const show=async title=>{
      await picker.waitFor();
      await shot("routes-"+width+"-"+title);
      await checkText(rows);
      assert(await picker.evaluate(root=>{
        const box=root.getBoundingClientRect();
        const fits=el=>el.scrollWidth<=el.clientWidth+1;
        return box.left>=-1&&box.right<=innerWidth+1&&box.top>=-1&&box.bottom<=innerHeight+1&&
          fits(root)&&fits(root.querySelector(".as-route-results"))&&
          [...root.querySelectorAll("button[data-route]")].every(b=>fits(b)&&b.getBoundingClientRect().height>=44);
      }),"Route list and touch targets fit at "+width);
    };
    const atlas=dialog.locator(".al-explore .al-atlas canvas");
    const hideMap=dialog.getByRole("button",{name:"Hide map",exact:true});
    const openMap=dialog.getByRole("button",{name:"Explore route map",exact:true});
    const checkMap=async(title,compact=!hub)=>{
      const size=p.viewportSize().width;
      await picker.waitFor({state:"hidden"});
      assert(await atlas.isVisible(),"Choosing a route opens its map at "+size);
      // Let ResizeObserver paint the new course. Compare coarse outlines,
      // ignoring antialiasing and scenery, to catch blank or stale maps.
      assert((await atlas.getAttribute("aria-label"))?.includes(await route.innerText()),"Name the selected course on the map");
      const {cells,span,start,pinY,point}=await atlas.evaluate(async canvas=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const {width:w,height:h}=canvas;
        const pixels=canvas.getContext("2d").getImageData(0,0,w,h).data;
        const coverage=new Set();
        let left=w,top=h,right=0,bottom=0,start=0,totalY=0,nearest=Infinity,point;
        for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){
          const i=4*(y*w+x);
          if(Math.abs(pixels[i]-84)<10&&pixels[i+1]>245&&Math.abs(pixels[i+2]-208)<10){start++;totalY+=y;}
          if(pixels[i]>235&&Math.abs(pixels[i+1]-144)<20&&Math.abs(pixels[i+2]-46)<20){
            coverage.add(Math.floor(y*16/h)*16+Math.floor(x*16/w));
            const distance=(x-w/2)**2+(y-h/2)**2;
            if(distance<nearest){
              nearest=distance;
              point={x:(x+.5)*canvas.clientWidth/w,y:(y+.5)*canvas.clientHeight/h};
            }
            left=Math.min(left,x);right=Math.max(right,x);
            top=Math.min(top,y);bottom=Math.max(bottom,y);
          }
        }
        return {cells:[...coverage].sort((a,b)=>a-b),span:Math.max(right-left,bottom-top)/Math.min(w,h),start,pinY:totalY/(h*start),point};
      });
      if(title)await shot("routes-"+width+"-map-"+title);
      assert(cells.length>=4&&span>.45,"The route is traced and fitted to the map at "+size);
      assert(start>10,"The green start pin is visible at "+size);
      assert(await dialog.locator(".al-atlas .al-map-tools button").evaluateAll(buttons=>buttons.length===3&&buttons.every(button=>{
        const r=button.getBoundingClientRect();
        return r.width>=44&&r.height>=44&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      })),"All map controls remain accessible above Start ride at "+size);
      assert(await atlas.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.left>=-1&&r.right<=innerWidth+1&&el.closest(".al-atlas").contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),"The selected map is in view without scrolling at "+size);
      if(compact)assert.equal(await hideMap.getAttribute("aria-expanded"),"true");
      return {cells,pinY,point};
    };
    await change.waitFor();
    await shot("routes-"+width+"-setup");
    assert.equal(await field("Route").count(),0,"Only one route control is exposed to assistive technology");
    await checkText(change);
    assert(await change.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.height>=44&&r.left>=0&&r.right<=innerWidth&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),"Change route is reachable at "+width);
    await change.click();
    await show("all");
    assert.equal(await choice("free").getAttribute("aria-current"),"true");
    const initial=await rows.count();
    assert(initial>1);
    // Touch scrolling loads the next page before the fallback button can
    // be tapped. Keyboard users can request it directly.
    if(hub)await control("Show more routes").press("Enter");
    else await rows.nth(initial-1).scrollIntoViewIfNeeded();
    await rows.nth(initial).waitFor();
    assert(await rows.count()>initial,"The remainder of the catalogue is reachable");
    await control("Flat").click();
    assert.equal(await control("Flat").getAttribute("aria-pressed"),"true");
    await search.fill("lake alba");
    await choice("lake").waitFor();
    assert(await choice("lake").locator("svg.as-route-profile").isVisible());
    await control("Climbs").click();
    assert(!await choice("lake").count(),"Filters and search both apply");
    await search.fill("lumiere");
    await choice("summit1").waitFor();
    assert.match(await choice("summit1").innerText(),/Col de Lumière/);
    assert.match(await choice("summit1").innerText(),/21\.6\s*km/);
    assert.match(await choice("summit1").locator(".as-route-grade").innerText(),/7\.4%/);
    await show("search");
    await search.fill("route-that-does-not-exist");
    await control("Reset filters").waitFor();
    await show("empty");
    await control("Reset filters").click();
    assert.equal(await search.inputValue(),"");
    assert.equal(await rows.count(),initial);
    await control("Close route picker").click();
    await picker.waitFor({state:"hidden"});
    assert(await change.evaluate(el=>document.activeElement===el));
    assert.equal(await dialog.locator(".as-route-name h3").innerText(),"Free ride");

    const options=dialog.locator(".as-route-options");
    await options.click();
    await choose("Direction","-1");
    await choose("Road riders","quiet");
    await choose("Meet at","29");
    await choose("Ride with","pace");
    await choose("Workout",":intervals");
    await change.press("Enter");
    await search.fill("opal bay");
    await choice("pass0").waitFor();
    await choice("pass0").press("Escape");
    await picker.waitFor({state:"hidden"});
    assert(await change.evaluate(el=>document.activeElement===el));
    assert.equal(await field("Meet at").inputValue(),"29");
    await change.click();
    await search.fill("opal bay");
    if(hub)await choice("pass0").press("Enter");
    else await choice("pass0").tap();
    await picker.waitFor({state:"hidden"});
    assert.equal(await route.innerText(),"Opal Bay");
    const bay=await checkMap("circuit");
    if(width===390){
      await click("Locate");
      await click("Fit route");
      assert.deepEqual(await checkMap(),bay,"Fit route restores the complete course");
    }
    if(!hub){
      await hideMap.click();
      assert(await atlas.isHidden());
      assert.equal(await openMap.getAttribute("aria-expanded"),"false");
      await openMap.click();
      await checkMap();
      await hideMap.click();
    }
    // Selecting the current course again should restore its map too.
    await change.press("Enter");
    await choice("pass0").press("Enter");
    await checkMap();
    assert.equal(await field("Direction").inputValue(),"-1");
    assert.equal(await field("Workout").inputValue(),":intervals");
    assert.equal(await field("Ride with").inputValue(),"pace");
    await choose("Ride with","solo");
    assert.equal(await field("Road riders").inputValue(),"quiet");
    await choose("Workout","");
    await options.click();
    await click("Add to favourites");
    await shot("routes-"+width+"-selected");
    await checkText(change);

    // A saved circuit should recall the exact direction, even after a
    // different ride was selected and its direction changed.
    await change.click();
    await search.fill("alta serra");
    await choice("serra").click();
    assert.notDeepEqual((await checkMap("pass")).cells,bay.cells,"Switching routes redraws the outline");
    await options.click();
    await choose("Direction","1");
    await change.click();
    await control("Favourites").click();
    await choice("pass0").waitFor();
    assert.equal(await rows.count(),1);
    await choice("pass0").click();
    assert.equal(await field("Direction").inputValue(),"-1");
    assert.equal(await route.innerText(),"Opal Bay");

    await change.click();
    await search.fill("lava tunnel");
    assert.equal(await rows.count(),1);
    await choice("volcano").click();
    assert.equal(await route.innerText(),"Volcano Circuit");
    const island=await checkMap("volcano");
    assert.notDeepEqual(island.cells,bay.cells,"The island road crosses the lake");
    await click("View island");
    await shot("routes-"+width+"-island");
    await click("Full route");
    assert.deepEqual((await checkMap()).cells,island.cells,"Return to the same itinerary after looking around the island");
    await change.click();
    await search.fill("Costa Aurelia");
    await choice("aurelia-coast").click();
    await picker.waitFor({state:"hidden"});
    await dialog.locator(".as-route-name h3").filter({hasText:"Costa Aurelia"}).waitFor();
    const coast=await checkMap("continent");
    await change.click();
    assert.equal(await choice("aurelia-coast").getAttribute("aria-current"),"true");
    await search.fill("lumiere");
    await choice("summit1").click();
    assert.equal(await route.innerText(),"Col de Lumière");
    const ascent=await checkMap("summit");
    assert.notDeepEqual(ascent.cells,coast.cells,"A summit replaces the continental outline");
    if(width===390){
      // Tap the painted road nearest the centre of the switchbacks.
      const elevation=dialog.getByRole("slider",{name:"Explore elevation along the route",exact:true});
      const before=await elevation.getAttribute("aria-valuetext");
      await atlas.tap({position:ascent.point});
      const fraction=await elevation.evaluate(el=>el.valueAsNumber/Number(el.max));
      assert(fraction>.4&&fraction<.6,"Tapping the middle of the climb moves its elevation reading");
      assert.notEqual(await elevation.getAttribute("aria-valuetext"),before);
      await shot("routes-"+width+"-map-probe");
      await choose("Direction","-1");
      const descent=await checkMap("reverse");
      assert(ascent.pinY>.6&&descent.pinY<.4,"Reversing Col de Lumière starts at the summit");
      await choose("Route","pass0");
      await p.setViewportSize({width:844,height:390});
      await checkMap("landscape",false);
      await p.setViewportSize({width,height});
      await checkMap();
    }
    await click("Start ride");
    await click("Pause");
    assert(!await change.count(),"A paused ride keeps its original course");
    await p.context().close();
    console.log("PASS route discovery, one-step selection, map outlines, preferences and launch at "+width);
  }
  assert.deepEqual(errors,[]);
}
// ASTRA_DESKTOP_MENUS=1. Check the actual panel geometry, including a
// compact Mac-size window. The same flow must still stack on a phone.
async function desktopMenus(){
  for(const [width,height] of [[1440,900],[900,610],[390,844]]){
    const wide=width>=880;
    const {p,dialog,click,choose,shot}=await open(alex,wide,width,width===900?"light":"dark",true);
    await p.setViewportSize({width,height});
    const body=dialog.locator(".rr-body");
    const check=async(name,left,right)=>{
      // The Garage attaches rotation controls after its first resize.
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      const [a,b]=await Promise.all([left,right].map(s=>body.locator(s).boundingBox()));
      assert(a&&b&&a.width>260&&b.width>260,name+" panels have room at "+width);
      if(wide)assert(a.x+a.width<=b.x&&a.y<b.y+b.height&&b.y<a.y+a.height,name+" in two columns at "+width);
      else assert(a.y+a.height<=b.y,name+" stacks on the phone");
      assert(await body.evaluate(el=>el.scrollWidth<=el.clientWidth+1),name+" fits at "+width);
      if(width===1440)assert(await body.evaluate(el=>el.scrollHeight<=el.clientHeight+1),name+" fits vertically");
      await shot("menu-"+width+"-"+name);
    };
    await click("Devices");
    await check("devices",wide?".as-devices":".as-ready",wide?".as-ready":".as-devices");
    await click("Display");
    await check("display",".as-display",".ax-graphics");
    await choose("Frame target","90");
    await click("Garage");
    await check("garage",".ag-hero",".ag-shop");
    await click("Display");
    assert.equal(await dialog.getByRole("combobox",{name:"Frame target"}).inputValue(),"90");
    await click("Ride");
    await click("Guided setup");
    const steps=[".al-fit",".ag-shop",".as-devices",".as-ready"];
    for(const [i,panel] of steps.entries()){
      const active=dialog.locator('.as-progress [aria-current="step"]');
      assert.equal(await active.isVisible(),wide);
      assert.equal(await active.textContent(),await dialog.locator(".as-guide h3").textContent());
      await check("guide-"+i,i===1?".ag-hero":".as-guide",panel);
      if(i<3)await click("Next");
    }
    await click("Back");
    assert(await dialog.locator(".as-devices").isVisible());
    if(width===1440){
      await click("Back");
      await click("Back");
      await click("Skip guide");
      await choose("Ride with","race");
      await click("Start ride");
      await dialog.locator(".al-load").waitFor({state:"hidden"});
      const drawer=dialog.locator(".al-buttons button[aria-expanded]");
      // The roster's rows sit in the list's first section (its heading, then one row a rider).
      await p.waitForFunction(()=>document.querySelector(".al-crowd>section")?.childElementCount>=8);
      await drawer.click();
      await p.waitForFunction(()=>{
        const list=document.querySelector(".al-crowd"),panel=document.querySelector(".al-racing");
        return !panel.hidden&&panel.offsetWidth>480&&list.firstElementChild.childElementCount>=3&&
          getComputedStyle(list).visibility==="visible"&&list.getBoundingClientRect().bottom<=panel.getBoundingClientRect().top;
      });
      await shot("menu-1440-peloton");
      await drawer.click();
      await p.waitForFunction(()=>document.querySelector(".al-crowd>section")?.childElementCount>=8);
    }
    await p.context().close();
  }
  assert.deepEqual(errors,[]);
  console.log("PASS desktop and compact setup, kit preview, devices, graphics, guided steps and stacked phone controls");
}

// The countdown's own lookup at Go is the first request sent once its number reads "…". Mark it in the
// page, where it is sent: reading the page back from the answering side, against a deadline, misses
// it on a busy machine, and the join then takes the setup list's row.
const markLookup=p=>p.evaluate(()=>{
  const send=window.fetch,marked=new WeakSet();
  window.fetch=(url,init)=>{
    const number=document.querySelector(".as-join-number");
    if(number?.textContent==="…"&&!marked.has(number)&&String(url).endsWith("/api/fitness/ride-world")){
      marked.add(number);
      init={...init,headers:{...init.headers,"X-Test-Lookup":"1"}};
    }
    return send(url,init);
  };
});
const atGo=r=>r.request().headers()["x-test-lookup"]==="1";

// ASTRA_JOIN_COUNTDOWN=1. Reuse the normal ride-world route with synthetic
// responses; prove placement uses the response at Go rather than setup.
async function joinCountdownFlow(){
  await Promise.all([[320,568],[390,844],[1440,900]].map(async ([width,height])=>{
    const {p,dialog,click,choose,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    const joins=[];
    let polls=0,found=0;
    const member={id:"fixture-join-a",name:"Maya Test",edge:0,s:120,dir:1,pick:0,speed:7,lane:1.3};
    const rolling={...member,edge:4,s:740,dir:-1,pick:0,speed:9,lane:2.3};
    await markLookup(p);
    await p.route("**/api/fitness/ride-world",async r=>{
      const req=r.request().postDataJSON();
      const now=Date.now()+ ++polls;
      if(req.op==="list"){
        const go=atGo(r);
        if(go)found++;
        const row=go?rolling:member;
        return r.fulfill({json:{now,riders:[{...row,updated:go&&width===320?now-8000:now},
          {id:"fixture-join-b",name:"Alex Test",edge:2,s:150,dir:1,pick:0,speed:0,updated:now}]}});
      }
      if(req.op==="join")joins.push(req);
      const peers=["join","move"].includes(req.op)?[{...rolling,updated:now}]:[];
      return r.fulfill({json:{now,session:"fixture-friend-join",riders:peers}});
    });
    try{
      await p.setViewportSize({width,height});
      await choose("Ride with","friends");
      const friend=dialog.getByRole("button",{name:/^Maya Test/});
      await friend.getByText(/Cycling now/).waitFor();
      await dialog.getByRole("button",{name:/^Alex Test/}).getByText(/Live · stopped/).waitFor();
      await friend.click();
      await shot("join-"+width+"-live-roster");
      const countdown=p.getByRole("dialog",{name:"Join Maya Test"});
      if(width===390){
        await click("Start ride");
        await countdown.waitFor();
        await p.keyboard.press("Escape");
        await countdown.waitFor({state:"detached"});
        assert.equal(joins.length,0,"cancel must not publish an actual join");
        await dialog.getByRole("heading",{name:"Set up ride",exact:true}).waitFor();
      }
      await click("Start ride");
      await countdown.waitFor();
      assert.equal(await countdown.getByRole("button",{name:"Cancel join"}).evaluate(b=>document.activeElement===b),true);
      assert.equal(joins.length,0,"no ride is published before Go");
      if(process.env.ALPINE_SHOTS)await p.screenshot({path:process.env.ALPINE_SHOTS+"/join-"+width+"-countdown.png"});
      await countdown.getByText("4",{exact:true}).waitFor();
      if(width===320){
        await dialog.getByText(/Couldn’t join at a fresh position/).waitFor();
        assert.equal(joins.length,0,"stale rider cannot trigger a join or a solo ride");
        await dialog.getByRole("heading",{name:"Set up ride",exact:true}).waitFor();
      }else{
        await dialog.locator('.rr-body[data-phase="recording"]').waitFor();
        assert.equal(joins.length,1);
        assert.equal(joins[0].edge,rolling.edge);
        assert.equal(joins[0].dir,rolling.dir);
        assert.equal(joins[0].speed,rolling.speed);
        assert(Math.abs(joins[0].s-rolling.s)<3,"start at the fresh virtual position");
        assert(joins[0].lane<1,"start in a different lane");
        await dialog.locator(".al-load").waitFor({state:"hidden"});
        await shot("join-"+width+"-alongside");
      }
      assert(found>=1,"perform a fresh roster read at Go");
      console.log("PASS friend join at "+width);
    }finally{await p.context().close();}
  }));
  assert.deepEqual(errors,[]);
}

// Synthetic friend speeds up at Go, then leaves a bigger gap. The rider
// must opt into the roll-in, and a cancelled rejoin never changes position.
async function friendRegroupFlow(){
  await Promise.all([320,390,1440].map(async width=>{
    const {p,dialog,click,choose,shot}=await open(alex,width>=1200,width,"dark",true);
    const posts=[];
    let seq=0,fetches=0,drop=false,stale=false;
    const member={id:"social-fixture",name:"Maya Test",edge:4,s:1050,dir:-1,pick:0,speed:7,lane:2.3};
    const relocated={...member,edge:2,s:415,dir:1,speed:11};
    await markLookup(p);
    await p.route("**/api/fitness/ride-world",async r=>{
      const req=r.request().postDataJSON(),now=Date.now()+ ++seq;
      if(req.op==="list"){
        const go=atGo(r);
        if(go)fetches++;
        const row=go?(fetches>1?relocated:{...member,speed:9}):member;
        return r.fulfill({json:{now,riders:[{...row,updated:go&&fetches>1&&stale?now-8000:now}]}});
      }
      if(req.op==="join"||req.op==="move")posts.push(req);
      const row=posts.at(-1);
      const peer=row?.edge===2?relocated:{...member,s:(row?.s??1050)-(drop?50:7),speed:13};
      return r.fulfill({json:{now,session:"fixture-friend-roll",riders:[{...peer,updated:now}]}});
    });
    try{
      await p.setViewportSize({width,height:width===320?568:width===390?844:900});
      await choose("Ride with","friends");
      await dialog.getByRole("button",{name:/^Maya Test/}).click();
      const opt=dialog.getByRole("checkbox",{name:"10-second roll-in assist"});
      assert.equal(await opt.isChecked(),false);
      if(width!==320)await opt.check();
      await click("Start ride");
      await dialog.locator('.rr-body[data-phase="recording"]').waitFor();
      await dialog.locator(".al-load").waitFor({state:"hidden"});
      const roll=dialog.getByText("Roll-in assist active",{exact:true});
      await roll.waitFor({state:width===320?"hidden":"visible"});
      if(width!==320)await shot("roll-in-"+width);
      assert.equal(posts[0].speed,9);
      if(width!==320){
        for(let i=0;i<32&&!posts.some(r=>r.op==="move"&&r.speed>9.3);i++)await p.waitForTimeout(140);
        assert(posts.some(r=>r.op==="move"&&r.speed>9.3),"virtual speed responds to the friend's acceleration: "+JSON.stringify(posts.map(r=>[r.op,r.s,r.speed])));
        if(width===390)await roll.waitFor({state:"hidden",timeout:13000});
      }
      const rejoin=dialog.getByRole("button",{name:"Rejoin",exact:true});
      drop=true;
      await rejoin.waitFor();
      await shot("regroup-"+width);
      const confirm=p.getByRole("dialog",{name:"Rejoin Maya Test"});
      if(width!==1440){
        await rejoin.click();
        await confirm.waitFor();
        await p.keyboard.press("Escape");
        await confirm.waitFor({state:"detached"});
        assert.equal(fetches,1);
        assert(posts.every(r=>r.edge===4));
      }
      stale=width===320;
      await rejoin.click();
      await confirm.waitFor();
      await shot("regroup-countdown-"+width);
      await confirm.waitFor({state:"detached"});
      if(stale){
        await dialog.getByText(/Couldn’t rejoin at a fresh position/).waitFor();
        assert(posts.every(r=>r.edge===4));
      }else{
        for(let i=0;i<24&&!posts.some(r=>r.edge===2);i++)await p.waitForTimeout(250);
        const landed=posts.find(r=>r.edge===2);
        assert(landed&&landed.op==="move"&&landed.dir===1&&Math.abs(landed.s-415)<40);
        assert.equal(posts.filter(r=>r.op==="join").length,1);
        if(width===390)await shot("regroup-alongside-"+width);
      }
      await dialog.locator('.rr-body[data-phase="recording"]').waitFor();
      console.log("PASS assisted join and regroup at "+width);
    }finally{await p.context().close();}
  }));
  assert.deepEqual(errors,[]);
}

// Course-qualified presence: speed comes from the last measured packet,
// not the coast-to-zero prediction. Pins are rendered on the route canvas.
async function friendMapFlow(){
  await Promise.all([[320,568],[390,844],[1440,900]].map(async ([width,height])=>{
    const {p,dialog,choose,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    const now=()=>Date.now();
    let polls=0,held,operations=[];
    await p.route("**/api/fitness/ride-world",r=>{
      const body=r.request().postDataJSON();
      operations.push(body.op);
      const t=now()+ ++polls;
      held??=t-8000;
      return r.fulfill({json:{now:t,riders:[
        {id:"maya-map",name:"Maya Test",edge:0,s:132+polls*12,dir:1,pick:0,speed:10,updated:t},
        {id:"alex-map",name:"Alex Test",edge:0,s:244,dir:-1,pick:0,speed:0,updated:t},
        {id:"sam-map",name:"Sam Test",edge:0,s:380,dir:1,pick:0,speed:8,updated:held}
      ]}});
    });
    try{
      await p.setViewportSize({width,height});
      await choose("Ride with","friends");
      const maya=dialog.getByRole("button",{name:/^Maya Test/});
      const alex=dialog.getByRole("button",{name:/^Alex Test/});
      const sam=dialog.getByRole("button",{name:/^Sam Test/});
      await maya.getByText(/Cycling now/).waitFor();
      await maya.getByText(/36\.0 km\/h · [A-Z][a-z]+bound · \d+ m ahead of start/).waitFor();
      await alex.getByText(/Live · stopped/).waitFor();
      assert.match(await alex.innerText(),/0\.0 km\/h · [A-Z][a-z]+bound/);
      assert.doesNotMatch(await alex.innerText(),/ahead of start|behind start/);
      await sam.getByText(/Signal stale/).waitFor();
      assert.match(await sam.innerText(),/Last reported 28\.8 km\/h/);
      assert.match(await sam.innerText(),/Updated [89]s ago/);
      await maya.click();
      await maya.evaluate(el=>el.scrollIntoView({block:"start"}));
      await shot("friends-"+width+"-roster");
      const locate=dialog.getByRole("button",{name:"Locate friend on map",exact:true});
      await locate.click();
      const map=dialog.locator(".al-atlas canvas");
      await map.waitFor();
      assert.match(await map.getAttribute("aria-description"),/Numbered markers show live friends/);
      assert(await map.evaluate(canvas=>{
        const {data}=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height);
        for(let i=0;i<data.length;i+=4)if(data[i]===167&&data[i+1]===232&&data[i+2]===255)return true;
        return false;
      }),"selected rider pin drawn into real route canvas");
      await shot("friends-"+width+"-map");
      await maya.focus();
      const id=await maya.elementHandle();
      const gap=await maya.getByText(/ahead of start/).textContent();
      await p.waitForFunction(previous=>document.querySelector(".as-friend-list button[aria-pressed=true]")?.textContent.includes(previous)===false,gap);
      assert(await id.evaluate(el=>el.isConnected&&el===document.activeElement));
      assert(operations.every(op=>op==="list"));
    }finally{await p.context().close();}
  }));
  assert.deepEqual(errors,[]);
  console.log("PASS true route-map pins, live pace, stale, opposite travel and stable focus at 320, 390, 1440");
}

// ASTRA_FRIEND_FOCUS=1. Live packets may move or remove test riders but
// must not interrupt the rider's keyboard navigation or change their choice.
async function friendListFocus(){
  const reports=await Promise.all([[320,568],[390,844],[1440,900]].map(async ([width,height])=>{
    const {p,dialog,choose,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    const bad=[];
    const check=(ok,label)=>{if(!ok)bad.push(width+" "+label);};
    const road=(await import("../../fitness/alpine-course.js")).roads[1].name;
    const alpha={id:"synthetic-a11fa",name:"Alex Test",edge:0,s:100,dir:1,pick:0,speed:3};
    const beta={id:"synthetic-b11fa",name:"Maya Test",edge:0,s:130,dir:1,pick:0,speed:3};
    let riders=[alpha,beta],sample=0;
    const endpoint="**/api/fitness/ride-world";
    await p.route(endpoint,async route=>{
      if(route.request().postDataJSON().op!=="list")return route.fallback();
      const now=1700000000000+ ++sample*5500;
      await route.fulfill({json:{now,riders:riders.map(r=>({...r,updated:now,s:r.s+sample}))}});
    });
    const refresh=async(it)=>{
      const after=p.waitForResponse(r=>r.url().endsWith("/api/fitness/ride-world")&&r.request().postDataJSON().op==="list");
      if(it)riders=it;
      await (await after).finished();
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    };
    try{
      await p.setViewportSize({width,height});
      await choose("Ride with","friends");
      const friendAlex=dialog.getByRole("button",{name:/^Alex Test/});
      const maya=dialog.getByRole("button",{name:/^Maya Test/});
      const mode=dialog.getByRole("combobox",{name:"Ride with"});
      const start=dialog.getByRole("button",{name:"Start ride",exact:true});
      const pressed=loc=>loc.evaluate(el=>document.activeElement===el);
      await friendAlex.waitFor();
      await friendAlex.press("Enter");
      check(await pressed(friendAlex),"choosing a friend keeps focus");
      assert.equal(await friendAlex.getAttribute("aria-pressed"),"true");
      await friendAlex.focus();
      const identity=await friendAlex.elementHandle();
      await refresh();
      check(await identity.evaluate(el=>el.isConnected&&document.activeElement===el),"identical displayed roster leaves the same focused button mounted");
      assert.equal(await friendAlex.getAttribute("aria-pressed"),"true");
      await friendAlex.focus();
      await refresh([beta,{...alpha,edge:1}]);
      await friendAlex.filter({hasText:road}).waitFor();
      check(await pressed(friendAlex),"road or order changes keep focus on the same friend");
      assert.equal(await friendAlex.getAttribute("aria-pressed"),"true");
      await shot("friend-refresh-"+width);
      await friendAlex.focus();
      await refresh([beta]);
      await friendAlex.waitFor({state:"detached"});
      check(await pressed(mode),"departing focused rider sends focus to Ride with");
      assert.equal(await maya.getAttribute("aria-pressed"),"false");
      assert.equal(await dialog.getByText(/Start ride begins a 5-second countdown/).count(),0);
      await start.focus();
      await refresh([]);
      await dialog.getByText("No friends riding yet",{exact:true}).waitFor();
      check(await pressed(start),"refresh does not steal focus from Start ride");
    }finally{await p.context().close();}
    return bad;
  }));
  assert.deepEqual(errors,[]);
  assert.deepEqual(reports.flat(),[]);
  console.log("PASS live friend list preserves focus and selection on phone and desktop");
}

// ASTRA_REMOVE_PLAN_FOCUS=1. Removing a plan keeps the selected route
// but takes away the Remove button; return keyboard focus to a useful control.
async function removePlanFocus(){
  const failures=[];
  for(const [width,height] of [[320,568],[390,844],[1440,900]]){
    const {p,dialog,click,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    try{
      await p.setViewportSize({width,height});
      const change=dialog.getByRole("button",{name:"Change route",exact:true});
      await click("Change route");
      await p.getByRole("button",{name:"Plan by time",exact:true}).click();
      const first=p.locator(".as-timed-option[data-recommended=true]").first();
      const course=await first.locator("strong").first().innerText();
      await first.click();
      await dialog.getByRole("button",{name:"Remove time plan",exact:true}).press("Enter");
      assert.equal(await dialog.locator(".as-time-summary").count(),0);
      assert.equal(await dialog.locator(".as-route-name h3").innerText(),course);
      if(!await change.evaluate(el=>document.activeElement===el))failures.push(width+" lost focus after removing a time plan");
      await shot("removed-plan-"+width);
    }finally{await p.context().close();}
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
  console.log("PASS plan removal preserves the route and returns focus on phone and desktop");
}

// ASTRA_KIT_FOCUS=1. Saving and wearing a kit should not send keyboard
// users back to the top or close their current Garage drawer.
async function savedKitFocus(){
  const failures=[];
  for(const [width,height] of [[320,568],[390,844],[1440,900]]){
    const {p,dialog,click,choose,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    try{
      await p.setViewportSize({width,height});
      await click("Garage");
      const summary=dialog.locator("summary").filter({hasText:"Saved kits"});
      const list=dialog.locator(".ag-locker");
      const slot=n=>list.locator(":scope > div").nth(n-1);
      const action=n=>slot(n).getByRole("button",{name:/^(Save to slot|Replace kit) /});
      const check=(value,reason)=>{if(!value)failures.push(width+" "+reason);};
      await summary.click();
      await choose("Jersey","2");
      await action(1).press("Enter");
      await dialog.getByText("Kit 1 saved",{exact:true}).waitFor();
      check(await action(1).evaluate(el=>document.activeElement===el),"focus stays on the saved slot");
      check(await action(1).getAttribute("aria-label")==="Replace kit 1","replacement names the action");
      await shot("kits-save-"+width);
      await list.evaluate(el=>{
        el.children[1].querySelector("button").click();
        el.children[2].querySelector("button").focus();
      });
      await dialog.getByText("Kit 2 saved",{exact:true}).waitFor();
      check(await action(3).evaluate(el=>document.activeElement===el),"saving another row does not steal focus");
      await choose("Jersey","0");
      const wear=slot(1).locator('[aria-label="Wear kit 1"]');
      await wear.press("Enter");
      check(await list.evaluate(el=>el.closest("details").open),"wear keeps the Saved kits drawer open");
      check(await wear.evaluate(el=>document.activeElement===el),"wear keeps focus on that kit");
      assert.equal(await dialog.getByRole("combobox",{name:"Jersey",exact:true}).inputValue(),"2");
      await shot("kits-wear-"+width);
    }finally{await p.context().close();}
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
  console.log("PASS Saved kits actions and focus on phone and desktop");
}

// ASTRA_PLANNER_FIT=1. Present time-budget matches before overruns without
// changing the timing model, the recommendation or the available rides.
async function plannerFit(){
  const failures=[];
  for(const [width,height] of [[320,568],[390,844],[1440,900]]){
    const {p,click,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    try{
      await p.setViewportSize({width,height});
      const picker=p.getByRole("dialog",{name:"Plan by time",exact:true});
      await click("Change route");
      await p.getByRole("button",{name:"Plan by time",exact:true}).click();
      const time=picker.locator(".as-duration"),effort=picker.locator(".as-effort");
      const options=picker.locator(".as-timed-option");
      const rows=()=>options.evaluateAll(nodes=>nodes.map(n=>({
        id:n.dataset.route,grade:n.dataset.margin,best:n.dataset.recommended,
        minutes:parseInt(n.querySelector("span:last-child strong").textContent),
        label:n.querySelector("span:last-child small").textContent
      })));
      const expectAt=(ok,label)=>{if(!ok)failures.push(width+" "+label);};
      await time.selectOption("75");
      await effort.selectOption("175");
      const mixed=await rows(),safe=mixed.filter(r=>r.grade==="fit"),tight=mixed.filter(r=>r.grade==="tight"),over=mixed.filter(r=>r.grade==="over");
      assert(safe.length&&tight.length&&over.length,"Fixture covers all three timing categories");
      expectAt(mixed[0].id==="volcano"&&mixed.filter(r=>r.best==="true").length===1,"same best-fit route");
      expectAt(mixed.every((r,i)=>r===[...safe,...tight,...over][i]),"fits with buffer, then tight fits, then overruns");
      expectAt(tight.every(r=>r.label===(r.minutes===75?"No buffer":(75-r.minutes)+" min spare")),"exact margin for tight fits");
      expectAt(over.every(r=>r.label===(r.minutes-75)+" min over"),"exact margin for overruns");
      expectAt((await picker.locator(".as-time-note [role=status]").innerText())===safe.length+" with 5+ min spare","summary states its five-minute threshold");
      await checkRouteText(options,width);
      await shot("time-fit-"+width);
      await time.selectOption("30");await effort.selectOption("75");
      const none=await rows();
      expectAt(none.length>0&&none.every(r=>r.grade==="over"&&r.best==="false"),"all-over options remain available without a recommendation");
      expectAt((await picker.locator(".as-time-note [role=status]").innerText())==="No routes fit","all-over state is explicit");
    }finally{await p.context().close();}
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
  console.log("PASS fit order, margin labels and no-fit status at phone and desktop widths");
}

// ASTRA_PLANNER_NAV=1. Back from time suggestions without losing the
// current route search, and leave focus on the control that opened the view.
async function plannerNavigation(){
  const failures=[];
  for(const [width,height] of [[320,568],[390,844],[1440,900]]){
    const {p,dialog,click,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    try{
      await p.setViewportSize({width,height});
      const picker=p.locator("dialog.as-route-browser[open]");
      const button=name=>picker.getByRole("button",{name,exact:true});
      const search=picker.getByRole("searchbox",{name:"Search routes"});
      const time=picker.locator(".as-duration"),effort=picker.locator(".as-effort");
      const plan=button("Plan by time");
      const expectAt=(got,wanted,label)=>{
        if(got!==wanted)failures.push(width+" "+label+": expected "+wanted+", got "+got);
      };
      const openSearch=async()=>{
        await click("Change route");
        await button("Climbs").click();
        await search.fill("lumiere");
        await picker.locator('button[data-route="summit1"]').waitFor();
      };
      await openSearch();
      await plan.press("Enter");
      await time.selectOption("75");
      await effort.selectOption("175");
      expectAt(await p.getByRole("dialog",{name:"Plan by time",exact:true}).count(),1,"accessible planner title");
      await shot("planner-"+width);
      expectAt(await button("Back to routes").count(),1,"clear back label");
      await time.press("Escape");
      expectAt(await picker.isVisible(),true,"Escape goes back rather than closing the picker");
      if(await picker.isVisible()){
        expectAt(await search.inputValue(),"lumiere","search survives Escape");
        expectAt(await button("Climbs").getAttribute("aria-pressed"),"true","filter survives Escape");
        expectAt(await plan.evaluate(el=>document.activeElement===el),true,"focus returns to Plan by time");
      }else await openSearch();
      await plan.click();
      await time.selectOption("90");
      await effort.selectOption("225");
      await picker.getByRole("button",{name:/^(All routes|Back to routes)$/}).click();
      expectAt(await search.inputValue(),"lumiere","search survives the back button");
      expectAt(await button("Climbs").getAttribute("aria-pressed"),"true","filter survives the back button");
      await plan.click();
      expectAt(await time.inputValue(),"90","planner keeps duration on return");
      expectAt(await effort.inputValue(),"225","planner keeps power on return");
      await picker.dispatchEvent("cancel",{cancelable:true});
      expectAt(await picker.isVisible(),true,"native dismissal backs out one level");
      if(await picker.isVisible())await plan.click();
      else {await openSearch();await plan.click();}
      await button("Close route picker").click();
      expectAt(await picker.isVisible(),false,"close button still dismisses the picker");
      expectAt(await dialog.getByRole("button",{name:"Change route",exact:true}).evaluate(el=>document.activeElement===el),true,"closing restores Change route focus");
      console.log("Checked time planner navigation at "+width);
    }finally{await p.context().close();}
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failures,[]);
}

// ASTRA_PLANNER=1. Choose a real road by time, ride it, recover the draft,
// then go back the way we came. No sensor or private route is required.
async function planByTime(){
  for(const [width,height] of [[390,844],[320,568],[1440,900]]){
    const hub=width>=1200;
    const {p,dialog,click,shot,state}=await open(alex,hub,width,width===320?"light":"dark",true);
    await p.setViewportSize({width,height});
    // Match Chromium's --disable-webgl fallback in headless WebKit. Explicit
    // ALPINE_GPU runs still exercise the 3D world on both browsers.
    if(process.env.WEBKIT&&!gpu)await p.evaluate(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){
        return kind==="webgl2"?null:get.call(this,kind,...args);
      };
    });
    const picker=p.locator("dialog.as-route-browser[open]");
    const plan=picker.getByRole("button",{name:"Plan by time",exact:true});
    const time=picker.locator(".as-duration"),effort=picker.locator(".as-effort");
    const options=picker.locator(".as-timed-options .as-timed-option");
    const coast=picker.locator('.as-timed-option[data-route="region4"]');
    const best=picker.locator('.as-timed-option[data-recommended="true"]');
    const summary=dialog.locator(".as-time-summary");
    const hud=dialog.locator(".al-home-time");
    const check=async(el,title)=>{
      await el.waitFor();
      assert(await el.evaluate(n=>{
        const box=n.getBoundingClientRect();
        return box.left>=-1&&box.right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+1&&
          !/NaN|Infinity|undefined/.test(n.innerText);
      }),title+" fits at "+width);
      await shot("planner-"+width+"-"+title);
    };
    await click("Change route");
    if(hub)await plan.press("Enter");
    else await plan.tap();
    await time.selectOption("60");
    await effort.selectOption("150");
    const slow=await coast.innerText();
    await effort.selectOption("200");
    const estimated=await coast.innerText();
    assert.match(estimated,/Corniche d’Azur/);
    assert.match(estimated,/\d+\s*min/);
    assert.notEqual(estimated,slow,"Changing power updates the coastal estimate");
    await best.waitFor();
    const short=await best.getAttribute("data-route");
    await time.selectOption("120");
    assert.notEqual(await best.getAttribute("data-route"),short,"A longer ride opens up new roads");
    await time.selectOption("60");
    assert.equal(await best.getAttribute("data-route"),short);
    await check(picker,"options");
    await checkRouteText(options,width);
    assert(await options.evaluateAll(rows=>rows.length>=2&&rows.every(r=>
      r.getBoundingClientRect().height>=44&&r.scrollWidth<=r.clientWidth+1
    )),"All time suggestions fit and are tappable at "+width);
    if(width===390){
      await p.setViewportSize({width:844,height:390});
      await check(picker,"landscape");
      await checkRouteText(options,844);
      await p.setViewportSize({width,height});
    }
    if(hub)await coast.press("Enter");
    else await coast.tap();
    await picker.waitFor({state:"hidden"});
    assert.equal(await dialog.locator(".as-route-name h3").innerText(),"Corniche d’Azur");
    const map=dialog.locator(".al-explore .al-atlas");
    await map.locator(".al-distance-scale").filter({hasText:/\d/}).waitFor();
    assert.match(await map.locator("canvas").getAttribute("aria-label"),/Corniche d’Azur/);
    await check(summary,"map");
    assert.match(await summary.innerText(),/60\s*min.*200\s*W/);
    await checkRouteText(summary.locator("span"),width);
    const clear=await summary.evaluate(el=>{
      const banner=el.closest(".al-course").querySelector(".al-tour");
      const shade=getComputedStyle(banner,"::after");
      return shade.content==="none"||banner.getBoundingClientRect().bottom-parseFloat(shade.bottom)<=el.getBoundingClientRect().top+.5;
    });
    assert(clear,"The route title shade ends before the return card at "+width);
    await click("Start ride");
    await dialog.locator(".al-load").waitFor({state:"hidden"});
    const checkTime=async title=>{
      await check(hud,title);
      const blocked=await hud.evaluate(el=>{
        const top=el.closest(".al-top").getBoundingClientRect();
        const others=el.closest(".al-hud").querySelectorAll(".al-map,.al-sensors,.al-crowd,.al-target,.al-map-tools");
        return [...others].filter(n=>{
          const r=n.getBoundingClientRect();
          return r.width&&r.height&&Math.min(top.right,r.right)>Math.max(top.left,r.left)+1&&
            Math.min(top.bottom,r.bottom)>Math.max(top.top,r.top)+1;
        }).map(n=>n.className);
      });
      assert.deepEqual(blocked,[],"Return clock clears ride controls at "+p.viewportSize().width);
    };
    await checkTime("ride");
    assert.match(await hud.innerText(),/\d+\s*min/);
    if(width===390){
      await p.setViewportSize({width:844,height:390});
      await checkTime("landscape-ride");
      await p.setViewportSize({width,height});
    }
    await click("Pause");
    if(width===390){
      await click("Keep for later");
      await dialog.waitFor({state:"hidden"});
      await p.locator(".mx-pad.mx-primary:visible").click();
      await dialog.getByText(/Recovered on this device/).waitFor();
    }
    await click("Resume");
    await dialog.locator(".al-load").waitFor({state:"hidden"});
    await hud.waitFor();
    assert.match(await hud.innerText(),/\d+\s*min/);
    await p.waitForFunction(()=>parseFloat(document.querySelector(".rh-cell[data-k=speed] b")?.textContent)>4);
    await click("U-turn");
    await hud.filter({hasText:/~1 min|Back at start/}).waitFor();
    await checkTime("return");
    await click("Pause");
    await click("Finish");
    const result=dialog.locator(".as-time-result");
    await check(result,"finish");
    assert.match(await result.innerText(),/Corniche d’Azur.*60\s*min/);
    assert.match(await result.innerText(),/U-turn/);
    await click("Save ride");
    await dialog.waitFor({state:"hidden"});
    assert.equal(state.uploads.length,1);
    assert(!/homeGuide|homePlan/.test(JSON.stringify(state.uploads[0])),"Planning data stays off the saved activity");
    await p.context().close();
    console.log("PASS route timing, ride guidance, resume, U-turn and save at "+width);
  }
  assert.deepEqual(errors,[]);
}
// Keep the default ride one tap away. Secondary choices must survive the
// full studio redraw triggered by changing direction or choosing a workout.
async function setupFlow(){
  for(const width of [320,390,1320]){
    const {p,dialog,click,choose,shot}=await open(alex,width>=1200,width,width===320?"light":"dark",true);
    if(width===320)await p.setViewportSize({width,height:568});
    const field=name=>dialog.getByRole("combobox",{name,exact:true});
    const button=name=>dialog.getByRole("button",{name,exact:true});
    const options=dialog.locator(".as-route-options");
    const routes=dialog.locator(".as-explore-earth");
    const challenges=dialog.locator(".as-challenges");
    for(const control of [options,routes,challenges]){
      await control.waitFor();
      assert.equal(await control.getAttribute("aria-expanded"),"false");
      assert(await control.evaluate(b=>document.getElementById(b.getAttribute("aria-controls"))?.hidden));
    }
    assert.equal(await dialog.locator(".as-route-name h3").innerText(),"Free ride");
    assert.equal(await field("Ride with").inputValue(),"solo");
    assert.equal(await field("Workout").inputValue(),"");
    for(const name of ["Direction","Meet at","Road riders","Earth region"])assert(await field(name).isHidden());
    assert(await button("Events").isHidden());
    assert(await button("Route handoff").isHidden());
    // The route trigger and pinned Start button must respond immediately.
    const primary=[button("Change route"),button("Start ride")];
    if(width>=390)primary.push(field("Ride with"),field("Workout"),button("Manage devices"));
    for(const control of primary)assert(await control.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return box.height>=44&&el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    }),"Direct access to "+control+" at "+width);
    await shot("ride-setup-"+width);
    if(width===390){
      await click("Start ride");
      await button("Pause").waitFor();
      await p.context().close();
      continue;
    }
    await options.press("Enter");
    assert.equal(await options.getAttribute("aria-expanded"),"true");
    await field("Direction").focus();
    await choose("Direction","-1");
    assert.equal(await field("Direction").inputValue(),"-1");
    assert(await field("Direction").evaluate(el=>el===document.activeElement));
    await choose("Road riders","quiet");
    await choose("Meet at","29");
    await choose("Workout",":intervals");
    await dialog.getByLabel("Repeats",{exact:true}).waitFor();
    await choose("Workout","");
    assert.equal(await field("Road riders").inputValue(),"quiet");
    await options.click();
    assert(await field("Direction").isHidden());
    await routes.click();
    await field("Earth region").waitFor();
    await button("Route handoff").waitFor();
    await routes.click();
    assert(await button("Route handoff").isHidden());
    await challenges.click();
    await button("Events").waitFor();
    await button("Expedition").waitFor();
    await challenges.click();
    await click("Manage devices");
    await click("Ride");
    await options.click();
    assert.equal(await field("Direction").inputValue(),"-1");
    assert.equal(await field("Meet at").inputValue(),"29");
    await options.click();
    assert(await dialog.locator(".rr-body").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await click("Start ride");
    await click("Pause");
    assert.equal(await field("Road riders").inputValue(),"quiet");
    await p.context().close();
  }
  assert.deepEqual(errors,[]);
  console.log("PASS compact ride setup, keyboard focus, advanced settings and one-tap start");
}
// Exercise the menus as a rider would, including a single in-progress
// ride that moves between compact, landscape and desktop layouts.
async function studio(){
  const {p,dialog,click,choose,shot,state}=await open(alex,false,390,"dark",true);
  const body=dialog.locator(".rr-body");
  const check=async()=>{
    assert(await body.evaluate(n=>n.scrollWidth<=n.clientWidth+1&&!n.innerText.includes("undefined")));
    assert(await dialog.locator(".rr-foot button").evaluateAll(rows=>rows.length&&rows.every(n=>{
      const box=n.getBoundingClientRect();
      return box.height>=44&&box.left>=0&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1&&
        n.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    })),"Keep every ride action visible and reachable");
  };
  await click("Watch live");
  const theatre=p.getByRole("dialog",{name:"Astra live"});
  await theatre.getByText("No live rides yet").waitFor();
  assert(await theatre.getByLabel("Spectator camera").isHidden());
  assert(await theatre.getByLabel("Commentary").isHidden());
  const back=theatre.getByRole("button",{name:"Back to ride"});
  for(const [width,height] of [[1280,780],[844,390],[320,568],[390,844]]){
    await p.setViewportSize({width,height});
    assert(await back.evaluate(el=>{
      const box=el.getBoundingClientRect();
      const heading=el.parentElement.querySelector("h2").getBoundingClientRect();
      const centre=rect=>rect.x+rect.width/2;
      return Math.abs(centre(box)-centre(heading))<=1&&Math.abs(centre(box)-innerWidth/2)<=1&&
        box.top>=heading.bottom&&box.bottom<=innerHeight&&box.height>=44;
    }),"Centre Back to ride under the live message at "+width);
    if(width===1280||width===390)await shot(width===390?"standby":"standby-desktop");
  }
  // Wake an idle spectator without refreshing, without publishing the viewer.
  const {session}=await rideWorld(env,maya,{op:"join",s:712,speed:6,dir:1,edge:16,pick:0,
    kit:[1,3,2,1,4,2,1,1],broadcast:{seconds:35,metres:155}});
  await theatre.getByLabel("Spectator camera").waitFor();
  await theatre.getByText("Maya Ellis · Opal Bay").waitFor();
  await rideWorld(env,maya,{op:"leave",session});
  await theatre.getByText("No live rides yet").waitFor();
  await back.click();
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_world").get().n,0);
  await choose("Route","lake");
  await click("Manage devices");
  assert.equal(await dialog.locator(".as-nav [aria-pressed=true]").innerText(),"Devices");
  await click("Garage");
  const tone=dialog.locator(".al-rack label").filter({hasText:"Skin tone"}).locator(".as-swatch");
  const before=await tone.evaluate(el=>el.style.backgroundColor);
  await choose("Skin tone","3");
  assert.notEqual(await tone.evaluate(el=>el.style.backgroundColor),before);
  await choose("Wheels","1");
  await click("Rider setup");
  await dialog.getByLabel("Height (cm)").fill("181");
  await click("Display");
  await choose("Conditions","rain");
  await check();
  await click("Start ride");
  await dialog.locator(".al-load").waitFor({state:"hidden"});
  assert.equal(await dialog.locator(":scope > canvas.as-backdrop").count(),0);
  await p.waitForTimeout(2400);
  await click("Pause");
  await dialog.locator(":scope > canvas.as-backdrop").waitFor();
  const peak=await dialog.locator(".as-pace span").innerText();
  await shot("pause");await check();
  await click("Garage");
  assert.equal(await dialog.getByLabel("Height (cm)").inputValue(),"181");
  await click("Kit & bike");
  assert.equal(await dialog.getByLabel("Wheels").inputValue(),"1");
  assert.equal(await dialog.getByLabel("Skin tone").inputValue(),"3");
  await click("Finish");
  assert.equal(await dialog.locator(".as-speed span").innerText(),peak);
  assert.doesNotMatch(await body.innerText(),/Avg power|Avg heart rate|—/);
  const path=dialog.getByRole("img",{name:/Route ridden in Astra/});
  await path.waitFor();
  assert(await path.evaluate(canvas=>{
    const data=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
    let painted=0;
    for(let i=0;i<data.length;i+=4)if(data[i]===97&&data[i+1]===255&&data[i+2]===219)painted++;
    return painted>120;
  }),"The short ride needs a visible trail");
  const name=dialog.getByLabel("Ride name");
  await name.fill("Bay spin");
  for(const [width,height] of [[320,568],[390,844],[844,390],[1280,780]]){
    await p.setViewportSize({width,height});
    await check();
    await click("Discard ride");
    await check();
    await click("Keep ride");
    assert.equal(await name.inputValue(),"Bay spin");
    await click("Back");await check();
    await click("Finish");await check();
    await shot("review-"+width);
  }
  await click("Save ride");
  await dialog.waitFor({state:"hidden"});
  assert.equal(state.uploads.length,1);
  assert.equal(state.uploads[0].name,"Bay spin");
  assert.equal(state.uploads[0].sum.astraMap,true);
  assert(state.uploads[0].sum.route.length>=4&&state.uploads[0].sum.route.length<=96);
  assert.deepEqual(errors,[]);
  console.log("PASS Astra studio, standby, sensor-free review, discard recovery and responsive controls");
}
async function savedAstraMap(){
  for(const width of [390,1440]){
    const hub=width>900;
    const {p,dialog,click,choose,state}=await open(alex,hub,width,"dark",true);
    await choose("Route","volcano");
    await click("Start ride");
    await dialog.locator(".al-load").waitFor({state:"hidden"});
    await p.waitForTimeout(3400);
    await click("Pause");await click("Finish");
    const review=dialog.getByRole("img",{name:/Route ridden in Astra/});
    await review.waitFor();
    const screenshot=async(target,file)=>{
      if(process.env.ALPINE_SHOTS)await target.screenshot({path:process.env.ALPINE_SHOTS+"/"+file+"-"+width+".png"});
    };
    await screenshot(dialog.locator(".as-ridden"),"finish-route");
    const name=dialog.getByLabel("Ride name");
    await name.fill("Astra test ride");
    await click("Save ride");
    await dialog.waitFor({state:"hidden"});
    assert.equal(state.uploads.length,1);
    const meta=state.uploads[0];
    assert(meta.sum.astraRidden?.native,"Saved metadata includes the native terrain frame");
    assert.equal(meta.sum.astraRidden.paths.length,1);
    const map=p.locator("figure.fa-astra-ridden");
    const canvas=map.locator("canvas");
    await canvas.waitFor();
    assert.equal(await map.locator("figcaption").innerText(),"Route ridden\nStart\nFinish");
    assert(await canvas.evaluate(el=>{
      const d=el.getContext("2d").getImageData(0,0,el.width,el.height).data;
      let trace=0;
      for(let i=0;i<d.length;i+=4)if(d[i]===97&&d[i+1]===255&&d[i+2]===219)trace++;
      return trace>120;
    }),"The saved native terrain overlay contains the recorded stroke");
    assert(await map.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await screenshot(map,"saved-route");
    await screenshot(map.locator(".."),"saved-ride");
    await p.keyboard.press("Escape");
    await p.getByRole("button",{name:"Today",exact:true}).click();
    const card=p.getByRole("region",{name:"Activity details"});
    const preview=card.getByRole("button",{name:"Open Astra ride"});
    const previewCanvas=preview.locator("canvas");
    await previewCanvas.waitFor();
    assert.equal(await preview.locator(".fa-route-key").innerText(),"Route ridden\nStart\nFinish");
    assert.equal(await card.getByRole("button",{name:"See the ride"}).count(),1);
    assert.equal(await card.getByRole("button",{name:"Send to a friend"}).count(),1);
    assert(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await card.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await screenshot(card,"workout-astra-card");
    await preview.focus();
    await p.keyboard.press("Enter");
    await p.locator("figure.fa-astra-ridden canvas").waitFor();
    assert.deepEqual(errors,[]);
    await p.context().close();
    console.log("PASS saved Astra finish map in "+(hub?"workspace":"standalone Fitness")+" at "+width);
  }
}
async function roadRiders(){
  for(const [width,density] of [[1280,"busy"],[960,"regular"],[390,"quiet"]]){
    const {p,dialog,click,choose,shot}=await open(alex,width>=1200,width,"dark",true);
    if(width===1280&&!gpu)await p.setViewportSize({width,height:900});
    if(width===960)await p.setViewportSize({width,height:640});
    const live=[];
    p.on("request",req=>{if(/\/api\/fitness\/ride-(world|stream)/.test(req.url()))live.push(req.url());});
    p.on("websocket",socket=>{if(socket.url().includes("/api/fitness/ride-stream"))live.push(socket.url());});
    assert.equal(await dialog.getByRole("combobox",{name:"Ride with",exact:true}).inputValue(),"solo");
    await dialog.locator(".as-route-options").click();
    const field=dialog.getByRole("combobox",{name:"Road riders",exact:true});
    assert.equal(await field.inputValue(),"regular");
    await choose("Route","free");
    await choose("Road riders",density);
    await field.scrollIntoViewIfNeeded();
    await shot("road-setup-"+width);
    await click("Start ride");
    await dialog.locator(".al-load").waitFor({state:"hidden"});
    assert.equal(await dialog.locator("canvas.al-road").isVisible(),gpu);
    await shot("road-riders-"+width);
    await click("Riders");
    const panel=dialog.locator(".al-racing");
    const nearby=panel.getByRole("combobox",{name:"Nearby cyclist",exact:true});
    await nearby.waitFor();
    assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Road controls fit at "+width);
    await click("Ride together");
    const list=dialog.locator(".al-crowd"),paired=list.locator(".ar-together");
    await paired.waitFor({state:"attached"});
    assert(await nearby.isDisabled()&&await nearby.inputValue(),"Keep the chosen cyclist while paired");
    if(await list.isVisible()){
      const box=await list.boundingBox(),drawer=await panel.boundingBox();
      assert(box.y+box.height<=drawer.y+1,"Roster clears the Riders drawer at "+width);
    }
    if(width===960){
      const hint=await dialog.locator(".rh-pulse").first().boundingBox();
      const drawer=await panel.boundingBox();
      assert(hint&&(hint.x+hint.width<=drawer.x||hint.y+hint.height<=drawer.y),"The group hint must clear the open drawer");
    }
    await shot("road-together-"+width);
    await click("Leave rider");
    await paired.waitFor({state:"detached"});
    await click("Ride together");
    await paired.waitFor({state:"attached"});
    await click("U-turn");
    await paired.waitFor({state:"detached"});
    await panel.getByRole("button",{name:"Ride together",exact:true}).waitFor();
    await click("Pause");
    assert.equal(await field.inputValue(),density);
    await choose("Road riders","off");
    await click("Resume");
    await click("Race controls");
    await panel.waitFor();
    assert(await nearby.isHidden(),"No virtual rider controls when roads are empty");
    assert(await list.isHidden(),"No virtual riders when roads are empty");
    assert.deepEqual(live,[],"Solo cyclists must stay off the live service");
    await p.context().close();
  }
  assert.deepEqual(errors,[]);
  console.log("PASS local road riders, optional pairing, U-turn release and empty roads on desktop and phone");
}
async function roamingClubs(){
  for(const width of [1280,390]){
    const {p,dialog,choose,click,shot}=await open(alex,width>900,width,"dark",true);
    await choose("Route","free");
    await dialog.locator(".as-route-options").click();
    await choose("Road riders","regular");
    await click("Start ride");
    await dialog.locator(".al-load").waitFor({state:"hidden"});
    assert.equal(await dialog.locator(".al-road").isVisible(),gpu);
    await click("Riders");
    await click("Clubs");
    const picker=dialog.getByRole("combobox",{name:"Cycling club"});
    const options=await picker.locator("option").allTextContents();
    for(const name of ["Alba Café","Vela Tempo","Nova Academy","Summit CC","Dusk Chain"]){
      assert(options.some(q=>q.includes(name)));
    }
    await click("Join group");
    await dialog.getByRole("button",{name:"Leave group"}).waitFor();
    assert(await picker.isDisabled());
    await dialog.locator(".al-turn .ar-exit").waitFor();
    const drawer=dialog.locator(".al-racing");
    assert(await drawer.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await shot("club-joined-"+width);
    await click("Show on map");
    await drawer.waitFor({state:"hidden"});
    await dialog.locator(".al-overview").waitFor();
    await shot("club-map-"+width);
    await click("Riders");
    await click("Leave group");
    await dialog.locator(".al-turn .ar-exit").waitFor({state:"detached"});
    await picker.selectOption("4-0");
    assert(await dialog.getByRole("button",{name:"Join group"}).isDisabled());
    await click("Cyclists");
    await dialog.getByRole("combobox",{name:"Nearby cyclist"}).waitFor();
    await click("Pause");
    await p.context().close();
  }
  assert.deepEqual(errors,[]);
  console.log("PASS club selection, fork guidance, atlas, no remote joins, leave and switch to individuals");
}
async function sharedClubs(){
  const a=await open(alex,true,1280,"dark",true);
  const b=await open(maya,false,390,"light",true);
  const phone=await open(alex,false,390,"dark",true);
  await phone.click("Open Companion");
  const screen=phone.p.locator("dialog.ac-screen");
  await screen.locator(".ac-wait").waitFor();
  for(const client of [a,b]){
    await client.choose("Route","lake");
    await client.choose("Ride with","friends");
    await client.dialog.locator(".as-route-options").click();
    await client.choose("Road riders","regular");
  }
  await a.click("Devices");
  await a.dialog.getByLabel(/Share directions and live readings/).check();
  await Promise.all([a.click("Start ride"),b.click("Start ride")]);
  const read=async({dialog,click})=>{
    await dialog.locator(".al-load").waitFor({state:"hidden"});
    await click("Race controls");
    await click("Virtual riders & clubs");
    await click("Clubs");
    const groups=dialog.getByRole("combobox",{name:"Cycling club"});
    await groups.waitFor();
    assert.equal(await groups.locator("option").count(),23);
    return groups;
  };
  const [one,two]=await Promise.all([read(a),read(b)]);
  await screen.getByRole("button",{name:"Clubs",exact:true}).click();
  const companion=screen.getByRole("combobox",{name:"Virtual club to follow on the map"});
  await companion.waitFor();
  const ids=menu=>menu.locator("option").evaluateAll(rows=>rows.map(o=>o.value).filter(Boolean).sort());
  assert.deepEqual(await ids(one),await ids(two));
  assert.deepEqual(await ids(one),await ids(companion));
  await Promise.all([one,two,companion].map(picker=>picker.selectOption("3-1")));
  await screen.locator(".ac-clubs .ac-score").getByText("Summit CC").waitFor();
  await screen.locator(".ac-clubs").getByRole("button",{name:"Locate"}).click();
  await phone.shot("club-companion");
  await a.shot("club-friends");
  // Server presence must hold just the two real accounts.
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_world").get().n,2);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_astra_here").get().n,0);
  await Promise.all([a.click("Pause"),b.click("Pause")]);
  assert.deepEqual(errors,[]);
  console.log("PASS two Friends riders and one Companion, matching departures and isolated presence");
}
try{
  if(process.env.ASTRA_FEATURES){
    await featureShots(process.env.ASTRA_FEATURES);
  }else if(process.env.ASTRA_REPLAY){
    assert(gpu,"Run with ALPINE_GPU=1");
    const {p,shot}=await open(alex,false,884,"dark",true);
    // A one-minute ride with a known midpoint. Inspect the progress actually
    // painted into the recording, independently of the theatre's seek slider.
    await p.evaluate(async()=>{
      const {createWorld}=await import("/alpine.js"),{spawn}=await import("/alpine-course.js");
      const state={...spawn("lake"),seconds:60,s:600,metres:600,speed:10};
      const replay=Array.from({length:31},(_,i)=>[i*2,state.edge,i*20,1,10,i*20,1,null,null,false]);
      const ride={world:state,replay,mode:"solo",distance:600};
      const world=createWorld({current:()=>true,metric:true,offline:true,profile:{},restored:{ride}});
      window.endReplayTest=()=>world.destroy();
      const panel=world.review(ride);
      [...panel.querySelectorAll("button")].find(b=>b.textContent==="Replay ride").click();
      const fill=CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){
        if(this.canvas.width===1280&&y===714&&h===6)window.firstProgress??=w/1280;
        return fill.call(this,x,y,w,h);
      };
    });
    const theatre=p.locator("dialog.al-theatre"),button=name=>theatre.getByRole("button",{name,exact:true});
    await theatre.locator("canvas.al-video[data-ready]").waitFor();
    await button("Pause replay").click();
    await theatre.getByLabel("Replay time").fill("30");
    await theatre.getByText(/0:30$/).waitFor();
    await shot("midpoint");
    await button("Export clip").click();
    await p.waitForFunction(()=>window.firstProgress!=null);
    const first=await p.evaluate(()=>window.firstProgress);
    assert(first>=.5&&first<.51,"Export from a paused replay began at "+first*60+" s instead of 30 s");
    // Let the encoder receive a full second of frames before ending the clip.
    await p.waitForFunction(()=>document.querySelector(".al-theatre input[type=range]").valueAsNumber>=31);
    await button("Pause replay").click();
    const file=theatre.getByText("Download video",{exact:true});
    await file.or(button("Try again")).waitFor();
    assert(await file.isVisible(),"The video encoder did not deliver a clip");
    assert(await file.evaluate(async link=>(await (await fetch(link.href)).blob()).size>0));
    await button("Close").click();
    await p.evaluate(()=>window.endReplayTest());
    assert.deepEqual(errors,[]);
    console.log("PASS paused seek, clip starts at",first*60,"s, pause completes video");
  }else if(process.env.ASTRA_CROSSING){
    for(const width of gpu?[1152]:[375,1360]){
      const {p,dialog,click,choose,state,shot}=await open(alex,false,width,width===375?"light":"dark",true);
      p.setDefaultTimeout(gpu?60000:25000);
      await shot("start-"+width);
      await dialog.locator(".as-challenges").click();
      await click("Career");
      await dialog.locator(".aj-days").waitFor();
      await shot("log-"+width);
      await click("Explore");
      await dialog.getByLabel("Continental route").waitFor();
      await dialog.locator(".ac-picker").scrollIntoViewIfNeeded();
      await shot("explore-"+width);
      await click("Expedition");
      await click("Load stage 1");
      await dialog.getByText(/Grand Crossing · Stage 1/).waitFor();
      await shot("stage-"+width);
      if(gpu){
        await click("Display");
        await choose("Graphics","performance");
        await click("Ride");
        await click("3D preview");
        const preview=p.locator("dialog.aj-scout");
        await preview.locator("[role=status]").waitFor({state:"hidden"});
        await p.waitForTimeout(1800);
        await shot("scout-"+width);
        await preview.getByLabel("Preview distance").fill("16500");
        await p.waitForTimeout(1600);
        await shot("scout-seek-"+width);
        await preview.getByRole("button",{name:"Done"}).click();
        await preview.waitFor({state:"detached"});
        console.log("PASS 3D scout, seeking and closure");
      }
      await click("Display");
      await choose("Centre left metric","work");
      await choose("Centre right metric","average");
      await click("Start ride");
      await dialog.locator(".al-load").waitFor({state:"hidden"});
      await p.waitForTimeout(3200);
      assert.match(await dialog.locator(".rh-cell[data-k=work]").textContent(),/kJ/);
      assert.match(await dialog.locator(".rh-cell[data-k=average]").textContent(),/Average speed/i);
      await shot("crossing-ride-"+width);
      await click("Pause");
      if(width===375){
        await click("Keep for later");
        await dialog.waitFor({state:"hidden"});
        await p.locator(".mx-pad.mx-primary:visible").click();
        await dialog.getByText(/Recovered on this device/).waitFor();
        await click("Resume");
        await dialog.locator(".al-load").waitFor({state:"hidden"});
        await dialog.locator(".al-heading").filter({hasText:"Costa Aurelia"}).waitFor();
        await click("Pause");
      }
      await click("Finish");
      await dialog.getByText(/Save to resume/).waitFor();
      await shot("crossing-finish-"+width);
      await click("Save ride");
      await dialog.waitFor({state:"hidden"});
      assert.equal(state.uploads[0].sum.astraMap,true);
      await p.locator("#sheet[open]").waitFor();
      await p.keyboard.press("Escape");
      await p.locator("#sheet[open]").waitFor({state:"hidden"});
      await p.getByRole("button",{name:"Open Astra",exact:true}).click();
      await dialog.locator(".as-challenges").click();
      await click("Expedition");
      await click("Resume stage 1");
      const stage=dialog.getByText(/Grand Crossing · Stage 1/);
      await stage.waitFor();
      const remaining=async()=>{
        await click("3D preview");
        const metres=Number(await p.locator("dialog.aj-scout input[type=range]").getAttribute("max"));
        await p.locator("dialog.aj-scout").getByRole("button",{name:"Done"}).click();
        return metres;
      };
      const checkpoint=await remaining();
      await dialog.locator(".as-route-options").click();
      await choose("Direction","-1");
      assert.equal(await stage.count(),0,"Reverse rides cannot advance an expedition");
      assert.ok(await remaining()>checkpoint,"Reverse starts from the far end");
      await choose("Direction","1");
      assert.equal(await stage.count(),1,"Returning to Forward restores the selected expedition");
      assert.equal(await remaining(),checkpoint,"Forward starts at the saved metre");
      // Loading the same itinerary through Explore is a fresh standalone ride.
      await click("Explore");
      await dialog.locator(".ac-picker .aj-go").click();
      await choose("Direction","-1");
      await choose("Direction","1");
      assert.equal(await stage.count(),0);
      assert.ok(await remaining()>checkpoint);
      assert.deepEqual(errors,[]);
      await p.context().close();
      console.log("PASS continent, custom instruments, saved map & resume at width "+width);
    }
  }else if(process.env.ASTRA_ROAMING_LIVE){
    await sharedClubs();
  }else if(process.env.ASTRA_ROAMING){
    await roamingClubs();
  }else if(process.env.ASTRA_ROAD_RIDERS){
    await roadRiders();
  }else if(process.env.ASTRA_RECONNECT){
    await reconnectRide("trainer",1440);
    await reconnectRide("power",390);
    assert.deepEqual(errors,[]);
  }else if(process.env.ASTRA_DESKTOP_MENUS){
    await desktopMenus();
  }else if(process.env.ASTRA_REGROUP){
    await friendRegroupFlow();
  }else if(process.env.ASTRA_FRIEND_MAP){
    await friendMapFlow();
  }else if(process.env.ASTRA_SAVED_MAP){
    await savedAstraMap();
  }else if(process.env.ASTRA_JOIN_COUNTDOWN){
    await joinCountdownFlow();
  }else if(process.env.ASTRA_FRIEND_FOCUS){
    await friendListFocus();
  }else if(process.env.ASTRA_REMOVE_PLAN_FOCUS){
    await removePlanFocus();
  }else if(process.env.ASTRA_KIT_FOCUS){
    await savedKitFocus();
  }else if(process.env.ASTRA_PLANNER_FIT){
    await plannerFit();
  }else if(process.env.ASTRA_PLANNER_NAV){
    await plannerNavigation();
  }else if(process.env.ASTRA_PLANNER){
    await planByTime();
  }else if(process.env.ASTRA_MAP_PINCH){
    await mapPinchFlow();
  }else if(process.env.ASTRA_ISLAND_UI){
    await islandMapUi();
  }else if(process.env.ASTRA_ROUTES){
    await browseRoutes();
  }else if(process.env.ASTRA_SETUP){
    await setupFlow();
  }else if(process.env.ASTRA_STUDIO){
    await studio();
  }else if(process.env.ASTRA_GLASS){
    for(const [width,height,theme] of [[390,844,"dark"],[320,568,"light"],[844,390,"dark"],[1320,874,"light"],[1440,900,"dark"]]){
      const {p,dialog,click,shot}=await open(alex,width>=1200,width,theme,true);
      await p.setViewportSize({width,height});
      const nav=dialog.locator(".as-nav");
      await dialog.locator(":scope > canvas.as-backdrop").waitFor();
      await p.mouse.move(2,2);
      await p.waitForTimeout(380);
      await shot("studio-"+width);
      assert(await nav.locator("button").evaluateAll(rows=>rows.length===4&&rows.every(n=>{
        const b=n.getBoundingClientRect();
        return b.height>=44&&b.width>=44&&b.left>=0&&b.right<=innerWidth+1;
      })),"Reachable navigation at "+width);
      const body=dialog.locator(".rr-body");
      for(const tab of ["Devices","Display","Garage","Ride"]){
        await click(tab);
        assert.equal(await nav.locator("[aria-pressed=true]").innerText(),tab);
        assert(await body.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Fit "+tab+" at "+width);
        if(width===390&&tab!=="Ride"){
          await p.waitForTimeout(340);
          await shot(tab);
        }
      }
      await p.emulateMedia({contrast:"more",reducedMotion:"reduce"});
      await p.waitForFunction(()=>getComputedStyle(document.querySelector(".as-nav")).backdropFilter==="none");
      await p.context().close();
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Astra glass studio layouts, full-size controls and contrast preferences");
  }else if(process.env.ASTRA_TWIN){
    const rides=meAnswer().acts.slice(0,2);
    rides[0].indoor=true;
    Object.assign(rides[0].sum,{avgPwr:175,avgCad:78,curve:{5:870,120:390,300:300,600:270,1200:255}});
    rides[1].start-=200*86400000;
    Object.assign(rides[1].sum,{avgPwr:205,avgCad:95,curve:{5:1080,120:480,300:390,600:360,1200:345}});
    const {dialog,click,choose,state,p,shot}=await open(alex,true,1280,"dark",true,rides);
    await choose("Ride with","twin");
    await choose("Twin form","latest");
    await dialog.getByText(/240 W steady .* 78 rpm/).waitFor();
    await choose("Twin form","best");
    await dialog.getByText(/330 W steady .* 1080 W sprint/).waitFor();
    await choose("Twin pace","ride");
    await shot("twin-form");
    await click("Garage");
    await click("Rider setup");
    await choose("Virtual tyre pressure","60");
    await click("Ride");
    await click("Start ride");
    await dialog.locator(".al-load").waitFor({state:"hidden"});
    await p.waitForTimeout(1600);
    await dialog.locator(".al-crowd").getByText("Your twin").waitFor();
    await shot("twin-riding");
    await click("Pause");
    await dialog.getByText(/330 W steady .* 1080 W sprint/).waitFor();
    await click("Garage");
    assert.equal(await dialog.getByLabel("Virtual tyre pressure").inputValue(),"60");
    await click("Resume");
    await dialog.locator(".al-crowd").getByText("Your twin").waitFor();
    await click("Pause");
    await click("Finish");
    await click("Save ride");
    await dialog.waitFor({state:"hidden"});
    assert.equal(state.uploads.length,1);
    assert.doesNotMatch(JSON.stringify(state.uploads[0]),/twinForm|twinPace|rideAlong|capacity/);
    assert.equal(state.uploads[0].sum?.avgPwr??null,null);
    const phone=await open(maya,false,390,"light",true);
    await phone.choose("Ride with","twin");
    await phone.dialog.getByText(/No power history available/).waitFor();
    await phone.dialog.getByLabel("Twin pace").scrollIntoViewIfNeeded();
    await phone.shot("twin-reference");
    assert.deepEqual(errors,[]);
    console.log("PASS private twin form selection, tyre setup, resume, sensor-free save and mobile fallback");
  }else if(process.env.ASTRA_COMPANION){
    const mac=await open(alex,true,1280,"dark",true),phone=await open(alex,false,390,"dark",true);
    await mac.dialog.locator(".as-challenges").click();
    await mac.click("Grand Tour");
    await mac.click("Ride stage 1");
    await mac.dialog.getByText("Harbour sprint · Equal equipment").waitFor();
    await mac.shot("grand-stage");
    await mac.click("Leave stage");
    await mac.choose("Route","free");
    const intervals=!!process.env.ASTRA_INTERVALS;
    if(!intervals){
      await mac.choose("Ride with","pace");
      await mac.click("Display");
      await mac.choose("Conditions","clear");
    }else{
      await mac.choose("Workout",":intervals");
      for(const [name,value] of [["Repeats","1"],["Work (s)","12"],["Recovery (s)","8"]]){
        const input=mac.dialog.getByLabel(name,{exact:true});
        await input.fill(value);await input.blur();
      }
    }
    await phone.click("Open Companion");
    const panel=phone.p.locator("dialog.ac-screen");
    await panel.locator(".ac-wait").waitFor();
    await phone.shot("companion-wait");
    await mac.click("Devices");
    await mac.dialog.getByLabel(/Share directions and live readings/).check();
    await mac.click("Start ride");
    await panel.locator(".online").waitFor();
    assert.match(await panel.locator(".rh-bar").textContent(),/140 W/);
    assert.match(await panel.locator(".rh-bar").textContent(),/Distance/);
    if(!intervals){
      const saving=panel.locator(".ac-draft");
      await saving.waitFor();
      assert.match(await saving.textContent(),/≈[1-9]\d* W/);
      assert(await mac.dialog.locator(".al-sensors .ac-draft").isVisible());
      assert.equal(await mac.dialog.locator(".rh-cell[data-k=power] b").innerText(),"140");
      for(const [width,height] of [[320,568],[390,844]]){
        await phone.p.setViewportSize({width,height});
        assert(await saving.evaluate(el=>{
          const map=el.closest(".ac-map").getBoundingClientRect(),badge=el.getBoundingClientRect();
          return badge.width>0&&badge.right<map.left+map.width/2-12&&el.scrollWidth<=el.clientWidth;
        }),"Leave the rider marker clear on the phone");
      }
      if(process.env.ALPINE_SHOTS){
        await phone.p.screenshot({path:process.env.ALPINE_SHOTS+"/draft.png"});
        await mac.shot("draft-hud");
      }
      await mac.click("Race controls");
      await mac.click("Brake");
      assert(await mac.dialog.locator(".al-sensors .ac-draft").isHidden());
      await saving.waitFor({state:"hidden"});
      await mac.click("Release brake");
      await mac.click("Race controls");
      const target=mac.dialog.getByLabel("Simulated power in watts");
      await target.fill("2000");await target.press("Enter");
      await panel.getByText("2000 W · sim",{exact:true}).waitFor();
      await target.fill("140");await target.press("Enter");
    }
    async function chooseTurn(){
      const buttons=panel.locator(".ac-turns button");
      const pick=intervals?buttons.last():buttons.first();
      const road=await pick.locator("strong").innerText();
      assert.match(await buttons.last().getAttribute("aria-label"),/^Right, Orchard hills, 3.8 km, 26 m ascent, 5.7% max$/);
      assert.match(await buttons.first().getAttribute("aria-label"),/^Left, Monte Fiamma,/);
      assert.equal(await panel.locator(".ac-turns .ac-ridge").count(),4);
      assert.equal(await pick.getAttribute("aria-pressed"),"false");
      await pick.click();
      await panel.locator(".ac-turns button[aria-pressed=true]").filter({hasText:road}).waitFor();
      await panel.getByText("Turn set · "+road,{exact:true}).waitFor();
    }
    if(intervals){
      const phoneCue=panel.locator(".ac-step"),rideCue=mac.dialog.locator(".ac-step");
      await phoneCue.getByText("263 W",{exact:true}).waitFor();
      assert.match(await rideCue.innerText(),/Recovery.*125 W/);
      await mac.click("Increase Intensity");
      await phoneCue.getByText("276 W",{exact:true}).waitFor();
      assert.match(await rideCue.innerText(),/105%/);
      assert.match(await phoneCue.innerText(),/Recovery.*131 W/);
      assert(await phoneCue.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      if(process.env.ALPINE_SHOTS){
        await phone.p.screenshot({path:process.env.ALPINE_SHOTS+"/intervals.png"});
        await mac.shot("trainer");
      }
      await phone.p.setViewportSize({width:320,height:568});
      assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert(await panel.getByText("Pause ride",{exact:true}).evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
      assert(await phoneCue.locator("time").evaluate(el=>el.getBoundingClientRect().right<=innerWidth));
      if(!gpu){
        const size=mac.p.viewportSize();
        for(const [width,height] of [[320,568],[375,667],[568,320]]){
          await mac.p.setViewportSize({width,height});
          assert(await mac.dialog.locator(".al-tune").evaluate(el=>{
            const {left,right}=el.getBoundingClientRect();
            return left>=0&&right<=innerWidth;
          }),"Power and interval controls must fit together");
          assert(await mac.dialog.locator(".al-turn").evaluate(el=>{
            const box=el.getBoundingClientRect();
            return box.width>0&&[".al-map-tools",".al-target"].every(selector=>{
              const item=el.closest(".al-hud").querySelector(selector).getBoundingClientRect();
              return item.height>0&&item.bottom<=box.top;
            });
          }),"The junction must leave the map controls and interval visible");
        }
        await mac.p.setViewportSize(size);
      }
      await phone.p.setViewportSize({width:375,height:667});
      assert(await panel.getByText("Pause ride",{exact:true}).evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
      if(process.env.ALPINE_SHOTS)await phone.p.screenshot({path:process.env.ALPINE_SHOTS+"/compact.png"});
      await phone.p.setViewportSize({width:390,height:844});
      await phoneCue.locator(".ac-now").getByText("Recovery",{exact:true}).waitFor();
      assert.match(await rideCue.innerText(),/Last interval/);
      assert.equal(await rideCue.locator("strong").innerText(),"131 W");
      // The work lap must be recoverable as soon as the phone shows recovery.
      const saved=await mac.p.evaluate(async id=>{
        const {idb}=await import("/fitness/roof/idb.js");
        const copy=await idb.get(["ride-in-progress",id]);
        return {seconds:copy.ride.laps[0]?.secs,intensity:copy.scale};
      },alex);
      assert.deepEqual(saved,{seconds:12,intensity:105});
      // Pick during recovery, while the original junction is still ahead.
      await chooseTurn();
      await phoneCue.waitFor({state:"hidden"});
      await rideCue.waitFor({state:"hidden"});
      assert.equal(await mac.dialog.getByRole("button",{name:"Increase Intensity"}).count(),0);
    }else{
      assert(await panel.locator(".ac-step").isHidden());
      await chooseTurn();
    }
    assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(process.env.ALPINE_SHOTS)await phone.p.screenshot({path:process.env.ALPINE_SHOTS+"/companion.png"});
    await panel.getByText("Overview",{exact:true}).click();
    await panel.getByText("Zoom in",{exact:true}).click();
    await panel.getByText("Pause ride",{exact:true}).click();
    await mac.dialog.getByRole("button",{name:"Resume",exact:true}).waitFor();
    await panel.locator(".ac-wait").waitFor();
    if(!intervals){
      // Resume on a different road with a fourth exit. Drive the real display
      // endpoint without having to pedal to this junction in the test.
      const {rideScreen}=await import("../../fitness/astra-club.js");
      const {roads,spawn}=await import("../../fitness/alpine-course.js");
      const st={...spawn("lake"),edge:4,s:roads[4].length-110,seconds:12,metres:240,speed:10};
      const frame=()=>rideScreen(st,{pwr:225,cad:83,hr:127},{turns:true});
      const send=q=>eventAction(env,alex,{op:"companion",...q});
      const {id}=await send({action:"open",data:frame()});
      const turn=panel.locator(".ac-turns button").nth(3);
      await turn.waitFor();
      await panel.locator(".rh-bar").getByText("127 bpm").waitFor();
      await phone.p.setViewportSize({width:844,height:390});
      await phone.shot("landscape");
      for(const [width,height] of [[844,390],[667,375],[320,568],[375,667],[390,844]]){
        await phone.p.setViewportSize({width,height});
        assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1),
          "Keep all four turns, ride controls and profile in view on "+width+"px screens");
        assert(await panel.locator(".ac-map canvas").evaluate(map=>Math.abs(map.clientHeight-map.parentElement.clientHeight)<=1),
          "Fill the map above the turn choices on "+width+"px screens");
        assert(await panel.locator(".ac-control button,.ac-turns button").evaluateAll(buttons=>buttons.every(button=>{
          const r=button.getBoundingClientRect();
          return r.height>=44&&r.bottom<=innerHeight&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })),"Keep Lap, Pause and all turns reachable on "+width+"px screens");
      }
      await turn.click();
      await panel.getByText("Sent to Astra",{exact:true}).waitFor();
      const {command,seq}=await send({id,action:"update",data:frame()});
      assert.deepEqual(command,{kind:"turn",edge:4,dir:1,pick:3});
      st.pick=command.pick;
      await send({id,action:"update",ack:seq,data:frame()});
      await panel.getByText("Turn set · Cley to Blakeney",{exact:true}).waitFor();
      assert.equal(await turn.getAttribute("aria-pressed"),"true");
      await send({id,action:"close"});
    }
    await panel.getByText("Close",{exact:true}).click();
    assert.deepEqual(errors,[]);
    console.log("PASS Companion same-account turn, metrics, map and pause"+(intervals?", intervals and recovery":""));
  }else if(process.env.ASTRA_GARAGE){
    const mobile=!!process.env.ALPINE_PHONE;
    const a=await open(alex,!mobile,mobile?375:1280,mobile?"dark":"light",true);
    const field=n=>a.dialog.getByLabel(n,{exact:true});
    await a.dialog.locator(".as-route-options").click();
    await a.choose("Meet at","29");
    if(process.env.ALPINE_SHOTS)await a.p.waitForTimeout(350);
    await a.shot("cafes");
    await a.click("Garage");
    await a.click("Rider setup");
    await field("Height (cm)").fill("191");
    await a.choose("Virtual tyre pressure","80");await a.click("Kit & bike");
    const menu=name=>a.dialog.getByRole("combobox",{name,exact:true});
    const frame=menu("Bike");
    assert(await frame.evaluate(el=>el.options[5].disabled&&!el.options[6].disabled),"Aurora remains a summit reward");
    const stats=a.dialog.locator(".ag-data dd");
    const drag=stats.nth(2);
    await a.choose("Bike","1");
    const aero=parseFloat(await drag.innerText());
    await a.choose("Bike","6");
    const endurance=await drag.innerText();
    assert(parseFloat(endurance)>aero);
    assert.equal(await stats.nth(1).innerText(),"80 psi");
    assert.doesNotMatch(await a.dialog.locator(".al-garage").textContent(),/CdA|m²/i);
    await a.dialog.getByText("Bike fit & paint",{exact:true}).click();
    await a.choose("Bar width","1");
    await a.choose("Reach","2");await a.choose("Saddle height","1");
    assert.equal(await drag.innerText(),endurance);
    await a.choose("Finish","2");
    await field("Frame paint").fill("#21aaf5");
    await a.choose("Jersey","2");
    await a.choose("Design","3");
    await a.dialog.getByText("Rider & custom colours").click();
    await a.click("Match rider setup");
    assert.equal(await menu("Stature").inputValue(),"2");
    await a.choose("Hair","2");await a.choose("Hair colour","1");
    await field("Helmet paint").fill("#491d94");
    await field("Race number").fill("172");
    await a.choose("Face","2");await a.choose("Glasses","1");
    await field("Jersey colour").fill("#22aa66");
    await field("Accent colour").fill("#9933ee");
    await a.dialog.getByText("Saved kits",{exact:true}).click();
    await a.click("Save to slot 1");
    await a.dialog.getByText("Kit 1 saved").waitFor();
    await a.choose("Jersey","0");
    await a.click("Rider setup");await a.choose("Virtual tyre pressure","40");await a.click("Kit & bike");
    await a.click("Wear kit 1");
    await a.click("Rider setup");
    assert.equal(await a.dialog.getByRole("combobox",{name:"Virtual tyre pressure",exact:true}).inputValue(),"80");
    await a.click("Kit & bike");
    assert.equal(await field("Race number").inputValue(),"172");
    assert.equal(await field("Jersey colour").inputValue(),"#22aa66");
    assert.equal(await field("Frame paint").inputValue(),"#21aaf5");
    assert.equal(await field("Helmet paint").inputValue(),"#491d94");
    assert.equal(await menu("Bar width").inputValue(),"1");
    assert.equal(await frame.inputValue(),"6");
    assert.equal(await a.dialog.getByRole("combobox",{name:"Jersey",exact:true}).inputValue(),"2");
    if(gpu){
      const inspect=a.dialog.getByRole("group",{name:"Inspect model"});
      for(const view of ["Bike","Top","Rider","Full"]){
        const button=inspect.getByRole("button",{name:view,exact:true});
        await button.click();
        assert.equal(await button.getAttribute("aria-pressed"),"true");
      }
      await field("Rotate rider").fill("152");await a.p.waitForTimeout(460);
      assert(await a.dialog.locator(".ag-display canvas[role=img]").isVisible());
    }
    await a.shot("garage");
    await a.click("Save kit on device");
    await a.dialog.getByText("Kit saved",{exact:true}).waitFor();
    const {checkCloudGarage}=await import("./astra-cloud-garage.mjs");
    await checkCloudGarage(a,()=>open(alex,mobile,mobile?1280:320,mobile?"light":"dark",true),alex,env);
    await a.click("Ride");
    await a.click("Start ride");
    await a.dialog.locator(".al-heading").getByText(/Marsh Café/).waitFor();
    await a.click("Pause");
    await a.click("Garage");
    assert.equal(await field("Race number").inputValue(),"172");
    assert.deepEqual(errors,[]);
    console.log("PASS custom rider, saved kit slots, bike preview and café starts");
  }else if(process.env.ASTRA_EARTH){
    for(const width of [390,1380]){
      const {p,dialog,click,choose,shot}=await open(alex,false,width,"dark",true);
      await dialog.locator(".as-explore-earth").click();
      await shot("picker-"+width);
      if(width===390){
        const gpx=(a,b)=>({name:"Seabreeze.gpx",mimeType:"application/gpx+xml",buffer:Buffer.from('<gpx version="1.1"><trk><name>Seabreeze</name><trkseg><trkpt lat="52.943456" lon="'+a+'"><ele>14</ele></trkpt><trkpt lat="52.943456" lon="'+b+'"><ele>28</ele></trkpt></trkseg></trk></gpx>')});
        await dialog.getByLabel("GPX course").setInputFiles(gpx(1.01,1.02));
        await dialog.getByText("Seabreeze",{exact:true}).first().waitFor();
        await dialog.getByRole("button",{name:"Change route"}).click();
        const picker=p.getByRole("dialog",{name:"Choose a route"});
        await picker.locator('button[aria-current=true]').filter({hasText:"Seabreeze"}).waitFor();
        await picker.getByRole("searchbox",{name:"Search routes"}).fill("Lumiere");
        await picker.locator('[data-route="summit1"]').press("Escape");
        await picker.waitFor({state:"hidden"});
        // Browsing another course must leave the original personal road editable.
        await dialog.getByLabel("Connecting GPX").setInputFiles(gpx(1.038492,1.02));
        await click("Add Blakeney loop");
        await dialog.getByRole("button",{name:"Add Glandford loop"}).waitFor();
        await shot("private-extension");
        await click("Save road offline");
        await dialog.getByText("On this device · Seabreeze").waitFor();
        await click("Ride saved road");
        await click("Remove");
        await dialog.getByText("Road removed from this device").waitFor();
      }
      await choose("Earth region","norfolk");
      await dialog.getByText(/Choose a loop at the junction/).waitFor();
      assert.equal(await dialog.locator(".as-explore-earth").getAttribute("aria-expanded"),"true");
      await shot("chosen-"+width);
      await click("Start ride");
      const fork=dialog.locator(".ae-turn");
      await fork.waitFor({timeout:gpu?45000:16000});
      if(gpu)await dialog.locator(".al-load").waitFor({state:"hidden"});
      await p.waitForTimeout(900);
      await shot("ride-"+width);
      const turn=fork.locator("button").last();
      await turn.click({timeout:gpu?45000:6500});
      assert.equal(await turn.getAttribute("aria-pressed"),"true");
      const exit=await turn.locator("strong").textContent();
      assert.equal(await fork.locator(".al-exit").textContent(),exit);
      assert((await dialog.locator(".al-heading").textContent()).includes("Next · "+exit));
      assert((await dialog.locator(".al-turn-status").textContent()).includes(exit));
      assert((await turn.getAttribute("aria-keyshortcuts")).includes("ArrowRight"));
      await shot("branch-"+width);
      if(width>1000){
        await p.keyboard.press("ArrowUp");
        assert.equal(await turn.getAttribute("aria-pressed"),"false");
        await p.keyboard.press("2");
        assert.equal(await turn.getAttribute("aria-pressed"),"true");
      }
      console.log("PASS Earth personal road, offline library and fork choice at "+width);
      await p.context().close();
    }
    assert.deepEqual(errors,[]);
  }else if(process.env.ASTRA_SERIES){
    const [a,b]=await Promise.all([open(alex,true,1250,"dark",true),open(maya,false,390,"light",true)]);
    await a.dialog.locator(".as-challenges").click();
    await a.click("Events");
    await a.dialog.getByText("Schedule a ride").click();
    const form=a.dialog.locator(".ax-tour[open]");
    await form.getByPlaceholder("Sunday spin").fill("Bay circuit");
    const opt=name=>form.getByRole("combobox",{name,exact:true});
    await opt("Format").selectOption("series");

    await opt("Audience").selectOption("public");
    await a.click("Create event");

    await a.dialog.getByText("Bay circuit",{exact:true}).first().waitFor();
    const first=(x,name)=>x.dialog.getByRole("button",{name,exact:true}).first().click();
    await b.dialog.locator(".as-challenges").click();
    await b.click("Events");await first(b,"Join Jade");await b.dialog.getByText("Select ride").first().waitFor();
    await first(a,"Results");
    await a.dialog.getByText("Manage captains").first().click();
    await a.dialog.getByRole("combobox",{name:"Jade captain"}).selectOption({label:"Maya Ellis"});
    await a.click("Set Jade captain");
    await a.dialog.getByText("Captain updated").waitFor();
    await first(b,"Results");
    await b.dialog.getByText("Jade · Set team plan").first().click();
    await b.dialog.getByRole("combobox",{name:"Team plan"}).selectOption("sprint");
    await b.click("Share with team");
    await b.dialog.getByText("Team plan updated").waitFor();
    await b.shot("series-team");
    await a.dialog.getByText("Standings",{exact:true}).first().click();
    await a.dialog.getByText("Points & divisions").first().click();
    await a.shot("series-standings");
    for(const x of [b,a]){
      await first(x,"Select ride");
      await x.dialog.getByText("Ready · Bay circuit").waitFor();
      await x.click("Start ride");
    }
    await a.dialog.getByText(/Lap 1\/4/).first().waitFor();
    await b.dialog.getByText(/Open · Lap/).first().waitFor();
    await a.p.waitForTimeout(2500);
    await b.shot("series-qualifier");
    for(const x of [b,a])await x.click("Pause");
    assert.deepEqual(errors,[]);
    console.log("PASS Championship creation, enrolment, team plans, captain selection, standings, open qualifier scoring");
  }else if(process.env.ASTRA_EVENT){
    const [a,b]=await Promise.all([open(alex,true,1250,"dark",true),open(maya,false,390,"light",true)]);
    await a.dialog.locator(".as-challenges").click();
    await a.click("Events");
    await a.dialog.getByText("Schedule a ride").click();
    const form=a.dialog.locator(".ax-tour[open]");
    await form.getByPlaceholder("Sunday spin").fill("Bay circuit");
    const opt=name=>form.getByRole("combobox",{name,exact:true});
    const kind=process.env.RACE_KIND||"race";
    await opt("Format").selectOption(kind);
    if(kind==="race")await opt("Course").selectOption("lake");
    else assert.equal(await opt("Course").count(),0);
    await opt("Audience").selectOption("public");
    await a.click("Create event");
    await a.dialog.getByText("Bay circuit",{exact:true}).waitFor();
    await b.dialog.locator(".as-challenges").click();
    await b.click("Events");await b.click("Join event");
    for(const x of [b,a]){
      await x.click("Select ride");
      await x.dialog.getByText("Ready · Bay circuit").waitFor();
    }
    for(const x of [a,b]){
      await x.dialog.locator(".ax-meet").scrollIntoViewIfNeeded();
      assert(await x.dialog.locator(".ax-meet button").first().evaluate(el=>{
        const {backgroundColor,color}=getComputedStyle(el);
        return backgroundColor!==color;
      }));
    }
    await a.shot("clubhouse");await b.shot("event-phone");
    for(const x of [a,b])await x.click("Start ride");
    await a.dialog.getByText(/Maya Ellis/).first().waitFor();
    await b.dialog.getByText(/Alex Jones/).first().waitFor();
    assert.equal((await rideWorld(env,alex,{op:"list"})).riders.length,0);
    if(kind!=="race"){
      await a.dialog.getByText(/Lap 1\//).first().waitFor();
      await a.click("Race controls");await a.click("Pull");await a.click("Lead out");
      await b.click("Race controls");await b.click("Peel off");
      await a.shot(kind+"-race");await b.shot(kind+"-race-phone");
      assert.deepEqual(errors,[]);
    }else await a.shot("event");
    for(const x of [b,a])await x.click("Pause");
    await a.p.waitForTimeout(850);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_astra_here").get().n,0);
    assert.deepEqual(errors,[]);
    console.log("PASS scheduled event, phone and desktop peloton, privacy and cleanup");
  }else if(process.env.ASTRA_WHEEL){
    const a=await open(alex,true,1280,"dark",true);
    // Keep one mutual friend just ahead, one lane to the left. Use the
    // real presence store so eligibility, prediction and expiry still run.
    let session,meet;
    await a.p.route("**/api/fitness/ride-world",async r=>{
      const {op,edge,dir,s,speed,pick,sampleMs}=r.request().postDataJSON();
      if(op==="join"||op==="move"){
        assert.ok(Number.isInteger(sampleMs),"include the age of this physics tick");
        const friend=await rideWorld(env,maya,{op:session?"move":"join",session,edge,dir,s:s+dir*10,
          speed:Math.max(2,speed),pick,lane:.4,meet,sampleMs});
        session=friend.session;
      }
      await r.fallback();
    });
    await a.choose("Route","lake");
    await a.choose("Ride with","friends");
    await a.click("Start ride");
    await a.click("Race controls");
    const riders=a.dialog.getByRole("combobox",{name:"Friend ahead"});
    await riders.waitFor();
    const option=riders.locator("option").filter({hasText:"Maya Ellis"});
    await riders.selectOption(await option.getAttribute("value"));
    const power=a.dialog.locator(".rh-cell[data-k=power] b"),initial=await power.innerText();
    await a.click("Hold a wheel");
    const release=a.dialog.getByRole("button",{name:"Release wheel"});
    await release.waitFor();
    assert.equal(await release.getAttribute("aria-pressed"),"true");
    await a.dialog.locator(".aw-wheel small").filter({hasText:/m ahead/}).waitFor();
    await a.p.waitForRequest(req=>{
      if(!req.url().endsWith("/api/fitness/ride-world"))return false;
      const {op,lane}=req.postDataJSON();
      return op==="move"&&lane<1;
    });
    assert.equal(await power.innerText(),initial);
    for(const [width,height] of [[1280,900],[390,844]]){
      await a.p.setViewportSize({width,height});
      assert(await a.dialog.locator(".aw-wheel").evaluate(el=>{
        const [rider,key,hint]=Array.from(el.children,item=>item.getBoundingClientRect());
        return key.height>=44&&rider.height>=44&&key.left>=rider.right&&
          hint.top>=Math.max(key.bottom,rider.bottom)&&el.scrollWidth<=el.clientWidth+1;
      }),"Keep the rider, release control and gap clear at "+width);
      assert(await a.dialog.locator(".al-react").evaluate(el=>{
        const keys=Array.from(el.querySelectorAll("button"));
        return keys.length===8&&el.scrollWidth<=el.clientWidth+1&&keys.every(key=>
          key.getBoundingClientRect().height>=44&&key.scrollWidth<=key.clientWidth+1);
      }),"Keep signals legible and tappable at "+width);
      await a.shot("hold-wheel-"+width);
    }
    await a.click("Move right");
    const hold=a.dialog.getByRole("button",{name:"Hold a wheel"});
    await hold.waitFor();
    assert.equal(await hold.getAttribute("aria-pressed"),"false");
    const pulse=()=>a.p.waitForRequest(req=>req.url().endsWith("/api/fitness/ride-world")&&req.postDataJSON().op==="move");
    await a.click("Set regroup");
    const sent=await pulse();
    assert.equal(sent.postDataJSON().meet,-3,"Only Cypress Café's public pin travels");
    await a.click("Cancel regroup");
    meet=-3;
    await a.dialog.locator(".aw-meet").getByText(/Maya Ellis .*Cypress Café/).waitFor();
    await a.click("Join regroup");
    assert.equal((await pulse()).postDataJSON().meet,undefined,"Never forward a friend's invitation");
    await a.click("Leave regroup");
    await a.click("Race controls");
    await a.click("Pause");
    await rideWorld(env,maya,{op:"leave",session});
    await a.click("Finish");
    const report=a.dialog.locator(".as-analysis");
    await report.getByText("Group position",{exact:true}).waitFor();
    await report.locator("summary").click();
    await report.getByText(/average round trip/).waitFor();
    for(const [width,height] of [[320,568],[1280,900]]){
      await a.p.setViewportSize({width,height});
      await report.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      assert(await report.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Fit ride analysis at "+width);
      await a.shot("analysis-"+width);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Hold a wheel, unchanged power, steering release and mutual regroup privacy");
  }else if(process.env.ASTRA_WATCH){
    const a=await open(alex,true,1280,"dark",true);
    const {session}=await rideWorld(env,maya,{op:"join",s:712,speed:6,dir:1,edge:16,pick:0,
      kit:[1,3,2,1,4,2,1,1],broadcast:{seconds:35,metres:155}});
    const timer=setInterval(()=>rideWorld(env,maya,{op:"move",session,s:724,speed:6,dir:1,edge:16,pick:0,
      kit:[1,3,2,1,4,2,1,1],broadcast:{seconds:37,metres:167}}).catch(()=>{}),2000);
    try{
      await a.click("Watch live");
      const theatre=a.p.locator("dialog.al-theatre"),camera=theatre.getByLabel("Spectator camera");
      await theatre.getByText("Maya Ellis · Opal Bay").waitFor();
      await camera.selectOption("aerial");
      await theatre.locator("canvas.al-video[data-ready]").waitFor();
      await a.shot("aerial");
      await camera.selectOption("wide");await a.p.waitForTimeout(1120);
      await a.shot("wide");
      await camera.selectOption("map");await theatre.locator(".al-overview[data-ready]").waitFor();
      await theatre.getByRole("button",{name:"Zoom in"}).click();
      await camera.selectOption("chase");await theatre.locator(".al-video").waitFor();
      assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_world").get().n,1);
      clearInterval(timer);await rideWorld(env,maya,{op:"leave",session});
      await theatre.getByText("No live rides yet").waitFor();
      assert(await theatre.locator(".al-video").isHidden());
      await a.p.keyboard.press("Escape");
      await theatre.waitFor({state:"detached"});
      assert.deepEqual(errors,[]);
      console.log("PASS Astra spectate camera changes, map, live revocation and cleanup");
    }finally{clearInterval(timer);}
  }else if(process.env.ASTRA_LIVE){
    const a=await open(maya,false,390,"dark",true);
    // Imported course matching uses Web Crypto, so both browsers need a secure origin.
    const b=await open(alex,false,1120,"light",true);
    const gpx={name:"Seabreeze.gpx",mimeType:"application/gpx+xml",buffer:Buffer.from(
      '<gpx version="1.1"><trk><name>Seabreeze</name><trkseg><trkpt lat="52.601" lon="1.30"><ele>14</ele></trkpt><trkpt lat="52.602" lon="1.31"><ele>28</ele></trkpt><trkpt lat="52.610" lon="1.32"><ele>87</ele></trkpt></trkseg></trk></gpx>')};
    const course=async x=>{
      await x.dialog.getByLabel("GPX course").setInputFiles(gpx);
      await x.dialog.locator(".al-tour").getByRole("heading",{name:"Seabreeze",exact:true}).waitFor();
    };
    let weather=0;
    await a.p.route("**/api/fitness/routes/plan",r=>r.fulfill({json:{plan:{route:{
      name:"Hill plan",surface:"gravel",coords:[[1.324,52.601,12],[1.332,52.612,75]]
    }}}}));
    await a.p.route("**/api/fitness/ride-weather",r=>{
      weather++;
      const {lat,lon}=r.request().postDataJSON();
      assert.equal(lat,52.6);assert.equal(lon,1.32);
      return r.fulfill({json:{hours:[{t:Date.now()-1000,temp:15,code:2,wind:13,dir:250}]}});
    });
    await a.dialog.locator(".as-explore-earth").click();
    await a.click("Use planned route");
    await a.dialog.locator(".al-tour").getByRole("heading",{name:"Hill plan",exact:true}).waitFor();
    assert.equal(await a.dialog.getByLabel("Road surface").inputValue(),"Gravel");
    assert.equal(weather,0);
    await a.click("Display");
    await a.choose("Conditions","forecast");
    await a.dialog.getByText(/Forecast · 13 km/).waitFor();
    assert.equal(weather,1);
    await a.click("Ride");
    await course(a);
    await a.choose("Road surface","Gravel");
    await a.click("Garage");
    await a.choose("Jersey","3");await a.choose("Bike","1");await a.choose("Wheels","2");
    await a.click("Save kit on device");await a.dialog.getByText("Kit saved").waitFor();
    await a.click("Ride");
    await a.choose("Ride with","friends");
    const live=a.dialog.getByLabel("Broadcast to mutual friends");
    assert(!await live.isChecked());await live.check();
    await a.click("Start ride");
    await a.dialog.locator(".al-load").waitFor({state:"hidden"});
    await a.click("Race controls");await a.click("Move left");await a.click("Brake");
    await a.click("Release brake");await a.shot("race");
    assert.match(await a.dialog.locator(".al-racing").innerText(),/Gravel/);
    assert(await a.dialog.locator(".al-turn").isHidden());
    await b.click("Watch live");
    const theatre=b.p.locator("dialog.al-theatre");
    await theatre.getByText("No live rides yet").waitFor();
    await theatre.getByRole("button",{name:"Close",exact:true}).click();
    await b.dialog.locator(".as-explore-earth").click();
    await course(b);await b.click("Watch live");
    await theatre.getByText("Maya Ellis · Seabreeze").waitFor();
    const waitForView=async dialog=>{
      await dialog.locator(gpu?"canvas.al-video[data-ready]":".al-overview[data-ready]").waitFor();
      await dialog.locator(".al-wait").waitFor({state:"hidden"});
    };
    await waitForView(theatre);
    assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fs_world").get().n,1);
    await b.shot("spectator");
    // A hidden or covered window keeps recording, so it keeps its place for
    // friends: the same session carries on posting and the viewer's ride stays.
    const riding=()=>sql.prepare("SELECT session,updated FROM fs_world").get();
    const seen=riding();
    const cover=on=>a.p.evaluate(on=>{
      if(on){
        Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});
        Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>"hidden"});
      }else{delete document.hidden;delete document.visibilityState;}
      document.dispatchEvent(new Event("visibilitychange"));
    },on);
    await cover(true);
    for(let i=0;;i++){
      await a.p.waitForTimeout(500);
      const now=riding();
      assert.equal(now?.session,seen.session,"a hidden window keeps its live session");
      if(i>=8&&now.updated>seen.updated+3500)break;
      assert(i<40,"a hidden window keeps posting its position");
    }
    assert(await theatre.getByText("Maya Ellis · Seabreeze").isVisible());
    await cover(false);
    await a.click("Pause");
    await theatre.getByText("No friends live on this course").waitFor();
    await theatre.getByRole("button",{name:"Close",exact:true}).click();
    await a.click("Finish");
    await a.click("Replay ride");
    await a.p.getByText("You · Seabreeze").waitFor();
    await a.p.getByLabel("Replay time").fill("1");
    await waitForView(a.p.locator("dialog.al-theatre"));
    await a.shot("replay");
    await a.p.locator(".al-theatre").getByRole("button",{name:"Close",exact:true}).click();
    const [download]=await Promise.all([a.p.waitForEvent("download"),a.click("Download ride card")]);
    assert.equal(download.suggestedFilename(),"Astra-ride.png");
    await a.click("Save ride");await a.dialog.waitFor({state:"hidden"});
    await a.p.locator("dialog#sheet[open]").waitFor();await a.p.keyboard.press("Escape");
    // (Fitness 12: the ride just saved is Today's own card, by its name; Astra starts from Ride)
    await a.p.getByRole("button",{name:"Today",exact:true}).click();
    const saved=a.p.getByRole("region",{name:"Today's ride",exact:true});
    await saved.getByRole("heading",{name:"Astra · Seabreeze",exact:true}).waitFor();
    await saved.getByRole("button",{name:"Open the ride",exact:true}).waitFor();
    await a.p.locator(".tabbar button.tab:not(.side-only)").filter({hasText:"Ride"}).first().click();
    await a.p.locator(".mx-pad:visible").filter({hasText:"Astra"}).first().click();
    await a.dialog.locator(".al-options").waitFor();
    await a.click("Garage");
    assert.equal(await a.dialog.getByRole("combobox",{name:"Jersey",exact:true}).inputValue(),"3");
    assert.equal(await a.dialog.getByLabel("Wheels").inputValue(),"2");
    await a.click("Ride");
    assert.equal(await a.dialog.locator(".as-route-name h3").innerText(),"Free ride");
    assert.deepEqual(errors,[]);
    console.log("PASS Astra launch, import, garage, broadcast privacy, spectating, replay and ride card");
  }else if(gpu || desktop) {
    const a=await open(alex,desktop,desktop?1440:process.env.ALPINE_PHONE?390:894,"dark");
    if(gpu){await checkWind(a.p);await checkRoadFilm(a.p);}
    if(desktop)await desktopSetup(a);
    if(process.env.ASTRA_ROUTE==="gpx"){
      await a.dialog.locator(".as-explore-earth").click();
      await a.dialog.getByLabel("GPX course").setInputFiles({name:"Highlands.gpx",mimeType:"application/gpx+xml",buffer:Buffer.from(
        '<gpx><rte><rtept lat="56.45" lon="-4.34"><ele>105</ele></rtept><rtept lat="56.46" lon="-4.34"><ele>139</ele></rtept><rtept lat="56.46" lon="-4.33"><ele>178</ele></rtept></rte></gpx>')});
      await a.dialog.locator(".al-tour").getByRole("heading",{name:"Highlands",exact:true}).waitFor();
      await a.choose("Road surface","Gravel");
    }else if(process.env.ASTRA_ROUTE)await a.choose("Route",process.env.ASTRA_ROUTE);
    if(process.env.ASTRA_GATE){
      await a.dialog.locator(".as-route-options").click();
      await a.choose("Start point",process.env.ASTRA_GATE);
    }
    await a.choose("Ride with",process.env.ASTRA_PELOTON?"race":"pace");
    await a.click("Display");
    assert.equal(await a.dialog.getByRole("combobox",{name:"Lighting"}).inputValue(),"day");
    if(process.env.ASTRA_WEATHER)await a.choose("Conditions",process.env.ASTRA_WEATHER);
    if(process.env.ALPINE_LIGHT)await a.choose("Lighting",process.env.ALPINE_LIGHT);
    if(process.env.ASTRA_SURFACE){
      await a.dialog.getByLabel("Surface pack").setInputFiles(process.env.ASTRA_SURFACE);
      await a.dialog.getByText("2K surfaces ready · Ultra").waitFor();
    }
    await a.dialog.getByLabel("Show frame rate").check();
    await a.shot("options");
    await a.click("Start ride");
    await a.dialog.locator(".al-load").waitFor({state:"hidden"});
    const road=a.dialog.locator("canvas.al-road");
    assert.equal(await road.isVisible(),gpu,(await a.dialog.innerText()).slice(-350));
    assert.equal(await a.dialog.getByRole("button",{name:/^(Camera|Vista|Rider)$/}).count(),0);
    await a.shot(process.env.ASTRA_ROUTE||"road");
    const target=a.dialog.getByLabel("Simulated power in watts"),power=a.dialog.locator(".rh-cell[data-k=power] b");
    await target.fill("1990");await target.press("Enter");
    await a.click("Increase Sim watts");await a.click("Increase Sim watts");
    assert.equal(await power.innerText(),"2000");
    assert.equal(await target.inputValue(),"2000");
    await a.shot("sprint");
    await target.fill("450");await target.press("Escape");
    assert.equal(await target.inputValue(),"2000");
    await target.fill("140");await target.press("Enter");
    assert.equal(await power.innerText(),"140");
    if(gpu)assert.match(await a.dialog.locator(".al-source").innerText(),
      renderer==="webgl"?/WebGL · [\d.…]+ fps/:renderer==="webgpu"?/WebGPU · [\d.…]+ fps/:/(WebGPU|WebGL) · [\d.…]+ fps/);
    assert.equal(await road.isVisible(),gpu,(await a.dialog.innerText()).slice(-260));
    if(desktop){
      await desktopRide(a);
      if(!gpu)await plannedTurn(a.p);
    }
    else await a.click("Pause");
    assert.deepEqual(errors,[]);
    console.log("PASS",gpu?"3D view":"Course map",desktop?"desktop setup, display and keyboard controls":"");
  } else {
    const [a,b]=await Promise.all([open(maya,false,390,"dark"),open(alex,true,1120,"light")]);
    await controllerTurn(b.p);
    await a.click("Garage");await a.click("Rider setup");
    const weight=a.dialog.getByLabel("Weight (kg)"),height=a.dialog.getByLabel("Height (cm)");
    assert.equal(await weight.inputValue(),"72");
    assert.equal(await height.inputValue(),"");
    await height.fill("23");
    await a.click("Ride");
    await a.click("Start ride");
    assert(await height.isVisible(),"Invalid fit opens the field for correction");
    assert.equal(await height.evaluate(node=>node.validity.rangeUnderflow),true);
    await height.fill("181");
    await weight.fill("74.5");
    await a.choose("Riding position","drops");
    await a.dialog.getByLabel("Save height and weight to Fitness").check();
    await a.click("Ride");
    await a.choose("Route","serra");
    await a.click("Display");
    await a.choose("Lighting","gold");
    await a.click("Garage");
    assert.equal(await height.inputValue(),"181");
    await a.dialog.getByText(/83.5 kg total/).waitFor();
    await a.click("Ride");
    await a.shot("pass");
    await a.dialog.getByRole("button",{name:"Hide map",exact:true}).waitFor();
    await a.dialog.getByRole("slider",{name:"Explore elevation along the route",exact:true}).waitFor();
    const atlas=a.dialog.locator(".al-atlas canvas");
    await atlas.scrollIntoViewIfNeeded();
    assert(await a.dialog.locator(".al-atlas .al-map-tools button").evaluateAll(keys=>keys.length===3&&keys.every(key=>{
      const box=key.getBoundingClientRect();
      return box.width>=44&&box.height>=44;
    })),"Full-size map controls in setup");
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
    await a.click("Hide map");
    assert(await atlas.isHidden());
    await a.choose("Route","free");
    await a.choose("Ride with","friends");
    await a.click("Start ride");
    await a.dialog.locator(".al-crowd").getByText("No friends riding yet").waitFor();
    await a.dialog.locator(".al-map-tools").waitFor();
    await a.click("World");
    await a.shot("overview");
    await a.click("Locate");
    await a.dialog.locator(".al-turn").getByText(/Orchard hills/).click();
    const announcement=a.dialog.locator(".al-turn-status");
    assert.match(await announcement.textContent(),/Selected Right, Orchard hills/);
    const island=a.dialog.locator(".al-turn button").first();
    assert.equal(await island.getAttribute("aria-keyshortcuts"),"1 ArrowLeft");
    await a.p.keyboard.press("ArrowLeft");assert.equal(await island.getAttribute("aria-pressed"),"true");
    assert.match(await announcement.textContent(),/Selected Left, Monte Fiamma/);
    await a.p.keyboard.press("ArrowRight");assert.equal(await island.getAttribute("aria-pressed"),"false");
    assert.match(await a.dialog.locator(".al-heading").innerText(),/Next · Orchard hills/);
    await a.p.keyboard.press("2");
    assert.match(await a.dialog.locator(".al-heading").innerText(),/Next · Opal Bay/);
    await a.p.keyboard.press("ArrowUp");
    assert.match(await a.dialog.locator(".al-heading").innerText(),/Next · Alba Marina/);
    await a.p.keyboard.press("ArrowRight");
    assert.match(await a.dialog.locator(".al-heading").innerText(),/Next · Orchard hills/);
    await a.shot("phone");
    await b.choose("Ride with","friends");
    const friend=b.dialog.locator(".al-list .rr-sensor").first();
    await friend.waitFor();
    assert(await friend.evaluate(row=>{
      const box=row.getBoundingClientRect();
      return row.querySelector("span").getBoundingClientRect().left-box.left>=10&&
        box.right-row.querySelector("b").getBoundingClientRect().right>=10&&box.height>=44;
    }),"Keep rider names and actions clear of the row corners");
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
    await a.p.locator(".mx-pad.mx-primary:visible").click();
    await a.dialog.getByText(/Recovered on this device/).waitFor();
    await a.click("Garage");await a.click("Rider setup");
    assert.equal(await height.inputValue(),"181");
    await a.click("Ride");
    assert.equal(await a.dialog.getByLabel("Ride with").inputValue(),"solo");
    await a.click("Display");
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
