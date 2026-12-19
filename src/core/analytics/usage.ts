import type { FileSystem } from '../persistence/fs.ts';
import type { Clock } from '../rotation/clock.ts';

/**
 * Anonymous usage events. Event names and props are fixed here so nothing personal can leak in:
 * no email, no Google data, no photo IDs, no file names, no error messages.
 */
export type EventProps = Record<string, string | number | boolean>;
/** Never rejects; resolves once the event was sent or failed. Most callers don't wait for it. */
export type Track = (event: string, props?: EventProps) => Promise<void> | void;

/** Waits for an event to go out, but never longer than `ms`, so being offline can't hold up quitting. */
export async function sentWithin(sent: Promise<void> | void, ms: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([sent, new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))]).catch(() => {});
  clearTimeout(timer);
}

/** A rough range instead of an exact count. */
export function countBucket(n: number): string {
  if (n <= 0) return '0';
  if (n === 1) return '1';
  if (n <= 5) return '2-5';
  if (n <= 20) return '6-20';
  if (n <= 50) return '21-50';
  if (n <= 200) return '51-200';
  return '200+';
}

/** The event for a tray menu click, or undefined for items tracked elsewhere (sign-in, start at login) or unknown ids. */
export function menuEvent(id: string): { event: string; props?: EventProps } | undefined {
  const interval = /^interval:(\d+)$/.exec(id);
  if (interval) return { event: 'interval_changed', props: { minutes: Number(interval[1]), source: 'menu' } };
  const events: Record<string, string> = {
    chooseImages: 'choose_photos_opened',
    customInterval: 'custom_interval_opened',
    start: 'rotation_started',
    pause: 'paused',
    resume: 'resumed',
    next: 'next_photo',
    turnOff: 'turned_off',
    turnOn: 'turned_on',
    signOut: 'signed_out',
    contact: 'contact_clicked',
    quit: 'quit_clicked',
  };
  const event = events[id];
  return event ? { event } : undefined;
}

/** A short, non-personal reason for a failed sign-in: the error's kind or class name, never its message. */
export function signInFailureReason(error: unknown): string {
  const kind = (error as { kind?: unknown } | null)?.kind;
  if (typeof kind === 'string' && /^[A-Za-z]{1,40}$/.test(kind)) return kind;
  const name = (error as { name?: unknown } | null)?.name;
  if (typeof name === 'string' && /^[A-Za-z]{1,40}$/.test(name)) return name;
  return 'Unknown';
}

/** Local calendar day as YYYY-MM-DD. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Sends `daily_active` at most once per local calendar day on this Mac, so daily users can be
 * counted without any user or device ID. Only the date of the last send is kept on disk.
 */
export function createDailyActive(deps: { fs: FileSystem; path: string; clock: Clock; track: Track }) {
  let lastDay: string | undefined;
  let loaded = false;
  let running: Promise<void> | undefined;

  async function run(): Promise<void> {
    if (!loaded) {
      try {
        const saved = JSON.parse(new TextDecoder().decode(await deps.fs.read(deps.path))) as { lastActiveDay?: unknown };
        if (typeof saved.lastActiveDay === 'string') lastDay = saved.lastActiveDay;
      } catch {
        // Missing or unreadable: treat as never sent.
      }
      loaded = true;
    }
    const today = localDay(deps.clock.now());
    if (today === lastDay) return;
    lastDay = today;
    void deps.track('daily_active');
    await deps.fs.writeAtomic(deps.path, JSON.stringify({ lastActiveDay: today }));
  }

  return {
    /** Call on launch and periodically (rotation tick, wake). Cheap when already sent today. */
    check(): Promise<void> {
      running ??= run().finally(() => (running = undefined));
      return running;
    },
  };
}
