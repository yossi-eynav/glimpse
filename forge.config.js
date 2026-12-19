import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

// Notarization credentials: a saved Keychain profile on a developer's Mac, or an App Store Connect
// API key in CI. @electron/notarize accepts only one kind at a time.
const { NOTARY_KEYCHAIN_PROFILE, APPLE_API_KEY, APPLE_API_KEY_ID, APPLE_API_ISSUER } = process.env;
const notarize = NOTARY_KEYCHAIN_PROFILE
  ? { keychainProfile: NOTARY_KEYCHAIN_PROFILE }
  : APPLE_API_KEY && { appleApiKey: APPLE_API_KEY, appleApiKeyId: APPLE_API_KEY_ID, appleApiIssuer: APPLE_API_ISSUER };

// App Store build (scripts/build-mas.sh): sandboxed, signed with Apple Distribution. "local" makes a
// sandboxed copy signed with Developer ID, because macOS won't run an App Store signature locally.
const { MAS_BUILD, MAS_PROFILE, MAS_BUILD_NUMBER } = process.env;
const masLocal = MAS_BUILD === 'local';
const masSign = {
  continueOnError: false,
  batchCodesignCalls: true,
  ...(masLocal
    ? { identity: 'Developer ID Application', preAutoEntitlements: false }
    : { identity: 'Apple Distribution', type: 'distribution', provisioningProfile: MAS_PROFILE }),
  // Nested code keeps the default sandbox-and-inherit entitlements. The hardened runtime is only for
  // apps outside the App Store; with it, the sandboxed app crashes on launch (it blocks V8's JIT).
  optionsForFile: (path) => ({
    hardenedRuntime: false,
    ...(path.endsWith('/Glimpse.app') && { entitlements: masLocal ? 'config/mas-local.entitlements' : 'config/mas.entitlements' }),
  }),
};

export default {
  packagerConfig: {
    name: 'Glimpse',
    // The local test copy gets its own ID, so it can't touch the data of a real install.
    appBundleId: masLocal ? 'com.yossieynav.glimpse.localtest' : 'com.yossieynav.glimpse',
    icon: 'assets/icon', // assets/icon.icns, made from assets/wallpaper.png
    extendInfo: {
      LSUIElement: true,
      LSMinimumSystemVersion: '14.0', // what glimpse-helper is built for
      LSApplicationCategoryType: 'public.app-category.photography',
      ...(masLocal && { ElectronTeamID: '9F2AJ5EL6P' }), // the store build gets it from the profile
      ITSAppUsesNonExemptEncryption: false, // only standard HTTPS and Apple's Keychain
    },
    ...(MAS_BUILD_NUMBER && { buildVersion: MAS_BUILD_NUMBER }),
    extraResource: ['build/glimpse-helper', 'config/google.json', 'config/aptabase.json'],
    // Electron's Info.plist asks for the camera, microphone and Bluetooth, which Glimpse never uses.
    afterCopyExtraResources: [
      async ({ buildPath }) => {
        const plist = join(buildPath, 'Glimpse.app/Contents/Info.plist');
        for (const key of ['AudioCapture', 'BluetoothAlways', 'BluetoothPeripheral', 'Camera', 'Microphone']) {
          execFileSync('plutil', ['-remove', `NS${key}UsageDescription`, plist]);
        }
      },
    ],
    ignore: [/^\/(src|tests|specs|native|scripts|\.specify|\.claude|build|config|out)(\/|$)/],
    ...(MAS_BUILD ? { osxSign: masSign } : notarize && {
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
      if (notarize || MAS_BUILD) return;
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
