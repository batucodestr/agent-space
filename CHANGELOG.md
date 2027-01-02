# Değişiklik günlüğü

Sürümleme: [SemVer](https://semver.org/lang/tr/) (v1.0.0, v1.0.1, v1.1.0 …).

## [1.7.0] - 2027-01-02
**Montajdan MP4, indirilen paketlerde de**
- Dışa aktarma penceresi video motorunu bir kez indirir (Node.js ve Remotion kodlayıcısı, yaklaşık 35-50 MB); özetler doğrulanır, indirme yarıda bırakılabilir ve yeniden denenebilir.
- macOS, Windows ve Linux paketlerinin sınaması artık motoru indirip gerçek bir MP4 üretiyor.
- Mac'te MP4 için macOS 15 ya da üstü gerekir; daha eskisinde uygulama bunu indirmeden önce söyler.
- Düzeltme: Linux'ta kaynaktan çalıştırırken Chrome, geçici klasörünün yolu uzun olduğu için açılırken çökebiliyordu.
- Linux'ta kurulu Microsoft Edge de çizim için kullanılabilir.

## [1.6.0] - 2027-01-02
Yeni ofis, yeni görünüm ve iki yeni menü: **Tasarım** ve **Akışlar**.

**3D ofis**
- Pixel-art ofisin yerini 3D ofis aldı: ajanlar masalarına geçer, boşta olanlar dinlenme alanına gider, onay bekleyen iş "Sıra sizde" listesinde görünür. Hareketler yine yalnızca gerçek görev olaylarından gelir.
- Bina görünümü: her ekip kendi katında. **Ofise gir** ile içeride yürünebilir.
- Bütün ekranlar ofisle aynı koyu, yeşil vurgulu görünüme geçti; telefon ekranları da elden geçti.

**Tasarım: montaj**
- Remotion ile canlı önizleme, çok katmanlı zaman çizelgesi, geçişler, metin, ses, hız ve renk ayarı; 9:16, 16:9, 1:1 ve 4:5.
- MP4 çıktısı bu bilgisayarda üretilir. Şimdilik yalnızca kaynaktan çalıştırılan sürümde vardır; indirilen paket nedenini söyler.

**Tasarım: fotoğraf**
- Katman, karışım modu, maske, seçim araçları, fırça, silgi, klon damgası, metin, şekil, kırpma, renk ayarları ve filtreler; PNG, JPG, WebP çıktısı.
- İki pencere yan yana açılır, medya kitaplığı ortaktır: videodan kare alınıp düzenlenir ve montaja geri konur.

**Akışlar**
- Metin, AI, web araması, araştırma, web sayfası, YouTube altyazısı ve ofis ajanı adımları bağlanıp sırayla çalıştırılır; akışlar kaydedilir.

**Diğer**
- Ctrl/⌘ + K ile her ekrana, ajana ve projeye hızlı geçiş.
- Kaynaktan çalıştıranlar güncellemeden sonra `bash scripts/setup-mac.sh` komutunu bir kez yeniden çalıştırmalıdır (yeni bağımlılıklar).

## [1.5.0] - 2026-12-29
Hata düzeltme ve iyileştirme sürümü.

**Ajanlar artık boş yere "engelli" kalmıyor**
- Geçici sağlayıcı hataları (429, 5xx, ağ ve zaman aşımı) artan bekleme süreleriyle kendiliğinden yeniden denenir ve ajanı engellemez.
- Kalıcı hatalarda (geçersiz anahtar, biten kredi, bulunamayan model, eksik kurulum) ajan engellenir; Panel, Ajanlar ve ajan paneli nedeni ve çözümünü yazar.
- **Yeniden dene / Aç** düğmesi ajanı tek tıkla açar; modeli yeniden kaydetmek gerekmez. Anahtar düzelince ajan kendiliğinden toparlanır, kuyruktaki görevler başlar.
- Başarısız ya da iptal edilmiş görevler "Yeniden dene" ile yeniden kuyruğa alınır. Uygulama yeniden açılınca ajanlar kendiliğinden doğrulanır.

**Çalışma modu (Ayarlar)**
- **İzinli** (varsayılan): eskisi gibi, riskli her adım onayınızı bekler.
- **Tam otomatik:** sohbete yazdığınız iş onay beklemeden orkestratöre, oradan ekibe gider; sonuçlar toplanıp tek yanıt olarak sohbete döner.
- Silme, dışarıya yayınlama, ücretli işlemler ve sistem ayarları tam otomatikte de onay ister; her birini ayrı ayrı kapatabilirsiniz. Kimlik bilgisi dosyaları ve yönetici yetkisi isteyen komutlar her zaman onay ister. Mod değişiklikleri denetim kaydına yazılır.
- Onayladığınız ya da reddettiğiniz komutun sonucu artık onu isteyen ajana iletilir. Modeli olmayan ajana iş devredilmez.

**Yeni**
- Ajanlar: **Modeli toplu uygula**, bir sağlayıcı ve modeli tüm ya da seçili ajanlara kaydedip doğrular; sonuç ajan başına gösterilir.
- Sağlayıcı logoları (uygulamanın içinde gömülü) ve Agent Space logosu: kenar çubuğu, giriş ekranı, sekme simgesi, Windows, macOS ve Linux uygulama simgesi.
- Ofis: temas gölgeleri, çalışan ajanların odası aydınlanır, engelli ajan kırmızı uyarı verir, ajandan ajana devredilen iş ışıklı bir paket olarak uçar. Hepsi gerçek veriden gelir; "hareketi azalt" açıkken sahne sabittir.
- Paneller ve düğmeler daha derinlikli; durum renkleri bütün ekranlarda aynı.

**Hatalar**
- Uygulama arka arkaya açılınca birden fazla sunucu başlıyor ve her seferinde yeni sekme açılıyordu; artık tek sunucu ve tek sekme.
- Windows'ta arka plan komutları konsol penceresi açmaz.
- Kaynaktan çalıştırırken `scripts/start.sh` güncellemeden sonra eski arayüzü açıyordu; artık kaynak değiştiyse yeniden derler.
- Sunucu 8787 dışında bir portta elle başlatılınca canlı bağlantı kurulamıyordu.
- Riskli komut denetimi aynı işin başka yazılışlarını da tanır (`/bin/rm`, `bash -c "rm …"`, `git -C klasör push`, `git restore`, `git stash drop`); ajanlar uygulamanın kendi erişim anahtarını onaysız okuyamaz.
- Sağlayıcı hataları ve onay nedenleri Türkçe açıklanır; güncellemeden sonra açık kalan eski sekme boş sayfa yerine yeni sürümü yükler.
- Ofis sohbeti gelen sonucu görünür tutar; entegrasyon onayları doğru sayılır; İngilizce kalan görev durumları Türkçeleşti.

**Kaldırıldı**
- "Dosya değişikliği" bildirimi (`file.changed` olayı ve etkinlik satırı). Ajanların önerdiği değişikliklerin onayı ve denetim kaydı aynen sürüyor.

## [1.4.0] - 2026-12-23
Uçtan uca QA taramasında (16 ekran, gerçek tarayıcı) bulunan hatalar düzeltildi; `QA-tests/` altında 90 test görevlik bir QA kataloğu eklendi.

**Hatalar**
- Terminal: "Çalışma klasörü" listesi komut çalıştırma izni (seviye 3) olmayan klasörleri de öneriyordu, komut her seferinde 403 alıyordu. Artık yalnızca çalıştırılabilen klasörler listelenir; klasör yoksa "Çalıştır" devre dışı.
- Terminal: komut geçmişinde aşağı oka fazla basınca yukarı ok eski komutları getirmiyordu.
- Sunucudan gelen doğrulama hataları `⚠ [object Object]` olarak görünüyordu; artık okunur metin.
- Kullanım: bütçe alanları kaydetmeden önce denetlenir; dolar limiti 0 ile engelleme onay ister; Kaydet sırasında düğme kilitlenir.
- Token ekranı: reddedilen token için açıklayıcı mesaj; yalnızca boşluk girilince düğme açılmaz; geçersiz `#token=` parçaları adres çubuğunda kalmaz.
- Dosyalar: izinli klasörün en üstünde ".." gösterilmez; arama Enter ile çalışır, boş arama gönderilmez, sonuç yoksa "Eşleşme yok." yazar, klasör değişince eski sonuçlar temizlenir.
- Silme işlemleri onay ister: proje kaldırma, klasör iznini kaldırma (Ayarlar ve sunucular).
- İletişim: Enter ile gönderme, metin kırpılır, 4000 karakter sınırı, gönderirken düğme kilitlenir.
- Sunucular: port 1–65535 tam sayı olarak denetlenir; ~/.ssh/config'ten doldururken `root` kullanıcısı alınmaz.
- Entegrasyonlar: arama baştaki/sondaki boşlukları yok sayar ve Türkçe büyük/küçük harfi doğru eşler (İ/i); sonuç yoksa mesaj gösterir.
- Sistem Tanılama: bilinmeyen bir durum değeri ekranı çökertmez. İçerik Stüdyosu: istek hataları gösterilir, sayı alanları denetlenir.
- Arka uç hata mesajları ve kalan İngilizce arayüz metinleri Türkçeleştirildi.

**Erişilebilirlik**
- Tıklanabilir liste satırları (ajanlar, görevler, dosyalar, çalıştırmalar, içerik görevleri, sunucu keşfi) klavyeyle seçilebilir (Enter/Boşluk).
- Entegrasyon penceresi odağı içinde tutar ve arka sayfanın kaymasını kilitler; ajan paneli Escape ile kapanır.
- Hata kutuları ekran okuyuculara duyurulur (`role="alert"`); sekme ve seçim düğmeleri durumlarını bildirir (`aria-pressed`); yakınlaştırma düğmeleri ve etiketsiz alanlar adlandırıldı.

## [1.3.0] - 2026-12-23
- **Ofis uzayda süzülüyor:** binanın arkası artık uzay boşluğu. Yıldızlar binayla aynı piksel ölçeğinde çizilir (yakınlaştırınca onlar da büyür), uygulamanın iki ışığından (ekran camgöbeği, lamba sarısı) iki silik bulutsu ve uzakta küçük, halkalı bir gezegen var. Gökyüzü yalnızca boyut değişince bir kez çizilir; tek hareketi çok yavaş bir kayma ve "hareketi azalt" açıksa o da durur.
- Ofis tuvali binanın dışında saydam; ışık, toz ve vinyet yalnızca binanın üzerine düşer.

## [1.2.0] - 2026-12-23
- **Yeni görünüm, "mesai sonrası ofis":** sıcak kömür grisi zemin, eylemler için masa lambası sarısı, ajan etkinliği için ekran camgöbeği. Sayfa başlıkları ve oda adları ofisle aynı dili konuşan piksel yazı tipinde (Pixelify Sans); metinler Instrument Sans. İki yazı tipi de uygulamanın içinde gelir, internetten bir şey yüklenmez.
- **Okunur ofis:** boştaki ajanlar yalnızca durum ışığıyla görünür; ad, üzerine gelince, seçilince ya da ajanın söyleyecek bir şeyi olunca çıkar. Üst üste binen 14 etiket sorunu bitti.
- Panel istatistikleri tek bir tablo; cam efektleri, degrade düğmeler, büyük harfli etiketler ve kartların zıplaması kaldırıldı.
- **Telefon ve dar pencere:** 15 ekranın hiçbiri artık yana taşmıyor (Görevler, Terminal, İçerik Stüdyosu, Ayarlar, Sunucular, Projeler, İletişim düzeltildi).
- Entegrasyon penceresi: açılınca odak içine geçer, Escape kapatır, odak açan karta döner.
- Sohbet notlarında ajan adları artık her yerde Türkçe; adlar tek kaynaktan (arka uç) gelir.
- Açık bir sekmeye yeni erişim token'ı gelince sayfa onu okur; Ofis'ten çıkınca çizim döngüsü hata vermeden durur.

## [1.1.1] - 2026-12-20
- **Windows:** `.exe` çift tıklanınca açılmıyordu (`ValueError: Unable to configure formatter 'default'`). Konsolsuz uygulamada çıktı akışları yok; artık `~/.agent-space/desktop.log` dosyasına yazılıyor.
- Windows açılış testi uygulamayı artık çift tıklamadaki gibi konsolsuz başlatır; bu tür hatalar yayından önce yakalanır.

## [1.1.0] - 2026-12-20
- **Claude girişi kurulumsuz:** Anthropic'in resmi `ant` aracı (v2.22.0, Apache-2.0) artık altı masaüstü paketinin içinde gelir. Kullanıcı yalnızca **Claude ile giriş yap**'a basar; Homebrew, curl ya da başka bir kurulum gerekmez. Bilgisayarda kendi `ant`'ı varsa o kullanılır. İndirilen arşiv derlemede sabit SHA256 ile doğrulanır.
- Kaynaktan çalıştıran Windows kullanıcıları için `ant` kurulum talimatı eklendi.
- Açılış testi her pakette paketli `ant`'ın bulunup çalıştığını da doğrular.

## [1.0.0] - 2026-12-20
### Eklendi
- **Orkestratör öncelikli ofis sohbeti:** görev varsayılan olarak CEO / Orkestratöre gider; orkestratör işi bölüp projedeki ekibe `delegate_task` ile dağıtır (sistem talimatında ekip listesi). "Doğrudan uzman" moduna geçilebilir. Türü anlaşılamayan ya da birden çok departmanı ilgilendiren görevler her iki modda da orkestratöre düşer; artık "anlayamadım" diye reddedilmez.
- Sohbette klasör tanıma: "deneme klasörüne …" gibi bir ifade izin verilen klasörlerde (2 seviye) aranır; yoksa yazma izinli ilk klasörde oluşturulmak üzere önerilir. Onaylayınca tek adımda proje olarak eklenir, ajan + ekip atanır ve görev kuyruğa girer (`POST /api/dispatch/run`).
- Yönlendirici anahtar kelimeleri kelime başında eşleşir ("build" içindeki "ui" artık tasarım sayılmaz) ve programlama dilleri / "uygulama", "hesap makinesi", "bot", "site" gibi ifadeleri tanır.
- Altı platform paketi: macOS Apple Silicon + Intel, Windows x64 + ARM64, Linux x86_64 + ARM64; her biri kendi makinesinde derlenip açılış testinden geçer. Linux yükleyicisi mimarisini bilir ve yanlış dosyada açık bir mesajla durur.
- **Claude hesabıyla anahtarsız giriş:** Ayarlar › AI Sağlayıcıları'nda "Claude ile giriş yap" düğmesi Anthropic'in resmi `ant` CLI'ı ile tarayıcıda oturum açar (`ant auth login`). Agent Space şifre ya da kalıcı anahtar görmez/saklamaz; her çağrıda kısa ömürlü erişim token'ını CLI'dan alır (`Authorization: Bearer`). Claude Code ön ayarı artık API anahtarı aktarmaz; kullanıcının Claude Code'daki kendi oturumunu kullanır.
- **Entegrasyonlar ekranı** (16 bağlantı): Slack, Discord, Microsoft Teams, Telegram, ntfy, e-posta (SMTP), GitHub, GitLab, Linear, Jira, Notion, Tavily ve Brave web araması, web sayfası okuyucu, giden webhook (n8n/Zapier/Make) ve gelen webhook görev tetikleyicisi. Anahtarlar şifreli kasada, yalnızca maskeli gösterilir; her "test" gerçek bir çağrıdır.
- Ajan erişim politikası (entegrasyon başına): **Onayla** (varsayılan: okuma serbest, dışarıya gönderen her işlem Onaylar ekranında bekler), **Otomatik**, **Kapalı**. Onaylanan işlemin sonucu ajana mesaj olarak döner.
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
