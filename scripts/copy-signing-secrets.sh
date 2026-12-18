#!/usr/bin/env bash
# Prepares the GitHub secrets DEVELOPER_ID_P12_BASE64 and DEVELOPER_ID_P12_PASSWORD. Exports the
# Developer ID identity from the login keychain with a random password, checks it the same way CI
# loads it, then puts each value on the clipboard in turn. Prints no secret and leaves no file behind.
set -euo pipefail

source_keychain="${KEYCHAIN:-$HOME/Library/Keychains/login.keychain-db}"
umask 077
tmp="$(mktemp -d)"
check="$tmp/check.keychain-db"
trap 'security delete-keychain "$check" 2>/dev/null || true; rm -rf "$tmp"' EXIT

password="$(openssl rand -hex 24)"
echo "1/4 Exporting the certificate. If macOS asks, enter your Mac login password and click Allow."
security export -k "$source_keychain" -t identities -f pkcs12 -P "$password" -o "$tmp/cert.p12"
encoded="$(base64 -i "$tmp/cert.p12" | tr -d '\n')"

echo "2/4 Checking it the way GitHub will..."
security create-keychain -p check "$check"
printf '%s' "$encoded" | base64 -D > "$tmp/decoded.p12"
security import "$tmp/decoded.p12" -f pkcs12 -k "$check" -P "$password" -T /usr/bin/codesign > /dev/null
if ! security find-identity "$check" | grep "Developer ID Application: " > /dev/null; then
  echo "The export has no Developer ID Application certificate with its private key." >&2
  exit 1
fi
echo "    OK"

printf '%s' "$encoded" | pbcopy
echo "3/4 DEVELOPER_ID_P12_BASE64 is on your clipboard. Paste it into that GitHub secret and save."
read -r -p "    Then press Return here... "
printf '%s' "$password" | pbcopy
echo "4/4 DEVELOPER_ID_P12_PASSWORD is on your clipboard. Paste it into that GitHub secret and save."
read -r -p "    Then press Return here... "
printf '' | pbcopy
echo "Done. Now re-run the failed job on GitHub."
