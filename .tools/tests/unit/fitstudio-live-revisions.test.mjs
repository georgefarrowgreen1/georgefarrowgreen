import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const source = await readFile(new URL('../../../fitting/fit-live-core.js',import.meta.url),'utf8');
const {liveTransition,liveJournalView} = runInNewContext(source + '\n;({liveTransition,liveJournalView})', {
  sameFitValue: (a,b) => Object.is(a,b) || !!(a && b && typeof a === 'object' && typeof b === 'object' &&
    JSON.stringify(a) === JSON.stringify(b)),
  bridgeAssetID: /^(?:image\/(?:jpeg|png|webp)|application\/pdf):[a-f0-9]{64}$/
});
const matt = {author:'Matt',role:'owner'};
const kate = {author:'Kate',role:'editor'};
const fit = () => ({id:'rider',fit:'full',v:{sadH_post:809,stemL_ideal:90},pain:{},photos:[],products:[],stretches:null});
const edit = (base, fields, revision) => ({base,fit:{...base,v:{...base.v,...fields}},live:{baseRevision:revision}});

test('disjoint values merge, even after a same-field value changes and changes back', () => {
  const original = fit();
  const first = liveTransition(original,null,edit(original,{sadH_post:803},0),matt,'first');
  const returned = liveTransition(first.fit,first.journal,edit(first.fit,{sadH_post:809},1),matt,'returned');
  const late = liveTransition(returned.fit,returned.journal,edit(original,{sadH_post:805,stemL_ideal:95},0),kate,'offline');
  assert.equal(late.fit.v.sadH_post,809);
  assert.equal(late.fit.v.stemL_ideal,95);
  assert.equal(late.journal.proposals.length,1);
  assert.equal(late.journal.proposals[0].changes[0].after,805);
  assert.equal(late.journal.proposals[0].changes[0].current,809);
  assert.equal(liveTransition(late.fit,late.journal,edit(original,{sadH_post:805,stemL_ideal:95},0),kate,'offline').journal,late.journal);
});

test('suggestions require an editor, and a stale review leaves both versions intact', () => {
  const original = fit();
  const suggestion = liveTransition(original,null,edit(original,{sadH_post:805},0),{...kate,role:'suggest'},'suggested');
  assert.equal(suggestion.fit.v.sadH_post,809);
  const id = suggestion.journal.proposals[0].id;
  const decision = {id,choice:'accept',revision:1};
  const decide = (state, command, actor) => liveTransition(state.fit,state.journal,{live:{decision:command}},actor,'reviewed');
  assert.equal(decide(suggestion,decision,{...kate,role:'suggest'}).blocked,true);
  assert.equal(decide(suggestion,decision,{...kate,role:'viewer'}).blocked,true);
  const next = liveTransition(suggestion.fit,suggestion.journal,edit(original,{sadH_post:803},1),matt,'second');
  assert.equal(decide(next,decision,matt).stale,true);
  assert.equal(liveJournalView(next.journal,next.fit).proposals[0].changes[0].current,803);
  const accepted = decide(next,{...decision,revision:2},matt);
  assert.equal(accepted.fit.v.sadH_post,805);
  assert.equal(accepted.journal.proposals.length,0);
  const restored = liveTransition(accepted.fit,accepted.journal,{live:{decision:{id:'reviewed',choice:'restore',revision:3}}},matt,'restore');
  assert.equal(restored.fit.v.sadH_post,803);
  assert.equal(restored.journal.history.at(-1).kind,'restored');
  assert.equal(restored.journal.history.at(-1).changes[0].before,805);
});

test('a proposal retains its attachment and a missing baseline cannot approve it', () => {
  const original = fit();
  const assetId = 'image/jpeg:' + 'a'.repeat(64);
  const proposal = liveTransition(original,null,{fit:{...original,photos:[{id:'before',assetId}]},live:{baseRevision:null}},kate,'photo');
  assert.equal(proposal.fit.photos.length,0);
  assert.equal(proposal.journal.assets[0],assetId);
  const accepted = liveTransition(proposal.fit,proposal.journal,{live:{decision:{
    id:proposal.journal.proposals[0].id,choice:'accept',revision:1
  }}},matt,'attach');
  assert.equal(accepted.fit.photos[0].assetId,assetId);
  assert.equal(accepted.journal.assets.length,1);
});

test('a named checkpoint restores confirmed values and photos as one new revision', () => {
  const original = {...fit(),photos:[{id:'before',assetId:'image/png:' + 'b'.repeat(64)}]};
  const checkpoint = liveTransition(original,null,{live:{checkpoint:'Before the ride'}},matt,'checkpoint');
  const change = edit(original,{sadH_post:804},1);
  change.fit.photos = [];
  const update = liveTransition(original,checkpoint.journal,change,kate,'change');
  const next = liveTransition(update.fit,update.journal,edit(update.fit,{sadH_post:806,stemL_ideal:92},2),matt,'next');
  const restore = revision => liveTransition(next.fit,next.journal,{live:{decision:{
    id:'checkpoint',choice:'restore',revision
  }}},matt,'restore');
  assert.equal(restore(2).stale,true);
  const restored = restore(3);
  assert.equal(restored.fit.v.sadH_post,809);
  assert.equal(restored.fit.v.stemL_ideal,90);
  assert.equal(restored.fit.photos[0].assetId,original.photos[0].assetId);
  assert.equal(restored.journal.revision,4);
  assert.equal(restored.journal.history.length,4);
  assert.equal(restored.journal.history.at(-1).changes.length,3);
});
