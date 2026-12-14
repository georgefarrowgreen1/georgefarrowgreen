const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium, webkit } = require('playwright');

const ROOT = resolve(__dirname, '../..');
const FRAMEWORK = resolve(process.env.ROOF_IFL || resolve(ROOT, '../inflite'));

test('a recorded Fitness ride can be compared and reviewed without changing the plan', async () => {
  const { serveKit, KIT } = await import('./roofkit/serve.mjs');
  const { UID, meAnswer, rideFit, routeFitness } = await import('./mocks/fitnessmock.mjs');
  const { activityFromFit, fitFromActivity } = await import('../../fitness/formats.js');
  const { addDays, startOfDay } = await import('../../fitness/workouts.js');
  const browser = process.env.FITNESS_UI_BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 850 }, colorScheme: 'dark', reducedMotion: 'reduce',
    timezoneId: 'UTC', serviceWorkers: 'block',
  });

  try {
    const now = Date.now();
    const today = startOfDay(now);
    const day = addDays(today, -1);
    const rideStart = day + 9 * 3600e3;
    const me = meAnswer(now, { today });
    const ride = {
      ...me.acts[0], id: 'a0000000-0000-4000-8000-000000000001', name: 'Workout review ride',
      start: rideStart, file: 'workout-review.fit', gz: false,
      sum: { moving: 2400, secs: 2400, dist: 18000, avgPwr: 210, route: [10, 10, 90, 90], xv: 2 },
    };
    me.acts = [ride];
    // The FIT averages ~210 W throughout: only the second of these targets is missed.
    me.data.workouts[0].steps = [0.84, 0.9, 0.84].map((target, index) => ({
      name: `Tempo ${index + 1}`, kind: 'work', secs: 600, from: target, to: target,
    }));
    me.offers = [];
    me.times = [];
    me.data.prefs = { ...me.data.prefs, onboarded: true, ask: false, examples: false, maps: 'tap' };
    // This day has a plausible suggestion, but the rider recorded a different workout.
    me.data.swaps[day] = 'recovery-45';
    const kitOrigin = new URL(KIT).origin;
    await context.route('**/*', (route) => new URL(route.request().url()).origin === kitOrigin ? route.fallback() : route.abort());
    await serveKit(context, { main: ROOT + '/', ifl: FRAMEWORK + '/' });
    const state = await routeFitness(context, KIT, { me });

    const activityUrl = `${KIT}/api/fitness/acts/${ride.id}`;
    const [samples] = activityFromFit(rideFit(rideStart + 7200e3, { minutes: 40 }), ride.file);
    samples.s.hr.fill(null, 720, 840);
    const recording = Buffer.from(fitFromActivity(samples));
    await context.route(activityUrl, (route) => route.request().method() === 'GET'
      ? route.fulfill({ contentType: 'application/octet-stream', body: recording })
      : route.fallback());
    const reviewRequests = [];
    let saved = { ver: 0, review: null };
    await context.route(activityUrl + '/review', async (route) => {
      const request = route.request();
      const method = request.method();
      const owner = request.headers()['x-inflite-route-owner'];
      const body = method === 'PUT' ? request.postDataJSON() : undefined;
      reviewRequests.push({ method, owner, body });
      if (owner !== UID) return route.fulfill({ status: 400, json: { error: 'Wrong fixture account.' } });
      if (method === 'GET') return route.fulfill({ json: saved });
      if (method !== 'PUT') return route.fulfill({ status: 405, json: { error: 'Unexpected method.' } });
      if (body.base !== saved.ver) return route.fulfill({ status: 409, json: { conflict: true, ...saved } });
      saved = { ver: saved.ver + 1, review: body.review };
      return route.fulfill({ json: saved });
    });

    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const bootSchedule = page.waitForResponse(response => new URL(response.url()).pathname === '/api/fitness/today'
      && response.request().method() === 'POST' && response.ok(), { timeout: 30000 });
    await page.goto(KIT + '/?module=/fitness/roof/fitness.js&apps=weather,fitness');
    await page.waitForFunction(() => window.kit?.ready);
    await page.evaluate(() => kit.F.nav.go('/fitness/'));
    await page.getByRole('tab', { name: 'You', exact: true }).click();
    await page.locator('.fx-personal [data-personal=activities]').click();
    await page.locator(`[data-k=act][data-id="${ride.id}"]`).click();
    const sheet = page.locator('dialog[data-sheet=act][open]');
    const entry = sheet.getByRole('button', { name: 'Workout review', exact: true });
    const panel = sheet.locator('[data-page=workout-review] [data-k=workout-review]');
    const selection = panel.locator('select[data-k=review-workout]');
    const effort = panel.locator('select[data-k=review-effort]');
    const notes = panel.locator('textarea[data-k=review-notes]');
    const summary = panel.locator('[data-k=review-intervals]');
    const currentSchedule = () => page.evaluate(async () => {
      const { S } = await import('/fitness/roof/core.js');
      return { chosen: S.chosen, swaps: S.swaps, rhythm: S.rhythm, times: S.times, feel: S.feel };
    });
    await bootSchedule;
    await page.waitForFunction(() => localStorage.getItem('fitness:today-sent'));
    const publishedSchedule = structuredClone(state.today);
    const originalSchedule = await currentSchedule();

    await entry.click();
    await panel.getByRole('heading', { name: 'Planned vs. actual', exact: true }).waitFor();
    assert.match(await selection.locator('option[value="recovery-45"]').textContent(), /scheduled that day/i);
    assert.equal(await selection.inputValue(), '', 'the day’s suggested workout must be confirmed');
    assert.equal(await summary.count(), 0);
    assert.deepEqual(reviewRequests.filter((request) => request.method !== 'GET'), []);

    await selection.selectOption({ label: 'My sweet spot' });
    await summary.waitFor();
    await panel.getByText('Recorded span', { exact: true }).waitFor();
    await panel.getByText('Average power is on target within 6% of the planned midpoint.', { exact: true }).waitFor();
    const intervals = summary.locator('button[data-interval-index]:visible');
    const selected = panel.locator('[data-k=review-selected]');
    const traces = panel.locator('[data-k=review-traces]');
    const readBands = async () => {
      const positions = [];
      for (const channel of ['pwr', 'hr', 'cad']) {
        const band = traces.locator(`[data-channel="${channel}"] .fx-review-band`);
        const position = await band.evaluate(rect => ({ x: rect.x.baseVal.value, width: rect.width.baseVal.value }));
        assert.ok(position.width > 0, `${channel} highlights the selected interval`);
        positions.push(position);
      }
      assert.deepEqual(positions[1], positions[0]);
      assert.deepEqual(positions[2], positions[0]);
      return positions[0].x;
    };
    assert.equal(await intervals.count(), 3);
    await intervals.first().click();
    const firstStart = await readBands();
    await panel.getByRole('button', { name: 'Outside target', exact: true }).click();
    assert.equal(await intervals.count(), 1);
    await intervals.first().click();
    assert.match(await selected.textContent(), /225\s*W/, 'selected interval has the planned wattage');
    assert.match(await selected.textContent(), /20[89]\s*W|210\s*W/, 'selected interval has the measured ride power');
    assert.match(await selected.textContent(), /below target/i);
    const coverage = selected.getByText('Heart-rate coverage', { exact: true }).locator('xpath=following-sibling::dd[1]');
    assert.equal(await coverage.textContent(), '80%', 'the two-minute heart-rate gap remains visible');
    const heartPath = await traces.locator('[data-channel=hr] .fx-review-line').getAttribute('d');
    assert.equal(heartPath.match(/M/g)?.length, 2, 'the heart-rate trace breaks across the missing samples');
    const middleStart = await readBands();
    assert.ok(middleStart > firstStart, 'all three traces advance to the missed interval');
    await panel.getByRole('button', { name: 'All', exact: true }).click();
    assert.equal(await intervals.count(), 3);
    await intervals.last().click();
    assert.ok(await readBands() > middleStart);
    const phoneList = await summary.boundingBox();
    const phoneTraces = await traces.boundingBox();
    assert.ok(phoneList.y + phoneList.height <= phoneTraces.y + 1, 'phone keeps interval selection above traces');
    assert.equal(await panel.evaluate((element) => element.scrollWidth > element.clientWidth + 1), false);

    await effort.selectOption('8');
    await notes.fill('Hard into the wind. Easier to hold power on the second half.');
    await panel.getByRole('button', { name: 'Save review', exact: true }).click();
    await panel.getByText('Review saved.', { exact: true }).waitFor();
    assert.deepEqual(reviewRequests.filter((request) => request.method === 'PUT'), [{
      method: 'PUT', owner: UID, body: {
        base: 0, review: { workoutId: 'mine-1', effort: 8, notes: 'Hard into the wind. Easier to hold power on the second half.' },
      },
    }]);

    await sheet.locator('[data-back]').filter({ visible: true }).click();
    await panel.waitFor({ state: 'hidden' });
    await entry.click();
    await summary.waitFor();
    assert.equal(await selection.inputValue(), 'mine-1');
    assert.equal(await effort.inputValue(), '8');
    assert.equal(await notes.inputValue(), saved.review.notes);
    assert.ok(reviewRequests.filter((request) => request.method === 'GET').length >= 2);
    assert.deepEqual(state.puts, [], 'the review does not save a training plan or check-in');
    assert.deepEqual(state.times, [], 'the review does not write a ride time');
    assert.deepEqual(state.today, publishedSchedule, 'Today keeps the schedule published on boot');
    assert.deepEqual(await currentSchedule(), originalSchedule);
    assert.deepEqual(errors, []);

    const standalone = await context.newPage();
    await standalone.setViewportSize({ width: 1280, height: 900 });
    standalone.on('pageerror', (error) => errors.push(error.message));
    await standalone.route(KIT + '/fitness/', (route) => route.fulfill({
      contentType: 'text/html', body: readFileSync(resolve(ROOT, 'fitness/index.html')),
    }));
    await standalone.goto(KIT + '/fitness/#act=' + ride.id);
    const standaloneSheet = standalone.locator('dialog#sheet[open]');
    await standaloneSheet.getByRole('button', { name: 'Workout review', exact: true }).click();
    const reopened = standaloneSheet.locator('section[data-k=workout-review]');
    await reopened.locator('[data-k=review-intervals]').waitFor();
    const desktopList = await reopened.locator('[data-k=review-intervals]').boundingBox();
    const desktopTraces = await reopened.locator('[data-k=review-traces]').boundingBox();
    assert.ok(desktopTraces.x + desktopTraces.width <= desktopList.x + 1 ||
      desktopList.x + desktopList.width <= desktopTraces.x + 1, 'desktop places traces beside the interval selection');
    assert.equal(await reopened.evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
    await reopened.getByRole('button', { name: 'Outside target', exact: true }).click();
    const powerPlot = reopened.locator('[data-channel=pwr] svg');
    const powerBounds = await powerPlot.boundingBox();
    // Five minutes elapsed falls in the first, on-target interval of this 40-minute ride.
    await powerPlot.click({ position: { x: powerBounds.width / 8, y: powerBounds.height / 2 } });
    assert.equal(await reopened.getByRole('button', { name: 'All', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(await reopened.locator('[data-interval-index="0"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await reopened.locator('[data-k=review-workout]').inputValue(), 'mine-1');
    assert.equal(await reopened.locator('[data-k=review-effort]').inputValue(), '8');
    assert.equal(await reopened.locator('[data-k=review-notes]').inputValue(), saved.review.notes);
    assert.equal(reviewRequests.filter((request) => request.method === 'PUT').length, 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    await browser.close();
  }
});
