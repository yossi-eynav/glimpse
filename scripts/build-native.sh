#!/usr/bin/env bash
# Builds the native piece with swiftc from the Command Line Tools (no Xcode):
#   build/glimpse-helper             wallpaper helper (contracts/wallpaper-helper.md)
# It is built for Apple silicon (arm64), like the app. Signs ad-hoc, or with $DEVELOPER_ID
# (e.g. "Developer ID Application: Name (TEAMID)") when set.
set -euo pipefail

cd "$(dirname "$0")/.."
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p build

sign() {
  if [[ -n "${DEVELOPER_ID:-}" ]]; then
    codesign --force --options runtime --timestamp --sign "$DEVELOPER_ID" "$1"
  else
    codesign --force --sign - "$1"
  fi
  codesign --verify "$1"
}


build_helper() {
  swiftc -O -target arm64-apple-macos14.0 -parse-as-library -framework AppKit native/helper/main.swift -o build/glimpse-helper
  sign build/glimpse-helper
  echo "Built build/glimpse-helper"
}

build_helper
