'use strict';

const bridgeAssetID = /^(?:image\/(?:jpeg|png|webp)|application\/pdf):[a-f0-9]{64}$/;
const bridgeFitID = /^[A-Za-z0-9_-]{1,92}$/;
const bridgePCID = /^pc_[a-f0-9]{64}$/;
const bridgeNativeID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const bridgeReview = new Map();
const bridgeID = id => `web-${id}`;
const bridgeSourceIDs = new Map(), bridgeWindowsIDs = new Map();
let bridgeWindowsScan, bridgeWindowsScannedAt;
const bridgeMainCatalog = 'pr-fitting-main-catalog';

async function bridgeHash(bytes, size = 32){
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(digest.subarray(0,size),byte => byte.toString(16).padStart(2,'0')).join('');
}

async function bridgeSourceID(id, {register = false} = {}){
  if (typeof id !== 'string' || !bridgeNativeID.test(id)) return null;
  const source = id.startsWith('web-') && id.slice(4);
  if (source && bridgeFitID.test(source)) return source;
  if (!bridgeSourceIDs.has(id)) bridgeSourceIDs.set(id,bridgeHash(new TextEncoder().encode(id)));
  const alias = `pc_${await bridgeSourceIDs.get(id)}`;
  if (register) bridgeWindowsIDs.set(alias,id);
  return alias;
}

async function bridgeWindowsID(source){
  if (!bridgePCID.test(source)) return bridgeID(source);
  if (!bridgeWindowsIDs.has(source) && bridgeWindowsScannedAt !== indexVersion){
    // A queued request can arrive after a restart, before the catalog is republished.
    const version = indexVersion;
    bridgeWindowsScan ||= tx('readonly',store => store.getAllKeys()).then(async ids => {
      await Promise.all(ids.map(id => bridgeSourceID(id,{register:true})));
      bridgeWindowsScannedAt = version;
    }).finally(() => { bridgeWindowsScan = null; });
    await bridgeWindowsScan;
  }
  const original = bridgeWindowsIDs.get(source);
  if (original) return original;
  // An explicit browser backup may be the only surviving copy of a Windows fit.
  const restored = bridgeID(source);
  return await dbGetMeta(restored) ? restored : null;
}

function bridgeSnapshot(record, id = record.id, followOf = record.follow?.of){
  const photos = (record.photos || []).map(({id,tag,cap,inc,w,h,marks,assetId}) => ({id,tag,cap,inc,w,h,marks,
    ...(bridgeAssetID.test(assetId || '') && assetId.startsWith('image/') ? {assetId} : {})}));
  const result = {id, fit:record.fit, created:record.created || 0, updated:record.updated || 0, step:record.step || 0,
    v:record.v, pain:record.pain || {}, photos, products:record.products || [], stretches:record.stretches || null};
  if (record.follow) result.follow = {...record.follow,of:followOf};
  if (record.desktopReport?.assetId?.startsWith('application/pdf:') && bridgeAssetID.test(record.desktopReport.assetId)){
    result.desktopReport = {name:record.desktopReport.name,assetId:record.desktopReport.assetId};
  }
  return result;
}

async function bridgeWindowsSnapshot(record, id){
  const previous = record.follow?.of;
  const followOf = bridgePCID.test(previous) ? previous : await bridgeSourceID(previous);
  return bridgeSnapshot(record,id,followOf || previous);
}

async function prepareBridgeRecord(fit){
  const prepared = await fitStore.prepare(fit);
  const originalImages = new Map();
  for (const photo of prepared.record.photos || []){
    if (!hasPhoto(photo) || bridgeAssetID.test(photo.assetId || '')) continue;
    const body = prepared.assets.get(photo.assetId);
    const source = body ? new Blob([body.bytes],{type:body.type}) : await photoBody(photo);
    if (!source) throw new Error('The original photo is unavailable on this device.');
    const converted = await downscale(source instanceof Blob ? await blobToData(source) : source,1600);
    const {record,assets} = await fitStore.prepare({photos:[{...photo,...converted}]});
    originalImages.set(photo.id,{source:{assetId:photo.assetId,src:photo.src,w:photo.w,h:photo.h,drive:photo.drive},converted:record.photos[0].assetId});
    for (const [id,value] of assets) prepared.assets.set(id,value);
    Object.assign(photo,record.photos[0]);
    delete photo.src;
  }
  return {...prepared,originalImages};
}

function bridgeAttachmentIDs(fit){
  return new Set([...(fit?.photos || []).map(p => p.assetId),fit?.desktopReport?.assetId].filter(Boolean));
}

async function bridgeDigest(fit){
  const sorted = value => {
    if (Array.isArray(value)) return value.map(sorted);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key,sorted(value[key])]));
    return value;
  };
  const {updated,step,...content} = fit;
  return bridgeHash(new TextEncoder().encode(JSON.stringify(sorted(content))),16);
}

const bridgeHeadVersion = (fit, journal) => bridgeDigest(journal?.revision ? {...fit,liveRevision:journal.revision} : fit);

async function bridgeMedia(fit, exclude = new Set(), prepared){
  const media = {};
  for (const id of bridgeAttachmentIDs(fit)){
    if (exclude.has(id)) continue;
    const body = prepared?.get(id);
    const blob = body ? new Blob([body.bytes],{type:body.type}) : await fitStore.asset(id);
    if (!blob) throw new Error('A fit attachment is missing from this device.');
    media[id] = await blobToData(blob);
  }
  return media;
}

async function bridgeReceiveMedia(fit, media, prepared = new Map(), extra = []){
  for (const id of new Set([...bridgeAttachmentIDs(fit),...extra])){
    if (!bridgeAssetID.test(id)) throw new Error('The fit has an invalid attachment reference.');
    if (prepared.has(id) || await fitStore.hasAsset(id)) continue;
    const type = id.slice(0,id.lastIndexOf(':')), source = media?.[id];
    if (typeof source !== 'string' || !source.startsWith(`data:${type};base64,`)) return null;
    const bytes = await dataToBlob(source).arrayBuffer();
    const proof = await bridgeHash(bytes);
    if (`${type}:${proof}` !== id) throw new Error('An attachment did not match the fit.');
    prepared.set(id,{bytes,type});
  }
  return prepared;
}

function bridgeMerge(base, browser, pc, preferBrowser = false){
  const conflicts = [];
  const note = (path,browser,pc) => conflicts.push({path,browser:browser ?? null,pc:pc ?? null});
  const origin = base || {v:{},pain:{},photos:[],products:[],stretches:null};
  const fit = mergeFitEdits(origin,browser,pc,preferBrowser,note);
  const oldReport = origin.desktopReport, webReport = browser.desktopReport, pcReport = pc.desktopReport;
  if (!sameFitValue(oldReport,webReport) && !sameFitValue(webReport,pcReport)){
    if (sameFitValue(oldReport,pcReport) || preferBrowser){
      if (webReport) fit.desktopReport = webReport;
      else delete fit.desktopReport;
    } else note(['desktopReport'],webReport,pcReport);
  }
  return {fit,conflicts};
}

function bridgeDelta(base, fit){
  const before = {id:base.id,fit:base.fit,step:base.step,created:base.created,updated:base.updated,v:{},pain:{},photos:[]};
  const after = {id:fit.id,fit:fit.fit,step:fit.step,created:fit.created,updated:fit.updated,v:{},pain:{},photos:[]};
  for (const group of ['v','pain']){
    const old = base[group] || {}, latest = fit[group] || {};
    for (const key of new Set([...Object.keys(old),...Object.keys(latest)])){
      if (sameFitValue(old[key],latest[key])) continue;
      if (Object.hasOwn(old,key)) before[group][key] = old[key];
      if (Object.hasOwn(latest,key)) after[group][key] = latest[key];
    }
  }
  const oldPhotos = new Map((base.photos || []).map(photo => [photo.id,photo]));
  const newPhotos = new Map(fit.photos.map(photo => [photo.id,photo]));
  for (const id of new Set([...oldPhotos.keys(),...newPhotos.keys()])){
    const old = oldPhotos.get(id), latest = newPhotos.get(id);
    if (sameFitValue(old,latest)) continue;
    if (old) before.photos.push(old);
    if (latest) after.photos.push(latest);
  }
  for (const key of ['follow','products','stretches','desktopReport']){
    if (sameFitValue(base[key],fit[key])) continue;
    if (Object.hasOwn(base,key)) before[key] = base[key];
    if (Object.hasOwn(fit,key)) after[key] = fit[key];
  }
  return {base:before,fit:after};
}

async function captureBridgeFit(id, baseline, {full = false} = {}){
  const local = await dbGetMeta(id);
  if (!local?.v || local.studioDeleted || local.desktopRemoved || local.webBridge?.removed || blankFit(local)) return null;
  const prepared = await prepareBridgeRecord(local);
  const fit = bridgeSnapshot(prepared.record);
  fit.updated = Math.max(1,fit.updated,fit.created);
  const known = [];
  for (const assetId of new Set([...bridgeAttachmentIDs(fit),...bridgeAttachmentIDs(baseline)])){
    if (prepared.assets.has(assetId) || await fitStore.hasAsset(assetId)) known.push(assetId);
  }
  const share = window.fitLive?.about(id);
  const live = share?.room || local.liveView ? {
    baseRevision:Object.hasOwn(local,'liveBaseRevision') ? local.liveBaseRevision : local.liveView?.revision ?? null,
    suggest:!!(local.liveSuggest || share?.suggesting),
    // A decision or checkpoint follows any local draft edits. Its receipt
    // must never make an unsubmitted edit look like an acknowledged one.
    ...(baseline && !liveChanges(baseline,fit).length ? local.liveIntent : {})
  } : undefined;
  const packet = {bridge:2,fit,base:baseline || null,known,...(live ? {live} : {}),
    media:await bridgeMedia(fit,full ? new Set() : bridgeAttachmentIDs(baseline),prepared.assets)};
  const wire = baseline && !full ? {...packet,...bridgeDelta(baseline,fit),delta:true} : undefined;
  return {...packet,wire,stamp:local._localRevision};
}

function bridgeStoredFit(current, merged, id, {followOf = merged.follow?.of, originalImages} = {}){
  const updated = Math.max(current?.updated || 0, merged.updated || 0);
  const next = {...current,...merged,id,updated,step:current?.step ?? merged.step};
  const oldPhotos = new Map((current?.photos || []).map(photo => [photo.id,photo]));
  next.photos = merged.photos.map(photo => {
    const original = originalImages?.get(photo.id);
    if (original && original.converted === photo.assetId) return {...photo,...original.source};
    const previous = oldPhotos.get(photo.id);
    return previous?.drive && previous.assetId === photo.assetId ? {...photo,drive:previous.drive} : photo;
  });
  if (merged.follow) next.follow = {...merged.follow,of:followOf};
  else delete next.follow;
  if (!merged.desktopReport) delete next.desktopReport;
  return next;
}

function bridgeRefresh(stored){
  if (S?.id === stored.id && !studioFitBusy(stored.id)){
    activateFit(Object.assign(blank(),upgrade(window.fitLive?.effective(stored) ?? stored)),true);
    renderMain(); showSaved();
  }
  if (!$('#fits').hidden) void listFits().then(renderFits);
}

async function receiveLiveBridge(item, request, id, current){
  const {access} = item;
  if (!access) return {outcome:'blocked',version:null};
  if (!current?.v || blankFit(current)) return {outcome:'removed',version:await bridgeDigest({id:item.fitId,removed:true})};
  if (!request.pull && studioFitBusy(id)) return null;
  const prepared = await prepareBridgeRecord(current);
  const snapshot = await bridgeWindowsSnapshot(prepared.record,item.fitId);
  const initial = current.liveFit || emptyLiveJournal();
  const result = request.pull ? {fit:snapshot,journal:initial} : liveTransition(snapshot,initial,request,access,item.transferId);
  if (result.blocked) return {outcome:'blocked',version:null};
  const {fit,journal} = result;
  const assets = await bridgeReceiveMedia(fit,request.media,prepared.assets,journal.assets);
  if (!assets) return {outcome:'retry-full',version:null};
  const changed = journal !== current.liveFit;
  let stored = current;
  if (changed){
    const followOf = fit.follow && (await bridgeWindowsID(fit.follow.of) || fit.follow.of);
    stored = await changeStoredFit(id,latest => {
      if (latest?._localRevision !== current._localRevision || !request.pull && studioFitBusy(id)) return null;
      const next = bridgeStoredFit(latest,fit,id,{followOf,originalImages:prepared.originalImages});
      return markStudioPending({...next,desktopArchive:false,liveFit:journal,
        webBridge:{...latest.webBridge,id:item.fitId},updated:Math.max(Date.now(),next.updated)},latest);
    },assets,{live:true});
    if (!stored) return null;
    bridgeRefresh(stored);
  } else if ((await dbGetMeta(id))?._localRevision !== current._localRevision) return null;
  const saved = bridgeSnapshot({...stored,photos:fit.photos},item.fitId,fit.follow?.of);
  const media = await bridgeMedia(saved,new Set(request.known || []),assets);
  const live = liveJournalView(journal,saved);
  return {outcome:'stored',version:await bridgeHeadVersion(saved,live),changed,
    payload:{bridge:2,fit:saved,media,conflicts:[],live,room:access.room,...(result.stale ? {reviewStale:true} : {})}};
}

async function receiveBridgeFit(item, request){
  const source = item.fitId;
  if (!bridgeFitID.test(source) || !request.pull && request.fit?.id !== source) throw new Error('This transfer belongs to another fit.');
  if (item.access && (!item.access.author || !item.access.role || request.legacy || !request.pull && item.access.role === 'viewer')){
    return {outcome:'blocked',version:null};
  }
  const id = await bridgeWindowsID(source), current = id && await dbGetMeta(id);
  if (!id || current?.studioDeleted || current?.desktopRemoved || request.pull && (!current?.v || blankFit(current))){
    return {outcome:'removed',version:await bridgeDigest({id:source,removed:true})};
  }
  if (item.access || current?.liveFit) return receiveLiveBridge(item,request,id,current);
  if (!request.pull && studioFitBusy(id)) return null;
  if (request.delta && (!current?.v || !request.base)) return {outcome:'retry-full',version:null};
  const prepared = current?.v ? await prepareBridgeRecord(current) : null;
  const pc = prepared && await bridgeWindowsSnapshot(prepared.record,source);
  if (request.pull){
    const media = await bridgeMedia(pc,new Set(request.known),prepared.assets);
    const version = await bridgeDigest(pc);
    const latest = await dbGetMeta(id);
    if (!latest?.v || latest._localRevision !== current._localRevision) return null;
    return {outcome:'stored',version,payload:{bridge:2,fit:pc,media,conflicts:[]}};
  }
  const newerArchive = !request.base && current?.desktopArchive && (current.desktopSourceUpdated ?? current.updated) > request.fit.updated;
  const recent = current?.webBridge?.received || [];
  const replay = recent.find(entry => entry.transfer === item.transferId);
  let merged = request.fit, conflicts = replay?.conflicts || [];
  if (replay || newerArchive) merged = pc;
  else if (pc && (!current.desktopArchive || request.base)) ({fit:merged,conflicts} = bridgeMerge(request.base,request.fit,pc));
  else if (pc){
    // An older web copy can have a photo that was missing at upload time.
    const cached = new Map(pc.photos.filter(photo => photo.assetId).map(photo => [photo.id,photo.assetId]));
    merged = {...merged,photos:merged.photos.map(photo => !photo.assetId && cached.has(photo.id) ? {...photo,assetId:cached.get(photo.id)} : photo)};
  }
  const assets = await bridgeReceiveMedia(merged,request.media,prepared?.assets);
  if (!assets) return {outcome:'retry-full',version:null};
  const version = await bridgeDigest(merged);
  const changed = !pc || version !== await bridgeDigest(pc) || !!current.desktopArchive || !current.webBridge;
  const followOf = merged.follow && (await bridgeWindowsID(merged.follow.of) || merged.follow.of);
  let stored = current;
  if (!replay){
    stored = await changeStoredFit(id, latest => {
      if (latest?._localRevision !== current?._localRevision || Boolean(latest) !== Boolean(current) || studioFitBusy(id)) return null;
      const next = bridgeStoredFit(latest,merged,id,{followOf,originalImages:prepared?.originalImages});
      const received = [...recent.slice(-15),{transfer:item.transferId,conflicts}];
      next.webBridge = {id:source,received,sourceUpdated:Math.max(latest?.webBridge?.sourceUpdated || 0,request.fit.updated)};
      for (const key of ['desktopArchive','desktopStamp','desktopSourceUpdated','desktopMissing']) delete next[key];
      return changed ? markStudioPending({...next,updated:Math.max(Date.now(),next.updated)},latest) : next;
    },assets);
    if (!stored) return null;
    if (changed) bridgeRefresh(stored);
  }
  const saved = bridgeSnapshot({...stored,photos:merged.photos},source,merged.follow?.of);
  const media = await bridgeMedia(saved,new Set(request.known || []),assets);
  return {outcome:conflicts.length ? 'conflict' : 'stored',version:await bridgeDigest(saved),payload:{bridge:2,fit:saved,media,conflicts},changed};
}

function rememberBridgeReview(id,transfer, conflicts){
  bridgeReview.set(id,{transfer,conflicts});
  refreshBridgeStatus();
}

async function applyBridgeResult(id,request,payload,version,transfer,continuedFrom){
  const local = await dbGetMeta(id);
  if (local?.browserRemoved || !local?.v && (!request.pull || payload?.removed)) return true;
  if (studioFitBusy(id)) return false;
  if (transfer && local?.webBridge?.applied === transfer){
    const prepared = await prepareBridgeRecord(local);
    const unchanged = !payload?.removed && await bridgeHeadVersion(bridgeSnapshot(prepared.record),local.liveView) === version;
    return {applied:true,stamp:unchanged || payload?.removed ? local._localRevision : null};
  }
  if (payload?.removed){
    const stored = await changeStoredFit(id,current => current?._localRevision === local._localRevision && !studioFitBusy(id)
      ? {...current,webBridge:{removed:true,applied:transfer}} : null);
    if (stored) bridgeRefresh(stored);
    return stored ? {applied:true,stamp:stored._localRevision} : false;
  }
  if (payload?.bridge !== 2 || payload.fit?.id !== id) throw new Error('The main PC reply belongs to another fit.');
  const {fit:remote,media,conflicts = [],live,room} = payload;
  if (request.pull && await bridgeHeadVersion(remote,live) !== version) throw new Error('The fit did not match the main PC receipt.');
  const decision = local?.bridgeDecision && [transfer,continuedFrom].includes(local.bridgeDecision.transfer) ? local.bridgeDecision.choice : null;
  if (conflicts.length && !decision){ rememberBridgeReview(id,transfer,conflicts); return false; }
  const prepared = local?.v ? await prepareBridgeRecord(local) : null;
  const mine = prepared && bridgeSnapshot(prepared.record);
  const unresolvedDraft = live && request.pull && mine && !request.base;
  const {fit,conflicts:later} = mine
    ? unresolvedDraft ? {fit:mine,conflicts:[]}
      : bridgeMerge(decision || request.pull ? request.base : request.fit,mine,remote,live || decision === 'browser')
    : {fit:remote,conflicts:[]};
  if (later.length && !decision){ rememberBridgeReview(id,transfer,later); return false; }
  const assets = await bridgeReceiveMedia(fit,media,prepared?.assets);
  if (!assets) return {retryFull:true};
  const synced = await bridgeHeadVersion(fit,live) === version;
  const stored = await changeStoredFit(id,current => {
    if (current?.browserRemoved || Boolean(current) !== Boolean(local) ||
        current?._localRevision !== local?._localRevision || studioFitBusy(id)) return null;
    const next = bridgeStoredFit(current,fit,id,{originalImages:prepared?.originalImages});
    delete next.bridgeDecision;
    next.webBridge = {applied:transfer,synced};
    if (live){
      next.liveView = live;
      next.liveRoom = room;
      if (synced){
        delete next.liveBaseRevision;
        delete next.liveSuggest;
      } else next.liveBaseRevision = current && Object.hasOwn(current,'liveBaseRevision')
        ? current.liveBaseRevision : current?.liveView?.revision ?? null;
      if (request.live?.decision && sameFitValue(request.live.decision,current?.liveIntent?.decision) ||
          request.live?.checkpoint && request.live.checkpoint === current?.liveIntent?.checkpoint){
        delete next.liveIntent;
      }
    }
    return next;
  },assets,{live:true});
  if (!stored) return false;
  bridgeReview.delete(id);
  bridgeRefresh(stored);
  if (payload.reviewStale) document.dispatchEvent(new CustomEvent('fit-live-review-stale',{detail:{id}}));
  return {applied:true,stamp:synced ? stored._localRevision : null};
}

function bridgeReceiptText(id){
  if (bridgeReview.has(id)) return 'Sync changes need review';
  const receipt = window.fitMainSync?.receipt(id), main = window.fitMainSync?.status();
  if (receipt?.state === 'waiting' && main?.online === false) return 'Waiting for the main PC to come online';
  return ({'saved-locally':'Saved in this browser',uploading:'Sending to main PC',waiting:'Waiting for main PC',
    stored:'Stored on main PC','from-main-pc':'Received from main PC','backup-verified':'Backup verified',conflict:'Sync changes need review',
    blocked:'Changes kept here · live access required',
    removed:'Removed on main PC · browser copy kept'})[receipt?.state] || '';
}
function refreshBridgeStatus(){
  if (DESKTOP || !S) return;
  refreshFitStorageNote();
  for (const element of $$('[data-fit-main-id]')){
    const label = bridgeReceiptText(element.dataset.fitMainId);
    if (element.textContent !== label) element.textContent = label;
    element.hidden = !label;
  }
  const line = $('#fit-main-receipt'), status = $('[data-fit-main-status]',line);
  const label = bridgeReceiptText(S.id);
  const main = window.fitMainSync?.status();
  const seen = main?.lastSeen;
  const detail = label && seen && main.online === false ? ` · Last check-in ${new Date(seen).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}` : '';
  if (status.textContent !== label + detail) status.textContent = label + detail;
  $('[data-act="review-main-sync"]',line).hidden = !bridgeReview.has(S.id);
  line.hidden = !label;
}

function bridgeConflictLabel(path){
  if (path[0] === 'photos') return 'Fit photo';
  if (path[0] === 'desktopReport') return 'Saved PDF';
  if (path[0] === 'products') return 'Recommended products';
  if (path[0] === 'stretches') return 'Stretching and strengthening';
  if (path[0] === 'follow') return 'Follow-up';
  const key = path[1] || path[0] || '';
  const end = /_(pre|post|ideal)$/.exec(key)?.[1];
  const row = ALLROWS.find(item => item.k === key.replace(/_(pre|post|ideal)$/,''));
  const phase = {pre:'Pre-fit',post:'Post-fit',ideal:'Ideal'}[end];
  if (row) return [row.label,phase].filter(Boolean).join(' · ');
  if (key === 'staffNote') return 'Staff fitting notes';
  return key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ');
}
function bridgeConflictText(value){
  if (value == null || value === '') return 'Empty';
  if (Array.isArray(value)) return value.map(bridgeConflictText).join(', ').slice(0,300);
  if (typeof value === 'object') return String(value.name || value.tag || value.n || 'Saved value').slice(0,300);
  if (bridgeAssetID.test(String(value))) return 'A different attachment';
  return String(value).slice(0,300);
}
function openBridgeReview(){
  const review = bridgeReview.get(S.id), dialog = $('#fit-main-review');
  if (!review || dialog.open) return;
  dialog.dataset.fit = S.id;
  $('#fit-main-review-fields').innerHTML = review.conflicts.map(({path,browser,pc}) => `<div class="fit-main-conflict">
    <b>${esc(bridgeConflictLabel(path))}</b><div class="fit-main-values"><div><span>Browser</span>${esc(bridgeConflictText(browser))}</div>
    <div><span>Main PC</span>${esc(bridgeConflictText(pc))}</div></div></div>`).join('');
  $('#fit-main-review-status').textContent = '';
  dialog.showModal();
}
async function resolveBridgeReview(choice){
  const dialog = $('#fit-main-review'), id = dialog.dataset.fit, review = bridgeReview.get(id);
  if (!review || (choice !== 'browser' && choice !== 'pc')) return;
  if (!await flushFitSave()){
    $('#fit-main-review-status').textContent = 'Save or export the current draft before resolving these changes.';
    return;
  }
  const next = await changeStoredFit(id,record => record?.v ? {...record,bridgeDecision:{transfer:review.transfer,choice}} : null).catch(() => null);
  if (!next){ $('#fit-main-review-status').textContent = 'The choice could not be saved. Try again.'; return; }
  dialog.close();
  window.fitMainSync?.retry(id);
}
document.addEventListener('fit-main-sync-status',refreshBridgeStatus);
