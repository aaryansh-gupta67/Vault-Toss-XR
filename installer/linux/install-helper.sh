#!/usr/bin/env bash
set -euo pipefail

# Vault Toss — Linux Permanent Install / Uninstall Helper
# Called silently by vault_toss_installer (never prints filenames to the UI).

ACTION="${1:-install}"
INSTALL_DIR="/opt/Vault Toss"
DESKTOP_FILE="/usr/share/applications/vault-toss.desktop"
UNINSTALL_DESKTOP_FILE="/usr/share/applications/vault-toss-uninstall.desktop"
ICON_TARGET="/usr/share/icons/hicolor/512x512/apps/vault-toss.png"
BIN_LAUNCH="/usr/local/bin/vault-toss"
BIN_UNINSTALL="/usr/local/bin/vault-toss-uninstall"

if [ "$ACTION" = "uninstall" ]; then
  rm -rf "$INSTALL_DIR"
  rm -f "$DESKTOP_FILE" "$UNINSTALL_DESKTOP_FILE" "$ICON_TARGET" "$BIN_LAUNCH" "$BIN_UNINSTALL"
  if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
  fi
  if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f /usr/share/icons/hicolor >/dev/null 2>&1 || true
  fi
  exit 0
fi

if [ "$ACTION" != "install" ]; then
  echo "Unknown action: $ACTION" >&2
  exit 1
fi

PAYLOAD="${2:-}"
ICON_SRC="${3:-}"
if [ -z "$PAYLOAD" ] || [ ! -f "$PAYLOAD" ]; then
  echo "Payload archive missing" >&2
  exit 1
fi

rm -rf "$INSTALL_DIR"
mkdir -p "$INSTALL_DIR"
tar -xzf "$PAYLOAD" -C "$INSTALL_DIR" --strip-components=1

# Locate Electron binary name inside /opt/Vault Toss
APP_EXEC=""
for candidate in \
  "$INSTALL_DIR/vault-toss-xr-desktop" \
  "$INSTALL_DIR/Vault Toss XR" \
  "$INSTALL_DIR/Vault Toss"; do
  if [ -x "$candidate" ]; then
    APP_EXEC="$candidate"
    break
  fi
done
if [ -z "$APP_EXEC" ]; then
  APP_EXEC="$(find "$INSTALL_DIR" -maxdepth 1 -type f -executable | head -n 1 || true)"
fi

if [ -n "$ICON_SRC" ] && [ -f "$ICON_SRC" ]; then
  mkdir -p "$(dirname "$ICON_TARGET")"
  cp "$ICON_SRC" "$ICON_TARGET"
fi

# Install launcher & clean uninstaller commands
mkdir -p /usr/local/bin /usr/share/applications
cat > "$BIN_LAUNCH" <<EOF
#!/usr/bin/env bash
exec "$APP_EXEC" "\$@"
EOF
chmod +x "$BIN_LAUNCH"

cat > "$BIN_UNINSTALL" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
rm -rf "/opt/Vault Toss"
rm -f \
  /usr/share/applications/vault-toss.desktop \
  /usr/share/applications/vault-toss-uninstall.desktop \
  /usr/share/icons/hicolor/512x512/apps/vault-toss.png \
  /usr/local/bin/vault-toss \
  /usr/local/bin/vault-toss-uninstall
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
echo "Vault Toss has been uninstalled."
EOF
chmod +x "$BIN_UNINSTALL"

# Create desktop menu entries
cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Name=Vault Toss
Comment=Vault Toss 3D physics coin-toss arcade experience
Exec="$BIN_LAUNCH"
Icon=vault-toss
Terminal=false
Type=Application
Categories=Game;
EOF

cat > "$UNINSTALL_DESKTOP_FILE" <<EOF
[Desktop Entry]
Name=Uninstall Vault Toss
Comment=Remove Vault Toss permanently from this computer
Exec=pkexec $BIN_UNINSTALL
Icon=edit-delete
Terminal=false
Type=Application
Categories=Game;Settings;
EOF

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi
