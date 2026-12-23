# T49-files-browse-navigate: Open Dosyalar, browse the allowed root, drill in, go up, and hit the '..' boundary at the root

| Field | Value |
|---|---|
| Route | `/` (view `files`, no URL routing) |
| Source | `apps/frontend/src/ui/Files.tsx` (backend: `apps/backend/app/files.py`, `apps/backend/app/core.py`) |
| Flow | Open Files from the sidebar, roots load and roots[0] is auto-listed; drill into `▸ hesapmakinesi`; go up with `..`; `..` at the allowed root gives a 403 banner; `İzinli klasöre git` jumps back and clears the banner |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799`.
- Token holder (role `anonymous`). The token comes from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or logs.
- The runner uses its **own isolated browser context** (for example `browser.newContext({ viewport: { width: 1440, height: 900 } })`). Never share a page with another runner.
- The app has no URL routing. A reload returns to the Office view (`Ofis`). Reach this view again with the sidebar button `Dosyalar`.
- Seed state: exactly one allowed root (call it `<work-root>`, level 2) that contains the directory `hesapmakinesi`. Other runners may have created `qa-*` folders inside `hesapmakinesi` at the same time. Never assert that `hesapmakinesi` is empty.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token rotation control, `AI sağlayıcısı ekle`, `Kaydet`, `Kabul et` or `Reddet`. This task makes **no** changes. The only deliberate step outside the allowed root is the single `..` click in TC-03.

## Known-defect convention
Checks marked **[KNOWN DEFECT KD-n]** describe the current, wrong behavior. The runner asserts the current behavior and reports the item as a known defect, not as a new failure. If the behavior is already the correct one, report "KD-n appears fixed" and do not fail the task.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"` (fill in the env var value at runtime)
- `workRoot = <work-root>` = `path` of the first item of `GET /api/roots`. Read it at runtime from the network log. Never hard-code it.
- `subDir = "<work-root>/hesapmakinesi"`
- `introPrefix = "İzin verilen klasörlerdeki dosyalara göz atın"`
- `forbiddenText = "⚠ bu yol izin verilen klasörlerin dışında"`
- `noFileHeader = "Bir dosya seçin"`
- `strayText = "qa-stray-text"` (typed into the editor with no file open, TC-05)

## Steps

### TC-01: Happy path: open Dosyalar and see roots[0] listed
1. Create a fresh isolated browser context and page. Start recording console messages, page errors and network responses.
2. Navigate to `startUrl`. Assert: heading level 1 is `Ofis`.
3. In navigation `Ana menü`, click `getByRole('button', { name: 'Dosyalar', exact: true })`.
4. Assert: heading level 1 is `Dosyalar`. The URL is still `http://localhost:8799/`.
5. Assert: the intro paragraph starting with `introPrefix` is visible. Its full text is `İzin verilen klasörlerdeki dosyalara göz atın, arayın ve düzenleyin. Ajanların önerdiği değişiklikler burada fark (diff) olarak görünür; siz kabul etmeden dosyaya yazılmaz.`
6. Assert, from the network log: `GET /api/servers` 200, `GET /api/changes?status=pending` 200, `GET /api/roots` 200, then `GET /api/fs/list?path=<work-root>` 200. Every request carries the header `x-agent-space-token`. Check only that it is present; never log the value.
7. Assert: `getByRole('combobox', { name: 'Makine' })` is visible, its selected option is `Bu makine (yerel)` and its value is `''`.
8. Assert: `getByRole('combobox', { name: 'İzinli klasöre git' })` is visible, its value is `''`, its first option is `İzinli klasöre git…`, and it has one option per root from `GET /api/roots` (one option today: `<work-root>`).
9. Assert: the path label (mono text under the two selects) equals `workRoot`.
10. Assert: the entries list shows `..` and then `▸ hesapmakinesi`.
11. Assert: the `Ara` button is enabled.
12. Assert: the editor header reads `Bir dosya seçin`. There is no `Kaydet` button. A textarea is visible and empty.
13. If `GET /api/changes?status=pending` returned `[]`: assert the text `İncelemenizi bekleyen ajan düzenlemeleri` is absent. If it returned items (from another runner), skip this check and note it.
14. Screenshot: `T49-initial-load`.

### TC-02: Drill into a directory and come back up
1. Click the entry `▸ hesapmakinesi`.
2. Assert: `GET /api/fs/list?path=<work-root>/hesapmakinesi` returns 200.
3. Assert: the path label equals `subDir`.
4. Assert: `..` is the first entry. Every other entry (if any) is a folder named `qa-*` created by a parallel runner.
5. Click `..`.
6. Assert: `GET /api/fs/list?path=<work-root>` returns 200, the path label equals `workRoot` again and `▸ hesapmakinesi` is listed.
7. Screenshot: `T49-subdir`.

### TC-03: '..' at the allowed root (the single deliberate outside-root check)
1. While the path label equals `workRoot`, click `..` **once**.
2. Assert: `GET /api/fs/list?path=<parent of work-root>` returns **403**.
3. Assert: the error banner text is exactly `forbiddenText`.
4. Assert: the path label still equals `workRoot` and the entries are unchanged (`..`, `▸ hesapmakinesi`).
5. **[KNOWN DEFECT KD-1]** `..` is offered at the allowed root and leads straight to a 403 banner. The correct behavior is to hide or disable `..` at a root. Record it.
6. **[KNOWN DEFECT KD-2]** The banner text is the English backend message `bu yol izin verilen klasörlerin dışında` inside a Turkish UI. Record it.
7. Screenshot: `T49-forbidden-banner`.
8. Do not click `..` again.

### TC-04: Jump with 'İzinli klasöre git' clears the banner
1. With the banner from TC-03 visible, choose the option `<work-root>` in `İzinli klasöre git`.
2. Assert: `GET /api/fs/list?path=<work-root>` returns 200.
3. Assert: the error banner is gone.
4. Assert: the `İzinli klasöre git` combobox value is back to `''` (the placeholder `İzinli klasöre git…` is shown).
5. Drill into `▸ hesapmakinesi`, then choose `<work-root>` in `İzinli klasöre git` again. Assert: the path label equals `workRoot`.

### TC-05: Editor with no file open
1. Assert: the header reads `noFileHeader` and there is no `Kaydet` button.
2. Click into the textarea and type `strayText`.
3. **[KNOWN DEFECT KD-3]** The textarea is editable and accepts `strayText` even though no file is selected. The correct behavior is disabled or read-only with an empty-state hint. Record it.
4. Assert: no network request is sent by typing, and still no `Kaydet` button is shown.
5. Select all and delete the typed text so the editor is empty again.

### TC-06: Button and control coverage
| Control | Action taken | Expected result |
|---|---|---|
| `Makine` select | read only (one option) | value `''`, option `Bu makine (yerel)`. Remote switching is covered in T54 |
| `İzinli klasöre git` select | choose `<work-root>` | lists `<work-root>`, value resets to `''` |
| `▸ hesapmakinesi` | click | path label `subDir` |
| `..` (inside subDir) | click | path label `workRoot` |
| `..` (at root) | click once | 403 and `forbiddenText`, path unchanged (KD-1, KD-2) |
| `Ara` | enabled check only | enabled once a directory is loaded. Search is covered in T52 |
| `Kaydet` | not present | absent with no file open |

### TC-07: Accessibility and keyboard checks
1. Press `Tab` from the `İzinli klasöre git` select until focus leaves the left pane. Record every element that gets focus.
2. **[KNOWN DEFECT KD-4]** `..` and `▸ hesapmakinesi` are clickable `div`s with no role, no `tabindex` and no key handler. They never get focus and cannot be used with Enter or Space. Assert: `getByRole('button', { name: '..' })` and `getByRole('link', { name: '..' })` both have count 0. Record it.
3. **[KNOWN DEFECT KD-5]** The search input has no label (placeholder `ad/içerik ara` only, no `aria-label`, `id` or `name`). The editor textarea has no accessible name. Assert: the textarea's computed accessible name is empty. Record both.
4. Assert: both selects have accessible names (`Makine`, `İzinli klasöre git`).

### TC-08: Negative and edge cases
- Reload the page while on Dosyalar. Assert: the app returns to `Ofis` (heading level 1 `Ofis`) and the token is kept (no unlock prompt). Click `Dosyalar` again. Assert: the path label equals `workRoot` (state was reset; no leftover subDir or banner).
- Switch to sidebar `Ofis`, then back to `Dosyalar`. Assert: `GET /api/roots` is fetched again and the path label equals `workRoot`.

## Assertions
- [ ] Heading level 1 `Dosyalar` is visible after clicking sidebar `Dosyalar`; the URL stays `http://localhost:8799/`.
- [ ] The intro paragraph begins with `İzin verilen klasörlerdeki dosyalara göz atın`.
- [ ] `Makine` defaults to `Bu makine (yerel)`.
- [ ] `İzinli klasöre git` lists every root path from `GET /api/roots` and its value stays `''`.
- [ ] On load the path label equals roots[0].path and the entries include `▸ hesapmakinesi`.
- [ ] `▸ hesapmakinesi` changes the path label to `<work-root>/hesapmakinesi`; `..` returns to the root.
- [ ] `..` at the root shows `⚠ bu yol izin verilen klasörlerin dışında` with the path label unchanged (KD-1, KD-2).
- [ ] Choosing the root in `İzinli klasöre git` clears the banner.
- [ ] With no file open the header reads `Bir dosya seçin` and there is no `Kaydet`.
- [ ] `Ara` is enabled once a directory is loaded.
- [ ] KD-3, KD-4, KD-5 recorded with evidence.
- [ ] No uncaught page errors. The only console error allowed is the one `Failed to load resource ... 403 (Forbidden)` from TC-03.
- [ ] No failed network requests (4xx/5xx) except the single expected 403 in TC-03.

## Screenshots required
- `T49-initial-load`
- `T49-subdir`
- `T49-forbidden-banner`
- Final state after TC-04 (`T49-final`)

## Pass criteria
All TCs above pass (known defects recorded, not counted as failures) AND no unexpected console or network errors.
