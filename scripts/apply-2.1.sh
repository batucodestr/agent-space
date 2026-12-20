#!/usr/bin/env bash
# ESKİ PAKET YÜKLEYİCİSİ: bu paket zaten uygulandı ve sonrasında kod değişti. Yeniden açmak yeni dosyaların ÜZERİNE ESKİ SÜRÜMÜ yazar.
if [ -d "$(cd "$(dirname "$0")/.." && pwd)/apps/frontend/src/i18n" ] && [ "${FORCE_OLD_OVERLAY:-}" != 1 ]; then
  echo "DURDU: $(basename "$0") eski bir paketi açar ve güncel dosyaların üzerine yazar. Gerekmiyor: güncel kod zaten depoda."; exit 1
fi
# Agent Space 2.1 = 2.0 (Türkçe arayüz, ofis sohbeti) + BYOK AI sağlayıcıları. Paketi açar, arayüzü derler.
# Mevcut veriler ve veritabanı silinmez; yeni tablolar (ai_providers, task_usage) ilk açılışta otomatik eklenir.
# Kullanım (proje kökünden):  bash scripts/apply-2.1.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
TGZ="$ROOT/scripts/agentspace-2.1.tgz"
[ -f "$TGZ" ] || { echo "Bulunamadı: $TGZ"; exit 1; }
tar xzf "$TGZ"
rm -f apps/frontend/src/office/Office3D.tsx apps/frontend/src/office/Character.tsx apps/frontend/src/ui/panels.tsx
cd apps/frontend && pnpm install && pnpm build
echo "TAMAM: arayüz derlendi. Şimdi: bash scripts/start.sh  (çalışıyorsa önce durdurun ve yeniden başlatın)"
