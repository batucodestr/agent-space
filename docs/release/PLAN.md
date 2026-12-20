# Durum (2026-12-20)

"PASS" yalnızca gerçekten çalıştırılıp görülen şeyler içindir. Kanıt sütunu neyin çalıştırıldığını söyler.

| Kriter | Durum | Kanıt / eksik |
|---|---|---|
| Mac'te çalışıyor | PASS | Kaynak: 152 backend testi, 7 frontend testi, gerçek sunucu + tarayıcıda giriş, WebSocket, Ayarlar/Kullanım/Tanılama. Paket: DMG içindeki uygulama duman testi (sağlık, arayüz, 401, token, tanılama, kapatma) ve tarayıcıda #token otomatik giriş. |
| Windows paketi gerçek ortamda üretilip test edildi | PASS | windows-latest'te derlendi, duman testi PASS; backend 135 geçti / 19 atlandı (CI 50601586349 + release 50601592338 (2026-12-20)). Atlananlar: test SSH sunucusunun Windows dosya sistemini sunduğu 11 uzak test (gerçek VPS POSIX'tir), sahte Piper betiğine dayanan 7 ses testi (izin listesi Windows'ta yalnızca piper.exe kabul eder), libass testi. |
| Linux paketi gerçek ortamda üretilip test edildi | PASS | ubuntu-22.04'te derlendi, duman testi PASS (CI run 50598991864 (2026-12-20)); backend testleri ubuntu-latest'te geçti. |
| AI sağlayıcıları gerçek bağlantı | PARTIAL | Kod ve sahte sağlayıcı sunucusuyla testler geçiyor; gerçek anahtarla bağlantı denenmedi (anahtar yok, ve anahtarı kullanıcı girmelidir). |
| Ajanlar gerçek görev yürütüyor | PARTIAL | Görev yaşam döngüsü, kullanım kaydı, bütçe engeli sahte LLM sunucusuyla uçtan uca test edildi; gerçek sağlayıcıyla görev çalıştırılmadı. |
| VPS ve SSH | PARTIAL | Gerçek asyncssh test sunucusuna karşı testler geçiyor (macOS ana makine metrikleri düzeltildi); gerçek bir VPS'e bağlanılmadı. |
| Kullanıcı verileri güvenli | PASS | Token/DB/anahtar 0600; WebSocket token'ı URL'den çıkarıldı; günlüğe token yazılmıyor; testlerle doğrulandı. Bağımsız denetim değildir. |
| API anahtarları güvenli saklanıyor | PASS | Gerçek kasa gidiş-dönüş testi üç platformda PASS: macOS Keychain, Windows Credential Manager, Linux Secret Service (CI 50601586349 + release 50601592338 (2026-12-20)). Kasa kullanılamazsa açık hata, sessiz geri dönüş yok. Windows'ta veri klasörü ve gizli dosyalar ACL ile yalnızca kullanıcıya açık. |
| Arayüz profesyonel ve Türkçe | PARTIAL | Türkçe ve tutarlı; ofiste oda ve ajan etiketleri bu yakınlıkta üst üste biniyor. i18n: menü/giriş/kasa taşındı, diğer ekranlar bileşen içinde Türkçe. |
| Kurulum kolay | PARTIAL | Üç paket de derleniyor; hepsi imzasız (macOS Gatekeeper ve Windows SmartScreen uyarısı çıkar). |
| GitHub Release dosyaları hazır | PARTIAL | Yerelde yalnızca `Agent-Space-macOS.dmg` + SHA256SUMS. Üç paket için iş akışı hazır, taslak release oluşturur. |
| BatuCodes üzerinden indirilebilir | BLOCKED | Release yayınlanmadı; bağlantılar ilk yayından sonra eklenir (aşağıda). |

## Henüz yapılmayanlar (master prompt M6 ve diğerleri)
- İlk açılış sihirbazı, iş akışı oluşturucu (Research → Dev → QA → Onay → Dağıtım), ajan belleği, ajan kütüphanesi (içe/dışa aktarma): **yok**. Mevcut ilk açılış yardımı yalnızca "AI sağlayıcısı ekle" bandı.
- Görevi alt görevlere bölme: delegasyon altyapısı var, ofis sohbeti tek görev üretir.
- Tüm ekran metinlerinin i18n'e taşınması.
- Kod imzalama (Apple Developer ID + notarization, Windows Authenticode): sertifika yok.
- Intel Mac paketi.
- Lisans seçimi (bkz. LICENSE-OPTIONS.md).

## BatuCodes indirme bağlantıları
Release yayınlandıktan sonra sabit "en son sürüm" bağlantıları:
- https://github.com/<kullanıcı>/<depo>/releases/latest/download/Agent-Space-macOS.dmg
- https://github.com/<kullanıcı>/<depo>/releases/latest/download/Agent-Space-Windows.exe
- https://github.com/<kullanıcı>/<depo>/releases/latest/download/Agent-Space-Linux.sh
- https://github.com/<kullanıcı>/<depo>/releases/latest/download/SHA256SUMS
