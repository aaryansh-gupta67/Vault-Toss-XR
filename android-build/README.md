# Building Android APK, Google Play AAB & VR / Android XR Packages

This project already ships a complete **WebXR (VR + AR + hand-tracking)** and **PWA** build.
Because this web preview container does not include the Android SDK or JDK, compiled `.apk` and `.aab` binaries must be built locally or via GitHub Actions.

## Output Targets Included
- **WebXR VR & Android XR**: Galaxy XR, XREAL AURA, Meta Quest, Pico, PC VR (runs directly via `Enter XR` / `VR` toggle).
- **Android APK (`app-release-signed.apk`)**: Direct sideloading on Android phones, tablets, and headsets.
- **Android App Bundle (`app-release-bundle.aab`)**: Google Play Store / Android XR store upload.

## Option 1 — Build Locally (Free, Instant)
1. Install **Node.js 20+**, **JDK 17**, and **Android Studio / Android SDK** (with `ANDROID_HOME` set).
2. Update `host`, `iconUrl`, `maskableIconUrl`, and `webManifestUrl` in `/twa-manifest.json` if you publish to a custom domain.
3. Run:
   ```bash
   chmod +x android-build/build-android.sh
   ./android-build/build-android.sh
   ```
4. Copy your keystore SHA-256 fingerprint into `/public/.well-known/assetlinks.json` (replace `REPLACE_WITH_YOUR_RELEASE_KEYSTORE_SHA256_FINGERPRINT`) and redeploy so the APK/AAB opens fullscreen without a browser URL bar:
   ```bash
   keytool -list -v -keystore android-build/vault-toss.keystore -alias vault-toss
   ```

## Option 2 — Build in GitHub Actions
Once GitHub Actions billing is active (or the repo is public):
1. Open **Actions → Vault Toss XR CI & Cross-Platform Build → Run workflow**.
2. Check **`build_android_packages`** and run.
3. Download the **`vault-toss-xr-android-apk-aab`** artifact containing the APK and AAB files.
