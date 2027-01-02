# Üçüncü taraf bildirimleri

## Kod ve tasarım referansları
- Hermes-Virtual-Office3D (MIT, Copyright (c) 2026 Luke The Dev): yalnızca tasarım referansı; kaynak dosya kopyalanmadı.
- clawd-on-desk (AGPL-3.0): kod kullanılmadı, yalnızca fikir olarak incelendi.
- **agent-office-3d** (MIT, Copyright (c) 2026 Vitor Menoli, https://github.com/vitormenoli/agent-office-3d): 3D ofisin kaynağı. Kod uyarlanarak `apps/frontend/src/office3d/` klasörüne alındı; lisans metni aynı klasördeki `LICENSE` dosyasındadır. Genel görünümün renkleri de ondan uyarlandı.
- **AI Otomasyon** (https://github.com/tuncer-byte/ai-agent-otomasyon-frontend ve `-backend`): akış düzenleyici ve tasarım menüsü fikri. Kod kopyalanmadı, sıfırdan yazıldı.
- agent-office (MIT, Thunderunruly) ve multica-3d (MIT, Copyright (c) 2026 Gabriel Salles and contributors): görsel ve teknik fikir için incelendi, kod ya da varlık alınmadı.
- my-virtual-office (AGPL-3.0): yalnızca fikir olarak incelendi; lisansı bu projeyle bağdaşmadığı için hiçbir kod alınmadı.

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
| Space Grotesk, JetBrains Mono (Fontsource üzerinden, uygulamanın içinde) | SIL Open Font License 1.1 |
| ant CLI (Anthropic, github.com/anthropics/anthropic-cli), Claude hesabıyla giriş için | Apache-2.0 (lisans metinleri paketin `ant/` klasöründe) |
| keyring, jaraco.* | MIT |
| secretstorage, jeepney (Linux) | BSD-3-Clause / MIT |
| CPython (paketli sürüm) | PSF License |
| PyInstaller önyükleyicisi | GPL-2.0 + önyükleyici istisnası (paketlenen uygulamanın lisansını etkilemez) |
| React, React DOM, Zustand, React Flow (@xyflow/react) | MIT |
| three, three-stdlib, React Three Fiber, drei, @react-three/postprocessing | MIT |
| postprocessing | Zlib |
| youtube-transcript-api | MIT |
| defusedxml | PSF License |
| Remotion (remotion, @remotion/player, @remotion/renderer; kaynak kurulumunda ayrıca @remotion/bundler) | Remotion License (aşağıya bakın) |
| MP4 çizim kodunun içindekiler: @remotion/streaming, @remotion/licensing, ws, execa, cross-spawn, get-stream, is-stream, merge-stream, mimic-fn, npm-run-path, onetime, path-key, shebang-command, shebang-regex, strip-final-newline | MIT |
| human-signals | Apache-2.0 |
| source-map | BSD-3-Clause |
| isexe, which, signal-exit | ISC |
| psycopg (yalnızca kaynak kurulumunda PostgreSQL için; masaüstü paketinde yok) | LGPL-3.0 |

### Remotion
Montaj penceresi [Remotion](https://www.remotion.dev) kullanır. Remotion MIT lisanslı değildir: bireyler, en çok 3 çalışanı olan kâr amaçlı şirketler ve kâr amacı gütmeyen kurumlar ücretsiz kullanabilir; diğerlerinin [şirket lisansı](https://www.remotion.dev/docs/license) alması gerekir. Agent Space'in MIT lisansı Remotion'ı kapsamaz. Koşulların tamamı: https://github.com/remotion-dev/remotion/blob/main/LICENSE.md

### İlk MP4 çıktısında indirilen video motoru
Bu iki dosya paketin içinde **değildir**. Kullanıcı düğmeye basınca yayıncısından doğrudan onun bilgisayarına iner; adresler ve özetler `apps/backend/app/studio_engine.py` dosyasında sabittir.
- **Node.js** (nodejs.org): MIT ve içerdiği bileşenlerin lisansları; metin programın yanına `LICENSE-node` adıyla konur.
- **Remotion compositor** (npmjs.org, `@remotion/compositor-*`): Remotion License. İçindeki FFmpeg derlemesi GPL-2.0-or-later koşullarını bildirir ve FDK-AAC içerir; bu birleşim yeniden dağıtılamadığı için Agent Space onu paketlemez.

Paketlere dahil olmayan, kullanıcının kendisinin kurduğu araçlar: FFmpeg (LGPL/GPL, derlemeye göre), Piper TTS (MIT) ve ses modelleri (her modelin kendi lisansı vardır; bazıları ticari kullanıma kapalıdır. Agent Space hiçbir ses modelini varsayılan olarak indirmez).

Sürüm başına kesin liste için: `pip-licenses` (backend) ve `pnpm licenses list --prod` (frontend).
