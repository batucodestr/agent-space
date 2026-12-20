# Lisans seçenekleri (karar sizin)

Depoda şu an LICENSE dosyası **yok**. Lisans olmayan kod, varsayılan olarak "tüm hakları saklıdır" demektir: kimse yasal olarak kullanamaz, değiştiremez, dağıtamaz. Halka açık dağıtımdan önce bir lisans gerekir.

| Lisans | Ne sağlar | Sonuç |
|---|---|---|
| MIT / Apache-2.0 | Herkes ticari dahil kullanabilir, kapalı kaynak türev yapabilir. Apache-2.0 ayrıca patent hakkı verir. | En geniş benimsenme; başkası kodu alıp kapalı ürün yapabilir. |
| AGPL-3.0 | Ağ üzerinden sunulan türevler de kaynağı açmak zorunda. | Kapalı SaaS kopyalarını caydırır; bazı şirketler kullanmaz. Bu depo AGPL kodu (clawd-on-desk) kasıtlı olarak kullanmıyor, AGPL seçmek buna engel değil. |
| GPL-3.0 | Dağıtılan türevler kaynağı açmak zorunda, SaaS boşluğu var. | Orta yol. |
| Kaynak erişimli / ticari (ör. BSL, kendi lisansınız) | Kullanımı siz belirlersiniz. | Hukuki danışmanlık önerilir; "açık kaynak" sayılmaz. |

Bağımlılık uyumu: kullanılan kütüphaneler (FastAPI, SQLAlchemy, React, vb.) izin verici lisanslıdır; yukarıdakilerin hiçbiri bunlarla çakışmaz. Bu bir hukuki tavsiye değildir.
