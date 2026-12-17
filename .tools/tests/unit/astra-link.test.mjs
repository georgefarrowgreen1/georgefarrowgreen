import test from "node:test";
import assert from "node:assert/strict";
import {Sensors,sensorLink} from "../../../fitness/ride-recorder.js";

const bytes=(...values)=>new DataView(Uint8Array.from(values).buffer);

test("The first sample has its own deadline, even when the ride started minutes ago",()=>{
  const sensors=new Sensors(),power={values:{},connectedAt:500_000};
  for(const [ms,state] of [[0,"waiting"],[3999,"waiting"],[4000,"stale"],[5999,"stale"],[6000,"silent"]])
    assert.equal(sensorLink("power",power,500_000+ms),state);
  sensors.read(power,"power",bytes(0,0,0,0),506_001);
  assert.equal(sensorLink("power",power,510_000),"live","zero watts is real data");
  sensors.read(power,"power",bytes(0,0,255,127),511_000);
  assert.equal(sensorLink("power",power,512_001),"silent","out-of-range power cannot renew the stream");
});

test("Speed or cadence keeps an FTMS connection useful, while HR and empty fragments cannot",()=>{
  const sensors=new Sensors(),trainer={values:{},connectedAt:0};
  const read=(time,...packet)=>sensors.read(trainer,"trainer",bytes(...packet),time);
  read(100,65,0,230,0);
  read(4000,1,2,145);
  read(6100,1,0);
  assert.equal(sensorLink("trainer",trainer,6100),"silent");
  read(6200,0,0,0,0);
  assert.equal(sensorLink("trainer",trainer,6200),"live");
  read(10_500,5,0,180,0);
  assert.equal(sensorLink("trainer",trainer,11_000),"live");
});

test("A session handle can only recover the paired ID and cannot override a revoked grant",async()=>{
  const device=new EventTarget(),ch=new EventTarget();
  device.id="test-power";
  let connects=0;
  device.gatt={
    async connect(){connects++;this.connected=true;return this;},
    async getPrimaryService(){return this;},
    async getCharacteristic(){return ch;},
    disconnect(){this.connected=false;}
  };
  ch.startNotifications=async()=>{};
  const bluetooth={requestDevice:assert.fail};
  const sensors=new Sensors(bluetooth,true);
  const restore=id=>sensors.pair("power",assert.fail,assert.fail,id,device);
  await assert.rejects(restore("wrong"),/Pair this sensor/);
  await restore(device.id);
  assert.equal(sensors.devices.get("power").device,device);
  sensors.remove("power");
  bluetooth.getDevices=async()=>[];
  await assert.rejects(restore(device.id),{name:"NotAllowedError"});
  assert.equal(connects,1);
  assert.equal(sensors.pending.size,0);
  sensors.close();
});

test("Stopping recovery while notifications start cannot requeue the device or deliver readings",async()=>{
  const ch=new EventTarget(),device=Object.assign(new EventTarget(),{id:"trainer"});
  let valid=true;
  const sensors=new Sensors({getDevices:async()=>[device],requestDevice:assert.fail},true);
  device.gatt={
    connected:true,async connect(){return this;},
    async getPrimaryService(){return this;},
    async getCharacteristic(id){if(id===0x2ad2)return ch;throw Error("Data only");},
    disconnect(){this.connected=false;device.dispatchEvent(new Event("gattserverdisconnected"));}
  };
  ch.startNotifications=async()=>{
    valid=false;
    ch.value=bytes(65,0,190,0);
    ch.dispatchEvent(new Event("characteristicvaluechanged"));
    assert.equal(sensors.devices.get("trainer").received,undefined);
    device.gatt.disconnect();
  };
  await assert.rejects(sensors.pair("trainer",assert.fail,assert.fail,device.id,device,()=>valid),/disconnected/);
  assert.equal(sensors.devices.size,0);
  assert.equal(sensors.pending.size,0);
});
