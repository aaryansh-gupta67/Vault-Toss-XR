#!/usr/bin/env bash
set -euo pipefail

# Vault Toss — Linux Branded GTK3 Installer Build Script
# Requires: gcc, pkg-config, libgtk-3-dev, Node.js 22+
#
# Outputs:
#   installer/linux/out/VaultToss-Linux-Setup.run   (single self-extracting GTK3 installer)
#   installer/linux/out/VaultToss-Linux-Setup.tar.gz (portable archive)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
DESKTOP_DIR="$REPO_ROOT/desktop"
BUILD_DIR="$SCRIPT_DIR/build"
STAGE_DIR="$BUILD_DIR/stage"
OUT_DIR="$SCRIPT_DIR/out"
SKIP_WEB_BUILD="${SKIP_WEB_BUILD:-0}"
SKIP_ELECTRON_DIR="${SKIP_ELECTRON_DIR:-0}"

rm -rf "$BUILD_DIR" "$OUT_DIR"
mkdir -p "$STAGE_DIR" "$OUT_DIR"

if [ "$SKIP_WEB_BUILD" != "1" ]; then
  echo "Building production web & PWA bundle..."
  (cd "$REPO_ROOT" && npm install --no-audit --no-fund && npm run build)
fi

if [ "$SKIP_ELECTRON_DIR" != "1" ]; then
  echo "Building unpacked Linux Electron app..."
  (cd "$DESKTOP_DIR" && CSC_IDENTITY_AUTO_DISCOVERY=false npm install --no-audit --no-fund && CSC_IDENTITY_AUTO_DISCOVERY=false npm run build:linux-dir)
fi

UNPACKED_DIR="$DESKTOP_DIR/release/linux-unpacked"
if [ ! -d "$UNPACKED_DIR" ]; then
  echo "Error: Could not find $UNPACKED_DIR" >&2
  exit 1
fi

echo "Compiling branded Linux GTK3 installer binary..."
gcc -O2 -Wall -Wextra \
  "$SCRIPT_DIR/vault_toss_installer.c" \
  -o "$STAGE_DIR/vault-toss-installer" \
  $(pkg-config --cflags --libs gtk+-3.0) -lm

echo "Packaging app payload silently..."
tar -czf "$STAGE_DIR/vault-toss.tar.gz" -C "$DESKTOP_DIR/release" linux-unpacked
cp "$SCRIPT_DIR/install-helper.sh" "$STAGE_DIR/install-helper.sh"
chmod +x "$STAGE_DIR/install-helper.sh"

if [ -f "$REPO_ROOT/public/pwa-512x512.png" ]; then
  cp "$REPO_ROOT/public/pwa-512x512.png" "$STAGE_DIR/vault-toss.png"
fi

# Create portable tar.gz archive
tar -czf "$OUT_DIR/VaultToss-Linux-Setup.tar.gz" -C "$BUILD_DIR" stage

# Build single self-extracting .run installer
RUN_FILE="$OUT_DIR/VaultToss-Linux-Setup.run"
cat > "$RUN_FILE" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
TMPDIR="$(mktemp -d)"
cleanup() { rm -rf "$TMPDIR"; }
trap cleanup EXIT
ARCHIVE_LINE="$(awk '/^__VAULT_TOSS_PAYLOAD__$/ {print NR + 1; exit 0;}' "$0")"
tail -n +"$ARCHIVE_LINE" "$0" | tar -xz -C "$TMPDIR"
exec "$TMPDIR/stage/vault-toss-installer" "$@"
__VAULT_TOSS_PAYLOAD__
EOF
cat "$OUT_DIR/VaultToss-Linux-Setup.tar.gz" >> "$RUN_FILE"
chmod +x "$RUN_FILE"

echo "Done! Outputs:"
echo "  Self-extracting setup: $RUN_FILE"
echo "  Archive:               $OUT_DIR/VaultToss-Linux-Setup.tar.gz"
