'use strict';

const { randomBytes } = require('node:crypto');
const { readFile, rename, rm, writeFile } = require('node:fs/promises');

const SESSION_URL = 'https://fitting.georgefarrowgreen.com/api/windows-session';
const TOKEN = /^[A-Za-z0-9_.-]{1,512}$/;
const UNAVAILABLE = 'Fit Studio could not sign in. Check your connection and try again.';

function validSession(value) {
  return typeof value?.name === 'string' && value.name.trim().length > 0 && value.name.length <= 64 &&
    typeof value.token === 'string' && TOKEN.test(value.token) &&
    Number.isSafeInteger(value.expiresAt) && value.expiresAt > Date.now();
}

function createWindowsSession({ file, secureStorage, fetch: send = globalThis.fetch }) {
  let stored = null;
  let loaded = false;
  let operations = Promise.resolve();

  function queue(work) {
    const operation = operations.then(work);
    operations = operation.catch(() => {});
    return operation;
  }

  function name() {
    return stored && stored.expiresAt > Date.now() ? stored.name : null;
  }

  async function revoke() {
    stored = null;
    await rm(file, { force: true }).catch(() => {});
    return null;
  }

  async function load() {
    if (loaded || !secureStorage.isAvailable()) return;
    const sealed = await readFile(file).catch(() => null);
    loaded = true;
    if (!sealed) return;
    try {
      const value = JSON.parse(secureStorage.decrypt(sealed));
      if (validSession(value)) {
        stored = { name: value.name, token: value.token, expiresAt: value.expiresAt };
        return;
      }
    } catch {
      // A changed Windows profile can invalidate the encryption key.
    }
    await revoke();
  }

  async function save(value) {
    if (!secureStorage.isAvailable()) throw new Error('Windows secure storage is unavailable.');
    const temp = `${file}.${randomBytes(8).toString('hex')}.tmp`;
    try {
      await writeFile(temp, secureStorage.encrypt(JSON.stringify(value)), { mode: 0o600 });
      await rename(temp, file);
    } finally {
      await rm(temp, { force: true }).catch(() => {});
    }
  }

  async function request(method, headers, body) {
    try {
      return await send(SESSION_URL, {
        method, headers, ...(body ? { body } : {}),
        credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: AbortSignal.timeout(method === 'GET' ? 5_000 : 15_000)
      });
    } catch {
      return null;
    }
  }

  const discardResponse = response => response?.body?.cancel().catch(() => {});

  function revalidate() {
    return queue(async () => {
      await load();
      if (!stored) return null;
      if (!name()) return revoke();
      const response = await request('GET', { Authorization: `Bearer ${stored.token}` });
      if (response?.ok) {
        const confirmation = await response.json().catch(error => error instanceof SyntaxError ? null : undefined);
        if (confirmation !== undefined && (confirmation?.name !== stored.name || confirmation?.expiresAt !== stored.expiresAt)) return revoke();
      } else {
        await discardResponse(response);
        if (response?.status === 401 || response?.status === 403) return revoke();
      }
      return name() || revoke();
    });
  }

  function signIn(account, password) {
    const typedName = typeof account === 'string' ? account.trim() : '';
    if (!typedName || typedName.length > 64 || typeof password !== 'string' || !password || password.length > 256) {
      return Promise.resolve({ error: 'Enter your Fit Studio name and password.' });
    }
    return queue(async () => {
      const response = await request('POST', {
        'Content-Type': 'application/json',
        'X-Fit-Studio-Client': 'windows'
      }, JSON.stringify({ name: typedName, password }));
      if (!response?.ok) {
        await discardResponse(response);
        if (response?.status === 401) return { error: 'That name and password don’t match.' };
        if (response?.status === 429) return { error: 'Too many wrong passwords. Try again in 15 minutes.' };
        return { error: UNAVAILABLE };
      }
      const value = await response.json().catch(() => null);
      if (!validSession(value)) return { error: UNAVAILABLE };
      const session = { name: value.name, token: value.token, expiresAt: value.expiresAt };
      try { await save(session); } catch { return { error: 'Windows could not store your Fit Studio sign-in securely.' }; }
      loaded = true;
      stored = session;
      const active = name();
      if (active) return { name: active };
      await revoke();
      return { error: UNAVAILABLE };
    });
  }

  function signOut() {
    return queue(async () => {
      try { await rm(file, { force: true }); } catch { throw new Error('Windows could not remove the Fit Studio sign-in.'); }
      loaded = true;
      stored = null;
    });
  }

  return { name, token: () => name() ? stored.token : null, restore: revalidate, revalidate, signIn, signOut };
}

module.exports = { createWindowsSession };
