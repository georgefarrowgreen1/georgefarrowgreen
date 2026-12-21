import test from "node:test";
import assert from "node:assert/strict";
import {astraAPI,shareScreen} from "../../../fitness/astra-club.js";

const reply=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>{
  if(typeof body==="string")throw SyntaxError("Unexpected token '<' is not valid JSON");
  return body;
}});

test("Astra's API names a lost connection in its own words and keeps the status of a non-JSON error",async t=>{
  const api=astraAPI("rider");
  let next;
  t.mock.method(globalThis,"fetch",async(url,init)=>{
    assert.equal(url,"/api/fitness/astra");
    assert.equal(init.headers["X-Inflite-Route-Owner"],"rider");
    return next(init);
  });
  next=()=>reply(200,{events:[]});
  assert.deepEqual(await api("events"),{events:[]});
  // Offline, or the request timed out: never the browser's "Failed to fetch".
  for(const fault of [TypeError("Failed to fetch"),new DOMException("The operation timed out.","TimeoutError")]){
    next=()=>{throw fault;};
    await assert.rejects(api("events"),e=>e.message==="Couldn’t reach Astra. Check your connection and try again."&&e.status===undefined&&e.cause===fault);
  }
  // A signed-out or proxy error page is not JSON. Its status still decides what the caller does.
  next=()=>reply(401,"<!DOCTYPE html>");
  await assert.rejects(api("companion",{action:"read"}),{status:401,message:"Astra is offline."});
  next=()=>reply(502,"<!DOCTYPE html>");
  await assert.rejects(api("events"),{status:502,message:"Astra is offline."});
  next=()=>reply(409,{error:"Ride changed or command pending. Try again."});
  await assert.rejects(api("companion"),{status:409,message:"Ride changed or command pending. Try again."});
});

test("a caller's signal cancels its own Astra request and is reported as that cancellation",async t=>{
  const api=astraAPI("rider"),controller=new AbortController();
  t.mock.method(globalThis,"fetch",(url,{signal})=>new Promise((_,reject)=>{
    signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
  }));
  const pending=api("handoff",{action:"read"},controller.signal);
  controller.abort();
  await assert.rejects(pending,{name:"AbortError"});
});

test("the ride screen stops publishing to Companion on a signed-out page that is not JSON",async t=>{
  const notes=[];
  let calls=0;
  t.mock.method(globalThis,"fetch",async()=>{calls++;return reply(401,"");});
  const timers=[];
  t.mock.method(globalThis,"setTimeout",(run,ms)=>{timers.push({run,ms});return timers.length;});
  const stop=shareScreen(astraAPI("rider"),()=>true,()=>({}),()=>{},text=>notes.push(text));
  for(let i=0;i<10;i++)await Promise.resolve();
  assert.deepEqual(notes,["Sign in again for Companion"]);
  assert.equal(calls,1);
  assert.equal(timers.length,0,"no retry loop with a session the service has rejected");
  stop();
  assert.equal(calls,1);
});

// The ride screen's half of Companion against a scripted service: each
// timer is run by hand on a clock the test owns.
function publisher(t,...first){
  let now=0;
  const calls=[],timers=[],notes=[],answers=first;
  t.mock.method(performance,"now",()=>now);
  t.mock.method(globalThis,"setTimeout",(run,ms)=>{timers.push({run,at:now+ms});return timers.length;});
  t.mock.method(globalThis,"clearTimeout",()=>{});
  const api=async(op,body)=>{
    calls.push({...body,at:now});
    const next=answers.shift();
    if(next instanceof Error)throw next;
    return next;
  };
  const settle=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
  const stop=shareScreen(api,()=>true,()=>({}),()=>{},text=>notes.push(text));
  return {calls,notes,answers,stop,settle,get pending(){return timers.length;},
    async next(wait){
      const timer=timers.shift();
      now=Math.max(now,timer.at)+(wait||0);
      timer.run();await settle();
    }};
}

test("a Companion session cleared during a long outage is opened again, once, while the ride carries on",async t=>{
  const f=publisher(t,{id:"a".repeat(32)},{seq:0,command:null}),down=Error("Couldn’t reach Astra. Check your connection and try again.");
  await f.settle();await f.next();
  assert.deepEqual(f.calls.map(c=>c.action),["open","update"]);
  // More than a minute with no answer, then the service says the session is gone.
  for(let i=0;i<26;i++){f.answers.push(down);await f.next();}
  f.answers.push({closed:true});
  await f.next();
  assert.equal(f.pending,1,"still publishing");
  assert.deepEqual(f.notes,["Companion ready","Companion reconnecting…"]);
  f.answers.push({id:"b".repeat(32)},{seq:0,command:null});
  await f.next();await f.next();
  const [open,update]=f.calls.slice(-2);
  assert.deepEqual([open.action,open.id,open.ack],["open",null,0]);
  assert.deepEqual([update.action,update.id],["update","b".repeat(32)]);
  assert.equal(f.notes.at(-1),"Companion ready");
  // Ended again while it is being kept up: another screen has taken over.
  f.answers.push({closed:true});
  await f.next();
  assert.equal(f.notes.at(-1),"Companion session ended");
  assert.equal(f.pending,0);
  f.stop();
});

test("a Companion session replaced by another ride screen ends at once, with no tug of war",async t=>{
  const f=publisher(t,{id:"a".repeat(32)},{seq:0,command:null},{closed:true});
  await f.settle();await f.next();await f.next();
  assert.deepEqual(f.calls.map(c=>c.action),["open","update","update"]);
  assert.deepEqual(f.notes,["Companion ready","Companion session ended"]);
  assert.equal(f.pending,0);
});
