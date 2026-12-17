// Account's real Admin page and sheet lifecycle, isolated behind local routes.
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync, existsSync} = require('node:fs');
const {resolve, extname} = require('node:path');
const {chromium} = require('playwright');

const root = resolve(__dirname, '../..');
const origin = 'https://inflite.ai';
const framework = resolve(root, '../inflite/today/public');
const oneTime = 'ASTRA' + '-AB12'.repeat(8);
const row = (digit, status) => ({id:digit.repeat(32), issuedAt:Date.now(), status, source:'key'});
const button = (scope, name) => scope.getByRole('button', {name, exact:true});
const licence = (sheet, id) => sheet.getByRole('listitem').filter({hasText:'#'+id.repeat(8)});
async function checkLayout(sheet, name) {
  const panel = sheet.locator('.adm-licences');
  assert.deepEqual(await panel.evaluate(el => [el.closest('.sheet-body'), el, ...el.querySelectorAll('.row,button:not(.mini),code')]
    .filter(node => node.scrollWidth > node.clientWidth+1).map(node => node.className)), []);
  if (process.env.LICENCE_SHOTS) {
    const width = sheet.page().viewportSize().width;
    await sheet.screenshot({animations:'disabled',path:process.env.LICENCE_SHOTS+'/'+width+'-'+name+'.png'});
  }
}
let browser;
before(async () => {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium', args:['--no-sandbox']});
});
after(async () => browser?.close());

async function open(t, {width=390, direct=false, ready=true, embedded=false, empty=false} = {}) {
  const ctx = await browser.newContext({viewport:{width,height:800}, colorScheme:width<600?'light':'dark',
    reducedMotion:'reduce', serviceWorkers:'block'});
  t.after(async () => { await ctx.unrouteAll({behavior:'wait'}); await ctx.close(); });
  const me = {id:'fixture-admin', signedIn:true, name:'Admin', handle:'testadmin', admin:{ready},
    email:'fixture@example.test', emailOk:true, devices:[], passkeys:[], prefs:{}, password:{}};
  const requests = [], errors = [];
  const active = {...row('a','active'), claimedAt:Date.now(), rider:{handle:'example_rider'}};
  const old = row('c','revoked'), available = row('b','available'), issued = row('d','available');
  const licences = empty ? [] : [active,available];
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{value:{writeText: async value => { window.clipboardTest = value; }}});
  });
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (url.origin !== origin) return route.abort();
    if (embedded && path === '/') return route.fulfill({contentType:'text/html',body:`<!doctype html>
      <meta name="viewport" content="width=device-width,initial-scale=1"><inflite-settings-account></inflite-settings-account>
      <script type="module">import '/settings-account.js';import {createSheets} from '/roof/sheet.js';
      document.querySelector('inflite-settings-account').mount({owner:'fixture-admin',sheets:createSheets({})});</script>`});
    if (embedded && ['/settings-account.js','/roof/sheet.js','/roof/ui.js','/roof/router.js'].includes(path)) {
      return route.fulfill({contentType:'text/javascript',body:readFileSync(resolve(framework,path.slice(1)))});
    }
    if (path === '/account/api/account/me') return route.fulfill({json:me});
    if (path === '/account/api/account/admin/summary') return route.fulfill({json:{email:true}});
    if (path.startsWith('/account/api/account/admin/astra-')) {
      const action = path.split('/').at(-1);
      requests.push({action,owner:req.headers()['x-inflite-owner'], method:req.method(), body:req.postDataJSON(), query:url.search});
      if (action === 'astra-licences') return route.fulfill({json:url.search?{licences:[old],more:false}:{licences,more:!empty}});
      if (action === 'astra-licence') {
        licences.unshift(issued);
        return route.fulfill({json:{key:oneTime,licence:issued}});
      }
      if (action === 'astra-revoke') {
        active.status = 'revoked';
        return route.fulfill({json:{ok:true}});
      }
    }
    const file = path === '/account/crypto.js' ? 'pigeon/crypto.js' : path === '/account/' ? 'account/index.html' : path.slice(1);
    if (/^account\/[\w.-]+$/.test(file) || file === 'pigeon/crypto.js') {
      const asset = resolve(root,file);
      if (existsSync(asset)) return route.fulfill({body:readFileSync(asset),contentType:({
        '.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'
      })[extname(asset)] || 'application/octet-stream'});
    }
    return route.fulfill({status:404,body:''});
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(6000);
  await page.goto(embedded ? origin+'/' : origin+'/account/'+(direct?'#open=admin/astra-licences':''));
  const sheet = page.locator('dialog.sheet');
  if (!direct) {
    await page.getByRole('button',{name:/^Admin/}).first().click();
    await sheet.getByRole('button',{name:/^Astra licences/}).click();
  }
  return {page, sheet, requests, errors, me};
}

for (const width of [320,1440]) test('Astra licences issue once and revoke only after confirmation · '+width, async t => {
  const {page,sheet,requests,errors} = await open(t,{width,direct:width>600});
  const issue = button(sheet,'Issue licence');
  await issue.waitFor();
  await sheet.getByText(/InFlite riders can sign in without a key/).waitFor();
  await sheet.getByText(/@example_rider/).waitFor();
  assert.equal(await sheet.getByText(/@testadmin/).count(),0);
  await button(sheet,'Load more licences').click();
  await licence(sheet,'C').getByText('Revoked').waitFor();
  assert.equal(requests[1].query,'?before='+'b'.repeat(32));
  assert.equal(await sheet.getByRole('button',{name:/^Revoke licence /}).count(),2);
  assert.ok(await sheet.getByRole('button',{name:/^Revoke licence /}).evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height >= 44)));
  await checkLayout(sheet,'licences');
  await issue.evaluate(b=>{b.click();b.click();});
  await sheet.getByText(oneTime,{exact:true}).waitFor();
  assert.equal(requests.filter(r=>r.action==='astra-licence').length,1);
  await checkLayout(sheet,'issued');
  await button(sheet,'Copy key').click();
  assert.equal(await page.evaluate(()=>window.clipboardTest),oneTime);
  await button(sheet,'Copied').waitFor();
  await checkLayout(sheet,'copied');
  await button(sheet,'Copy invitation').click();
  await button(sheet,'Copied invitation').waitFor();
  const invitation = await page.evaluate(()=>window.clipboardTest);
  assert.deepEqual(invitation.match(/https?:\/\/\S+/g), ['https://astra.inflite.ai/#create']);
  assert.equal(invitation.split(oneTime).length,2);
  assert.ok(invitation.split('\n\n').includes(oneTime), 'single-use key has a separate paragraph');
  assert.match(invitation,/save your recovery code/);
  await checkLayout(sheet,'invitation');
  assert.ok(!(await page.evaluate(()=>JSON.stringify([location.href,history.state,localStorage,sessionStorage]))).includes(oneTime));
  await button(sheet,'Done').click();
  await licence(sheet,'D').getByText('Available').waitFor();
  assert.equal(await page.getByText(oneTime).count(),0);
  const revoke = button(sheet,'Revoke licence #AAAAAAAA');
  await button(sheet,'Revoke licence #BBBBBBBB').click();
  await sheet.getByText(/This key will stop working/).waitFor();
  await button(sheet,'Cancel').click();
  assert.equal(requests.filter(r=>r.action==='astra-revoke').length,0);
  await revoke.click();
  await sheet.getByText(/@example_rider will be signed out on every device. Their Astra-only account will be disabled/).waitFor();
  await checkLayout(sheet,'revoke');
  await button(sheet,'Revoke licence').click();
  await licence(sheet,'A').getByText('Revoked').waitFor();
  await sheet.getByText(/@example_rider/).waitFor();
  assert.equal(await revoke.count(),0);
  assert.ok(requests.every(r=>r.owner==='fixture-admin'));
  assert.deepEqual(requests.filter(r=>r.method==='POST').map(r=>r.body),[{}, {id:'a'.repeat(32)}]);
  assert.deepEqual(errors,[]);
});

test('empty list, blocked clipboard and pending refresh stay legible on a narrow phone', async t => {
  const {page,sheet,errors} = await open(t,{width:320,empty:true});
  await sheet.getByText('No licences yet').waitFor();
  assert.equal(await button(sheet,'Load more licences').count(),0);
  await checkLayout(sheet,'empty');
  await button(sheet,'Issue licence').click();
  const code = sheet.getByText(oneTime,{exact:true});
  await code.waitFor();
  await page.evaluate(()=>{navigator.clipboard.writeText = async () => { throw new Error('Denied'); };});
  await button(sheet,'Copy key').click();
  await sheet.getByText(/copy it manually/).waitFor();
  assert.ok(await code.evaluate(el => el === document.activeElement));
  await checkLayout(sheet,'manual');
  await button(sheet,'Copy invitation').click();
  await sheet.getByText('Share the key privately with the link https://astra.inflite.ai/#create.').waitFor();
  assert.ok(await code.evaluate(el => el === document.activeElement));
  let resume;
  const hold = new Promise(resolve => { resume = resolve; });
  const longHandle = 'w'.repeat(24);
  await page.route('**/api/account/admin/astra-licences', async route => {
    await hold;
    await route.fulfill({json:{licences:[{...row('a','active'),rider:{handle:longHandle}}],more:false}});
  },{times:1});
  try {
    await button(sheet,'Done').click();
    await sheet.getByText('Loading licences…').waitFor();
    assert.equal(await code.count(),0);
    await checkLayout(sheet,'loading');
  } finally { resume(); }
  await sheet.getByText('@'+longHandle).waitFor();
  await checkLayout(sheet,'long-name');
  await button(sheet,'Revoke licence #AAAAAAAA').click();
  await sheet.getByText(/will be signed out/).waitFor();
  await checkLayout(sheet,'long-name-revoke');
  assert.deepEqual(errors,[]);
});

test('missing admin passkey cannot request a list, issue a key or revoke', async t => {
  const {sheet,requests,errors} = await open(t,{direct:true,ready:false});
  await sheet.getByText(/administrator with a passkey is required/).waitFor();
  assert.equal(await button(sheet,'Issue licence').count(),0);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
});

test('cancelled identity challenge and uncertain submissions do not silently issue another key', async t => {
  const {page,sheet,errors} = await open(t);
  const url = '**/api/account/admin/astra-licence';
  let attempts = 0;
  await page.route(url, route => {
    attempts++;
    if (attempts === 1) return route.fulfill({status:403,json:{field:'reauth',error:'Confirm identity'}});
    return route.abort('internetdisconnected');
  });
  await button(sheet,'Issue licence').click();
  const confirm = sheet.getByRole('group',{name:'Confirm it’s you'});
  await button(confirm,'Not now').click();
  await sheet.getByText(/Confirm your administrator access/).waitFor();
  assert.equal(attempts,1);
  await button(sheet,'Refresh licences').click();
  await button(sheet,'Issue licence').click();
  await sheet.getByText(/Issuing the key could not be confirmed/).waitFor();
  assert.equal(attempts,2);
  assert.equal(await button(sheet,'Issue licence').count(),0);
  assert.deepEqual(errors,[]);
});

test('leaving the licence sheet drops late issuance replies and scrubs the displayed key from outgoing DOM', async t => {
  const {page,sheet,errors} = await open(t);
  let resume;
  const hold = new Promise(resolve => { resume = resolve; });
  const url = '**/api/account/admin/astra-licence';
  await page.route(url, async route => { await hold; await route.fulfill({json:{key:oneTime,licence:row('f','available')}}); },{times:1});
  const sent = page.waitForRequest(url);
  await button(sheet,'Issue licence').click();
  await sent;
  await button(sheet,'Back').click();
  await sheet.getByRole('button',{name:/^Astra licences/}).click();
  await button(sheet,'Issue licence').waitFor();
  const finished = page.waitForResponse(url);
  resume();
  await (await finished).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.getByText(oneTime).count(),0);
  await button(sheet,'Issue licence').click();
  const key = await sheet.getByText(oneTime).elementHandle();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await button(sheet,'Back').click();
  assert.equal(await key.textContent(),'');
  assert.equal(await page.getByText(oneTime).count(),0);
  assert.deepEqual(errors,[]);
});

test('loss of admin privilege scrubs the current key and blocks copy immediately', async t => {
  const {page,sheet,me,errors} = await open(t,{direct:true});
  await button(sheet,'Issue licence').click();
  const key = await sheet.getByText(oneTime).elementHandle();
  me.admin = null;
  await page.clock.setFixedTime(new Date(Date.now()+60000));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await sheet.waitFor({state:'hidden'});
  assert.equal(await key.textContent(),'');
  assert.equal(await page.evaluate(()=>window.clipboardTest),undefined);
  assert.deepEqual(errors,[]);
});

test('Settings clears a key when the page hides and when the Account panel disconnects',
  {skip:!existsSync(resolve(framework,'settings-account.js'))}, async t => {
    const {page,sheet,errors} = await open(t,{embedded:true});
    await button(sheet,'Issue licence').click();
    const key = await sheet.getByText(oneTime).elementHandle();
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await sheet.getByText('Key hidden').waitFor();
    assert.equal(await key.textContent(),'');
    await button(sheet,'Return to licences').click();
    await button(sheet,'Issue licence').click();
    const second = await sheet.getByText(oneTime).elementHandle();
    await page.locator('inflite-settings-account').evaluate(el=>el.remove());
    assert.equal(await second.textContent(),'');
    assert.deepEqual(errors,[]);
  });
