import assert from "node:assert/strict";
import test from "node:test";
import {fixture} from "./fixtures/fitness-social.mjs";
import {licenceDB,hashAstraSession} from "../../../functions/_astra-licence.js";
import {issueSession,hex,sha256} from "../../../functions/_pigeon.js";
import {onRequest} from "../../../functions/api/fitness/[[path]].js";
import {handoff,standaloneHandoff} from "../../../functions/_astra-handoff.js";
import {standaloneCompanion} from "../../../functions/_astra-companion.js";
import {astra} from "../../../functions/_fit-social.js";
import {spawn} from "../../../fitness/alpine-course.js";
import {rideScreen,shareScreen} from "../../../fitness/astra-club.js";

const rider="astra-"+"a".repeat(32),read={action:"read"};
async function local(t){
  // Give the two synthetic identities the same ID to exercise the boundary.
  const {env,sql}=await fixture(rider);
  t.after(()=>sql.close());
  await licenceDB(env);
  sql.prepare("INSERT INTO fx_astra_licences(id,issued_at,claimed_at) VALUES(?,?,?)").run("local",1,2);
  sql.prepare(`INSERT INTO fx_astra_riders(id,handle,licence,salt,password,created_at)
    VALUES(?,?,?,?,?,?)`).run(rider,"fixture","local","salt","fixture",2);
  return {env,sql,D:env.DB};
}

test("Both account types exchange only public course IDs and direction, once and only within ten minutes",async t=>{
  const {D}=await local(t);
  const send={action:"send",course:"vittore-coast",dir:-1};
  for(const transfer of [standaloneHandoff,handoff]){
    for(const invalid of [{course:"imported"},{course:"__proto__"},{course:"summit99"},{dir:0},{dir:"-1"},
      {name:"private ride"},{line:[[1,2,3]]},{latitude:51},{trainer:"id"},{owner:rider}]){
      await assert.rejects(transfer(D,rider,{...send,...invalid},1),{status:400});
    }
    const {pending}=await transfer(D,rider,send,1);
    const accept={action:"accept",id:pending.id};
    assert.deepEqual(pending,{id:pending.id,course:send.course,dir:-1,remaining:600000});
    assert.equal((await transfer(D,rider,read,600000)).pending.remaining,1);
    await assert.rejects(transfer(D,rider,accept,600001),{status:409});
    assert.equal((await transfer(D,rider,read,600001)).pending,null);
    const fresh=(await transfer(D,rider,send,600002)).pending;
    const results=await Promise.allSettled([1,2].map(()=>transfer(D,rider,{...accept,id:fresh.id},600003)));
    assert.deepEqual(results.find(r=>r.status==="fulfilled").value,{course:send.course,dir:-1});
    assert.equal(results.find(r=>r.status==="rejected").reason.status,409);
  }
});

test("Stale, cancelled, replaced and other-account offers cannot be accepted or overwritten",async t=>{
  const {D}=await local(t);
  const offer={action:"send",course:"lake",dir:1};
  const {id}=(await handoff(D,rider,offer)).pending;
  assert.equal((await standaloneHandoff(D,rider,read)).pending,null);
  for(const user of ["maya-internal","leo-internal"]){
    assert.equal((await handoff(D,user,read)).pending,null);
    await assert.rejects(handoff(D,user,{action:"accept",id}),{status:409});
  }
  await assert.rejects(handoff(D,rider,offer),{status:409});
  const replacement={...offer,id,course:"summit1"};
  const {pending}=await handoff(D,rider,replacement);
  assert.notEqual(id,pending.id);
  for(const stale of [{action:"accept",id},{action:"cancel",id},replacement]){
    await assert.rejects(handoff(D,rider,stale),{status:409});
  }
  assert.deepEqual(await handoff(D,rider,{action:"cancel",id:pending.id}),{pending:null});
  await assert.rejects(handoff(D,rider,{...replacement,id:pending.id}),{status:409});
});

test("Astra Companion is private, expires telemetry, and can suggest turns without trainer control",async t=>{
  const {D,env,sql}=await local(t);
  const call=(b,now=100)=>standaloneCompanion(D,rider,b,now);
  const state={...spawn("free"),speed:8,seconds:42,metres:204};
  const data=rideScreen(state,{pwr:211,hr:123,cad:84},{turns:true,sim:false});
  const {id}=await call({action:"open",data:{...data,gear:6,shifting:true,social:true,name:"private",gps:[1,2]}});
  assert.deepEqual(await astra(env,rider,{op:"companion",...read}),{});
  const feed=await call({...read,paths:4});
  assert.equal(feed.data.hr,123);
  assert.equal(feed.data.pwr,211);
  assert.equal(feed.data.social,false);
  for(const field of ["name","gps","shifting"])assert.ok(!(field in feed.data));
  for(const kind of ["shift","pause","lap","wave","erg","resistance","control"]){
    await assert.rejects(call({action:"command",id,kind,gear:6,delta:1}),{status:400});
  }
  const cmd={kind:"turn",edge:data.edge,dir:data.dir,pick:1};
  const {seq}=await call({action:"command",id,...cmd});
  assert.deepEqual((await call({action:"update",id,data})).command,cmd);
  await call({action:"update",id,data,ack:seq});
  assert.equal((await call(read)).ack,seq);
  assert.deepEqual(await call(read,12100),{});
  assert.equal(sql.prepare("SELECT payload FROM fx_astra_display").get().payload,"{}");
  await call({action:"close",id});
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_display").get().n,0);
});

test("Cookie and Astra sessions cannot exchange pending routes, and revoked sessions cannot accept",async t=>{
  const {env,sql}=await local(t);
  env.FITNESS_HOST="fitness.inflite.ai";
  const origin="https://astra.inflite.ai",token="3f".repeat(32),cookie="q".repeat(43);
  const auth=await issueSession(env,rider,new Request(origin+"/api/fitness/me"));
  sql.prepare("UPDATE pg_sessions SET site_hash=? WHERE hash=?").run(hex(await sha256(cookie)),hex(await sha256(auth)));
  sql.prepare("INSERT INTO fx_astra_sessions(digest,rider,expires_at) VALUES(?,?,?)")
    .run(await hashAstraSession(token),rider,Date.now()+60000);
  const call=async (standalone,value,owner=rider,status=200)=>{
    const path=standalone?"astra-licence":"astra";
    const request=new Request(origin+"/api/fitness/"+path,{method:"POST",
      headers:{"Content-Type":"application/json",Origin:origin,...(!standalone&&{
        Cookie:"__Secure-account="+cookie,"X-Inflite-Route-Owner":owner})},
      body:JSON.stringify(standalone?{action:"handoff",owner,token,value}:{op:"handoff",...value})});
    const response=await onRequest({env,request,params:{path:[path]}});
    const answer=await response.json();
    assert.equal(response.status,status,answer.error);
    assert.match(response.headers.get("cache-control"),/no-store/);
    return answer;
  };
  const send={action:"send",course:"free",dir:1};
  for(const standalone of [true,false])await call(standalone,send,"maya-internal",401);
  const offered=await call(true,send);
  assert.equal((await call(false,read)).pending,null);
  const second=await call(false,{...send,course:"cervo"});
  const accept={action:"accept",id:offered.pending.id};
  await call(false,accept,rider,409);
  sql.prepare("DELETE FROM fx_astra_sessions WHERE rider=?").run(rider);
  await call(true,accept,rider,401);
  assert.deepEqual(await call(false,{...accept,id:second.pending.id}),{course:"cervo",dir:1});
});

test("A rejected publisher stops re-sending telemetry until a fresh sign-in",async()=>{
  const attempts=[],status=[];
  const stop=shareScreen(async(_,request)=>{
    attempts.push(request.action);
    throw Object.assign(Error(),{status:401});
  },()=>true,()=>({}),assert.fail,message=>status.push(message));
  await new Promise(resolve=>setImmediate(resolve));
  stop();
  assert.deepEqual(attempts,["open"]);
  assert.deepEqual(status,["Sign in again for Companion"]);
});
