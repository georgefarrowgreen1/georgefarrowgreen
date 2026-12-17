// Two independent local browser sessions. Real request handlers, SQLite and a
// synthetic Astra account. No sign-in cookies, real devices or external calls.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium,webkit} from "playwright";
import {fixture} from "./unit/fixtures/fitness-social.mjs";
import {licenceDB,hashAstraSession} from "../../functions/_astra-licence.js";
import {onRequest} from "../../functions/api/fitness/[[path]].js";

const origin="https://astra.inflite.ai",id="astra-"+"a".repeat(32),handle="route_fixture";
// Mount the real host and its styles without starting login. A phone calling
// Companion directly from this page has never opened the recorder.
const shell=(await readFile(new URL("../../fitness/astra/index.html",import.meta.url),"utf8"))
  .replace('<script type="module" src="/astra-web.js"></script>',"");
const {env,sql}=await fixture();
env.FITNESS_HOST="fitness.inflite.ai";
await licenceDB(env);
sql.prepare("INSERT INTO fx_astra_licences(id,issued_at,claimed_at) VALUES(?,?,?)").run("fixture",1,2);
sql.prepare("INSERT INTO fx_astra_riders(id,handle,licence,salt,password,created_at) VALUES(?,?,?,?,?,?)")
  .run(id,handle,"fixture","salt","fixture",2);
const browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM,
  args:["--disable-webgl","--host-resolver-rules=MAP * ~NOTFOUND"]});
const errors=[],operations=[];
async function device(width,token){
  sql.prepare("INSERT INTO fx_astra_sessions(digest,rider,expires_at) VALUES(?,?,?)")
    .run(await hashAstraSession(token),id,Date.now()+600000);
  const phone=width<600;
  const page=await browser.newPage({viewport:{width,height:phone?740:870},isMobile:phone,hasTouch:phone,reducedMotion:"reduce"});
  page.setDefaultTimeout(15000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin){errors.push("External request");return route.abort();}
    if(url.pathname==="/")return route.fulfill({contentType:"text/html",body:shell});
    if(url.pathname==="/api/fitness/astra-licence"){
      const payload=req.postDataJSON(),headers=await req.allHeaders();
      if(payload.token!==token||headers.cookie||headers["x-inflite-route-owner"]||
        (payload.action!=="me"&&payload.owner!==id))errors.push("Mixed sessions");
      operations.push([width,payload.action,payload.value?.action]);
      const request=new Request(url,{method:"POST",headers,body:req.postData()});
      const result=await onRequest({env,request,params:{path:["astra-licence"]}});
      if(!result.ok)errors.push(payload.action+" "+result.status);
      return route.fulfill({status:result.status,json:await result.json()});
    }
    if(!/^\/(?:roof\/)?[a-z0-9-]+\.(js|css|svg|webp)$/.test(url.pathname)){
      errors.push("Unexpected request "+url.pathname);return route.abort();
    }
    return route.fulfill({path:new URL("../../fitness"+url.pathname,import.meta.url).pathname});
  });
  await page.goto(origin);
  await page.evaluate(async account=>{
    const {session}=await import("./astra-licence.js");
    const {openPhone,openHandoff}=await import("./astra-club.js");
    const {id,link,verify}=session(account),current=()=>true;
    window.phone=()=>{openPhone(id,current,true,link);};
    window.handoff=()=>{openHandoff(id,current,link);};
    window.setup=async()=>{
      const {openRecorder}=await import("./ride-recorder.js"),{idb}=await import("./roof/idb.js");
      await openRecorder({owner:id,current,storage:idb,metric:true,profile:{},astra:true,astraOnly:true,astraAccount:true,
        verifyAstra:verify,accountLink:link,loadWorld:()=>import("./alpine.js"),done(){}});
    };
  },{id,handle,token});
  return page;
}
const button=(scope,name)=>scope.getByRole("button",{name,exact:true});
const select=(scope,name)=>scope.getByRole("combobox",{name,exact:true});
async function check(page,label){
  const panel=page.locator("dialog[open]").last();
  await panel.waitFor();
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),label+" fits on screen");
  if(process.env.ALPINE_SHOTS)await page.screenshot({path:process.env.ALPINE_SHOTS+"/"+label+".png"});
}
async function checkHandoff(page,desktop){
  const sheet=page.locator(".ah-dialog");
  const fields=await sheet.locator(".ah-outgoing select").evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().top));
  assert.equal(fields.length,3);
  assert.equal(new Set(fields).size,desktop?1:3,"Route controls fit one row on desktop and stack on phones");
  assert.equal((await sheet.boundingBox()).width>=650,desktop);
}
async function checkLeaderboard(page){
  // Exercise the real sheet with local results only. Include long names, a
  // personal best and enough times to scroll beyond the first screen.
  await page.evaluate(async()=>{
    const {timesBoard}=await import("./astra-club.js");
    const times=Array.from({length:18},(_,i)=>({
      name:i?"Test rider "+(i+1):"NorthCoastEnduranceCyclingClub",seconds:2700+i*12
    }));
    timesBoard(document.querySelector("dialog.rr[open]"),async()=>({times}),"lake",{seconds:3100});
  });
  const board=page.locator("dialog.ax-board");
  await board.getByText("Test rider 18",{exact:false}).waitFor();
  const original=page.viewportSize();
  for(const [width,height] of [[1280,870],[900,610],[390,740]]){
    await page.setViewportSize({width,height});
    await check(page,"leaderboard-"+width);
    assert.equal((await board.boundingBox()).width>=650,width>=880);
    const rows=board.getByRole("button",{name:/Race →/});
    assert.ok(await rows.evaluateAll(nodes=>nodes.length===18&&nodes.every(row=>row.scrollWidth<=row.clientWidth+1)));
    if(width>=880){
      await rows.last().scrollIntoViewIfNeeded();
      assert.ok(await board.evaluate(el=>el.scrollTop===0&&el.scrollHeight<=el.clientHeight+1),
        "Leaderboard results scroll without pushing sharing controls or Close out of view");
      await rows.first().scrollIntoViewIfNeeded();
    }
  }
  await page.setViewportSize(original);
  await button(board,"Close").click();
}
try{
  const phone=await device(320,"73".repeat(32)),host=await device(1280,"41".repeat(32));
  await phone.evaluate(()=>window.phone());
  await phone.locator(".ac-connection").getByText("Waiting").waitFor();
  await check(phone,"companion-fresh");
  assert.equal(await phone.locator("link[data-alpine],link[data-astra-handoff]").count(),0);
  assert.equal(await phone.locator("dialog.ac-screen").evaluate(el=>getComputedStyle(el).display),"flex");
  await button(phone,"Close").click();
  await phone.evaluate(()=>window.handoff());
  await select(phone,"Route").selectOption("lake");
  await select(phone,"Direction").selectOption("-1");
  await checkHandoff(phone,false);
  await button(phone,"Send route").click();
  await phone.getByText("Route sent.").waitFor();
  await check(phone,"handoff-sent");
  await button(phone,"Close").click();
  await host.evaluate(()=>window.setup());
  const setup=host.locator("dialog.rr");
  await setup.locator(".as-explore-earth").click();
  await button(setup,"Route handoff").click();
  await button(host,"Use route").waitFor();
  await check(host,"handoff-received");
  await button(host,"Choose a different route").click();
  await checkHandoff(host,true);
  await check(host,"handoff-choose");
  assert.equal(await setup.locator(".as-route-name h3").innerText(),"Free ride");
  assert.equal(operations.some(([,op,action])=>op==="handoff"&&action==="accept"),false);
  await button(host,"Use route").click();
  await host.locator(".ah-dialog").waitFor({state:"detached"});
  assert.equal(await setup.locator(".as-route-name h3").innerText(),"Lake Alba");
  await checkLeaderboard(host);
  await setup.locator(".as-route-options").click();
  assert.equal(await select(setup,"Direction").inputValue(),"-1");
  await button(setup,"Devices").click();
  assert.equal(await setup.getByText("Allow Companion to shift virtual gears").count(),0);
  await setup.getByText("Share directions and live readings",{exact:true}).click();
  await phone.evaluate(()=>window.phone());
  await check(phone,"companion-waiting");
  await button(setup,"Start ride").click();
  await phone.locator(".ac-connection.online").waitFor();
  await check(phone,"companion-live");
  assert.equal(await phone.locator(".ac-control,.ac-gears,.ac-wave").count(),0);
  assert.ok(operations.some(([w,op,action])=>w===1280&&op==="companion"&&action==="open"));
  assert.ok(operations.some(([w,op,action])=>w===320&&op==="companion"&&action==="read"));
  await button(setup,"Pause").click();
  await phone.locator(".ac-wait:visible").waitFor();
  assert.deepEqual(errors,[]);
  console.log("Phone handoff, desktop acceptance, leaderboard layout and private Companion passed");
}finally{await browser.close();sql.close();}
