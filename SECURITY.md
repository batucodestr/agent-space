# Güvenlik politikası

## Açık bildirme
Herkese açık issue açmayın. GitHub'daki **Security > Report a vulnerability** (özel bildirim) özelliğini kullanın.

## Tasarım
- **Yalnızca yerel:** sunucu 127.0.0.1'i dinler; Host başlığı denetlenir (DNS rebinding). Her API isteği `X-Agent-Space-Token` ister. Token ilk açılışta üretilir, `~/.agent-space/token` dosyasında 0600 izinle durur ve hatalı denemeler yavaşlatılır, denetim kaydına yazılır.
- **WebSocket:** token URL'de değil `Sec-WebSocket-Protocol` başlığındadır (URL'ler erişim günlüklerine düşer). Origin denetlenir.
- **Paketli uygulama:** tarayıcıyı `/#token=…` ile açar; URL parçası (fragment) sunucuya gönderilmez ve günlüklenmez, arayüz onu hemen adres çubuğundan siler. Yönlendirilmiş çıktıya (server.log) token yazılmaz.
- **Gizli bilgiler:** SSH parolaları/anahtarları ve AI API anahtarları veritabanında Fernet ile şifrelidir, API üzerinden asla geri döndürülmez (yalnızca maskeli). Ana anahtar ya `secret.key` (0600) dosyasında ya da işletim sistemi kasasındadır (macOS Keychain, Windows Credential Manager, Linux Secret Service). Kasaya geçiş açık bir kullanıcı eylemidir: önce yazılır, geri okunur, tüm gizli bilgiler onunla açılarak doğrulanır. Kasa seçiliyken okunamıyorsa uygulama açıkça hata verir; **sessizce güvensiz depolamaya geri dönmez**.
- **Veritabanı** (SQLite) 0600 izinle tutulur.
- **Ajan sınırları:** ajanlar yalnızca izin verilen klasörlere erişir; kimlik bilgisi yolları (.ssh, .aws, .env, anahtarlar) izinli klasörlerde bile engellidir. Komutlar ve dosya değişiklikleri seviyeye göre onay bekler; yönetici (4.) seviye verilmez. Root SSH girişi reddedilir; sunucu ana makine anahtarı sabitlenir ve değişirse bağlantı reddedilir.
- **BYOK:** anahtarı olmayan sağlayıcı hiçbir koşulda kullanılmaz; geliştirici anahtarına geri düşme yoktur. Sağlayıcı temel URL'leri SSRF'ye karşı denetlenir.
- **Denetim kaydı** hash zinciriyle bağlanır; Ayarlar'dan bütünlüğü doğrulanır.
- **Bütçe limiti** yeni görevleri, oluşturulmadan önce engeller.

## Bilinen sınırlar
- Aynı işletim sistemi hesabına erişebilen biri (ör. kötü amaçlı yazılım) dosya modunda hem veritabanını hem `secret.key`'i okuyabilir. Kasa modu bunu zorlaştırır ama aynı oturumda çalışan bir süreç kasaya da erişebilir.
- Harici CLI çalışma ortamları dosyaları kendi araçlarıyla değiştirir; Agent Space yalnızca çalışma klasörünü sınırlar.
- Paketler imzasızdır (bkz. INSTALL.md).
- Bu belge bağımsız bir güvenlik denetiminin yerini tutmaz.
