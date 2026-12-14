const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

const root = resolve(__dirname, '../..');
for (const [width, change] of [[390,'redraw'], [1280,'redraw'], [390,'day'], [1280,'account']]) test(`Training day opens the matching workout after a slow load or cancels after navigation (${change}, ${width}px)`, async () => {
  const { serveKit, KIT } = await import('./roofkit/serve.mjs');
  const { meAnswer, rideFit, routeFitness } = await import('./mocks/fitnessmock.mjs');
  const { addDays, startOfDay, mondayOf } = await import('../../fitness/workouts.js');
  const { dayKey } = await import('./unit/fixtures/fx.mjs');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args:['--no-sandbox'] });
  try {
    const context = await browser.newContext({viewport:{width,height:850}, colorScheme:'dark', timezoneId:'UTC', reducedMotion:'reduce', serviceWorkers:'block'});
    await serveKit(context, {main:root+'/', ifl:resolve(root,'../inflite')+'/'});
    const today = startOfDay(Date.now()), ridden = addDays(today,-1), rest = addDays(today,1);
    const me = meAnswer(Date.now(),{today});
    me.offers = []; me.times = [];
    me.data.prefs = {...me.data.prefs, onboarded:true, ask:false, maps:'tap'};
    me.data.swaps = {[today]:'tempo-3x15',[ridden]:'tempo-3x15',[rest]:null};
    const ride = {...me.acts[0], id:'a0000000-0000-4000-8000-000000000001',
      name:'Quayside ride', start:ridden + 9*3600e3, file:'quay.fit', gz:false, workout:'tempo-3x15'};
    me.acts = [ride];
    await routeFitness(context,KIT,{me});
    await context.route(KIT+'/api/fitness/acts/'+ride.id, r => r.fulfill({contentType:'application/octet-stream',body:rideFit(ride.start+7200e3)}));
    await context.route(KIT+'/api/fitness/acts/'+ride.id+'/review', r => r.fulfill({json:{ver:0,review:null}}));
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(KIT+'/?module=/fitness/roof/fitness.js&apps=weather,fitness');
    await page.waitForFunction(()=>window.kit?.ready);
    await page.evaluate(()=>kit.F.nav.go('/fitness/#today'));
    const hero = page.locator('[data-k=daycard]');
    await hero.getByRole('heading',{name:'Tempo 3 × 15'}).waitFor();
    const calendar = page.getByRole('navigation',{name:'Training calendar'});
    const summary = await hero.boundingBox(), grid = await calendar.boundingBox();
    assert.equal(grid.x > summary.x + summary.width - 1,width >= 980,'calendar is next to workout only on desktop');
    assert.equal(await hero.locator('.training-profile-head small').innerText(),'208 W');
    if(process.env.FITNESS_DAY_SHOTS) {
      mkdirSync(process.env.FITNESS_DAY_SHOTS,{recursive:true});
      await page.screenshot({path:resolve(process.env.FITNESS_DAY_SHOTS,'today-'+width+'.png')});
    }
    await hero.getByRole('button',{name:'View workout'}).click();
    const dialog=page.getByRole('dialog').filter({visible:true}).last();
    await dialog.waitFor();
    await dialog.getByRole('button',{name:'Close',exact:true}).click();
    if(width < 980) await calendar.getByRole('button',{name:/Training calendar/}).click();
    assert.equal(await calendar.locator('.training-date-grid button').count(),14);
    await calendar.locator('[data-day="'+dayKey(rest)+'"]').click();
    await hero.getByRole('heading',{name:'Rest day'}).waitFor();
    assert.equal(await hero.getByRole('button',{name:'View workout'}).count(),0);
    if (ridden < mondayOf(today)) await calendar.getByRole('button',{name:'The week before'}).click();
    await calendar.locator('[data-day="'+dayKey(ridden)+'"]').click();
    await hero.getByRole('heading',{name:'Quayside ride'}).waitFor();
    // Pause the review module while Fitness refreshes the screen, just as a FIT
    // completing its background interval analysis can do on a slow connection.
    let requested, release;
    const started = new Promise(resolve => { requested = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    await context.route('**/fitness/workout-review-entry.js*', async route => {
      requested(); await gate; await route.fallback();
    });
    const action = hero.getByRole('button',{name:'Review workout'});
    const originalButton = await action.elementHandle();
    const originalCard = await hero.elementHandle();
    await action.click();
    await started;
    if (change === 'day') {
      await calendar.locator('[data-day="'+dayKey(today)+'"]').click();
    } else {
      await page.evaluate(async change => {
        const {S,emit} = await import('/fitness/roof/core.js');
        if (change === 'account') S.me = {...S.me, id:'other-athlete'};
        emit('acts');
      }, change);
    }
    await page.waitForFunction(card => !card.isConnected,originalCard);
    assert.equal(await originalButton.evaluate(button => button.isConnected),change === 'redraw');
    release();
    await page.waitForFunction(button => !button.disabled,originalButton);
    const review = page.locator('dialog[open][data-sheet=workout-review]');
    if (change === 'redraw') await review.waitFor();
    else assert.equal(await review.count(),0,'a stale request must not open a different day or account');
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
