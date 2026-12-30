# Vault Toss — WiX Toolset v5 Installer

Builds a permanent Windows installer for **Vault Toss** using **WiX Toolset v5**:

- **Title**: `Vault Toss`
- **Background**: Smooth dark gradient (`#142233` → `#0C1520` → `#060A10`) with subtle warm ambient highlight
- **Typography**: `Inter` everywhere (auto-embedded when fonts are fetched during build, with clean `Inter, Segoe UI` fallback offline)
- **Direct install path**: `C:\Program Files\Vault Toss` (no folder-picker clutter)
- **Progress bar**: Gradient yellow progress line (`#FFF2B2` → `#F4C84E` → `#D8961C`) showing only **"Installing files..."** — individual filenames are never displayed
- **Completion screen**: Shows a **Finish** button that closes the installer cleanly
- **Permanent install & clean uninstall**: Registers **Vault Toss** in Windows **Installed apps** / Control Panel; uninstalling removes `C:\Program Files\Vault Toss`, Start Menu, and Desktop shortcuts cleanly

## Architecture

| File | Purpose |
| --- | --- |
| `Package.wxs` | WiX Toolset v5 per-machine MSI (`VaultToss-x64.msi`) installing directly to `C:\Program Files\Vault Toss` with native `<Files Include="..." />` harvesting |
| `Bundle.wxs` | WiX Toolset v5 Burn bundle (`VaultToss-Setup.exe`) wrapping the MSI with the custom WPF installer UI |
| `VaultTossBA/` | .NET 8 WPF out-of-process Managed Bootstrapper Application (`WixToolset.BootstrapperApplicationApi` `5.0.2`) |
| `build-wix.ps1` | End-to-end Windows build script (builds `dist/`, `win-unpacked`, `.ico`, fetches `Inter` TTFs, compiles MSI + Burn `.exe`) |

## Build on Windows

Prerequisites:
- Node.js 22+
- .NET 8 SDK
- WiX Toolset v5 (`dotnet tool install --global wix --version 5.0.2`)

Run from PowerShell:

```powershell
.\installer\wix\build-wix.ps1
```

Outputs:
- `installer\wix\out\VaultToss-x64.msi` — standalone MSI (direct install to `C:\Program Files\Vault Toss`)
- `installer\wix\out\VaultToss-Setup.exe` — branded dark gradient + `Inter` + gradient yellow progress bar Burn installer

## Build via GitHub Actions

Open the **Actions** tab → **Vault Toss XR CI & Cross-Platform Build** → **Run workflow** → enable **`build_wix_installer`**. The `windows-latest` runner will compile and upload both `VaultToss-x64.msi` and `VaultToss-Setup.exe`.

> **Note:** On a Linux/cloud preview container without Windows, .NET 8 SDK, or WiX Toolset, the `.msi` and `.exe` binaries cannot be compiled locally. Run `build-wix.ps1` on Windows or trigger the `build_wix_installer` workflow on GitHub Actions.
