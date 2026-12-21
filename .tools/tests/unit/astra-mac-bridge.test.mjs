// The Mac page's bridge (Web/app.js) against a stand-in for the native host:
// what the home screen is told, and what stays stored, when the rider or the
// session changes while a saved ride is uploading.
import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
import {readFileSync} from "node:fs";
import {newRide,appendSample,asActivity} from "../../../fitness/ride-recorder.js";
import {fitFromActivity} from "../../../fitness/formats.js";

// The retry timer must not hold the test process open.
const timeout=globalThis.setTimeout;
globalThis.setTimeout=(...args)=>{const timer=timeout(...args);timer.unref?.();return timer;};

let copies=0;
async function host(answer){
  const calls=[],listeners={},store=new Map(),state={reloads:0,status:[],sync:[]};
  globalThis.window=globalThis;
  globalThis.location={reload(){state.reloads++;}};
  globalThis.FileReader=class{
    readAsDataURL(blob){
      blob.arrayBuffer().then(bytes=>{
        this.result="data:application/octet-stream;base64,"+Buffer.from(bytes).toString("base64");this.onload();
      },error=>this.onerror(error));
    }
  };
  const native=async q=>{
    calls.push(q);
    const reply=await answer?.(q);
    if(reply!==undefined)return reply;
    if(q.action==="ready")return {};
    if(q.action==="status"){state.status.push(q.text);return true;}
    if(q.action==="sync"){state.sync.push(q);return true;}
    if(q.action==="get")return store.get(q.owner+"/"+q.key)??"null";
    if(q.action==="put"){store.set(q.owner+"/"+q.key,q.value);return true;}
    if(q.action==="del"){store.delete(q.owner+"/"+q.key);return true;}
    return true;
  };
  globalThis.webkit={messageHandlers:{astra:{postMessage:native}}};
  globalThis.addEventListener=(type,fn)=>{(listeners[type]??=[]).push(fn);};
  globalThis.document={addEventListener(){},baseURI:"file:///Astra/World/"};
  globalThis.HTMLAnchorElement=class{click(){}};
  // Each test gets its own page: a fresh copy of the module and its state.
  await import("../../astra-mac/Web/app.js?page="+(++copies));
  return {calls,store,state,fire:type=>{for(const fn of listeners[type]||[])fn();}};
}
function savedRide(start){
  const ride=newRide(true,start);
  for(let t=0;t<=90;t++)appendSample(ride,t,{pwr:201,cad:88});
  const activity=asActivity(ride,"Evening spin"),sum={moving:90,dist:0};
  const meta={id:"i"+start,start,name:activity.name,sport:"ride",indoor:true,device:"Astra for Mac",
    file:activity.raw.name,type:"fit",sum};
  return {meta,body:Buffer.from(fitFromActivity(activity,sum)).toString("base64")};
}
const uploads=calls=>calls.filter(q=>q.action==="api"&&q.path==="/api/fitness/acts").length;
// Wait for something to happen, not for a fixed time: a loaded machine is slow to start the first upload.
async function until(check,ms=8000){
  for(const end=Date.now()+ms;!check()&&Date.now()<end;)await wait(10);
}

test("Signing out while a ride uploads keeps the ride and puts no sync error on the sign-in screen",async()=>{
  let release;
  const page=await host(q=>{
    if(q.action==="api"&&q.path==="/api/fitness/acts")
      return new Promise(resolve=>{release=()=>resolve({status:200,body:JSON.stringify({kept:true})});});
  });
  page.store.set("alex/pending",JSON.stringify([savedRide(Date.UTC(2026,0,9,18))]));
  await window.astraSignedIn({id:"alex",name:"Alex"});
  await until(()=>uploads(page.calls)===1);
  assert.equal(uploads(page.calls),1,"the waiting ride starts to upload at sign-in");
  // The network returns: a second sync waits behind the upload in flight.
  page.fire("online");
  await wait(10);
  await window.astraSignedIn({});
  release();
  await wait(100);
  assert.deepEqual(page.state.status,[],"the next rider is not shown the last rider's sync error");
  assert.equal(page.state.sync.length,0,"no sync status is reported for a rider who has left");
  assert.equal(JSON.parse(page.store.get("alex/pending")).length,1,"the ride stays stored for the rider's return");
  assert.equal(uploads(page.calls),1,"nothing is sent again after sign-out");
});

test("A session that ends during a background upload reloads once and keeps the ride",async()=>{
  const page=await host(q=>{
    if(q.action==="api"&&q.path==="/api/fitness/acts")return {status:401,body:"{}"};
  });
  page.store.set("alex/pending",JSON.stringify([savedRide(Date.UTC(2026,0,10,18))]));
  await window.astraSignedIn({id:"alex",name:"Alex"});
  await until(()=>page.state.reloads===1);
  await wait(50);
  assert.equal(uploads(page.calls),1);
  assert.equal(page.state.reloads,1,"the page returns to sign-in once");
  assert.equal(JSON.parse(page.store.get("alex/pending")).length,1,"the ride is still waiting to sync");
  await assert.rejects(fetch("/api/fitness/weather"),/Reconnect to InFlite/);
  page.fire("online");
  await wait(50);
  assert.equal(uploads(page.calls),1,"no upload is tried without a rider");
  assert.equal(page.state.reloads,1);
});

// No Swift toolchain runs these tests, so the host's side is read as source
// (the pure part is also checked natively in Tests/ClientTests.swift).
test("When the ride view's process ends the host says why the selector is back and watches the reload",()=>{
  const swift=readFileSync(new URL("../../astra-mac/Sources/Astra/Host.swift",import.meta.url),"utf8");
  const ended=swift.slice(swift.indexOf("func webViewWebContentProcessDidTerminate"),swift.indexOf("@objc func sleep()"));
  assert.match(ended,/let wasRiding = riding, wasSignedIn = owner != nil\n\s+cancelSignIn\(\)\n\s+resetRide\(\)/,
    "what the rider was doing is read before the ride is reset");
  assert.match(ended,/restartNotice\(riding: wasRiding, signedIn: wasSignedIn\) \{ status = notice \}/);
  assert.match(ended,/recover your ride/);
  // Without a watch the home screen shows "Opening ride engine…" for ever when the reload never reaches ready.
  assert.match(ended,/game\.loadFileURL\(index[^\n]+\n\s+if !engineWatched \{ watchEngine\(15\) \}/);
  const check=swift.slice(swift.indexOf("private func engineTimeout()"),swift.indexOf("private func scheduleWorld()"));
  assert.match(check,/engineTimeout\(\) \{\n\s+engineWatched = false\n\s+guard !engineReady else \{ return \}/);
  assert.equal(swift.match(/asyncAfter\([^\n]*engineTimeout\(\)/g)?.length,1,"every engine check is armed by watchEngine");
});
