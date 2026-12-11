'use strict';

const {createHash} = require('node:crypto');
const {isDeepStrictEqual: same} = require('node:util');
const {validateBackupFit} = require('./library.cjs');

const ID = /^[a-z\d][a-z\d_-]{0,95}$/i;
const FIELD = /^[a-z][a-z\d_]*$/i;
const MAX_PHOTO = 12 * 1024 * 1024;
const MAX_REPORT = 64 * 1024 * 1024;
const DELETE_FIELD = '/$deleted';
const LIVE_ASSET = /^(image\/(?:jpeg|png|webp)|application\/pdf):[a-f0-9]{64}$/;
const LIVE_KINDS = new Set(['proposed', 'edit', 'accepted', 'dismissed', 'restored', 'checkpoint']);
const array = value => Array.isArray(value) ? value : [];
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const stamp = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const piece = value => String(value).replaceAll('~', '~0').replaceAll('/', '~1');
const fieldAt = (parent, key) => parent + '/' + piece(key);
const own = (value, key) => value && Object.hasOwn(value, key) ? value[key] : undefined;
const keys = (...values) => [...new Set(values.flatMap(value => Object.keys(value || {})))].sort();
const copy = value => value === undefined ? undefined : structuredClone(value);
const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const safeKey = key => !Object.hasOwn(Object.prototype, key) && key !== 'prototype';

function livePath(path) {
  if (!Array.isArray(path) || path.some(key => typeof key !== 'string' || !safeKey(key))) return false;
  const [root, id] = path;
  if (path.length === 1) return ['fit', 'products', 'stretches', 'follow', 'desktopReport'].includes(root);
  if (path.length !== 2) return false;
  return root === 'photos' ? /^[a-z\d_-]{1,96}$/i.test(id) : ['v', 'pain'].includes(root) && FIELD.test(id);
}

function liveJSON(value, depth = 0) {
  if (value == null || ['string', 'boolean'].includes(typeof value) || Number.isFinite(value)) return true;
  if (depth >= 12) return false;
  if (Array.isArray(value)) return value.every(item => liveJSON(item, depth + 1));
  return object(value) && [null, Object.prototype].includes(Object.getPrototypeOf(value)) &&
    Object.entries(value).every(([key, item]) => safeKey(key) && liveJSON(item, depth + 1));
}

function checkedJournal(raw) {
  try {
    if (!object(raw) || !nonnegative(raw.revision) || !object(raw.last) ||
        !Array.isArray(raw.history) || !Array.isArray(raw.proposals) || !Array.isArray(raw.assets) ||
        raw.assets.some(id => typeof id !== 'string' || !LIVE_ASSET.test(id)) ||
        !Object.entries(raw.last).every(([path, at]) => livePath(JSON.parse(path)) && nonnegative(at) && at <= raw.revision) ||
        !raw.history.every(entry => object(entry) && typeof entry.id === 'string' && typeof entry.by === 'string' &&
          LIVE_KINDS.has(entry.kind) && nonnegative(entry.at) && nonnegative(entry.revision) && entry.revision <= raw.revision &&
          Array.isArray(entry.changes) && entry.changes.every(change => livePath(change?.path))) ||
        !raw.proposals.every(entry => object(entry) && typeof entry.id === 'string' && typeof entry.author === 'string' &&
          nonnegative(entry.at) && Array.isArray(entry.changes) && entry.changes.every(change => livePath(change?.path))) ||
        !liveJSON(raw)) throw new Error('invalid');
    return JSON.parse(JSON.stringify(raw));
  } catch {
    throw new Error('The Studio Sync fit has an invalid live history.');
  }
}

function liveAssetId(type, bytes) {
  return `${type}:${createHash('sha256').update(bytes).digest('hex')}`;
}

function assetType(bytes) {
  if (bytes.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function liveAssetSource(id, source) {
  const type = id.split(':')[0];
  const prefix = `data:${type};base64,`;
  const limit = type === 'application/pdf' ? MAX_REPORT : MAX_PHOTO;
  if (typeof source !== 'string' || !source.startsWith(prefix) || source.length > prefix.length + Math.ceil(limit / 3) * 4) {
    return false;
  }
  const encoded = source.slice(prefix.length);
  const bytes = Buffer.from(encoded, 'base64');
  return bytes.length <= limit && bytes.toString('base64') === encoded && assetType(bytes) === type && liveAssetId(type, bytes) === id;
}

function retainLiveJournal(raw, snapshot) {
  const journal = checkedJournal(raw.liveFit);
  const missing = new Set(journal.assets);
  const sources = raw.liveAssets ?? {};
  if (!object(sources)) throw new Error('The Studio Sync fit has an invalid history attachment.');

  // Current photo and PDF bytes already travel with the revision. Preserve
  // separate copies only for assets retained solely by the history or a proposal.
  const current = new Set();
  if (missing.size) {
    for (const photo of snapshot.photos) {
      if (!photo.src) continue;
      const separator = photo.src.indexOf(';');
      current.add(liveAssetId(photo.src.slice(5, separator), Buffer.from(photo.src.slice(separator + 8), 'base64')));
    }
    const report = snapshot.desktopReport;
    if (report) {
      const bytes = typeof report.bytes === 'string' ? Buffer.from(report.bytes, 'base64') : Buffer.from(report.bytes);
      current.add(liveAssetId('application/pdf', bytes));
    }
  }
  const retained = {};
  for (const [id, source] of Object.entries(sources)) {
    if (!missing.has(id) || !liveAssetSource(id, source)) throw new Error('The Studio Sync fit has an invalid history attachment.');
    if (!current.has(id)) retained[id] = source;
    missing.delete(id);
  }
  for (const id of current) missing.delete(id);
  if (missing.size) throw new Error('The Studio Sync fit is missing a history attachment.');
  snapshot.liveFit = journal;
  if (Object.keys(retained).length) snapshot.liveAssets = retained;
}

function reportFor(report, binary) {
  const {name, bytes} = report || {};
  if (typeof name !== 'string' || name.length > 255 || !/\.pdf$/i.test(name) ||
      /[<>:"/\\|?*\x00-\x1f]/.test(name)) return undefined;
  let pdf;
  if (typeof bytes === 'string') {
    if (bytes.length > Math.ceil(MAX_REPORT / 3) * 4 || !/^[a-z\d+/]+={0,2}$/i.test(bytes)) return undefined;
    pdf = Buffer.from(bytes, 'base64');
    if (pdf.toString('base64') !== bytes) return undefined;
  } else if (bytes instanceof Uint8Array || bytes instanceof ArrayBuffer) {
    if (bytes.byteLength > MAX_REPORT) return undefined;
    pdf = Buffer.from(bytes);
  } else if (bytes?.type === 'Buffer' && Array.isArray(bytes.data) && bytes.data.length <= MAX_REPORT &&
             bytes.data.every(value => Number.isInteger(value) && value >= 0 && value <= 255)) {
    pdf = Buffer.from(bytes.data);
  }
  if (!pdf || pdf.length > MAX_REPORT || pdf.toString('ascii', 0, 5) !== '%PDF-') return undefined;
  return {name, bytes:binary ? new Uint8Array(pdf) : pdf.toString('base64')};
}

function convertFit(raw, binary) {
  // The backup importer already validates names, photo bytes, coordinates and
  // legacy fit values. Device navigation, cache and Drive pointers stay local.
  const {id, fit, created, v, pain, photos, products, stretches, follow} = validateBackupFit(raw);
  const values = Object.fromEntries(Object.entries(v).map(([key, value]) =>
    [key, Array.isArray(value) ? Array.from(value, item => item ?? null) : value]));
  const snapshot = {
    id, fit, created, v:values, pain,
    photos:photos.map(photo => ({...photo, marks:structuredClone(photo.marks)})),
    products, stretches
  };
  if (follow) snapshot.follow = follow;
  const productRecords = array(raw.products).filter(object);
  snapshot.products.forEach((product, index) => {
    const productId = productRecords[index]?.id;
    if (typeof productId === 'string' && ID.test(productId)) product.id = productId;
  });
  const source = raw.webBridge?.id;
  if (typeof source === 'string' && ID.test(source) && (id === `web-${source}` ||
      source.startsWith('pc_') && source === `pc_${createHash('sha256').update(id).digest('hex')}`)) {
    snapshot.webBridge = {id:source};
  } else if (raw.desktopArchive === true) {
    snapshot.desktopArchive = true;
    // Older archive rows used `updated` for the web source revision. A Studio
    // download gets its own local save time and must keep that source separate.
    snapshot.desktopSourceUpdated = raw.desktopSourceUpdated == null ? stamp(raw.updated) : stamp(raw.desktopSourceUpdated);
  }
  const report = reportFor(raw.desktopReport, binary);
  if (report) snapshot.desktopReport = report;
  if (raw.liveFit != null) retainLiveJournal(raw, snapshot);
  return snapshot;
}

const normalizeStudioFit = record => convertFit(record, false);
const deserializeStudioFit = fit => convertFit(fit, true);

function canonical(value) {
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (object(value)) return '{' + Object.keys(value).sort()
    .map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
}

function conflictId(id, field, local, remote, localAuthor, remoteAuthor) {
  const versions = [[local, localAuthor], [remote, remoteAuthor]].map(canonical).sort();
  return createHash('sha256').update(canonical([id, field, versions])).digest('hex').slice(0, 32);
}

const labels = {
  [DELETE_FIELD]:'Delete fit',
  '/fit':'Fit type',
  '/desktopReport':'Saved PDF',
  '/products':'Recommended products',
  '/follow':'Follow-up'
};

function conflictFor(id, field, local, remote, localAuthor, remoteAuthor) {
  return {
    id:conflictId(id, field, local, remote, localAuthor, remoteAuthor),
    field,
    ...(labels[field] ? {label:labels[field]} : {}),
    local:local === undefined ? null : copy(local),
    remote:remote === undefined ? null : copy(remote),
    ...(local === undefined ? {localMissing:true} : {}),
    ...(remote === undefined ? {remoteMissing:true} : {}),
    localAuthor, remoteAuthor
  };
}

function mergeLeaf(base, local, remote, field, conflict) {
  if (same(local, remote) || same(base, remote)) return copy(local);
  if (same(base, local)) return copy(remote);
  return conflict(field, local, remote);
}

function mergeFields(base, local, remote, field, conflict) {
  return Object.fromEntries(keys(base, local, remote).flatMap(key => {
    const value = mergeLeaf(own(base, key), own(local, key), own(remote, key), fieldAt(field, key), conflict);
    return value === undefined ? [] : [[key, value]];
  }));
}

function mergeStretches(base, local, remote) {
  if (same(local, remote) || same(base, remote)) return copy(local);
  if (same(base, local)) return copy(remote);
  // The old exercise plan is a list of exercise IDs. Merge membership
  // independently and preserve the order of exercises already in the plan.
  const before = new Set(array(base)), here = new Set(array(local)), there = new Set(array(remote));
  return [...new Set([...before, ...[...here, ...there].filter(key => !before.has(key)).sort()])]
    .filter(key => before.has(key) ? here.has(key) && there.has(key) : here.has(key) || there.has(key));
}

function mergeFollow(base, local, remote, conflict) {
  if (!local || !remote || local.of !== remote.of) return mergeLeaf(base, local, remote, '/follow', conflict);
  if (!base || base.of !== local.of) return mergeLeaf(base, local, remote, '/follow', conflict);
  return mergeFields(base, local, remote, '/follow', conflict);
}

function mergePhoto(base, local, remote, field, conflict) {
  if (!local || !remote || (!base && local.src && remote.src && local.src !== remote.src)) {
    return mergeLeaf(base, local, remote, field, conflict);
  }
  // A Drive copy can contain the photo's metadata before its bytes arrive.
  // Omitting those bytes does not remove the photo. Removal drops its ID.
  const lImage = local.src ? {src:local.src, w:local.w, h:local.h} : undefined;
  const rImage = remote.src ? {src:remote.src, w:remote.w, h:remote.h} : undefined;
  const bImage = base?.src ? {src:base.src, w:base.w, h:base.h} : undefined;
  let image;
  if (!lImage || !rImage) image = lImage || rImage || bImage;
  else if (lImage.src === rImage.src) {
    // Rendering can rescale the same image. Use the saved dimensions from the
    // larger copy without creating a staff conflict for renderer metadata.
    image = lImage.w * lImage.h >= rImage.w * rImage.h ? lImage : rImage;
  } else if (lImage.src === bImage?.src) image = rImage;
  else if (rImage.src === bImage?.src) image = lImage;
  else image = conflict(fieldAt(field, '$image'), lImage, rImage);

  const {src:_base, w:_bw, h:_bh, ...baseFields} = base || {};
  const {src:_local, w:_lw, h:_lh, ...localFields} = local;
  const {src:_remote, w:_rw, h:_rh, ...remoteFields} = remote;
  const fields = mergeFields(baseFields, localFields, remoteFields, field, conflict);
  return {...fields, ...(image || {src:'', w:local.w || remote.w || 1, h:local.h || remote.h || 1})};
}

function mergePhotos(base, local, remote, conflict) {
  const before = new Map(base.map(photo => [photo.id, photo]));
  const here = new Map(local.map(photo => [photo.id, photo]));
  const there = new Map(remote.map(photo => [photo.id, photo]));
  const additions = [...new Set([...here.keys(), ...there.keys()].filter(id => !before.has(id)))];
  // Either peer can publish a concurrent merge. Keep an unopposed insertion
  // order and give simultaneous new photos a deterministic place at the end.
  if (additions.some(id => !here.has(id)) && additions.some(id => !there.has(id))) additions.sort();
  return [...before.keys(), ...additions]
    .map(id => mergePhoto(before.get(id), here.get(id), there.get(id), fieldAt('/photos', id), conflict))
    .filter(Boolean);
}

function mergeLiveFits(base, local, remote, conflict) {
  if (!local || !remote) return copy(local || remote || base || null);
  const created = [base?.created, local.created, remote.created].filter(value => stamp(value));
  const v = mergeFields(base?.v, local.v, remote.v, '/v', (field, here, there) => {
    if (field === '/v/sessionEdits') return [...new Set([...array(here), ...array(there)])].sort();
    return conflict(field, here, there);
  });
  const fit = {
    id:local.id,
    fit:mergeLeaf(base?.fit, local.fit, remote.fit, '/fit', conflict),
    created:created.length ? Math.min(...created) : 0,
    v,
    pain:mergeFields(base?.pain, local.pain, remote.pain, '/pain', conflict),
    photos:mergePhotos(array(base?.photos), array(local.photos), array(remote.photos), conflict),
    // Legacy product rows have no stable IDs. Keep their order and present
    // competing list edits for review instead of matching unrelated rows.
    products:mergeLeaf(array(base?.products), array(local.products), array(remote.products), '/products', conflict),
    stretches:mergeStretches(base?.stretches ?? null, local.stretches ?? null, remote.stretches ?? null)
  };
  const follow = mergeFollow(base?.follow, local.follow, remote.follow, conflict);
  if (follow) fit.follow = follow;
  const report = !local.desktopReport || !remote.desktopReport ? local.desktopReport || remote.desktopReport || base?.desktopReport :
    mergeLeaf(base?.desktopReport, local.desktopReport, remote.desktopReport, '/desktopReport', conflict);
  if (report) fit.desktopReport = copy(report);
  return fit;
}

function sameFitContent(left, right) {
  if (!left || !right) return left === right;
  const {created:_leftCreated, desktopSourceUpdated:_leftSource, ...leftContent} = left;
  const {created:_rightCreated, desktopSourceUpdated:_rightSource, ...rightContent} = right;
  return same(leftContent, rightContent);
}

function existingConflicts(base, local, remote) {
  const before = new Set(array(base?.conflicts).map(item => item.id));
  const here = new Map(array(local?.conflicts).map(item => [item.id, item]));
  const there = new Map(array(remote?.conflicts).map(item => [item.id, item]));
  return new Map([...here, ...there].filter(([id]) => !before.has(id) || (here.has(id) && there.has(id))));
}

function pathOf(field) {
  if (typeof field !== 'string' || !field.startsWith('/')) return [];
  return field.slice(1).split('/').map(value => value.replaceAll('~1', '/').replaceAll('~0', '~'));
}

function reviewValue(fit, field) {
  const [root, id, key] = pathOf(field);
  const value = own(fit, root);
  if (root !== 'photos') return id ? own(value, id) : value;
  const photo = array(value).find(item => item.id === id);
  if (!key) return photo;
  if (key !== '$image') return own(photo, key);
  return photo?.src ? {src:photo.src, w:photo.w, h:photo.h} : undefined;
}

function refreshReview(review, id, previous, fit, here, there, localAuthor, remoteAuthor) {
  if (!previous?.fit || !fit || review.field === DELETE_FIELD) return review;
  const before = reviewValue(previous.fit, review.field);
  const after = reviewValue(fit, review.field);
  if (same(before, after)) return review;
  const local = review.localMissing ? undefined : review.local;
  const remote = review.remoteMissing ? undefined : review.remote;
  const actor = same(reviewValue(here.fit, review.field), after) ? localAuthor :
    same(reviewValue(there.fit, review.field), after) ? remoteAuthor : null;
  if (!actor) return review;
  if (same(before, local)) return same(after, remote) ? null :
    conflictFor(id, review.field, after, remote, actor, review.remoteAuthor);
  if (same(before, remote)) return same(after, local) ? null :
    conflictFor(id, review.field, local, after, review.localAuthor, actor);
  return review;
}

function setValue(target, key, value) {
  if (value === undefined) delete target[key];
  else Object.defineProperty(target, key, {value:copy(value), writable:true, configurable:true, enumerable:true});
}

function applyChoice(fit, field, value) {
  const [root, id, key, ...extra] = pathOf(field);
  if (extra.length || !fit) return false;
  if (root === 'photos' && ID.test(id || '')) {
    const index = fit.photos.findIndex(photo => photo.id === id);
    if (!key) {
      if (value === undefined && index >= 0) fit.photos.splice(index, 1);
      else if (value?.id === id && index >= 0) fit.photos[index] = copy(value);
      else if (value?.id === id) fit.photos.push(copy(value));
      else if (value !== undefined) return false;
    } else if (index < 0) return false;
    else if (key === '$image' && object(value)) {
      const photo = fit.photos[index];
      for (const property of ['src', 'w', 'h']) setValue(photo, property, value[property]);
    } else if (['tag', 'cap', 'inc', 'marks'].includes(key)) setValue(fit.photos[index], key, value);
    else return false;
    return true;
  }
  if (!id && ['fit', 'products', 'follow', 'desktopReport'].includes(root)) {
    setValue(fit, root, value);
    return true;
  }
  if (!key && root === 'v' && FIELD.test(id || '') && !Object.hasOwn(Object.prototype, id)) {
    setValue(fit.v, id, value);
    return true;
  }
  if (!key && root === 'pain' && ID.test(id || '')) {
    setValue(fit.pain, id, value);
    return true;
  }
  if (!key && root === 'follow' && fit.follow && ['date', 'fitter'].includes(id)) {
    setValue(fit.follow, id, value);
    return true;
  }
  return false;
}

function fieldsOf(fit) {
  if (!fit) return [];
  return [
    '/fit', '/products', '/stretches', '/follow', '/desktopReport',
    ...Object.keys(fit.v || {}).map(key => fieldAt('/v', key)),
    ...Object.keys(fit.pain || {}).map(key => fieldAt('/pain', key)),
    ...array(fit.photos).map(photo => fieldAt('/photos', photo.id))
  ];
}

function mergeBackedLiveFit(base, here, there, id, author, resolutions) {
  // At the same revision the common backup, or the published head if this PC
  // has no base, is the known snapshot. A legacy save can carry the same
  // journal without having actually committed a live edit.
  const candidates = [base, there, here].filter(entry => entry?.fit?.liveFit)
    .map(entry => ({entry, journal:checkedJournal(entry.fit.liveFit)}));
  if (!candidates.length) return null;
  if (resolutions.length) throw new Error('Open the live fit on the main PC to review changes.');

  const {entry:authority, journal} = candidates.reduce((current, candidate) =>
    candidate.journal.revision > current.journal.revision ? candidate : current);
  if (candidates.some(({journal:other}) => !same(other.history, journal.history.slice(0, other.history.length)))){
    throw new Error('Studio Sync found two live histories. The versions are still saved for review.');
  }

  const conflicts = existingConflicts(base, here, there);
  const fit = copy(authority.fit);
  const flag = (field, approved, alternative, entry) => {
    const review = conflictFor(id, field, approved, alternative, authority.author || 'Main PC', entry.author || 'Another PC');
    conflicts.set(review.id, review);
  };
  for (const entry of new Set([here, there])){
    if (entry === authority) continue;
    const deleted = Boolean(entry.deleted);
    if (deleted !== Boolean(authority.deleted) && deleted !== Boolean(base?.deleted)){
      flag(DELETE_FIELD, Boolean(authority.deleted), deleted, entry);
    }
    if (!entry.fit) continue;
    for (const field of new Set([...fieldsOf(entry.fit), ...fieldsOf(base?.fit)])){
      const alternative = reviewValue(entry.fit, field);
      const approved = reviewValue(fit, field);
      if (!same(approved, alternative) && (!base?.fit || !same(reviewValue(base.fit, field), alternative))){
        flag(field, approved, alternative, entry);
      }
    }
  }
  const reviews = [...conflicts.values()].sort((a, b) => a.field.localeCompare(b.field) || a.id.localeCompare(b.id));
  return {fit, deleted:Boolean(authority.deleted), conflicts:copy(reviews), author};
}

function mergeStudioRevisions({base, local, remote, author, resolutions = []}) {
  const here = local || base || remote, there = remote || base || local;
  if (!here || !there) return {fit:null, deleted:false, conflicts:[], author};
  const ids = new Set([base?.fit?.id, here.fit?.id, there.fit?.id].filter(Boolean));
  if (ids.size > 1) throw new Error('These Studio Sync revisions refer to different fits.');
  const id = [...ids][0] || '';
  const live = mergeBackedLiveFit(base, here, there, id, author, array(resolutions));
  if (live) return live;
  const localAuthor = here.author || author || 'This PC';
  const remoteAuthor = there.author || 'Another PC';
  const conflicts = existingConflicts(base, here, there);
  const carried = [...conflicts.values()];
  const flag = (field, left, right) => {
    const review = conflictFor(id, field, left, right, localAuthor, remoteAuthor);
    if (!conflicts.has(review.id)) conflicts.set(review.id, review);
    return copy(left === undefined ? right : left);
  };
  const localDeleted = Boolean(here.deleted), remoteDeleted = Boolean(there.deleted);
  let deleted = localDeleted && remoteDeleted;
  let fit;
  if (localDeleted !== remoteDeleted) {
    const live = localDeleted ? there : here;
    const removal = localDeleted ? here : there;
    if (base?.deleted) fit = copy(live.fit);
    else if (base?.fit && sameFitContent(live.fit, base.fit)) {
      deleted = true;
      fit = copy(removal.fit || live.fit);
    } else {
      fit = copy(live.fit);
      flag(DELETE_FIELD, localDeleted, remoteDeleted);
    }
  } else {
    fit = mergeLiveFits(base?.fit, here.fit, there.fit, flag);
  }
  const webBridge = here.fit?.webBridge || there.fit?.webBridge || base?.fit?.webBridge;
  if (fit && webBridge) {
    fit.webBridge = copy(webBridge);
    delete fit.desktopArchive;
    delete fit.desktopSourceUpdated;
  } else if (fit && (base?.fit?.desktopArchive || here.fit?.desktopArchive || there.fit?.desktopArchive)) {
    fit.desktopArchive = true;
    fit.desktopSourceUpdated = Math.max(stamp(base?.fit?.desktopSourceUpdated), stamp(here.fit?.desktopSourceUpdated), stamp(there.fit?.desktopSourceUpdated));
  }

  if (!deleted && !localDeleted && !remoteDeleted && carried.length) {
    const before = new Set(array(base?.conflicts).map(item => item.id));
    const localReviews = new Set(array(here.conflicts).map(item => item.id));
    for (const review of carried) {
      const previous = before.has(review.id) ? base : localReviews.has(review.id) ? here : there;
      const current = refreshReview(review, id, previous, fit, here, there, localAuthor, remoteAuthor);
      if (current === review) continue;
      conflicts.delete(review.id);
      if (current) conflicts.set(current.id, current);
    }
  }

  for (const {id, choice} of array(resolutions)) {
    if (choice !== 'local' && choice !== 'remote') continue;
    const review = conflicts.get(id);
    if (!review) continue;
    const value = review[choice + 'Missing'] ? undefined : review[choice];
    if (review.field === DELETE_FIELD && typeof value === 'boolean') {
      deleted = value;
      conflicts.delete(id);
    } else if (applyChoice(fit, review.field, value)) {
      conflicts.delete(id);
      if (value === undefined && (review.field.startsWith('/photos/') || review.field === '/follow')) {
        for (const [otherId, other] of conflicts) {
          if (other.field.startsWith(review.field + '/')) conflicts.delete(otherId);
        }
      }
    }
  }
  const reviews = [...conflicts.values()].sort((a, b) => a.field.localeCompare(b.field) || a.id.localeCompare(b.id));
  return {fit:fit || null, deleted, conflicts:copy(reviews), author};
}

module.exports = {normalizeStudioFit, deserializeStudioFit, mergeStudioRevisions};
