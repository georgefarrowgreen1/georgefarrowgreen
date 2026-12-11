// Precision Fit Studio (fitting.georgefarrowgreen.com, functions/_fitstudio.js): the app at its address's root, under its
// own rules (its scripts only, no frames, not for search) and behind its own sign-in (FITTING_USERS: a hashed password or a
// plain one; a cookie for this address alone; a wrong password limited; a changed FITTING_USERS signs everyone out);
// nothing but its files there; georgefarrowgreen.com/fitting/ sends you on to it, a preview's serves it in place behind
// the same sign-in; and the app asks nothing of anywhere else but Google, for the shop's Drive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash, createHmac } from 'node:crypto';

const ROOT = new URL('../../../', import.meta.url);
const { onRequest } = await import('../../../functions/_middleware.js');
const { onRequest: atPath } = await import('../../../functions/fitting/_middleware.js');
const { FITTING_WINDOWS_FALLBACK, hashPassword, parseUsers } = await import('../../../functions/_fitstudio.js');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', webmanifest: 'application/manifest+json', png: 'image/png', woff2: 'font/woff2' };

// the site's files, as the static asset store has them (a page at its name without .html; a file that isn't there: the 404 page)
const store = { async fetch(r) {
  let path = new URL(r.url ?? r).pathname; if (path.endsWith('/')) path += 'index.html';
  let file = new URL('.' + path, ROOT);
  if (!existsSync(file) && existsSync(new URL('.' + path + '.html', ROOT))) { file = new URL('.' + path + '.html', ROOT); path += '.html'; }
  if (!existsSync(file) || path.includes('..')) return new Response(readFileSync(new URL('404.html', ROOT)), { status: 404, headers: { 'content-type': TYPES.html } });
  return new Response(readFileSync(file), { headers: { 'content-type': TYPES[path.split('.').pop()] || 'application/octet-stream', etag: '"x"' } });
} };
const kv = () => { const m = new Map(); return { async get(k) { return m.get(k) ?? null; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); } }; };
const salt = new Uint8Array(16).fill(7), b64 = (u) => Buffer.from(u).toString('base64');
const USERS = `Kate:pbkdf2$100000$${b64(salt)}$${b64(await hashPassword('kate-password-1', salt))}, Matt:matt-plain-99`;
const HOST = 'https://fitting.georgefarrowgreen.com';
const envOf = (o = {}) => ({ ASSETS: store, FITTING_USERS: USERS, BIO_KV: kv(), ...o });
const ask = (url, { env = envOf(), fn = onRequest, method = 'GET', cookie, origin, body, headers = {} } = {}) => {
  headers = new Headers(headers);
  if (cookie) headers.set('Cookie', cookie);
  if (origin) headers.set('Origin', origin);
  if (body) headers.set('Content-Type', 'application/json');
  const request = new Request(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return fn({ request, env, next: async () => store.fetch(request), waitUntil() {}, params: {}, data: {} });
};
const signIn = async (name, password, env = envOf(), base = HOST, fn = onRequest) => ask(base + '/api/login', { env, fn, method: 'POST', origin: new URL(base).origin, body: { name, password } });
const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
const WINDOWS_SESSION = HOST + '/api/windows-session';
const nativeSignIn = (name, password, options = {}) => ask(WINDOWS_SESSION, {
  method: 'POST', headers: { 'X-Fit-Studio-Client': 'windows' }, body: { name, password }, ...options
});
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

test('Fit Studio downloads the private installer only for signed-in fitters and supports resuming', async () => {
  const installer = Uint8Array.of(77, 90, 0, 0, 4, 5, 6, 7);
  const info = { size: installer.length, etag: 'a1b2', httpEtag: '"a1b2"' };
  let headReads = 0, downloads = 0;
  const key = `fit-studio/windows/${FITTING_WINDOWS_FALLBACK}`;
  const env = envOf({ FILES_R2: {
    async head(path) { headReads++; assert.equal(path, key); return info; },
    async get(path, { range, onlyIf } = {}) {
      if (path === 'fit-studio/windows/latest.json') return null;
      downloads++;
      assert.equal(path, key);
      assert.deepEqual(onlyIf, { etagMatches: info.etag });
      const body = range ? installer.slice(range.offset, range.offset + range.length) : installer;
      return { body: new Response(body).body };
    }
  } });
  const get = (options = {}) => ask(HOST + '/api/windows-installer', { env, ...options });
  for (const method of ['GET', 'HEAD']) {
    assert.equal((await get({ method })).status, 401);
  }
  assert.equal((await ask(HOST + '/api/me', {env})).status, 401);
  assert.equal(headReads, 0);
  const cookie = cookieOf(await signIn('Kate', 'kate-password-1', env));
  assert.equal((await (await ask(HOST + '/api/me', {env, cookie})).json()).windowsInstaller, true);
  const head = await get({method:'HEAD', cookie});
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(installer.length));
  assert.equal(head.headers.get('content-disposition'), `attachment; filename="${FITTING_WINDOWS_FALLBACK}"`);
  assert.equal(head.headers.get('cache-control'), 'no-store');
  assert.equal(head.headers.get('accept-ranges'), 'bytes');
  assert.equal(head.body, null);
  assert.equal(downloads, 0);
  const part = await get({cookie, headers:{Range:'bytes=2-4', 'If-Range':info.httpEtag}});
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 2-4/8');
  assert.deepEqual(new Uint8Array(await part.arrayBuffer()), installer.slice(2, 5));
  const full = await get({cookie, headers:{Range:'bytes=5-', 'If-Range':'"old"'}});
  assert.equal(full.status, 200);
  assert.deepEqual(new Uint8Array(await full.arrayBuffer()), installer);
  const outside = await get({cookie, headers:{Range:'bytes=100-'}});
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get('content-range'), 'bytes */8');
  const missing = envOf({FILES_R2:{get:async () => null, head:async () => null}});
  assert.equal((await (await ask(HOST + '/api/me', {env:missing, cookie})).json()).windowsInstaller, undefined);
  assert.equal((await get({env:missing, cookie})).status, 404);
});

test('only privately distributed Windows clients can get the published update feed and resume a superseded download', async () => {
  const prefix = 'fit-studio/windows/';
  const token = 'ab'.repeat(32);
  const access = 'update-access/' + createHash('sha256').update(token).digest('hex');
  const setup = Buffer.from([77, 90, 0, 0, 10, 11, 12, 13]);
  const sha512 = createHash('sha512').update(setup).digest('base64');
  const contents = new Map();
  const set = (key, value) => contents.set(prefix + key, Buffer.from(value));
  const setManifest = (key, value) => set(key, JSON.stringify(value));
  const release = (version) => {
    const path = `Precision-Fit-Studio-Setup-${version}-x64.exe`;
    return { version, files: [{ url: path, sha512, size: setup.length }], path, sha512, releaseDate: '2026-12-10T17:00:00.000Z' };
  };
  const current = release('1.10.0'), previous = release('1.2.0'), staged = release('1.11.0');
  for (const build of [current, previous, staged]) {
    set(build.path, setup);
    setManifest(`releases/${build.version}.json`, build);
  }
  const neverPublished = release('1.3.0');
  set(neverPublished.path, setup);
  set(FITTING_WINDOWS_FALLBACK, Buffer.from('legacy'));
  setManifest('latest.json', current);
  set(access, Buffer.alloc(0));

  let reads = 0;
  const info = (value) => ({ size: value.length, etag: 'abc123', httpEtag: '"abc123"' });
  const env = envOf({ FILES_R2: {
    async head(key) {
      reads++;
      const value = contents.get(key);
      return value ? info(value) : null;
    },
    async get(key, { range, onlyIf } = {}) {
      reads++;
      const value = contents.get(key);
      if (!value) return null;
      if (key.endsWith('.exe')) assert.deepEqual(onlyIf, { etagMatches: 'abc123' });
      const bytes = range ? value.subarray(range.offset, range.offset + range.length) : value;
      return { ...info(value), body: new Response(bytes).body, json: async () => JSON.parse(value.toString('utf8')) };
    }
  } });
  const fetchUpdate = (path, options = {}) => ask(HOST + '/api/windows-update/' + path, { env, ...options });
  const authorized = { Authorization: 'Bearer ' + token };

  assert.equal((await fetchUpdate('latest.yml')).status, 401);
  assert.equal((await fetchUpdate(current.path, { method: 'HEAD' })).status, 401);
  assert.equal((await fetchUpdate('latest.yml', { headers: { Authorization: 'Bearer too-short' } })).status, 401);
  assert.equal((await fetchUpdate('latest.yml', { method: 'POST', headers: authorized })).status, 405);
  assert.equal((await fetchUpdate('Precision-Fit-Studio-Setup-1.02.0-x64.exe', { headers: authorized })).status, 404);
  assert.equal((await fetchUpdate('releases/1.10.0.json', { headers: authorized })).status, 404);
  assert.equal(reads, 0, 'invalid and anonymous requests do not touch the bucket');
  assert.equal((await fetchUpdate('latest.yml', { headers: { Authorization: 'Bearer ' + 'cd'.repeat(32) } })).status, 401);

  const feed = await fetchUpdate('latest.yml?noCache=example', { headers: authorized });
  assert.equal(feed.status, 200);
  assert.equal(feed.headers.get('cache-control'), 'no-store');
  assert.equal(feed.headers.get('content-type'), 'application/yaml; charset=utf-8');
  assert.deepEqual(await feed.json(), current);
  const installer = await fetchUpdate(current.path, { method: 'HEAD', headers: authorized });
  assert.equal(installer.status, 200);
  assert.equal(installer.headers.get('content-disposition'), `attachment; filename="${current.path}"`);
  assert.equal(installer.headers.get('content-length'), String(setup.length));
  assert.equal(installer.body, null);
  const previousPart = await fetchUpdate(previous.path, { headers: { ...authorized, Range: 'bytes=2-5', 'If-Range': '"abc123"' } });
  assert.equal(previousPart.status, 206);
  assert.equal(previousPart.headers.get('content-range'), 'bytes 2-5/8');
  assert.deepEqual(Buffer.from(await previousPart.arrayBuffer()), setup.subarray(2, 6));
  assert.equal((await fetchUpdate(staged.path, { headers: authorized })).status, 404);
  assert.equal((await fetchUpdate(neverPublished.path, { headers: authorized })).status, 404);
  assert.equal((await ask(HOST + '/api/windows-installer', { env, headers: authorized })).status, 401);
  assert.equal((await ask(HOST + '/api/windows-sync/devices', { env, headers: authorized })).status, 401);

  const cookie = cookieOf(await signIn('Kate', 'kate-password-1', env));
  assert.equal((await fetchUpdate('latest.yml', { cookie })).status, 401);
  const signedInDownload = () => ask(HOST + '/api/windows-installer', { env, method: 'HEAD', cookie });
  assert.match((await signedInDownload()).headers.get('content-disposition'), /1\.10\.0-x64/);
  set(current.path, Buffer.from('wrong size'));
  assert.equal((await fetchUpdate('latest.yml', { headers: authorized })).status, 404);
  assert.match((await signedInDownload()).headers.get('content-disposition'), /1\.1\.0-x64/);
  setManifest('latest.json', { ...current, files: [{ ...current.files[0], url: 'https://other.example/setup.exe' }] });
  set(current.path, setup);
  assert.equal((await fetchUpdate('latest.yml', { headers: authorized })).status, 404);
  assert.match((await signedInDownload()).headers.get('content-disposition'), /1\.1\.0-x64/);
  contents.delete(prefix + access);
  assert.equal((await fetchUpdate(previous.path, { headers: authorized })).status, 401);
});

test('FITTING_USERS: names and secrets, a comma or a new line between them', () => {
  assert.deepEqual(parseUsers('Kate:a b,Matt:pbkdf2$1$x$y\n Sam : z '), [{ name: 'Kate', secret: 'a b' }, { name: 'Matt', secret: 'pbkdf2$1$x$y' }, { name: 'Sam', secret: 'z' }]);
  assert.deepEqual(parseUsers(''), []); assert.deepEqual(parseUsers('nocolon'), []);
});

test('signed out: the page goes to the sign-in, nothing else of the app is given', async () => {
  const page = await ask(HOST + '/');
  assert.equal(page.status, 302); assert.equal(page.headers.get('location'), HOST + '/login');
  for (const f of ['/app.js', '/sw.js', '/vendor/jspdf.umd.min.js', '/vendor/html2canvas.min.js', '/index.html']) {
    const res = await ask(HOST + f);
    assert.ok([302, 401].includes(res.status), `${f}: ${res.status}`);
  }
  const me = await ask(HOST + '/api/me'); assert.equal(me.status, 401);
});

test('a shared fitting link keeps its fit ID through sign-in at both app entry points', async () => {
  for (const [base, fn] of [[HOST,onRequest],['https://preview.example/fitting',atPath]]) {
    const env = envOf(), fit = '?fit=pc_fixture-12';
    const invitation = await ask(base + '/' + fit,{env,fn});
    assert.equal(invitation.status,302);
    assert.equal(invitation.headers.get('location'),base + '/login' + fit);
    const invalid = await ask(base + '/?fit=%2F%2Fother.example',{env,fn});
    assert.equal(invalid.headers.get('location'),base + '/login');
    const cookie = cookieOf(await signIn('Matt','matt-plain-99',env,base,fn));
    assert.equal((await ask(base + '/login' + fit,{env,fn,cookie})).headers.get('location'),base + '/' + fit);
    assert.equal((await ask(base + '/' + fit,{env,fn,cookie})).status,200);
  }
});

test('Fit sharing resolves staff through the browser session or the separate Windows sign-in', async () => {
  const env = envOf({FILES_R2:{}}), staff = HOST + '/api/fit-live/staff';
  assert.equal((await ask(staff,{env})).status,401);
  const cookie = cookieOf(await signIn('Matt','matt-plain-99',env));
  assert.deepEqual(await (await ask(staff,{env,cookie})).json(),{staff:['Kate','Matt']});
  assert.equal((await ask(staff,{env,cookie,headers:bearer('invalid')})).status,401);
  const {token} = await (await nativeSignIn('Kate','kate-password-1',{env})).json();
  assert.deepEqual(await (await ask(staff,{env,headers:bearer(token)})).json(),{staff:['Kate','Matt']});
});

test('the sign-in page and what it shows are open, under the app’s rules', async () => {
  const res = await ask(HOST + '/login');
  assert.equal(res.status, 200); assert.match(res.headers.get('content-type'), /text\/html/);
  const html = await res.text();
  assert.match(html, /<title>Sign in · Precision Fit Studio/);
  // (its styles and script asked for by what they hold, so an older copy kept anywhere is never used with it)
  assert.match(html, /href="styles\.css\?v=[0-9a-f]{12}"/); assert.match(html, /src="login\.js\?v=[0-9a-f]{12}"/);
  assert.equal(res.headers.get('etag'), null);
  assert.match(res.headers.get('content-security-policy'), /script-src 'self' https:\/\/accounts\.google\.com\/gsi\/client( https:\/\/static\.cloudflareinsights\.com)?;/);
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
  for (const f of ['/styles.css', '/login.js', '/logo.png', '/fonts/barlow-400.woff2', '/icon-180.png', '/manifest.webmanifest']) assert.equal((await ask(HOST + f)).status, 200, f);
});

test('signing in: a wrong password, a wrong name, from elsewhere, then right (hashed or plain, any case)', async () => {
  assert.equal((await signIn('Kate', 'wrong-password')).status, 401);
  assert.equal((await signIn('Nobody', 'kate-password-1')).status, 401);
  const away = await ask(HOST + '/api/login', { method: 'POST', origin: 'https://evil.example', body: { name: 'Kate', password: 'kate-password-1' } });
  assert.equal(away.status, 403);
  const ok = await signIn('kate', 'kate-password-1');
  assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { name: 'Kate' });
  const set = ok.headers.get('set-cookie');
  assert.match(set, /^__Host-fit=[\w-]+\.\d+\.[\w-]+; Path=\/; Max-Age=2592000; Secure; HttpOnly; SameSite=Strict$/);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.equal((await signIn('Matt', 'matt-plain-99')).status, 200);
});

test('Windows sign-in requires the native client header, checks the origin, and uses the existing credentials', async () => {
  const wrongMethod = await ask(WINDOWS_SESSION, { method: 'OPTIONS', origin: 'https://other.example' });
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get('allow'), 'GET, POST');
  assert.equal(wrongMethod.headers.get('access-control-allow-origin'), null);
  assert.equal((await nativeSignIn('Kate', 'kate-password-1', { headers: {} })).status, 403);
  for (const origin of ['https://other.example', 'null']) {
    assert.equal((await nativeSignIn('Kate', 'kate-password-1', { origin })).status, 403);
  }
  assert.equal((await nativeSignIn('Kate', '')).status, 400);
  assert.equal((await nativeSignIn('Kate', 'wrong')).status, 401);
  assert.equal((await nativeSignIn('Nobody', 'kate-password-1')).status, 401);
  assert.equal((await nativeSignIn('Kate', 'kate-password-1', { env: envOf({ FITTING_USERS: '' }) })).status, 503);
  assert.equal((await nativeSignIn('Matt', 'matt-plain-99', { origin: HOST })).status, 200);
});

test('Windows verification expires and rotates separately from the browser cookie', async () => {
  const duration = 30 * 24 * 60 * 60 * 1000;
  const env = envOf();
  const start = Date.now();
  const signed = await nativeSignIn(' kate ', 'kate-password-1', { env });
  assert.equal(signed.status, 200);
  assert.equal(signed.headers.get('cache-control'), 'no-store');
  assert.equal(signed.headers.get('set-cookie'), null);
  const { name, token, expiresAt } = await signed.json();
  assert.equal(name, 'Kate');
  assert.match(token, /^[\w-]+\.\d+\.[\w-]{43}$/);
  assert.ok(expiresAt >= start + duration && expiresAt <= Date.now() + duration);

  const verified = await ask(WINDOWS_SESSION, { env, headers: bearer(token) });
  assert.equal(verified.status, 200);
  assert.equal(verified.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await verified.json(), { name, expiresAt });
  assert.equal((await ask(WINDOWS_SESSION, { env })).status, 401);
  assert.equal((await ask(WINDOWS_SESSION, { env, headers: bearer(token + 'junk') })).status, 401);
  assert.equal((await ask(WINDOWS_SESSION + '?token=' + token, { env })).status, 401);
  const syntheticSession = (audience, expiration) => {
    const payload = Buffer.from(name).toString('base64url') + '.' + expiration;
    const key = createHash('sha256').update(audience + '|' + USERS).digest();
    return payload + '.' + createHmac('sha256', key).update(payload).digest('base64url');
  };
  const expired = syntheticSession('fit-windows-session', start - 500);
  assert.equal((await ask(WINDOWS_SESSION, { env, headers: bearer(expired) })).status, 401);
  for (const secrets of [
    USERS.replace('matt-plain-99', 'matt-new-password'),
    'Matt:matt-plain-99',
    ''
  ]) {
    const changed = envOf({ FITTING_USERS: secrets });
    assert.equal((await ask(WINDOWS_SESSION, { env: changed, headers: bearer(token) })).status, 401);
  }
  const preUpdateWebToken = syntheticSession('fit-session', expiresAt);
  const webCookie = '__Host-fit=' + preUpdateWebToken;
  assert.equal((await ask(HOST + '/api/me', { env, cookie: webCookie })).status, 200);
  assert.equal((await ask(WINDOWS_SESSION, { env, headers: bearer(preUpdateWebToken) })).status, 401);
  assert.equal((await ask(WINDOWS_SESSION, { env, cookie: webCookie })).status, 401);
  for (const path of ['me', 'windows-installer', 'windows-sync/devices', 'windows-update/latest.yml']) {
    assert.equal((await ask(HOST + '/api/' + path, { env, headers: bearer(token), cookie: '__Host-fit=' + token })).status, 401);
  }
});

test('Windows and browser sign-in use a shared limit for wrong passwords', async () => {
  const env = envOf();
  for (let attempt = 0; attempt < 4; attempt++) {
    assert.equal((await nativeSignIn('Kate', 'incorrect', { env })).status, 401);
    assert.equal((await signIn('Kate', 'incorrect', env)).status, 401);
  }
  assert.equal((await nativeSignIn('Kate', 'kate-password-1', { env })).status, 429);
  assert.equal((await signIn('Kate', 'kate-password-1', env)).status, 429);
});

test('signed in: the app, its files and who’s signed in; the sign-in page goes to the app', async () => {
  const cookie = cookieOf(await signIn('Kate', 'kate-password-1'));
  const page = await ask(HOST + '/', { cookie });
  assert.equal(page.status, 200);
  const html = await page.text(); assert.match(html, /<title>Precision Fit Studio/); assert.match(html, /src="app\.js\?v=[0-9a-f]{12}"/);
  assert.equal(page.headers.get('cache-control'), 'private, no-cache');
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  for (const f of ['/app.js', '/sw.js']) { const r = await ask(HOST + f, { cookie }); assert.equal(r.status, 200, f); assert.equal(r.headers.get('cache-control'), 'private, no-cache', f); }
  const lib = await ask(HOST + '/vendor/jspdf.umd.min.js', { cookie }); assert.equal(lib.status, 200); assert.equal(lib.headers.get('cache-control'), 'private, max-age=2592000');
  assert.deepEqual(await (await ask(HOST + '/api/me', { cookie })).json(), { name: 'Kate', google: '', googleFixed: false });
  // (the shop's Google client ID, for its Drive: set on the server, it's that one, and can't be changed from the app)
  const fixedEnv = envOf({ FITTING_GOOGLE_CLIENT_ID: ' 123456789-abcdefgh.apps.googleusercontent.com ' });
  assert.deepEqual(await (await ask(HOST + '/api/me', { cookie, env: fixedEnv })).json(), { name: 'Kate', google: '123456789-abcdefgh.apps.googleusercontent.com', googleFixed: true });
  assert.equal((await ask(HOST + '/api/google', { env: fixedEnv, method: 'PUT', cookie, origin: HOST, body: { id: '987654321-zyxwvuts.apps.googleusercontent.com' } })).status, 409);
  assert.equal(page.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  assert.match(page.headers.get('content-security-policy'), /connect-src 'self' https:\/\/www\.googleapis\.com https:\/\/accounts\.google\.com\/gsi\/ /);
  const login = await ask(HOST + '/login', { cookie }); assert.equal(login.status, 302); assert.equal(login.headers.get('location'), HOST + '/');
  for (const f of ['/api/markets/quotes', '/nothing-here', '/README.md', '/wrangler.toml', '/.tools/minify.mjs', '/weather/']) assert.equal((await ask(HOST + f, { cookie })).status, 404, f);
  const old = await ask(HOST + '/fitting/app.js', { cookie }); assert.equal(old.status, 301); assert.equal(old.headers.get('location'), HOST + '/app.js');
});

test('a cookie made up, or from before FITTING_USERS changed, or for a name since removed, signs no one in', async () => {
  const cookie = cookieOf(await signIn('Kate', 'kate-password-1'));
  const [name, until, sig] = cookie.split('=')[1].split('.');
  const forged = `__Host-fit=${Buffer.from('Matt').toString('base64url')}.${until}.${sig}`;
  assert.equal((await ask(HOST + '/api/me', { cookie: forged })).status, 401);
  assert.equal((await ask(HOST + '/api/me', { cookie, env: envOf({ FITTING_USERS: USERS + ',Sam:new-person-1' }) })).status, 401);
  assert.equal((await ask(HOST + '/api/me', { cookie: `__Host-fit=${name}.${Date.now() - 1000}.${sig}` })).status, 401);
});

test('signing out ends the cookie', async () => {
  const res = await ask(HOST + '/api/logout', { method: 'POST', origin: HOST });
  assert.equal(res.status, 200); assert.match(res.headers.get('set-cookie'), /^__Host-fit=; Path=\/; Max-Age=0;/);
});

test('eight wrong passwords from one address, then no more for a while', async () => {
  const env = envOf();
  for (let i = 0; i < 8; i++) assert.equal((await signIn('Kate', 'nope-' + i, env)).status, 401);
  const res = await signIn('Kate', 'kate-password-1', env);
  assert.equal(res.status, 429); assert.match((await res.json()).error, /15 minutes/);
});

test('with no FITTING_USERS, no one can sign in, and the app stays shut', async () => {
  const env = envOf({ FITTING_USERS: '' });
  assert.equal((await signIn('Kate', 'kate-password-1', env)).status, 503);
  assert.equal((await ask(HOST + '/', { env })).status, 302);
  assert.equal((await ask(HOST + '/app.js', { env })).status, 401);
});

test('georgefarrowgreen.com/fitting/ sends you on; a preview serves it in place, behind the same sign-in', async () => {
  const on = await ask('https://georgefarrowgreen.com/fitting/app.js', { fn: atPath });
  assert.equal(on.status, 302); assert.equal(on.headers.get('location'), HOST + '/app.js');
  const P = 'https://claude-fitting.gfg.georgefarrowgreen.workers.dev/fitting';
  const out = await ask(P + '/', { fn: atPath });
  assert.equal(out.status, 302); assert.equal(out.headers.get('location'), P + '/login');
  assert.equal((await ask(P + '/login', { fn: atPath })).status, 200);
  const cookie = cookieOf(await signIn('Matt', 'matt-plain-99', envOf(), P, atPath));
  assert.ok(cookie.startsWith('__Host-fit='));
  const here = await ask(P + '/', { fn: atPath, cookie });
  assert.equal(here.status, 200); assert.match(here.headers.get('content-security-policy'), /style-src 'self' 'unsafe-inline'/);
  assert.equal((await ask('https://claude-fitting.gfg.georgefarrowgreen.workers.dev/fitting', { fn: atPath })).status, 301);
});

test('the app asks nothing of anywhere else, and its worker keeps only files that are there', () => {
  const read = (f) => readFileSync(new URL('fitting/' + f, ROOT), 'utf8');
  for (const f of ['index.html', 'login.html']) {
    const html = read(f);
    assert.doesNotMatch(html.replace(/<!--[\s\S]*?-->/g, ''), /(src|href)="(https?:)?\/\//, f);
    assert.doesNotMatch(html, /<script>|\son[a-z]+="/, `${f}: no inline script, the page’s rules allow only its own files`);
  }
  assert.doesNotMatch(read('styles.css'), /url\((https?:)?\/\//);
  // (the one script from elsewhere: Google's sign-in, for the shop's Drive, and only Google's API asked for data)
  const app = read('app.js');
  assert.deepEqual([...new Set(app.match(/https:\/\/[a-z.]+\.google(apis)?\.com\/[\w/.]*/g))].sort(),
    ['https://accounts.google.com/gsi/client', 'https://drive.google.com/drive/folders/', 'https://www.googleapis.com/', 'https://www.googleapis.com/auth/drive.file']);
  assert.doesNotMatch(app.replace(/https:\/\/(accounts|drive)\.google\.com\/|https:\/\/www\.googleapis\.com\//g, ''), /https?:\/\/(?!www\.w3\.org)/);
  const shell = JSON.parse(read('sw.js').match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  for (const f of shell) assert.ok(existsSync(new URL('fitting/' + (f === './' ? 'index.html' : f), ROOT)), f);
});

test('the shop’s Google Client ID: pasted into the app by a fitter, kept for every device', async () => {
  const env = envOf(), cookie = cookieOf(await signIn('Kate', 'kate-password-1', env));
  const put = (id, o = {}) => ask(HOST + '/api/google', { env, method: 'PUT', cookie, origin: HOST, body: { id }, ...o });
  const ID = '123456789012-abcdefghijklmnop.apps.googleusercontent.com';
  assert.equal((await put(ID, { cookie: undefined })).status, 401);
  assert.equal((await put(ID, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await put('not-a-client-id')).status, 400);
  assert.equal((await put('<script>.apps.googleusercontent.com')).status, 400);
  assert.equal((await ask(HOST + '/api/google', { env, cookie })).status, 405);
  assert.equal((await put(ID)).status, 200);
  const malformed = new Request(HOST + '/api/google', { method: 'PUT', headers: { Origin: HOST, Cookie: cookie }, body: 'not-json' });
  const refused = await onRequest({ request: malformed, env, waitUntil() {}, params: {}, data: {} });
  assert.equal(refused.status, 400);
  assert.equal((await (await ask(HOST + '/api/me', { env, cookie })).json()).google, ID, 'malformed JSON cannot clear the stored Client ID');
  // (Matt's iPad, signed in apart, has it too)
  const matt = cookieOf(await signIn('Matt', 'matt-plain-99', env));
  assert.deepEqual(await (await ask(HOST + '/api/me', { env, cookie: matt })).json(), { name: 'Matt', google: ID, googleFixed: false });
  assert.equal((await put('')).status, 200);
  assert.equal((await (await ask(HOST + '/api/me', { env, cookie })).json()).google, '');
});
