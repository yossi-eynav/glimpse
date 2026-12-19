import { app, dialog, net, powerMonitor, safeStorage, screen, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { countBucket, createDailyActive, menuEvent, sentWithin, signInFailureReason } from '../core/analytics/usage.ts';
import { createGoogleClient } from '../core/auth/google-client.ts';
import { persistRefreshedTokens, signIn } from '../core/auth/sign-in.ts';
import { signOut } from '../core/auth/sign-out.ts';
import { TokenStore } from '../core/auth/token-store.ts';
import { createDownloader } from '../core/library/downloader.ts';
import { createPhotoStore } from '../core/library/photo-store.ts';
import { createSelectionSession } from '../core/library/selection-session.ts';
import { contactLink } from '../core/contact/contact-link.ts';
import { consoleLog } from '../core/log.ts';
import { menuModel } from '../core/menu/menu-model.ts';
import { currentNotice } from '../core/menu/notice.ts';
import { NodeFileSystem } from '../core/persistence/fs.ts';
import { loadState, saveState } from '../core/persistence/state-file.ts';
import { createPickerClient } from '../core/picker/picker-client.ts';
import { systemClock } from '../core/rotation/clock.ts';
import { createRotationEngine } from '../core/rotation/engine.ts';
import { setAnalyticsEnabled, startAnalytics, track } from './analytics.ts';
import { DOWNLOAD_URL, offerMoveToApplications, startAutoUpdate } from './auto-update.ts';
import { registerIpc } from './ipc.ts';
import { createLoginItem } from './platform/login-item.ts';
import { createSafeStorageBox } from './platform/safe-storage-box.ts';
import { startLoopbackServer } from './platform/loopback-server.ts';
import { createHelperDesktop } from './platform/helper-desktop.ts';
import { handleProtocols, registerSchemes } from './protocols.ts';
import { createScheduler } from './scheduler.ts';
import { wireSystemEvents } from './system-events.ts';
import { createTray } from './tray.ts';
import { createWindows } from './windows.ts';

const isPrimaryInstance = app.requestSingleInstanceLock();
// Analytics first: both register privileged schemes, and Electron keeps only the last call (see analytics.ts).
if (isPrimaryInstance) startAnalytics();
registerSchemes();

// A menu bar app: closing every window must not quit it (FR-001).
app.on('window-all-closed', () => {});

async function loadGoogleConfig(): Promise<{ clientId: string; clientSecret: string }> {
  const path = app.isPackaged ? join(process.resourcesPath, 'google.json') : join(app.getAppPath(), 'config', 'google.json');
  const config = JSON.parse(await readFile(path, 'utf8')) as { clientId?: string; clientSecret?: string };
  if (!config.clientId || !config.clientSecret) throw new Error(`Missing clientId/clientSecret in ${path}`);
  return { clientId: config.clientId, clientSecret: config.clientSecret };
}

/** The largest connected display in physical pixels, for the wallpaper download size. */
function largestDisplaySize(): { width: number; height: number } {
  return screen
    .getAllDisplays()
    .map((d) => ({ width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) }))
    .reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a), { width: 1920, height: 1080 });
}

async function main(): Promise<void> {
  await app.whenReady();
  app.dock?.hide();
  if (await offerMoveToApplications()) return;

  const appDir = app.getAppPath();
  const dataDir = app.getPath('userData');
  const fs = new NodeFileSystem();
  const photos = createPhotoStore({ fs, dir: dataDir });
  const tokenStore = new TokenStore({ fs, path: join(dataDir, 'tokens.bin'), box: createSafeStorageBox(safeStorage) });

  const google = createGoogleClient({
    ...(await loadGoogleConfig()),
    // Electron's net.fetch uses the system proxy and certificate settings; it takes strings, not URL objects.
    fetch: (input, init) => net.fetch(input instanceof URL ? input.toString() : input, init),
  });
  persistRefreshedTokens(google, tokenStore);
  const stored = await tokenStore.load();
  if (stored) google.oauth.setCredentials(stored);

  const state = await loadState(fs, dataDir);
  setAnalyticsEnabled(state.settings.shareAnalytics);
  void track('app_started');
  const dailyActive = createDailyActive({ fs, path: join(dataDir, 'analytics.json'), clock: systemClock, track });
  const checkDailyActive = () => {
    if (state.settings.shareAnalytics) void dailyActive.check().catch(() => {});
  };
  checkDailyActive();
  if (!stored && state.account.status !== 'signedOut') state.account = { status: 'needsReauth', email: state.account.email };

  // Our own wallpaper helper (contracts/wallpaper-helper.md); it also re-applies the photo on Space changes.
  const desktop = createHelperDesktop({
    command: app.isPackaged ? join(process.resourcesPath, 'glimpse-helper') : join(appDir, 'build', 'glimpse-helper'),
    args: ['--photos-dir', photos.photosDir],
    log: consoleLog,
  });
  app.on('before-quit', () => void desktop.stop());

  const engine = createRotationEngine({
    state,
    clock: systemClock,
    desktop,
    photos,
    random: Math.random,
    save: (s) => saveState(fs, dataDir, s),
    log: consoleLog,
  });

  const openExternal = (url: string) => shell.openExternal(url);
  const picker = createPickerClient({ google, clock: systemClock, openExternal });
  const downloader = createDownloader({ google, fs, dir: dataDir });

  const windows = createWindows({
    preloadDir: join(appDir, 'dist', 'preload'),
    onClosed: (kind) => {
      if (kind === 'selection') void session.discard();
    },
  });

  const session = createSelectionSession({
    engine,
    picker,
    downloader,
    photos,
    clock: systemClock,
    displaySize: largestDisplaySize,
    onDraftChanged: (view) => windows.get('selection')?.webContents.send('selection:draftChanged', view),
    log: consoleLog,
    onLowDisk: () => {
      lowDisk = true;
      consoleLog('warn', 'Low disk space: stopped saving new photos');
      renderMenu();
    },
    onSelectionCommitted: ({ addedIds }) => {
      if (addedIds.length > 0) void track('photos_added', { count: countBucket(addedIds.length), photos: addedIds.length });
      const total = engine.getState().selection.photos.length;
      void track('selection_saved', { total: countBucket(total), photos: total });
      return engine.selectionChanged({ addedIds });
    },
  });

  const loginItem = createLoginItem(app);
  await engine.update((s) => (s.settings.startAtLogin = loginItem.isEnabled()));

  handleProtocols({
    rendererDir: join(appDir, 'dist', 'renderer'),
    thumbPath: photos.thumbPath,
    isKnownId: (id) =>
      Boolean(session.view()?.photos.some((p) => p.id === id) || engine.getState().selection.photos.some((p) => p.id === id)),
  });
  registerIpc({
    session,
    engine,
    windows,
    track,
    about: {
      version: app.getVersion(),
      openExternal,
      links: {
        contact: () => contactLink({ appVersion: app.getVersion(), osVersion: process.getSystemVersion() }),
        website: () => 'https://glimpse-macos-app.dev',
        privacy: () => 'https://glimpse-macos-app.dev/privacy',
      },
      setShareAnalytics: async (enabled) => {
        if (!enabled) setAnalyticsEnabled(false); // stop at once, even if saving fails
        await engine.update((s) => (s.settings.shareAnalytics = enabled));
        setAnalyticsEnabled(enabled);
        checkDailyActive();
      },
    },
  });

  let signingIn = false;
  const runSignIn = async (): Promise<boolean> => {
    signingIn = true;
    void track('sign_in_started');
    try {
      const { email } = await signIn({ google, tokenStore, openExternal, startLoopback: () => startLoopbackServer({ timeoutMs: 5 * 60_000 }) });
      await engine.update((s) => (s.account = { status: 'signedIn', email }));
      void track('sign_in_succeeded');
      return true;
    } catch (e) {
      void track('sign_in_failed', { reason: signInFailureReason(e) });
      void dialog.showMessageBox({ type: 'warning', message: 'Sign-in was not completed', detail: (e as Error).message });
      return false;
    } finally {
      signingIn = false;
    }
  };

  let lowDisk = false;

  const handlers: Record<string, () => unknown> = {
    signIn: runSignIn,
    chooseImages: async () => {
      if (engine.getState().account.status === 'needsReauth' && !(await runSignIn())) return;
      if (!session.view()) session.open();
      windows.show('selection');
    },
    customInterval: () => windows.show('custom-interval'),
    start: () => engine.start(),
    pause: () => engine.pause(),
    resume: () => engine.resume(),
    next: () => engine.next(),
    // Feature 004: give the Mac back, keeping sign-in, photos and settings (FR-008–FR-010).
    turnOff: async () => {
      windows.close('selection'); // discards any pick in progress
      await engine.turnOff();
    },
    turnOn: () => engine.turnOn(),
    toggleLogin: async () => {
      loginItem.setEnabled(!engine.getState().settings.startAtLogin);
      await engine.update((s) => (s.settings.startAtLogin = loginItem.isEnabled()));
      void track('start_at_login_changed', { enabled: loginItem.isEnabled() });
    },
    signOut: async () => {
      windows.close('selection');
      await signOut({ engine, google, tokenStore, photos });
    },
    about: () => {
      app.focus({ steal: true }); // a menu bar app isn't in front, so the window could open behind others
      windows.show('about');
    },
    downloadUpdate: () => openExternal(DOWNLOAD_URL),
    quit: () => app.quit(),
  };

  const onClick = (id: string) => {
    const interval = /^interval:(\d+)$/.exec(id);
    const handler = interval ? () => engine.setInterval(Number(interval[1])) : handlers[id];
    if (!handler) return consoleLog('warn', 'No handler for menu item', { id });
    // Clicking the interval that is already selected changes nothing, so it isn't counted.
    const unchanged = interval && Number(interval[1]) === engine.getState().settings.intervalMinutes;
    const usage = unchanged ? undefined : menuEvent(id);
    const sent = usage && track(usage.event, usage.props);
    // Quitting ends the process, so give its event a moment to go out first.
    const run = async () => {
      if (id === 'quit') await sentWithin(sent, 1_000);
      await handler();
    };
    void run().catch((e: unknown) => consoleLog('error', 'Menu action failed', { id, error: String(e) }));
  };

  const updates = startAutoUpdate({ isBusy: () => signingIn || windows.anyOpen(), onChange: () => renderMenu() });

  const tray = createTray({ iconPath: join(appDir, 'assets', 'trayTemplate.png'), onClick });
  function renderMenu() {
    const state = engine.getState();
    tray.render(menuModel({ state, notice: currentNotice({ state, isOnline: net.isOnline(), lowDisk, needsManualUpdate: updates.needsManualUpdate() }), now: Date.now() }));
  }
  engine.onChange(renderMenu);
  renderMenu();

  // Retry downloads left pending by a network drop whenever the rotation ticks or the Mac wakes.
  const retryIfOnline = () => {
    if (net.isOnline()) void session.retryPending();
  };
  const tickAndRetry = async () => {
    retryIfOnline();
    checkDailyActive();
    await engine.tick();
  };

  createScheduler({ ...engine, tick: tickAndRetry });
  wireSystemEvents({ screen, powerMonitor, engine: { ...engine, tick: tickAndRetry } });

  try {
    await desktop.start();
  } catch (e) {
    // Keep the tray running so sign-in and choosing photos still work.
    void track('helper_start_failed');
    dialog.showErrorBox('Glimpse could not start its wallpaper helper', (e as Error).message);
    return;
  }
  await engine.restore();
}

if (!isPrimaryInstance) {
  app.quit();
} else {
  main().catch((e: unknown) => {
    console.error(e);
    dialog.showErrorBox('Glimpse could not start', (e as Error).message);
    app.quit();
  });
}
