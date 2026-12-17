const {test,before,after}=require('node:test'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright'),{resolve}=require('node:path'),{existsSync}=require('node:fs');
const ROOT=resolve(__dirname,'../..'),IFL=resolve(ROOT,'../inflite');let browser,serveKit,KIT,routeFitness,meAnswer;
before(async()=>{({serveKit,KIT}=await import('./roofkit/serve.mjs'));({routeFitness,meAnswer}=await import('./mocks/fitnessmock.mjs'));browser=process.env.FITNESS_UI_BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});});
after(async()=>browser?.close());
for(const width of [320,1440])test(`Fitness filters retain keyboard focus and their actual selection transition at ${width}px`,async()=>{
 const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:width===320?'light':'dark',reducedMotion:'no-preference',locale:'en-GB',timezoneId:'Europe/London'});
 const me=meAnswer();me.offers=[];me.data.prefs={...me.data.prefs,onboarded:true,ask:false,maps:'tap'};await serveKit(ctx,{main:ROOT+'/',ifl:IFL+'/'});const state=await routeFitness(ctx,KIT,{me}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(KIT+'/?module=/fitness/roof/fitness.js&apps=weather,fitness');await page.waitForFunction(()=>window.kit?.ready);await page.evaluate(()=>kit.F.nav.go('/fitness/#today'));await page.locator('.week-overview').waitFor();
  await page.locator('[data-destination=you]').click();
  for(const [section,label,choice]of [['Activities','Sport','Rides'],['Progress','Range','Year']]){
   await page.locator('.fx-personal').getByRole('button',{name:section,exact:true}).click();const seg=page.getByRole('group',{name:label,exact:true}),button=seg.getByRole('button',{name:choice,exact:true});await button.waitFor();
   await page.evaluate(label=>{const seg=document.querySelector(`.fx-sec:not([hidden]) > .seg[aria-label="${label}"]`);window.__filter=seg;window.__from=Number(seg.style.getPropertyValue('--at'));window.__chosen=[...seg.querySelectorAll('button')].find(b=>b.textContent===(label==='Sport'?'Rides':'Year'));},label);
   // Capture the transition when it starts, even if a loaded CI host takes longer
   // than its duration to return from the keyboard command.
   await seg.evaluate(el=>el.addEventListener('transitionrun',event=>{
     if(event.propertyName==='translate'){
       const animation=el.getAnimations({subtree:true}).find(a=>a.transitionProperty==='translate');
       animation?.pause();
     }
   },{once:true}));
   assert.ok(await button.evaluate(e=>e.getBoundingClientRect().height>=44));await button.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>__chosen.getAttribute('aria-pressed')==='true');
   const moving=await page.evaluate(()=>{const motion=__filter.getAnimations({subtree:true}).find(a=>a.transitionProperty==='translate');if(!motion)return null;motion.pause();motion.currentTime=motion.effect.getTiming().duration/2;window.__filterMotion=motion;return {position:parseFloat(getComputedStyle(__filter,'::before').translate),at:Number(__filter.style.getPropertyValue('--at')),from:__from,same:__filter===document.querySelector('.fx-sec:not([hidden]) > .seg'),focus:document.activeElement===__chosen};});
   assert.ok(moving,'the retained highlight has a real running CSS transition');assert.equal(moving.same,true);assert.equal(moving.focus,true);assert.ok(moving.position>moving.from*100&&moving.position<moving.at*100,'highlight is between its old and new positions');
   await page.evaluate(()=>__filterMotion.finish());await page.waitForFunction(()=>__filterMotion.playState==='finished');
   await page.evaluate(async()=>{const c=await import('/fitness/roof/core.js');c.emit('acts');});await page.waitForTimeout(80);
   assert.equal(await page.evaluate(()=>document.activeElement===__chosen&&__filter===document.querySelector('.fx-sec:not([hidden]) > .seg')),true,'a data redraw retains the focused filter too');
   await page.emulateMedia({reducedMotion:'reduce'});const first=seg.getByRole('button').first();await first.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>__filter.style.getPropertyValue('--at')==='0');assert.equal(await page.evaluate(()=>document.activeElement===__filter.querySelector('button')),true);
   assert.equal(await page.evaluate(()=>__filter.getAnimations({subtree:true}).some(a=>a.transitionProperty==='translate'&&a.playState==='running')),false,'reduced motion changes selection immediately');await page.emulateMedia({reducedMotion:'no-preference'});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   if (section === 'Activities') {
     await seg.getByRole('button', { name: 'Other', exact: true }).click();
     await page.getByRole('button', { name: 'Show all activities' }).click();
     await page.waitForFunction(() => document.querySelector('.journal-history .row'));
     assert.equal(await seg.getByRole('button', { name: 'All', exact: true }).getAttribute('aria-pressed'), 'true');
   }
   if(process.env.FITNESS_UI_SHOTS)await page.screenshot({path:process.env.FITNESS_UI_SHOTS+`/after-roof-${section.toLowerCase()}-${width}.png`});
  }
  await page.locator('[data-destination=today]').click();assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.target?.closest?.('.fx-sec[hidden]')).length),0,'hidden Fitness sections perform no animation work');assert.equal(state.puts.length,0,'filtering does not change the saved training record');assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
});

test('the journal compares four local weeks, excludes tomorrow, and keeps units and pending totals explicit', async () => {
  const context = await browser.newContext({ timezoneId: 'Europe/London' });
  try {
    await serveKit(context, { main: ROOT + '/', ifl: IFL + '/' });
    const page = await context.newPage();
    await page.goto(KIT + '/?module=/fitness/roof/fitness.js&apps=weather,fitness');
    const result = await page.evaluate(async () => {
      const { activityOverview } = await import('/fitness/activity-overview.js');
      const { addDays } = await import('/fitness/workouts.js');
      const { U } = await import('/fitness/ui.js');
      const today = new Date(2026, 3, 4).getTime();
      const activity = offset => ({
        start: addDays(today, offset), sum: { moving: 3600, dist: 1609.344, ascent: 10, tss: 20 },
      });
      const activities = [-28, -27, -20, -13, -6, 0, 1].map(activity);
      U.metric = false;
      const draw = (ready, items = activities) => activityOverview(items, today, ready, item => item.sum, true);
      const overview = draw(true);
      return {
        times: Array.from(overview.querySelectorAll('.journal-trend li b'), node => node.textContent),
        distance: overview.querySelectorAll('dd')[1].textContent,
        prior: overview.querySelector('.journal-change').textContent,
        pending: draw(false).querySelector('[role=status]').textContent,
        pendingChart: !!draw(false).querySelector('figure'),
        empty: draw(true, []).querySelector('dd').textContent,
      };
    });
    assert.deepEqual(result.times, ['1 h', '1 h', '1 h', '2 h']);
    assert.equal(result.distance, '5.0 mi');
    assert.equal(result.prior, '+400% vs prior 4 weeks');
    assert.match(result.pending, /Calculating/);
    assert.equal(result.pendingChart, false);
    assert.equal(result.empty, '0 min');
  } finally {
    await context.close();
  }
});

async function fitnessJournal({hub=false,width=390}={}) {
  const ctx = await browser.newContext({viewport:{width,height:920},reducedMotion:'reduce',serviceWorkers:'block'});
  const base = hub ? KIT : 'https://fitness.localhost';
  const me = meAnswer();
  me.name = 'Fixture Rider';
  me.offers = [];
  me.data.prefs = {...me.data.prefs, onboarded:true, ask:false, maps:'tap'};
  me.acts = me.acts.map((a,i) => ({...a, name:'Ride '+(i+1), sum:{...a.sum, moving:0, secs:3600}}));
  if (hub) await serveKit(ctx,{main:ROOT+'/',ifl:IFL+'/'});
  else {
    await ctx.addInitScript(() => {
      localStorage.setItem('fitness:welcomed','true');
      localStorage.setItem('fitness:asked',String(new Date().setHours(0,0,0,0)));
    });
    await ctx.route('**/*', r => {
      const {origin,pathname} = new URL(r.request().url());
      const path = resolve(ROOT,'fitness',pathname === '/' ? 'index.html' : pathname.slice(1));
      if (pathname === '/version') return r.fulfill({json:{build:null}});
      return origin===base && existsSync(path) ? r.fulfill({path}) : r.fulfill({status:404});
    });
    await ctx.route(base+'/api/session', r => r.fulfill({json:{signedIn:true,user:{id:me.id,name:me.name}}}));
  }
  const state = await routeFitness(ctx,base,{me});
  let status = 200;
  const replies = [];
  await ctx.route(base+'/api/fitness/social',r => {
    if (r.request().postDataJSON()?.op !== 'athlete') return r.fallback();
    replies.push(status);
    return r.fulfill({status,json:status===200 ? {member:false} : {}});
  });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror',e => errors.push(e.message));
  p.setDefaultTimeout(12500);
  try {
    if (hub) {
      await p.goto(KIT+'/?module=/fitness/roof/fitness.js&apps=weather,fitness');
      await p.waitForFunction(()=>window.kit?.ready);
      await p.evaluate(()=>kit.F.nav.go('/fitness/#activities'));
    } else await p.goto(base+'/#activities');
    await p.locator('.fa-follow button').waitFor();
    return {p,ctx,state,replies,errors,expire(code){status=code;}};
  } catch (error) {await ctx.close();throw error;}
}

for (const hub of [true,false]) test('Fitness clears the previous rider on a rejected profile check in '+(hub?'InFlite':'standalone'),async()=>{
  const {p,ctx,state,replies,errors,expire}=await fitnessJournal({hub});
  try {
    assert.match(await p.locator('.fa-identity').textContent(),/Fixture Rider/);
    const code = hub ? 409 : 401;
    expire(code);
    await p.locator('.fx-personal').getByRole('button',{name:'Progress',exact:true}).click();
    await p.waitForFunction(()=>!document.querySelector('.fa-athlete'));
    assert.equal(replies.at(-1),code);
    if (hub) {
      await p.waitForFunction(()=>kit.state.checks>0);
      await p.getByText(/Reload InFlite/).waitFor();
      assert.equal(await p.evaluate(()=>kit.state.lost),0,'a changed owner must not sign out a new session');
    } else await p.locator('.welcome').waitFor();
    assert.doesNotMatch(await p.locator('body').textContent(),/Fixture Rider|Ride 1\b/);
    assert.equal(state.puts.length,0);
    assert.deepEqual(errors,[]);
  } finally {await ctx.close();}
});

test('Standalone Fitness keeps keyboard navigation and compact activity results usable',async()=>{
  const {p,ctx,errors}=await fitnessJournal();
  try {
    // A response to a retired panel must not sign out the active rider, even
    // when a transport delivers the response after an abort.
    await p.evaluate(()=>{
      const fetch = window.fetch;
      window.fetch = (url,init)=>{
        if(url!=='/api/fitness/social'||JSON.parse(init.body).op!=='athlete') return fetch(url,init);
        window.fetch = fetch;
        return new Promise(resolve=>{window.finishOldCheck=()=>resolve(new Response(null,{status:409}));});
      };
    });
    await p.locator('.fx-personal').getByRole('button',{name:'Progress',exact:true}).click();
    await p.waitForFunction(()=>!!window.finishOldCheck);
    const tab=p.locator('.tabbar button.tab:not(.side-only)').nth(2);
    await tab.focus();await p.keyboard.press('Enter');
    await p.evaluate(()=>window.finishOldCheck());
    assert.equal(await tab.evaluate(el=>el===document.activeElement),true);
    await p.keyboard.press('Control+k');
    const search=p.getByRole('searchbox',{name:'Search your activities'});
    await p.waitForFunction(()=>document.activeElement?.matches('.fa-find input'));
    await search.pressSequentially('Ride');
    assert.equal(await p.locator('.fa-results .fa-row').count(),20);
    const more=p.getByRole('button',{name:'Show more',exact:true});
    await more.focus();await p.keyboard.press('Enter');
    assert.equal(await p.locator('.fa-results .fa-row').nth(20).evaluate(el=>el===document.activeElement),true);
    assert.match(await p.locator('.fa-results .fa-row').first().textContent(),/0 min/);
    assert.deepEqual(errors,[]);
  } finally {await ctx.close();}
});
