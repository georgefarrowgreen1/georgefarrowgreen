const { app, autoUpdater, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, powerMonitor, protocol, safeStorage, shell, Tray } = require('electron');
const { readFile, rename, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { scanLibrary, readLibraryFit, validateBackupFit } = require('./library.cjs');
const { createNativeSync, createNativeLiveRequest } = require('./native-sync.cjs');
const { createWindowsSession } = require('./windows-session.cjs');
const { openWindowsUpdates } = require('./windows-updates.cjs');
const { createStudioRelay } = require('./studio-relay.cjs');
const { createStudioWorkspace } = require('./studio-workspace.cjs');

const NAME = 'Precision Fit Studio';
const APP_ID = 'com.pedalrevolution.precisionfit';
const START = 'fitstudio://local/index.html';
const LOGIN = 'fitstudio://signin/login.html';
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
const assets = /^\/(?:index\.html|fit-storage\.js|fit-main-sync\.js|fit-live(?:-core|-ui)?\.js|fit-live\.css|app\.js|styles\.css|logo\.png|icon-512\.png|fonts\/[a-z0-9-]+\.woff2|vendor\/(?:html2canvas\.min|jspdf\.umd\.min)\.js)$/;
const signInAssets = /^\/(?:login\.html|login\.js|styles\.css|logo\.png|icon-512\.png|fonts\/[a-z0-9-]+\.woff2)$/;
const desktopAssets = /^\/(?:windows\.js|windows-(?:library|workspace)\.(?:js|css)|studio-sync(?:-ui)?\.js|studio-sync\.css)$/;
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

app.setName(NAME);
if (isWindows) app.setAppUserModelId(APP_ID);
protocol.registerSchemesAsPrivileged([
  { scheme: 'fitstudio', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

let window;
let tray;
let updates;
let session;
let locking;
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
  return url.protocol === 'fitstudio:' && ['local', 'signin'].includes(url.host) && !url.username && !url.password ? url : null;
}

async function serve(request) {
  const url = localUrl(request.url);
  if (!url || request.method !== 'GET') return new Response(null, {status: 404});
  const route = url.pathname;
  const signIn = url.host === 'signin';
  if (signIn && (!isWindows || !signInAssets.test(route))) return new Response(null, {status: 404});
  if (!signIn && isWindows && !session?.name()) {
    return route === '/index.html' ? Response.redirect(LOGIN, 302) : new Response(null, {status: 401});
  }
  const file = !signIn && desktopAssets.test(route) ? path.join(__dirname, route.slice(1)) :
    (signIn ? signInAssets : assets).test(route) ? path.join(studio, route.slice(1)) : null;
  if (!file) return new Response(null, {status: 404});
  try {
    let content = await readFile(file);
    if (route === '/index.html' || route === '/login.html') {
      content = content.toString('utf8')
        .replace(/<link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>\s*/g, '')
        .replace('</head>', () => '<link rel="icon" href="icon-512.png">\n' +
          (signIn ? '' : '<link rel="stylesheet" href="windows-workspace.css">\n<link rel="stylesheet" href="windows-library.css">\n<link rel="stylesheet" href="studio-sync.css">\n' +
            '<script src="windows-workspace.js" defer></script>\n<script src="windows-library.js" defer></script>\n<script src="windows.js" defer></script>\n' +
            '<script src="studio-sync.js" defer></script>\n<script src="studio-sync-ui.js" defer></script>\n') + '</head>');
    }
    return new Response(content, {
      headers: {
        'Content-Type': contentTypes[path.extname(file)],
        'Content-Security-Policy': csp,
        'Cache-Control': 'no-store',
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

function fromPage(event, host, route) {
  const frame = event.senderFrame;
  if (!window || window.webContents !== event.sender || !frame || frame !== event.sender.mainFrame) return false;
  const url = localUrl(frame.url);
  return url?.host === host && url.pathname === route;
}

function handle(name, listener) {
  ipcMain.handle('studio:' + name, async (event, ...args) => {
    if (!fromPage(event, 'local', '/index.html') || (isWindows && !session?.name())) {
      throw new Error('Sign in to use Precision Fit Studio.');
    }
    return listener(...args);
  });
}

function registerStudioRelay(relay) {
  const workspace = createStudioWorkspace({relay, staffName: () => session?.name() || ''});
  const actions = {
    info: relay.info, enable: relay.enable, disconnect: relay.disconnect,
    'recovery-key': async () => (await relay.info()).role === 'central' ? relay.recoveryKey() : null,
    list: relay.list, pull: workspace.pull, publish: workspace.publish,
    history: async (id, revision) => (await relay.history(id, revision)).map(({revision:version, parent, at}) => ({revision:version, parent, at})),
    restore: workspace.restore, resolve: workspace.resolve
  };
  for (const [name, action] of Object.entries(actions)) {
    handle(`workspace-${name}`, async (...args) => {
      try {
        return {value: await action(...args)};
      } catch (error) {
        // Pass only the transport's classified errors through IPC. Unexpected
        // filesystem, crypto and request messages may contain private context.
        const code = /^STUDIO_[A-Z]+$/.test(error?.code || '') ? error.code : '';
        return {code, error: code ? error.message : 'Studio Sync could not complete that action. Try again.'};
      }
    });
  }
}

function registerActions() {
  const userData = app.getPath('userData');
  const secureStorage = {
    isAvailable: () => safeStorage.isEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'),
    encrypt: value => safeStorage.encryptString(value),
    decrypt: value => safeStorage.decryptString(value)
  };
  const request = (url, options) => net.fetch(url, options);
  if (isWindows) {
    session = createWindowsSession({file: path.join(userData, 'windows-session.key'), secureStorage, fetch: request});
    registerStudioRelay(createStudioRelay({
      file: path.join(userData, 'studio-workspace.key'), secureStorage, fetch: request, sessionToken: () => session.token()
    }));
  }
  const sync = createNativeSync({
    file: path.join(userData, 'windows-sync.key'), secureStorage, fetch: request, openExternal: url => shell.openExternal(url)
  });
  ipcMain.handle('studio:sign-in', (event, name, password) => {
    if (!session || !fromPage(event, 'signin', '/login.html')) throw new Error('Open the Fit Studio sign-in form.');
    return session.signIn(name, password);
  });
  handle('session-info', () => ({name: session?.name() || ''}));
  handle('live-fit-request', createNativeLiveRequest({sessionToken: () => session?.token(), fetch: request}));
  handle('sign-out', async () => {
    if (!session || !await flush()) return {error: 'Save your changes before signing out.'};
    await session.signOut();
    setImmediate(() => { void lockWindow(); });
    return {};
  });
  handle('sync-info', sync.syncInfo);
  handle('connect-sync', sync.connectSync);
  handle('sync-inbox', sync.syncInbox);
  handle('receive-synced-fit', sync.receiveSyncedFit);
  handle('acknowledge-synced-fit', sync.acknowledgeSyncedFit);
  handle('set-main-sync', sync.setMainSync);
  handle('finish-synced-fit', sync.finishSyncedFit);
  handle('publish-sync-head', sync.publishSyncHead);
  handle('disconnect-sync', sync.disconnectSync);
  handle('update-info', () => updates?.info() ?? null);
  handle('check-update', () => updates?.check() ?? null);
  handle('restart-for-update', () => finishQuit(true));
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
  handle('open-web', fitId => {
    const url = new URL(WEB);
    if (typeof fitId === 'string' && /^[a-zA-Z0-9_-]{1,92}$/.test(fitId)) url.searchParams.set('fit', fitId);
    return shell.openExternal(url.href);
  });
  ipcMain.on('studio:flush-ready', event => { if (fromPage(event, 'local', '/index.html')) flushReady = true; });
  ipcMain.on('studio:flushed', (event, id, saved) => {
    if (fromPage(event, 'local', '/index.html')) pendingFlushes.get(id)?.(saved === true);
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
  if (session && !session.name() && formOpen()) {
    void lockWindow().then(() => { if (!formOpen() || session.name()) revealWindow(); });
    return;
  }
  revealWindow();
}

function revealWindow() {
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function formOpen() {
  return localUrl(window?.webContents.getURL())?.host === 'local';
}

function lockWindow() {
  if (locking) return locking;
  if (quitting || !formOpen()) return Promise.resolve();
  locking = (async () => {
    const saved = await flush();
    if (!window || quitting || session?.name()) return;
    flushReady = false;
    await window.loadURL(LOGIN);
    window?.webContents.navigationHistory.clear();
    if (!saved && window?.isVisible()) {
      await dialog.showMessageBox(window, {type: 'warning', title: NAME, message: 'Some recent changes could not be saved before sign-in.'});
    }
  })().catch(() => { if (!session?.name()) window?.hide(); }).finally(() => { locking = undefined; });
  return locking;
}

async function revalidateSession() {
  if (!session) return;
  await session.revalidate().catch(() => {});
  if (!session.name()) await lockWindow();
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
      devTools: !app.isPackaged,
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
    if (event.isMainFrame &&
        ((destination?.host === 'local' && destination.pathname === '/index.html') ||
         (destination?.host === 'signin' && destination.pathname === '/login.html' && isWindows))) return;
    event.preventDefault();
    if (event.isMainFrame && event.url.startsWith('mailto:')) void shell.openExternal(event.url).catch(() => {});
  });
  contents.once('render-process-gone', () => {
    flushReady = false;
    if (!quitting) contents.reload();
  });
  window.once('ready-to-show', () => { if (showOnReady || !tray) showWindow(); });
  window.on('close', event => {
    if (quitting) return;
    event.preventDefault();
    if (!tray) {
      void finishQuit();
      return;
    }
    window.hide();
    void flush();
  });
  window.on('query-session-end', () => { void flush(); });
  window.on('closed', () => { window = undefined; flushReady = false; });
  return window.loadURL(isWindows && !session?.name() ? LOGIN : START);
}

function makeTray(icon) {
  tray = new Tray(icon.resize({width: 32, quality: 'best'}));
  refreshTray();
  tray.on('click', showWindow);
}

function refreshTray(state = updates?.info()) {
  if (!tray) return;
  const ready = state?.status === 'ready';
  const items = [{label: 'Open Precision Fit Studio', click: showWindow}];
  if (state) {
    const waiting = {
      checking: 'Checking for updates…',
      downloading: 'Downloading update…',
      installing: 'Installing update…'
    }[state.status];
    items.push({type: 'separator'}, {
      label: ready ? 'Restart to update' : waiting || 'Check for updates…',
      enabled: !waiting,
      click: () => { void (ready ? finishQuit(true) : checkFromTray()); }
    });
  }
  items.push({type: 'separator'}, {label: 'Quit', click: () => app.quit()});
  tray.setToolTip(ready ? NAME + ' · Update ready' : NAME);
  tray.setContextMenu(Menu.buildFromTemplate(items));
}

async function checkFromTray() {
  const state = await updates.check();
  const message = state.status === 'current' ? `Precision Fit Studio ${state.version} is up to date.` :
    state.status === 'unavailable' ? 'Fit Studio couldn’t check for updates. It will try again automatically.' :
    state.status === 'ready' ? 'The update is ready. Choose Restart to update from the tray or quit Fit Studio to install it.' : '';
  if (message) await dialog.showMessageBox({title: NAME, message, type: 'info'}).catch(() => {});
}

function updateChanged(state) {
  refreshTray(state);
  const contents = window?.webContents;
  if (contents && !contents.isDestroyed()) contents.send('studio:update-changed', state);
}

async function finishQuit(restartForUpdate = false) {
  if (quitPending || quitting || (restartForUpdate && updates?.info().status !== 'ready')) return;
  quitPending = true;
  try {
    const saved = await flush();
    if (!saved) {
      showWindow();
      const answer = await dialog.showMessageBox(window, {
        type: 'warning',
        title: NAME,
        message: 'Some changes are still waiting to save.',
        buttons: restartForUpdate ? ['Keep open'] : ['Keep open', 'Quit'],
        defaultId: 0,
        cancelId: 0
      });
      if (answer.response !== 1) return;
      updates?.skipInstallOnQuit();
    }
    window?.webContents.session.flushStorageData();
    if (restartForUpdate) {
      updates.restart();
      return;
    }
    quitting = true;
    app.quit();
  } finally {
    quitPending = false;
  }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_event, args) => {
    if (!args.includes('--background')) showWindow();
  });
  app.on('before-quit', event => {
    if (quitting || !window) return;
    event.preventDefault();
    void finishQuit();
  });
  app.on('window-all-closed', () => { if (!tray) app.quit(); });
  app.whenReady().then(async () => {
    await loadSettings();
    if (isWindows && app.isPackaged) {
      updates = await openWindowsUpdates(process.resourcesPath, app.getVersion(), updateChanged).catch(() => null);
      if (updates) {
        autoUpdater.on('before-quit-for-update', () => { quitting = true; });
        powerMonitor.on('resume', () => { void updates.check(); });
      }
    }
    protocol.handle('fitstudio', serve);
    registerActions();
    if (session) {
      await session.restore();
      setInterval(() => { void revalidateSession(); }, 5 * 60_000).unref();
      powerMonitor.on('resume', () => { void revalidateSession(); });
    }
    Menu.setApplicationMenu(null);
    const icon = nativeImage.createFromPath(path.join(studio, 'icon-512.png'));
    try { makeTray(icon); } catch { tray = undefined; }
    await makeWindow(icon);
  }).catch(() => {
    dialog.showErrorBox(NAME, 'The studio window could not open. Open Precision Fit Studio again to retry.');
    app.exit(1);
  });
}
