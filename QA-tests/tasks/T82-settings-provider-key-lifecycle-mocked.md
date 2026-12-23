# T82-settings-provider-key-lifecycle-mocked: Save, test, choose a model and delete an AI-provider key (fully mocked, fake keys only)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `settings`, reached through the sidebar button `Ayarlar`) |
| Source | `apps/frontend/src/ui/AIProviders.tsx` (`ProviderCard` lines 103-138, `FirstRunBanner` lines 19-29) |
| Flow | Save, test, choose model and delete a provider key, with every `/api/ai-providers*` call answered by `page.route` mocks |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes in the UI (`Anahtarı sil` confirm), but **no real write**: every PUT/POST/DELETE is mocked in the runner's context |
| Estimated steps | 52 |

## Preconditions
- App running at `http://localhost:8799`.
- Sign in through the token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). Lands on Office. Reach this view with `getByRole('button', { name: 'Ayarlar', exact: true })`. A reload returns to Office.
- The runner uses its own isolated browser context; mocks exist only there.
- **Safety (STRICT):** a real key is never typed, saved, tested or deleted. Install the mock below **before** the first navigation (before opening the token URL) and keep it for the whole task. Any non-GET to `/api/ai-providers*` that the mock does not explicitly handle is aborted and counted in `hits.unmocked`; it must stay `0`. Before accepting any `Anahtarı sil` confirm, assert that the mock handled the previous PUT for that card (`log` contains it); if not, dismiss and record **BLOCKED (mock not active)**. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, `Erişim token'ını yenile`, `Claude ile giriş yap`.
- **Stateful mock** (one handler on `**/api/ai-providers**`), with `state.openai = { has_key: false, masked_key: null, verified: false, last_error: null, default_model: null, last_tested: null }` and switches `mode.test`, `mode.save`, `mode.models`, `mode.delete`, `mode.delay`:
  - `GET /api/ai-providers` → `route.fetch()` the real list, replace the `openai` entry's fields with `state.openai`, fulfill.
  - `PUT /api/ai-providers/openai` → append `{ method, url, body }` to `log`. If `mode.save === 'fail'` fulfill 400 `{ detail: "qa mocked: key rejected" }`. Else if body has `api_key`: set `has_key: true`, `masked_key: "sk-t…0000"`, `verified: false`, `last_error: null`; if body has `default_model`: set it. Fulfill 200 with `{ id: "openai", ...state.openai }`.
  - `POST /api/ai-providers/openai/test` → log; wait `mode.delay` ms (default 1000); `mode.test === 'ok'` → set `verified: true`, `last_error: null`, fulfill `{ verified: true, models: 3, last_error: null }`; `mode.test === 'fail'` → set `verified: false`, `last_error: "qa mocked: invalid api key"`, fulfill `{ verified: false, models: 0, last_error: "qa mocked: invalid api key" }`.
  - `GET /api/ai-providers/openai/models` → `mode.models === 'ok'` → `[{id:"qa-model-a",name:"A"},{id:"qa-model-b",name:"B"},{id:"qa-model-c",name:"C"}]`; `mode.models === 'fail'` → 502 `{ detail: "qa mocked models failure" }`.
  - `DELETE /api/ai-providers/openai` → log; reset `state.openai` to the initial values; fulfill `{ ok: true, agents_cleared: mode.delete }` (number, default `2`).
  - Any other GET → `route.fallback()`; any other non-GET → `hits.unmocked++`, `route.abort()`.

## Test data
- `runId` = short unique id (≤ 8 chars).
- `fakeKey = "sk-test-FAKE-{runId}-0000"`
- `paddedFakeKey = "  sk-test-FAKE-{runId}-0001  "`
- `replacementKey = "sk-test-FAKE-{runId}-0002"`
- `chosenModel = "qa-model-b"`
- `legacyModel = "qa-legacy-model"`
- Confirm text (exact): `OpenAI anahtarı silinsin mi? Bu sağlayıcıyı kullanan ajanların yapılandırması da temizlenir ve çevrimdışı olurlar.`

## Steps

### TC-01: Happy path — Save a fake OpenAI key, test it, choose a default model
1. Install the mock (Preconditions) with `mode = { test: 'ok', save: 'ok', models: 'ok', delete: 2, delay: 1000 }`. Sign in through the token gate.
2. On Office, if the first-run banner is visible, note it (expected when no real key exists). Click sidebar `Ayarlar`.
3. Assert: OpenAI card shows `● Anahtar yok`; `Bağlantıyı test et`, `OpenAI varsayılan model`, `Anahtarı sil` are disabled.
4. Fill `OpenAI API anahtarı` = `fakeKey`. Click `Göster` (so the reset in step 6 is observable).
5. Click **`Kaydet`**.
6. Assert: `log` has exactly one PUT to `/api/ai-providers/openai` with body `{ "api_key": "sk-test-FAKE-{runId}-0000" }`; then:
   - green note `Anahtar şifreli kaydedildi. Şimdi bağlantıyı test edin.` (color `var(--ok)`),
   - textbox is empty, back to `type=password`, `Göster` shows `aria-pressed=false`,
   - placeholder is now `Yeni anahtar (değiştirmek için)`,
   - status `● Test edilmedi` (color `var(--warn)`), masked key `sk-t…0000` visible in monospace,
   - `Bağlantıyı test et` and `Anahtarı sil` enabled; `OpenAI varsayılan model` still disabled with `Önce bağlantıyı test edin`.
7. Click **`Bağlantıyı test et`**. During the 1 s mock delay assert: the button reads `Test ediliyor…` and is disabled; `Kaydet` and `Anahtarı sil` are disabled (busy).
8. Assert after the response: note `Bağlantı başarılı: 3 model erişilebilir.`; status `● Bağlı ✔` (color `var(--ok)`); button label back to `Bağlantıyı test et`; `OpenAI varsayılan model` enabled, placeholder option `Varsayılan model seçin`, options `qa-model-a`, `qa-model-b`, `qa-model-c`.
9. Select `chosenModel`. Assert: one PUT with body `{ "default_model": "qa-model-b" }`; select shows `qa-model-b`; no `⚠` box.
10. Click sidebar `Ofis`. Assert: the first-run banner is **not** shown (a provider now has a key in the mocked list). Click `Ayarlar`.
11. Assert (persistence through the mock): status `● Bağlı ✔`, masked key `sk-t…0000`, model select value `qa-model-b`.
12. Take screenshot `T82-{runId}-connected.png`.

### TC-02: Form validation — `provider-key-openai` (server-side errors, mocked)
| Case | Setup | Action | Expected |
|---|---|---|---|
| Save rejected | `mode.save = 'fail'` | fill `fakeKey`, click `Kaydet` | `⚠ qa mocked: key rejected` in the card; textbox keeps `fakeKey`; no success note; status unchanged |
| Whitespace-padded key | `mode.save = 'ok'` | fill `paddedFakeKey`, click `Kaydet` | PUT body `api_key` equals `paddedFakeKey` **as typed** (the UI does not trim; record as observation); note `Anahtar şifreli kaydedildi. Şimdi bağlantıyı test edin.` |
| Test fails | `mode.test = 'fail'` | click `Bağlantıyı test et` | `⚠ qa mocked: invalid api key`; status `● Hata` (color `var(--err)`); model select disabled with `Önce bağlantıyı test edin` |
| Last error after remount | after "Test fails" | `Ofis` → `Ayarlar` | line `Son test: qa mocked: invalid api key` (color `var(--err)`), no `⚠` box |
| Error clears on next action | after "Test fails" | `mode.test = 'ok'`, click `Bağlantıyı test et` | `⚠` box gone; note `Bağlantı başarılı: 3 model erişilebilir.` |
| Replace key | key saved | fill `replacementKey`, click `Kaydet` | PUT body `{ "api_key": "sk-test-FAKE-{runId}-0002" }`; status `● Test edilmedi` |

### TC-03: Destructive — `Anahtarı sil` (confirm cancel + confirm proceed, mocked)
1. Precondition: state has a key (after TC-01/TC-02). Assert `log` contains a mocked PUT for `openai`.
2. Register `page.once('dialog', d => { msg = d.message(); type = d.type(); d.dismiss(); })`. Click **`Anahtarı sil`**.
3. Assert: `type === 'confirm'`, `msg` equals the confirm text from `Test data`; **no** DELETE in `log`; status and masked key unchanged; no note.
4. Register `page.once('dialog', d => d.accept())` (only allowed because the DELETE is mocked). Click **`Anahtarı sil`**.
5. Assert: one DELETE `/api/ai-providers/openai` in `log`; note `Anahtar silindi, 2 ajanın yapılandırması temizlendi.`; status `● Anahtar yok`; masked key gone; placeholder `API anahtarınızı yapıştırın`; `Bağlantıyı test et`, model select (`Önce bağlantıyı test edin`) and `Anahtarı sil` disabled.
6. Save `fakeKey` again (mocked), set `mode.delete = 0`, repeat step 4. Assert: note is exactly `Anahtar silindi.`
7. Take screenshot `T82-{runId}-deleted.png`.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kaydet` | click with `fakeKey` | mocked PUT `{api_key}`, note, field reset |
| `Bağlantıyı test et` | click | label `Test ediliyor…` while busy, then success note / `⚠` error |
| `OpenAI varsayılan model` | select `qa-model-b` | mocked PUT `{default_model}` |
| `Anahtarı sil` | click → dismiss confirm | no DELETE, no state change |
| `Anahtarı sil` | click → accept confirm (mocked) | mocked DELETE, note `Anahtar silindi, 2 ajanın yapılandırması temizlendi.` |

### TC-05: Negative & edge cases
- Stale default model: set `state.openai = { has_key: true, masked_key: "sk-t…0000", verified: true, last_error: null, default_model: legacyModel }`, remount. Assert: `OpenAI varsayılan model` has an extra option `qa-legacy-model` and it is selected, followed by `qa-model-a`..`qa-model-c`.
- Models endpoint fails while verified: `mode.models = 'fail'`, remount. Assert: select disabled, placeholder `Modeller yükleniyor…`, no `⚠` box (the mount path swallows the error), no console error.
- Model change error: make the PUT for `default_model` return 400 `{ detail: "qa mocked: unknown model" }`. Select `qa-model-c`. Assert: `⚠ qa mocked: unknown model` in the card.
- Only the OpenAI card changes: during all TCs the `Google Gemini`, `Anthropic Claude`, `OpenRouter` cards stay `● Anahtar yok`.
- End of task: `hits.unmocked === 0`; unroute; remount Settings; assert the live OpenAI card shows `● Anahtar yok` (the real backend was never changed).

## Assertions
- [ ] Save sends `PUT /api/ai-providers/openai {api_key}`; success note `Anahtar şifreli kaydedildi. Şimdi bağlantıyı test edin.`; field resets to empty password input.
- [ ] Status chip walks `Anahtar yok` → `Test edilmedi` → `Bağlı ✔` / `Hata` → `Anahtar yok`.
- [ ] Test success note `Bağlantı başarılı: 3 model erişilebilir.` and model select enabled with mocked models.
- [ ] Model choice sends `PUT {default_model}`.
- [ ] Delete confirm text matches exactly; dismiss sends nothing; accept (mocked) shows `Anahtar silindi[, N ajanın yapılandırması temizlendi].`
- [ ] First-run banner hidden on Office while a (mocked) key exists.
- [ ] `hits.unmocked === 0`; the live backend still has no OpenAI key at the end.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the deliberately mocked 400/502 responses.

## Screenshots required
- `T82-{runId}-saved.png` — after save (`Test edilmedi`, masked key)
- `T82-{runId}-connected.png` — after test success and model choice
- `T82-{runId}-test-error.png` — `● Hata` with `⚠` box
- `T82-{runId}-deleted.png` — after mocked delete

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND no unmocked provider write reached the backend.
