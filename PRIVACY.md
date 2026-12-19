# Glimpse Privacy Policy

**Product:** Glimpse
**Publisher:** The developer of Glimpse, an independent developer ("we", "us")
**Contact:** [yossi.eynav@gmail.com](mailto:yossi.eynav@gmail.com)
**Last updated:** 2026-12-19

## Summary

Glimpse shows photos you pick from Google Photos as your Mac's wallpaper.
Your photos and Google account details stay on your Mac, and we never see them. Glimpse talks to Google, to sign you in and fetch the photos you picked, sends anonymous usage events to our analytics provider, Aptabase, unless you turn them off, and, if you got it from our website, checks GitHub for updates.

## What Glimpse accesses

When you sign in with Google, Glimpse asks for:

- **The photos you pick.** You choose them in Google's own photo picker. Glimpse gets read-only
  access to those photos only.
- **Your Google account email address.** Glimpse shows it in its menu so you know which account
  is signed in.
- **Sign-in tokens.** Google gives these to Glimpse so it can fetch your picked photos without
  asking you to sign in every time.

Glimpse cannot see the rest of your Google Photos library. It never uploads, changes, or deletes
anything in your library.

## How Glimpse uses it

Glimpse uses this information only to:

- set your picked photos as your wallpaper;
- keep working when you are offline, using the copies saved on your Mac;
- show which Google account is signed in.

Glimpse does not use your Google information for anything else. Separately, it sends the anonymous usage events described below.

## Where it's stored

Everything is stored **only on your Mac**. We do not run any servers. The only thing stored elsewhere is the anonymous usage data described below. On your Mac, Glimpse keeps:

- copies of your picked photos, sized for your screen, and small thumbnails;
- the ID, size, and date of each picked photo, so it knows which photos you chose;
- your settings, such as how often the wallpaper changes;
- the wallpaper you had before Glimpse changed it, so it can put it back when you turn Glimpse
  off;
- your sign-in tokens, encrypted with a key kept in your macOS Keychain.

Glimpse does not write log files. Messages it prints while running hide your tokens.

## Who it's shared with

Glimpse sends your Google sign-in information **only to Google**, to sign you in and to download the photos you
picked. Signing in and picking photos happen on Google's own pages, in your web browser. Glimpse contacts two other services: Aptabase, which receives anonymous usage events unless you turn them off, and GitHub, where the version from our website checks for and downloads new versions of itself. Like any website, GitHub sees your IP address when that happens. The Mac App Store version is updated by the App Store and does not contact GitHub. Neither service receives your Google data.

We do not sell, rent, or share your information, and we do not use it for advertising. Glimpse has no ads and does not track you across apps or websites.

## Anonymous usage data

Glimpse sends anonymous usage events so we can see which features are used and fix problems. They are processed for us by [Aptabase](https://aptabase.com), in its EU region. It is on by default. You can turn it off at any time: choose **About Glimpse** in the menu and clear **Share anonymous usage statistics**. While it is off, nothing is sent.

- **What is sent:** actions such as opening the app, signing in, how many photos you add and have selected (only the number), changing the interval, pausing, turning Glimpse off, changing "Start at login", clicking "Contact me", or quitting; a short error type if sign-in fails; the app version, macOS version and language; and a random session ID that is not saved on your Mac.
- **Country:** Aptabase works out your country from your IP address. It does not store the IP address.
- **What is never sent:** your email address, Google account details, photos, photo IDs or file names.
- **Daily count:** Glimpse saves the date it last reported being used, on your Mac only, so each day is counted once.

## Google API Services User Data Policy

Glimpse's use and transfer to any other app of information received from Google APIs will
adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements.

## Keeping and deleting your data

Your data stays on your Mac until you delete it:

- **Remove a photo** in Glimpse, and its copy and thumbnail are deleted.
- **Sign out**, and Glimpse deletes every copy of your photos, your thumbnails, your photo list,
  your email address, and your tokens. It also tells Google to cancel its access.
- **Uninstall Glimpse** and delete its folder, `~/Library/Application Support/Glimpse/`, to
  remove your settings and everything else it saved.

You can also cancel Glimpse's access to your Google account at any time at
<https://myaccount.google.com/permissions>.

## Security

Your sign-in tokens are encrypted with a key held in your macOS Keychain. Glimpse never sends your photos anywhere; it only downloads them from Google. No system is perfectly secure, so please
keep your Mac protected with a password.

## Children

Glimpse is not meant for children under 13. Google's own age rules apply to Google accounts.

## Your rights

Depending on where you live, laws such as the GDPR, the UK GDPR, and California privacy law give
you rights to see, correct, and delete your personal information, and to object to its use.
Your photos, account details and settings are on your Mac and under your control. The usage events carry no name, email or lasting ID, so we cannot tell which ones came from you. You can see it in the folders above, and delete it as described in "Keeping and
deleting your data". If you have questions, contact us.

## Changes to this policy

This policy describes the current version of Glimpse. If we change how Glimpse handles your
information, we will update this policy and change the "Last updated" date above. We will
announce important changes in the app's release notes.

## Contact

Questions about privacy? Email [yossi.eynav@gmail.com](mailto:yossi.eynav@gmail.com).

## Not affiliated with Google

Glimpse is not affiliated with, endorsed by, or sponsored by Google. Google Photos is a trademark
of Google LLC.
