# T81-settings-provider-key-form-validation: Form validation — `provider-key-<id>` (Kaydet enablement, Göster/Gizle, disabled controls with no key)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `settings`, reached through the sidebar button `Ayarlar`) |
| Source | `apps/frontend/src/ui/AIProviders.tsx` (`ProviderCard`, lines 103-138) |
| Flow | Provider key card: type a fake key, toggle Göster/Gizle (type and aria-pressed), check that Kaydet enables only for non-whitespace input, clear the field (never save); no-key state: test, model select and delete are disabled |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (every provider write is blocked) |
| Estimated steps | 40 |

## Preconditions
- App running at `http://localhost:8799`.
- Sign in through the token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). Lands on Office. Reach this view with `getByRole('button', { name: 'Ayarlar', exact: true })`. A reload returns to Office.
- The runner uses its own isolated browser context.
- **Safety (STRICT):** this task never saves, tests or deletes a key. Before the first navigation install `page.route('**/api/ai-providers/**', r => r.request().method() === 'GET' ? r.fallback() : (hits.write++, r.abort()))`. At the end assert `hits.write === 0`. Only fake keys are typed. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, `Erişim token'ını yenile`, `Claude ile giriş yap`.
- Live state: all 4 key providers have `has_key: false` (observed). If a provider has a key (`● Anahtar yok` is not shown on its card), mark the no-key checks for that card **BLOCKED (provider has a key)** and continue with the others.

## Test data
- `runId` = short unique id (≤ 8 chars).
- Providers (card label → textbox name → model select name → key URL):
  - `OpenAI` → `OpenAI API anahtarı` → `OpenAI varsayılan model` → `https://platform.openai.com/api-keys`
  - `Google Gemini` → `Google Gemini API anahtarı` → `Google Gemini varsayılan model` → `https://aistudio.google.com/apikey`
  - `Anthropic Claude` → `Anthropic Claude API anahtarı` → `Anthropic Claude varsayılan model` → `https://console.anthropic.com/settings/keys`
  - `OpenRouter` → `OpenRouter API anahtarı` → `OpenRouter varsayılan model` → `https://openrouter.ai/keys`
- `validFake = "sk-test-FAKE-{runId}-0000"` (fake; never submitted)
- `paddedFake = "  sk-test-FAKE-{runId}  "`
- `oneChar = "x"`
- `emptyRequired = ""`
- `spacesOnly = "   "`
- `tabsAndSpaces = " \t  \t "`
- `longFake = 2000 × "a"` prefixed with `sk-test-FAKE-` (no max-length exists)
- `unicodeFake = "sk-test-FAKE-ğüşİöç-{runId}"`

## Steps

### TC-01: Happy path — Fill the OpenAI key field, reveal and hide it, then clear it (no save)
1. Sign in through the token gate, click sidebar `Ayarlar`.
2. Assert: the `OpenAI` card shows `● Anahtar yok` and no masked key.
3. Assert: textbox `OpenAI API anahtarı` has `type="password"`, `autocomplete="off"`, `spellcheck="false"`, placeholder `API anahtarınızı yapıştırın`, empty value, and no `maxlength` attribute.
4. Assert: button `Göster` (in the OpenAI card) has `aria-pressed="false"`; `Kaydet` is disabled.
5. Fill `OpenAI API anahtarı` with `validFake`.
6. Assert: `Kaydet` is enabled. The value is masked (`type="password"`).
7. Click **`Göster`**. Assert: the same button now reads `Gizle`, `aria-pressed="true"`, the textbox has `type="text"` and its value is exactly `validFake`.
8. Click **`Gizle`**. Assert: button reads `Göster`, `aria-pressed="false"`, textbox `type="password"`, value unchanged.
9. Clear the field (`fill('')`). Assert: `Kaydet` is disabled again.
10. Assert: `hits.write === 0` (no PUT was sent at any step).
11. Take screenshot `T81-{runId}-openai-filled-shown.png` at step 7 (value visible; it is fake).

### TC-02: Form validation — `provider-key-<id>` (Kaydet enablement matrix)
There is no client-side error text: the only validation is `disabled={!key.trim() || busy}` on `Kaydet`. For **each of the 4 providers**, fill the textbox with each value and assert `Kaydet`:

| Field value | Kaydet | Notes |
|---|---|---|
| `emptyRequired` (`""`) | disabled | initial state |
| `spacesOnly` (`"   "`) | disabled | `trim()` is empty |
| `tabsAndSpaces` | disabled | `trim()` removes tabs |
| `oneChar` (`"x"`) | enabled | any non-whitespace text |
| `paddedFake` | enabled | padding is not trimmed from the value (assert value kept as typed) |
| `validFake` | enabled | |
| `unicodeFake` | enabled | value kept exactly |
| `longFake` | enabled | no max-length; full 2013-character value kept |
| cleared back to `""` | disabled | |

After each provider's rows: assert no `⚠` box and no success note in that card; `hits.write === 0`.

### TC-03: No-key state — disabled controls and links (each provider)
For each of the 4 cards:
1. Assert: status `● Anahtar yok`; button `Bağlantıyı test et` disabled; combobox `<label> varsayılan model` disabled with selected placeholder option `Önce bağlantıyı test edin`; button `Anahtarı sil` disabled.
2. Fill the key textbox with `validFake`. Assert: `Bağlantıyı test et`, the model select and `Anahtarı sil` are **still** disabled (they depend on `has_key`, not on the typed text). Clear the field.
3. Assert: link `Anahtar nereden alınır ↗` in the card has the provider's `href` from `Test data`, `target="_blank"` and `rel="noreferrer noopener"`. Do not click it.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Göster` | click | label `Gizle`, `aria-pressed=true`, input `type=text` |
| `Gizle` | click | label `Göster`, `aria-pressed=false`, input `type=password` |
| `Kaydet` (empty / whitespace) | assert `toBeDisabled()`; never force-click | nothing sent |
| `Kaydet` (with text) | **not clicked** | — (saving is covered by the mocked T82) |
| `Bağlantıyı test et` / `Anahtarı sil` | not clickable (disabled) | no request, no confirm dialog |

### TC-05: Negative & edge cases
- Press `Enter` inside `OpenAI API anahtarı` with `validFake` typed. Assert: nothing is sent (`hits.write === 0`), no navigation, the value stays (there is no `<form>` element).
- Card independence: type `validFake` in `OpenAI API anahtarı`. Assert: `Kaydet` in the `Google Gemini`, `Anthropic Claude` and `OpenRouter` cards stays disabled and `Göster` there stays `aria-pressed=false`.
- Show state is per card: click `Göster` in OpenAI. Assert: the Gemini textbox is still `type=password`.
- Typed text is not kept across views: type `validFake` in OpenAI, click `Ofis`, then `Ayarlar`. Assert: the textbox is empty, `type=password`, `Göster` is `aria-pressed=false`.
- Paste: write `validFake` to the clipboard and paste into the Anthropic textbox (`Meta+V` / `Control+V`). Assert: the value equals `validFake` and `Kaydet` is enabled. Clear it.
- Assert: the typed value never appears in any request URL or body (inspect all requests recorded during the task).

## Assertions
- [ ] Each key textbox: `type=password` by default, `autocomplete=off`, `spellcheck=false`, placeholder `API anahtarınızı yapıştırın`, no `maxlength`.
- [ ] `Kaydet` is disabled for `""`, `"   "`, tabs/spaces; enabled for any non-whitespace text; disabled again after clearing.
- [ ] `Göster`/`Gizle` toggles label, `aria-pressed` and input type, per card.
- [ ] With no key: `Bağlantıyı test et`, `<label> varsayılan model` (placeholder `Önce bağlantıyı test edin`) and `Anahtarı sil` are disabled.
- [ ] Each `Anahtar nereden alınır ↗` link has the right URL, `target=_blank`, `rel="noreferrer noopener"`.
- [ ] `hits.write === 0`.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) at any step.

## Screenshots required
- `T81-{runId}-initial.png` — provider cards, no key
- `T81-{runId}-openai-filled-shown.png` — fake key revealed with `Gizle`
- `T81-{runId}-whitespace-disabled.png` — `"   "` typed, `Kaydet` disabled

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND no provider write request was sent.
