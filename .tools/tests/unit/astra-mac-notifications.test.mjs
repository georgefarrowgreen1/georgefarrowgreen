import test from "node:test";
import assert from "node:assert/strict";
import {attachBluetooth} from "../../astra-mac/Web/bluetooth.js";
import {Sensors} from "../../../fitness/ride-recorder.js";

const epoch=1750000000000;
async function fixture(t){
  const original=globalThis.window;
  globalThis.window={};
  t.after(()=>{if(original===undefined)delete globalThis.window;else globalThis.window=original;});
  t.mock.method(Date,"now",()=>epoch);
  t.mock.method(performance,"now",()=>10000);
  const id="fixture";
  const ble=attachBluetooth(async q=>q.action==="pair"?{name:"Test trainer",id}:true);
  const device=await ble.requestDevice({filters:[{services:[0x1826]}]});
  const subscribe=async (service,uuid)=>{
    const profile=await device.gatt.getPrimaryService(service);
    const ch=await profile.getCharacteristic(uuid);
    const events=[];
    ch.addEventListener("characteristicvaluechanged",e=>events.push([e.astraCapturedAt,e.target.value.getUint8(0)]));
    await ch.startNotifications();
    return events;
  };
  const send=(uuid,n,capturedAtMs)=>window.astraPeripheral({id,uuid,bytes:[n],capturedAtMs});
  return {subscribe,send,device,ble};
}

test("Mac measurement bursts retain their acquisition times across a stalled WebKit frame",async t=>{
  const {subscribe,send}=await fixture(t);
  for(const [service,uuid] of [[0x1826,0x2ad2],[0x1818,0x2a63],[0x1816,0x2a5b],[0x180d,0x2a37]]){
    const events=await subscribe(service,uuid);
    for(const stamp of [epoch-4000,epoch-7000,epoch+100,null,"",Infinity])send(uuid,0,stamp);
    send(uuid,1,epoch-3850);
    send(uuid,2,epoch-3250);
    send(uuid,3,epoch-3400); // delayed older value cannot overwrite the newer one
    send(uuid,4,epoch+1); // clock quantisation cannot extend freshness
    assert.deepEqual(events,[[6150,1],[6750,2],[10000,4]]);
  }
});

test("Old Mac hosts, stop indications, control replies and disconnects remain compatible",async t=>{
  const {subscribe,send,device}=await fixture(t);
  const data=await subscribe(0x1826,0x2ad2);
  const status=await subscribe(0x1826,0x2ada);
  const control=await subscribe(0x1826,0x2ad9);
  send(0x2ad2,1);
  send(0x2ada,0xff,epoch-5000);
  send(0x2ad9,0x80,epoch-5000);
  assert.deepEqual(data,[[undefined,1]]);
  assert.deepEqual(status,[[undefined,0xff]]);
  assert.deepEqual(control,[[undefined,0x80]]);
  window.astraPeripheral({id:device.id,capturedAtMs:epoch-5000});
  assert.equal(device.gatt.connected,false);
});

test("Rapid Mac reconnect isolates the previous link's disconnect, measurements and trainer commands",async t=>{
  const original=globalThis.window;
  globalThis.window={};
  t.after(()=>{if(original===undefined)delete globalThis.window;else globalThis.window=original;});
  const id="combo",calls=[];
  let link="first";
  const ble=attachBluetooth(async q=>{
    calls.push(q);
    if(q.action==="reconnect")return {id,name:"Combo trainer",link};
    return true;
  });
  const reconnect=service=>ble.requestDevice({filters:[{services:[service]}],remembered:id});
  const old=await reconnect(0x1826);
  const control=await (await old.gatt.getPrimaryService()).getCharacteristic(0x2ad9);
  old.gatt.disconnect();
  link="second";
  const current=await reconnect(0x1826);
  assert.equal(await reconnect(0x1818),current);
  const ch=await (await current.gatt.getPrimaryService(0x1818)).getCharacteristic(0x2a63);
  const watts=[];
  ch.addEventListener("characteristicvaluechanged",e=>watts.push(e.target.value.getUint16(2,true)));
  await ch.startNotifications();
  window.astraPeripheral({id,link:"first",uuid:0x2a63,bytes:[0,0,220,0]});
  window.astraPeripheral({id,link:"first"});
  window.astraPeripheral({id,link,uuid:0x2a63,bytes:[0,0,187,0]});
  assert.deepEqual(watts,[187]);
  assert(current.gatt.connected);
  await assert.rejects(control.writeValueWithResponse(Uint8Array.of(0)),/disconnected/);
  await assert.rejects(old.heartbeat(),/disconnected/);
  assert.deepEqual(calls.map(q=>[q.action,q.link]),[
    ["reconnect",undefined],["disconnect","first"],["reconnect",undefined],
    ["reconnect",undefined],["notify","second"]
  ]);
  // A new link reply can also arrive ahead of a queued disconnect.
  let dropped=0;
  current.addEventListener("gattserverdisconnected",()=>dropped++);
  link="third";
  const fresh=await reconnect(0x1818);
  window.astraPeripheral({id,link:"second"});
  assert(!current.gatt.connected);
  assert.equal(dropped,1);
  assert(fresh.gatt.connected);
  window.astraPeripheral({id,link});
  assert(!fresh.gatt.connected);
});

test("Mac meter takeover during a delayed frame preserves trainer work up to the captured zero",async t=>{
  const {ble,device}=await fixture(t);
  const sensors=new Sensors(ble);
  t.after(()=>sensors.close());
  await sensors.pair("trainer",assert.fail,assert.fail);
  await sensors.pair("power",assert.fail,assert.fail);
  // The meter callback arrives first. Its zero only covers the last 50 ms.
  window.astraPeripheral({id:device.id,uuid:0x2a63,bytes:[0,0,0,0],capturedAtMs:epoch-50});
  window.astraPeripheral({id:device.id,uuid:0x2ad2,bytes:[65,0,200,0],capturedAtMs:epoch-100});
  window.astraPeripheral({id:device.id,uuid:0x2ad2,bytes:[65,0,240,0],capturedAtMs:epoch-20});
  assert.deepEqual(sensors.powerWindow(9900,10000),{watts:100,age:.05});
  assert.equal(sensors.metrics(10000).pwr,0);
});

test("A queued FTMS sprint contributes its actual work without extending trainer freshness",async t=>{
  const {ble,device}=await fixture(t);
  const sensors=new Sensors(ble);
  t.after(()=>sensors.close());
  await sensors.pair("trainer",assert.fail,assert.fail);
  const watts=(n,age)=>window.astraPeripheral({id:device.id,uuid:0x2ad2,
    bytes:[65,0,n&255,n>>8],capturedAtMs:epoch-age});
  // All packets arrive together at t=10s after a render stall.
  watts(200,500);
  watts(1000,375);
  watts(200,125);
  assert.deepEqual(sensors.powerWindow(9500,10000),{watts:600,age:.125});
  assert.equal(sensors.metrics(10000).pwr,200);
  assert.equal(sensors.devices.get("trainer").received,9875);
  assert.equal(sensors.metrics(13874).pwr,200);
  assert.equal(sensors.metrics(13875).pwr,null);
  assert.equal(sensors.powerWindow(13375,13875),null);
  watts(0,0);
  assert.deepEqual(sensors.powerWindow(10000,10500),{watts:0,age:.5});
});
