const { contextBridge, ipcRenderer } = require('electron');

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
  signIn: (name, password) => ipcRenderer.invoke('studio:sign-in', name, password),
  signOut: () => ipcRenderer.invoke('studio:sign-out'),
  syncInfo: () => ipcRenderer.invoke('studio:sync-info'),
  connectSync: () => ipcRenderer.invoke('studio:connect-sync'),
  syncInbox: cursor => ipcRenderer.invoke('studio:sync-inbox', cursor),
  receiveSyncedFit: item => ipcRenderer.invoke('studio:receive-synced-fit', item),
  acknowledgeSyncedFit: item => ipcRenderer.invoke('studio:acknowledge-synced-fit', item),
  disconnectSync: () => ipcRenderer.invoke('studio:disconnect-sync'),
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
  openWeb: () => ipcRenderer.invoke('studio:open-web'),
  onFlush: handler => {
    saveChanges = handler;
    ipcRenderer.send('studio:flush-ready');
  }
});
