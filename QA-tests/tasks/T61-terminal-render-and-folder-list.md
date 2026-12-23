# T61-terminal-render-and-folder-list: Terminal renders; Makine / Çalışma klasörü lists only runnable folders

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `terminal`) |
| Source | `apps/frontend/src/ui/Terminal.tsx` |
| Flow | Navigate to Terminal via the sidebar and see the intro, runs list, controls and empty output pane; folder dropdown contents; switch Makine to a remote server |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 32 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The hash is stripped from the URL after load and the token is kept in `sessionStorage['as_token']`. The app lands on Office (`h1` = `Ofis`).
- Reach this view with `page.getByRole('navigation', { name: 'Ana menü' }).getByRole('button', { name: 'Terminal', exact: true })`. A reload returns to Office, so after every reload click `Terminal` again.
- The runner uses its own isolated browser context.
- Live seed (as observed by the analysis; read it at runtime, do not hard-code): `GET /api/roots` has one root `<work-root>` at level 2, and `GET /api/projects` has one project `<work-root>/<project>` (`server_id: null`) under it. `GET /api/servers` returns `[]`. Record the actual values in the report.
- **Safety:** this task runs no command. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation. TC-04 and TC-05 are fully stubbed with `page.route` and never reach a real server.

## Test data
- `liveRoots` = body of the real `GET /api/roots` (captured with `page.waitForResponse`)
- `liveProjects` = body of the real `GET /api/projects`
- `expectedOptions(sid)` = `[...projects.filter(p => (p.server_id ?? '') === sid).map(p => p.path), ...roots.filter(r => r.level >= 3).map(r => r.path)]`, de-duplicated (this is what the code builds)
- `correctOptions(sid)` = only the paths whose most specific containing root has `level >= 3` (this is what the user needs)
- Stub set A (bug reproduction, TC-04):
  - `GET /api/roots` → `[{"path":"/qa/l2","level":2},{"path":"/qa/l3","level":3},{"path":"/qa/l1","level":1}]`
  - `GET /api/projects` → `[{"id":"qa-p1","name":"qa-l2-proj","path":"/qa/l2/app","server_id":null},{"id":"qa-p2","name":"qa-l3-proj","path":"/qa/l3/app","server_id":null},{"id":"qa-p3","name":"qa-remote-proj","path":"/srv/qa/app","server_id":"qa-srv1"}]`
  - `GET /api/servers` → `[{"id":"qa-srv1","name":"qa-srv1"}]`
  - `GET /api/servers/qa-srv1/roots` → `[{"path":"/srv/qa","level":3},{"path":"/srv/ro","level":2}]`
  - `POST /api/exec` → record the `postDataJSON()` and fulfill `403 {"detail":"bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)"}`. Always `fulfill`, never `continue()`.
- Stub set B (empty, TC-05): `GET /api/roots` → `[]`, `GET /api/projects` → `[]`, plus the same `POST /api/exec` recorder (fulfill `400 {"detail":"tam (mutlak) bir yol gerekli"}`).
- `introText = "Komutları bu makinede ya da bağlı bir sunucuda çalıştırın ve çıktıyı canlı izleyin. Riskli bulunan komutlar çalışmadan önce Onaylar ekranına düşer. Komutlar yalnızca izin verilmiş klasörlerde çalışır."`
- `noFolderText = "İzinli klasör yok — Ayarlar'dan ekleyin"`

## Steps

### TC-01: Happy path: open Terminal and check the initial render
1. Open `http://localhost:8799/#token=${QA_TOKEN}`. Assert: `h1` = `Ofis` and `location.hash` is empty.
2. Start collecting requests, then click **`Terminal`** in `Ana menü`.
3. Assert: topbar `h1` = `Terminal`, sub-title = `Komut çalıştırın, çıktıyı canlı izleyin`, and the chip reads `Canlı`.
4. Assert: the `Terminal` nav button has `aria-current="page"`.
5. Assert: `p.intro` text = `introText`.
6. Assert: the runs card (`div:has(> b:text-is("Çalıştırmalar"))`) is visible. If `GET /api/runs` returned `[]`, it contains `Henüz çalıştırma yok.`. Otherwise it has one row per run and no empty text.
7. Assert: `getByRole('combobox', { name: 'Makine' })` has value `""` and selected label `yerel`.
8. Assert: `getByRole('combobox', { name: 'Çalışma klasörü' })` is visible, and its value equals the first entry of `expectedOptions("")` (or `""` when that list is empty).
9. Assert: `getByRole('textbox', { name: 'komut (seçili klasörde sizin adınıza çalışır)' })` is visible and empty.
10. Assert: `getByRole('button', { name: 'Çalıştır', exact: true })` is visible and enabled.
11. Assert: the output header span reads `Bir çalıştırma seçin ya da başlatın` and the `<pre>` is empty.
12. Assert: no `⚠` error box is visible and no `Onay gerekli` card is visible when `GET /api/approvals?status=pending` returned `[]`.
13. Assert the network: `GET /api/servers`, `GET /api/runs`, `GET /api/approvals?status=pending`, `GET /api/roots` and `GET /api/projects` all return 200. Each request carries the header `X-Agent-Space-Token` and has no token in its URL. Record that `/api/servers`, `/api/runs` and `/api/approvals` are each requested twice on mount (informational).

### TC-02: Folder dropdown lists only folders where a command can run (live seed). Currently FAILS.
1. Read the `<option>` texts of `Çalışma klasörü`. Assert: they equal `expectedOptions("")` in order (this confirms the source formula).
2. For each option, find the most specific root in `liveRoots` that contains it. Assert: that root's `level` is `>= 3`.
3. Expected: every offered folder grants level 3. Observed in the analysis: `<work-root>/<project>` is offered under a level-2 root, so any run there returns 403 (the run itself is covered in T63 TC-03). If any offered option sits under a root with level < 3, mark **FAIL: known defect (folder dropdown offers project folders under a level-2 root; Terminal.tsx line 14 filters roots by level but not project paths)**.
4. Screenshot the open dropdown.

### TC-03: Navigation round trip
1. Click `Ofis` in `Ana menü`, then click `Terminal` again. Assert: the view re-renders with the same defaults as TC-01 (Makine `yerel`, empty input, header `Bir çalıştırma seçin ya da başlatın`).
2. Reload the page. Assert: `h1` = `Ofis` (no URL routing) and the token gate is **not** shown (the token persists in sessionStorage). Click `Terminal` and assert `h1` = `Terminal`.

### TC-04: Folder filter and Makine switch (stub set A)
1. Install stub set A before `page.goto`. Open the app and click `Terminal`.
2. Assert: `Makine` options are exactly `yerel`, `qa-srv1` (values `""` and `qa-srv1`).
3. With `yerel` selected, assert the `Çalışma klasörü` options. Code (`expectedOptions("")`) produces `/qa/l2/app`, `/qa/l3/app`, `/qa/l3`. Correct is `/qa/l3/app`, `/qa/l3`.
   - Assert: `/qa/l1` and `/qa/l2` (roots below level 3) are **not** offered. This passes today.
   - Assert: `/qa/l2/app` is **not** offered. This currently FAILS (same defect as TC-02).
   - Assert: `/srv/qa/app` (another server's project) is **not** offered.
4. Assert: the default selected folder is the first option. Record it: today it is `/qa/l2/app`, the folder that cannot run. Note that the defect also makes the default selection fail.
5. Select `Makine` = `qa-srv1`. Assert: one `GET /api/projects` and one `GET /api/servers/qa-srv1/roots` request fire, and **no** `GET /api/roots` fires for this change.
6. Assert: the `Çalışma klasörü` options are exactly `/srv/qa/app`, `/srv/qa` (in that order), `/srv/ro` is absent, and the selected value resets to `/srv/qa/app`.
7. Type `echo qa-t61` into the command input and click **`Çalıştır`**. Assert: exactly one stubbed `POST /api/exec` with body `{"command":"echo qa-t61","cwd":"/srv/qa/app","server_id":"qa-srv1"}`. Assert the stubbed 403 renders `⚠ bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)` (fine for this TC, it only checks the request body).
8. Select `Makine` = `yerel`. Assert: `GET /api/roots` fires, the folder options return to the `yerel` list, and the selected value resets to its first entry.
9. Type `echo qa-t61b`, click **`Çalıştır`**. Assert: the recorded body has **no** `server_id` key (`server_id: undefined` is dropped by `JSON.stringify`).

### TC-05: Empty folder list (stub set B)
1. Install stub set B before `page.goto`. Open the app and click `Terminal`.
2. Assert: `Çalışma klasörü` has exactly one option, `noFolderText`, which is `disabled` and has value `""`. The select value is `""`.
3. Type `echo qa-t61c` and click **`Çalıştır`**.
4. Expected: no request is sent when there is no folder (the button is disabled or a hint is shown). Record the observed behavior. Today a `POST /api/exec` with `cwd: ""` is sent and `⚠ tam (mutlak) bir yol gerekli` (stubbed text) is shown. If a POST is sent, mark **FAIL: minor defect (Çalıştır is not disabled when no folder is allowed)**.

### TC-06: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Terminal` (sidebar) | click | `h1` = `Terminal`, `aria-current="page"` |
| `Çalıştır` | click with stub set A | one POST with the selected cwd and server_id (TC-04) |
| `Durdur` | n/a | not rendered: no running run is selected (covered in T65) |
| `Onayla ve çalıştır` / `Reddet` | n/a | not rendered: no pending approval (covered in T65) |

## Assertions
- [ ] `h1` `Terminal`, the intro text, `Çalıştırmalar`, `Henüz çalıştırma yok.` (when there are no runs), Makine `yerel`, and header `Bir çalıştırma seçin ya da başlatın`.
- [ ] Folder options follow the source formula, and roots below level 3 are filtered.
- [ ] Known defect recorded: project folders under a level-2 root are offered (TC-02, TC-04 step 3).
- [ ] Switching Makine reloads the folders from `/api/servers/{sid}/roots` and resets the cwd. The POST carries `server_id` only for a remote machine.
- [ ] Empty list shows the disabled `İzinli klasör yok — Ayarlar'dan ekleyin` option.
- [ ] No stubbed request reached the real backend (`POST /api/exec` was always fulfilled).
- [ ] No console errors in DevTools at any step, except the expected stubbed 403 and 400 resource errors in TC-04 and TC-05.
- [ ] No failed network requests (no 4xx/5xx) except the stubbed exec responses.

## Screenshots required
- Page initial load (1280 px)
- `Çalışma klasörü` dropdown opened (live seed)
- Stub set A: folder options for `yerel` and for `qa-srv1`
- Stub set B: the disabled `İzinli klasör yok` option

## Pass criteria
TC-01, TC-03 and TC-04 steps 2, 5–9, and TC-05 step 2 pass AND no unexpected console/network errors. TC-02 and TC-04 step 3 (`/qa/l2/app`) are expected to FAIL until the folder-filter bug is fixed. Report them as **FAIL: known defect**.
