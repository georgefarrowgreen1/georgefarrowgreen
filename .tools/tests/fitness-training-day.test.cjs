const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

const root = resolve(__dirname, '../..');
for (const width of [390, 1280]) test(`Training day links the plan, rest days and recorded workout review at ${width}px`, async () => {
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
    await page.evaluate(()=>kit.F.nav.go('/fitness/'));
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
    await hero.getByRole('button',{name:'Review workout'}).click();
    await page.locator('dialog[open][data-sheet=workout-review]').waitFor();
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
