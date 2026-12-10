'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { createUpdateController } = require('./windows-updates.cjs');

function fixture() {
  const updater = new EventEmitter();
  const checks = [], installs = [], states = [];
  updater.checkForUpdates = async () => {
    checks.push(true);
    return { isUpdateAvailable: true, updateInfo: { version: '1.3.0' } };
  };
  updater.downloadUpdate = async () => ['installer.exe'];
  updater.quitAndInstall = (...args) => installs.push(args);
  const controller = createUpdateController(updater, '1.2.0', state => states.push(state));
  return { updater, checks, installs, states, controller };
}

test('downloads one copy and only offers to restart after the download completes', async () => {
  const { updater, checks, installs, states, controller } = fixture();
  let finishDownload;
  updater.downloadUpdate = () => new Promise(resolve => { finishDownload = resolve; });

  const pending = controller.check();
  assert.equal(controller.check(), pending);
  await Promise.resolve();
  assert.equal(controller.info().status, 'downloading');
  controller.restart();
  assert.deepEqual(installs, []);
  assert.equal(updater.autoInstallOnAppQuit, true);
  assert.equal(updater.allowDowngrade, false);
  assert.equal(updater.allowPrerelease, false);

  finishDownload(['installer.exe']);
  assert.deepEqual(await pending, { status: 'ready', version: '1.2.0', available: '1.3.0' });
  assert.equal((await controller.check()).status, 'ready');
  assert.equal(checks.length, 1);
  controller.restart();
  controller.restart();
  assert.deepEqual(installs, [[true, true]]);
  assert.deepEqual(states.map(state => state.status), ['checking', 'downloading', 'ready', 'installing']);
});

test('retries a failed download and can leave a ready installer pending on an unsaved quit', async () => {
  const { updater, controller } = fixture();
  const download = updater.downloadUpdate;
  updater.downloadUpdate = async () => { throw new Error('Download interrupted'); };
  assert.equal((await controller.check()).status, 'unavailable');
  updater.downloadUpdate = download;
  assert.equal((await controller.check()).status, 'ready');

  controller.skipInstallOnQuit();
  assert.equal(updater.autoInstallOnAppQuit, false);
  assert.equal(controller.info().status, 'ready');
});

test('keeps the app available when Windows cannot launch the installer', async () => {
  const { updater, controller } = fixture();
  updater.quitAndInstall = () => updater.emit('error', new Error('Installer launch failed'));
  await controller.check();
  controller.restart();
  assert.equal(controller.info().status, 'unavailable');
});
