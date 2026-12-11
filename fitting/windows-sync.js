// Exchange saved fits with Windows through the private Fit Studio API.
// Each transfer and its reply use a fresh key and distinct authenticated paths.
'use strict';

(() => {
  const status = $('#fit-windows-sync-status');
  const base = 'api/windows-sync/';
  const ledgerKey = 'pr-fitting-windows-sent';
  const mainKey = 'pr-fitting-main-pc';
  const queueNotice = 'pr-fitting-main-receipt';
  const chunkSize = 4 * 1024 * 1024;
  const maxPulls = 8;
  const fitID = /^[A-Za-z0-9_-]{1,92}$/;
  const headVersion = /^[a-f0-9]{32}$/;
  const encode = new TextEncoder();
  const inspected = new Map();
  const receipts = new Map();
  const skippedPulls = new Set();
  const requestedPulls = new Set();
  let heads = new Map();
  let headsCheckedAt = 0;
  const retryFits = new Set();
  let retryAll = false;
  let main = null;
  let mainStatus = null;
  let mainRequired = false;
  let announcing;
  let replyCache;
  let clock;
  let running = false;
  let again = false;
  let pendingPair;

  function say(words) {
    if (status.textContent !== words) status.textContent = words;
    status.hidden = !words;
  }

  function sentFits() {
    try { return new Map(JSON.parse(lsGet(ledgerKey) || '[]')); }
    catch (_) { return new Map(); }
  }

  function fromBase64(text) {
    return Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')), char => char.charCodeAt(0));
  }

  function toBase64(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }

  async function request(path, options) {
    let response;
    try {
      response = await fetch(base + path, {credentials:'same-origin',cache:'no-store',
        signal:AbortSignal.timeout?.(60000),...options});
    } catch(cause){
      const error = new Error('Fit Studio could not connect to Windows.',{cause});
      error.connectionLost = true;
      throw error;
    }
    if (!response.ok) {
      const error = new Error('Fit Studio could not connect to Windows.');
      error.status = response.status;
      throw error;
    }
    return response;
  }

  async function newTransferKey(device) {
    const publicKey = await crypto.subtle.importKey('spki', fromBase64(device.publicKey),
      {name:'RSA-OAEP', hash:'SHA-256'}, false, ['wrapKey']);
    const key = await crypto.subtle.generateKey({name:'AES-GCM',length:256}, true, ['encrypt']);
    const wrappedKey = toBase64(await crypto.subtle.wrapKey('raw', key, publicKey, {name:'RSA-OAEP'}));
    return {key, wrappedKey};
  }

  async function sealPart(key, path, content) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv,
      additionalData:encode.encode(path)}, key, content));
    const body = new Uint8Array(iv.length + ciphertext.length);
    body.set(iv);
    body.set(ciphertext, iv.length);
    return body;
  }

  const putJSON = (path, body) => request(path, {method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const putPart = (path, body) => request(path, {method:'PUT',headers:{'Content-Type':'application/octet-stream'},body});

  async function sendFit(device, fit) {
    const snapshot = new Blob([JSON.stringify(fit)]);
    const count = Math.ceil(snapshot.size / chunkSize);
    if (count > 256) throw new Error('The fit is too large to sync.');
    const transferId = crypto.randomUUID().replace(/-/g,'');
    const route = `transfer/${device.id}/${fit.id}/${fit.updated}/${transferId}/`;
    const {key,wrappedKey} = await newTransferKey(device);
    for (let part = 0; part < count; part++) {
      const content = await snapshot.slice(part * chunkSize, (part + 1) * chunkSize).arrayBuffer();
      const body = await sealPart(key, `${fit.id}/${fit.updated}/${transferId}/${part}`, content);
      await putPart(route + part, body);
    }
    await putJSON(route + 'manifest', {count,wrappedKey});
  }

  // The outbox has its own database so an open tab with the older fit schema
  // does not block delivery. Ciphertext is written before the first upload.
  let openingQueue;
  function queueDatabase() {
    openingQueue ||= new Promise((resolve, reject) => {
      const opening = indexedDB.open('pr-fitting-main-outbox',1);
      opening.onupgradeneeded = () => {
        opening.result.createObjectStore('fits',{keyPath:'id'});
        opening.result.createObjectStore('chunks');
      };
      opening.onsuccess = () => {
        const database = opening.result;
        database.onversionchange = () => { database.close(); openingQueue = null; };
        database.onclose = () => { openingQueue = null; };
        resolve(database);
      };
      opening.onerror = () => reject(opening.error);
    }).catch(error => { openingQueue = null; throw error; });
    return openingQueue;
  }

  async function queueRead(store, read) {
    const db = await queueDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(store,'readonly');
      const reading = read(transaction.objectStore(store));
      transaction.oncomplete = () => resolve(reading.result);
      transaction.onabort = () => reject(transaction.error || reading.error);
    });
  }

  async function saveReceipt(previous, next, chunks = []) {
    const db = await queueDatabase();
    const row = await new Promise((resolve, reject) => {
      const transaction = db.transaction(['fits','chunks'],'readwrite',{durability:'strict'});
      const fits = transaction.objectStore('fits'), parts = transaction.objectStore('chunks');
      const reading = fits.get(next.id);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error || new Error('The Windows sync queue could not be saved.'));
      reading.onsuccess = () => {
        const current = reading.result;
        if (current?.generation !== previous?.generation) { result = current; return; }
        result = {...next,generation:crypto.randomUUID()};
        fits.put(result);
        if (current?.job && current.job.transferId !== result.job?.transferId){
          const {transferId,count} = current.job;
          for (let part = 0; part < count; part++) parts.delete([transferId,part]);
        }
        chunks.forEach((bytes,part) => parts.put(bytes,[result.job.transferId,part]));
      };
    });
    if (row) receipts.set(row.id,row);
    announceMain();
    if (row) lsSet(queueNotice,JSON.stringify({id:row.id,generation:row.generation}));
    return row;
  }

  async function loadReceipts() {
    const saved = await queueRead('fits',store => store.getAll());
    receipts.clear();
    for (const row of saved) receipts.set(row.id,row);
  }

  function knownStamp(summary) {
    return summary?._localRevision || summary?.localRevision || `${summary?.updated || 0}:${summary?.photoCopies ?? ''}`;
  }

  function receipt(id) {
    const row = receipts.get(id), head = heads.get(id);
    const summary = INDEX?.get(id);
    if ((!summary || summary.b) && !row) return null;
    if (!main) return mainRequired ? {state:'saved-locally'} : null;
    if (!row || row.target !== main.id) return {state:'saved-locally'};
    const {job,at,version} = row;
    if (row.noAccess || window.fitLive?.denied(id)) return {state:'blocked',version,at};
    if (row.removed) return {state:'removed',version,at};
    if (job?.request.pull && !summary) return {state:'receiving'};
    const stamp = summary && knownStamp(summary);
    if (job?.phase === 'conflict') return {state:'conflict',version,at};
    if (stamp && stamp !== (job ? job.stamp : row.stamp)) return {state:'saved-locally'};
    if (job?.phase === 'uploading') return {state:'uploading'};
    if (job?.phase === 'waiting' || head?.version && version && head.version !== version && job?.phase !== 'stored') return {state:'waiting'};
    const receivedVersion = job?.receivedVersion || version;
    if (!receivedVersion) return {state:'saved-locally'};
    const backup = Boolean(head?.version === receivedVersion && head.backup);
    const fromMain = row.receivedFromMain === true;
    const state = backup ? 'backup-verified' : fromMain ? 'from-main-pc' : 'stored';
    return {state,version:receivedVersion,at:job?.receivedAt || at,backup,fromMain};
  }

  function refreshMainStatus() {
    if (main || mainRequired){
      const waiting = [...(INDEX?.keys() || [])].filter(id => {
        if (INDEX.get(id)?.b) return false;
        const state = receipt(id)?.state;
        return state === 'saved-locally' || state === 'waiting' || state === 'uploading';
      }).length;
      let receiving = 0;
      for (const [id,head] of heads){
        if (canDiscover(id,head,INDEX)) receiving++;
      }
      mainStatus = {id:main?.id || null,lastSeen:main?.lastSeen || null,waiting,receiving,
        online:main?.lastSeen ? Date.now() - main.lastSeen < 120000 : null,needsMain:!main};
    } else mainStatus = null;
  }

  function announceMain() {
    announcing ||= setTimeout(() => {
      announcing = null;
      refreshMainStatus();
      document.dispatchEvent(new CustomEvent('fit-main-sync-status',{detail:mainStatus}));
    },80);
  }

  window.fitMainSync = {
    receipt,
    status:() => mainStatus,
    retry(id){
      if (id) retryFits.add(id);
      else retryAll = true;
      schedule();
    },
    receive(id){
      if (!fitID.test(id)) return;
      skippedPulls.delete(id);
      requestedPulls.add(id);
      retryFits.add(id);
      schedule();
    }
  };

  function setMain(value, required) {
    if (value?.id !== main?.id){ heads = new Map(); headsCheckedAt = 0; }
    main = value?.id ? {id:value.id,lastSeen:Number.isSafeInteger(value.lastSeen) ? value.lastSeen : null} : null;
    mainRequired = !!required;
    lsSet(mainKey,JSON.stringify({main,required:mainRequired}));
    announceMain();
  }

  async function readHeads(device) {
    const seen = new Map();
    const cursors = new Set();
    let cursor;
    do {
      const query = cursor ? '?'+new URLSearchParams({cursor}) : '';
      const page = await (await request(`heads/${device.id}${query}`)).json();
      if (!Array.isArray(page.items)) throw new Error('The main PC sync list was unreadable.');
      for (const item of page.items){
        if (!fitID.test(item.fitId || '') || !headVersion.test(item.version || '')) continue;
        seen.set(item.fitId,{version:item.version,backup:item.backup === true,deleted:item.deleted === true,live:item.live === true});
      }
      cursor = page.cursor;
      if (cursor && cursors.has(cursor)) throw new Error('The main PC repeated a sync page.');
      if (cursor) cursors.add(cursor);
    } while (cursor);
    return seen;
  }

  const routeFor = job => `${job.target}/${job.fitId}/${job.revision}/${job.transferId}/`;

  function comparableFit({updated,step,_localRevision,...fit}) {
    return JSON.stringify(fit,(_key,value) => value && typeof value === 'object' && !Array.isArray(value) ?
      Object.fromEntries(Object.keys(value).sort().map(key => [key,value[key]])) : value);
  }

  async function queueJob(row, device, payload, request, revision, options) {
    const snapshot = new Blob([JSON.stringify(payload)]);
    const count = Math.ceil(snapshot.size / chunkSize);
    if (count > 256) throw new Error('The fit is too large to sync.');
    const transferId = crypto.randomUUID().replace(/-/g,'');
    const {key,wrappedKey} = await newTransferKey(device);
    const job = {target:device.id,fitId:row.id,revision,transferId,count,wrappedKey,
      key:await crypto.subtle.exportKey('raw',key),request,phase:'uploading',continuedFrom:row.continuedFrom,...options};
    const chunks = [];
    for (let part = 0; part < count; part++){
      const path = `${job.fitId}/${revision}/${transferId}/${part}`;
      const bytes = await snapshot.slice(part * chunkSize,(part + 1) * chunkSize).arrayBuffer();
      chunks.push((await sealPart(key,path,bytes)).buffer);
    }
    const current = await saveReceipt(row,{...row,target:device.id,job},chunks);
    if (!current?.job || current.job.target !== device.id) return row;
    return current;
  }

  async function prepareJob(row, fitSummary, device) {
    const options = {full:row.forceFull || row.target !== device.id || !row.base};
    const captured = await captureBridgeFit(row.id,row.base || null,options);
    if (!captured) return row;
    const {stamp,wire,...payload} = captured;
    if (!Number.isSafeInteger(payload.fit?.updated) || payload.fit.updated < 0 || payload.fit.id !== row.id){
      throw new Error('The fit could not be queued for the main PC.');
    }
    const head = heads.get(row.id);
    const same = row.base && comparableFit(payload.fit) === comparableFit(row.base);
    const command = payload.live?.decision || payload.live?.checkpoint;
    const room = window.fitLive?.roomFor(row.id);
    if (room && !command && (same || room.role === 'viewer' && !row.base)){
      if (head && (!row.live || head.version !== row.version)) return preparePull(row,head,device,true);
      if (same) return saveReceipt(row,{...row,stamp:stamp || knownStamp(fitSummary)});
    }
    if (room?.role === 'viewer') return saveReceipt(row,{...row,noAccess:room.revision});
    if (!command && !options.full && row.version && row.stamp && same && (!head || head.version === row.version) &&
        !Object.keys(payload.media).length){
      // Moving between steps or replacing the local save stamp changes no
      // data the main PC needs. Retain the receipt for that same content.
      return saveReceipt(row,{...row,stamp:stamp || knownStamp(fitSummary)});
    }
    const {fit,base,known,live} = payload;
    return queueJob(row,device,wire || payload,{bridge:2,fit,base,known,...(live ? {live} : {})},fit.updated,
      {stamp:stamp || knownStamp(fitSummary),full:options.full});
  }

  function canDiscover(id, head, indexed) {
    const row = receipts.get(id);
    return !head.deleted && !window.fitLive?.denied(id) && !indexed?.has(id) && !skippedPulls.has(id) &&
      (!row?.removed || restoredHead(row,head));
  }

  function restoredHead(row, head) {
    return head && !head.deleted && head.version !== row.version;
  }

  async function preparePull(row, head, device, restoring = false) {
    // A cached summary can disappear while another tab is applying a receipt.
    // Consult the real fit store only for a new pull, including tombstones.
    let local = await dbGetMeta(row.id);
    if (requestedPulls.has(row.id) && local?.browserRemoved){
      local = await changeStoredFit(row.id,current => current?.browserRemoved ? {id:row.id} : null);
    }
    if (local?.browserRemoved || local?.v && !restoring){
      skippedPulls.add(row.id);
      return row;
    }
    const payload = {bridge:2,pull:true,known:[]};
    const next = await queueJob(row,device,payload,{...payload,base:row.base || null},Math.max(1,Date.now()),{stamp:head.version,full:true});
    if (next.job) requestedPulls.delete(row.id);
    return next;
  }

  async function acknowledgeResult(job) {
    try { await request(`result/${routeFor(job)}manifest`,{method:'DELETE'}); }
    catch(error){ if (![403,404].includes(error.status)) throw error; }
  }

  async function cleanResults(row) {
    for (const job of row.cleanup) await acknowledgeResult(job);
    return saveReceipt(row,{...row,cleanup:null});
  }

  async function cancelOldTransfer(job) {
    try {
      await request(`transfer/${routeFor(job)}status`,{method:'DELETE',signal:AbortSignal.timeout?.(5000)});
    } catch(_){}
  }

  async function retargetReceipt(row, device) {
    if (row.cleanup) row = await cleanResults(row);
    if (row.target === device.id) return row;
    const retired = [...(row.retired || [])];
    if (row.job){
      const {target,fitId,revision,transferId} = row.job;
      retired.push({target,fitId,revision,transferId});
      void cancelOldTransfer(row.job);
    }
    return saveReceipt(row,{...row,target:device.id,job:null,version:null,stamp:null,forceFull:true,blocked:null,retired});
  }

  async function readResult(job, {count,version}) {
    if (replyCache?.id === job.transferId && replyCache.version === version) return replyCache.payload;
    const key = await crypto.subtle.importKey('raw',job.key,{name:'AES-GCM'},false,['decrypt']);
    const decoder = new TextDecoder('utf-8',{fatal:true});
    const parts = [];
    const resultRoute = `result/${routeFor(job)}`;
    let length = 0;
    for (let part = 0; part < count; part++){
      const response = await request(resultRoute + part);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength <= 28 || bytes.byteLength > chunkSize + 28) throw new Error('A reply from the main PC was unreadable.');
      const aad = `result/${job.fitId}/${job.revision}/${job.transferId}/${part}`;
      const clear = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),
        additionalData:encode.encode(aad)},key,bytes.subarray(12));
      length += clear.byteLength;
      parts.push(decoder.decode(clear,{stream:true}));
    }
    parts.push(decoder.decode());
    const payload = JSON.parse(parts.join(''));
    if (payload?.bridge !== 2 || payload.fit?.id !== job.fitId) throw new Error('The reply belongs to a different fit.');
    if (length <= 8 * 1024 * 1024) replyCache = {id:job.transferId,version,payload};
    return payload;
  }

  async function finishJob(row, result) {
    const {job} = row;
    if (!Number.isInteger(result.count) || result.count < 0 || result.count > 256){
      throw new Error('The main PC returned an invalid receipt.');
    }
    const cleanup = {target:job.target,fitId:job.fitId,revision:job.revision,transferId:job.transferId};
    if (result.outcome === 'blocked' && result.version === null && result.count === 0){
      const noAccess = window.fitLive?.roomFor(row.id)?.revision || true;
      const next = await saveReceipt(row,{...row,job:null,noAccess,cleanup:[cleanup]});
      if (next?.cleanup) await cleanResults(next);
      return;
    }
    if (result.outcome === 'retry-full'){
      await saveReceipt(row,{...row,job:null,cleanup:[cleanup],stamp:null,forceFull:true,blocked:job.full ? job.stamp : null});
      if (!job.full) again = true;
      return;
    }
    if (!['stored','conflict','removed'].includes(result.outcome) ||
        !(typeof result.version === 'string' || result.outcome === 'removed' && result.version === null)){
      throw new Error('The main PC returned an invalid receipt.');
    }
    if (!result.count && result.outcome !== 'removed'){
      // State from an earlier run may survive after the encrypted reply has
      // been collected. Ask again using the local fit and last common base.
      await saveReceipt(row,{...row,job:null,forceFull:true,stamp:null});
      again = true;
      return;
    }
    const phase = result.outcome === 'conflict' ? 'conflict' : 'stored';
    const latest = job.phase === phase ? row : await saveReceipt(row,{...row,job:{...job,phase,
      receivedVersion:result.version,receivedAt:Date.now()}});
    if (latest?.job?.transferId !== job.transferId) return;
    if (studioFitBusy(job.fitId) && result.outcome !== 'conflict') return;
    const removed = result.outcome === 'removed';
    const payload = removed ? {bridge:2,removed:true} : await readResult(job,result);
    const applied = await applyBridgeResult(job.fitId,job.request,payload,result.version,job.transferId,job.continuedFrom);
    if (applied?.retryFull){
      await saveReceipt(latest,{...latest,job:null,retired:[...(latest.retired || []),cleanup],stamp:null,forceFull:true,
        continuedFrom:job.continuedFrom || job.transferId,blocked:job.continuedFrom ? job.stamp : null});
      if (replyCache?.id === job.transferId) replyCache = null;
      if (!job.continuedFrom) again = true;
      return;
    }
    if (!(applied === true || applied?.applied)) return;
    const next = await saveReceipt(latest,{...latest,job:null,cleanup:[...(latest.retired || []),cleanup],retired:null,base:payload.fit || row.base,
      stamp:applied === true ? job.stamp : applied.stamp,
      version:result.version,at:Date.now(),forceFull:false,blocked:null,noAccess:null,continuedFrom:null,removed,live:!!payload.live,
      receivedFromMain:!removed && (job.request.pull || row.receivedFromMain)});
    if (replyCache?.id === job.transferId) replyCache = null;
    if (next?.cleanup?.at(-1)?.transferId === job.transferId) await cleanResults(next);
  }

  async function advanceJob(row) {
    const {job} = row, path = `transfer/${routeFor(job)}`;
    const remote = await (await request(path+'status')).json();
    if (remote.head?.version) heads.set(row.id,{...remote.head,deleted:remote.head.deleted === true});
    if (remote.result) return finishJob(row,remote.result);
    if (!remote.queued){
      if (!Array.isArray(remote.parts) || remote.parts.some(part => !Number.isInteger(part) || part < 0 || part >= job.count)){
        throw new Error('The main PC returned an invalid upload list.');
      }
      const staged = new Set(remote.parts);
      for (let part = 0; part < job.count; part++){
        if (staged.has(part)) continue;
        const bytes = await queueRead('chunks',store => store.get([job.transferId,part]));
        if (!bytes) return;
        await putPart(path+part,new Uint8Array(bytes));
      }
      await putJSON(path+'manifest',{count:job.count,wrappedKey:job.wrappedKey,...(job.request.pull ? {pull:true} : {})});
      again = true;
    }
    if (job.phase !== 'waiting') await saveReceipt(row,{...row,job:{...job,phase:'waiting'}});
  }

  async function syncMain(device) {
    const operation = async () => {
      await loadReceipts();
      const indexed = await index();
      if (retryAll || retryFits.size || Date.now() - headsCheckedAt >= 10000){
        heads = await readHeads(device);
        headsCheckedAt = Date.now();
      }
      const retryEverything = retryAll;
      retryAll = false;
      const fits = [...indexed.values()].filter(fit => !fit.b && fit.id !== 'sample').sort((a,b) =>
        Number(b.id === S?.id) - Number(a.id === S?.id) || b.updated - a.updated);
      let slots = maxPulls - [...receipts.values()].filter(row => row.job?.request.pull && row.target === device.id).length;
      let failed = false;
      let disconnected = false;
      for (const fit of fits){
        let row = receipts.get(fit.id) || {id:fit.id};
        const retried = retryFits.delete(fit.id) || retryEverything;
        try {
          if (row.target && row.target !== device.id){
            row = await retargetReceipt(row,device);
          }
          if (row.cleanup) row = await cleanResults(row);
          const {room,head:stateHead,restricted} = window.fitLive?.about(row.id) || {};
          const head = room && stateHead?.version ? stateHead : heads.get(row.id);
          if (restricted) continue;
          if (row.noAccess){
            if (!retried && (!room || row.noAccess === room.revision)) continue;
            row = await saveReceipt(row,{...row,noAccess:null});
          }
          if (row.removed){
            if (!row.job && slots > 0 && restoredHead(row,head)){
              row = await preparePull(row,head,device,true);
              if (row.job) slots--;
            }
          } else if (!row.job && (fit.liveIntent || room && !row.live || row.stamp !== knownStamp(fit) ||
              head?.version && head.version !== row.version) &&
              (retried || row.blocked !== knownStamp(fit))){
            row = await prepareJob(row,fit,device);
          }
          if (row.job?.target === device.id) await advanceJob(row);
        } catch(error){
          if (error.status === 403 && window.fitLive?.isShared(fit.id,fit)){
            await saveReceipt(row,{...row,job:null,noAccess:window.fitLive.roomFor(row.id)?.revision || true});
            continue;
          }
          failed = true;
          if (error.connectionLost || error.status >= 500 || error.status === 401){ disconnected = true; break; }
        }
      }
      // A fit removed from this browser can still have an earlier durable
      // delivery waiting for acknowledgement. Finish it without importing
      // anything back into the browser or starting a second delivery.
      for (const row of receipts.values()){
        if (disconnected) break;
        if (indexed.has(row.id) || !(row.job || row.cleanup)) continue;
        try {
          if (row.target !== device.id){
            await retargetReceipt(row,device);
            continue;
          }
          if (row.job) await advanceJob(row);
          if (row.cleanup) await cleanResults(row);
        } catch(error){
          failed = true;
          if (error.connectionLost || error.status >= 500 || error.status === 401){ disconnected = true; break; }
        }
      }
      slots = maxPulls - [...receipts.values()].filter(row => row.job?.request.pull && row.target === device.id).length;
      let inspectedHeads = 0;
      if (!disconnected) for (const [id,head] of heads){
        if (slots <= 0) break;
        if (!canDiscover(id,head,indexed)) continue;
        const row = receipts.get(id) || {id};
        const retried = retryFits.delete(id) || retryEverything;
        if (row.job || row.cleanup || !retried && row.blocked === head.version) continue;
        if (++inspectedHeads > maxPulls * 3){ again = true; break; }
        try {
          const next = await preparePull(row,head,device);
          if (!next.job) continue;
          slots--;
          await advanceJob(next);
        } catch(error){
          failed = true;
          if (error.connectionLost || error.status >= 500 || error.status === 401) break;
        }
      }
      announceMain();
      refreshMainStatus();
      const waiting = mainStatus?.waiting || 0;
      const receiving = mainStatus?.receiving || 0;
      const incoming = receiving === 1 ? '1 fit' : `${receiving} fits`;
      say(failed ? 'Some fits are waiting to sync with the main PC. Fit Studio will retry automatically.' :
        waiting ? `${waiting} ${waiting === 1 ? 'fit is' : 'fits are'} waiting for the main PC.` :
        receiving ? mainStatus.online === false ? `Waiting for the main PC to send ${incoming}.` : `Receiving ${incoming} from the main PC…` :
        'Automatic sync with the main PC is on.');
    };
    if (navigator.locks?.request){
      await navigator.locks.request('pr-fitting-main-outbox',{ifAvailable:true},async lock => {
        if (lock) await operation();
        else {
          await loadReceipts();
          announceMain();
          schedule(2500);
        }
      });
    } else await operation();
  }

  async function sync() {
    if (running) { again = true; return; }
    running = true;
    try {
      const {devices,main:target,mainRequired:required} = await (await request('devices')).json();
      const device = devices.find(item => item.id === target?.id);
      setMain(device ? target : null,required);
      if (device) { await syncMain(device); return; }
      if (required){ say('Saved fits are waiting for a main PC to be connected.'); return; }
      if (!devices.length) { say(''); return; }
      const ids = await tx('readonly', store => store.getAllKeys());
      const indexed = await index();
      const active = new Set(devices.map(device => device.id));
      const sent = new Map([...sentFits()].filter(([key]) => active.has(key.split('/')[0])));
      let failed = false;
      for (const id of ids) {
        if (id === 'sample') continue;
        const summary = indexed.get(id), recent = inspected.get(id);
        const current = summary && `${summary.updated}:${summary.photoCopies}`;
        const recipients = devices.map(device => ({device, slot:`${device.id}/${id}`}));
        if (recent && current === recent.current && recipients.every(({slot}) => sent.get(slot) === recent.stamp)) continue;
        const fit = await dbGet(id);
        if (!fit?.v || blankFit(fit)) continue;
        const revision = fit.updated || fit.created || 0;
        const stamp = `${revision}:${(fit.photos || []).filter(photo => photo.src).length}`;
        inspected.set(id, {current, stamp});
        for (const {device, slot} of recipients) {
          if (sent.get(slot) === stamp) continue;
          try {
            say('Sending fits to Windows…');
            await sendFit(device, {...portableFit(fit), updated:revision});
            sent.set(slot, stamp);
            lsSet(ledgerKey, JSON.stringify([...sent]));
          } catch (_) { failed = true; }
        }
      }
      say(failed ? 'Some fits are waiting to sync to Windows. Fit Studio will retry automatically.'
        : 'Automatic Windows sync is on.');
    } catch (_) {
      if (main || mainRequired || !status.hidden) say('Windows sync will resume when Fit Studio can connect.');
    } finally {
      running = false;
      if (again) { again = false; schedule(1000); }
    }
  }

  function schedule(delay = 0) {
    clearTimeout(clock);
    clock = setTimeout(sync, delay);
  }

  const dialog = $('#win-pair'), confirm = $('#win-pair-confirm'), notice = $('#win-pair-status');
  $('#win-pair-cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!dialog.open) pendingPair = null; });
  confirm.addEventListener('click', async () => {
    const pair = pendingPair;
    if (!pair) return;
    confirm.disabled = true;
    notice.hidden = false;
    notice.textContent = 'Connecting…';
    try {
      const [, id, publicKey] = pair;
      await request('devices', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id, publicKey})
      });
      schedule();
      if (pendingPair !== pair) return;
      notice.textContent = 'Connected. Your fits will sync automatically.';
      setTimeout(() => { if (pendingPair === pair) dialog.close(); }, 900);
    } catch (_) {
      if (pendingPair !== pair) return;
      notice.textContent = 'The Windows app could not connect. Check the connection and try again.';
      confirm.disabled = false;
    }
  });

  function pairing() {
    const pair = /^#connect-windows=([a-f0-9]{64})\.([A-Za-z0-9_-]{300,512})$/.exec(location.hash);
    if (!pair) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    pendingPair = pair;
    $('#win-pair-code').textContent = pair[1].slice(0, 8).toUpperCase();
    confirm.disabled = false;
    notice.hidden = true;
    if (!dialog.open) dialog.showModal();
  }

  pairing();
  addEventListener('hashchange', pairing);
  document.addEventListener('fit-studio-saved', () => { if (main) announceMain(); schedule(1200); });
  document.addEventListener('focusout', event => {
    if (main && event.target.matches('#main input,#main textarea,#main select')) schedule(500);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  addEventListener('online', () => schedule());
  addEventListener('storage',event => {
    if (!main || event.key !== queueNotice || !event.newValue) return;
    try {
      const {id} = JSON.parse(event.newValue);
      if (typeof id === 'string') void queueRead('fits',store => store.get(id)).then(row => {
        if (row) receipts.set(id,row);
        announceMain();
      }).catch(() => {});
    } catch(_){}
  });
  setInterval(() => { if (!document.hidden) schedule(); }, 30000);
  setInterval(() => {
    if (!running && !document.hidden && S && window.fitLive?.about(S.id).room) schedule();
  }, 1800);
  try {
    const saved = JSON.parse(lsGet(mainKey) || 'null');
    main = saved?.main || null;
    mainRequired = !!saved?.required;
  } catch(_){}
  if (main) void loadReceipts().then(announceMain).catch(() => {});
  schedule();
})();
