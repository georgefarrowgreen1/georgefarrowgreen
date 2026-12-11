const assert = require('node:assert/strict');
const { createCipheriv, createDecipheriv, createHash, randomBytes } = require('node:crypto');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const { createStudioRelay } = require('./studio-relay.cjs');

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const missing = () => new Response(null, { status: 404 });
const fit = (name, properties = {}) => ({ fit: { name, ...properties }, deleted: false, conflicts: [], author: 'fixture-rider' });

function secureStorage() {
  const key = randomBytes(32);
  return {
    isAvailable: () => true,
    encrypt(value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const bytes = Buffer.concat([cipher.update(value), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), bytes]);
    },
    decrypt(value) {
      const cipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12));
      cipher.setAuthTag(value.subarray(12, 28));
      return Buffer.concat([cipher.update(value.subarray(28)), cipher.final()]).toString('utf8');
    }
  };
}

function memoryRelay() {
  const libraries = new Map(), calls = [];
  async function respond(address, options) {
    const url = new URL(address);
    const path = url.pathname.slice('/api/studio-sync/'.length);
    const { headers, method, body } = options;
    const access = headers['X-Fit-Studio-Key'];
    calls.push({ path, method, access });
    assert.equal(url.origin, 'https://fitting.georgefarrowgreen.com');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.match(access, /^[a-f0-9]{64}$/);
    if (headers.Authorization !== 'Bearer fixture-session') return new Response(null, { status: 401 });
    if (path === 'library' && method === 'PUT') {
      assert.deepEqual(JSON.parse(body), {});
      if (!libraries.has(access)) libraries.set(access, { heads: new Map(), manifests: new Map(), parts: new Map() });
    }
    const library = libraries.get(access);
    if (!library) return missing();
    if (path === 'library') return Response.json({ createdAt: 100 });
    if (path === 'fits') {
      const items = [...library.heads].sort().map(([id, meta]) => ({ id, revision: meta.revision, at: meta.at }));
      const page = url.searchParams.get('cursor');
      const offset = page == null ? 0 : Number(page.slice(1, -1));
      return Response.json({ items: items.slice(offset, offset + 1), cursor: items.length > offset + 1 ? `+${offset + 1}=` : null });
    }
    const [, id, operation, revision, part] = path.split('/');
    if (operation === 'head') {
      if (method === 'GET') return library.heads.has(id) ? Response.json(library.heads.get(id)) : missing();
      const value = JSON.parse(body);
      const previous = library.heads.get(id)?.revision ?? null;
      if (value.parent !== previous) return new Response(null, { status: 409 });
      for (const [index, checksum] of value.parts.entries()) {
        assert.equal(digest(library.parts.get(`${id}/${value.revision}/${index}`)), checksum);
      }
      const manifest = { ...value, at: 1000 + library.manifests.size };
      library.heads.set(id, manifest);
      library.manifests.set(`${id}/${value.revision}`, manifest);
      return Response.json(manifest);
    }
    assert.equal(operation, 'revisions');
    const name = `${id}/${revision}`;
    if (part == null) return library.manifests.has(name) ? Response.json(library.manifests.get(name)) : missing();
    const key = `${name}/${part}`;
    if (method === 'PUT') {
      assert.equal(headers['Content-Type'], 'application/octet-stream');
      assert.ok(body.length <= 4 * 1024 * 1024 + 28);
      if (library.parts.has(key)) return new Response(null, { status: 409 });
      library.parts.set(key, Buffer.from(body));
      return Response.json({ ok: true });
    }
    return library.parts.has(key) ? new Response(library.parts.get(key)) : missing();
  }
  return { calls, libraries, respond };
}

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'fit-studio-relay-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const server = memoryRelay(), storage = secureStorage();
  const client = (name, options = {}) => createStudioRelay({
    file: join(directory, `${name}.key`), secureStorage: storage,
    sessionToken: () => 'fixture-session', fetch: server.respond, ...options
  });
  return { server, client, directory };
}

test('encrypts its recovery key, restores the workspace and verifies backups on another Windows profile', async t => {
  const { server, client, directory } = await fixture(t);
  const central = client('central');
  assert.deepEqual(await central.info(), { role: null, workspace: null });
  const info = await central.enable('central');
  const recovery = await central.recoveryKey();
  const access = server.calls[0].access;
  assert.equal(info.role, 'central');
  assert.equal(info.workspace, digest(access));
  assert.match(recovery, /^STUDIO1-[A-Za-z0-9_-]{43}$/);
  assert.equal((await readFile(join(directory, 'central.key'))).includes(Buffer.from(recovery)), false);
  assert.deepEqual(await client('central').info(), info);
  assert.equal(await client('central').recoveryKey(), recovery);

  const nextPC = client('workstation');
  assert.deepEqual(await nextPC.enable('workstation', recovery), { role: 'workstation', workspace: info.workspace });
  assert.equal(await nextPC.head('same-fit'), null);
  const first = await central.commit('same-fit', null, fit('Archived rider'));
  const amendment = fit('Edited rider', { angle: 35 });
  const second = await nextPC.commit('same-fit', first.revision, amendment);
  assert.equal(second.parent, first.revision);
  assert.deepEqual(await nextPC.read('same-fit', first.revision), first);
  assert.deepEqual(await central.read('same-fit', second.revision), second);
  assert.deepEqual(second.payload, amendment);
  assert.equal(await central.commit('same-fit', first.revision, fit('Conflicting edit')), null);
  assert.equal((await central.head('same-fit')).revision, second.revision);
  assert.deepEqual((await central.history('same-fit')).map(row => row.revision), [second.revision, first.revision]);

  for (const ciphertext of server.libraries.get(access).parts.values()) {
    assert.equal(ciphertext.includes(Buffer.from('Archived rider')), false);
    assert.equal(ciphertext.includes(Buffer.from('Edited rider')), false);
  }
  await central.commit('second-fit', null, fit('On second page'));
  const page = await central.list();
  assert.deepEqual(page.items, [{ id: 'same-fit', revision: second.revision, at: second.at }]);
  assert.equal((await central.list(page.cursor)).items[0].id, 'second-fit');
  assert.deepEqual(await central.list(undefined, 'empty'), page);

  const separate = client('separate');
  assert.notEqual((await separate.enable('central')).workspace, info.workspace);
  assert.equal(await separate.head('same-fit'), null);
  assert.deepEqual(await nextPC.disconnect(), { role: null, workspace: null });
  assert.equal(await nextPC.recoveryKey(), null);
  assert.equal((await central.head('same-fit')).revision, second.revision);
});

test('rejects missing, corrupt and swapped ciphertext even when a hostile checksum matches', async t => {
  const { server, client } = await fixture(t);
  const relay = client('central');
  await relay.enable('central');
  const saved = await relay.commit('fit-one', null, fit('First rider'));
  const unrelated = await relay.commit('fit-two', null, fit('Second rider'));
  const library = [...server.libraries.values()][0];
  const archive = `fit-one/${saved.revision}`;
  const key = `${archive}/0`;
  const original = library.parts.get(key);
  library.parts.delete(key);
  await assert.rejects(relay.read('fit-one', saved.revision), { code: 'STUDIO_INTEGRITY' });
  const altered = Buffer.from(original);
  altered[15] ^= 1;
  library.parts.set(key, altered);
  await assert.rejects(relay.read('fit-one', saved.revision), { code: 'STUDIO_INTEGRITY' });
  const otherBytes = library.parts.get(`fit-two/${unrelated.revision}/0`);
  library.parts.set(key, otherBytes);
  library.manifests.get(archive).parts[0] = digest(otherBytes);
  await assert.rejects(relay.read('fit-one', saved.revision), { code: 'STUDIO_INTEGRITY' });
});

test('splits large backups and verifies a commit even when its network acknowledgement is lost', async t => {
  const { server, client } = await fixture(t);
  const relay = client('network', { fetch: async (address, options) => {
    const response = await server.respond(address, options);
    if (options.method === 'PUT' && address.endsWith('/head')) throw new Error('Fixture lost the response');
    return response;
  } });
  await relay.enable('central');
  const payload = fit('Large record', { photo: randomBytes(4_500_000).toString('base64') });
  const committed = await relay.commit('larger-fit', null, payload);
  assert.deepEqual(committed.payload, payload);
  assert.equal((await relay.head('larger-fit')).parts.length, 2);
  assert.deepEqual(await relay.read('larger-fit', committed.revision), committed);
});

test('keeps the backup pending when the connection drops before a staged revision becomes the head', async t => {
  const { server, client } = await fixture(t);
  const relay = client('network', { fetch: async (address, options) => {
    const response = await server.respond(address, options);
    if (options.method === 'PUT' && address.endsWith('/head')) {
      const library = server.libraries.get(options.headers['X-Fit-Studio-Key']);
      library.heads.delete('pending-fit');
      throw new Error('Fixture lost the connection before publishing the head');
    }
    return response;
  } });
  await relay.enable('central');
  await assert.rejects(relay.commit('pending-fit', null, fit('Pending record')), { code: 'STUDIO_OFFLINE' });
  assert.equal([...server.libraries.values()][0].manifests.size, 1);
  assert.equal(await relay.head('pending-fit'), null);
});

test('keeps the prior configuration during offline or unauthorized changes', async t => {
  const { server, client } = await fixture(t);
  let token = 'fixture-session';
  const relay = client('central', { sessionToken: () => token });
  const saved = await relay.enable('central');
  const recovery = await relay.recoveryKey();
  const randomKey = 'STUDIO1-' + randomBytes(32).toString('base64url');
  const unknown = client('unknown');
  await assert.rejects(unknown.enable('workstation', randomKey), { code: 'STUDIO_CONFIG' });
  assert.deepEqual(await unknown.info(), { role: null, workspace: null });
  await assert.rejects(relay.enable('workstation', randomKey), { code: 'STUDIO_CONFIG' });
  assert.deepEqual(await relay.info(), saved);
  const offline = client('offline', { fetch: async () => { throw new Error('Fixture is offline'); } });
  await assert.rejects(offline.enable('workstation', recovery), { code: 'STUDIO_OFFLINE' });
  assert.deepEqual(await offline.info(), { role: null, workspace: null });

  const calls = server.calls.length;
  token = null;
  await assert.rejects(relay.list(), { code: 'STUDIO_AUTH' });
  await assert.rejects(relay.recoveryKey(), { code: 'STUDIO_AUTH' });
  assert.equal(server.calls.length, calls);
  token = 'revoked-session';
  await assert.rejects(relay.head('fit'), { code: 'STUDIO_AUTH' });
  assert.deepEqual(await relay.info(), saved);
});
