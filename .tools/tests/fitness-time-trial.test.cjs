const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium, webkit } = require('playwright');

const root = resolve(__dirname, '../..');
const framework = resolve(process.env.ROOF_IFL || resolve(root, '../inflite'));
let browser;

before(async () => {
  browser = process.env.FITNESS_UI_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--no-sandbox'],
  });
});
after(async () => browser?.close());

// Synthetic ten-mile rolling course with a 50 m climb in each direction.
function courseFile() {
  const points = Array.from({ length: 161 }, (_, i) => {
    const progress = Math.min(i, 160 - i) / 80;
    const lat = (52.797 + progress * 0.07235).toFixed(6);
    const elevation = Math.round(22 + 50 * Math.sin(progress * Math.PI) ** 4);
    return `<trkpt lat="${lat}" lon="1.222"><ele>${elevation}</ele></trkpt>`;
  });
  return {
    name: 'rolling-ten.gpx', mimeType: 'application/gpx+xml',
    buffer: Buffer.from(`<gpx version="1.1" creator="InFlite test"><trk><name>Rolling ten (sample course)</name><trkseg>${points.join('')}</trkseg></trk></gpx>`),
  };
}

// An asymmetric closed loop with a different bearing in each sector.
function rollingLoop(){
  const points=Array.from({length:361},(_,i)=>{
    const a=i*Math.PI/180;
    const lat=52.8+.0174*Math.sin(a)+.0032*Math.cos(3*a)+.0016*Math.sin(5*a);
    const lon=1.22+.039*Math.cos(a)+.005*Math.sin(4*a)+.002*Math.cos(7*a);
    const ele=46+14*Math.sin(2*a)+8*Math.cos(3*a)+4*Math.sin(7*a);
    return `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele.toFixed(2)}</ele></trkpt>`;
  });
  return {name:"valley-loop.gpx",mimeType:"application/gpx+xml",
    buffer:Buffer.from(`<gpx version="1.1" creator="Fitness"><trk><name>Valley loop</name><trkseg>${points.join("")}</trkseg></trk></gpx>`)};
}

function clockSeconds(clock) {
  return clock.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

async function openFitness(t, standalone, admin = true, fixture = false) {
  const { KIT, serveKit } = await import('./roofkit/serve.mjs');
  const { meAnswer, routeFitness } = await import('./mocks/fitnessmock.mjs');
  const context = await browser.newContext({
    viewport: { width: standalone ? 320 : 390, height: 844 },
    colorScheme: standalone ? 'light' : 'dark', reducedMotion: 'reduce', serviceWorkers: 'block',
    isMobile: true, hasTouch: true,
  });
  t.after(() => context.close());
  await context.route('**/*', route => new URL(route.request().url()).origin === KIT ? route.fallback() : route.abort());
  await serveKit(context, { main: root + '/', ifl: framework + '/' });
  if (process.env.FITNESS_TT_MINIFIED) {
    await context.route(KIT + '/fitness/**', route => {
      const path = new URL(route.request().url()).pathname;
      const built = resolve(root, 'min', '.' + path);
      if (!/^\/fitness\/[a-z0-9/-]+\.(?:js|css)$/i.test(path) || !existsSync(built)) return route.fallback();
      return route.fulfill({path: built});
    });
  }
  const me = meAnswer(Date.now(), { ftp: 251, units: standalone ? 'imperial' : 'metric' });
  me.data.prefs = { ...me.data.prefs, onboarded: true, ask: false, maps: 'tap' };
  if (fixture) {
    me.acts = [1,4,11,16].map((d,i)=>({...me.acts[0],id:"a0000000-0000-4000-8000-80000000000"+i, sport:"ride", indoor:false,
      name:["Harbour loop","Coast road","Tempo","Morning ride"][i],start:Date.now()-d*86400000,file:"ride.fit",gz:false,
      sum:{moving:2400,secs:2400,dist:18000,avgPwr:193,avgHr:142,curve:{120:350,300:290,600:270,1200:260},route:[10,10,90,90],xv:2}}));
  }
  const state = await routeFitness(context, KIT, { me });
  if (fixture) {
    const {rideFit} = await import('./mocks/fitnessmock.mjs');
    for(const ride of me.acts)await context.route(KIT+'/api/fitness/acts/'+ride.id,route=>route.fulfill({
      contentType:"application/octet-stream", body:rideFit(ride.start+7200e3)
    }));
  }
  const plan = admin ? null : {
    route: JSON.parse(readFileSync(resolve(__dirname, 'fixtures/cycling-loop.json'), 'utf8')),
    day: '2026-11-30', time: '09:00', version: 'race'
  };
  const access = { admin, modelLoads: 0 };
  await context.route(url => url.origin === KIT && url.pathname === '/api/fitness/time-trial/model', async route => {
    access.modelLoads++;
    assert.equal(route.request().method(), 'GET');
    assert.equal(route.request().postData(), null);
    if (!access.admin) return route.fulfill({ status: 403, json: { error: 'Admin access required.' } });
    return route.fulfill({ contentType: 'text/javascript', body: readFileSync(resolve(root, 'private-assets/fitness/time-trial/model.js')) });
  });
  await context.route(url => url.origin === KIT && ['/api/fitness/time-trial/simulation.js','/api/fitness/time-trial/comparison.js'].includes(url.pathname), route => {
    if (!access.admin) return route.fulfill({status:403});
    return route.fulfill({contentType:'text/javascript',body:readFileSync(resolve(root,'private-assets/fitness/time-trial',new URL(route.request().url()).pathname.split('/').pop()))});
  });
  await context.route(KIT + '/api/fitness/routes/plan', route => {
    assert.equal(route.request().method(), 'GET');
    return route.fulfill({ json: { plan, canTimeTrial: access.admin } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => {
    // WebKit reports this benign loop as a page error. It is not an app failure.
    if (/ResizeObserver loop/i.test(error.message)) return;
    errors.push(error.message);
  });
  if (standalone) {
    await page.route(KIT + '/fitness/', route => route.fulfill({
      contentType: 'text/html', body: readFileSync(resolve(root, 'fitness/index.html')),
    }));
    await page.goto(KIT + '/fitness/');
    await page.locator('button.tab').getByText('Ride', { exact: true }).click();
  } else {
    await page.goto(KIT + '/?module=/fitness/roof/fitness.js&apps=weather,fitness');
    await page.waitForFunction(() => window.kit?.ready);
    await page.evaluate(() => kit.F.nav.go('/fitness/'));
    await page.locator('[data-destination=routes]').click();
  }
  await page.getByRole('group', { name: 'Route planning mode' }).waitFor();
  return { page, errors, state, access };
}

for (const standalone of [false, true]) {
  test(`standard accounts retain Routes with no time-trial entry in ${standalone ? 'standalone' : 'embedded'} Fitness`, async t => {
    const { page, errors, access } = await openFitness(t, standalone, false);
    const saved = page.locator('.fr-saved-link .link').first();
    await saved.waitFor();
    await page.getByRole('button', { name: 'Find a loop', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Time trial', exact: true }).count(), 0);
    await saved.click();
    await page.getByRole('button', { name: 'Export GPX', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Time trial pacing', exact: true }).count(), 0);
    assert.equal(access.modelLoads, 0);
    assert.deepEqual(errors, []);
  });

  test(`CdA adjustments change pacing at fixed power in ${standalone ? 'standalone' : 'embedded'} Fitness`, async t => {
    const { page, errors, access } = await openFitness(t, standalone);
    await page.getByRole('button', { name: 'Time trial', exact: true }).click();
    const cda = page.getByRole('spinbutton', { name: /CdA/i });
    const decrease = page.getByRole('button', { name: 'Decrease CdA', exact: true });
    const increase = page.getByRole('button', { name: 'Increase CdA', exact: true });
    const reset = page.getByRole('button', { name: 'Reset to benchmark', exact: true });
    const position = page.getByRole('combobox', { name: 'Riding position' });
    const generate = page.getByRole('button', { name: 'Generate power plan', exact: true });
    const finish = page.locator('.tt-time');
    const finishSeconds = async () => clockSeconds(await finish.innerText());
    const currentCdA = async () => Number(await cda.inputValue());

    assert.equal(await currentCdA(), 0.270);
    await page.getByLabel('Upload GPX route').setInputFiles(courseFile());
    const benchmarkTime = await finishSeconds();
    await increase.click();
    assert.equal(await currentCdA(), 0.275);
    assert.equal(await finish.count(), 0, 'adjusting CdA must clear the previous estimate');
    await decrease.click();
    assert.equal(await currentCdA(), 0.270);

    await cda.fill('0.223');
    await generate.click();
    assert.ok(await finishSeconds() < benchmarkTime, 'lower drag must reduce estimated time on the same course at the same FTP');
    await page.getByText('How the estimate works', { exact: true }).click();
    assert.match(await page.locator('.tt-assumptions').innerText(), /0\.223\s*m²/);
    await position.selectOption({ label: 'Road drops' });
    assert.equal(await currentCdA(), 0.320);
    assert.equal(await finish.count(), 0);
    await generate.click();
    assert.ok(await finishSeconds() > benchmarkTime, 'higher drag must increase estimated time at the same FTP');
    await decrease.click();
    await reset.click();
    assert.equal(await currentCdA(), 0.320, 'reset uses the selected riding position');
    await position.selectOption({ label: 'Upright' });
    assert.equal(await currentCdA(), 0.400);
    await position.selectOption({ label: 'Aero bars' });
    assert.equal(await currentCdA(), 0.270);

    await cda.fill('0.121');
    await decrease.click();
    assert.equal(await currentCdA(), 0.120);
    assert.equal(await cda.evaluate(input => input.validity.valid), true);
    await cda.fill('0.899');
    await increase.click();
    assert.equal(await currentCdA(), 0.900);
    assert.equal(await cda.evaluate(input => input.validity.valid), true);
    for (const invalid of ['0.119', '0.901', '0.2701', '']) {
      await cda.fill(invalid);
      await generate.click();
      const alert = page.getByRole('alert').filter({ visible: true });
      assert.match(await alert.innerText(), /CdA|drag area/i);
      assert.equal(await cda.getAttribute('aria-invalid'), 'true');
      assert.equal(await finish.count(), 0);
    }
    assert.equal(access.modelLoads, 3, 'invalid CdA must not start a calculation');
    assert.deepEqual(errors, []);
  });

  test(`uploaded time-trial course produces a personalised power plan in ${standalone ? 'standalone' : 'embedded'} Fitness`, async t => {
    const { page, errors, state, access } = await openFitness(t, standalone);
    await page.getByRole('button', { name: 'Time trial', exact: true }).click();
    const upload = page.getByLabel('Upload GPX route');
    const ftp = page.locator('[name=ftpWatts]');
    assert.equal(await ftp.inputValue(), '251');
    assert.equal(await page.getByLabel(standalone ? 'Rider weight (lb)' : 'Rider weight (kg)').inputValue(), standalone ? '158.7' : '72');
    await upload.setInputFiles({ name: 'broken.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx><trk>') });
    await page.getByRole('alert').filter({ visible: true }).waitFor();
    await upload.setInputFiles(courseFile());
    const splits = page.getByRole('table', { name: 'Race splits' });
    await splits.waitFor();
    assert.ok(await splits.locator('tbody tr').count() > 1, 'the upload should produce distance-based splits');
    const finishTime = page.locator('.tt-time');
    const seconds = async () => clockSeconds(await finishTime.innerText());
    const firstEstimate = await seconds();
    await splits.getByRole('columnheader', { name: standalone ? 'Course (mi)' : 'Course (km)' }).waitFor();
    await ftp.fill('280');
    await page.getByRole('button', { name: 'Generate power plan', exact: true }).click();
    const estimate = page.getByRole('heading', { name: 'Estimated finish', exact: true });
    await estimate.waitFor();
    if (!standalone) {
      const tabBounds = await page.locator('[data-destination=routes]').boundingBox();
      const estimateBounds = await estimate.boundingBox();
      assert.ok(estimateBounds.y >= tabBounds.y + tabBounds.height, 'the sticky Routes tabs must clear the estimated finish heading');
    }
    assert.match(await page.locator('.tt-delta').innerText(), /faster than the previous estimate/);
    assert.ok(await seconds() < firstEstimate, 'a higher sustainable power should lower the modelled finish time');
    // Download while some rows are still collapsed, then compare every exported target and split time.
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download splits' }).click();
    const file = await downloaded;
    assert.equal(file.suggestedFilename(), 'time-trial-splits.csv');
    const [header, ...exportedRows] = readFileSync(await file.path(), 'utf8').trim().split(/\r?\n/);
    const unit = standalone ? 'mi' : 'km';
    assert.equal(header, `start_${unit},end_${unit},target_watts,elapsed_seconds`);
    const more = page.getByRole('button', { name: /Show remaining splits/ });
    if (await more.isVisible()) await more.click();
    const displayed = await splits.locator('tbody tr').evaluateAll(rows => rows.map(row => [...row.cells].map(cell => cell.textContent)));
    assert.equal(exportedRows.length, displayed.length);
    let previous = 0;
    exportedRows.forEach((row, i) => {
      const [start, end, watts, elapsed] = row.split(',').map(Number);
      assert.equal(start, previous);
      assert.ok(end > start);
      assert.equal(watts, parseInt(displayed[i][1], 10));
      assert.equal(elapsed, clockSeconds(displayed[i][2]));
      previous = end;
    });
    assert.ok(Math.abs(previous - (standalone ? 10 : 16.09)) < 0.02);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    assert.deepEqual(state.uploads, [], 'planning a race must not import it as a completed activity');
    assert.equal(access.modelLoads, 2, 'the server must authorize each generated plan');
    assert.deepEqual(errors, []);
    if (!standalone && process.env.FITNESS_TT_SCREENSHOT) {
      await page.locator('.tt-finish').evaluate(card => {
        const tabs = document.querySelector('.fx-main-nav [aria-current]');
        const headerBottom = tabs.getBoundingClientRect().bottom;
        card.scrollIntoView({ block: 'start' });
        for (let node = card.parentElement; node; node = node.parentElement) {
          if (node.scrollTop > 0) {
            node.scrollBy(0, card.getBoundingClientRect().top - headerBottom - 8);
            break;
          }
        }
      });
      await page.screenshot({ path: process.env.FITNESS_TT_SCREENSHOT });
    }
    access.admin = false;
    await ftp.fill('290');
    await page.getByRole('button', { name: 'Generate power plan', exact: true }).click();
    await page.getByRole('alert').filter({ visible: true }).waitFor();
    assert.equal(await splits.count(), 0, 'a denied calculation must not leave a usable plan');
    assert.equal(access.modelLoads, 3);
  });
}

for (const standalone of [false, true]) {
  test(`course wind changes the power plan in ${standalone ? 'desktop standalone' : 'phone embedded'} Fitness`, async t => {
    const { page, errors } = await openFitness(t, standalone);
    if (standalone) await page.setViewportSize({width:1280, height:900});
    const requests = [];
    let unavailable = false;
    await page.route('**/api/fitness/time-trial/wind', async route => {
      const req = route.request();
      assert.equal(req.method(), 'POST');
      const { points, start, ...extra } = req.postDataJSON();
      assert.deepEqual(extra, {});
      assert.deepEqual(points, [[1.22, 52.8], [1.22, 52.87], [1.22, 52.8]]);
      const t = Math.floor(start / 3600000) * 3600000;
      const rows = Array.from({length:4}, (_, i) => ({t:t+i*3600000, speed:18, from:0}));
      requests.push(start);
      await route.fulfill(unavailable ? {status:503,json:{error:'The wind forecast is unavailable. Retry or choose still air.'}} :
        {json:{start, stations:[rows,rows,rows]}});
    });
    await page.getByRole('button', {name:'Time trial',exact:true}).click();
    await page.getByLabel('Upload GPX route').setInputFiles(courseFile());
    const finish = page.locator('.tt-time'), calm = await finish.innerText();
    const mode = page.getByRole('combobox',{name:'Wind conditions'});
    const generate = page.getByRole('button',{name:'Generate power plan',exact:true});
    assert.equal(requests.length, 0);
    await mode.selectOption('forecast');
    assert.equal(await finish.count(), 0);
    await page.getByLabel('Race start', {exact:true}).waitFor();
    await generate.click();
    const forecast = page.locator('.tt-wind-summary');
    await forecast.waitFor();
    assert.ok((await forecast.innerText()).includes('Still-air finish ' + calm));
    assert.notEqual(await finish.innerText(), calm);
    const remaining = page.getByRole('button',{name:/Show remaining splits/});
    if (await remaining.isVisible()) await remaining.click();
    const splits = page.getByRole('table',{name:'Race splits'});
    assert.match(await splits.innerText(), /Headwind/);
    assert.match(await splits.innerText(), /Tailwind/);
    assert.match(await splits.innerText(), standalone ? /mph/ : /km\/h/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    if (process.env.FITNESS_WIND_SHOTS) {
      await page.locator('.tt-finish .k').evaluate(el => el.scrollIntoView({block:'start'}));
      await page.screenshot({path:resolve(process.env.FITNESS_WIND_SHOTS, standalone ? 'desktop.png' : 'phone.png')});
    }
    const downloading = page.waitForEvent('download');
    await page.getByRole('button',{name:'Download splits'}).click();
    const csv = readFileSync(await (await downloading).path(), 'utf8');
    assert.match(csv.split('\r\n')[0], /headwind_kmh,crosswind_kmh$/);
    assert.ok(csv.includes(',-18.0,0.0'));
    unavailable = true;
    await generate.click();
    await page.getByRole('alert').filter({visible:true}).waitFor();
    assert.equal(await finish.count(), 0);
    assert.equal(requests.length, 2);
    await mode.selectOption('still');
    await generate.click();
    assert.equal(await finish.innerText(), calm);
    assert.equal(await forecast.count(), 0);
    assert.equal(requests.length, 2);
    assert.deepEqual(errors, []);
  });
}

test('editing the start cancels the pending forecast and a late response cannot replace a still-air plan', async t => {
  const { page } = await openFitness(t, false);
  const mode = page.getByRole('combobox', {name:'Wind conditions'});
  const generate = page.getByRole('button', {name:'Generate power plan',exact:true});
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/fitness/time-trial/wind', async route => {
    await gate;
    await route.fulfill({status:503,json:{error:'Late forecast error'}}).catch(() => {});
  });
  await page.getByRole('button',{name:'Time trial',exact:true}).click();
  await page.getByLabel('Upload GPX route').setInputFiles(courseFile());
  const finish = page.locator('.tt-time'), original = await finish.innerText();
  await mode.selectOption('forecast');
  const raceStart = page.getByLabel('Race start',{exact:true});
  const valid = await raceStart.inputValue();
  await raceStart.fill('2020-01-01T10:00');
  await generate.click();
  assert.match(await page.getByRole('alert').filter({visible:true}).innerText(), /valid local start/);
  await raceStart.fill(valid);
  const requested = page.waitForRequest(r => r.url().endsWith('/time-trial/wind'));
  await generate.click();
  await requested;
  await mode.selectOption('still');
  await generate.click();
  assert.equal(await finish.innerText(), original);
  release();
  await page.waitForLoadState('networkidle');
  assert.equal(await page.locator('.tt-wind-summary').count(), 0);
  assert.equal(await page.getByRole('alert').filter({visible:true}).count(), 0);
  assert.equal(await finish.innerText(), original);
});

for (const standalone of [false, true]) {
  test(`save, reopen and replay a pre-race prediction on ${standalone ? "desktop" : "phone"}`, async (t) => {
    const { page, errors } = await openFitness(t, standalone);
    if (standalone) await page.setViewportSize({ width: 1280, height: 900 });
    const { fitFromActivity } = await import("../../fitness/formats.js");
    const points = Array.from({ length: 1601 }, (_, i) => Math.min(i, 1600 - i) / 800);
    const s = {
      t: points.map((_, i) => i),
      lat: points.map((p) => 52.797 + p * 0.07235),
      lon: points.map(() => 1.222),
      pwr: points.map((p, i) => (i < 800 ? 265 : 240)),
      ele: points.map((p) => 22 + 50 * Math.sin(p * Math.PI) ** 4),
    };
    const file = {
      name: "race.fit",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(fitFromActivity({ sport: "ride", start: Date.now() + 3600000, laps: [], s }, {})),
    };
    await page.getByRole("button", { name: "Time trial", exact: true }).click();
    await page.getByLabel("Upload GPX route").setInputFiles(courseFile());
    await page.locator(".tt-time").waitFor();
    await page.getByText("Rider, bike and course", { exact: true }).click();
    await page.getByLabel("Bike setup name", { exact: true }).fill("Race wheels");
    await page.getByLabel("Rolling resistance (Crr)", { exact: true }).fill("0.0032");
    await page.getByRole("button", { name: "Save bike setup", exact: true }).click();
    await page.getByText("Bike setup saved on this device.", { exact: true }).waitFor();
    await page.getByLabel("Course turns", { exact: true }).selectOption("edit");
    const turn = page.getByRole("spinbutton", { name: /Turn distance/ }).first();
    assert.ok(Number(await turn.inputValue()) > 0);
    await page.getByLabel("Start type").selectOption("25");
    await page.getByRole("button", { name: "Generate power plan", exact: true }).click();
    await page.getByLabel("Pacing view").selectOption("detail");
    await page.getByLabel("Detail interval").selectOption("0");
    await page.getByRole("table", { name: "Detailed splits" }).waitFor();
    await page.getByRole("button", { name: /More detail/ }).click();
    await page.getByRole("button", { name: "Save pre-race prediction", exact: true }).click();
    await page.getByText(/Saved on this device. Open Saved predictions/).waitFor();
    await page.getByRole("button", { name: "Open saved predictions" }).click();
    await page.getByLabel("Compare race FIT").setInputFiles(file);
    await page.getByRole("heading", { name: "Race debrief" }).waitFor();
    await page.getByText(/At your recorded power the model predicts/).waitFor();
    await page.getByText("Comparison saved on this device.", { exact: true }).waitFor();
    const checkpoints = page.getByRole("table", { name: "Checkpoint comparison" });
    assert.ok((await checkpoints.locator("tbody tr").count()) > 1);
    const picker = page.getByLabel("Saved race predictions"),
      value = await picker.inputValue();
    await picker.selectOption("");
    await picker.selectOption(value);
    await page.getByRole("heading", { name: "Race debrief" }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    if(process.env.FITNESS_RACE_SHOTS) {
      await page.getByRole("heading", {name:"Race debrief"}).evaluate(el=>el.scrollIntoView({block:"center"}));
      await page.screenshot({path:resolve(process.env.FITNESS_RACE_SHOTS, standalone?"desktop.png":"phone.png")});
    }
    assert.deepEqual(errors, []);
  });
}

for(const standalone of [false,true]){
  test("Fitness 4 training, periods and linked ride analysis "+(standalone?"standalone":"under InFlite"),async t=>{
    const {page,errors,state}=await openFitness(t,standalone,true,true);
    const tab=name=>standalone?page.locator('button.tab').getByText(name,{exact:true}):page.locator('.fx-main-nav').getByRole('button',{name,exact:true});
    const shot=async label=>{
      if(process.env.FITNESS_4_SHOTS)await page.screenshot({path:resolve(process.env.FITNESS_4_SHOTS,label+(standalone?"-standalone":"-inflite")+".png")});
    };
    await tab('Train').click();
    const personal = name => page.locator('.fx-personal').getByRole('button',{ name, exact:true });
    await page.locator('.t-training:visible').waitFor();
    if(!standalone){
      assert.equal(await page.locator('.f4-day').count(),7);
      await page.getByLabel("Next week").first().click();
      await page.getByLabel("Previous week").first().click();
    }
    await shot('training');
    await tab('You').click();
    await personal('Progress').click();
    const periods=page.locator('.f4-periods:visible');
    await periods.getByText("60d").click();
    assert.equal(await periods.getByText("60d").getAttribute("aria-pressed"),"true");
    await shot("progress");
    await personal('Activities').click();
    await (standalone?page.locator('button.row:visible').filter({hasText:"Harbour loop"}):page.locator('[data-k=act][data-id="'+state.me.acts[0].id+'"]:visible')).first().click();
    await page.locator('.f4-replay:visible summary').first().click();
    const lab=page.locator('.f4-lab:visible');
    await lab.waitFor();
    await lab.getByLabel("Ride position").fill("880");
    await lab.locator("summary").filter({hasText:"Model wind"}).click();
    await lab.getByLabel("Wind speed").fill("17");
    await lab.getByLabel("Wind from").fill("125");
    await lab.locator(".f4-wind").last().waitFor();
    await lab.getByLabel("Compare another ride").selectOption("0");
    await lab.getByText(/Both rides follow/).waitFor();
    await lab.getByLabel("Selection start").fill("480");
    await lab.getByLabel("Selection end").fill("1400");
    assert.match(await lab.innerText(),/Section difference/);
    await lab.locator('.f4-track').scrollIntoViewIfNeeded();
    await shot("analysis");
    assert.ok(await lab.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.deepEqual(errors,[]);
  });
}
test("Fitness 4 dated prediction, goal, race sync and export",async t=>{
  const {page,errors}=await openFitness(t,false);
  const {DatabaseSync}=require('node:sqlite');
  const {raceRecords}=await import('../../functions/_fitness-races.js');
  const db=new DatabaseSync(':memory:');
  (await import('./unit/fixtures/migrations.mjs')).migrate(db);   // (fx_races, as the database's migrations make it)
  t.after(()=>db.close());
  const statement=(sql,args=[])=>({
    bind:(...a)=>statement(sql,a),run:async()=>({meta:{changes:db.prepare(sql).run(...args).changes}}),
    all:async()=>({results:db.prepare(sql).all(...args)}),first:async()=>db.prepare(sql).get(...args)
  });
  const writes=[];
  await page.route('**/api/fitness/time-trial/library',async route=>{
    const body=route.request().postDataJSON(),owner=route.request().headers()['x-inflite-route-owner'];
    assert.ok(owner);
    if(body.op==="save")writes.push(body);
    const result=await raceRecords({prepare:statement},owner,body);
    await route.fulfill({json:{owner,...result}});
  });
  await page.getByRole("button",{name:"Time trial",exact:true}).click();
  await page.getByLabel("Upload GPX route").setInputFiles(rollingLoop());
  await page.locator(".tt-time").waitFor();
  await page.getByLabel("Optional finish goal").fill("25:00");
  await page.getByLabel("Optional race date").fill(new Date(Date.now()+2*86400000).toISOString().slice(0,16));
  await page.getByRole("button",{name:"Generate power plan",exact:true}).click();
  await page.getByRole("button",{name:"Save pre-race prediction",exact:true}).click();
  const hero=page.locator(".f4-races");
  await hero.getByText("Warm-up and fuelling").click();
  await hero.getByText("Roll to the start").waitFor();
  await hero.evaluate(el=>el.scrollIntoView({block:"start"}));
  if(process.env.FITNESS_4_SHOTS)await page.screenshot({path:resolve(process.env.FITNESS_4_SHOTS,"race.png")});
  await hero.getByText("Targets and equipment").click();
  await hero.getByLabel("Target finish time").fill("26:00");
  await hero.getByText("Estimate FTP").click();
  await hero.getByText(/FTP for/).waitFor();
  await hero.getByText("Standard distances").click();
  await hero.getByText("40 km",{exact:true}).waitFor();
  await hero.getByText("Garmin and Wahoo").click();
  const download=page.waitForEvent('download');
  await hero.getByText("Download pacing FIT").click();
  assert.equal((await download).suggestedFilename(),"InFlite-TT.fit");
  assert.equal(writes.length,0);
  await page.getByText("Race library sync").click();
  await page.getByLabel("Sync race library").check();
  await page.getByText(/^Synced ·/).first().waitFor();
  assert.equal(writes[0].key[0],"prediction");
  assert.ok(writes[0].value.eventAt>Date.now());
  assert.equal(writes[0].value.goalS,1500);
  const next=await openFitness(t,true);
  await next.page.route("**/api/fitness/time-trial/library",async route=>{
    const owner=route.request().headers()["x-inflite-route-owner"];
    await route.fulfill({json:{owner,...await raceRecords({prepare:statement},owner,route.request().postDataJSON())}});
  });
  await next.page.getByRole("button",{name:"Time trial",exact:true}).click();
  await next.page.getByText("Race library sync").click();
  await next.page.getByLabel("Sync race library").check();
  await next.page.locator(".f4-races").getByText("Goal",{exact:true}).waitFor();
  assert.equal(await next.page.locator(".f4-time").innerText(),await hero.locator(".f4-time").innerText());
  assert.deepEqual(next.errors,[]);
  assert.deepEqual(errors,[]);
});

test("Fitness 4 recognises a matching recorded race and opens the debrief",async t=>{
  const {page,errors,state}=await openFitness(t,false,true,true);
  const {fitFromActivity}=await import("../../fitness/formats.js");
  const [a]=state.me.acts;
  const points=Array.from({length:1601},(_,i)=>Math.min(i,1600-i)/800);
  const s={t:points.map((_,i)=>i),lat:points.map(f=>52.797+f*.07235),lon:points.map(()=>1.222),
    pwr:points.map((_,i)=>i<800?265:240),ele:points.map(f=>22+50*Math.sin(f*Math.PI)**4)};
  await page.route("**/api/fitness/acts/"+a.id,r=>r.fulfill({contentType:"application/octet-stream",
    body:Buffer.from(fitFromActivity({sport:"ride",start:a.start,laps:[],s}))}));
  await page.getByRole("button",{name:"Time trial",exact:true}).click();
  await page.getByLabel("Upload GPX route").setInputFiles(courseFile());
  await page.locator(".tt-time").waitFor();
  await page.getByLabel("Optional race date").fill(new Date(a.start).toISOString().slice(0,16));
  await page.getByRole("button",{name:"Generate power plan",exact:true}).click();
  await page.getByRole("button",{name:"Save pre-race prediction",exact:true}).click();
  const hero=page.locator(".f4-races");
  await hero.getByText("Recorded",{exact:true}).waitFor();
  await hero.getByText("Open prediction").click();
  await page.getByText("Race debrief",{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
});

test("Fitness 4 refreshes saved race weather on desktop without changing the baseline",async t=>{
  const {page,errors}=await openFitness(t,true);
  await page.setViewportSize({width:1320,height:940});
  let count=0;
  await page.route("**/api/fitness/time-trial/wind",async route=>{
    const {start,points}=route.request().postDataJSON();
    const hour=Math.floor(start/3600000)*3600000;
    const speed=++count===1?7:28;
    const stations=points.map(()=>Array.from({length:4},(_,i)=>({t:hour+i*3600000,speed,from:0,density:1.22})));
    await route.fulfill({json:{start,stations}});
  });
  await page.getByRole("button",{name:"Time trial",exact:true}).click();
  await page.getByLabel("Upload GPX route").setInputFiles(rollingLoop());
  await page.locator(".tt-time").waitFor();
  await page.getByRole("combobox",{name:"Wind conditions"}).selectOption("forecast");
  await page.getByRole("button",{name:"Generate power plan",exact:true}).click();
  const initial=await page.locator(".tt-time").innerText();
  await page.getByRole("button",{name:"Save pre-race prediction",exact:true}).click();
  const hero=page.locator(".f4-races");
  await hero.getByText(/Forecast at/).waitFor();
  assert.equal(count,2);
  assert.equal(clockSeconds(await hero.locator(".f4-stats b").first().innerText()),clockSeconds(initial));
  assert.notEqual(clockSeconds(await hero.locator(".f4-time").innerText()),clockSeconds(initial));
  await hero.getByText("Garmin and Wahoo").click();
  const source=hero.getByLabel("Pacing workout source");
  assert.equal(await source.inputValue(),"weather");
  const download=page.waitForEvent("download");
  await hero.getByText("Download pacing FIT").click();
  assert.equal((await download).suggestedFilename(),"InFlite-TT-weather.fit");
  await source.selectOption("saved");
  assert.equal(await source.inputValue(),"saved");
  await hero.getByText("Garmin and Wahoo").click();
  await hero.getByText("Targets and equipment").click();
  await hero.evaluate(el=>el.scrollIntoView({block:"start"}));
  if(process.env.FITNESS_4_SHOTS)await page.screenshot({path:resolve(process.env.FITNESS_4_SHOTS,"desktop.png")});
  assert.deepEqual(errors,[]);
});

for (const [width, standalone] of [[390,false],[320,true],[1280,true]]) {
  test(`Race Centre 2 course setup, goal, distance controls and reuse at ${width}px`, async t => {
    const {page, errors, access, state} = await openFitness(t, standalone);
    await page.setViewportSize({width, height:width>900 ? 960 : 844});
    const shot = async label => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth+1), false);
      if (process.env.RACE_CENTRE_SHOTS)
        await page.screenshot({path:resolve(process.env.RACE_CENTRE_SHOTS, label+'-'+width+'.png')});
    };
    await page.getByRole('button',{name:'Time trial', exact:true}).click();
    const planner = page.locator('.tt-planner');
    await planner.getByText('Plan a time trial').waitFor();
    await page.waitForFunction(()=>[...document.styleSheets].some(sheet=>sheet.href?.includes('tt-pacing.css')));
    assert.equal(await planner.locator('.f4-races').isVisible(), false);
    await shot('start');
    await planner.getByRole('button',{name:'Map a course'}).click();
    await page.locator('.fr-mode-button[aria-pressed=true]').getByText('Map pins').waitFor();
    await page.getByRole('button',{name:'Time trial', exact:true}).click();
    await page.getByLabel('Optional finish goal').fill('25:00');
    await planner.getByLabel('Upload GPX route').setInputFiles(rollingLoop());
    const position = planner.getByRole('slider',{name:'Course position'});
    await position.waitFor();
    await planner.locator('.tt-art svg').first().waitFor();
    assert.match(await planner.locator('.tt-goal').innerText(), /Goal 25:00/);
    assert.match(await position.getAttribute('aria-valuetext'), /Start, 00:00 elapsed/);
    const marker = planner.locator('.tt-marker');
    const start = await marker.getAttribute('cx');
    await position.press('ArrowRight');
    assert.equal(await position.inputValue(), '1');
    await planner.getByRole('button',{name:'Steepest'}).click();
    assert.ok(Number(await position.inputValue())>1);
    assert.notEqual(await marker.getAttribute('cx'), start);
    await shot('pace');
    await planner.getByRole('button',{name:/^Finish ·/}).click();
    assert.equal(await position.inputValue(), await position.getAttribute('max'));
    assert.equal(clockSeconds((await planner.locator('.tt-location span').innerText()).split(' ')[0]),
      clockSeconds(await planner.locator('.tt-time').innerText()));
    assert.equal(access.modelLoads,1,'scrubbing uses the current prediction');
    await planner.getByRole('button',{name:'Edit setup'}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.name),'ftpWatts');
    await planner.getByRole('button',{name:'Save pre-race prediction'}).click();
    await planner.getByRole('button',{name:'Reuse course'}).waitFor();
    await planner.locator('[name=ftpWatts]').fill('260');
    assert.equal(await position.count(),0);
    await planner.getByRole('button',{name:'Reuse course'}).click();
    await position.waitFor();
    assert.equal(await planner.locator('[name=ftpWatts]').inputValue(),'260');
    assert.match(await planner.locator('.tt-delta').innerText(), /faster than the saved estimate/);
    assert.equal(access.modelLoads,2);
    assert.deepEqual(state.uploads,[]);
    assert.deepEqual(errors,[]);
  });
}
