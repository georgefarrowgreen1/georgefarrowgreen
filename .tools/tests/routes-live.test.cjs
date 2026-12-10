const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('node:http'),{readFile,mkdir}=require('node:fs/promises'),{readFileSync,existsSync}=require('node:fs'),{resolve,extname}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium,webkit}=require('playwright');
const ROOT=resolve(__dirname,'../..'),route=JSON.parse(readFileSync(resolve(__dirname,'fixtures/cycling-loop.json')));
const trialModules = new Map([
 ['/api/fitness/time-trial/model', 'model.js'],
 ['/api/fitness/time-trial/simulation.js', 'simulation.js'],
 ['/api/fitness/time-trial/comparison.js', 'comparison.js'],
]);
let server,browser,origin;
before(async()=>{const {FIT_SECURITY}=await import(pathToFileURL(resolve(ROOT,'functions/_fitapp.js')));server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://test').pathname;if(p==='/test-live.html'){res.setHeader('Content-Type','text/html');res.setHeader('Content-Security-Policy',FIT_SECURITY['Content-Security-Policy']);res.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fitness/styles.css"><link rel="stylesheet" href="/fitness/roof/fitness.css"><link rel="stylesheet" href="/fitness/roof/fxviews.css"><link rel="stylesheet" href="/fitness/routes.css"><link rel="stylesheet" href="/fitness/routes-preview.css"><body class="fr-preview"><main class="m-fitness fr-preview-main"><section id="routes"></section><section id="today" hidden></section></main></html>');return;}const file=resolve(ROOT,'.'+p);if(!file.startsWith(ROOT+'/'))throw Error();res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'})[extname(file)]||'text/plain');res.end(await readFile(file));}catch{res.writeHead(404);res.end('Not found');}});await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;browser=process.env.WEB_UI_BROWSER==='webkit'?await webkit.launch():await chromium.launch({...((process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||existsSync('/usr/bin/chromium'))?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium'}:{}),headless:true,args:['--no-sandbox']});});
after(async()=>{await browser?.close();await new Promise(r=>server.close(r));});
async function open({width=390,theme='light',geo='ok',metric=true,backend}={}){
 const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme,locale:'en-GB',timezoneId:'Europe/London',geolocation:{latitude:route.start[1],longitude:route.start[0],accuracy:10},permissions:geo==='denied'||geo==='pending'?[]:['geolocation'],serviceWorkers:'block',acceptDownloads:true});
 if(geo==='denied')await context.addInitScript(()=>{Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok,fail){fail({code:1});}}});});
 if(geo==='pending')await context.addInitScript(()=>{Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok){window.__finishGeo=ok;}}});});
 const state=backend||{plan:null},requests=[],errors=[];
 await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(trialModules.has(u.pathname)) {
   if (state.canTimeTrial !== true) return r.fulfill({ status: 403, json: { error: 'Admin access required.' } });
   return r.fulfill({ contentType: 'text/javascript', body: readFileSync(resolve(ROOT, 'private-assets/fitness/time-trial', trialModules.get(u.pathname))) });
 }if(!u.pathname.startsWith('/api/fitness/routes/'))return r.continue();const req=r.request(),b=req.postDataJSON();requests.push({path:u.pathname,method:req.method(),body:b});if(u.pathname.endsWith('/generate')){const terrain=b.surface==='gravel'?{paved:50,gravel:40,unpaved:5,unknown:5,trail:35}:b.surface==='mtb'?{paved:25,gravel:20,unpaved:35,unknown:20,trail:55}:null;return r.fulfill({json:state.fail?{error:'The routing service is unavailable. Please try again shortly.'}:{routes:[{...route,surface:b.surface,...(terrain?{terrain,longestTerrainMetres:3100}:{})}]},status:state.fail?503:200});}if(req.method()==='PUT')state.plan={...b,version:require('node:crypto').randomUUID()};if(req.method()==='DELETE'&&state.plan?.route.id===b.id&&state.plan?.version===b.version)state.plan=null;return r.fulfill({json:{plan:state.plan,canTimeTrial:state.canTimeTrial === true}});});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/test-live.html');
 await page.evaluate(async(metric)=>{const {createLiveRoutes}=await import('/fitness/routes-live.js');window.__user='ann';window.__busy=[];window.__view=createLiveRoutes(document.querySelector('#routes'),{owner:'ann',metric,current:()=>__user==='ann',workout:{name:'Endurance 90',minutes:90},map:()=>Promise.reject(Error('No WebGL')),onBusy:v=>__busy.push(v),onWatch:()=>{window.__openedHive=true},onToday:async()=>{const {renderRoutePlan}=await import('/fitness/route-plan.js');document.querySelector('#routes').hidden=true;const today=document.querySelector('#today');today.hidden=false;today.replaceChildren();const workout=document.createElement('section');workout.className='card glass session';workout.dataset.k='daycard';workout.textContent='Endurance 90';today.append(workout);await renderRoutePlan(today,{owner:'ann',current:()=>__user==='ann',onOpen:plan=>{today.hidden=true;document.querySelector('#routes').hidden=false;__view.open(plan.route,plan);}});}});__view.draw();},metric);
 await page.getByRole('button',{name:'Find a loop',exact:true}).click();
 await page.getByRole('button',{name:'Use current location',exact:true}).waitFor();return{context,page,state,requests,errors};
}
async function shot(page,name){if(!process.env.ROUTES_LIVE_SCREENSHOTS)return;await mkdir(process.env.ROUTES_LIVE_SCREENSHOTS,{recursive:true});await page.screenshot({path:process.env.ROUTES_LIVE_SCREENSHOTS+'/'+name+'.png',fullPage:true});}
async function pick(page, label, option) {
  await page.getByRole('button', { name: new RegExp('^' + label + ': ') }).click();
  await page.getByRole('menu', { name: label, exact: true }).getByRole('menuitemradio', { name: option, exact: true }).click();
}
test('time trial reuses a planned course and keeps rider inputs across navigation', async () => {
 const backend = { canTimeTrial: true, plan: {route, day: '2026-11-30', time: '09:00', version: 'race'} };
 const {page, context, requests, errors} = await open({backend});
 try {
  const button = name => page.getByRole('button', {name, exact:true});
  await button('Time trial').click();
  await page.locator('[name=ftpWatts]').fill('245');
  await page.locator('[name=riderKg]').fill('72');
  // A timestamped track is a course in this picker and an activity in the general importer.
  const track = route.coords.map(([lon,lat,ele]) =>
    `<trkpt lat="${lat}" lon="${lon}"><ele>${ele}</ele><time>2026-11-30T09:00:00Z</time></trkpt>`).join('');
  await page.getByLabel('Upload GPX route').setInputFiles({
   name:'race.gpx', mimeType:'application/gpx+xml',
   buffer:Buffer.from(`<gpx><trk><name>Recon ride</name><trkseg>${track}</trkseg></trk></gpx>`)
  });
  await page.getByText('Recon ride', {exact:true}).waitFor();
  await page.getByRole('table', {name:'Race splits'}).waitFor();
  await button('Use planned route').click();
  assert.equal(await page.locator('.tt-route-name').innerText(), route.name);
  await page.evaluate(() => { __view.hide(); __view.resume(); });
  assert.equal(await page.locator('[name=ftpWatts]').inputValue(), '245');
  await page.getByRole('table', {name:'Race splits'}).waitFor();
  await button('Find a loop').click();
  await page.locator('.fr-saved-link .link').click();
  await button('Time trial pacing').click();
  assert.equal(await page.locator('[name=riderKg]').inputValue(), '72');
  await button('‹ Back to route').click();
  await page.getByRole('heading', {name:route.name, exact:true}).waitFor();
  await button('Time trial pacing').waitFor();
  backend.canTimeTrial = false;
  await page.evaluate(() => { __view.hide(); __view.resume(); });
  await page.getByRole('button', {name:'Time trial pacing', exact:true}).waitFor({state:'detached'});
  await button('‹ All routes').click();
  await button('Find a loop').waitFor();
  assert.equal(await button('Time trial').count(), 0);
  assert.ok(requests.every(request => request.method === 'GET'));
  assert.deepEqual(errors, []);
 } finally { await context.close(); }
});
test('live Routes fits phone and desktop in both themes, with no sample geometry or automatic GPS/routing request',async()=>{
 for(const width of [320,390,1440])for(const theme of ['light','dark']){const{context,page,requests,errors}=await open({width,theme});try{assert.equal(await page.locator('.fr-route-card').count(),0);assert.equal(requests.filter(r=>r.path.endsWith('/generate')).length,0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.equal(await page.locator('body').innerText().then(t=>/Richmond|Sample weather|Demo ride/.test(t)),false);await page.getByRole('button',{name:'Use current location',exact:true}).click();await page.locator('.fr-route-card').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await page.locator('.fr-route-card').click();await page.getByRole('button',{name:'Save planned route',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);if(width===390&&theme==='light')await shot(page,'live-mobile-detail');}finally{await context.close();}}
});
test('GPS reaches the real request contract; route inspection, GPX, account saving and Today placement work end to end',async()=>{
 const{context,page,state,requests,errors}=await open();try{await page.getByLabel('Distance in kilometres').fill('60');await pick(page,'Ride type','Gravel');await page.getByRole('button',{name:'Use current location',exact:true}).click();await page.locator('.fr-route-card').waitFor();await page.locator('.fr-route-card').getByText('Longest mapped gravel or firm track stretch · 3.1 km').waitFor();const q=requests.find(r=>r.path.endsWith('/generate')).body;assert.deepEqual(q.start,route.start);assert.equal(q.metres,60000);assert.equal("minutes" in q,false);assert.equal("speed" in q,false);assert.equal(q.surface,'gravel');await page.locator('.fr-route-card').click();await page.getByRole('slider',{name:'Inspect route distance'}).focus();await page.keyboard.press('End');assert.ok((await page.locator('.fr-profile-readout').innerText()).includes((route.metres/1000).toFixed(1)));const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Export GPX',exact:true}).click();const download=await dl,text=readFileSync(await download.path(),'utf8');assert.equal((text.match(/<trkpt /g)||[]).length,route.coords.length);assert.ok(!text.includes('Sample'));await page.getByRole('button',{name:'Save planned route',exact:true}).click();await page.getByText('Route saved to your account.',{exact:true}).waitFor();assert.equal(state.plan.route.id,route.id);assert.equal(state.plan.route.surface,'gravel');assert.equal(state.plan.route.terrain.gravel,40);assert.deepEqual(await page.evaluate(()=>__busy),[true,false]);await page.getByRole('button',{name:'Open Fitness Today',exact:true}).click();await page.locator('[data-k="daycard"] + [data-k="route-plan"]').waitFor();await shot(page,'live-today');await page.getByRole('button',{name:'View route',exact:true}).click();await page.getByRole('button',{name:'Save planned route',exact:true}).waitFor();assert.deepEqual(errors,[]);}finally{await context.close();}
 const fresh=await open({backend:state});try{await fresh.page.locator('.fr-saved-link').waitFor();assert.match(await fresh.page.locator('.fr-saved-link').innerText(),/Recommended loop/);}finally{await fresh.context.close();}
});
test('denied or imprecise location stays actionable and never asks a routing provider',async()=>{
 for(const geo of ['denied','imprecise']){const{context,page,requests}=await open({geo});try{if(geo==='imprecise')await context.setGeolocation({latitude:51.45,longitude:-.29,accuracy:1000});await page.getByRole('button',{name:'Use current location',exact:true}).click();await page.getByText(geo==='denied'?/Location access is off/:/not precise enough/).waitFor();assert.equal(requests.filter(r=>r.path.endsWith('/generate')).length,0);}finally{await context.close();}}
});
test('cancellation and stale accounts ignore late GPS responses; provider errors leave explicit retry controls',async()=>{
 const a=await open({geo:'pending'});try{await a.page.getByRole('button',{name:'Use current location',exact:true}).click();await a.page.getByRole('button',{name:'Cancel',exact:true}).click();await a.page.evaluate(()=>__finishGeo({coords:{longitude:-.296178,latitude:51.450117,accuracy:10}}));assert.equal(a.requests.filter(r=>r.path.endsWith('/generate')).length,0);await a.page.getByText('Route planning cancelled.',{exact:true}).waitFor();}finally{await a.context.close();}
 const b=await open({geo:'pending'});try{await b.page.getByRole('button',{name:'Use current location',exact:true}).click();await b.page.evaluate(()=>{__user='bo';__finishGeo({coords:{longitude:-.296178,latitude:51.450117,accuracy:10}});});assert.equal(b.requests.filter(r=>r.path.endsWith('/generate')).length,0);}finally{await b.context.close();}
 const c=await open({backend:{plan:null,fail:true}});try{await c.page.getByRole('button',{name:'Use current location',exact:true}).click();await c.page.getByText(/routing service is unavailable/).waitFor();assert.equal(await c.page.locator('.fr-route-card').count(),0);assert.equal(await c.page.getByRole('button',{name:'Find new loops',exact:true}).isEnabled(),true);}finally{await c.context.close();}
});
test('a timed-out search explains the failure, releases the controls and completes a fresh retry',async()=>{
 const {page,context,errors}=await open();
 let release;
 const hold=new Promise(resolve=>{release=resolve;}), attempts=[];
 try {
  await page.route('**/api/fitness/routes/generate',async route=>{
   attempts.push(route.request().postDataJSON().seed);
   assert.equal(route.request().headers()['x-inflite-route-owner'],'ann');
   if(attempts.length===1){await hold;await route.abort().catch(()=>{});}
   else await route.fallback();
  });
  await page.clock.install();
  const first=page.waitForRequest(req=>req.url().endsWith('/routes/generate'));
  await page.getByRole('button',{name:'Use current location',exact:true}).click();
  await first;
  await page.clock.fastForward(90001);
  await page.getByText(/Route planning took too long/).waitFor();
  assert.equal(await page.locator('.fr-loading').count(),0);
  const retry=page.getByRole('button',{name:'Find new loops',exact:true});
  assert.equal(await retry.isEnabled(),true);
  await retry.click();
  await page.locator('.fr-route-card').first().waitFor();
  assert.equal(attempts.length,2);assert.notEqual(attempts[0],attempts[1]);assert.deepEqual(errors,[]);
 } finally {release();await context.close();}
});
test('maps and late map promises are released when a route hides or is destroyed',async()=>{
 const a=await open();try{const got=await a.page.evaluate(async route=>{__view.destroy();const {createLiveRoutes}=await import('/fitness/routes-live.js');let resolve,removed=0;const v=createLiveRoutes(document.querySelector('#routes'),{owner:'ann',current:()=>true,read:async()=>null,map:()=>new Promise(r=>{resolve=r;})});v.draw();v.open(route);await Promise.resolve();v.hide();resolve({remove(){removed++;}});await new Promise(r=>setTimeout(r,0));v.open(route);await Promise.resolve();resolve({remove(){removed++;}});await new Promise(r=>setTimeout(r,0));v.destroy();return removed;},route);assert.equal(got,2);}finally{await a.context.close();}
});
test('a late account-plan GET cannot overwrite a save or leak after account data is cleared',async()=>{
 const a=await open();try{const got=await a.page.evaluate(async route=>{const A=await import('/fitness/routes-account.js');A.forgetRoutePlans();const native=fetch;let resolve;globalThis.fetch=async(url,o)=>{if(o.method==='GET')return new Promise(r=>resolve=r);return Response.json({plan:{route,day:'2026-11-08',time:'09:00',tz:'UTC'}});};try{const old=A.readRoutePlan('ann',{force:true});await A.saveRoutePlan('ann',{route});resolve(Response.json({plan:null}));const answered=await old,kept=await A.readRoutePlan('ann');A.forgetRoutePlans();return{answered:answered?.route.id,kept:kept?.route.id};}finally{globalThis.fetch=native;}},route);assert.equal(got.answered,route.id);assert.equal(got.kept,route.id);}finally{await a.context.close();}
});


test('removing a planned route on Today clears it from the account and the resumed Routes list',async()=>{
 const a=await open();try{
  await a.page.getByRole('button',{name:'Use current location',exact:true}).click();await a.page.locator('.fr-route-card').click();await a.page.getByRole('button',{name:'Save planned route',exact:true}).click();await a.page.getByText('Route saved to your account.',{exact:true}).waitFor();await a.page.getByRole('button',{name:'Open Fitness Today',exact:true}).click();await a.page.locator('[data-k="route-plan"]').waitFor();await a.page.getByRole('button',{name:'Remove route',exact:true}).click();await a.page.locator('[data-k="route-plan"]').waitFor({state:'detached'});assert.equal(a.state.plan,null);await a.page.evaluate(()=>{document.querySelector('#today').hidden=true;document.querySelector('#routes').hidden=false;__view.resume();});await a.page.locator('.fr-back').click();await a.page.waitForFunction(()=>!document.querySelector('.fr-saved-link'));assert.deepEqual(a.errors,[]);
 }finally{await a.context.close();}
});


test('opening a saved plan preserves its date and departure, and unsaved edits survive leaving the view',async()=>{
 const a=await open();try{const day=new Date(Date.now()+2*86400e3).toISOString().slice(0,10);await a.page.evaluate(({route,day})=>__view.open(route,{route,day,time:'13:15',tz:'Europe/London'}),{route,day});assert.equal(await a.page.getByLabel('Ride day',{exact:true}).inputValue(),day);assert.equal(await a.page.getByLabel('Departure',{exact:true}).inputValue(),'13:15');await a.page.getByLabel('Departure',{exact:true}).fill('14:20');await a.page.evaluate(()=>{__view.hide();__view.resume();});assert.equal(await a.page.getByLabel('Departure',{exact:true}).inputValue(),'14:20');}finally{await a.context.close();}
});

test('distance entry supports miles, rejects invalid distances and removes the explanatory footer copy',async()=>{
 const a=await open({metric:false});try{
  const input=a.page.getByLabel('Distance in miles');assert.equal(await input.inputValue(),'25');await input.fill('0');assert.equal(await a.page.getByRole('button',{name:'Use current location',exact:true}).isDisabled(),true);await input.fill('35');await a.page.getByRole('button',{name:'Use current location',exact:true}).click();await a.page.locator('.fr-route-card').waitFor();assert.equal(a.requests.find(r=>r.path.endsWith('/generate')).body.metres,Math.round(35*1609.344));
  const text=await a.page.locator('body').innerText();assert.ok(!text.includes('Time available'));assert.ok(!text.includes('Your location is used by'));assert.ok(!text.includes('Check access and conditions before riding. Ride times are estimates.'));await a.page.getByRole('button',{name:'Powered by InFlite',exact:true}).click();assert.equal(await a.page.getByRole('link',{name:/OpenStreetMap contributors/}).getAttribute('href'),'https://www.openstreetmap.org/copyright');await a.page.getByRole('button',{name:'Close',exact:true}).click();
 }finally{await a.context.close();}
});
test('route generation animates, respects reduced motion, and cancellation removes the animation',async()=>{
 for(const reducedMotion of ['no-preference','reduce']){const a=await open({theme:'dark'});try{
  await a.page.emulateMedia({reducedMotion});
  await a.page.evaluate(()=>{__view.destroy();return import('/fitness/routes-live.js').then(({createLiveRoutes})=>{__view=createLiveRoutes(document.querySelector('#routes'),{owner:'ann',current:()=>true,read:async()=>null,generate:()=>new Promise(()=>{})});__view.draw();});});
  await a.page.getByRole('button',{name:'Find a loop',exact:true}).click();
  await a.page.getByRole('button',{name:'Use current location',exact:true}).click();await a.page.getByText('Finding cycling loops back to your start…',{exact:true}).waitFor();await a.page.locator('.fr-loading').waitFor();assert.equal(await a.page.getByRole('button',{name:'Finding loops…',exact:true}).getAttribute('aria-busy'),'true');
  const animation=await a.page.locator('.fr-loading-sweep').evaluate(n=>getComputedStyle(n).animationName);assert.equal(animation,reducedMotion==='reduce'?'none':'fr-route-search');assert.equal(await a.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  if(reducedMotion==='no-preference')await shot(a.page,'distance-generating-dark');await a.page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await a.page.locator('.fr-loading').count(),0);await a.page.getByRole('button',{name:'Find new loops',exact:true}).click();await a.page.locator('.fr-loading').waitFor();await a.page.evaluate(()=>{__view.hide();__view.resume();});assert.equal(await a.page.locator('.fr-loading').count(),0);assert.equal(await a.page.getByRole('button',{name:'Find new loops',exact:true}).isEnabled(),true);assert.deepEqual(a.errors,[]);
 }finally{await a.context.close();}}
});

test('Powered by InFlite opens Map and Data with source links and restores focus on dismissal',async()=>{
 for(const theme of ['light','dark']){const a=await open({width:320,theme});try{
  const powered=a.page.getByRole('button',{name:'Powered by InFlite',exact:true});assert.equal(await a.page.getByRole('link',{name:/OpenStreetMap contributors/}).count(),0);
  await a.page.waitForFunction(()=>{const img=document.querySelector('.fr-powered img');return img?.complete&&img.naturalWidth>0;});await powered.click();
  const dialog=a.page.getByRole('dialog',{name:'Map and Data',exact:true});await dialog.waitFor();assert.equal(await dialog.getByRole('link').count(),3);assert.equal(await dialog.getByRole('link',{name:/InFlite Routing System/}).getAttribute('href'),'https://inflite.ai/');assert.equal(await a.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  assert.match(await dialog.getByRole('link').first().innerText(),/InFlite Routing System/);
  await a.page.waitForFunction(()=>{const img=document.querySelector('.fr-data-source:first-child .fr-data-logo');return img?.complete&&img.naturalWidth>0;});
  if(theme==='dark')await shot(a.page,'map-and-data-popup');await a.page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});assert.equal(await powered.evaluate(n=>document.activeElement===n),true);
  await a.page.getByRole('button',{name:'Use current location',exact:true}).click();await a.page.locator('.fr-route-card').click();assert.equal(await a.page.getByText('About this route',{exact:true}).count(),0);assert.equal((await a.page.locator('body').innerText()).includes('Time uses'),false);
  await a.page.getByRole('button',{name:'Powered by InFlite',exact:true}).click();await dialog.waitFor();await a.page.evaluate(()=>__view.hide());assert.equal(await a.page.locator('dialog[open]').count(),0);assert.deepEqual(a.errors,[]);
 }finally{await a.context.close();}}
});
test('ride type choices work by keyboard and hide road-only controls for off-road rides',async()=>{
 const{context,page,requests,errors}=await open({width:320,theme:'dark'});try{
  const surface=page.getByRole('button',{name:'Ride type: Road',exact:true});
  const menu=page.getByRole('menu',{name:'Ride type',exact:true});
  await surface.press('Enter');await menu.waitFor();
  const road=menu.getByRole('menuitemradio',{name:'Road'});
  assert.equal(await road.getAttribute('aria-checked'),'true');
  assert.equal(await road.evaluate(n=>n===document.activeElement),true);
  await page.keyboard.press('ArrowDown');
  assert.equal(await menu.getByRole('menuitemradio',{name:'Gravel'}).evaluate(n=>n===document.activeElement),true);
  await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
  assert.equal(await surface.evaluate(n=>n===document.activeElement),true);
  await surface.click();await page.getByText('Your ride',{exact:true}).click();await menu.waitFor({state:'hidden'});
  assert.equal(requests.filter(r=>r.path.endsWith('/generate')).length,0);
  await pick(page,'Roads','Quiet lanes');await page.getByRole('switch',{name:'Avoid unpaved roads'}).uncheck();
  for(const type of ['Gravel','Mountain bike']){await pick(page,'Ride type',type);assert.equal(await page.getByRole('button',{name:/^Roads: /}).count(),0);assert.equal(await page.getByRole('switch').count(),0);}
  await pick(page,'Ride type','Road');assert.equal(await page.getByRole('button',{name:'Roads: Quiet lanes'}).count(),1);assert.equal(await page.getByRole('switch').isChecked(),false);
  await page.getByRole('button',{name:'Use current location',exact:true}).click();await page.locator('.fr-route-card').waitFor();const q=requests.find(r=>r.path.endsWith('/generate')).body;assert.equal(q.roadPreference,'quiet');assert.equal(q.avoidUnpaved,false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);await shot(page,'road-preferences-mobile-dark');
  await pick(page,'Ride type','Mountain bike');await page.getByRole('button',{name:'Find new loops',exact:true}).click();
  await page.getByText('55% mapped trail',{exact:true}).waitFor();assert.equal(requests.filter(r=>r.path.endsWith('/generate')).at(-1).body.surface,'mtb');
  await page.locator('.fr-route-card').click();await page.getByText(/20% surface unknown/).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 }finally{await context.close();}
});

test('a saved Fitness route offers Hive only to its authorised owner', async () => {
 const plan={route,day:'2026-12-02',time:'10:00',tz:'Europe/London',version:'revision-1'};
 for (const canWatch of [true,false]) {
  const a=await open({backend:{plan:{...plan,canWatch}}});
  try {
   await a.page.getByText(route.name+' · ',{exact:false}).first().waitFor();
   const watch=a.page.getByRole('button',{name:'Plan and watch in Hive'});
   assert.equal(await watch.count(),Number(canWatch));
   if (canWatch) {
    await watch.click();
    assert.equal(await a.page.evaluate(()=>!!window.__openedHive),true);
    await a.page.evaluate(()=>{window.__openedHive=false;window.__user='other';});
    await watch.click();
    assert.equal(await a.page.evaluate(()=>window.__openedHive),false);
   }
  } finally { await a.context.close(); }
 }
});
