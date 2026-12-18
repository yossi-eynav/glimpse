import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECK_EVERY_MS, createUpdater, RETRY_INSTALL_MS } from '../../../src/core/update/updater.ts';

function make() {
  const calls: string[] = [];
  const ticks = new Map<number, () => void>();
  const world = { busy: false };
  const updater = createUpdater({
    source: { check: () => calls.push('check'), install: () => calls.push('install') },
    isBusy: () => world.busy,
    onChange: () => calls.push('changed'),
    timers: { setInterval: (fn, ms) => ticks.set(ms, fn) },
  });
  updater.start();
  return { updater, calls, world, recheck: ticks.get(CHECK_EVERY_MS)!, retryInstall: ticks.get(RETRY_INSTALL_MS)! };
}

test('checks on launch and again later', () => {
  const { updater, calls, recheck } = make();
  updater.onNotAvailable();
  recheck();
  assert.deepEqual(calls, ['check', 'check']);
});

test('installs a downloaded update without asking', () => {
  const { updater, calls } = make();
  updater.onAvailable();
  updater.onDownloaded();
  assert.deepEqual(calls, ['check', 'install']);
});

test('waits while the user is busy, then installs once', () => {
  const { updater, calls, world, retryInstall } = make();
  world.busy = true;
  updater.onAvailable();
  updater.onDownloaded();
  retryInstall();
  assert.deepEqual(calls, ['check']);
  world.busy = false;
  retryInstall();
  retryInstall();
  assert.deepEqual(calls, ['check', 'install']);
});

test('never downloads the same update twice', () => {
  const { updater, calls, recheck } = make();
  updater.onAvailable();
  recheck();
  assert.deepEqual(calls, ['check']);
});

test('being offline is silent and is retried', () => {
  const { updater, calls, recheck } = make();
  updater.onError();
  assert.equal(updater.needsManualUpdate(), false);
  recheck();
  assert.deepEqual(calls, ['check', 'check']);
});

test('an update that cannot be installed asks for a manual download, and is retried', () => {
  const { updater, calls, recheck } = make();
  updater.onAvailable();
  updater.onDownloaded();
  updater.onError();
  assert.equal(updater.needsManualUpdate(), true);
  recheck();
  updater.onNotAvailable();
  assert.equal(updater.needsManualUpdate(), false);
  assert.deepEqual(calls, ['check', 'install', 'changed', 'check', 'changed']);
});
