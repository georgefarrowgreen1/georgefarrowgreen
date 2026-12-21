// Web Bluetooth's connect() can wait for ever, and its refusals to scan look
// like a closed chooser. What the recorder's device code does about both.
import test from "node:test";
import assert from "node:assert/strict";
import {Sensors,reach,connectWithin,pairFailure,openZwiftShifter,RX_CHAR,RIDE_ON} from "../../../fitness/ride-recorder.js";

const bytes=(...values)=>new DataView(Uint8Array.from(values).buffer);
const turn=()=>new Promise(done=>setImmediate(done));

// A sensor as Web Bluetooth hands it over. connect() stays pending until
// answer() is called, as it does for a strap that is asleep or out of range.
function sensor(id="strap"){
  const device=Object.assign(new EventTarget(),{id,name:"Test "+id}),ch=new EventTarget();
  const radio={connects:0,hangs:0,answer:null,ch};
  ch.startNotifications=async()=>{};
  device.gatt={
    connected:false,
    connect(){
      radio.connects++;
      return new Promise((resolve,reject)=>{
        radio.answer=()=>{this.connected=true;resolve(this);};
        radio.fail=error=>reject(error);
      });
    },
    async getPrimaryService(){return this;},
    async getCharacteristic(){return ch;},
    disconnect(){radio.hangs++;this.connected=false;}
  };
  return {device,radio};
}

test("A sensor that never answers gives up at the deadline and frees the pairing slot",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const {device,radio}=sensor();
  const sensors=new Sensors({requestDevice:async()=>device},true);
  const pairing=sensors.pair("heart",assert.fail,assert.fail);
  const failed=assert.rejects(pairing,{name:"TimeoutError"});
  await turn();
  assert.equal(radio.connects,1);
  assert(sensors.pending.has("heart"),"Still trying before the deadline");
  t.mock.timers.tick(connectWithin-1);
  await turn();
  assert(sensors.pending.has("heart"));
  t.mock.timers.tick(1);
  await failed;
  assert.equal(sensors.pending.size,0,"Nothing else waits behind a sensor that is asleep");
  assert.equal(sensors.reaching.size,0);
  assert(radio.hangs>=1,"Only disconnect() ends a Web Bluetooth connection attempt");
  assert.equal(sensors.devices.size,0);
  // Chrome keeps its own request waiting whatever the page does. The next
  // try takes that one up, and the try that gave up must not hang up on it.
  const again=sensors.pair("heart",assert.fail,assert.fail);
  await turn();
  assert.equal(radio.connects,1,"One request to the browser, however many tries");
  const hangs=radio.hangs;
  radio.answer();
  await again;
  assert.equal(radio.hangs,hangs);
  assert.equal(device.gatt.connected,true);
  assert.equal(sensors.devices.get("heart").device,device);
  sensors.close();
});

test("Stopping a retry ends the attempt at once, and a late answer cannot leave the link up",async()=>{
  const {device,radio}=sensor();
  const sensors=new Sensors({requestDevice:assert.fail},true);
  const pairing=sensors.pair("heart",assert.fail,assert.fail,device.id,device);
  const failed=assert.rejects(pairing,{name:"AbortError"});
  await turn();
  sensors.cancel("heart");
  await failed;
  assert.equal(sensors.pending.size,0);
  const hangs=radio.hangs;
  radio.answer();
  await turn();
  assert.equal(device.gatt.connected,false,"An abandoned attempt must not hold the sensor");
  assert(radio.hangs>hangs);
  sensors.cancel("heart"); // nothing in flight: nothing to end
  // The sensor dropped and answered: a later try asks the browser afresh.
  const again=sensors.pair("heart",assert.fail,assert.fail,device.id,device);
  await turn();
  assert.equal(radio.connects,2);
  radio.answer();
  await again;
  assert.equal(device.gatt.connected,true);
  sensors.close();
});

test("Closing the recorder ends every attempt in flight",async()=>{
  const {device,radio}=sensor("meter");
  const sensors=new Sensors({requestDevice:async()=>device},true);
  const failed=assert.rejects(sensors.pair("power",assert.fail,assert.fail),{name:"AbortError"});
  await turn();
  sensors.close();
  await failed;
  assert(radio.hangs>=1);
  assert.equal(sensors.pending.size,0);
});

test("Giving up one role leaves a link that another role is using",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  // One trainer, paired as the trainer and then chosen again as the power meter.
  const {device,radio}=sensor("turbo");
  device.gatt.getCharacteristic=async id=>{
    if(id===0x2ad2||id===0x2a63)return radio.ch;
    throw new DOMException("Data only","NotFoundError");
  };
  const sensors=new Sensors({requestDevice:async()=>device},true);
  const first=sensors.pair("trainer",assert.fail,assert.fail);
  await turn();
  radio.answer();
  await first;
  const hangs=radio.hangs;
  const second=assert.rejects(sensors.pair("power",assert.fail,assert.fail),{name:"TimeoutError"});
  await turn();
  t.mock.timers.tick(connectWithin);
  await second;
  assert.equal(radio.hangs,hangs,"The trainer's own link stays up");
  assert.equal(device.gatt.connected,true);
  assert(sensors.devices.has("trainer"));
  sensors.close();
});

test("A connection the browser refuses fails as it did, with no timer left behind",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const {device,radio}=sensor();
  const attempt=reach(device);
  radio.fail(new DOMException("Out of range","NetworkError"));
  await assert.rejects(attempt.server,{name:"NetworkError"});
  const hangs=radio.hangs;
  t.mock.timers.tick(connectWithin*2);
  attempt.drop(Error("late"));
  assert.equal(radio.hangs,hangs,"A settled attempt has nothing left to end");
});

// A Zwift controller, with the properties its handshake characteristic states.
function controller(properties){
  const {device,radio}=sensor("click");
  const writes=[];
  const rx={writeValueWithoutResponse:async b=>writes.push(["quiet",...b]),writeValueWithResponse:async b=>writes.push(["acknowledged",...b])};
  if(properties)rx.properties=properties;
  const notify={addEventListener(){},removeEventListener(){},startNotifications:async()=>{}};
  device.gatt.getPrimaryService=async()=>({getCharacteristic:async id=>id===RX_CHAR?rx:notify});
  return {device,radio,writes};
}

test("A controller that fell asleep in the chooser cannot hold Pairing… for ever",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  const {device,radio}=controller();
  const failed=assert.rejects(openZwiftShifter({requestDevice:async()=>device}),/controller did not answer/);
  await turn();
  t.mock.timers.tick(connectWithin);
  await failed;
  assert(radio.hangs>=1);
});

test("RideOn goes out the way the controller takes it, as the Mac host chooses",async()=>{
  for(const [properties,kind] of [[undefined,"quiet"],[{write:true,writeWithoutResponse:true},"quiet"],
    [{write:false,writeWithoutResponse:false},"quiet"],[{write:true,writeWithoutResponse:false},"acknowledged"]]){
    const {device,radio,writes}=controller(properties);
    const opening=openZwiftShifter({requestDevice:async()=>device});
    await turn();
    radio.answer();
    await opening;
    assert.deepEqual(writes,[[kind,...RIDE_ON]],JSON.stringify(properties));
  }
});

test("Only closing the chooser is silent: a browser that cannot scan, or a device without the profile, is named",async()=>{
  const asked=(message,name="NotFoundError")=>Object.assign(new DOMException(message,name),{asked:true});
  assert.equal(pairFailure(asked("User cancelled the requestDevice() chooser.")),"");
  for(const refusal of ["Bluetooth adapter not available.","Web Bluetooth API globally disabled.","Bluetooth permission has been blocked."])
    assert.match(pairFailure(asked(refusal)),/Bluetooth is off or blocked/);
  // The trainer chooser also lists treadmills and rowers: FTMS, with no indoor bike data.
  assert.match(pairFailure(new DOMException("No Characteristics matching UUID 00002ad2 found.","NotFoundError")),/^Couldn’t pair\. Wake the sensor/);
  assert.match(pairFailure(new DOMException("The sensor did not answer.","TimeoutError")),/^Couldn’t pair\. Wake the sensor/);
  assert.match(pairFailure(asked("Must be handling a user gesture.","SecurityError")),/^Couldn’t pair\./);
  assert.equal(pairFailure(Error("anything"),{remembered:true,name:"Heart rate"}),"Heart rate unavailable. Wake the sensor or pair again.");
  // The Mac host's own words are shown as they are.
  assert.equal(pairFailure(Error("Turn Bluetooth on in System Settings, then pair again."),{mac:true}),"Turn Bluetooth on in System Settings, then pair again.");
  assert.match(pairFailure(null,{mac:true}),/System Settings/);
  // A controller: this app's wording as it is, never the browser's.
  assert.equal(pairFailure(Error("That controller is already paired. Wake the other one and choose it."),{controller:true}),
    "That controller is already paired. Wake the other one and choose it.");
  assert.match(pairFailure(new DOMException("GATT Server is disconnected. Cannot retrieve services.","NetworkError"),{controller:true}),/^Couldn’t pair the controller/);
  assert.equal(pairFailure(asked("User cancelled the requestDevice() chooser."),{controller:true}),"");
});

test("The browser's refusal is told apart from a sensor without the profile",async()=>{
  const sensors=new Sensors({requestDevice:async()=>{throw new DOMException("Bluetooth adapter not available.","NotFoundError");}},true);
  const refused=await sensors.pair("trainer",assert.fail,assert.fail).catch(e=>e);
  assert.match(pairFailure(refused),/Bluetooth is off or blocked/);
  assert.equal(sensors.pending.size,0);
  // An FTMS treadmill: it is offered in the trainer chooser, and has no Indoor Bike Data.
  const {device,radio}=sensor("treadmill");
  device.gatt.getCharacteristic=async()=>{throw new DOMException("No Characteristics matching UUID found in Service.","NotFoundError");};
  const other=new Sensors({requestDevice:async()=>device},true);
  const pairing=other.pair("trainer",assert.fail,assert.fail).catch(e=>e);
  await turn();
  radio.answer();
  const missing=await pairing;
  assert.equal(missing.name,"NotFoundError");
  assert.match(pairFailure(missing),/^Couldn’t pair\. Wake the sensor/,"No longer silent");
  assert.equal(device.gatt.connected,false);
});

test("An in-range sensor still reads through the same pairing",async()=>{
  const {device,radio}=sensor();
  const sensors=new Sensors({requestDevice:async()=>device},true);
  const pairing=sensors.pair("heart",assert.fail,assert.fail);
  await turn();
  radio.answer();
  await pairing;
  const item=sensors.devices.get("heart");
  radio.ch.value=bytes(0,151);
  radio.ch.dispatchEvent(Object.assign(new Event("characteristicvaluechanged"),{astraCapturedAt:item.connectedAt+10}));
  assert.equal(sensors.metrics(item.connectedAt+20).hr,151);
  assert.equal(sensors.reaching.size,0);
  sensors.close();
});
