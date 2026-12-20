// Node 24 + Playwright. Feed simulated GATT notifications through the actual recorder in both shells.
import { chromium, webkit } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import { activityFromFit } from "../../fitness/formats.js";
import assert from "node:assert/strict";
import { routeFitness, meAnswer } from "./mocks/fitnessmock.mjs";
import { serveKit, KIT } from "./roofkit/serve.mjs";

async function exercise(engine, hub, width, theme) {
  const name = [engine.name(), hub ? "hub" : "standalone", width, theme].join("-");
  const b = "u-kit-0001";
  const terrain = engine === chromium && !!process.env.RECORDER_TERRAIN;
  const browser = await engine.launch(engine === chromium ? { executablePath: process.env.CHROMIUM, args:terrain?["--disable-webgl"]:[] } : {}),
    errors = [];
  const base = hub ? KIT : "https://fitness.localhost";
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width, height: width < 700 ? 844 : 930 },
    colorScheme: theme,
    locale: "en-GB",
    isMobile: width < 700,
    hasTouch: width < 700,
  });
  await ctx.addInitScript(() => {
    localStorage.setItem("fitness:welcomed", "true");
    localStorage.setItem("fitness:asked", String(new Date().setHours(0, 0, 0, 0)));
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
  if (process.env.RECORDER_MINIFIED) {
    const prefix = base + (hub ? "/fitness/" : "/");
    await ctx.route(prefix + "**", r => {
      const path = new URL(r.request().url()).pathname;
      const file = hub ? path.slice("/fitness/".length) : path.slice(1);
      const built = new URL("../../min/fitness/" + file, import.meta.url).pathname;
      if (!/^[a-z0-9/-]+\.(?:js|css)$/i.test(file) || !existsSync(built)) return r.fallback();
      return r.fulfill({ path: built });
    });
  }
  const account = meAnswer();
  // Exercise the first ride on WebKit. Chromium uses a populated activity library.
  if (engine===webkit) account.acts=[];
  const state=await routeFitness(ctx,base,{me:{...account,name:"Alex Jones",id:b,handle:"alex"}});
  await ctx.route(base + "/api/session", r=>r.fulfill({json:{signedIn:true,user:{id:b,name:"Alex Jones"}}}));
  await ctx.addInitScript(simulate=>{
    window.commands=[];
    const view=values=>new DataView(Uint8Array.from(values).buffer);
    class Characteristic extends EventTarget {
      constructor(id) { super(); this.id=id; }
      async readValue() {
        if(this.id===0x2acc)return view([0,0,0,0,12,32,0,0]);
        return this.id===0x2ad8?view([30,0,232,3,1,0]):view([0,0,100,0,1,0]);
      }
      send(bytes) {
        this.value=view(bytes);
        this.dispatchEvent(new Event("characteristicvaluechanged"));
      }
      async startNotifications() {
        const measurements={0x2ad2:[68,0,16,14,180,0,215,0],0x2a37:[0,142],0x2a63:[0,0,231,0]};
        if(this.id===0x2ad2)window.setTrainerData=bytes=>{measurements[this.id]=bytes;this.send(bytes);};
        if(measurements[this.id])this.timer=setInterval(()=>this.send(measurements[this.id]),100);
        if(this.id===0x2ada)window.trainerStatus=bytes=>this.send(bytes);
      }
      async writeValueWithResponse(bytes) {
        window.commands.push([...bytes]);
        if(bytes[0]===8 && bytes[1]===1)window.trainerStoppedAt=performance.now();
        setTimeout(()=>this.send([128,bytes[0],1]),10);
      }
    }
    const requestDevice=async({filters})=>{
      const device=new EventTarget();
      device.name="Simulated sensor";
      device.gatt={connected:true,async connect(){return this;},async getPrimaryService(){return this;},
        async getCharacteristic(id){return new Characteristic(id);},
        disconnect(){this.connected=false;device.dispatchEvent(new Event("gattserverdisconnected"));}};
      if(filters[0].services[0]===0x1826)window.trainer=device;
      return device;
    };
    Object.defineProperty(navigator,"bluetooth",{value:simulate?{requestDevice}:undefined});
    let id=0;
    Object.defineProperty(navigator,"geolocation",{value:{
      watchPosition(update) {
        window.watch=true;
        let tick=0;
        const at=Date.now();
        const sample=()=>update({timestamp:at+tick*1000,coords:{accuracy:3,latitude:52+tick++*0.0001,longitude:1,speed:11,altitude:85}});
        sample();id=setInterval(sample,500);return id;
      },
      clearWatch(n){clearInterval(n);window.watch=false;}
    }});
  },engine===chromium);
  const p=await ctx.newPage();
  let uploadOwner;
  p.on("request",r=>{
    if(r.url()===base+"/api/fitness/acts" && r.method()==="POST") uploadOwner=r.headers()["x-inflite-route-owner"];
  });
  p.on("pageerror",e=>{errors.push(e.message);console.log(e.stack);});
  p.on("console",m=>{if (m.type()==="error" && !m.text().includes("Failed to load resource")) console.log(m.text().slice(0,200));});
  p.setDefaultTimeout(9000);
  const tabs=p.locator(hub?'.fx-main-nav button':'.tabbar button.tab:not(.side-only)');
  const modal=p.locator("dialog.rr[open]");
  const click=name=>modal.getByRole("button",{name,exact:true}).click();
  const launch=async()=>{
    await tabs.nth(2).click();
    await p.locator(".rr-launch").click();
    await modal.waitFor();
  };
  const shot=async part=>{
    if(terrain)await p.waitForFunction(()=>!document.getElementById("as-Devices")?.getAnimations().length);
    if (process.env.RECORDER_SHOTS) await p.screenshot({path:process.env.RECORDER_SHOTS+"/"+name+"-"+part+".png"});
    assert(await modal.evaluate(el=>[el,...el.querySelectorAll(".rr-body,.rr-foot,.rr-panel,.rr-grid")].every(n=>n.scrollWidth<=n.clientWidth+1)));
  };
  const checkDevices=async()=>{
    const rows=modal.locator(".as-devices [data-sensor]");
    await p.waitForFunction(()=>!document.getElementById("as-Devices")?.getAnimations().length);
    assert(await rows.evaluateAll(list=>list.length===4&&list.every((row,i)=>{
      const box=row.getBoundingClientRect(),title=row.querySelector("span").getBoundingClientRect();
      const action=row.querySelector("button,b").getBoundingClientRect();
      const button=(row.querySelector("button")||row).getBoundingClientRect();
      return button.width>=44&&button.height>=44&&row.scrollWidth<=row.clientWidth+1&&
        title.left-box.left>=10&&action.left-title.right>=6&&box.right-action.right>=10&&
        (!i||box.top-list[i-1].getBoundingClientRect().bottom>=7);
    })),"Inset device labels, separate controls and full-size touch targets at "+p.viewportSize().width);
  };
  try {
    if(hub){
      await p.goto(KIT+"/?module=/fitness/roof/fitness.js&apps=weather,fitness");
      await p.waitForFunction(()=>!!window.kit?.ready);
      await p.evaluate(()=>window.kit.F.nav.go("/fitness/"));
    }else await p.goto(base+"/");
    await launch();
    await shot("setup");
    if(engine===chromium) {
      await click("Indoor");
      await modal.getByRole("combobox",{name:"Workout"}).selectOption(hub?":intervals":"ss-3x12");
      if(hub){
        const duration=modal.getByLabel("Work (s)",{exact:true});
        await duration.fill("5");
        await duration.blur();
        await modal.getByText("10:25 · 10 intervals").waitFor();
      }
      const ftp=modal.getByLabel("FTP (W)",{exact:true});
      if(await ftp.count()){await ftp.fill("240");await ftp.blur();}
      for (const kind of ["heart","power","trainer"]) {
        const sensor=modal.locator('[data-sensor="'+kind+'"]');
        await sensor.click();
        await sensor.getByText("Disconnect").waitFor();
      }
      if(terrain){
        await modal.locator(".rr-alpine").click();
        await modal.locator(".al-options").waitFor();
        await click("Devices");
        const meter=modal.locator('[data-sensor="power"]');
        await meter.locator("span").click();
        await meter.getByRole("button",{name:"Disconnect Power meter"}).waitFor();
        await checkDevices();
        const original=p.viewportSize();
        await p.setViewportSize(hub?{width:844,height:390}:{width:320,height:568});
        await p.evaluate(()=>window.trainer.name="SmartTrainerWithAnUnbrokenBluetoothName123456789");
        const trainerName=modal.locator('[data-sensor="trainer"]');
        await trainerName.getByText(/SmartTrainerWith/).waitFor();
        await checkDevices();
        await p.evaluate(()=>window.trainer.name="Simulated sensor");
        await trainerName.getByText(/Simulated sensor/).waitFor();
        await p.setViewportSize(original);
        await shot("devices");
        const mode=modal.getByRole("combobox",{name:"Trainer control"});
        assert.equal(await mode.locator('option[value="terrain"]').count(),0,"Intervals keep their targets");
        await click("Ride");
        await modal.getByRole("combobox",{name:"Workout",exact:true}).selectOption("");
        await click("Change route");
        const routes=p.getByRole("dialog",{name:"Choose a route"});
        await routes.getByRole("searchbox",{name:"Search routes"}).fill("Forca Bianca");
        await routes.getByRole("button",{name:/Forca Bianca/}).click();
        await click("Devices");
        await mode.selectOption("terrain");
        const shifting=modal.getByRole("checkbox",{name:"Virtual gears",exact:true});
        const phone=modal.getByRole("checkbox",{name:"Allow Companion to shift virtual gears",exact:true});
        const sharing=modal.getByRole("checkbox",{name:"Share directions and live readings",exact:true});
        assert(await phone.isDisabled()&&!await phone.isChecked());
        await sharing.check();
        await phone.check();
        await sharing.uncheck();
        assert(await phone.isDisabled()&&!await phone.isChecked(),"Stopping sharing withdraws shifting permission");
        const automatic=modal.getByRole("checkbox",{name:"Automatic gears · hold 80–95 rpm",exact:true});
        assert(await automatic.isChecked()&&await shifting.isChecked(),"Automatic gears are on by default");
        // The rest of this section shifts by hand.
        await automatic.uncheck();
        assert(await shifting.isChecked()&&!await automatic.isChecked());
        await p.evaluate(()=>{
          window.polls=0;
          window.pad={index:0,axes:[0],connected:true,mapping:"standard",
            buttons:Array.from({length:16},()=>({pressed:false}))};
          Object.defineProperty(navigator,"getGamepads",{value:()=>{window.polls++;return [window.pad];}});
        });
        await modal.getByText("Ride accessories",{exact:true}).click();
        await modal.getByRole("checkbox",{name:"Gamepad steering"}).check();
        const texture=modal.getByRole("combobox",{name:"Road feel"});
        assert(await texture.isHidden());
        await modal.getByRole("checkbox",{name:"Road surface resistance"}).check();
        assert.equal(await texture.inputValue(),"0.5");
        await texture.selectOption("1");
        await shot("terrain");
        assert.deepEqual(await p.evaluate(()=>window.commands),[]);
        await click("Start ride");
        await p.waitForFunction(()=>window.commands.some(c=>c[0]===17));
        assert.deepEqual(await p.evaluate(()=>window.commands.find(c=>c[0]===17)),[17,0,0,0,0,45,34]);
        await click("Increase gear");
        await modal.getByText("Gear 7",{exact:true}).waitFor();
        await p.keyboard.press("-");
        await modal.getByText("Gear 6",{exact:true}).waitFor();
        // A suspended window may not poll at all between losing and
        // regaining focus. A replacement controller can reuse the slot too.
        for(const cause of ["blur","visibilitychange","gamepaddisconnected"]){
          await p.waitForFunction(()=>window.polls>=2);
          await p.evaluate(cause=>{
            (cause==="visibilitychange"?document:window).dispatchEvent(new Event(cause));
            window.pad.buttons[5].pressed=true;
            window.polls=0;
          },cause);
          await p.waitForFunction(()=>window.polls>=5);
          assert.equal(await modal.locator(".al-gear").innerText(),"Gear 6","Held shift after "+cause);
          await p.evaluate(()=>{window.pad.buttons[5].pressed=false;window.polls=0;});
          await p.waitForFunction(()=>window.polls>=2);
          await p.evaluate(()=>window.pad.buttons[5].pressed=true);
          await modal.getByText("Gear 7",{exact:true}).waitFor();
          await p.evaluate(()=>{window.pad.buttons[5].pressed=false;window.polls=0;});
          await p.keyboard.press("-");
          await modal.getByText("Gear 6",{exact:true}).waitFor();
        }
        await shot("virtual-gears");
        await modal.getByText("231",{exact:true}).waitFor();
        await modal.getByText("142",{exact:true}).waitFor();
        assert(!await p.evaluate(()=>window.watch));
        const before=await p.evaluate(()=>{
          const count=window.commands.length;
          window.trainerStatus([255]);
          return count;
        });
        await modal.getByText("Ride paused",{exact:true}).waitFor();
        await modal.getByText(/Trainer control lost/).waitFor();
        assert.equal(await mode.inputValue(),"free");
        assert.equal(await modal.locator(".rr-body > .rr-control:first-child").count(),1);
        assert(await mode.evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight));
        await shot("control-lost");
        await click("Resume");
        await modal.getByText("231",{exact:true}).waitFor();
        await click("Pause");
        assert.equal(await p.evaluate(()=>window.commands.length),before);
        await click("Devices");
        await mode.selectOption("terrain");
        assert(!await shifting.isChecked(),"Releasing a trainer clears virtual shifting");
        assert(await texture.isHidden(),"Resistance texture needs a new opt-in after losing control");
        await click("Resume");
        await p.waitForFunction(n=>window.commands.slice(n).some(c=>c[0]===17),before);
        assert.deepEqual(await p.evaluate(n=>window.commands.slice(n,n+2),before),[[0],[7]]);
        // A brief dropout can recover without restarting FTMS. A fresh zero
        // is real ride data. The separate power meter must not mask the gap.
        await p.evaluate(()=>window.setTrainerData([1,2,156]));
        await modal.getByText(/Trainer data stale · last reading at/).waitFor();
        await shot("dropout");
        const gap=await p.evaluate(()=>window.commands.length);
        await p.waitForTimeout(750);
        assert.equal(await p.evaluate(()=>window.commands.length),gap);
        await p.evaluate(()=>window.setTrainerData([0,0,0,0]));
        await modal.getByText(/Trainer readings restored/).waitFor();
        await p.waitForFunction(n=>window.commands.length>n,gap);
        assert.deepEqual(await p.evaluate(n=>window.commands[n],gap),[17,0,0,0,0,45,34]);
        await click("Pause");
        await p.waitForFunction(()=>window.commands.some(c=>c[0]===8&&c[1]===2));
        // A separate power meter keeps reporting 231 W. Heart-only FTMS
        // updates must not keep the trainer controlling resistance.
        const resumeAt=await p.evaluate(()=>window.commands.length);
        await click("Resume");
        await p.waitForFunction(n=>window.commands.slice(n).some(c=>c[0]===17),resumeAt);
        const lastReading=await p.evaluate(()=>{
          const now=performance.now();
          window.setTrainerData([0,0,0,0]); // stationary, valid speed
          window.setTrainerData([1,2,150]);
          return now;
        });
        await modal.getByText(/Trainer data stopped/).waitFor({timeout:15000});
        await modal.getByText("Ride paused",{exact:true}).waitFor();
        await p.waitForFunction(()=>window.commands.at(-1)[0]===8);
        assert.deepEqual(await p.evaluate(n=>window.commands.slice(n).filter(c=>c[0]===8),resumeAt),[[8,1]]);
        const delay=await p.evaluate(()=>window.trainerStoppedAt)-lastReading;
        assert(delay>=10000 && delay<15000,"Trainer stop after "+delay+" ms");
        assert.equal(await mode.inputValue(),"free");
        await click("Devices");
        const trainer=modal.locator('[data-sensor="trainer"]');
        await trainer.getByText(/s since data/).waitFor();
        await checkDevices();
        await shot("trainer-stale");
        const stopped=await p.evaluate(()=>{
          window.setTrainerData([68,0,0,0,0,0,0,0]);
          return window.commands.length;
        });
        await trainer.getByText(/Live/).waitFor();
        await click("Resume");
        await modal.getByText("231",{exact:true}).waitFor();
        await click("Pause");
        assert.equal(await p.evaluate(()=>window.commands.length),stopped,"Resume leaves resistance off after data loss");
        await click("Devices");
        await trainer.getByRole("button",{name:"Disconnect Smart trainer"}).click();
        await trainer.getByText("Pair",{exact:true}).waitFor();
        // Simulate one failed recovery write. A second Keep must commit the
        // current samples before closing, without saving to Fitness.
        await p.evaluate(()=>{
          const put=IDBObjectStore.prototype.put;
          window.draftAttempts=0;
          IDBObjectStore.prototype.put=function(value,key){
            if(key?.[0]==="ride-in-progress"){
              if(++window.draftAttempts===1)throw new DOMException("Quota reached","QuotaExceededError");
              this.transaction.addEventListener("complete",()=>{window.draftCommitted=!!value.ride.world&&value.ride.s.pwr.includes(231);});
              IDBObjectStore.prototype.put=put;
            }
            return put.apply(this,arguments);
          };
        });
        await click("Keep for later");
        await modal.getByText(/Couldn’t save a recovery copy/).waitFor();
        assert.equal(await p.evaluate(()=>window.draftAttempts),1);
        const unloadBlocked=()=>p.evaluate(()=>!window.dispatchEvent(new Event("beforeunload",{cancelable:true})));
        assert(await unloadBlocked(),"An unsaved paused ride needs a reload warning");
        await click("Keep for later");
        await modal.waitFor({state:"hidden"});
        assert.deepEqual(await p.evaluate(()=>[window.draftAttempts,window.draftCommitted]),[2,true]);
        // A read failure must not turn this paused Astra ride into a free
        // storage slot for another recording, even if that ride is discarded.
        const failDraftReads=count=>p.evaluate(left=>{
          const get=IDBObjectStore.prototype.get;
          IDBObjectStore.prototype.get=function(key){
            if(key?.[0]==="ride-in-progress"){
              if(!--left)IDBObjectStore.prototype.get=get;
              throw new DOMException("Temporary read failure","AbortError");
            }
            return get.apply(this,arguments);
          };
        },count);
        await failDraftReads(2);
        await launch();
        await click("Indoor");
        await click("Start ride");
        await modal.getByText(/Another paused ride/).waitFor();
        await click("Pause");
        await click("Keep for later");
        assert(await unloadBlocked());
        await click("Finish");
        if(await modal.getByText("Finish ride",{exact:true}).count())await click("Discard ride");
        await click("Discard");
        await modal.waitFor({state:"hidden"});
        // A single failed read should recover the original on retry.
        await failDraftReads(1);
        await launch();
        await modal.getByText(/Recovered on this device/).waitFor();
        assert(await modal.evaluate(node=>node.classList.contains("as-studio")));
        assert(!await unloadBlocked(),"A committed, restored ride can reload");
        assert.equal(state.uploads.length,0);
        assert.equal(await p.evaluate(()=>window.commands.length),stopped);
        assert.deepEqual(errors,[]);
        console.log("PASS",name,"FTMS simulation and pauses, data loss to stop",Math.round(delay),"ms");
        return;
      }
      await modal.getByRole("combobox",{name:"Trainer control"}).selectOption("erg");
      assert.deepEqual(await p.evaluate(()=>window.commands),[]);
      await shot("control");
      await click("Start ride");
      await p.waitForFunction(()=>window.commands.some(c=>c[0]===5));
      await modal.getByText("142",{exact:true}).waitFor();
      await modal.getByText("231",{exact:true}).waitFor();
      assert(!await p.evaluate(()=>window.watch));
      await click("Increase target");
      await shot("live");
      if (hub) {
        await modal.getByText("Recovery · 1/5").waitFor();
        await p.waitForFunction(()=>{
          const targets=window.commands.filter(c=>c[0]===5).map(c=>c[1]+256*c[2]);
          return targets.length>=2 && targets.at(-1)<targets[0];
        });
      } else await p.waitForTimeout(1500);
      await click("Lap");
      await click("Pause");
      await p.waitForFunction(()=>window.commands.some(c=>c[0]===8&&c[1]===2));
      await modal.getByRole("combobox",{name:"Trainer control"}).selectOption("level");
      await click("Resume");
      await p.waitForFunction(()=>window.commands.some(c=>c[0]===4));
      await p.evaluate(()=>window.trainer.gatt.disconnect());
      await modal.getByText("Ride paused",{exact:true}).waitFor();
    } else {
      await modal.getByText(/Bluetooth pairing needs/).waitFor();
      await click("Start ride");
      await p.waitForFunction(()=>window.watch);
      await p.waitForTimeout(2300);
      await shot("live");
      await click("Pause");
      assert.equal(await p.evaluate(()=>window.watch),false);
    }
    if (!hub && engine===chromium) {
      // Simulate a reload mid-ride following the trainer disconnect.
      await click("Resume");
      await p.waitForTimeout(1200);
      await click("Lap");
    } else {
      await click("Keep for later");
      await modal.waitFor({state:"hidden"});
    }
    if(!hub) await p.reload();
    await launch();
    await modal.getByText(/Recovered on this device/).waitFor();
    await click("Finish");
    await shot("review");
    if (engine===webkit) await modal.getByRole("img",{name:"Recorded GPS path"}).waitFor();
    await modal.getByLabel("Ride name").fill("Test morning ride");
    if (!hub && engine===chromium) {
      await p.route(base+"/api/fitness/acts",r=>r.fulfill({status:503,json:{error:"Try again."}}),{times:1});
      await click("Save ride");
      await modal.getByText(/You can retry or download/).waitFor();
      assert.equal(state.uploads.length,0);
      const download=p.waitForEvent("download");
      await click("Download FIT");
      const saved=await download;
      const [copy]=activityFromFit(new Uint8Array(readFileSync(await saved.path())),saved.suggestedFilename());
      assert(copy.indoor && copy.s.pwr.includes(231) && copy.s.hr.includes(142));
      assert(copy.laps.length>=2);
      assert.equal(state.uploads.length,0);
    }
    await click("Save ride");
    await modal.waitFor({state:"hidden"});
    assert.equal(state.uploads.length,1);
    const [file]=state.uploads;
    assert.equal(file.name,"Test morning ride");
    assert.equal(file.type,"fit");
    assert.equal(uploadOwner,b);
    assert.equal(file.indoor,engine===chromium);
    if(engine===chromium) {assert.equal(file.sum.avgHr,142);assert.equal(file.sum.avgPwr,231);}
    else assert(file.sum.dist>0);
    assert.deepEqual(errors,[]);
    console.log("PASS",name);
  } catch(e) {
    console.log(name,(await p.locator("body").innerText()).slice(-410));
    throw e;
  } finally {await browser.close();}
}
for (const [engine,hub,w,mode] of [[chromium,false,390,"dark"],[chromium,true,1220,"light"],[webkit,false,375,"light"],[webkit,true,390,"dark"]]) {
  if (!process.env.ONLY || process.env.ONLY===(engine.name()+Number(hub))) await exercise(engine,hub,w,mode);
}
