// Isolated browser storage, one synthetic rider and the real SQLite setup store.
import assert from "node:assert/strict";
import {astraSetup,saveAstraSetup} from "../../functions/_astra-setup.js";

const button=(device,name)=>device.p.getByRole("button",{name,exact:true});
const field=(device,name)=>device.dialog.getByLabel(name,{exact:true});
const value=(device,name)=>field(device,name).inputValue();
const choice=(device,name)=>device.dialog.getByRole("combobox",{name,exact:true}).inputValue();
const status=(device,text)=>device.dialog.getByText(text,{exact:true}).waitFor();
async function expand(device,name){
  const summary=device.dialog.locator("summary:visible").filter({hasText:name});
  if(!await summary.evaluate(node=>node.parentElement.open))await summary.click();
}
async function confirm(device,action,answer){
  await button(device,action).click();
  await button(device,answer).click();
}

export async function checkCloudGarage(source,openSecondDevice,owner,env){
  const reads=[],writes=[];
  async function connect(device){
    assert(!device.state.asked.some(r=>r.includes("astra-setup")),"Opening Astra or editing local kits must not access cloud setup");
    const network={failNext:false,hold:null};
    const endpoint=new URL("/api/fitness/astra-setup",device.p.url()).href;
    await device.p.route("**/api/fitness/astra-setup**",async route=>{
      const req=route.request();
      assert.equal(req.url(),endpoint,"No personal details or account identifiers in the URL");
      assert.equal(req.headers()["x-inflite-route-owner"],owner);
      if(req.method()==="GET"){
        if(network.failNext){
          network.failNext=false;
          return route.abort("internetdisconnected");
        }
        const result=await astraSetup(env,owner);
        reads.push(result.revision);
        if(network.hold)await network.hold;
        return route.fulfill({json:result});
      }else{
        assert.equal(req.method(),"POST");
        const body=req.postDataJSON();
        assert.deepEqual(Object.keys(body).sort(),["revision","setup"]);
        // Only this fixture's standard chase camera has a height in the payload.
        const setup=structuredClone(body.setup);
        if(setup){
          assert.equal(setup.preferences.display.height,0);
          delete setup.preferences.display.height;
        }
        assert.doesNotMatch(JSON.stringify(setup),/"(?:weight|height|heightCm|weightKg|ftp|owner|email|location|lat|lon)"\s*:/i);
        writes.push(body.revision);
        const result=await saveAstraSetup(env,owner,body);
        return route.fulfill({status:result.error?409:200,json:result});
      }
    });
    return network;
  }

  // Slot 1 already contains the blue frame saved by the Garage fixture.
  // Give the active bike a different paint job so a shallow copy cannot pass.
  await connect(source);
  await source.click("Rider setup");
  await field(source,"Weight (kg)").fill("66.4");
  await source.choose("Riding position","drops");
  await source.choose("Virtual tyre pressure","60");
  await source.click("Kit & bike");
  await expand(source,"Bike fit & paint");
  await field(source,"Frame paint").fill("#802cc4");
  await expand(source,"Cloud setup");
  await button(source,"Save to cloud").click();
  await status(source,"Setup saved to InFlite.");
  assert.deepEqual(reads,[0]);
  assert.deepEqual(writes,[0]);
  assert((await astraSetup(env,owner)).setup);
  await source.dialog.locator(".ag-cloud").evaluate(n=>n.scrollIntoView({block:"center"}));
  await source.shot("garage-cloud-kit");

  const other=await openSecondDevice();
  assert.notEqual(source.p.context(),other.p.context());
  const network=await connect(other);
  await other.click("Garage");
  assert.equal(await other.dialog.getByRole("button",{name:"Wear kit 1",includeHidden:true}).count(),0);
  await other.click("Rider setup");
  await field(other,"Weight (kg)").fill("81.2");
  await field(other,"Height (cm)").fill("174");
  await other.choose("Riding position","tops");
  network.failNext=true;
  await expand(other,"Cloud setup");
  await status(other,"Couldn’t reach your cloud setup. Check your connection and try again.");
  assert.equal(await choice(other,"Riding position"),"tops");
  assert.deepEqual(reads,[0],"A failed request waits for explicit retry");
  await button(other,"Check again").click();
  await confirm(other,"Load from cloud","Cancel");
  assert.equal(await choice(other,"Riding position"),"tops","Reading or cancelling never changes this rider");
  assert.deepEqual(writes,[0]);
  await other.dialog.locator(".ag-cloud").evaluate(n=>n.scrollIntoView({block:"center"}));
  await other.shot("garage-cloud-rider");
  for(const name of ["Save to cloud","Load from cloud","Delete from cloud"]){
    const box=await button(other,name).boundingBox();
    assert(box&&box.height>=44&&box.x>=-1&&box.x+box.width<=other.p.viewportSize().width+1,name+" must fit the viewport with a usable target");
  }
  // Hold the actual read response until the user changes a setting. A stale
  // load must leave that edit intact and ask for another explicit load.
  const release=Promise.withResolvers();
  network.hold=release.promise;
  try{
    await Promise.all([
      other.p.waitForRequest(req=>req.method()==="GET"&&new URL(req.url()).pathname==="/api/fitness/astra-setup"),
      confirm(other,"Load from cloud","Load setup"),
    ]);
    await status(other,"Loading setup…");
    await other.choose("Riding position","hoods");
  }finally{release.resolve();network.hold=null;}
  await status(other,"Your setup changed. Load again to replace it.");
  assert.equal(await choice(other,"Riding position"),"hoods");
  await confirm(other,"Load from cloud","Load setup");
  await status(other,"Setup loaded on this device.");
  assert.equal(await choice(other,"Riding position"),"drops");
  assert.equal(await choice(other,"Virtual tyre pressure"),"60");
  assert.equal(await value(other,"Weight (kg)"),"81.2");
  assert.equal(await value(other,"Height (cm)"),"174");
  assert.deepEqual(writes,[0],"Loading is read-only on the server");

  await other.click("Kit & bike");
  await expand(other,"Bike fit & paint");
  assert.equal(await value(other,"Frame paint"),"#802cc4");
  assert.equal(await choice(other,"Bike"),"6");
  await field(other,"Frame paint").fill("#bb4433");
  await expand(other,"Cloud setup");
  await confirm(other,"Save to cloud","Cancel");
  assert.deepEqual(writes,[0]);
  await confirm(other,"Save to cloud","Replace setup");
  await status(other,"Setup saved to InFlite.");
  assert.deepEqual(writes,[0,1]);

  // The first device still holds revision 1. Its stale save cannot erase the
  // second device's edit or change what is currently fitted on either bike.
  await confirm(source,"Save to cloud","Replace setup");
  await status(source,"Your cloud setup changed on another device.");
  assert.deepEqual(writes,[0,1,1]);
  assert.equal(await value(source,"Frame paint"),"#802cc4");
  await button(source,"Check again").click();
  await confirm(source,"Load from cloud","Load setup");
  await status(source,"Setup loaded on this device.");
  assert.equal(await value(source,"Frame paint"),"#bb4433");
  await confirm(source,"Delete from cloud","Cancel");
  assert.equal((await astraSetup(env,owner)).revision,2);
  await confirm(source,"Delete from cloud","Delete setup");
  await status(source,"Cloud setup deleted.");
  assert.equal((await astraSetup(env,owner)).setup,null);
  assert.deepEqual(writes,[0,1,1,2]);
  assert.equal(await value(source,"Frame paint"),"#bb4433");

  // Reopen after deleting the account copy. Loading must have durably saved
  // this device's setup, including the independent slot and riding position.
  await other.p.keyboard.press("Escape");
  await other.dialog.waitFor({state:"hidden"});
  // (Fitness 12's Ride screen: Astra is a pad there, as fitness-alpine.mjs's open() reaches it)
  await other.p.locator(".mx-pad:visible").filter({hasText:"Astra"}).first().click();
  await other.click("Garage");
  await other.click("Rider setup");
  assert.equal(await choice(other,"Riding position"),"drops");
  await other.click("Kit & bike");
  await expand(other,"Bike fit & paint");
  assert.equal(await value(other,"Frame paint"),"#802cc4");
  const beforeOffline=reads.length;
  await other.p.context().setOffline(true);
  await other.p.waitForFunction(()=>!navigator.onLine);
  await expand(other,"Cloud setup");
  await status(other,"Reconnect to InFlite to use your cloud setup.");
  assert.equal(reads.length,beforeOffline);
  await expand(other,"Saved kits");
  await other.click("Wear kit 1");
  assert.equal(await value(other,"Frame paint"),"#21aaf5");
  await other.click("Save kit on device");
  await status(other,"Kit saved");
  assert.deepEqual(writes,[0,1,1,2],"Local kits remain independent of cloud writes");
  await other.p.context().close();
  console.log("PASS private Astra Garage transfer, retry, late edits, conflict, deletion and offline kit slots");
}
