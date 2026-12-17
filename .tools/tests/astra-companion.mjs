// Launch from Settings without loading the recorder or its stylesheet.
import {chromium,webkit} from "playwright";
import assert from "node:assert/strict";
import {fixture} from "./unit/fixtures/fitness-social.mjs";
import {astra} from "../../functions/_fit-social.js";
import {spawn,travel,installCourse} from "../../fitness/alpine-course.js";
import {rideScreen} from "../../fitness/astra-club.js";
import {earthCourse} from "../../fitness/astra-earth.js";
import {continentCourse} from "../../fitness/astra-continent.js";
import {raceCourse} from "../../fitness/astra-racing.js";

const useKit=!!process.env.WEBKIT;
const browser=await (useKit?webkit:chromium).launch(useKit?{}:{executablePath:process.env.CHROMIUM});
const owner="alex-internal",{env,sql}=await fixture(owner),err=[];
const request=b=>astra(env,owner,{op:"companion",...b});
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:"en-GB"});
page.setDefaultTimeout(7000);
page.on("pageerror",e=>err.push(e.message));
const root="https://fitness.localhost";
const dir=process.env.ALPINE_MINIFIED?"min/fitness/":"fitness/";
const shot=async name=>{
  if(process.env.ALPINE_SHOTS)await page.screenshot({path:process.env.ALPINE_SHOTS+"/companion-"+name+".png"});
};
const panel=page.locator("dialog.ac-screen");
const click=name=>panel.getByRole("button",{name,exact:true}).click();
const layout=async name=>{
  const issues=await panel.evaluate(el=>{
    const overflow=el.scrollWidth>el.clientWidth+1?["horizontal overflow"]:[];
    const controls=[...el.querySelectorAll(".ac-tabs button,.ac-control button,.ac-wave button,.ac-turns button")];
    for(const b of controls){
      const r=b.getBoundingClientRect();
      if(!r.height)continue;
      if(r.height<44||r.bottom>innerHeight||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))overflow.push(b.textContent);
    }
    return overflow;
  });
  await shot(name);assert.deepEqual(issues,[],name);
};
try{
  await page.addInitScript(()=>{
    window.alerts=[];
    Object.defineProperty(navigator,"vibrate",{value:pattern=>window.alerts.push(pattern)});
  });
  await page.route("**/*",r=>{
    const {origin,pathname}=new URL(r.request().url());
    if(origin!==root)return r.abort();
    if(pathname==="/")return r.fulfill({contentType:"text/html",body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="interface.css"><body></body>'});
    if(!/^\/[a-z0-9-]+\.(?:js|css)$/.test(pathname))return r.abort();
    return r.fulfill({path:new URL("../../"+dir+pathname.slice(1),import.meta.url).pathname});
  });
  let delayed=false;
  await page.route(root+"/api/fitness/astra",async r=>{
    assert.equal(r.request().headers()["x-inflite-route-owner"],owner);
    const b=r.request().postDataJSON();assert.equal(b.op,"companion");
    const json=await request(b);
    if(delayed&&b.action==="read")json.age=3100;
    await r.fulfill({json});
  });
  const state={...spawn("free"),metres:3200,speed:8.3,seconds:493};
  let climbInfo={remaining:3120,gap:-6.7,ramp:{grade:.096,distance:1820,length:250}};
  let wheelGap=false;
  let frame=()=>rideScreen(state,{pwr:208,cad:91,hr:143},{turns:true,social:true,mode:"friends",climbInfo,wheelGap,
    others:[-21,-9,6,10].map((d,i)=>({...state,s:state.s+d,speed:8+i/2,gesture:i===3?"nice":null}))});
  let {id}=await request({action:"open",data:frame()});
  let ack=0,command;
  const publish=async()=>{
    const next=await request({id,action:"update",ack,data:frame()});
    if(next.command){command=next.command;ack=next.seq;}
  };
  const start=()=>page.evaluate(async owner=>(await import("/astra-club.js")).openCompanion(owner,()=>true),owner);
  const timer=setInterval(()=>publish().catch(e=>err.push(e.message)),400);
  try{
    await page.goto(root+"/");
    await start();
    await panel.locator(".online").waitFor();
    // Arriving from Passo Aurora, even the leftmost exit bends right.
    // The straight-ahead key must follow the shallower branch.
    assert.deepEqual(await page.evaluate(async()=>{
      const {turnButtons}=await import("/astra-club.js");
      const {buttons}=turnButtons({edge:23,dir:1,name:"free"},true,()=>{},true);
      return buttons.map(b=>b.getAttribute("aria-keyshortcuts"));
    }),["1 ArrowLeft ArrowUp","2","3 ArrowRight"]);
    await click("Customise");
    await panel.getByLabel("Field 1").selectOption("Distance");
    await panel.getByLabel("Vibrate before turns").check();
    await click("Ride");
    await panel.locator(".ac-metrics > div").first().getByText("3.20 km",{exact:true}).waitFor();
    // A delayed frame still displays readings but must not consume the
    // final turn alert. A fresh update on that approach should buzz once.
    delayed=true;
    travel(state,95);
    state.seconds=494;
    await panel.locator(".ac-metrics").getByText("00:08:14",{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.alerts),[70]);
    delayed=false;
    await page.waitForFunction(()=>window.alerts.length>=2);
    for(const [width,height] of [[390,844],[320,568],[844,390],[667,375],[568,320]]){
      await page.setViewportSize({width,height});
      for(const name of ["Ride","Climb","Group","Customise"]){
        await click(name);
        if(name==="Climb"){
          await panel.getByText("3.1 km to summit · Steepest 250 m").waitFor();
          await panel.getByText("7s ahead of PB · Max 9.6% in 1.8 km").waitFor();
        }
        await layout(name+"-"+width);
      }
    }
    await page.setViewportSize({width:390,height:844});
    await click("Climb");
    climbInfo=null;
    await panel.getByText("3.1 km to summit").waitFor({state:"hidden"});
    await panel.locator(".ac-climb .ac-splits").waitFor();
    await click("Group");await panel.getByText("↑ 6 m").waitFor();
    await click("Regroup");
    await panel.getByText("Received by Astra").waitFor();
    assert.equal(command.kind,"regroup");
    await page.evaluate(()=>window.dispatchEvent(new Event("offline")));
    await panel.locator(".ac-wait").waitFor();
    await page.evaluate(()=>window.dispatchEvent(new Event("online")));
    await panel.getByText("↑ 6 m").waitFor();
    assert.deepEqual(await page.evaluate(()=>window.alerts),[70,[60,70,90]]);
    await click("Customise");
    await panel.getByLabel("Vibrate when a gap opens").check();
    await click("Group");
    wheelGap=true;
    await panel.getByText("Gap opening",{exact:true}).waitFor();
    await click("Hazard");
    await panel.getByText("Received by Astra").waitFor();
    assert.equal(command.kind,"hazard");
    wheelGap=false;
    await panel.getByText("Live",{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.alerts),[70,[60,70,90],[140,80,140],[140,80,140]]);
    await click("Close");
    await panel.waitFor({state:"detached"});
    installCourse(await earthCourse("alps"));
    const st={...spawn("imported"),seconds:20,metres:3200};
    let legacy=true;
    frame=()=>{
      const data=rideScreen(st,{pwr:180},{turns:false,sim:false,social:false});
      if(legacy)delete data.earth.angles;
      return data;
    };
    ({id}=await request({action:"open",data:frame()}));ack=0;
    await start();
    await panel.locator(".ac-metrics > div").first().getByText("3.20 km",{exact:true}).waitFor();
    await panel.getByText("Veyrier-du-Lac",{exact:true}).waitFor();
    assert.equal(await panel.locator(".ac-turns svg").count(),0);
    legacy=false;
    await panel.locator(".ac-turns button svg").nth(1).waitFor();
    const {angles}=frame().earth;
    const last=angles[1]>=angles[0]?1:0;
    assert.equal(await panel.locator(".ac-turns button strong").last().innerText(),["Bluffy","Veyrier-du-Lac"][last]);
    await panel.locator(".ac-turns button").last().click();
    await panel.getByText("Sent to Astra").waitFor();
    await layout("earth");
    await click("Close");
    await panel.waitFor({state:"detached"});
    const bay=installCourse(continentCourse("aurelia-bay"));
    const rider=travel({...spawn("imported",-1),seconds:9965,speed:8.85,ascent:Math.round(bay.drop),metres:bay.length-23},bay.length-23);
    frame=()=>rideScreen(rider,{pwr:196},{mode:"solo"});
    ({id}=await request({action:"open",data:frame()}));ack=0;
    await start();
    await panel.getByText("23 m to next lap",{exact:true}).waitFor();
    await click("Customise");
    await panel.getByLabel("Field 1").selectOption("Next turn");
    await click("Ride");
    await panel.locator(".ac-metrics").getByText("Next lap",{exact:true}).waitFor();
    await layout("circuit");
    travel(rider,38);
    await page.waitForFunction(()=>document.querySelector(".ac-instruction").textContent.includes("km to next lap"));
    await click("Close");
    await panel.waitFor({state:"detached"});
    installCourse(raceCourse({kind:"track"}));
    const loop={...spawn("imported"),seconds:100,metres:1250};
    frame=()=>rideScreen(loop,{pwr:232},{mode:"friends",eventKind:"track",others:[
      {...loop,s:loop.s+5,gesture:"pull",speed:10.2}]});
    ({id}=await request({action:"open",data:frame()}));ack=0;
    await start();
    await click("Group");
    await panel.getByText("Lap 6/16 · 2.8 km to go").waitFor();
    await panel.getByText("Taking a turn").waitFor();
    await layout("race");
    await click("Close");
    await panel.waitFor({state:"detached"});
    assert.deepEqual(err,[]);
    console.log("PASS Companion screens, settings, haptics, gaps, signals, reconnection and Earth exits");
  }finally{clearInterval(timer);installCourse(null);}
}finally{sql.close();await browser.close();}
