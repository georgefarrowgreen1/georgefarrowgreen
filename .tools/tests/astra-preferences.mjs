// CHROMIUM=/usr/bin/chromium node .tools/tests/astra-preferences.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";

const site="https://astra.localhost";
const mime={".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml"};
const tap=(page,name)=>page.getByRole("button",{name,exact:true}).click();

test("Guided rider setup, private preferences, cloud road and Quick Ride remain account scoped",async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-webgl","--host-resolver-rules=MAP * ~NOTFOUND"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:760},reducedMotion:"reduce",serviceWorkers:"block"});
  page.setDefaultTimeout(7500);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url()),file=url.pathname.slice(1);
    if(url.origin===site&&!file)return route.fulfill({contentType:"text/html",body:'<!doctype html><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="interface.css">'});
    if(url.origin!==site||!mime[extname(file)]){errors.push("Unexpected request: "+file);return route.abort();}
    const body=await readFile(new URL("../../fitness/"+file,import.meta.url));
    return route.fulfill({contentType:mime[extname(file)],body});
  });
  await page.goto(site);
  await page.evaluate(async()=>{
    const {openRecorder}=await import("/ride-recorder.js");
    const data=new Map();
    const storage={
      async put(k,v){data.set(JSON.stringify(k),structuredClone(v));},
      async get(k){return structuredClone(data.get(JSON.stringify(k)));},
      async del(k){data.delete(JSON.stringify(k));}
    };
    const owner="fixture-rider";
    window.remote={revision:0,setup:null};
    window.privateRoad={revision:0,road:null};
    window.prefs=()=>storage.get(["astra-preferences",owner]);
    window.closeFixture=async()=>{
      window.editor.destroy();
      await navigator.locks.request("fitness:ride:"+owner,()=>{});
      await storage.del(["ride-in-progress",owner]);
    };
    window.approveMeter=async()=>{
      const prefs=await window.prefs();
      prefs.last.auto=true;
      await storage.put(["astra-preferences",owner],prefs);
      await storage.put(["sensors",owner],{power:"approved"});
      const ch=Object.assign(new EventTarget(),{
        value:new DataView(new Uint8Array([0,0,220,0]).buffer),
        async startNotifications(){this.dispatchEvent(new Event("characteristicvaluechanged"));}
      });
      const device=Object.assign(new EventTarget(),{id:"approved",gatt:{
        connected:true,
        connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async()=>ch})}),
        disconnect(){}
      }});
      window.pickers=0;
      Object.defineProperty(navigator,"bluetooth",{value:{
        getDevices:async()=>[device],
        requestDevice(){window.pickers++;throw Error("Unexpected picker");}
      }});
    };
    window.openRide=async opts=>{
      window.editor=await openRecorder({
        astra:true,astraOnly:true,astraAccount:true,profile:{},owner,storage,metric:true,
        current:()=>true,done(){},toast(s){throw Error(s);},saveNumbers(changes){window.numbers=changes;},
        loadWorld:()=>import("/alpine.js"),verifyAstra:async()=>true,
        accountSetup:async value=>value?(window.remote={setup:value.setup,revision:value.revision+1}):window.remote,
        accountRoad:async value=>value?(window.privateRoad={road:value.road,revision:value.revision+1}):window.privateRoad,
        ...opts
      });
    };
    await window.openRide({onboarding:true});
  });
  const inspect=async stage=>{
    const delta=await page.locator("dialog.rr").evaluate(el=>el.scrollWidth-el.clientWidth);
    assert.ok(delta<2,stage+" fits the viewport");
    if(process.env.ASTRA_PREF_SHOTS)await page.screenshot({path:process.env.ASTRA_PREF_SHOTS+"/"+stage+".png"});
  };
  await page.getByText("Rider fit",{exact:true}).first().waitFor();
  await inspect("rider");
  await page.getByRole("spinbutton",{name:"Weight (kg)"}).fill("71");
  await page.getByRole("checkbox",{name:"Remember height and weight on this device"}).check();
  await tap(page,"Next");
  await inspect("kit");
  await tap(page,"Next");
  await inspect("devices");
  await tap(page,"Next");
  await page.getByText("Cloud setup",{exact:true}).filter({visible:true}).waitFor();
  await inspect("ready");
  await tap(page,"Save setup");
  assert.equal((await page.evaluate(()=>window.prefs())).onboarded,true);
  assert.deepEqual(await page.evaluate(()=>window.numbers),{weight:71});
  await tap(page,"Change route");
  const routes=page.getByRole("dialog",{name:"Choose a route"});
  await routes.getByRole("searchbox",{name:"Search routes"}).fill("Lake Alba");
  await routes.getByRole("button",{name:/Lake Alba/}).click();
  await tap(page,"Add to favourites");
  await tap(page,"Display");
  await page.getByRole("combobox",{name:"Graphics",exact:true}).selectOption("balanced");
  await tap(page,"Garage");
  await page.locator("summary:visible").filter({hasText:"Cloud setup"}).click();
  await tap(page,"Save to Astra");
  await page.getByRole("button",{name:"Load from Astra"}).waitFor();
  const cloud=await page.evaluate(()=>window.remote.setup.preferences);
  assert.equal(cloud.display.quality,"balanced");
  assert.deepEqual(cloud.favorites,[{route:"lake",dir:1}]);
  assert.deepEqual(cloud.sensors,{wheelMM:2105,terrainScale:100});   // (full gradient feel by default since Astra 11.9.1)
  await tap(page,"Ride");
  await page.locator(".as-explore-earth").click();
  const file=page.getByLabel("GPX course",{exact:true});
  await file.setInputFiles({name:"fixture.gpx",mimeType:"application/gpx+xml",buffer:Buffer.from(
    '<gpx><trk><name>Local secret</name><trkseg><trkpt lat="1" lon="1"><ele>4</ele></trkpt><trkpt lat="1.01" lon="1.01"><ele>8</ele></trkpt></trkseg></trk></gpx>')});
  await page.getByText("Generated scenery",{exact:false}).waitFor();
  const backup=page.locator("summary:visible").filter({hasText:"Private road backup"});
  await backup.click();
  await tap(page,"Back up this road");
  await tap(page,"Save road");
  await page.getByRole("button",{name:"Load private road"}).waitFor();
  const road=await page.evaluate(()=>window.privateRoad.road);
  assert.deepEqual(Object.keys(road).sort(),["flat","line","surface"]);
  assert.ok(road.line.length>10);
  await tap(page,"Load private road");
  await tap(page,"Load road");
  await page.getByText("Private road",{exact:true}).first().waitFor();
  await backup.click();
  await tap(page,"Delete backup");
  await tap(page,"Delete road");
  await page.getByText("Private backup deleted.").waitFor();
  assert.deepEqual(await page.evaluate(()=>window.privateRoad),{revision:2,road:null});
  await tap(page,"Change route");
  await tap(routes,"Favourites");
  await routes.getByRole("button",{name:/Lake Alba/}).click();
  await tap(page,"Start ride");
  await page.getByRole("button",{name:"Pause"}).waitFor();
  const last=(await page.evaluate(()=>window.prefs())).last;
  assert.equal(last.route,"lake");
  assert.equal(last.auto,false,"No automatic launch with simulated power");
  await page.evaluate(async()=>{await window.closeFixture();await window.openRide({quickRide:true});});
  await page.getByRole("button",{name:"Start ride"}).waitFor();
  assert.equal(await page.locator(".as-route-name h3").innerText(),"Lake Alba");
  await page.evaluate(async()=>{await window.closeFixture();await window.approveMeter();await window.openRide({quickRide:true});});
  await page.getByRole("button",{name:"Pause"}).waitFor();
  assert.equal(await page.evaluate(()=>window.pickers),0);
  assert.equal((await page.evaluate(()=>window.prefs())).last.auto,true);
  await page.evaluate(async()=>{await window.closeFixture();await window.openRide({});});
  await page.getByRole("combobox",{name:"Workout",exact:true}).selectOption(":intervals");
  const repeats=page.getByRole("spinbutton",{name:"Repeats"});
  await repeats.fill("8");
  await repeats.blur();
  await tap(page,"Start ride");
  await page.getByRole("button",{name:"Pause"}).waitFor();
  await page.evaluate(async()=>{await window.closeFixture();await window.openRide({quickRide:true});});
  await page.getByRole("button",{name:"Start ride"}).waitFor();
  assert.equal(await repeats.inputValue(),"8");
  assert.equal((await page.evaluate(()=>window.prefs())).last.auto,false);
  assert.deepEqual(errors,[]);
});
