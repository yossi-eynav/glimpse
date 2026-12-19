import { app, autoUpdater, dialog } from 'electron';
import { consoleLog } from '../core/log.ts';
import { createUpdater } from '../core/update/updater.ts';

/** Written by CI with every release (see .github/workflows/build.yml). */
const FEED_URL = 'https://github.com/yossi-eynav/glimpse/releases/latest/download/update-mac.json';
export const DOWNLOAD_URL = 'https://github.com/yossi-eynav/glimpse/releases/latest/download/Glimpse-universal.dmg';

/**
 * Mandatory updates through Electron's autoUpdater (Squirrel.Mac). macOS only accepts an update
 * signed by the same Developer ID as the running app, so development and ad-hoc builds never update.
 */
export function startAutoUpdate(deps: { isBusy(): boolean; onChange(): void }): { needsManualUpdate(): boolean } {
  const updater = createUpdater({
    source: { check: () => autoUpdater.checkForUpdates(), install: () => autoUpdater.quitAndInstall() },
    ...deps,
  });
  // The App Store updates its own version, and doesn't allow apps to update themselves.
  if (!app.isPackaged || process.mas) return updater;

  autoUpdater.on('update-available', updater.onAvailable);
  autoUpdater.on('update-not-available', updater.onNotAvailable);
  autoUpdater.on('update-downloaded', updater.onDownloaded);
  autoUpdater.on('error', (e) => {
    consoleLog('warn', 'Update failed', { error: String(e) });
    updater.onError();
  });
  try {
    autoUpdater.setFeedURL({ url: FEED_URL, serverType: 'json' });
    updater.start();
  } catch (e) {
    consoleLog('warn', 'Updates are unavailable', { error: String(e) }); // ad-hoc signed build
  }
  return updater;
}

/**
 * An app opened from the DMG or Downloads runs from a read-only place and can't update itself, so
 * offer to move it. Returns true if the app is moving, which restarts it.
 */
export async function offerMoveToApplications(): Promise<boolean> {
  if (!app.isPackaged || process.mas || app.isInApplicationsFolder()) return false;
  const { response } = await dialog.showMessageBox({
    type: 'question',
    message: 'Move Glimpse to your Applications folder?',
    detail: 'Glimpse can only keep itself up to date from there.',
    buttons: ['Move to Applications', 'Not Now'],
    defaultId: 0,
    cancelId: 1,
  });
  if (response !== 0) return false;
  try {
    return app.moveToApplicationsFolder();
  } catch (e) {
    consoleLog('warn', 'Could not move to Applications', { error: String(e) });
    return false;
  }
}
