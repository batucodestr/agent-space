<div align="center">

<img src="apps/frontend/public/logo.svg" width="72" alt="Agent Space logosu">

# Agent Space

**Yapay zekâ ajanlarınızın çalıştığı ofis, kendi bilgisayarınızda.**
Ajan ekibi, iş akışları, video montajı ve fotoğraf düzenleme tek uygulamada; kendi AI anahtarınızla.

[![Sürüm](https://img.shields.io/github/v/release/batucodestr/agent-space?label=s%C3%BCr%C3%BCm&color=77dd77)](https://github.com/batucodestr/agent-space/releases/latest)
[![ci](https://github.com/batucodestr/agent-space/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/batucodestr/agent-space/actions/workflows/ci.yml)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-77dd77)](LICENSE)

[**İndir**](https://github.com/batucodestr/agent-space/releases/latest) · [Kurulum](INSTALL.md) · [Değişiklikler](CHANGELOG.md) · [Güvenlik](SECURITY.md) · [Katkı](CONTRIBUTING.md)

</div>

![Agent Space ofisi: çalışan ajanlar masalarında, boşta olanlar dinlenme alanında](docs/images/ofis.jpg)

*English: a local AI agent workspace with a live 3D office, a flow editor, a Remotion video editor and a layered photo editor. Bring your own API key; nothing runs on the developer's keys or servers. The interface is in Turkish.*

## İndir

| Sistem | Dosya |
|---|---|
| macOS, Apple Silicon | [`Agent-Space-macOS.dmg`](https://github.com/batucodestr/agent-space/releases/latest/download/Agent-Space-macOS.dmg) |
| macOS, Intel | [`Agent-Space-macOS-Intel.dmg`](https://github.com/batucodestr/agent-space/releases/latest/download/Agent-Space-macOS-Intel.dmg) |
| Windows 10/11, x64 | [`Agent-Space-Windows.exe`](https://github.com/batucodestr/agent-space/releases/latest/download/Agent-Space-Windows.exe) |
| Windows 11, ARM64 | [`Agent-Space-Windows-ARM64.exe`](https://github.com/batucodestr/agent-space/releases/latest/download/Agent-Space-Windows-ARM64.exe) |
| Linux, x86_64 | [`Agent-Space-Linux.sh`](https://github.com/batucodestr/agent-space/releases/latest/download/Agent-Space-Linux.sh) |
| Linux, ARM64 | [`Agent-Space-Linux-ARM64.sh`](https://github.com/batucodestr/agent-space/releases/latest/download/Agent-Space-Linux-ARM64.sh) |

Paketler imzasızdır; ilk açılıştaki uyarı ve SHA256 kontrolü [INSTALL.md](INSTALL.md) dosyasında anlatılır.

Açtıktan sonra üç adım: **Ayarlar**'da Claude hesabınızla giriş yapın ya da kendi API anahtarınızı girin, çalışılacak klasöre izin verin, **Ofis** sohbetine işi yazın.

## Neler yapar

### Ofis
Ajanlarınız 3D bir ofiste yaşar. Görev alan masasına geçer, bekleyen dinlenme alanına gider, onayınız gereken iş "Sıra sizde" diye öne çıkar. Hepsi gerçek görev olaylarından gelir; sahte hareket yoktur.

- Görevi sohbete doğal dille yazın; orkestratör işi bölüp ekibe dağıtır.
- Her ekip binada kendi katında çalışır. **Ofise gir** ile içeride yürüyebilirsiniz.
- Üç görünüm: modern ofis, kale ve uzay istasyonu.
- OpenAI, Google Gemini, Anthropic Claude, OpenRouter ve yerel modeller; her ajana ayrı model.

![Bina görünümü: her ekip kendi katında](docs/images/bina.jpg)

### Tasarım: montaj
Tarayıcıdaki canlı önizleme ile MP4 çıktısı aynı [Remotion](https://www.remotion.dev) sahnesinden üretilir.

- Çok katmanlı zaman çizelgesi: video, görsel, ses ve metin; kesme, kırpma, hız, ses düzeyi.
- Çapraz solma, kaydırma, yakınlaşma, perde ve bulanıklık geçişleri; yavaş yakınlaşma, renk ayarı.
- Dikey 9:16, yatay 16:9, kare 1:1 ve 4:5; geri al ve otomatik kayıt.

![Montaj penceresi](docs/images/montaj.jpg)

### Tasarım: fotoğraf
Katmanlı fotoğraf düzenleyici. Resimler bilgisayarınızdan çıkmaz.

- Katman, 16 karışım modu, opaklık, katman maskesi, döndürme ve ölçekleme.
- Dikdörtgen, elips, kement ve sihirli değnek seçimi; fırça, silgi, klon damgası, dolgu, degrade, metin, şekil, kırpma.
- Parlaklık, kontrast, doygunluk, ton, sıcaklık ve gama; dokuz filtre. PNG, JPG ve WebP çıktısı.

![Fotoğraf penceresi](docs/images/fotograf.jpg)

İki pencere **yan yana** da açılır ve aynı medya kitaplığını kullanır: videodan kare alıp düzenleyin, sonucu montaja geri koyun.

![Montaj ve fotoğraf yan yana](docs/images/yan-yana.jpg)

### Akışlar
Adımları kutular halinde bağlayın, sırayla çalışsınlar: metin, AI yanıtı, web araması, araştırma, web sayfası, YouTube altyazısı, ofis ajanı ve sonuç. Hazır şablonlarla başlayabilirsiniz.

![Akış düzenleyici](docs/images/akislar.jpg)

### Ve diğerleri
- **Projeler, dosyalar, terminal:** ajanlar yalnızca izin verdiğiniz klasörlerde çalışır; değişiklikler fark görünümüyle onayınıza gelir.
- **Sunucular:** SSH ile VPS bağlantısı; ana makine anahtarı sabitlenir.
- **16 entegrasyon:** Slack, Discord, Teams, Telegram, ntfy, e-posta, GitHub, GitLab, Linear, Jira, Notion, Tavily, Brave, web okuyucu, giden ve gelen webhook.
- **İçerik Stüdyosu:** senaryodan seslendirme (Piper) ve FFmpeg ile görselli anlatım videosu.
- **Kullanım ve Maliyet:** model başına harcama ve aşılınca yeni görevi durduran bütçe limiti.
- **Hızlı geçiş:** her ekrana, ajana ve projeye <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd>.

## Denetim sizde

- Sunucu yalnızca `127.0.0.1` adresini dinler. Veriler `~/.agent-space` klasöründe durur; API anahtarları şifrelidir ve isterseniz ana anahtar işletim sistemi kasasına taşınır.
- **İzinli** modda riskli her adım onayınızı bekler. **Tam otomatik** modda iş kendiliğinden akar; silme, yayınlama ve ücretli işlemler yine sorulur.
- Anahtarınız yoksa ajan çevrimdışı kalır. Geliştiricinin anahtarına ya da sunucusuna geri düşme yoktur.

Ayrıntı: [SECURITY.md](SECURITY.md)

## Bilmeniz gerekenler

- **MP4 çıktısı kurulu bir tarayıcı ister:** Google Chrome, Chromium ya da Microsoft Edge (Mac'te ayrıca macOS 15 ya da üstü). İndirilen pakette ilk dışa aktarmada **Video motorunu indir** düğmesi çıkar; Node.js ve Remotion kodlayıcısı resmi kaynaklarından bir kez iner (yaklaşık 35-50 MB) ve özetleri doğrulanır. Kaynaktan çalıştırırken Node.js 20+ yeterlidir. Video bu bilgisayarda oluşturulur.
- Fotoğraf penceresi PSD açmaz ve yapay zekâ ile doldurma yapmaz.
- Web araması ve araştırma adımları için Tavily ya da Brave anahtarı gerekir.
- İçerik Stüdyosu videosu durağan görsellerden yapılır; yapay zekâ videosu değildir.
- **Remotion lisansı:** bireyler, en çok 3 çalışanı olan şirketler ve kâr amacı gütmeyen kurumlar için ücretsizdir. Daha büyük şirketlerin [Remotion şirket lisansı](https://www.remotion.dev/docs/license) alması gerekir.

## Kaynaktan çalıştırma

Python 3.10+, Node.js 20+ ve pnpm gerekir.

```bash
git clone https://github.com/batucodestr/agent-space.git && cd agent-space
bash scripts/setup-mac.sh     # bağımlılıkları kurar (macOS ve Linux)
bash scripts/start.sh         # http://127.0.0.1:8787
```

Giriş anahtarı `~/.agent-space/token` dosyasındadır. macOS'ta projeyi iCloud ile eşitlenen `Belgeler` ya da `Masaüstü` içinde tutmayın; disk dolunca dosyalar buluta taşınır ve derleme takılır.

<details>
<summary>Geliştirme ve testler</summary>

```bash
# API (8787) ve canlı yenilenen arayüz (5173)
cd apps/backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8787
cd apps/frontend && pnpm install && pnpm dev

# testler
cd apps/backend && .venv/bin/python -m pytest -q
cd apps/frontend && npx tsc --noEmit && pnpm test
```

| Klasör | İçerik |
|---|---|
| `apps/backend` | FastAPI, SQLAlchemy (SQLite; isteğe bağlı PostgreSQL) |
| `apps/frontend/src/office3d` | 3D ofis (React Three Fiber) |
| `apps/frontend/src/studio` | Akışlar, montaj, fotoğraf |
| `apps/frontend/render` | Remotion MP4 üretimi |
| `packaging` | Altı platform için masaüstü paketleri |
| `docs` | Tasarım ve mimari notları |

Paketler `v*.*.*` etiketi gönderilince [release.yml](.github/workflows/release.yml) ile her biri kendi işletim sisteminde derlenir ve açılıp sınanır.

</details>

## Teşekkürler

- 3D ofis: [agent-office-3d](https://github.com/vitormenoli/agent-office-3d), Vitor Menoli (MIT)
- Akış düzenleyici ve tasarım menüsü fikri: [AI Otomasyon](https://github.com/tuncer-byte/ai-agent-otomasyon-frontend)
- İncelenen projeler: [agent-office](https://github.com/Thunderunruly/agent-office), [multica-3d](https://github.com/NicoBOD/multica-3d), [my-virtual-office](https://github.com/eliautobot/my-virtual-office)

Bütün lisanslar: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Ekran görüntüleri örnek veriyle alınmıştır.

## Lisans

[MIT](LICENSE)
