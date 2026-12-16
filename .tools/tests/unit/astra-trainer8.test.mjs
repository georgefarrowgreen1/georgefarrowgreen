import test from "node:test";
import assert from "node:assert/strict";
import {Sensors,trainerDetails} from "../../../fitness/ride-recorder.js";

const view=(...bytes)=>new DataView(Uint8Array.from(bytes).buffer);
const word=n=>[n&255,n>>8&255];

// A local FTMS bike. Control writes and power reports have independent clocks.
async function bike(t,flags=0x200c){
  let now=0;
  t.mock.method(performance,"now",()=>now);
  const writes=[],alerts=[];
  const device=new EventTarget();
  const notify=(channel,...bytes)=>{
    channel.value=view(...bytes);
    channel.dispatchEvent(new Event("characteristicvaluechanged"));
  };
  const data=new EventTarget(),point=new EventTarget();
  data.startNotifications=point.startNotifications=async()=>{};
  point.writeValueWithResponse=async bytes=>{
    writes.push([...bytes]);
    now+=80;
    notify(point,128,bytes[0],1);
  };
  device.gatt={connected:true,disconnect(){},async connect(){return this;},async getPrimaryService(){return this;},
    async getCharacteristic(uuid){
      if(uuid===0x2ad2)return data;
      if(uuid===0x2ad9)return point;
      if(uuid===0x2ada)throw Error("No machine status");
      return {readValue:async()=>uuid===0x2acc?view(0,0,0,0,...word(flags),0,0):
        uuid===0x2ad8?view(...word(-12),...word(2500),...word(5)):
        view(...word(-15),...word(84),...word(5))};
    }};
  const sensors=new Sensors({requestDevice:async()=>device});
  t.after(()=>sensors.close());
  await sensors.pair("trainer",assert.fail,msg=>alerts.push(msg));
  const item=sensors.devices.get("trainer");
  const emit=(ms,...bytes)=>{now=ms;notify(data,...bytes);};
  const watts=(ms,w)=>emit(ms,65,0,...word(w));
  return {item,sensors,writes,alerts,emit,watts,control:item.control,details:()=>trainerDetails(item,now).join("\n")};
}

test("Pairing shows usable limits without requesting control or testing resistance",async t=>{
  const b=await bike(t);
  assert.match(b.details(),/ERG · 3–1998 W in 5 W steps/);
  assert.match(b.details(),/Resistance · -1.5–8 in steps of 0.5/);
  assert.match(b.details(),/Astra sends −8% to \+10%/);
  assert.doesNotMatch(b.details(),/Hz|Control reply/);
  assert.deepEqual(b.writes,[]);
});

test("Power report rate excludes split, duplicated, truncated and stale packets as well as a separate meter",async t=>{
  const b=await bike(t,0),meter={values:{}};
  for(let i=0;i<=12;i++){
    const ms=i*250;
    b.watts(ms,0);
    b.watts(ms,0);
    b.emit(ms+50,1,2,145);
    b.emit(ms+80,65,0,100);
    b.emit(ms+100,0,0,10,0);
    b.sensors.read(meter,"power",view(0,0,10,0),ms+130);
  }
  assert.match(b.details(),/Trainer power · ~4.0 Hz/);
  assert.match(b.details(),/Ride data only/);
  b.emit(7000,1,2,145);
  b.emit(7100,1,2,145);
  assert.match(b.details(),/Ride data stopped/);
  assert.doesNotMatch(b.details(),/Hz/);
  b.emit(8000,5,0,120,0);
  assert.match(b.details(),/Measuring/);
  for(let i=1;i<=5;i++)b.emit(8000+i*1000,5,0,120,0);
  assert.match(b.details(),/Ride data · ~1.0 Hz · Short surges/);
  assert.match(b.details(),/Trainer power stopped/);
  b.watts(13100,0);
  assert.doesNotMatch(b.details(),/Trainer power stopped|Hz/);
  assert.deepEqual(b.writes,[]);
});

test("Normal ERG rises and falls bound observed response and smoothing independently of control replies",async t=>{
  for(const [from,to] of [[103,203],[203,103]])await t.test(from+" to "+to+" W",async t=>{
    const b=await bike(t),c=b.control;
    b.watts(0,from);
    await c.begin({reading:()=>b.item.received});
    await c.set("erg",from);
    for(let i=1;i<=4;i++)b.watts(i*300,from);
    await c.set("erg",to);
    assert.match(b.details(),/Control reply · ~80 ms/);
    assert.equal(c.transition,undefined);
    for(const [i,f] of [.01,.11,.4,.6,.95,1].entries())b.watts(1400+200*i,from+Math.round(f*(to-from)));
    assert.deepEqual(c.transition,{response:[800,1000],smoothing:[400,800]});
    await c.stop(true);
    assert.match(b.details(),/90% response in 0.8–1 s/);
    assert.match(b.details(),/Estimated smoothing · 0.4–0.8 s/);
    assert.deepEqual(b.writes.map(bytes=>bytes[0]),[0,7,5,5,8]);
    assert.deepEqual(b.alerts,[]);
  });
});

test("An interrupted, noisy or too small ERG change cannot produce a timing estimate",async t=>{
  for(const reason of ["stop","gap","small","coast","reversal","spike"])await t.test(reason,async t=>{
    const b=await bike(t),c=b.control;
    await c.begin();
    await c.set("erg",103);
    for(let i=1;i<=4;i++)b.watts(i*300,103);
    const target=reason==="small"?113:203;
    await c.set("erg",target);
    if(reason==="stop")await c.stop(true);
    if(reason==="coast")b.watts(1400,0);
    if(reason==="reversal"){b.watts(1400,170);b.watts(1600,110);}
    if(reason==="spike")b.watts(1400,300);
    const at=reason==="gap"?3300:1800;
    b.watts(at,target);b.watts(at+200,target);
    assert.equal(c.transition,undefined);
    assert.doesNotMatch(b.details(),/Estimated smoothing/);
  });
});
