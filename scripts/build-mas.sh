#!/usr/bin/env bash
# Builds the Mac App Store package, out/Glimpse-<version>-mas.pkg, to upload with Transporter.
#   scripts/build-mas.sh <profile.provisionprofile>   the signed package
#   scripts/build-mas.sh local                        a sandboxed app that runs on this Mac, for testing
# Needs the "Apple Distribution" and "3rd Party Mac Developer Installer" certificates.
set -euo pipefail
profile="${1:?usage: build-mas.sh <profile.provisionprofile>|local}"
[[ "$profile" == local ]] || profile="$(cd "$(dirname "$profile")" && pwd)/$(basename "$profile")"
cd "$(dirname "$0")/.."

unset NOTARY_KEYCHAIN_PROFILE APPLE_API_KEY DEVELOPER_ID
export MAS_BUILD_NUMBER="${MAS_BUILD_NUMBER:-$(date -u +%Y%m%d.%H%M)}" # must grow with every upload
if [[ "$profile" == local ]]; then
  export MAS_BUILD=local
else
  export MAS_BUILD=store MAS_PROFILE="$profile"
fi

NODE_ENV=production npm run build
npm run build:native
npx electron-forge package --platform=mas --arch=universal
app="out/Glimpse-mas-universal/Glimpse.app"
codesign --verify --deep --strict "$app"
echo "Built $app"
[[ "$MAS_BUILD" == store ]] || exit 0

version="$(node -p "require('./package.json').version")"
pkg="out/Glimpse-$version-mas.pkg"
rm -f "$pkg"
productbuild --component "$app" /Applications --sign "3rd Party Mac Developer Installer" "$pkg"
pkgutil --check-signature "$pkg" | head -4
echo "Built $pkg"
