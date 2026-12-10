const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');

const release = import('./release-windows.mjs');
const name = 'Precision-Fit-Studio-Setup-1.2.0-x64.exe';
const pinned = 'releases/1.2.0.json';
const published = 'latest.json';
const download = Buffer.from('example installer bytes');

async function fixture(t) {
  const { prepareWindowsRelease, publishWindowsRelease } = await release;
  const root = await mkdtemp(join(tmpdir(), 'fit-studio-test-release-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const keyDirectory = join(root, '.release');
  const buildDirectory = join(root, 'dist');
  const packaged = join(buildDirectory, 'win-unpacked', 'resources');
  await mkdir(packaged, { recursive: true });

  async function rebuild(bytes) {
    await prepareWindowsRelease(keyDirectory);
    const credential = await readFile(join(keyDirectory, 'windows-update-key'));
    assert.match(credential.toString(), /^[0-9a-f]{64}$/);
    await writeFile(join(packaged, 'windows-update-key'), credential);
    await writeFile(join(buildDirectory, name), bytes);
    return `update-access/${createHash('sha256').update(credential).digest('hex')}`;
  }

  const marker = await rebuild(download);
  const objects = new Map(), writes = [];
  const store = {
    async get(key, file) {
      if (!objects.has(key)) return false;
      await writeFile(file, objects.get(key));
      return true;
    },
    async put(key, file) {
      writes.push(key);
      objects.set(key, await readFile(file));
    }
  };
  return {
    store, marker, objects, writes, rebuild,
    publish: (version = '1.2.0', verifyLive) => publishWindowsRelease({ store, version, buildDirectory, keyDirectory, verifyLive, log: () => {} })
  };
}

test('publishes the private installer and access marker before advertising a verified update', async t => {
  const { marker, objects, writes, publish } = await fixture(t);
  await publish('1.2.0', ({ credential, manifest }) => {
    assert.equal(`update-access/${createHash('sha256').update(credential).digest('hex')}`, marker);
    assert.deepEqual(manifest, JSON.parse(objects.get(published)));
  });
  assert.deepEqual(writes, [name, marker, pinned, published]);
  assert.deepEqual(objects.get(pinned), objects.get(published));
  const manifest = JSON.parse(objects.get(published));
  assert.equal(manifest.version, '1.2.0');
  assert.deepEqual(manifest.files, [{ url: name, sha512: createHash('sha512').update(download).digest('base64'), size: download.length }]);
  assert.equal(manifest.path, name);
  assert.equal(manifest.sha512, manifest.files[0].sha512);
});

test('resumes a staged release without replacing its installer or credential and skips stale versions', async t => {
  const { marker, objects, writes, rebuild, store, publish } = await fixture(t);
  const put = store.put;
  store.put = async (key, file) => {
    if (key === published) throw new Error('Pointer unavailable');
    await put(key, file);
  };
  await assert.rejects(publish(), /Pointer unavailable/);
  assert.deepEqual(writes, [name, marker, pinned]);
  const newMarker = await rebuild(Buffer.from('a different build of the same version'));
  assert.notEqual(marker, newMarker);
  store.put = put;
  const verifyLive = () => assert.fail('An existing release uses the previous runner’s private credential');
  await publish('1.2.0', verifyLive);
  await publish('1.2.0', verifyLive);
  await publish('1.1.9', verifyLive);
  assert.deepEqual(writes, [name, marker, pinned, published]);
  assert.deepEqual(objects.get(name), download);
  assert.equal(objects.has(newMarker), false);
});

test('keeps the last advertised update if the new installer fails verification', async t => {
  const { objects, writes, store, publish } = await fixture(t);
  const digest = createHash('sha512').update(download).digest('base64');
  const previous = {
    version: '1.1.9',
    files: [{ url: 'Precision-Fit-Studio-Setup-1.1.9-x64.exe', sha512: digest, size: download.length }],
    path: 'Precision-Fit-Studio-Setup-1.1.9-x64.exe', sha512: digest, releaseDate: new Date().toISOString()
  };
  objects.set(published, Buffer.from(JSON.stringify(previous)));
  const put = store.put;
  store.put = async (key, file) => {
    await put(key, file);
    if (key === name) objects.set(name, Buffer.from('corrupted bytes'));
  };
  await assert.rejects(publish(), /did not match the expected bytes/);
  assert.deepEqual(writes, [name]);
  assert.deepEqual(JSON.parse(objects.get(published)), previous);
});

test('checks the production update on the exact host and verifies the executable range after rollout', async () => {
  const { verifyLiveWindowsRelease } = await release;
  const sha512 = createHash('sha512').update(download).digest('base64');
  const manifest = {
    version: '1.2.0', files: [{ url: name, sha512, size: download.length }],
    path: name, sha512, releaseDate: new Date().toISOString()
  };
  const credential = '4c'.repeat(32);
  const checks = [], waits = [];
  const send = async (url, options) => {
    checks.push([url, options]);
    if (checks.length === 1) return new Response('Old Worker', { status: 404 });
    if (checks.length === 2) return Response.json(manifest);
    if (checks.length === 3) return new Response('Wrong range', { status: 200 });
    if (checks.length === 4) return Response.json(manifest);
    return new Response('MZ', { status: 206, headers: {
      'Content-Range': `bytes 0-1/${download.length}`
    } });
  };
  await verifyLiveWindowsRelease({ credential, manifest, send, wait: async ms => { waits.push(ms); } });
  const endpoint = 'https://fitting.georgefarrowgreen.com/api/windows-update/';
  assert.deepEqual(checks.map(([url]) => url), ['latest.yml', 'latest.yml', name, 'latest.yml', name].map(path => endpoint + path));
  assert.deepEqual(waits, [12000, 12000]);
  for (const [url, options] of checks) {
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, `Bearer ${credential}`);
    if (url.endsWith('.exe')) assert.equal(options.headers.Range, 'bytes=0-1');
  }
});
