/** Electron's autoUpdater, reduced to what the policy below needs. */
export type UpdateSource = {
  /** Asks the feed for a newer version and, if there is one, downloads it. */
  check(): void;
  /** Quits, replaces the app and opens it again. */
  install(): void;
};

type Timers = { setInterval(fn: () => void, ms: number): unknown };

export const CHECK_EVERY_MS = 4 * 60 * 60_000;
export const RETRY_INSTALL_MS = 60_000;

/**
 * Updates are mandatory: checked on launch and every few hours, downloaded in the background, and
 * installed without asking. Installing restarts the app, so it waits until the user isn't in the
 * middle of something (an open window or a sign-in).
 */
export function createUpdater(deps: {
  source: UpdateSource;
  isBusy(): boolean;
  /** Called when `needsManualUpdate` changes. */
  onChange(): void;
  timers?: Timers;
}) {
  const timers = deps.timers ?? { setInterval };
  let phase: 'idle' | 'checking' | 'downloading' | 'ready' | 'installing' = 'idle';
  let needsManualUpdate = false;

  const setNeedsManualUpdate = (value: boolean) => {
    if (needsManualUpdate === value) return;
    needsManualUpdate = value;
    deps.onChange();
  };
  const check = () => {
    // A second check during a download would download the update twice.
    if (phase !== 'idle') return;
    phase = 'checking';
    deps.source.check();
  };
  const installIfFree = () => {
    if (phase !== 'ready' || deps.isBusy()) return;
    phase = 'installing';
    deps.source.install();
  };

  return {
    start(): void {
      check();
      timers.setInterval(check, CHECK_EVERY_MS);
      timers.setInterval(installIfFree, RETRY_INSTALL_MS);
    },
    /** True when a newer version exists but couldn't be installed, so the user has to download it. */
    needsManualUpdate: () => needsManualUpdate,
    onAvailable(): void {
      phase = 'downloading';
    },
    onNotAvailable(): void {
      phase = 'idle';
      setNeedsManualUpdate(false);
    },
    onDownloaded(): void {
      phase = 'ready';
      installIfFree();
    },
    onError(): void {
      // Failing to reach the feed (offline) is normal; failing after an update was found is not.
      if (phase !== 'checking' && phase !== 'idle') setNeedsManualUpdate(true);
      phase = 'idle';
    },
  };
}
