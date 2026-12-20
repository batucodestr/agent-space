#!/usr/bin/env bash
# ESKİ PAKET YÜKLEYİCİSİ: bu paket zaten uygulandı ve sonrasında kod değişti. Yeniden açmak yeni dosyaların ÜZERİNE ESKİ SÜRÜMÜ yazar.
if [ -d "$(cd "$(dirname "$0")/.." && pwd)/apps/frontend/src/i18n" ] && [ "${FORCE_OLD_OVERLAY:-}" != 1 ]; then
  echo "DURDU: $(basename "$0") eski bir paketi açar ve güncel dosyaların üzerine yazar. Gerekmiyor: güncel kod zaten depoda."; exit 1
fi
# Agent Space UI redesign: unpack into apps/frontend, remove stale files, rebuild.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/frontend"
TGZ="${1:-$HOME/Downloads/frontend-redesign.tgz}"
[ -f "$TGZ" ] || TGZ="$ROOT/scripts/frontend-redesign.tgz"
tar xzf "$TGZ"
rm -f src/office/Office3D.tsx src/office/Character.tsx src/ui/panels.tsx
pnpm install
pnpm build
echo "OK: dist rebuilt"
