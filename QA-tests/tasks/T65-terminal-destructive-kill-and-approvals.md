# T65-terminal-destructive-kill-and-approvals: Destructive: `Durdur`, `Onayla ve çalıştır`, `Reddet`

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `terminal`) |
| Source | `apps/frontend/src/ui/Terminal.tsx` (lines 30–39 approvals, 53 `Durdur`), `apps/backend/app/execution.py` (statuses, risk classifier) |
| Flow | Kill a running run with Durdur. A risky command goes to pending_approval, shows `Onayınız gerekiyor: ...` and an inline `Onay gerekli` card. Approve (runs it and selects it) or reject. |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (kill a process; approve or reject). Approve and reject are fully stubbed. |
| Estimated steps | 38 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token). The app lands on Office. Click `getByRole('navigation', { name: 'Ana menü' }).getByRole('button', { name: 'Terminal', exact: true })`. A reload returns to Office. The runner uses its own isolated browser context.
- **TC-01 (Durdur) mode, pick one and record it:**
  - **Live A:** an existing level-3 folder is offered in `Çalışma klasörü`. Run only `sleep 30` there (harmless, not flagged by the risk classifier).
  - **Live B:** create `<work-root>/qa-t65-<runId>` and grant it with `POST /api/roots` `{"path":"<that path>","level":3}` (header `X-Agent-Space-Token: ${QA_TOKEN}`). **Cleanup (mandatory, also on failure):** `DELETE /api/roots?path=<url-encoded>`, then remove the folder.
  - **Mock:** use the T62 stub contract (`/api/exec`, `/api/runs`, `/api/runs/{id}`, WebSocket injector) and add `page.route(/\/api\/runs\/[^/]+\/kill$/, …)`. It records the call, sets the run to `status:'killed', exit_code:-15`, fulfills 200 `{"ok":true}`, then injects the done event `payload:{run_id, line:null, done:true, exit_code:-15, status:'killed', server_id:null}`.
  - `Durdur` is clicked **only** on the `sleep 30` run this task started. Never on any other run.
- **TC-02 to TC-05 (approvals) are always stubbed. Install before `page.goto`:**
  - In-memory `approvals = []`.
  - `page.route('**/api/approvals?status=pending', r => r.fulfill({ status:200, contentType:'application/json', body: JSON.stringify(approvals) }))`
  - `page.route('**/api/exec', …)`: for `POST` with `command === riskyCmd`, push `pendingItem` to `approvals` and fulfill 200 `{"status":"pending_approval","approval_id":"qa-appr-t65-1","reasons":["deletes files/directories"]}`. **Always fulfill, never `continue()`.** The real backend must never receive `riskyCmd`.
  - `page.route(/\/api\/approvals\/[^/]+\/(approve|reject)$/, …)`: record the URL, then reply as each TC specifies. **Always fulfill.**
  - `GET /api/runs` and `GET /api/runs/{id}`: as in the T62 Mock contract (needed for the approve → run selection).
  - Pending approvals are refetched on mount, after each exec/approve/reject, and on every new store event. The stub serves the current `approvals` array every time.
- **Safety:** never approve or reject a real pending approval. If the real backend has pending items, leave them alone; the stub hides them. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `sleepCmd = "sleep 30"`
- `riskyCmd = "rm -rf qa-t65-nonexistent"` (classified `deletes files/directories`; only ever sent to the stub)
- `pendingItem = {"id":"qa-appr-t65-1","ts":0,"actor":"user","kind":"command","command":"rm -rf qa-t65-nonexistent","cwd":"/qa/l3","reasons":["deletes files/directories"],"status":"pending","resolved_ts":null,"run_id":null}`
- `approveOk = 200 {...pendingItem, "status":"approved", "run":{"status":"started","run_id":"qa-run-appr-1"}}`. Also push `{"id":"qa-run-appr-1","command":"rm -rf qa-t65-nonexistent","cwd":"/qa/l3","actor":"user","server_id":null,"status":"running","exit_code":null,"started":0}` to the stubbed `runs` and remove the item from `approvals`.
- `approveFail = 404 {"detail":"qa-appr-t65-1"}` (the backend raises `FileNotFoundError(aid)` for a resolved or unknown id)
- `rejectOk = 200 {...pendingItem, "status":"rejected", "run":null}` and remove the item from `approvals`
- `rejectFail = 500 {"detail":"qa reject failure"}` (keep the item in `approvals`)
- Card locator: `page.locator('div:has(> b:text-is("Onay gerekli"))')`

## Steps

### TC-01: Destructive: `Durdur` stops the task's own long run
1. Select the TC-01 folder, fill `sleepCmd`, click **`Çalıştır`**.
2. Assert: POST 200 `{"status":"started","run_id":<id>}`, the input clears, and the run is selected. The header reads `sleep 30 — running`.
3. Assert: the row for `<id>` starts with `● `, and **`Durdur`** (danger style, background = resolved `--err-bg`) is visible in the output header.
4. Select another, finished run (if one exists). Assert: `Durdur` is **not** shown. Then re-select `sleep 30`. Assert: `Durdur` is visible again (it shows only for the selected running run).
5. Cancel path: there is **no** confirm step. Attach `page.on('dialog')` before clicking. Expected per the destructive-button convention: a confirm dialog with Cancel. Record that none exists, as **FAIL: minor defect (no confirm before Durdur)**. Proceed.
6. Click **`Durdur`**. Assert: exactly one `POST /api/runs/<id>/kill` → 200, followed by `GET /api/runs`.
7. Assert (within 5 s): `Durdur` disappears, the header reads `sleep 30 — killed` with an optional ` (çıkış kodu <N>)` (pattern `/^sleep 30 — killed( \(çıkış kodu -?\d+\))?$/`), and the row prefix becomes `✘ `.
8. Assert: no `⚠` box.
9. Live B: run the cleanup now and verify the grant is gone.

### TC-02: Risky command → pending approval message and card
1. Stub mode. Fill `riskyCmd`, click **`Çalıştır`**.
2. Assert: one stubbed POST with `command: "rm -rf qa-t65-nonexistent"`. The `⚠` box reads exactly `⚠ Onayınız gerekiyor: deletes files/directories`.
3. Assert: the input clears (the stub reply is a 200 success path).
4. Assert: one `Onay gerekli` card is visible. Its meta span reads `(user: deletes files/directories)` and its mono line reads `/qa/l3 $ rm -rf qa-t65-nonexistent`. The card border color is the resolved `--warn-border`.
5. Assert: the card has exactly two buttons: **`Onayla ve çalıştır`** (neutral) and **`Reddet`** (danger, `--err-bg`).
6. Assert: no run row was added and the header is unchanged.
7. Language note (low): the reasons text `deletes files/directories` is English inside a Turkish sentence. Record it under the English backend-text finding (T63 TC-03 step 8).

### TC-03: Approve (stubbed)
1. Set the approve handler to `approveOk`. Attach a `page.on('dialog')` listener.
2. Click **`Onayla ve çalıştır`** in the card.
3. Assert: no dialog. Exactly one `POST /api/approvals/qa-appr-t65-1/approve` with no body (`postData()` is `null`).
4. Assert: the card disappears (approvals refetched, now `[]`).
5. Assert: run `qa-run-appr-1` is selected and the header starts with `rm -rf qa-t65-nonexistent — running`.
6. Stale error check: assert the `⚠ Onayınız gerekiyor: …` box is gone after a successful approve. Source: the approve path never calls `setErr(null)`, so the box stays. If it is still visible, mark **FAIL: minor defect (stale 'Onayınız gerekiyor' error after approve)**.
7. Approve failure: re-seed `approvals = [pendingItem]`, set the handler to `approveFail`, trigger a refetch (click `Ofis`, then `Terminal`), and click **`Onayla ve çalıştır`**. Assert: `⚠ qa-appr-t65-1` is shown and the card stays. Record the opaque English/id-only text under the English-text finding.

### TC-04: Reject (stubbed)
1. Re-seed `approvals = [pendingItem]` and refetch (click `Ofis`, then `Terminal`). Set the handler to `rejectOk`.
2. Cancel path: there is no confirm. Record it with the same note as TC-01 step 5 (`Reddet` acts on one click).
3. Click **`Reddet`**. Assert: one `POST /api/approvals/qa-appr-t65-1/reject` with no body, followed by a refetch. The card disappears. No run is selected and no `⚠` box appears.
4. Reject failure: re-seed and refetch, set the handler to `rejectFail`, and click **`Reddet`**.
5. **Expected:** a visible `⚠ qa reject failure` error. **Observed (source line 36: no `.catch`):** nothing is shown, the card silently stays, and an unhandled promise rejection appears (`pageerror` / console `Uncaught (in promise) Error: qa reject failure`). If no `⚠` box appears, mark **FAIL: known defect (reject errors are swallowed)**. Attach the captured `pageerror`.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Durdur` | click → cancel confirm | n/a: no confirm exists (FAIL minor, TC-01 step 5) |
| `Durdur` | click → proceed | `POST /api/runs/{id}/kill`, status `killed`, button hidden |
| `Onayla ve çalıştır` | click (ok) | POST approve, card removed, new run selected |
| `Onayla ve çalıştır` | click (404) | `⚠ qa-appr-t65-1`, card kept |
| `Reddet` | click (ok) | POST reject, card removed |
| `Reddet` | click (500) | expected `⚠` error; observed silent (known defect) |

### TC-06: Negative & edge cases
- Multiple approvals: seed two items (`qa-appr-t65-1`, plus `qa-appr-t65-2` with command `sudo true`, reasons `["privilege escalation"]`) and refetch. Assert: two cards in array order, and each `Reddet` button scoped to its card posts its own id.
- `Durdur` after natural completion (Live/Mock): run `sleep 1`. Assert: `Durdur` disappears by itself once the done event arrives, and the header shows `sleep 1 — finished (çıkış kodu 0)`.

## Assertions
- [ ] `Durdur` appears only for the selected running run. It kills via `POST /api/runs/{id}/kill`, and the status becomes `killed`.
- [ ] A risky command shows `⚠ Onayınız gerekiyor: <reasons>` and one `Onay gerekli` card with the cwd, command and both buttons.
- [ ] Approve posts once, removes the card and selects the new run. Approve errors are shown.
- [ ] Reject posts once and removes the card.
- [ ] Known defects recorded: swallowed reject errors (TC-04 step 5), stale approval error (TC-03 step 6), no confirm on `Durdur`/`Reddet`.
- [ ] No approve or reject request and no `riskyCmd` reached the real backend. Only `sleep 30` / `sleep 1` ran for real (Live), and only `Durdur` on the task's own run.
- [ ] Live B grant revoked and folder removed.
- [ ] No console errors in DevTools at any step, except the stubbed 404/500 resource errors and the TC-04 unhandled rejection (which is the defect evidence).
- [ ] No failed network requests (no 4xx/5xx) except where explicitly stubbed.

## Screenshots required
- Running `sleep 30` with `Durdur` visible
- Killed state
- `Onay gerekli` card with the `⚠ Onayınız gerekiyor` message
- State after approve (selected run; stale error, if any)
- State after the failed `Reddet` (no error shown)

## Pass criteria
TC-01 steps 1–4 and 6–9, TC-02, TC-03 steps 1–5 and 7, TC-04 steps 1 and 3, and TC-06 pass AND no unexpected console/network errors AND no real approval was touched. The known defects are reported as FAIL, not blocking.
