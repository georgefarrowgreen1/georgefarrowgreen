const assert = require('node:assert/strict');
const { createCipheriv, createDecipheriv, randomBytes } = require('node:crypto');
const { mkdir, mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { createWindowsSession } = require('./windows-session.cjs');

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'fit-studio-session-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'session.key');
  const key = randomBytes(32);
  const secureStorage = {
    isAvailable: () => true,
    encrypt(text) {
      const nonce = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, nonce);
      const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
    },
    decrypt(value) {
      const cipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12));
      cipher.setAuthTag(value.subarray(12, 28));
      return Buffer.concat([cipher.update(value.subarray(28)), cipher.final()]).toString('utf8');
    }
  };
  const record = { name: 'Local Fit Tester', token: 'verified-local-fixture', expiresAt: Date.now() + 86_400_000 };
  const session = fetch => createWindowsSession({ file, secureStorage, fetch });
  return { file, record, secureStorage, session };
}

const offline = async () => { throw new Error('Network is unreachable'); };
const missing = file => assert.rejects(readFile(file), { code: 'ENOENT' });

test('signs in only with the studio host and restores an encrypted, unexpired session offline', async t => {
  const { file, record, secureStorage, session } = await fixture(t);
  const calls = [];
  const client = session(async (host, options) => {
    calls.push([host, options]);
    return Response.json(record);
  });
  assert.equal(client.name(), null);
  assert.deepEqual(await client.signIn(' Local Fit Tester ', 'fixture password'), { name: record.name });
  const [[host, options]] = calls;
  assert.equal(host, 'https://fitting.georgefarrowgreen.com/api/windows-session');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['X-Fit-Studio-Client'], 'windows');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.deepEqual(JSON.parse(options.body), { name: 'Local Fit Tester', password: 'fixture password' });
  const encrypted = await readFile(file);
  assert.equal(encrypted.includes(Buffer.from(record.token)), false);
  assert.deepEqual(JSON.parse(secureStorage.decrypt(encrypted)), record);

  const restarted = session(async (url, request) => {
    assert.equal(url, host);
    assert.equal(request.headers.Authorization, `Bearer ${record.token}`);
    assert.equal(request.method, 'GET');
    assert.equal(request.redirect, 'error');
    return offline();
  });
  assert.equal(await restarted.restore(), record.name);
  assert.equal(restarted.name(), record.name);
  await restarted.signOut();
  assert.equal(restarted.name(), null);
  await missing(file);
});

test('keeps verified access on temporary failures and removes it after a server revocation', async t => {
  const { file, record, session } = await fixture(t);
  let result = () => Response.json(record);
  const client = session(async () => result());
  await client.signIn(record.name, 'fixture password');
  result = () => new Response(null, { status: 503 });
  assert.equal(await client.revalidate(), record.name);
  result = () => new Response(null, { status: 429 });
  assert.equal(await client.revalidate(), record.name);
  result = () => new Response(new ReadableStream({ start(controller) { controller.error(new TypeError('connection lost')); } }));
  assert.equal(await client.revalidate(), record.name);
  result = () => Response.json({ name: record.name, expiresAt: record.expiresAt });
  assert.equal(await client.revalidate(), record.name);
  result = () => new Response(null, { status: 401 });
  assert.equal(await client.revalidate(), null);
  await missing(file);
  assert.equal(await session(offline).restore(), null);
});

test('locks a cached session on expiry or a malformed successful verification', async t => {
  const { file, record, session } = await fixture(t);
  await session(async () => Response.json(record)).signIn(record.name, 'fixture password');
  assert.equal(await session(async () => new Response('invalid json')).restore(), null);
  await missing(file);

  const client = session(async () => Response.json(record));
  await client.signIn(record.name, 'fixture password');
  t.mock.timers.enable({ apis: ['Date'], now: record.expiresAt });
  assert.equal(client.name(), null);
  assert.equal(await session(offline).restore(), null);
  await missing(file);
});

test('serializes sign-in and sign-out and keeps the session active if Windows denies removal', async t => {
  const { file, record, session } = await fixture(t);
  let resolveSignIn;
  const gate = new Promise(resolve => { resolveSignIn = resolve; });
  const client = session(async () => {
    await gate;
    return Response.json(record);
  });
  const opening = client.signIn(record.name, 'fixture password');
  const closing = client.signOut();
  resolveSignIn();
  assert.deepEqual(await opening, { name: record.name });
  await closing;
  assert.equal(client.name(), null);
  await missing(file);

  await client.signIn(record.name, 'fixture password');
  await rm(file);
  await mkdir(file);
  await assert.rejects(client.signOut(), /could not remove the Fit Studio sign-in/);
  assert.equal(client.name(), record.name);
});
