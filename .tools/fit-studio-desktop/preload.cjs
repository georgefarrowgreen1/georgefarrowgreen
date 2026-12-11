const { contextBridge, ipcRenderer } = require('electron');

async function workspace(action, ...args) {
  const result = await ipcRenderer.invoke(`studio:workspace-${action}`, ...args);
  if (result.error) throw Object.assign(new Error(result.error), {code:result.code});
  return result.value;
}

let saveChanges;
ipcRenderer.on('studio:flush', async (_event, id) => {
  try {
    ipcRenderer.send('studio:flushed', id, (await saveChanges?.()) !== false);
  } catch {
    ipcRenderer.send('studio:flushed', id, false);
  }
});

contextBridge.exposeInMainWorld('fitStudioDesktop', {
  sessionInfo: () => ipcRenderer.invoke('studio:session-info'),
  liveFitRequest: (path, options) => ipcRenderer.invoke('studio:live-fit-request', path, options),
  signIn: (name, password) => ipcRenderer.invoke('studio:sign-in', name, password),
  signOut: () => ipcRenderer.invoke('studio:sign-out'),
  syncInfo: () => ipcRenderer.invoke('studio:sync-info'),
  connectSync: () => ipcRenderer.invoke('studio:connect-sync'),
  syncInbox: cursor => ipcRenderer.invoke('studio:sync-inbox', cursor),
  receiveSyncedFit: item => ipcRenderer.invoke('studio:receive-synced-fit', item),
  acknowledgeSyncedFit: item => ipcRenderer.invoke('studio:acknowledge-synced-fit', item),
  setMainSync: enabled => ipcRenderer.invoke('studio:set-main-sync', enabled),
  finishSyncedFit: (item, result) => ipcRenderer.invoke('studio:finish-synced-fit', item, result),
  publishSyncHead: (fitId, head) => ipcRenderer.invoke('studio:publish-sync-head', fitId, head),
  disconnectSync: () => ipcRenderer.invoke('studio:disconnect-sync'),
  ...(process.platform === 'win32' ? {
    studioInfo: () => workspace('info'),
    studioEnable: (role, key) => workspace('enable', role, key),
    studioDisconnect: () => workspace('disconnect'),
    studioRecoveryKey: () => workspace('recovery-key'),
    studioList: (cursor, generation) => workspace('list', cursor, generation),
    studioHistory: (id, revision) => workspace('history', id, revision),
    studioPull: (id, revision) => workspace('pull', id, revision),
    studioPublish: (record, revision) => workspace('publish', record, revision),
    studioRestore: (id, revision, expected) => workspace('restore', id, revision, expected),
    studioResolve: (id, conflict, choice, expected) => workspace('resolve', id, conflict, choice, expected)
  } : {}),
  updateInfo: () => ipcRenderer.invoke('studio:update-info'),
  checkForUpdate: () => ipcRenderer.invoke('studio:check-update'),
  restartForUpdate: () => ipcRenderer.invoke('studio:restart-for-update'),
  onUpdate: handler => ipcRenderer.on('studio:update-changed', (_event, update) => handler(update)),
  libraryInfo: () => ipcRenderer.invoke('studio:info'),
  chooseLibrary: () => ipcRenderer.invoke('studio:choose-library'),
  disconnectLibrary: () => ipcRenderer.invoke('studio:disconnect-library'),
  listLibrary: () => ipcRenderer.invoke('studio:list-library'),
  readLibraryFit: (key, stamp) => ipcRenderer.invoke('studio:read-library-fit', key, stamp),
  validateBackupFit: fit => ipcRenderer.invoke('studio:validate-backup-fit', fit),
  setLaunchAtSignIn: enabled => ipcRenderer.invoke('studio:launch-at-sign-in', enabled),
  openWeb: fitId => ipcRenderer.invoke('studio:open-web', fitId),
  onFlush: handler => {
    saveChanges = handler;
    ipcRenderer.send('studio:flush-ready');
  }
});
