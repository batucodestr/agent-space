# T51-files-edit-save: Destructive — Kaydet: edit a scratch text file, save it, see the diff, and hit a sha conflict

| Field | Value |
|---|---|
| Route | `/` (view `files`, no URL routing) |
| Source | `apps/frontend/src/ui/Files.tsx` (backend: `apps/backend/app/files.py`, `PUT /api/fs/write`) |
| Flow | Edit and save a file: `PUT fs/write` with `expected_sha` shows the `Son değişiklik` diff; a sha mismatch shows the Err banner |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (writes, but only to a file inside this task's own `qaDir`) |
| Estimated steps | 40 |

## Preconditions
- App running at `http://localhost:8799`.
- Token holder (role `anonymous`). The token comes from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or logs.
- The runner uses its **own isolated browser context**. Never share a page with another runner.
- No URL routing: start at `startUrl`, land on `Ofis`, click sidebar `getByRole('button', { name: 'Dosyalar', exact: true })`. A reload returns to `Ofis`.
- Seed state: one allowed root `<work-root>` (level 2, read/write) containing `hesapmakinesi`.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token rotation control, `AI sağlayıcısı ekle`, `Kabul et` or `Reddet`. **Click `Kaydet` only while the header shows a path inside `qaDir`.** Before every `Kaydet` click, assert the header text starts with `qaDir`; if not, stop the task.
- `Kaydet` has no confirmation dialog, so there is no "cancel confirm" path to test. The cancel path is "edit, then re-open the file without saving" (TC-04).

## Known-defect convention
Checks marked **[KNOWN DEFECT KD-n]** describe the current, wrong behavior. Assert the current behavior and report it as a known defect, not a new failure. If it already behaves correctly, report "KD-n appears fixed".

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `workRoot = <work-root>` = `path` of the first item of `GET /api/roots` (read at runtime)
- `qaDir = "<work-root>/hesapmakinesi/qa-{runId}"`
- `textPath = "<qaDir>/kayit-{runId}.txt"`, entry text `  kayit-{runId}.txt`
- `originalContent = "satir-1 qa-{runId}\nsatir-2 merhaba\n"`
- `editedContent = "satir-1 qa-{runId}\nsatir-2 duzenlendi {runId}\nsatir-3 eklendi\n"`
- `secondEdit = editedContent + "satir-4 ikinci kayit\n"`
- `externalContent = "dis-degisiklik {runId}\n"` (written behind the UI's back, TC-03)
- `conflictEdit = "ui-catisma {runId}\n"`
- `discardEdit = "kaydedilmeyecek {runId}\n"` (TC-04)
- `tooLarge = 2 * 1024 * 1024 + 1` × `"a"` (2 097 153 bytes; over the 2 MiB `MAX_READ` limit, under the 5 MiB body limit)
- `conflictText = "⚠ dosya, okunduktan sonra diskte değişti; yeniden açıp tekrar deneyin"`
- `tooLargeText = "⚠ içerik çok büyük"`

### Seeding (setup, before TC-01)
From the runner's own context (`context.request`) with header `x-agent-space-token: ${QA_TOKEN}`:
1. `GET http://localhost:8799/api/roots`, take `workRoot` from item 0.
2. `PUT http://localhost:8799/api/fs/write` with `{ "path": textPath, "content": originalContent }`. Assert 200, `status: "applied"`. This creates `qaDir`.
3. Shell alternative: create `qaDir` and `kayit-{runId}.txt` on disk with `originalContent`.

### Cleanup (always, in a finally block)
- Remove every `page.route` handler.
- Delete `qaDir` recursively on disk (no delete endpoint exists). Without shell access, report `qaDir` as data left behind.
- Report as data left behind: the `applied` change rows and audit rows created by every successful write (they cannot be deleted).

## Steps

### TC-01: Happy path — edit the file and save it
1. Navigate to `startUrl`, click `Dosyalar`. Click `▸ hesapmakinesi`, then `▸ qa-{runId}`. Assert: path label `qaDir`.
2. Click `  kayit-{runId}.txt`. Assert: header `textPath`, textarea value `originalContent`, `Kaydet` visible. Capture `sha1` from the `GET /api/fs/read` response.
3. Replace the textarea content with `editedContent` (`fill`).
4. Assert: the header starts with `qaDir`. Click **`Kaydet`**.
5. Assert: exactly one `PUT /api/fs/write` is sent with JSON body `{ "path": textPath, "content": editedContent, "expected_sha": sha1 }`, and it returns 200 with `status: "applied"`, a `sha` (call it `sha2`, different from `sha1`) and a non-empty `diff`.
6. Assert: the heading `Son değişiklik` is visible, and the diff below it contains `-satir-2 merhaba`, `+satir-2 duzenlendi {runId}` and `+satir-3 eklendi`, with the file labels `a/kayit-{runId}.txt` and `b/kayit-{runId}.txt`.
7. Assert: no error banner. The textarea still holds `editedContent`.
8. Screenshot: `T51-saved-diff`.

### TC-02: Persistence and a second save with the updated sha
1. Edit the textarea to `secondEdit`. Assert the header starts with `qaDir`. Click `Kaydet`.
2. Assert: the PUT body has `expected_sha = sha2` (the UI kept the sha from the first save), the response is 200 (no false conflict), and `Son değişiklik` now shows `+satir-4 ikinci kayit`.
3. Reload the page. Assert: heading `Ofis`. Click `Dosyalar`, navigate to `qaDir`, click `  kayit-{runId}.txt`.
4. Assert: the textarea value equals `secondEdit` (saved to disk). Assert: `Son değişiklik` is not shown (a fresh open clears the diff).

### TC-03: SHA conflict — the dosya, okunduktan sonra diskte değişti; yeniden açıp tekrar deneyin
1. With `kayit-{runId}.txt` open in the UI (content `secondEdit`), write behind the UI: `context.request.put('/api/fs/write', { path: textPath, content: externalContent })` with the token header and **no** `expected_sha`. Assert 200.
2. In the UI, replace the textarea content with `conflictEdit`. Assert the header starts with `qaDir`. Click `Kaydet`.
3. Assert: `PUT /api/fs/write` returns **409** and the banner text is exactly `conflictText`.
4. **[KNOWN DEFECT KD-2]** The conflict message is English backend text inside a Turkish UI, and it does not say how to recover. Record it.
5. Assert: the textarea still holds `conflictEdit` (the user's edit is not lost) and on disk the file still holds `externalContent` (check with `GET /api/fs/read`).
6. Click `  kayit-{runId}.txt` in the entries list. Assert: the banner is cleared and the textarea shows `externalContent`.
7. Screenshot: `T51-conflict-banner`.

### TC-04: Discard path — edit without saving
1. Replace the textarea content with `discardEdit`. Do **not** click `Kaydet`.
2. Click `  kayit-{runId}.txt` again.
3. Assert: no `PUT` was sent, and the textarea shows `externalContent` (the unsaved edit was dropped).
4. Record as an observation: there is no "unsaved changes" warning when the edit is dropped.

### TC-05: Editor "validation" matrix
The editor has no client-side validation; all limits are enforced by the backend.

| Case | Input | Action | Expected result |
|---|---|---|---|
| Empty content | `""` | header starts with `qaDir`, click `Kaydet` | 200; `Son değişiklik` shows only `-` lines; the file is empty on disk. Then re-seed it with `externalContent` via `Kaydet` (200) |
| No-op save | content unchanged | click `Kaydet` | 200 with `diff: ""`; `Son değişiklik` is **not** shown. Record as an observation: a no-op save gives no feedback at all |
| Over max size | `tooLarge` (use `fill`) | click `Kaydet` | 400, banner exactly `tooLargeText` (KD-2: English). Nothing written: `GET /api/fs/read` still returns the previous content |
| Unicode | `"çğıöşü İĞÜŞÖÇ ✓\n"` | click `Kaydet` | 200; reopen the file, textarea shows the same text unchanged |

### TC-06: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kaydet` (text file in qaDir) | click | `PUT /api/fs/write` 200, `Son değişiklik` diff |
| `Kaydet` (after external change) | click | 409, `conflictText` |
| `Kaydet` (binary file) | not present | absent (covered in T50) |
| `Kaydet` (no file) | not present | absent with header `Bir dosya seçin` |

### TC-06b: Negative and edge cases
- Network failure on save: `page.route('**/api/fs/write', r => r.abort('failed'))`, edit the textarea, click `Kaydet`. Assert: a banner starting with `⚠ ` is shown, the textarea keeps the edit and nothing changes on disk. Record the exact banner text. Remove the route.
- Server error on save: `page.route('**/api/fs/write', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"qa mocked failure"}' }))`. Click `Kaydet`. Assert: banner exactly `⚠ qa mocked failure`. Remove the route. Never mock a 401 (the app clears the token and reloads on 401).
- Stale diff after an error: after a successful save (diff visible), cause the 500 mock above. Assert and record: the old `Son değişiklik` diff stays visible next to the error banner.
- **[KNOWN DEFECT KD-5]** The editor textarea has no accessible name. Record it.

## Assertions
- [ ] The save PUT carries `path`, `content` and `expected_sha` equal to the last-read or last-saved sha.
- [ ] A successful save shows `Son değişiklik` with the correct `-`/`+` lines.
- [ ] A second save uses the new sha and does not conflict.
- [ ] The saved content survives a reload and a re-open.
- [ ] A sha mismatch returns 409 and shows `⚠ dosya, okunduktan sonra diskte değişti; yeniden açıp tekrar deneyin` without losing the user's edit (KD-2).
- [ ] Over-size content returns 400 `⚠ içerik çok büyük` and nothing is written.
- [ ] Every `Kaydet` click happened with a header inside `qaDir`.
- [ ] Cleanup removed `qaDir` (or it is reported as left behind), plus change and audit rows reported.
- [ ] No console errors except the expected `Failed to load resource` lines for the 409, 400, 500 and aborted requests.
- [ ] No failed network requests except those expected above.

## Screenshots required
- Page initial load on Dosyalar
- `T51-saved-diff`
- `T51-conflict-banner`
- Over-size error banner (`T51-too-large`)
- Final state after TC-02 reload (`T51-persisted`)

## Pass criteria
All TCs above pass (known defects recorded, not counted as failures) AND no unexpected console or network errors AND cleanup ran.
