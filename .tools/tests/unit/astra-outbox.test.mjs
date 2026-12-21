import test from "node:test";
import assert from "node:assert/strict";
import * as outbox from "../../astra-mac/Web/outbox.js";
const {rideQueue}=outbox;
import {fixture} from "./fixtures/fitness-social.mjs";
import {activityFile,addActivity} from "../../../functions/_fitness.js";
import {newRide,appendSample,asActivity} from "../../../fitness/ride-recorder.js";
import {fitFromActivity} from "../../../fitness/formats.js";

const owner="alex-internal";
function record(start){
  const ride=newRide(true,start);
  for(let t=0;t<=90;t++)appendSample(ride,t,{pwr:201,cad:88});
  const activity=asActivity(ride,"Evening spin"),sum={moving:90,dist:0};
  const meta={id:"i"+start,start,name:activity.name,sport:"ride",indoor:true,
    device:"Astra for Mac",file:activity.raw.name,type:"fit",sum};
  return {meta,body:Buffer.from(fitFromActivity(activity,sum)).toString("base64")};
}
const first=record(Date.UTC(2026,0,9,18)),later=record(first.meta.start+3600000);

test("A Mac FIT near another device’s start stays exportable while later rides sync",async t=>{
  const {env,sql}=await fixture();t.after(()=>sql.close());
  const files=new Map();
  env.BIO_R2={put:async(k,v)=>files.set(k,v),get:async k=>files.has(k)?{body:files.get(k)}:null};
  const other=record(first.meta.start+20000);
  await addActivity(env,owner,{...other.meta,id:"watch"},Buffer.from(other.body,"base64"));
  let pending=[first],report;
  const queue=rideQueue({account:()=>({id:owner}),
    storage:{get:async([k])=>k==="pending"?structuredClone(pending):null,put:async(_,rows)=>{pending=structuredClone(rows);}},
    send:(meta,bytes,id)=>addActivity(env,id,meta,bytes),
    read:async(key,id)=>(await activityFile(env,id,key)).body,
    report:(...args)=>report=args});
  assert.equal(await queue(owner,later),false);
  assert.deepEqual(pending,[first]);
  assert.deepEqual(report,[1,true,first,0]);
  assert.deepEqual((await activityFile(env,owner,"watch")).body,Buffer.from(other.body,"base64"));
  assert.equal(Buffer.from((await activityFile(env,owner,later.meta.id)).body).toString("base64"),later.body);
  assert.equal(await queue(owner,first),true);
  assert.deepEqual(report,[1,true,first,0]);
  assert.equal(files.size,2);
});

test("Upload 404s and failed authentication, server or network checks stop the queue in order",async()=>{
  for(const [stage,status] of [["send",404],["read",401],["read",503],["read",undefined]]){
    const sent=[],writes=[],fail=()=>{throw Object.assign(Error("Unavailable"),{status});};
    const queue=rideQueue({account:()=>({id:owner}),storage:{get:async([k])=>k==="pending"?[first,later]:null,put:async(_,rows)=>writes.push(rows)},
      send:async meta=>{sent.push(meta.id);return stage==="send"?fail():{already:true};},
      read:fail,report:(...args)=>assert.deepEqual(args,[2,false,first,0])});
    assert.equal(await queue(owner,later),true);
    assert.deepEqual(sent,[first.meta.id]);
    assert.deepEqual(writes,[]);
  }
});

test("Failed Mac queue cleanup keeps the committed pending count until the duplicate is verified",async()=>{
  let pending=[],report,attempts=0;
  const queue=rideQueue({account:()=>({id:owner}),storage:{
    get:async([k])=>k==="pending"?structuredClone(pending):null,
    put:async(_,rows)=>{if(!rows.length&&attempts===1)throw Error("Write failed");pending=structuredClone(rows);}
  },send:async()=>++attempts===1?{kept:true}:{already:true},
  read:async()=>Buffer.from(first.body,"base64"),report:(...args)=>report=args});
  assert.equal(await queue(owner,first),true);
  assert.deepEqual(pending,[first]);
  assert.deepEqual(report,[1,false,first,0]);
  await queue(owner);
  assert.deepEqual(pending,[]);
  assert.deepEqual(report,[0,false,undefined,0]);
});

test("A ride Fitness refuses stays stored and reported while later rides upload",async t=>{
  const {env,sql}=await fixture();t.after(()=>sql.close());
  const files=new Map();
  env.BIO_R2={put:async(k,v)=>files.set(k,v),get:async k=>files.has(k)?{body:files.get(k)}:null};
  // A queued file the server will never keep: readable here, but not a FIT.
  const damaged={meta:{...first.meta},body:Buffer.from("not a FIT file").toString("base64")};
  let pending=[damaged,later],report;
  const queue=rideQueue({account:()=>({id:owner}),
    storage:{get:async([k])=>k==="pending"?structuredClone(pending):null,put:async(_,rows)=>{pending=structuredClone(rows);}},
    send:(meta,bytes,id)=>addActivity(env,id,meta,bytes),
    read:async(key,id)=>(await activityFile(env,id,key)).body,
    report:(...args)=>report=args});
  assert.equal(await queue(owner),false);
  assert.deepEqual(pending,[damaged],"the refused ride is kept for export");
  assert.equal(Buffer.from((await activityFile(env,owner,later.meta.id)).body).toString("base64"),later.body,
    "the ride behind it reached Fitness");
  assert.deepEqual(report,[1,false,damaged,0,"That file isn’t a FIT, GPX or TCX file."]);
  assert.equal(files.size,1);
});

test("Only a refusal of the file itself is passed over; every other failure still stops the queue in order",async()=>{
  const run=async status=>{
    const sent=[],writes=[];let report;
    const queue=rideQueue({account:()=>({id:owner}),
      storage:{get:async([k])=>k==="pending"?[first,later]:null,put:async(_,rows)=>writes.push(rows)},
      send:async meta=>{
        sent.push(meta.id);
        if(meta.id===first.meta.id)throw Object.assign(Error("Refused by Fitness."),{status});
        return {kept:true};
      },
      read:async()=>{throw Error("unused");},report:(...args)=>report=args});
    await queue(owner);
    return {sent,writes,report};
  };
  for(const status of [400,413,415,422]){
    assert.deepEqual(await run(status),{sent:[first.meta.id,later.meta.id],writes:[[first]],
      report:[1,false,first,0,"Refused by Fitness."]},"status "+status);
  }
  for(const status of [401,403,404,408,429,500,503,undefined]){
    assert.deepEqual(await run(status),{sent:[first.meta.id],writes:[],report:[2,false,first,0]},"status "+status);
  }
});

// The recorder keeps a recovery copy of the ride until its save has finished.
// A session that ends (or Astra quitting) during the upload leaves that copy
// behind, and the next ride then offers an already saved ride as unfinished.
test("A ride safely in the Mac sync queue gives up its recovery copy before the upload is tried",async()=>{
  const files=new Map([["ride-in-progress",{ride:{start:first.meta.start},name:"Evening spin"}]]),order=[];
  const storage={get:async([k])=>structuredClone(files.get(k)??null),
    put:async([k],v)=>{order.push("put "+k);files.set(k,structuredClone(v));},
    del:async([k])=>{order.push("del "+k);files.delete(k);}};
  let signedIn=true;
  const queue=rideQueue({account:()=>signedIn?{id:owner}:null,storage,read:async()=>{throw Error("unused");},report:()=>{},
    // The session ends during the upload: the page is about to reload.
    send:async()=>{order.push("send");signedIn=false;throw Error("Sign in again.");}});
  assert.equal(typeof outbox.forgetDraft,"function");
  assert.equal(await queue(owner,first,()=>outbox.forgetDraft(storage,owner,first.meta.start)),true);
  assert.deepEqual(order,["put pending","del ride-in-progress","send"]);
  assert.deepEqual(files.get("pending"),[first],"the ride waits in the queue");
  assert.equal(files.has("ride-in-progress"),false,"and is not offered again as an unfinished ride");
});

test("The recovery copy stays when the ride could not be queued, or belongs to another ride",async()=>{
  // Another ride's copy (the recorder could not read the slot when it opened) is never removed.
  const other={ride:{start:later.meta.start},name:"Morning ride"};
  let files=new Map([["ride-in-progress",other]]);
  const storage={get:async([k])=>structuredClone(files.get(k)??null),put:async([k],v)=>{files.set(k,structuredClone(v));},
    del:async([k])=>{files.delete(k);}};
  const make=store=>rideQueue({account:()=>({id:owner}),storage:store,send:async()=>({kept:true}),
    read:async()=>{throw Error("unused");},report:()=>{}});
  assert.equal(await make(storage)(owner,first,()=>outbox.forgetDraft(storage,owner,first.meta.start)),false);
  assert.deepEqual(files.get("ride-in-progress"),other);
  // A queue that cannot be written keeps the only copy of the ride.
  files=new Map([["ride-in-progress",{ride:{start:first.meta.start}}]]);
  const full={...storage,put:async([k],v)=>{if(k==="pending")throw Error("Disk full");files.set(k,v);}};
  let called=false;
  await assert.rejects(make(full)(owner,first,()=>{called=true;return outbox.forgetDraft(full,owner,first.meta.start);}),/Disk full/);
  assert.equal(called,false);
  assert.equal(files.has("ride-in-progress"),true);
  // A different ride already waiting at this start time is refused before anything is removed.
  files=new Map([["pending",[{...first,body:later.body}]],["ride-in-progress",{ride:{start:first.meta.start}}]]);
  await assert.rejects(make(storage)(owner,first,()=>outbox.forgetDraft(storage,owner,first.meta.start)),/different ride/);
  assert.equal(files.has("ride-in-progress"),true);
});
