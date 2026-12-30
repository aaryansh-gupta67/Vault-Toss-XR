# Desktop Packages (Windows `.exe`, Linux `.AppImage` / `.deb`, macOS `.dmg`)

This directory packages the built Vault Toss XR web/WebXR bundle (`../dist`) into native desktop installers using Electron Builder.

## Local Build Commands
From the repository root:
```bash
npm install
npm run build
cd desktop
npm install
```

Then build for your platform:
- **Windows (`.exe` installer + portable)**: `npm run build:win`
- **Linux (`.AppImage` + `.deb`)**: `npm run build:linux`
- **macOS (`.dmg`)**: `npm run build:mac`

Compiled installers appear in `desktop/release/`.

## Optional Online Cloud Sync URL
By default, the desktop app serves the offline bundled `dist/` game with full 3D physics and local saving. To point it at your deployed Cloud SQL / Google Sign-In server instead, launch with:
```bash
VAULT_TOSS_APP_URL="https://ais-pre-twotn6aimml2lhod2xe2vu-563917387865.asia-southeast1.run.app"
```
