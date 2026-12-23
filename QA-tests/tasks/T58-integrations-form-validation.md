# T58-integrations-form-validation: Form validation: integration-editor (client side absent, server errors stubbed)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `integrations`) |
| Source | `apps/frontend/src/ui/Integrations.tsx` (`Editor`), `apps/frontend/src/api.ts` (`api()` error mapping: `detail ?? statusText`), `apps/frontend/src/ui/kit.tsx` (`Err` renders `⚠ <msg>`) |
| Flow | Submit the editor with empty, malformed and oversized values. Check that nothing is blocked client-side (known defect) and that server errors (stubbed) render inside the modal without losing the typed input |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (every PUT/POST is answered by a `page.route` stub) |
| Estimated steps | 36 |

## Preconditions
- App running at `<devUrl>` (default `http://localhost:8799`).
- Token gate: open `<devUrl>/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on **Ofis**. Click `getByRole('button', { name: 'Entegrasyonlar', exact: true })` in `nav[aria-label='Ana menü']`. A reload returns to Ofis. The runner uses its own isolated browser context (Chromium).
- No integration is connected. ≥ 1 project exists.
- **Stub contract (install before `page.goto`):** `page.route(/\/api\/integrations\/[^/]+(\/(test|rotate))?$/, handler)`. The handler records `{method, url, body}` into `writes`. For `PUT`, it fulfills with the response configured for the current row: `nextPut = { status, json | body }`. Defaults: `status 400`, `json {"detail":"QA: <field> gerekli"}`. Any other non-GET → `r.abort('failed')` + push to `leaks`. GET passes through (`r.fallback()`). **Never `continue()` a write.** Do not stub `401`: `api()` clears the token and reloads on 401.
- **Safety:** fake values only. Never click `Bağlantıyı kaldır`, `Kilitle (token'ı unut)`, `Agent Space'i kapat` or token rotation.

## Test data
- `emptyRequired = ""`
- `badUrl = "not-a-url"`
- `badEmail = "not-an-email"`
- `badPort = "abc"`, `negPort = "-1"`, `bigPort = "70000"`
- `badRecipients = "a@@x"`
- `badRepo = "no-slash"`
- `badBotToken = "abc"`
- `overflow = 5000 × "a"` (no field has `maxLength`)
- `xss = "<img src=x onerror=alert(1)>"`
- `whitespaceOnly = "   "`
- Valid values used to isolate one bad field per row: `host = "smtp.qa.example.test"`, `port = "587"`, `username = "qa-test@example.test"`, `password = "qa-fake-pass"`, `sender = "qa-test@example.test"`, `slackUrl = "https://hooks.slack.com/services/TQA000/BQA000/qa-fake-not-real"`, `githubToken = "github_pat_QA_FAKE_000"`, `botToken = "123456:QA-fake-token"`, `chatId = "@qa_test_channel"`

## Steps

### TC-01: Happy path control: valid E-posta submit reaches the server unchanged
1. Navigate to Entegrasyonlar and open **`E-posta (SMTP)`**.
2. Fill `SMTP sunucusu` = `host`, keep `Port` = `587`, `Kullanıcı adı` = `username`, `Şifre / uygulama şifresi` = `password`, `Gönderen adresi` = `sender`, `İzinli alıcılar (virgülle, boş = yalnızca gönderen)` = `a@example.test, b@example.test`.
3. Set `nextPut = { status: 200, json: <real email integration with connected:true> }`. Click **`Kaydet`**.
4. Assert: one `PUT /api/integrations/email` with body values deep-equal to `{"host":"smtp.qa.example.test","port":"587","username":"qa-test@example.test","sender":"qa-test@example.test","allowed_to":"a@example.test, b@example.test","password":"qa-fake-pass"}`, `policy:"ask"`, `enabled:true`. The modal closes.
5. Clean up the UI state: reload (the stubbed success is not persisted, because GET is a real passthrough), open Entegrasyonlar, and assert the E-posta chip is `Bağla`.

### TC-02: Form validation matrix (E-posta, Slack, GitHub, Telegram, Gelen webhook)
For each row: open the editor fresh, fill all other required fields with valid values, put the bad value in the field under test, set `nextPut = { status: 400, json: { detail: "QA: <Field> geçersiz" } }`, and click `Kaydet`.

Assert for every row:
- (a) **Before the click**, no inline error, `aria-invalid` or `:invalid` pseudo-state exists. Mark **FAIL: known defect (no client-side validation)** once for the whole matrix.
- (b) The PUT is sent with the bad value verbatim in `values`.
- (c) The modal **stays open**, the error box text is exactly `⚠ QA: <Field> geçersiz`, and it renders inside the dialog (`dialog.locator('text=⚠')`).
- (d) The typed values are still in the inputs, except secret inputs, which also keep their typed value until close. The buttons are re-enabled.
- (e) No okbox.

| Integration | Field | Empty value | Pattern violation | Max-length overflow |
|---|---|---|---|---|
| E-posta (SMTP) | `SMTP sunucusu` | `""` → PUT sent, `host:""` | `xss` → sent as text, no script runs | `overflow` → accepted, sent (no maxLength) |
| E-posta (SMTP) | `Port` | clear `587` → `port:""` | `badPort` / `negPort` / `bigPort` → all sent (no numeric constraint) | `overflow` → sent |
| E-posta (SMTP) | `Kullanıcı adı` | `""` → sent | n/a | `overflow` → sent |
| E-posta (SMTP) | `Şifre / uygulama şifresi` | not typed → key **absent** from `values` | n/a | `overflow` → sent |
| E-posta (SMTP) | `Gönderen adresi` | `""` → sent | `badEmail` → sent | `overflow` → sent |
| E-posta (SMTP) | `İzinli alıcılar…` (optional) | `""` → sent, `allowed_to:""` | `badRecipients` → sent | n/a |
| Slack | `Incoming Webhook URL` | not typed → `values: {}` | `badUrl` → sent; `whitespaceOnly` → sent untrimmed | `overflow` → sent |
| GitHub | `Personal access token` | not typed → `values: {"default_repo": ""}` | n/a | `overflow` → sent |
| GitHub | `Varsayılan depo` (optional) | `""` → sent | `badRepo` → sent | `overflow` → sent |
| Telegram | `Bot token (BotFather)` | not typed → key absent | `badBotToken` → sent | n/a |
| Telegram | `Chat ID` | `""` → sent | n/a | `overflow` → sent |
| Gelen webhook (görev tetikleyici) | `Görevin çalışacağı proje` | leave `Proje seçin` → `project_id:""` sent | n/a (select) | n/a |

Screenshot: the `⚠` error state for E-posta `Port` = `abc` and for Gelen webhook with no project.

### TC-03: Server error shapes (stubbed PUT, Slack with a valid URL)
| nextPut | Expected visible error inside the modal |
|---|---|
| `400`, `{"detail":"QA: webhook adresi hooks.slack.com ile başlamalı"}` | `⚠ QA: webhook adresi hooks.slack.com ile başlamalı` |
| `500`, body `oops` (not JSON) | `⚠ Internal Server Error` (`statusText` fallback) |
| `422`, `{"detail":[{"loc":["body","values","webhook_url"],"msg":"field required","type":"missing"}]}` | readable text expected. If the box shows `⚠ [object Object]`, mark **FAIL: defect (array detail rendered as [object Object])** |
| `route.abort('failed')` | `⚠ Failed to fetch` (Chromium network error text). The modal stays open |

For each row assert: the modal stays open, the buttons are re-enabled (`Kaydet ve test et` label is back from `…`), no chip changes on the card, and the hero stays `0/16`.

### TC-04: Error inside the test step (Kaydet ve test et)
1. Open Slack, fill `slackUrl`. Set `nextPut = 200 (connected:true object)`, and set the test stub to fulfill `POST …/slack/test` with `502`, `{"detail":"QA: Slack yanıt vermedi"}`.
2. Click **`Kaydet ve test et`**. Assert: PUT then POST. The modal stays open with `⚠ QA: Slack yanıt vermedi` and no okbox.
3. Click **`Kaydet ve test et`** again with the test stub now returning `200 {…, verified:true, info:"QA ok"}`. Assert: the previous `⚠` error is cleared (`setErr(null)` on each save) and the okbox shows `QA ok`.
4. Escape. Reload to drop the stubbed state.

### TC-05: Negative and edge cases
- **Error clears on retry.** After any TC-02 row error, set `nextPut = 200` and click `Kaydet`. Assert: the modal closes (no stale error).
- **Error does not leak across opens.** Trigger an error in Slack, Escape, reopen Slack. Assert: no `⚠` box (state reset on remount).
- **XSS echo.** Stub `400 {"detail":"<img src=x onerror=alert(1)>"}`. Assert: the error box shows the literal string, no dialog fires, and no `img` element is created inside the dialog.
- **Very long server message.** Stub a detail of 1000 characters. Assert: it wraps inside the modal and the modal width stays within the viewport.

### TC-06: Known defects (report, not blocking)
- **No client-side validation.** No editor input has `required`, `pattern`, `type=url|email|number`, `min`/`max` or `maxLength`. Required-ness shows only through the missing `(isteğe bağlı)` suffix. Port accepts `abc`. Every error depends on a server round-trip. Mark **FAIL: known defect (no client-side validation)**.
- **Disabled placeholder still submitted.** Gelen webhook can be saved with `project_id:""`, although the placeholder option is disabled. Mark **FAIL: known defect (no client-side validation)** (same root cause).

## Assertions
- [ ] Before submit, no field shows a client-side error, `required` or `aria-invalid` (known defect recorded).
- [ ] Bad values reach the PUT body verbatim. Untyped secrets are omitted, and empty non-secret fields are sent as `""`.
- [ ] Server `detail` renders as `⚠ <detail>` inside the open dialog. Non-JSON errors fall back to `statusText`. A network failure shows `⚠ Failed to fetch`.
- [ ] Input survives an error. Buttons re-enable. The error clears on the next save and on reopen.
- [ ] Untrusted error text is escaped.
- [ ] `leaks` is empty, and no write reached the real backend.
- [ ] No console errors in DevTools at any step (stubbed 4xx/5xx network entries are expected).
- [ ] No failed network requests except the stubbed ones listed in TC-02 to TC-04.

## Screenshots required
- E-posta modal with `Port = abc` before submit (no error)
- Each distinct error state (`400` detail, `500` statusText, `422` array, network abort)
- Gelen webhook saved with `Proje seçin`
- Final state after the TC-01 control submit

## Pass criteria
All functional TCs (TC-01 to TC-05) pass AND no write reached the backend AND no unexpected console/network errors. TC-06 known defects (and the TC-03 `[object Object]` check, if triggered) are reported, not blocking.
