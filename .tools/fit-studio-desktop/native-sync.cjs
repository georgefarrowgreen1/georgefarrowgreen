'use strict';

const {constants: bufferLimits} = require('node:buffer');
const {
  constants: cryptoConstants, createDecipheriv, createHash, createPrivateKey, createPublicKey, generateKeyPair,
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
const SYNC_OFFLINE = 'The web sync service is unavailable. Try again when this PC is online.';
const INVALID_TRANSFER = 'The synced fit could not be verified.';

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

  const info = device => device ? {status: device.connected ? 'connected' : 'pending', code: device.id.slice(0, 8).toUpperCase()} :
    {status: 'disconnected'};

  function request(device, route, method = 'GET') {
    const url = new URL(route, API);
    return send(url.href, {
      method, headers: {Authorization: 'Bearer ' + device.secret},
      credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20_000)
    }).catch(() => { throw new Error(SYNC_OFFLINE); });
  }

  async function setConnected(device, connected) {
    return queue(async () => {
      if (stored !== device) return false;
      if (device.connected !== connected) {
        await save(device, connected);
        device.connected = connected;
        if (!connected) received.clear();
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
        (packet.cursor != null && (typeof packet.cursor !== 'string' || !packet.cursor.length || packet.cursor.length > CURSOR_LIMIT))) {
      throw new Error(INVALID_TRANSFER);
    }
    if (!await setConnected(device, true)) return {...info(stored), items: []};
    const result = {...info(device), items: packet.items.map(manifest)};
    if (packet.cursor) result.cursor = packet.cursor;
    return result;
  }

  async function receiveSyncedFit(value) {
    const item = manifest(value);
    const device = await current();
    if (!device?.connected) throw new Error('Approve this PC in the web app to sync fits.');
    let key;
    try {
      key = privateDecrypt({
        key: device.key, padding: cryptoConstants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256'
      }, Buffer.from(item.wrappedKey, 'base64url'));
      if (key.length !== 32) throw new Error(INVALID_TRANSFER);
    } catch {
      key?.fill(0);
      throw new Error(INVALID_TRANSFER);
    }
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
        const fit = validateBackupFit(JSON.parse(fragments.join('')));
        if (fit.id !== item.fitId || String(fit.updated) !== item.revision) throw new Error(INVALID_TRANSFER);
        received.set(suffix(item), device);
        if (received.size > 512) received.delete(received.keys().next().value);
        return fit;
      } catch {
        throw new Error(INVALID_TRANSFER);
      }
    } finally {
      key.fill(0);
    }
  }

  async function acknowledgeSyncedFit(value) {
    const item = manifest(value);
    const device = await current();
    if (!device?.connected) throw new Error('The Windows sync connection has changed.');
    const receipt = suffix(item);
    if (received.get(receipt) !== device) throw new Error('Receive the fit before acknowledging it.');
    const response = await request(device, 'transfer/' + device.id + '/' + receipt + '/manifest', 'DELETE');
    await abort(response);
    if (!response.ok && response.status !== 404) throw new Error(SYNC_OFFLINE);
    received.delete(receipt);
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
