#!/usr/bin/env bash
set -euo pipefail

# Builds signed Android APK and Google Play AAB from twa-manifest.json
# Prerequisites: Node.js 20+, JDK 17, Android SDK (ANDROID_HOME), and @bubblewrap/cli

if ! command -v bubblewrap >/dev/null 2>&1; then
  echo "Installing @bubblewrap/cli globally..."
  npm install -g @bubblewrap/cli
fi

mkdir -p android-build

if [ ! -f "android-build/vault-toss.keystore" ]; then
  echo "Generating upload keystore at android-build/vault-toss.keystore..."
  echo "Keep this file and password safe—you need it for future Google Play updates."
  keytool -genkeypair \
    -v \
    -keystore android-build/vault-toss.keystore \
    -alias vault-toss \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000
fi

echo "Updating Android project from twa-manifest.json..."
bubblewrap update

echo "Building signed APK and AAB..."
bubblewrap build

echo "Done! Output files in repository root:"
ls -lh app-release-signed.apk app-release-bundle.aab 2>/dev/null || ls -lh *.apk *.aab
