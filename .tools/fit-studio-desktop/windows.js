'use strict';

// Runs only in the installed app. The fit records live in the same IndexedDB
// store as desktop edits, under a separate ID so a sync never replaces a draft.
(() => {
  const desktop = window.fitStudioDesktop;
  const card = $('#drive-card');
  if (!desktop || !card) return;

  const scanKey = 'pr-fitting-windows-scan';
  const scanInterval = 30_000;
  let seen = new Map();
  try {
    seen = new Map(JSON.parse(lsGet(scanKey) || '[]'));
  } catch (_) {}

  let info = {name:null, isWindows:false, launchAtSignIn:false};
  let ready = false;
  let scanning = false;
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
    card.innerHTML = `<section class="gd" aria-labelledby="windows-library-title">
      <span class="ic">${ICON_CLOUD}</span>
      <div class="tx"><b id="windows-library-title">Web fits on this PC</b><span id="windows-library-source"></span></div>
      <button type="button" class="btn sm dark" data-act="windows-folder">Choose Drive folder…</button>
      <button type="button" class="btn sm" data-act="windows-sync" hidden>Sync now</button>
      <div class="row-btns" style="flex:1 0 100%">
        <button type="button" class="btn sm" data-act="windows-import">Import backup…</button>
        <button type="button" class="btn sm ghost" data-act="windows-web">Open web app</button>
        <button type="button" class="btn sm ghost" data-act="windows-disconnect" hidden>Disconnect folder</button>
      </div>
      <input type="file" id="windows-backup" accept=".json,application/json" hidden>
      <label id="windows-start-label" hidden><input type="checkbox" id="windows-start"> Start at Windows sign-in</label>
      <p id="windows-library-status" class="hint" style="flex:1 0 100%;margin:0" role="status" hidden></p>
      <details class="gd-how"><summary>Set up automatic sync</summary>
        <ol>
          <li>In the web app, connect the studio’s Google Drive under Fits.</li>
          <li>In Google Drive for desktop, make the studio’s <b>Pedal Revolution – Fits</b> folder available offline.</li>
          <li>Choose that folder here. It syncs while the app is open or in the system tray.</li>
        </ol>
      </details>
    </section>`;
    $('#fits-note').textContent = 'Fits and reports are stored on this PC. Editing a web fit creates a separate Windows fit.';
  }

  function updateControls() {
    mountCard();
    const linked = Boolean(info.name);
    const choose = $('[data-act="windows-folder"]', card);
    const sync = $('[data-act="windows-sync"]', card);
    const disconnect = $('[data-act="windows-disconnect"]', card);
    $('#windows-library-source', card).textContent = linked
      ? `Syncing from ${info.name}`
      : 'Connect a Drive folder or import a backup to work with your web fits offline.';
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
  }

  function status(message, error = false) {
    mountCard();
    const el = $('#windows-library-status', card);
    if (el.textContent !== message) el.textContent = message;
    el.className = error ? 'msg err' : 'hint';
    el.hidden = !message;
  }

  async function redrawFits() {
    if ($('#fits').hidden) return;
    await listFits();
    if ($('#fits').hidden) return;
    const previous = document.activeElement;
    const restore = $('#fitlist').contains(previous) && previous.dataset.id;
    renderFits();
    if (restore && !previous.isConnected && document.activeElement === document.body) {
      const matching = $$('#fitlist button').find(button =>
        button.dataset.id === restore && button.dataset.act === previous.dataset.act);
      (matching || $('#fits-q')).focus({preventScroll:true});
    }
  }

  const webID = id => `web-${id}`;

  async function keepFit(fit, {stamp, missing = 0, report = null, backup = false}) {
    const id = webID(fit.id);
    const old = await dbGet(id);
    if (old?.desktopRemoved && !backup) return {id, removed:true};
    if (old?.desktopArchive && old.updated > fit.updated) return {id};

    // Google Drive can finish downloading a folder after its fit details arrive.
    // Use copies we already have until the remaining attachments become available.
    const cached = new Map((old?.photos || []).filter(photo => photo.src).map(photo => [photo.id, photo.src]));
    let recovered = 0;
    const photos = fit.photos.map(photo => {
      if (photo.src || !cached.has(photo.id)) return photo;
      recovered++;
      return {...photo, src:cached.get(photo.id)};
    });
    if (backup) {
      missing = photos.filter(photo => !photo.src).length;
    } else {
      missing = Math.max(0, missing - recovered);
    }
    if (!backup && old?.desktopStamp === stamp && !old.desktopMissing && !missing) return {id};
    await dbPut({
      ...fit, id, photos,
      follow:fit.follow ? {...fit.follow, of:webID(fit.follow.of)} : null,
      histNo:fit.histNo ? webID(fit.histNo) : undefined,
      histUsed:fit.histUsed ? webID(fit.histUsed) : undefined,
      desktopArchive:true,
      desktopStamp:stamp || old?.desktopStamp,
      desktopMissing:missing,
      desktopReport:report || old?.desktopReport || null
    });
    return {id, changed:true, missing};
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
          const kept = await keepFit(result.fit, {...result, stamp});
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
      await serializeWrite(() => pullFolder(generation, force));
    } catch (_) {
      if (generation === folderGeneration) status('Drive folder unavailable. Check Google Drive for desktop. Your local fits are still available.', true);
    } finally {
      scanning = false;
      updateControls();
      if (generation !== folderGeneration) void syncFolder(true);
    }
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
          status('Save the current fit before removing this web copy.', true);
          return;
        }
        const fit = await dbGet(id);
        if (!fit?.desktopArchive) return;
        // A tombstone lives in the same store so a subsequent scan cannot restore
        // the deleted copy. An explicit import can restore it from a backup.
        await dbPut({id, desktopRemoved:true});
        (await index()).delete(id);
        keepIndex();
        if (S.id === id) {
          S = blank();
          S.fit = 'std';
          lsSet(CUR, S.id);
          renderMain();
          showSaved();
        }
        for (const [key, cached] of seen) if (cached.id === id) {
          seen.set(key, {id, stamp:cached.stamp, removed:true});
        }
        lsSet(scanKey, JSON.stringify([...seen]));
        await redrawFits();
        status('Web copy removed from this PC.');
      });
    } catch (_) {
      status('The web copy could not be removed. Try again.', true);
    }
  }

  async function saveReport(id) {
    try {
      const {desktopReport:report} = await dbGet(id) || {};
      if (!report) return;
      downloadFile(new Blob([report.bytes], {type:'application/pdf'}), report.name);
    } catch (_) {
      status('The report could not be opened. Try again.', true);
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-act^="windows-"]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    const {act, id} = button.dataset;
    if (act === 'windows-folder') void changeFolder(true);
    if (act === 'windows-sync') void syncFolder(true);
    if (act === 'windows-import') $('#windows-backup', card).click();
    if (act === 'windows-web') desktop.openWeb().catch(() => status('The web app could not be opened.', true));
    if (act === 'windows-disconnect') void changeFolder(false);
    if (act === 'windows-report') void saveReport(id);
    if (act === 'windows-delete') {
      if (button.dataset.arm === '1') {
        button.disabled = true;
        void deleteCopy(id).finally(() => { button.disabled = false; });
      } else {
        button.dataset.arm = '1';
        button.textContent = 'Confirm removal';
        setTimeout(() => {
          button.dataset.arm = '';
          button.textContent = 'Delete copy';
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

  // A disconnected cloud folder may take time to answer. Each archive import
  // commits independently, so closing only needs to flush the current draft.
  desktop.onFlush(flushFitSave);
  document.addEventListener('fit-desktop-library', updateControls);
  document.addEventListener('fit-desktop-ready', async () => {
    try {
      info = await desktop.libraryInfo();
    } catch (_) {
      status('The Drive folder settings could not be loaded.', true);
    }
    ready = true;
    updateControls();
    void syncFolder();
    setInterval(syncFolder, scanInterval);
  }, {once:true});
})();
