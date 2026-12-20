// Exercise the actual self-contained Mac renderer without requiring a Mac
// to simulate the JS side of the native API and Bluetooth message handlers.
import {chromium,webkit} from "playwright";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import {cleanAct} from "../../functions/_fitness.js";
import {gunzipSync} from "node:zlib";
const gpu=!!process.env.ALPINE_GPU;
const browser=await (process.env.WEBKIT?webkit:chromium).launch(process.env.WEBKIT?{}:{
  executablePath:process.env.CHROMIUM,args:gpu?["--enable-unsafe-swiftshader","--use-angle=swiftshader"]:["--disable-webgl"]});
try{
  const errors=[],p=await browser.newPage({viewport:{width:1340,height:880},colorScheme:"dark"});
  p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  p.on("console",e=>{if(e.type()==="error"||e.type()==="warning")console.log(e.text().slice(0,155))});
  p.setDefaultTimeout(18000);
  await p.addInitScript(()=>{
    const store={},write=[];let online=false;

    window.observed={store,write,home:0,trainerWrites:[],setupRequests:[],blocked:[],checks:0};
    window.outputs=[];
    window.AudioContext=class extends AudioContext{
      constructor(...args){super(...args);window.outputs.push(this);}
    };
    Object.defineProperty(navigator,"bluetooth",{get(){throw Error("Mac requested browser Bluetooth");}});
    const shim={postMessage:async q=>{
      if(q.action==="ready"){window.observed.ready=true;return {available:true,engine:"11.5.1",nativeHome:true,fanBridge:true};}
      if(q.action==="begin"){
        if(!window.astraID||q.owner!==window.astraID||q.entry!==window.oneUse)return false;
        window.oneUse=null;
        return true;
      }
      if(q.action==="verifyAstra"){
        if(!window.astraID||q.owner!==window.astraID)throw Error("Unexpected standalone check");
        window.observed.checks++;
        return window.verified;
      }
      if(window.astraID&&(q.key==="pending"||q.action==="sync"||q.action==="relay"||
        (q.action==="api"&&q.path!=="/api/fitness/astra-setup"&&!(q.path==="/api/fitness/astra"&&
          ["handoff","companion"].includes(JSON.parse(q.body).op))))){
        window.observed.blocked.push(q.action);
        throw Error("InFlite bridge access from Astra-only rider");
      }
      if(q.action==="fan"){window.observed.fan=q.percent;return true;}
      if(q.action==="telemetry"){window.observed.mirror=q.values;return true;}
      if(q.action==="passport"){window.observed.passport=q;return true;}
      if(q.action==="metalFrame"){
        window.observed.packet=q.packet;
        // Only the last frame of each 32-frame sweep carries the skyline.
        if(q.packet.ridge)window.observed.ridge=q.packet.ridge;
        return true;
      }
      if(q.action==="metalStop"){window.observed.packet=null;return true;}
      if(q.action==="home"){window.observed.home++;return true;}
      if(q.action==="sync"){window.observed.pending=q.text;return true;}
      if(q.action==="status"){window.observed.status=q.text;return true;}
      if(q.action==="get")return store[q.key]||"null";
      if(q.action==="put")store[q.key]=q.value;
      if(q.action==="del")delete store[q.key];
      if(q.action==="export")write.push(q);
      if(q.action==="bluetooth"){
        const params=q.params;
        if(params.service===0x1826){
          const id="trainer",notify=(uuid,bytes)=>window.astraPeripheral({id,uuid,bytes});
          if(params.action==="pair")return {id,name:"Test trainer"};
          if(params.action==="diagnostics")return {rssi:-56,model:"Test bike",services:["1826"]};
          if(params.action==="read"&&params.uuid===0x2acc)return [0,0,0,0,8,32,0,0];
          if(params.action==="read"&&params.uuid===0x2ad8)return [30,0,232,3,1,0];
          if(params.action==="notify"&&params.uuid===0x2ada)window.machineStatus=bytes=>notify(0x2ada,bytes);
          if(params.action==="notify"&&params.uuid===0x2ad2)
            window.bikeTimer=setInterval(()=>{
              const watts=window.trainerPower??215;
              notify(0x2ad2,[68,0,16,14,180,0,watts&255,watts>>8]);
            },300);
          if(params.action==="write"&&params.uuid===0x2ad9){
            window.observed.trainerWrites.push(params.bytes);
            notify(0x2ad9,[128,params.bytes[0],1]);
          }
          if(params.action==="disconnect")clearInterval(window.bikeTimer);
          return true;
        }
        if(params.action==="reconnect"){
          if(params.id!=="strap"||params.service!==0x180d)throw Error("Wrong sensor");
          window.observed.reconnect=(window.observed.reconnect||0)+1;
          if(window.observed.reconnect===1)throw Error("Fixture out of range");
          return {name:"Pulse",id:"strap"};
        }
        if(params.action==="diagnostics")return {rssi:-63,battery:79,model:"H10",firmware:"1.4",services:["180D","180F"]};
        if(params.action==="pair")return {name:"Pulse",id:"strap"};
        if(params.action==="notify")setInterval(()=>window.astraPeripheral({id:"strap",uuid:0x2a37,bytes:[0,155]}),400);
      }
      if(q.action==="api"){
        if(!online||q.owner!==(window.astraID||"test"))throw Error("Offline rides must stay local");
        if(q.path==="/api/fitness/astra-setup"){
          window.observed.setupRequests.push(q.method);
          const latest=window.observed.savedSetup||{revision:0,setup:null};
          if(q.method==="GET")return {status:200,body:JSON.stringify(latest)};
          if(q.method!=="POST")throw Error("Unexpected setup method");
          const {revision,setup}=JSON.parse(q.body);
          if(revision!==latest.revision)return {status:409,body:JSON.stringify({...latest,error:"Setup changed"})};
          window.observed.savedSetup={revision:revision+1,setup};
          return {status:200,body:JSON.stringify(window.observed.savedSetup)};
        }
        if(q.path==="/api/fitness/astra"&&JSON.parse(q.body).op==="companion"){
          window.observed.companion=JSON.parse(q.body).action;
          return {status:200,body:JSON.stringify({id:"test-companion"})};
        }
        if(q.path==="/api/fitness/ride-world"){
          const req=JSON.parse(q.body),now=Date.now();
          const posts=window.observed.friendRequests??=[];
          posts.push(req);
          const group=[{id:"fixture-maya",name:"Maya Test",edge:4,s:740,dir:-1,pick:0,speed:9,lane:2.3,updated:now}];
          return {status:200,body:JSON.stringify({now,session:"mock-friend-ride",riders:group})};
        }
        if(q.path==="/api/fitness/acts"&&q.method==="POST"){
          window.observed.upload=q.body;
          return {status:200,body:JSON.stringify({kept:true})};
        }
        throw Error("Unexpected request");
      }
      return true;
    }};
    window.goOnline=async()=>{
      online=true;
      window.astraID=null;
      await window.astraSignedIn({id:"test",name:"Alex Jones",data:{profile:{weight:71,heightCm:181,ftp:260}}});
    };
    window.goStandalone=async()=>{
      online=true;
      window.astraID="astra-"+"a".repeat(32);
      window.oneUse=crypto.randomUUID();
      await window.astraSignedIn({id:window.astraID,name:"test_rider",astraAccount:true});
      return window.oneUse;
    };
    Object.defineProperty(window,"webkit",{value:{messageHandlers:{astra:shim}},configurable:true});
  });
  await p.route("https://astra.test/*",async r=>{
    const filename=new URL(r.request().url()).pathname.slice(1);
    if(!/^[a-z]+\.(html|js|css|svg)$/.test(filename))return r.abort();
    await r.fulfill({body:await readFile(resolve(process.argv[2],filename)),contentType:filename.endsWith(".html")?"text/html":filename.endsWith(".js")?"text/javascript":filename.endsWith(".svg")?"image/svg+xml":"text/css"});
  });
  await p.goto("https://astra.test/index.html");
  const shot=async key=>{if(process.env.ALPINE_SHOTS)await p.screenshot({path:process.env.ALPINE_SHOTS+"/mac-"+key+".png",caret:"initial"})};
  const button=name=>p.getByRole("button",{name,exact:true});
  await p.waitForFunction(()=>window.observed.ready);
  const launch=options=>p.evaluate(opts=>window.astraLaunch(opts),options);
  const entry=await p.evaluate(()=>window.goStandalone());
  assert(!await launch({}));
  assert(!await launch({entry:"stale"}));
  assert(!await launch({entry,watch:true}));
  assert(!await launch({entry,destination:"clubhouse"}));
  await assert.rejects(p.evaluate(()=>fetch("/api/fitness/me")),/Unavailable for Astra/);
  assert(await launch({entry,destination:"garage",companion:true}));
  await p.locator(".ag-cloud > summary").click();
  await button("Save to Astra").click();
  await button("Load from Astra").click();
  await button("Load setup").click();
  await p.getByText("Setup loaded on this device.",{exact:true}).waitFor();
  assert.deepEqual(await p.evaluate(()=>window.observed.setupRequests),["GET","POST","GET"]);
  await button("Devices").click();
  assert(await p.getByLabel(/Share directions and live readings/).isChecked());
  assert.equal(await p.getByLabel(/Allow Companion to shift/).count(),0);
  await assert.rejects(p.evaluate(()=>fetch("/api/fitness/astra",{method:"POST",
    headers:{"X-Inflite-Route-Owner":window.astraID},body:JSON.stringify({op:"companion",action:"command",kind:"shift"})})),/Unavailable for Astra/);
  await button("Ride").click();
  await button("Change route").click();
  await button("Plan by time").click();
  await p.locator(".as-duration").selectOption("90");
  await p.locator('.as-timed-option[data-route="serra"]').click();
  await p.locator(".as-time-summary").filter({hasText:"90 min"}).waitFor();
  await shot("time-map");
  await p.evaluate(()=>{window.verified="true";});
  await button("Start ride").click();
  await p.locator(".rr-note").filter({hasText:/licence|account|connection/i}).waitFor();
  assert.equal(await p.evaluate(()=>window.observed.checks),1);
  assert.deepEqual(await p.evaluate(()=>window.observed.trainerWrites),[]);
  await p.evaluate(()=>{window.verified=true;});
  await button("Start ride").click();
  await button("Pause").waitFor();
  await p.locator(".al-home-time").filter({hasText:/Back in ~\d+ min/}).waitFor();
  await p.waitForFunction(()=>["open","update"].includes(window.observed.companion));
  await p.waitForTimeout(2400);
  await button("Pause").click();
  await button("Keep for later").click();
  await p.locator(".rr").waitFor({state:"detached"});
  assert(!await launch({entry}),"Entry cannot be replayed");
  const next=await p.evaluate(()=>window.oneUse=crypto.randomUUID());
  assert(await launch({entry:next}));
  await p.evaluate(()=>{window.verified=false;});
  await button("Resume").click();
  await p.locator(".rr-note").filter({hasText:/licence|account|connection/i}).waitFor();
  assert.equal(await p.evaluate(()=>window.observed.checks),3);
  assert(await p.evaluate(()=>!!window.observed.store["ride-in-progress"]));
  await button("Finish").click();
  await p.locator(".as-time-result").filter({hasText:"90 min"}).waitFor();
  await button("Save FIT on Mac").click();
  await p.locator(".rr").waitFor({state:"detached"});
  const solo=await p.evaluate(()=>window.observed);
  assert(solo.write.some(r=>r.name.endsWith(".fit")&&r.base64.length>70));
  assert(!solo.upload&&!solo.store.pending&&!solo.store["ride-in-progress"]);
  assert.deepEqual(solo.blocked,[]);
  await p.evaluate(()=>window.astraSignedIn({}));
  assert(!await launch({entry:next}));
  await p.evaluate(()=>window.goOnline());
  assert(await launch({}),"InFlite sign-in must never need an Astra key or entry check");
  assert.equal(await p.evaluate(()=>window.observed.checks),3);
  assert.deepEqual(errors,[]);
  console.log("PASS Mac Astra account, native entry, start/resume, private setup, FIT-only save and InFlite switch");
  await p.reload();
  await p.waitForFunction(()=>window.observed.ready);
  if(process.env.ASTRA_LAUNCH){
    const destinations={
      crossing:'button[data-expedition="grand"][aria-expanded=true]',
      ride:".al-options[data-area=Ride] .as-route-change",
      explore:".ae-region select",
      race:'[data-astra-deck="Grand Tour"][aria-expanded=true]',
      clubhouse:'[data-astra-deck="Events"][aria-expanded=true]',
      garage:".al-options[data-area=Garage] #as-Garage",
      progress:'[data-astra-deck="Passport"][aria-expanded=true]'
    };
    for(const [destination,selector] of Object.entries(destinations)){
      await p.evaluate(()=>{
        window.observed.store.astra=JSON.stringify({rides:8,distance:96851,gain:0,peaks:[],records:{},weeks:{},roads:[]});
        return window.goOnline();
      });
      assert(await launch({destination}));
      const target=p.locator(selector);
      await target.waitFor();
      if(destination==="crossing")await button("Load stage 1").waitFor();
      if(destination==="garage"&&gpu)await target.getByRole("slider",{name:"Rotate rider"}).waitFor();
      const box=await target.boundingBox();
      assert(box.y>=0&&box.y+Math.min(42,box.height)<=p.viewportSize().height,destination+" must be in view");
      if(destination==="ride"){
        await button("Change route").press("Enter");
        const picker=p.getByRole("dialog",{name:"Choose a route"});
        await picker.getByRole("searchbox",{name:"Search routes"}).fill("lumiere");
        const summit=picker.locator('button[data-route="summit1"]');
        await summit.waitFor();
        await shot("route-picker");
        await picker.getByRole("searchbox",{name:"Search routes"}).press("Enter");
        await picker.waitFor({state:"hidden"});
        assert.equal(await p.locator(".as-route-name h3").innerText(),"Col de Lumière");
      }
      if(destination==="garage"){
        assert.deepEqual(await p.evaluate(()=>window.observed.setupRequests),[]);
        await p.locator(".ag-cloud > summary").click();
        await button("Save to cloud").click();
        await p.getByText("Setup saved to InFlite.",{exact:true}).waitFor();
        await button("Load from cloud").click();
        await button("Load setup").click();
        await p.getByText("Setup loaded on this device.",{exact:true}).waitFor();
        assert.deepEqual(await p.evaluate(()=>window.observed.setupRequests),["GET","POST","GET"]);
        assert.deepEqual(await p.evaluate(()=>JSON.parse(window.observed.store["alpine-kit"])),
          await p.evaluate(()=>window.observed.savedSetup.setup));
      }
      await p.waitForFunction(()=>window.observed.passport?.rides===8&&window.observed.passport.distance===97);
      assert.deepEqual(await p.evaluate(()=>window.observed.trainerWrites),[]);
      await p.reload();
      await p.waitForFunction(()=>window.observed.ready);
    }
    assert.deepEqual(errors,[]);
    console.log("PASS native home navigation, all seven Astra destinations and rider passport");
    if(gpu)await p.evaluate(()=>window.astraMetalEnable(120));
  }
  assert(!await launch({}));
  const setup={kit:[1,0,0,0,0,0,0,0],style:{},psi:80,slots:[null,null,null],bike:9,position:"hoods"};
  const requestSetup=(owner,body)=>p.evaluate(async({owner,body})=>{
    const headers=new Headers({"Content-Type":"application/json"});
    if(owner)headers.set("X-Inflite-Route-Owner",owner);
    const res=await fetch("/api/fitness/astra-setup",{headers,method:body?"POST":"GET",body:JSON.stringify(body)});
    return [res.status,await res.json()];
  },{owner,body});
  const update={revision:0,setup},saved={revision:1,setup};
  await p.evaluate(()=>window.astraSignedIn({id:"test",offline:true}));
  await assert.rejects(requestSetup("test",update),/Reconnect to InFlite/);
  assert(await launch({}));
  assert.equal(await p.locator(".rr-modes,.rr-alpine").count(),0);
  await button("Devices").click();
  await p.getByText("Mac Bluetooth",{exact:true}).waitFor();
  const split=async(left,right)=>{
    const [a,b]=await Promise.all([left,right].map(selector=>p.locator(selector).boundingBox()));
    assert(a.width>400&&b.width>400&&a.x+a.width<b.x,left+" and "+right+" should use both Mac columns");
  };
  await split(".as-devices",".as-ready");
  await shot("devices");
  assert(!/compatible browser|Outdoor|Today · Weather/.test(await p.locator("body").innerText()));
  await button("Ride").click();
  await shot("setup");
  await p.locator(".as-challenges").click();
  await button("Climbs").click();
  await shot("climbs");
  assert((await p.locator("button.ax-row").first().boundingBox()).width>300);
  await p.locator("button.ax-row").filter({hasText:"Glacier Ridge"}).click();
  await p.locator(".al-tour").getByRole("heading",{name:"Glacier Ridge",exact:true}).waitFor();
  await p.getByRole("combobox",{name:"Ride with",exact:true}).selectOption("race");
  if(process.env.ASTRA_INTERVALS)await p.getByRole("combobox",{name:"Workout",exact:true}).selectOption(":intervals");
  await button("Display").click();
  await p.getByRole("combobox",{name:"Season",exact:true}).selectOption("winter");
  await p.getByRole("combobox",{name:"Frame target",exact:true}).selectOption("90");
  await split(".as-display",".ax-graphics");
  await shot("display");
  assert.equal(await p.evaluate(()=>window.outputs.length),0);
  await p.getByRole("slider",{name:"Ride volume"}).fill("0");
  await button("Devices").click();
  await p.getByLabel(/Remember and reconnect/).check();
  await p.getByRole("button",{name:/Heart rate/}).first().click();
  await p.getByText("Pulse",{exact:false}).first().waitFor();
  await p.getByText(/79% battery · -63 dBm/).waitFor();
  await button("Start ride").click();
  await p.locator(".al-load").waitFor({state:"hidden"});
  // The hidden pairing sheet can also contain this live reading.
  await p.locator(".rh-bar").getByText("155",{exact:true}).waitFor();
  await p.waitForFunction(()=>window.observed.mirror?.["Heart rate"]==="155 bpm"&&window.observed.mirror.road.includes("Glacier"));
  assert.match(await p.evaluate(()=>window.observed.mirror.profile),/^[0-9]{66}$/);
  if(process.env.ASTRA_LAUNCH&&gpu){
    await p.waitForFunction(()=>window.observed.packet?.actors.length>1&&window.observed.ridge);
    const {packet,ridge}=await p.evaluate(()=>({packet:window.observed.packet,ridge:window.observed.ridge}));
    assert.equal(packet.road.length,268);
    assert.equal(ridge.length,64);
    assert(ridge.every(v=>Number.isInteger(v)&&v>=0&&v<=255));
    assert.equal(packet.air.length,10);
    assert(packet.air.every(v=>Number.isFinite(v)&&Math.abs(v)<=2));
    assert.equal(packet.flex.length,packet.actors.length*2);
    assert(packet.flex.every((v,i)=>Number.isFinite(v)&&(i%2?Math.abs(v)<=1:v>=160&&v<=175)));
    assert.equal(packet.gaze.length,packet.actors.length*2);
    assert.equal(packet.hands.length,packet.actors.length*2);
    assert(packet.hands.every((v,i)=>Number.isFinite(v)&&v>=(i%2?0:-1)&&v<=1));
    assert(packet.gaze.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=(i%2?.08:.82)));
    assert(packet.actors.length<=12&&packet.actors.every(r=>r.length===13&&r.every(Number.isFinite)));
  }
  await p.evaluate(()=>window.astraPeripheral({id:"strap"}));
  await p.waitForFunction(()=>window.observed.reconnect>=2&&window.observed.mirror["Heart rate"]==="155 bpm");
  assert.equal(await p.locator("canvas.al-road").isVisible(),gpu);
  assert.equal(await p.evaluate(()=>window.outputs.length),0);
  await button("Ride sounds").click();
  await p.waitForFunction(()=>window.outputs.at(-1)?.state==="running");
  await button("Ride sounds").click();
  await p.waitForFunction(()=>window.outputs.every(ctx=>ctx.state==="closed"));
  await button("Ride sounds").click();
  await p.waitForFunction(()=>window.outputs.at(-1).state==="running");
  if(process.env.ASTRA_INTERVALS){
    await p.locator(".ac-step").getByText("105% FTP",{exact:true}).waitFor();
    await p.waitForFunction(()=>window.observed.mirror.next?.includes("105% FTP · Next 50% FTP"));
    assert(await p.locator(".ac-step").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await p.locator(".rr-note").waitFor({state:"hidden",timeout:6000});
  await shot("ride");
  if(process.env.ASTRA_INTERVALS){
    await button("Increase Intensity").click();
    await p.locator(".ac-step").getByText("110% FTP",{exact:true}).waitFor();
  }
  await p.waitForTimeout(2600);
  await p.evaluate(()=>window.astraSleep());
  await button("Keep for later").click();
  await p.waitForFunction(()=>window.outputs.every(ctx=>ctx.state==="closed"));
  assert.deepEqual(await p.evaluate(()=>window.observed.mirror),{});
  if(process.env.ASTRA_LAUNCH&&gpu)assert.equal(await p.evaluate(()=>window.observed.packet),null);
  assert.equal(await p.evaluate(()=>JSON.parse(window.observed.store["ride-in-progress"]).ride.bunch.length),20);
  assert(await launch({}));
  await p.getByText(/Recovered on this device/).waitFor();
  if(process.env.ASTRA_INTERVALS)assert.match(await p.locator(".rr-data").innerText(),/110%/);
  assert.equal(await p.getByRole("combobox",{name:"Ride with",exact:true}).inputValue(),"race");
  await button("Devices").click();
  await p.waitForFunction(()=>window.observed.reconnect>=3);
  await p.getByText(/Pulse · Live/).first().waitFor();
  await button("Finish").click();
  await p.getByText("Avg heart rate").waitFor();
  assert(!await p.getByText("Avg power").count());
  assert(await p.locator(".rr-note").isHidden(),"Clear the sensor reconnect notice when reviewing the ride");
  await shot("finish");
  await button("Highlight reel").click();
  const theatre=p.locator(".al-theatre");
  await theatre.waitFor();
  if(gpu){
    await theatre.locator(".al-video[data-ready]").waitFor();
    await shot("tv");
    const record=button("Export clip");
    if(await record.isVisible()){
      await record.click();
      await p.getByText("Download video",{exact:true}).waitFor({timeout:55000});
      await p.getByText("Download video",{exact:true}).click();
      await p.waitForFunction(()=>window.observed.write.some(r=>r.base64.length>1000));
    }
  }
  await theatre.getByRole("button",{name:"Close",exact:true}).click();
  await button("Save FIT on Mac").click();
  await p.locator(".rr").waitFor({state:"detached"});
  const result=await p.evaluate(()=>window.observed);
  assert(result.write.some(r=>r.name.endsWith(".fit")&&r.base64.length>70));
  assert.equal(JSON.parse(result.store.pending).length,1);
  assert(result.store.astra);assert(!result.store["ride-in-progress"]);
  assert.equal(result.home,2);
  await p.evaluate(()=>window.astraSignedIn({}));
  assert(!await launch({}));
  await p.evaluate(()=>window.goOnline());
  await p.waitForFunction(()=>window.observed.store.pending==="[]");
  assert.equal(await p.evaluate(()=>JSON.parse(window.observed.upload.meta).id),JSON.parse(result.store.pending)[0].meta.id);
  await assert.rejects(requestSetup(),/Rider changed/);
  await assert.rejects(requestSetup("previous",update),/Rider changed/);
  assert.deepEqual(await requestSetup("test"),[200,{revision:0,setup:null}]);
  assert.deepEqual(await requestSetup("test",update),[200,saved]);
  assert.deepEqual(await requestSetup("test",update),[409,{...saved,error:"Setup changed"}]);
  assert.deepEqual(await requestSetup("test"),[200,saved]);
  assert.deepEqual(await p.evaluate(()=>window.observed.setupRequests),["GET","POST","POST","GET"]);
  console.log("PASS Mac Garage setup transfer, conflict and rider isolation");
  await p.evaluate(()=>{window.observed.upload=null;});
  assert(await launch({companion:true,sensors:{heart:"strap"}}));
  await button("Devices").click();
  assert(await p.getByLabel(/Share directions and live readings/).isChecked());
  assert(await p.evaluate(()=>window.observed.reconnect>=2));
  await p.getByText(/Pulse · Live/).first().waitFor();
  if(process.env.ASTRA_INTERVALS){
    await button("Ride").click();
    await p.getByRole("combobox",{name:"Workout",exact:true}).selectOption(":intervals");
    await button("Devices").click();
  }
  const trainer=p.locator('[data-sensor="trainer"]'),control=p.getByRole("combobox",{name:"Trainer control"});
  await trainer.click();
  await trainer.getByText("Disconnect").waitFor();
  await control.selectOption("erg");
  await p.getByText("Ride accessories",{exact:true}).click();
  assert.equal(await p.evaluate(()=>window.observed.fan),undefined);
  await p.getByRole("checkbox",{name:"Fan bridge"}).check();
  await button("Start ride").click();
  await p.locator(".al-load").waitFor({state:"hidden"});
  const turns=p.locator(".al-turn");
  await turns.waitFor();
  assert.equal(await turns.locator(".ac-ridge").count(),4);
  await p.keyboard.press("ArrowLeft");
  assert.equal(await turns.getByRole("button",{name:/^Left, Monte Fiamma/}).getAttribute("aria-pressed"),"true");
  await p.keyboard.press("ArrowRight");
  const chosen=turns.getByRole("button",{name:/^Right, Orchard hills/});
  assert.equal(await chosen.getAttribute("aria-pressed"),"true");
  await shot("junction");
  if(process.env.ASTRA_INTERVALS){
    await p.locator(".ac-step").getByText("273 W",{exact:true}).waitFor();
    await p.waitForFunction(()=>window.observed.mirror.next?.includes("273 W · Next 130 W"));
  }
  await p.waitForFunction(()=>window.observed.companion==="open"||window.observed.companion==="update");
  await p.waitForFunction(()=>window.observed.trainerWrites.some(b=>b[0]===5));
  // A high measured effort can exceed the controllable target range.
  await p.evaluate(()=>window.trainerPower=2000);
  await p.waitForFunction(()=>window.observed.mirror.Power==="2000 W");
  await p.waitForFunction(()=>window.observed.fan===100);
  assert.equal(await p.locator(".rh-cell[data-k=power] b").innerText(),"2000");
  assert(await p.locator(".rh-bar").evaluate(el=>el.querySelector("[data-k=cad]").offsetTop===el.querySelector("[data-k=hr]").offsetTop),"Keep cadence and heart rate on one row");
  await p.evaluate(()=>window.trainerPower=215);
  await p.waitForFunction(()=>window.observed.mirror.Power==="215 W");
  await p.waitForTimeout(2100);
  const sent=await p.evaluate(()=>{
    const n=window.observed.trainerWrites.length;
    window.machineStatus([2,2]);
    return n;
  });
  await p.getByText("Ride paused",{exact:true}).waitFor();
  await p.getByText(/Paused at the trainer/).waitFor();
  await p.waitForFunction(()=>window.observed.fan===0);
  await p.waitForFunction(()=>window.outputs.every(ctx=>ctx.state==="closed"));
  assert.equal(await control.inputValue(),"free");
  assert.equal(await p.locator(".rr-body > .rr-control:first-child").count(),1);
  assert(await control.evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight));
  await button("Devices").click();
  await trainer.getByText("Disconnect").waitFor();
  await trainer.getByText(/Test trainer · Live/).waitFor();
  await trainer.getByText("Smart trainer details").click();
  await trainer.getByText(/Test bike · BLE 1826/).waitFor();
  assert(await trainer.getByRole("button",{name:"Disconnect Smart trainer"}).isVisible());
  await trainer.getByText("Smart trainer details").click();
  await p.waitForFunction(()=>JSON.parse(window.observed.store["ride-in-progress"]||"null")?.ride?.s.t.length>1);
  const poses=await p.evaluate(()=>JSON.parse(window.observed.store["ride-in-progress"]).ride.replay.map(row=>row[9]));
  assert(poses.includes(true)&&poses.at(-1)===false);
  await shot("trainer-pause");
  await button("Resume").click();
  await p.locator(".al-load").waitFor({state:"hidden"});
  await p.getByText("215",{exact:true}).first().waitFor();
  await p.waitForFunction(()=>window.outputs.at(-1).state==="running");
  await button("Pause").click();
  await p.waitForFunction(()=>window.outputs.every(ctx=>ctx.state==="closed"));
  assert.equal(await p.evaluate(()=>window.observed.trainerWrites.length),sent);
  await button("Finish").click();
  await button("Save ride").click();
  await p.locator(".rr").waitFor({state:"detached"});
  const upload=await p.evaluate(()=>window.observed.upload);
  const meta=cleanAct(JSON.parse(upload.meta));
  assert.equal(meta.type,"fit");assert.equal(meta.indoor,true);
  assert.equal(meta.sum.astraMap,true);
  assert(meta.sum.route.length>=4&&meta.sum.route.length<=96);
  assert.equal(meta.sum.astraRidden.v,1);
  assert(meta.sum.astraRidden.native&&meta.sum.astraRidden.paths.length);
  assert(await launch({}));
  await p.getByRole("combobox",{name:"Ride with",exact:true}).selectOption("friends");
  const maya=p.getByRole("button",{name:/^Maya Test/});
  await maya.getByText(/Cycling now/).waitFor();
  await maya.click();
  await p.getByRole("checkbox",{name:"10-second roll-in assist"}).check();
  await button("Start ride").click();
  const countdown=p.getByRole("dialog",{name:"Join Maya Test"});
  await countdown.waitFor();
  await shot("live-friend-countdown");
  await p.keyboard.press("Escape");
  await countdown.waitFor({state:"detached"});
  const requests=()=>p.evaluate(()=>window.observed.friendRequests);
  assert(!(await requests()).some(r=>r.op==="join"),"Cancel must not publish a ride");
  await button("Start ride").click();
  await p.locator(".rr-body[data-phase=recording]").waitFor();
  await p.waitForFunction(()=>window.observed.friendRequests.some(r=>r.op==="join"));
  const joined=(await requests()).find(r=>r.op==="join");
  assert.equal(joined.edge,4);
  assert.equal(joined.dir,-1);
  assert.equal(joined.speed,9);
  assert(Math.abs(joined.s-740)<5);
  await p.locator(".al-load").waitFor({state:"hidden"});
  await shot("joined-friend");
  assert.equal(gunzipSync(Buffer.from(upload.file,"base64")).subarray(8,12).toString(),".FIT");
  assert.deepEqual(errors,[]);
  console.log("PASS bundled Astra, offline access, simulated BLE, race, recovery, highlights, saved FIT and mock online upload");
}finally{await browser.close()}
