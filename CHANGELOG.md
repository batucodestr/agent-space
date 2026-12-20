# Değişiklik günlüğü

Sürümleme: [SemVer](https://semver.org/lang/tr/) (v1.0.0, v1.0.1, v1.1.0 …).

## [1.0.0] - yayınlanmadı
### Eklendi
- Masaüstü paketleri: macOS DMG, Windows EXE, Linux kendi kendini açan SH (PyInstaller; imzasız). Tarayıcı otomatik açılır ve oturum kendiliğinden açılır; arayüzde "Agent Space'i kapat".
- İşletim sistemi anahtar kasası: ana şifreleme anahtarı Keychain / Credential Manager / Secret Service'e doğrulamalı olarak taşınabilir ve geri alınabilir. Sessiz geri dönüş yok.
- Kullanım ve Maliyet sayfasının arka ucu (`/api/usage`, `/api/usage/budget`): ajan, sağlayıcı, model, gün ve ay bazında sağlayıcının bildirdiği token/maliyet; aylık bütçe limiti yeni görevi engeller.
- Sistem Tanılama arka ucu (`/api/diagnostics`): Python, Node.js, FFmpeg, Git, SSH, veritabanı, port, WebSocket, AI sağlayıcıları, ajan çalışma ortamı, SSH/VPS, anahtar kasası, dosya izinleri, disk alanı. Salt okunur.
- Merkezi i18n altyapısı (Türkçe varsayılan, İngilizce) ve dil seçimi. Menü, giriş ekranı, anahtar kasası ve dil ayarı taşındı; diğer ekranların metinleri henüz bileşen içinde.
- Arayüz görünümleri ihtiyaç anında yüklenir (code splitting).
- CI (3 işletim sistemi testleri, gerçek kasa testi, bağımlılık denetimi) ve sürüm iş akışı (3 platform paketi + paket duman testi + SHA256SUMS + taslak GitHub Release).
### Düzeltildi
- Uzak sunucu metrikleri macOS sunucularda boş geliyordu (yalnızca Linux komutları vardı).
- FFmpeg libass olmadan derlenmişse (Homebrew ffmpeg 8+) video üretimi başarısız oluyordu; artık altyazı seçilebilir iz olarak eklenir ve meta veride dürüstçe belirtilir.
- WebSocket token'ı URL'de taşındığı için erişim günlüğüne düşüyordu; artık başlıkta.
- Yönlendirilmiş başlangıç çıktısı (server.log) erişim token'ını içeriyordu.
- SQLite veritabanı herkesin okuyabileceği izinle (0644) oluşuyordu; artık 0600.
- Yeniden bağlanma döngüsü bileşen kaldırıldıktan sonra da sürüyordu; artık durur ve artan bekleme kullanır.

## Önceki aşamalar
Türkçe arayüz, izometrik pixel-art ofis, ofis sohbeti, BYOK (OpenAI, Gemini, Anthropic, OpenRouter), SSH/SFTP, terminal, onaylar, İçerik Stüdyosu M1/M2. Ayrıntı: `docs/architecture/`.
