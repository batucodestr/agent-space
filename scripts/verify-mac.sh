#!/usr/bin/env bash
# Agent Space Mac doğrulaması. SALT OKUNUR: hiçbir veriyi değiştirmez, görev oluşturmaz, token'ı yazdırmaz.
# Sunucu çalışırken (scripts/start.sh), başka bir Terminal sekmesinde:  bash scripts/verify-mac.sh
set -uo pipefail
PORT="${AGENT_SPACE_PORT:-8787}"; B="http://127.0.0.1:$PORT"; HOME_DIR="${AGENT_SPACE_HOME:-$HOME/.agent-space}"
VENV="${AGENT_SPACE_VENV:-$HOME/.agent-space/venv}"; PY="$VENV/bin/python"; [ -x "$PY" ] || PY=python3
ok(){ echo "  OK   $*"; }; bad(){ echo "  FAIL $*"; F=1; }; F=0
echo "== 1. sağlık (token gerekmez)"
H=$(curl -s -m 5 "$B/api/health") && ok "/api/health -> $H" || bad "sunucuya ulaşılamadı: scripts/start.sh çalışıyor mu?"
echo "== 2. arayüz"
C=$(curl -s -m 5 -o /dev/null -w "%{http_code}" "$B/"); [ "$C" = 200 ] && ok "arayüz (giriş ekranı) HTTP 200" || bad "arayüz HTTP $C (dist derlendi mi? bash scripts/apply-2.1.sh)"
echo "== 3. kimlik doğrulama"
C=$(curl -s -m 5 -o /dev/null -w "%{http_code}" "$B/api/agents"); [ "$C" = 401 ] && ok "token olmadan /api/agents -> 401 (beklenen)" || bad "token olmadan HTTP $C (401 olmalıydı)"
[ -f "$HOME_DIR/token" ] || { bad "token dosyası yok: $HOME_DIR/token"; exit 1; }
echo "  token ilk 6 karakter: $(cut -c1-6 "$HOME_DIR/token")  (başka kısmını paylaşmayın)"
export B TOKFILE="$HOME_DIR/token"
"$PY" - <<'PYEOF'
import json, os, urllib.request, urllib.error
B=os.environ["B"]; tok=open(os.environ["TOKFILE"]).read().strip(); fails=0
def get(p):
    r=urllib.request.Request(B+p,headers={"X-Agent-Space-Token":tok})
    try:
        with urllib.request.urlopen(r,timeout=10) as x: return x.status, json.load(x)
    except urllib.error.HTTPError as e: return e.code, None
    except Exception as e: return 0, str(e)
def line(ok,msg):
    global fails
    print(("  OK   " if ok else "  FAIL ")+msg); fails+= (not ok)
s,a=get("/api/agents"); line(s==200 and isinstance(a,list),f"token ile /api/agents -> {s}, {len(a) if isinstance(a,list) else '?'} ajan")
if s==200:
    ver=[x for x in a if x.get("status") not in ("offline",)]
    print(f"       çevrimdışı olmayan (doğrulanmış çalışma ortamlı) ajan: {len(ver)}")
s,p=get("/api/ai-providers")
if s==200: print("  OK   AI sağlayıcıları (BYOK):", ", ".join(f"{x['id']}={'anahtar var' if x['has_key'] else 'anahtar yok'}" for x in p))
else: line(False,f"/api/ai-providers -> {s} (2.1 uygulanmamış olabilir)")
s,u=get("/api/usage"); line(s==200,f"/api/usage -> {s}" + ("" if s==200 else "  (son 2.1 paketi uygulanmamış: bash scripts/apply-2.1.sh)"))
s,d=get("/api/diagnostics")
if s==200:
    print("  Tanılama:"); [print(f"       {x['status']:4} {x['name']}: {x['detail']}") for x in d]
else: line(False,f"/api/diagnostics -> {s} (son 2.1 paketi uygulanmamış olabilir)")
s,pr=get("/api/projects"); print(f"  bilgi: {len(pr) if isinstance(pr,list) else '?'} kayıtlı proje")
try:
    import asyncio, websockets
    async def ws():
        async with websockets.connect(B.replace("http","ws")+"/ws?token="+tok, origin=B, open_timeout=5) as w:
            m=await asyncio.wait_for(w.recv(),5); return m[:60]
    r=asyncio.run(ws()); line(True,"WebSocket /ws bağlandı, ilk mesaj alındı")
except Exception as e: line(False,f"WebSocket: {type(e).__name__}: {e}")
print("SONUÇ:", "tümü geçti" if not fails else f"{fails} başarısız kontrol")
PYEOF
echo "== 4. veri klasörü korundu mu"
ls -la "$HOME_DIR" | awk '{print "  " $1, $9}' | grep -E "agentspace.db|token|secret.key" || echo "  (bu dosyalar yok)"
echo "Bu script hiçbir şey silmedi/değiştirmedi. Çıktının tamamını paylaşın (token'ın yalnızca ilk 6 karakteri görünür)."
