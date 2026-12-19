import type { AboutInfo, AboutLink } from '../../shared/ipc-types.ts';

type AboutApi = {
  get(): Promise<AboutInfo>;
  setShareAnalytics(enabled: boolean): Promise<AboutInfo>;
  openLink(link: AboutLink): Promise<void>;
};

declare global {
  interface Window {
    about: AboutApi;
  }
}

const api = window.about;
const version = document.getElementById('version') as HTMLParagraphElement;
const analytics = document.getElementById('analytics') as HTMLInputElement;

function show(info: AboutInfo): void {
  version.textContent = `Version ${info.version}`;
  analytics.checked = info.shareAnalytics;
}

show(await api.get());
analytics.disabled = false;
// Show what was actually saved, not just what was clicked.
analytics.addEventListener('change', async () => {
  try {
    show(await api.setShareAnalytics(analytics.checked));
  } catch {
    show(await api.get());
  }
});
for (const link of ['contact', 'website', 'privacy'] as const) {
  document.getElementById(link)?.addEventListener('click', () => void api.openLink(link));
}
