// The sign-in page and a passkey it doesn't know. One taken off the account here is forgotten by the password manager,
// so it stops being offered; one of InFlite 2's, for the same site but not made here, is left where it is and said to be
// InFlite 2's; and one that can't be told is left alone. The real page and the real server on SQLite, over https at
// inflite.ai (all on this machine), with a software authenticator, which forgets what it's told to as a password manager
// does. IDENTITY_BROWSER isn't read: only Chromium has the software authenticator.
//   CHROMIUM=… node --test .tools/tests/signin-foreign-passkey.test.cjs
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { resolve } = require('node:path');
const { execFileSync } = require('node:child_process');
const { createServer } = require('node:https');
const { createServer: createProxy } = require('node:http');
const { connect } = require('node:net');
const { generateKeyPairSync, randomBytes, randomUUID } = require('node:crypto');

let browser, backend, server, proxy, dir;
const sockets = new Set(), listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', r));
before(async () => {
  backend = await (await import('./fixtures/identity-backend.mjs')).createIdentityBackend();
  dir = mkdtempSync(resolve(tmpdir(), 'passkey-tls-'));
  const key = resolve(dir, 'key.pem'), cert = resolve(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-subj', '/CN=inflite.ai', '-addext', 'subjectAltName=DNS:inflite.ai', '-days', '1'], { stdio: 'ignore' });
  server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, async (req, res) => {
    try {
      const parts = []; for await (const p of req) parts.push(p);
      const r = await backend.request(new Request('https://inflite.ai' + req.url, { method: req.method, headers: req.headers, body: parts.length ? Buffer.concat(parts) : undefined }));
      const headers = Object.fromEntries(r.headers), cookies = r.headers.getSetCookie(); if (cookies.length) headers['set-cookie'] = cookies;
      res.writeHead(r.status, headers); res.end(Buffer.from(await r.arrayBuffer()));
    } catch (_) { res.destroy(); }
  });
  await listen(server);
  proxy = createProxy((_q, res) => { res.writeHead(403); res.end(); });
  proxy.on('connect', (req, socket, head) => {
    if (req.url !== 'inflite.ai:443') return socket.destroy();
    const up = connect(server.address().port, '127.0.0.1', () => { socket.write('HTTP/1.1 200 Connection Established\r\n\r\n'); if (head.length) up.write(head); socket.pipe(up); up.pipe(socket); });
    for (const s of [socket, up]) { sockets.add(s); s.on('close', () => sockets.delete(s)); s.on('error', () => { socket.destroy(); up.destroy(); }); }
  });
  await listen(proxy);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
});
after(async () => { await browser?.close(); for (const s of sockets) s.destroy(); proxy?.close(); server?.close(); await backend?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

// The sign-in page, on a device holding one passkey for inflite.ai whose account is `user`, used from the button
async function used(user) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', ignoreHTTPSErrors: true, proxy: { server: 'http://127.0.0.1:' + proxy.address().port }, reducedMotion: 'reduce' });
  try {
    const errors = [], page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', (e) => errors.push(e.message));
    // (told: what the page asked a password manager to forget. The authenticator is asked too, as itself)
    // (and inflite.ai's own passkeys asked for, as where one was used last: else the page asks for georgefarrowgreen.com's)
    await page.addInitScript(() => {
      localStorage.setItem('acct:rp', 'inflite.ai');
      window.told = [];
      const real = PublicKeyCredential.signalUnknownCredential?.bind(PublicKeyCredential);
      PublicKeyCredential.signalUnknownCredential = async (o) => { window.told.push(o); await real?.(o); };
      // (nothing offered in the keyboard: the button alone)
      PublicKeyCredential.isConditionalMediationAvailable = async () => false;
    });
    const cdp = await ctx.newCDPSession(page); await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    const id = randomBytes(32);
    await cdp.send('WebAuthn.addCredential', { authenticatorId, credential: { credentialId: id.toString('base64'), isResidentCredential: true, rpId: 'inflite.ai', signCount: 0,
      privateKey: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), userHandle: Buffer.from(user).toString('base64') } });
    await page.goto('https://inflite.ai/auth/');
    await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
    await page.waitForFunction(() => document.querySelector('main .said')?.textContent.trim());
    await page.waitForTimeout(300);
    const said = await page.locator('main .said').first().textContent(), told = await page.evaluate(() => window.told);
    const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
    assert.deepEqual(errors, []);
    return { said, told, id: id.toString('base64url'), kept: credentials.length === 1 };
  } finally { await ctx.close(); }
}

test('one of InFlite 2’s is kept, and said to be', async () => {
  const r = await used('acc_01jfkz3w8t9m4x7q2v5n6b1c0d');
  assert.deepEqual(r.told, []); assert.ok(r.kept, 'still in the password manager');
  assert.match(r.said, /InFlite 2/);
});
test('one taken off an account here is forgotten', async () => {
  const r = await used(randomUUID());
  assert.deepEqual(r.told, [{ rpId: 'inflite.ai', credentialId: r.id }]);
  assert.match(r.said, /isn’t linked to an account any more/);
});
test('one whose account can’t be told is left alone', async () => {
  const r = await used('someone-else');
  assert.deepEqual(r.told, []); assert.ok(r.kept);
  assert.match(r.said, /isn’t linked to an account any more/);
});
