# Üçüncü taraf bildirimleri

## Kod ve tasarım referansları
- Hermes-Virtual-Office3D (MIT, Copyright (c) 2026 Luke The Dev): yalnızca tasarım referansı; kaynak dosya kopyalanmadı.
- clawd-on-desk (AGPL-3.0): kod kullanılmadı, yalnızca fikir olarak incelendi.
- Ofis grafikleri ve karakterler bu depoda Canvas ile prosedürel olarak üretilen özgün koddur; harici sprite/görsel varlığı yoktur.

## Sağlayıcı logoları
Google Gemini, Anthropic, Claude, OpenRouter, Ollama ve LM Studio işaretleri [Simple Icons](https://simpleicons.org) 16.42.0 paketinden alınmıştır (dosyalar CC0 1.0) ve uygulamanın içine gömülüdür; çalışırken internetten hiçbir logo çekilmez. Dosyalar: `apps/frontend/src/assets/providers/`.
- CC0 yalnızca çizim dosyasını kapsar. Adlar ve logolar sahiplerinin ticari markasıdır; burada sadece hangi sağlayıcının kullanıldığını göstermek için yer alır, bir ortaklık ya da onay anlamına gelmez.
- **OpenAI:** Simple Icons'ta yer almadığı ve kullanım izni doğrulanamadığı için logo konmadı; yerine "AI" harfleri gösterilir. "OpenAI uyumlu" sunucular "API", harici CLI ">_" harf yedeğini kullanır.

Agent Space logosu (`apps/frontend/public/logo.svg` ve ondan üretilen simgeler) projenin kendi varlığıdır.

## Çalışma zamanı bağımlılıkları (paketli sürüme gömülür)
| Paket | Lisans |
|---|---|
| FastAPI, Starlette, Pydantic, Uvicorn, httpx, SQLAlchemy | MIT / BSD-3-Clause |
| cryptography | Apache-2.0 veya BSD-3-Clause |
| asyncssh | EPL-2.0 veya GPL-2.0-or-later (EPL-2.0 altında kullanılır) |
| psutil | BSD-3-Clause |
| Instrument Sans, Pixelify Sans (Fontsource üzerinden, uygulamanın içinde) | SIL Open Font License 1.1 |
| ant CLI (Anthropic, github.com/anthropics/anthropic-cli), Claude hesabıyla giriş için | Apache-2.0 (lisans metinleri paketin `ant/` klasöründe) |
| keyring, jaraco.* | MIT |
| secretstorage, jeepney (Linux) | BSD-3-Clause / MIT |
| CPython (paketli sürüm) | PSF License |
| PyInstaller önyükleyicisi | GPL-2.0 + önyükleyici istisnası (paketlenen uygulamanın lisansını etkilemez) |
| React, React DOM, Zustand | MIT |
| psycopg (yalnızca kaynak kurulumunda PostgreSQL için; masaüstü paketinde yok) | LGPL-3.0 |

Paketlere dahil olmayan, kullanıcının kendisinin kurduğu araçlar: FFmpeg (LGPL/GPL, derlemeye göre), Piper TTS (MIT) ve ses modelleri (her modelin kendi lisansı vardır; bazıları ticari kullanıma kapalıdır. Agent Space hiçbir ses modelini varsayılan olarak indirmez).

Sürüm başına kesin liste için: `pip-licenses` (backend) ve `pnpm licenses list --prod` (frontend).
