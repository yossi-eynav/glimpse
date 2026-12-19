import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

// Notarization credentials: a saved Keychain profile on a developer's Mac, or an App Store Connect
// API key in CI. @electron/notarize accepts only one kind at a time.
const { NOTARY_KEYCHAIN_PROFILE, APPLE_API_KEY, APPLE_API_KEY_ID, APPLE_API_ISSUER } = process.env;
const notarize = NOTARY_KEYCHAIN_PROFILE
  ? { keychainProfile: NOTARY_KEYCHAIN_PROFILE }
  : APPLE_API_KEY && { appleApiKey: APPLE_API_KEY, appleApiKeyId: APPLE_API_KEY_ID, appleApiIssuer: APPLE_API_ISSUER };

export default {
  packagerConfig: {
    name: 'Glimpse',
    appBundleId: 'com.yossieynav.glimpse',
    icon: 'assets/icon', // assets/icon.icns, made from assets/wallpaper.png
    extendInfo: { LSUIElement: true },
    extraResource: ['build/glimpse-helper', 'config/google.json', 'config/aptabase.json'],
    ignore: [/^\/(src|tests|specs|native|scripts|\.specify|\.claude|build|config|out)(\/|$)/],
    ...(notarize && {
      // By default a signing error is silently ignored and only shows up later as "not signed".
      // Batching cuts hundreds of codesign calls, each needing Apple's timestamp server, to a few.
      osxSign: { continueOnError: false, batchCodesignCalls: true },
      osxNotarize: notarize,
    }),
  },
  hooks: {
    // Without a Developer ID, ad-hoc sign the whole bundle before the makers pack it, so a
    // downloaded copy gets "Open Anyway" instead of "damaged" (specs/007-ci-release-builds R1).
    postPackage: async (_config, { outputPaths }) => {
      if (notarize) return;
      for (const dir of outputPaths) {
        execFileSync('scripts/adhoc-sign.sh', [join(dir, 'Glimpse.app')], { stdio: 'inherit' });
      }
    },
  },
  makers: [
    { name: '@electron-forge/maker-zip', platforms: ['darwin'] },
    { name: '@electron-forge/maker-dmg', platforms: ['darwin'], config: { icon: 'assets/icon.icns' } },
  ],
};
