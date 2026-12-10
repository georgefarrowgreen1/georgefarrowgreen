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
