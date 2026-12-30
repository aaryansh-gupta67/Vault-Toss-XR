#!/usr/bin/env bash
set -euo pipefail

# Vault Toss — macOS Branded Installer & .pkg Build Script
# Run on macOS 13+ with Xcode Command Line Tools (`xcode-select --install`).
#
# Outputs:
#   installer/macos/out/Vault Toss Installer.app
#   installer/macos/out/VaultToss-macOS-Installer.dmg
#   installer/macos/out/VaultToss-macOS.pkg

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
DESKTOP_DIR="$REPO_ROOT/desktop"
BUILD_DIR="$SCRIPT_DIR/build"
OUT_DIR="$SCRIPT_DIR/out"
INSTALLER_APP="$OUT_DIR/Vault Toss Installer.app"
APP_VERSION="${APP_VERSION:-1.0.0}"
SKIP_WEB_BUILD="${SKIP_WEB_BUILD:-0}"
SKIP_ELECTRON_DIR="${SKIP_ELECTRON_DIR:-0}"

rm -rf "$BUILD_DIR" "$OUT_DIR"
mkdir -p "$BUILD_DIR" "$OUT_DIR"

if [ "$SKIP_WEB_BUILD" != "1" ]; then
  echo "Building production web & PWA bundle..."
  (cd "$REPO_ROOT" && npm install --no-audit --no-fund && npm run build)
fi

if [ "$SKIP_ELECTRON_DIR" != "1" ]; then
  echo "Building unpacked macOS Electron app..."
  (cd "$DESKTOP_DIR" && CSC_IDENTITY_AUTO_DISCOVERY=false npm install --no-audit --no-fund && CSC_IDENTITY_AUTO_DISCOVERY=false npm run build:mac-dir)
fi

SOURCE_APP="$(find "$DESKTOP_DIR/release" -maxdepth 2 -type d -name "Vault Toss*.app" | head -n 1 || true)"
if [ -z "$SOURCE_APP" ] || [ ! -d "$SOURCE_APP" ]; then
  echo "Error: Could not find unpacked Vault Toss .app in $DESKTOP_DIR/release" >&2
  exit 1
fi

echo "Compiling branded macOS SwiftUI installer binary..."
swiftc \
  -O \
  -target arm64-apple-macos13.0 \
  "$SCRIPT_DIR/VaultTossInstaller.swift" \
  -o "$BUILD_DIR/VaultTossInstaller-arm64"

if swiftc -target x86_64-apple-macos13.0 -O "$SCRIPT_DIR/VaultTossInstaller.swift" -o "$BUILD_DIR/VaultTossInstaller-x86_64" 2>/dev/null; then
  lipo -create \
    "$BUILD_DIR/VaultTossInstaller-arm64" \
    "$BUILD_DIR/VaultTossInstaller-x86_64" \
    -output "$BUILD_DIR/VaultTossInstaller"
else
  cp "$BUILD_DIR/VaultTossInstaller-arm64" "$BUILD_DIR/VaultTossInstaller"
fi

echo "Assembling Vault Toss Installer.app bundle..."
mkdir -p "$INSTALLER_APP/Contents/MacOS" "$INSTALLER_APP/Contents/Resources/Fonts"
cp "$SCRIPT_DIR/Info.plist" "$INSTALLER_APP/Contents/Info.plist"
cp "$BUILD_DIR/VaultTossInstaller" "$INSTALLER_APP/Contents/MacOS/VaultTossInstaller"
chmod +x "$INSTALLER_APP/Contents/MacOS/VaultTossInstaller"

# Embed Inter TTF fonts when online so every Mac renders Inter cleanly.
for font in Inter-Regular.ttf Inter-Medium.ttf Inter-SemiBold.ttf Inter-Bold.ttf; do
  curl -fsSL --max-time 20 \
    "https://github.com/rsms/inter/raw/master/docs/font-files/$font" \
    -o "$INSTALLER_APP/Contents/Resources/Fonts/$font" || rm -f "$INSTALLER_APP/Contents/Resources/Fonts/$font"
done

# Embed unpacked app payload inside installer bundle.
/usr/bin/ditto "$SOURCE_APP" "$INSTALLER_APP/Contents/Resources/Vault Toss.app"
cp "$SCRIPT_DIR/uninstall-vault-toss.sh" "$INSTALLER_APP/Contents/Resources/uninstall-vault-toss.sh"
chmod +x "$INSTALLER_APP/Contents/Resources/uninstall-vault-toss.sh"

# Build standard .pkg (direct permanent install to /Applications/Vault Toss.app).
echo "Building standard macOS .pkg installer..."
PKG_ROOT="$BUILD_DIR/pkg-root"
mkdir -p "$PKG_ROOT/Applications"
/usr/bin/ditto "$SOURCE_APP" "$PKG_ROOT/Applications/Vault Toss.app"
pkgbuild \
  --root "$PKG_ROOT" \
  --identifier "com.vaulttoss.xr" \
  --version "$APP_VERSION" \
  --install-location "/" \
  "$OUT_DIR/VaultToss-macOS.pkg"

# Wrap branded installer app into a clean .dmg for distribution.
echo "Creating VaultToss-macOS-Installer.dmg..."
DMG_STAGE="$BUILD_DIR/dmg-stage"
mkdir -p "$DMG_STAGE"
/usr/bin/ditto "$INSTALLER_APP" "$DMG_STAGE/Vault Toss Installer.app"
cp "$SCRIPT_DIR/uninstall-vault-toss.sh" "$DMG_STAGE/Uninstall Vault Toss.command"
chmod +x "$DMG_STAGE/Uninstall Vault Toss.command"
hdiutil create \
  -volname "Vault Toss" \
  -srcfolder "$DMG_STAGE" \
  -ov \
  -format UDZO \
  "$OUT_DIR/VaultToss-macOS-Installer.dmg"

echo "Done! Outputs:"
echo "  App: $INSTALLER_APP"
echo "  DMG: $OUT_DIR/VaultToss-macOS-Installer.dmg"
echo "  PKG: $OUT_DIR/VaultToss-macOS.pkg"
