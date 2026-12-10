import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { FILES_BUCKET } from '../workers/prepare-files-storage.mjs';

const run = promisify(execFile);
const desktop = fileURLToPath(new URL('./', import.meta.url));
const wrangler = fileURLToPath(new URL('../tests/node_modules/wrangler/bin/wrangler.js', import.meta.url));
const repository = fileURLToPath(new URL('../../', import.meta.url));
const accessFile = 'windows-update-key';
const latest = 'latest.json';
const installer = version => `Precision-Fit-Studio-Setup-${version}-x64.exe`;
const fileType = 'application/octet-stream';
const jsonType = 'application/json';
const liveFeed = 'https://fitting.georgefarrowgreen.com/api/windows-update/';

function versionParts(version) {
  if (typeof version !== 'string' || !/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/.test(version)) {
    throw new Error('The Windows release requires a stable three-part version.');
  }
  return version.split('.').map(Number);
}

function compareVersions(first, second) {
  const a = versionParts(first), b = versionParts(second);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

async function fingerprint(file) {
  const hash = createHash('sha512');
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return { sha512: hash.digest('base64'), size: (await stat(file)).size };
}

function validateManifest(manifest, key, version) {
  const number = manifest?.version;
  versionParts(number);
  const file = manifest.files?.[0];
  const digest = typeof file?.sha512 === 'string' ? Buffer.from(file.sha512, 'base64') : null;
  if ((version && number !== version) || !Array.isArray(manifest.files) || manifest.files.length !== 1 ||
      file?.url !== installer(number) || manifest.path !== file.url || manifest.sha512 !== file.sha512 ||
      digest?.length !== 64 || digest.toString('base64') !== file.sha512 ||
      !Number.isSafeInteger(file.size) || file.size < 1 || !Number.isFinite(Date.parse(manifest.releaseDate))) {
    throw new Error(`The stored Windows update manifest ${key} is invalid.`);
  }
  return manifest;
}

function privateStorage() {
  async function object(action, key, file, contentType) {
    const args = [wrangler, 'r2', 'object', action, `${FILES_BUCKET}/fit-studio/windows/${key}`, '--remote', '--file', file];
    if (contentType) args.push('--content-type', contentType);
    try {
      await run(process.execPath, args, { cwd: repository, windowsHide: true });
      return true;
    } catch (error) {
      const output = `${error.stderr || ''}\n${error.stdout || ''}`;
      if (action === 'get' && output.includes('The specified key does not exist.')) return false;
      const status = /Failed to fetch [^\n]+ - (\d{3}):/.exec(output)?.[1];
      throw new Error(`Could not ${action === 'get' ? 'read' : 'upload'} Windows release object ${key}${status ? ` (HTTP ${status})` : ''}.`);
    }
  }
  return { get: (key, file) => object('get', key, file), put: (key, file, type) => object('put', key, file, type) };
}

export async function prepareWindowsRelease(directory) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeFile(join(directory, accessFile), randomBytes(32).toString('hex'), { mode: 0o600 });
}

export async function verifyLiveWindowsRelease({ credential, manifest, send = fetch, wait = delay }) {
  const size = manifest.files[0].size;
  const request = (file, headers) => send(liveFeed + file, {
    headers: { Authorization: `Bearer ${credential}`, ...headers },
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15_000)
  });

  async function check() {
    const feed = await request('latest.yml');
    if (feed.status !== 200) {
      await feed.body?.cancel();
      return `the manifest returned HTTP ${feed.status}`;
    }
    const live = await feed.json().catch(() => null);
    const file = Array.isArray(live?.files) && live.files.length === 1 ? live.files[0] : null;
    if (live?.version !== manifest.version || live.path !== manifest.path || live.sha512 !== manifest.sha512 ||
        live.releaseDate !== manifest.releaseDate || file?.url !== manifest.path || file.sha512 !== manifest.sha512 || file.size !== size) {
      return 'the live manifest did not match the published release';
    }

    const range = await request(installer(manifest.version), { Range: 'bytes=0-1' });
    if (range.status !== 206 || range.headers.get('content-range') !== `bytes 0-1/${size}`) {
      await range.body?.cancel();
      return `the installer did not return the requested range (HTTP ${range.status})`;
    }
    const bytes = Buffer.from(await range.arrayBuffer());
    if (!bytes.equals(Buffer.from('MZ'))) return 'the installer range did not contain the Windows executable header';
    return null;
  }

  // The Worker and installer publish in separate jobs and can reach production in either order.
  for (let attempt = 1; attempt <= 12; attempt++) {
    let problem;
    try { problem = await check(); } catch { problem = 'the update endpoint could not be reached'; }
    if (!problem) return;
    if (attempt === 12) throw new Error(`Could not verify the live Windows update because ${problem}.`);
    await wait(12_000);
  }
}

export async function publishWindowsRelease({ store, version, buildDirectory, keyDirectory, verifyLive, log = console.log }) {
  versionParts(version);
  const scratch = await mkdtemp(join(tmpdir(), 'fit-studio-release-'));
  try {
    const proof = join(scratch, 'read-back');
    const readManifest = async (key, file, expected) => await store.get(key, file)
      ? validateManifest(JSON.parse(await readFile(file, 'utf8')), key, expected) : null;
    async function verify(key, expected) {
      if (!await store.get(key, proof)) throw new Error(`Missing Windows release object ${key} after upload.`);
      const actual = await fingerprint(proof);
      if (actual.sha512 !== expected.sha512 || actual.size !== expected.size) {
        throw new Error(`Stored Windows release object ${key} did not match the expected bytes.`);
      }
    }
    async function upload(key, source, type, expected) {
      await store.put(key, source, type);
      await verify(key, expected || await fingerprint(source));
    }

    const current = await readManifest(latest, join(scratch, 'current.json'));
    // The pre-updater installer can remain the web fallback while the first release publishes.
    const currentVersion = current?.version || '1.1.0';
    if (compareVersions(version, currentVersion) <= 0) {
      log(`Fit Studio ${currentVersion} is already published. Version ${version} was left alone.`);
      return;
    }

    const manifestPath = join(scratch, 'manifest.json');
    const versionKey = `releases/${version}.json`;
    const staged = await readManifest(versionKey, manifestPath, version);
    const name = installer(version);
    let liveCheck;
    if (staged) {
      // A previous attempt verified the access marker before writing this manifest.
      // Resume with its original installer so the embedded credential stays valid.
      await verify(name, staged.files[0]);
    } else {
      const credential = await readFile(join(keyDirectory, accessFile), 'utf8');
      const packagedCredential = await readFile(join(buildDirectory, 'win-unpacked', 'resources', accessFile), 'utf8');
      if (!/^[0-9a-f]{64}$/.test(credential) || packagedCredential !== credential) {
        throw new Error('The Windows installer did not contain the prepared update credential.');
      }
      const localInstaller = join(buildDirectory, name);
      const { sha512, size } = await fingerprint(localInstaller);
      if (size < 1) throw new Error('The Windows installer is empty.');
      await upload(name, localInstaller, fileType, { sha512, size });

      const accessHash = createHash('sha256').update(credential).digest('hex');
      const marker = join(scratch, 'access-marker');
      await writeFile(marker, 'Precision Fit Studio Windows updater\n');
      await upload(`update-access/${accessHash}`, marker, 'text/plain');

      const update = {
        version, files: [{ url: name, sha512, size }], path: name, sha512, releaseDate: new Date().toISOString()
      };
      await writeFile(manifestPath, `${JSON.stringify(update)}\n`);
      await upload(versionKey, manifestPath, jsonType);
      liveCheck = { credential, manifest: update };
    }

    // Pinned releases stay available before the single object that advertises the latest build changes.
    await upload(latest, manifestPath, jsonType);
    log(`Published Fit Studio ${version} and verified the stored installer and update manifests.`);
    if (liveCheck && verifyLive) {
      await verifyLive(liveCheck);
      log(`Verified the live Fit Studio ${version} update manifest and installer range.`);
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const keyDirectory = join(desktop, '.release');
    if (process.argv[2] === 'prepare') await prepareWindowsRelease(keyDirectory);
    else if (process.argv[2] === 'publish') {
      if (!process.env.CLOUDFLARE_API_TOKEN) throw new Error('CLOUDFLARE_API_TOKEN is required to publish the Windows update.');
      const { version } = JSON.parse(await readFile(join(desktop, 'package.json'), 'utf8'));
      await publishWindowsRelease({
        store: privateStorage(), version, buildDirectory: join(desktop, 'dist'), keyDirectory, verifyLive: verifyLiveWindowsRelease
      });
    } else throw new Error('Choose prepare or publish for the Windows release.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
