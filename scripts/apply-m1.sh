#!/usr/bin/env bash
# ESKİ PAKET YÜKLEYİCİSİ: bu paket zaten uygulandı ve sonrasında kod değişti. Yeniden açmak yeni dosyaların ÜZERİNE ESKİ SÜRÜMÜ yazar.
if [ -d "$(cd "$(dirname "$0")/.." && pwd)/apps/frontend/src/i18n" ] && [ "${FORCE_OLD_OVERLAY:-}" != 1 ]; then
  echo "DURDU: $(basename "$0") eski bir paketi açar ve güncel dosyaların üzerine yazar. Gerekmiyor: güncel kod zaten depoda."; exit 1
fi
# M1: sürüm dosyaları (README, SECURITY, INSTALL, CHANGELOG, CI iskeleti, lisans seçenekleri). Veriye dokunmaz.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; cd "$ROOT"
tar xzf scripts/m1-release-files.tgz
echo "TAMAM: sürüm dosyaları yazıldı."
