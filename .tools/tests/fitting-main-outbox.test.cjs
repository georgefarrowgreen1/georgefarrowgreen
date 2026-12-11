const {test} = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter,once} = require('node:events');
const {chromium,webkit} = require('playwright');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {constants,createCipheriv,createDecipheriv,generateKeyPairSync,privateDecrypt,randomBytes} = require('node:crypto');

const source = readFileSync(resolve(__dirname,'../../fitting/windows-sync.js'),'utf8');
const origin = 'https://main-outbox.test';
const mainId = 'a'.repeat(64);
const satellite = 'b'.repeat(64);
const fixture = `
const $ = selector => document.querySelector(selector);
const lsGet = key => localStorage.getItem(key);
const lsSet = (key,value) => localStorage.setItem(key,value);
const S = {id:'sample-rider'};
const INDEX = new Map();
let savedFit = JSON.parse(lsGet('fixture-fit') || 'null') || {
  id:S.id,fit:'std',updated:123, v:{first:'Sample rider'}, photos:[]
};
let fixtureRevision = lsGet('fixture-stamp') || 'web-123';
const downloaded = new Map(JSON.parse(lsGet('fixture-downloads') || '[]'));
const removed = new Set(JSON.parse(lsGet('fixture-removed') || '[]'));
const lookups = new Map();
let mayApply = true;
let lostReplyAsset = false;
function setIndex(){
  INDEX.set(S.id,{id:S.id,b:false,updated:savedFit.updated,photoCopies:1,_localRevision:fixtureRevision});
}
setIndex();
for (const [id,{fit,stamp}] of downloaded) INDEX.set(id,{id,b:false,updated:fit.updated,_localRevision:stamp});
const index = async () => INDEX;
const dbGetMeta = async id => {
  lookups.set(id,(lookups.get(id) || 0) + 1);
  if (removed.has(id)) return {id,browserRemoved:true};
  return id === S.id ? savedFit : downloaded.get(id)?.fit;
};
const studioFitBusy = () => !mayApply;
const captureBridgeFit = async (id,base,{full}={}) => ({bridge:2,fit:savedFit,base,
  media:full ? {'image/jpeg:fixture':'data:image/jpeg;base64,'+'A'.repeat(4500000)} : {},
  known:['image/jpeg:fixture'],stamp:fixtureRevision});
function saveFixture(fit,revision){
  savedFit = fit;
  fixtureRevision = revision;
  lsSet('fixture-fit',JSON.stringify(fit));
  lsSet('fixture-stamp',revision);
  setIndex();
}
const applyBridgeResult = async (id,request,payload,version,transferId,continuedFrom) => {
  if (!mayApply) return false;
  if (lostReplyAsset){
    lostReplyAsset = false;
    lsSet('fixture-retry',transferId);
    return {retryFull:true};
  }
  if (continuedFrom) lsSet('fixture-continued',continuedFrom);
  lsSet('fixture-applied',transferId);
  if (request.pull){
    if (removed.has(id)) return true;
    const entry = {fit:payload.fit,stamp:'incoming-'+version};
    downloaded.set(id,entry);
    lsSet('fixture-downloads',JSON.stringify([...downloaded]));
    INDEX.set(id,{id,b:false,updated:entry.fit.updated,_localRevision:entry.stamp});
    return {applied:true,stamp:entry.stamp};
  }
  saveFixture(payload.fit,'pc-'+version);
  return {applied:true,stamp:fixtureRevision};
};
window.declineReceipts = value => {mayApply = !value;};
window.loseReplyAsset = () => {lostReplyAsset = true;};
window.removeFixtureFit = id => {
  removed.add(id);
  lsSet('fixture-removed',JSON.stringify([...removed]));
  INDEX.delete(id);
  downloaded.delete(id);
  lsSet('fixture-downloads',JSON.stringify([...downloaded]));
};
window.moveStep = () => {
  saveFixture({...savedFit,step:1,updated:savedFit.updated+1},'step-'+(savedFit.updated+1));
  document.dispatchEvent(new Event('fit-studio-saved'));
};
window.changeNote = note => {
  saveFixture({...savedFit,updated:savedFit.updated+1,v:{...savedFit.v,staffNote:note}},'web-'+(savedFit.updated+1));
  document.dispatchEvent(new Event('fit-studio-saved'));
};
`;

function decodePart(key,part,bytes){
  const decipher = createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
  decipher.setAAD(Buffer.from(part));
  decipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]);
}
function replyPart(key,path,value){
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(path));
  return Buffer.concat([iv,cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]);
}

test('browser resumes encrypted uploads, shows durable main PC receipts, and exchanges changes without repeating known photos', async () => {
  const browser = process.env.FITTING_BROWSER === 'webkit' ? await webkit.launch() :
    await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
  const context = await browser.newContext({serviceWorkers:'block'});
  const {publicKey,privateKey} = generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'der'}});
  const device = {id:mainId,publicKey:publicKey.toString('base64url')};
  const jobs = new Map(), putAttempts = [], uploaded = [], applied = [];
  const offers = new Map(), pulls = [];
  const acknowledgements = new EventEmitter();
  async function waitForAcks(count){
    while (applied.length < count) await once(acknowledgements,'commit',{signal:AbortSignal.timeout(10000)});
  }
  async function waitForPulls(count){
    while (pulls.length < count) await once(acknowledgements,'pull',{signal:AbortSignal.timeout(10000)});
  }
  let head, interrupted = false, readyForParts = false, requiresMain = false, customReply;
  let releaseIncoming = false;
  let error;
  const pageErrors = [];

  await context.route(origin+'/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/windows-sync.js') return route.fulfill({body:source,contentType:'text/javascript'});
    if (pathname === '/fixture.js') return route.fulfill({body:fixture,contentType:'text/javascript'});
    if (pathname === '/') return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8">
      <p id="fit-windows-sync-status" hidden></p><dialog id="win-pair"><button id="win-pair-cancel"></button>
      <button id="win-pair-confirm"></button><p id="win-pair-status"></p><p id="win-pair-code"></p></dialog>
      <script src="fixture.js" defer></script><script src="windows-sync.js" defer></script>`});

    try {
      if (pathname.endsWith('/devices')) return route.fulfill({json:requiresMain ? {devices:[],mainRequired:true} :
        {devices:[device,{id:satellite,publicKey:device.publicKey}],main:{id:mainId,lastSeen:Date.now()},mainRequired:true}});
      if (pathname.endsWith('/heads/'+mainId)) return route.fulfill({json:{items:[...(head ? [{fitId:'sample-rider',...head}] : []),
        ...[...offers].map(([fitId,offer]) => ({fitId,version:offer.version,backup:false,deleted:offer.deleted}))]}});
      const [verb,id,fit,revision,transferId,part] = pathname.slice('/api/windows-sync/'.length).split('/');
      const entry = jobs.get(transferId) || {chunks:new Map(),queued:false,result:null};
      const method = route.request().method();
      assert.equal(id,mainId);
      jobs.set(transferId,entry);
      const coords = `${fit}/${revision}/${transferId}`;
      if (verb === 'transfer' && part === 'status'){
        const offer = offers.get(fit);
        if (entry.pullKey && !entry.result && releaseIncoming){
          entry.result = {count:1,outcome:'stored',version:offer.version};
          entry.reply = replyPart(entry.pullKey,'result/'+coords+'/0',{bridge:2,fit:offer.fit,media:{},conflicts:[]});
        }
        const advertised = offer ? {version:offer.version,backup:false,deleted:offer.deleted} : head;
        return route.fulfill({json:{parts:[...entry.chunks.keys()],queued:entry.queued,result:entry.result,head:advertised || null}});
      }
      if (verb === 'transfer' && part !== 'manifest' && method === 'PUT'){
        putAttempts.push({transferId,part});
        if (part === '1' && !readyForParts){
          interrupted = true;
          return route.abort('internetdisconnected');
        }
        entry.chunks.set(Number(part),route.request().postDataBuffer());
        return route.fulfill({json:{ok:true}});
      }
      if (verb === 'transfer' && part === 'manifest' && method === 'PUT'){
        const {count,wrappedKey} = route.request().postDataJSON();
        assert.equal(entry.chunks.size,count);
        const key = privateDecrypt({key:privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from(wrappedKey,'base64url'));
        const clear = [];
        for (let i = 0; i < count; i++) clear.push(decodePart(key,coords+'/'+i,entry.chunks.get(i)));
        const received = JSON.parse(Buffer.concat(clear).toString('utf8'));
        assert.equal(received.bridge,2);
        if (received.pull){
          assert.ok(Number.isSafeInteger(Number(revision)) && Number(revision) > 0);
          assert.deepEqual(received,{bridge:2,pull:true,known:[]});
          assert.ok(offers.has(fit));
          entry.pullKey = key;
          entry.queued = true;
          pulls.push({id:fit,transferId});
          acknowledgements.emit('pull');
          return route.fulfill({json:{ok:true}});
        }
        assert.equal(received.fit.updated,Number(revision));
        assert.equal(received.stamp,undefined);
        uploaded.push(received);
        const v = (uploaded.length).toString(16).padStart(32,'0');
        head = {version:v,backup:false};
        entry.queued = true;
        entry.result = {count:1,outcome:'stored',version:v};
        const snapshot = customReply || received.fit;
        customReply = null;
        entry.reply = replyPart(key,'result/'+coords+'/0',{bridge:2,fit:{...snapshot,updated:Number(revision)},media:{},conflicts:[]});
        return route.fulfill({json:{ok:true}});
      }
      if (verb === 'result' && part === '0' && method === 'GET'){
        return route.fulfill({body:entry.reply,contentType:'application/octet-stream'});
      }
      if (verb === 'result' && part === 'manifest' && method === 'DELETE'){
        const markers = await route.request().frame().page().evaluate(() => ({applied:lsGet('fixture-applied'),continued:lsGet('fixture-continued')}));
        assert.ok(markers.applied === transferId || markers.continued === transferId && jobs.get(markers.applied)?.result);
        applied.push(transferId);
        acknowledgements.emit('commit');
        entry.result.count = 0;
        return route.fulfill({json:{ok:true}});
      }
      return route.fulfill({status:404,json:{error:'unknown test route'}});
    } catch(cause){
      error = cause;
      await route.fulfill({status:500,json:{error:'fixture failed'}});
    }
  });

  const open = async () => {
    const tab = await context.newPage();
    tab.on('pageerror',error => pageErrors.push(error.message));
    tab.setDefaultTimeout(10000);
    await tab.goto(origin);
    return tab;
  };

  try {
    let page = await open();
    await page.getByText('Some fits are waiting to sync with the main PC.',{exact:false}).waitFor();
    assert.equal(interrupted,true);
    assert.equal(uploaded.length,0);
    const original = putAttempts[0].transferId;
    await page.close();

    readyForParts = true;
    page = await open();
    await page.waitForFunction(() => fitMainSync.receipt(S.id)?.state === 'stored');
    await page.getByText('Automatic sync with the main PC is on.').waitFor();
    await waitForAcks(1);
    assert.equal(uploaded.length,1);
    assert.deepEqual(putAttempts,[{transferId:original,part:'0'},{transferId:original,part:'1'},{transferId:original,part:'1'}]);
    assert.deepEqual(applied,[original]);

    head.backup = true;
    await page.evaluate(() => fitMainSync.retry());
    await page.waitForFunction(() => fitMainSync.receipt(S.id)?.state === 'backup-verified');
    assert.equal(uploaded.length,1);
    await page.evaluate(() => {moveStep();fitMainSync.retry(S.id);});
    await page.waitForFunction(() => fitMainSync.receipt(S.id)?.state === 'backup-verified');
    assert.equal(uploaded.length,1);

    const other = await open();
    await other.waitForFunction(() => fitMainSync.receipt(S.id)?.state === 'backup-verified');
    assert.equal(uploaded.length,1);
    await other.close();

    await page.evaluate(() => {declineReceipts(true);changeNote('Shop handover');});
    await page.waitForFunction(() => fitMainSync.receipt(S.id)?.state === 'stored');
    assert.equal(uploaded.length,2);
    assert.equal(applied.length,1);
    assert.equal(uploaded[1].fit.v.staffNote,'Shop handover');
    assert.deepEqual(uploaded[1].media,{});
    assert.equal(uploaded[1].base.v.first,'Sample rider');
    await page.evaluate(() => {declineReceipts(false);fitMainSync.retry(S.id);});
    await page.waitForFunction(expected => lsGet('fixture-applied') !== expected, original);
    await page.getByText('Automatic sync with the main PC is on.').waitFor();
    await waitForAcks(2);
    assert.equal(applied.length,2);

    head = {version:'c'.repeat(32),backup:false};
    customReply = {...uploaded[1].fit,v:{...uploaded[1].fit.v,bike:'Main PC bike'}};
    await page.evaluate(() => fitMainSync.retry(S.id));
    await page.waitForFunction(() => savedFit.v.bike === 'Main PC bike');
    assert.deepEqual(uploaded[2].media,{});

    await page.evaluate(() => {loseReplyAsset();changeNote('Recover the missing attachment');fitMainSync.retry(S.id);});
    await page.waitForFunction(() => lsGet('fixture-continued'));
    await page.getByText('Automatic sync with the main PC is on.').waitFor();
    await waitForAcks(5);
    assert.equal(uploaded.length,5);
    assert.deepEqual(uploaded[3].media,{});
    assert.equal(Object.keys(uploaded[4].media).length,1);
    assert.deepEqual(uploaded[4].base,uploaded[3].base);
    assert.equal(applied.length,5);

    const pulledId = 'pc_'+ '1'.repeat(64);
    const dismissedId = 'pc_'+ '2'.repeat(64);
    const deletedId = 'pc_'+ '3'.repeat(64);
    offers.set(pulledId,{version:'e'.repeat(32),fit:{id:pulledId,fit:'std',updated:789,v:{first:'PC-only rider'},photos:[]}});
    offers.set(dismissedId,{version:'b'.repeat(32)});
    offers.set(deletedId,{version:'d'.repeat(32),deleted:true});
    await page.evaluate(id => {removeFixtureFit(id);fitMainSync.retry();},dismissedId);
    await waitForPulls(1);
    await page.getByText('Receiving 1 fit from the main PC…').waitFor();
    assert.equal(await page.evaluate(id => INDEX.has(id),pulledId),false);
    assert.equal(await page.evaluate(id => lookups.get(id),dismissedId),1);
    assert.equal(await page.evaluate(id => lookups.has(id),deletedId),false);
    const pull = pulls[0];
    assert.equal(pull.id,pulledId);
    await page.close();

    releaseIncoming = true;
    page = await open();
    await page.waitForFunction(id => fitMainSync.receipt(id)?.state === 'from-main-pc',pulledId);
    await waitForAcks(6);
    assert.deepEqual(pulls,[pull]);
    const arrival = await page.evaluate(id => ({fromPC:downloaded.get(id).fit.v.first,active:S.id,
      unswitched:savedFit.v.staffNote}),pulledId);
    assert.deepEqual(arrival,{fromPC:'PC-only rider',active:'sample-rider',unswitched:'Recover the missing attachment'});

    await page.evaluate(id => {removeFixtureFit(id);fitMainSync.retry();},pulledId);
    await page.waitForFunction(id => lookups.has(id),pulledId);
    await page.getByText('Automatic sync with the main PC is on.').waitFor();
    assert.equal(pulls.length,1);

    requiresMain = true;
    await page.evaluate(() => {changeNote('Keep on this browser');fitMainSync.retry(S.id);});
    await page.waitForFunction(() => fitMainSync.status()?.needsMain);
    await page.getByText('Saved fits are waiting for a main PC to be connected.').waitFor();
    assert.equal(uploaded.length,5);
    assert.equal(await page.evaluate(() => fitMainSync.receipt(S.id).state),'saved-locally');
    assert.equal(error,undefined);
    assert.deepEqual(pageErrors,[]);
  } finally {
    await context.close();
    await browser.close();
  }
});
