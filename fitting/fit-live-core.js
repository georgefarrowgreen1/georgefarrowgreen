'use strict';

// The main PC runs this transition inside the fit's compare-and-save cycle.
// A journal revision orders commits. The per-field revisions allow disjoint and
// offline edits to merge, even if an intervening edit changed a value back.
const liveGroups = ['v', 'pain', 'photos'];
const liveScalars = ['fit', 'products', 'stretches', 'follow', 'desktopReport'];
const liveFieldName = /^[a-zA-Z][a-zA-Z0-9_]*$/;
const livePhotoID = /^[a-zA-Z0-9_-]{1,96}$/;
const liveWriters = new Set(['owner', 'editor']);
const liveValueEvents = new Set(['edit','accepted','restored']);
const emptyLiveJournal = () => ({revision:0,last:{},history:[],proposals:[],assets:[]});

function livePathOK(path){
  if (!Array.isArray(path)) return false;
  const [group,key] = path;
  if (path.length === 1) return liveScalars.includes(group);
  if (path.length !== 2 || typeof key !== 'string' || Object.hasOwn(Object.prototype,key)) return false;
  return group === 'photos' ? livePhotoID.test(key) : ['v','pain'].includes(group) && liveFieldName.test(key);
}

function livePhotoMap(fit){
  return new Map((fit?.photos || []).map(photo => [photo.id,photo]));
}

function liveValue(fit, [group,key]){
  if (key === undefined) return fit?.[group];
  if (group === 'photos') return fit?.photos?.find(photo => photo.id === key);
  return fit?.[group]?.[key];
}

function liveChange(path, before, after){
  return {path,before:before ?? null,after:after ?? null,
    ...(before === undefined ? {beforeMissing:true} : {}),...(after === undefined ? {afterMissing:true} : {})};
}

function liveChanges(base, edited){
  const changes = [];
  const add = (path, before, after) => {
    if (livePathOK(path) && !sameFitValue(before,after)) changes.push(liveChange(path,before,after));
  };
  for (const key of liveScalars) add([key],base[key],edited[key]);
  for (const group of liveGroups){
    if (group === 'photos'){
      const earlier = livePhotoMap(base), later = livePhotoMap(edited);
      for (const id of new Set([...earlier.keys(),...later.keys()])) add([group,id],earlier.get(id),later.get(id));
      continue;
    }
    const earlier = base[group] || {}, later = edited[group] || {};
    for (const key of new Set([...Object.keys(earlier),...Object.keys(later)])){
      // Choosing either session default marks that field as entered. Each
      // choice is independent and the flags are united when snapshotting.
      if (group === 'v' && key === 'sessionEdits') continue;
      add([group,key],earlier[key],later[key]);
    }
  }
  return changes;
}

const liveBefore = change => change.beforeMissing ? undefined : change.before;
const liveAfter = change => change.afterMissing ? undefined : change.after;
const livePathKey = path => JSON.stringify(path);

function liveApply(fit, changes, sessionFields = []){
  const next = {...fit,v:{...fit.v},pain:{...fit.pain}};
  const photos = livePhotoMap(fit);
  for (const change of changes){
    const [group,key] = change.path, value = liveAfter(change);
    if (group === 'photos'){
      if (value === undefined) photos.delete(key);
      else photos.set(key,value);
    } else {
      const target = key === undefined ? next : next[group], field = key ?? group;
      if (value === undefined) delete target[field];
      else target[field] = value;
    }
  }
  const fields = new Set([...(fit.v?.sessionEdits || []),...sessionFields]);
  if (fields.size) next.v.sessionEdits = [...fields];
  next.photos = [...photos.values()];
  return next;
}

function liveWatchAssets(journal, changes, accepted){
  for (const change of changes){
    if (!['photos','desktopReport'].includes(change.path[0])) continue;
    const values = accepted ? [change.before,change.after] : [change.current,change.after];
    for (const value of values) if (bridgeAssetID.test(value?.assetId || '')) journal.assets.push(value.assetId);
  }
}

function liveTransition(current, priorJournal, request, access, id){
  const saved = priorJournal || emptyLiveJournal();
  const {author,role} = access;
  if (!author || !(liveWriters.has(role) || role === 'suggest')) return {fit:current,journal:saved,blocked:true};
  if (saved.history.some(event => event.id === id || event.id === `${id}-proposal`)){
    return {fit:current,journal:saved};
  }

  const {baseRevision,decision,checkpoint,suggest} = request.live || {};
  const at = Date.now(), revision = saved.revision + 1;
  const journal = {...saved,revision,last:{...saved.last},history:[...saved.history],proposals:[...saved.proposals],assets:[...saved.assets]};
  const event = (kind, changes, extra = {}) => ({id,by:author,at,revision,kind,changes,...extra});
  const finish = (fit, accepted = []) => {
    for (const change of accepted) journal.last[livePathKey(change.path)] = revision;
    liveWatchAssets(journal,accepted,true);
    journal.assets = [...new Set(journal.assets)];
    return {fit,journal};
  };

  if (decision || checkpoint){
    if (!liveWriters.has(role)) return {fit:current,journal:saved,blocked:true};
    if (decision && decision.revision !== saved.revision) return {fit:current,journal:saved,stale:true};
    if (checkpoint){
      journal.history.push(event('checkpoint',[],{label:checkpoint}));
      return finish(current);
    }
    const restoring = decision.choice === 'restore';
    const target = (restoring ? saved.history : saved.proposals).find(item => item.id === decision.id);
    const namedVersion = restoring && target?.kind === 'checkpoint';
    if (!namedVersion && (!target?.changes.length || restoring && !liveValueEvents.has(target.kind))){
      return {fit:current,journal:saved,stale:true};
    }
    if (!restoring) journal.proposals = journal.proposals.filter(item => item.id !== decision.id);
    if (decision.choice === 'dismiss'){
      journal.history.push(event('dismissed',target.changes,{proposal:target.id}));
      return finish(current);
    }
    // Each confirmed event keeps its previous values, including attachment
    // references. Reversing the later events reconstructs a named version.
    const changes = namedVersion ? saved.history.filter(entry => entry.revision > target.revision && liveValueEvents.has(entry.kind))
      .reverse().flatMap(entry => entry.changes) : target.changes;
    const prior = changes.map(change => liveChange(change.path,liveValue(current,change.path),
      restoring ? liveBefore(change) : liveAfter(change)));
    const accepted = namedVersion ? liveChanges(current,liveApply(current,prior)) : prior;
    if (namedVersion && !accepted.length) return {fit:current,journal:saved};
    journal.history.push(event(restoring ? 'restored' : 'accepted',accepted,{proposal:target.id}));
    return finish(liveApply(current,accepted),accepted);
  }

  const base = request.base, edited = request.fit;
  const edits = liveChanges(base || current,edited);
  const canCommit = liveWriters.has(role) && !suggest && base &&
    Number.isSafeInteger(baseRevision) && baseRevision >= 0 && baseRevision <= saved.revision;
  const accepted = [], proposed = [];
  for (const change of edits){
    const value = liveValue(current,change.path);
    if (sameFitValue(value,liveAfter(change))) continue;
    if (canCommit && (saved.last[livePathKey(change.path)] || 0) <= baseRevision && sameFitValue(value,liveBefore(change))){
      accepted.push(change);
    } else proposed.push({...change,current:value ?? null});
  }
  if (proposed.length){
    const proposalId = `${id}-proposal`;
    journal.proposals.push({id:proposalId,author,at,changes:proposed});
    journal.history.push(event('proposed',proposed,{id:proposalId}));
    liveWatchAssets(journal,proposed,false);
  }
  if (accepted.length) journal.history.push(event('edit',accepted));
  if (!accepted.length && !proposed.length) return {fit:current,journal:saved};
  return finish(liveApply(current,accepted,accepted.length ? edited.v.sessionEdits : []),accepted);
}

function liveJournalView(journal, fit){
  if (!journal) return null;
  return {revision:journal.revision,history:journal.history,proposals:journal.proposals.map(proposal => ({
    ...proposal,changes:proposal.changes.map(change => ({...change,current:liveValue(fit,change.path) ?? null}))
  }))};
}
