import test from "node:test";
import assert from "node:assert/strict";
import {rideQueue} from "../../astra-mac/Web/outbox.js";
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
