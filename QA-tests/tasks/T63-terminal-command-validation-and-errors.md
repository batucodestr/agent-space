# T63-terminal-command-validation-and-errors: Form validation: `terminal-exec` (empty command, 403 folder, backend errors)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `terminal`) |
| Source | `apps/frontend/src/ui/Terminal.tsx`, `apps/frontend/src/ui/kit.tsx` (`Err`), `apps/backend/app/core.py` / `execution.py` (error texts) |
| Flow | Submit an empty or whitespace command (no request, no error). Run in a folder below level 3 and get a 403 error message (currently the default state). Other backend errors. |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token). The app lands on Office. Click `getByRole('navigation', { name: 'Ana menü' }).getByRole('button', { name: 'Terminal', exact: true })`. A reload returns to Office. The runner uses its own isolated browser context.
- TC-03 uses the **live** backend and needs the default seed: a folder option under a level-2 root (`<work-root>/<project>`). The backend rejects the request before anything executes, and the command is the harmless `echo qa-t63-probe`. If the current seed offers no folder below level 3, run TC-03 with stub `POST /api/exec` → `403 {"detail":"bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)"}`, and say so in the report.
- TC-04 to TC-06 are **stubbed**. The `POST /api/exec` handler always `fulfill`s and never `continue()`s.
- **Safety:** never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `emptyCmd = ""`
- `spacesCmd = "   "` (3 spaces)
- `tabsCmd = "\t\t"`
- `probeCmd = "echo qa-t63-probe"`
- `level2Folder` = the first `Çalışma klasörü` option whose root has level 2 (default seed: `<work-root>/<project>`)
- `err403 = "⚠ bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)"`
- Stubbed error bodies:
  - `outside = 403 {"detail":"bu yol izin verilen klasörlerin dışında"}`
  - `notDir = 400 {"detail":"cwd must be a directory"}`
  - `server500 = 500` with a non-JSON body `Internal Server Error` → the UI falls back to `statusText`
  - `network` = `route.abort('failed')` → `TypeError: Failed to fetch`
- `errLocator = page.locator('div', { hasText: /^⚠ / })` (the `Err` box below the controls row)

## Steps

### TC-01: Empty and whitespace commands are a silent no-op
1. Open the app and click **`Terminal`**. Start counting `POST /api/exec` requests.
2. With the input empty (`emptyCmd`), click **`Çalıştır`**. Assert: 0 POSTs, no `⚠` box, and the header still reads `Bir çalıştırma seçin ya da başlatın`.
3. Fill `spacesCmd`, click **`Çalıştır`**. Assert: 0 POSTs, no `⚠` box, and the input still holds 3 spaces.
4. With `spacesCmd` still present, focus the input and press **Enter**. Assert: 0 POSTs.
5. Fill `tabsCmd` (via `fill`), press **Enter**. Assert: 0 POSTs.
6. Press **ArrowUp** in the input. Assert: the input is unchanged (whitespace was never pushed to history).
7. Informational: there is no visible hint that the command is required. Record it as a UX note, not a failure.

### TC-02: Validation matrix
| Field | Empty value error | Pattern violation | Max-length overflow |
|---|---|---|---|
| `komut` | none: silent no-op, 0 requests (TC-01) | n/a (risky patterns route to approval, see T65) | n/a: no `maxLength` on the client; long input is accepted (TC-05 step 4) |
| `Çalışma klasörü` | disabled option `İzinli klasör yok — Ayarlar'dan ekleyin`; POST still sent with `cwd:""` (T61 TC-05) | folder below level 3 → `err403` (TC-03) | n/a |
| `Makine` | `yerel` default (no error) | n/a | n/a |

### TC-03: Run in a level-2 folder → 403 (live). The current default state.
1. Select `level2Folder` in `Çalışma klasörü` (default selection on the current seed).
2. Fill `probeCmd`, click **`Çalıştır`**.
3. Assert: one `POST /api/exec` with body `{"command":"echo qa-t63-probe","cwd":"<level2Folder>"}` → **403**, response `detail` = `bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)`.
4. Assert: `errLocator` is visible with text exactly `err403`, a red box (`background` = resolved `--err-bg`), directly below the controls row.
5. Assert: **no** run is created. The runs list is unchanged, and still shows `Henüz çalıştırma yok.` if it was empty. The header still reads `Bir çalıştırma seçin ya da başlatın`.
6. Assert: the input **keeps** `echo qa-t63-probe` (it is cleared only on success).
7. Press **ArrowUp** after clearing the input. Assert: the input becomes `echo qa-t63-probe` (failed attempts are still pushed to history; documented behavior).
8. Language check, **FAIL: known defect (low)**: the error text is the raw English backend detail inside a Turkish UI. Expected: a Turkish message such as "Bu klasör 2. seviye izin veriyor; komut çalıştırmak için 3. seviye gerekir". Mark FAIL while the English text is shown.
9. Root-cause link: this 403 is caused by the T61 TC-02 folder-dropdown defect (the folder should not have been offered). Reference it in the report.
10. A11y check, **FAIL: known defect (low)**: assert that the error box has `role="alert"` or an `aria-live` of `assertive`/`polite`, either on itself or on an ancestor. Today it has neither, so screen readers do not announce the error. Mark FAIL.
11. Console: the only expected entry is `Failed to load resource: … 403 (Forbidden)` from `POST /api/exec`. Any other error is a failure.

### TC-04: Error clears on the next successful submit (stubbed)
1. Install `POST /api/exec` → 200 `{"status":"started","run_id":"qa-run-t63"}`, `GET /api/runs` → `[{"id":"qa-run-t63","command":"echo qa-t63-ok","cwd":"/qa","actor":"user","server_id":null,"status":"running","exit_code":null,"started":0}]`, and `GET /api/runs/qa-run-t63` → that run with `"output":[]`.
2. With the TC-03 error still visible, fill `echo qa-t63-ok` and click **`Çalıştır`**.
3. Assert: the `⚠` box disappears, the input clears, and the header starts with `echo qa-t63-ok — running`.

### TC-05: Other backend errors (stubbed)
For each row, reinstall the `POST /api/exec` stub, fill `probeCmd`, click **`Çalıştır`**, and assert:

| Stub | Expected `⚠` text | Input after |
|---|---|---|
| `outside` | `⚠ bu yol izin verilen klasörlerin dışında` | still `echo qa-t63-probe` |
| `notDir` | `⚠ cwd must be a directory` | still `echo qa-t63-probe` |
| `server500` | `⚠ Internal Server Error` (statusText fallback) | still `echo qa-t63-probe` |
| `network` | `⚠ Failed to fetch` | still `echo qa-t63-probe` |

1. Assert after every row: no run is created and the page does not crash (`h1` is still `Terminal`).
2. Record the English texts under the TC-03 step 8 defect.
3. 401 handling (informational, no click needed): an exec 401 clears the token and reloads to the gate (`api.ts`). Do not simulate it here; T01 owns the gate.
4. Long command: fill `"echo " + 2000 × "a"` with the `outside` stub. Assert: the POST body `command` length is 2005, and the row layout has no horizontal page overflow (`document.scrollingElement.scrollWidth <= innerWidth`).

### TC-06: Negative & edge cases
- Double submit: with the stubbed 200 from TC-04, fill `echo qa-t63-dbl` and `dblclick()` **`Çalıştır`**. Record the POST count. The second click sees the input already being cleared, so 1 or 2 POSTs are possible. If it is 2, mark **FAIL: minor defect (no in-flight disabled state)**.
- HTML in a command: with the `outside` stub, run `echo <img src=x onerror=alert(1)>`. Assert: no `dialog` fires and no `img` element is created inside the controls area.

## Assertions
- [ ] Empty or whitespace command: 0 `POST /api/exec`, no error, nothing added to history.
- [ ] A level-2 folder gives 403 and `⚠ bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)`. No run is created and the input is kept.
- [ ] The error clears after a successful submit.
- [ ] Every stubbed backend error is rendered in the `⚠` box without a crash.
- [ ] Known defects recorded: English backend text (TC-03 step 8), `Err` without `role="alert"`/`aria-live` (TC-03 step 10).
- [ ] No stubbed exec request reached the real backend.
- [ ] No console errors in DevTools at any step, except the expected exec 403/400/500/abort resource errors.
- [ ] No failed network requests (no 4xx/5xx) except the expected exec responses.

## Screenshots required
- Initial load
- 403 error state (TC-03)
- Each stubbed error state (TC-05)

## Pass criteria
TC-01, TC-03 steps 1–7 and 11, TC-04 and TC-05 pass AND no unexpected console/network errors. TC-03 steps 8 and 10 are expected to FAIL (known defects) and are reported, not blocking.
