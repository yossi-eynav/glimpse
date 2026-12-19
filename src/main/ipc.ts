import { ipcMain } from 'electron';
import type { RotationEngine } from '../core/rotation/engine.ts';
import { validateInterval } from '../core/rotation/custom-interval.ts';
import type { Track } from '../core/analytics/usage.ts';
import type { createSelectionSession } from '../core/library/selection-session.ts';
import { Channels, type AboutInfo, type AboutLink, type IntervalUnit } from '../shared/ipc-types.ts';
import type { Windows } from './windows.ts';

const UNITS: IntervalUnit[] = ['minutes', 'hours', 'days'];

/** ipcMain handlers for contracts/ipc.md. Every argument from a renderer is checked here. */
export function registerIpc(deps: {
  session: ReturnType<typeof createSelectionSession>;
  engine: RotationEngine;
  windows: Windows;
  track?: Track;
  about: { version: string; setShareAnalytics(enabled: boolean): Promise<void>; links: Record<AboutLink, () => string>; openExternal(url: string): Promise<void> };
}): void {
  const { session, engine, windows, about, track = () => {} } = deps;

  ipcMain.handle(Channels.getDraft, () => session.view() ?? session.open());
  ipcMain.handle(Channels.pick, () => {
    void track('google_picker_opened');
    return session.pick();
  });
  ipcMain.handle(Channels.cancelPick, () => session.cancelPick());
  ipcMain.handle(Channels.remove, (_e, id: unknown) => {
    if (typeof id !== 'string') throw new TypeError('id must be a string');
    return session.remove(id);
  });
  ipcMain.handle(Channels.clear, () => session.clear());
  ipcMain.handle(Channels.commit, async () => {
    await session.commit();
    windows.close('selection');
  });
  ipcMain.handle(Channels.discard, async () => {
    await session.discard();
    windows.close('selection');
  });

  ipcMain.handle(Channels.intervalGetCurrent, () => ({ minutes: engine.getState().settings.intervalMinutes }));
  ipcMain.handle(Channels.intervalSubmit, async (_e, value: unknown, unit: unknown) => {
    if (typeof value !== 'number' || !UNITS.includes(unit as IntervalUnit)) return { ok: false, hint: 'Between 1 minute and 7 days' };
    const result = validateInterval(value, unit as IntervalUnit);
    if (!result.ok) return result;
    const changed = result.minutes !== engine.getState().settings.intervalMinutes;
    await engine.setInterval(result.minutes);
    if (changed) void track('interval_changed', { minutes: result.minutes, source: 'custom' });
    windows.close('custom-interval');
    return { ok: true };
  });
  ipcMain.handle(Channels.intervalCancel, () => windows.close('custom-interval'));

  const aboutInfo = (): AboutInfo => ({ version: about.version, shareAnalytics: engine.getState().settings.shareAnalytics });
  ipcMain.handle(Channels.aboutGet, aboutInfo);
  ipcMain.handle(Channels.aboutSetShareAnalytics, async (_e, enabled: unknown) => {
    if (typeof enabled !== 'boolean') throw new TypeError('enabled must be a boolean');
    await about.setShareAnalytics(enabled);
    return aboutInfo();
  });
  // Only these fixed pages can be opened, never a URL from the renderer.
  ipcMain.handle(Channels.aboutOpenLink, async (_e, link: unknown) => {
    if (typeof link !== 'string' || !Object.hasOwn(about.links, link)) throw new TypeError('unknown link');
    if (link === 'contact') void track('contact_clicked');
    await about.openExternal(about.links[link as AboutLink]());
  });
}
