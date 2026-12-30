# Vault Toss — macOS Branded Installer

Matches the Windows WiX Toolset v5 installer design natively using **SwiftUI**:

- **Title**: `Vault Toss`
- **Background**: Smooth dark gradient (`#142233` → `#0C1520` → `#060A10`) with warm brass ambient glow
- **Typography**: `Inter` everywhere (auto-embedded into `Contents/Resources/Fonts/` during build with clean fallback)
- **Direct install path**: `/Applications/Vault Toss.app` (no folder picker)
- **Progress line**: Gradient yellow progress line (`#FFF2B2` → `#F4C84E` → `#D8961C`) showing only **"Installing files..."** — no filenames shown
- **Completion screen**: Displays a **Finish** button that closes the installer cleanly
- **Permanent install & clean uninstall**: Run `Uninstall Vault Toss.command` or `"/Applications/..."` via `"Vault Toss Installer.app/Contents/MacOS/VaultTossInstaller" --uninstall` to remove `/Applications/Vault Toss.app` and its package receipt cleanly

## Build on macOS

Requires macOS 13+, Node.js 22+, and Xcode Command Line Tools (`xcode-select --install`):

```bash
chmod +x installer/macos/build-macos.sh installer/macos/uninstall-vault-toss.sh
./installer/macos/build-macos.sh
```

Outputs:
- `installer/macos/out/Vault Toss Installer.app`
- `installer/macos/out/VaultToss-macOS-Installer.dmg`
- `installer/macos/out/VaultToss-macOS.pkg`

## Build via GitHub Actions

Open **Actions** → **Vault Toss XR CI & Cross-Platform Build** → **Run workflow** → enable **`build_macos_installer`**.

> **Note:** macOS `.app`, `.dmg`, and `.pkg` artifacts cannot be compiled on a Linux preview container. Build them on macOS or trigger `build_macos_installer` in GitHub Actions.
