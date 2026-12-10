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
const accessMarker = 'Precision Fit Studio Windows updater\n';
const accessKey = credential => `update-access/${createHash('sha256').update(credential).digest('hex')}`;
const validCredential = credential => typeof credential === 'string' && /^[0-9a-f]{64}$/.test(credential);
const latest = 'latest.json';
const installer = version => `Precision-Fit-Studio-Setup-${version}-x64.exe`;
const fileType = 'application/octet-stream';
const jsonType = 'application/json';
const liveFeed = 'https://fitting.georgefarrowgreen.com/api/windows-update/';
const workerFeed = 'https://gfg.georgefarrowgreen.workers.dev/fitting/api/windows-update/';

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

async function readManifest(store, key, file, expected) {
  if (!await store.get(key, file)) return null;
  return validateManifest(JSON.parse(await readFile(file, 'utf8')), key, expected);
}

async function verifyObject(store, key, file, expected) {
  if (!await store.get(key, file)) throw new Error(`Windows release object ${key} is missing.`);
  const actual = await fingerprint(file);
  if (actual.sha512 !== expected.sha512 || actual.size !== expected.size) {
    throw new Error(`Stored Windows release object ${key} did not match the expected bytes.`);
  }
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
      const label = key.startsWith('update-access/') ? 'access marker' : key;
      throw new Error(`Could not ${action === 'get' ? 'read' : 'upload'} Windows release object ${label}${status ? ` (HTTP ${status})` : ''}.`);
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
  const request = (base, file, headers) => send(base + file, {
    headers: { Authorization: `Bearer ${credential}`, ...headers },
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15_000)
  });

  async function check(base) {
    const feed = await request(base, 'latest.yml');
    if (feed.status !== 200) {
      await feed.body?.cancel();
      return { problem: `the manifest returned HTTP ${feed.status}`, forbidden: feed.status === 403 };
    }
    const live = await feed.json().catch(() => null);
    const file = Array.isArray(live?.files) && live.files.length === 1 ? live.files[0] : null;
    if (live?.version !== manifest.version || live.path !== manifest.path || live.sha512 !== manifest.sha512 ||
        live.releaseDate !== manifest.releaseDate || file?.url !== manifest.path || file.sha512 !== manifest.sha512 || file.size !== size) {
      return { problem: 'the live manifest did not match the published release' };
    }

    const range = await request(base, installer(manifest.version), { Range: 'bytes=0-1' });
    if (range.status !== 206 || range.headers.get('content-range') !== `bytes 0-1/${size}`) {
      await range.body?.cancel();
      return { problem: `the installer did not return the requested range (HTTP ${range.status})`, forbidden: range.status === 403 };
    }
    const bytes = Buffer.from(await range.arrayBuffer());
    if (!bytes.equals(Buffer.from('MZ'))) return { problem: 'the installer range did not contain the Windows executable header' };
    return null;
  }

  const probe = base => check(base).catch(() => ({ problem: 'the update endpoint could not be reached' }));
  let base = liveFeed;
  // The Worker and installer publish in separate jobs and can reach production in either order.
  for (let attempt = 1; attempt <= 12; attempt++) {
    let result = await probe(base);
    // The custom domain's bot checks can challenge GitHub runners. The Worker origin has the same private feed.
    if (base === liveFeed && result?.forbidden) {
      base = workerFeed;
      result = await probe(base);
    }
    const origin = new URL(base).origin;
    if (!result) return origin;
    if (attempt === 12) throw new Error(`Could not verify the live Windows update at ${origin} because ${result.problem}.`);
    await wait(12_000);
  }
}

async function extractUpdateCredential(archive, scratch) {
  const sevenZip = join(process.env.ProgramFiles || 'C:\\Program Files', '7-Zip', '7z.exe');
  const appArchive = '$PLUGINSDIR/app-64.7z';
  try {
    await run(sevenZip, ['x', '-bd', '-y', `-o${scratch}`, archive, appArchive], { windowsHide: true });
    const app = join(scratch, appArchive);
    const { stdout } = await run(sevenZip, ['x', '-so', '-bd', app, `resources/${accessFile}`], {
      windowsHide: true, maxBuffer: 4096
    });
    return stdout;
  } catch {
    throw new Error('Could not read the update credential from the verified Windows installer.');
  }
}

export async function verifyPublishedWindowsRelease({
  store, readCredential = extractUpdateCredential, verifyLive = verifyLiveWindowsRelease, log = console.log
}) {
  const scratch = await mkdtemp(join(tmpdir(), 'fit-studio-release-check-'));
  try {
    const manifest = await readManifest(store, latest, join(scratch, latest));
    if (!manifest) throw new Error('Fit Studio has no published automatic Windows update.');
    const archive = join(scratch, manifest.path);
    await verifyObject(store, manifest.path, archive, manifest.files[0]);
    const credential = await readCredential(archive, scratch);
    const marker = join(scratch, 'access-marker');
    if (!validCredential(credential) || !await store.get(accessKey(credential), marker) ||
        await readFile(marker, 'utf8') !== accessMarker) {
      throw new Error('The published Windows update credential did not have a matching private access marker.');
    }
    const origin = await verifyLive({ credential, manifest });
    log(`Verified the published Fit Studio ${manifest.version} installer, access marker and live update range at ${origin}.`);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

export async function publishWindowsRelease({ store, version, buildDirectory, keyDirectory, verifyLive, log = console.log }) {
  versionParts(version);
  const scratch = await mkdtemp(join(tmpdir(), 'fit-studio-release-'));
  try {
    const proof = join(scratch, 'read-back');
    async function upload(key, source, type, expected) {
      await store.put(key, source, type);
      await verifyObject(store, key, proof, expected || await fingerprint(source));
    }

    const current = await readManifest(store, latest, join(scratch, 'current.json'));
    // The pre-updater installer can remain the web fallback while the first release publishes.
    const currentVersion = current?.version || '1.1.0';
    if (compareVersions(version, currentVersion) <= 0) {
      log(`Fit Studio ${currentVersion} is already published. Version ${version} was left alone.`);
      return;
    }

    const manifestPath = join(scratch, 'manifest.json');
    const versionKey = `releases/${version}.json`;
    const staged = await readManifest(store, versionKey, manifestPath, version);
    const name = installer(version);
    let liveCheck;
    if (staged) {
      // A previous attempt verified the access marker before writing this manifest.
      // Resume with its original installer so the embedded credential stays valid.
      await verifyObject(store, name, proof, staged.files[0]);
    } else {
      const credential = await readFile(join(keyDirectory, accessFile), 'utf8');
      const packagedCredential = await readFile(join(buildDirectory, 'win-unpacked', 'resources', accessFile), 'utf8');
      if (!validCredential(credential) || packagedCredential !== credential) {
        throw new Error('The Windows installer did not contain the prepared update credential.');
      }
      const localInstaller = join(buildDirectory, name);
      const { sha512, size } = await fingerprint(localInstaller);
      if (size < 1) throw new Error('The Windows installer is empty.');
      await upload(name, localInstaller, fileType, { sha512, size });

      const marker = join(scratch, 'access-marker');
      await writeFile(marker, accessMarker);
      await upload(accessKey(credential), marker, 'text/plain');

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
      const origin = await verifyLive(liveCheck);
      log(`Verified the live Fit Studio ${version} update manifest and installer range at ${origin}.`);
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const keyDirectory = join(desktop, '.release');
    const command = process.argv[2];
    if (command === 'prepare') await prepareWindowsRelease(keyDirectory);
    else if (command === 'publish' || command === 'verify') {
      if (!process.env.CLOUDFLARE_API_TOKEN) throw new Error('CLOUDFLARE_API_TOKEN is required to access the private Windows release.');
      const store = privateStorage();
      if (command === 'verify') await verifyPublishedWindowsRelease({ store });
      else {
        const { version } = JSON.parse(await readFile(join(desktop, 'package.json'), 'utf8'));
        await publishWindowsRelease({
          store, version, buildDirectory: join(desktop, 'dist'), keyDirectory, verifyLive: verifyLiveWindowsRelease
        });
      }
    } else throw new Error('Choose prepare, publish or verify for the Windows release.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
