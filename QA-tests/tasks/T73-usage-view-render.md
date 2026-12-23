# T73-usage-view-render: Kullanım ve Maliyet — navigation, empty state and static controls

| Field | Value |
|---|---|
| Route | `/ (view: usage)` (single-page app, no URL routing) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (export `Usage`) |
| Flow | Navigate to Kullanım ve Maliyet from the sidebar and see the 'Bu ay' summary, the budget controls and the empty states of all 5 tables and Son görevler |
| Requires auth | yes (TokenGate, token from `QA_TOKEN`) |
| Required role | anonymous |
| Destructive | no (read-only; GET /api/usage only) |
| Estimated steps | 22 |

## Preconditions
- App running at `http://localhost:8799`.
- Environment variable `QA_TOKEN` holds a valid app token. Never write the literal token into a file, log or screenshot name.
- Token-gated single user ("anonymous" role): no username/password.
- Each runner uses its own isolated browser context (fresh `browser.newContext()`), closed in a `finally` block.
- No seed data required. The read-only real backend is used for TC-01..TC-03. TC-04 forces the empty state with a `page.route` mock so it is deterministic even if other runners have produced usage rows.
- SAFETY: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token-rotation control, or `AI sağlayıcısı ekle`. Never click `Kaydet` in this task.

## Test data
- `startUrl = "http://localhost:8799/#token=" + process.env.QA_TOKEN`
- `sidebarButton = page.getByRole('button', { name: 'Kullanım ve Maliyet', exact: true })`
- `emptyUsageFixture` (JSON body for the mocked `GET /api/usage` in TC-04):
  ```json
  {"month":{"tokens":0,"cost_usd":0},
   "budget":{"mode":"off","monthly_tokens":null,"monthly_usd":null},
   "note":"Token sayıları ve maliyet sağlayıcının yanıtından alınır. Maliyet yalnızca sağlayıcı bildirdiğinde (ör. OpenRouter) toplanır; tahmin yapılmaz.",
   "by_agent":[],"by_provider":[],"by_model":[],"by_day":[],"by_month":[],"tasks":[]}
  ```
- Mock matcher: `(url) => new URL(url).pathname === '/api/usage'` (must NOT match `/api/usage/budget`).

## Steps

### TC-01: Happy path — open the usage view from the sidebar
1. Create a new isolated browser context and page (viewport 1280x900). Attach `page.on('console')` (collect `error` type) and `page.on('response')` (collect status >= 400) listeners.
2. Navigate to `startUrl`.
3. Assert: the Office view is shown (the app lands on Office); the URL hash is consumed (the address becomes `http://localhost:8799/` with no `#token=`).
4. Click `sidebarButton`.
5. Assert: `getByRole('heading', { level: 1, name: 'Kullanım ve Maliyet' })` is visible.
6. Assert: subheading text `Token tüketimi, sağlayıcı bazında kullanım ve bütçe limiti` is visible.
7. Assert: the URL is still `http://localhost:8799/` (no routing).
8. Assert: exactly one `GET /api/usage` request was sent and it returned 200.
9. Assert: the intro text starting `Ajanlarınızın kendi AI hesabınızdan ne kadar token harcadığını burada görürsünüz.` is visible.
10. Take screenshot `usage-initial-1280.png`.

### TC-02: Summary card and budget controls render with the server values
1. Fetch the real budget/usage via `page.request.get('http://localhost:8799/api/usage', { headers: { 'X-Agent-Space-Token': process.env.QA_TOKEN } })` and store as `real`.
2. Assert: card title `Bu ay` is visible.
3. Assert: the big value reads `<real.month.tokens formatted with toLocaleString('tr-TR')> token` (e.g. `0 token`; `1234567` would read `1.234.567 token`).
4. Assert: when `real.month.cost_usd` is `0`, the text `(bildirilen)` is NOT present; when it is `> 0`, the text `· $<cost_usd.toFixed(4)> (bildirilen)` is present.
5. Assert: the note `Token sayıları ve maliyet sağlayıcının yanıtından alınır. Maliyet yalnızca sağlayıcı bildirdiğinde (ör. OpenRouter) toplanır; tahmin yapılmaz.` is visible.
6. Assert: card title `Bütçe limiti (aylık)` is visible.
7. Assert: `getByRole('combobox', { name: 'Limit modu' })` has value `real.budget.mode` and has exactly 2 options: `off` / `Limit yok` and `block` / `Limit dolunca yeni görevi engelle`.
8. Assert: `getByRole('spinbutton', { name: 'Aylık token limiti' })` has attributes `min="1"`, placeholder `aylık token limiti`, and value `''` when `real.budget.monthly_tokens` is null (otherwise `String(real.budget.monthly_tokens)`).
9. Assert: `getByRole('spinbutton', { name: 'Aylık dolar limiti' })` has attributes `min="0"`, `step="0.5"`, placeholder `aylık $ (yalnızca bildirilen)`, and value `''` when `real.budget.monthly_usd` is null (otherwise `String(real.budget.monthly_usd)`).
10. Assert: `getByRole('button', { name: 'Kaydet', exact: true })` is visible and enabled.
11. Assert: help text `Limit dolduğunda yeni görevler başlamaz; çalışan görev kesilmez. Şu an "onay iste" modu yok, yalnızca engelleme.` is visible.
12. Assert: text `Kaydedildi.` is NOT visible and no element whose text starts with `⚠` is visible inside the budget card.

### TC-03: Section titles
1. Assert each section title is visible exactly once in the main area, in this order: `Ajan bazında`, `Sağlayıcı bazında`, `Model bazında`, `Günlük`, `Aylık`, `Son görevler`.

### TC-04: Empty state (mocked, deterministic)
1. Open a new page in the same isolated context. Before navigating, register `page.route(matcher, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(emptyUsageFixture) }))`.
2. Navigate to `startUrl`, click `sidebarButton`.
3. Assert: the big value reads `0 token` and `(bildirilen)` is absent.
4. Assert: `Henüz kayıt yok.` appears exactly 6 times (one per section: Ajan bazında, Sağlayıcı bazında, Model bazında, Günlük, Aylık, Son görevler).
5. Assert: no `<table>` element exists in the main area.
6. Assert: `Limit modu` = `off`, both spinbuttons are empty.
7. Take screenshot `usage-empty-state.png`.

### TC-05: Button coverage (safe, non-mutating)
| Button | Action taken | Expected result |
|---|---|---|
| `Kullanım ve Maliyet` (sidebar) | click | h1 `Kullanım ve Maliyet` visible, one `GET /api/usage` |
| `Kullanım ve Maliyet` (sidebar) | click again while already on the view | view stays, no error box, no `Yükleniyor…` left on screen |
| Any other sidebar view, then `Kullanım ve Maliyet` | click away and back | the view re-mounts and sends a new `GET /api/usage` (count +1) |
| `Kaydet` | NOT clicked in this task | covered by T75/T76/T77 |
| `AI sağlayıcısı ekle` | NOT clicked | global banner, out of scope |
| `Kilitle (token'ı unut)`, `Agent Space'i kapat` | NEVER clicked | — |

### TC-06: Negative & edge cases
- Reload the page (`page.reload()`) while on the usage view. Assert: the app returns to the Office view (no URL routing) and the token gate is NOT shown (token is kept in sessionStorage for this tab). Click `sidebarButton` again; assert the h1 is visible.
- Open `http://localhost:8799/` (no hash) in a brand-new isolated context. Assert: the token gate is shown and the `Kullanım ve Maliyet` sidebar button is NOT reachable. Close the context.

## Assertions
- [ ] h1 `Kullanım ve Maliyet` visible after clicking the sidebar button; URL stays `http://localhost:8799/`.
- [ ] `Bu ay` shows `<tokens tr-TR> token`; `(bildirilen)` suffix only when `cost_usd > 0`.
- [ ] `Limit modu` has exactly 2 options and reflects the server mode.
- [ ] Spinbuttons carry `min=1` (tokens) and `min=0 step=0.5` (USD) and reflect server values (empty for null).
- [ ] Help text visible; `Kaydedildi.` not visible before any save.
- [ ] Empty state: `Henüz kayıt yok.` exactly 6 times.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) at any step.

## Screenshots required
- `usage-initial-1280.png` (page initial load)
- `usage-empty-state.png` (mocked empty state)

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND `Kaydet` / forbidden buttons were never clicked.
