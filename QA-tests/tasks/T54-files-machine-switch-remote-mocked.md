# T54-files-machine-switch-remote-mocked: Switch the 'Makine' select to a mocked remote server and back

| Field | Value |
|---|---|
| Route | `/` (view `files`, no URL routing) |
| Source | `apps/frontend/src/ui/Files.tsx` |
| Flow | Switch machine via the `Makine` select (local or remote). The API base switches to `/api/servers/{sid}` and the view state resets; remote search omits `content=true` |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (the remote server and every remote call are `page.route` mocks; nothing is written) |
| Estimated steps | 36 |

## Preconditions
- App running at `http://localhost:8799`.
- Token holder (role `anonymous`). The token comes from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or logs.
- The runner uses its **own isolated browser context**. Mocks are installed on that page only.
- No URL routing: start at `startUrl`, land on `Ofis`, click sidebar `getByRole('button', { name: 'Dosyalar', exact: true })`. A reload returns to `Ofis`.
- Real state: `GET /api/servers` returns `[]` and one local root `<work-root>` exists. The remote server below exists **only** as a mock. `/api/servers` is fetched when Dosyalar mounts, so install the mocks **before** clicking `Dosyalar`.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token rotation control, `AI sağlayıcısı ekle`, `Kabul et` or `Reddet`. Never open the Sunucular view or register a real server. `Kaydet` is clicked only in TC-04 against the mocked remote write. Every request under `**/api/servers/qa-srv-{runId}/**` must be fulfilled by the mock; the handler never calls `route.continue()`.

## Known-defect convention
Checks marked **[KNOWN DEFECT KD-n]** describe the current, wrong behavior. Assert the current behavior and report it as a known defect, not a new failure. If it already behaves correctly, report "KD-n appears fixed".

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `workRoot = <work-root>` = item 0 of the real `GET /api/roots` (read at runtime)
- `sid = "qa-srv-{runId}"`, `serverName = "qa-uzak-{runId}"` → option text `qa-uzak-{runId} (uzak)`
- `remoteRoot = "/qa-remote-{runId}"` (fake path, exists only in the mock)
- `remoteEntries = [ {name:"proje", type:"dir", size:null, mtime:0, blocked:false, symlink:false}, {name:"id_rsa", type:"file", size:null, mtime:0, blocked:true, symlink:false}, {name:"oku-{runId}.txt", type:"file", size:21, mtime:0, blocked:false, symlink:false} ]`
- `remoteFile = { path: "<remoteRoot>/oku-{runId}.txt", binary: false, size: 21, content: "uzak dosya {runId}\n", sha: 64 × "a" }`
- `remoteHit = [{ path: "<remoteRoot>/oku-{runId}.txt", kind: "name" }]`
- `localFakeHit = [{ path: "<work-root>/qa-sahte-{runId}.txt", kind: "name" }]`, `localFakeFile = { path: "<work-root>/qa-sahte-{runId}.txt", binary: false, size: 5, content: "sahte", sha: 64 × "b" }`

### Mock router (install before clicking Dosyalar)
- `GET **/api/servers` → `200 [{ id: sid, name: serverName, host: "qa.invalid", username: "qa", port: 22, auth_type: "key", max_level: 1 }]`
- `GET **/api/servers/<sid>/roots` → `200 [{ path: remoteRoot, level: 1 }]` (switchable to an error in TC-05)
- `GET **/api/servers/<sid>/fs/list?path=<remoteRoot>` → `200 remoteEntries`; `.../fs/list?path=<remoteRoot>/proje` → `200 []`
- `GET **/api/servers/<sid>/fs/read?path=...oku-{runId}.txt` → `200 remoteFile`
- `GET **/api/servers/<sid>/fs/search**` → `200 remoteHit`
- `PUT **/api/servers/<sid>/fs/write` → `200 { status: "applied", change_id: "qa-{runId}", sha: 64 × "c", diff: "--- a/oku-{runId}.txt\n+++ b/oku-{runId}.txt\n@@ -1 +1 @@\n-uzak dosya {runId}\n+uzak duzenleme {runId}\n" }`
- Any other request under `**/api/servers/<sid>/**` → `404 {"detail":"qa mock: unexpected"}` and log it as a failure.
- Local mocks for TC-01 only: `GET **/api/fs/search**` → `200 localFakeHit`; `GET **/api/fs/read?path=<work-root>/qa-sahte-{runId}.txt` → `200 localFakeFile`. Remove both after TC-01.

### Cleanup (always, in a finally block)
- `page.unrouteAll()`. Nothing to delete: no real data is touched.

## Steps

### TC-01: Build up local state (hits, open file, banner)
1. Install the mock router. Navigate to `startUrl`, click `Dosyalar`.
2. Assert: `Makine` shows `Bu makine (yerel)` and has a second option `qa-uzak-{runId} (uzak)` with value `sid`. Path label `workRoot`.
3. Type `sahte` into `ad/içerik ara`, click `Ara`. Assert: the request is `GET /api/fs/search?path=<work-root>&q=sahte&content=true` and the hit row `/qa-sahte-{runId}.txt` is shown.
4. Click the hit. Assert: header `<work-root>/qa-sahte-{runId}.txt`, textarea `sahte`, `Kaydet` visible. **Do not click `Kaydet`.**
5. Remove the two local mocks.

### TC-02: Happy path — switch to the remote machine
1. Choose `qa-uzak-{runId} (uzak)` in `Makine`.
2. Assert: `GET /api/servers/<sid>/roots` is requested, then `GET /api/servers/<sid>/fs/list?path=<remoteRoot>`.
3. Assert: the state was reset: no hit rows and no `temizle`, header `Bir dosya seçin`, empty textarea, no `Kaydet`, no banner.
4. Assert: the path label equals `remoteRoot`. `İzinli klasöre git` lists exactly one root option `remoteRoot` (the local `<work-root>` option is gone).
5. Assert: the entries are `..`, `▸ proje`, `  id_rsa 🔒`, `  oku-{runId}.txt`.
6. Assert: `  id_rsa 🔒` has `cursor: not-allowed`, and clicking it sends **no** request.
7. Screenshot: `T54-remote-listing`.

### TC-03: Remote browse and search use the remote base
1. Click `▸ proje`. Assert: `GET /api/servers/<sid>/fs/list?path=<remoteRoot>/proje` and the path label `<remoteRoot>/proje`. Click `..`. Assert: path label `remoteRoot`.
2. Type `oku`, click `Ara`. Assert: the request is `GET /api/servers/<sid>/fs/search?path=<remoteRoot>&q=oku` with **no** `content` parameter. Assert: hit row `/oku-{runId}.txt`.
3. Click the hit. Assert: `GET /api/servers/<sid>/fs/read?path=<remoteRoot>/oku-{runId}.txt`, header `<remoteRoot>/oku-{runId}.txt`, textarea `uzak dosya {runId}`.
4. Assert: no request in this TC went to `/api/fs/...` (local base).
5. Record as a finding: remote search is name-only (no content search) and the UI does not say so (the placeholder still reads `ad/içerik ara`).

### TC-04: Remote save goes to the remote base (mocked)
1. Assert: the header starts with `remoteRoot` and the PUT mock is installed.
2. Replace the textarea content with `uzak duzenleme {runId}\n`. Click `Kaydet`.
3. Assert: `PUT /api/servers/<sid>/fs/write` reached the mock with body `{ path: "<remoteRoot>/oku-{runId}.txt", content: "uzak duzenleme {runId}\n", expected_sha: 64 × "a" }`. No `PUT /api/fs/write` was sent.
4. Assert: `Son değişiklik` shows `+uzak duzenleme {runId}`.

### TC-05: Remote failure and switching back to local
1. Change the roots mock to `502 {"detail":"ssh error: qa mocked","code":"remote_error"}`. Choose `Bu makine (yerel)`, then choose `qa-uzak-{runId} (uzak)` again.
2. Assert: banner exactly `⚠ ssh error: qa mocked` (KD-2: English backend text), the path label is empty, there is no `..` entry and the `Ara` button is **disabled** (no directory loaded).
3. Screenshot: `T54-remote-error`.
4. Choose `Bu makine (yerel)`.
5. Assert: the real `GET /api/roots` and `GET /api/fs/list?path=<work-root>` return 200, the banner is cleared, path label `workRoot`, entries include `▸ hesapmakinesi`, `Ara` enabled, header `Bir dosya seçin`.

### TC-06: Control coverage
| Control | Action taken | Expected result |
|---|---|---|
| `Makine` → `qa-uzak-{runId} (uzak)` | select | base `/api/servers/<sid>`, state reset, remote root auto-opened |
| `Makine` → `Bu makine (yerel)` | select | base `/api/`, state reset, local root auto-opened |
| `İzinli klasöre git` (remote) | choose `remoteRoot` | remote `fs/list`, value resets to `''` |
| `Ara` (remote) | click | remote `fs/search` without `content` |
| `Ara` (remote roots failed) | state check | disabled |
| `Kaydet` (remote, mocked) | click | remote `PUT fs/write` |

### TC-07: Negative and edge cases
- Stale hits across machines do **not** happen: after TC-03 step 2 (hits visible), switch to `Bu makine (yerel)`. Assert: the hits are cleared. Contrast with **[KNOWN DEFECT KD-9]** (T52): navigating folders inside one machine keeps stale hits; only a machine change or `temizle` clears them. Record the contrast.
- `GET /api/servers` fails: answer it with `500`, then remount Dosyalar (`Ofis` → `Dosyalar`). Assert: `Makine` has only `Bu makine (yerel)`, the local root still loads, and no banner is shown (the error is swallowed). Never mock a 401.
- **[KNOWN DEFECT KD-4]** Remote entries are clickable `div`s, not keyboard reachable, same as local. Record once.

## Assertions
- [ ] `Makine` lists one `(uzak)` option per server from `GET /api/servers`.
- [ ] After a machine change: hits, open file, banner and directory are reset and roots[0] of the new machine is auto-opened.
- [ ] Every remote list, read, search and write goes to `/api/servers/<sid>/...`; none goes to the local base.
- [ ] Remote search omits `content=true`; local search includes it.
- [ ] A blocked remote entry shows `🔒` and is not clickable.
- [ ] A remote roots failure shows `⚠ {detail}` and disables `Ara` (KD-2 recorded).
- [ ] Switching back to local restores the real `<work-root>` listing.
- [ ] No request under `/api/servers/<sid>/` reached the real backend.
- [ ] No uncaught page errors. No console errors except `Failed to load resource` for the mocked 502 and 500.
- [ ] No failed network requests except the mocked ones.

## Screenshots required
- Page initial load on Dosyalar with the remote option present
- `T54-remote-listing`
- `T54-remote-error`
- Final state back on local (`T54-final`)

## Pass criteria
All TCs above pass (known defects recorded, not counted as failures) AND no unexpected console or network errors AND no mocked-remote request was forwarded to the backend.
