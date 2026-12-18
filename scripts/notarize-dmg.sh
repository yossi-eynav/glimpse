#!/usr/bin/env bash
# Signs, notarizes and staples a DMG, so a downloaded copy opens without a warning.
# Electron Forge already does this for the app inside it. Needs $DEVELOPER_ID, plus either
# $NOTARY_KEYCHAIN_PROFILE or $APPLE_API_KEY (path to the .p8), $APPLE_API_KEY_ID and $APPLE_API_ISSUER.
set -euo pipefail

dmg="${1:?usage: notarize-dmg.sh <path/to/Glimpse.dmg>}"
: "${DEVELOPER_ID:?set DEVELOPER_ID to the signing identity}"

if [[ -n "${NOTARY_KEYCHAIN_PROFILE:-}" ]]; then
  credentials=(--keychain-profile "$NOTARY_KEYCHAIN_PROFILE")
else
  credentials=(--key "${APPLE_API_KEY:?}" --key-id "${APPLE_API_KEY_ID:?}" --issuer "${APPLE_API_ISSUER:?}")
fi

codesign --force --timestamp --sign "$DEVELOPER_ID" "$dmg"
xcrun notarytool submit "$dmg" "${credentials[@]}" --wait
# Fails unless Apple accepted the submission above.
xcrun stapler staple "$dmg"
xcrun stapler validate "$dmg"
