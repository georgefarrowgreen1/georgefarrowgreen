import test from "node:test";
import assert from "node:assert/strict";
import {rideAnalysis,analysisPanel} from "../../../fitness/astra-racing.js";
import {rideScreen,wheelAlerts} from "../../../fitness/astra-club.js";
import {spawn} from "../../../fitness/alpine-course.js";
import {newRide,appendSample,asActivity} from "../../../fitness/ride-recorder.js";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";

const rider=()=>({...spawn("lake"),s:300,metres:100,speed:9,seconds:0});
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+" vs "+b);
function session(ride,sim=false){
  const record=rideAnalysis(ride,250,sim);
  const st=ride.world??=rider();
  return (count,watts,dt=.1)=>{
    for(let i=0;i<count;i++){st.seconds+=dt;record(st,dt,watts);}
  };
}

test("Draft totals require motion and exclude unrelated roads, ghosts and time trials",()=>{
  const ride={},record=rideAnalysis(ride,250,false),st={...rider(),draft:.24,draftWatts:61};
  const lead={...st,s:303},tail={...st,s:278};
  for(let i=0;i<50;i++)record(st,.1,150,[lead,tail]);
  st.draft=0;
  record(st,.4,150,[lead]);
  record(st,.2,150,[tail]);
  record(st,.3,150,[{...lead,dir:-1},{...lead,s:333},{...tail,ghost:true},{...tail,speed:0}]);
  record({...st,draft:.2,tt:true},.1,150,[lead]);
  record({...st,draft:.2,speed:0},.2,150,[lead]);
  const a=ride.analysis;
  close(a.moving,6);close(a.shelter,5);close(a.saved,305);
  close(a.middle,5);close(a.front,.2);close(a.back,.4);
});

test("Five-second peaks use integrated watts at uneven cadence, one per surge and three at most",()=>{
  const ride={},tick=session(ride);
  for(let i=0;i<25;i++){tick(1,200,.05);tick(1,400,.15);}
  assert.equal(ride.analysis.attacks[0].watts,350);
  tick(60,450);
  assert.equal(ride.analysis.attacks.length,1);
  close(ride.analysis.attacks[0].at,5);
  for(const p of [300,2000,520,280]){tick(160,100);tick(50,p);}
  assert.deepEqual(ride.analysis.attacks.map(p=>p.watts),[2000,520,450]);
  assert(ride.analysis.attacks.every(p=>p.sim===false));
});

test("Pause, missing readings and long gaps all reset a partial attack. Recovery keeps completed efforts local",()=>{
  let ride=newRide(true,123456);
  session(ride)(30,600);
  ride=structuredClone(ride);
  const tick=session(ride);
  tick(30,600);tick(1,null);tick(30,600);tick(1,900,6);tick(30,600);
  assert.deepEqual(ride.analysis.attacks,[]);
  assert.equal(analysisPanel(ride.analysis),undefined);
  tick(20,600);
  ride=structuredClone(ride);
  session(ride,true)(50,300);
  assert.deepEqual(ride.analysis.attacks.map(({watts,sim})=>[watts,sim]),[[600,false],[300,true]]);
  appendSample(ride,0,{});appendSample(ride,1,{});
  const activity=asActivity(ride,"Local ride");
  assert(!Object.hasOwn(activity,"analysis"));
  assert.equal(activity.s.pwr,null);
});

test("A connection gap is counted once. Initial join, HTTP fallback and recorder resume are excluded",()=>{
  const ride={},st=rider();
  let record=rideAnalysis(ride,250,false);
  const tick=(transport,rtt,fresh=false)=>record(st,.2,0,[],{transport,rtt},{fresh,reply:46.3,rate:4});
  tick("connecting");tick("offline");tick("live",20,true);tick("fallback",80,true);
  tick("offline");tick("offline");tick("live",20,true);
  record=rideAnalysis(ride,250,false);
  tick("connecting");tick("offline");
  const {link,trainer}=ride.analysis;
  assert.equal(link.lost,1);close(link.offline,.4);close(link.rtt/link.samples,40);
  assert.deepEqual(trainer,{lost:1,reply:46,rate:4});
});

test("Wheel vibration ignores stale readings, repeated frames and oscillation near a gap",()=>{
  const alert=wheelAlerts(),gap={social:true,wheelGap:true},ok={social:true};
  assert.equal(alert(1,gap,3000,0),undefined);
  assert.equal(alert(1,{wheelGap:true},5,100),undefined);
  assert.deepEqual(alert(1,gap,5,200),[140,80,140]);
  assert.equal(alert(1,ok,2600,500),undefined);
  assert.equal(alert(1,gap,5,20000),undefined);
  alert(1,ok,5,21000);
  assert.deepEqual(alert(1,gap,5,22000),[140,80,140]);
  alert(1,ok,5,23000);
  assert.equal(alert(1,gap,5,24000),undefined);
});

test("Only the rider's active group display can receive gap warnings or send a hand signal",async t=>{
  const {env,sql}=await fixture();t.after(()=>sql.close());
  const call=(action,extra={},owner="alex-internal")=>astra(env,owner,{op:"companion",action,...extra});
  const frame=social=>rideScreen(rider(),{pwr:180},{turns:true,sim:false,social,wheelGap:true});
  assert(!("wheelGap" in frame(false)));
  const {id}=await call("open",{data:{...frame(false),wheelGap:true}});
  assert(!("wheelGap" in (await call("read")).data));
  await assert.rejects(call("command",{id,kind:"left"}));
  const data=frame(true);
  await call("update",{id,data});
  assert.equal((await call("read")).data.wheelGap,true);
  await assert.rejects(call("command",{id,kind:"slow"},"maya-internal"));
  await assert.rejects(call("command",{id,kind:"other"}));
  for(const kind of ["left","right","hazard","slow"]){
    const {seq}=await call("command",{id,kind});
    assert.deepEqual((await call("update",{id,data})).command,{kind});
    await call("update",{id,data,ack:seq});
  }
});
