#!/usr/bin/env bash
# Agent Space: tek komutla yedekle, güncelle, test et, başlat, doğrula.   Kullanım:  bash scripts/mac-all.sh
# Silmez, veritabanını sıfırlamaz. Yalnızca kendi başlattığı Agent Space sunucusunu durdurup yeniden başlatır.
set -uo pipefail
cd "$(dirname "$0")/.."; ROOT="$PWD"
PORT="${AGENT_SPACE_PORT:-8787}"; HOME_DIR="${AGENT_SPACE_HOME:-$HOME/.agent-space}"; VENV="${AGENT_SPACE_VENV:-$HOME/.agent-space/venv}"
TS=$(date +%Y%m%d-%H%M%S); BK="$HOME_DIR/backups/$TS"; LOG="$HOME_DIR/server.log"; B="http://127.0.0.1:$PORT"
R=(); step(){ echo; echo "=== $*"; }; rec(){ R+=("$1  $2"); echo "  -> $1  $2"; }
mkdir -p "$HOME_DIR" "$BK" && chmod 700 "$HOME_DIR" "$HOME_DIR/backups" "$BK" 2>/dev/null

step "1. Yedek ($BK)"
tar czf "$BK/kaynak.tgz" apps/backend/app apps/backend/tests apps/frontend/src README.md .gitignore 2>/dev/null && rec OK "kaynak yedeği"
for f in agentspace.db secret.key token budget.json content.json; do [ -f "$HOME_DIR/$f" ] && cp -p "$HOME_DIR/$f" "$BK/$f"; done; chmod 600 "$BK"/* 2>/dev/null
rec OK "veri yedeği: $(ls "$BK" | tr '\n' ' ')"

step "2. Çalışan eski sunucu"
if curl -s -m 3 "$B/api/health" >/dev/null 2>&1; then
  PIDS=$(lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null || true)
  for p in $PIDS; do if ps -p "$p" -o command= | grep -q "app.main:create_app"; then kill "$p" && echo "  eski Agent Space sunucusu durduruldu (pid $p)"; else rec FAIL "port $PORT başka bir program tarafından kullanılıyor (pid $p); onu kapatıp tekrar çalıştırın"; exit 1; fi; done; sleep 2
else echo "  çalışan sunucu yok"; fi

step "3. Bağımlılıklar (setup-mac.sh)"
bash scripts/setup-mac.sh && rec OK "setup-mac" || { rec FAIL "setup-mac (yukarıdaki FAIL satırlarına bakın)"; echo; printf '%s\n' "${R[@]}"; exit 1; }

step "4. Arayüz derlemesi"
( cd apps/frontend && pnpm install --frozen-lockfile && pnpm build ) && rec OK "arayüz derlendi" || { rec FAIL "arayüz derlenemedi"; printf '%s\n' "${R[@]}"; exit 1; }

step "5. Testler"
PY="$VENV/bin/python"
( cd apps/backend && env -u AGENT_SPACE_PORT -u AGENT_SPACE_HOME "$PY" -m pytest -q 2>&1 | tail -15 ) | tee /tmp/as-pytest.out; grep -qE "[0-9]+ passed" /tmp/as-pytest.out && ! grep -qE "failed|error" /tmp/as-pytest.out && rec OK "backend testleri: $(grep -E 'passed' /tmp/as-pytest.out | tail -1)" || rec FAIL "backend testleri (çıktı yukarıda; sunucu yine de başlatılacak)"
( cd apps/frontend && pnpm test 2>&1 | tail -6 ) | tee /tmp/as-vitest.out; grep -qE "passed" /tmp/as-vitest.out && ! grep -q "failed" /tmp/as-vitest.out && rec OK "frontend testleri" || rec FAIL "frontend testleri"

step "6. Sunucuyu başlat"
( umask 077; nohup bash scripts/start.sh >"$LOG" 2>&1 & echo $! > "$HOME_DIR/server.pid" )
for i in $(seq 1 40); do curl -s -m 2 "$B/api/health" >/dev/null 2>&1 && break; sleep 1; done
curl -s -m 3 "$B/api/health" | grep -q ok && rec OK "sunucu ayakta ($B), günlük: $LOG" || { rec FAIL "sunucu başlamadı. Günlüğün son satırları:"; tail -20 "$LOG"; }

step "7. Doğrulama (salt okunur)"
bash scripts/verify-mac.sh 2>&1 | tee /tmp/as-verify.out; grep -q "SONUÇ: tümü geçti" /tmp/as-verify.out && rec OK "verify-mac" || rec FAIL "verify-mac"

echo; echo "================ ÖZET ($TS) ================"; printf '%s\n' "${R[@]}"
echo "Yedekler: $BK"
echo "Arayüz: $B  (token: $HOME_DIR/token dosyasından yapıştırın; ilk 6 karakter: $(cut -c1-6 "$HOME_DIR/token" 2>/dev/null))"
echo "Sunucuyu durdurmak: kill \$(cat $HOME_DIR/server.pid)"
echo "Bu çıktının tamamını bana yapıştırın."
