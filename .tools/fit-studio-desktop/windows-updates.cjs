'use strict';

const { readFile } = require('node:fs/promises');
const path = require('node:path');

const FEED = 'https://fitting.georgefarrowgreen.com/api/windows-update/';
const FIRST_CHECK = 8_000;
const CHECK_INTERVAL = 4 * 60 * 60 * 1_000;
const RETRY_INTERVAL = 15 * 60 * 1_000;

async function openWindowsUpdates(resources, version, onChange) {
  const key = (await readFile(path.join(resources, 'windows-update-key'), 'utf8').catch(() => '')).trim();
  if (!/^[a-f0-9]{64}$/.test(key)) return null;
  const { NsisUpdater } = require('electron-updater');
  const updater = new NsisUpdater({
    provider: 'generic',
    url: FEED,
    useMultipleRangeRequest: false,
    requestHeaders: { Authorization: 'Bearer ' + key }
  });
  return createUpdateController(updater, version, onChange);
}

function createUpdateController(updater, version, onChange) {
  updater.logger = null;
  updater.allowDowngrade = false;
  updater.allowPrerelease = false;
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = true;
  updater.disableDifferentialDownload = true;

  let state = { status: 'idle', version };
  let timer;
  let checking;

  function show(status, available) {
    state = { status, version, available };
    onChange(state);
    return state;
  }

  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(() => { void check(); }, delay);
    timer.unref();
  }

  async function fetchUpdate() {
    try {
      const result = await updater.checkForUpdates();
      if (!result?.isUpdateAvailable) return show('current');
      const available = result.updateInfo.version;
      show('downloading', available);
      const files = await updater.downloadUpdate(result.cancellationToken);
      if (!files.length) throw new Error('The update download did not finish.');
      return show('ready', available);
    } catch {
      return show('unavailable');
    } finally {
      if (state.status !== 'ready') schedule(state.status === 'unavailable' ? RETRY_INTERVAL : CHECK_INTERVAL);
    }
  }

  function check() {
    if (checking) return checking;
    if (state.status === 'ready' || state.status === 'installing') return Promise.resolve(state);
    clearTimeout(timer);
    show('checking');
    checking = fetchUpdate().finally(() => { checking = undefined; });
    return checking;
  }

  updater.on('error', () => {
    if (state.status === 'installing') {
      show('unavailable');
      schedule(RETRY_INTERVAL);
    }
  });

  function restart() {
    if (state.status !== 'ready') return;
    show('installing', state.available);
    try {
      updater.quitAndInstall(true, true);
    } catch {
      show('unavailable');
      schedule(RETRY_INTERVAL);
    }
  }

  schedule(FIRST_CHECK);
  return {
    info: () => state,
    check,
    restart,
    skipInstallOnQuit: () => { updater.autoInstallOnAppQuit = false; }
  };
}

module.exports = { openWindowsUpdates, createUpdateController };
