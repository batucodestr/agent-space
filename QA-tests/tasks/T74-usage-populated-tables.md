# T74-usage-populated-tables: Kullanım ve Maliyet — populated tables, cost formatting, loading and load-error states (mocked GET /api/usage)

| Field | Value |
|---|---|
| Route | `/ (view: usage)` (single-page app, no URL routing) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (`Usage`, `Table`, `cost()`); names from `apps/frontend/src/ui/names.ts` (`agentNameById`) |
| Flow | Data populated: tables show rows with agent names resolved, cost shows `bilgi yok` when the provider gives no cost; loading state; GET failure |
| Requires auth | yes (TokenGate, token from `QA_TOKEN`) |
| Required role | anonymous |
| Destructive | no (GET is mocked; no PUT is sent) |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`.
- Environment variable `QA_TOKEN` holds a valid app token (never write the literal value anywhere).
- Token-gated single user ("anonymous").
- Isolated browser context per runner, closed in `finally`.
- All `GET /api/usage` responses in this task come from `page.route` mocks registered BEFORE navigating. Matcher: `(url) => new URL(url).pathname === '/api/usage'` (must not match `/api/usage/budget`).
- Do NOT click `Kaydet` in this task. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `AI sağlayıcısı ekle`.
- Never mock any endpoint with HTTP 401: `api.ts` clears the token and reloads on 401.

## Test data
- `startUrl = "http://localhost:8799/#token=" + process.env.QA_TOKEN`
- `sidebarButton = page.getByRole('button', { name: 'Kullanım ve Maliyet', exact: true })`
- `populatedFixture`:
  ```json
  {"month":{"tokens":1234567,"cost_usd":0.123456},
   "budget":{"mode":"off","monthly_tokens":null,"monthly_usd":null},
   "note":"Token sayıları ve maliyet sağlayıcının yanıtından alınır. Maliyet yalnızca sağlayıcı bildirdiğinde (ör. OpenRouter) toplanır; tahmin yapılmaz.",
   "by_agent":[
     {"key":"qa-agent-1","tasks":3,"input_tokens":1000,"output_tokens":250,"cost_usd":0.5},
     {"key":"qa-unknown-agent","tasks":1,"input_tokens":10,"output_tokens":5,"cost_usd":null}],
   "by_provider":[
     {"key":"openrouter","tasks":3,"input_tokens":1000,"output_tokens":250,"cost_usd":0.5},
     {"key":"anthropic","tasks":1,"input_tokens":10,"output_tokens":5,"cost_usd":null}],
   "by_model":[{"key":"qa-model-x","tasks":4,"input_tokens":1010,"output_tokens":255,"cost_usd":0.5}],
   "by_day":[{"key":"2026-12-22","tasks":4,"input_tokens":1010,"output_tokens":255,"cost_usd":0.123456}],
   "by_month":[{"key":"2026-12","tasks":4,"input_tokens":1010,"output_tokens":255,"cost_usd":0.123456}],
   "tasks":[
     {"task_id":"qa-task-1","title":"QA görev bir","agent_id":"qa-agent-1","provider":"openrouter","model":"qa-model-x","input_tokens":1000,"output_tokens":250,"cost_usd":0.5,"created":1766400000},
     {"task_id":"qa-task-2","title":"QA görev iki","agent_id":"qa-unknown-agent","provider":"anthropic","model":"qa-model-x","input_tokens":10,"output_tokens":5,"cost_usd":null,"created":1766300000}]}
  ```
- `snapshotMessage` (injected through `page.routeWebSocket`, TC-03): `{"type":"snapshot","agents":[{"id":"qa-agent-1","name":"qa-agent-one","display_name":"QA Ajanı"}]}`
- `loadErrorBody = {"detail":"QA mocked usage failure"}` (HTTP 500)
- `longTitle = 300 × "Ş"` (TC-05)

## Steps

### TC-01: Happy path — populated report renders every section
1. New isolated context (1280x900). Register the GET mock fulfilling `populatedFixture` (status 200, `application/json`). Attach console-error and response (>= 400) listeners.
2. Navigate to `startUrl`; click `sidebarButton`.
3. Assert: h1 `Kullanım ve Maliyet` is visible.
4. Assert: the `Bu ay` value reads `1.234.567 token` (tr-TR thousands separator `.`) followed by `· $0.1235 (bildirilen)`.
5. Assert: `Henüz kayıt yok.` is NOT present anywhere in the view.
6. Assert: exactly 5 `<table>` elements are present, under the titles `Ajan bazında`, `Sağlayıcı bazında`, `Model bazında`, `Günlük`, `Aylık`.
7. Assert: every table header row is exactly `Ad | Görev | Giriş token | Çıkış token | Maliyet (sağlayıcı bildirdi)`.
8. Assert table `Sağlayıcı bazında` rows (in fixture order): `openrouter | 3 | 1000 | 250 | $0.5000` and `anthropic | 1 | 10 | 5 | bilgi yok`.
9. Assert table `Model bazında`: `qa-model-x | 4 | 1010 | 255 | $0.5000`.
10. Assert table `Günlük`: `2026-12-22 | 4 | 1010 | 255 | $0.1235`; table `Aylık`: `2026-12 | 4 | 1010 | 255 | $0.1235`.
11. Assert table `Ajan bazında`, row 2: `qa-unknown-agent | 1 | 10 | 5 | bilgi yok` (an id unknown to the store falls back to the raw id).
12. Assert `Son görevler` has 2 rows:
    - `QA görev bir` · `<agent label for qa-agent-1> · openrouter · qa-model-x` · `1250 token · $0.5000`
    - `QA görev iki` · `qa-unknown-agent · anthropic · qa-model-x` · `15 token · bilgi yok`
    (token count is input+output, not tr-TR formatted).
13. Take screenshot `usage-populated-1280.png`.

### TC-02: Cost formatting edge values (mocked)
Re-register the GET mock per row with `populatedFixture` modified as listed, reopen the view (navigate to another sidebar view and back to re-mount), and assert:

| Fixture change | Expected text |
|---|---|
| `month.cost_usd = 0` | no `(bildirilen)` suffix |
| `month.cost_usd = 0.00001` | `· $0.0000 (bildirilen)` (shown because > 0) |
| `by_provider[0].cost_usd = 0` | `$0.0000` (zero is NOT `bilgi yok`) |
| `by_provider[0].cost_usd = 12.3` | `$12.3000` |
| `month.tokens = 0` | `0 token` |

### TC-03: Agent display name resolution (WebSocket snapshot injection)
1. In a new page, before navigation register `page.routeWebSocket(/\/ws$/, ws => { const server = ws.connectToServer(); /* default forwarding both ways */ })` and keep `ws` in a variable. Register the populated GET mock.
2. Navigate to `startUrl`, click `sidebarButton`, wait for the tables.
3. Send `ws.send(JSON.stringify(snapshotMessage))` to the page.
4. Assert: `Ajan bazında` row 1 `Ad` cell reads `QA Ajanı` (display_name wins over name), and `Son görevler` row 1 reads `QA Ajanı · openrouter · qa-model-x`.
5. Assert: row 2 still reads `qa-unknown-agent`.
6. If the Playwright version lacks `routeWebSocket` (< 1.48), mark TC-03 `not-run` with reason; do not fail the task.

### TC-04: Loading state and load error
1. New page. Register a GET mock that waits 2000 ms then fulfills `populatedFixture`.
2. Navigate, click `sidebarButton`. Within 1000 ms assert: text `Yükleniyor…` is visible and h1 `Kullanım ve Maliyet` is in the banner; the budget card is not yet rendered.
3. After the mock resolves assert: `Yükleniyor…` is gone and `Bu ay` is visible.
4. New page. Register a GET mock fulfilling HTTP 500 with `loadErrorBody`.
5. Navigate, click `sidebarButton`. Assert: `⚠ QA mocked usage failure` is visible, `Yükleniyor…` is NOT visible, `Bu ay` and `Kaydet` are NOT rendered.
6. Screenshot `usage-load-error.png`.
7. New page. Register a GET mock that calls `route.abort('failed')`. Navigate, click `sidebarButton`. Assert: an error box starting with `⚠ ` is visible (browser fetch error text, e.g. `⚠ Failed to fetch`) and `Yükleniyor…` is not visible.

### TC-05: Negative & edge cases
- Long task title: set `tasks[0].title = longTitle`. Assert: the row wraps; `document.documentElement.scrollWidth <= window.innerWidth` at 1280 px.
- Missing title: the server substitutes `task_id` when the title is empty; with `tasks[0].title = "qa-task-1"` assert the row shows `qa-task-1`.
- `tasks[1].agent_id = null`: assert the row renders without a JS error (label falls back to the raw value; the cell may read `null`/empty) and no console error is logged. Record the exact rendered text.
- 31 rows in `by_day` (`2026-12-01`..`2026-12-31`): assert 31 body rows render in `Günlük`.

## Assertions
- [ ] `Bu ay` uses tr-TR thousands separators and the `(bildirilen)` suffix only when `cost_usd > 0`.
- [ ] Every table has the 5 exact headers; costs render as `$X.XXXX`, null as `bilgi yok`, 0 as `$0.0000`.
- [ ] Unknown agent ids fall back to the raw id; known ids show `display_name`.
- [ ] `Son görevler` shows `title | agent · provider · model | input+output token · cost`.
- [ ] `Yükleniyor…` during load; `⚠ <detail>` and no `Yükleniyor…` on GET failure.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests except the deliberately mocked 500/aborted `GET /api/usage` in TC-04.

## Screenshots required
- `usage-populated-1280.png`
- `usage-load-error.png`
- Loading state (`usage-loading.png`)

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND no `PUT /api/usage/budget` was sent.
