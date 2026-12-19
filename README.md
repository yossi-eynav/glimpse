# Glimpse

A macOS menu bar app that rotates your desktop wallpaper through photos you choose from Google
Photos.

- **Menu bar only**: there is no Dock icon. Every option is in the menu bar menu. When you are
  signed out, the options are **Sign in with Google**, **About Glimpse** and **Quit**.
- **About**: **About Glimpse** shows the version you have, lets you turn anonymous usage statistics
  off, and links to the website and privacy policy.
- **Contact**: **Contact me 🚀** in About Glimpse opens a new Gmail message to the developer in your browser, with
  the Glimpse and macOS versions filled in. You review it and send it from your own account.
- **Choosing photos**: "Choose Google Photos images…" opens a selection window. **Add from Google
  Photos…** opens Google's picker in your browser, and the photos you pick are saved on your Mac,
  so rotation keeps working offline.
- **Rotation**: pick an interval from 1 minute to 7 days. Each change shows a random photo from
  your selection, never the one already on screen. The photo fills the screen on every display
  and on every Space (desktop) you switch to. If you pick a wallpaper yourself in System
  Settings, it stays until the next change.
- **Privacy**: the app has read-only access to the photos you pick. Photos and tokens stay on
  your Mac, and tokens are encrypted with a key kept in your Keychain.

The full specification is in [`specs/001-photos-wallpaper-rotation/`](specs/001-photos-wallpaper-rotation/).

## Install

Glimpse runs on macOS 14 (Sonoma) or later, on Apple silicon and Intel Macs. The newest build
is always on the [latest release](https://github.com/yossi-eynav/glimpse/releases/latest):
[Glimpse-universal.dmg](https://github.com/yossi-eynav/glimpse/releases/latest/download/Glimpse-universal.dmg)
or [Glimpse-universal.zip](https://github.com/yossi-eynav/glimpse/releases/latest/download/Glimpse-universal.zip).

1. Download **Glimpse-universal.dmg**, open it, and drag Glimpse to Applications.
2. Open Glimpse. macOS asks you to confirm the first time, because it came from the internet.
   Click **Open**.
3. Glimpse appears in the menu bar.

Glimpse is signed with a Developer ID and notarized by Apple.

After an update, macOS may ask to let Glimpse use its saved sign-in in your Keychain. Choose
**Always Allow**.

## Requirements (to build from source)

- macOS 14 (Sonoma) or later
- Node.js 24 or later
- Command Line Tools (`xcode-select --install`), for `swiftc` and `lipo`, which build the
  wallpaper helper. Full Xcode is not needed.

## Google Cloud setup

1. Create a project at <https://console.cloud.google.com/> and enable the **Photos Picker API**.
2. Configure the **OAuth consent screen**. While it is in *Testing*, add your Google account as a
   test user. In Testing mode, refresh tokens expire after 7 days, so expect to be asked to sign
   in again.
3. Create an **OAuth client ID** of type **Desktop app**.
4. Copy the config file and fill in the client ID and secret:

   ```sh
   cp config/google.example.json config/google.json
   ```

   `config/google.json` is git-ignored. Google treats a Desktop-app client secret as not
   confidential, but keep it out of version control anyway.

## Develop

```sh
npm install
npm test             # every behavior test; runs offline, no network access
npm run typecheck
npm run build:native # builds build/glimpse-helper with swiftc
npm start            # compiles TypeScript and launches the app in the menu bar
```

All behavior lives in `src/core/`, which has no Electron imports and is tested with `node:test`.
`src/main/`, `src/preload/` and `src/renderer/` are thin Electron layers.

The photo selection window is built with [MUI](https://mui.com) (Material UI) on React. Its
dependencies are React, MUI and Emotion. `npm run build` compiles the main process with `tsc`
and bundles that window with esbuild into `dist/renderer/selection/selection.js`. Its text and
states live in `src/renderer/selection/view-model.ts`, which is unit-tested; the components are
checked by a render test that uses `react-dom/server`.

`native/helper/` holds `glimpse-helper`, the small Swift wallpaper helper. The app runs it as a
child process and talks to it over a pipe. It sets the wallpaper and re-applies it on Space
changes. See
[`contracts/wallpaper-helper.md`](specs/001-photos-wallpaper-rotation/contracts/wallpaper-helper.md)
and [what changed since](specs/010-no-external-change-detection/contracts/wallpaper-helper.md).

Tests never change your real wallpaper: they drive a fake helper (`tests/support/fake-helper.mjs`).

## Mac App Store build

`scripts/build-mas.sh <profile.provisionprofile>` builds the signed package for Transporter. It runs
in the App Sandbox (`config/mas.entitlements`) and has no updater, because the App Store updates it.
`scripts/build-mas.sh local` builds a sandboxed copy that runs on this Mac, with its own app ID.

## Usage analytics

Events are on by default, and users can turn them off in About Glimpse (`settings.shareAnalytics`).

Anonymous usage events go to [Aptabase](https://aptabase.com) (EU region). The app key is
`appKey` in `config/aptabase.json` (git-ignored; copy `config/aptabase.example.json`). Until it is
set, nothing is sent, and packaging needs the file to exist. CI takes it from the
`APTABASE_APP_KEY` repository secret. Event names and the
rules for what may be sent are in `src/core/analytics/usage.ts`. Never send email, Google data,
photo IDs, file names or error messages, and update `PRIVACY.md` when what is sent changes.

## Package, sign and notarize

```sh
npm run make
```

This builds a universal `.app`, plus a zip and a DMG, in `out/make/`. By default the app is
ad-hoc signed (`scripts/adhoc-sign.sh`, run after packaging), which needs no Apple Developer
account. Anyone else who downloads such a build has to approve it with **Open Anyway** in System
Settings. `scripts/check-package.sh out/Glimpse-darwin-universal/Glimpse.app` checks the signature,
notarization, architectures and bundled files; add `adhoc` for an ad-hoc build.

To sign with a Developer ID and notarize instead, set these environment variables first:

| Variable | Meaning |
|----------|---------|
| `NOTARY_KEYCHAIN_PROFILE` | A profile saved with `xcrun notarytool store-credentials` |
| `DEVELOPER_ID` | Used to sign `glimpse-helper`, for example `Developer ID Application: Name (TEAMID)` |

Then notarize the DMG with `scripts/notarize-dmg.sh out/make/dmg/universal/*.dmg`. CI does the same
with an App Store Connect API key instead of a saved profile.

The DMG maker depends on two native modules, `fs-xattr` and `macos-alias`, which build during
install. Their install scripts are approved in `package.json` (`allowScripts`), so `npm ci` and
`npm install` build them.

## Continuous builds

`.github/workflows/build.yml` runs on GitHub Actions:

| Event | What happens |
|-------|--------------|
| Push to any branch | Type check and tests, then a signed and notarized dmg and zip, attached to the run for 30 days as `Glimpse-<version>-<commit>` |
| Push to `main` | All of the above, then the [latest release](https://github.com/yossi-eynav/glimpse/releases/latest) is replaced with this build |
| Pull request from this repository | Type check, tests and the build |
| Pull request from a fork | Type check and tests only; forks never get the secrets |

**Shipping an update**: run `npm version minor --no-git-tag-version` (or `patch`), commit and push to
`main`. Installed copies check for a new version on launch and every 4 hours, download it, and
restart into it without asking. Pushes that don't change `version` replace the public download but
don't reach installed copies. Only Developer ID signed builds can update.

A newer push to the same branch cancels the older run. A failed run never changes the latest
release.

**Setup (once)**: in GitHub, go to **Settings → Secrets and variables → Actions** and add these
repository secrets. If any is missing, the build fails and names it.

| Secret | Value |
|--------|-------|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From `config/google.json` |
| `APTABASE_APP_KEY` | From `config/aptabase.json` |
| `DEVELOPER_ID_P12_BASE64` | The Developer ID Application certificate and key, exported as `.p12`, in base64 |
| `DEVELOPER_ID_P12_PASSWORD` | The password of that `.p12` |
| `APPLE_API_KEY_P8` | Contents of an App Store Connect API key (`.p8`, Developer role) |
| `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` | That key's ID and issuer ID |

`scripts/copy-signing-secrets.sh` exports the certificate and puts the two `.p12` values on your
clipboard, one after the other.

The repository must be public for anyone to download the releases.

## Known limitations

- **Albums are a snapshot.** Google only lets third-party apps read the photos a user picks in
  Google's picker. Photos added to an album later are not picked up automatically; pick them
  again.

## Legal

- [Privacy Policy](PRIVACY.md)
- [Terms of Service](TERMS.md)

Glimpse is not affiliated with Google. Google Photos is a trademark of Google LLC.

## Credits

<a href="https://www.flaticon.com/free-icons/image-comics" title="Image Comics icons">Image Comics icons created by Design Circle - Flaticon</a>
