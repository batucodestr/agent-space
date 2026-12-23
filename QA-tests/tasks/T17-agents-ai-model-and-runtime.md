# T17-agents-ai-model-and-runtime: AI model and advanced runtime forms — states, constraints and state carry-over (no paid calls)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view = `agents`, reached via sidebar **Ajanlar**) |
| Source | `apps/frontend/src/ui/Agents.tsx` (component `Detail`: AI model card, "Gelişmiş" runtime card) |
| Flow | Configure the AI model (provider/model/temperature/max tokens/system prompt) and an advanced runtime (openai_compat / anthropic / cli) |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799` (`<devUrl>`).
- anonymous token holder: token comes from the `QA_TOKEN` environment variable. Never write a literal token anywhere.
- The runner uses its **own isolated browser context**; never share a browser with another runner.
- No AI provider has a key in this instance (every `AI sağlayıcısı` option is disabled). If a provider DOES have a key, still never click `Kaydet ve doğrula`.
- Target agents: seeded `Araştırmacı` and `Tasarımcı` (both S1, offline, no runtime). Not used by other Ajanlar tasks.
- **Paid-call safety (hard rule):** NEVER click `Kaydet ve doğrula` or `Doğrula (gerçek çağrı)` — both make real, billable provider calls. `Ortamı kaydet` is only clicked while a network route for `PUT **/api/agents/*/runtime` is active and fulfilling a mock (TC-04); without interception do not click it. Never type a real API key; only the dummy value below.
- Also never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `AI sağlayıcısı ekle`. Do not change `Yetki seviyesi`.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `agentX = "Araştırmacı"`, `agentY = "Tasarımcı"`
- `temperatureValid = "0.7"`, `temperatureTooHigh = "5"`, `temperatureNegative = "-1"`, `temperatureStepOff = "0.75"`
- `maxTokensValid = "1024"`, `maxTokensZero = "0"`, `maxTokensNegative = "-5"`, `maxTokensText = "abc"`
- `systemPrompt = "QA: kod yazar ve test eder (kaydedilmeyecek)."`
- `rtModel = "qa-model-x"`
- `rtBaseUrl = "http://qa.invalid/v1"`, `rtBaseUrlBad = "not-a-url"`
- `rtApiKey = "qa-dummy-key-not-real"`
- `rtArgv = "/yol/qa-ajan --headless"`
- Mocked runtime save (TC-04): `PUT **/api/agents/*/runtime` -> 200 `{"provider": "openai_compat", "verified": false, "has_secret": true, "config": {"model": "qa-model-x", "base_url": "http://qa.invalid/v1"}, "last_error": null}`; error variant -> 400 `{"detail": "QA zorunlu hata"}`

## Steps

### TC-01: Happy path — AI model card state with no keyed provider
1. Open `startUrl` in a fresh isolated context. Assert h1 `Ofis`. Click sidebar `Ajanlar` (exact name). Click card `Araştırmacı`.
2. Assert: card `AI modeli (kendi sağlayıcı anahtarınızla)` shows `Bu ajan için sağlayıcı seçilmedi: ajan çevrimdışı kalır.`
3. Assert: warning `Önce Ayarlar › AI Sağlayıcıları bölümünden Claude hesabınızla giriş yapın ya da kendi API anahtarınızı ekleyin. Geliştiricinin anahtarları kullanılmaz.` is visible.
4. Assert: select `AI sağlayıcısı` shows `Sağlayıcı seçin`; its options `OpenAI (anahtar yok)`, `Google Gemini (anahtar yok)`, `Anthropic Claude (anahtar yok)`, `OpenRouter (anahtar yok)`, `Claude hesabıyla giriş (anahtarsız) (giriş yapılmadı)` are all disabled.
5. Assert: select `Model` is disabled and shows `Önce sağlayıcı seçin`.
6. Fill `Sıcaklık` = `temperatureValid`, `En fazla çıktı token` = `maxTokensValid`, `Sistem istemi` = `systemPrompt`.
7. Assert: `Kaydet ve doğrula` is disabled (no provider/model). Do NOT click it. Assert hint `Çağrılar sağlayıcı hesabınıza yazılır; limitlerinizi aşabilirsiniz. Model değiştirmek için yeni model seçip tekrar kaydedin.` is visible.
8. Assert: no request to `PUT /api/agents/*/ai` or `POST /api/agents/*/runtime/check` was sent.

### TC-02: Field validation — AI model numeric inputs (**known defect KD-AG-03**)
For each value, fill the field, then read `input.validity` and look for any visible error.

| Field | Empty value error | Pattern violation | Range overflow / underflow |
|---|---|---|---|
| `Sıcaklık` (min 0, max 2, step 0.1) | `""` -> valid, no message (optional; sent as `null`) | `temperatureStepOff` `0.75` -> `validity.stepMismatch = true`, no visible message | `temperatureTooHigh` `5` -> `rangeOverflow = true`; `temperatureNegative` `-1` -> `rangeUnderflow = true`; no visible message |
| `En fazla çıktı token` (min 1) | `""` -> valid, no message (sent as `null`) | `maxTokensText` `abc` -> field stays empty (number input rejects text) | `maxTokensZero` `0`, `maxTokensNegative` `-5` -> `rangeUnderflow = true`; no visible message |

Known defect KD-AG-03:
- Expected behaviour: out-of-range values (`5`, `-1`, `0`, `-5`) show a visible error next to the field and block `Kaydet ve doğrula`.
- Currently observed: the native `min`/`max`/`step` constraints are flagged in `validity` only; no message is rendered and no JS check exists (there is no `<form>`), so the out-of-range number would be sent in `PUT /api/agents/<id>/ai` once a provider is selected (source-derived; not executed because the save makes a paid call).
- Record as FAIL (known defect KD-AG-03) with a screenshot of `Sıcaklık = 5` showing no error. Report to the GitHub issue tracker if not filed.

### TC-03: Advanced runtime — provider switching (no save)
1. In card `Gelişmiş: özel çalışma ortamı (Ollama, LM Studio, CLI…)` assert status `ayarlanmamış: ajan çevrimdışı kalır`.
2. Assert: `Sağlayıcı` = `OpenAI uyumlu (OpenAI, Ollama, LM Studio…)`; inputs with placeholders `model adı`, `adres, ör. http://localhost:11434/v1`, `API anahtarı` (type `password`, `autocomplete=off`) are visible.
3. Assert: `Doğrula (gerçek çağrı)` is disabled (no runtime provider). Do NOT click it.
4. Select `Anthropic API`. Assert: address placeholder changes to `adres (varsayılan api.anthropic.com)`; model and API key inputs stay visible.
5. Select `Harici CLI (Claude Code, Hermes, OpenClaw…)`. Assert: model/address/key inputs disappear; select `Hazır ayar` appears with `özel komut` selected and an option `claude_code` (possibly suffixed ` (bu makinede kurulu değil)`); a monospace input with placeholder `komut, ör. /yol/ajan --headless` is visible; warning `Harici bir CLI dosyaları kendi araçlarıyla değiştirir: Agent Space yalnızca çalışma klasörünü sınırlar (seviye 3 gerekir), yaptığı düzenlemeleri inceleyemez.` is visible.
6. Fill the argv input with `rtArgv`. Select `Hazır ayar` = `claude_code`. Assert: argv input is hidden. Select `özel komut`. Assert: argv input is back and still contains `rtArgv`.
7. Select `OpenAI uyumlu (OpenAI, Ollama, LM Studio…)`. Fill `model adı` = `rtModel`, address = `rtBaseUrlBad`, `API anahtarı` = `rtApiKey`. Assert: no client-side error appears for `not-a-url` (no validation exists; record as observation). Assert the key field is masked.
8. A11y observation: assert `model adı`, address, `API anahtarı` and argv inputs have no accessible name other than the placeholder (no aria-label / label). Record as FAIL-minor (KD-AG-06, a11y).

### TC-04: Runtime save result handling (mocked only — nothing reaches the server)
1. Register a route for `PUT **/api/agents/*/runtime` fulfilling the 400 error variant. Confirm it is active before clicking anything (`Ortamı kaydet` only sends this PUT; it does not call `runtime/check`). If interception is unavailable, SKIP this TC.
2. With `OpenAI uyumlu`, `rtModel`, `rtBaseUrl`, `rtApiKey` filled, click **`Ortamı kaydet`**.
3. Assert: request body is `{"provider": "openai_compat", "model": "qa-model-x", "base_url": "http://qa.invalid/v1", "api_key": "qa-dummy-key-not-real"}`; `⚠ QA zorunlu hata` renders in the `Görev çalıştır` card; the key field keeps its value.
4. Swap the route to the 200 mock body. Click `Ortamı kaydet` again.
5. Assert: runtime status reads exactly `openai_compat · DOĞRULANMADI · anahtar saklı (gizli)`; the `API anahtarı` field is cleared and its placeholder becomes `API anahtarı (saklı olanı korumak için boş bırakın)`; the error box is gone; `Doğrula (gerçek çağrı)` is now enabled — do NOT click it.
6. Remove the route. Reload the page (this discards the mocked state; the real agent still has no runtime). Click `Ajanlar`, click `Araştırmacı`. Assert: runtime status is `ayarlanmamış: ajan çevrimdışı kalır` (proves nothing was saved).

### TC-05: Negative & edge cases — **known defect KD-AG-04 (form state carries over between agents)**
1. Reload, click `Ajanlar`, click `Araştırmacı`.
2. Fill `Sıcaklık` = `temperatureValid`, `En fazla çıktı token` = `maxTokensValid`, `Sistem istemi` = `systemPrompt`; in the runtime card select `Anthropic API`, fill `model adı` = `rtModel`, address = `rtBaseUrl`, `API anahtarı` = `rtApiKey`.
3. Without saving, click the card `Tasarımcı`. Assert header shows `Tasarımcı`.
4. Expected behaviour: every AI and runtime field resets for the newly selected agent: `Sıcaklık` and `En fazla çıktı token` empty, `Sistem istemi` = Tasarımcı's own instructions, runtime `Sağlayıcı` = `OpenAI uyumlu (OpenAI, Ollama, LM Studio…)`, `model adı` / address / `API anahtarı` empty.
5. Currently observed / source-derived (known defect KD-AG-04): `Sistem istemi` resets correctly, but `Sıcaklık` = `0.7`, `En fazla çıktı token` = `1024`, runtime `Sağlayıcı` = `Anthropic API`, `model adı` = `qa-model-x`, address = `http://qa.invalid/v1` and the API key from `Araştırmacı` remain filled for `Tasarımcı` (the `Detail` component is not re-keyed per agent; runtime fields are only overwritten when the new agent already has a runtime provider). Clicking `Ortamı kaydet` here would save the other agent's settings, including the key, onto `Tasarımcı`. Do NOT click it.
6. Record each field's observed value. Any carried-over field = FAIL (known defect KD-AG-04). Report to the GitHub issue tracker if not filed.
7. Cleanup: reload the page (clears local state). Click `Ajanlar`, click `Tasarımcı` and `Araştırmacı`; assert both runtime status lines read `ayarlanmamış: ajan çevrimdışı kalır` and both AI status lines read `Bu ajan için sağlayıcı seçilmedi: ajan çevrimdışı kalır.`

## Assertions
- [ ] With no keyed provider: all `AI sağlayıcısı` options disabled, warning visible, `Model` disabled with `Önce sağlayıcı seçin`, `Kaydet ve doğrula` disabled.
- [ ] KD-AG-03 recorded: out-of-range `Sıcaklık`/`En fazla çıktı token` values show no visible error.
- [ ] `Anthropic API` changes the address placeholder to `adres (varsayılan api.anthropic.com)`.
- [ ] `Harici CLI` shows `Hazır ayar`, argv input and CLI warning; a preset hides argv.
- [ ] `Doğrula (gerçek çağrı)` disabled while the agent has no runtime provider.
- [ ] Mocked runtime save: error renders `⚠ QA zorunlu hata`; success clears the key field and updates the status line.
- [ ] KD-AG-04 recorded: AI/runtime fields carry over from one agent to another.
- [ ] No `PUT /api/agents/*/ai`, no `POST /api/agents/*/runtime/check`, and no un-mocked `PUT /api/agents/*/runtime` reached the server.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the mocked 400.

## Screenshots required
- AI model card with disabled providers and warning
- `Sıcaklık = 5` with no visible error (KD-AG-03)
- Runtime card in `Harici CLI` mode with warning
- Mocked save error and mocked save success
- `Tasarımcı` detail showing carried-over values (KD-AG-04)

## Pass criteria
All TCs above pass (KD-AG-03, KD-AG-04, KD-AG-06 recorded as known-defect FAILs, not blockers) AND no unexpected console/network errors AND no paid provider call was made.
