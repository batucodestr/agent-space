# T50-files-open-text-and-binary: Open a seeded text file and a seeded binary file in the viewer

| Field | Value |
|---|---|
| Route | `/` (view `files`, no URL routing) |
| Source | `apps/frontend/src/ui/Files.tsx` (backend: `apps/backend/app/files.py`) |
| Flow | Open a text file: path in the header, content in the textarea, `Kaydet` shown. Open a binary file: card `İkili dosya (N bayt)`, no `Kaydet` |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (it creates and deletes only its own throwaway folder) |
| Estimated steps | 32 |

## Preconditions
- App running at `http://localhost:8799`.
- Token holder (role `anonymous`). The token comes from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or logs.
- The runner uses its **own isolated browser context**. Never share a page with another runner.
- The app has no URL routing. Start at `startUrl`, land on `Ofis`, click sidebar `getByRole('button', { name: 'Dosyalar', exact: true })`. A reload returns to `Ofis`.
- Seed state: one allowed root `<work-root>` (level 2, read/write) containing `hesapmakinesi`.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token rotation control, `AI sağlayıcısı ekle`, `Kabul et` or `Reddet`. **Do not click `Kaydet` in this task** (saving is T51). Files are written only inside `qaDir`, which this task creates and deletes.

## Known-defect convention
Checks marked **[KNOWN DEFECT KD-n]** describe the current, wrong behavior. Assert the current behavior and report it as a known defect, not a new failure. If it already behaves correctly, report "KD-n appears fixed".

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `workRoot = <work-root>` = `path` of the first item of `GET /api/roots` (read at runtime, never hard-coded)
- `qaDir = "<work-root>/hesapmakinesi/qa-{runId}"`
- `textName = "notlar-{runId}.txt"`, `textPath = "<qaDir>/notlar-{runId}.txt"`
- `textContent = "satir-1 qa-icerik-{runId}\nsatir-2 merhaba\n"`
- `binName = "ornek-{runId}.bin"`, `binPath = "<qaDir>/ornek-{runId}.bin"`
- `binBytes = 51 41 00 42 49 4E 01 02` (8 bytes, contains a NUL so the backend reports `binary: true`). Expected card text: `İkili dosya (8 bayt)`
- `strayText = "qa-stray-text"`

### Seeding (setup, before TC-01)
Seed with the API from the runner's own context (`context.request`), sending header `x-agent-space-token: ${QA_TOKEN}`:
1. `GET http://localhost:8799/api/roots` and take `workRoot` from item 0.
2. `PUT http://localhost:8799/api/fs/write` with JSON `{ "path": textPath, "content": textContent }`. Assert 200 and `status = "applied"`. The backend creates `qaDir` (parent dirs are created on write).
3. `PUT http://localhost:8799/api/fs/write` with JSON `{ "path": binPath, "content": "QA\u0000BIN\u0001\u0002" }` (the JSON escapes encode to exactly `binBytes`). Assert 200.
4. Alternative when the runner has shell access: create `qaDir` and the two files directly on disk with the same content and bytes.

### Cleanup (always, in a finally block)
- Delete `qaDir` recursively on disk (the app has no delete endpoint). If the runner has no shell access, report `qaDir` as data left behind.
- Report as data left behind: the `applied` change rows and audit rows created by the seeding PUTs (they cannot be deleted).

## Steps

### TC-01: Happy path: open the seeded text file
1. Navigate to `startUrl`, click sidebar `Dosyalar`. Assert: heading level 1 `Dosyalar`, path label `workRoot`.
2. Click `▸ hesapmakinesi`, then click `▸ qa-{runId}`.
3. Assert: the path label equals `qaDir`.
4. Assert: the entries are, in this order: `..`, `  ornek-{runId}.bin`, `  notlar-{runId}.txt` (files sorted by lower-case name; each file name has two leading spaces).
5. Click the entry `  notlar-{runId}.txt`.
6. Assert: `GET /api/fs/read?path=<textPath>` returns 200 with `binary: false`, `size` equal to the UTF-8 byte length of `textContent` (it depends on the length of `runId`), a non-empty `sha`, and `content` equal to `textContent`.
7. Assert: the editor header span reads exactly `textPath` (the resolved absolute path).
8. Assert: the textarea value equals `textContent`.
9. Assert: the `Kaydet` button is visible next to the header. **Do not click it.**
10. Assert: no error banner and no `Son değişiklik` heading.
11. Screenshot: `T50-text-file-open`.

### TC-02: Open the seeded binary file
1. Click the entry `  ornek-{runId}.bin`.
2. Assert: `GET /api/fs/read?path=<binPath>` returns 200 with `binary: true`, `size: 8` and no `content` or `sha`.
3. Assert: the header reads `binPath`.
4. Assert: the card text is exactly `İkili dosya (8 bayt)`.
5. Assert: no textarea is rendered and there is no `Kaydet` button.
6. Screenshot: `T50-binary-card`.

### TC-03: Switch back to the text file
1. Click `  notlar-{runId}.txt` again.
2. Assert: the binary card is gone, the textarea is back with value `textContent`, the header reads `textPath`, and `Kaydet` is visible.

### TC-04: Stray editor text before a file is opened
1. Reload the page (returns to `Ofis`). Click `Dosyalar`. Assert: header `Bir dosya seçin`, no `Kaydet`.
2. Type `strayText` into the textarea.
3. **[KNOWN DEFECT KD-3]** The textarea is editable with no file selected. Record it.
4. Navigate to `qaDir` and click `  notlar-{runId}.txt`.
5. Assert: the textarea value equals `textContent` (the stray text was replaced without warning). Record this as part of KD-3.

### TC-05: Button and entry coverage
| Control | Action taken | Expected result |
|---|---|---|
| `▸ qa-{runId}` | click | path label `qaDir` |
| `  notlar-{runId}.txt` | click | header `textPath`, textarea `textContent`, `Kaydet` visible |
| `  ornek-{runId}.bin` | click | card `İkili dosya (8 bayt)`, no textarea, no `Kaydet` |
| `Kaydet` | not clicked | visible only for the text file |
| `..` (inside qaDir) | click | path label `<work-root>/hesapmakinesi`, the open file stays in the right pane |

### TC-06: Negative and edge cases
- Blocked entry (optional, only when the runner has shell access): create an empty file `<qaDir>/.env` on disk, then choose `<work-root>` in `İzinli klasöre git` and drill back into `qaDir`. Assert: the entry reads `  .env 🔒`, it has `cursor: not-allowed`, and clicking it sends **no** `GET /api/fs/read` request. Without shell access skip this and note "blocked entry not covered".
- File removed after listing: with shell access, delete `<qaDir>/ornek-{runId}.bin` on disk while it is still listed, then click it. Assert: `GET /api/fs/read` returns 404 and the banner reads `⚠ not found: <binPath>`; the header keeps the previously open file. **[KNOWN DEFECT KD-2]** The banner is English backend text in a Turkish UI. Record it. Re-seed is not needed afterwards.
- Opening a file is not keyboard reachable: **[KNOWN DEFECT KD-4]** file entries are `div`s with no role or `tabindex`. Assert that `Tab` never focuses `  notlar-{runId}.txt`. Record it.
- **[KNOWN DEFECT KD-5]** The textarea showing `textContent` has no accessible name. Record it.

## Assertions
- [ ] Seeding PUTs return 200 with `status: "applied"`.
- [ ] `qaDir` lists `..`, `  ornek-{runId}.bin`, `  notlar-{runId}.txt` in that order.
- [ ] Text file: header `textPath`, textarea `textContent`, `Kaydet` visible.
- [ ] Binary file: card `İkili dosya (8 bayt)`, no textarea, no `Kaydet`.
- [ ] Switching between them swaps the card and the textarea correctly.
- [ ] KD-2 (if hit), KD-3, KD-4, KD-5 recorded.
- [ ] `qaDir` deleted in cleanup (or reported as left behind).
- [ ] No console errors and no uncaught page errors, except those from the optional "file removed" edge case.
- [ ] No failed network requests (4xx/5xx) except the expected one in the optional edge case.

## Screenshots required
- Page initial load on Dosyalar
- `T50-text-file-open`
- `T50-binary-card`
- Final state after TC-03

## Pass criteria
All TCs above pass (known defects recorded, not counted as failures) AND no unexpected console or network errors AND cleanup ran.
