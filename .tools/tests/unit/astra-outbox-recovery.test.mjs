import test from "node:test";
import assert from "node:assert/strict";
import {rideQueue,retrySchedule,unreadableFile} from "../../astra-mac/Web/outbox.js";

const owner="alex-internal";
const ride=(id,bytes=[1,2,3])=>({meta:{id,file:id+".fit"},body:Buffer.from(bytes).toString("base64")});

// The Mac stores each key as JSON text. A parse failure is a SyntaxError.
function disk(initial={}){
  const files=new Map(Object.entries(initial));
  const storage={
    get:async([key])=>JSON.parse(files.get(key)??"null"),
    text:async([key])=>files.get(key)??"null",
    put:async([key],value)=>{files.set(key,JSON.stringify(value));},
    del:async([key])=>{files.delete(key);}
  };
  return {files,storage};
}
function queue(storage,{send=async()=>({kept:true}),warned=[]}={}){
  const reports=[];
  const q=rideQueue({storage,account:()=>({id:owner}),send,read:async()=>{throw Error("unused");},
    report:(...args)=>reports.push(args),warn:m=>warned.push(m)});
  return {q,reports,warned};
}

for(const [label,saved] of [["an object","{\"rows\":[]}"],["a string","\"oops\""],["a number","7"],["truncated JSON","[{\"meta\":{\"id\":\"i1\""]]){
  test("A Mac sync queue holding "+label+" is set aside and a new ride still saves and syncs",async()=>{
    const {files,storage}=disk({pending:saved});
    const sent=[];
    const {q,reports,warned}=queue(storage,{send:async meta=>{sent.push(meta.id);return {kept:true};}});
    assert.equal(await q(owner,ride("i9")),false);
    assert.deepEqual(sent,["i9"]);
    assert.deepEqual(JSON.parse(files.get("pending")),[]);
    const kept=JSON.parse(files.get("pending-unreadable"));
    assert.equal(kept.length,1);
    assert.equal(kept[0].text,saved);
    assert.equal(warned.length,1);
    assert.deepEqual(reports.at(-1),[0,false,undefined,1]);
    // A second damaged queue is added to what was kept, never replacing it.
    files.set("pending","{}");
    await q(owner);
    assert.equal(JSON.parse(files.get("pending-unreadable")).length,2);
  });
}

test("Only the unreadable rows of a Mac queue are set aside; readable rides keep their order",async()=>{
  const a=ride("i1"),b=ride("i2");
  const {files,storage}=disk({pending:JSON.stringify([a,null,{meta:{id:"i3"},body:"%%%"},b,{body:"AA=="}])});
  const sent=[];
  const {q}=queue(storage,{send:async meta=>{sent.push(meta.id);return {kept:true};}});
  await q(owner);
  assert.deepEqual(sent,["i1","i2"]);
  const kept=JSON.parse(files.get("pending-unreadable"));
  assert.deepEqual(JSON.parse(kept[0].text),[null,{meta:{id:"i3"},body:"%%%"},{body:"AA=="}]);
});

test("A healthy Mac queue is never rewritten or set aside",async()=>{
  const {files,storage}=disk({pending:JSON.stringify([ride("i1")])});
  const writes=[];
  const put=storage.put;
  storage.put=async(k,v)=>{writes.push(k[0]);return put(k,v);};
  const {q,warned}=queue(storage,{send:async()=>{throw Error("offline");}});
  await q(owner);
  assert.deepEqual(writes,[]);
  assert.equal(files.has("pending-unreadable"),false);
  assert.deepEqual(warned,[]);
});

test("If the damaged queue cannot be set aside, it stays where it is",async()=>{
  const {files,storage}=disk({pending:"{}"});
  const put=storage.put;
  storage.put=async(k,v)=>{if(k[0]==="pending-unreadable")throw Error("Check account.");return put(k,v);};
  const {q}=queue(storage);
  await assert.rejects(q(owner,ride("i1")),/Check account/);
  assert.equal(files.get("pending"),"{}");
});

test("The set-aside queue exports as one file and is forgotten only after that",async()=>{
  const {files,storage}=disk({pending:"\"bad\""});
  const {q,reports}=queue(storage);
  await q(owner);
  const file=await q.unreadable(owner);
  assert.equal(file.name,unreadableFile);
  assert.equal(file.count,1);
  assert.equal(JSON.parse(file.text).entries[0].text,"\"bad\"");
  // Something else damaged meanwhile is kept for the next export.
  files.set("pending","5");
  await q(owner);
  await q.forgetUnreadable(owner,file.count);
  assert.equal(JSON.parse(files.get("pending-unreadable")).length,1);
  await q.forgetUnreadable(owner,1);
  assert.equal(files.has("pending-unreadable"),false);
  await q(owner);
  assert.deepEqual(reports.at(-1),[0,false,undefined,0]);
  assert.equal(await q.unreadable(owner),null);
});

function clock(){
  let now=0,seq=0;
  const timers=new Map();
  return {
    timers:{
      setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{at:now+ms,fn});return id;},
      clearTimeout:id=>timers.delete(id)
    },
    pending:()=>[...timers.values()].map(t=>t.at-now),
    async advance(ms){
      now+=ms;
      for(const [id,t] of [...timers])if(t.at<=now){timers.delete(id);await t.fn();}
    }
  };
}

test("Mac background sync backs off to a cap, and success or the network returning resets it",async()=>{
  const c=clock();
  let ok=false,runs=0;
  const retry=retrySchedule(async()=>{runs++;retry.settled(ok);},{base:60000,cap:480000,timers:c.timers});
  retry.start();
  assert.deepEqual(c.pending(),[60000]);
  const waits=[];
  for(let i=0;i<5;i++){waits.push(c.pending()[0]);await c.advance(c.pending()[0]);}
  assert.deepEqual(waits,[60000,120000,240000,480000,480000]);
  assert.equal(runs,5);
  retry.online();
  assert.deepEqual(c.pending(),[60000]);
  await c.advance(60000);
  assert.deepEqual(c.pending(),[120000]);
  // A sync the rider started succeeds: the next background try is a minute away.
  retry.settled(true);
  assert.deepEqual(c.pending(),[60000]);
  ok=true;
  await c.advance(60000);
  assert.deepEqual(c.pending(),[60000]);
  retry.stop();
  assert.deepEqual(c.pending(),[]);
});

test("A failing Mac background attempt that throws still schedules the next one",async()=>{
  const c=clock();
  const retry=retrySchedule(async()=>{throw Error("no");},{timers:c.timers});
  retry.start();
  await c.advance(60000);
  assert.deepEqual(c.pending(),[120000]);
});
