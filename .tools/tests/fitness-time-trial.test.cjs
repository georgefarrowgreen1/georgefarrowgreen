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

function clockSeconds(clock) {
  return clock.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

async function openFitness(t, standalone, admin = true) {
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
  const me = meAnswer(Date.now(), { ftp: 251, units: standalone ? 'imperial' : 'metric' });
  me.data.prefs = { ...me.data.prefs, onboarded: true, ask: false, maps: 'tap' };
  const state = await routeFitness(context, KIT, { me });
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
  page.on('pageerror', error => errors.push(error.message));
  if (standalone) {
    await page.route(KIT + '/fitness/', route => route.fulfill({
      contentType: 'text/html', body: readFileSync(resolve(root, 'fitness/index.html')),
    }));
    await page.goto(KIT + '/fitness/');
    await page.locator('button.tab').getByText('Routes', { exact: true }).click();
  } else {
    await page.goto(KIT + '/?module=/fitness/roof/fitness.js&apps=weather,fitness');
    await page.waitForFunction(() => window.kit?.ready);
    await page.evaluate(() => kit.F.nav.go('/fitness/'));
    await page.getByRole('tab', { name: 'Routes', exact: true }).click();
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
      const tabBounds = await page.getByRole('tab', { name: 'Routes', exact: true }).boundingBox();
      const estimateBounds = await estimate.boundingBox();
      assert.ok(estimateBounds.y >= tabBounds.y + tabBounds.height, 'the sticky Routes tabs must clear the estimated finish heading');
    }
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
        const tabs = document.querySelector('[role=tab][aria-selected=true]');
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
