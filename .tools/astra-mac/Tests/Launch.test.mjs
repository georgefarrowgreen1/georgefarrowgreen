import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {test} from "node:test";
import {openDestination,passport,permitsPersonal} from "../Web/launch.js";
import {installMetal,metalPacket} from "../Web/metal.js";
import {installRelay} from "../Web/relay.js";
import {spawn,travel,installCourse,roads,IMPORTED} from "../../../fitness/alpine-course.js";
import {itinerary} from "../../../fitness/astra-journeys.js";

test("Mac sign-in and QR rendering do not require a Metal device",async()=>{
  const [home,access]=await Promise.all(["Home","Access"].map(name=>
    readFile(new URL("../Sources/Astra/"+name+".swift",import.meta.url),"utf8")));
  for(const source of [home,access]){
    assert.doesNotMatch(source,/\bCanvas\s*[{(]|\.drawingGroup\s*\(|\bMTLCreateSystemDefaultDevice\s*\(/);
  }
  assert.match(access,/CIContext\(options:\[\s*\.useSoftwareRenderer:\s*true\s*\]\)/);
  assert.match(access,/paused:\s*still\s*\|\|\s*phase\s*!=\s*\.active/);
});

test("Personal Mac sessions allow only directions, readings and route handoff",()=>{
  const request=(op,action,kind)=>permitsPersonal("/api/fitness/astra",{method:"POST",body:JSON.stringify({op,action,kind})});
  for(const op of ["handoff","companion"])assert(request(op,"read"));
  for(const kind of ["turn","earth"])assert(request("companion","command",kind));
  for(const kind of ["trainer","shift",null])assert(!request("companion","command",kind));
  for(const op of ["friends","events","setup","qr-start","trust"])assert(!request(op,"read"));
  assert(!permitsPersonal("/api/fitness/astra-licence",{method:"POST",body:"{}"}));
  assert(!permitsPersonal("/api/fitness/astra",{method:"POST",body:"{"}));
});

test("Native readiness and handoff target setup without auto-starting a ride",()=>{
  const actions=[],details={querySelector:()=>null,scrollIntoView(){}};
  const dialog={querySelector:key=>key===".as-ready details"?details:{click:()=>actions.push(key)}};
  openDestination(dialog,"ride",false,"checks");
  openDestination(dialog,"ride",true,"handoff");
  assert.equal(details.open,true);
  assert.deepEqual(actions,['.as-nav button[aria-controls="as-Devices"]','.as-nav button[aria-controls="as-Ride"]','button[aria-label="Route handoff"]']);
});

test("The Mac host reads the relay page result instead of a Void JavaScript call",async()=>{
  const host=await readFile(new URL("../Sources/Astra/Host.swift",import.meta.url),"utf8");
  assert.match(host,/return window\.astraRelayEvent\?\.\(packet\)/);
  assert.match(host,/\(value as\? Bool\) == true/);
  assert.doesNotMatch(host,/try\? await self\.game\.callAsyncJavaScript/);
});

test("The Mac ride stream is owner-bound and will not queue poses, pass oversized frames or revive a closed ride",async()=>{
  const calls=[],events=[],host={},token="0123456789abcdef".repeat(6);
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  let owner="alex",release;
  const stop=installRelay(async(action,args)=>{
    assert.equal(action,"relay");
    calls.push(args);
    if(args.op==="send")return new Promise(resolve=>{release=resolve;});
    return true;
  },id=>id===owner,host);
  assert.throws(()=>host.astraRelay("maya",token));
  assert.throws(()=>host.astraRelay("alex",token.toUpperCase()));
  assert.equal(calls.length,0);
  const open=()=>{
    const socket=host.astraRelay(owner,token),start=calls.at(-1);
    assert.deepEqual(start,{op:"open",id:start.id,owner,token});
    assert.match(start.id,/^[0-9a-f]{32}$/);
    const emit=(type,data)=>host.astraRelayEvent({id:start.id,type,data});
    socket.onopen=()=>events.push("open");
    socket.onerror=()=>events.push("error");
    socket.onclose=()=>events.push("close");
    socket.onmessage=({data})=>events.push(data);
    assert.equal(socket.readyState,0);
    assert.throws(()=>socket.send("early"));
    assert.equal(emit("open"),true);
    assert.equal(socket.protocol,"astra-v1");
    assert.equal(socket.readyState,1);
    return {socket,emit};
  };
  const a=open();
  assert.throws(()=>a.socket.send("é".repeat(129)));
  a.socket.send("é".repeat(128));
  a.socket.send("skip");
  assert.equal(a.socket.bufferedAmount,256);
  assert.equal(calls.length,2);
  assert.equal("token" in calls[1],false);
  release(true);await tick();
  assert.equal(a.socket.bufferedAmount,0);
  a.socket.send("next");
  a.emit("message","pose");
  a.socket.close();
  assert.equal(a.socket.readyState,2);
  const b=open();
  release(false);await tick();
  assert.equal(a.socket.readyState,3);
  assert.equal(a.emit("message","late"),false);
  assert.equal(b.emit("message","é".repeat(256)),true);
  assert.equal(b.emit("message","é".repeat(257)),false);
  await tick();
  assert.deepEqual(events,["open","pose","open","close","é".repeat(256),"error","close"]);
  const c=open();
  owner="maya";
  assert.equal(c.emit("message","previous rider"),false);
  await tick();
  const d=open();
  stop();stop();await tick();
  assert.equal(d.emit("message","asleep"),false);
  assert.deepEqual(events.slice(-4),["open","close","open","close"]);
});

test("Mac stream reports rejected handshakes and ignores old grants resolving after sleep",async()=>{
  const target={},grants=[],events=[];
  const stop=installRelay(async(_,args)=>args.op==="open"?
    new Promise(resolve=>grants.push(resolve)):true,()=>true,target);
  const first=target.astraRelay("test","a".repeat(96));
  first.onclose=()=>events.push("stopped");
  stop();
  const second=target.astraRelay("test","b".repeat(96));
  second.onerror=()=>events.push("rejected");
  second.onclose=()=>events.push("closed");
  grants[0](true);
  grants[1](false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(events,["stopped","rejected","closed"]);
  assert.equal(second.readyState,3);
});

test("Astra home opens only requested ride sections, preserving recovery and offline privacy",()=>{
  const called=[];
  const target=name=>({textContent:name,dataset:{astraDeck:name},isConnected:true,
    getAttribute:()=>null,click(){called.push(name);},focus(){},scrollIntoView(){}});
  const elements={
    ".ax-deck":{},
    'button[data-expedition="grand"]':target("Grand Crossing"),
    '.as-nav button[aria-controls="as-Garage"]':target("Garage"),
    "button.as-explore-earth":target("Earth"),
    ".ae-region select":target("Region")
  };
  const dialog={querySelector:q=>elements[q],querySelectorAll:()=>["Grand Tour","Events","Passport"].map(target)};
  for(const dest of ["ride","race","progress","explore","garage","clubhouse","unexpected"])openDestination(dialog,dest,false);
  openDestination(dialog,"clubhouse",true);
  openDestination(dialog,"crossing",true);
  elements['button[data-expedition="grand"]'].disabled=true;
  openDestination(dialog,"crossing",false);
  delete elements[".ax-deck"];
  openDestination(dialog,"race",false);
  elements['button[data-expedition="grand"]'].disabled=false;
  openDestination(dialog,"crossing",false);
  assert.deepEqual(called,["Grand Tour","Passport","Earth","Garage","Events","Grand Crossing"]);
  assert.deepEqual(passport({rides:3,distance:160934.4,peaks:["a","b"],club:{name:"private"}},true),
    {rides:3,distance:100,peaks:2,imperial:true});
  assert.deepEqual(passport(null),{rides:0,distance:0,peaks:0,imperial:false});
});

test("Expedition progress uses the shared itinerary and passes only aggregate numbers to Mac home",()=>{
  const {stages,total}=itinerary({},"grand"),n=stages.length;
  const snapshot=grand=>passport({journeys:{grand},name:"private"});
  const start={route:stages[1].id,progress:stages[1].length*.25};
  const percent=Math.floor(100*(stages[0].length+start.progress)/total);
  assert.deepEqual(snapshot(start),{rides:0,distance:0,peaks:0,imperial:false,crossing:[1,n,percent]});
  assert.deepEqual(snapshot({route:"private",progress:1e13}).crossing,[0,n,0]);
  assert.deepEqual(snapshot({done:true}).crossing,[n,n,100]);
});

test("Local chase packets retain animated poses and respect the selected junction",()=>{
  const start={...spawn("free"),metres:4620,pose:{angle:2,spin:4,stand:0.5,tuck:0.1,line:1.55},outfit:[2,3,2,3,4]};
  const riders=Array.from({length:20},(_,i)=>({...travel({...start},i*2+3),label:"private"}));
  const packet=metalPacket(start,riders,"day",100,false);
  const next=metalPacket({...start,pick:1},riders,"day",100,false);
  assert.equal(packet.actors.length,12);
  assert.equal(packet.gaze.length,24);
  assert.equal(packet.actors[0].length,13);
  assert.deepEqual(packet.actors[0].slice(5,13),[2,4,0.5,0.1,0,2,3,4]);
  assert.equal(packet.road.length,67*4);
  assert(packet.road.every(Number.isFinite));
  assert(Math.abs(packet.road[10])<0.01);
  assert(packet.road[14]<-3.9);
  assert(!JSON.stringify(packet).includes("private"));
  assert.notDeepEqual(packet.road,next.road);
  assert.equal(start.metres,4620);
  const high=metalPacket(spawn("grandTour",-1),[],"cycle",250,true);
  assert(high.road[14]<0);
  assert(high.light.every(Number.isFinite));
});

test("Metal gaze pairs follow visible riders in depth order, with bounded angles and a quiet fallback",()=>{
  const me={...spawn("lake"),pose:{gaze:.2,sight:.035}};
  const peer=(distance,pose)=>({...travel({...me},distance),pose});
  const pack=[peer(14,{gaze:.32,glance:1,sight:-.09}),peer(1,{gaze:1,glance:-1,sight:1}),
    peer(4,{gaze:-.32,sight:.06}),peer(16,{gaze:NaN,sight:Infinity,glance:"private"})];
  pack[1].opacity=0;
  const packet=metalPacket(me,pack,"day",100,false);
  assert(packet.actors.every(row=>row.length===13));
  assert.deepEqual(packet.gaze,[.2,.035,-.32,.06,.82,-.08,0,0]);
  assert.deepEqual(metalPacket(me,pack,"day",100,true).gaze,Array(8).fill(0));
  assert.deepEqual(metalPacket(spawn("free"),[],"day",100,false).gaze,[0,0]);
  assert(!JSON.stringify(packet).includes("private"));
});

test("Metal receives only bounded hand targets in actor order and keeps both hands down in reduced motion",()=>{
  const st={...spawn("lake"),pose:{signal:-1,handKind:"left"}};
  const peer=(distance,pose)=>({...travel({...st},distance),pose,sent:1234});
  const group=[peer(13,{signal:1.1,hazard:2}),peer(4,{signal:-.7,slow:.4}),
    peer(18,{signal:NaN,hazard:"private"}),peer(160,{signal:-1})];
  const frame=metalPacket(st,group,"day",100,false);
  assert.deepEqual(frame.hands,[-1,0,-.7,.4,1,1,0,0]);
  assert.equal(frame.hands.length,frame.actors.length*2);
  assert(frame.actors.every(r=>r.length===13));
  assert.deepEqual(metalPacket(st,group,"day",100,true).hands,Array(8).fill(0));
  assert(!JSON.stringify(frame).includes("handKind"));
});

test("An imported GPX turn stays inside the native sample bounds and keeps its GPS private",()=>{
  installCourse({line:[[10,0,0],[10,0,180],[10,10,360]],name:"private",place:[15,21]});
  try{
    const input={...spawn("imported"),s:roads[IMPORTED].length-14};
    const packet=metalPacket(input,[],"gold",100,false);
    assert.equal(packet.road.length,268);
    assert(packet.road.at(-2)<-240);
    assert(!JSON.stringify(packet).includes("private"));
    assert.equal(packet.place,undefined);
  }finally{installCourse(null);}
});

test("Metal mirror is opt-in, single-flight and self-isolates from the WebGL ride on error",async()=>{
  const previous=globalThis.window;
  const w=globalThis.window={};
  try{
    const writes=[];
    let done;
    installMetal((key,data)=>{writes.push(key);return new Promise(resolve=>{done=resolve});},()=>true);
    const st=spawn("free"),draw=t=>w.astraMetalFrame(st,[],"day",t,false);
    draw(5);assert.equal(writes.length,0);
    w.astraMetalEnable(true);draw(10);draw(30);draw(50);
    assert.equal(writes.length,1);
    done(true);await new Promise(resolve=>setImmediate(resolve));
    draw(70);done(false);
    await new Promise(resolve=>setImmediate(resolve));
    draw(90);
    assert.deepEqual(writes,["metalFrame","metalFrame"]);
    w.astraMetalEnable(true);w.astraMetalStop();
    assert.equal(writes[2],"metalStop");
  }finally{
    if(previous===undefined)delete globalThis.window;else globalThis.window=previous;
  }
});

test("A waiting WebGL frame only needs a pose if the native mirror can accept it",async()=>{
  const previous=globalThis.window,w=globalThis.window={};
  try{
    let active=true,ack;
    const packets=[];
    installMetal((_,{packet})=>{
      packets.push(packet);
      return new Promise(resolve=>{ack=resolve;});
    },()=>active);
    const me={...spawn("free"),speed:8,pose:{gaze:.31,lean:.17}};
    const friend={...travel({...me},6),label:"private"};
    const ready=w.astraMetalFrame.ready;
    assert.equal(ready(0),false);
    w.astraMetalEnable(true);
    assert.equal(ready(0),true);
    w.astraMetalFrame(me,[friend],"day",0,true);
    assert.equal(ready(20),false,"Never prepare a second pose behind a busy bridge");
    ack(true);await new Promise(resolve=>setImmediate(resolve));
    assert.equal(ready(8),false,"Keep the native rate limit on a 120 Hz display");
    assert.equal(ready(17),true);
    assert.equal(ready(17),true,"A demand check does not itself reserve the frame");
    w.astraMetalFrame(me,[friend],"day",17,true);
    assert.equal(packets.length,2);
    assert.deepEqual(packets[1].gaze,[0,0,0,0]);
    assert.equal(packets[1].actors[0][9],0);
    active=false;
    ack(true);await new Promise(resolve=>setImmediate(resolve));
    assert.equal(ready(50),false);
    active=true;
    w.astraMetalEnable(false);
    assert.equal(ready(60),false);
  }finally{
    if(previous===undefined)delete globalThis.window;else globalThis.window=previous;
  }
});

test("Metal matches the external screen without backlogs, half-rate drops or hidden poses",async()=>{
  const prior=globalThis.window,w=globalThis.window={};
  try{
    const me=spawn("lake"),tick=()=>new Promise(resolve=>setImmediate(resolve));
    let writes=0,release;
    installMetal(async()=>{writes++;return true;},()=>true);
    const draw=t=>w.astraMetalFrame(me,[],"day",t,false);
    for(const [primary,mirror,expected] of [[90,60,60],[120,120,120],[120,50,50],[144,240,120],[60,0,0],[120,true,60]]){
      w.astraMetalEnable(mirror);
      writes=0;
      for(let i=0;i<primary;i++){
        draw(i*1000/primary);
        await tick();
      }
      assert.equal(writes,expected,`${primary} Hz to ${mirror}`);
    }
    installMetal(()=>new Promise(resolve=>{release=resolve;}),()=>true);
    w.astraMetalEnable(120);
    draw(0);
    w.astraMetalEnable(0);
    w.astraMetalEnable(60);
    assert.equal(w.astraMetalFrame.ready(5000),false);
    release(false);await tick();
    assert.equal(w.astraMetalFrame.ready(5000),true,"a stale refusal must not disable the new screen");
    draw(5000);
    release(true);await tick();
    assert.equal(w.astraMetalFrame.ready(5008),false,"no burst on resume");
    assert.equal(w.astraMetalFrame.ready(5017),true);
  }finally{
    if(prior===undefined)delete globalThis.window;else globalThis.window=prior;
  }
});

test("Metal sends one quantised terrain sweep at a time, keeps it fixed on turns and restarts after moving",async()=>{
  const prior=globalThis.window,w=globalThis.window={};
  try{
    const packets=[];
    installMetal(async(_,{packet})=>{packets.push(packet);return true;},()=>true);
    w.astraMetalEnable(60);
    const me={...spawn("lake"),label:"private",conditions:{mist:.35}};
    const step=async(count=1)=>{
      for(let i=0;i<count;i++){
        w.astraMetalFrame(me,[],"gold",packets.length*17,false);
        await new Promise(resolve=>setImmediate(resolve));
      }
    };
    await step(31);
    assert(packets.every(p=>p.ridge===undefined));
    await step();
    const panorama=packets.at(-1),peaks=panorama.ridge;
    assert.equal(peaks.length,64);
    assert(peaks.every(x=>Number.isInteger(x)&&x>=0&&x<=255));
    assert(new Set(peaks).size>8);
    assert.equal(panorama.air.length,10);
    assert.equal(panorama.air[6],.35);
    assert.equal(panorama.turn,0);
    me.dir*=-1;
    await step(33);
    const reverse=packets.at(-1);
    assert(Math.abs(Math.abs(reverse.turn)-Math.PI)<1e-5);
    assert.equal(reverse.air[3],-panorama.air[3]);
    assert.equal(reverse.air[5],-panorama.air[5]);
    assert.equal(packets.filter(p=>p.ridge).length,1);
    me.dir*=-1;
    travel(me,45);
    await step(32);
    assert.notDeepEqual(packets.at(-1).ridge,peaks);
    assert.equal(packets.filter(p=>p.ridge).length,2);
    assert(!JSON.stringify(packets).includes("private"));
  }finally{
    if(prior===undefined)delete globalThis.window;else globalThis.window=prior;
  }
});

test("Mac cleats follow configured crank length and only the signalling elbow lifts on a pull",()=>{
  const st={...spawn("lake"),style:{parts:{crank:172.5,material:"private"}}};
  const peer={...travel({...st},8),parts:{crank:165},gesture:"peel",gesturePhase:.23,gestureSide:-1};
  const p=metalPacket(st,[peer],"day",0,false);
  assert.deepEqual(p.flex,[172.5,0,165,-1]);
  assert(!JSON.stringify(p).includes("private"));
  assert.deepEqual(metalPacket(st,[peer],"day",0,true).flex,[172.5,0,165,0]);
  peer.parts.crank=999;
  peer.pose={stand:1};
  assert.deepEqual(metalPacket(st,[peer],"day",0,false).flex,[172.5,0,172,0]);
});

test("Metal keeps six lane styles fixed to the road and leaves junctions and rough sections clear",()=>{
  const feed=(edge,s,dir=1)=>metalPacket({...spawn("free"),edge,s,dir},[],"day",0,false).paint;
  for(const [edge,style] of [[0,1],[1,2],[14,3],[2,4],[29,5],[12,6]]){
    const forward=feed(edge,202),backward=feed(edge,202,-1);
    assert.equal(forward.length,66);
    assert(forward.every(code=>Number.isInteger(code)&&code>=0&&code<14400));
    assert.equal(forward[2]&7,style);
    assert.equal(backward[2],forward[2]|8);
    assert.equal(forward[3],feed(edge,206)[2]);
    assert.equal(forward[2],feed(edge,198)[3]);
  }
  assert.equal(feed(0,202)[2]>>4,400,"9 m dash period");
  assert.equal(feed(29,202)[2]>>4,200,"4 m shoulder period");
  for(const [edge,s] of [[26,800],[27,800],[0,390],[4,925],[0,4],[2,roads[2].length-5]]){
    assert.equal(feed(edge,s)[2],0);
    assert.equal(feed(edge,s,-1)[2],0);
  }
  installCourse({line:[[1,0,0],[10,0,180],[10,10,360]],surface:"Gravel",name:"Private trail"});
  try{assert(feed(IMPORTED,300).every(code=>code===0));}finally{installCourse(null);}
});

test("Metal keeps only the local bike's paint, frame and wheel settings alongside the legacy poses",()=>{
  const st={...spawn("free"),outfit:[1,2,0,1,4,1,0,1],style:{framePaint:"#52e5df",phone:"private"}};
  const other={...st,style:{framePaint:"#aabbcc",name:"private"}};
  const p=metalPacket(st,[other],"day",0,false);
  assert.deepEqual(p.bike,[0x52e5df,1,1]);
  assert.equal(p.actors.length,2);
  assert(p.actors.every(a=>a.length===13));
  assert(!JSON.stringify(p).includes("private"));
  for(const framePaint of [undefined,0,"#123","#112233ff","0x52e5df",["#52e5df"]]){
    const bad={...st,outfit:[1,2,0,8,4,1.2],style:{framePaint}};
    assert.deepEqual(metalPacket(bad,[],"day",0,false).bike,[-1,0,0]);
  }
});

test("Metal mirrors the local chase settings and road film without profile data",()=>{
  const ride={...spawn("free"),speed:11,conditions:{wet:0,damp:.6},
    chase:{distance:1.6,height:.62},weight:85,style:{number:482}};
  const p=metalPacket(ride,[],"day",0,false);
  assert.deepEqual(p.view,[1.6,.62,.5]);
  assert.equal(p.wet,.6);
  assert.equal(p.weight,undefined);
  assert.equal(p.style,undefined);
  assert.equal(metalPacket(ride,[],"day",0,true).view[2],0);
  ride.chase.comfort=true;
  assert.equal(metalPacket(ride,[],"day",0,false).view[2],0);
});
