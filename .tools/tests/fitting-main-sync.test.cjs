const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {mkdtemp, readFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {resolve} = require('node:path');
const {chromium, webkit} = require('playwright');
const {Miniflare, convertV4MiniflareOptions} = require('miniflare');
const {createNativeSync} = require('../fit-studio-desktop/native-sync.cjs');

const root = resolve(__dirname,'../../fitting');
const desktop = resolve(__dirname,'../fit-studio-desktop');
const host = 'https://fitting.georgefarrowgreen.com';
const assets = ['windows-workspace.js','windows-workspace.css','windows-library.js','windows-library.css','windows.js'];

test('main PC shares missing fits with fresh browsers, exchanges edits and reviews competing changes', {timeout:70000}, async () => {
 const browser = process.env.FITTING_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 const dir = await mkdtemp(resolve(tmpdir(),'fit-main-sync-'));
 const miniflare = new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',r2Buckets:['FILES_R2']}));
 try {
  const {fitStudioSync} = await import('../../functions/_fitstudio-sync.js');
  const {fitStudioLive} = await import('../../functions/_fitstudio-live.js');
  const env = {FITTING_USERS:'Kate:fixture password',FILES_R2:await miniflare.getR2Bucket('FILES_R2')};
  const signedIn = async req => req.headers.get('Cookie') === '__Host-fit=fixture' ? 'Kate' : null;
  const handle = request => fitStudioSync(request,env,new URL(request.url).pathname.slice('/api/windows-sync/'.length),
   signedIn);
  const safeStorage = {isAvailable:()=>true,encrypt:text=>Buffer.from(text),decrypt:bytes=>bytes.toString('utf8')};
  let pairing;
  const native = createNativeSync({file:resolve(dir,'pairing'),secureStorage:safeStorage,openExternal:url=>{pairing=url;},
   fetch:(address,options) => handle(new Request(address,options))});
  await native.connectSync();
  const [device,publicKey] = new URL(pairing).hash.split('=')[1].split('.');
  const paired = await handle(new Request(host+'/api/windows-sync/devices',{method:'POST',
   headers:{Origin:host,Cookie:'__Host-fit=fixture','Content-Type':'application/json'},body:JSON.stringify({id:device,publicKey})}));
  assert.equal(paired.status,200);
  await native.syncInbox();

  let webOffline = false;
  let driveMirror, driveReads = 0;
  const received = [];
  const open = async isDesktop => {
   const context = await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
   if (isDesktop) {
    await context.exposeFunction('syncCall',async (method,args) => {
     if (method === 'listLibrary') return {entries:driveMirror ? [{key:'mirror',stamp:'one'}] : [],skipped:0};
     if (method === 'readLibraryFit'){ driveReads++; return {fit:driveMirror}; }
     const value = await native[method](...args);
     if (method === 'receiveSyncedFit' && value.bridge === 2) received.push(value);
     return value;
    });
    await context.addInitScript(() => {
     const methods = ['syncInfo','setMainSync','syncInbox','receiveSyncedFit','finishSyncedFit','publishSyncHead',
      'acknowledgeSyncedFit','listLibrary','readLibraryFit'];
     window.fitStudioDesktop = {sessionInfo:async()=>({name:'Kate'}),libraryInfo:async()=>({isWindows:true,name:'Test Drive'}),onFlush:()=>{},
      ...Object.fromEntries(methods.map(method => [method,(...args)=>syncCall(method,args)]))};
    });
   }
   await context.route('**/*',async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== host) return route.abort();
    if (url.pathname.startsWith('/api/windows-sync/')) {
     if (webOffline) return route.abort();
     const headers = {...request.headers(),origin:host,cookie:'__Host-fit=fixture'};
     const method = request.method();
     const response = await handle(new Request(url,{method,headers,body:request.postDataBuffer() || undefined}));
     return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    }
    if (url.pathname.startsWith('/api/fit-live/')) {
     const headers = {...request.headers(),origin:host,cookie:'__Host-fit=fixture'};
     const response = await fitStudioLive(new Request(url,{method:request.method(),headers,body:request.postDataBuffer() || undefined}),
      env,url.pathname.slice('/api/fit-live/'.length),{signedIn,windowsSessionOf:async()=>null,staffNames:()=>['Kate']});
     return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    }
    if (url.pathname === '/api/me') return route.fulfill({json:{name:'Kate'}});
    if (url.pathname === '/') {
     let html = await readFile(resolve(root,'index.html'),'utf8');
     if (isDesktop) html = html.replace('</head>',assets.map(file=>file.endsWith('.js') ? `<script defer src="${file}"></script>` : `<link rel="stylesheet" href="${file}">`).join('')+'</head>');
     return route.fulfill({body:html,contentType:'text/html'});
    }
    const name = url.pathname.substring(1);
    if (!/^[a-z0-9-./]+$/i.test(name) || name.includes('..')) return route.abort();
    const file = resolve(isDesktop && assets.includes(name) ? desktop : root,name);
    try { return await route.fulfill({path:file}); }
    catch (_) { return route.fulfill({status:404,body:''}); }
   });
   const page = await context.newPage(), errors = [];
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto(host);
   await page.locator('#main .step-head').waitFor();
   return {page,errors};
  };

  const pc = await open(true);
  await pc.page.locator('#btn-fits').click();
  await pc.page.getByRole('button',{name:'Manage this PC',exact:true}).click();
  await pc.page.getByRole('button',{name:'Make this the main PC',exact:true}).click();
  await pc.page.getByRole('button',{name:'Remove main PC role',exact:true}).waitFor();
  await pc.page.keyboard.press('Escape');
  await pc.page.keyboard.press('Escape');
  const web = await open(false);
  const browsers = [web];
  await web.page.waitForFunction(() => !!window.fitMainSync);
  await web.page.evaluate(async () => {
   const canvas = document.createElement('canvas');
   canvas.width=24; canvas.height=18;
   const fit = {...blank(),id:'shared-rider',fit:'full',updated:Date.now(),v:{first:'Sam',bike:'Road bike',fitter:'Kate',date:'2026-12-11',sadH_post:780},
    photos:[{id:'photo-before',tag:'Before · right side',src:canvas.toDataURL('image/jpeg'),w:24,h:18,inc:true,marks:[]},
     {id:'legacy-image',tag:'Other',src:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',w:1,h:1,inc:true,marks:[]}]};
   await dbPut(fit); await openFit(fit);
   await captureBridgeFit(fit.id,null,{full:true});
   fitMainSync.retry(fit.id);
  });

  const pump = async predicate => {
   for (let step=0;step<65;step++) {
    if (await predicate()) return;
    await pc.page.evaluate(() => document.dispatchEvent(new Event('fit-desktop-library')));
    await Promise.all(browsers.map(({page}) => page.evaluate(() => fitMainSync.retry())));
    await new Promise(resolve => setTimeout(resolve,200));
   }
   const receipts = await Promise.all(browsers.map(({page}) => page.evaluate(async () => ({
    main:fitMainSync.status(),saved:[...(await index()).keys()].map(id => [id,fitMainSync.receipt(id)])
   }))));
   const detail = await pc.page.locator('#windows-web-status').textContent();
   assert.fail(`Fit Studio copies did not finish syncing. Browser receipts ${JSON.stringify(receipts)}. Windows status ${detail}.`);
  };
  const webValue = key => web.page.evaluate(async key => (await dbGetMeta('shared-rider'))?.v[key],key);
  const pcValue = key => pc.page.evaluate(async key => (await dbGetMeta('web-shared-rider'))?.v[key],key);
  const status = () => web.page.evaluate(() => fitMainSync.receipt('shared-rider')?.state);
  await pump(async () => await status() === 'stored' && await pcValue('first') === 'Sam');
  assert.equal(Object.keys(received[0].media).length,2);
  assert.match(await pc.page.evaluate(async () => (await dbGet('web-shared-rider')).photos[1].src),/^data:image\/jpeg;/);
  assert.match(await web.page.evaluate(async () => (await dbGet('shared-rider')).photos[1].src),/^data:image\/gif;/);
  assert.equal(await pc.page.evaluate(async () => (await dbGetMeta('web-shared-rider')).desktopArchive),undefined);

  await pc.page.evaluate(async () => { await openFit(await dbGetMeta('web-shared-rider')); S.v.staffNote='Check comfort'; save(); await flushFitSave(); });
  await web.page.evaluate(async () => { S.v.bike='Updated browser bike'; save(); await flushFitSave(); });
  await pump(async () => await webValue('staffNote') === 'Check comfort' && await pcValue('bike') === 'Updated browser bike');
  assert.ok(received.length > 1 && received.slice(1).every(packet => Object.keys(packet.media).length === 0));
  assert.ok(received.some(packet => packet.delta && packet.fit.v.bike === 'Updated browser bike' && !Object.hasOwn(packet.fit.v,'first')));

  webOffline = true;
  await pc.page.evaluate(async () => { S.v.sadH_post=782; save(); await flushFitSave(); });
  await web.page.evaluate(async () => { S.v.sadH_post=785; save(); await flushFitSave(); });
  webOffline = false;
  await pump(async () => await status() === 'conflict');
  assert.equal(await pcValue('sadH_post'),782);
  assert.equal(await webValue('sadH_post'),785);
  await web.page.getByRole('button',{name:'Review sync changes',exact:true}).click();
  const review = web.page.getByRole('dialog',{name:'Review sync changes'});
  assert.match(await review.innerText(),/Saddle height/);
  await review.getByRole('button',{name:'Keep browser values',exact:true}).click();
  await pump(async () => await pcValue('sadH_post') === 785 && await status() === 'stored');
  assert.equal(await web.page.evaluate(async () => saveReportToFit('shared-rider',
   {name:'Example.pdf',bytes:new TextEncoder().encode('%PDF-1.4\n%%EOF')})),true);
  await pump(() => pc.page.evaluate(async () => (await dbGetMeta('web-shared-rider'))?.desktopReport?.name === 'Example.pdf'));
  assert.equal(await pc.page.evaluate(async () => new TextDecoder().decode((await dbGet('web-shared-rider')).desktopReport.bytes)),'%PDF-1.4\n%%EOF');
  assert.equal(await pc.page.evaluate(async () => (await tx('readonly',store=>store.getAllKeys())).length),1);

  const windowsId = 'windows-origin';
  const browserId = `pc_${createHash('sha256').update(windowsId).digest('hex')}`;
  await pc.page.evaluate(async id => {
   const image = document.createElement('canvas');
   image.width=32; image.height=20;
   await dbPut({...blank(),id,fit:'full',updated:Date.now(),v:{first:'Riley',staffNote:'Check riding position'},
    photos:[{id:'native-photo',tag:'After · right side',src:image.toDataURL('image/png'),w:32,h:20,inc:true,marks:[]}],
    follow:{of:'web-shared-rider',date:'2026-12-11',fitter:'Kate'},
    desktopReport:{name:'Windows report.pdf',bytes:new TextEncoder().encode('%PDF-1.4\nWindows report\n%%EOF')}});
   await dbPut({...blank(),id:'withdrew-before-sync',v:{first:'Withdrawn rider'},updated:Date.now()});
  },windowsId);
  const heads = async () => {
   const response = await handle(new Request(`${host}/api/windows-sync/heads/${device}`,{headers:{Cookie:'__Host-fit=fixture'}}));
   assert.equal(response.status,200);
   return (await response.json()).items;
  };
  const withdrawn = `pc_${createHash('sha256').update('withdrew-before-sync').digest('hex')}`;
  await pump(async () => (await heads()).some(head => head.fitId === withdrawn && !head.deleted));
  await pc.page.evaluate(() => deleteFit('withdrew-before-sync'));
  await pump(async () => (await heads()).some(head => head.fitId === withdrawn && head.deleted));

  const fresh = await open(false);
  browsers.push(fresh);
  await fresh.page.waitForFunction(() => !!window.fitMainSync);
  await fresh.page.locator('#btn-fits').click();
  await pump(() => fresh.page.evaluate(id =>
   [id,'shared-rider'].every(fit => fitMainSync.receipt(fit)?.state === 'from-main-pc'),browserId));
  await fresh.page.locator('#fitlist .fit-row').filter({hasText:'Riley'}).getByText('Received from main PC',{exact:true}).waitFor({timeout:5000});
  assert.deepEqual(await fresh.page.evaluate(async id => {
   const incoming = await dbGet(id), other = await dbGet('shared-rider');
   return {ids:await tx('readonly',store=>store.getAllKeys()),draft:blankFit(S),
    note:incoming.v.staffNote,follow:incoming.follow.of,photo:incoming.photos[0].src.split(';')[0],
    report:new TextDecoder().decode(incoming.desktopReport.bytes),
    otherName:other.v.first,otherReport:other.desktopReport.name,otherPhotos:other.photos.length};
  },browserId),{ids:[browserId,'shared-rider'],draft:true,note:'Check riding position',follow:'shared-rider',
   photo:'data:image/png',report:'%PDF-1.4\nWindows report\n%%EOF',otherName:'Sam',otherReport:'Example.pdf',otherPhotos:2});
  assert.ok(received.some(packet => packet.pull && packet.known.length === 0));

  await fresh.page.locator(`[data-act="fit-open"][data-id="${browserId}"]`).click();
  await fresh.page.waitForFunction(id => S.id === id,browserId);
  await fresh.page.evaluate(async () => {S.v.sadH_ideal=790; save(); await flushFitSave();});
  await pump(() => pc.page.evaluate(async id => (await dbGetMeta(id))?.v.sadH_ideal === 790,windowsId));
  driveMirror = await fresh.page.evaluate(id => dbGet(id),browserId);
  await pc.page.evaluate(() => document.querySelector('[data-act="windows-sync"]').click());
  await pump(async () => driveReads > 0 && await pc.page.locator('[data-act="windows-sync"]').getAttribute('aria-disabled') === 'false');
  assert.deepEqual(await pc.page.evaluate(() => tx('readonly',store=>store.getAllKeys())),
   ['web-shared-rider','windows-origin','withdrew-before-sync']);
  assert.equal(await pc.page.evaluate(async id => (await dbGetMeta(id)).follow.of,windowsId),'web-shared-rider');

  await fresh.page.locator('#btn-fits').click();
  const remove = fresh.page.locator(`[data-act="fit-del"][data-id="${browserId}"]`);
  await remove.click();
  await remove.click();
  await remove.waitFor({state:'detached'});
  await fresh.page.reload();
  await fresh.page.waitForFunction(() => !!window.fitMainSync);
  await fresh.page.getByText('Automatic sync with the main PC is on.',{exact:true}).waitFor({state:'attached'});
  assert.equal(await fresh.page.evaluate(async id => (await dbGetMeta(id))?.browserRemoved,browserId),true);
  assert.equal(await pc.page.evaluate(async id => (await dbGetMeta(id)).v.sadH_ideal,windowsId),790);

  await pc.page.evaluate(() => deleteFit('web-shared-rider'));
  await pump(async () => await status() === 'removed');
  assert.equal(await webValue('sadH_post'),785);
  assert.equal(await pc.page.evaluate(async () => (await dbGetMeta('web-shared-rider')).studioDeleted),true);
  await pc.page.evaluate(async () => {
   const fit = await dbGetMeta('web-shared-rider');
   await dbPut({...fit,studioDeleted:false,v:{...fit.v,sadH_post:786}});
  });
  await pump(async () => await webValue('sadH_post') === 786 && await status() === 'from-main-pc');
  assert.deepEqual([...pc.errors,...web.errors,...fresh.errors],[]);
 } finally {
  await browser.close();
  await miniflare.dispose();
  await rm(dir,{recursive:true,force:true});
 }
});
