# T80-settings-claude-keyless-card: Claude keyless sign-in card: install state, `Kontrol et` read-only re-check, mocked signed-out and signed-in states

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `settings`, reached through the sidebar button `Ayarlar`) |
| Source | `apps/frontend/src/ui/AIProviders.tsx` (`ClaudeSigninCard`, lines 45-101); backend `GET /api/claude-signin/status`, `POST /api/ai-providers/claude_account/test`, `GET /api/ai-providers/claude_account/models` |
| Flow | Claude keyless card: chip shows install state; with `ant` missing the install block shows brew/curl/windows commands and no login button; `Kontrol et` re-checks status read-only; mocked states cover "installed, not signed in" and "signed in" |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (every mutating request is mocked or blocked) |
| Estimated steps | 42 |

## Preconditions
- App running at `http://localhost:8799`.
- Sign in through the token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). Lands on Office. Reach this view with `getByRole('button', { name: 'Ayarlar', exact: true })`. A reload returns to Office.
- The runner uses its own isolated browser context; all `page.route` mocks live only in that context.
- **Safety (STRICT):** never click `Claude ile giriş yap` (it starts a real browser login on the host and polls for 3 minutes). Before the first navigation install a safety net: `page.route('**/api/claude-signin/login', r => { hits.login++; r.abort(); })`. At the end assert `hits.login === 0`. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or `Erişim token'ını yenile`.
- Also install a guard for real provider writes: `page.route('**/api/ai-providers/**', r => r.request().method() === 'GET' ? r.fallback() : (hits.providerWrite++, r.abort()))` registered **first** (so mocks registered later take priority). Every mocked TC below registers its own handlers after it. At the end, `hits.providerWrite` counts only unmocked writes and must be `0`.
- Mocks take effect on mount: after changing a route, switch views (`Ofis` → `Ayarlar`) to remount the card.
- Live state observed during analysis: `ant` is not installed (`installed: false`, `signed_in: false`). If the live status differs (`installed: true`), mark TC-01 **SKIPPED (ant installed on this host)** and rely on the mocked TC-03 for the install-block checks.

## Test data
- `runId` = short unique id (≤ 8 chars).
- Install commands (exact text):
  - `brew = "brew install anthropics/tap/ant"`
  - `curl = "curl -fsSL https://platform.claude.com/install/ant.sh | sh"`
  - `windows = "Windows: github.com/anthropics/anthropic-cli/releases › ant_<sürüm>_windows_amd64.zip içindeki ant.exe'yi PATH'teki bir klasöre koyun"` (shown under the label `Windows:`; compare against the live `install.windows` value from the status response)
- Mock `statusNotInstalled = { installed: false, signed_in: false, workspace: null, install: { brew, curl, windows } }`
- Mock `statusNoWindows = { installed: false, signed_in: false, workspace: null, install: { brew, curl } }`
- Mock `statusSignedOut = { installed: true, signed_in: false, workspace: null, install: {} }`
- Mock `statusSignedIn = { installed: true, signed_in: true, workspace: "QA Workspace {runId}", install: {} }`
- Mock `statusSignedInNoWs = { installed: true, signed_in: true, workspace: null, install: {} }`
- Mock `models = [{ id: "claude-qa-model-a", name: "QA A" }, { id: "claude-qa-model-b", name: "QA B" }]`
- Mock `testOk = { verified: true, models: 2, last_error: null }`
- Mock `statusError = HTTP 500 { detail: "qa mocked status failure" }`

## Steps

### TC-01: Happy path — Live keyless card with `ant` missing
1. Sign in through the token gate, then click sidebar `Ayarlar`.
2. Assert: `.signin-card` contains the title `Claude hesabıyla bağlan` and a chip `API anahtarı gerekmez` with class `chip ok`.
3. Assert: the status chip (second `.chip` in the first row) briefly reads `Kontrol ediliyor…`, then reads `ant kurulu değil` and has class `warn`.
4. Assert: `.signin-card .install` is visible and contains, in order: `Masaüstü uygulamasında ant hazır gelir; kaynaktan çalıştırıyorsanız bir kez kurun, sonra "Kontrol et"e basın:`, `macOS / Linux (Terminal):`, `<code>` with `brew`, `ya da`, `<code>` with `curl`, `Windows:`, `<code>` with the `windows` value. Exactly 3 `<code>` elements inside `.install`.
5. Assert: no button named `Claude ile giriş yap` and no combobox named `Claude varsayılan model` exist in the card.
6. Assert: button `Kontrol et` (class `ghost-btn`) is visible and enabled.
7. Assert: the footer text starts with `Kullanım, giriş yaptığınız Claude Console çalışma alanına yazılır.` and ends with either `(Claude Code bu bilgisayarda kurulu).` or `(Claude Code bu bilgisayarda bulunamadı).` (depends on the host; record which one).
8. Start recording requests. Click **`Kontrol et`**.
9. Assert: exactly one `GET /api/claude-signin/status` returns 200; **no** non-GET request is sent (no `POST /api/ai-providers/claude_account/test`, no login); the chip still reads `ant kurulu değil`; no `⚠` error box appears in the card.
10. Take screenshot `T80-{runId}-not-installed.png`.

### TC-02: Mocked — not installed, no Windows command
1. `page.route('**/api/claude-signin/status', r => r.fulfill({ json: statusNoWindows }))`. Click `Ofis`, then `Ayarlar`.
2. Assert: `.install` has exactly 2 `<code>` elements (`brew`, `curl`) and no `Windows:` label.
3. Remove the route.

### TC-03: Mocked — installed, not signed in (login button rendered, never clicked)
1. `page.route('**/api/claude-signin/status', r => r.fulfill({ json: statusSignedOut }))`. Remount (`Ofis` → `Ayarlar`).
2. Assert: chip reads `Giriş yapılmadı` and has neither class `ok` nor `warn`; `.install` is not rendered.
3. Assert: button `Claude ile giriş yap` (class `primary-btn`) is visible and enabled. **Do not click it.** Assert `hits.login === 0`.
4. Click `Kontrol et`. Assert: one mocked status call, no test call, chip unchanged.
5. Take screenshot `T80-{runId}-signed-out-mock.png`. Remove the route.

### TC-04: Mocked — signed in, model selection
1. Register mocks (after the guard):
   - `**/api/claude-signin/status` → `statusSignedIn`
   - `**/api/ai-providers/claude_account/test` (POST) → `testOk`; count `hits.test`
   - `**/api/ai-providers/claude_account/models` (GET) → `models`
   - `**/api/ai-providers/claude_account` (PUT) → `{ ok: true }`; capture the JSON body into `puts[]`
2. Remount (`Ofis` → `Ayarlar`).
3. Assert: chip reads `Bağlı · QA Workspace {runId}` and has class `ok`; `.install` and `Claude ile giriş yap` are absent.
4. Assert: if the live `claude_account` entry has `verified: false`, exactly one mocked POST test call was sent on mount (`hits.test === 1`); if `verified: true`, none.
5. Assert: combobox `Claude varsayılan model` is enabled; its disabled placeholder option reads `Varsayılan model seçin`; the other options are exactly `claude-qa-model-a`, `claude-qa-model-b`.
6. Select `claude-qa-model-b`. Assert: `puts` has one entry equal to `{ "default_model": "claude-qa-model-b" }` sent to `/api/ai-providers/claude_account`; no `⚠` box; the select shows `claude-qa-model-b`.
7. Click `Kontrol et`. Assert: one status call, then one more mocked POST test call, then a mocked models call; chip still `Bağlı · QA Workspace {runId}`.
8. Take screenshot `T80-{runId}-signed-in-mock.png`.
9. Swap the status mock to `statusSignedInNoWs`, remount. Assert: chip reads exactly `Bağlı`.
10. Swap the models mock to return `[]`, remount. Assert: `Claude varsayılan model` is disabled and its placeholder reads `Modeller yükleniyor…`.
11. Remove all TC-04 routes.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kontrol et` (live, not installed) | click | 1 × `GET /api/claude-signin/status` 200, no POST, chip `ant kurulu değil` |
| `Kontrol et` (mocked signed in) | click | status + mocked test + mocked models; chip `Bağlı · …` |
| `Claude ile giriş yap` (mocked signed out) | **never clicked** | visible and enabled only; `hits.login === 0` |
| `Claude varsayılan model` (mocked) | select `claude-qa-model-b` | mocked PUT `{default_model}` |

### TC-06: Negative & edge cases
- Status error: `page.route('**/api/claude-signin/status', r => r.fulfill({ status: 500, json: { detail: 'qa mocked status failure' } }))`, remount. Assert: chip stays `Kontrol ediliyor…`, a `⚠ qa mocked status failure` box renders inside `.signin-card`, `Kontrol et` stays enabled. Click `Kontrol et`: the same box text remains (error reset, then set again). Remove the route.
- Test failure when signed in: mock status `statusSignedIn`, test → `{ verified: false, last_error: "qa mocked: not verified" }`, models `[]`. Click `Kontrol et`. Assert: no crash; the card still renders; record whether any error text shows (the `Kontrol et` path ignores `last_error`; it is only shown by the login flow). Remove routes.
- Never mock a 401 (the app clears the token and reloads).

## Assertions
- [ ] Static chip `API anahtarı gerekmez` (class `chip ok`) always visible.
- [ ] Live, ant missing: chip `ant kurulu değil` (class `warn`); install block with brew / curl / Windows commands; no `Claude ile giriş yap`; no model select.
- [ ] `Kontrol et` is read-only when not signed in: only `GET /api/claude-signin/status`.
- [ ] Mocked signed out: chip `Giriş yapılmadı`, login button visible (never clicked).
- [ ] Mocked signed in: chip `Bağlı · <workspace>`, model select lists the mocked models, selection sends a mocked PUT.
- [ ] `hits.login === 0` and `hits.providerWrite === 0` at the end.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the deliberately mocked 500 in TC-06.

## Screenshots required
- `T80-{runId}-not-installed.png` — live install block
- `T80-{runId}-signed-out-mock.png` — mocked signed-out with login button
- `T80-{runId}-signed-in-mock.png` — mocked signed-in with model select
- `T80-{runId}-status-error.png` — status error box

## Pass criteria
All TCs above pass (TC-01 may be SKIPPED only if `ant` is installed on the host) AND no unexpected console/network errors AND no login or unmocked provider write was sent.
