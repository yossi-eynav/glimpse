import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countBucket, createDailyActive, menuEvent, sentWithin, signInFailureReason } from '../../../src/core/analytics/usage.ts';
import { MemoryFileSystem } from '../../../src/core/persistence/fs.ts';
import { ManualClock } from '../../../src/core/rotation/clock.ts';

test('counts are sent as ranges', () => {
  assert.deepEqual([0, 1, 5, 6, 50, 200, 201].map(countBucket), ['0', '1', '2-5', '6-20', '21-50', '51-200', '200+']);
});

test('menu clicks map to fixed event names', () => {
  assert.deepEqual(menuEvent('next'), { event: 'next_photo' });
  assert.deepEqual(menuEvent('interval:60'), { event: 'interval_changed', props: { minutes: 60, source: 'menu' } });
  assert.equal(menuEvent('signIn'), undefined);
  assert.equal(menuEvent('nope'), undefined);
});

test('waiting for an event ends when it is sent, fails, or takes too long', async () => {
  await sentWithin(Promise.resolve(), 60_000);
  await sentWithin(Promise.reject(new Error('offline')), 60_000);
  await sentWithin(undefined, 60_000);
  const start = Date.now();
  await sentWithin(new Promise<void>(() => {}), 20);
  assert.ok(Date.now() - start < 5_000);
});

test('a failed sign-in never sends the error message', () => {
  assert.equal(signInFailureReason(Object.assign(new Error('me@example.com'), { kind: 'Timeout' })), 'Timeout');
  assert.equal(signInFailureReason(new TypeError('me@example.com')), 'TypeError');
  assert.equal(signInFailureReason('me@example.com'), 'Unknown');
});

test('daily_active is sent once per local day, also across restarts', async () => {
  const fs = new MemoryFileSystem();
  const sent: string[] = [];
  const at = (clock: ManualClock) => createDailyActive({ fs, path: '/d/analytics.json', clock, track: (e) => void sent.push(e) });
  const noon = new Date(2026, 11, 19, 12).getTime();

  const first = at(new ManualClock(noon));
  await Promise.all([first.check(), first.check()]);
  await first.check();
  assert.equal(sent.length, 1);

  await at(new ManualClock(noon + 3_600_000)).check();
  assert.equal(sent.length, 1);

  await at(new ManualClock(noon + 24 * 3_600_000)).check();
  assert.deepEqual(sent, ['daily_active', 'daily_active']);
});
