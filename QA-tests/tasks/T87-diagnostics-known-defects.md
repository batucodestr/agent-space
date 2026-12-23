# T87-diagnostics-known-defects: Known defects: stale results, unknown status crash, duplicate keys, no loading placeholder, no aria-busy/live

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `diagnostics`) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (export `Diagnostics`, status map `ST`) |
| Flow | Reproduce and track the known defects of the Diagnostics view |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 32 |

## How to grade this task
Each TC below is a **KNOWN DEFECT** check. For each one the runner records exactly one outcome:
- `KNOWN-DEFECT reproduced`: the current (defective) behavior is observed. This does **not** fail the task. Report it as a known defect with a screenshot.
- `FIXED`: the expected (correct) behavior is observed. This does not fail the task. Report it so the defect can be closed.
- Any other behavior (for example a different crash, a hang, or a different error) is a **FAIL**.

## Preconditions
- App running at `http://localhost:8799`.
- Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable, never a literal). The app lands on Ofis. Reach the view with `getByRole('button', { name: 'Sistem Tanılama', exact: true })`. A reload returns to Ofis.
- Signed in through the token gate as `anonymous`. Each runner uses its own isolated browser context.
- **Safety:** never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation. Never mock a 401. Only `**/api/diagnostics` is mocked (fulfill or delayed continue). Run `page.unroute` after each TC and reload to reset any crashed view.
- Collect `page.on('pageerror')` and `page.on('console')` (type `error` and `warning`) for each TC.
- Never assert machine-specific detail text.

## Test data
- `rerunButton = getByRole('button', { name: /Tanılamayı yeniden çalıştır|Kontrol ediliyor/ })`
- `card` locator = `main div:has(> div > b + span)`
- `mock500 = { status: 500, contentType: 'application/json', body: JSON.stringify({ detail: "QA stale check {runId}" }) }`
- `unknownStatusFixture` (200):
  ```json
  [
    {"name":"QA known","status":"ok","detail":"qa detail","fix":null},
    {"name":"QA unknown","status":"unknown","detail":"qa detail unknown","fix":null}
  ]
  ```
- `duplicateNameFixture` (200):
  ```json
  [
    {"name":"QA dup","status":"ok","detail":"qa dup first","fix":null},
    {"name":"QA dup","status":"warn","detail":"qa dup second","fix":"qa-fix-dup"}
  ]
  ```
- `delayMs = 1500`

## Steps

### TC-01: KNOWN DEFECT: stale results stay visible under the error after a failed re-run
1. Open the view. Wait until there are 14 cards and the button is idle.
2. Install `page.route('**/api/diagnostics', r => r.fulfill(mock500))`. Click `rerunButton`. Wait for the button to read `Tanılamayı yeniden çalıştır`.
3. Assert: the `⚠ QA stale check {runId}` line is visible.
4. Observe the list below the error:
   - **Expected (correct):** the old cards are cleared, or they are clearly marked as stale/outdated (for example a "son başarılı sonuç" note or dimmed cards).
   - **Current known behavior:** all 14 previous cards are still rendered unchanged under the error, with nothing marking them as outdated (`setR` is not cleared in the `catch`).
5. Record the outcome. Screenshot `T87-stale-results`.
6. Run `page.unroute`.

### TC-02: KNOWN DEFECT: an unknown status crashes the view (mocked `status: "unknown"`)
1. Reload (returns to Ofis). Install `page.route('**/api/diagnostics', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(unknownStatusFixture) }))`.
2. Click `Sistem Tanılama`.
3. Observe:
   - **Expected (correct):** the view stays rendered. `h1` reads `Sistem Tanılama`, and both cards render. `QA unknown` shows a fallback label (for example the raw status or `• Bilgi`), and no `pageerror` is raised.
   - **Current known behavior:** `ST["unknown"]` is undefined, so rendering throws (a `pageerror` like `Cannot read properties of undefined (reading 'c')`). The Diagnostics content blanks: no intro, no button, no cards. The app may show a blank main area or an error boundary.
4. Record: whether a `pageerror` fired (with its message), whether `h1`/intro/`rerunButton` are still visible, and the card count.
5. Screenshot `T87-unknown-status`.
6. Run `page.unroute` and reload. Assert: the app returns to Ofis and the view opens normally with 14 cards. A crash must not persist after a reload. If it does, this TC is a FAIL.

### TC-03: KNOWN DEFECT: duplicate check names used as React keys
1. Reload. Install a fulfill route with `duplicateNameFixture`. Open the view.
2. Observe:
   - **Expected (correct):** 2 cards render (`qa dup first` and `qa dup second`) with no React key warning in the console.
   - **Current known behavior:** cards are keyed by `name`, so the console logs a React warning containing `Encountered two children with the same key` (`QA dup`).
3. Click `rerunButton` once (same fixture). Assert: the card count is still exactly `2` (no duplicated or leftover nodes). If the count is not 2, record it as part of the defect.
4. Record the console warning text if present. Screenshot `T87-duplicate-keys`.
5. Run `page.unroute`.

### TC-04: KNOWN DEFECT: no loading placeholder on the initial load
1. Reload. Install a delayed route: `page.route('**/api/diagnostics', async r => { await page.waitForTimeout(1500); await r.continue(); })`.
2. Click `Sistem Tanılama`. Within 300 ms observe the area below the button:
   - **Expected (correct):** a visible loading placeholder (for example a `Yükleniyor…` text, a spinner or skeleton cards) in addition to the button label.
   - **Current known behavior:** the only loading cue is the disabled button reading `Kontrol ediliyor…`. The area below it is empty (0 cards, no placeholder text, no spinner).
3. Record the outcome. Screenshot `T87-no-placeholder`.
4. Wait for the load to finish (14 cards) and run `page.unroute`.

### TC-05: KNOWN DEFECT: no aria-busy / aria-live for screen readers
1. Install the same delayed route as TC-04. Click `rerunButton`.
2. While pending, read: `rerunButton.getAttribute('aria-busy')`, and look for any `[aria-live]` or `role=status|alert` element inside `main` (exclude the global onboarding banner, which is outside the Diagnostics content).
   - **Expected (correct):** the button or the list container has `aria-busy="true"` while pending. A live region announces completion (for example "Tanılama tamamlandı") or the error.
   - **Current known behavior:** `aria-busy` is absent (null), and no Diagnostics-owned live region exists. The `Err` line also has no `role="alert"`.
3. After completion, re-check: `aria-busy` is absent or `"false"`, and no completion announcement exists.
4. Record the attribute values. Run `page.unroute`.

### TC-06: Negative and edge cases (new observations, same grading)
- **Non-array 200 body** (`body: '{}'`): expected behavior is an error line or an empty state, not a crash. The likely current behavior is that `r.map is not a function` throws and the view blanks. Record the outcome, then run `page.unroute` and reload.
- **Empty fix string** (`[{"name":"QA emptyfix","status":"warn","detail":"d","fix":""}]`): record whether a warn card without an `Öneri:` line renders. Currently `""` is falsy, so no `Öneri:` is shown. This is informational. Run `page.unroute` afterwards.

## Assertions
- [ ] Each of TC-01 to TC-05 is recorded as `KNOWN-DEFECT reproduced` or `FIXED`, with a screenshot.
- [ ] After every crash scenario, `page.unroute` + reload restores a working view with 14 cards.
- [ ] No console errors, except the expected `pageerror`s / React warnings in TC-02, TC-03 and TC-06, and the `500` resource error in TC-01.
- [ ] No failed network requests (no 4xx/5xx) except the deliberately mocked 500.

## Screenshots required
- `T87-stale-results`
- `T87-unknown-status`
- `T87-duplicate-keys`
- `T87-no-placeholder`

## Pass criteria
All TCs above end in `KNOWN-DEFECT reproduced` or `FIXED` (no third outcome), the view recovers after every reload, AND no unexpected console/network errors.
