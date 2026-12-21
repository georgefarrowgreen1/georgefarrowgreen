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

test("A ride Fitness refuses is reported with its reason while the ride behind it uploads",async()=>{
  const refused=savedRide(Date.UTC(2026,0,11,18)),next=savedRide(Date.UTC(2026,0,12,18));
  const reason="Your activities have used all the space there is (2 GB). Delete some old ones first.";
  const page=await host(q=>{
    if(q.action==="api"&&q.path==="/api/fitness/acts")return JSON.parse(q.body.meta).id===refused.meta.id
      ?{status:413,body:JSON.stringify({error:reason})}:{status:200,body:JSON.stringify({kept:true})};
  });
  page.store.set("alex/pending",JSON.stringify([refused,next]));
  await window.astraSignedIn({id:"alex",name:"Alex"});
  await until(()=>page.state.sync.length>0);
  assert.equal(uploads(page.calls),2,"the refused ride does not hold back the next one");
  assert.deepEqual(JSON.parse(page.store.get("alex/pending")).map(row=>row.meta.id),[refused.meta.id]);
  const told=page.state.sync.at(-1);
  assert.equal(told.text,"1 waiting to sync · "+reason);
  assert.equal(told.canExport,true,"the refused ride can be exported");
});

// The page's own fetch for the ride API goes to the native client, which
// cannot be cancelled. The caller's signal must still end the wait, as it
// does in a browser, so the engine's timeouts mean the same on the Mac.
const apiCalls=calls=>calls.filter(q=>q.action==="api").length;
// How a request ended ("resolved", or the error it rejected with), or "pending" if it has not within the time
// a loaded machine may need. The spare timer is cancelled so it never holds the test process open.
const settled=async promise=>{
  const spare=new AbortController();
  try{return await Promise.race([promise.then(()=>"resolved",error=>error),wait(8000,"pending",{signal:spare.signal})]);}
  finally{spare.abort();}
};

test("An aborted ride request rejects at once and its late native reply is ignored",async()=>{
  let release;
  const page=await host(q=>{
    if(q.action==="api")return new Promise(resolve=>{release=()=>resolve({status:200,body:JSON.stringify({hours:[]})});});
  });
  await window.astraSignedIn({id:"alex",name:"Alex"});
  const before=apiCalls(page.calls);
  const early=await settled(fetch("/api/fitness/weather",{signal:AbortSignal.abort()}));
  assert.equal(early?.name,"AbortError","a signal aborted beforehand rejects as fetch does");
  assert.equal(apiCalls(page.calls),before,"and the native client is never asked");

  const stop=new AbortController();
  const asked=fetch("/api/fitness/weather",{signal:stop.signal});
  await until(()=>apiCalls(page.calls)===before+1);
  assert.equal(apiCalls(page.calls),before+1);
  stop.abort();
  const ended=await settled(asked);
  assert.ok(ended instanceof DOMException&&ended.name==="AbortError","the caller stops waiting with an AbortError");
  release();
  await wait(30);
  assert.equal(page.state.reloads,0);
  assert.deepEqual(page.state.status,[],"the late reply changes nothing");

  // A timeout signal ends the wait with the same error a browser gives.
  const slow=await settled(fetch("/api/fitness/weather",{signal:AbortSignal.timeout(40)}));
  assert.equal(slow?.name,"TimeoutError");
  release();
  // Without a signal, and with one that never aborts, the reply still arrives.
  const plain=fetch("/api/fitness/weather");
  await until(()=>apiCalls(page.calls)===before+3);
  release();
  assert.equal((await plain).status,200);
  const kept=fetch("/api/fitness/weather",{signal:new AbortController().signal});
  await until(()=>apiCalls(page.calls)===before+4);
  release();
  assert.deepEqual(await (await kept).json(),{hours:[]});
});

test("A session found ended by a reply nobody is waiting for still returns the page to sign-in",async()=>{
  let release;
  const page=await host(q=>{
    if(q.action==="api")return new Promise(resolve=>{release=()=>resolve({status:401,body:"{}"});});
  });
  await window.astraSignedIn({id:"alex",name:"Alex"});
  const before=apiCalls(page.calls);
  const stop=new AbortController();
  const asked=fetch("/api/fitness/ride-world",{method:"POST",body:"{}",signal:stop.signal});
  await until(()=>apiCalls(page.calls)===before+1);
  stop.abort();
  assert.equal((await settled(asked))?.name,"AbortError");
  // The host has already signed the rider out by the time it answers 401.
  release();
  await until(()=>page.state.reloads===1);
  assert.equal(page.state.reloads,1,"the page follows the host back to sign-in");
  await assert.rejects(fetch("/api/fitness/weather"),/Reconnect to InFlite/);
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
  // A view that ends three times within a minute is left closed, with what to do, and the engine check stays quiet.
  assert.match(ended,/guard Self\.reloadsRideView\(after: rideViewEnds\) else \{[^}]*rideViewStopped = true\s+status = Self\.rideViewStoppedNotice[^}]*return\s+\}\s+if let notice/);
  assert.match(ended,/static func reloadsRideView\(after ends: \[TimeInterval\]\) -> Bool \{\s+guard let latest = ends\.last else \{ return true \}\s+return ends\.filter \{ latest - \$0 < 60 \}\.count < 3/);
  // Without a watch the home screen shows "Opening ride engine…" for ever when the reload never reaches ready.
  assert.match(ended,/game\.loadFileURL\(index[^\n]+\n\s+if !engineWatched \{ watchEngine\(15\) \}/);
  const check=swift.slice(swift.indexOf("private func engineTimeout()"),swift.indexOf("private func scheduleWorld()"));
  assert.match(check,/engineTimeout\(\) \{\n\s+engineWatched = false\n\s+guard !engineReady, !rideViewStopped else \{ return \}/);
  assert.equal(swift.match(/asyncAfter\([^\n]*engineTimeout\(\)/g)?.length,1,"every engine check is armed by watchEngine");
});

test("An Astra session that ends while a ride is still opening restarts the page instead of freezing Home",()=>{
  const swift=readFileSync(new URL("../../astra-mac/Sources/Astra/Host.swift",import.meta.url),"utf8");
  const expire=swift.slice(swift.indexOf("private func expireStandalone()"),swift.indexOf("private func verifyStandalone("));
  // Read before resetRide() clears it: an entry is held only while astraLaunch has not answered.
  assert.match(expire,/let opening = entry != nil\n\s+resetRide\(\)/);
  assert.match(expire,/if opening \{\n\s+busy = false\n\s+engineReady = false\n\s+game\.loadFileURL\(index[^\n]+\n\s+if !engineWatched \{ watchEngine\(15\) \}\n\s+\} else \{\n\s+send\("astraSignedIn", \[:\]\)/);
  assert.match(expire,/status = "Your Astra session expired\. Sign in again to ride\."/);
  // The page refuses a sign-out while a ride is opening, which is why it has to start again.
  const page=readFileSync(new URL("../../astra-mac/Web/app.js",import.meta.url),"utf8");
  assert.match(page,/window\.astraSignedIn=async me=>\{\n\s+if\(active\)throw Error\("Finish your ride first\."\);/);
});

test("Saving a ride on the Mac hands its recovery copy to the queue's own check",()=>{
  const page=readFileSync(new URL("../../astra-mac/Web/app.js",import.meta.url),"utf8");
  assert.match(page,/meta\.pending=await sync\(owner,\{meta:\{\.\.\.meta\},body:await encode\(bytes\)\},\s*\(\)=>forgetDraft\(storage,owner,a\.start\)\.catch\(\(\)=>\{\}\)\);/);
});
