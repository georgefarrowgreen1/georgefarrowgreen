import test from "node:test";
import assert from "node:assert/strict";
import {attachBluetooth} from "../../astra-mac/Web/bluetooth.js";

function bridge(t,answer=async()=>true){
  const original=globalThis.window;
  globalThis.window={};
  t.after(()=>{if(original===undefined)delete globalThis.window;else globalThis.window=original;});
  let link=0;
  const asked=[];
  const ble=attachBluetooth(async q=>{
    asked.push(q);
    if(q.action==="pair"||q.action==="reconnect")return {id:"hr",name:"Strap",link:String(++link)};
    return answer(q);
  });
  return {ble,asked};
}

test("a dropped Mac sensor rejects a fresh connection instead of handing back a dead server",async t=>{
  const {ble}=bridge(t);
  const device=await ble.requestDevice({filters:[{services:[0x180d]}]});
  const server=await device.gatt.connect();
  let gone=0;
  device.addEventListener("gattserverdisconnected",()=>gone++);
  window.astraPeripheral({id:"hr",link:"1"});
  assert.equal(gone,1);
  assert.equal(device.gatt.connected,false);
  await assert.rejects(device.gatt.connect(),/disconnected/);
  await assert.rejects(server.getPrimaryService(0x180d),/disconnected/);
  // A late packet for the old link never reaches the replacement.
  const again=await ble.requestDevice({filters:[{services:[0x180d]}],remembered:"hr"});
  assert.notEqual(again,device);
  const ch=await (await (await again.gatt.connect()).getPrimaryService(0x180d)).getCharacteristic(0x2a37);
  let heard=0;
  ch.addEventListener("characteristicvaluechanged",()=>heard++);
  window.astraPeripheral({id:"hr",link:"1",uuid:0x2a37,bytes:[0,90]});
  window.astraPeripheral({id:"hr",link:"2",uuid:0x2a37,bytes:[0,91]});
  assert.equal(heard,1);
  assert.equal(ch.value.getUint8(1),91);
});

test("Mac reads come back little-endian and a refused request rejects",async t=>{
  const {ble}=bridge(t,async q=>{
    if(q.action==="read")return [0x34,0x12,0xff,0xff];
    throw Error("Characteristic unavailable.");
  });
  const device=await ble.requestDevice({filters:[{services:[0x1826]}]});
  const service=await (await device.gatt.connect()).getPrimaryService();
  const v=await (await service.getCharacteristic(0x2acc)).readValue();
  assert.equal(v.getUint16(0,true),0x1234);
  assert.equal(v.getInt16(2,true),-1);
  await assert.rejects((await service.getCharacteristic(0x2ada)).startNotifications(),/unavailable/);
});
