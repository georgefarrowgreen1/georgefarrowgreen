// Exercise the real bio UI and account-aware destinations with isolated network responses.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync,statSync}=require('node:fs');
const {resolve,extname}=require('node:path');
const {chromium,webkit}=require('playwright');
const ROOT=resolve(__dirname,'../..'),HOME='https://motion.test';
let browser;
before(async()=>{browser=await (process.env.BIO_TEST_BROWSER==='webkit'?webkit:chromium).launch(process.env.BIO_TEST_BROWSER==='webkit'?{}:{executablePath:process.env.CHROMIUM||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});});
after(async()=>browser?.close());
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
async function fixture(assets,{width=390,reduce=false,viewportEvents=false}={}){
 const ctx=await browser.newContext({viewport:{width,height:740},isMobile:width<600,hasTouch:width<600,reducedMotion:reduce?'reduce':'no-preference'});
 if(viewportEvents)await ctx.addInitScript(()=>{
  const vv=new EventTarget(),state={height:innerHeight,offsetTop:0,scale:1};window.viewportReads=0;
  for(const key of Object.keys(state))Object.defineProperty(vv,key,{get:()=>{if(key==='height')window.viewportReads++;return state[key];}});
  Object.defineProperty(window,'visualViewport',{value:vv,configurable:true});
  window.setTestViewport=(patch,silent=false)=>{Object.assign(state,patch);if(!silent)vv.dispatchEvent(new Event('resize'));};
 });
 const errors=[],posts=[],gates=[];let response={status:200,body:{ok:true},gate:null};
 await ctx.route(`${HOME}/**`,async route=>{
  const url=new URL(route.request().url()),path=url.pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:readFileSync(resolve(ROOT,'index.html'),'utf8').replace('<html lang="en-GB">','<html lang="en-GB" data-words>')});
  if(path==='/contact/')return route.fulfill({contentType:'text/html',path:resolve(ROOT,'contact/index.html')});
  if(path==='/api/me')return route.fulfill({json:{signedIn:false,links:{inflight:'https://chat.inflite.ai/?from=bio&keep=1'}}});
  if(path==='/api/content')return route.fulfill({json:{name:'George Farrow-Green',role:'Fitness · Outdoors',bio:'Bikes, fitness, outdoors.'}});
  if(path==='/api/contact'){
   const current=response;posts.push(route.request().postDataJSON());if(current.gate)await current.gate.promise;
   if(typeof current.body==='string')return route.fulfill({status:current.status,contentType:'text/html',body:current.body});
   return route.fulfill({status:current.status,json:current.body});
  }
  if(path==='/api/background')return route.fulfill(url.search?{contentType:'image/png',body:readFileSync(resolve(ROOT,'pigeon/icon-180.png'))}:{json:{images:[]}});
  if(path.startsWith('/apps/'))return route.fulfill({contentType:'image/png',body:readFileSync(resolve(ROOT,'pigeon/icon-180.png'))});
  const min=resolve(ROOT,assets+path.slice(1)),file=assets&&/\.(css|js)$/.test(path)&&existsSync(min)?min:resolve(ROOT,path.slice(1));
  if(existsSync(file)&&statSync(file).isFile())return route.fulfill({body:readFileSync(file),contentType:{'.js':'text/javascript','.css':'text/css','.avif':'image/avif','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png'}[extname(file)]||'application/octet-stream'});
  return route.fulfill({status:404,body:''});
 });
 await ctx.route('https://chat.inflite.ai/**',r=>r.fulfill({contentType:'text/html',body:'<title>Chat destination</title><p>Chat</p>'}));
 const p=await ctx.newPage();p.setDefaultTimeout(6500);p.on('pageerror',e=>errors.push(e.message));await p.goto(HOME);
 await p.waitForFunction(()=>!document.body.classList.contains('playing-opening')&&document.body.classList.contains('known'));
 await p.evaluate(()=>document.fonts.ready);
 return{ctx,p,errors,posts,reply:r=>{response=r;if(r.gate)gates.push(r.gate);},cleanup:async()=>{gates.forEach(g=>g.resolve());await ctx.close();}};
}
async function open(f){
 await f.p.locator('.fi-menubtn').click();
 await f.p.getByRole('link',{name:'Quick message'}).click();
 await f.p.locator('#contact-sheet[open]').waitFor();
}
async function openForSenderMeasurement(f) {
 await open(f);
 // The sheet is focusable mid-entrance. Wait for its own translation before comparing viewport coordinates.
 await f.p.locator('#contact-sheet.shown').evaluate(async sheet => {
   await Promise.all(sheet.getAnimations().map(animation => animation.finished));
 });
}
async function close(f){await f.p.keyboard.press('Escape');await f.p.locator('#contact-sheet:not([open])').waitFor({state:'attached'});}
async function fill(f,message='A message to George'){
 await f.p.locator('#c-name').fill('Sam Rider');await f.p.locator('#c-email').fill('sam@example.com');await f.p.locator('#c-message').fill(message);
 await f.p.waitForTimeout(450);
}

for (const width of [390, 1440]) {
 test(`the contact page folds valid sender details and reopens them at ${width}px`, async () => {
  const f = await fixture('min/', {width});
  try {
    const page = f.p;
    await page.goto(HOME + '/contact/');
    const name = page.getByLabel('Name', {exact:true});
    const email = page.getByLabel('Email', {exact:true});
    const message = page.getByLabel('Message', {exact:true});
    const edit = page.getByRole('button', {name:'Change your name or email'});
    const topic = page.getByRole('combobox', {name:'Topic'});
    await topic.click();
    await page.getByRole('option', {name:'InFlite'}).click();
    await name.fill('Sam Rider');
    await email.fill('missing-domain');
    await message.fill('A question');
    assert.ok(await email.isVisible());
    await email.fill('sam@example.com');
    const measured = await message.evaluate(input => {
      const identity = input.form.querySelector('.identity');
      const start = identity.offsetHeight, top = input.getBoundingClientRect().top;
      input.focus({preventScroll:true});
      const height = identity.getAnimations().find(a => a.effect.getKeyframes().some(frame => frame.height));
      const duration = height.effect.getTiming().duration;
      const first = input.getBoundingClientRect().top;
      height.currentTime = duration / 2;
      return {start, middle:identity.getBoundingClientRect().height, end:parseFloat(height.effect.getKeyframes().at(-1).height),
        duration, jump:Math.abs(top - first), words:identity.querySelectorAll('.sender-word').length};
    });
    assert.equal(measured.duration, 520);
    assert.equal(measured.words, 2);
    assert.ok(measured.jump < 1 && measured.end < measured.middle && measured.middle < measured.start, JSON.stringify(measured));
    await page.waitForFunction(() => !document.querySelector('.sender-compacting'));
    assert.equal(await page.locator('.who b').innerText(), 'Sam Rider');
    assert.equal(await page.locator('.who small').innerText(), 'sam@example.com');
    assert.ok(await message.evaluate(el => el === document.activeElement));
    await edit.focus();
    await page.keyboard.press('Enter');
    assert.ok(await name.evaluate(el => el === document.activeElement));
    await name.fill('Sam Green');
    await message.focus();
    await page.waitForFunction(() => !document.querySelector('.sender-compacting'));
    assert.equal(await page.locator('.who b').innerText(), 'Sam Green');
    assert.equal(await page.locator('.sender-word').count(), 0);
    f.reply({status:503,body:{error:'Please try again.'}});
    await page.getByRole('button', {name:'Send message'}).click();
    await page.getByRole('alert').waitFor();
    assert.equal(await message.inputValue(), 'A question');
    assert.ok(await edit.isVisible());
    f.reply({status:200,body:{ok:true}});
    await page.getByRole('button', {name:'Send message'}).click();
    await page.getByRole('button', {name:'Write another message'}).click();
    assert.deepEqual(f.posts, Array(2).fill({name:'Sam Green',email:'sam@example.com',message:'InFlite\n\nA question',website:''}));
    assert.ok(await name.isVisible() && await email.isVisible());
    assert.equal(await name.inputValue(), '');
    assert.equal(await topic.innerText(), 'Optional');
    assert.equal(await page.locator('.who b').textContent(), '');
    assert.deepEqual(f.errors, []);
  } finally { await f.cleanup(); }
 });
}

test('the open Topic picker follows the page theme and font on a narrow touch screen', async () => {
  const f = await fixture('min/', {width:320, reduce:true});
  try {
    const page = f.p;
    await page.emulateMedia({colorScheme:'dark'});
    await page.goto(HOME + '/contact/');
    const topic = page.getByRole('combobox', {name:'Topic'});
    const list = page.getByRole('listbox', {name:'Topic'});
    await topic.tap();
    for (const theme of ['dark', 'light']) {
      await page.emulateMedia({colorScheme:theme});
      await page.waitForFunction(expected => document.documentElement.dataset.theme === expected, theme);
      const appearance = await list.evaluate(async el => {
        await document.fonts.ready;
        const row = el.firstElementChild, rect = el.getBoundingClientRect();
        const surface = el.closest('.topic-panel').querySelector('.topic-surface');
        return {
          matchesSurface:getComputedStyle(surface).backgroundColor === getComputedStyle(el.closest('form')).backgroundColor,
          font:getComputedStyle(row).fontFamily, loaded:document.fonts.check('500 16px "GFG Text"'),
          fits:rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
          tapSize:row.offsetHeight, animations:el.getAnimations().length
        };
      });
      assert.ok(appearance.matchesSurface && appearance.loaded && appearance.fits, JSON.stringify(appearance));
      assert.match(appearance.font, /GFG Text/);
      assert.ok(appearance.tapSize >= 44);
      assert.equal(appearance.animations, 0);
    }
    assert.deepEqual(await list.getByRole('option').allTextContents(), ['Optional','InFlite','Cottage Holidays Blakeney','Something else']);
    await list.getByRole('option', {name:'Cottage Holidays Blakeney'}).tap();
    assert.equal(await topic.innerText(), 'Cottage Holidays Blakeney');
    await topic.tap();
    assert.equal(await list.getByRole('option', {selected:true}).innerText(), 'Cottage Holidays Blakeney');
    await page.getByRole('heading', {name:'Send a message'}).tap();
    assert.equal(await topic.getAttribute('aria-expanded'), 'false');
    await topic.tap();
    await list.getByRole('option', {name:'Optional'}).tap();
    assert.equal(await page.locator('[name=topic]').inputValue(), '');
    assert.deepEqual(f.errors, []);
  } finally { await f.cleanup(); }
});

for (const [width, above] of [[390, true], [1440, false]]) {
 test(`Topic unfolds and reverses from the edge of its field at ${width}px`, async () => {
  const f = await fixture('min/', {width, viewportEvents:true});
  try {
    await f.p.goto(HOME + '/contact/');
    const frames = await f.p.getByRole('combobox', {name:'Topic'}).evaluate((trigger, above) => {
      trigger.scrollIntoView({block:'center', behavior:'instant'});
      if (above) window.setTestViewport({height:trigger.getBoundingClientRect().bottom + 24});
      const list = document.getElementById(trigger.getAttribute('aria-controls'));
      const panel = list.closest('.topic-panel');
      const surface = panel.querySelector('.topic-surface');
      const pose = () => {
        const rect = surface.getBoundingClientRect(), option = list.firstElementChild.getBoundingClientRect();
        return {width:rect.width, height:rect.height, edge:above ? rect.bottom : rect.top,
          left:rect.left, layoutHeight:panel.offsetHeight, optionLeft:option.left, optionWidth:option.width, optionHeight:option.height};
      };
      const tracks = () => panel.getAnimations({subtree:true});
      const motion = () => ({
        properties: tracks().filter(track => track.effect.getTiming().duration > 0).map(track => track.transitionProperty),
        duration: surface.getAnimations()[0].effect.getTiming().duration
      });
      const halfway = () => {
        for (const track of tracks()) {
          track.pause();
          track.currentTime = track.effect.getTiming().duration / 2;
        }
        return pose();
      };
      const finish = () => { for (const track of tracks()) track.finish(); };

      trigger.click();
      const reveal = motion(), opening = halfway();
      finish();
      const open = pose();
      trigger.click();
      const hide = motion(), closing = halfway(), inertWhileClosing = panel.inert;
      trigger.click();
      const reversed = pose();
      finish();
      trigger.click();
      finish();
      return {reveal, hide, opening, open, closing, reversed, closed:pose(), inertWhileClosing, above:panel.hasAttribute('data-above')};
    }, above);
    assert.equal(frames.above, above);
    assert.ok(frames.inertWhileClosing);
    assert.equal(frames.closed.height, 0);
    assert.equal(frames.reveal.duration, 240);
    assert.equal(frames.hide.duration, 180);
    for (const motion of [frames.reveal, frames.hide]) {
      assert.ok(motion.properties.every(property => ['transform','translate','opacity'].includes(property)), motion.properties.join(', '));
    }
    assert.equal(frames.closed.layoutHeight, frames.open.layoutHeight);
    for (const key of ['width','height']) {
      for (const mid of [frames.opening, frames.closing]) {
        assert.ok(frames.closed[key] < mid[key] && mid[key] < frames.open[key], key);
      }
      assert.ok(Math.abs(frames.closing[key] - frames.reversed[key]) < 1, 'reopening continues from the visible ' + key);
    }
    for (const mid of [frames.opening, frames.closing, frames.reversed]) {
      for (const key of ['left','edge','layoutHeight','optionLeft','optionWidth','optionHeight']) {
        assert.ok(Math.abs(mid[key] - frames.open[key]) < 1, key + ' stays anchored');
      }
    }
    assert.equal(await f.p.getByRole('listbox', {name:'Topic'}).count(), 0);
    assert.deepEqual(f.errors, []);
  } finally { await f.cleanup(); }
 });
}

test('Topic supports keyboard selection and Escape without changing the draft', async () => {
  const f = await fixture('', {width:1440, reduce:true});
  try {
    const page = f.p;
    await page.goto(HOME + '/contact/');
    const topic = page.getByRole('combobox', {name:'Topic'});
    await page.getByLabel('Message', {exact:true}).fill('Draft');
    await topic.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('End');
    assert.equal(await page.locator('[data-active][role=option]').innerText(), 'Something else');
    await page.keyboard.press('Escape');
    assert.equal(await topic.innerText(), 'Optional');
    assert.equal(await topic.getAttribute('aria-activedescendant'), null);
    await page.keyboard.press('Space');
    await page.keyboard.type('cott');
    await page.keyboard.press('Enter');
    assert.equal(await topic.innerText(), 'Cottage Holidays Blakeney');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Tab');
    assert.equal(await topic.innerText(), 'InFlite');
    assert.ok(await page.getByLabel('Name', {exact:true}).evaluate(el => el === document.activeElement));
    assert.equal(await page.getByLabel('Message', {exact:true}).inputValue(), 'Draft');
    assert.equal(f.posts.length, 0);
    assert.deepEqual(f.errors, []);
  } finally { await f.cleanup(); }
});

test('the contact page folds immediately with reduced motion and reveals invalid sender inputs for correction', async () => {
  const f = await fixture('', {reduce:true});
  try {
    await f.p.goto(HOME + '/contact/');
    const form = f.p.locator('#enquiry');
    await form.getByLabel('Name', {exact:true}).fill('Sam');
    await form.getByLabel('Email', {exact:true}).fill('sam@example.com');
    await form.getByLabel('Message', {exact:true}).fill('Hello');
    assert.ok(await form.getByRole('button', {name:'Change your name or email'}).isVisible());
    assert.equal(await form.locator('.sender-word').count(), 0);
    await form.evaluate(form => { form.elements.email.value = 'invalid'; form.requestSubmit(); });
    assert.ok(await form.getByLabel('Email', {exact:true}).evaluate(el => el === document.activeElement));
    assert.equal(f.posts.length, 0);
    assert.deepEqual(f.errors, []);
  } finally { await f.cleanup(); }
});

for(const assets of ['', 'min/']){
 test(`${assets||'source/'}the owner cannot reopen an unfinished save and keeps the draft on failure`,async()=>{
  const f=await fixture(assets,{width:1440,reduce:true}),gate=deferred();
  let writes=0;
  try {
   await f.p.route('**/api/me',route=>route.fulfill({json:{signedIn:true,owner:true,fresh:true,name:'Test owner'}}));
   await f.p.route('**/api/content',async route=>{
    if(route.request().method()!=='PUT')return route.fallback();
    writes++;
    await gate.promise;
    return route.fulfill({json:{ok:true}});
   });
   await f.p.reload();
   await f.p.locator('#edit').click();
   const bio=f.p.locator('[data-c=bio][data-edit]');
   await bio.fill('Keep this edit');
   await f.p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('storage unavailable');};});
   await f.p.locator('#done').click();
   await f.p.locator('#edit[aria-disabled=true]').waitFor();
   await f.p.locator('#edit').focus();
   await f.p.keyboard.press('Enter');
   assert.equal(await bio.evaluate(el=>el.isContentEditable),false);
   gate.resolve();
   await f.p.locator('body.edit').waitFor();
   assert.equal(await bio.innerText(),'Keep this edit');
   assert.equal(writes,1);
   assert.deepEqual(f.errors,[]);
  } finally {gate.resolve();await f.cleanup();}
 });
 test(`${assets||'source/'}only a confirmed contact response consumes its own draft`,async()=>{
  const f=await fixture(assets,{reduce:true});
  try {
   await open(f);await fill(f,'First message');
   for(const body of [{ok:false},'<p>Connection interrupted</p>']){
    f.reply({status:200,body});await f.p.locator('#contact-send').click();
    await f.p.locator('#contact-err:visible').waitFor();
    assert.match(await f.p.locator('#contact-err').innerText(),/confirmed/);
    assert.equal(await f.p.locator('#c-message').inputValue(),'First message');
    assert.equal(await f.p.locator('#contact-sent').isVisible(),false);
   }
   const gate=deferred();f.reply({status:200,body:{ok:true},gate});
   await f.p.locator('#contact-send').click();await f.p.locator('#contact-send.busy').waitFor();
   await f.p.locator('#c-message').fill('Second message');gate.resolve();
   await f.p.locator('#contact-send:not(.busy)').waitFor();
   assert.equal(await f.p.locator('#c-message').inputValue(),'Second message');
   assert.equal(await f.p.locator('#contact-sent').isVisible(),false);
   assert.match(await f.p.locator('#contact-err').innerText(),/previous message was sent/);
   const autofill=deferred();
   f.reply({status:200,body:{ok:true},gate:autofill});
   await f.p.locator('#contact-send').click();
   await f.p.locator('#contact-send.busy').waitFor();
   await f.p.locator('#c-email').evaluate(field=>{
    field.value='another@example.com';
    field.dispatchEvent(new Event('change',{bubbles:true}));
   });
   autofill.resolve();
   await f.p.locator('#contact-send:not(.busy)').waitFor();
   assert.equal(await f.p.locator('#c-message').inputValue(),'Second message');
   assert.equal(await f.p.locator('#c-email').inputValue(),'another@example.com');
   assert.deepEqual(f.errors,[]);
  } finally {await f.cleanup();}
 });
 test(`${assets||'source/'}a broken-link report opens while the account is loading`,async()=>{
  const f=await fixture(assets,{reduce:true}),gate=deferred();
  try {
   await f.p.route('**/api/me',async route=>{
    await gate.promise;
    await route.fulfill({json:{signedIn:true,name:'Test Rider',email:'test@example.com'}});
   });
   await f.p.goto(HOME+'/?keep=1#contact=example.test%2Fold%20road|https%3A%2F%2Fexample.test%2Flinks',{waitUntil:'domcontentloaded'});
   await f.p.locator('#contact-sheet[open]').waitFor({timeout:2500});
   assert.match(await f.p.locator('#c-message').inputValue(),/example.test\/old road.*https:\/\/example.test\/links/);
   assert.equal(new URL(f.p.url()).search,'?keep=1');assert.equal(new URL(f.p.url()).hash,'');
   await f.p.locator('#c-name').fill('My own name');gate.resolve();
   await f.p.waitForFunction(()=>document.body.classList.contains('known'));
   assert.equal(await f.p.locator('#c-name').inputValue(),'My own name');
   assert.equal(await f.p.locator('#c-email').inputValue(),'test@example.com');
   await f.p.goto(HOME+'/#contact-list');await f.p.waitForFunction(()=>document.body.classList.contains('known'));
   assert.equal(await f.p.locator('#contact-sheet').isVisible(),false);
   assert.equal(new URL(f.p.url()).hash,'#contact-list');
   assert.deepEqual(f.errors,[]);
  } finally {gate.resolve();await f.cleanup();}
 });
 test(`${assets||'source/'}contact keeps existing sheet, validates, waits for real success, and restores errors/drafts`,async()=>{
  const f=await fixture(assets);
  try{
   await open(f);await f.p.locator('#contact-send').click();assert.equal(f.posts.length,0);assert.match(await f.p.locator('#contact-err').innerText(),/name/);
   await fill(f);const gate=deferred();f.reply({status:200,body:{ok:true},gate});
   await f.p.locator('#contact-send').click();await f.p.locator('#contact-send.busy').waitFor();
   assert.equal(await f.p.locator('#contact-form').getAttribute('aria-busy'),'true');assert.equal(await f.p.locator('#contact-sent').isVisible(),false);
   assert.equal(await f.p.locator('#contact-send .send-activity i').count(),3);
   await f.p.evaluate(()=>document.querySelector('#contact-form').requestSubmit());assert.equal(f.posts.length,1,'busy form does not send twice');
   gate.resolve();await f.p.locator('#contact-sent:not([hidden])').waitFor();assert.match(await f.p.locator('#thanks').innerText(),/Thanks, Sam/);
   assert.equal(await f.p.locator('#contact-send').getAttribute('aria-busy'),'false');assert.equal(await f.p.locator('#contact-sent button').evaluate(el=>el===document.activeElement),true);
   await close(f);await open(f);await f.p.locator('#c-message').fill('Keep this draft after an error');f.reply({status:503,body:{error:'Please try again shortly.'}});
   await f.p.locator('#contact-send').click();await f.p.locator('#contact-err:not([hidden])').waitFor();
   assert.equal(await f.p.locator('#c-message').inputValue(),'Keep this draft after an error');assert.equal(await f.p.locator('#contact-sent').isVisible(),false);
   assert.equal(await f.p.locator('#contact-send').isEnabled(),true);assert.equal(await f.p.locator('.send-activity').count(),0);
   const later=deferred();f.reply({status:200,body:{ok:true},gate:later});await f.p.locator('#contact-send').click();await f.p.locator('#contact-send.busy').waitFor();
   await close(f);await open(f);await f.p.locator('#c-message').fill('A new draft while the previous request finishes');later.resolve();await f.p.locator('#contact-send:not(.busy)').waitFor();
   assert.equal(await f.p.locator('#contact-form').isVisible(),true,'old request cannot replace a newly opened form');
   assert.equal(await f.p.locator('#c-message').inputValue(),'A new draft while the previous request finishes');
   assert.equal(await f.p.locator('#contact-sent').isVisible(),false);assert.deepEqual(f.errors,[]);
  }finally{await f.cleanup();}
 });
 test(`${assets||'source/'}app handoff preserves native navigation and Back`,async()=>{
  const f=await fixture(assets,{width:1440});
  try{
   await f.p.locator('#app-inflight').scrollIntoViewIfNeeded();
   for(const kind of ['modified','new-tab','download']){
    const prevented=await f.p.locator('#app-inflight').evaluate((el,kind)=>{
     const target=el.getAttribute('target');if(kind==='new-tab')el.target='_blank';if(kind==='download')el.setAttribute('download','');
     let prevented;document.addEventListener('click',e=>{prevented=e.defaultPrevented;e.preventDefault();},{once:true});
     el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,button:0,ctrlKey:kind==='modified'}));
     if(target===null)el.removeAttribute('target');else el.setAttribute('target',target);el.removeAttribute('download');return prevented;
    },kind);
    assert.equal(prevented,false,kind+' retains the browser default');assert.equal(await f.p.locator('.app-handoff').count(),0);
   }
   const departure=await f.p.locator('#app-inflight').evaluate(el=>{
    el.click();const icon=document.querySelector('#app-inflight img');
    const result={cover:!!document.querySelector('.app-handoff'),opacity:icon.style.opacity};
    dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));return result;
   });
   assert.equal(departure.cover,true);assert.equal(departure.opacity,'0');
   await f.p.waitForTimeout(700);assert.equal(new URL(f.p.url()).hostname,'motion.test');assert.equal(await f.p.locator('.app-handoff').count(),0);assert.equal(await f.p.locator('#app-inflight img').evaluate(e=>e.style.opacity),'');
   assert.equal(await f.p.locator('body').evaluate(e=>e.classList.contains('leaving')),false);
   await f.p.locator('#app-inflight').click();await f.p.waitForURL('https://chat.inflite.ai/?from=bio&keep=1');assert.deepEqual(f.errors,[]);
  }finally{await f.cleanup();}
 });
 test(`${assets||'source/'}reduced motion skips spatial effects and completes the real send flow`,async()=>{
  const f=await fixture(assets,{width:320,reduce:true});
  try{
   assert.equal(await f.p.locator('[data-replay]').isVisible(),false);
   await open(f);await fill(f);await f.p.locator('#contact-send').click();await f.p.locator('#contact-sent:not([hidden])').waitFor();
   assert.equal(await f.p.locator('.tick path').evaluate(e=>getComputedStyle(e).animationName),'none');
   await close(f);await f.p.locator('#app-inflight').click();await f.p.waitForURL('https://chat.inflite.ai/?from=bio&keep=1');assert.deepEqual(f.errors,[]);
  }finally{await f.cleanup();}
 });
}

for(const assets of ['', 'min/']){
 test(`${assets||'source/'}message confirmation scales only its surface and leaves text unscaled`,async()=>{
  const f=await fixture(assets);
  try{
   await open(f);await fill(f);
   await f.p.evaluate(()=>{
    const watch=new MutationObserver(()=>{
     if(document.querySelector('#contact-sent').hidden)return;
     window.confirmationFrames={
      surface:document.querySelector('.sheet-surface').getAnimations().map(a=>a.effect.getKeyframes()),
      text:document.querySelector('.sheet-in').getAnimations().map(a=>a.effect.getKeyframes()),
      sent:document.querySelector('#contact-sent').getAnimations().map(a=>a.effect.getKeyframes())
     };watch.disconnect();
    });watch.observe(document.querySelector('#contact-sheet'),{subtree:true,attributes:true,attributeFilter:['hidden']});
   });
   await f.p.locator('#contact-send').click();await f.p.locator('#contact-sent:not([hidden])').waitFor();
   const transition=await f.p.evaluate(()=>window.confirmationFrames);
   assert.ok(transition.surface.flat().some(f=>f.transform?.includes('scaleY')));
   assert.ok(transition.text.flat().every(f=>!f.transform?.includes('scale')&&!('height'in f)));
   assert.ok(transition.sent.flat().every(f=>!f.transform?.includes('scale')&&!('height'in f)));
   await close(f);await open(f);assert.equal(await f.p.locator('#contact-form').isVisible(),true);assert.deepEqual(f.errors,[]);
  }finally{await f.cleanup();}
 });
}
for(const assets of ['', 'min/'])for(const kb of [0,330])test(`${assets||'source/'}sender folds and unfolds smoothly${kb?' above the keyboard':''}`,async()=>{
 const f=await fixture(assets);try{
  await openForSenderMeasurement(f);
  if(kb){await f.p.evaluate(k=>document.documentElement.style.setProperty('--kb',k+'px'),kb);await f.p.waitForTimeout(400);}
  await f.p.locator('#c-name').fill('Sam Rider');await f.p.locator('#c-email').fill('sam@example.com');
  const start=await f.p.evaluate(()=>{
   const msg=document.querySelector('#c-message');msg.focus({preventScroll:true});const before=msg.getBoundingClientRect().top,sender=document.querySelector('#sender'),height=sender.getBoundingClientRect().height;
   msg.value='Hi';msg.dispatchEvent(new Event('input',{bubbles:true}));
   const after=msg.getBoundingClientRect().top,a=sender.getAnimations().find(a=>a.effect.getKeyframes().some(f=>'height'in f)),duration=a.effect.getTiming().duration,frames=a.effect.getKeyframes();
   a.currentTime=duration/2;const halfway=sender.getBoundingClientRect().height;a.currentTime=0;
   return{before,after,height,halfway,end:parseFloat(frames.at(-1).height),duration,words:document.querySelectorAll('.sender-word').length,
    box:document.querySelector('.sheet-in').getAnimations().flatMap(a=>a.effect.getKeyframes())};
  });
  assert.ok(Math.abs(start.after-start.before)<1,'message starts from its painted position');assert.equal(start.words,2);
  assert.ok(start.halfway<start.height-2&&start.halfway>start.end+2,'the panel itself passes through intermediate heights');
  assert.ok(start.duration>=500,'compaction remains visibly gradual');assert.ok(start.box.every(f=>!('height'in f)),'only the sender panel animates its height; the sheet flows naturally');
  await f.p.waitForFunction(()=>!document.querySelector('.sender-word'));await f.p.waitForTimeout(40);
  assert.equal(await f.p.locator('#from-name').innerText(),'Sam Rider');assert.equal(await f.p.locator('#c-message').inputValue(),'Hi');
  assert.equal(await f.p.locator('#c-message').evaluate(el=>el===document.activeElement),true);
  assert.equal(await f.p.locator('#c-name').count(),1);assert.equal(await f.p.locator('#c-email').count(),1);
  await f.p.locator('#from-change').click();await f.p.waitForFunction(()=>!document.querySelector('.sender-word'));
  assert.equal(await f.p.locator('#c-name').isVisible(),true);assert.equal(await f.p.locator('#c-name').evaluate(el=>el===document.activeElement),true);
  assert.equal(await f.p.locator('#c-name').inputValue(),'Sam Rider');assert.equal(await f.p.locator('#c-email').inputValue(),'sam@example.com');
  assert.equal(await f.p.evaluate(()=>document.querySelectorAll('#sender .ghost').length),0);assert.equal(f.posts.length,0);assert.deepEqual(f.errors,[]);
 }finally{await f.cleanup();}
});
for(const assets of ['', 'min/'])test(`${assets||'source/'}sender reverses from its current position and lets typing take priority`,async()=>{
 const f=await fixture(assets);try{
  await openForSenderMeasurement(f);await f.p.locator('#c-name').fill('Sam Rider');await f.p.locator('#c-email').fill('sam@example.com');
  await f.p.evaluate(()=>{const msg=document.querySelector('#c-message');msg.focus();msg.value='Hi';msg.dispatchEvent(new Event('input',{bubbles:true}));});
  const jump=await f.p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
   const ghost=document.querySelector('.sender-word'),before=ghost.getBoundingClientRect();
   document.querySelector('#from-change').click();const after=document.querySelector('.sender-word').getBoundingClientRect();
   resolve(Math.hypot(after.left-before.left,after.top-before.top));
  })));
  assert.ok(jump<1,'reversal keeps the painted text position');
  await f.p.locator('#c-name').fill('Sam Changed');
  assert.equal(await f.p.locator('#c-name').evaluate(el=>getComputedStyle(el).opacity),'1','typing is immediately visible');
  await f.p.waitForFunction(()=>!document.querySelector('.sender-word'));
  assert.equal(await f.p.locator('#c-name').inputValue(),'Sam Changed');assert.equal(await f.p.locator('#c-message').inputValue(),'Hi');
  await f.p.evaluate(()=>document.querySelector('#c-message').focus());await close(f);
  assert.equal(await f.p.locator('.sender-word').count(),0);assert.equal(await f.p.locator('#sender .ghost').count(),0);assert.deepEqual(f.errors,[]);
 }finally{await f.cleanup();}
});
test('Reduce Motion folds the sender without transitional text copies',async()=>{
 const f=await fixture('',{reduce:true});try{
  await open(f);await fill(f);assert.equal(await f.p.locator('#sender').evaluate(el=>el.classList.contains('known')),true);
  assert.equal(await f.p.locator('.sender-word').count(),0);await f.p.locator('#from-change').click();assert.equal(await f.p.locator('#c-name').isVisible(),true);assert.deepEqual(f.errors,[]);
 }finally{await f.cleanup();}
});
for(const assets of ['', 'min/'])test(`${assets||'source/'}sending during the sender morph clears its transient text before confirmation`,async()=>{
 const f=await fixture(assets);try{
  await open(f);await f.p.locator('#contact-sheet.shown').waitFor();await f.p.locator('#c-name').fill('Sam Rider');await f.p.locator('#c-email').fill('sam@example.com');
  await f.p.evaluate(()=>{const msg=document.querySelector('#c-message');msg.focus({preventScroll:true});msg.value='Hi';msg.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#contact-form').requestSubmit();});
  await f.p.locator('#contact-sent:not([hidden])').waitFor();assert.equal(await f.p.locator('.sender-word').count(),0);assert.equal(await f.p.locator('#sender .ghost').count(),0);assert.equal(f.posts.length,1);assert.deepEqual(f.errors,[]);
 }finally{await f.cleanup();}
});
for(const assets of ['', 'min/'])test(`${assets||'source/'}motion tokens preserve milliseconds when CSS converts units to seconds`,async()=>{
 const f=await fixture(assets);try{
  assert.deepEqual(await f.p.evaluate(()=>({...MOTION})),{fast:180,enter:420,exit:260,layout:340,stagger:50});assert.deepEqual(f.errors,[]);
 }finally{await f.cleanup();}
});
for (const assets of ['', 'min/']) for (const width of [390, 1440]) {
 test(`${assets || 'source/'}${width}px contact form moves together and reverses in place from the menu`, async () => {
  const f = await fixture(assets, {width});
  try {
   await f.p.locator('.fi-menubtn').click();
   const selector = '#fi-floating-links [data-contact]';
   await f.p.locator(selector).scrollIntoViewIfNeeded();
   const initialScroll = await f.p.evaluate(() => scrollY);
   const samples = await f.p.evaluate(selector => {
    const trigger = document.querySelector(selector), dialog = document.querySelector('#contact-sheet');
    trigger.click();
    const animation = dialog._presentation;
    animation.pause();
    const sample = () => {
     const box = dialog.getBoundingClientRect();
     return {top:box.top, left:box.left, width:box.width, height:box.height, opacity:Number(getComputedStyle(dialog).opacity),
      textOffset:dialog.querySelector('#c-message').getBoundingClientRect().top - box.top};
    };
    const duration = animation.effect.getTiming().duration;
    animation.currentTime = 0; const start = sample();
    animation.currentTime = duration; const end = sample();
    animation.currentTime = duration * .4; const middle = sample();
    dialog.querySelector('[data-close]').click(); const reversing = sample();
    trigger.click(); const reopening = sample();
    dialog.querySelector('#c-message').focus();
    return {start, middle, end, reversing, reopening, sameAnimation:dialog._presentation === animation};
   }, selector);
   assert.ok(samples.sameAnimation);
   assert.ok(samples.middle.top > samples.end.top && samples.middle.top < samples.start.top);
   assert.ok(samples.middle.opacity > 0 && samples.middle.opacity < 1);
   assert.ok(samples.start.top - samples.end.top <= (width < 600 ? 50 : 20));
   for (const state of [samples.start, samples.middle, samples.reversing, samples.reopening]) {
    for (const key of ['width','height','left','textOffset']) assert.ok(Math.abs(samples.end[key] - state[key]) < 1, key);
   }
   for (const state of [samples.reversing, samples.reopening]) {
    assert.ok(Math.abs(samples.middle.top - state.top) < 1);
    assert.ok(Math.abs(samples.middle.opacity - state.opacity) < .01);
   }
   await f.p.waitForFunction(() => !document.querySelector('#contact-sheet')._presentation);
   assert.equal(await f.p.locator('#c-message').evaluate(el => el === document.activeElement), true);
   await close(f);
   await f.p.waitForFunction(() => document.activeElement.matches('.fi-menubtn'));
   assert.ok(Math.abs(await f.p.evaluate(() => scrollY) - initialScroll) < 2);
   assert.deepEqual(f.errors, []);
  } finally { await f.cleanup(); }
 });
}
for(const assets of ['', 'min/'])test(`${assets||'source/'}keyboard viewport frames track directly, settle without polling, and preserve the draft`,async()=>{
 const f=await fixture(assets,{viewportEvents:true});try{
  await open(f);await f.p.locator('#c-name').fill('Sam Rider');await f.p.locator('#c-email').fill('sam@example.com');await f.p.locator('#c-message').fill('Keep this draft');await f.p.waitForFunction(()=>!document.querySelector('.sender-word'));
  for(const inset of [100,190,330]){
   await f.p.evaluate(inset=>setTestViewport({height:innerHeight-inset}),inset);
   await f.p.waitForFunction(inset=>parseFloat(document.documentElement.style.getPropertyValue('--kb'))===inset,inset);
   const state=await f.p.evaluate(()=>({bottom:parseFloat(getComputedStyle(document.querySelector('#contact-sheet')).bottom),transition:getComputedStyle(document.querySelector('#contact-sheet')).transitionDuration}));
   assert.ok(Math.abs(state.bottom-inset-8)<1,'sheet follows the actual viewport rather than easing behind it');assert.equal(state.transition,'0s');
  }
  await f.p.waitForTimeout(850);const reads=await f.p.evaluate(()=>viewportReads);await f.p.waitForTimeout(160);assert.equal(await f.p.evaluate(()=>viewportReads),reads,'no permanent frame loop while typing');
  assert.equal(await f.p.locator('#c-message').inputValue(),'Keep this draft');assert.equal(await f.p.locator('#c-message').evaluate(el=>el===document.activeElement),true);
  await f.p.evaluate(()=>setTestViewport({height:innerHeight-360},true));await f.p.locator('#c-message').press('End');await f.p.keyboard.type('!');
  await f.p.waitForFunction(()=>parseFloat(document.documentElement.style.getPropertyValue('--kb'))===360);assert.equal(await f.p.locator('#c-message').inputValue(),'Keep this draft!','typing catches silent viewport movement without losing input');
  await f.p.evaluate(()=>setTestViewport({height:innerHeight-440,scale:1.5}));await f.p.waitForTimeout(80);assert.equal(await f.p.evaluate(()=>parseFloat(document.documentElement.style.getPropertyValue('--kb'))),360,'pinch zoom does not masquerade as a keyboard');
  for(const inset of [190,50,0]){await f.p.evaluate(inset=>setTestViewport({height:innerHeight-inset,scale:1}),inset);await f.p.waitForFunction(inset=>parseFloat(document.documentElement.style.getPropertyValue('--kb'))===inset,inset);}
  await close(f);assert.deepEqual(f.errors,[]);
 }finally{await f.cleanup();}
});

test('dismissing with the keyboard raised holds the sheet above it until the fade finishes', async () => {
 const f = await fixture('', {viewportEvents:true});
 try {
  // Dismissing at frame zero closes synchronously. Let the sheet settle
  // so the keyboard test always has an exit animation to pause.
  await openForSenderMeasurement(f);
  await f.p.locator('#c-message').fill('Keep my draft');
  await f.p.evaluate(() => setTestViewport({height:innerHeight - 290}));
  await f.p.waitForFunction(() => document.documentElement.style.getPropertyValue('--kb') === '290px');
  const bottom = await f.p.evaluate(() => {
   const d = document.querySelector('#contact-sheet'), start = getComputedStyle(d).bottom;
   d.querySelector('[data-close]').click();
   d._presentation.pause();
   setTestViewport({height:innerHeight});
   return start;
  });
  await f.p.waitForFunction(() => document.documentElement.style.getPropertyValue('--kb') === '0px');
  assert.equal(await f.p.locator('#contact-sheet').evaluate(d => getComputedStyle(d).bottom), bottom);
  await f.p.evaluate(() => document.querySelector('#contact-sheet')._presentation.play());
  await f.p.locator('#contact-sheet:not([open])').waitFor({state:'attached'});
  await open(f);
  assert.equal(await f.p.locator('#c-message').inputValue(), 'Keep my draft');
  assert.equal(await f.p.locator('#contact-sheet').evaluate(d => d.style.bottom), '');
 } finally { await f.cleanup(); }
});

test('dragging the contact handle keeps the page still and a downward swipe dismisses it', async () => {
 const f = await fixture('');
 try {
  await open(f);
  await f.p.waitForFunction(() => !document.querySelector('#contact-sheet')._presentation);
  const handle = await f.p.locator('#contact-sheet .grab').boundingBox();
  const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2;
  await f.p.mouse.move(x, y);
  await f.p.mouse.down();
  await f.p.mouse.move(x, y + 140, {steps:8});
  const state = await f.p.evaluate(() => ({
   sheet:document.querySelector('#contact-sheet').getBoundingClientRect().top,
   page:getComputedStyle(document.querySelector('#page')).transform
  }));
  assert.ok(state.sheet > handle.y + 100);
  assert.equal(state.page, 'none');
  await f.p.mouse.up();
  await f.p.locator('#contact-sheet:not([open])').waitFor({state:'attached'});
  assert.deepEqual(f.errors, []);
 } finally { await f.cleanup(); }
});

for (const width of [390,1440]) test(`the incoming contact page accepts the first press during the paper transition at ${width}px`, async () => {
 const f = await fixture('min/', {width});
 try {
  await f.p.locator('footer .fi-contact-page').evaluate(link => link.click());
  await f.p.waitForURL('**/contact/');
  const topic = f.p.getByRole('combobox', {name:'Topic'});
  const point = await topic.evaluate(el => {
   const r = el.getBoundingClientRect();
   const x = r.left+12, y = r.top+r.height/2;
   return {x,y,hit:document.elementFromPoint(x,y) === el};
  });
  assert.ok(point.hit, 'the live form owns its hit target');
  if (width < 600) await f.p.touchscreen.tap(point.x,point.y);
  else await f.p.mouse.click(point.x,point.y);
  assert.equal(await topic.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(f.errors, []);
 } finally { await f.cleanup(); }
});

test('loading the contact cover leaves an already open Topic choice available', async () => {
 const f = await fixture('min/'), photo = deferred();
 try {
  await f.ctx.route('**/projects/open-road.webp', async route => { await photo.promise; await route.fallback(); });
  await f.p.goto(HOME + '/contact/', {waitUntil:'domcontentloaded'});
  const topic = f.p.getByRole('combobox', {name:'Topic'});
  await topic.click();
  assert.equal(await topic.getAttribute('aria-expanded'), 'true');
  photo.resolve();
  await f.p.waitForLoadState('load');
  await f.p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.equal(await topic.getAttribute('aria-expanded'), 'true');
  await f.p.getByRole('option', {name:'InFlite',exact:true}).click();
  assert.equal(await f.p.locator('select[name=topic]').inputValue(), 'InFlite');
 } finally { photo.resolve(); await f.cleanup(); }
});

test('a Topic press survives a viewport scroll that flips the menu, and dragging off cancels it', async () => {
 const f = await fixture('min/', {width:1440});
 try {
  const {p} = f;
  await p.goto(HOME + '/contact/');
  const trigger = p.getByRole('combobox', {name:'Topic'}), panel = p.locator('.topic-panel');
  await trigger.click();
  await panel.evaluate(el => Promise.all(el.getAnimations({subtree:true}).map(a => a.finished)));
  assert.ok(await panel.evaluate(el => el.hasAttribute('data-above')));
  const item = p.getByRole('option',{name:'InFlite',exact:true}), box = await item.boundingBox();
  const x = box.x+18, y = box.y+box.height/2;
  await p.mouse.move(x,y); await p.mouse.down();
  const moved = await item.evaluate(async (option,{x,y}) => {
   const panel = option.closest('.topic-panel'), end = document.scrollingElement.scrollHeight - innerHeight;
   for (let top = scrollY + 160; top <= end + 20; top += 20) {
    scrollTo({top,behavior:'instant'});
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!panel.hasAttribute('data-above') && !option.contains(document.elementFromPoint(x,y))) return true;
   }
   return false;
  },{x,y});
  assert.ok(moved, 'the pressed option has moved clear of the stationary pointer');
  await p.mouse.up();
  assert.equal(await trigger.innerText(), 'InFlite');
  await trigger.click();
  const other = p.getByRole('option',{name:'Something else'});
  await panel.evaluate(el => Promise.all(el.getAnimations({subtree:true}).map(a => a.finished.catch(()=>{}))));
  const r = await other.boundingBox();
  await p.mouse.move(r.x+18,r.y+r.height/2); await p.mouse.down();
  await p.mouse.move(r.x+r.width+35,r.y+r.height/2,{steps:4}); await p.mouse.up();
  assert.equal(await trigger.innerText(), 'InFlite');
  assert.deepEqual(f.errors, []);
 } finally { await f.cleanup(); }
});

for (const [path, cover] of [['/contact/', '.cover'], ['/missing-ride', '.lost-prints']]) test(`enabling motion after arriving at ${path} keeps the cover in place`, async () => {
 const f = await fixture('min/', {reduce:true});
 try {
  if (path === '/missing-ride') await f.ctx.route('**/missing-ride', route =>
   route.fulfill({status:404, contentType:'text/html', path:resolve(ROOT,'404.html')}));
  await f.p.goto(HOME + path);
  await f.p.emulateMedia({reducedMotion:'no-preference'});
  assert.deepEqual(await f.p.locator(cover).evaluate(el =>
   el.getAnimations({subtree:true}).filter(a => /^(contact-|lost-print-)/.test(a.animationName)).map(a => a.animationName)), []);
 } finally { await f.cleanup(); }
});

for (const navigation of [true, false]) test(`Back to bio restores the original section after the form anchor (Navigation API ${navigation})`, async () => {
 const f = await fixture('min/', {width:390});
 try {
  const {p} = f, origin = HOME + '/?visit=motion#get-in-touch';
  if (!navigation) await f.ctx.addInitScript(() => Object.defineProperty(window, 'navigation', {value:undefined, configurable:true}));
  await p.goto(origin);
  await p.evaluate(() => document.fonts.ready);
  const contact = p.locator('footer .fi-contact-page');
  await contact.scrollIntoViewIfNeeded();
  const y = await p.evaluate(() => scrollY);
  const key = await p.evaluate(() => window.navigation?.currentEntry.key);
  await contact.click();
  await p.locator('.cover .down').click();
  assert.equal(new URL(p.url()).hash, '#message');
  await p.getByRole('link', {name:'Back to bio'}).click();
  await p.waitForURL(url => url.pathname === '/');
  assert.equal(p.url(), origin);
  await p.waitForFunction(y => Math.abs(scrollY - Math.min(y, document.scrollingElement.scrollHeight - innerHeight)) < 2, y);
  if (key) assert.equal(await p.evaluate(() => window.navigation.currentEntry.key), key);
  assert.deepEqual(f.errors, []);
 } finally { await f.cleanup(); }
});

test('an interrupted sheet drag releases the handle and keeps the draft open', async () => {
 const f = await fixture('');
 try {
  await open(f);
  const sheet = f.p.locator('#contact-sheet'), grab = sheet.locator('.grab');
  await f.p.waitForFunction(() => !document.querySelector('#contact-sheet')._presentation);
  for (const interruption of ['pointercancel', 'lostpointercapture']) {
   await grab.evaluate(el => el.addEventListener('pointerdown', event => { el.dataset.pointer = event.pointerId; }, {once:true}));
   const box = await grab.boundingBox(), x = box.x + box.width/2, y = box.y + box.height/2;
   await f.p.mouse.move(x,y); await f.p.mouse.down();
   await f.p.mouse.move(x,y+126,{steps:4});
   const before = await sheet.boundingBox();
   await sheet.evaluate(el => el.dispatchEvent(new PointerEvent('pointermove', {bubbles:true,pointerId:99,clientY:6})));
   assert.ok(Math.abs((await sheet.boundingBox()).y - before.y) < 1, 'a second pointer cannot move the sheet');
   const id = Number(await grab.getAttribute('data-pointer'));
   if (interruption === 'pointercancel') await sheet.dispatchEvent('pointercancel', {pointerId:id,isPrimary:true});
   else {
    await sheet.evaluate((el,id) => el.releasePointerCapture(id), id);
    await f.p.mouse.move(x,y+127);
   }
   await f.p.mouse.up();
   await sheet.evaluate(el => Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
   assert.ok(await sheet.evaluate(el => el.open && !el.matches('.closing, .dragging') && !document.body.classList.contains('pulling')));
   assert.ok(Math.abs((await grab.boundingBox()).y - box.y) < 1);
  }
  await close(f);
  assert.deepEqual(f.errors, []);
 } finally { await f.cleanup(); }
});

test('a sheet stops its rebound when Reduce Motion is enabled', async () => {
 const f = await fixture('');
 try {
  await open(f);
  const sheet = f.p.locator('#contact-sheet');
  await f.p.waitForFunction(() => !document.querySelector('#contact-sheet')._presentation);
  const box = await sheet.locator('.grab').boundingBox(), x = box.x+box.width/2, y = box.y+box.height/2;
  await f.p.mouse.move(x,y); await f.p.mouse.down(); await f.p.mouse.move(x,y+18); await f.p.mouse.up();
  await sheet.evaluate(el => { el._rebound.pause(); el._rebound.currentTime = 80; });
  await f.p.emulateMedia({reducedMotion:'reduce'});
  await f.p.waitForFunction(() => !document.querySelector('#contact-sheet')._rebound);
  assert.equal(await sheet.evaluate(el => getComputedStyle(el).transform), 'none');
  assert.ok(await sheet.isVisible());
 } finally { await f.cleanup(); }
});

test('Escape dismisses from the current drag position and a quick reopen returns the sheet to rest', async () => {
 const f = await fixture('min/');
 try {
  await openForSenderMeasurement(f);
  const sheet = f.p.locator('#contact-sheet'), grab = await sheet.locator('.grab').boundingBox();
  const x = grab.x + grab.width/2, y = grab.y + grab.height/2;
  await f.p.mouse.move(x,y); await f.p.mouse.down(); await f.p.mouse.move(x,y+90,{steps:3});
  const held = await sheet.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m42);
  await f.p.keyboard.press('Escape');
  const [end,start] = await sheet.evaluate(el => el._presentation.effect.getKeyframes().map(frame => new DOMMatrix(frame.transform).m42));
  assert.ok(held > 50 && Math.abs(start-held) < 1 && end > start, 'dismissal continues down from the held position');
  const frames = await sheet.evaluate(async el => {
   const pose = () => { const s = getComputedStyle(el); return {y:s.transform === 'none' ? 0 : new DOMMatrix(s.transform).m42, opacity:Number(s.opacity)}; };
   const closing = el._presentation;
   closing.pause(); closing.currentTime = closing.effect.getTiming().duration * .55;
   const before = pose();
   document.querySelector('#fi-floating-links [data-contact]').click();
   const after = pose();
   await el._presentation.finished;
   await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
   return {before,after,rest:pose()};
  });
  assert.ok(Math.abs(frames.after.y-frames.before.y) < 1 && Math.abs(frames.after.opacity-frames.before.opacity) < .01);
  assert.deepEqual(frames.rest, {y:0,opacity:1});
  await f.p.mouse.up();
  await close(f);
  assert.deepEqual(f.errors, []);
 } finally { await f.cleanup(); }
});

test('the returning account photo settles at the header when Reduce Motion is enabled mid-flight', async () => {
 const f = await fixture('min/', {width:390});
 try {
  await f.ctx.route('**/api/me', route => route.fulfill({json:{signedIn:true,name:'Sam Rider',email:'sam@example.com'}}));
  await f.p.goto(HOME + '/?return=account#signedin');
  await f.p.waitForFunction(() => {
   const flight = document.querySelector('.back-in-av')?.getAnimations().find(a => a.effect.getKeyframes().length > 3);
   if (!flight) return false;
   flight.pause(); flight.currentTime = 240;
   return true;
  });
  await f.p.emulateMedia({reducedMotion:'reduce'});
  await f.p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.equal(await f.p.locator('.back-in-av, #signedin, #me.held').count(), 0);
  assert.ok(await f.p.locator('#me').isVisible());
  assert.deepEqual(f.errors, []);
 } finally { await f.cleanup(); }
});
