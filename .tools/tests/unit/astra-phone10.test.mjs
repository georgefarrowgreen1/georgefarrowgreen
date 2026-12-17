import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {rideScreen,packScreen,shareScreen} from "../../../fitness/astra-club.js";
import {spawn} from "../../../fitness/alpine-course.js";
import {phoneGear} from "../../../fitness/ride-recorder.js";
import {companion} from "../../../functions/_astra-companion.js";

test("A phone can shift only one step in live, owned terrain mode",()=>{
  const good={ranges:{terrain:true},active:true,owned:true,fresh:()=>true};
  const cmd={gear:6,delta:1};
  assert.equal(phoneGear("terrain",0,6,good,cmd),7);
  for(const arg of [{owned:false},{active:false},{waiting:true},{mode:"erg"},{fresh:()=>false}])
    assert.equal(phoneGear("terrain",0,6,{...good,...arg},cmd),null);
  for(const mode of ["level","erg","free"])assert.equal(phoneGear(mode,0,6,good,cmd),null);
  assert.equal(phoneGear("terrain",1,6,good,cmd),null);
  assert.equal(phoneGear("terrain",0,7,good,cmd),null);
  assert.equal(phoneGear("terrain",0,6,good,{gear:6,delta:2}),null);
});
test("Companion gear changes expire on stale data, lost consent or manual shifts",async t=>{
  const {env,sql}=await fixture();t.after(()=>sql.close());
  const send=(b,who="alex-internal")=>astra(env,who,{op:"companion",...b});
  const data=(gear=6,shifting=true)=>rideScreen({...spawn("free"),speed:10,metres:150,seconds:18,virtualGear:gear},
    {pwr:130},{mode:"solo",turns:true,shifting});
  const {id}=await send({action:"open",data:data(6,false)});
  const req={action:"command",id,kind:"shift",gear:6,delta:1};
  const publish=(d,ack=0)=>send({id,action:"update",data:d,ack});
  await assert.rejects(send(req),{status:409});
  await publish(data());
  await assert.rejects(send(req,"maya-internal"),{status:409});
  await assert.rejects(send({...req,gear:7}),{status:409});
  for(const delta of [2,-2,0,1.5,"1"])await assert.rejects(send({...req,delta}),{status:400});
  const {seq}=await send(req);
  assert.deepEqual((await publish(data())).command,{kind:"shift",gear:6,delta:1});
  const sent=sql.prepare("SELECT sent FROM fs_astra_display").get().sent;
  const queued=await companion(env.DB,"alex-internal",{action:"update",id,data:data()},sent+2100);
  assert.equal(queued.shiftAgeMs,2100);
  assert.equal((await publish(data(7),seq)).command,null);
  assert.equal((await send({action:"read"})).ack,seq);
  for(const next of [data(6,false),data(5)]){
    await publish(data());const {seq}=await send(req);
    assert.equal((await publish(next)).command,null);
    assert.equal((await send({action:"read"})).expired,seq);
  }
  await publish(data());
  await send(req);
  const expired=await companion(env.DB,"alex-internal",{action:"update",id,data:data()},Date.now()+2300);
  assert.equal(expired.command,null);
});
test("A shift cannot outlive its queue deadline or retry when the trainer becomes available again",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  let now=0;
  t.mock.method(performance,"now",()=>now);
  for(const [age,accepted,expected] of [[2100,true,0],[2099,true,1],[undefined,true,1],[30,false,1]]){
    const frames=[];
    let attempts=0;
    const stop=shareScreen(async (op,q)=>{
      if(q.action==="open")return {id:"ride"};
      if(q.action==="update"){
        frames.push(q.ack);now+=100;
        return {seq:1,command:{kind:"shift",gear:6,delta:1},shiftAgeMs:age};
      }
      return {};
    },()=>true,()=>({gear:6,shifting:true}),()=>{attempts++;return accepted||attempts>1;},()=>{});
    await Promise.resolve();
    for(let i=0;i<3;i++){t.mock.timers.tick(1150);await Promise.resolve();}
    stop();
    assert.equal(attempts,expected);
    assert.equal(frames.at(-1),accepted&&expected?1:0);
  }
});
test("Numbered race sectors keep the existing Companion vocabulary",()=>{
  for(const kind of ["Sprint","KOM"]){
    const st={metres:121,attempt:{valid:true,length:5000,gates:[{name:kind+" 2",from:200,to:400}]}};
    assert.deepEqual(packScreen(st,"race").gate,{kind,active:false,metres:79});
  }
});
