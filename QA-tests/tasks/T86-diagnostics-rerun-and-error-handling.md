# T86-diagnostics-rerun-and-error-handling: Re-run diagnostics, loading guard, mocked 500 and recovery

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `diagnostics`) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (export `Diagnostics`; `Err` from `apps/frontend/src/ui/kit`) |
| Flow | Re-run diagnostics with the button; error handling for a failing `/api/diagnostics` and recovery on the next successful run |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799`.
- Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable, never a literal). The app lands on Ofis. Click `getByRole('button', { name: 'Sistem Tanılama', exact: true })`. A reload returns to Ofis.
- Signed in through the token gate as `anonymous`. Each runner uses its own isolated browser context.
- **Safety:** never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation. **Never mock a 401**, because `api.ts` clears the token and reloads on 401. Error states use mocked **500** only. Loading states use `page.route` delays.
- All mocks are `route.fulfill` / delayed `route.continue` on `**/api/diagnostics` only. Remove them with `page.unroute` at the end of each TC.
- Never assert machine-specific detail text (versions, paths, port, counts).

## Test data
- `rerunButton = getByRole('button', { name: /Tanılamayı yeniden çalıştır|Kontrol ediliyor/ })`
- `card` locator = `main div:has(> div > b + span)`
- `idleLabel = "Tanılamayı yeniden çalıştır"`, `busyLabel = "Kontrol ediliyor…"`
- `errDetail = "QA mocked diagnostics failure {runId}"` (`{runId}` is the runner's run id)
- `mock500 = { status: 500, contentType: 'application/json', body: JSON.stringify({ detail: errDetail }) }`
- `expectedErrText = "⚠ " + errDetail`
- `delayMs = 1500`
- `mixedFixture` (200, 4 items, used to prove that the re-run replaces the list):
  ```json
  [
    {"name":"QA ok","status":"ok","detail":"qa detail ok","fix":null},
    {"name":"QA warn","status":"warn","detail":"qa detail warn","fix":"qa-fix-warn"},
    {"name":"QA err","status":"err","detail":"qa detail err","fix":"qa-fix-err"},
    {"name":"QA info","status":"info","detail":"qa detail info","fix":null}
  ]
  ```

## Steps

### TC-01: Happy path: re-run diagnostics
1. Open the view (see Preconditions). Wait until the `card` count is `14` and `rerunButton` reads `idleLabel`.
2. Start counting requests: attach `page.on('request')` and count requests where the URL ends with `/api/diagnostics` and the method is `GET`. Set the counter to `0`.
3. Click `rerunButton`.
4. Assert immediately: `rerunButton` reads `busyLabel` and is disabled.
5. Wait for the `GET /api/diagnostics` response. Assert: status `200`.
6. Assert: `rerunButton` reads `idleLabel` and is enabled.
7. Assert: the `card` count is `14`, and the names equal the 14 names from T85 `expectedNames` in order.
8. Assert: the counter is exactly `1`.
9. Assert: no `⚠ ` error line is rendered between the button and the list.

### TC-02: Re-run guard: the button is disabled during the request (no double submit)
1. Install a delayed route: `page.route('**/api/diagnostics', async r => { await page.waitForTimeout(1500); await r.continue(); })`.
2. Reset the request counter to `0`.
3. Click `rerunButton`. Then immediately attempt 2 more clicks with `{ force: true, timeout: 500 }` and swallow any errors.
4. Assert while pending: `rerunButton` reads `busyLabel`, `toBeDisabled()` passes, and the `card` count is still `14` (old results stay during the reload).
5. Screenshot `T86-rerun-busy`.
6. Wait for the response. Assert: the counter is exactly `1`, the button reads `idleLabel`, and it is enabled.
7. Run `page.unroute('**/api/diagnostics')`.

### TC-03: Re-run replaces the list with the new response
1. Install `page.route('**/api/diagnostics', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mixedFixture) }))`.
2. Click `rerunButton` and wait for the idle label.
3. Assert: the `card` count is exactly `4`, with the names `QA ok`, `QA warn`, `QA err`, `QA info` in order. None of the 14 real names remain.
4. Assert the status labels: `QA ok` = `✔ Tamam`, `QA warn` = `⚠ Dikkat`, `QA err` = `✘ Sorun`, `QA info` = `• Bilgi`.
5. Assert the status colors (inline style): `var(--ok)`, `var(--warn)`, `var(--err)`, `var(--text-3)`.
6. Assert: `QA warn` shows `Öneri:` with `<code>` = `qa-fix-warn`, and `QA err` shows `Öneri:` with `<code>` = `qa-fix-err`. `QA ok` and `QA info` show no `Öneri:`.
7. Screenshot `T86-mixed-statuses`.
8. Run `page.unroute`, click `rerunButton`, and assert the 14 real cards return.

### TC-04: Error handling: mocked 500, button recovery, then a successful run clears the error
1. Install `page.route('**/api/diagnostics', r => r.fulfill(mock500))`.
2. Click `rerunButton`.
3. Assert: an error line with the exact text `expectedErrText` (prefix `⚠ `) is visible. It is rendered after the button and before the first card.
4. Assert: `rerunButton` reads `idleLabel` and is enabled (the button recovers).
5. Note the current `card` count (see T87 TC-01 for the stale-results defect). This TC only checks the error line and the button recovery.
6. Screenshot `T86-error-500`.
7. Click `rerunButton` again while the mock is still installed. Assert: the error line is still `expectedErrText` (not duplicated: exactly 1 matching element) and the button recovers again.
8. Run `page.unroute('**/api/diagnostics')`.
9. Click `rerunButton`. Wait for `200`.
10. Assert: the error line is gone (0 elements with the text `expectedErrText`), the `card` count is `14`, and the button reads `idleLabel`.
11. Screenshot `T86-recovered`.

### TC-05: Error on the initial auto-run (mount)
1. Reload the page (returns to Ofis).
2. Install `page.route('**/api/diagnostics', r => r.fulfill(mock500))` before navigating.
3. Click `getByRole('button', { name: 'Sistem Tanılama', exact: true })`.
4. Assert: `expectedErrText` is visible, the `card` count is `0`, and the button reads `idleLabel` and is enabled.
5. Run `page.unroute`, click `rerunButton`, and assert that the error clears and 14 cards render.

### TC-06: Negative and edge cases
- A 500 response without a JSON `detail` (`r.fulfill({ status: 500, body: 'oops' })`): assert that an error line starting with `⚠ ` is visible and non-empty (it falls back to the status text), and that the button recovers. Run `page.unroute` afterwards.
- Network failure (`r.abort('failed')`): assert that an error line starting with `⚠ ` is visible, the button recovers, and the view does not go blank (the `h1` is still `Sistem Tanılama`). Run `page.unroute` afterwards.

## Assertions
- [ ] Re-run shows `Kontrol ediliyor…` with the button disabled, then `Tanılamayı yeniden çalıştır` with the button enabled.
- [ ] Exactly one `GET /api/diagnostics` per click. Extra forced clicks during busy send nothing.
- [ ] The re-run replaces the list with the new response (4-item fixture renders exactly 4 cards).
- [ ] All 4 status labels and colors render correctly. `Öneri:` + `<code>` appears only for items with a fix.
- [ ] A mocked 500 shows exactly one `⚠ <detail>` line, and the button re-enables.
- [ ] The next successful run clears the error and restores 14 cards.
- [ ] No console errors, except the expected `Failed to load resource ... 500` during the mocked-500 steps and the aborted request in TC-06.
- [ ] No failed network requests (no 4xx/5xx) except the deliberately mocked ones.

## Screenshots required
- `T86-rerun-busy`
- `T86-mixed-statuses`
- `T86-error-500`
- `T86-recovered`

## Pass criteria
All TCs above pass AND no unexpected console/network errors.
