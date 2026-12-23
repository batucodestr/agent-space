# T52-files-search: Form validation — file-search: search by name and content, open a hit, clear with 'temizle'

| Field | Value |
|---|---|
| Route | `/` (view `files`, no URL routing) |
| Source | `apps/frontend/src/ui/Files.tsx` (backend: `apps/backend/app/files.py` `search()`) |
| Flow | Search by name or content in the current dir, open a hit, clear the hits with `temizle`; invalid and edge inputs for the search box |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (it creates and deletes only its own throwaway folder) |
| Estimated steps | 40 |

## Preconditions
- App running at `http://localhost:8799`.
- Token holder (role `anonymous`). The token comes from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or logs.
- The runner uses its **own isolated browser context**. Never share a page with another runner.
- No URL routing: start at `startUrl`, land on `Ofis`, click sidebar `getByRole('button', { name: 'Dosyalar', exact: true })`. A reload returns to `Ofis`.
- Seed state: one allowed root `<work-root>` (level 2) containing `hesapmakinesi`. Parallel runners may have their own `qa-*` folders; every search term below contains `{runId}` so they cannot collide.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token rotation control, `AI sağlayıcısı ekle`, `Kaydet`, `Kabul et` or `Reddet`.

## Known-defect convention
Checks marked **[KNOWN DEFECT KD-n]** describe the current, wrong behavior. Assert the current behavior and report it as a known defect, not a new failure. If it already behaves correctly, report "KD-n appears fixed".

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `workRoot = <work-root>` = `path` of item 0 of `GET /api/roots` (read at runtime)
- `qaDir = "<work-root>/hesapmakinesi/qa-{runId}"`
- Seed files:
  - `<qaDir>/notlar-{runId}.txt` with content `"satir-1 qa-icerik-{runId}\nsatir-2 merhaba\n"`
  - `<qaDir>/alt/derin-{runId}.txt` with content `"baska satir\nicerikx-{runId} burada\n"`
  - `<qaDir>/ornek-{runId}.bin` with bytes `51 41 00 42 49 4E 01 02` (API: content `"QA\u0000BIN\u0001\u0002"`)
- Queries:
  - `nameQuery = "notlar-{runId}"` → name hit `/notlar-{runId}.txt` (no line number)
  - `contentQuery = "qa-icerik-{runId}"` → content hit `/notlar-{runId}.txt:1`
  - `deepContentQuery = "ICERIKX-{runId}"` (upper case; search is case-insensitive) → content hit `/alt/derin-{runId}.txt:2`
  - `noHitQuery = "zzqq-yok-{runId}"` → 0 hits
  - `emptyQuery = ""`
  - `specialQuery = "%&?#+/ {runId}"` → 0 hits, request URL-encoded
  - `longQuery = 1000 × "q"` → 0 hits

### Seeding (setup, before TC-01)
From `context.request` with header `x-agent-space-token: ${QA_TOKEN}`: `GET /api/roots` for `workRoot`, then one `PUT /api/fs/write` `{ path, content }` per seed file. Assert each returns 200 `status: "applied"` (parent folders are created). Shell alternative: create the same files on disk.

### Cleanup (always, in a finally block)
- Remove every `page.route` handler.
- Delete `qaDir` recursively on disk (no delete endpoint). Without shell access, report `qaDir` as data left behind.
- Report the `applied` change rows and audit rows from the seeding PUTs as data left behind.

## Steps

### TC-01: Happy path — search by content, open the hit, clear the hits
1. Navigate to `startUrl`, click `Dosyalar`. Click `▸ hesapmakinesi`, then `▸ qa-{runId}`. Assert: path label `qaDir`.
2. Fill the input with placeholder `ad/içerik ara` with `contentQuery`.
3. Click **`Ara`**.
4. Assert: `GET /api/fs/search?path=<qaDir>&q=qa-icerik-{runId}&content=true` (URL-encoded) returns 200 with exactly one hit `{ path: "<qaDir>/notlar-{runId}.txt", kind: "content", line: 1 }`.
5. Assert: the hit list shows exactly one row `/notlar-{runId}.txt:1` and a `temizle` element after it.
6. Click the hit row `/notlar-{runId}.txt:1`.
7. Assert: `GET /api/fs/read?path=<qaDir>/notlar-{runId}.txt` returns 200, the header reads `<qaDir>/notlar-{runId}.txt` and the textarea shows `satir-1 qa-icerik-{runId}` on its first line. **Do not click `Kaydet`.**
8. Assert: the hit list is still shown after opening a hit.
9. Click `temizle`. Assert: the hit list and `temizle` are gone; the entries list is unchanged.
10. Screenshot: `T52-content-hit`.

### TC-02: Name hits, nested content hits, root-level search
1. In `qaDir`, search `nameQuery` with `Ara`. Assert: one row `/notlar-{runId}.txt` with no `:line` suffix (`kind: "name"`).
2. Search `deepContentQuery`. Assert: one row `/alt/derin-{runId}.txt:2` (subfolders are searched; matching is case-insensitive).
3. Search `ornek-{runId}`. Assert: one row `/ornek-{runId}.bin`. Click it. Assert: the card `İkili dosya (8 bayt)` is shown.
4. Choose `<work-root>` in `İzinli klasöre git`. Click `temizle` if hits are shown. Search `nameQuery` from the root. Assert: one row `/hesapmakinesi/qa-{runId}/notlar-{runId}.txt`.

### TC-03: Form validation — `file-search`
The search box has no client-side validation, no max length and no pattern. The table lists what happens today.

| Input | Action | Expected (current) result |
|---|---|---|
| `emptyQuery` in `qaDir` | click `Ara` | request sent with `q=` and `content=true`; 200 with **every** file under `qaDir` (an empty string matches every name): rows `/alt/derin-{runId}.txt`, `/notlar-{runId}.txt`, `/ornek-{runId}.bin` in any order. **[KNOWN DEFECT KD-6]** an empty query is allowed and sent; it should be blocked or ignored |
| `noHitQuery` | click `Ara` | 200 `[]`; nothing is rendered, no "Sonuç yok" style message, no `temizle`. **[KNOWN DEFECT KD-7]** no empty state, so "no results" looks the same as "search not run" |
| `noHitQuery` right after a search with hits | click `Ara` | the previous hits disappear and nothing replaces them (KD-7) |
| `specialQuery` | click `Ara` | request URL has the query encoded (no raw `&`, `?` or `#`), 200 `[]`, no page error |
| `longQuery` | click `Ara` | 200 `[]`, no page error, layout does not break |
| `nameQuery` + Enter key | press `Enter` in the input | **no** `GET /api/fs/search` request is sent and no hits appear. **[KNOWN DEFECT KD-8]** Enter does not search because there is no `<form>` |

Screenshot: `T52-zero-hits` (after `noHitQuery`).

### TC-04: Stale hits after navigation
1. In `qaDir`, search `nameQuery`. Assert: one row `/notlar-{runId}.txt`.
2. Click `▸ alt`. Assert: the path label is `<qaDir>/alt`.
3. **[KNOWN DEFECT KD-9]** The hit list is still shown after navigating, and its text no longer matches the folder: the row now shows the full path `<qaDir>/notlar-{runId}.txt` (the `dir` prefix no longer matches). Assert the row is still there and record it.
4. Click `..`. Assert: path label `qaDir`, and the stale row reads `/notlar-{runId}.txt` again.
5. Click the stale row. Assert: it still opens `<qaDir>/notlar-{runId}.txt` (hits hold absolute paths).
6. Click `temizle`.
7. Screenshot: `T52-stale-hits`.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Ara` | click with a query | `GET /api/fs/search` with `path=<current dir>`, `q`, `content=true` (local) |
| `Ara` | enabled check | enabled once a directory is loaded |
| hit row | click | `GET /api/fs/read` of the hit path, header shows it |
| `temizle` | mouse click | hits cleared, no network request |

### TC-06: Accessibility checks
1. **[KNOWN DEFECT KD-5]** The search input's only name is its placeholder `ad/içerik ara` (no `<label>`, `aria-label`, `id` or `name`). Assert: the input has no `aria-label` attribute and no associated `<label>`. Record it.
2. **[KNOWN DEFECT KD-10]** `temizle` is an `<a>` with no `href`. Assert: `getByRole('link', { name: 'temizle' })` has count 0, and pressing `Tab` repeatedly from the search input never focuses `temizle`. Record it.
3. **[KNOWN DEFECT KD-4]** Hit rows are `div`s with no role or `tabindex`; `Tab` never focuses them. Record it.
4. Assert: `Ara` is a real `<button>` and is reachable by `Tab`. Press `Space` on it with focus and assert a search request is sent.

### TC-07: Negative and edge cases
- Search server error: `page.route('**/api/fs/search**', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"qa mocked failure"}' }))`. Click `Ara`. Assert: banner exactly `⚠ qa mocked failure`; any previous hits stay on screen. Remove the route. Never mock a 401.
- Search forbidden: `page.route('**/api/fs/search**', r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"detail":"bu yol izin verilen klasörlerin dışında"}' }))`. Click `Ara`. Assert: banner `⚠ bu yol izin verilen klasörlerin dışında` (KD-2: English). Remove the route.
- Banner clearing: after the mocked error, click `▸ alt`. Assert: the banner is cleared by the successful `fs/list`.
- Blocked names are never returned: with shell access, create `<qaDir>/secrets.json` on disk, then search `secrets`. Assert: 200 `[]`. Skip and note when there is no shell access.

## Assertions
- [ ] Local search requests carry `path=<current dir>`, `q=<query>` and `content=true`.
- [ ] Name hits render as `<relative path>`; content hits render as `<relative path>:<line>`.
- [ ] Clicking a hit opens the file in the right pane.
- [ ] `temizle` clears the hits.
- [ ] KD-2, KD-4, KD-5, KD-6, KD-7, KD-8, KD-9, KD-10 recorded with evidence.
- [ ] No uncaught page errors at any step.
- [ ] No console errors except `Failed to load resource` for the mocked 500 and 403.
- [ ] No failed network requests except the mocked ones.
- [ ] Cleanup removed `qaDir` (or reported as left behind).

## Screenshots required
- Page initial load on Dosyalar
- `T52-content-hit`
- `T52-zero-hits`
- `T52-stale-hits`
- Mocked error banner (`T52-search-error`)

## Pass criteria
All TCs above pass (known defects recorded, not counted as failures) AND no unexpected console or network errors AND cleanup ran.
