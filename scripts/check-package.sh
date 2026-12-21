#!/usr/bin/env bash
# Checks a packaged Glimpse.app (contracts/distribution.md D5, specs/008 M3): valid Developer ID
# signature notarized by Apple, Apple silicon binaries, the bundled helper and config, and no
# screensaver. Pass "adhoc" for a local build made without a Developer ID. Exits 1 if any check fails.
set -uo pipefail

app="${1:?usage: check-package.sh <path/to/Glimpse.app> [adhoc]}"
kind="${2:-notarized}"
failed=0

check() {
  local label="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    echo "ok   $label"
  else
    echo "FAIL $label"
    failed=1
  fi
}

check "signature is valid (codesign --verify --deep --strict)" codesign --verify --deep --strict "$app"
if ! codesign --verify --deep --strict "$app" 2>/dev/null; then
  codesign --verify --deep --strict "$app" 2>&1 | sed 's/^/     /'
fi
if [[ "$kind" == adhoc ]]; then
  check "signature is ad-hoc" bash -c 'codesign -dv "$1" 2>&1 | grep "^Signature=adhoc$"' _ "$app"
else
  for target in "$app" "$app/Contents/Resources/glimpse-helper"; do
    check "Developer ID signature: $(basename "$target")" bash -c 'codesign -dvv "$1" 2>&1 | grep "^Authority=Developer ID Application: "' _ "$target"
  done
  check "notarized by Apple" codesign --verify --strict -R=notarized --check-notarization "$app"
  check "notarization ticket is stapled" xcrun stapler validate "$app"
fi
for binary in MacOS/Glimpse Resources/glimpse-helper; do
  check "Apple silicon only: $binary" bash -c '[[ $(lipo -archs "$1") == arm64 ]]' _ "$app/Contents/$binary"
done
for f in glimpse-helper google.json aptabase.json; do
  check "bundles Resources/$f" test -e "$app/Contents/Resources/$f"
done
check "no screensaver bundled" test ! -e "$app/Contents/Resources/Glimpse.saver"

exit "$failed"
