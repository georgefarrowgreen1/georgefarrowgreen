// Real studio page, local synthetic account and browser storage; no messages or reports are sent.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright'),{readFileSync,existsSync,mkdirSync}=require('node:fs'),{resolve,extname}=require('node:path');
const {generateKeyPairSync,createDecipheriv,privateDecrypt,constants}=require('node:crypto');
const ROOT=resolve(__dirname,'../../fitting');let browser;
const DESKTOP_ROOT=resolve(ROOT,'../.tools/fit-studio-desktop');
const DESKTOP_ASSETS=new Set(['/windows.js','/windows-library.js','/windows-library.css']);
const DESKTOP_SHELL='<link rel="stylesheet" href="windows-library.css"><script defer src="windows-library.js"></script><script defer src="windows.js"></script></head>';
before(async()=>{browser=process.env.FITTING_BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});});
after(async()=>browser?.close());
for(const width of [320,390,1440])for(const colorScheme of ['light','dark'])test(`Fit Studio tool focus and layout at ${width}px ${colorScheme}`,async()=>{
 const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,reducedMotion:width===320?'reduce':'no-preference',serviceWorkers:'block'}),errors=[];
 try{
  await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='studio.test')return r.abort();if(u.pathname==='/api/me')return r.fulfill({json:{name:'Test fitter',google:'',googleFixed:false}});const f=resolve(ROOT,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(ROOT+'/')||!existsSync(f))return r.fulfill({status:404,body:''});return r.fulfill({body:readFileSync(f),contentType:{'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.webmanifest':'application/manifest+json'}[extname(f)]||'application/octet-stream'});});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto('https://studio.test/');await p.locator('#main .step-head').waitFor();
  await p.locator('#btn-fits').click();const dialog=p.getByRole('dialog',{name:'Fits on this device',exact:true});await dialog.waitFor();
  await dialog.evaluate(async e=>{await Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{})));});
  const geometry=await dialog.evaluate(e=>{const r=e.getBoundingClientRect(),title=e.querySelector('.ttl').getBoundingClientRect(),input=e.querySelector('input[type=search]'),c=getComputedStyle(input);return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,radius:parseFloat(getComputedStyle(e).borderRadius),textInset:title.left-r.left,fieldRadius:parseFloat(c.borderRadius),fieldInset:parseFloat(c.paddingLeft)};});
  assert.ok(geometry.radius>=30&&geometry.x>=9.5&&geometry.y>=9.5&&geometry.right<=width-9.5&&geometry.bottom<=890.5,'tool window keeps rounded corners and an outer inset');assert.ok(geometry.textInset>=16&&geometry.fieldRadius>=16&&geometry.fieldInset>=14,'title and field text have breathing room inside their borders');
  assert.ok(await dialog.locator('summary').evaluate(e=>{const c=getComputedStyle(e),a=getComputedStyle(e,'::before');return c.display==='flex'&&c.alignItems==='center'&&c.listStyleType==='none'&&parseFloat(c.paddingLeft)>=12&&a.width==='7px';}),'disclosure uses an aligned CSS chevron instead of a platform emoji marker');
  assert.equal(await p.locator('.shell').evaluate(e=>e.inert),true);assert.equal(await p.locator('.top').evaluate(e=>e.inert),true);
  assert.equal(await dialog.evaluate(e=>e.contains(document.activeElement)),true,'opening moves focus into the tool');
  await p.locator('#fits-q').focus();await p.keyboard.press('Tab');assert.equal(await p.locator('[data-act="signout"]').evaluate(e=>e===document.activeElement),true,'Tab from the last field wraps to the first control');
  await p.keyboard.press('Shift+Tab');assert.equal(await p.locator('#fits-q').evaluate(e=>e===document.activeElement),true,'Shift+Tab wraps back to the last field');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  if(process.env.FITTING_SCREENSHOTS){mkdirSync(process.env.FITTING_SCREENSHOTS,{recursive:true});await p.screenshot({path:process.env.FITTING_SCREENSHOTS+`/studio-${width}-${colorScheme}.png`});}
  if(width===320)assert.equal(await dialog.evaluate(e=>e.getAnimations().length),0,'reduced motion skips the tool entrance');
  await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(await p.locator('#btn-fits').evaluate(e=>e===document.activeElement),true,'closing restores the opener');assert.equal(await p.locator('.shell').evaluate(e=>e.inert),false);
  assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
});

test('the bike form keeps Ideal separate, moves the plan, and opens older fits', async () => {
 const ctx = await browser.newContext({viewport:{width:1260,height:900},acceptDownloads:true,serviceWorkers:'block'});
 try {
  await ctx.route('https://studio.test/**', async route => {
   const p = new URL(route.request().url()).pathname;
   if (p === '/api/me') return route.fulfill({json:{name:'Test fitter'}});
   const file = resolve(ROOT, '.' + (p === '/' ? '/index.html' : p));
   if (!file.startsWith(ROOT + '/') || !existsSync(file)) return route.fulfill({status:404,body:''});
   return route.fulfill({path:file});
  });
  const p = await ctx.newPage();
  await p.goto('https://studio.test/');
  await p.locator('#main .step-head').waitFor();
  const fixture = await p.evaluate(async () => {
   const r = blank();
   Object.assign(r.v, {first:'Alex',last:'Rider',barReach_post:522,hoods_post:673,sadH_pre:809,sadH_post:803,
    ham_L:35,footbed:'Stock',stretchText:'Calf stretch — 3 × 30 seconds'});
   r.step = 4;
   await dbPut(r);
   lsSet(CUR,r.id);
   return r.id;
  });
  await p.reload();
  const fit = p.locator('#main');
  await fit.getByRole('heading',{name:'Bike measurements',exact:true}).waitFor();
  assert.equal(await fit.getByText(/^Saddle to (bar|hoods) reach$/).count(), 0);
  assert.ok(await fit.getByText('Saddle tip to bar',{exact:true}).isVisible());
  assert.ok(await fit.getByText('Saddle tip to shifter',{exact:true}).isVisible());
  await fit.getByLabel('Saddle height, Ideal',{exact:true}).fill('800');
  await fit.getByLabel('Saddle model, Ideal',{exact:true}).fill('Fixture saddle');
  await p.locator('[data-act="copy-same"]').click();
  assert.equal(await fit.getByLabel('Saddle height, Post-fit',{exact:true}).inputValue(), '803');
  assert.match(await fit.locator('[data-x="delta"][data-k="sadH"]').innerText(), /6 mm/);
  await p.locator('#rail [data-go="2"]').click();
  const plan = fit.getByLabel(/The rider’s plan/);
  assert.equal(await plan.inputValue(), 'Calf stretch — 3 × 30 seconds');
  await fit.getByRole('button',{name:'Suggest from the assessment'}).click();
  assert.match(await plan.inputValue(), /Calf stretch.*\n.*hamstring/is);
  await p.locator('#rail [data-go="6"]').click();
  assert.equal(await fit.getByLabel(/The rider’s plan/).count(), 0);
  assert.ok(await fit.getByLabel(/What we changed and why/).isVisible());
  await p.locator('#btn-preview').click();
  const report = p.locator('#pages');
  await report.getByText('Stretching & strengthening',{exact:true}).waitFor();
  const height = report.locator('tr').filter({hasText:'Saddle height'}).first();
  assert.match(await height.innerText(), /809\s*mm.*803\s*mm.*800\s*mm/s);
  assert.equal(await report.getByText(/Saddle to (bar|hoods) reach/).count(), 0);
  await p.keyboard.press('Escape');
  await p.locator('#btn-fits').click();
  const downloading = p.waitForEvent('download');
  await p.getByRole('button',{name:'Export backup'}).click();
  const backup = JSON.parse(readFileSync(await (await downloading).path(),'utf8'));
  assert.equal(backup.format,'pedal-revolution-fits');
  const record = backup.fits.find(item => item.id === fixture);
  assert.equal(record.v.sadH_ideal,800);
  assert.equal(record.v.sadH_post,803);
  assert.equal(record.v.barReach_post,522);
  assert.match(record.v.stretchText,/hamstring/i);
 } finally { await ctx.close(); }
});

for (const desktop of [false, true]) test(`Fit Studio leaves an empty ${desktop ? 'Windows' : 'web'} form unsaved`, async () => {
 const context = await browser.newContext({viewport:{width:1260,height:900},serviceWorkers:'block'});
 try {
  if (desktop) await context.addInitScript(() => {
   window.fitStudioDesktop = {
    libraryInfo:async () => ({name:null,isWindows:true,launchAtSignIn:false}),
    onFlush:handler => { window.flushWindowsFit = handler; }
   };
  });
  await context.route('https://draft-studio.test/**', async route => {
   const pathname = new URL(route.request().url()).pathname;
   if (pathname === '/api/me') return route.fulfill({json:{name:'Kate'}});
   if (pathname === '/api/windows-sync/devices') return route.fulfill({json:{devices:[]}});
   if (desktop && DESKTOP_ASSETS.has(pathname)) return route.fulfill({path:resolve(DESKTOP_ROOT,'.'+pathname)});
   if (desktop && pathname === '/') return route.fulfill({
    contentType:'text/html', body:readFileSync(resolve(ROOT,'index.html'),'utf8')
     .replace('</head>',DESKTOP_SHELL)
   });
   const file = resolve(ROOT, '.' + (pathname === '/' ? '/index.html' : pathname));
   if (!file.startsWith(ROOT + '/') || !existsSync(file)) return route.fulfill({status:404,body:''});
   return route.fulfill({path:file});
  });
  const p = await context.newPage();
  const stored = () => p.evaluate(() => tx('readonly', store => store.getAll()));
  await p.goto('https://draft-studio.test/');
  await p.getByRole('heading',{name:'Session',exact:true}).first().waitFor();
  assert.deepEqual(await stored(), []);
  assert.equal(await p.evaluate(() => lsGet(CUR)), null);
  await p.locator('[data-fit="full"]').click();
  await p.locator('#rail [data-go="6"]').click();
  await p.getByRole('button',{name:'Write it for me'}).click();
  assert.match(await p.locator('#summary-msg').innerText(), /Add before and after measurements/);
  assert.equal(await p.locator('#i-summary').inputValue(), '');
  await p.getByRole('button',{name:'+ Add product',exact:true}).click();
  if (desktop) assert.equal(await p.evaluate(() => window.flushWindowsFit()), true);
  await p.locator('#btn-fits').click();
  const library = p.locator('#fitlist');
  await library.getByText('No fits on this device yet.').waitFor();
  assert.deepEqual(await stored(), []);
  await p.getByRole('button',{name:'+ New fit',exact:true}).click();
  await p.locator('#i-phone').waitFor();
  assert.deepEqual(await stored(), []);
  const field = desktop ? 'date' : 'fitter';
  if (desktop) await p.locator('#i-date').fill('2026-08-21');
  else await p.locator('[data-seg="fitter"][data-val="Matt"]').click();
  if (desktop) assert.equal(await p.evaluate(() => window.flushWindowsFit()), true);
  await p.locator('#btn-fits').click();
  await library.getByText('Rider not named yet').waitFor();
  const [session] = await stored();
  assert.equal(session.v[field], desktop ? '2026-08-21' : 'Matt');
  assert.deepEqual(session.v.sessionEdits, [field]);
  await p.keyboard.press('Escape');
  await p.locator('#i-phone').fill('07123456789');
  if (desktop) assert.equal(await p.evaluate(() => window.flushWindowsFit()), true);
  await p.locator('#btn-fits').click();
  await library.getByText('Rider not named yet').waitFor();
  const [fit] = await stored();
  assert.equal(fit.v.phone, '07123456789');
  assert.equal(await p.evaluate(() => lsGet(CUR)), fit.id);
  await p.reload();
  assert.equal(await p.locator('#i-phone').inputValue(), '07123456789');
  await p.locator('#btn-fits').click();
  // A write that had already started when Delete was tapped must finish before removal.
  await p.evaluate(() => {
   const blocker = new Promise(resolve => { window.finishQueuedFitSave = resolve; });
   saving = saving.then(() => blocker);
   void writeNow();
  });
  if (desktop) {
   await p.getByRole('button',{name:'More fit actions',exact:true}).click();
   await p.getByRole('button',{name:/^Delete (fit|record)$|^Delete$/}).click();
   await p.getByRole('button',{name:'Tap to delete',exact:true}).click();
  } else {
   await library.getByRole('button',{name:'Delete',exact:true}).click();
   await library.getByRole('button',{name:'Tap to delete',exact:true}).click();
  }
  await p.waitForFunction(id => S.id !== id, fit.id);
  await p.evaluate(() => window.finishQueuedFitSave(true));
  await library.getByText('No fits on this device yet.').waitFor();
  assert.deepEqual(await stored(), []);
  assert.equal(await p.evaluate(() => lsGet(CUR)), null);
 } finally { await context.close(); }
});

test('Windows Fits keeps selected records usable across search, sync and device settings', async () => {
 const ctx = await browser.newContext({viewport:{width:1640,height:930},acceptDownloads:true,reducedMotion:'reduce',serviceWorkers:'block'});
 const host = 'https://desktop-library.test';
 try {
  await ctx.addInitScript(() => {
   const state = window.libraryFixture = {incoming:null,acknowledged:[],checks:0};
   window.fitStudioDesktop = {
    sessionInfo:async () => ({name:'Studio fitter'}),
    libraryInfo:async () => ({name:null,isWindows:true,launchAtSignIn:true}),
    syncInfo:async () => ({status:'connected'}),
    syncInbox:async () => ({status:'connected',items:state.incoming ? [{fitId:state.incoming.id}] : []}),
    receiveSyncedFit:async () => state.incoming,
    acknowledgeSyncedFit:async item => {state.acknowledged.push(item.fitId);state.incoming=null;},
    updateInfo:async () => ({status:'current',version:'1.3.0'}),
    checkForUpdate:async () => {state.checks++;return {status:'ready',version:'1.3.0',available:'1.3.1'};},
    onFlush:handler => {window.flushWindowsFit=handler;}
   };
  });
  await ctx.route(host+'/**', async route => {
   const pathname = new URL(route.request().url()).pathname;
   if (DESKTOP_ASSETS.has(pathname)) return route.fulfill({path:resolve(DESKTOP_ROOT,'.'+pathname)});
   if (pathname === '/') return route.fulfill({contentType:'text/html',body:readFileSync(resolve(ROOT,'index.html'),'utf8').replace('</head>',DESKTOP_SHELL)});
   const file = resolve(ROOT,'.'+pathname);
   return file.startsWith(ROOT+'/') && existsSync(file) ? route.fulfill({path:file}) : route.fulfill({status:404,body:''});
  });
  const page = await ctx.newPage(), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(host+'/');
  await page.locator('#main .step-head').waitFor();
  await page.evaluate(async () => {
   for (const fit of [
    {id:'web-original',type:'full',name:'Alex Morgan',bike:'Trek Domane',date:'2026-12-02',copy:true},
    {id:'local-original',type:'std',name:'Jamie Clarke',bike:'Giant Defy',date:'2026-12-01',copy:false}
   ]) {
    const record = blank();
    Object.assign(record,{id:fit.id,fit:fit.type,updated:Date.parse(fit.date),desktopArchive:fit.copy});
    Object.assign(record.v,{first:fit.name.split(' ')[0],last:fit.name.split(' ')[1],bike:fit.bike,date:fit.date,fitter:'Matt'});
    if (fit.copy) {
     record.desktopReport={name:'Alex-fit.pdf',bytes:new TextEncoder().encode('%PDF-1.4\n%%EOF\n')};
     record.v.goalNote='Reduce hand pressure on longer rides.';
    }
    await dbPut(record);
   }
  });
  await page.locator('#btn-fits').click();
  const library = page.getByRole('dialog',{name:'Fits on this device',exact:true});
  const rows = library.locator('#fitlist');
  const detail = library.locator('.windows-fit-preview');
  const search = library.getByRole('searchbox',{name:'Search by rider or bike'});
  assert.equal(await search.evaluate(input=>input===document.activeElement),true);
  await rows.getByText('Alex Morgan',{exact:true}).waitFor();
  await rows.getByText('Jamie Clarke',{exact:true}).waitFor();
  assert.ok(await rows.getByText('Web copy',{exact:true}).isVisible());
  assert.ok(await rows.getByText('Windows fit',{exact:true}).isVisible());
  await library.getByRole('button',{name:/^Follow-ups/}).click();
  await rows.getByText('Alex Morgan',{exact:true}).waitFor();
  assert.equal(await rows.getByText('Jamie Clarke',{exact:true}).count(),0);
  await library.getByRole('button',{name:/^All fits/}).click();
  await search.fill('Giant');
  await rows.getByText('Jamie Clarke',{exact:true}).waitFor();
  assert.equal(await rows.getByText('Alex Morgan',{exact:true}).count(),0);
  await search.fill('');
  await rows.getByRole('button',{name:/Alex Morgan/}).click();
  await detail.getByText('Alex Morgan',{exact:true}).waitFor();
  await library.getByText('Reduce hand pressure on longer rides.',{exact:true}).waitFor();

  const manage = library.getByRole('button',{name:'Manage this PC',exact:true});
  await manage.click();
  const settings = page.getByRole('dialog',{name:'Manage this PC',exact:true});
  await settings.waitFor();
  await settings.getByText('Signed in as Studio fitter',{exact:true}).waitFor();
  await settings.getByRole('button',{name:'Check for updates',exact:true}).click();
  await settings.getByRole('button',{name:'Restart to update',exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await settings.waitFor({state:'hidden'});
  assert.equal(await library.isVisible(),true);
  assert.equal(await manage.evaluate(button=>button===document.activeElement),true);

  await page.evaluate(() => {
   const fit = blank();
   Object.assign(fit,{id:'newly-synced',fit:'full',updated:Date.now()});
   Object.assign(fit.v,{first:'New',last:'Arrival',bike:'Canyon Endurace',date:'2026-12-09'});
   window.libraryFixture.incoming=fit;
  });
  await library.getByRole('button',{name:'Sync now',exact:true}).click();
  await rows.getByText('New Arrival',{exact:true}).waitFor();
  await page.waitForFunction(()=>window.libraryFixture.acknowledged.includes('newly-synced'));
  assert.equal(await detail.getByText('Alex Morgan',{exact:true}).isVisible(),true);
  await detail.getByRole('button',{name:'More fit actions',exact:true}).click();
  const download = page.waitForEvent('download');
  await detail.getByRole('button',{name:/Save (web )?(report|PDF)/i}).click();
  assert.equal((await download).suggestedFilename(),'Alex-fit.pdf');
  await page.setViewportSize({width:760,height:690});
  assert.equal(await detail.getByRole('button',{name:/^Open fit/}).isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await detail.getByRole('button',{name:/^Open fit/}).click();
  await library.waitFor({state:'hidden'});
  await page.locator('#i-first').waitFor();
  assert.equal(await page.locator('#i-first').inputValue(),'Alex');
  await page.locator('#i-first').fill('Alex edited locally');
  assert.equal(await page.evaluate(()=>window.flushWindowsFit()),true);
  assert.equal(await page.evaluate(async()=>(await dbGet('web-original')).v.first),'Alex');
  assert.equal(await page.evaluate(()=>!!S.desktopArchive),false);
  await page.locator('#btn-fits').click();
  await rows.getByRole('button',{name:/New Arrival/}).click();
  await detail.getByRole('button',{name:'More fit actions',exact:true}).click();
  await detail.getByRole('button',{name:/^Delete copy/}).click();
  await detail.getByRole('button',{name:'Confirm removal',exact:true}).click();
  await rows.getByText('New Arrival',{exact:true}).waitFor({state:'detached'});
  assert.equal(await page.evaluate(async()=>(await dbGet('web-newly-synced')).desktopRemoved),true);
  await rows.getByRole('button',{name:'Alex Morgan',exact:false}).click();
  await detail.getByRole('button',{name:'Start follow-up',exact:true}).click();
  await page.waitForFunction(()=>S.follow?.of==='web-original');
  assert.deepEqual(errors,[]);
 } finally {await ctx.close();}
});

test('Fit Studio offers the installer and automatically sends existing fits from independent browser profiles', async () => {
 const host = 'https://synced-studio.test';
 const {publicKey, privateKey} = generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'der'}});
 const device = {id:'12a4b6c8'+'d'.repeat(56), publicKey:publicKey.toString('base64url')};
 const paired = [], parts = new Map(), imported = [], contexts = [];
 try {
  for (const number of [1,2]) {
   const ctx = await browser.newContext({serviceWorkers:'block'});contexts.push(ctx);
   await ctx.addInitScript(n => {
    const opening = indexedDB.open('pr-fitting',1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('fits',{keyPath:'id'});
    opening.onsuccess = () => {
     const db=opening.result, tx=db.transaction('fits','readwrite');
     const rider = n === 1 ? {first:'Rider 1'} : {phone:'07123456789'};
     tx.objectStore('fits').add({id:'browser-'+n, fit:'full', updated:n, v:rider, photos:[]});
     tx.objectStore('fits').add({id:'old-empty',fit:'full',step:2,updated:n,v:{date:'2026-12-10',fitter:'Kate'},photos:[]});
     localStorage.setItem('pr-fitting-open','old-empty');
     localStorage.setItem('pr-fitting-index', JSON.stringify({n:4,fits:[
      {id:'browser-'+n,fit:'full',updated:n,b:n !== 1,v:{first:rider.first || ''}},
      {id:'old-empty',fit:'full',updated:n,b:true,v:{date:'2026-12-10',fitter:'Kate'}}
     ]}));
     tx.oncomplete=()=>db.close();
    };
   },number);
   await ctx.route(host+'/**', async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/api/me') return route.fulfill({json:{name:'Test fitter',windowsInstaller:true}});
    if (pathname === '/api/windows-sync/devices') {
     if (route.request().method() === 'POST') {
      assert.deepEqual(route.request().postDataJSON(),device); paired.push(device);
      return route.fulfill({json:{ok:true}});
     }
     return route.fulfill({json:{devices:paired}});
    }
    if (pathname.startsWith('/api/windows-sync/transfer/')) {
     const [selected, fitId, revision, transferId, part] = pathname.split('/').slice(-5);
     const key = [fitId,revision,transferId].join('/');
     assert.equal(selected,device.id);
     if (part !== 'manifest') {
      const encrypted = route.request().postDataBuffer();
      assert.equal(encrypted.includes(Buffer.from('Rider ')),false);
      parts.set(key+'/'+part, encrypted);
     } else {
      const {count,wrappedKey} = route.request().postDataJSON();
      const aes = privateDecrypt({key:privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from(wrappedKey,'base64url'));
      const decoded = [];
      for (let at=0;at<count;at++){
       const aad = key+'/'+at, data = parts.get(aad);
       const cipher = createDecipheriv('aes-256-gcm',aes,data.subarray(0,12));
       cipher.setAAD(Buffer.from(aad)); cipher.setAuthTag(data.subarray(-16));
       decoded.push(cipher.update(data.subarray(12,-16)),cipher.final());
      }
      imported.push(JSON.parse(Buffer.concat(decoded).toString('utf8')));
     }
     return route.fulfill({json:{ok:true}});
    }
    const file = resolve(ROOT,'.'+(pathname==='/'?'/index.html':pathname));
    if (!file.startsWith(ROOT+'/') || !existsSync(file)) return route.fulfill({status:404,body:''});
    return route.fulfill({path:file});
   });
   const p = await ctx.newPage();
   await p.goto(host + '/');
   await p.locator('#main .step-head').waitFor();
   assert.equal(await p.evaluate(() => lsGet(CUR)), null);
   if (number===1) {
    await p.evaluate(value => { location.hash = value; },'connect-windows='+device.id+'.'+device.publicKey);
    const dialog = p.getByRole('dialog',{name:'Connect the Windows app'});
    assert.equal(await dialog.locator('#win-pair-code').innerText(),'12A4B6C8');
    await dialog.getByRole('button',{name:'Connect Windows app'}).click();
    await dialog.waitFor({state:'hidden'});
   }
   await p.locator('#btn-fits').click();
   assert.equal(await p.locator('#fitlist .fit-row').count(), 1);
   assert.equal(await p.evaluate(async () => (await dbGet('old-empty')).v.fitter), 'Kate');
   const link = p.getByRole('link',{name:'Download for Windows (x64)'});
   assert.equal(await link.getAttribute('href'),'api/windows-installer');
   assert.ok(await link.isVisible());
   await p.getByText('Automatic Windows sync is on.').waitFor();
  }
  assert.deepEqual(imported.map(fit => [fit.id,fit.v.first || fit.v.phone]),[['browser-1','Rider 1'],['browser-2','07123456789']]);
 } finally { await Promise.all(contexts.map(context => context.close())); }
});
