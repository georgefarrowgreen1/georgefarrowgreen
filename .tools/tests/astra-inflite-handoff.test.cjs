// The real canonical /auth/ document and assets, with synthetic accounts and no external requests.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const auth = 'https://inflite.ai/auth/', astra = 'https://astra.inflite.ai/', fitness = 'https://inflite.ai/fitness/';
const ask = 'q'.repeat(43), code = 'b'.repeat(32);
const user = { signedIn:true, id:'test-only', name:'Test Rider', handle:'testrider', fresh:true, passkeys:[], prefs:{}, apps:{} };
const entry = (back = astra, params = {}) => auth + '#' + new URLSearchParams({ signin:'fitness', ask, back, jar:'shared', ...params });
const button = (page, name) => page.getByRole('button', { name, exact:true });
const engine = process.env.IDENTITY_BROWSER === 'webkit' ? 'webkit' : 'chromium';
let backend, browser;
before(async () => {
  const { createIdentityBackend } = await import('./fixtures/identity-backend.mjs');
  backend = await createIdentityBackend();
  browser = engine === 'webkit' ? await webkit.launch() :
    await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',args:['--no-sandbox']});
});
after(async () => { await browser?.close(); await backend?.close(); });

async function open(t, {width=320, signedIn=false, url=entry()} = {}) {
  const ctx = await browser.newContext({viewport:{width,height:800}, isMobile:width<600,
    colorScheme:width<600?'light':'dark', reducedMotion:'reduce', serviceWorkers:'block'});
  t.after(async () => { await ctx.unrouteAll({behavior:'wait'}); await ctx.close(); });
  const exchanges = [], errors = [];
  await ctx.route('**/*', async route => {
    const request = route.request(), u = new URL(request.url());
    if (u.href === astra || u.href === fitness) return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Returned</title>'});
    if (!u.href.startsWith(auth)) return route.abort();
    if (u.pathname.startsWith('/auth/api/account/')) {
      const action = u.pathname.slice('/auth/api/account/'.length);
      if (action === 'me') return route.fulfill({json:signedIn ? user : {signedIn:false}});
      if (action === 'join') return route.fulfill({json:{open:true}});
      if (action === 'handback') {
        exchanges.push(request.postDataJSON());
        return route.fulfill({json:{code}});
      }
      return route.fulfill({status:404,json:{error:'Unavailable in fixture'}});
    }
    const response = await backend.request(new Request(u));
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  const page = await ctx.newPage();
  page.on('pageerror', error=>errors.push(error.message));
  page.setDefaultTimeout(8000);
  const visit = async destination => {
    await page.goto(destination);
    await page.locator('[data-auth-state]').waitFor();
  };
  await visit(url);
  return {page,visit,exchanges,errors};
}

async function screen(page, name) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.doesNotMatch(await page.locator('main').innerText(), /Fitness/);
  if (process.env.ASTRA_AUTH_SHOTS) await page.screenshot({path:process.env.ASTRA_AUTH_SHOTS+'/'+engine+'-'+name+'.png'});
}

test('InFlite identifies Astra on sign-in, reload and recovery, with a direct way back', async t => {
  const {page,errors,exchanges} = await open(t);
  assert.equal(page.url(),auth);
  assert.match(await page.locator('.signin-lead').innerText(), /InFlite account to ride in Astra/);
  await button(page,'Create an InFlite account').waitFor();
  await screen(page,'signin');
  await button(page,'Create an InFlite account').click();
  await page.getByRole('heading',{name:'Create your InFlite account'}).waitFor();
  await screen(page,'join');
  await button(page,'Back to sign in').click();
  await page.reload();
  await button(page,'Back to Astra').waitFor();
  const forgot = button(page,'Forgot password?');
  if (!await forgot.isVisible()) await page.getByRole('button',{name:/use.*password/i}).click();
  await forgot.click();
  await page.getByText('Continue to Astra',{exact:true}).waitFor();
  await screen(page,'forgot');
  await button(page,'Back to sign in').click();
  await button(page,'Back to Astra').click();
  await page.waitForURL(astra);
  assert.deepEqual(exchanges,[]);
  assert.deepEqual(errors,[]);
});

for (const shared of [true,false]) test('Astra keeps the Fitness handoff for '+(shared?'shared cookies':'the verifier'), async t => {
  const {page,errors,exchanges} = await open(t,{width:1440,signedIn:true,url:entry(astra,{jar:shared?'shared':''})});
  const go = button(page,'Continue to Astra');
  await go.waitFor();
  await screen(page,'continue');
  await go.click();
  await page.waitForURL(astra+'#signin='+(shared?'shared':code));
  assert.deepEqual(exchanges,shared?[]:[{app:'fitness',ask}]);
  assert.deepEqual(errors,[]);
});

test('only the validated Astra destination receives the Astra label', async t => {
  const {page,visit,errors} = await open(t,{url:entry(fitness)});
  // A navigation into or out of the standalone gate may come with a
  // transition even when the destination has opted out of animations.
  assert.equal(await page.evaluate(() => {
    let skipped = 0;
    for (const type of ['pagereveal','pageswap']) {
      const event = new Event(type);
      Object.defineProperty(event, 'viewTransition', { value: {
        ready: Promise.reject(new DOMException('Destination opted out', 'AbortError')),
        skipTransition() { skipped++; },
      } });
      dispatchEvent(event);
    }
    return skipped;
  }), 2);
  for (const back of [fitness,astra+'elsewhere',astra+'?next=x',astra+'#extra','https://astra.inflite.ai.example.test/']) {
    if (back !== fitness) await visit(entry(back));
    assert.equal(await page.locator('.signin-header .backapp').innerText(),'Fitness');
    assert.doesNotMatch(await page.locator('main').innerText(),/Astra/);
  }
  await button(page,'Fitness').click();
  await page.waitForURL(fitness);
  await visit(entry(astra,{signin:'weather'}));
  assert.equal(await page.locator('.signin-header .backapp').innerText(),'Weather');
  await visit(entry(astra,{ask:'invalid'}));
  assert.doesNotMatch(await page.locator('main').innerText(),/Astra/);
  assert.deepEqual(errors,[]);
});
