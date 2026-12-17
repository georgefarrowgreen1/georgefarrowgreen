import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { onRequest } from "../../../functions/api/fitness/[[path]].js";
import { issueAstra, astraAccount, hashAstraSession } from "../../../functions/_astra-licence.js";

async function setup(t) {
  const { env, sql }=await fixture();
  t.after(()=>sql.close());
  async function signup(handle) {
    const { key }=await issueAstra(env);
    return astraAccount(env,{action:"signup",handle,key,password:"Example rider 847!"},"192.0.2.12");
  }
  const phone=await signup("qr_rider");
  async function post(data, status=200, origin="https://astra.inflite.ai") {
    const request=new Request("https://astra.inflite.ai/api/fitness/astra-licence",{
      method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify(data),
    });
    const response=await onRequest({ env,request,params:{ path:["astra-licence"] },waitUntil(){} });
    assert.match(response.headers.get("Cache-Control"),/no-store/);
    assert.equal(response.headers.get("Set-Cookie"),null);
    const body=await response.json();
    assert.ok([status].flat().includes(response.status),data.action + " returned " + response.status);
    return body;
  }
  async function begin(device="browser") {
    const { link,proof,code,expiresIn }=await post({action:"qr-start",device});
    assert.match(link,/^[a-f0-9]{32}$/);
    assert.match(proof,/^[a-f0-9]{64}$/);
    assert.match(code,/^\d{6}$/);
    assert.equal(expiresIn,180);
    const reviewer={token:phone.token,link};
    const review={action:"qr-review",...reviewer};
    const approve={action:"qr-approve",...reviewer,code,confirmed:true};
    const poll={action:"qr-poll",link,proof};
    const finish={...poll,action:"qr-finish",handle:phone.handle};
    return {link,proof,code,review,approve,poll,finish};
  }
  return {phone,sql,post,begin,signup,env};
}

test("QR phone approval and desktop account confirmation issue one independent, time-bounded session",async t=>{
  const {phone,sql,post,begin}=await setup(t);
  for(const device of ["mac","browser"]){
    const {link,proof,code,review,approve,poll,finish}=await begin(device);
    const rows=sql.prepare("SELECT * FROM fx_astra_qr").all();
    assert.equal(rows.length,1);
    for(const raw of [link,proof,phone.token,code])assert.ok(!Object.values(rows[0]).includes(raw));
    assert.deepEqual(await post(poll),{pending:true});
    const request=await post(review);
    assert.deepEqual(Object.keys(request).sort(),["device","expiresIn"]);
    assert.equal(request.device,device);
    assert.deepEqual(await post(poll),{pending:true});
    await post(finish,410);
    await post({...approve,confirmed:false},400);
    await post({...approve,code:code==="000000"?"111111":"000000"},400);
    assert.deepEqual(await post(approve),{ok:true});
    await post(approve,400);
    const result=await post(poll);
    assert.deepEqual(result,{pending:false,handle:phone.handle});
    await post({...finish,handle:"another_rider"},410);
    const next=await post(finish);
    assert.equal(next.id,phone.id);
    assert.notEqual(next.token,phone.token);
    assert.deepEqual(await post({action:"me",token:next.token}),{id:phone.id,handle:phone.handle});
    const client=sql.prepare(`SELECT s.expires_at,c.allow_trust FROM fx_astra_sessions s
      JOIN fx_astra_clients c ON s.digest=c.access_digest WHERE s.digest=?`);
    const source=client.get(await hashAstraSession(phone.token)),target=client.get(await hashAstraSession(next.token));
    assert.ok(target.expires_at<=source.expires_at);
    assert.equal(target.allow_trust,0);
    await post(poll,410);
    await post(finish,410);
  }
});

test("QR secrets are separate, a reviewer must sign in, and a different reviewer cannot approve",async t=>{
  const {post,begin,signup}=await setup(t);
  await post({action:"qr-start",device:"phone"},400);
  await post({action:"qr-start",device:"browser"},403,"https://example.test");
  const other=await signup("other_rider");
  const {link,poll,review,approve}=await begin();
  await post({action:"qr-poll",link},400);
  await post({...poll,proof:"0".repeat(64)},410);
  await post({...review,token:"0".repeat(64)},401);
  await post(approve,400);
  await post(review);
  await post({...review,token:other.token},410);
  await post({...approve,token:other.token},400);
  await post({...review,action:"qr-decline"});
  await post(poll,410);
});

test("cancel, expiry, sign-out and an exhausted attempt budget close QR requests",async t=>{
  const {phone,sql,post,begin}=await setup(t);
  const cancelled=await begin();
  await post({...cancelled.poll,action:"qr-cancel"});
  await post(cancelled.review,410);
  const expired=await begin();
  await post(expired.review);
  await post(expired.approve);
  sql.exec("UPDATE fx_astra_qr SET expires_at=0");
  await post(expired.finish,410);
  const attempts=await begin();
  await post(attempts.review);
  for(let n=0;n<5;n++)await post({...attempts.approve,code:attempts.code==="111111"?"000000":"111111"},400);
  await post(attempts.approve,429);
  const signedOut=await begin();
  await post(signedOut.review);
  await post(signedOut.approve);
  await post({action:"logout",token:phone.token});
  await post(signedOut.finish,410);
});

test("only one racing desktop claim can create a session and a revoked licence blocks completion",async t=>{
  const {sql,post,begin,phone}=await setup(t);
  const {review,approve,finish}=await begin();
  await post(review);
  await post(approve);
  const responses=await Promise.all([1,2].map(()=>post(finish,[200,401,410])));
  assert.equal(responses.filter(r=>r.id===phone.id).length,1);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_sessions").get().n,2);
  const other=await begin();
  await post(other.review);
  await post(other.approve);
  sql.prepare("UPDATE fx_astra_licences SET revoked_at=?").run(Date.now());
  await post(other.finish,410);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_sessions").get().n,2);
});
