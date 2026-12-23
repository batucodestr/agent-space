# T57-integrations-save-and-test-mocked: Connect a keyed integration: Kaydet / Kaydet ve test et (stubbed backend)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `integrations`) |
| Source | `apps/frontend/src/ui/Integrations.tsx` (`Editor.save`, card chips, hero) |
| Flow | Fill a keyed integration's editor with fake data and submit it with `Kaydet` (PUT, modal closes) and `Kaydet ve test et` (PUT + POST test, modal stays open with okbox or error). Check the chip (`Bağlı` / `Hata` / `Test edilmedi`), the footer policy, `Bağlı (n)` and the hero count |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (every write is answered by `page.route` stubs; nothing reaches the backend or any external service) |
| Estimated steps | 40 |

## Preconditions
- App running at `<devUrl>` (default `http://localhost:8799`).
- Token gate: open `<devUrl>/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on **Ofis**. Click `getByRole('button', { name: 'Entegrasyonlar', exact: true })` in `nav[aria-label='Ana menü']`. A reload returns to Ofis. The runner uses its own isolated browser context (Chromium).
- No integration is connected at start (`baseConnected = 0`, hero `0/16`).
- **Stub contract (install before the first `page.goto`; it applies to the whole task):**
  - Runner state: `overrides = {}` (id → partial integration), `writes = []` (records `{method, url, body}`).
  - `page.route('**/api/integrations', async r => { if (r.request().method() !== 'GET') return r.abort('failed'); const res = await r.fetch(); const list = await res.json(); await r.fulfill({ response: res, json: list.map(i => ({ ...i, ...(overrides[i.id] ?? {}) })) }); })`. This is a read-only passthrough with patched objects.
  - `page.route(/\/api\/integrations\/[^/]+(\/(test|rotate))?$/, handler)`. **Never `continue()` or `fetch()` a non-GET.** The handler records into `writes` and then:
    - `PUT /api/integrations/{id}`: parse the body `{values, policy, enabled}`. Set `overrides[id] = { connected: true, enabled: true, policy, verified: false, last_error: null, last_tested: null, fields: <real fields with set:true, masked:'••••qa01' for every secret key present in values> }`. Fulfill `200` with the merged integration object. In the delayed variant, wait `delayMs` before fulfilling.
    - `POST /api/integrations/{id}/test`: per the TC, `testOk` → update the override to `verified: true, last_error: null, last_tested: nowSec()` and fulfill `200` `{...merged, info: <TC info>}`. `testFail` → `verified: false, last_error: <TC error>, last_tested: nowSec()` and fulfill `200` `{...merged, info: null}`.
    - Any other method/path → `r.abort('failed')` and push to `leaks`.
  - `nowSec = () => Math.floor(Date.now() / 1000)`.
- **Safety:** all values are fake. Never type a real token/URL. Never click `Bağlantıyı kaldır` → accept here (only the dismiss path, which sends nothing). Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat` or token rotation.

## Test data
- Slack (TC-01): `webhook_url = "https://hooks.slack.com/services/TQA000/BQA000/qa-fake-not-real"`, policy `Otomatik` (`auto`)
- Telegram (TC-02): `bot_token = "123456:QA-fake-token"`, `chat_id = "@qa_test_channel"`, policy left on `Onayla` (`ask`). Test stub `testOk` with `info = "QA: bot doğrulandı (@qa_fake_bot)"`, PUT `delayMs = 800`
- GitHub (TC-03): `token = "github_pat_QA_FAKE_000"`, `default_repo = "qa-org/qa-repo"`, policy `Kapalı` (`off`). Test stub `testFail` with `last_error = "QA: token geçersiz (401)"`
- Notion (TC-05 edge): `token = "ntn_QA_FAKE_000"`, `default_parent` left empty. Test stub `testOk` with `info = null`
- Brave Search (TC-05 edge): `api_key = "qa-fake-brave"`. Test stub `testFail` with `last_error = null`
- Expected PUT bodies (deep-equal after `JSON.parse`):
  - Slack: `{"values":{"webhook_url":"https://hooks.slack.com/services/TQA000/BQA000/qa-fake-not-real"},"policy":"auto","enabled":true}`
  - Telegram: `{"values":{"chat_id":"@qa_test_channel","bot_token":"123456:QA-fake-token"},"policy":"ask","enabled":true}`
  - GitHub: `{"values":{"default_repo":"qa-org/qa-repo","token":"github_pat_QA_FAKE_000"},"policy":"off","enabled":true}`

## Steps

### TC-01: Happy path: connect Slack with Kaydet
1. Navigate to Entegrasyonlar. Assert: hero `0/16`, tab `Bağlı (0)`.
2. Click card **`Slack`**. Assert: dialog `Slack ayarları`.
3. Fill `Incoming Webhook URL` with the Slack `webhook_url`. Click **`Otomatik`**.
4. Click **`Kaydet`**.
5. Assert: exactly one `PUT /api/integrations/slack` in `writes`, its body deep-equals the expected Slack body, and its request header `content-type` is `application/json`. There is no `POST …/test`.
6. Assert: the dialog closes and `document.activeElement` is the Slack card.
7. Assert: a follow-up `GET /api/integrations` was made. The Slack card has class `is-on`, chip `Test edilmedi` (class `warn`), and footer `1 yetenek` + `· ajan erişimi: Otomatik`, with no `önce` text.
8. Assert: hero div 1 = `1/16` and the tab reads `Bağlı (1)`. Click `Bağlı (1)`. Assert: only the Slack card is shown. Click `Tümü`.
9. Reopen Slack. Assert: the `Incoming Webhook URL` input is empty (secrets are never prefilled) with placeholder `Kayıtlı ••••qa01 — değiştirmek için yazın`. `Otomatik` is `on`, with the `Otomatik` hint.
10. Assert: the footer now shows **`Bağlantıyı kaldır`** (class `danger-txt`) before `Kaydet`.
11. Click `Bağlantıyı kaldır`. A native confirm fires. Assert: its type is `confirm` and its message is `Slack bağlantısı ve kayıtlı anahtarı silinsin mi?`. **Dismiss it.** Assert: no `DELETE` in `writes`, the dialog stays open, and the chip is unchanged after closing.
12. Escape. Screenshot: Slack connected (card + hero).

### TC-02: Kaydet ve test et, success path (Telegram)
1. Open **`Telegram`**. Fill `Bot token (BotFather)` and `Chat ID` with the Telegram values. Leave `Onayla`.
2. Click **`Kaydet ve test et`** (the PUT stub delays 800 ms).
3. During the delay assert: the primary button text is `…`, and `Kaydet`, `…` and (if present) `Bağlantıyı kaldır` are `disabled`.
4. After it completes assert: `writes` has `PUT /api/integrations/telegram` (body deep-equals the expected Telegram body), then `POST /api/integrations/telegram/test` with no body, in that order.
5. Assert: **the dialog stays open**. `.okbox` shows `QA: bot doğrulandı (@qa_fake_bot)`. There is no `⚠` error. The button label is back to `Kaydet ve test et` and enabled. `Bağlantıyı kaldır` appears in the footer (the integration is now connected).
6. Escape. Assert: the Telegram chip is `Bağlı` (class `ok`), the footer has `· ajan erişimi: Onayla` and a right-aligned `<n> sn önce` (n between 0 and 59). Hero `2/16`, tab `Bağlı (2)`.
7. Screenshot: Telegram okbox.

### TC-03: Kaydet ve test et, failing test (GitHub)
1. Open **`GitHub`**. Fill `Personal access token` and `Varsayılan depo`. Click `Kapalı`.
2. Click **`Kaydet ve test et`**.
3. Assert: PUT (body deep-equals the expected GitHub body), then `POST /api/integrations/github/test`.
4. Assert: the dialog stays open and shows the error box `⚠ QA: token geçersiz (401)`. There is no `.okbox`. The buttons are re-enabled.
5. Assert: the typed `Varsayılan depo` value is still `qa-org/qa-repo` inside the open dialog (the component did not remount).
6. Escape. Assert: the GitHub chip is `Hata` (class `err`), footer `4 yetenek · ajan erişimi: Kapalı` + `<n> sn önce`. Hero `3/16`.
7. Screenshot: GitHub error state.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kaydet` | click | one PUT, the modal closes, chip `Test edilmedi`, hero +1 |
| `Kaydet ve test et` | click (test ok) | PUT + POST test, okbox with the info, modal open, chip `Bağlı` |
| `Kaydet ve test et` | click (test fail) | PUT + POST test, `⚠ <last_error>`, modal open, chip `Hata` |
| `Kaydet ve test et` | while busy | label `…`, all footer buttons disabled |
| `Bağlantıyı kaldır` | click → dismiss confirm | no DELETE, no state change |
| `Bağlantıyı kaldır` | click → accept confirm | **not executed here** (only allowed for `web`, see T59) |
| `Onayla` / `Otomatik` / `Kapalı` | click, then save | the PUT body `policy` = `ask` / `auto` / `off`, footer `ajan erişimi: <label>` |

### TC-05: Negative and edge cases
- **Test ok without info (Notion).** Fill `Internal integration secret` = `ntn_QA_FAKE_000`, then `Kaydet ve test et` with `info: null`. Assert: okbox text is the fallback `Bağlantı doğrulandı.`. The PUT `values` = `{"default_parent":"","token":"ntn_QA_FAKE_000"}` (the empty optional field is still sent).
- **Test fail without last_error (Brave Search).** `Kaydet ve test et` with `last_error: null`. Assert: the error box reads `⚠ Test başarısız`. After closing, the chip is `Test edilmedi` (connected, not verified, no last_error).
- **Double submit.** Open Slack (already connected), type a new value, and with PUT `delayMs = 800` `dblclick()` `Kaydet ve test et`. Assert: exactly one PUT and one POST test are recorded. If there are ≥ 2 PUTs, mark **FAIL: defect (double submit before disabled state renders)**.
- **Save with an empty secret on a connected integration.** Reopen Slack, leave the field empty, and click `Kaydet`. Assert: the PUT body `values` is `{}` (an empty secret key is not sent) and the policy is the currently selected one. Record the stub-side behavior (the backend's handling of `{}` is not part of this task).
- **Live reload from store events.** While the Slack modal is open, wait for any `GET /api/integrations` triggered by a store event. Assert: the modal stays open and the typed value is kept.
- **Reload.** Reload, then open Entegrasyonlar. Assert: the stubbed overrides are still applied (the patched GET keeps the connected state), hero `5/16` (Slack, Telegram, GitHub, Notion, Brave). This proves the UI reads the state from GET, not from local memory.

### TC-06: Known defects (report, not blocking)
- **No client-side validation before submit.** Open `Discord`, leave `Webhook URL` empty, and click `Kaydet` (stub). Assert: the PUT **is sent** with `values: {}`. No inline error, `required` attribute or `aria-invalid` blocks it. Expected: the required field is blocked client-side. Mark **FAIL: known defect (no client-side validation)** (matrix in T58).

## Assertions
- [ ] The PUT body is `{values, policy, enabled:true}`. `values` holds the non-secret fields (always) plus only the secrets that were typed.
- [ ] `Kaydet` closes the modal and returns focus to the card. `Kaydet ve test et` keeps it open with an okbox or `⚠` error.
- [ ] The busy label is `…` and all footer buttons are disabled while in flight.
- [ ] The chip follows `verified`/`last_error`: `Bağlı` (ok) / `Hata` (err) / `Test edilmedi` (warn). The footer shows `· ajan erişimi: <policy>` and `<ago> önce` when tested.
- [ ] Hero `<connected>/16` and `Bağlı (n)` increment after each connection.
- [ ] A connected secret shows the placeholder `Kayıtlı ••••qa01 — değiştirmek için yazın` and an empty value.
- [ ] The `Bağlantıyı kaldır` confirm text is exact. Dismissing it sends nothing.
- [ ] `leaks` is empty, and no write reached the real backend (every non-GET was fulfilled by the stub).
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Page initial load (hero `0/16`)
- Slack modal filled, `Otomatik` selected
- Slack card connected (`Test edilmedi`, `ajan erişimi: Otomatik`), hero `1/16`
- Telegram okbox and GitHub `⚠` error inside the modal
- Final state: `Bağlı (n)` tab listing the stub-connected cards

## Pass criteria
All functional TCs (TC-01 to TC-05) pass AND no write left the browser (`leaks` empty, no non-GET reached the backend) AND no unexpected console/network errors. TC-06 is reported, not blocking.
