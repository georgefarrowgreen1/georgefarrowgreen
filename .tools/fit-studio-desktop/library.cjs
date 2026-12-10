'use strict';

const fs = require('node:fs/promises');
const {constants} = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');

const LIMIT_JSON = 4 * 1024 * 1024;
const LIMIT_PHOTO = 12 * 1024 * 1024;
const LIMIT_REPORT = 64 * 1024 * 1024;
const LIMIT_FIT = 96 * 1024 * 1024;
const ID = /^[a-z\d][a-z\d_-]{0,95}$/i;
const FIT_ID = /^[a-z\d][a-z\d_-]{0,127}$/i;
const IMAGE_NAME = /\.(jpe?g|png|webp)$/i;
const PDF_NAME = /\.pdf$/i;

const hash = input => createHash('sha256').update(input).digest('hex');
const asObject = value => value && typeof value === 'object' && !Array.isArray(value);
const asArray = value => Array.isArray(value) ? value : [];
const asText = value => typeof value === 'string' ? value : '';
const isId = value => typeof value === 'string' && ID.test(value);
const isFitId = value => typeof value === 'string' && FIT_ID.test(value);
const isScalar = value => value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value);
const nameKey = name => name.normalize('NFC').toLowerCase();
const fileName = name => typeof name === 'string' && name.length > 0 && !/[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(name);

function imageType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}

function inlineImage(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(LIMIT_PHOTO / 3) * 4 + 32) return '';
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z\d+/]+={0,2})$/i.exec(value);
  if (!match) return '';
  const bytes = Buffer.from(match[2], 'base64');
  return bytes.length <= LIMIT_PHOTO && imageType(bytes) === match[1].toLowerCase() ? value : '';
}

function normalizeFit(raw, inlinePhotos) {
  if (!asObject(raw) || !isFitId(raw.id) || !asObject(raw.v) || !['std', 'full', 'tt'].includes(raw.fit)) {
    throw new Error('The fit has an invalid format.');
  }

  const values = Object.entries(raw.v).filter(([key, value]) => /^[a-z][a-z\d_]*$/i.test(key) &&
    !Object.hasOwn(Object.prototype, key) && (isScalar(value) || (Array.isArray(value) && value.every(isScalar))));
  const v = Object.fromEntries(values);
  for (const key of ['first', 'last', 'email', 'bike', 'date', 'fitter']) {
    if (key in v) v[key] = asText(v[key]);
  }

  const seen = new Set();
  const photos = [];
  for (const photo of asArray(raw.photos)) {
    if (!asObject(photo) || !isId(photo.id) || seen.has(photo.id)) continue;
    seen.add(photo.id);
    const marks = asArray(photo.marks).flatMap(mark => {
      const points = asArray(mark?.p);
      return points.length && points.length <= 3 && points.every(point => Array.isArray(point) && point.length === 2 &&
        point.every(value => Number.isFinite(value) && value >= 0 && value <= 1)) ? [{p: points}] : [];
    });
    photos.push({
      id: photo.id,
      tag: asText(photo.tag) || 'Other',
      cap: asText(photo.cap),
      inc: photo.inc !== false,
      w: Number.isFinite(photo.w) && photo.w > 0 ? photo.w : 1,
      h: Number.isFinite(photo.h) && photo.h > 0 ? photo.h : 1,
      marks,
      src: inlinePhotos ? inlineImage(photo.src) : ''
    });
  }

  const date = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const fit = {
    id: raw.id,
    fit: raw.fit,
    created: date(raw.created),
    updated: date(raw.updated),
    step: Number.isInteger(raw.step) && raw.step >= 0 && raw.step <= 6 ? raw.step : 0,
    v,
    pain: Object.fromEntries(Object.entries(asObject(raw.pain) ? raw.pain : {}).filter(([key, value]) => isId(key) && (value === 1 || value === 2))),
    photos,
    products: asArray(raw.products).filter(asObject).map(({n, p}) => ({n: asText(n), p: isScalar(p) && p != null ? String(p) : ''})),
    stretches: Array.isArray(raw.stretches) ? raw.stretches.filter(value => typeof value === 'string') : null
  };
  if (isFitId(raw.follow?.of)) fit.follow = {of: raw.follow.of, date: asText(raw.follow.date), fitter: asText(raw.follow.fitter)};
  for (const key of ['histUsed', 'histNo']) if (isId(raw[key])) fit[key] = raw[key];
  return fit;
}

function validateBackupFit(raw) {
  return normalizeFit(raw, true);
}

async function realDirectory(dir) {
  const st = await fs.lstat(dir);
  if (!st.isDirectory()) return false;
  return path.relative(dir, await fs.realpath(dir)) === '';
}

async function selectedFolder(folder) {
  try {
    const root = await fs.realpath(folder);
    if (await realDirectory(root)) return root;
  } catch {
    // The mirrored drive may be disconnected while the studio is in the tray.
  }
  throw new Error('The selected web fits folder is unavailable.');
}

async function describeFile(dir, name) {
  if (!fileName(name)) return null;
  const location = path.join(dir, name);
  try {
    const st = await fs.lstat(location);
    if (!st.isFile() || path.relative(location, await fs.realpath(location)) !== '') return null;
    return {name, location, size: st.size, mtime: st.mtimeMs, ctime: st.ctimeMs, inode: st.ino};
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function describeFit(root, key) {
  if (!fileName(key)) return null;
  const dir = path.join(root, key);
  if (!(await realDirectory(dir))) return null;
  const names = await fs.readdir(dir);
  const metadata = await describeFile(dir, names.find(name => nameKey(name) === 'fit.json'));
  if (!metadata) return null;

  const photos = path.join(dir, names.find(name => nameKey(name) === 'photos') || 'photos');
  const photoNames = await realDirectory(photos).then(ok => ok ? fs.readdir(photos) : [], error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const matching = async (parent, list, pattern) => (await Promise.all(list.filter(name => pattern.test(name))
    .sort().map(name => describeFile(parent, name)))).filter(Boolean);
  const images = await matching(photos, photoNames, IMAGE_NAME);
  const reports = await matching(dir, names, PDF_NAME);
  const stamp = hash(JSON.stringify([metadata, ...images, ...reports].map(({name, size, mtime, ctime, inode}) => [name, size, mtime, ctime, inode])));
  reports.sort((a, b) => b.mtime - a.mtime);
  return {metadata, images, report: reports[0], stamp};
}

async function scanLibrary(folder) {
  const root = await selectedFolder(folder);
  const names = await fs.readdir(root, {withFileTypes: true}).catch(() => {
    throw new Error('The selected web fits folder is unavailable.');
  });
  const directories = names.filter(entry => entry.isDirectory());
  const entries = [];
  let skipped = 0;
  for (const {name} of directories) {
    try {
      const fit = await describeFit(root, name);
      if (fit) entries.push({key: name, stamp: fit.stamp});
      else skipped++;
    } catch {
      skipped++;
    }
  }
  return {entries, skipped};
}

async function copyFile(asset, limit) {
  if (!asset || asset.size < 1 || asset.size > limit) throw new Error('The fit attachment is unavailable or too large.');
  // Compare the selected file again after opening so a changing mirror is retried.
  const file = await fs.open(asset.location, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
  try {
    const st = await file.stat();
    if (!st.isFile() || st.size !== asset.size || st.mtimeMs !== asset.mtime || st.ino !== asset.inode ||
        path.relative(asset.location, await fs.realpath(asset.location)) !== '') throw new Error('The fit changed during the scan.');
    const buffer = Buffer.alloc(asset.size);
    let offset = 0;
    while (offset < buffer.length) {
      const {bytesRead} = await file.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) throw new Error('The fit changed during the scan.');
      offset += bytesRead;
    }
    return buffer;
  } finally {
    await file.close();
  }
}

function matchPhotos(photos, images) {
  const match = new Map();
  const available = new Set(images);
  const fileId = file => /\[([a-z\d_-]+)\](?:\s*\(\d+\))?$/i.exec(file.name.replace(IMAGE_NAME, ''))?.[1];
  for (const photo of photos) {
    const candidates = [...available].filter(file => fileId(file) === photo.id);
    if (candidates.length !== 1) continue;
    match.set(photo.id, candidates[0]);
    available.delete(candidates[0]);
  }

  // Old Drive filenames use just the tag. Versions with the same tag can
  // share that name. Keep the JPEGs without assigning someone else's angles.
  const legacyTag = tag => nameKey(tag).replace(/^(before|after) · side$/, '$1 · right side');
  const tags = new Map();
  for (const photo of photos.filter(p => !match.has(p.id))) {
    const tag = legacyTag(photo.tag);
    const group = tags.get(tag) || [];
    group.push(photo);
    tags.set(tag, group);
  }
  for (const [tag, group] of tags) {
    const candidates = [...available].filter(file => !fileId(file) &&
      legacyTag(file.name.replace(IMAGE_NAME, '').replace(/\s*\(\d+\)$/, '')) === tag);
    if (group.length === 1 && candidates.length === 1) {
      match.set(group[0].id, candidates[0]);
      available.delete(candidates[0]);
    }
  }
  // Older photos can also keep a previous filename when their tag is edited.
  const ids = new Set(photos.map(photo => photo.id));
  const unpaired = match.size === photos.length ? [] : [...available].filter(file => {
    const id = fileId(file);
    return !id || ids.has(id);
  });
  return {match, unpaired};
}

async function snapshotAt(root, key, stamp) {
  const snapshot = await describeFit(root, key).catch(() => null);
  if (!snapshot || snapshot.stamp !== stamp) throw new Error('The fit changed during the scan. Try again after Drive has synced.');
  return snapshot;
}

async function readLibraryFit(folder, key, stamp) {
  const root = await selectedFolder(folder);
  const snapshot = await snapshotAt(root, key, stamp);
  let raw;
  try {
    const utf8 = (await copyFile(snapshot.metadata, LIMIT_JSON)).toString('utf8').replace(/^\uFEFF/, '');
    raw = JSON.parse(utf8);
  } catch {
    throw new Error('The fit data could not be read. Check the Drive copy.');
  }
  const fit = normalizeFit(raw, false);
  const {match, unpaired} = matchPhotos(fit.photos, snapshot.images);
  let remaining = LIMIT_FIT;
  let missing = 0;
  let report = null;

  if (snapshot.report) {
    try {
      const bytes = await copyFile(snapshot.report, LIMIT_REPORT);
      if (bytes.toString('ascii', 0, 5) !== '%PDF-') throw new Error('Invalid PDF');
      report = {name: snapshot.report.name, bytes};
      remaining -= bytes.length;
    } catch {
      missing++;
    }
  }

  async function picture(asset) {
    try {
      const bytes = await copyFile(asset, Math.min(remaining, LIMIT_PHOTO));
      const type = imageType(bytes);
      if (!type) return '';
      remaining -= bytes.length;
      return `data:${type};base64,${bytes.toString('base64')}`;
    } catch {
      return '';
    }
  }

  for (const photo of fit.photos) {
    photo.src = await picture(match.get(photo.id));
    if (!photo.src) missing++;
  }
  for (const asset of unpaired) {
    const src = await picture(asset);
    if (src) fit.photos.push({id: 'drive-' + hash(asset.name).slice(0, 20), tag: 'Other', cap: asset.name,
      inc: false, w: 1, h: 1, marks: [], src});
  }

  await snapshotAt(root, key, stamp);
  return {fit, report, missing};
}

module.exports = {scanLibrary, readLibraryFit, validateBackupFit};
