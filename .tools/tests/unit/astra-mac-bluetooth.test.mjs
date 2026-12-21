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

// No Swift toolchain runs these unit tests; read the host source instead.
const swift=async name=>(await import("node:fs/promises")).readFile(new URL("../../astra-mac/Sources/Astra/"+name,import.meta.url),"utf8");
const method=(source,signature)=>{
  const start=source.indexOf(signature);
  assert.notEqual(start,-1,signature);
  let depth=0,i=source.indexOf("{",start);
  for(const open=i;i<source.length;i++){
    if(source[i]==="{")depth++;
    if(source[i]==="}"&&--depth===0)return source.slice(open,i+1);
  }
  throw Error("unbalanced "+signature);
};

test("The Mac pairing picker is a window sheet, never an app-modal loop that stalls the ride",async()=>{
  const source=await swift("Devices.swift");
  assert.doesNotMatch(source,/runModal\(/);
  assert.match(method(source,"private func choose()"),/beginSheetModal\(for: window\)/);
  // Every way a request ends also takes the sheet down.
  assert.match(method(source,"private func finish("),/picker = nil\s+shown\.window\.endSheet\(shown\.sheet\.window/);
  // Timeouts fire in common modes, so another modal panel cannot hold them.
  assert.doesNotMatch(source,/Timer\.scheduledTimer/);
  assert.match(source,/RunLoop\.main\.add\(next, forMode: \.common\)/);
});

test("Mac discoveries count only while this request's own scan runs",async()=>{
  const source=await swift("Devices.swift");
  const discover=method(source,"didDiscover p: CBPeripheral");
  assert.doesNotMatch(discover.replace(/\/\/.*$/gm,""),/isScanning/);
  assert.match(discover,/guard scanning, request != nil, connecting == nil, picker == nil/);
  assert.match(method(source,"private func finish("),/endScan\(\)/);
});

test("Releasing a controlled Mac trainer sends stop before cancelling, whether or not it answers",async()=>{
  const release=method(await swift("Devices.swift"),"private func release(");
  const stop=release.indexOf("p.writeValue(Data([8, 1])"),later=release.indexOf("asyncAfter(deadline: .now() + 0.4)");
  assert.ok(stop>0&&later>stop);
  const cancel=method(release.slice(later),"asyncAfter(");
  assert.match(cancel,/cancelPeripheralConnection\(p\)/);
  assert.doesNotMatch(cancel,/pending|didWrite/);
  // Quitting waits longer than that cancel.
  assert.match(await swift("Astra.swift"),/asyncAfter\(deadline: \.now\(\) \+ 0\.85\)/);
});

test("Mac Home names the Bluetooth state and links the privacy pane",async()=>{
  const devices=await swift("Devices.swift"),home=await swift("Home.swift");
  assert.match(devices,/"x-apple\.systempreferences:com\.apple\.preference\.security\?Privacy_Bluetooth"/);
  assert.match(devices,/CBCentralManagerOptionShowPowerAlertKey: false/);
  assert.match(method(devices,"func centralManagerDidUpdateState("),/^\{\s+BluetoothStatus\.shared\.update\(central\.state\)/);
  assert.doesNotMatch(home,/Label\("Mac Bluetooth"/);
  // The sidebar is the one Devices list on Home.
  assert.equal((home.match(/BluetoothHeader\(compact:/g)||[]).length,1);
  assert.match(home,/content\.disabled\(pairs && !status\.canPair\)/);
});

test("Mac pairing also offers a sensor another app holds, and connects it like a scanned one",async()=>{
  const source=await swift("Devices.swift");
  const state=method(source,"func centralManagerDidUpdateState(");
  // Only when pairing (never for a remembered sensor), once this request's scan has started,
  // and never a sensor Astra already has.
  assert.match(state,new RegExp(String.raw`radio\.scanForPeripherals\(withServices: wanted\)\s+scanning = true\s+(?://.*\s+)*`+
    String.raw`if remembered == nil \{\s+for held in radio\.retrieveConnectedPeripherals\(withServices: wanted\) `+
    String.raw`where selected\[held\.identifier\.uuidString\] == nil \{\s+offered\[held\.identifier\] = held\s+\}\s+\}`));
  // One entry per identifier: a scan result for the same sensor takes the same place.
  assert.match(source,/private var offered: \[UUID: CBPeripheral\]/);
  assert.match(method(source,"didDiscover p: CBPeripheral"),/offered\[p\.identifier\] = p/);
  // From the sheet, anything that is not already Astra's own link goes through connect(_:):
  // one timeout, then finish() gives it a new link token.
  assert.match(method(source,"private func choose()"),
    /self\.selected\[p\.identifier\.uuidString\]\?\.peripheral === p \{\s+return self\.finish\(p, nil\)\s+\}\s+self\.connect\(p\)/);
  assert.equal((source.match(/radio\.connect\(/g)||[]).length,1,"there is one way to connect");
  assert.match(method(source,"private func connect("),/radio\.connect\(p\)\s+schedule\(remembered == nil \? 15 : 5\)/);
});
