'use strict';

const { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } = require('node:crypto');
const { readFile, rename, rm, writeFile } = require('node:fs/promises');
const { promisify } = require('node:util');
const { gzip, gunzip } = require('node:zlib');

const STUDIO = 'https://fitting.georgefarrowgreen.com/api/studio-sync/';
const KEY_PREFIX = 'STUDIO1-';
const KEY_SALT = Buffer.from('Precision Fit Studio Sync v1');
const FIT_ID = /^[A-Za-z0-9_-]{1,128}$/;
const REVISION = /^[a-f0-9]{32}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const TOKEN = /^[A-Za-z0-9_.-]{1,512}$/;
const PART_BYTES = 4 * 1024 * 1024;
const PARTS = 64;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const ARCHIVE_BYTES = PART_BYTES * PARTS;
const META_BYTES = 256 * 1024;
const CURSOR_BYTES = 8192;
const PAGE_SIZE = 100;
const ZIP = promisify(gzip);
const UNZIP = promisify(gunzip);

const studioError = (code, message) => Object.assign(new Error(message), { code: `STUDIO_${code}` });
const integrity = () => studioError('INTEGRITY', 'The Studio Sync backup could not be verified.');
const offline = () => studioError('OFFLINE', 'Studio Sync is waiting for a connection.');
const changed = () => studioError('CONFIG', 'The Studio Sync connection changed.');
const oversized = () => studioError('LIMIT', 'This fit is too large for Studio Sync.');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const close = response => response.body?.cancel().catch(() => {});
const isRole = role => role === 'central' || role === 'workstation';
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const timestamp = value => Number.isSafeInteger(value) && value >= 0;
const isCursor = value => typeof value === 'string' && value.length > 0 && value.length <= CURSOR_BYTES && !/[\u0000-\u0020\u007f]/.test(value);
const isGeneration = value => typeof value === 'string' && (value === 'empty' || REVISION.test(value));
const fitRoute = id => `fits/${id}`;
const revisionRoute = (id, revision) => `${fitRoute(id)}/revisions/${revision}`;

function identity(role, recoveryKey) {
  if (!isRole(role) || typeof recoveryKey !== 'string' || !/^STUDIO1-[A-Za-z0-9_-]{43}$/.test(recoveryKey)) return null;
  const encoded = recoveryKey.slice(KEY_PREFIX.length);
  const raw = Buffer.from(encoded, 'base64url');
  try {
    if (raw.length !== 32 || raw.toString('base64url') !== encoded) return null;
    const derive = usage => Buffer.from(hkdfSync('sha256', raw, KEY_SALT, Buffer.from(usage), 32));
    const access = derive('relay access').toString('hex');
    return { role, recoveryKey, access, workspace: digest(access), encryption: derive('encrypted fit payload') };
  } finally {
    raw.fill(0);
  }
}

function endpoint(value) {
  const url = new URL(value || STUDIO);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) ||
      url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/')) {
    throw new TypeError('Invalid Studio Sync service address.');
  }
  return url;
}

function manifest(value, expected) {
  if (!isRecord(value) || typeof value.revision !== 'string' || !REVISION.test(value.revision) ||
      (expected && value.revision !== expected) || value.parent === value.revision ||
      (value.parent !== null && (typeof value.parent !== 'string' || !REVISION.test(value.parent))) ||
      !Array.isArray(value.parts) || value.parts.length < 1 || value.parts.length > PARTS ||
      value.parts.some(part => typeof part !== 'string' || !SHA256.test(part)) || !timestamp(value.at)) throw integrity();
  return { revision: value.revision, parent: value.parent, parts: value.parts, at: value.at };
}

function checkId(id) {
  if (typeof id !== 'string' || !FIT_ID.test(id)) throw studioError('REJECTED', 'Choose a valid fit for Studio Sync.');
}

function checkRevision(revision) {
  if (typeof revision !== 'string' || !REVISION.test(revision)) throw studioError('REJECTED', 'Choose a valid Studio Sync revision.');
}

async function bytes(response, maximum) {
  if (!response.body || Number(response.headers.get('content-length')) > maximum) {
    await close(response);
    throw integrity();
  }
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > maximum) throw integrity();
      chunks.push(chunk);
    }
  } catch (error) {
    if (error?.code === 'STUDIO_INTEGRITY') throw error;
    throw offline();
  }
  return Buffer.concat(chunks, size);
}

async function json(response) {
  const body = await bytes(response, META_BYTES);
  try { return JSON.parse(body.toString('utf8')); } catch { throw integrity(); }
}

function additionalData(id, revision, index) {
  return Buffer.from(`studio-sync/v1/${id}/${revision}/${index}`);
}

function encryptPart(key, id, revision, index, data) {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(additionalData(id, revision, index));
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, encrypted, cipher.getAuthTag()]);
}

function decryptPart(key, id, revision, index, encrypted, expected) {
  if (encrypted.length <= IV_BYTES + TAG_BYTES || digest(encrypted) !== expected) throw integrity();
  try {
    const cipher = createDecipheriv('aes-256-gcm', key, encrypted.subarray(0, IV_BYTES));
    cipher.setAAD(additionalData(id, revision, index));
    cipher.setAuthTag(encrypted.subarray(-TAG_BYTES));
    return Buffer.concat([cipher.update(encrypted.subarray(IV_BYTES, -TAG_BYTES)), cipher.final()]);
  } catch { throw integrity(); }
}

async function pack(payload) {
  if (!isRecord(payload)) throw studioError('REJECTED', 'This fit could not be prepared for Studio Sync.');
  let encoded;
  try { encoded = JSON.stringify(payload); } catch { throw studioError('REJECTED', 'This fit could not be prepared for Studio Sync.'); }
  if (typeof encoded !== 'string' || Buffer.byteLength(encoded) > ARCHIVE_BYTES) throw oversized();
  try { return await ZIP(encoded, { maxOutputLength: ARCHIVE_BYTES }); } catch { throw oversized(); }
}

async function unpack(parts) {
  try {
    const decoded = await UNZIP(Buffer.concat(parts), { maxOutputLength: ARCHIVE_BYTES });
    const payload = JSON.parse(decoded.toString('utf8'));
    if (isRecord(payload)) return payload;
  } catch { /* Invalid or too large to restore. */ }
  throw integrity();
}

function createStudioRelay({ file, secureStorage, fetch: send = globalThis.fetch, sessionToken, baseURL }) {
  const base = endpoint(baseURL);
  let stored;
  let loading;
  let settings = Promise.resolve();

  function queue(work) {
    const next = settings.then(work);
    settings = next.catch(() => {});
    return next;
  }

  function requireStorage() {
    if (!secureStorage.isAvailable()) throw studioError('CONFIG', 'Windows secure storage is unavailable.');
  }

  async function restore() {
    const sealed = await readFile(file).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw studioError('CONFIG', 'The Studio Sync setting could not be opened.');
    });
    if (!sealed) return null;
    requireStorage();
    try {
      const value = JSON.parse(secureStorage.decrypt(sealed));
      return identity(value.role, value.recoveryKey);
    } catch { return null; }
  }

  async function current() {
    if (stored !== undefined) return stored;
    loading ||= restore().finally(() => { loading = undefined; });
    const value = await loading;
    if (stored === undefined) stored = value;
    return stored;
  }

  async function save(config) {
    requireStorage();
    const temp = `${file}.${randomBytes(8).toString('hex')}.tmp`;
    try {
      const sealed = secureStorage.encrypt(JSON.stringify({ role: config.role, recoveryKey: config.recoveryKey }));
      await writeFile(temp, sealed, { mode: 0o600 });
      await rename(temp, file);
    } catch {
      throw studioError('CONFIG', 'Windows could not save the Studio Sync setting securely.');
    } finally {
      await rm(temp, { force: true }).catch(() => {});
    }
  }

  const details = config => ({ role: config?.role ?? null, workspace: config?.workspace ?? null });

  async function configured() {
    const value = await current();
    if (!value) throw studioError('CONFIG', 'Connect this PC to Studio Sync first.');
    return value;
  }

  async function bearer() {
    const token = await Promise.resolve().then(sessionToken).catch(() => null);
    if (typeof token !== 'string' || !TOKEN.test(token)) throw studioError('AUTH', 'Sign in to Fit Studio to use Studio Sync.');
    return token;
  }

  async function request(config, path, { method = 'GET', body, type, joining = false, allowed = [] } = {}) {
    if (!joining && stored !== config) throw changed();
    const token = await bearer();
    if (!joining && stored !== config) throw changed();
    const headers = { Authorization: `Bearer ${token}`, 'X-Fit-Studio-Key': config.access };
    if (type) headers['Content-Type'] = type;
    let response;
    try {
      response = await send(new URL(path, base).href, {
        method, headers, body, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20_000)
      });
    } catch { throw offline(); }
    if (!joining && stored !== config) {
      await close(response);
      throw changed();
    }
    if (response.ok || allowed.includes(response.status)) return response;
    await close(response);
    if (response.status === 401 || response.status === 403) throw studioError('AUTH', 'Sign in to Fit Studio to use Studio Sync.');
    if (response.status === 413) throw oversized();
    if (response.status === 408 || response.status === 429 || response.status >= 500) throw offline();
    if (response.status === 404 || response.status === 422) throw integrity();
    throw studioError('REJECTED', 'Studio Sync could not accept this change.');
  }

  function enable(role, input) {
    return queue(async () => {
      if (!isRole(role)) throw studioError('CONFIG', 'Choose a Studio Sync role.');
      if (input != null && typeof input !== 'string') throw studioError('CONFIG', 'Enter a valid Studio Sync recovery key.');
      const previous = await current();
      const key = typeof input === 'string' ? input.trim() : '';
      const joining = !key && role === 'central' && !previous;
      const recoveryKey = joining ? KEY_PREFIX + randomBytes(32).toString('base64url') : key || previous?.recoveryKey;
      const config = identity(role, recoveryKey);
      if (!config) throw studioError('CONFIG', 'Enter a valid Studio Sync recovery key.');
      if (previous && previous.workspace !== config.workspace) {
        throw studioError('CONFIG', 'Disconnect this PC before connecting it to a different Studio Sync workspace.');
      }
      requireStorage();
      if (joining) {
        await close(await request(config, 'library', { method: 'PUT', body: '{}', type: 'application/json', joining: true }));
      }
      const marker = await request(config, 'library', { joining: true, allowed: [404] });
      if (marker.status === 404) {
        await close(marker);
        throw studioError('CONFIG', 'No Studio Sync workspace matches this recovery key.');
      }
      if (!timestamp((await json(marker))?.createdAt)) throw integrity();
      await save(config);
      stored = config;
      return details(config);
    });
  }

  function disconnect() {
    return queue(async () => {
      try { await rm(file, { force: true }); } catch { throw studioError('CONFIG', 'Windows could not remove the Studio Sync setting.'); }
      stored = null;
      return details(null);
    });
  }

  async function recoveryKey() {
    const config = await current();
    if (!config) return null;
    await bearer();
    if (stored !== config) throw changed();
    return config.recoveryKey;
  }

  async function list(cursor, generation) {
    if (cursor != null && !isCursor(cursor)) throw studioError('REJECTED', 'This Studio Sync page is unavailable.');
    if (generation != null && !isGeneration(generation)) throw studioError('REJECTED', 'This Studio Sync check is unavailable.');
    const query = new URLSearchParams();
    if (cursor != null) query.set('cursor', cursor);
    if (generation !== undefined) query.set('generation', generation ?? '');
    const config = await configured();
    const value = await json(await request(config, query.size ? `fits?${query}` : 'fits'));
    if (stored !== config) throw changed();
    if (value?.unchanged === true) {
      if (cursor != null || !isGeneration(generation) || value.generation !== generation) throw integrity();
      return { unchanged:true, generation };
    }
    if (!Array.isArray(value?.items) || value.items.length > PAGE_SIZE || (value.cursor != null && !isCursor(value.cursor))) throw integrity();
    const items = value.items.map(item => {
      if (typeof item?.id !== 'string' || !FIT_ID.test(item.id) || typeof item.revision !== 'string' ||
          !REVISION.test(item.revision) || !timestamp(item.at)) throw integrity();
      return { id: item.id, revision: item.revision, at: item.at };
    });
    const page = { items, cursor: value.cursor ?? null };
    for (const field of ['startGeneration', 'endGeneration']) {
      if (!Object.hasOwn(value, field)) continue;
      if (value[field] !== null && !isGeneration(value[field])) throw integrity();
      page[field] = value[field];
    }
    return page;
  }

  async function currentHead(config, id) {
    const response = await request(config, `${fitRoute(id)}/head`, { allowed: [404] });
    if (response.status === 404) {
      await close(response);
      return null;
    }
    const head = manifest(await json(response));
    if (stored !== config) throw changed();
    return head;
  }

  async function head(id) {
    checkId(id);
    return currentHead(await configured(), id);
  }

  async function archived(config, id, revision) {
    return manifest(await json(await request(config, revisionRoute(id, revision))), revision);
  }

  async function readBackup(config, id, revision, expected) {
    const meta = await archived(config, id, revision);
    if (expected && (expected.parent !== meta.parent || expected.parts.length !== meta.parts.length ||
        expected.parts.some((part, index) => part !== meta.parts[index]))) throw integrity();
    const parts = [];
    for (const [index, checksum] of meta.parts.entries()) {
      const response = await request(config, `${revisionRoute(id, revision)}/${index}`);
      const cipher = await bytes(response, PART_BYTES + IV_BYTES + TAG_BYTES);
      parts.push(decryptPart(config.encryption, id, revision, index, cipher, checksum));
    }
    const payload = await unpack(parts);
    if (stored !== config) throw changed();
    return { payload, revision, parent: meta.parent, at: meta.at };
  }

  async function read(id, revision) {
    checkId(id);
    checkRevision(revision);
    return readBackup(await configured(), id, revision);
  }

  async function commit(id, parent, payload) {
    checkId(id);
    if (parent !== null) checkRevision(parent);
    const config = await configured();
    const archive = await pack(payload);
    const revision = randomBytes(16).toString('hex');
    const parts = [];
    for (let offset = 0; offset < archive.length; offset += PART_BYTES) {
      const part = archive.subarray(offset, offset + PART_BYTES);
      const encrypted = encryptPart(config.encryption, id, revision, parts.length, part);
      const response = await request(config, `${revisionRoute(id, revision)}/${parts.length}`, {
        method: 'PUT', body: encrypted, type: 'application/octet-stream'
      });
      await close(response);
      parts.push(digest(encrypted));
    }
    const expected = { revision, parent, parts };
    let response;
    try {
      response = await request(config, `${fitRoute(id)}/head`, {
        method: 'PUT', body: JSON.stringify(expected), type: 'application/json', allowed: [409]
      });
    } catch (error) {
      if (error?.code !== 'STUDIO_OFFLINE') throw error;
      // A staged archive can exist before the compare-and-swap publishes it. Require proof that the head moved.
      const confirmed = await currentHead(config, id);
      if (confirmed?.revision !== revision) throw error;
      return readBackup(config, id, revision, expected);
    }
    await close(response);
    if (response.status === 409) return null;
    return readBackup(config, id, revision, expected);
  }

  async function history(id, revision, limit = 20) {
    checkId(id);
    if (revision != null) checkRevision(revision);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw studioError('LIMIT', 'Choose between 1 and 100 Studio Sync revisions.');
    const config = await configured();
    let next = revision ?? (await currentHead(config, id))?.revision;
    const revisions = [];
    const visited = new Set();
    while (next && revisions.length < limit) {
      if (visited.has(next)) throw integrity();
      visited.add(next);
      const record = await archived(config, id, next);
      revisions.push(record);
      next = record.parent;
    }
    if (stored !== config) throw changed();
    return revisions;
  }

  return { info: async () => details(await current()), enable, disconnect, recoveryKey, list, head, read, commit, history };
}

module.exports = { createStudioRelay };
