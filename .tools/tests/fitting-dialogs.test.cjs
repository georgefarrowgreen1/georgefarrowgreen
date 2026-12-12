// Real studio page, local synthetic account and browser storage; no messages or reports are sent.
const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright'),{readFileSync,existsSync,mkdirSync}=require('node:fs'),{resolve,extname}=require('node:path');
const {generateKeyPairSync,createDecipheriv,privateDecrypt,constants}=require('node:crypto');
const {mkdtemp,rm}=require('node:fs/promises'),{tmpdir}=require('node:os');
const ROOT=resolve(__dirname,'../../fitting');let browser;
const DESKTOP_ROOT=resolve(ROOT,'../.tools/fit-studio-desktop');
const DESKTOP_ASSETS=new Set(['/windows.js','/windows-library.js','/windows-library.css','/windows-workspace.js','/windows-workspace.css']);
const DESKTOP_SHELL='<link rel="stylesheet" href="windows-workspace.css"><link rel="stylesheet" href="windows-library.css">'+
 '<script defer src="windows-workspace.js"></script><script defer src="windows-library.js"></script><script defer src="windows.js"></script></head>';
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
  const setup = dialog.locator('.drive-setup > summary');
  assert.equal(await dialog.locator('#gd-id').isVisible(), false);
  await setup.click();
  await dialog.locator('#gd-id').waitFor();
  for (const disclosure of [setup,dialog.locator('.gd-how > summary')])
   assert.ok(await disclosure.evaluate(e=>{const c=getComputedStyle(e),a=getComputedStyle(e,'::before');return c.display==='flex'&&c.alignItems==='center'&&c.listStyleType==='none'&&parseFloat(c.paddingLeft)>=12&&a.width==='7px';}),'disclosure uses an aligned CSS chevron instead of a platform emoji marker');
  await setup.click();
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

for (const desktop of [false, true]) test(`a delayed ${desktop ? 'Windows' : 'web'} PDF keeps its rider, share text and saved copy`, async () => {
 const ctx = await browser.newContext({viewport:{width:1260,height:900},acceptDownloads:true,serviceWorkers:'block'});
 const host = 'https://fit-pdf.test';
 try {
  if (desktop) await ctx.addInitScript(() => {
   window.fitStudioDesktop = {
    sessionInfo:async () => ({name:'Kate'}),
    libraryInfo:async () => ({name:null,isWindows:true,launchAtSignIn:false}),
    onFlush:() => {}
   };
  });
  await ctx.route('**/*', async route => {
   const url = new URL(route.request().url());
   if (url.origin !== host) return route.abort();
   if (url.pathname === '/api/me') return route.fulfill({json:{name:'Kate'}});
   if (desktop && url.pathname === '/') return route.fulfill({contentType:'text/html',
    body:readFileSync(resolve(ROOT,'index.html'),'utf8').replace('</head>',DESKTOP_SHELL)});
   const folder = desktop && DESKTOP_ASSETS.has(url.pathname) ? DESKTOP_ROOT : ROOT;
   const file = resolve(folder, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
   if (!file.startsWith(folder + '/') || !existsSync(file)) return route.fulfill({status:404,body:''});
   return route.fulfill({path:file});
  });
  const page = await ctx.newPage();
  await page.goto(host+'/');
  await page.locator('#main .step-head').waitFor();
  await page.evaluate(async desktop => {
   const images = new Map();
   const fit = (id, first, colour) => {
    const canvas = document.createElement('canvas');
    canvas.width = 40; canvas.height = 30;
    const context = canvas.getContext('2d');
    context.fillStyle = colour;
    context.fillRect(0,0,40,30);
    const src = canvas.toDataURL('image/jpeg');
    images.set(`${first} Rider`,src);
    return {...blank(), id, fit:'full', updated:1, v:{first,last:'Rider',date:'2026-12-09',fitter:'Kate'},
     photos:[{id:'photo',tag:'Before · right side',src,w:40,h:30,marks:[],cap:'',inc:true}],
     ...(desktop ? {} : {dfolder:`folder-${id}`,djson:`json-${id}`,dsynced:1})};
   };
   const alex = fit('report-alex', 'Alex','#a00'), jamie = fit('report-jamie', 'Jamie','#00a');
   await dbPut(alex);
   await dbPut(jamie);
   await openFit(alex);
   window.reportUploads = [];
   if (!desktop){
    DRIVE = {on:true, root:'drive-fixture'};
    TOKEN = {t:'fixture', exp:Date.now()+60000};
    gup = async (meta, file) => {
     window.reportUploads.push({name:file.name, fitId:meta.appProperties.pfFit, parent:meta.parents[0]});
     return {id:`pdf-${meta.appProperties.pfFit}`};
    };
   }
   navigator.canShare = () => true;
   navigator.share = async data => { window.testReportShare = {name:data.files[0].name, text:data.text}; };
   await ensureLibs();
   const capture = window.html2canvas;
   window.reportCaptures = [];
   window.html2canvas = async (element, options) => {
    const rider = element.querySelector('.rp-t, .rp-r')?.textContent;
    if (rider === 'Alex Rider' && !window.releaseReportCapture){
     await new Promise(resolve => { window.releaseReportCapture = resolve; });
    }
    window.reportCaptures.push({rider, attached:element.isConnected,
     photo:element.querySelector('.rp-ph .im').style.backgroundImage.includes(images.get(rider))});
    return capture(element, options);
   };
  }, desktop);
  await page.locator('#btn-preview').click();
  await page.locator('#ov-pdf').click();
  await page.waitForFunction(() => typeof window.releaseReportCapture === 'function');
  await page.locator('#ov [data-act="close-ov"]').click();
  await page.evaluate(async () => openFit(await dbGet('report-jamie')));
  await page.locator('#btn-preview').click();
  await page.locator('#ov-pdf').click();
  const message = page.locator('#ov-msg');
  await message.getByRole('button',{name:'Share or email…'}).click();
  assert.deepEqual(await page.evaluate(() => ({name:window.testReportShare.name, startsForJamie:window.testReportShare.text.startsWith('Hi Jamie,')})),
   {name:'Pedal Revolution Precision Fit - Jamie Rider - 2026-12-09.pdf', startsForJamie:true});
  const download = page.waitForEvent('download');
  await message.getByRole('button',{name:'Download',exact:true}).click();
  const file = await download;
  assert.equal(file.suggestedFilename(),'Pedal Revolution Precision Fit - Jamie Rider - 2026-12-09.pdf');
  assert.equal(readFileSync(await file.path()).subarray(0,5).toString(),'%PDF-');
  await page.evaluate(() => window.releaseReportCapture());
  await page.waitForFunction(() => pdfJobs.size === 0);
  if (desktop){
   const saved = await page.evaluate(async () => (await Promise.all(['report-alex','report-jamie'].map(dbGet)))
    .map(fit => ({name:fit.desktopReport?.name, prefix:new TextDecoder().decode(fit.desktopReport?.bytes.slice(0,5))})));
   assert.deepEqual(saved, [
    {name:'Pedal Revolution Precision Fit - Alex Rider - 2026-12-09.pdf',prefix:'%PDF-'},
    {name:'Pedal Revolution Precision Fit - Jamie Rider - 2026-12-09.pdf',prefix:'%PDF-'}
   ]);
  } else {
   await page.waitForFunction(() => window.reportUploads.length === 2);
   assert.deepEqual(await page.evaluate(() => window.reportUploads.sort((a,b) => a.fitId.localeCompare(b.fitId))), [
    {name:'Pedal Revolution Precision Fit - Alex Rider - 2026-12-09.pdf',fitId:'report-alex',parent:'folder-report-alex'},
    {name:'Pedal Revolution Precision Fit - Jamie Rider - 2026-12-09.pdf',fitId:'report-jamie',parent:'folder-report-jamie'}
   ]);
  }
  assert.match(await message.innerText(), /Jamie Rider/);
  assert.doesNotMatch(await message.innerText(), /Alex Rider/);
  assert.deepEqual(await page.evaluate(() => window.reportCaptures), [
   {rider:'Jamie Rider',attached:true,photo:true}, {rider:'Alex Rider',attached:true,photo:true}
  ]);
 } finally { await ctx.close(); }
});

test('mobile fitting shortcuts and multi-page rider report keep their context', async () => {
 const ctx = await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
 try {
  await ctx.route('https://studio.test/**', async route => {
   const path = new URL(route.request().url()).pathname;
   if (path === '/api/me') return route.fulfill({json:{name:'Test fitter'}});
   const file = resolve(ROOT, '.' + (path === '/' ? '/index.html' : path));
   if (!file.startsWith(ROOT + '/') || !existsSync(file)) return route.fulfill({status:404,body:''});
   return route.fulfill({path:file});
  });
  const page = await ctx.newPage();
  await page.goto('https://studio.test/');
  const compare = page.locator('.compare-fits');
  await compare.click();
  assert.equal(await page.locator('.fitc .fl:visible').count(),3);
  await compare.click();
  assert.equal(await page.locator('.fitc .fl:visible').count(),0);
  await page.locator('[data-fit="full"]').click();
  await page.locator('#rail [data-go="4"]').click();
  await page.locator('#i-sadH_ideal').press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id),'i-sadModel_ideal');
  await page.keyboard.press('Shift+Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id),'i-sadH_ideal');
  await page.locator('.bike-groups').getByText('Cockpit').click();
  assert.equal(await page.evaluate(() => document.activeElement.textContent),'Cockpit');
  await page.locator('#rail [data-go="6"]').click();
  await page.locator('[data-target="email"]').click();
  assert.equal(await page.evaluate(() => document.activeElement.id),'i-email');
  await page.evaluate(async () => {
   const fit = blank();
   fit.fit = 'tt';
   Object.assign(fit.v,{first:'Alex',last:'Rider',staffNote:'PRIVATE',legExt_pre:151,legExt_post:144,
    summary:'Assess at the next visit. '.repeat(640),stretchText:'Strength routine — Every week\n'.repeat(44)});
   for (const row of BIKE){
    fit.v[row.k + '_pre'] = row.t === 'text' ? 'Example component' : 100;
    fit.v[row.k + '_post'] = row.t === 'text' ? 'Longer example component model' : 105;
    fit.v[row.k + '_ideal'] = row.t === 'text' ? 'Example' : 110;
   }
   await dbPut(fit);
   await openFit(fit);
  });
  await page.locator('#btn-preview').click();
  await page.locator('#report-tools').waitFor();
  const pages = page.locator('#pages');
  const count = await pages.locator('.rp-page').count();
  assert.ok(count >= 6);
  assert.equal(await pages.locator('.rp-plan em').count(),44);
  assert.equal(await pages.locator('.rp-p').evaluateAll(nodes => nodes.map(n => n.textContent).join('').split('next visit.').length - 1),640);
  assert.doesNotMatch(await pages.innerText(),/PRIVATE/);
  assert.equal(await pages.locator('.rp-ang .gd').count(),0);
  assert.equal(await pages.locator('.rp-ct a[href^="mailto:"]').count(),1);
  assert.deepEqual(await pages.locator('.rp-page').evaluateAll(nodes => nodes.map(n => [n.offsetHeight, n.scrollWidth, n.innerText.slice(0,80)]).filter(([height,width]) => height !== 1123 || width > 794)),[]);
  await page.locator('[data-page="1"]').click();
  await page.locator('#report-position').filter({hasText:'Page 2 of ' + count}).waitFor();
  const width = await pages.locator('.pg-wrap').first().evaluate(w => w.offsetWidth);
  await page.locator('#report-zoom').click();
  assert.ok(await pages.locator('.pg-wrap').first().evaluate(w => w.offsetWidth) > width);
  await page.keyboard.press('Escape');
  await page.locator('#btn-preview').click();
  await page.locator('#report-tools').waitFor();
  assert.equal(await page.locator('#report-position').innerText(),'Page 1 of ' + count);
  assert.equal(await page.locator('#report-zoom').getAttribute('aria-pressed'),'false');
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

test('one private staff note follows the fit through every step and stays out of rider reports', async () => {
 const ctx = await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark',acceptDownloads:true,serviceWorkers:'block'});
 const host = 'https://staff-notes.test';
 const notes = new Map([[0,'\nPrivate studio reminder from Session.'],
  [4,'\nPrivate studio reminder edited in Bike measurements.\nKeep < this line > as typed.']]);
 let expected = '  ';
 try {
  await ctx.route(host+'/**', async route => {
   const pathname = new URL(route.request().url()).pathname;
   if (pathname === '/api/me') return route.fulfill({json:{name:'Kate'}});
   if (pathname === '/api/windows-sync/devices') return route.fulfill({json:{devices:[]}});
   const file = resolve(ROOT, '.' + (pathname === '/' ? '/index.html' : pathname));
   return file.startsWith(ROOT+'/') && existsSync(file) ? route.fulfill({path:file}) : route.fulfill({status:404,body:''});
  });
  const page = await ctx.newPage();
  const disclosure = page.locator('.staff-notes summary');
  const input = page.getByRole('textbox',{name:'Staff fitting notes'});
  const step = index => page.locator(`#rail [data-go="${index}"]`);
  await page.goto(host+'/');
  await disclosure.press('Enter');
  await input.fill('  ');
  assert.equal(await page.evaluate(() => flushFitSave()),true);
  assert.deepEqual(await page.evaluate(() => tx('readonly', store => store.getAll())),[]);
  await page.locator('[data-fit="full"]').click();
  for (let index = 0; index < 7; index++) {
   await step(index).click();
   assert.equal(await input.count(),0,'private text starts collapsed on each step');
   await disclosure.click();
   assert.equal(await input.inputValue(),expected,'each step opens the same note');
   if (notes.has(index)) {
    expected = notes.get(index);
    const progress = await step(index).innerText();
    await input.fill(expected);
    assert.equal(await step(index).innerText(),progress);
   }
  }
  await page.waitForFunction(() => saveT === null);
  assert.equal(await page.evaluate(() => saving),true);
  const original = await page.evaluate(() => S.id);
  assert.deepEqual(await page.evaluate(async () => {
   const fit = await dbGet(S.id);
   return Object.fromEntries(Object.entries(fit.v).filter(([key]) => key.startsWith('staffNote')));
  }),{staffNote:expected});
  await page.reload();
  await page.waitForFunction(id => S?.id === id,original);
  for (let index = 0; index < 7; index++) {
   await step(index).click();
   await disclosure.click();
   assert.equal(await input.inputValue(),expected);
   if (index === 3) await page.getByLabel('Notes for the rider report').fill('Rider-facing fit comments');
  }
  await page.emulateMedia({media:'print'});
  assert.equal(await disclosure.isVisible(),false);
  await page.emulateMedia({media:'screen'});
  assert.doesNotMatch(await page.locator('#mail').innerText(),/Private studio reminder/);
  assert.doesNotMatch(decodeURIComponent(await page.locator('#mailto').getAttribute('href')),/Private studio reminder/);
  await page.locator('#btn-preview').click();
  const report = page.locator('#pages');
  await report.getByText('Rider-facing fit comments').waitFor();
  assert.doesNotMatch(await report.innerText(),/Private studio reminder|Staff fitting notes/);
  await page.keyboard.press('Escape');

  await page.locator('#btn-fits').click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export backup'}).click();
  const backup = JSON.parse(readFileSync(await (await downloading).path(),'utf8'));
  const record = backup.fits.find(fit => fit.id === original);
  assert.equal(record.v.staffNote,expected);
  await page.getByRole('button',{name:'Start follow-up',exact:true}).click();
  await page.waitForFunction(id => S.follow?.of === id,original);
  await disclosure.click();
  assert.equal(await input.inputValue(),'');
  assert.deepEqual(await page.evaluate(() => Object.keys(S.v).filter(key => key.startsWith('staffNote'))),[]);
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

async function reliabilityPage(desktop){
 const context = await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 const host = 'https://reliability.test';
 if (desktop) await context.addInitScript(() => {
  window.fitStudioDesktop = {
   sessionInfo:async () => ({name:'Kate'}),
   libraryInfo:async () => ({isWindows:true}),
   onFlush:handler => {window.flushWindowsFit=handler;}
  };
 });
 await context.route(host+'/**', async route => {
  const pathname = new URL(route.request().url()).pathname;
  if (pathname === '/api/me') return route.fulfill({json:{name:'Kate',google:''}});
  if (desktop && DESKTOP_ASSETS.has(pathname)) return route.fulfill({path:resolve(DESKTOP_ROOT,'.'+pathname)});
  if (pathname === '/') {
   const html = readFileSync(resolve(ROOT,'index.html'),'utf8');
   return route.fulfill({contentType:'text/html',body:desktop?html.replace('</head>',DESKTOP_SHELL):html});
  }
  const file = resolve(ROOT,'.'+pathname);
  return file.startsWith(ROOT+'/') && existsSync(file) ? route.fulfill({path:file}) : route.fulfill({status:404,body:''});
 });
 const page = await context.newPage();
 await page.goto(host);
 await page.locator('#main .step-head').waitFor();
 return {page,context,host};
}

async function seedReliabilityFits(page,step=0){
 await page.evaluate(async step => {
  const record = (id,first) => ({...blank(),id,fit:'full',step,updated:Date.now(),
   v:{first,last:'Example',date:'2026-12-09',fitter:'Kate',bike:'Original bike'}});
  const first = record('fit-alex','Alex');
  await dbPut(first);
  await dbPut(record('fit-jamie','Jamie'));
  await openFit(first);
 },step);
}

for(const desktop of [false,true]) test(`a failed ${desktop?'Windows':'web'} save keeps edits and allows recovery`, async () => {
 const {page,context} = await reliabilityPage(desktop);
 try {
  await seedReliabilityFits(page);
  await page.evaluate(() => {
   window.interruptFitWrites = true;
   const put = IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put = function(value,...keys){
    if (window.interruptFitWrites && this.name === 'fits' && value.id === 'fit-alex') return this.transaction.abort();
    return put.call(this,value,...keys);
   };
  });
  await page.locator('#i-bike').fill('Keep this edit');
  await page.locator('#btn-fits').click();
  await page.locator('#fit-save-notice').waitFor();
  assert.equal(await page.locator('#fits').isVisible(),false);
  assert.equal(await page.locator('#i-bike').inputValue(),'Keep this edit');
  assert.equal(await page.evaluate(async () => (await dbGetMeta('fit-alex')).v.bike),'Original bike');

  const backup = page.waitForEvent('download');
  await page.getByRole('button',{name:'Export draft',exact:true}).click();
  const download = await backup;
  assert.equal(JSON.parse(readFileSync(await download.path(),'utf8')).fits[0].v.bike,'Keep this edit');

  await page.evaluate(() => {window.interruptFitWrites = false;});
  await page.getByRole('button',{name:'Retry save',exact:true}).click();
  await page.locator('#fit-save-notice').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(async () => (await dbGetMeta('fit-alex')).v.bike),'Keep this edit');
  await page.locator('#btn-fits').click();
  await page.locator('#fits [data-act="new"]').click();
  await page.waitForFunction(() => S.id !== 'fit-alex');
  assert.equal(await page.locator('#i-bike').inputValue(),'');
 } finally { await context.close(); }
});

for(const desktop of [false,true]) test(`a delayed photo stays with the originating ${desktop?'Windows':'web'} fit`, async () => {
 const {page,context} = await reliabilityPage(desktop);
 try {
  await seedReliabilityFits(page,5);
  await page.evaluate(async () => {
   const canvas = document.createElement('canvas');
   canvas.width=24; canvas.height=18;
   const decoded = await downscale(dataToBlob(canvas.toDataURL('image/jpeg')),1600);
   downscale = async () => {
    await new Promise(resolve => { window.finishPhotoDecode=resolve; });
    return decoded;
   };
   const importFiles=addFiles;
   addFiles = (...args) => {
    window.photoImport = importFiles(...args);
    return window.photoImport;
   };
  });
  await page.locator('#file').setInputFiles({name:'photo.jpg',mimeType:'image/jpeg',buffer:Buffer.from('test photo')});
  await page.waitForFunction(() => typeof window.finishPhotoDecode === 'function');
  await page.locator('#btn-fits').click();
  if (desktop) await page.locator('button.windows-fit-select[data-id="fit-jamie"]').click();
  await page.locator('#fits [data-act="fit-open"][data-id="fit-jamie"]').click();
  await page.waitForFunction(() => S.id === 'fit-jamie');
  await page.evaluate(async () => { window.finishPhotoDecode(); await window.photoImport; });

  const result = await page.evaluate(async () => {
   const first = await dbGetMeta('fit-alex');
   const last = await dbGetMeta('fit-jamie');
   const decoded = (await dbGet('fit-alex')).photos[0];
   return {first:first.photos.length,last:last.photos.length,onScreen:S.id,
    separated:Boolean(first.photos[0]?.assetId && !first.photos[0].src), full:decoded?.src.startsWith('data:image/jpeg;base64,')};
  });
  assert.deepEqual(result,{first:1,last:0,onScreen:'fit-jamie',separated:true,full:true});
 } finally { await context.close(); }
});

test('browser tabs merge separate fields and retain same-field conflicts for review', async () => {
 const {page,context,host} = await reliabilityPage(false);
 try {
  await seedReliabilityFits(page);
  const other = await context.newPage();
  await other.goto(host);
  await other.locator('#i-first').waitFor();
  await page.locator('#i-last').fill('First tab');
  assert.equal(await page.evaluate(() => flushFitSave()),true);
  await other.locator('#i-bike').fill('Second tab');
  assert.equal(await other.evaluate(() => flushFitSave()),true);
  assert.deepEqual(await page.evaluate(async () => {
   const {last,bike}=(await dbGetMeta('fit-alex')).v;
   return {last,bike};
  }),{last:'First tab',bike:'Second tab'});

  await page.evaluate(async () => openFit(await dbGetMeta('fit-alex')));
  await page.locator('#i-bike').fill('First tab bike');
  assert.equal(await page.evaluate(() => flushFitSave()),true);
  await other.locator('#i-bike').fill('Second tab bike');
  assert.equal(await other.evaluate(() => flushFitSave()),false);
  await other.locator('#fit-save-notice').waitFor();
  assert.equal(await other.locator('#i-bike').inputValue(),'Second tab bike');
  assert.equal(await page.evaluate(async () => (await dbGetMeta('fit-alex')).v.bike),'First tab bike');
  await other.getByRole('button',{name:'Use my edits',exact:true}).click();
  await other.locator('#fit-save-notice').waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(async () => {
   const {last,bike}=(await dbGetMeta('fit-alex')).v;
   return {last,bike};
  }),{last:'First tab',bike:'Second tab bike'});
 } finally { await context.close(); }
});

test('Windows fitting keeps the active measurement and context within reach', async () => {
 const ctx = await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 const host = 'https://desktop-workspace.test';
 try {
  await ctx.addInitScript(() => {
   window.fitStudioDesktop = {
    sessionInfo:async () => ({name:'Kate'}),
    libraryInfo:async () => ({name:null,isWindows:true,launchAtSignIn:false}),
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
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.goto(host+'/');
  await page.locator('#main .step-head').waitFor();
  const id = await page.evaluate(async () => {
   const fit = blank();
   Object.assign(fit,{fit:'full',step:4,updated:Date.parse('2026-12-11T14:02:00Z')});
   Object.assign(fit.v,{first:'Jamie',last:'Taylor',bike:'Giant Defy Advanced',sadH_pre:809,sadH_post:803,sadH_ideal:800,
    staffNote:'Check saddle height after the warm-up.'});
   const canvas = document.createElement('canvas');
   canvas.width=40; canvas.height=30;
   for (const [phase, colour] of [['Before','#333'],['After','#777']]) {
    const g = canvas.getContext('2d'); g.fillStyle=colour; g.fillRect(0,0,40,30);
    fit.photos.push({id:phase.toLowerCase(),tag:phase+' · right side',src:canvas.toDataURL('image/jpeg'),w:40,h:30,marks:[],cap:'',inc:true});
   }
   await dbPut(fit); lsSet(CUR,fit.id);
   return fit.id;
  });
  await page.reload();
  await page.getByRole('heading',{name:'Bike measurements',exact:true}).waitFor();
  assert.match(await page.locator('#saved').innerText(),/^Saved \d\d:\d\d$/);
  const layout = await page.evaluate(() => {
   const content = $('.windows-fit-content').getBoundingClientRect();
   const panel = $('.windows-fit-context').getBoundingClientRect();
   return {right:content.right,left:panel.left};
  });
  assert.ok(layout.left >= layout.right,'wide windows put the context beside the form');
  const note = page.getByRole('textbox',{name:'Staff fitting notes'});
  assert.equal(await note.inputValue(),'Check saddle height after the warm-up.');
  const context = page.locator('#windows-fit-context');
  const toggler = page.getByRole('button',{name:'Context',exact:true});
  const photo = context.locator('.windows-reference-image');
  assert.equal(await photo.getAttribute('alt'),'After · right side');
  await context.getByRole('button',{name:'Before',exact:true}).click();
  assert.equal(await photo.getAttribute('alt'),'Before · right side');
  await context.getByRole('button',{name:'Compare photos'}).click();
  await page.locator('#cmp').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#cmp').waitFor({state:'hidden'});

  const height = page.getByLabel('Saddle height, Post-fit',{exact:true});
  await height.fill('805');
  assert.match(await page.locator('[data-x="delta"][data-k="sadH"]').innerText(),/4 mm/);
  await height.press('Enter');
  const model = page.getByLabel('Saddle model, Post-fit',{exact:true});
  assert.equal(await model.evaluate(field => field === document.activeElement),true);
  assert.match(await page.locator('.windows-measurement-active').innerText(),/Saddle model/);
  await page.getByRole('button',{name:'Increase Saddle height, Post-fit',exact:true}).click();
  assert.equal(await height.inputValue(),'806');
  await page.evaluate(() => window.scrollTo(0,$('.btable').getBoundingClientRect().top + window.scrollY + 250));
  await page.waitForFunction(() => {
   const heading = $('.brow.hd').getBoundingClientRect(), toolbar = $('.top').getBoundingClientRect();
   return window.scrollY > 100 && heading.top >= toolbar.bottom - 1 && heading.top <= toolbar.bottom + 14;
  });
  await note.fill('Private reminder for the next step.');
  await toggler.click();
  assert.equal(await context.isVisible(),false);
  await page.locator('#pg-next').click();
  await page.getByRole('heading',{name:'Photos',exact:true}).waitFor();
  assert.equal(await context.isVisible(),false);
  await toggler.click();
  assert.equal(await note.inputValue(),'Private reminder for the next step.');
  await page.locator('#btn-preview').click();
  await page.locator('#ov').waitFor();
  assert.doesNotMatch(await page.locator('#pages').innerText(),/Private reminder for the next step/);
  await page.keyboard.press('Escape');
  await page.locator('#rail [data-go="4"]').click();
  assert.equal(await photo.getAttribute('alt'),'Before · right side');
  assert.equal(await page.evaluate(() => flushFitSave()),true);
  assert.equal(await page.evaluate(async id => (await dbGet(id)).v.sadH_post,id),806);
  await page.setViewportSize({width:430,height:800});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),true);
  assert.equal(await note.inputValue(),'Private reminder for the next step.');
  assert.deepEqual(errors,[]);
 } finally { await ctx.close(); }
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
    Object.assign(record,{id:fit.id,fit:fit.type,updated:Date.parse(fit.date),desktopArchive:fit.copy,step:fit.copy?99:4});
    Object.assign(record.v,{first:fit.name.split(' ')[0],last:fit.name.split(' ')[1],bike:fit.bike,date:fit.date,fitter:'Matt'});
    if (fit.copy) {
     record.desktopReport={name:'Alex-fit.pdf',bytes:new TextEncoder().encode('%PDF-1.4\n%%EOF\n')};
     record.v.goalNote='Reduce hand pressure on longer rides.';
     record.v.staffNote_session='Private reminder from the web fit.';
     record.v.staffNote_offbike='Private observation from the assessment.';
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
  await rows.getByRole('button',{name:/Jamie Clarke/}).click();
  await detail.getByText('Bike measurements',{exact:true}).waitFor();
  assert.notEqual(await detail.locator('#windows-fit-last-saved').innerText(),'—');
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
  await detail.getByText('Session',{exact:true}).waitFor();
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
  assert.equal(await detail.getByRole('button',{name:/^Resume fit/}).isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await detail.getByRole('button',{name:/^Resume fit/}).click();
  await library.waitFor({state:'hidden'});
  await page.locator('#i-first').waitFor();
  assert.equal(await page.locator('#i-first').inputValue(),'Alex');
  const staffNotes = page.getByRole('textbox',{name:'Staff fitting notes'});
  if (!await staffNotes.isVisible()) await page.locator('.staff-notes summary').click();
  const carriedNotes='Session\nPrivate reminder from the web fit.\n\nOff-bike assessment\nPrivate observation from the assessment.';
  assert.equal(await staffNotes.inputValue(),carriedNotes);
  await page.locator('#rail [data-go="2"]').click();
  if (!await staffNotes.isVisible()) await page.locator('.staff-notes summary').click();
  assert.equal(await staffNotes.inputValue(),carriedNotes);
  await staffNotes.fill('Updated staff reminder on Windows.');
  await page.locator('#rail [data-go="0"]').click();
  if (!await staffNotes.isVisible()) await page.locator('.staff-notes summary').click();
  assert.equal(await staffNotes.inputValue(),'Updated staff reminder on Windows.');
  await page.locator('#i-first').fill('Alex edited locally');
  assert.equal(await page.evaluate(()=>window.flushWindowsFit()),true);
  assert.equal(await page.evaluate(async()=>(await dbGet('web-original')).v.first),'Alex');
  assert.equal(await page.evaluate(async()=>(await dbGet('web-original')).v.staffNote_session),'Private reminder from the web fit.');
  assert.deepEqual(await page.evaluate(async()=>Object.fromEntries(Object.entries((await dbGet(S.id)).v)
   .filter(([key])=>key.startsWith('staffNote')))),{staffNote:'Updated staff reminder on Windows.'});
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
     const rider = n === 1 ? {first:'Rider 1',staffNote_interview:'Private staff note from browser 1'} : {phone:'07123456789'};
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
      assert.equal(encrypted.includes(Buffer.from('Private staff note')),false);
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
  assert.equal(imported.find(fit => fit.id === 'browser-1').v.staffNote_interview,'Private staff note from browser 1');
 } finally { await Promise.all(contexts.map(context => context.close())); }
});

test('Studio Sync resumes offline edits, resolves a conflict and restores the library on another PC', async () => {
 const {Miniflare,convertV4MiniflareOptions}=require('miniflare'),{build}=require('esbuild');
 const {createStudioRelay}=require(resolve(DESKTOP_ROOT,'studio-relay.cjs'));
 const {createStudioWorkspace}=require(resolve(DESKTOP_ROOT,'studio-workspace.cjs'));
 const profiles=await mkdtemp(resolve(tmpdir(),'studio-workstations-'));
 const host='https://shared-studio.test', production='https://fitting.georgefarrowgreen.com';
 const contexts=[], errors=[];
 const password='synthetic-studio-password';
 const shell=DESKTOP_SHELL.replace('</head>','<link rel="stylesheet" href="studio-sync.css">'+
  '<script defer src="studio-sync.js"></script><script defer src="studio-sync-ui.js"></script></head>');
 let mf;
 try {
  const bundled=await build({stdin:{resolveDir:resolve(ROOT,'..'),contents:`
   import {fittingHost} from './functions/_fitstudio.js';
   export default {fetch: (request,env) => fittingHost({request,env},new URL(request.url))};
  `},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',logLevel:'silent'});
  const options={modules:true,script:bundled.outputFiles[0].text,compatibilityDate:'2026-10-01',
   bindings:{FITTING_USERS:`Matt:${password},Kate:${password}`},r2Buckets:{FILES_R2:'studio-workstations'}};
  mf=new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options);

  async function workstation(name, profile){
   const signed=await mf.dispatchFetch(production+'/api/windows-session',{method:'POST',
    headers:{'Content-Type':'application/json','X-Fit-Studio-Client':'windows'},body:JSON.stringify({name,password})});
   assert.equal(signed.status,200);
   const {token}=await signed.json();
   const network={offline:false};
   const relay=createStudioRelay({file:resolve(profiles,profile+'.key'),sessionToken:()=>token,
    secureStorage:{isAvailable:()=>true,encrypt:value=>Buffer.from(value),decrypt:value=>value.toString('utf8')},
    fetch:(url,init)=>network.offline ? Promise.reject(new Error('Fixture offline')) : mf.dispatchFetch(url,init)});
   const workspace=createStudioWorkspace({relay,staffName:()=>name});
   const ctx=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
   contexts.push(ctx);
   const actions={studioInfo:relay.info,studioEnable:relay.enable,studioDisconnect:relay.disconnect,studioRecoveryKey:relay.recoveryKey,
    studioList:relay.list,studioHistory:relay.history,studioPull:workspace.pull,studioPublish:workspace.publish,
    studioResolve:workspace.resolve,studioRestore:workspace.restore};
   await ctx.exposeFunction('nativeStudioAction',(method,...args)=>actions[method](...args));
   await ctx.addInitScript(({name,methods})=>{
    window.fitStudioDesktop={sessionInfo:async()=>({name}),libraryInfo:async()=>({isWindows:true}),
     setLaunchAtSignIn:async()=>({isWindows:true,launchAtSignIn:true}),onFlush:()=>{},
     ...Object.fromEntries(methods.map(method=>[method,(...args)=>window.nativeStudioAction(method,...args)]))};
   },{name,methods:Object.keys(actions)});
   await ctx.route(host+'/**',async route=>{
    const pathname=new URL(route.request().url()).pathname;
    if (pathname === '/') return route.fulfill({contentType:'text/html',body:readFileSync(resolve(ROOT,'index.html'),'utf8')
     .replace('</head>',shell)});
    const desktop=DESKTOP_ASSETS.has(pathname)||/^\/studio-sync(?:-ui)?\.(?:js|css)$/.test(pathname);
    const root=desktop?DESKTOP_ROOT:ROOT, file=resolve(root,'.'+pathname);
    return file.startsWith(root+'/')&&existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''});
   });
   const page=await ctx.newPage();
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto(host+'/');
   await page.locator('#main .step-head').waitFor();
   return {page,relay,network};
  }
  const configure=(page,role,key)=>page.evaluate(({role,key})=>window.fitStudioWorkspace.configure(role,key),{role,key});
  const sync=page=>page.evaluate(()=>window.fitStudioWorkspace.syncNow());
  const review=page=>page.evaluate(()=>window.fitStudioWorkspace.review());
  async function openRider(page){
   await page.locator('#btn-fits').click();
   const library=page.getByRole('dialog',{name:'Fits on this device',exact:true});
   await library.locator('#fitlist').getByRole('button',{name:/Studio Sample/}).click();
   await library.getByRole('button',{name:/^Resume fit/}).click();
   await library.waitFor({state:'hidden'});
   assert.equal(await page.locator('#i-first').inputValue(),'Studio');
  }
  async function note(page,text){
   const disclosure=page.locator('.staff-notes summary');
   if (!await page.getByRole('textbox',{name:'Staff fitting notes'}).count()) await disclosure.click();
   await page.getByRole('textbox',{name:'Staff fitting notes'}).fill(text);
   await disclosure.focus();
   assert.equal(await page.evaluate(()=>flushFitSave()),true);
  }

  const central=await workstation('Matt','central');
  await central.page.locator('#btn-fits').click();
  await central.page.getByRole('button',{name:'Manage this PC',exact:true}).click();
  await central.page.getByRole('button',{name:'Set up central PC',exact:true}).click();
  await central.page.getByText('Central PC connected. Keep a copy of your recovery key.').waitFor();
  const key=await central.relay.recoveryKey();
  assert.match(key,/^STUDIO1-/);
  await central.page.keyboard.press('Escape');
  await central.page.keyboard.press('Escape');
  await central.page.locator('#i-first').fill('Studio');
  await central.page.locator('#i-last').fill('Sample');
  await note(central.page,'Initial private note');
  const id=await central.page.evaluate(()=>S.id);
  await sync(central.page);
  const initial=await central.relay.head(id);
  assert.ok(initial?.revision);
  assert.ok((await central.page.evaluate(()=>window.fitStudioWorkspace.state())).lastBackup);

  const other=await workstation('Kate','other');
  await configure(other.page,'workstation',key);
  await sync(other.page);
  await openRider(other.page);
  const previousSync = await other.page.evaluate(()=>window.fitStudioWorkspace.state().lastSynced);
  await other.page.locator('#i-frame').focus();
  await central.page.locator('#i-bike').fill('Shared road bike');
  await note(central.page,'Initial private note');
  await sync(central.page);
  await sync(other.page);
  const deferred = await other.page.evaluate(()=>window.fitStudioWorkspace.state());
  assert.equal(deferred.pending,0);
  assert.equal(deferred.incoming,1);
  assert.equal(deferred.lastSynced,previousSync);
  assert.equal(await other.page.locator('#windows-library-studio-title').textContent(),'1 studio update waiting to load');
  await other.page.locator('#i-frame').blur();
  await other.page.waitForFunction(()=>window.fitStudioWorkspace.state().incoming===0 && S.v.bike==='Shared road bike');
  central.network.offline=other.network.offline=true;
  await central.page.locator('#i-bike').fill('Studio road bike');
  await note(central.page,'Matt’s offline reminder');
  await other.page.locator('#i-frame').fill('56 cm');
  await other.page.locator('#rail [data-go="4"]').click();
  await note(other.page,'Kate’s offline reminder');
  await other.page.locator('#rail [data-go="0"]').click();
  assert.equal(await other.page.evaluate(()=>flushFitSave()),true);
  await sync(other.page);
  assert.equal(await other.page.evaluate(()=>window.fitStudioWorkspace.state().pending),1);
  assert.equal(await other.page.evaluate(()=>window.fitStudioWorkspace.state().phase),'offline');
  await other.page.evaluate(()=>lsSet(IDX, JSON.stringify({n:5,fits:[]})));
  await other.page.reload();
  assert.equal(await other.page.locator('#i-frame').inputValue(),'56 cm');
  await other.page.waitForFunction(()=>window.fitStudioWorkspace.state().role==='workstation' && window.fitStudioWorkspace.state().pending===1);
  assert.equal(await other.page.evaluate(()=>window.fitStudioWorkspace.state().pending),1);
  assert.equal(await other.page.evaluate(async id=>(await index()).has(id),id),true);

  central.network.offline=false;
  await sync(central.page);
  other.network.offline=false;
  await sync(other.page);
  const conflict=(await review(other.page)).find(fit=>fit.id===id).conflicts[0];
  assert.equal(conflict.field,'/v/staffNote');
  assert.deepEqual(new Set([conflict.local,conflict.remote]),new Set(['Matt’s offline reminder','Kate’s offline reminder']));
  assert.deepEqual(new Set([conflict.localAuthor,conflict.remoteAuthor]),new Set(['Matt','Kate']));
  await sync(central.page);
  assert.equal(await central.page.locator('#i-frame').inputValue(),'56 cm');
  assert.equal(await other.page.locator('#i-bike').inputValue(),'Studio road bike');
  const picked=conflict.local==='Kate’s offline reminder'?'local':'remote';
  await other.page.evaluate(({id,conflict,picked})=>window.fitStudioWorkspace.resolve(id,conflict,picked),{id,conflict:conflict.id,picked});
  await sync(central.page);
  assert.equal((await review(central.page)).find(fit=>fit.id===id).conflicts.length,0);

  await other.page.locator('#btn-fits').click();
  await other.page.getByRole('button',{name:'More fit actions',exact:true}).click();
  await other.page.getByRole('button',{name:'Delete',exact:true}).click();
  await other.page.getByRole('button',{name:'Tap to delete',exact:true}).click();
  await other.page.getByText('No fits on this device yet.').waitFor();
  await sync(other.page);
  assert.equal((await review(other.page)).find(fit=>fit.id===id).deleted,true);
  assert.equal((await other.relay.read(id,(await other.relay.head(id)).revision)).payload.deleted,true);

  // The replacement central PC can restore the encrypted archive while the
  // original machine is offline, using a different Windows app profile.
  central.network.offline=true;
  const replacement=await workstation('Matt','replacement');
  await configure(replacement.page,'central',key);
  await sync(replacement.page);
  assert.equal((await review(replacement.page)).find(fit=>fit.id===id).deleted,true);
  await replacement.page.evaluate(({id,revision})=>window.fitStudioWorkspace.restore(id,revision),{id,revision:initial.revision});
  await openRider(replacement.page);
  const restoredNotes = replacement.page.getByRole('textbox',{name:'Staff fitting notes'});
  if (!await restoredNotes.isVisible()) await replacement.page.locator('.staff-notes summary').click();
  assert.equal(await restoredNotes.inputValue(),'Initial private note');
  assert.deepEqual(errors,[]);
 } finally {
  await Promise.all(contexts.map(context=>context.close()));
  await mf?.dispose();
  await rm(profiles,{recursive:true,force:true});
 }
});

for (const desktop of [false,true]) {
 test(`${desktop ? 'Windows' : 'Web'} Fits searches all 1,000 fits and renders bounded pages`, async () => {
  const ctx = await browser.newContext({viewport:{width:desktop ? 1440 : 390,height:860},serviceWorkers:'block',reducedMotion:'reduce'});
  const host = 'https://large-fit-library.test';
  try {
   if (desktop) await ctx.addInitScript(() => {
    window.fitStudioDesktop = {
     sessionInfo:async () => ({name:'Kate'}), libraryInfo:async () => ({name:null,isWindows:true}), onFlush:() => {}
    };
   });
   await ctx.route(`${host}/**`, async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/me') return route.fulfill({json:{name:'Kate',google:''}});
    if (desktop && DESKTOP_ASSETS.has(path)) return route.fulfill({path:resolve(DESKTOP_ROOT,`.${path}`)});
    if (desktop && path === '/') return route.fulfill({contentType:'text/html',body:readFileSync(resolve(ROOT,'index.html'),'utf8').replace('</head>',DESKTOP_SHELL)});
    const file = resolve(ROOT,`.${path === '/' ? '/index.html' : path}`);
    return file.startsWith(`${ROOT}/`) && existsSync(file) ? route.fulfill({path:file}) : route.fulfill({status:404,body:''});
   });
   const page = await ctx.newPage(), errors = [];
   page.on('pageerror', error => errors.push(error.message));
   await page.goto(host);
   await page.locator('#main .step-head').waitFor();
   await page.evaluate(async () => {
    const fits = Array.from({length:1000},(_,i) => {
     const rider = String(i).padStart(3,'0');
     return {...blank(),id:`library-${rider}`,step:2,updated:Date.UTC(2026,10,10)-i*1000,
      v:{first:'Rider',last:rider,bike:'Road bike',email:`rider${rider}@example.test`,date:'2026-11-10',fitter:'Kate'}};
    });
    await tx('readwrite', store => { for (const fit of fits) store.put(fit); });
    const entries = await index();
    for (const fit of fits) entries.set(fit.id,summary(fit));
   });
   await page.locator('#btn-fits').click();
   const library = page.getByRole('dialog',{name:'Fits on this device',exact:true});
   const rows = library.locator('#fitlist');
   const pageRows = rows.locator(desktop ? 'tbody tr' : '.fit-row');
   const pager = library.getByRole('navigation',{name:'Fits pages'});
   const search = library.getByRole('searchbox');
   await pager.getByText('1–24 of 1000',{exact:true}).waitFor();
   assert.equal(await pageRows.count(),24);
   assert.equal(await rows.getByText('Rider 999',{exact:true}).count(),0);
   if (desktop) {
    await rows.getByRole('button',{name:/^Rider 023/}).press('ArrowDown');
    await pager.getByText('25–48 of 1000',{exact:true}).waitFor();
    const focused = rows.getByRole('button',{name:/^Rider 024/,pressed:true});
    assert.equal(await focused.evaluate(e => e === document.activeElement),true);
    await focused.press('End');
    await pager.getByText('985–1000 of 1000',{exact:true}).waitFor();
    assert.equal(await pageRows.count(),16);
    await rows.getByRole('button',{name:/^Rider 999/,pressed:true}).press('Home');
    await pager.getByText('1–24 of 1000',{exact:true}).waitFor();
    assert.equal(await rows.getByRole('button',{name:/^Rider 000/,pressed:true}).evaluate(e => e === document.activeElement),true);
    await page.setViewportSize({width:390,height:860});
   } else {
    await pager.getByRole('button',{name:'Next',exact:true}).click();
    await pager.getByText('25–48 of 1000',{exact:true}).waitFor();
    await rows.getByText('Rider 024',{exact:true}).waitFor();
    await pager.getByRole('button',{name:'Previous',exact:true}).click();
    await pager.getByText('1–24 of 1000',{exact:true}).waitFor();
   }
   await search.fill('RIDER999@EXAMPLE.TEST');
   await rows.getByText('Rider 999',{exact:true}).waitFor();
   await pager.waitFor({state:'hidden'});
   assert.equal(await pageRows.count(),1);
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);

   await page.evaluate(async () => {
    const fit = await dbGet('library-999');
    fit.v.last = 'Updated';
    await dbPut(fit);
    await dbPut({...blank(),id:'library-follow-up',follow:{of:fit.id},v:{first:'Return visit',date:'2026-12-02'}});
    await listFits();
    renderFits();
   });
   await rows.getByText('Rider Updated',{exact:true}).waitFor();
   await rows.getByText('Followed up 2 Dec',{exact:true}).waitFor();
   if (desktop) {
    await library.locator('#windows-fit-last-step').getByText('Off-bike assessment',{exact:true}).waitFor();
    await library.getByRole('button',{name:/^Resume fit/}).click();
   } else await rows.getByRole('button',{name:'Open',exact:true}).click();
   await library.waitFor({state:'hidden'});
   assert.equal(await page.evaluate(() => S.id),'library-999');
   assert.deepEqual(errors,[]);
  } finally { await ctx.close(); }
 });
}
