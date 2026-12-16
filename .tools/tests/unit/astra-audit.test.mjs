import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {rideScreen,shareScreen} from "../../../fitness/astra-club.js";
import {spawn} from "../../../fitness/alpine-course.js";
import {Sensors} from "../../../fitness/ride-recorder.js";
import {createScene} from "../../../fitness/alpine-scene.js";
import {clipWriter} from "../../../fitness/astra-tv.js";
import {rideQueue} from "../../astra-mac/Web/outbox.js";

test("An expired Companion command is never reported as received, and a new pause can replace it",async t=>{
  const {env,sql}=await fixture();t.after(()=>sql.close());
  const call=(action,extra={})=>astra(env,"alex-internal",{op:"companion",action,...extra});
  const data=rideScreen({...spawn("free"),seconds:10,metres:11},{},{turns:true,social:false,sim:false});
  const {id}=await call("open",{data});
  const first=await call("command",{id,kind:"lap"});
  sql.prepare("UPDATE fs_astra_display SET sent=1").run();
  assert.equal((await call("update",{id,data})).command,null);
  const expired=await call("read");
  assert.equal(expired.expired,first.seq);
  assert.notEqual(expired.ack,first.seq);
  const second=await call("command",{id,kind:"pause"});
  assert.equal((await call("update",{id,data,ack:first.seq})).command.kind,"pause");
  assert.equal((await call("update",{id,data,ack:second.seq})).command,null);
  assert.equal((await call("read")).ack,second.seq);
  assert.equal((await call("read")).expired,undefined);
});

test("Closing Companion during a late session open also closes the returned session",async()=>{
  const opening=Promise.withResolvers(),closed=Promise.withResolvers();
  const stop=shareScreen((op,q)=>{
    if(q.action==="open")return opening.promise;
    closed.resolve(q);return Promise.resolve({});
  },()=>true,()=>({}),()=>assert.fail("No commands"),()=>assert.fail("No notification"));
  stop();opening.resolve({id:"test"});
  assert.deepEqual(await closed.promise,{action:"close",id:"test"});
});

test("A rider change during outbox lookup cannot write an old ride or send it as the new rider",async()=>{
  let id="first";
  const queue=rideQueue({storage:{get:async()=>{id="second";return [];},put:()=>assert.fail("Late write")},
    account:()=>({id}),send:()=>assert.fail("Late upload"),report:()=>assert.fail("Late transfer")});
  await assert.rejects(queue(id,{meta:{id:"ride"},body:"AQ=="}),/Rider changed/);
});

test("Disconnect during notification setup fails pairing without a phantom heart sensor",async()=>{
  const device=new EventTarget(),ch=new EventTarget();
  device.gatt={connected:true,disconnect(){this.connected=false;},
    async connect(){return this;},async getPrimaryService(){return {getCharacteristic:async()=>ch};}};
  ch.startNotifications=async()=>{device.gatt.connected=false;device.dispatchEvent(new Event("gattserverdisconnected"));};
  const sensors=new Sensors({requestDevice:async()=>device});
  await assert.rejects(sensors.pair("heart",()=>{},()=>{}),/disconnect/i);
  assert.equal(sensors.devices.size,0);assert.equal(sensors.pending.size,0);
});

test("A failed replay encoder always releases the capture stream",t=>{
  let stopped=0;
  const before=[globalThis.document,globalThis.MediaRecorder];
  t.after(()=>{[globalThis.document,globalThis.MediaRecorder]=before;});
  globalThis.document={createElement:()=>({getContext(){},captureStream(){return {getTracks:()=>[{stop:()=>stopped++}]};}})};
  globalThis.MediaRecorder=class{static isTypeSupported(){return true;}start(){throw Error("encoder unavailable");}};
  assert.throws(()=>clipWriter(),/encoder/);assert.equal(stopped,1);
});

test("A failed offscreen worker replaces the actual visible canvas before map fallback",t=>{
  let worker,replaced=false,removed=false;
  const prior=globalThis.Worker;t.after(()=>{globalThis.Worker=prior;});
  globalThis.Worker=class{constructor(){worker=this;}terminate(){removed=true;}postMessage(){}};
  const fresh={getContext:()=>null},surface={transferControlToOffscreen:()=>({}),cloneNode:()=>fresh,replaceWith:n=>assert.equal(n,fresh)};
  const scene=createScene(surface,null,next=>{replaced=next===fresh;});
  worker.onerror();
  assert.throws(()=>scene.render());
  assert(removed&&replaced);
  scene.destroy();
});
