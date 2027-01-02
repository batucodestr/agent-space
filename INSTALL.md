# Kurulum / Installation

Paketler GitHub Releases sayfasındadır. Bilgisayarınıza uygun dosyayı seçin:

| Sistem | Dosya |
|---|---|
| macOS, Apple Silicon (M1–M4) | `Agent-Space-macOS.dmg` |
| macOS, Intel | `Agent-Space-macOS-Intel.dmg` |
| Windows 10/11 x64 | `Agent-Space-Windows.exe` |
| Windows 11 ARM (Snapdragon vb.) | `Agent-Space-Windows-ARM64.exe` |
| Linux x86_64 | `Agent-Space-Linux.sh` |
| Linux ARM64 (aarch64, ör. Raspberry Pi 5 64-bit, ARM sunucular) | `Agent-Space-Linux-ARM64.sh` |

Her paket kendi işletim sistemi ve işlemcisinde derlenir ve yayından önce orada açılıp test edilir. İndirdikten sonra dosyanın bozulmadığını doğrulayın:
```bash
shasum -a 256 Agent-Space-macOS.dmg      # macOS / Linux: sha256sum
certutil -hashfile Agent-Space-Windows.exe SHA256   # Windows
```
Çıkan değer `SHA256SUMS` dosyasındakiyle aynı olmalıdır.

**Bu sürümler imzasızdır.** Kod imzalama sertifikası (Apple Developer ID, Windows Authenticode) henüz yok. Bu yüzden işletim sistemi "doğrulanamayan geliştirici" / "bilinmeyen yayıncı" uyarısı gösterir. Bu, dosyanın imzalı olmadığı anlamına gelir; SHA256 kontrolü yapın.

## macOS (Apple Silicon ve Intel)
1. `Agent-Space-macOS.dmg` (Intel: `Agent-Space-macOS-Intel.dmg`) dosyasını açın, **Agent Space**'i **Applications** klasörüne sürükleyin.
2. İlk açılış: Applications'ta uygulamaya **sağ tık > Aç > Aç**. macOS 15 ve sonrası: açmayı deneyin, sonra **Sistem Ayarları > Gizlilik ve Güvenlik > Yine de Aç**.
3. Tarayıcınızda `http://127.0.0.1:8787` kendiliğinden açılır ve oturum otomatik açılır. Uygulama Dock'ta görünmez; kapatmak için arayüzde **Agent Space'i kapat**.

## Windows 10/11 (x64 ve ARM64)
1. `Agent-Space-Windows.exe` (ARM bilgisayarlarda `Agent-Space-Windows-ARM64.exe`) dosyasını çalıştırın. SmartScreen uyarısında **Ek bilgi > Yine de çalıştır**.
2. Tarayıcıda `http://127.0.0.1:8787` açılır. Kapatmak için arayüzde **Agent Space'i kapat**.
3. Tek dosyalık uygulamadır; kurulum gerektirmez. İsterseniz masaüstüne kısayol oluşturun.

## Linux (x86_64 ve ARM64, glibc 2.35+: Ubuntu 22.04+, Debian 12+, Fedora 36+)
```bash
sh Agent-Space-Linux.sh            # ARM64: sh Agent-Space-Linux-ARM64.sh — yalnızca kendi kullanıcınız için kurar (sudo gerekmez)
agent-space                        # veya uygulama menüsünden "Agent Space"
sh Agent-Space-Linux.sh --uninstall   # program dosyalarını kaldırır, verilerinize dokunmaz
```
Anahtarları işletim sistemi kasasında tutmak için Secret Service gerekir (GNOME Keyring veya KWallet). Yoksa uygulama bunu söyler ve anahtar dosyada (0600) kalır.

## İlk çalıştırma
1. **Ayarlar > AI Sağlayıcıları:** en kolayı **Claude ile giriş yap**: tarayıcıda Claude hesabınıza giriş yaparsınız, başka bir şey kurmanız gerekmez (Anthropic'in resmi `ant` aracı uygulamanın içinde gelir). Ya da kendi API anahtarınızı (OpenAI, Gemini, Anthropic, OpenRouter) girin ve **Bağlantıyı test et**.
2. **Ayarlar > İzin verilen klasörler:** ajanların erişebileceği proje klasörünü ekleyin.
3. **Ajanlar:** bir ajana sağlayıcı/model atayın, **Kontrol et**.
4. **Ofis:** görevi sohbete yazın; öneriyi onaylayınca görev gerçek ajana gider.
5. İsteğe bağlı: **Ayarlar > Anahtar kasası** ile ana şifreleme anahtarını Keychain / Credential Manager / Secret Service'e taşıyın.
6. **Sistem Tanılama** her şeyi tek tıkla kontrol eder (salt okunur).

## İsteğe bağlı bileşenler
- **Montajdan MP4 çıktısı:** kurulu Google Chrome, Chromium ya da Microsoft Edge ister; tarayıcı başka yerdeyse yolunu `AGENT_SPACE_CHROME` ile verin. İndirilen pakette Tasarım → Montaj → Dışa aktar penceresindeki **Video motorunu indir** düğmesi Node.js'i (nodejs.org) ve Remotion kodlayıcısını (npmjs.org) bir kez indirir, SHA-256/SHA-512 özetlerini doğrular ve `~/.agent-space/engine` klasörüne koyar. Kaldırmak için o klasörü silin. Kodlayıcı paketin içinde gelmez, çünkü içindeki FFmpeg derlemesi yeniden dağıtılamaz. Kaynaktan kurulumda bu adım yoktur, Node.js 20+ yeterlidir. macOS'ta MP4 için macOS 15 (Sequoia) ya da üstü gerekir. Ubuntu'da Google Chrome'un `.deb` paketi önerilir; Snap ile kurulan Chromium denenmedi.
- **FFmpeg** (yalnızca İçerik Stüdyosu videosu): macOS `brew install ffmpeg` (altyazıyı görüntüye gömmek için libass'lı derleme: `brew tap homebrew-ffmpeg/ffmpeg && brew install homebrew-ffmpeg/ffmpeg/ffmpeg`), Windows `winget install ffmpeg`, Linux `sudo apt install ffmpeg`. libass yoksa altyazı videoya ayrı seçilebilir iz olarak eklenir.
- **Piper TTS** (seslendirme): Ayarlar'da yapılandırılır; ses modelinin lisansını kendiniz kabul etmelisiniz.

## Veriler, güncelleme, kaldırma
Tüm veriler `~/.agent-space` (Windows: `%USERPROFILE%\.agent-space`) altındadır: veritabanı, erişim token'ı, şifreleme anahtarı (veya kasa kaydı), bütçe ayarı. Güncelleme ve kaldırma bu klasöre dokunmaz. Paket ve kaynak kurulumu aynı klasörü kullanır.
Silmek isterseniz önce uygulamayı kapatın, sonra klasörü kendiniz silin. Anahtarı kasaya taşıdıysanız kasadaki "agent-space" kaydını da silebilirsiniz.

## Kaynaktan kurulum (her platform)
Python 3.10+, Node.js 20+, pnpm. Proje klasörünü iCloud/OneDrive ile eşitlenen bir klasörde tutmayın.
```bash
bash scripts/setup-mac.sh   # macOS; Linux'ta da çalışır
bash scripts/start.sh       # http://127.0.0.1:8787
```
Yeni sürüme geçince (`git pull`) iki komutu da yeniden çalıştırın; ilki yeni bağımlılıkları kurar.
