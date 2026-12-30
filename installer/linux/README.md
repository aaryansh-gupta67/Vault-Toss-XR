# Vault Toss — Linux Branded Installer

Matches the Windows WiX Toolset v5 and macOS SwiftUI installer design natively using **GTK3 + CSS**:

- **Title**: `Vault Toss`
- **Background**: Smooth dark gradient (`#142233` → `#0C1520` → `#060A10`) with rounded chrome and border
- **Typography**: `Inter` everywhere (`font-family: 'Inter', sans-serif`)
- **Direct install path**: `/opt/Vault Toss` (no folder picker)
- **Progress line**: Gradient yellow progress line (`#FFF2B2` → `#F4C84E` → `#D8961C`) showing only **"Installing files..."** — no filenames shown
- **Completion screen**: Displays a **Finish** button that closes the installer cleanly
- **Permanent install & clean uninstall**: Registers **Vault Toss** and **Uninstall Vault Toss** in your desktop menu plus `vault-toss` and `vault-toss-uninstall` commands in `/usr/local/bin`

## Build on Linux

Requires `gcc`, `pkg-config`, `libgtk-3-dev`, and Node.js 22+:

```bash
sudo apt-get update && sudo apt-get install -y gcc pkg-config libgtk-3-dev
chmod +x installer/linux/build-linux.sh installer/linux/install-helper.sh
./installer/linux/build-linux.sh
```

Run the installer:

```bash
chmod +x installer/linux/out/VaultToss-Linux-Setup.run
./installer/linux/out/VaultToss-Linux-Setup.run
```

Uninstall cleanly:

```bash
sudo vault-toss-uninstall
# or launch "Uninstall Vault Toss" from the application menu
```

## Build via GitHub Actions

Open **Actions** → **Vault Toss XR CI & Cross-Platform Build** → **Run workflow** → enable **`build_linux_installer`**.

> **Note:** Compiling the native GTK3 installer requires `libgtk-3-dev` on a Linux desktop/CI machine. Use `build-linux.sh` on Ubuntu/Debian or trigger `build_linux_installer` in GitHub Actions.
