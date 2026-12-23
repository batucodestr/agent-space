# T53-files-pending-changes-mocked: Destructive — Kabul et / Reddet on pending agent edits (all through page.route mocks)

| Field | Value |
|---|---|
| Route | `/` (view `files`, no URL routing) |
| Source | `apps/frontend/src/ui/Files.tsx` (backend contract: `apps/backend/app/files.py` `changes()` / `resolve_change()`) |
| Flow | Review pending agent edits: diff card with `Kabul et` and `Reddet`; accept and reject reload the pending list; error paths show the Err banner |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes in the UI, but **every** accept/reject request is answered by a `page.route` mock and never reaches the backend |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`.
- Token holder (role `anonymous`). The token comes from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or logs.
- The runner uses its **own isolated browser context**. Mocks are installed on that context or page only, so other runners are not affected.
- No URL routing: start at `startUrl`, land on `Ofis`, click sidebar `getByRole('button', { name: 'Dosyalar', exact: true })`. A reload returns to `Ofis`.
- The pending list is fetched **only when the Dosyalar view mounts**, so every mock below must be installed **before** clicking `Dosyalar` (or before navigating away to `Ofis` and back to remount).
- No seed data is needed. The mocked changes point at fake paths that are never created.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token rotation control, `AI sağlayıcısı ekle` or `Kaydet`. Click `Kabul et` / `Reddet` **only** while the mock router for `**/api/changes/**` is installed. The handler must never call `route.continue()` or `route.fallback()` for a POST. If a POST to `/api/changes/{id}/accept|reject` ever reaches the real server, stop and report it.

## Known-defect convention
Checks marked **[KNOWN DEFECT KD-n]** describe the current, wrong behavior. Assert the current behavior and report it as a known defect, not a new failure. If it already behaves correctly, report "KD-n appears fixed".

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `fakeDir = "<work-root>/hesapmakinesi/qa-{runId}"` (a string only; nothing is written)
- `changeA = { id: "qa-{runId}-a", ts: <now in seconds>, path: "<fakeDir>/ajan-a.txt", actor: "agent:developer", status: "pending", before_sha: 64 × "0", diff: "--- a/ajan-a.txt\n+++ b/ajan-a.txt\n@@ -1 +1 @@\n-eski satir A\n+yeni satir A\n" }`
- `changeB = { id: "qa-{runId}-b", ts: <now>, path: "<fakeDir>/ajan-b.txt", actor: "agent:qa", status: "pending", before_sha: 64 × "0", diff: "--- a/ajan-b.txt\n+++ b/ajan-b.txt\n@@ -1 +1 @@\n-eski satir B\n+yeni satir B\n" }`
- `changeC` = same shape as `changeA` with id `qa-{runId}-c`, path `<fakeDir>/ajan-c.txt`, actor `agent:designer` (error cases)
- `conflictDetail = "file changed since the agent proposed this edit; ask the agent to redo it"`

### Mock router (install before clicking Dosyalar)
Keep a mutable array `pendingMock`. Install:
1. `page.route('**/api/changes?status=pending', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pendingMock) }))`
2. `page.route('**/api/changes/*/*', handler)` where `handler` reads the method and the URL `/{id}/{action}`. For `POST .../accept` and `POST .../reject` it removes that id from `pendingMock` and answers `200` with `{ ...change, status: "applied" | "rejected" }`, unless the test case says otherwise. It counts each call per id and action. It never forwards anything to the server.

### Cleanup (always, in a finally block)
- `page.unrouteAll()`.
- Nothing to delete: no real data is touched.

## Steps

### TC-01: Happy path — pending list renders, accept one change
1. Set `pendingMock = [changeA, changeB]`. Install the mock router.
2. Navigate to `startUrl`, click `Dosyalar`. Assert: heading level 1 `Dosyalar`.
3. Assert: the heading `İncelemenizi bekleyen ajan düzenlemeleri (2)` is visible.
4. Assert: two cards are shown, in order. Card 1 reads `agent:developer → <fakeDir>/ajan-a.txt` and its diff contains `-eski satir A` and `+yeni satir A`. Card 2 reads `agent:qa → <fakeDir>/ajan-b.txt` with `-eski satir B` and `+yeni satir B`.
5. Assert: each card has exactly one `Kabul et` button and one `Reddet` button.
6. Screenshot: `T53-pending-list`.
7. Register `page.on('dialog')` to record any dialog. Inside card 1, click **`Kabul et`**.
8. Assert: the mock received exactly one `POST /api/changes/qa-{runId}-a/accept` with the `x-agent-space-token` header present, and no request body is required.
9. Assert: a new `GET /api/changes?status=pending` follows (the list reloads).
10. Assert: the heading now reads `İncelemenizi bekleyen ajan düzenlemeleri (1)` and only the `agent:qa → <fakeDir>/ajan-b.txt` card remains.
11. Assert: no error banner.
12. Record as a finding (not a known defect): `Kabul et` applies an agent edit with **no confirmation dialog** (no `dialog` event, no in-page confirm).

### TC-02: Reject the last change
1. Inside the remaining card, click **`Reddet`**.
2. Assert: exactly one `POST /api/changes/qa-{runId}-b/reject` reached the mock, followed by `GET /api/changes?status=pending`.
3. Assert: the heading `İncelemenizi bekleyen ajan düzenlemeleri` is gone and no cards remain.
4. Assert: no dialog was shown (same finding as TC-01 step 12, for `Reddet`).
5. Screenshot: `T53-after-reject`.

### TC-03: Accept fails with a conflict (409)
1. Click sidebar `Ofis`. Set `pendingMock = [changeC]` and make the handler answer `POST .../qa-{runId}-c/accept` with `409` and body `{"detail": conflictDetail}` without removing it.
2. Click `Dosyalar`. Assert: heading `İncelemenizi bekleyen ajan düzenlemeleri (1)` and the `agent:designer` card.
3. Click `Kabul et`.
4. Assert: the banner text is exactly `⚠ file changed since the agent proposed this edit; ask the agent to redo it`.
5. **[KNOWN DEFECT KD-2]** The banner is English backend text inside a Turkish UI. Record it.
6. Assert: no new `GET /api/changes?status=pending` is sent after the error, and the card is still shown with both buttons.
7. Screenshot: `T53-accept-conflict`.

### TC-04: Reject fails because the change is already resolved (404)
1. Keep `changeC`. Make the handler answer `POST .../qa-{runId}-c/reject` with `404` and body `{"detail":"not found: qa-{runId}-c"}`.
2. Click `Reddet`. Assert: the banner reads exactly `⚠ not found: qa-{runId}-c` (KD-2: English). The card stays.
3. Record as a finding: the stale card is not removed and there is no hint to refresh.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kabul et` (card A) | click | mocked `POST .../accept` 200, list reloads, count `(2)` → `(1)` |
| `Reddet` (card B) | click | mocked `POST .../reject` 200, list reloads, heading removed |
| `Kabul et` | click → cancel confirm | not possible: no confirm step exists (finding) |
| `Kabul et` (409) | click | `⚠ file changed since the agent proposed this edit; ask the agent to redo it`, card kept |
| `Reddet` (404) | click | `⚠ not found: qa-{runId}-c`, card kept |

### TC-06: Negative and edge cases
- Empty list: set `pendingMock = []`, go to `Ofis` and back to `Dosyalar`. Assert: the heading `İncelemenizi bekleyen ajan düzenlemeleri` is absent and no `Kabul et` / `Reddet` buttons exist.
- Pending list load failure: answer `GET /api/changes?status=pending` with `500` `{"detail":"qa mocked failure"}`, remount `Dosyalar`. Assert: the file browser still loads (path label `<work-root>`), no pending section, and record whether any banner is shown (the code has no catch on this call, so expect an unhandled promise rejection in the console; record it as a finding). Never mock a 401.
- Double click: with `pendingMock = [changeA]`, double-click `Kabul et` quickly. Record how many POSTs reached the mock (the button is not disabled while the request runs; more than one is a finding).
- Keyboard: `Kabul et` and `Reddet` are real `<button>`s. Assert each is reachable with `Tab` and activates on `Enter` (the mock records the call).

## Assertions
- [ ] Every accept/reject POST was answered by the mock; none reached the backend.
- [ ] The pending heading shows the right count `({n})` and disappears at 0.
- [ ] Each card shows `{actor} → {path}`, the diff, `Kabul et` and `Reddet`.
- [ ] A successful accept or reject reloads `GET /api/changes?status=pending`.
- [ ] Error answers show `⚠ {detail}` and keep the card (KD-2 recorded).
- [ ] Findings recorded: no confirmation before accept/reject; stale card after 404; any double-submit.
- [ ] No uncaught page errors except the one expected in the "pending list load failure" case.
- [ ] No failed network requests except the mocked 409, 404 and 500.

## Screenshots required
- `T53-pending-list`
- `T53-after-reject`
- `T53-accept-conflict`
- Final state after cleanup (`T53-final`)

## Pass criteria
All TCs above pass (known defects recorded, not counted as failures) AND no unexpected console or network errors AND no accept/reject request reached the real backend.
