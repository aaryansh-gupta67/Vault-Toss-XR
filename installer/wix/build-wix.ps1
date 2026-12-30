<#
  Vault Toss — WiX Toolset v5 Build Script (Windows)
  --------------------------------------------------
  Produces:
    installer\wix\out\VaultToss-x64.msi     (direct permanent install to C:\Program Files\Vault Toss)
    installer\wix\out\VaultToss-Setup.exe   (branded dark gradient + Inter + yellow progress bar Burn installer)

  Requirements on Windows:
    - Node.js 22+
    - .NET 8 SDK
    - WiX Toolset v5 (`dotnet tool install --global wix --version 5.0.2`)
#>
[CmdletBinding()]
param(
  [string]$Version = "1.0.0",
  [switch]$SkipWebBuild,
  [switch]$SkipElectronDir,
  [switch]$SkipFontDownload
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$WixDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = (Resolve-Path (Join-Path $WixDir "..\..")).Path
$DesktopDir = Join-Path $RepoRoot "desktop"
$UnpackedDir = Join-Path $DesktopDir "release\win-unpacked"
$BaProjectDir = Join-Path $WixDir "VaultTossBA"
$BaPublishDir = Join-Path $WixDir "bin\ba-publish"
$FontsDir = Join-Path $BaProjectDir "Fonts"
$AssetsDir = Join-Path $WixDir "assets"
$OutDir = Join-Path $WixDir "out"
$IconPath = Join-Path $AssetsDir "VaultToss.ico"
$MsiPath = Join-Path $OutDir "VaultToss-x64.msi"
$SetupPath = Join-Path $OutDir "VaultToss-Setup.exe"
$PayloadsWxs = Join-Path $WixDir "bin\BAPayloads.wxs"

New-Item -ItemType Directory -Force -Path $OutDir, $BaPublishDir, $AssetsDir | Out-Null

# 1. Verify WiX Toolset v5 CLI
if (-not (Get-Command wix -ErrorAction SilentlyContinue)) {
  Write-Host "Installing WiX Toolset v5 globally..." -ForegroundColor Yellow
  dotnet tool install --global wix --version 5.0.2
}
$wixVer = wix --version
Write-Host "Using WiX Toolset: $wixVer" -ForegroundColor Cyan

# 2. Ensure dist/ web bundle exists
if (-not $SkipWebBuild) {
  Write-Host "Building web & PWA production bundle..." -ForegroundColor Cyan
  Push-Location $RepoRoot
  try {
    npm install --no-audit --no-fund
    npm run build
  } finally {
    Pop-Location
  }
}

# 3. Ensure desktop/release/win-unpacked exists
if (-not $SkipElectronDir) {
  Write-Host "Building unpacked Windows Electron app..." -ForegroundColor Cyan
  Push-Location $DesktopDir
  try {
    $env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
    npm install --no-audit --no-fund
    npm run build:win-dir
  } finally {
    Pop-Location
  }
}

if (-not (Test-Path $UnpackedDir)) {
  throw "Expected unpacked app directory not found: $UnpackedDir"
}

# 4. Generate valid Windows .ico from public\pwa-512x512.png using Windows PowerShell 5.1
#    (pwsh 7 on windows-latest does not always expose System.Drawing.Bitmap directly).
if (-not (Test-Path $IconPath)) {
  $SourcePng = Join-Path $RepoRoot "public\pwa-512x512.png"
  if (Test-Path $SourcePng) {
    Write-Host "Generating VaultToss.ico from public\pwa-512x512.png..." -ForegroundColor Cyan
    $icoScript = @"
Add-Type -AssemblyName System.Drawing
`$srcImg = [System.Drawing.Image]::FromFile('$($SourcePng.Replace("'", "''"))')
try {
  `$bmp = New-Object System.Drawing.Bitmap(`$srcImg, 256, 256)
  `$msPng = New-Object System.IO.MemoryStream
  `$bmp.Save(`$msPng, [System.Drawing.Imaging.ImageFormat]::Png)
  `$pngBytes = `$msPng.ToArray()
  `$fs = [System.IO.File]::Create('$($IconPath.Replace("'", "''"))')
  `$bw = New-Object System.IO.BinaryWriter(`$fs)
  try {
    `$bw.Write([UInt16]0)
    `$bw.Write([UInt16]1)
    `$bw.Write([UInt16]1)
    `$bw.Write([byte]0)
    `$bw.Write([byte]0)
    `$bw.Write([byte]0)
    `$bw.Write([byte]0)
    `$bw.Write([UInt16]1)
    `$bw.Write([UInt16]32)
    `$bw.Write([UInt32]`$pngBytes.Length)
    `$bw.Write([UInt32]22)
    `$bw.Write(`$pngBytes)
  } finally {
    `$bw.Dispose()
    `$fs.Dispose()
    `$msPng.Dispose()
    `$bmp.Dispose()
  }
} finally {
  `$srcImg.Dispose()
}
"@
    if (Get-Command powershell.exe -ErrorAction SilentlyContinue) {
      & powershell.exe -NoProfile -NonInteractive -Command $icoScript
      if ($LASTEXITCODE -ne 0) {
        throw "Failed to generate VaultToss.ico via powershell.exe"
      }
    } else {
      throw "powershell.exe not found to generate VaultToss.ico"
    }
  }
}

# 5. Optionally bundle Inter TTF fonts so every PC renders Inter identically
if (-not $SkipFontDownload -and -not (Test-Path (Join-Path $FontsDir "Inter-Regular.ttf"))) {
  New-Item -ItemType Directory -Force -Path $FontsDir | Out-Null
  try {
    Write-Host "Fetching Inter font files for embedded installer typography..." -ForegroundColor Cyan
    $fontUrls = @{
      "Inter-Regular.ttf"  = "https://github.com/rsms/inter/raw/master/docs/font-files/Inter-Regular.ttf"
      "Inter-Medium.ttf"   = "https://github.com/rsms/inter/raw/master/docs/font-files/Inter-Medium.ttf"
      "Inter-SemiBold.ttf" = "https://github.com/rsms/inter/raw/master/docs/font-files/Inter-SemiBold.ttf"
      "Inter-Bold.ttf"     = "https://github.com/rsms/inter/raw/master/docs/font-files/Inter-Bold.ttf"
    }
    foreach ($entry in $fontUrls.GetEnumerator()) {
      $dest = Join-Path $FontsDir $entry.Key
      Invoke-WebRequest -Uri $entry.Value -OutFile $dest -UseBasicParsing -TimeoutSec 20
    }
  } catch {
    Write-Warning "Could not download Inter TTF files; installer will fall back to system Inter / Segoe UI."
    Remove-Item -Path (Join-Path $FontsDir "*.ttf") -Force -ErrorAction SilentlyContinue
  }
}

# 6. Build WiX v5 MSI (VaultToss-x64.msi) -> direct permanent install to C:\Program Files\Vault Toss
Write-Host "Building WiX Toolset v5 MSI: $MsiPath" -ForegroundColor Cyan
$msiArgs = @(
  "build",
  (Join-Path $WixDir "Package.wxs"),
  "-arch", "x64",
  "-d", "SourceDir=$UnpackedDir",
  "-d", "AppVersion=$Version",
  "-o", $MsiPath
)
if (Test-Path $IconPath) {
  $msiArgs += @("-d", "IconFile=$IconPath")
}
$wixMsiOutput = & wix @msiArgs 2>&1
$wixMsiExit = $LASTEXITCODE
$wixMsiOutput | ForEach-Object { Write-Host $_ }
if ($wixMsiExit -ne 0) {
  $details = ($wixMsiOutput | Out-String).Trim()
  throw "WiX MSI build failed with exit code $wixMsiExit`n$details"
}

# 7. Publish custom WPF out-of-process Bootstrapper Application (VaultTossBA.exe)
Write-Host "Publishing VaultTossBA WPF bootstrapper..." -ForegroundColor Cyan
if (Test-Path $BaPublishDir) {
  Remove-Item -Path $BaPublishDir -Recurse -Force
}
dotnet publish (Join-Path $BaProjectDir "VaultTossBA.csproj") `
  -c Release `
  -r win-x64 `
  --self-contained false `
  -o $BaPublishDir
if ($LASTEXITCODE -ne 0) {
  throw "dotnet publish failed with exit code $LASTEXITCODE"
}

# 8. Generate BAPayloads.wxs dynamically so every DLL, runtimeconfig, deps.json,
#    and native mbanative.dll is embedded with its exact relative path.
Write-Host "Generating WiX v5 BA payload fragment..." -ForegroundColor Cyan
$escapedItems = New-Object System.Collections.Generic.List[string]
Get-ChildItem -Path $BaPublishDir -Recurse -File | ForEach-Object {
  if ($_.Name -ieq "VaultTossBA.exe" -and $_.DirectoryName -ieq (Resolve-Path $BaPublishDir).Path) {
    return
  }
  $rel = $_.FullName.Substring((Resolve-Path $BaPublishDir).Path.Length + 1)
  $srcXml = [System.Security.SecurityElement]::Escape($_.FullName)
  $nameXml = [System.Security.SecurityElement]::Escape($rel)
  $escapedItems.Add("      <Payload SourceFile=`"$srcXml`" Name=`"$nameXml`" />")
}
$payloadFragment = @"
<?xml version="1.0" encoding="utf-8"?>
<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs">
  <Fragment>
    <PayloadGroup Id="VaultTossBAPayloads">
$($escapedItems -join "`r`n")
    </PayloadGroup>
  </Fragment>
</Wix>
"@
Set-Content -Path $PayloadsWxs -Value $payloadFragment -Encoding UTF8

# 9. Build WiX v5 Burn Setup bundle (VaultToss-Setup.exe)
Write-Host "Building branded WiX Toolset v5 Burn installer: $SetupPath" -ForegroundColor Cyan
$bundleArgs = @(
  "build",
  (Join-Path $WixDir "Bundle.wxs"),
  $PayloadsWxs,
  "-arch", "x64",
  "-d", "BaPublishDir=$BaPublishDir",
  "-d", "MsiFile=$MsiPath",
  "-d", "IconFile=$IconPath",
  "-d", "AppVersion=$Version",
  "-o", $SetupPath
)
$wixBundleOutput = & wix @bundleArgs 2>&1
$wixBundleExit = $LASTEXITCODE
$wixBundleOutput | ForEach-Object { Write-Host $_ }
if ($wixBundleExit -ne 0) {
  $details = ($wixBundleOutput | Out-String).Trim()
  throw "WiX Burn bundle build failed with exit code $wixBundleExit`n$details"
}

Write-Host ""
Write-Host "Done! Artifacts written to:" -ForegroundColor Green
Write-Host "  MSI:   $MsiPath"
Write-Host "  Setup: $SetupPath"
