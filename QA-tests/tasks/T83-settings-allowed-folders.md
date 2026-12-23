# T83-settings-allowed-folders: Allowed folders — grant a throwaway folder, change its level, revoke it; validation matrix; known defects

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `settings`, reached through the sidebar button `Ayarlar`) |
| Source | `apps/frontend/src/ui/Settings.tsx` (lines 31-48); backend `apps/backend/app/core.py` `Permissions.add_root` / `remove_root` (lines 100-132), `apps/backend/app/main.py` `POST/DELETE /api/roots` (lines 583-595) |
| Flow | Grant a folder (path + level → `İzin ver`), error path shows the `⚠` text, change the throwaway root's level (instant POST), revoke it with `İzni kaldır` (instant DELETE, no confirm) |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (grants and revokes a throwaway root `<work-root>/qa-{runId}` only) |
| Estimated steps | 60 |

## Preconditions
- App running at `http://localhost:8799`.
- Sign in through the token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). Lands on Office. Reach this view with `getByRole('button', { name: 'Ayarlar', exact: true })`. A reload returns to Office.
- The runner uses its own isolated browser context. The backend and its roots are shared with other runners.
- `<work-root>` = the exact path text of the existing root row (observed: one root, level `2 · YAZMA`). Read it from the page in TC-01 step 3 and use that string everywhere (it is already the real path, so no symlink differences). Never write the machine path into the report; refer to it as `<work-root>`.
- The runner creates the throwaway folders with its own shell before TC-01 and deletes them at the end: `mkdir -p "<work-root>/qa-{runId}/.ssh" "<work-root>/qa-{runId}/.env"` and `printf 'qa' > "<work-root>/qa-{runId}/note.txt"`. Cleanup: `rm -rf "<work-root>/qa-{runId}"` (only this folder).
- **Safety (STRICT):**
  - The existing root `<work-root>` must never be revoked or changed. Never touch its `Seviye` select or its `İzni kaldır` button. Never type `<work-root>` itself (or any path whose real path equals an existing root) into the add row: `POST /api/roots` upserts and would change that root's level.
  - Real grant / level change / revoke is allowed **only** for `<work-root>/qa-{runId}`.
  - `İzni kaldır` has **no confirmation** (KD-4). Before every click verify the row **twice** (see TC-04).
  - Leak guard: if any validation row in TC-02 returns 201, record **FAIL**, then revoke exactly that new row with the TC-04 procedure (only if its path is not `<work-root>`).
  - Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, `Erişim token'ını yenile`, `Claude ile giriş yap`.
- Locators (no unique labels exist, see KD-1 / KD-2):
  - add-row path: `page.getByPlaceholder('/tam/yol/proje-klasörü')`
  - add-row level: `page.getByPlaceholder('/tam/yol/proje-klasörü').locator('xpath=..').getByRole('combobox', { name: 'Seviye' })`
  - root row for path `P`: `page.getByText(P, { exact: true }).locator('xpath=..')` (the path `<span>`'s parent flex row); inside it `getByRole('combobox', { name: 'Seviye' })` and `getByRole('button', { name: 'İzni kaldır' })`
  - error box: the `⚠` text inside the `İzin verilen klasörler` card
- Record every request to `/api/roots` (method, URL, body, status) in `log`. Register `page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); })` for the whole task.

## Test data
- `runId` = short unique id (≤ 8 chars).
- `qaPath = "<work-root>/qa-{runId}"` (created by the runner)
- Valid grant: `path = qaPath`, `level = "2 · YAZMA"` (value `2`)
- Level changes on the qa row: `3 · ÇALIŞTIRMA` (value `3`), then `1 · OKUMA` (value `1`)
- Invalid values (none of them may create a row):
  - `emptyRequired = ""`
  - `spacesOnly = "   "`
  - `relativePath = "relative/qa-{runId}"`
  - `missingDir = "<work-root>/qa-{runId}-missing"`
  - `filePath = "<work-root>/qa-{runId}/note.txt"`
  - `fsRoot = "/"`
  - `homeDir = "~"`
  - `sshDir = "<work-root>/qa-{runId}/.ssh"`
  - `envDir = "<work-root>/qa-{runId}/.env"`

## Steps

### TC-01: Happy path — Grant `qaPath` at level 2
1. Create the throwaway folders (Preconditions). Sign in through the token gate, click sidebar `Ayarlar`.
2. Assert: `İzin verilen klasörler` card shows the help text `Agent Space yalnızca burada eklediğiniz klasörlere dokunabilir. Kimlik bilgisi klasörleri (.ssh, .aws, .env, anahtarlar…) izinli klasörlerin içinde bile engelli kalır. 4. seviye (yönetici) hiçbir klasöre verilmez.`
3. Read the existing root row(s): record each path text and its `Seviye` value as `baseline` (expected: `<work-root>` at `2`). Assert there is no row for `qaPath` yet.
4. Assert: the add-row level select has exactly 3 options `1 · OKUMA`, `2 · YAZMA`, `3 · ÇALIŞTIRMA` (no level 4) and `1 · OKUMA` is selected; the path textbox is empty.
5. Fill the path textbox with `qaPath`. Select `2 · YAZMA` in the add-row level select.
6. Click **`İzin ver`**.
7. Assert: `log` has `POST /api/roots` with body `{ "path": "<work-root>/qa-{runId}", "level": 2 }` → 201 and response `{ path: qaPath, level: 2 }`.
8. Assert: then `GET /api/roots` and `GET /api/audit?limit=60` are re-sent; the path textbox is empty; the add-row level select **still shows `2 · YAZMA`** (the level is not reset; record as observation); no `⚠` box.
9. Assert: a new row with path text exactly `qaPath` exists, its `Seviye` select value is `2`, and it has an `İzni kaldır` button.
10. Assert: the `Denetim kaydı` list contains a line matching `/\[user\] root\.grant .*qa-{runId} → ok$/` near the top.
11. Assert: the `baseline` rows are unchanged (same paths, same levels).
12. Click `Ofis`, then `Ayarlar`. Assert: the `qaPath` row is still present at level `2` (persisted on the backend).
13. Take screenshot `T83-{runId}-granted.png`.

### TC-02: Form validation — `allowed-folder-add` (server-side, real backend, no row created)
There is no client-side validation; each submit sends a real `POST /api/roots` and the backend answers with an error that the UI shows as `⚠ <detail>`. For each row: fill the path, keep level `1 · OKUMA`, click **`İzin ver`** once, assert status and exact box text, then assert: the path textbox still holds the typed value, no new root row appeared, `baseline` rows unchanged.

| # | Path value | Status | Expected `⚠` text |
|---|---|---|---|
| 1 | `emptyRequired` | 400 | `⚠ tam (mutlak) bir yol gerekli` (KD-3: the request is sent at all) |
| 2 | `spacesOnly` | 400 | `⚠ tam (mutlak) bir yol gerekli` |
| 3 | `relativePath` | 400 | `⚠ tam (mutlak) bir yol gerekli` |
| 4 | `missingDir` | 400 | `⚠ not an existing directory` |
| 5 | `filePath` | 400 | `⚠ not an existing directory` |
| 6 | `fsRoot` | 403 | `⚠ refusing filesystem root / home directory: authorize a specific project folder` |
| 7 | `homeDir` | 403 | `⚠ refusing filesystem root / home directory: authorize a specific project folder` |
| 8 | `sshDir` | 403 | `⚠ '.ssh' is a protected credentials location` |
| 9 | `envDir` | 403 | `⚠ '.env' is an environment secrets file` |

After row 9: fill `qaPath` with level `2 · YAZMA` and click `İzin ver` (same level, upsert). Assert: 201, the `⚠` box disappears (`setErr(null)`), still exactly one `qaPath` row. Take screenshot `T83-{runId}-validation-error.png` at row 8.

### TC-03: Change the throwaway root's level (instant POST, no confirm)
1. In the `qaPath` row, select `3 · ÇALIŞTIRMA`.
2. Assert: immediately `POST /api/roots` `{ "path": qaPath, "level": 3 }` → 201, no dialog, no save button; the row shows `3`; the audit list gains a `[user] root.grant … qa-{runId} → ok` line.
3. Select `1 · OKUMA` in the same row. Assert: POST with `level: 1` → 201; row shows `1`.
4. Re-grant through the add row: fill `qaPath`, select `2 · YAZMA`, click `İzin ver`. Assert: 201, still one `qaPath` row (no duplicate), now at `2`.
5. Assert: the `baseline` rows are unchanged.

### TC-04: Destructive — `İzni kaldır` on `qaPath` only (no confirm exists)
1. Verification #1: `row = page.getByText(qaPath, { exact: true }).locator('xpath=..')`. Assert `page.getByText(qaPath, { exact: true })` has count `1`, the row's first `<span>` text is exactly `qaPath`, and it is **not** equal to any `baseline` path.
2. Verification #2 (immediately before the click, re-query the locator): assert again that `row` resolves to one element whose path text is exactly `qaPath` and ends with `/qa-{runId}`. If either check fails, stop and record **BLOCKED (row not verified)**; do not click.
3. Note `dialogs.length`. Click `row.getByRole('button', { name: 'İzni kaldır' })`.
4. Assert: `DELETE /api/roots?path=<encodeURIComponent(qaPath)>` → 200 `{ ok: true }`; `dialogs.length` unchanged (KD-4: no confirmation shown); the `qaPath` row is gone; all `baseline` rows are still present with the same levels; the audit list gains `[user] root.revoke … qa-{runId} → ok`.
5. Click `Ofis`, then `Ayarlar`. Assert: no `qaPath` row.
6. Take screenshot `T83-{runId}-revoked.png`.

### TC-05: Button coverage
| Button / control | Action taken | Expected result |
|---|---|---|
| `İzin ver` (valid `qaPath`) | click | POST 201, row added, field cleared, audit reloaded |
| `İzin ver` (empty path) | click | POST sent, 400, `⚠ tam (mutlak) bir yol gerekli` (KD-3) |
| qa row `Seviye` | change to 3, then 1 | instant POST, row level updates |
| qa row `İzni kaldır` | click (after double verification) | DELETE 200, row removed, **no confirm** (KD-4) |
| existing root `Seviye` / `İzni kaldır` | **never touched** | baseline unchanged |

### TC-06: Known defects (assert current behavior; report as KNOWN DEFECT, or FIXED if behavior changed)
- **KD-1 (a11y) placeholder-only path label:** assert the path textbox has no `<label>`, no `aria-label`, no `aria-labelledby`, and its accessible name equals its placeholder `/tam/yol/proje-klasörü`. Expected (fix): a real label such as `Klasör yolu`.
- **KD-2 (a11y) duplicate `Seviye` names:** with `qaPath` granted (before TC-04), assert `page.getByRole('combobox', { name: 'Seviye' })` has count = number of root rows + 1 (≥ 2), so an unscoped locator is ambiguous. Expected (fix): unique names, e.g. `Seviye: <path>` and `Yeni klasör seviyesi`.
- **KD-3 (UX) `İzin ver` enabled with an empty path:** assert `İzin ver` is enabled while the path textbox is `""` and a click sends `POST /api/roots` (TC-02 row 1). Expected (fix): disabled until the path is non-blank.
- **KD-4 (safety) `İzni kaldır` without confirmation:** proven in TC-04 step 4 (no dialog, DELETE sent at once), unlike `Anahtarı sil`, token rotation and the vault actions. Expected (fix): a confirm naming the folder.

### TC-07: Negative & edge cases
- Level 4 cannot be granted: assert the add-row and row selects never offer a 4th option. API check (rejected, safe): `page.evaluate` a `fetch('/api/roots', { method: 'POST', headers: { 'content-type': 'application/json', 'X-Agent-Space-Token': sessionStorage.getItem('as_token') }, body: JSON.stringify({ path: qaPath, level: 4 }) })` while `qaPath` is **not** granted → 400 `a directory can be granted level 1-3; level 4 is never granted to directories`; then assert no `qaPath` row after remount.
- Path with trailing slash: grant `qaPath + "/"` at level 1. Assert 201 and the row shows `qaPath` without the slash (real path); revoke it with the TC-04 procedure.
- Cleanup (always, in `finally`): if a `qaPath` row still exists, revoke it with the TC-04 double verification (or via `DELETE /api/roots?path=<encoded qaPath>` from `page.evaluate`); then `rm -rf "<work-root>/qa-{runId}"`. Assert the `baseline` rows equal the start state.

## Assertions
- [ ] Add row: path textbox (placeholder `/tam/yol/proje-klasörü`), `Seviye` select defaulting to `1 · OKUMA` with exactly 3 options, `İzin ver`.
- [ ] Valid grant: POST 201, new row at the chosen level, field cleared, audit `root.grant` line.
- [ ] Every invalid path shows the exact `⚠` text from TC-02 and creates no row.
- [ ] Row level change sends an instant POST and updates the row.
- [ ] `İzni kaldır` removes only `qaPath`; no confirm dialog appears (KD-4); audit `root.revoke` line.
- [ ] Known defects KD-1..KD-4 reproduced (or reported FIXED).
- [ ] The existing root `<work-root>` is unchanged at the end.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the expected 400/403 responses in TC-02 and TC-07.

## Screenshots required
- `T83-{runId}-initial.png` — folders card before changes
- `T83-{runId}-granted.png` — `qaPath` row at level 2
- `T83-{runId}-validation-error.png` — `⚠ '.ssh' is a protected credentials location`
- `T83-{runId}-revoked.png` — final state, only the baseline rows

## Pass criteria
All TCs above pass (known defects count as reproduced, not as new failures) AND no unexpected console/network errors AND the baseline roots are unchanged AND the throwaway folder is removed.
