const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, protocol, safeStorage, shell, Tray } = require('electron');
const { readFile, rename, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { scanLibrary, readLibraryFit, validateBackupFit } = require('./library.cjs');
const { createNativeSync } = require('./native-sync.cjs');

const NAME = 'Precision Fit Studio';
const APP_ID = 'com.pedalrevolution.precisionfit';
const START = 'fitstudio://local/index.html';
const WEB = 'https://fitting.georgefarrowgreen.com/';
const isWindows = process.platform === 'win32';
const studio = app.isPackaged ? path.join(process.resourcesPath, 'studio') : path.resolve(__dirname, '../../fitting');
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
};
const assets = /^\/(?:index\.html|app\.js|styles\.css|logo\.png|icon-512\.png|fonts\/[a-z0-9-]+\.woff2|vendor\/(?:html2canvas\.min|jspdf\.umd\.min)\.js)$/;
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

app.setName(NAME);
if (isWindows) app.setAppUserModelId(APP_ID);
protocol.registerSchemesAsPrivileged([
  { scheme: 'fitstudio', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

let window;
let tray;
let libraryFolder = null;
let settingsWrite = Promise.resolve();
let flushReady = false;
let flushId = 0;
const pendingFlushes = new Map();
let quitPending = false;
let quitting = false;
let showOnReady = !process.argv.includes('--background');

function localUrl(address) {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  return url.protocol === 'fitstudio:' && url.host === 'local' && !url.username && !url.password ? url : null;
}

async function serve(request) {
  const url = localUrl(request.url);
  if (!url || request.method !== 'GET') return new Response(null, {status: 404});
  const route = url.pathname;
  const file = route === '/windows.js' ? path.join(__dirname, 'windows.js') :
    assets.test(route) ? path.join(studio, route.slice(1)) : null;
  if (!file) return new Response(null, {status: 404});
  try {
    let content = await readFile(file);
    if (route === '/index.html') {
      content = content.toString('utf8')
        .replace(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>\s*/g, '')
        .replace('</head>', '<link rel="icon" href="icon-512.png">\n<script src="windows.js" defer></script>\n</head>');
    }
    return new Response(content, {
      headers: {
        'Content-Type': contentTypes[path.extname(file)],
        'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch (error) {
    return new Response(null, {status: error.code === 'ENOENT' ? 404 : 500});
  }
}

function settingsPath() {
  return path.join(app.getPath('userData'), 'studio-settings.json');
}

async function loadSettings() {
  try {
    const saved = JSON.parse(await readFile(settingsPath(), 'utf8'));
    if (typeof saved.libraryFolder === 'string' && path.isAbsolute(saved.libraryFolder)) libraryFolder = saved.libraryFolder;
  } catch {
    // A missing or unreadable setting leaves the existing local fits available.
  }
}

function saveFolder(folder) {
  const file = settingsPath();
  const temp = file + '.tmp';
  const operation = settingsWrite.then(async () => {
    try {
      await writeFile(temp, JSON.stringify({libraryFolder: folder}), {mode: 0o600});
      await rename(temp, file);
      libraryFolder = folder;
    } finally {
      await rm(temp, {force: true}).catch(() => {});
    }
  });
  settingsWrite = operation.catch(() => {});
  return operation;
}

function loginOptions() {
  const args = app.isPackaged ? ['--background'] : [app.getAppPath(), '--background'];
  return {path: process.execPath, args};
}

function libraryInfo() {
  return {
    name: libraryFolder ? path.basename(libraryFolder) || libraryFolder : null,
    launchAtSignIn: isWindows && app.getLoginItemSettings(loginOptions()).openAtLogin,
    isWindows
  };
}

function fromStudio(event) {
  const frame = event.senderFrame;
  if (!window || window.webContents !== event.sender || !frame || frame !== event.sender.mainFrame) return false;
  return localUrl(frame.url)?.pathname === '/index.html';
}

function handle(name, listener) {
  ipcMain.handle('studio:' + name, async (event, ...args) => {
    if (!fromStudio(event)) throw new Error('This action is available in Precision Fit Studio.');
    return listener(...args);
  });
}

function registerActions() {
  const sync = createNativeSync({
    file: path.join(app.getPath('userData'), 'windows-sync.key'),
    secureStorage: {
      isAvailable: () => safeStorage.isEncryptionAvailable() &&
        (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'),
      encrypt: value => safeStorage.encryptString(value),
      decrypt: value => safeStorage.decryptString(value)
    },
    openExternal: url => shell.openExternal(url),
    fetch: (url, options) => net.fetch(url, options)
  });
  handle('sync-info', sync.syncInfo);
  handle('connect-sync', sync.connectSync);
  handle('sync-inbox', sync.syncInbox);
  handle('receive-synced-fit', sync.receiveSyncedFit);
  handle('acknowledge-synced-fit', sync.acknowledgeSyncedFit);
  handle('disconnect-sync', sync.disconnectSync);
  handle('info', libraryInfo);
  handle('choose-library', async () => {
    const picked = await dialog.showOpenDialog(window, {
      title: 'Choose the Pedal Revolution fits folder',
      defaultPath: libraryFolder || app.getPath('documents'),
      buttonLabel: 'Use this folder',
      properties: ['openDirectory']
    });
    if (!picked.canceled && picked.filePaths.length) await saveFolder(picked.filePaths[0]);
    return libraryInfo();
  });
  handle('disconnect-library', async () => {
    await saveFolder(null);
    return libraryInfo();
  });
  handle('list-library', async () => {
    const folder = libraryFolder;
    const empty = {entries: [], skipped: 0};
    if (!folder) return empty;
    const result = await scanLibrary(folder);
    return folder === libraryFolder ? result : empty;
  });
  handle('read-library-fit', async (key, stamp) => {
    const folder = libraryFolder;
    if (!folder || typeof key !== 'string' || typeof stamp !== 'string') throw new Error('Choose a web fits folder first.');
    const result = await readLibraryFit(folder, key, stamp);
    if (folder !== libraryFolder) throw new Error('The web fits folder changed. Sync again.');
    return result;
  });
  handle('validate-backup-fit', fit => validateBackupFit(fit));
  handle('launch-at-sign-in', enabled => {
    if (typeof enabled !== 'boolean') throw new TypeError('Choose whether to run at sign-in.');
    if (isWindows) app.setLoginItemSettings({openAtLogin: enabled, ...loginOptions()});
    return libraryInfo();
  });
  handle('open-web', () => shell.openExternal(WEB));
  ipcMain.on('studio:flush-ready', event => { if (fromStudio(event)) flushReady = true; });
  ipcMain.on('studio:flushed', (event, id, saved) => {
    if (fromStudio(event)) pendingFlushes.get(id)?.(saved === true);
  });
}

function flush() {
  if (!window || !flushReady || window.webContents.isCrashed()) return Promise.resolve(true);
  return new Promise(resolve => {
    const id = ++flushId;
    const finish = saved => {
      clearTimeout(deadline);
      pendingFlushes.delete(id);
      resolve(saved);
    };
    const deadline = setTimeout(() => finish(false), 4000);
    pendingFlushes.set(id, finish);
    window.webContents.send('studio:flush', id);
  });
}

function showWindow() {
  showOnReady = true;
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function makeWindow(icon) {
  window = new BrowserWindow({
    title: NAME,
    width: 1360,
    height: 920,
    minWidth: 426,
    minHeight: 550,
    show: false,
    backgroundColor: '#f6f5f3',
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // The same local window continues to save and sync while hidden.
      backgroundThrottling: false
    }
  });
  const contents = window.webContents;
  contents.session.setPermissionCheckHandler((_contents, permission) => permission === 'clipboard-sanitized-write');
  contents.session.setPermissionRequestHandler((_contents, permission, allow) => allow(permission === 'clipboard-sanitized-write'));
  contents.setWindowOpenHandler(() => ({action: 'deny'}));
  contents.on('will-frame-navigate', event => {
    if (!event.isMainFrame && event.url === 'about:blank') return;
    const destination = localUrl(event.url);
    if (event.isMainFrame && destination?.pathname === '/index.html') return;
    event.preventDefault();
    if (event.isMainFrame && event.url.startsWith('mailto:')) void shell.openExternal(event.url).catch(() => {});
  });
  contents.once('render-process-gone', () => {
    flushReady = false;
    if (!quitting) contents.reload();
  });
  window.once('ready-to-show', () => { if (showOnReady || !tray) showWindow(); });
  window.on('close', event => {
    if (quitting || !tray) return;
    event.preventDefault();
    window.hide();
    void flush();
  });
  window.on('query-session-end', () => { void flush(); });
  window.on('closed', () => { window = undefined; flushReady = false; });
  return window.loadURL(START);
}

function makeTray(icon) {
  tray = new Tray(icon.resize({width: 32, quality: 'best'}));
  tray.setToolTip(NAME);
  tray.setContextMenu(Menu.buildFromTemplate([
    {label: 'Open Precision Fit Studio', click: showWindow},
    {type: 'separator'},
    {label: 'Quit', click: () => app.quit()}
  ]));
  tray.on('click', showWindow);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_event, args) => {
    if (!args.includes('--background')) showWindow();
  });
  app.on('before-quit', event => {
    if (quitting || !window) return;
    event.preventDefault();
    if (quitPending) return;
    quitPending = true;
    void (async () => {
      try {
        if (!await flush()) {
          showWindow();
          const answer = await dialog.showMessageBox(window, {
            type: 'warning',
            title: NAME,
            message: 'Some changes are still waiting to save.',
            buttons: ['Keep open', 'Quit'],
            defaultId: 0,
            cancelId: 0
          });
          if (answer.response !== 1) return;
        }
        window.webContents.session.flushStorageData();
        quitting = true;
        app.quit();
      } finally {
        quitPending = false;
      }
    })();
  });
  app.on('window-all-closed', () => { if (!tray) app.quit(); });
  app.whenReady().then(async () => {
    await loadSettings();
    protocol.handle('fitstudio', serve);
    registerActions();
    Menu.setApplicationMenu(null);
    const icon = nativeImage.createFromPath(path.join(studio, 'icon-512.png'));
    try { makeTray(icon); } catch { tray = undefined; }
    await makeWindow(icon);
  }).catch(() => {
    dialog.showErrorBox(NAME, 'The studio window could not open. Open Precision Fit Studio again to retry.');
    app.exit(1);
  });
}
