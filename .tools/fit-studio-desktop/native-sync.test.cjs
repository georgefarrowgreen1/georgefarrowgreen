const assert = require('node:assert/strict');
const {constants, createCipheriv, createDecipheriv, createHash, createPublicKey, publicEncrypt, randomBytes} = require('node:crypto');
const {mkdtemp, readFile, rm} = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {test} = require('node:test');
const {createNativeSync} = require('./native-sync.cjs');

const url = 'https://fitting.georgefarrowgreen.com';
const api = '/api/windows-sync/';
const fit = {
  id: 'rider-42', fit: 'full', updated: 1760000000000, step: 3,
  v: {first: 'Mélanie 🚲', sadH_ideal: 712, staffNote_bike: 'Check with Kate before fitting the new saddle.'}, photos: [], products: []
};

async function nativeFixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'fit-studio-relay-'));
  t.after(() => rm(directory, {force: true, recursive: true}));
  const file = path.join(directory, 'windows-sync.key');
  // A test substitute for the Windows profile's key protection.
  const seal = randomBytes(32);
  const secureStorage = {
    isAvailable: () => true,
    encrypt: value => {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', seal, iv);
      return Buffer.concat([iv, cipher.update(value, 'utf8'), cipher.final(), cipher.getAuthTag()]);
    },
    decrypt: data => {
      const decipher = createDecipheriv('aes-256-gcm', seal, data.subarray(0, 12));
      decipher.setAuthTag(data.subarray(-16));
      return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]).toString('utf8');
    }
  };
  let openURL;
  let inbox = null;
  let relayParts = [];
  let offline = false;
  const receipts = [];
  const makeApp = () => createNativeSync({
    file, secureStorage, openExternal: async address => { openURL = address; },
    fetch: async (address, options) => {
      const target = new URL(address);
      assert.equal(target.origin, url);
      assert.equal(options.redirect, 'error');
      assert.equal(options.credentials, 'omit');
      assert.match(options.headers.Authorization, /^Bearer [a-f\d]{64}$/);
      if (offline) throw new Error('Socket unavailable');
      if (target.pathname === api + 'inbox') {
        if (target.searchParams.has('cursor')) assert.equal(target.searchParams.get('cursor'), 'continuation+opaque=');
        return inbox ? Response.json(inbox) : new Response(null, {status: 404});
      }
      if (target.pathname === api + 'devices') {
        assert.equal(options.method, 'DELETE');
        return new Response(null, {status: 204});
      }
      const secret = options.headers.Authorization.slice(7);
      const id = createHash('sha256').update(secret, 'ascii').digest('hex');
      const base = api + `transfer/${id}/${fit.id}/${fit.updated}/direct-upload/`;
      assert.ok(target.pathname.startsWith(base));
      const part = target.pathname.slice(base.length);
      if (part === 'manifest') {
        assert.equal(options.method, 'DELETE');
        receipts.push(part);
        return new Response(null, {status: 204});
      }
      assert.equal(options.method, 'GET');
      assert.match(part, /^[01]$/);
      return new Response(relayParts[Number(part)]);
    }
  });
  function offer(payload, {tamper = false} = {}) {
    const publicBytes = Buffer.from(new URL(openURL).hash.split('.')[1], 'base64url');
    const publicKey = createPublicKey({key: publicBytes, type: 'spki', format: 'der'});
    const aes = randomBytes(32);
    const wrappedKey = publicEncrypt({
      key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256'
    }, aes).toString('base64url');
    const data = Buffer.from(JSON.stringify(payload));
    const seam = data.indexOf(Buffer.from('🚲')) + 1; // Divide within a UTF-8 character.
    const item = {fitId: fit.id, revision: String(fit.updated), transferId: 'direct-upload', wrappedKey, count: 2};
    relayParts = [data.subarray(0, seam), data.subarray(seam)].map((part, index) => {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', aes, iv);
      cipher.setAAD(Buffer.from(`${item.fitId}/${item.revision}/${item.transferId}/${index}`));
      return Buffer.concat([iv, cipher.update(part), cipher.final(), cipher.getAuthTag()]);
    });
    if (tamper) relayParts[1][16] ^= 1;
    inbox = {items: [item], cursor: 'continuation+opaque='};
    return item;
  }
  return {file, secureStorage, makeApp, openURL: () => openURL, offer, receipts, offline: value => { offline = value; }};
}

test('Windows keeps its pairing key encrypted across restart and acknowledges a verified fit', async t => {
  const f = await nativeFixture(t);
  let app = f.makeApp();
  assert.deepEqual(await app.syncInfo(), {status: 'disconnected'});
  const pending = await app.connectSync();
  assert.equal(pending.status, 'pending');
  const approval = new URL(f.openURL());
  const encoded = approval.hash.slice('#connect-windows='.length);
  const [id, spki] = encoded.split('.');
  assert.equal(approval.origin, url);
  assert.match(id, /^[a-f\d]{64}$/);
  assert.match(spki, /^[a-z\d_-]+$/i);
  assert.equal(pending.code, id.slice(0, 8).toUpperCase());
  const sealed = await readFile(f.file);
  const local = JSON.parse(f.secureStorage.decrypt(sealed));
  assert.equal(id, createHash('sha256').update(local.secret, 'ascii').digest('hex'));
  assert.ok(!approval.href.includes(local.secret) && !sealed.includes(Buffer.from(local.secret)));
  assert.deepEqual(await app.syncInbox(), {...pending, items: []});

  const item = f.offer(fit);
  const inbox = await app.syncInbox('continuation+opaque=');
  assert.deepEqual(inbox, {status: 'connected', code: pending.code, items: [item], cursor: 'continuation+opaque='});
  app = f.makeApp();
  assert.deepEqual(await app.syncInfo(), {status: 'connected', code: pending.code});
  await assert.rejects(app.acknowledgeSyncedFit(item), /Receive the fit/);
  assert.equal(f.receipts.length, 0);
  const received = await app.receiveSyncedFit(item);
  assert.deepEqual(received.v, fit.v);
  assert.equal(received.updated, fit.updated);

  f.offline(true);
  await assert.rejects(app.acknowledgeSyncedFit(item), /unavailable/);
  await assert.rejects(app.disconnectSync(), /unavailable/);
  f.offline(false);
  await app.acknowledgeSyncedFit(item);
  assert.deepEqual(f.receipts, ['manifest']);
  assert.deepEqual(await app.disconnectSync(), {status: 'disconnected'});
  await assert.rejects(readFile(f.file), {code: 'ENOENT'});
});

test('Windows rejects an altered chunk and a verified payload with a different identity', async t => {
  const f = await nativeFixture(t);
  const app = f.makeApp();
  await app.connectSync();
  const corrupted = f.offer(fit, {tamper: true});
  await app.syncInbox();
  await assert.rejects(app.receiveSyncedFit(corrupted), /could not be verified/);
  const differentFit = f.offer({...fit, id: 'rider-202'});
  await app.syncInbox();
  await assert.rejects(app.receiveSyncedFit(differentFit), /could not be verified/);
  await assert.rejects(app.acknowledgeSyncedFit(differentFit), /Receive the fit/);
  assert.equal(f.receipts.length, 0);
});
