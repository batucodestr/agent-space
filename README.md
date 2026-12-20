# Agent Space

Kendi bilgisayarınızda çalışan, **kendi AI API anahtarınızla** (OpenAI, Google Gemini, Anthropic Claude, OpenRouter) ajan ekiplerini yöneten yerel bir çalışma ortamı: pixel-art sanal ofis, merkezi ofis sohbeti, proje/dosya/terminal yönetimi, SSH/VPS bağlantıları ve İçerik Stüdyosu (TTS + FFmpeg video).

*English: a local AI agent operations center. Bring your own API key; nothing runs on the developer's keys or servers.*

- **İndir:** GitHub Releases → macOS (Apple Silicon / Intel), Windows (x64 / ARM64), Linux (x86_64 / ARM64) paketleri + `SHA256SUMS`. Kurulum: [INSTALL.md](INSTALL.md)
- **Güvenlik:** [SECURITY.md](SECURITY.md) · **Değişiklikler:** [CHANGELOG.md](CHANGELOG.md) · **Katkı:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Lisans:** henüz seçilmedi, bkz. [docs/release/LICENSE-OPTIONS.md](docs/release/LICENSE-OPTIONS.md). Lisans dosyası eklenene kadar kod "tüm hakları saklıdır" durumundadır.

## Ne yapar, ne yapmaz (dürüst özet)
- Ajanlar yalnızca sizin bağladığınız sağlayıcı ve modelle çalışır. Anahtar yoksa ajan çevrimdışı kalır; gizli bir yedek anahtar yoktur.
- Ofisteki karakterlerin durumu (boşta, çalışıyor, onay bekliyor, hata, tamamlandı) gerçek backend olaylarından gelir; sahte aktivite yoktur.
- Ofis sohbeti görevi **kural tabanlı** bir yönlendiriciyle varsayılan olarak **orkestratöre** (CEO ajanı) verir; orkestratör işi bölüp projedeki ekibe dağıtır. Mesajda geçen klasör adı ("deneme klasörüne …") bulunur ya da oluşturulur. Her şey onayınızla gerçek göreve dönüşür.
- **Entegrasyonlar:** Slack, Discord, Teams, Telegram, ntfy, e-posta, GitHub, GitLab, Linear, Jira, Notion, Tavily/Brave arama, web okuyucu, giden/gelen webhook. Dışarıya gönderen ajan işlemleri varsayılan olarak onayınızı bekler.
- Komut çalıştırma ve dosya değişiklikleri izin seviyelerine ve onaya bağlıdır; ajanlar yalnızca izin verdiğiniz klasörlere erişir.
- İçerik Stüdyosu videosu "durağan görsellere FFmpeg yakınlaştırma" ile yapılır; **yapay zekâ videosu değildir** ve öyle etiketlenir.

## Kaynaktan çalıştırma (geliştiriciler)
```bash
cd apps/backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8787   # token: ~/.agent-space/token
cd apps/frontend && pnpm install && pnpm dev                                      # http://127.0.0.1:5173
# testler
cd apps/backend && .venv/bin/python -m pytest -q ; cd ../frontend && pnpm test && npx tsc --noEmit
```
Tek süreç (derlenmiş arayüz + API): `scripts/start.sh`. Paket üretimi: `packaging/` ve `.github/workflows/release.yml`.

**Önemli (macOS):** projeyi iCloud ile eşitlenen `~/Documents` veya `~/Desktop` içinde tutmayın. Disk dolduğunda macOS dosyaları buluta atar ve derleme/testler takılır.

## Yapı
`apps/backend` FastAPI + SQLAlchemy (SQLite varsayılan, PostgreSQL isteğe bağlı) · `apps/frontend` React 19 + Vite · `packaging/` masaüstü paketleri (PyInstaller) · `docs/architecture/` aşama notları · `infrastructure/` servis ve docker örnekleri.
