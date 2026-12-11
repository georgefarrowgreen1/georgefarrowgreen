'use strict';

const {constants: bufferLimits} = require('node:buffer');
const {
  constants: cryptoConstants, createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, generateKeyPair,
  privateDecrypt, randomBytes
} = require('node:crypto');
const {readFile, rename, rm, writeFile} = require('node:fs/promises');
const {promisify} = require('node:util');
const {validateBackupFit} = require('./library.cjs');

const STUDIO = 'https://fitting.georgefarrowgreen.com/';
const API = new URL('api/windows-sync/', STUDIO);
const makeRSA = promisify(generateKeyPair);
const PART_LIMIT = 4 * 1024 * 1024;
const IV_SIZE = 12;
const TAG_SIZE = 16;
const BOX_LIMIT = 256 * 1024;
const CURSOR_LIMIT = 8192;
const ACCOUNT_KEY = /^[a-f\d]{64}$/;
const RELAY_ID = /^[a-z\d_-]{1,96}$/i;
const REVISION = /^(?:0|[1-9]\d{0,15})$/;
const HEAD_VERSION = /^[a-f\d]{32}$/;
const ASSET_ID = /^(image\/(?:jpeg|png|webp)|application\/pdf):[a-f\d]{64}$/;
const PULL_ASSET_LIMIT = 4096;
const RESULT_OUTCOMES = new Set(['stored', 'retry-full', 'conflict', 'removed']);
const SYNC_OFFLINE = 'The web sync service is unavailable. Try again when this PC is online.';
const INVALID_TRANSFER = 'The synced fit could not be verified.';
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isAsset = value => typeof value === 'string' && ASSET_ID.test(value);

function pairing(secret, privateKey, connected) {
  if (typeof secret !== 'string' || !ACCOUNT_KEY.test(secret) || typeof privateKey !== 'string') return null;
  const key = createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength !== 2048) return null;
  return {
    secret, privateKey, key, connected,
    id: createHash('sha256').update(secret, 'ascii').digest('hex'),
    publicKey: createPublicKey(key).export({type: 'spki', format: 'der'}).toString('base64url')
  };
}

function manifest(value) {
  if (!value || typeof value.fitId !== 'string' || !RELAY_ID.test(value.fitId) ||
      typeof value.transferId !== 'string' || !RELAY_ID.test(value.transferId) ||
      !['number', 'string'].includes(typeof value.revision) || !REVISION.test(String(value.revision)) ||
      !Number.isSafeInteger(Number(value.revision)) || !Number.isInteger(value.count) ||
      value.count < 1 || value.count > 256 || typeof value.wrappedKey !== 'string' ||
      !/^[a-z\d_-]{342}$/i.test(value.wrappedKey)) throw new Error(INVALID_TRANSFER);
  const wrapped = Buffer.from(value.wrappedKey, 'base64url');
  if (wrapped.toString('base64url') !== value.wrappedKey) throw new Error(INVALID_TRANSFER);
  return {
    fitId: value.fitId,
    revision: String(value.revision),
    transferId: value.transferId,
    count: value.count,
    wrappedKey: value.wrappedKey
  };
}

const suffix = item => `${item.fitId}/${item.revision}/${item.transferId}`;
const abort = response => response.body?.cancel().catch(() => {});

function transferKey(device, item) {
  let key;
  try {
    key = privateDecrypt({
      key: device.key, padding: cryptoConstants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256'
    }, Buffer.from(item.wrappedKey, 'base64url'));
    if (key.length !== 32) throw new Error(INVALID_TRANSFER);
    return key;
  } catch {
    key?.fill(0);
    throw new Error(INVALID_TRANSFER);
  }
}

function bridgeFit(raw, expectedID) {
  if (raw?.id !== expectedID || !Array.isArray(raw.photos)) throw new Error(INVALID_TRANSFER);
  const fit = validateBackupFit(raw);
  if (fit.photos.length !== raw.photos.length) throw new Error(INVALID_TRANSFER);
  const photos = new Map(raw.photos.filter(isObject).map(photo => [photo.id, photo]));
  for (const photo of fit.photos) {
    const id = photos.get(photo.id)?.assetId;
    if (id == null) continue;
    if (!isAsset(id) || !id.startsWith('image/')) throw new Error(INVALID_TRANSFER);
    delete photo.src;
    photo.assetId = id;
  }
  const products = Array.isArray(raw.products) ? raw.products.filter(isObject) : [];
  for (const [index, product] of fit.products.entries()) {
    const id = products[index]?.id;
    if (typeof id === 'string' && RELAY_ID.test(id)) product.id = id;
  }
  if (raw.desktopReport != null) {
    const {name, assetId} = raw.desktopReport;
    if (typeof name !== 'string' || name.length > 255 || !/\.pdf$/i.test(name) || /[<>:"/\\|?*\x00-\x1f]/.test(name) ||
        !isAsset(assetId) || !assetId.startsWith('application/pdf:')) throw new Error(INVALID_TRANSFER);
    fit.desktopReport = {name, assetId};
  }
  return fit;
}

function mediaHeaderOK(id, body) {
  const type = id.slice(0, id.indexOf(':'));
  const prefix = `data:${type};base64,`;
  const limit = (type === 'application/pdf' ? 64 : 12) * 1024 * 1024;
  if (typeof body !== 'string' || !body.startsWith(prefix) || body.length > prefix.length + Math.ceil(limit / 3) * 4) return false;
  // The fit store verifies the full digest before a durable save.
  const start = prefix.length;
  const head = Buffer.from(body.slice(start, start + 16), 'base64');
  if (type === 'application/pdf') return head.toString('ascii', 0, 5) === '%PDF-';
  if (type === 'image/jpeg') return head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (type === 'image/png') return head.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP';
}

function bridgeTransfer(packet, item) {
  if (Object.hasOwn(packet, 'pull')) {
    if (packet.pull !== true || Object.keys(packet).length !== 3 || !Array.isArray(packet.known) ||
        packet.known.length > PULL_ASSET_LIMIT || !packet.known.every(isAsset)) throw new Error(INVALID_TRANSFER);
    return {bridge: 2, pull: true, known: [...new Set(packet.known)]};
  }
  if (!isObject(packet.media) || !Array.isArray(packet.known) || !packet.known.every(isAsset)) throw new Error(INVALID_TRANSFER);
  const fit = bridgeFit(packet.fit, item.fitId);
  if (String(fit.updated) !== item.revision) throw new Error(INVALID_TRANSFER);
  const base = packet.base == null ? null : bridgeFit(packet.base, item.fitId);
  const referenced = new Set([fit, base].filter(Boolean).flatMap(record => [
    record.desktopReport?.assetId, ...record.photos.map(photo => photo.assetId)
  ].filter(Boolean)));
  const media = Object.fromEntries(Object.entries(packet.media).map(([id, body]) => {
    if (!referenced.has(id) || !mediaHeaderOK(id, body)) throw new Error(INVALID_TRANSFER);
    return [id, body];
  }));
  if (packet.delta === true && !base) throw new Error(INVALID_TRANSFER);
  return {bridge: 2, fit, base, media, known: [...new Set(packet.known)], ...(packet.delta === true ? {delta:true} : {})};
}

function receiptData(value) {
  const {outcome, version, payload} = value || {};
  if (!RESULT_OUTCOMES.has(outcome) || (outcome === 'retry-full' ? version != null :
    typeof version !== 'string' || !HEAD_VERSION.test(version))) throw new Error(INVALID_TRANSFER);
  if (payload != null && (!isObject(payload) || payload.bridge !== 2)) throw new Error(INVALID_TRANSFER);
  if (['stored', 'conflict'].includes(outcome) !== (payload != null)) throw new Error(INVALID_TRANSFER);
  const data = Buffer.from(payload == null ? '' : JSON.stringify(payload), 'utf8');
  const count = Math.ceil(data.length / PART_LIMIT);
  if (count > 256) throw new Error('The updated fit is too large to send to the browser.');
  return {data, count, outcome, version: version ?? null};
}

function encryptedPart(key, aad, data) {
  const iv = randomBytes(IV_SIZE);
  const cipher = createCipheriv('aes-256-gcm', key, iv, {authTagLength: TAG_SIZE});
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  return Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]);
}

async function bytes(response, limit) {
  if (!response.body || Number(response.headers.get('content-length')) > limit) {
    await abort(response);
    throw new Error(INVALID_TRANSFER);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error(INVALID_TRANSFER);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

// The bearer secret and RSA key remain in the native process. The browser
// approves only the public key and device ID, which are safe to put in a URL.
function createNativeSync({file, secureStorage, openExternal, fetch: send = globalThis.fetch}) {
  let stored;
  let loading;
  let actions = Promise.resolve();
  const received = new Map();
  const headWrites = new Map();

  function queue(work) {
    const next = actions.then(work);
    actions = next.catch(() => {});
    return next;
  }

  function requireEncryption() {
    if (!secureStorage.isAvailable()) throw new Error('Windows could not open secure storage for the sync key.');
  }

  async function restore() {
    const sealed = await readFile(file).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw new Error('The Windows sync setting could not be read.');
    });
    if (!sealed) return null;
    requireEncryption();
    try {
      const value = JSON.parse(secureStorage.decrypt(sealed));
      return pairing(value.secret, value.privateKey, value.connected === true);
    } catch {
      // Reinstalling or switching Windows profiles can invalidate a DPAPI key.
      // The local fits stay in their own database and can be paired again.
      return null;
    }
  }

  async function current() {
    if (stored !== undefined) return stored;
    loading ||= restore().catch(error => { loading = undefined; throw error; });
    const value = await loading;
    if (stored === undefined) stored = value;
    return stored;
  }

  async function save(device, connected) {
    requireEncryption();
    const temp = `${file}.${randomBytes(8).toString('hex')}.tmp`;
    const {secret, privateKey} = device;
    try {
      await writeFile(temp, secureStorage.encrypt(JSON.stringify({secret, privateKey, connected})), {mode: 0o600});
      await rename(temp, file);
    } catch {
      throw new Error('The Windows sync key could not be saved.');
    } finally {
      await rm(temp, {force: true}).catch(() => {});
    }
  }

  const info = device => device ? {status: device.connected ? 'connected' : 'pending', code: device.id.slice(0, 8).toUpperCase(),
    ...(device.connected && device.main ? {main: true} : {})} :
    {status: 'disconnected'};

  function request(device, route, method = 'GET', {body, headers} = {}) {
    const url = new URL(route, API);
    return send(url.href, {
      method, body, headers: {...headers, Authorization: 'Bearer ' + device.secret},
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20_000)
    }).catch(() => { throw new Error(SYNC_OFFLINE); });
  }

  const jsonBody = (value, headers) => ({body: JSON.stringify(value), headers: {...headers, 'Content-Type': 'application/json'}});

  async function setConnected(device, connected) {
    return queue(async () => {
      if (stored !== device) return false;
      if (device.connected !== connected) {
        await save(device, connected);
        device.connected = connected;
        if (!connected) {
          device.main = false;
          received.clear();
        }
      }
      return true;
    });
  }

  async function syncInbox(cursor) {
    const device = await current();
    if (!device) return {...info(null), items: []};
    const query = new URLSearchParams();
    if (cursor != null) {
      if (typeof cursor !== 'string' || !cursor.length || cursor.length > CURSOR_LIMIT) throw new Error(INVALID_TRANSFER);
      query.set('cursor', cursor);
    }
    const mainChanges = device.mainChanges;
    const response = await request(device, query.size ? 'inbox?' + query : 'inbox');
    if (response.status === 404) {
      await abort(response);
      await setConnected(device, false);
      return {...info(stored), items: []};
    }
    if (!response.ok) {
      await abort(response);
      throw new Error(SYNC_OFFLINE);
    }
    let packet;
    try {
      packet = JSON.parse((await bytes(response, BOX_LIMIT)).toString('utf8'));
    } catch {
      throw new Error(INVALID_TRANSFER);
    }
    if (!packet || !Array.isArray(packet.items) || packet.items.length > 256 ||
        (packet.main !== undefined && typeof packet.main !== 'boolean') ||
        (packet.cursor != null && (typeof packet.cursor !== 'string' || !packet.cursor.length || packet.cursor.length > CURSOR_LIMIT))) {
      throw new Error(INVALID_TRANSFER);
    }
    if (!await setConnected(device, true)) return {...info(stored), items: []};
    if (mainChanges === device.mainChanges) device.main = packet.main === true;
    const result = {...info(device), items: packet.items.map(manifest)};
    if (packet.cursor) result.cursor = packet.cursor;
    return result;
  }

  async function receiveSyncedFit(value) {
    const item = manifest(value);
    const device = await current();
    if (!device?.connected) throw new Error('Approve this PC in the web app to sync fits.');
    const key = transferKey(device, item);
    const decoder = new TextDecoder('utf-8', {fatal: true});
    const fragments = [];
    let length = 0;
    try {
      for (let index = 0; index < item.count; index++) {
        if (stored !== device) throw new Error('The Windows sync connection has changed.');
        const part = suffix(item) + '/' + index;
        const response = await request(device, 'transfer/' + device.id + '/' + part);
        if (!response.ok) {
          await abort(response);
          throw new Error('The fit is still syncing. The next scan will try again.');
        }
        const data = await bytes(response, PART_LIMIT + IV_SIZE + TAG_SIZE);
        if (data.length <= IV_SIZE + TAG_SIZE) throw new Error(INVALID_TRANSFER);
        const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, IV_SIZE), {authTagLength: TAG_SIZE});
        decipher.setAAD(Buffer.from(part, 'utf8'));
        decipher.setAuthTag(data.subarray(-TAG_SIZE));
        try {
          const decoded = decipher.update(data.subarray(IV_SIZE, -TAG_SIZE));
          const final = decipher.final();
          const text = decoder.decode(Buffer.concat([decoded, final], decoded.length + final.length), {stream: true});
          length += text.length;
          if (length > bufferLimits.MAX_STRING_LENGTH) throw new Error(INVALID_TRANSFER);
          fragments.push(text);
        } catch {
          throw new Error(INVALID_TRANSFER);
        }
      }
      if (stored !== device) throw new Error('The Windows sync connection has changed.');
      try {
        fragments.push(decoder.decode());
        const packet = JSON.parse(fragments.join(''));
        const bridge = packet?.bridge === 2;
        const fit = bridge ? bridgeTransfer(packet, item) : validateBackupFit(packet);
        if (!bridge && (fit.id !== item.fitId || String(fit.updated) !== item.revision)) throw new Error(INVALID_TRANSFER);
        received.set(suffix(item), {device, item, bridge});
        if (received.size > 512) received.delete(received.keys().next().value);
        return fit;
      } catch {
        throw new Error(INVALID_TRANSFER);
      }
    } finally {
      key.fill(0);
    }
  }

  function verified(item, device, bridge) {
    const transfer = received.get(suffix(item));
    return transfer?.device === device && transfer.bridge === bridge && transfer.item.wrappedKey === item.wrappedKey &&
      transfer.item.count === item.count;
  }

  async function acknowledgeSyncedFit(value) {
    const item = manifest(value);
    const device = await current();
    if (!device?.connected) throw new Error('The Windows sync connection has changed.');
    const receipt = suffix(item);
    if (!verified(item, device, false)) throw new Error('Receive the fit before acknowledging it.');
    const response = await request(device, 'transfer/' + device.id + '/' + receipt + '/manifest', 'DELETE');
    await abort(response);
    if (!response.ok && response.status !== 404) throw new Error(SYNC_OFFLINE);
    received.delete(receipt);
  }

  const setMainSync = enabled => queue(async () => {
    if (typeof enabled !== 'boolean') throw new TypeError('Choose whether to use this computer as the main PC.');
    const device = await current();
    if (!device?.connected) throw new Error('Connect this PC to the web app first.');
    const response = await request(device, 'main', enabled ? 'PUT' : 'DELETE', enabled ? jsonBody({}) : undefined);
    await abort(response);
    if (!response.ok) throw new Error(SYNC_OFFLINE);
    device.mainChanges = (device.mainChanges || 0) + 1;
    device.main = enabled;
    return info(device);
  });

  async function finishSyncedFit(value, result) {
    const item = manifest(value);
    const device = await current();
    if (!device?.connected || !verified(item, device, true)) throw new Error('Receive the fit before returning a receipt.');
    if (result?.payload && result.payload.fit?.id !== item.fitId) throw new Error(INVALID_TRANSFER);
    const {data, count, outcome, version} = receiptData(result);
    const receipt = suffix(item);
    const route = `result/${device.id}/${receipt}/`;
    const headers = {'X-Fit-Result-Attempt': randomBytes(16).toString('hex')};
    const key = count ? transferKey(device, item) : null;
    try {
      for (let index = 0; index < count; index++) {
        if (stored !== device) throw new Error('The Windows sync connection has changed.');
        const start = index * PART_LIMIT;
        const body = encryptedPart(key, `result/${receipt}/${index}`, data.subarray(start, start + PART_LIMIT));
        const response = await request(device, route + index, 'PUT', {body, headers: {...headers, 'Content-Type': 'application/octet-stream'}});
        await abort(response);
        if (!response.ok) throw new Error(SYNC_OFFLINE);
      }
      if (stored !== device) throw new Error('The Windows sync connection has changed.');
      const response = await request(device, route + 'manifest', 'PUT', jsonBody({outcome, count, version}, headers));
      await abort(response);
      if (!response.ok) throw new Error(SYNC_OFFLINE);
      received.delete(receipt);
    } finally {
      key?.fill(0);
    }
  }

  function publishSyncHead(fitId, head) {
    if (typeof fitId !== 'string' || !RELAY_ID.test(fitId) || typeof head?.version !== 'string' ||
        !HEAD_VERSION.test(head.version) || typeof head.backup !== 'boolean' ||
        (head.deleted !== undefined && typeof head.deleted !== 'boolean')) throw new Error(INVALID_TRANSFER);
    const {version, backup, deleted} = head;
    const target = current().catch(() => null);
    const next = (headWrites.get(fitId) || Promise.resolve()).catch(() => {}).then(async () => {
      const device = await target;
      if (!device?.connected || device !== stored) throw new Error('The Windows sync connection has changed.');
      const response = await request(device, `head/${device.id}/${fitId}`, 'PUT', jsonBody({version, backup, ...(deleted ? {deleted: true} : {})}));
      await abort(response);
      if (!response.ok) throw new Error(SYNC_OFFLINE);
    });
    headWrites.set(fitId, next);
    return next.finally(() => { if (headWrites.get(fitId) === next) headWrites.delete(fitId); });
  }

  return {
    syncInfo: async () => info(await current()),
    connectSync: () => queue(async () => {
      let device = await current();
      if (!device) {
        requireEncryption();
        const {privateKey} = await makeRSA('rsa', {
          modulusLength: 2048,
          privateKeyEncoding: {type: 'pkcs8', format: 'pem'},
          publicKeyEncoding: {type: 'spki', format: 'der'}
        });
        device = pairing(randomBytes(32).toString('hex'), privateKey, false);
        await save(device, false);
        stored = device;
      }
      const link = new URL(STUDIO);
      link.hash = 'connect-windows=' + device.id + '.' + device.publicKey;
      try {
        await openExternal(link.href);
      } catch {
        throw new Error('The web app could not be opened. Try connecting again.');
      }
      return info(device);
    }),
    syncInbox,
    receiveSyncedFit,
    acknowledgeSyncedFit,
    setMainSync,
    finishSyncedFit,
    publishSyncHead,
    disconnectSync: () => queue(async () => {
      const device = await current();
      if (device) {
        const response = await request(device, 'devices', 'DELETE');
        await abort(response);
        if (!response.ok && response.status !== 404) throw new Error(SYNC_OFFLINE);
      }
      await rm(file, {force: true}).catch(() => { throw new Error('The Windows sync key could not be removed.'); });
      stored = null;
      received.clear();
      return info(stored);
    })
  };
}

module.exports = {createNativeSync};
