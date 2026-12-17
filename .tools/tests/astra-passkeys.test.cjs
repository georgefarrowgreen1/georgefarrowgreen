// Browser-generated WebAuthn responses, a virtual authenticator and isolated SQLite.
// Every browser request is intercepted locally. No credentials leave this process.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {resolve} = require('node:path');
const {chromium} = require('playwright');

test('Astra discovers a verified passkey, rejects replay and revokes its device sessions', async t => {
  const {fixture} = await import('./unit/fixtures/fitness-social.mjs');
  const {onRequest} = await import('../../functions/api/fitness/[[path]].js');
  const {astraPasskey} = await import('../../functions/_astra-passkeys.js');
  const {astraAccount,issueAstra,verifyAstraSession} = await import('../../functions/_astra-licence.js');
  const {env,sql} = await fixture();
  t.after(()=>sql.close());
  const origin = 'https://astra.inflite.ai', ip = '192.0.2.22', password = 'Example rider passphrase';
  const endpoint = new Request(origin+'/api/fitness/astra-licence',{method:'POST',headers:{Origin:origin}});
  const api = b => astraPasskey(env,b,ip,endpoint);
  const {key} = await issueAstra(env);
  const user = {handle:'test_rider',password};
  const first = await astraAccount(env,{action:'signup',key,...user},ip,endpoint);
  const second = await astraAccount(env,{action:'signin',...user},ip,endpoint);
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const ctx = await browser.newContext({serviceWorkers:'block'});
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',ctap2Version:'ctap2_1',
    transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
  const sent = [];
  await ctx.route('**/*',async route=>{
    const req = route.request();
    if(req.url()===origin+'/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Local fixture</title>'});
    if(req.url()===origin+'/astra-passkeys.js')return route.fulfill({path:resolve(__dirname,'../../fitness/astra-passkeys.js'),contentType:'text/javascript'});
    if(req.url()!==endpoint.url || req.method()!=='POST')return route.abort();
    const body = req.postDataJSON();
    sent.push(body);
    const request = new Request(req.url(),{method:'POST',headers:req.headers(),body:req.postData()});
    const response = await onRequest({env,request,params:{path:['astra-licence']}});
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  });
  await page.goto(origin+'/');
  await page.evaluate(async()=>{
    window.pk = await import('/astra-passkeys.js');
    window.call = async (data,signal) => {
      const r = await fetch('/api/fitness/astra-licence',{method:'POST',credentials:'omit',signal,
        headers:{'Content-Type':'application/json',...(data.action==='passkey-add'&&{'X-Astra-Passkey':'register'})},body:JSON.stringify(data)});
      if(!r.ok)throw Error((await r.json()).error);
      return r.json();
    };
  });
  assert.ok(await page.evaluate(()=>pk.passkeysSupported()));
  assert.equal(await page.evaluate(async()=>{
    const c = new AbortController();
    c.abort();
    try {await pk.signInPasskey(call,c.signal);} catch(e){return e.name;}
  }),'AbortError');
  assert.equal(sent.length,0);
  assert.deepEqual(await page.evaluate(([token,pw])=>pk.addPasskey(call,token,pw),[first.token,password]),{ok:true});
  const registration = sent.at(-1);
  assert.equal(registration.action,'passkey-add');
  assert.ok(!Object.hasOwn(registration,'password'));
  await assert.rejects(api(registration),{status:400});
  const {passkeys} = await page.evaluate(token=>pk.listPasskeys(call,token),first.token);
  assert.equal(passkeys.length,1);
  assert.deepEqual(Object.keys(passkeys[0]).sort(),['createdAt','id']);
  assert.match(passkeys[0].id,/^[a-f0-9]{16}$/);
  const initial = sql.prepare('SELECT sign_count FROM fx_astra_passkeys').get().sign_count;
  const signin = await page.evaluate(()=>pk.signInPasskey(call));
  assert.equal(signin.id,first.id);
  assert.notEqual(first.token,signin.token);
  assert.ok(sql.prepare('SELECT sign_count FROM fx_astra_passkeys').get().sign_count > initial);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM pg_passkeys').get().n,0);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM pg_sessions').get().n,0);
  await assert.rejects(api(sent.at(-1)),{status:400});
  // Get a browser-generated response but hold its submission until the selected check.
  const pending = ()=>page.evaluate(()=>pk.signInPasskey(b=>b.action==='passkey-signin'?b:call(b)));
  const signed = await pending();
  const wrongOrigin = JSON.parse(Buffer.from(signed.clientDataJSON,'base64url'));
  wrongOrigin.origin = 'https://inflite.ai';
  await assert.rejects(api({...signed,clientDataJSON:Buffer.from(JSON.stringify(wrongOrigin)).toString('base64url')}),{status:400});
  await assert.rejects(api({...signed,userHandle:Buffer.from('another rider').toString('base64url')}),{status:401});
  const expired = await pending();
  sql.prepare('UPDATE pg_challenges SET expires_at=0 WHERE challenge=?').run(expired.challenge);
  await assert.rejects(api(expired),{status:400});
  const altered = await pending();
  await assert.rejects(api({...altered,signature:'AAAA'}),{status:401});
  const late = await pending();
  assert.deepEqual(await page.evaluate(([token,pw,id])=>pk.removePasskey(call,token,pw,id),
    [first.token,password,passkeys[0].id]),{ok:true});
  await assert.rejects(api(late),{status:401});
  assert.equal((await verifyAstraSession(env,first.token)).id,first.id);
  for(const other of [second,signin]) await assert.rejects(verifyAstraSession(env,other.token),{status:401});
  assert.deepEqual(await api({action:'passkey-list',token:first.token}),{passkeys:[]});
});
