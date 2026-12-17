// CHROMIUM=/usr/bin/chromium node .tools/tests/astra-qr.mjs
// Decode the rendered QR from pixels and drive a distinct phone context.
// Only local, synthetic accounts, routes and an in-memory D1 fixture are used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { chromium } from "playwright";
import jsQR from "../../pigeon/jsqr.js";
import { fixture } from "./unit/fixtures/fitness-social.mjs";
import { onRequest as route } from "../../functions/_middleware.js";
import { onRequest as fitness } from "../../functions/api/fitness/[[path]].js";
import { issueAstra, astraAccount } from "../../functions/_astra-licence.js";

const origin="https://astra.inflite.ai";
const button=(page,name)=>page.getByRole("button",{name,exact:typeof name==="string"});
async function scan(page) {
  const png=await page.locator(".aq-display svg").screenshot();
  const {pixels,w,h}=await page.evaluate(async encoded=>{
    const image=new Image();
    image.src="data:image/png;base64,"+encoded;
    await image.decode();
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    const w=canvas.width=image.width,h=canvas.height=image.height;
    ctx.drawImage(image,0,0);
    return { pixels:Array.from(ctx.getImageData(0,0,w,h).data),w,h };
  },png.toString("base64"));
  const code=jsQR(new Uint8ClampedArray(pixels),w,h);
  assert.ok(code&&/^https:\/\/astra\.inflite\.ai\/#astra-phone=[a-f0-9]{32}$/.test(code.data));
  return code.data;
}

test("phone camera link requires sign-in and number entry before the desktop can accept the rider",async t=>{
  const {sql,env}=await fixture();
  t.after(()=>sql.close());
  const handle="phone_fixture",password="Example phone test 482!";
  const {key}=await issueAstra(env);
  const seeded=await astraAccount(env,{action:"signup",key,handle,password},"192.0.2.1");
  await astraAccount(env,{action:"logout",token:seeded.token},"192.0.2.1");
  const mime={".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".webp":"image/webp",".html":"text/html"};
  env.ASSETS={fetch:async req=>{
    const path=new URL(req.url).pathname;
    if(path==="/min/manifest.json")return Response.json({});
    const file=path.endsWith("/")?path+"index.html":path;
    const content=await readFile(new URL("../.."+file,import.meta.url));
    return new Response(content,{headers:{"Content-Type":mime[extname(file)]}});
  }};
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-webgl","--host-resolver-rules=MAP * ~NOTFOUND"]});
  t.after(()=>browser.close());
  const errors=[],actions=[],secret=new Set([password,key]);
  async function open(width) {
    const mobile=width<600;
    const context=await browser.newContext({viewport:{width,height:760},isMobile:mobile,hasTouch:mobile,
      reducedMotion:"reduce",serviceWorkers:"block"});
    await context.addCookies([{url:origin+"/",name:"fixture",value:"present",httpOnly:true}]);
    await context.route("**/*",async intercepted=>{
      const req=intercepted.request(),url=new URL(req.url());
      if(url.origin!==origin||url.hash||[...secret].some(s=>url.href.includes(s))){
        errors.push("Unexpected request");return intercepted.abort();
      }
      const headers=await req.allHeaders();
      const request=new Request(url,{method:req.method(),headers,body:req.postDataBuffer()||undefined});
      if(url.pathname==="/api/fitness/astra-licence"){
        const data=req.postDataJSON();
        actions.push([mobile,data.action]);
        if(headers.cookie)errors.push("Cookie sent to Astra account API");
      }
      const waitUntil=promise=>promise.catch(()=>errors.push("Background failure"));
      const response=await route({env,request,waitUntil,next:()=>fitness({env,request,waitUntil,
        params:{path:url.pathname.slice("/api/fitness/".length).split("/")}})});
      if(url.pathname==="/api/fitness/astra-licence"){
        const data=await response.clone().json();
        for(const field of ["proof","token","link","code"])if(data[field])secret.add(data[field]);
      }
      await intercepted.fulfill({status:response.status,headers:Object.fromEntries(response.headers),
        body:Buffer.from(await response.arrayBuffer())});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror",e=>errors.push(e.name));
    return page;
  }

  async function fits(p) {
    const bounds=await p.getByRole("dialog").evaluate(node=>{
      const rect=node.getBoundingClientRect();
      return [rect.left,rect.right,innerWidth,node.scrollWidth-node.clientWidth];
    });
    assert.ok(bounds[0]>=0&&bounds[1]<=bounds[2]+1&&bounds[3]<=1,"Dialog fits horizontally");
  }
  const desktop=await open(1140);
  await desktop.goto(origin);
  await button(desktop,"Sign in with phone").click();
  const link=await scan(desktop);
  await fits(desktop);
  const code=(await desktop.locator(".aq-digits").textContent()).replace(/\s/g,"");
  const phone=await open(360);
  await phone.goto(link);
  const prompt=phone.getByRole("dialog");
  await button(prompt,"Sign in to Astra").click();
  assert.equal(await button(prompt,"Sign in with InFlite").count(),0);
  await prompt.getByLabel("Astra username",{exact:true}).fill(handle);
  await prompt.getByLabel("Password",{exact:true}).fill(password);
  await button(prompt,"Sign in").click();
  const digits=prompt.getByLabel("Six-digit code");
  await digits.waitFor();
  await fits(phone);
  assert.equal(new URL(phone.url()).hash,"");
  assert.equal(await digits.inputValue(),"");
  await digits.fill(code==="000000"?"111111":"000000");
  await button(prompt,"Approve sign-in").click();
  await prompt.getByText(/Check the digits/).waitFor();
  assert.equal(await button(desktop,"Sign in as @"+handle).count(),0);
  await digits.fill(code);
  await button(prompt,"Approve sign-in").click();
  await button(prompt,"Done").click();
  await button(desktop,"Sign in as @"+handle).waitFor();
  const sessions=()=>sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_sessions").get().n;
  assert.equal(sessions(),1);
  await button(desktop,"Sign in as @"+handle).click();
  await button(desktop,"Set up ride").waitFor();
  assert.equal(sessions(),2);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM fx_astra_qr").get().n,0);
  for(const page of [phone,desktop]){
    const stored=await page.evaluate(()=>JSON.stringify([location.href,localStorage,sessionStorage]));
    assert.ok([...secret].every(s=>!stored.includes(s)));
  }
  assert.ok(actions.some(([mobile,action])=>mobile&&action==="qr-approve"));
  assert.ok(actions.some(([mobile,action])=>!mobile&&action==="qr-finish"));
  // Cancelling a second challenge also removes its QR before leaving the dialog.
  const second=await open(320);
  await second.goto(origin);
  await button(second,"Sign in with phone").click();
  await second.locator(".aq-display svg").waitFor();
  await fits(second);
  const cancelled=second.waitForResponse(r=>r.url().endsWith("astra-licence")&&r.request().postDataJSON().action==="qr-cancel");
  await second.keyboard.press("Escape");
  assert.ok((await cancelled).ok());
  assert.equal(await second.locator(".aq-display svg").count(),0);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM fx_astra_qr").get().n,0);
  assert.deepEqual(errors,[]);
});
