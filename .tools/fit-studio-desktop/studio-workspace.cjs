'use strict';

const {isDeepStrictEqual} = require('node:util');
const {normalizeStudioFit, deserializeStudioFit, mergeStudioRevisions} = require('./studio-merge.cjs');

function sameContents(a, b) {
  return a.deleted === b.deleted && isDeepStrictEqual(a.fit, b.fit) && isDeepStrictEqual(a.conflicts, b.conflicts);
}

function revisionChanged() {
  return Object.assign(new Error('A newer revision is available. Sync and review the fit again.'), {code:'STUDIO_CONFLICT'});
}

function useLiveHistory() {
  return Object.assign(new Error('Open the live fit on the main PC to review or restore its values.'), {code:'STUDIO_LIVE_FIT'});
}

function previewValue(value) {
  if (value && typeof value === 'object' && !Array.isArray(value) && ('src' in value || 'bytes' in value)) {
    return value.name || value.tag || 'Attachment';
  }
  return value;
}

function openRevision(id, {payload, revision, at}) {
  const fit = payload.fit ? deserializeStudioFit(payload.fit) : {id};
  if (fit.id !== id) throw new Error('The backup belongs to a different fit.');
  const conflicts = (payload.conflicts || []).map(conflict => ({
    ...conflict, local:previewValue(conflict.local), remote:previewValue(conflict.remote)
  }));
  return {fit, revision, at, conflicts, deleted:payload.deleted === true};
}

function createStudioWorkspace({relay, staffName}) {
  async function pull(id, revision) {
    return openRevision(id, await relay.read(id, revision));
  }

  async function publish(record, revision) {
    const fit = normalizeStudioFit(record);
    const id = fit.id;
    const base = revision ? await relay.read(id, revision) : null;
    const author = staffName();
    const local = {fit, deleted:record.studioDeleted === true, conflicts:base?.payload.conflicts || [], author};
    for (let attempt = 0; attempt < 4; attempt++) {
      const head = await relay.head(id);
      const remote = !head ? null : head.revision === revision ? base : await relay.read(id, head.revision);
      const payload = mergeStudioRevisions({base:base?.payload, local, remote:remote?.payload, author});
      if (remote && sameContents(payload, remote.payload)) return openRevision(id, remote);
      const saved = await relay.commit(id, head?.revision ?? null, payload);
      if (saved) return openRevision(id, saved);
    }
    throw new Error('This fit is receiving other changes. Studio Sync will retry.');
  }

  async function restore(id, revision, expectedRevision) {
    const head = await relay.head(id);
    if (!head || head.revision !== expectedRevision) throw revisionChanged();
    const current = await relay.read(id, head.revision);
    if (current.payload.fit?.liveFit) {
      if (revision !== head.revision) throw useLiveHistory();
      if (!current.payload.deleted) return openRevision(id, current);
    }
    // Reviving the current tombstone leaves the saved data and journal intact.
    const source = revision === head.revision ? current : await relay.read(id, revision);
    if (source.payload.fit?.liveFit && revision !== head.revision) throw useLiveHistory();
    if (source.payload.fit?.id !== id) throw new Error('This revision has no fitting data to restore.');
    const restored = {...source.payload, deleted:false, author:staffName()};
    const saved = await relay.commit(id, head.revision, restored);
    if (!saved) throw revisionChanged();
    return openRevision(id, saved);
  }

  async function resolve(id, conflict, choice, expectedRevision) {
    if (choice !== 'local' && choice !== 'remote') throw new Error('Choose one of the saved versions.');
    const head = await relay.head(id);
    if (!head || head.revision !== expectedRevision) throw revisionChanged();
    const {payload} = await relay.read(id, head.revision);
    if (payload.fit?.liveFit) throw useLiveHistory();
    if (!payload.conflicts.some(entry => entry.id === conflict)) throw new Error('This conflict has already been reviewed.');
    const selected = mergeStudioRevisions({base:payload, local:payload, remote:payload, author:staffName(), resolutions:[{id:conflict, choice}]});
    const saved = await relay.commit(id, head.revision, selected);
    if (!saved) throw revisionChanged();
    return openRevision(id, saved);
  }

  return {pull, publish, restore, resolve};
}

module.exports = {createStudioWorkspace};
