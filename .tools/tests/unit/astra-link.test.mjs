import test from "node:test";
import assert from "node:assert/strict";
import {Sensors,sensorLink,trainerReports} from "../../../fitness/ride-recorder.js";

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

async function turbo({ftmsPower=false,cps=true}={}){
  const sensors=new Sensors({requestDevice:async options=>{
    assert.deepEqual(options.filters,[{services:[0x1826]}]);
    assert.deepEqual(options.optionalServices,[0x1818]);
    return device;
  }},true);
  const device=Object.assign(new EventTarget(),{id:"turbo"}),bike=new EventTarget(),meter=new EventTarget();
  let subscriptions=0,probes=0;
  bike.startNotifications=async()=>{};
  meter.startNotifications=async()=>{subscriptions++;};
  device.gatt={
    connected:true,async connect(){return this;},disconnect(){this.connected=false;},
    async getPrimaryService(service){
      if(service===0x1818){
        probes++;
        if(!cps)throw new DOMException("Original grant only","SecurityError");
        return {async getCharacteristic(id){assert.equal(id,0x2a63);return meter;}};
      }
      return {async getCharacteristic(id){
        if(id===0x2ad2)return bike;
        if(id===0x2acc)return {async readValue(){return bytes(0,ftmsPower?64:0,0,0,0,0,0,0);}};
        throw Error("No resistance control");
      }};
    }
  };
  await sensors.pair("trainer",assert.fail,assert.fail);
  const item=sensors.devices.get("trainer"),start=item.connectedAt;
  const emit=(ch,ms,...packet)=>{
    ch.value=bytes(...packet);
    ch.dispatchEvent(Object.assign(new Event("characteristicvaluechanged"),{astraCapturedAt:start+ms}));
  };
  return {sensors,item,start,emit,bike,meter,probes:()=>probes,subscriptions:()=>subscriptions};
}

test("An FTMS trainer signals built-in power without a target-setting profile, picker or second subscription",async()=>{
  const {sensors,item,start,emit,bike,probes}=await turbo({ftmsPower:true});
  assert.equal(item.supportsPower,true);
  assert.equal(item.control,null);
  assert.equal(sensors.metrics(start).pwr,null,"Capability alone is not a measurement");
  emit(bike,10,65,0,0,0);
  await sensors.checkTrainerPower(start+600);
  assert.equal(sensors.metrics(start+600).pwr,0);
  await sensors.checkTrainerPower(start+8000);
  assert.equal(probes(),0,"A loss of known FTMS power must not start a duplicate meter subscription");
  assert.equal(sensors.devices.size,1);
  sensors.close();
});

test("A turbo with only CPS watts fills one trainer stream and never covers up a control dropout",async()=>{
  const {sensors,item,start,emit,bike,meter,subscriptions}=await turbo();
  emit(bike,1,0,0,0,0);
  await sensors.checkTrainerPower(start+600);
  await sensors.checkTrainerPower(start+1200);
  assert.equal(subscriptions(),1);
  assert.equal(item.supportsPower,true);
  emit(meter,1300,0,0,216,0);
  assert.equal(sensors.metrics(start+1500).pwr,216);
  assert.equal(sensors.powerWindow(start+1300,start+1500).watts,216);
  emit(bike,1501,65,0,0,0);
  emit(meter,1600,0,0,230,0);
  assert.equal(sensors.metrics(start+1600).pwr,0,"No duplicate or double-counted watts");
  emit(meter,12000,0,0,210,0);
  assert.equal(item.received,start+1501,"Only trainer FTMS messages can keep control alive");
  assert.equal(trainerReports(item,start+12010).fresh,false,"Devices must show a stale trainer even as the meter reports watts");
  assert.equal(sensorLink("trainer",item,start+12010),"live","The rider can still use the built-in meter");
  sensors.devices.set("power",{values:{pwr:{n:190,now:start+12000}}});
  assert.equal(sensors.metrics(start+12001).pwr,190,"A separate meter has priority");
  sensors.devices.delete("power");
  assert.equal(sensors.metrics(start+12002).pwr,210);
  sensors.remove("trainer");
  emit(meter,13000,0,0,240,0);
  assert.equal(item.values.pwr.n,210,"Departed trainer cannot update the ride");
  assert.equal(sensors.metrics(start+13000).pwr,null);
});

test("Older grants and speed-only trainers keep working without claiming to be a power meter",async()=>{
  const {sensors,item,start,emit,bike,probes}=await turbo({cps:false});
  await sensors.checkTrainerPower(start+600);
  await sensors.checkTrainerPower(start+1200);
  assert.equal(probes(),1);
  assert.equal(item.supportsPower,false);
  emit(bike,1500,0,0,16,14);
  assert.equal(sensors.metrics(start+1600).spd,10);
  assert.equal(sensors.metrics(start+1600).pwr,null);
  sensors.close();
});
