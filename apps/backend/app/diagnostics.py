"""Read-only system diagnostics. Nothing here installs, changes or deletes anything; each check says what it saw and, if needed,
what the user could do about it. Status: ok | warn | err | info."""
from __future__ import annotations

import os
import re
import shutil
import socket
import stat
import subprocess
import sys

from sqlalchemy import text

from .oshelp import NO_WINDOW, owner_only


def _run(cmd: list[str], timeout: float = 5) -> str | None:
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, **NO_WINDOW)
        out = (r.stdout or r.stderr).strip().splitlines()
        return out[0] if out else ""
    except Exception:
        return None


def _item(name: str, status: str, detail: str, fix: str | None = None) -> dict:
    return dict(name=name, status=status, detail=detail, fix=fix)


def _install_hint(pkg: str) -> str:
    if sys.platform == "darwin":
        return f"brew install {pkg}"
    if sys.platform.startswith("win"):
        return f"winget install {pkg}"
    return f"sudo apt install {pkg}  (veya dağıtımınızın paket yöneticisi)"


async def run(svc) -> list[dict]:
    out: list[dict] = []
    # --- interpreters / tools
    v = sys.version_info
    frozen = getattr(sys, "frozen", False)
    out.append(_item("Python", "ok" if v >= (3, 10) else "err", f"{sys.version.split()[0]}" + (" (uygulamaya gömülü)" if frozen else f" ({sys.executable})"),
                     None if v >= (3, 10) else "Python 3.10 veya üstü gerekli"))
    node = shutil.which("node")
    nv = _run(["node", "--version"]) if node else None
    out.append(_item("Node.js", "ok" if node else "info", nv or "bulunamadı (yalnızca arayüzü kaynaktan derlemek için gerekir; paketli sürüm gerektirmez)",
                     None if node else _install_hint("node")))
    ff = svc.content._ffmpeg()
    if ff:
        try:
            allf = subprocess.run([ff, "-hide_banner", "-filters"], capture_output=True, text=True, timeout=10, **NO_WINDOW).stdout
        except Exception:
            allf = ""
        zoom, subs = bool(re.search(r"\bzoompan\b", allf)), bool(re.search(r"\bsubtitles\b", allf))
        detail = f"{_run([ff, '-version']) or ff}; zoompan: {'var' if zoom else 'yok'}; altyazı gömme (libass): {'var' if subs else 'yok, altyazı ayrı iz olarak eklenir'}"
        out.append(_item("FFmpeg", "ok" if zoom and subs else "warn" if zoom else "err", detail,
                         None if subs else ("brew tap homebrew-ffmpeg/ffmpeg && brew install homebrew-ffmpeg/ffmpeg/ffmpeg" if sys.platform == "darwin" else "libass destekli bir ffmpeg kurun")))
    else:
        out.append(_item("FFmpeg", "warn", "bulunamadı: yalnızca İçerik Stüdyosu video üretimi için gerekir", _install_hint("ffmpeg")))
    git = _run(["git", "--version"]) if shutil.which("git") else None
    out.append(_item("Git", "ok" if git else "warn", git or "bulunamadı: proje git durumu/dal işlemleri çalışmaz", None if git else _install_hint("git")))
    ssh = shutil.which("ssh")
    out.append(_item("SSH istemcisi", "ok" if ssh else "info", (_run(["ssh", "-V"]) or ssh) if ssh else "sistem ssh komutu yok (uygulama kendi SSH kütüphanesini kullanır; zorunlu değil)"))

    # --- database
    try:
        with svc.engine.connect() as c:
            c.execute(text("select 1"))
        url = svc.engine.url
        out.append(_item("Veritabanı", "ok", f"{url.get_backend_name()} bağlantısı çalışıyor" + (f" ({url.database})" if url.get_backend_name() == "sqlite" else "")))
    except Exception as e:  # pragma: no cover - only on a broken DB
        out.append(_item("Veritabanı", "err", f"bağlantı başarısız: {type(e).__name__}", "DATABASE_URL ayarını ve veritabanı sunucusunu kontrol edin"))

    # --- API / WebSocket / port
    port = int(os.environ.get("AGENT_SPACE_PORT", "8787"))
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=1):
            out.append(_item("API portu", "ok", f"127.0.0.1:{port} dinleniyor (yalnızca bu bilgisayardan erişilebilir)"))
    except OSError:
        out.append(_item("API portu", "info", f"127.0.0.1:{port} üzerinde dinleyen yok (geliştirme sunucusu başka portta çalışıyor olabilir)"))
    subs_n = len(getattr(svc.bus, "_subs", ()))
    out.append(_item("WebSocket", "ok" if subs_n else "warn", f"{subs_n} canlı bağlantı (arayüz açıkken en az 1 olmalı)",
                     None if subs_n else "Sayfayı yenileyin; sorun sürerse sunucu günlüğüne bakın"))

    # --- AI providers (BYOK)
    provs = svc.aiproviders.list()
    have = [p for p in provs if p.get("has_key")]
    ver = [p for p in have if p.get("verified")]
    out.append(_item("AI sağlayıcıları", "ok" if ver else "warn",
                     f"{len(have)} anahtar kayıtlı, {len(ver)} doğrulanmış ({', '.join(p['id'] for p in have) or 'yok'})",
                     None if ver else "Ayarlar > AI Sağlayıcıları: kendi API anahtarınızı ekleyip 'Bağlantıyı test et' deyin"))

    # --- agent runtimes
    agents = svc.registry.list()
    online = [a for a in agents if a.status != "offline"]
    out.append(_item("Ajan çalışma ortamı", "ok" if online else "warn", f"{len(online)}/{len(agents)} ajanın doğrulanmış çalışma ortamı var",
                     None if online else "Ajanlar sayfasında bir ajana sağlayıcı/model atayıp 'Kontrol et' deyin"))

    # --- SSH / VPS (last known state only: diagnostics opens no network connection)
    servers = svc.remote.list()
    if not servers:
        out.append(_item("Uzak sunucular (SSH/VPS)", "info", "kayıtlı sunucu yok"))
    else:
        bad = [s for s in servers if s["status"] != "online"]
        out.append(_item("Uzak sunucular (SSH/VPS)", "ok" if not bad else "warn",
                         f"{len(servers)} sunucu; son kontrolde çevrimiçi: {len(servers) - len(bad)}" + (f"; sorunlu: {', '.join(s['name'] for s in bad)}" if bad else ""),
                         None if not bad else "Sunucular sayfasında 'Bağlantıyı test et' ile yeniden deneyin (bu tanılama ağ bağlantısı açmaz)"))

    # --- secret storage
    sb = svc.secrets.backend_info()
    out.append(_item("Anahtar kasası", "ok" if sb["backend"] == "os" else "warn" if sb["os_available"] else "info", sb["detail"],
                     "Ayarlar > Anahtar kasası: ana anahtarı işletim sistemi kasasına taşıyın" if sb["backend"] == "file" and sb["os_available"] else None))

    # --- file permissions
    issues = []
    home = svc.home
    for p in [home, *(home / f for f in ("token", "secret.key", "agentspace.db", "budget.json", "keystore.json"))]:
        try:
            if p.exists() and not owner_only(p):
                issues.append(p.name or str(p))
        except (OSError, subprocess.SubprocessError):
            issues.append(f"{p.name or p} (okunamadı)")
    if getattr(svc, "private_error", None):
        issues.append(svc.private_error)
    fix = (f"chmod 700 '{home}' && chmod 600 '{home}'/token '{home}'/secret.key '{home}'/agentspace.db" if os.name == "posix"
           else f'icacls "{home}" /inheritance:r /grant:r "%USERDOMAIN%\\%USERNAME%:(OI)(CI)F" /T')
    out.append(_item("Dosya izinleri", "ok" if not issues else "warn",
                     f"veri klasörü {home}" + (": başkalarına da açık: " + ", ".join(issues) if issues else " ve gizli dosyalar yalnızca size açık"),
                     fix if issues else None))
    du = shutil.disk_usage(home)
    free_gb = du.free / 2**30
    out.append(_item("Disk alanı", "ok" if free_gb > 10 else "warn", f"{free_gb:.1f} GB boş ({home})",
                     None if free_gb > 10 else "Disk dolmak üzere. macOS'ta iCloud 'Mac Depolamasını Optimize Et' dosyaları buluta atıp okunamaz hâle getirebilir; yer açın"))
    return out
