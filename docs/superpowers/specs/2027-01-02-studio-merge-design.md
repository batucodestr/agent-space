# Birleşik stüdyo: Akışlar + Tasarım (Montaj, Fotoğraf)

Durum: kullanıcı 2027-01-02'de sohbette onayladı.

**Niyet.** AI Otomasyon'un akış editörü ile Agent Space tek uygulama olsun; içerik üretimi başka programa geçmeden bitsin.

**Hedefler**
- Menü > Üretim altında iki ekran: **Akışlar** ve **Tasarım** (sekmeler: Montaj | Fotoğraf | Yan yana).
- Akışlar: düğümler kayıtlı AI anahtarlarını kullanır, her düğümün çıktısı sonrakine geçer, çalışmayan düğüm gösterilmez.
- Montaj: Remotion canlı önizleme; çok katmanlı zaman çizelgesi; video, görsel, ses, yazı; kes, böl, taşı, geçiş, hız; MP4.
- Fotoğraf: katman, karışım modu, seçim, maske, kırpma, fırça, silgi, klon, yazı, şekil, renk ayarı, filtre, geri alma; PNG/JPG/WebP.
- Ortak medya: fotoğraf montaja, video karesi fotoğrafa geçer; İçerik Stüdyosu'nun onaylı dosyaları ikisinde de açılır.

**Hedef değil.** PSD, yapay zekâ ile dolgu, DMG/Windows paketinde MP4 çıktısı, AI Otomasyon klasörünü değiştirmek.

**Kısıtlar.** Her şey yerel; anahtarlar yalnız kasada; 127.0.0.1 + token kuralı sürer; Remotion bireyler ve 3 çalışana kadar şirketler için ücretsiz, üstü lisans ister. MP4 çıktısı Node.js ve kurulu Chrome ister; Chrome indirilmez.

**Yaklaşımlar.** (1) Agent Space ana uygulama, editör içine taşınır: tek giriş, tek kasa — **seçilen**. (2) İki uygulama yan yana: hızlı ama iki sunucu, iki ayar.

**Kararlarım**
- AI Otomasyon kodu kopyalanmaz (lisans dosyası yok); davranış Agent Space'in yapısında yeniden yazılır, kaynak belirtilir.
- Medya `<img>/<video>` ile açılabilsin diye kimliğe özel HMAC imzalı adresle sunulur; erişim token'ı URL'ye konmaz. SVG kabul edilmez.
- Web arama, kullanıcının Tavily/Brave entegrasyonunu kullanır. YouTube düğümü altyazı okur.
- Ön izleme ve MP4 aynı Remotion bileşenini kullanır.
