'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {mkdtemp, readFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {resolve, extname} = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const {chromium, webkit} = require('playwright');
const {Miniflare, convertV4MiniflareOptions} = require('miniflare');
const {createNativeSync, createNativeLiveRequest} = require('../fit-studio-desktop/native-sync.cjs');

const host = 'https://fitting.georgefarrowgreen.com';
const fitting = resolve(__dirname, '../../fitting');
const desktop = resolve(__dirname, '../fit-studio-desktop');
const desktopFiles = ['windows-workspace.js', 'windows-workspace.css', 'windows-library.js', 'windows-library.css', 'windows.js'];
const contentTypes = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'application/javascript'], ['.css', 'text/css'],
  ['.png', 'image/png'], ['.woff2', 'font/woff2'], ['.webmanifest', 'application/manifest+json']
]);

function appAssets(isDesktop) {
  return {async fetch(request) {
    const pathname = new URL(request.url).pathname;
    if (!pathname.startsWith('/fitting/')) return new Response(null, {status: 404});
    const name = pathname.slice('/fitting/'.length) || 'index.html';
    if (!/^[a-z0-9-/]+(?:\.[a-z0-9-]+)+$/i.test(name)) return new Response(null, {status: 404});
    const directory = isDesktop && desktopFiles.includes(name) ? desktop : fitting;
    try {
      let content = await readFile(resolve(directory, name));
      if (isDesktop && name === 'index.html') {
        const entries = desktopFiles.map(file => file.endsWith('.js')
          ? `<script defer src="${file}"></script>` : `<link rel="stylesheet" href="${file}">`);
        content = content.toString('utf8').replace('</head>', `${entries.join('\n')}\n</head>`);
      }
      return new Response(content, {headers: {'Content-Type': contentTypes.get(extname(name)) || 'application/octet-stream'}});
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return new Response(null, {status: 404});
    }
  }};
}

async function eventually(predicate, description, timeout = 16000) {
  const end = Date.now() + timeout;
  do {
    if (await predicate()) return;
    await delay(180);
  } while (Date.now() < end);
  assert.fail(typeof description === 'function' ? await description() : description);
}

async function savedFit(page, id) {
  return page.evaluate(id => dbGetMeta(id), id);
}

async function saveField(page, key, value) {
  return page.evaluate(async ({key, value}) => {
    enterField(key, value);
    save();
    return flushFitSave();
  }, {key, value});
}

test('named staff collaborate across Windows and browsers without overwriting a competing measurement', {timeout: 120000}, async () => {
  const dir = await mkdtemp(resolve(tmpdir(), 'fit-live-collaboration-'));
  let miniflare, browser;
  try {
    miniflare = new Miniflare(convertV4MiniflareOptions({
      modules: true, script: 'export default {fetch(){return new Response("fixture")}}', r2Buckets: ['FILES_R2']
    }));
    browser = process.env.FITTING_BROWSER === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({executablePath: '/usr/bin/chromium', args: ['--no-sandbox']});
    const {fittingHost} = await import('../../functions/_fitstudio.js');
    const password = 'local test sign-in';
    const staff = ['Matt', 'Kate', 'Lou', 'Pat'];
    const env = {
      FITTING_USERS: staff.map(name => `${name}:${password}`).join('\n'),
      FILES_R2: await miniflare.getR2Bucket('FILES_R2')
    };
    const worker = (request, isDesktop = false) => fittingHost(
      {request, env: {...env, ASSETS: appAssets(isDesktop)}}, new URL(request.url)
    );
    async function signIn(name, isWindows = false) {
      const route = isWindows ? '/api/windows-session' : '/api/login';
      const response = await worker(new Request(host + route, {
        method: 'POST',
        headers: {Origin: host, 'Content-Type': 'application/json', ...(isWindows ? {'X-Fit-Studio-Client': 'windows'} : {})},
        body: JSON.stringify({name, password})
      }));
      assert.equal(response.status, 200);
      return isWindows ? (await response.json()).token : response.headers.get('Set-Cookie').split(';')[0];
    }

    const cookies = new Map(await Promise.all(staff.map(async name => [name, await signIn(name)])));
    const desktopToken = await signIn('Matt', true);
    const fetchWorker = (url, options) => worker(new Request(url, options));
    let nativeOnline = true;
    const fetchNative = (url, options) => nativeOnline ? fetchWorker(url, options) : Promise.reject(new TypeError('Main PC offline in test'));
    const liveFitRequest = createNativeLiveRequest({sessionToken: () => desktopToken, fetch: fetchNative});
    let link;
    const native = createNativeSync({
      file: resolve(dir, 'pairing'),
      secureStorage: {isAvailable: () => true, encrypt: text => Buffer.from(text), decrypt: bytes => bytes.toString('utf8')},
      openExternal: url => { link = url; },
      fetch: fetchNative
    });
    await native.connectSync();
    const [device, publicKey] = new URL(link).hash.split('=')[1].split('.');
    const pair = await worker(new Request(host + '/api/windows-sync/devices', {
      method: 'POST', headers: {Origin: host, Cookie: cookies.get('Matt'), 'Content-Type': 'application/json'},
      body: JSON.stringify({id: device, publicKey})
    }));
    assert.equal(pair.status, 200);
    await native.syncInbox();
    await native.setMainSync(true);

    const disconnected = new Set(), errors = [];
    let openedInBrowser;
    async function open(name, {isDesktop = false, isSecondary = false, fitId} = {}) {
      const context = await browser.newContext({viewport: {width: 1440, height: 900}, serviceWorkers: 'block'});
      context.setDefaultTimeout(12000);
      if (isDesktop) {
        await context.exposeFunction('desktopCall', (method, args) => {
          if (method === 'openWeb') { openedInBrowser = args[0]; return; }
          if (method === 'liveFitRequest') return liveFitRequest(...args);
          if (isSecondary && ['syncInfo','syncInbox'].includes(method)) return {status:'connected',main:false,items:[]};
          return native[method](...args);
        });
        await context.addInitScript(() => {
          const methods = ['syncInfo', 'setMainSync', 'syncInbox', 'receiveSyncedFit', 'finishSyncedFit',
            'publishSyncHead', 'acknowledgeSyncedFit', 'liveFitRequest', 'openWeb'];
          window.fitStudioDesktop = {
            sessionInfo: async () => ({name: 'Matt'}), libraryInfo: async () => ({isWindows: true}), onFlush: () => {},
            ...Object.fromEntries(methods.map(method => [method, (...args) => desktopCall(method, args)]))
          };
        });
      }
      await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
        const syncRequest = url.pathname.startsWith('/api/windows-sync/') || url.pathname.startsWith('/api/fit-live/');
        if (url.origin !== host || disconnected.has(name) && syncRequest) return route.abort();
        const method = request.method(), headers = {...request.headers(), cookie: cookies.get(name)};
        if (method !== 'GET' && method !== 'HEAD') headers.origin = host;
        const response = await worker(new Request(url, {method, headers, body: request.postDataBuffer() || undefined}), isDesktop);
        return route.fulfill({status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer())});
      });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(`${name}: ${error.message}`));
      await page.goto(fitId ? `${host}/?fit=${fitId}` : host);
      await page.locator('#main .step-head').waitFor();
      return page;
    }

    const pc = await open('Matt', {isDesktop: true});
    assert.deepEqual(await pc.evaluate(() => tx('readonly', store => store.getAllKeys())), []);
    const nativeId = 'live-fit-fixture';
    const fitId = `pc_${createHash('sha256').update(nativeId).digest('hex')}`;
    await pc.evaluate(async id => {
      const canvas = document.createElement('canvas');
      canvas.width = 32;
      canvas.height = 20;
      const fit = {...blank(), id, fit: 'full', updated: Date.now(), step: 4,
        v: {first: 'Sample rider', bike: 'Road bike', sadH_post: 803, sadH_ideal: 800},
        photos: [{id: 'fixture-photo', tag: 'After · right side', src: canvas.toDataURL('image/png'), w: 32, h: 20, inc: true, marks: []}]};
      await dbPut(fit);
      await openFit(fit);
    }, nativeId);
    const heads = async name => worker(new Request(`${host}/api/windows-sync/heads/${device}`, {headers: {Cookie: cookies.get(name)}}));
    await eventually(async () => {
      const response = await heads('Matt');
      return response.ok && (await response.json()).items.some(item => item.fitId === fitId && item.live);
    }, 'The main PC did not publish the fit for live collaboration.');

    await pc.locator('#btn-fits').click();
    const library = pc.locator('#fits');
    await library.getByRole('button', {name: /Sample rider/}).click();
    await library.locator('.windows-fit-preview').getByRole('button', {name: 'Share fit', exact: true}).click();
    const share = pc.getByRole('dialog', {name: 'Share fit'});
    await share.getByLabel('Staff fitter').selectOption('Kate');
    await share.locator('select[name="role"]').selectOption('suggest');
    await share.getByRole('button', {name: 'Invite', exact: true}).click();
    assert.equal(await share.getByLabel('Access for Kate').inputValue(), 'suggest');
    await share.getByLabel('Staff fitter').selectOption('Lou');
    await share.locator('select[name="role"]').selectOption('viewer');
    await share.getByRole('button', {name: 'Invite', exact: true}).click();
    assert.equal(await share.getByLabel('Access for Lou').inputValue(), 'viewer');
    await share.getByRole('button', {name: 'Done', exact: true}).click();
    assert.equal(await library.getByRole('button', {name: 'Shared with me', exact: true}).isVisible(), true);
    await library.getByRole('button', {name: 'Back to fitting', exact: true}).click();

    const patRoom = await worker(new Request(`${host}/api/fit-live/room/${fitId}`, {headers: {Cookie: cookies.get('Pat')}}));
    assert.equal(patRoom.status, 403);
    const patHeads = await heads('Pat');
    assert.equal(patHeads.status, 200);
    assert.equal((await patHeads.json()).items.some(item => item.fitId === fitId), false);

    const kate = await open('Kate', {fitId});
    const lou = await open('Lou', {fitId});
    await Promise.all([kate, lou].map(page => page.waitForFunction(id =>
      S?.id === id && !!window.fitLive.state(id).journal, fitId)));
    assert.equal(await kate.evaluate(id => window.fitLive.sharedWithMe(id), fitId), true);
    await kate.locator('#btn-fits').click();
    const shared = kate.getByRole('button', {name: 'Shared with me', exact: true});
    await shared.click();
    assert.equal(await shared.getAttribute('aria-pressed'), 'true');
    await kate.locator('#fitlist').getByText('Sample rider', {exact: true}).waitFor();
    await kate.locator('#fits').getByRole('button', {name: 'Close', exact: true}).click();
    assert.equal(await lou.evaluate(id => window.fitLive.state(id).room.role, fitId), 'viewer');
    assert.equal(await lou.evaluate(id => window.fitLive.couldEdit(id), fitId), false);
    if (!await lou.locator('#i-sadH_post').count()) {
      await lou.locator('#rail').getByRole('button', {name: /Bike measurements/}).click();
    }
    assert.equal(await lou.locator('#i-sadH_post').isDisabled(), true);
    assert.equal(await kate.evaluate(id => window.fitLive.state(id).room.role, fitId), 'suggest');

    assert.equal(await saveField(kate, 'sadH_ideal', 799), true);
    await eventually(async () => (await savedFit(pc, nativeId)).liveFit?.proposals.some(proposal =>
      proposal.author === 'Kate' && proposal.changes.some(change => change.path[1] === 'sadH_ideal' && change.after === 799)),
    'The reviewer’s change did not reach the main PC as a suggestion.');
    assert.equal((await savedFit(pc, nativeId)).v.sadH_ideal, 800);
    await eventually(async () => (await savedFit(kate, fitId)).v.sadH_ideal === 800,
      'The proposing browser did not return to the confirmed value.');

    await pc.getByRole('button', {name: 'Review change', exact: true}).click();
    const review = pc.locator('dialog.fit-live-review');
    assert.match(await review.innerText(), /Saddle height/);
    await review.getByRole('button', {name: 'Accept change', exact: true}).click();
    await eventually(async () => (await savedFit(kate, fitId)).v.sadH_ideal === 799,
      'The accepted suggestion did not appear in Kate’s browser.');
    await review.getByRole('button', {name: 'Done', exact: true}).click();
    await pc.getByRole('button', {name: 'Share fit', exact: true}).click();
    await share.getByLabel('Access for Kate').selectOption('editor');
    await eventually(() => kate.evaluate(id => window.fitLive.state(id).room?.role === 'editor', fitId),
      'Kate’s role did not refresh after it was changed to editor.');
    await share.getByRole('button', {name: 'Done', exact: true}).click();

    disconnected.add('Kate');
    assert.deepEqual(await Promise.all([
      saveField(pc, 'sadH_post', 804), saveField(kate, 'sadH_ideal', 798)
    ]), [true, true]);
    assert.equal((await savedFit(kate, fitId)).v.sadH_ideal, 798);
    assert.equal((await savedFit(pc, nativeId)).v.sadH_ideal, 799);
    disconnected.delete('Kate');
    await kate.evaluate(() => window.dispatchEvent(new Event('online')));
    await eventually(async () => {
      const main = await savedFit(pc, nativeId), browser = await savedFit(kate, fitId);
      return main.v.sadH_post === 804 && main.v.sadH_ideal === 798 &&
        browser.v.sadH_post === 804 && browser.v.sadH_ideal === 798;
    }, async () => {
      const main = await savedFit(pc, nativeId), browser = await savedFit(kate, fitId);
      const receipt = await kate.evaluate(id => fitMainSync.receipt(id), fitId);
      const format = (record, journal) => ({post: record.v.sadH_post, ideal: record.v.sadH_ideal,
        revision: journal?.revision, proposals: journal?.proposals?.map(proposal => proposal.changes.map(change => change.path))});
      return `Offline changes to separate fields did not merge and sync. Main PC ${JSON.stringify(format(main, main.liveFit))}. ` +
        `Browser ${JSON.stringify(format(browser, browser.liveView))}. Receipt ${JSON.stringify(receipt)}.`;
    });

    // Returning to the old number still changes its revision. Kate's stale
    // edit must become a proposal even though the numbers appear to match.
    disconnected.add('Kate');
    assert.equal(await saveField(kate, 'sadH_post', 806), true);
    await kate.reload();
    await kate.waitForFunction(id => S?.id === id, fitId);
    assert.equal((await savedFit(kate, fitId)).v.sadH_post, 806);
    assert.equal(await saveField(pc, 'sadH_post', 805), true);
    assert.equal(await saveField(pc, 'sadH_post', 804), true);
    disconnected.delete('Kate');
    await kate.evaluate(() => window.dispatchEvent(new Event('online')));
    await eventually(async () => (await savedFit(pc, nativeId)).liveFit?.proposals.some(proposal =>
      proposal.author === 'Kate' && proposal.changes.some(change => change.path[1] === 'sadH_post' && change.after === 806)),
    'The same-field offline edit did not stay available for review.');
    assert.equal((await savedFit(pc, nativeId)).v.sadH_post, 804);
    await kate.waitForFunction(id => window.fitLive.state(id).journal?.proposals.some(proposal =>
      proposal.changes.some(change => change.path[1] === 'sadH_post')), fitId);
    await kate.evaluate(id => {
      const proposal = window.fitLive.state(id).journal.proposals.find(item =>
        item.changes.some(change => change.path[1] === 'sadH_post'));
      return window.fitLive.decide(id, proposal, 'accept');
    }, fitId);
    await eventually(async () => (await savedFit(pc, nativeId)).v.sadH_post === 806,
      'The editor’s explicit approval did not reach the main PC.');

    const accepted = (await savedFit(pc, nativeId)).liveFit.history.find(entry => entry.kind === 'accepted' &&
      entry.changes.some(change => change.path[1] === 'sadH_post' && change.after === 806));
    assert.ok(accepted);
    assert.equal(accepted.changes.find(change => change.path[1] === 'sadH_post').before, 804);
    await pc.evaluate(({id, entry}) => window.fitLive.restore(id, entry), {id: nativeId, entry: accepted});
    await eventually(async () => (await savedFit(kate, fitId)).v.sadH_post === 804 && (await savedFit(lou, fitId)).v.sadH_post === 804,
      'Restoring the prior value did not publish a new confirmed revision to both devices.');

    const wakeMainSync = () => pc.evaluate(() => document.dispatchEvent(new Event('fit-desktop-library')));
    nativeOnline = false;
    await wakeMainSync();
    await eventually(() => pc.evaluate(id => window.fitLive.state(id).connected === false, nativeId),
      'The Windows editor did not detect its disconnected relay.');
    assert.equal(await saveField(pc, 'sadH_ideal', 797), true);
    await pc.locator('#rail').getByRole('button', {name: /Rider interview/}).click();
    await pc.getByRole('heading', {name: 'Rider interview', exact: true}).waitFor();
    assert.equal(await pc.evaluate(() => flushFitSave()), true);
    const pending = await savedFit(pc, nativeId);
    assert.equal(pending.v.sadH_ideal, 798);
    assert.equal(pending.livePending.fit.v.sadH_ideal, 797);
    assert.deepEqual(await pc.evaluate(record => {
      const ownValue = window.fitLive.effective(record).v.sadH_ideal;
      const name = ME;
      ME = 'Kate';
      try {
        return [ownValue,window.fitLive.effective(record).v.sadH_ideal];
      } finally {
        ME = name;
      }
    }, pending), [797,798]);
    nativeOnline = true;
    await wakeMainSync();
    await eventually(async () => {
      const main = await savedFit(pc, nativeId);
      return !main.livePending && main.v.sadH_ideal === 797;
    }, async () => {
      const state = await pc.evaluate(async id => {
        const {main,connected,room,journal} = window.fitLive.state(id);
        const {v,livePending} = await dbGetMeta(id);
        return {main,connected,role:room?.role,revision:journal?.revision,busy:studioFitBusy(id),
          pending:livePending?.fit.v.sadH_ideal,value:v.sadH_ideal};
      },nativeId);
      return `The Windows-local draft was not confirmed after reconnecting. ${JSON.stringify(state)}`;
    });
    await eventually(async () => (await savedFit(kate, fitId)).v.sadH_ideal === 797,
      'The reconnected Windows edit did not reach the browser.', 22000);

    const final = await pc.evaluate(id => dbGet(id), nativeId);
    assert.equal(final.v.sadH_ideal, 797);
    assert.match(final.photos[0].src, /^data:image\/png;base64,/);
    assert.ok(final.liveFit.history.some(entry => entry.id === accepted.id));
    assert.ok(final.liveFit.history.some(entry => entry.kind === 'restored' &&
      entry.changes.some(change => change.path[1] === 'sadH_post' && change.before === 806 && change.after === 804)));

    const otherPC = await open('Matt', {isDesktop: true,isSecondary: true});
    await otherPC.evaluate(async fit => {
      await dbPut(fit);
      await openFit(fit);
    },final);
    const openInBrowser = otherPC.getByRole('button', {name: 'Open in browser', exact: true});
    await openInBrowser.waitFor();
    assert.equal(await otherPC.evaluate(id => window.fitLive.couldEdit(id),nativeId),false);
    await openInBrowser.click();
    assert.equal(openedInBrowser,fitId);

    // Named versions and access changes travel through the same endpoints as edits.
    const history = pc.getByRole('dialog', {name: 'Fit history'});
    await pc.getByRole('button', {name: 'Fit history', exact: true}).click();
    await history.getByLabel('Name this version').fill('After the reassessment');
    await history.getByRole('button', {name: 'Save checkpoint', exact: true}).click();
    await history.getByText('Checkpoint saved.', {exact: true}).waitFor();
    await history.getByRole('button', {name: 'Done', exact: true}).click();
    assert.equal(await saveField(pc, 'sadH_ideal', 796), true);
    await pc.getByRole('button', {name: 'Fit history', exact: true}).click();
    await history.getByText('After the reassessment', {exact: true}).click();
    await history.getByRole('button', {name: 'Restore this version', exact: true}).click();
    await history.getByRole('button', {name: 'Confirm restore', exact: true}).click();
    await history.getByText('Previous values restored as a new change.', {exact: true}).waitFor();
    await history.getByRole('button', {name: 'Done', exact: true}).click();
    assert.equal((await savedFit(pc, nativeId)).v.sadH_ideal, 797);

    await pc.getByRole('button', {name: 'Share fit', exact: true}).click();
    await share.getByLabel('Access for Lou').selectOption('remove');
    await share.getByRole('button', {name: 'Remove access', exact: true}).click();
    await share.getByText('Access removed for Lou.', {exact: true}).waitFor();
    await eventually(() => lou.evaluate(async id => {
      await window.fitLive.roomsNow(true);
      return window.fitLive.about(id).restricted;
    },fitId), 'The invited browser did not refresh its removed access.');
    await lou.reload();
    await lou.locator('#main .step-head').waitFor();
    assert.notEqual(await lou.evaluate(() => S.id), fitId);
    assert.equal((await savedFit(lou, fitId)).v.sadH_post, 804);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await miniflare?.dispose();
    await rm(dir, {recursive: true, force: true});
  }
});
