'use strict';

// IndexedDB holds both the working fit and its pending revision. A PC can
// finish a fitting with no network and resume publishing after a restart.
(() => {
  if (!DESKTOP?.studioInfo) return;

  const records = new Map();
  let role = null;
  let phase = 'idle';
  let message = '';
  let lastSynced = null;
  let lastBackup = null;
  let running = null;
  let scheduled = null;
  let changingConnection = false;

  const inWorkspace = entry => !entry.sync?.workspace || entry.sync.workspace === STUDIO_WORKSPACE;
  const pending = entry => entry.eligible && !entry.hidden && inWorkspace(entry) && (!entry.sync || entry.sync.pending);
  const stampKey = () => `pr-fit-studio-status-${STUDIO_WORKSPACE}`;
  const state = () => ({role, phase, message, lastSynced, lastBackup,
    pending:role ? [...records.values()].filter(pending).length : 0,
    conflicts:role ? [...records.values()].filter(inWorkspace).reduce((n, fit) => n + (fit.sync?.conflicts?.length || 0), 0) : 0});

  function announce(){
    document.dispatchEvent(new CustomEvent('fit-studio-workspace-status', {detail:state()}));
  }

  async function refreshLibrary(){
    FITLIST = [...(await index()).values()].filter(fit => !fit.b).sort((a, b) => b.updated - a.updated);
    if (!$('#fits').hidden) renderFits();
  }

  function reportError(error){
    const text = error?.message || '';
    const offline = error?.code === 'STUDIO_OFFLINE' || /waiting for|could not reach|connection/i.test(text);
    phase = offline ? 'offline' : 'error';
    message = offline ? 'Waiting for a connection. Edits are saved on this PC.' :
      error?.code === 'STUDIO_AUTH' ? 'Sign in to Fit Studio again to resume shared sync.' :
      'Some fits need another sync attempt. Local changes are still saved.';
  }

  function schedule(delay = 1400){
    if (!role || changingConnection) return;
    clearTimeout(scheduled);
    scheduled = setTimeout(() => void syncNow(), delay);
  }

  async function installConnection(info){
    STUDIO_WORKSPACE = info.workspace || null;
    role = STUDIO_WORKSPACE ? info.role : null;
    phase = 'idle';
    message = '';
    lastSynced = lastBackup = null;
    if (!role) { announce(); return; }
    try {
      const saved = JSON.parse(lsGet(stampKey()) || '{}');
      lastSynced = Number.isFinite(saved.lastSynced) ? saved.lastSynced : null;
      lastBackup = Number.isFinite(saved.lastBackup) ? saved.lastBackup : null;
    } catch (_) {}
    records.clear();
    for (const entry of await studioFitEntries()) if (!records.has(entry.id)) records.set(entry.id, entry);
    await refreshLibrary();
    announce();
  }

  async function accept(result, current, workspace){
    if (workspace !== STUDIO_WORKSPACE) return false;
    const stored = await applyStudioFit(result, current, workspace);
    if (!stored) return false;
    lastBackup = Math.max(lastBackup || 0, result.at);
    return true;
  }

  async function exchange(id, head, workspace){
    const entry = records.get(id);
    if (workspace !== STUDIO_WORKSPACE || entry?.hidden || entry && !inWorkspace(entry) || studioFitBusy(id)) return false;
    if (entry && !pending(entry) && (!head || entry.sync?.revision === head.revision) || !entry && !head) return false;
    const current = await dbGet(id);
    if (workspace !== STUDIO_WORKSPACE || current?.desktopRemoved || studioFitBusy(id)) return false;
    const local = current ? studioFitSummary(current) : null;
    if (local && !inWorkspace(local)) return false;
    if (local && pending(local)) return accept(await DESKTOP.studioPublish(current, local.sync?.revision || null), current, workspace);
    if (head && head.revision !== local?.sync?.revision) return accept(await DESKTOP.studioPull(id, head.revision), current, workspace);
    return false;
  }

  async function checkLibrary(workspace){
    phase = 'syncing';
    message = '';
    announce();
    let changed = false;
    let issue = null;
    try {
      const heads = new Map();
      const seenCursors = new Set();
      let cursor = null;
      do {
        const page = await DESKTOP.studioList(cursor || undefined);
        if (STUDIO_WORKSPACE !== workspace) return;
        for (const item of page.items) heads.set(item.id, item);
        cursor = page.cursor;
        if (cursor && seenCursors.has(cursor)) throw new Error('Studio Sync could not finish listing the library.');
        if (cursor) seenCursors.add(cursor);
      } while (cursor);

      const ids = new Set([...records.keys(), ...heads.keys()]);
      for (const id of ids){
        if (STUDIO_WORKSPACE !== workspace) return;
        try { changed = await exchange(id, heads.get(id), workspace) || changed; }
        catch (error){
          issue ||= error;
          if (error?.code === 'STUDIO_AUTH' || error?.code === 'STUDIO_OFFLINE') break;
        }
      }
      if (!issue && ![...records.values()].some(pending)) lastSynced = Date.now();
    } catch (error) { issue = error; }
    finally {
      if (workspace === STUDIO_WORKSPACE){
        phase = 'idle';
        if (issue) reportError(issue);
        lsSet(stampKey(), JSON.stringify({lastSynced, lastBackup}));
        if (changed) await refreshLibrary();
        announce();
      }
    }
  }

  function syncNow(){
    clearTimeout(scheduled);
    if (!STUDIO_WORKSPACE || changingConnection) return Promise.resolve();
    running ||= checkLibrary(STUDIO_WORKSPACE).finally(() => { running = null; });
    return running;
  }

  async function configure(nextRole, key){
    if (changingConnection) return;
    changingConnection = true;
    try {
      if (!await flushFitSave()) throw new Error('Save the current fit before connecting to the studio.');
      await running;
      await installConnection(await DESKTOP.studioEnable(nextRole, key));
      if (nextRole === 'central'){
        try {
          const settings = await DESKTOP.setLaunchAtSignIn(true);
          document.dispatchEvent(new CustomEvent('fit-desktop-startup', {detail:settings}));
        }
        catch (_) { message = 'Enable Start at Windows sign-in to keep the central library available.'; announce(); }
      }
    } finally { changingConnection = false; }
    schedule(0);
  }

  async function disconnect(){
    if (changingConnection) return;
    changingConnection = true;
    try {
      if (!await flushFitSave()) throw new Error('Save the current fit before disconnecting.');
      await running;
      await DESKTOP.studioDisconnect();
      await installConnection({});
    } finally { changingConnection = false; }
  }

  async function changeRevision(id, change){
    await running;
    if (!await flushFitSave()) throw new Error('Save the current fit before changing its revision.');
    const workspace = STUDIO_WORKSPACE;
    const current = await dbGet(id);
    if (!workspace || current?.studioSync?.workspace !== workspace || current.studioSync.pending){
      throw new Error('Sync this fit before changing its revision.');
    }
    const result = await change(current.studioSync.revision);
    if (!await accept(result, current, workspace)) throw new Error('The revision is saved. Sync to load it on this PC.');
    await refreshLibrary();
    schedule(0);
  }

  window.fitStudioWorkspace = {
    state, configure, disconnect, syncNow,
    recoveryKey: () => DESKTOP.studioRecoveryKey(),
    review: () => [...records.values()].filter(entry => !entry.hidden && entry.sync?.workspace === STUDIO_WORKSPACE && entry.sync.revision)
      .map(entry => ({id:entry.id, name:entry.name, date:entry.date, deleted:entry.deleted, conflicts:entry.sync.conflicts || []})),
    history: (id, revision) => DESKTOP.studioHistory(id, revision),
    restore: (id, revision) => changeRevision(id, expected => DESKTOP.studioRestore(id, revision, expected)),
    resolve: (id, conflict, choice) => changeRevision(id, expected => DESKTOP.studioResolve(id, conflict, choice, expected))
  };

  document.addEventListener('fit-studio-workspace-write', event => {
    const entry = event.detail;
    if (entry.removed) records.delete(entry.id);
    else records.set(entry.id, entry);
    if (role){
      announce();
      if (pending(entry)) schedule();
    }
  });
  document.addEventListener('focusout', event => {
    if (event.target.matches('#main :is(input, textarea, select)')) schedule();
  });
  document.addEventListener('fit-desktop-ready', async () => {
    try { await installConnection(await DESKTOP.studioInfo()); void syncNow(); }
    catch (error) { reportError(error); announce(); }
  }, {once:true});
  window.addEventListener('online', () => schedule(0));
  setInterval(() => void syncNow(), 20000);
})();
