# T06-office-chat-approve-run: Destructive: Onayla ve başlat on a throwaway folder plan, TaskCard, cleanup (MUTATING)

| Field | Value |
|---|---|
| Route | `/` (view `office`, no URL routing) |
| Source | `apps/frontend/src/office/OfficeChat.tsx` (router: `apps/backend/app/dispatch.py`) |
| Flow | Approve and start a plan (Onayla ve başlat), which yields a TaskCard with live status and subtasks; project-picker variant (Bu projede başlat) |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (MUTATING: creates a folder, a project and a task; all three are cleaned up) |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token).
- Token holder (role `anonymous`). The runner uses its **own fresh isolated browser context** (viewport 1440x900).
- Seed state: project `hesapmakinesi` (member `ceo`); the backend's authorized work root `<work-root>` exists; `<work-root>/qa-{runId}` does **not** exist.
- **Safety gate, checked first. Abort the whole task if any check fails:** (a) the AI-provider banner `Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın…` is visible; (b) the plan card shows the note containing `ajanının doğrulanmış bir çalışma ortamı yok`. Together these mean the created task stays `Kuyrukta` and cannot run or spend money. If either check fails, record `skipped (unsafe: runtime configured)`.
- The runner must be able to delete `<work-root>/qa-{runId}` on the backend's filesystem in TC-04. If it cannot, run TC-01 only up to the `Vazgeç` path and record `TC-02 skipped (no folder cleanup)`.
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `AI sağlayıcısı ekle`, or anything paid or external. Only the throwaway data below may be created, and every item must be removed in TC-04. Never approve a plan whose target is `hesapmakinesi` or `deneme`.

## Test data
- `runId` = a fresh lowercase alphanumeric id per run, 8 chars
- `throwawayFolder = "qa-{runId}"`
- `runText = "qa-{runId} klasörüne python ile basit bir hesap makinesi yaz"`
- `expectedTarget = "qa-{runId} (yeni klasör)"`
- Mocked plan for TC-03 (route intercept, no server call): `{"ok":false,"reason":"no_project","text":"QA mock görev","title":"QA mock görev","message":"Yazılım geliştirme → Yazılım Geliştirici (proje seçilmedi).","category":"dev","category_label":"Yazılım geliştirme","department":"development","agent_id":"developer","agent_name":"Yazılım Geliştirici","orchestrated":false,"team":[],"assign":["developer"],"runtime_verified":false,"project_id":null,"project_name":null,"folder":null,"assignable_projects":[{"id":"qa-mock-1","name":"qa-mock-proje"}],"notes":["Hangi projede çalışılacağını seçin."]}`
- Mocked run response for TC-03: `{"task":{"id":"qa-mock-task"}}`; mocked `GET /api/tasks/qa-mock-task` → `{"id":"qa-mock-task","agent_id":"developer","status":"queued","title":"QA mock görev","prompt":"QA mock görev","steps":[],"usage":null,"result":null,"error":null}`; mocked `GET /api/tasks?parent_id=qa-mock-task` → `[]`

## Steps

### TC-01: Confirm-cancel path: Vazgeç does not create anything
1. Open the start URL. Assert: `h1` is `Ofis`; mode `Orkestratör üzerinden` has class `on` (click it if not).
2. Fill `Görev yazın` with `runText` and click `region.getByRole('button', { name: 'Gönder' })` (scope to region `Ofis sohbeti`).
3. Assert, on the newest plan card: badge `Orkestratör`; label `Yazılım geliştirme`; flow `CEO / Orkestratör → Yazılım Geliştirici`; `Proje` = `expectedTarget`; a `Klasör` row whose path ends with `/qa-{runId}`; a note starting `'qa-{runId}' klasörü yok; oluşturulacak:`. Run the safety gate (b).
4. Click `Vazgeç`. Assert: `Kapatıldı.`, class `dim`, no buttons; no `POST /api/dispatch/run` was sent.
5. Click sidebar `Projeler` (exact name). Assert: no project card named `qa-{runId}`. Return via sidebar `Ofis`.

### TC-02: Confirm-proceed path: Onayla ve başlat (MUTATING)
1. Send `runText` again. Assert the same card content as TC-01 step 3.
2. **MUTATING:** click `Onayla ve başlat` on that card.
3. Assert: `POST /api/dispatch/run` returns 2xx; the request body has `agent_id: "ceo"`, `project_id: null`, `folder_path` ending with `/qa-{runId}`, `text: runText`, and `assign` containing `ceo` and `developer`. Record the returned `task.id` as `T_ID` (needed for cleanup).
4. Assert: the plan card is `dim`, shows `Görev oluşturuldu.` and no action buttons; while the request was in flight, `Onayla ve başlat`, `Vazgeç` were disabled.
5. Assert: a TaskCard (`.chat-msg.task`) is appended: agent `CEO / Orkestratör`; status `Kuyrukta`; bold title equal to the first 60 chars of `runText`; the line `0 araç çağrısı · ajan boşta olup çalışma ortamı doğrulanınca başlar`; link button `Görevler ekranında aç →`. `GET /api/tasks/{T_ID}` and `GET /api/tasks?parent_id={T_ID}` return 200.
6. Assert: the subtasks block `Orkestratörün dağıttığı alt görevler` is absent (the task never ran). Wait 10 s. Assert: the status is still `Kuyrukta` (no runtime, so it does not start).
7. Click `Görevler ekranında aç →`. Assert: `h1` is `Görevler`, and a card with that title is in column `Kuyrukta (n)`.

### TC-03: Project-picker variant: Bu projede başlat (fully mocked, no server mutation)
1. In the **same** context, add route intercepts: `POST /api/dispatch/plan` → the mocked plan; `POST /api/dispatch/run` → the mocked run response; `GET /api/tasks/qa-mock-task` and `GET /api/tasks?parent_id=qa-mock-task` → their mocks. Return to `Ofis` via the sidebar.
2. Send `QA mock görev`. Assert: the card shows badge `Uzman`, `Proje` = `— seçilmedi`, the note `Hangi projede çalışılacağını seçin.`, a select `Proje` with option `qa-mock-proje` selected, and button `Bu projede başlat` enabled; `Onayla ve başlat` is absent.
3. Click `Bu projede başlat`. Assert: the intercepted run request body has `project_id: "qa-mock-1"`, `folder_path: null`, `assign` containing `developer`; the card shows `Görev oluşturuldu.`; a TaskCard `QA mock görev` with status `Kuyrukta` appears.
4. Make the run intercept return 500 `{"detail":"qa-forced-error"}`, send `QA mock görev` again and click `Bu projede başlat`. Assert: an error bubble `.chat-msg.err` appears and the card stays open with the select and button visible.
5. Remove all intercepts.

### TC-04: Cleanup (MUTATING, mandatory whenever TC-02 step 2 ran)
1. Click sidebar `Görevler` (exact name). In column `Kuyrukta`, find **only** the card whose title starts with `qa-{runId} klasörüne`. **MUTATING:** click its `İptal et`. Assert: `POST /api/tasks/{T_ID}/cancel` returns 2xx; the card moves to `Başarısız / iptal`.
2. Click sidebar `Projeler` (exact name). Find **only** the project card whose bold name is exactly `qa-{runId}` and whose path ends with `/qa-{runId}`. **MUTATING:** click its `Kaldır` (note: there is no confirmation dialog, so check the card twice before clicking). Assert: `DELETE /api/projects/<id>` returns 2xx and the card disappears. Assert: `hesapmakinesi` is still listed.
3. On the backend filesystem, delete the directory `<work-root>/qa-{runId}`, and only that directory. Before deleting, check that it contains only files created by this run.
4. Return to `Ofis`. Send `runText` once more. Assert: the plan again shows `expectedTarget` (folder gone, project gone). Click `Vazgeç`.
5. If any cleanup step fails, list the leftover item (task `T_ID`, project `qa-{runId}`, folder `<work-root>/qa-{runId}`) in the run report.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Vazgeç` | click (cancel path) | card `Kapatıldı.`, nothing created |
| `Onayla ve başlat` | click (proceed path, throwaway folder only) | `Görev oluşturuldu.` + TaskCard `Kuyrukta` |
| `Bu projede başlat` | click (mocked) | run with selected project id, TaskCard |
| `Görevler ekranında aç →` | click | `h1` `Görevler` |
| `İptal et` (Görevler, throwaway only) | click | task cancelled |
| `Kaldır` (Projeler, throwaway only) | click | project removed |

### TC-06: Negative and edge cases
- Double approve: intercept `POST /api/dispatch/run` with a 2 s delay and a mocked 200 response, then send a fresh mocked plan (TC-03 setup, with `project_id: "qa-mock-1"`, `ok: true` so `Onayla ve başlat` shows) and double-click `Onayla ve başlat`. Assert: exactly **1** run request (buttons are disabled while busy).
- Reload after TC-02: assert the TaskCard and plan cards are gone from the chat (in-memory), but the task is still listed in `Görevler` (do this before TC-04 step 1 if you want to observe it; still run the cleanup afterwards).

## Assertions
- [ ] Safety gate passed before any mutation.
- [ ] `Vazgeç` creates nothing (no run request, no new project).
- [ ] `Onayla ve başlat` → `POST /api/dispatch/run` 2xx, `Görev oluşturuldu.`, TaskCard `Kuyrukta` with the not-started hint.
- [ ] Project-picker variant works with mocks and shows errors without closing the card.
- [ ] Cleanup removed the task (cancelled), the project `qa-{runId}` and the folder `<work-root>/qa-{runId}`.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the forced 500 in TC-03.

## Screenshots required
- Folder plan card before approval
- `Görev oluşturuldu.` + TaskCard
- Görevler view with the queued throwaway task
- Project-picker card (mocked)
- Görevler and Projeler views after cleanup

## Pass criteria
All TCs above pass AND every cleanup step in TC-04 succeeded (or leftovers are reported) AND no unexpected console/network errors.
