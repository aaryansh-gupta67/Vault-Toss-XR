#!/usr/bin/env bash
set -euo pipefail

# Clean permanent uninstaller for Vault Toss on macOS.
APP_PATH="/Applications/Vault Toss.app"

if [ -d "$APP_PATH" ]; then
  echo "Removing $APP_PATH..."
  rm -rf "$APP_PATH" 2>/dev/null || \
    /usr/bin/osascript -e "do shell script \"rm -rf '$APP_PATH'\" with administrator privileges"
fi

if /usr/sbin/pkgutil --pkgs=com.vaulttoss.xr >/dev/null 2>&1; then
  /usr/sbin/pkgutil --forget com.vaulttoss.xr >/dev/null 2>&1 || \
    /usr/bin/osascript -e 'do shell script "/usr/sbin/pkgutil --forget com.vaulttoss.xr" with administrator privileges' || true
fi

echo "Vault Toss has been uninstalled."
