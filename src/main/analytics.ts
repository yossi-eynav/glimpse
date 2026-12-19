import { app } from 'electron';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { initialize, trackEvent } from '@aptabase/electron/main';
import type { EventProps } from '../core/analytics/usage.ts';
import { consoleLog } from '../core/log.ts';

/**
 * Aptabase app key (EU region), from `appKey` in config/aptabase.json. CI writes it there from
 * the APTABASE_APP_KEY secret. It ships inside every copy of the app and can only send events.
 * Read synchronously because Aptabase must be initialized before app 'ready'.
 */
function readAppKey(): string {
  const path = app.isPackaged ? join(process.resourcesPath, 'aptabase.json') : join(app.getAppPath(), 'config', 'aptabase.json');
  try {
    const { appKey } = JSON.parse(readFileSync(path, 'utf8')) as { appKey?: unknown };
    return typeof appKey === 'string' ? appKey : '';
  } catch {
    return ''; // Missing or broken file: startAnalytics warns and sends nothing.
  }
}

let configured = false;
/** Off until the saved setting is known, so nothing is sent before we know the user's choice. */
let enabled = false;

/** The user's choice in About Glimpse. While off, no event is sent or kept for later. */
export function setAnalyticsEnabled(value: boolean): void {
  enabled = value;
}

/**
 * Must run before app 'ready' and before registerSchemes(): Aptabase registers its own privileged
 * scheme, and Electron keeps only the last registerSchemesAsPrivileged call, so ours has to come after.
 */
export function startAnalytics(): void {
  const appKey = readAppKey();
  configured = /^A-EU-[A-Za-z0-9]+$/.test(appKey);
  if (!configured) {
    consoleLog('warn', 'Analytics disabled: no valid appKey in config/aptabase.json');
    return;
  }
  initialize(appKey).catch((e: unknown) => consoleLog('warn', 'Analytics failed to start', { error: String(e) }));
}

/** Never throws or rejects. Safe to ignore the result; it resolves once the event was sent or failed. */
export async function track(event: string, props?: EventProps): Promise<void> {
  if (!configured || !enabled) return;
  await trackEvent(event, props).catch(() => {});
}
