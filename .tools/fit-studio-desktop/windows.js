'use strict';

// Runs only in the installed app. A main PC merges web changes into shared fits.
// Legacy transfers still maintain a local web copy.
(() => {
  const desktop = window.fitStudioDesktop;
  const card = $('#drive-card');
  if (!desktop || !card) return;

  const library = $('#fits').classList.contains('windows-library');
  const sidebarTitle = $('#windows-library-sync-title');
  const sidebarMessage = $('#windows-library-sync-message');
  const sidebarSync = library ? $('#fits [data-act="windows-web-sync"]') : null;
  const libraryNotice = $('#windows-library-notice');
  const supportsWebSync = typeof desktop.syncInfo === 'function';
  const supportsLiveFits = typeof desktop.liveFitRequest === 'function';
  const scanKey = 'pr-fitting-windows-scan';
  const scanInterval = 30_000;
  let seen = new Map();
  try {
    seen = new Map(JSON.parse(lsGet(scanKey) || '[]'));
  } catch (_) {}

  let info = {name:null, isWindows:false, launchAtSignIn:false};
  let web = {status:'disconnected'};
  let ready = false;
  let scanning = false;
  let syncingWeb = false;
  let webOffline = false;
  let changingWeb = false;
  let webGeneration = 0;
  let inboxCursor;
  let bridgeHeadsScanned = false;
  let bridgeHeadTimer;
  const bridgeHeads = new Set(), sentBridgeHeads = new Map();
  let quickPairCheckUntil = 0;
  let changingFolder = false;
  let restoringBackup = false;
  let folderGeneration = 0;
  let pendingWrites = Promise.resolve();

  function serializeWrite(work) {
    const next = pendingWrites.then(work);
    pendingWrites = next.catch(() => {});
    return next;
  }

  function mountCard() {
    if (card.firstChild) return;
    const sync = `
      <button type="button" class="btn sm dark" data-act="windows-connect" hidden>Connect web sync</button>
      <button type="button" class="btn sm dark" data-act="windows-web-sync" hidden>Sync now</button>
    `;
    const webActions = `
      <button type="button" class="btn sm ghost" data-act="windows-web">Open web app</button>
      <button type="button" class="btn sm" data-act="windows-main-pc" hidden>Make this the main PC</button>
      <button type="button" class="btn sm ghost" data-act="windows-unlink" hidden>Disconnect web sync</button>
    `;
    const drive = `
      <p id="windows-drive-source" class="hint"></p>
      <div class="row-btns windows-settings-actions">
        <button type="button" class="btn sm" data-act="windows-folder">Choose Drive folder…</button>
        <button type="button" class="btn sm" data-act="windows-sync" hidden>${supportsWebSync ? 'Refresh Drive folder' : 'Sync now'}</button>
        <button type="button" class="btn sm" data-act="windows-import">Import backup…</button>
        <button type="button" class="btn sm ghost" data-act="windows-disconnect" hidden>Disconnect folder</button>
      </div>
      <input type="file" id="windows-backup" accept=".json,application/json" hidden>
    `;
    const startup = '<label id="windows-start-label" hidden><input type="checkbox" id="windows-start"> Start at Windows sign-in</label>';
    const updates = `
      <div id="windows-update" class="row-btns windows-settings-actions" hidden>
        <span class="hint" role="status"></span>
        <button type="button" class="btn sm" data-act="windows-update">Check for updates</button>
      </div>
    `;
    const webStatus = '<p id="windows-web-status" class="hint" role="status" hidden></p>';
    const driveStatus = '<p id="windows-library-status" class="hint" role="status" hidden></p>';
    card.innerHTML = library ? `
      <section class="windows-settings-group" aria-labelledby="windows-library-title">
        <h3 id="windows-library-title">Web sync</h3>
        <p id="windows-device-web-connection" class="windows-settings-status"></p>
        <p id="windows-library-source" class="hint" hidden></p>
        ${webStatus}
        <div class="windows-settings-actions">${sync}${webActions}</div>
      </section>
      <section class="windows-settings-group" aria-labelledby="windows-drive-title">
        <h3 id="windows-drive-title">Backups and Drive</h3>
        ${drive}${driveStatus}
      </section>
      <section id="windows-device-platform" class="windows-settings-group" aria-labelledby="windows-start-title" hidden>
        <h3 id="windows-start-title">Windows</h3>
        ${startup}${updates}
      </section>
    ` : `<section class="gd" aria-labelledby="windows-library-title">
      <span class="ic">${ICON_CLOUD}</span>
      <div class="tx"><b id="windows-library-title">Web fits on this PC</b><span id="windows-library-source"></span></div>
      ${sync}${webStatus}${startup}
      <details class="gd-how" ${supportsWebSync ? '' : 'open'}><summary>Drive folder and backups</summary>${drive}</details>
      <div class="row-btns">${webActions}</div>
      ${driveStatus}${updates}
    </section>`;
    const note = $('#fits-note');
    if (note) note.textContent = 'Fits and reports are stored on this PC.';
  }

  function showUpdate(update) {
    mountCard();
    const row = $('#windows-update', card);
    row.hidden = !update;
    const platform = $('#windows-device-platform', card);
    if (platform) platform.hidden = !info.isWindows && !update;
    if (!update) return;
    const button = $('button', row);
    const ready = update.status === 'ready';
    button.textContent = ready ? 'Restart to update' : 'Check for updates';
    button.setAttribute('aria-disabled', String(['checking', 'downloading', 'installing'].includes(update.status)));
    const status = {
      checking: 'Checking for updates…',
      downloading: `Downloading version ${update.available}…`,
      ready: `Version ${update.available} will install when you quit.`,
      installing: 'Installing the update…',
      current: `Version ${update.version} is up to date.`,
      unavailable: 'Updates are temporarily unavailable. Fit Studio will retry.'
    };
    $('[role="status"]', row).textContent = status[update.status] || `Version ${update.version}`;
    button.dataset.restart = ready ? '1' : '';
  }

  function showWebConnection() {
    if (!library) return;
    const state = !supportsWebSync ? 'unavailable' : !ready ? 'checking' : webOffline ? 'offline' : web.status;
    const statusWords = {
      checking: ['Checking', 'Checking web sync'],
      disconnected: ['Disconnected', 'Web sync disconnected'],
      pending: ['Waiting for approval', 'Web sync pending'],
      connected: ['Connected', 'Web sync connected'],
      offline: ['Waiting for a connection', 'Web sync paused'],
      unavailable: ['Unavailable', 'Web sync unavailable']
    };
    const [setting, sidebar] = statusWords[state] || statusWords.disconnected;
    const detail = $('#windows-device-web-connection', card);
    detail.dataset.status = state;
    if (detail.textContent !== setting) detail.textContent = setting;
    if (sidebarTitle) {
      sidebarTitle.dataset.status = state;
      if (sidebarTitle.textContent !== sidebar) sidebarTitle.textContent = sidebar;
    }
    if (sidebarMessage) {
      const webMessage = $('#windows-web-status', card).textContent;
      const message = state === 'offline' ? 'Waiting for Fit Studio.'
        : state === 'pending' ? 'Finish connecting in your browser.'
          : webMessage || (state === 'disconnected' && supportsWebSync ? 'Connect in Manage this PC.' : '');
      if (sidebarMessage.textContent !== message) sidebarMessage.textContent = message;
      sidebarMessage.hidden = !message;
    }
  }

  function updateControls() {
    mountCard();
    const linked = Boolean(info.name);
    const connected = web.status === 'connected';
    const pairing = web.status === 'pending';
    const choose = $('[data-act="windows-folder"]', card);
    const sync = $('[data-act="windows-sync"]', card);
    const disconnect = $('[data-act="windows-disconnect"]', card);
    const connect = $('[data-act="windows-connect"]', card);
    const webSync = $('[data-act="windows-web-sync"]', card);
    const unlink = $('[data-act="windows-unlink"]', card);
    const main = $('[data-act="windows-main-pc"]', card);
    const code = pairing && web.code ? ` Check that the code matches ${web.code}.` : '';
    const source = $('#windows-library-source', card);
    source.textContent = supportsWebSync
      ? connected ? web.main ? 'This PC exchanges saved fits with signed-in browsers and shares them through Studio Sync when connected.' :
        'This PC is paired. Choose the main PC to bring web and Windows edits into one fit.'
        : pairing ? 'Finish connecting in your browser to start syncing fits.' + code
          : 'Connect this PC to receive fits automatically from the signed-in web app.'
      : 'Use a Drive folder or a backup to copy your web fits to this PC.';
    source.hidden = !ready;
    $('#windows-drive-source', card).textContent = linked
      ? `Syncing from ${info.name}`
      : 'Choose the studio’s Pedal Revolution – Fits folder from Google Drive for desktop, or import a Fit Studio backup.';
    const active = document.activeElement;
    connect.textContent = pairing ? 'Finish in browser…' : 'Connect web sync';
    connect.hidden = !supportsWebSync || connected;
    webSync.hidden = !supportsWebSync || !connected;
    unlink.hidden = !supportsWebSync || web.status === 'disconnected' || typeof desktop.disconnectSync !== 'function';
    main.hidden = !connected || typeof desktop.setMainSync !== 'function';
    main.disabled = changingWeb;
    main.textContent = web.main ? 'Remove main PC role' : 'Make this the main PC';
    connect.setAttribute('aria-disabled', String(!ready || changingWeb));
    const webBusy = String(syncingWeb || changingWeb || restoringBackup);
    webSync.setAttribute('aria-disabled', webBusy);
    if (sidebarSync) {
      sidebarSync.hidden = webSync.hidden;
      sidebarSync.setAttribute('aria-disabled', webBusy);
      if (active === sidebarSync && sidebarSync.hidden) {
        ($('#windows-library-manage') || $('#fits-q')).focus({preventScroll:true});
      }
    }
    unlink.setAttribute('aria-disabled', String(changingWeb));
    if (active === connect && connected) webSync.focus({preventScroll:true});
    if ((active === webSync && !connected) || (active === unlink && unlink.hidden)) connect.focus({preventScroll:true});
    choose.textContent = linked ? 'Change folder…' : 'Choose Drive folder…';
    choose.disabled = !ready || changingFolder;
    if (!linked && (document.activeElement === sync || document.activeElement === disconnect)) choose.focus();
    sync.hidden = disconnect.hidden = !linked;
    // Keep focus on Sync now when the user starts a scan.
    sync.setAttribute('aria-disabled', String(scanning || changingFolder || restoringBackup));
    disconnect.disabled = changingFolder;
    const start = $('#windows-start', card);
    $('#windows-start-label', card).hidden = !info.isWindows;
    start.checked = info.launchAtSignIn;
    $('[data-act="windows-import"]', card).setAttribute('aria-disabled', String(restoringBackup));
    const platform = $('#windows-device-platform', card);
    if (platform) platform.hidden = !info.isWindows && $('#windows-update', card).hidden;
    showWebConnection();
  }

  function statusText(element, message, error) {
    if (element.textContent !== message) element.textContent = message;
    element.classList.toggle('msg', error);
    element.classList.toggle('err', error);
    element.classList.toggle('hint', !error);
    element.hidden = !message;
  }

  function status(message, error = false, source = 'library') {
    mountCard();
    statusText($(`#windows-${source}-status`, card), message, error);
    if (source === 'web') showWebConnection();
  }

  function notice(message, error = false) {
    if (libraryNotice) statusText(libraryNotice, message, error);
    else status(message, error);
  }

  async function redrawFits() {
    if ($('#fits').hidden) return;
    await listFits();
    if ($('#fits').hidden) return;
    if (library) {
      renderFits();
      return;
    }
    const previous = document.activeElement;
    const restore = $('#fitlist').contains(previous) && previous.dataset.id;
    renderFits();
    if (restore && !previous.isConnected && document.activeElement === document.body) {
      const matching = $$('#fitlist button').find(button =>
        button.dataset.id === restore && button.dataset.act === previous.dataset.act);
      (matching || $('#fits-q')).focus({preventScroll:true});
    }
  }

  function reportIsNew(report, previous) {
    return report && (!previous || report.name !== previous.name || report.bytes.length !== previous.bytes.length ||
      report.bytes.some((byte, at) => byte !== previous.bytes[at]));
  }

  async function keepFit(fit, {missing, report = null, backup = false} = {}) {
    const id = bridgeID(fit.id);
    if (bridgePCID.test(fit.id)){
      // Drive can mirror a browser's downloaded copy of a Windows fit.
      const original = backup && await bridgeWindowsID(fit.id);
      if (!backup || original && original !== id) return {id:original || id,removed:true};
    }
    const old = await dbGet(id);
    if (old?.desktopRemoved && !backup) return {id, removed:true};
    if (old?.webBridge?.id) return {id, deferred:fit.updated > (old.webBridge.sourceUpdated || 0)};

    // An older browser or folder can provide photos still missing from a newer
    // fit. Use its bytes for matching photo IDs and keep the latest measurements.
    const useIncoming = !old?.desktopArchive || (old.desktopSourceUpdated ?? old.updated) < fit.updated;
    const primary = useIncoming ? fit : old;
    const spare = useIncoming ? old : fit;
    const cached = new Map((spare?.photos || []).filter(photo => photo.src).map(photo => [photo.id, photo.src]));
    let recovered = 0;
    const photos = primary.photos.map(photo => {
      if (photo.src || !cached.has(photo.id)) return photo;
      recovered++;
      return {...photo, src:cached.get(photo.id)};
    });
    const newReport = reportIsNew(report, old?.desktopReport);
    const savedReport = newReport ? report : old?.desktopReport || null;
    const missingReport = !savedReport && (missing ?? 0) > fit.photos.filter(photo => !photo.src).length;
    const waiting = photos.filter(photo => !photo.src).length + Number(missingReport);
    if (!useIncoming && !recovered && !newReport) return {id, missing:waiting};
    const follow = fit.follow ? {...fit.follow, of:await bridgeWindowsID(fit.follow.of) || fit.follow.of} : null;
    await dbPut({
      ...primary, id, photos,
      follow:useIncoming ? follow : old.follow,
      histNo:useIncoming && fit.histNo ? bridgeID(fit.histNo) : primary.histNo,
      histUsed:useIncoming && fit.histUsed ? bridgeID(fit.histUsed) : primary.histUsed,
      desktopArchive:true,
      desktopSourceUpdated:useIncoming ? fit.updated : old.desktopSourceUpdated ?? old.updated,
      desktopStamp:crypto.randomUUID(),
      desktopMissing:waiting,
      desktopReport:savedReport
    });
    return {id, changed:true, missing:waiting};
  }

  async function pullFolder(generation, force) {
    const {entries, skipped} = await desktop.listLibrary();
    const fits = await index();
    const next = new Map();
    let pending = 0;
    let failed = skipped;
    let changed = 0;
    try {
      for (const {key, stamp} of entries) {
        if (generation !== folderGeneration) return;
        const cached = seen.get(key);
        const stillWaiting = cached?.missing && Date.now() - cached.checkedAt >= 120_000;
        if (!force && !stillWaiting && cached?.stamp === stamp && (cached.removed || fits.has(cached.id))) {
          next.set(key, cached);
          pending += cached.missing || 0;
          continue;
        }
        try {
          const result = await desktop.readLibraryFit(key, stamp);
          if (generation !== folderGeneration) return;
          const kept = await serializeWrite(() => generation === folderGeneration ? keepFit(result.fit, result) : null);
          if (!kept) return;
          changed += Number(Boolean(kept.changed));
          pending += kept.missing || 0;
          next.set(key, {stamp, id:kept.id, removed:kept.removed, missing:kept.missing, checkedAt:Date.now()});
        } catch (_) {
          failed++;
        }
      }
      if (generation !== folderGeneration) return;
      seen = next;
      lsSet(scanKey, JSON.stringify([...seen]));
      const parts = [`Last checked at ${hhmm(new Date())}`];
      if (changed) parts.unshift(`${changed} web ${changed === 1 ? 'fit' : 'fits'} copied`);
      if (pending) parts.push(`Waiting for ${pending} ${pending === 1 ? 'attachment' : 'attachments'}`);
      if (failed) parts.push(`${failed} ${failed === 1 ? 'folder needs' : 'folders need'} attention in Google Drive`);
      status(parts.join(' · '), Boolean(failed));
    } finally {
      if (changed) await redrawFits();
    }
  }

  async function syncFolder(force = false) {
    if (!ready || !info.name || changingFolder || restoringBackup || scanning) return;
    scanning = true;
    updateControls();
    if (force) status('Checking the Drive folder…');
    const generation = folderGeneration;
    try {
      await pullFolder(generation, force);
    } catch (_) {
      if (generation === folderGeneration) status('Drive folder unavailable. Check Google Drive for desktop. Your local fits are still available.', true);
    } finally {
      scanning = false;
      updateControls();
      if (generation !== folderGeneration) void syncFolder(true);
    }
  }

  async function pullWeb(generation) {
    let changed = 0;
    let failed = 0;
    let waiting = 0;
    let held = 0, reviews = 0;
    try {
      // Continue past failed transfers so one incomplete fit cannot block later
      // fits. Keep the next cursor for the following check when the inbox is large.
      for (let page = 0; page < 4; page++) {
        const inbox = await desktop.syncInbox(inboxCursor);
        if (generation !== webGeneration) return;
        webOffline = false;
        const wasMain = web.main;
        web = {status:inbox.status, main:inbox.main === true, code:inbox.status === 'pending' ? inbox.code || web.code : undefined};
        if (wasMain !== web.main){ bridgeHeadsScanned = false; sentBridgeHeads.clear(); }
        if (web.main && !lsGet(bridgeMainCatalog)) lsSet(bridgeMainCatalog,'1');
        inboxCursor = inbox.cursor || undefined;
        if (web.status !== 'connected') {
          status('', false, 'web');
          return;
        }
        updateControls();
        for (const item of inbox.items) {
          if (generation !== webGeneration) return;
          try {
            const fit = await desktop.receiveSyncedFit(item);
            if (fit.bridge === 2){
              const outcome = await serializeWrite(() => generation === webGeneration && web.main ? receiveBridgeFit(item,fit) : null);
              if (!outcome){ held++; continue; }
              if (generation !== webGeneration) return;
              await desktop.finishSyncedFit(item,outcome);
              changed += Number(Boolean(outcome.changed));
              reviews += Number(outcome.outcome === 'conflict');
              continue;
            }
            const kept = await serializeWrite(() => generation === webGeneration ? keepFit(fit) : null);
            if (!kept) return;
            if (kept.deferred){ held++; continue; }
            changed += Number(Boolean(kept.changed));
            waiting += kept.missing || 0;
            if (generation !== webGeneration) return;
            await desktop.acknowledgeSyncedFit(item);
          } catch (_) {
            failed++;
          }
        }
        if (!inboxCursor) break;
      }
      if (generation !== webGeneration) return;
      if (web.main) failed += await sendBridgeHeads(generation);
      if (generation !== webGeneration) return;
      const parts = [`Last checked at ${hhmm(new Date())}`];
      if (changed) parts.unshift(`${changed} web ${changed === 1 ? 'fit' : 'fits'} synced`);
      if (waiting) parts.push(`${waiting} ${waiting === 1 ? 'photo is' : 'photos are'} still missing from the web copies`);
      if (failed) parts.push(`Will retry ${failed} ${failed === 1 ? 'transfer' : 'transfers'}`);
      if (held) parts.push(`${held} ${held === 1 ? 'transfer is' : 'transfers are'} waiting for the fit to be available`);
      if (reviews) parts.push(`${reviews} ${reviews === 1 ? 'fit needs' : 'fits need'} review in the browser`);
      status(parts.join(' · '), Boolean(failed), 'web');
    } finally {
      if (changed) await redrawFits();
    }
  }

  function catalogFit(fit){
    return fit && fit.id !== 'sample' && (fit.studioDeleted || fit.desktopRemoved || fit.v && !blankFit(fit));
  }

  async function sendBridgeHeads(generation){
    if (typeof desktop.publishSyncHead !== 'function') return 0;
    let failed = 0;
    if (!bridgeHeadsScanned){
      await scanFits(fit => { if (catalogFit(fit)) bridgeHeads.add(fit.id); });
      if (generation !== webGeneration) return 0;
      bridgeHeadsScanned = true;
    }
    for (const id of [...bridgeHeads].slice(0,50)){
      if (generation !== webGeneration || !web.main) return failed;
      const fit = await dbGetMeta(id);
      const source = catalogFit(fit) && await bridgeSourceID(id,{register:true});
      if (!source){ bridgeHeads.delete(id); continue; }
      if (bridgePCID.test(source) && id === bridgeID(source) && await bridgeWindowsID(source) !== id){
        bridgeHeads.delete(id); continue;
      }
      const deleted = Boolean(fit.studioDeleted || fit.desktopRemoved);
      let snapshot;
      try {
        snapshot = deleted ? {id:source,removed:true} : await bridgeWindowsSnapshot((await prepareBridgeRecord(fit)).record,source);
      } catch (_) {
        failed++;
        bridgeHeads.delete(id); bridgeHeads.add(id);
        continue;
      }
      const head = {version:await bridgeHeadVersion(snapshot,fit.liveFit),deleted,...(supportsLiveFits ? {live:true} : {}),
        backup:!!(fit.studioSync?.revision && !fit.studioSync.pending && fit.studioSync.workspace === STUDIO_WORKSPACE)};
      const stamp = `${head.version}:${head.backup}`;
      if (generation !== webGeneration) return failed;
      if (sentBridgeHeads.get(id) !== stamp){
        await desktop.publishSyncHead(source,head);
        sentBridgeHeads.set(id,stamp);
      }
      const latest = await dbGetMeta(id);
      if (latest?._localRevision === fit._localRevision) bridgeHeads.delete(id);
    }
    return failed;
  }

  async function changeMainPC(){
    if (!ready || changingWeb || web.status !== 'connected' || typeof desktop.setMainSync !== 'function') return;
    changingWeb = true;
    webGeneration++; inboxCursor = undefined; updateControls();
    try {
      web = await desktop.setMainSync(!web.main);
      if (web.main) lsSet(bridgeMainCatalog,'1');
      bridgeHeadsScanned = false;
      sentBridgeHeads.clear();
      status(web.main ? 'This PC now syncs fits with signed-in browsers.' : 'Choose a main PC to resume web sync.',false,'web');
    } catch (_) {
      status('The main PC setting could not be changed. Try again.',true,'web');
    } finally { changingWeb = false; updateControls(); }
    void syncWeb();
  }

  async function syncWeb(force = false) {
    if (!supportsWebSync || !ready || web.status === 'disconnected' || syncingWeb || changingWeb || restoringBackup) return;
    const generation = webGeneration;
    syncingWeb = true;
    updateControls();
    if (force) status('Checking for web fits…', false, 'web');
    try {
      await pullWeb(generation);
    } catch (_) {
      if (generation === webGeneration) {
        inboxCursor = undefined;
        webOffline = true;
        status('Waiting for a connection to Fit Studio. You can work with the fits saved on this PC.', true, 'web');
      }
    } finally {
      syncingWeb = false;
      updateControls();
      window.fitLive?.desktopStatus(web.main === true,web.status === 'connected' && !webOffline);
      if (generation !== webGeneration) void syncWeb();
    }
  }

  async function changeWeb(connect) {
    if (!supportsWebSync || !ready || changingWeb) return;
    changingWeb = true;
    webGeneration++;
    inboxCursor = undefined;
    updateControls();
    try {
      web = await (connect ? desktop.connectSync() : desktop.disconnectSync());
      webOffline = false;
      if (web.status === 'pending') quickPairCheckUntil = Date.now() + 60_000;
      status('', false, 'web');
    } catch (_) {
      status(connect ? 'The connection could not be started. Try again.' : 'The connection could not be removed. Try again.', true, 'web');
      return;
    } finally {
      changingWeb = false;
      updateControls();
    }
    if (connect) void syncWeb();
  }

  async function changeFolder(choose) {
    if (!ready || changingFolder) return;
    changingFolder = true;
    folderGeneration++;
    updateControls();
    try {
      info = await (choose ? desktop.chooseLibrary() : desktop.disconnectLibrary());
      if (!info.name) status('');
    } catch (_) {
      status('The folder setting could not be saved. Check your access and try again.', true);
    } finally {
      changingFolder = false;
      updateControls();
    }
    if (choose) void syncFolder(true);
  }

  async function importBackup(file) {
    if (!file || restoringBackup) return;
    restoringBackup = true;
    updateControls();
    try {
      if (file.size > 256 * 1024 * 1024) {
        status('This backup exceeds 256 MB. Use a smaller backup.', true);
        return;
      }
      let backup;
      try {
        backup = JSON.parse(await file.text());
      } catch (_) {
        status('Choose a readable Fit Studio JSON backup.', true);
        return;
      }
      if (backup?.format !== 'pedal-revolution-fits' || backup.version !== 1 || !Array.isArray(backup.fits)) {
        status('Choose a Fit Studio backup created with Export fits.', true);
        return;
      }
      await serializeWrite(async () => {
        status('Importing fits from backup…');
        let changed = 0;
        let failed = 0;
        for (const raw of backup.fits) {
          try {
            const fit = await desktop.validateBackupFit(raw);
            const kept = await keepFit(fit, {backup:true});
            changed += Number(Boolean(kept.changed));
            if (kept.changed) for (const [key, cached] of seen) {
              if (cached.id === kept.id) seen.delete(key);
            }
          } catch (_) {
            failed++;
          }
        }
        lsSet(scanKey, JSON.stringify([...seen]));
        await redrawFits();
        const count = `${changed} ${changed === 1 ? 'fit' : 'fits'} imported`;
        status(failed ? `${count} · ${failed} could not be restored` : count, Boolean(failed));
      });
    } catch (_) {
      status('The backup could not be imported. Check the file and try again.', true);
    } finally {
      restoringBackup = false;
      updateControls();
    }
  }

  async function deleteCopy(id) {
    try {
      await serializeWrite(async () => {
        if (!await flushFitSave()) {
          notice('Save the current fit before removing this web copy.', true);
          return;
        }
        const fit = await dbGetMeta(id);
        if (!fit?.desktopArchive) return;
        // A tombstone lives in the same store so a subsequent scan cannot restore
        // the deleted copy. An explicit import can restore it from a backup.
        await dbPut({id, desktopRemoved:true});
        if (S.id === id) {
          activateFit(blankDraft(), false);
          renderMain();
          showSaved();
        }
        for (const [key, cached] of seen) if (cached.id === id) {
          seen.set(key, {id, stamp:cached.stamp, removed:true});
        }
        lsSet(scanKey, JSON.stringify([...seen]));
        await redrawFits();
        notice('Web copy removed from this PC.');
      });
    } catch (_) {
      notice('The web copy could not be removed. Try again.', true);
    }
  }

  async function saveReport(id) {
    try {
      const {desktopReport:report} = await dbGet(id) || {};
      if (!report) {
        notice('This saved report is no longer available.', true);
        return;
      }
      downloadFile(new Blob([report.bytes], {type:'application/pdf'}), report.name);
    } catch (_) {
      notice('The report could not be opened. Try again.', true);
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-act^="windows-"]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    const {act, id} = button.dataset;
    if (act === 'windows-connect') void changeWeb(true);
    if (act === 'windows-web-sync') void syncWeb(true);
    if (act === 'windows-unlink') void changeWeb(false);
    if (act === 'windows-folder') void changeFolder(true);
    if (act === 'windows-sync') void syncFolder(true);
    if (act === 'windows-import') $('#windows-backup', card).click();
    if (act === 'windows-web') desktop.openWeb().catch(() => status('The web app could not be opened.', true));
    if (act === 'windows-main-pc') void changeMainPC();
    if (act === 'windows-disconnect') void changeFolder(false);
    if (act === 'windows-update') {
      const action = button.dataset.restart ? desktop.restartForUpdate() : desktop.checkForUpdate().then(showUpdate);
      action.catch(() => {
        $('#windows-update [role="status"]', card).textContent = 'Fit Studio couldn’t start the update.';
      });
    }
    if (act === 'windows-report') void saveReport(id);
    if (act === 'windows-delete') {
      if (!id) return;
      if (button.dataset.arm === id) {
        delete button.dataset.arm;
        button.textContent = 'Delete copy';
        button.disabled = true;
        void deleteCopy(id).finally(() => { button.disabled = false; });
      } else {
        button.dataset.arm = id;
        button.textContent = 'Confirm removal';
        setTimeout(() => {
          if (button.dataset.arm === id) {
            delete button.dataset.arm;
            button.textContent = 'Delete copy';
          }
        }, 4000);
      }
    }
  });

  card.addEventListener('change', async event => {
    if (event.target.id === 'windows-backup') {
      const [file] = event.target.files;
      event.target.value = '';
      void importBackup(file);
    }
    if (event.target.id === 'windows-start') {
      const checkbox = event.target;
      checkbox.disabled = true;
      try {
        const updated = await desktop.setLaunchAtSignIn(checkbox.checked);
        info = {...info, launchAtSignIn:updated.launchAtSignIn};
      } catch (_) {
        status('Windows could not change the sign-in setting.', true);
      } finally {
        checkbox.disabled = false;
        updateControls();
      }
    }
  });

  desktop.onFlush(flushWorkspaceSave);
  desktop.onUpdate?.(showUpdate);
  document.addEventListener('fit-desktop-startup', event => {
    info = {...info, launchAtSignIn:event.detail.launchAtSignIn};
    updateControls();
  });
  document.addEventListener('fit-desktop-library', () => {
    updateControls();
    void syncWeb();
  });
  document.addEventListener('fit-studio-workspace-write', event => {
    const {id,eligible,hidden} = event.detail;
    if (!web.main || id === 'sample' || !(eligible || hidden)) return;
    bridgeHeads.add(id);
    clearTimeout(bridgeHeadTimer);
    bridgeHeadTimer = setTimeout(() => void syncWeb(),1500);
  });
  document.addEventListener('focusout', event => {
    if (web.main && event.target.matches('#main :is(input, textarea, select)')){
      clearTimeout(bridgeHeadTimer);
      bridgeHeadTimer = setTimeout(() => void syncWeb(),1500);
    }
  });
  document.addEventListener('fit-desktop-ready', async () => {
    desktop.updateInfo?.().then(showUpdate).catch(() => {});
    const [folder, link] = await Promise.allSettled([
      desktop.libraryInfo(),
      supportsWebSync ? desktop.syncInfo() : web
    ]);
    if (folder.status === 'fulfilled') info = folder.value;
    else status('The Drive folder settings could not be loaded.', true);
    if (link.status === 'fulfilled') web = link.value;
    else {
      webOffline = true;
      status('The web connection status could not be loaded. Try connecting again.', true, 'web');
    }
    if (web.main) lsSet(bridgeMainCatalog,'1');
    window.fitLive?.desktopStatus(web.main === true,false);
    ready = true;
    updateControls();
    void syncFolder();
    void syncWeb();
    setInterval(() => {
      void syncFolder();
      void syncWeb();
    }, scanInterval);
    if (supportsWebSync) {
      window.addEventListener('online', () => { void syncWeb(); });
      if (supportsLiveFits) setInterval(() => {
        if (web.main && navigator.onLine) void syncWeb();
      },2500);
      setInterval(() => {
        if (web.status === 'pending' && Date.now() < quickPairCheckUntil && !document.hidden) void syncWeb();
      }, 5_000);
    }
  }, {once:true});
})();
