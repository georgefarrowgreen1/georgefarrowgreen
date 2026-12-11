const assert = require('node:assert/strict');
const {constants, createCipheriv, createDecipheriv, createHash, createPublicKey, publicEncrypt, randomBytes} = require('node:crypto');
const {mkdtemp, readFile, rm} = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {test} = require('node:test');
const {createNativeSync, createNativeLiveRequest} = require('./native-sync.cjs');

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
  let aes;
  let main = false;
  let interrupted = false;
  let result = null;
  let liveRevision;
  let liveEpoch;
  const receipts = [];
  const heads = [];
  const attempts = new Map();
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
        assert.equal(target.searchParams.get('live'), '1');
        return inbox ? Response.json({...inbox, ...(main ? {main: true} : {})}) : new Response(null, {status: 404});
      }
      if (target.pathname === api + 'devices') {
        assert.equal(options.method, 'DELETE');
        return new Response(null, {status: 204});
      }
      const secret = options.headers.Authorization.slice(7);
      const id = createHash('sha256').update(secret, 'ascii').digest('hex');
      if (target.pathname === api + 'main') {
        assert.ok(inbox);
        assert.match(options.method, /^(PUT|DELETE)$/);
        main = options.method === 'PUT';
        return Response.json({ok: true});
      }
      if (target.pathname === api + `head/${id}/${fit.id}`) {
        assert.equal(options.method, 'PUT');
        heads.push(JSON.parse(options.body));
        return Response.json({ok: true});
      }
      const resultPath = api + `result/${id}/${fit.id}/${fit.updated}/direct-upload/`;
      if (target.pathname.startsWith(resultPath)) {
        assert.equal(main, true);
        assert.equal(options.method, 'PUT');
        assert.equal(target.searchParams.get('live'), '1');
        assert.equal(options.headers['X-Fit-Live-Revision'], inbox.items[0].access?.room.revision);
        assert.equal(options.headers['X-Fit-Live-Epoch'], inbox.items[0].access?.epoch);
        const attempt = options.headers['X-Fit-Result-Attempt'];
        assert.match(attempt, /^[a-f\d]{32}$/);
        const parts = attempts.get(attempt) || [];
        attempts.set(attempt, parts);
        const part = target.pathname.slice(resultPath.length);
        if (part === 'manifest') {
          assert.equal(options.headers['Content-Type'], 'application/json');
          const receipt = JSON.parse(options.body);
          assert.equal(parts.filter(Boolean).length, receipt.count);
          result = {receipt, attempt};
          return Response.json({ok: true});
        }
        if (part === '1' && interrupted) {
          interrupted = false;
          return new Response(null, {status: 503});
        }
        assert.equal(options.headers['Content-Type'], 'application/octet-stream');
        parts[Number(part)] = Buffer.from(options.body);
        return Response.json({ok: true});
      }
      const base = api + `transfer/${id}/${fit.id}/${fit.updated}/direct-upload/`;
      assert.ok(target.pathname.startsWith(base));
      assert.equal(target.searchParams.get('live'), '1');
      const part = target.pathname.slice(base.length);
      if (part === 'manifest') {
        assert.equal(options.method, 'DELETE');
        receipts.push(part);
        return new Response(null, {status: 204});
      }
      assert.equal(options.method, 'GET');
      assert.match(part, /^(0|[1-9]\d*)$/);
      assert.ok(relayParts[Number(part)]);
      return new Response(relayParts[Number(part)], {
        headers: {...(liveRevision ? {'X-Fit-Live-Revision':liveRevision} : {}),
          ...(liveEpoch ? {'X-Fit-Live-Epoch':liveEpoch} : {})}
      });
    }
  });
  function offer(payload, {tamper = false, access, headerRevision = access?.room.revision, headerEpoch = access?.epoch} = {}) {
    const publicBytes = Buffer.from(new URL(openURL).hash.split('.')[1], 'base64url');
    const publicKey = createPublicKey({key: publicBytes, type: 'spki', format: 'der'});
    aes = randomBytes(32);
    const wrappedKey = publicEncrypt({
      key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256'
    }, aes).toString('base64url');
    const data = Buffer.from(JSON.stringify(payload));
    const seam = data.indexOf(Buffer.from('🚲')) + 1; // Divide within a UTF-8 character.
    const partBytes = 4 * 1024 * 1024;
    const chunks = seam ? [data.subarray(0, seam)] : [];
    for (let start = seam; start < data.length; start += partBytes) chunks.push(data.subarray(start, start + partBytes));
    const item = {fitId: fit.id, revision: String(fit.updated), transferId: 'direct-upload', wrappedKey, count: chunks.length,
      ...(access ? {access} : {})};
    liveRevision = headerRevision;
    liveEpoch = headerEpoch;
    relayParts = chunks.map((part, index) => {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', aes, iv);
      cipher.setAAD(Buffer.from(`${item.fitId}/${item.revision}/${item.transferId}/${index}`));
      return Buffer.concat([iv, cipher.update(part), cipher.final(), cipher.getAuthTag()]);
    });
    if (tamper) relayParts[1][16] ^= 1;
    inbox = {items: [item], cursor: 'continuation+opaque='};
    return item;
  }
  function resultOf(item) {
    return Buffer.concat(attempts.get(result.attempt).map((data, index) => {
      const decipher = createDecipheriv('aes-256-gcm', aes, data.subarray(0, 12));
      decipher.setAAD(Buffer.from(`result/${item.fitId}/${item.revision}/${item.transferId}/${index}`));
      decipher.setAuthTag(data.subarray(-16));
      return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]);
    })).toString('utf8');
  }
  return {
    file, secureStorage, makeApp, openURL: () => openURL, offer, receipts, heads, attempts, result: () => result, resultOf,
    interruptResult: () => { interrupted = true; }, offline: value => { offline = value; }
  };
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

test('main PC receives attachment references and returns an encrypted receipt after an interrupted reply', async t => {
  const f = await nativeFixture(t);
  let app = f.makeApp();
  await app.connectSync();
  const photo = Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(3 * 1024 * 1024 + 4096)]);
  const assetId = 'image/jpeg:' + createHash('sha256').update(photo).digest('hex');
  const body = 'data:image/jpeg;base64,' + photo.toString('base64');
  const request = {bridge: 2, fit: {...fit, photos: [{id: 'before', tag: 'Before', assetId, marks: []}]},
    base: null, media: {[assetId]: body}, known: []};
  const item = f.offer(request);
  await app.syncInbox();
  assert.equal((await app.setMainSync(true)).main, true);
  assert.equal((await app.syncInbox()).main, true);
  const version = '7'.repeat(32);
  const response = {bridge: 2, fit: request.fit, media: request.media, conflicts: []};
  await assert.rejects(app.finishSyncedFit(item, {outcome: 'stored', version, payload: response}), /Receive the fit/);
  const transfer = await app.receiveSyncedFit(item);
  assert.equal(transfer.fit.photos[0].assetId, assetId);
  assert.equal(transfer.fit.step, fit.step);
  assert.deepEqual(transfer.fit.v, fit.v);
  assert.equal(transfer.media[assetId].length, body.length);
  await assert.rejects(app.acknowledgeSyncedFit(item), /Receive the fit/);
  f.interruptResult();
  await assert.rejects(app.finishSyncedFit(item, {outcome: 'stored', version, payload: response}), /unavailable/);
  assert.equal(f.result(), null);
  assert.equal(f.attempts.size, 1);
  assert.equal([...f.attempts.values()][0].filter(Boolean).length, 1);

  app = f.makeApp();
  assert.equal((await app.syncInbox()).main, true);
  await app.receiveSyncedFit(item);
  await app.finishSyncedFit(item, {outcome: 'stored', version, payload: response});
  assert.equal(f.attempts.size, 2);
  assert.deepEqual(f.result().receipt, {outcome: 'stored', count: 2, version});
  const [first, second] = [...f.attempts.values()];
  assert.notDeepEqual(first[0].subarray(0, 12), second[0].subarray(0, 12));
  assert.ok(!second[0].includes(Buffer.from(fit.v.first)));
  const decoded = JSON.parse(f.resultOf(item));
  assert.deepEqual(decoded.fit, response.fit);
  assert.equal(createHash('sha256').update(decoded.media[assetId]).digest('hex'),
    createHash('sha256').update(body).digest('hex'));
  await Promise.all([app.publishSyncHead(fit.id, {version, backup: false}), app.publishSyncHead(fit.id, {version, backup: true})]);
  assert.deepEqual(f.heads, [{version, backup: false}, {version, backup: true}]);
  assert.equal((await app.setMainSync(false)).main, undefined);
});

test('main PC rejects a shared transfer with an incompatible attachment reference', async t => {
  const f = await nativeFixture(t);
  const app = f.makeApp();
  await app.connectSync();
  const item = f.offer({bridge: 2, fit: {...fit, photos: [{id: 'bad', assetId: 'application/pdf:' + 'a'.repeat(64)}]},
    base: null, media: {}, known: []});
  await app.syncInbox();
  await assert.rejects(app.receiveSyncedFit(item), /could not be verified/);
  assert.equal(f.attempts.size, 0);
});

test('main PC accepts a read-only discovery request and can publish a deletion', async t => {
  const f = await nativeFixture(t);
  const app = f.makeApp();
  await app.connectSync();
  const assetId = 'image/jpeg:' + 'a'.repeat(64);
  const pull = {bridge: 2, pull: true, known: [assetId]};
  const item = f.offer(pull);
  await app.syncInbox();
  await app.setMainSync(true);
  assert.deepEqual(await app.receiveSyncedFit(item), pull);

  const version = 'a'.repeat(32);
  const payload = {bridge: 2, fit, media: {}, conflicts: []};
  await app.finishSyncedFit(item, {outcome: 'stored', version, payload});
  assert.deepEqual(JSON.parse(f.resultOf(item)), payload);
  await app.publishSyncHead(fit.id, {version, backup: false, deleted: false});
  await app.publishSyncHead(fit.id, {version, backup: true, deleted: true, live: true});
  assert.deepEqual(f.heads, [{version, backup: false}, {version, backup: true, deleted: true, live: true}]);
  assert.throws(() => app.publishSyncHead(fit.id, {version, backup: true, deleted: 'true'}), /could not be verified/);
  assert.throws(() => app.publishSyncHead(fit.id, {version, backup: true, live: 'true'}), /could not be verified/);
});

test('discovery packets reject mutable fields and oversized or invalid asset inventories', async t => {
  const f = await nativeFixture(t);
  const app = f.makeApp();
  await app.connectSync();
  const asset = 'application/pdf:' + 'a'.repeat(64);
  const pull = {bridge: 2, pull: true, known: []};
  for (const packet of [{...pull, delta: true}, {...pull, fit}, {...pull, base: null}, {...pull, media: {}},
    {...pull, known: ['text/html:' + 'a'.repeat(64)]}, {...pull, known: Array(4097).fill(asset)}]) {
    const item = f.offer(packet);
    await app.syncInbox();
    await assert.rejects(app.receiveSyncedFit(item), /could not be verified/);
  }
  assert.equal(f.attempts.size, 0);
});

const memberAccess = {
  author: 'Kate', role: 'suggest', epoch:'298263b4-8772-445b-878e-c46d1bdc43e7', room: {
    id: fit.id, owner: 'Matt', revision: 'ed4b8213-c942-4cfa-bfd4-1551cc27d466', role: 'suggest',
    members: [{name:'Kate', role:'suggest'}]
  }
};

test('shared fit access stays bound to the verified inbox and current relay revision', async t => {
  const f = await nativeFixture(t);
  const desktop = f.makeApp();
  await desktop.connectSync();
  const payload = {bridge: 2, fit, base: fit, media: {}, known: [],
    live:{baseRevision:12, suggest:true, decision:{id:'entry-42', choice:'restore', revision:11}, checkpoint:'After the second ride'}};
  let item = f.offer(payload, {access:memberAccess});
  const forged = {...item, access:{author:'Matt', role:'owner', room:{...memberAccess.room, role:'owner'}}};
  await desktop.syncInbox();
  await assert.rejects(desktop.receiveSyncedFit(item), /could not be verified/);
  await desktop.setMainSync(true);
  assert.deepEqual((await desktop.syncInbox()).items[0].access, memberAccess);
  await assert.rejects(desktop.receiveSyncedFit(forged), /could not be verified/);
  const {access: omitted, ...unscoped} = item;
  assert.equal(omitted.author, 'Kate');
  await assert.rejects(desktop.receiveSyncedFit(unscoped), /could not be verified/);
  assert.deepEqual((await desktop.receiveSyncedFit(item)).live, payload.live);

  item = f.offer(payload, {access:memberAccess, headerRevision:'c8fc4510-c942-4cfa-bfd4-1551cc27d466'});
  await desktop.syncInbox();
  await assert.rejects(desktop.receiveSyncedFit(item), /could not be verified/);
  item = f.offer(payload, {access:memberAccess, headerEpoch:'df4b8213-c942-4cfa-bfd4-1551cc27d466'});
  await desktop.syncInbox();
  await assert.rejects(desktop.receiveSyncedFit(item), /could not be verified/);

  f.offer(payload, {access:{...memberAccess, role:'editor', room:{...memberAccess.room, role:'editor'}}});
  await assert.rejects(desktop.syncInbox(), /could not be verified/);
});

test('invalid collaboration edits and legacy shared snapshots cannot reach normal fit merging', async t => {
  const f = await nativeFixture(t);
  const desktop = f.makeApp();
  await desktop.connectSync();
  f.offer(fit);
  await desktop.syncInbox();
  await desktop.setMainSync(true);
  const request = {bridge: 2, fit, base: fit, media: {}, known: []};
  const badEdits = [
    {}, {baseRevision: -1}, {baseRevision: 2, author: 'Matt'}, {baseRevision: null, suggest: 'yes'},
    {baseRevision: 1, decision: {id:'entry-42', choice:'replace', revision:0}},
    {baseRevision: 1, decision: {id:'entry-42', choice:'restore', revision:-1}},
    {baseRevision: 1, checkpoint: 'x'.repeat(97)}
  ];
  for (const live of badEdits) {
    const item = f.offer({...request, live}, {access: memberAccess});
    await desktop.syncInbox();
    await assert.rejects(desktop.receiveSyncedFit(item), /could not be verified/);
  }
  const noAccess = {...memberAccess, author:null, role:null, room:{...memberAccess.room, role:null}};
  const item = f.offer(fit, {access:noAccess});
  await desktop.syncInbox();
  const legacy = await desktop.receiveSyncedFit(item);
  assert.equal(legacy.bridge, 2);
  assert.equal(legacy.legacy, true);
  assert.equal(legacy.fit.id, fit.id);
  await assert.rejects(desktop.acknowledgeSyncedFit(item), /Receive the fit/);
  await assert.rejects(desktop.finishSyncedFit(item, {outcome:'stored', version:'7'.repeat(32),
    payload:{bridge:2, fit, media:{}, conflicts:[]}}), /could not be verified/);
  await desktop.finishSyncedFit(item, {outcome:'blocked', version:null});
  assert.deepEqual(f.result().receipt, {outcome:'blocked', count:0, version:null});
  assert.equal(f.receipts.length, 0);
});

test('a viewer’s decrypted write can be blocked while a read-only pull returns the fit', async t => {
  const f = await nativeFixture(t);
  const desktop = f.makeApp();
  await desktop.connectSync();
  const viewer = {...memberAccess, role:'viewer',
    room:{...memberAccess.room, role:'viewer', members:[{name:'Kate', role:'viewer'}]}};
  const version = '6'.repeat(32);
  const stored = {outcome:'stored', version, payload:{bridge:2, fit, media:{}, conflicts:[]}};
  let item = f.offer({bridge:2, fit, base:fit, media:{}, known:[], live:{baseRevision:1}}, {access:viewer});
  await desktop.syncInbox();
  await desktop.setMainSync(true);
  await desktop.receiveSyncedFit(item);
  await assert.rejects(desktop.finishSyncedFit(item, stored), /could not be verified/);
  await desktop.finishSyncedFit(item, {outcome:'blocked', version:null});

  const pull = {bridge:2, pull:true, known:[]};
  item = f.offer(pull, {access:viewer});
  await desktop.syncInbox();
  assert.deepEqual(await desktop.receiveSyncedFit(item), pull);
  await desktop.finishSyncedFit(item, stored);
  assert.deepEqual(JSON.parse(f.resultOf(item)), stored.payload);
});

test('desktop live requests use the native session and fixed Fit Studio routes', async () => {
  let active = 'signed.windows.session';
  const sent = [];
  const request = createNativeLiveRequest({
    sessionToken: () => active,
    fetch: async (address, options) => {
      sent.push({address, options});
      if (address.endsWith('/presence/rider-42')) {
        active = 'new.windows.session';
        return Response.json({ok:true});
      }
      return Response.json({error:'The room changed.'}, {status:409});
    }
  });
  for (const [path, options] of [
    ['rooms', {method:'POST', body:{}}],
    ['presence/rider-42'],
    ['room/rider-42', {headers:{}}],
    ['room/rider-42?raw=true'],
    ['/room/rider-42'],
    ['room/../../windows-session'],
    ['room/rider-42', {method:'PUT', body:'{}'}]
  ]) {
    assert.equal((await request(path, options)).status, 400);
  }
  assert.equal((await request('room/rider-42', {method:'PUT', body:{member:'x'.repeat(17000)}})).status, 413);
  assert.equal(sent.length, 0);
  const body = {revision:null, members:[{name:'Kate', role:'suggest'}]};
  assert.deepEqual(await request('room/rider-42', {method:'PUT', body}), {status:409, body:{error:'The room changed.'}});
  assert.equal(sent[0].address, url + '/api/fit-live/room/rider-42');
  const {options} = sent[0];
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.deepEqual(options.headers, {Authorization:'Bearer signed.windows.session', 'Content-Type':'application/json'});
  assert.deepEqual(JSON.parse(options.body), body);
  const presence = await request('presence/rider-42', {method:'PUT', body:{step:1, deviceId:'desk-42'}});
  assert.equal(presence.status, 401);
  active = null;
  assert.equal((await request('staff')).status, 401);
  assert.equal(sent.length, 2);
});
