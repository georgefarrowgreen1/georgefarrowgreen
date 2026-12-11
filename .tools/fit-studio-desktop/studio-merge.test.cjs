'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {createHash} = require('node:crypto');
const {normalizeStudioFit, deserializeStudioFit, mergeStudioRevisions} = require('./studio-merge.cjs');
const {createStudioWorkspace} = require('./studio-workspace.cjs');

const jpeg = value => 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, value]).toString('base64');
const photo = (id, value, extra = {}) => ({id, src:jpeg(value), tag:'Before · right side', w:640, h:480, ...extra});
const raw = (overrides = {}) => ({
  id:'rider-a', fit:'full', created:100, updated:200, step:3,
  v:{first:'Sample rider', sadH_pre:710, sadH_post:715, fitter:'Kate'},
  pain:{knee_L:1}, photos:[photo('first-photo', 1)],
  products:[{n:'Stem', p:'20'}], stretches:['glutes'],
  follow:{of:'prior-fit', date:'2026-12-01', fitter:'Kate'},
  ...overrides
});
const revision = (record, author, conflicts = []) =>
  ({fit:record ? normalizeStudioFit(record) : null, deleted:false, conflicts, author});
const tombstone = (record, author) =>
  ({fit:record ? normalizeStudioFit(record) : null, deleted:true, conflicts:[], author});
const change = (record, values) => ({...record, v:{...record.v, ...values}});

const dataUrlId = source => {
  const [header, encoded] = source.split(',');
  const type = header.slice(5, -7);
  return `${type}:${createHash('sha256').update(Buffer.from(encoded, 'base64')).digest('hex')}`;
};

function sharedFit(height, previous = null, editor = 'Matt') {
  const journal = previous?.liveFit || {revision:0, last:{}, history:[], proposals:[], assets:[]};
  const revision = journal.revision + 1;
  const path = ['v', 'sadH_post'];
  const event = {id:`change-${revision}`, kind:'edit', by:editor, at:revision, revision,
    changes:[{path, before:previous?.v.sadH_post ?? 715, after:height}]};
  return change(raw({liveFit:{...journal, revision,last:{[JSON.stringify(path)]:revision},
    history:[...journal.history, event]}}), {sadH_post:height});
}

test('backs up the live journal and validates history attachments without duplicating current photos', () => {
  const record = sharedFit(803);
  const historical = jpeg(7), current = record.photos[0].src;
  const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-history').toString('base64');
  record.liveFit.assets = [historical, current, pdf].map(dataUrlId);
  record.liveAssets = Object.fromEntries([historical, current, pdf].map(source => [dataUrlId(source), source]));
  const normalized = normalizeStudioFit(record);
  assert.deepEqual(normalized.liveFit, record.liveFit);
  assert.deepEqual(normalized.liveAssets, {[dataUrlId(historical)]:historical, [dataUrlId(pdf)]:pdf});
  assert.deepEqual(normalizeStudioFit(deserializeStudioFit(normalized)), normalized);

  assert.throws(() => normalizeStudioFit({...record, liveAssets:{...record.liveAssets, [dataUrlId(historical)]:jpeg(8)}}),
    /invalid history attachment/);
  assert.throws(() => normalizeStudioFit({...record, liveAssets:{[dataUrlId(pdf)]:pdf}}), /missing a history attachment/);
  const invalid = {...record.liveFit, last:{'["v","__proto__"]':1}};
  assert.throws(() => normalizeStudioFit({...record, liveFit:invalid}), /invalid live history/);
});

test('preserves authoritative live revisions and keeps competing desktop edits for review', () => {
  const agreed = sharedFit(803);
  const primary = sharedFit(805, agreed);
  const legacy = change(agreed,{sadH_post:806, staffNote:'Try a higher saddle'});
  const base = revision(agreed, 'Matt');
  const local = revision(legacy, 'Kate');
  const remote = revision(primary, 'Matt');
  const merged = mergeStudioRevisions({base, local, remote, author:'Kate'});
  assert.equal(merged.fit.v.sadH_post, 805);
  assert.equal(merged.fit.v.staffNote, undefined);
  assert.deepEqual(merged.fit.liveFit, primary.liveFit);
  assert.deepEqual(merged.conflicts.map(item => [item.field, item.local, item.remote]), [
    ['/v/sadH_post', 805, 806],
    ['/v/staffNote', null, 'Try a higher saddle']
  ]);
  const reverse = mergeStudioRevisions({base, local:remote, remote:local, author:'Matt'});
  assert.deepEqual(reverse.fit, merged.fit);
  assert.deepEqual(reverse.conflicts, merged.conflicts);
  assert.throws(() => mergeStudioRevisions({base:merged, local:merged, remote:merged, author:'Kate',
    resolutions:[{id:merged.conflicts[0].id,choice:'remote'}]}), /Open the live fit/);
});

test('rejects backing up a diverged live journal and preserves protected tombstones', () => {
  const initial = sharedFit(803);
  const primary = sharedFit(805, initial);
  const divergent = sharedFit(804, initial, 'Kate');
  const base = revision(initial, 'Matt');
  const local = revision(primary, 'Matt');
  const remote = revision(divergent, 'Kate');
  assert.throws(() => mergeStudioRevisions({base, local, remote, author:'Matt'}), /two live histories/);

  const deleted = tombstone(primary, 'Matt');
  const old = revision(raw(), 'Kate');
  const merged = mergeStudioRevisions({base, local:deleted, remote:old, author:'Kate'});
  assert.equal(merged.deleted, true);
  assert.deepEqual(merged.fit.liveFit, primary.liveFit);
  assert.equal(merged.fit.v.sadH_post, 805);
});

test('Studio recovery can read or revive the current live snapshot and protects newer history', async () => {
  const initial = sharedFit(803);
  const primary = sharedFit(805, initial);
  let payload = revision(primary, 'Matt');
  const previous = revision(initial, 'Matt');
  let commits = 0;
  const relay = {
    head: async () => ({revision:'head'}),
    read: async (_id, name) => ({payload:name === 'head' ? payload : previous,revision:name,at:3}),
    commit: async (_id, parent, restored) => {
      assert.equal(parent, 'head');
      commits++;
      return {payload:restored,revision:'next',at:4};
    }
  };
  const workspace = createStudioWorkspace({relay,staffName:() => 'Matt'});
  assert.deepEqual((await workspace.pull(primary.id, 'head')).fit.liveFit, primary.liveFit);
  await assert.rejects(workspace.restore(primary.id, 'older', 'head'), /Open the live fit/);
  await assert.rejects(workspace.resolve(primary.id, 'review', 'remote', 'head'), /Open the live fit/);
  assert.equal(commits, 0);
  payload = {...payload, deleted:true};
  const revived = await workspace.restore(primary.id, 'head', 'head');
  assert.equal(revived.deleted, false);
  assert.equal(revived.fit.v.sadH_post, 805);
  assert.deepEqual(revived.fit.liveFit, primary.liveFit);
  assert.equal(commits, 1);
});

test('round-trips the Studio fit with safe PDF bytes and source metadata', () => {
  const pdf = Buffer.from('%PDF-1.4\nreport\n%%EOF');
  const record = raw({
    v:{staffNote_session:'Check the earlier angle.', sadH_post:716, sessionEdits:['date']},
    desktopArchive:true, desktopSourceUpdated:150, desktopStamp:'local', desktopMissing:2,
    histNo:'prior-fit', djson:'private-drive-id', desktopReport:{name:'Fit.pdf', bytes:pdf},
    photos:[photo('first-photo', 1, {marks:[{p:[[0, 0], [1, 1]]}], _comp:'temporary', drive:'other-id'}),
      {id:'incomplete', tag:'Other', cap:'Retain the caption', src:'data:image/svg+xml;base64,AAAA'}],
    products:[{id:'product-1', n:'Stem', p:20}]
  });
  const fit = normalizeStudioFit(record);
  assert.equal(fit.v.staffNote_session, record.v.staffNote_session);
  assert.deepEqual(fit.v.sessionEdits, ['date']);
  assert.equal(fit.desktopArchive, true);
  assert.equal(fit.desktopSourceUpdated, 150);
  assert.equal(fit.desktopReport.bytes, pdf.toString('base64'));
  assert.equal(fit.photos[0].src, jpeg(1));
  assert.deepEqual(fit.photos[0].marks, [{p:[[0, 0], [1, 1]]}]);
  assert.equal(fit.photos[0]._comp, undefined);
  assert.equal(fit.photos[0].drive, undefined);
  assert.deepEqual(fit.photos[1], {id:'incomplete', tag:'Other', cap:'Retain the caption', inc:true, w:1, h:1, marks:[], src:''});
  assert.deepEqual(fit.products, [{id:'product-1', n:'Stem', p:'20'}]);
  assert.deepEqual(fit.follow, record.follow);
  for (const localOnly of ['updated', 'step', 'desktopStamp', 'desktopMissing', 'histNo', 'djson']) {
    assert.equal(fit[localOnly], undefined);
  }
  assert.equal(normalizeStudioFit(raw({desktopArchive:true})).desktopSourceUpdated, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(fit)), fit);
  const restored = deserializeStudioFit(fit);
  assert.deepEqual(restored.desktopReport.bytes, new Uint8Array(pdf));
  assert.deepEqual(normalizeStudioFit(restored), fit);
  assert.equal(deserializeStudioFit({...fit, desktopReport:{name:'Fit.pdf', bytes:'SGVsbG8='}}).desktopReport, undefined);
  const longWebId = 'web-' + 'a'.repeat(96);
  const webFollow = normalizeStudioFit(raw({id:'web-' + 'b'.repeat(96), follow:{of:longWebId, date:'2026-12-01'}}));
  assert.equal(deserializeStudioFit(webFollow).follow.of,longWebId);
});

test('a shared web fit stays editable when a Windows peer still has its legacy archive', () => {
  const archived = raw({id:'web-rider-a',desktopArchive:true,desktopSourceUpdated:200});
  const shared = {...archived,desktopArchive:false,webBridge:{id:'rider-a',received:[{transfer:'local-only'}]}};
  const own = change(shared,{sadH_post:718});
  const other = change(archived,{staffNote:'Check hand position'});
  const merged = mergeStudioRevisions({base:revision(archived,'Kate'),local:revision(own,'Kate'),remote:revision(other,'Matt'),author:'Kate'});
  const restored = deserializeStudioFit(merged.fit);
  assert.equal(restored.id,archived.id);
  assert.deepEqual(restored.webBridge,{id:'rider-a'});
  assert.equal(restored.desktopArchive,undefined);
  assert.equal(restored.v.sadH_post,718);
  assert.equal(restored.v.staffNote,'Check hand position');
});

test('a Windows fit keeps its verified browser alias after a Studio Sync restore', () => {
  const record = raw({id:'windows-origin'});
  const id = `pc_${createHash('sha256').update(record.id).digest('hex')}`;
  const fit = normalizeStudioFit({...record,webBridge:{id,received:[{transfer:'local-only'}]}});
  const restored = deserializeStudioFit(fit);
  assert.equal(restored.id,record.id);
  assert.deepEqual(restored.webBridge,{id});
  assert.equal(normalizeStudioFit({...record,id:'different-fit',webBridge:{id}}).webBridge,undefined);
});

test('combines independent measurements, staff notes, photos, pain and exercise edits', () => {
  const initial = raw();
  const left = {
    ...change(initial,{sadH_post:720,staffNote_session:'Local note'}),
    pain:{knee_L:2}, photos:[photo('first-photo', 1, {cap:'Left side'}), photo('addition-left', 2)],
    stretches:['glutes', 'catcow']
  };
  const right = {
    ...change(initial,{stemL_post:100,staffNote_photos:'Remote note'}),
    pain:{knee_L:1,neck:2}, photos:[photo('first-photo', 1, {inc:false}), photo('addition-right', 3)],
    stretches:['glutes', 'calf']
  };
  const merged = mergeStudioRevisions({
    base:revision(initial, 'Kate'), local:revision(left, 'Kate'), remote:revision(right, 'Matt'), author:'Kate'
  });
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(merged.fit.v, {...initial.v, sadH_post:720, stemL_post:100, staffNote_session:'Local note', staffNote_photos:'Remote note'});
  assert.deepEqual(merged.fit.pain, {knee_L:2, neck:2});
  assert.deepEqual(merged.fit.photos.map(p => p.id), ['first-photo', 'addition-left', 'addition-right']);
  assert.equal(merged.fit.photos[0].cap, 'Left side');
  assert.equal(merged.fit.photos[0].inc, false);
  assert.deepEqual(merged.fit.stretches, ['glutes', 'calf', 'catcow']);
});

test('merges two imports without a common base and keeps acquired photo and report bytes', () => {
  const pdf = Buffer.from('%PDF-1.4\nreport');
  const left = raw({v:{first:'Sample rider'}, created:100, desktopArchive:true, desktopSourceUpdated:120,
    photos:[{id:'first-photo', cap:'Caption without bytes', tag:'Before · right side'}]});
  const right = raw({v:{sadH_post:700}, created:101, desktopArchive:true, desktopSourceUpdated:130,
    photos:[photo('first-photo', 1, {cap:'Caption without bytes'})], desktopReport:{name:'Fit.pdf', bytes:pdf}});
  const merged = mergeStudioRevisions({base:null, local:revision(left, 'Kate'), remote:revision(right, 'Matt'), author:'Matt'});
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(merged.fit.v, {first:'Sample rider', sadH_post:700});
  assert.equal(merged.fit.created, 100);
  assert.equal(merged.fit.desktopSourceUpdated, 130);
  assert.equal(merged.fit.photos[0].cap, 'Caption without bytes');
  assert.equal(merged.fit.photos[0].src, jpeg(1));
  assert.equal(merged.fit.desktopReport.bytes, pdf.toString('base64'));
});

test('retains an earlier complete web copy when peers only hold attachment metadata', () => {
  const pdf = Buffer.from('%PDF-1.4\nreport');
  const initial = raw({desktopArchive:true, desktopSourceUpdated:150, desktopReport:{name:'Fit.pdf', bytes:pdf}});
  const older = raw({desktopArchive:true, desktopSourceUpdated:140,
    photos:[{id:'first-photo', tag:'Before · right side'}]});
  const base = revision(initial, 'Kate');
  const peer = revision(older, 'Matt');
  const merged = mergeStudioRevisions({base, local:peer, remote:peer, author:'Kate'});
  assert.deepEqual(merged.fit, base.fit);
  assert.deepEqual(merged.conflicts, []);

  const revisedSource = revision({...initial, desktopSourceUpdated:160}, 'Matt');
  const removed = mergeStudioRevisions({base, local:tombstone(initial, 'Kate'), remote:revisedSource, author:'Kate'});
  assert.equal(removed.deleted, true);
  assert.equal(removed.fit.desktopSourceUpdated, 160);
  assert.deepEqual(removed.conflicts, []);
});

test('keeps competing values and authors, resolves addressed conflicts, and ignores stale IDs', () => {
  const initial = raw();
  const base = revision(initial, 'Kate');
  const local = revision(change(initial,{sadH_post:716,staffNote:'Kate’s note'}), 'Kate');
  const remote = revision(change(initial,{sadH_post:717,staffNote:'Matt’s note',stemL_post:100}), 'Matt');
  const merged = mergeStudioRevisions({base, local, remote, author:'Kate'});
  const measurement = merged.conflicts.find(review => review.field === '/v/sadH_post');
  const note = merged.conflicts.find(review => review.field === '/v/staffNote');
  assert.deepEqual([measurement.local, measurement.remote, measurement.localAuthor, measurement.remoteAuthor], [716, 717, 'Kate', 'Matt']);
  assert.equal(merged.fit.v.sadH_post, 716);
  assert.equal(merged.fit.v.stemL_post, 100);
  const reverse = mergeStudioRevisions({base, local:remote, remote:local, author:'Matt'});
  assert.equal(reverse.conflicts.find(review => review.field === measurement.field).id, measurement.id);
  const resolved = mergeStudioRevisions({base:merged, local:merged, remote:merged, author:'Matt',
    resolutions:[{id:'stale-id',choice:'remote'}, {id:measurement.id,choice:'remote'}]});
  assert.equal(resolved.fit.v.sadH_post, 717);
  assert.deepEqual(resolved.conflicts, [note]);
  const repeated = mergeStudioRevisions({base:resolved, local:{...resolved,author:'Kate'}, remote:resolved, author:'Kate'});
  assert.deepEqual(repeated.fit, resolved.fit);
  assert.deepEqual(repeated.conflicts, resolved.conflicts);
});

test('keeps a legacy workstation note that changed during consolidation', () => {
  const initial = change(raw(),{staffNote_session:'Original note'});
  const base = revision(initial, 'Kate');
  const consolidated = raw({v:{...raw().v,staffNote:'Original note\nAdded at this visit'}});
  const local = revision(consolidated, 'Kate');
  const remote = revision(change(initial,{staffNote_session:'Changed from an older PC'}), 'Matt');
  const merged = mergeStudioRevisions({base, local, remote, author:'Kate'});
  assert.equal(merged.fit.v.staffNote, consolidated.v.staffNote);
  assert.equal(merged.fit.v.staffNote_session, remote.fit.v.staffNote_session);
});

test('a newer edit updates its review candidate and an old choice cannot overwrite it', () => {
  const initial = raw();
  const base = revision(initial, 'Kate');
  const earlier = mergeStudioRevisions({base,
    local:revision(change(initial,{sadH_post:716}), 'Kate'),
    remote:revision(change(initial,{sadH_post:717}), 'Matt'), author:'Kate'});
  const [oldReview] = earlier.conflicts;
  const updated = mergeStudioRevisions({base:earlier,
    local:revision(change(initial,{sadH_post:718}), 'George', earlier.conflicts), remote:earlier, author:'George',
    resolutions:[{id:oldReview.id,choice:'remote'}]});
  const [review] = updated.conflicts;
  assert.equal(updated.fit.v.sadH_post, 718);
  assert.equal(updated.conflicts.length, 1);
  assert.notEqual(review.id, oldReview.id);
  assert.deepEqual([review.local, review.remote, review.localAuthor, review.remoteAuthor], [718, 717, 'George', 'Matt']);
  const selected = mergeStudioRevisions({base:updated, local:updated, remote:updated, author:'George',
    resolutions:[{id:review.id,choice:'remote'}]});
  assert.equal(selected.fit.v.sadH_post, 717);
  assert.deepEqual(selected.conflicts, []);
});

test('a concurrent photo edit survives removal and can be removed explicitly during review', () => {
  const base = revision(raw(), 'Kate');
  const local = revision(raw({photos:[]}), 'Kate');
  const remote = revision(raw({photos:[photo('first-photo', 1, {cap:'Matt’s caption'})]}), 'Matt');
  const merged = mergeStudioRevisions({base, local, remote, author:'Kate'});
  assert.equal(merged.fit.photos[0].cap, 'Matt’s caption');
  const review = merged.conflicts[0];
  assert.equal(review.field, '/photos/first-photo');
  assert.equal(review.localMissing, true);
  assert.equal(review.remote.cap, 'Matt’s caption');
  const resolved = mergeStudioRevisions({base:merged, local:merged, remote:merged, author:'Kate',
    resolutions:[{id:review.id,choice:'local'}]});
  assert.deepEqual(resolved.fit.photos, []);
  assert.deepEqual(resolved.conflicts, []);
});

test('preserves an unsynced deleted snapshot and flags remote edits concurrent with deletion', () => {
  const initial = raw();
  const base = revision(initial, 'Kate');
  const local = tombstone(change(initial,{sadH_post:718}), 'Kate');
  const first = mergeStudioRevisions({base:null, local, remote:null, author:'Kate'});
  assert.equal(first.deleted, true);
  assert.equal(first.fit.v.sadH_post, 718);
  const uncontested = mergeStudioRevisions({base, local, remote:base, author:'Kate'});
  assert.equal(uncontested.deleted, true);
  assert.equal(uncontested.fit.v.sadH_post, 718);

  const remote = revision(change(initial,{sadH_post:720}), 'Matt');
  const merged = mergeStudioRevisions({base, local, remote, author:'Kate'});
  assert.equal(merged.deleted, false);
  assert.equal(merged.fit.v.sadH_post, 720);
  const [review] = merged.conflicts;
  assert.equal(review.field, '/$deleted');
  assert.deepEqual([review.local, review.remote, review.localAuthor, review.remoteAuthor], [true, false, 'Kate', 'Matt']);
  const deleted = mergeStudioRevisions({base:merged, local:merged, remote:merged, author:'Kate',
    resolutions:[{id:review.id,choice:'local'}]});
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.fit.v.sadH_post, 720);
  assert.deepEqual(deleted.conflicts, []);
});
