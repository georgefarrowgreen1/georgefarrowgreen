'use strict';

// The fit record holds metadata and immutable references. Keep attachment
// counts in the same transaction as the fit so a failed save changes neither.
function createFitStore({strict = false, onBlocked} = {}){
  const attachments = 'attachments';
  let opening;

  function db(){
    opening ||= new Promise((resolve, reject) => {
      const request = indexedDB.open('pr-fitting', 2);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('fits')) database.createObjectStore('fits', {keyPath:'id'});
        if (!database.objectStoreNames.contains(attachments)) database.createObjectStore(attachments, {keyPath:'id'});
      };
      request.onblocked = () => onBlocked?.();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => { database.close(); opening = null; };
        database.onclose = () => { opening = null; };
        resolve(database);
      };
    }).catch(error => { opening = null; throw error; });
    return opening;
  }

  function decode(base64){
    if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(base64);
    const binary = atob(base64), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function photoBlob(src){
    if (src instanceof Blob) return src;
    if (typeof src !== 'string') return null;
    const match = /^data:([^,]*);base64,([\s\S]+)$/i.exec(src);
    if (!match) return null;
    try { return new Blob([decode(match[2])], {type:match[1]}); }
    catch (_) { return null; } // Keep unreadable legacy data available for recovery.
  }

  function reportBlob(bytes){
    if (bytes instanceof Blob) return bytes;
    if (ArrayBuffer.isView(bytes) || bytes instanceof ArrayBuffer) return new Blob([bytes], {type:'application/pdf'});
    if (typeof bytes !== 'string') return null;
    try { return new Blob([decode(bytes)], {type:'application/pdf'}); }
    catch (_) { return null; }
  }

  const photoFields = ({_comp, _preview, _thumb, ...photo}) => photo;

  async function prepare(fit){
    const record = {...fit};
    const assets = new Map();
    async function remember(blob){
      const bytes = await blob.arrayBuffer(), type = blob.type;
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      const id = type + ':' + Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
      // Binary records also work in browsers that cannot persist Blob values.
      assets.set(id, {bytes, type});
      return id;
    }
    if (Array.isArray(fit.photos)){
      record.photos = [];
      for (const photo of fit.photos){
        const saved = photoFields(photo);
        const body = photoBlob(saved.src);
        if (body){
          saved.assetId = await remember(body);
          delete saved.src;
        } else if (saved.assetId && !saved.src) delete saved.src;
        record.photos.push(saved);
      }
    }
    if (fit.desktopReport){
      const report = {...fit.desktopReport};
      const body = reportBlob(report.bytes);
      if (body){
        report.assetId = await remember(body);
        delete report.bytes;
      }
      record.desktopReport = report;
    }
    return {record, assets};
  }

  function references(fit, unresolved = false){
    const ids = new Set();
    for (const photo of fit?.photos || []) if (photo?.assetId && (!unresolved || !photo.src)) ids.add(photo.assetId);
    const report = fit?.desktopReport;
    if (report?.assetId && (!unresolved || !report.bytes)) ids.add(report.assetId);
    return ids;
  }

  async function changeFit(id, change, assets, removing){
    const database = await db();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(['fits', attachments], 'readwrite', strict ? {durability:'strict'} : undefined);
      const fits = transaction.objectStore('fits'), media = transaction.objectStore(attachments);
      let result = null, failure;
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = event => { failure ||= event.target.error; };
      transaction.onabort = () => reject(failure || transaction.error || new DOMException('The fit save was interrupted.', 'AbortError'));

      function abort(error){
        failure ||= error;
        try { transaction.abort(); } catch (_) { /* It can already be aborting. */ }
      }

      function adjust(assetId, delta){
        const read = media.get(assetId);
        read.onsuccess = () => {
          try {
            const before = read.result;
            if (!before && delta < 0) return;
            const refs = (before?.refs || 0) + delta;
            if (refs <= 0) media.delete(assetId);
            else {
              const body = before || assets?.get(assetId);
              if (!body?.bytes) throw new Error('The fit contains a missing attachment.');
              media.put({id:assetId, bytes:body.bytes, type:body.type, refs});
            }
          } catch (error){ abort(error); }
        };
      }

      const request = fits.get(id);
      request.onsuccess = () => {
        try {
          const current = request.result;
          const before = references(current);
          result = removing ? null : change(current);
          if (removing){ if (current) fits.delete(id); }
          else {
            if (result == null) { result = null; return; }
            if (result.id !== id) throw new Error('The fit has a different identifier.');
            fits.put(result);
          }
          const after = references(result);
          for (const assetId of before) if (!after.has(assetId)) adjust(assetId, -1);
          for (const assetId of after) if (!before.has(assetId)) adjust(assetId, 1);
        } catch (error){ abort(error); }
      };
    });
  }

  const update = (id, change, assets) => changeFit(id, change, assets, false);
  const remove = id => changeFit(id, null, null, true);

  const requestValue = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const asBlob = stored => stored?.bytes ? new Blob([stored.bytes], {type:stored.type}) : null;

  async function asset(id){
    const media = (await db()).transaction(attachments).objectStore(attachments);
    return asBlob(await requestValue(media.get(id)));
  }

  async function hasAsset(id){
    const media = (await db()).transaction(attachments).objectStore(attachments);
    return (await requestValue(media.getKey(id))) !== undefined;
  }

  function dataURL(blob){
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  async function readBlobs(media, ids){
    return new Map(await Promise.all([...ids].map(async id => {
      const blob = asBlob(await requestValue(media.get(id)));
      if (!blob) throw new Error('The fit contains a missing attachment.');
      return [id, blob];
    })));
  }

  async function expand(fit, blobs){
    if (!fit) return fit;
    const full = {...fit};
    if (Array.isArray(fit.photos)){
      full.photos = [];
      for (const photo of fit.photos){
        const {assetId, ...original} = photoFields(photo);
        if (original.src instanceof Blob) original.src = await dataURL(original.src);
        else if (assetId && !original.src) original.src = await dataURL(blobs.get(assetId));
        full.photos.push(original);
      }
    }
    if (fit.desktopReport){
      const {assetId, ...report} = fit.desktopReport;
      const blob = report.bytes instanceof Blob ? report.bytes : !report.bytes && blobs.get(assetId);
      if (blob) report.bytes = new Uint8Array(await blob.arrayBuffer());
      full.desktopReport = report;
    }
    return full;
  }

  async function materialize(fit){
    const ids = references(fit, true);
    if (!ids.size) return expand(fit, new Map());
    const media = (await db()).transaction(attachments).objectStore(attachments);
    return expand(fit, await readBlobs(media, ids));
  }

  async function read(id){
    const transaction = (await db()).transaction(['fits', attachments]);
    // Capture the fitting metadata and its attachments together so a concurrent
    // edit can't remove an asset between reading the two stores.
    const {fit, blobs} = await new Promise((resolve, reject) => {
      const request = transaction.objectStore('fits').get(id);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const fit = request.result;
        readBlobs(transaction.objectStore(attachments), references(fit, true))
          .then(blobs => resolve({fit, blobs}), reject);
      };
    });
    return expand(fit, blobs);
  }

  return {db, prepare, update, remove, asset, hasAsset, read, materialize};
}
