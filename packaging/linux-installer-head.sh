#!/bin/sh
# Agent Space Linux installer. Installs for the current user only (no sudo):
#   ~/.local/share/agent-space/   program files      ~/.local/bin/agent-space   launcher
#   ~/.local/share/applications/agent-space.desktop  menu entry
# Your data (~/.agent-space) is never touched by install, update or --uninstall.
#   sh Agent-Space-Linux.sh              install or update
#   sh Agent-Space-Linux.sh --uninstall  remove the program files (keeps ~/.agent-space)
set -eu
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/agent-space"; BIN="$HOME/.local/bin"; APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
if [ "${1:-}" = "--uninstall" ]; then
  rm -rf "$DEST" "$BIN/agent-space" "$APPS/agent-space.desktop"; echo "Agent Space kaldırıldı. Verileriniz ~/.agent-space içinde duruyor."; exit 0
fi
[ "$(uname -s)" = "Linux" ] || { echo "Bu yükleyici yalnızca Linux içindir."; exit 1; }
ARCH="@ARCH@"  # filled in by build-linux.sh (x86_64 or aarch64)
M=$(uname -m); [ "$M" = "arm64" ] && M=aarch64
[ "$M" = "$ARCH" ] || { echo "Bu paket $ARCH içindir; sizin mimariniz: $(uname -m). Doğru dosyayı indirin (x64: Agent-Space-Linux.sh, ARM64: Agent-Space-Linux-ARM64.sh)."; exit 1; }
command -v tar >/dev/null || { echo "tar gerekli"; exit 1; }
LINE=$(awk '/^__PAYLOAD_BELOW__$/{print NR+1; exit}' "$0")
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
tail -n +"$LINE" "$0" | tar -xz -C "$TMP" || { echo "Paket açılamadı (dosya eksik indirilmiş olabilir; SHA256SUMS ile doğrulayın)."; exit 1; }
mkdir -p "$BIN" "$APPS" "$(dirname "$DEST")"
rm -rf "$DEST.new"; mv "$TMP/agent-space" "$DEST.new"; rm -rf "$DEST"; mv "$DEST.new" "$DEST"
ln -sf "$DEST/agent-space" "$BIN/agent-space"
cat > "$APPS/agent-space.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=Agent Space
Comment=AI agent operations center
Exec=$DEST/agent-space
Icon=$DEST/_internal/frontend_dist/logo.svg
Terminal=false
Categories=Development;
DESK
echo "Agent Space kuruldu: $DEST"
echo "Başlatmak için: agent-space   (veya uygulama menüsünden 'Agent Space')"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "Not: $BIN PATH içinde değil; tam yol: $BIN/agent-space";; esac
command -v ffmpeg >/dev/null || echo "Bilgi: ffmpeg yok (yalnızca İçerik Stüdyosu videosu için gerekir): sudo apt install ffmpeg"
exit 0
__PAYLOAD_BELOW__
