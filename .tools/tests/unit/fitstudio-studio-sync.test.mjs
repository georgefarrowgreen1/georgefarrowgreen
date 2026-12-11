import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fittingHost } from '../../../functions/_fitstudio.js';

const require = createRequire(new URL('../package.json', import.meta.url));
const { Miniflare, convertV4MiniflareOptions } = require('miniflare');
const { build } = require('esbuild');
const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const HOST = 'https://fitting.georgefarrowgreen.com';
const BASE = HOST + '/api/studio-sync/';
const USERS = 'Pat:studio-test-password1,Lee:studio-test-password2';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const scope = key => 'fit-studio/studio-sync-v1/' + digest(key) + '/';
const revision = n => n.toString(16).padStart(32, '0');
const record = (revision, parent, ...chunks) => ({ revision, parent, parts: chunks.map(digest) });
const encrypt = text => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', randomBytes(32), iv);
  return Buffer.concat([iv, cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()]);
};

const worker = `
import { fittingHost } from './functions/_fitstudio.js';
export default {
  fetch: (request, env, ctx) => fittingHost({ request, env, waitUntil: ctx.waitUntil.bind(ctx) }, new URL(request.url))
};
`;

let mf, bucket, first, second, browserCookie;
before(async () => {
  const bundled = await build({ stdin: { contents: worker, resolveDir: ROOT, sourcefile: 'studio-sync-test.js' },
    bundle: true, write: false, format: 'esm', target: 'es2022', platform: 'browser', logLevel: 'silent' });
  const options = { modules: true, script: bundled.outputFiles[0].text, compatibilityDate: '2026-10-01',
    bindings: { FITTING_USERS: USERS },
    r2Buckets: { FILES_R2: 'studio-sync-test' } };
  mf = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options);
  bucket = await mf.getR2Bucket('FILES_R2');
  const login = async (endpoint, name, password, headers) => {
    const response = await mf.dispatchFetch(HOST + '/api/' + endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ name, password })
    });
    assert.equal(response.status, 200);
    return response;
  };
  const native = { 'X-Fit-Studio-Client': 'windows' };
  first = (await (await login('windows-session', 'Pat', 'studio-test-password1', native)).json()).token;
  second = (await (await login('windows-session', 'Lee', 'studio-test-password2', native)).json()).token;
  browserCookie = (await login('login', 'Pat', 'studio-test-password1', { Origin: HOST })).headers.get('Set-Cookie').split(';')[0];
});
after(async () => mf?.dispose());

function client(key, token = first) {
  return (route, { method = 'GET', body, headers } = {}) => {
    const init = { method, headers: new Headers({ 'X-Fit-Studio-Key': key, ...headers }) };
    if (token) init.headers.set('Authorization', 'Bearer ' + token);
    if (body !== undefined) {
      init.headers.set('Content-Type', Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json');
      init.body = Buffer.isBuffer(body) ? body : JSON.stringify(body);
    }
    return mf.dispatchFetch(BASE + route, init);
  };
}

async function content(response, status = 200) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  return response.json();
}

const put = body => ({ method: 'PUT', body });

test('Studio Sync requires a Windows session and an independent library key', async () => {
  const key = randomBytes(32).toString('hex'), write = put({});
  const open = client(key);
  for (const rejected of [
    client(key, null)('library', write),
    client(key, browserCookie.split('=')[1])('library', write),
    client(key, null)('library', { ...write, headers: { Cookie: browserCookie } }),
    client(key.toUpperCase())('library', write),
    client('')('library', write)
  ]) {
    const response = await rejected;
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
  }
  assert.equal((await bucket.list({ prefix: scope(key) })).objects.length, 0);
  assert.equal((await open('library')).status, 404);
  assert.equal((await open('fits')).status, 404);
  assert.equal((await open('library', put({ rider: 'Fixture' }))).status, 400);
  const library = await content(await open('library', write));
  assert.ok(Number.isSafeInteger(library.createdAt) && library.createdAt > 0);
  assert.deepEqual(await content(await open('library', write)), library);
  assert.deepEqual(await content(await client(key, second)('library')), library);
  assert.equal((await client('c9'.repeat(32))('library')).status, 404);
  assert.deepEqual(await content(await open('fits')), { items: [], cursor: null });
  assert.equal((await open('fits', put({}))).status, 405);
  assert.equal((await open('fits/rider.$/head')).status, 404);
});

test('Studio Sync commits only complete and immutable encrypted revisions', async () => {
  const key = randomBytes(32).toString('hex'), open = client(key);
  const text = 'Synthetic rider fit and photo fixture';
  const chunks = [encrypt(text), encrypt('Synthetic photo bytes')];
  const rev = revision(1), route = 'fits/case-01';
  const version = route + '/revisions/' + rev;
  const manifest = record(rev, null, ...chunks);
  await content(await open('library', put({})));
  assert.equal((await open(route + '/head', put(manifest))).status, 409);
  assert.equal((await open(route + '/head')).status, 404);
  assert.equal((await open(version)).status, 404);
  assert.equal((await open(version + '/64', put(chunks[0]))).status, 404);
  assert.equal((await open(version + '/0', put(Buffer.alloc(27)))).status, 400);
  const oversized = new Request(BASE + version + '/0', {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + first, 'X-Fit-Studio-Key': key, 'Content-Length': String(4 * 1024 * 1024 + 29) },
    body: Buffer.alloc(28)
  });
  assert.equal((await fittingHost({ request: oversized, env: { FITTING_USERS: USERS, FILES_R2: bucket } },
    new URL(oversized.url))).status, 413);
  for (let i = 0; i < 2; i++) assert.deepEqual(await content(await open(version + '/0', put(chunks[0]))), { ok: true });
  assert.equal((await open(version + '/0', put(chunks[1]))).status, 409);
  assert.equal((await open(version + '/0')).status, 404);
  assert.equal((await open(route + '/head', put(manifest))).status, 409);
  await content(await open(version + '/1', put(chunks[1])));
  assert.equal((await open(route + '/head', put(record(rev, null, ...chunks.toReversed())))).status, 409);
  assert.equal((await open(route + '/head', put(record(rev, rev, ...chunks)))).status, 400);
  const committed = await content(await open(route + '/head', put(manifest)));
  assert.ok(Number.isSafeInteger(committed.at) && committed.at > 0);
  assert.deepEqual(committed, { ...manifest, at: committed.at });
  assert.deepEqual(await content(await open(route + '/head', put(manifest))), committed);
  assert.deepEqual(await content(await open(version)), committed);
  assert.equal((await open(version + '/2', put(chunks[1]))).status, 409);
  const bytes = await client(key, second)(version + '/0');
  assert.equal(bytes.status, 200);
  assert.equal(bytes.headers.get('Content-Type'), 'application/octet-stream');
  assert.deepEqual(Buffer.from(await bytes.arrayBuffer()), chunks[0]);
  const objects = await bucket.list({ prefix: scope(key) });
  assert.equal(objects.objects.some(object => object.key.includes(key)), false);
  for (const object of objects.objects) {
    const stored = Buffer.from(await (await bucket.get(object.key)).arrayBuffer());
    assert.equal(stored.includes(Buffer.from(text)), false);
  }
});

test('Studio Sync advances the head once for competing updates and retains the previous revision', async () => {
  const key = randomBytes(32).toString('hex'), open = client(key);
  const fit = 'fits/fit-10', head = fit + '/head', history = fit + '/revisions/';
  await content(await open('library', put({})));
  const initial = revision(11), firstPart = encrypt('Original fit');
  await content(await open(history + initial + '/0', put(firstPart)));
  const original = await content(await open(head, put(record(initial, null, firstPart))));
  const candidates = [12, 13].map(n => {
    const rev = revision(n), part = encrypt('Edit ' + n);
    return { rev, part, manifest: record(rev, initial, part) };
  });
  for (const { rev, part } of candidates) await content(await open(history + rev + '/0', put(part)));
  // Both requests must reach the write with the same previous head.
  const ready = Promise.withResolvers();
  let attempts = 0;
  const timeout = setTimeout(ready.resolve, 2_500);
  const competing = {
    get: (...args) => bucket.get(...args),
    head: (...args) => bucket.head(...args),
    list: (...args) => bucket.list(...args),
    delete: (...args) => bucket.delete(...args),
    async put(key, ...args) {
      if (key.endsWith('/heads/fit-10')) {
        if (++attempts === 2) ready.resolve();
        await ready.promise;
      }
      return bucket.put(key, ...args);
    }
  };
  const results = await Promise.all(candidates.map(({ manifest }, i) => {
    const request = new Request(BASE + head, {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + (i ? second : first), 'X-Fit-Studio-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(manifest)
    });
    return fittingHost({ request, env: { FITTING_USERS: USERS, FILES_R2: competing } }, new URL(request.url));
  })).finally(() => clearTimeout(timeout));
  assert.equal(attempts, 2);
  assert.deepEqual(results.map(response => response.status).sort(), [200, 409]);
  const winning = await content(results.find(response => response.status === 200));
  const losing = candidates.find(candidate => candidate.rev !== winning.revision);
  assert.equal(winning.parent, initial);
  assert.deepEqual(await content(await open(head)), winning);
  assert.deepEqual(await content(await open(history + initial)), original);
  assert.deepEqual(Buffer.from(await (await open(history + initial + '/0')).arrayBuffer()), firstPart);
  assert.deepEqual(await content(await open(head, put(candidates.find(candidate => candidate.rev === winning.revision).manifest))), winning);
  assert.equal((await open(head, put(losing.manifest))).status, 409);
  assert.equal((await open(head, { method: 'DELETE' })).status, 405);
  assert.deepEqual(await content(await open('fits')), { items: [{ id: 'fit-10', revision: winning.revision, at: winning.at }], cursor: null });
});

test('Studio Sync paginates current heads without listing historical revisions', async () => {
  const key = randomBytes(32).toString('hex'), open = client(key);
  await content(await open('library', put({})));
  const fixtures = Array.from({ length: 102 }, (_, n) => ({ id: 'rider-' + n.toString().padStart(3, '0'), revision: revision(n), at: 1700000000000 + n }));
  for (const batch of [fixtures.slice(0, 50), fixtures.slice(50, 100), fixtures.slice(100)]) {
    await Promise.all(batch.map(({ id, revision, at }) => bucket.put(scope(key) + 'heads/' + id, '{}', {
      customMetadata: { revision, at: String(at) }
    })));
  }
  await bucket.put(scope(key) + 'fits/rider-000/revisions/' + revision(500) + '/manifest', '{}');
  const first = await content(await open('fits'));
  assert.deepEqual(first.items, fixtures.slice(0, 100));
  assert.equal(typeof first.cursor, 'string');
  const rest = await content(await open('fits?cursor=' + encodeURIComponent(first.cursor)));
  assert.deepEqual(rest, { items: fixtures.slice(100), cursor: null });
  const versioned = await content(await open('fits?generation='));
  assert.equal(versioned.startGeneration, 'empty');
  assert.equal(versioned.endGeneration, undefined);
  const finalPage = await content(await open('fits?' + new URLSearchParams({ cursor: versioned.cursor, generation: '' })));
  assert.deepEqual(finalPage, { items: rest.items, cursor: null, endGeneration: 'empty' });
  assert.equal((await open('fits?cursor=%00')).status, 400);
});

test('Studio Sync validates stable listings without relisting heads and falls back after an interrupted commit', async () => {
  const key = randomBytes(32).toString('hex'), open = client(key);
  await content(await open('library', put({})));
  const fit = 'fits/conditional-fit';
  const initial = revision(31), next = revision(32);
  const initialPart = encrypt('First fitting'), nextPart = encrypt('Amended fitting');
  await content(await open(`${fit}/revisions/${initial}/0`, put(initialPart)));
  await content(await open(`${fit}/revisions/${next}/0`, put(nextPart)));
  const empty = await content(await open('fits?generation='));
  assert.deepEqual(empty, { items: [], cursor: null, startGeneration: 'empty', endGeneration: 'empty' });

  const arrived = Promise.withResolvers(), release = Promise.withResolvers();
  let headLists = 0, failGenerationWrite = false;
  const observed = {
    get: (...args) => bucket.get(...args),
    head: (...args) => bucket.head(...args),
    delete: (...args) => bucket.delete(...args),
    list(options) {
      if (options.prefix.endsWith('/heads/')) headLists++;
      return bucket.list(options);
    },
    async put(key, ...args) {
      if (key.endsWith('/heads/conditional-fit')) {
        arrived.resolve();
        await release.promise;
      }
      if (key.endsWith('/head-generation') && failGenerationWrite) throw new Error('Fixture interrupted the generation write');
      return bucket.put(key, ...args);
    }
  };
  function traced(route, body) {
    const request = new Request(BASE + route, {
      method: body ? 'PUT' : 'GET',
      headers: { Authorization: 'Bearer ' + first, 'X-Fit-Studio-Key': key, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    return fittingHost({ request, env: { FITTING_USERS: USERS, FILES_R2: observed } }, new URL(request.url));
  }

  assert.deepEqual(await content(await traced('fits?generation=empty')), { unchanged: true, generation: 'empty' });
  assert.equal(headLists, 0);
  const committing = traced(`${fit}/head`, record(initial, null, initialPart));
  try {
    await Promise.race([arrived.promise, committing.then(() => assert.fail('The commit never reached its head write'))]);
    const writing = await content(await traced('fits?generation=empty'));
    assert.deepEqual(writing, { items: [], cursor: null, startGeneration: null, endGeneration: null });
  } finally { release.resolve(); }
  const committed = await content(await committing);
  const stable = await content(await traced('fits?generation=empty'));
  assert.equal(stable.startGeneration, stable.endGeneration);
  assert.match(stable.startGeneration, /^[0-9a-f]{32}$/);
  assert.deepEqual(stable.items, [{ id: 'conditional-fit', revision: initial, at: committed.at }]);
  assert.equal(headLists, 2);
  assert.deepEqual(await content(await traced(`fits?generation=${stable.startGeneration}`)), {
    unchanged: true, generation: stable.startGeneration
  });
  assert.equal(headLists, 2);

  failGenerationWrite = true;
  const amended = await content(await traced(`${fit}/head`, record(next, initial, nextPart)));
  const afterFailure = await content(await traced(`fits?generation=${stable.startGeneration}`));
  assert.deepEqual(afterFailure, { items: [{ id: 'conditional-fit', revision: next, at: amended.at }],
    cursor: null, startGeneration: null, endGeneration: null });
  assert.deepEqual(await content(await open('fits')), { items: afterFailure.items, cursor: null });
});
