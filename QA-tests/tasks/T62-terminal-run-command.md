# T62-terminal-run-command: Happy path: run a command, watch live output, re-select an earlier run

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `terminal`) |
| Source | `apps/frontend/src/ui/Terminal.tsx` (+ `apps/frontend/src/store.ts` for `terminal.output` events) |
| Flow | Run a command in an allowed (level >= 3) folder. The run is auto-selected, the input clears, and live output streams into the pane with status and exit code. Then select an earlier run from the list to load its output. |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (read-only commands only) |
| Estimated steps | 36 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token). The app lands on Office. Click `getByRole('navigation', { name: 'Ana menü' }).getByRole('button', { name: 'Terminal', exact: true })`. A reload returns to Office. The runner uses its own isolated browser context.
- **Pick the execution mode at the start and record it in the report:**
  - **Live A (existing level-3 folder):** `GET /api/roots` already lists a root with `level: 3`, and that root (or a project under it) appears in `Çalışma klasörü`. Use that folder **only** with `echo`, `pwd` and `ls`.
  - **Live B (throwaway folder):** no level-3 root exists, and the runner has shell access. Create `<work-root>/qa-t62-<runId>` (an empty new directory). Grant it level 3 with `POST /api/roots` `{"path":"<work-root>/qa-t62-<runId>","level":3}` (header `X-Agent-Space-Token: ${QA_TOKEN}`). The most specific root wins, so a nested level-3 root under the level-2 `<work-root>` is effective. **Cleanup (mandatory, also on failure):** `DELETE /api/roots?path=<url-encoded path>`, assert a later `GET /api/roots` no longer lists it, then remove the directory. Grant no other folder.
  - **Mock (fallback):** neither of the above is possible. Use the stub contract below. No real command runs.
- **Stub contract (Mock mode only, install before `page.goto`):**
  - In-memory `runs = []` and `outputs = {}`.
  - `page.route(/\/api\/runs(\?.*)?$/, …)` → fulfill 200 `JSON.stringify(runs)`.
  - `page.route(/\/api\/runs\/[^/]+$/, …)` (GET) → fulfill 200 `{...run, output: outputs[id] ?? []}` for a known id, else 404 `{"detail":"not found"}`.
  - `page.route('**/api/exec', …)` (POST) → record `postDataJSON()`, then push `{id:'qa-run-<n>', command, cwd, actor:'user', server_id:null, status:'running', exit_code:null, started: Date.now()/1000}` to `runs` and fulfill 200 `{"status":"started","run_id":"qa-run-<n>"}`. **Always fulfill, never `continue()`.**
  - `page.route('**/api/approvals?status=pending', …)` → `[]`.
  - Event injector: `page.routeWebSocket('**/ws', ws => { ws.connectToServer(); /* keep ws */ })`. Push a line with `ws.send(JSON.stringify({id:'qa-ev-<k>', ts: Date.now()/1000, type:'terminal.output', source:'user', agent_id:null, payload:{run_id, line, done:false, exit_code:null, status:'running', server_id:null}}))`. Finish with `payload:{run_id, line:null, done:true, exit_code:0, status:'finished', server_id:null}`, and update the run in `runs` to `status:'finished', exit_code:0` **before** sending. Each injected `line` must also be appended to `outputs[run_id]`, so the later `GET /api/runs/{id}` (TC-03) returns it.
  - The cwd must come from a folder option. If the dropdown has none, also stub `GET /api/roots` → `[{"path":"/qa/l3","level":3}]` and `GET /api/projects` → `[]`.
- **Safety:** only `echo`, `pwd` and `ls` are executed for real. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `cwdRun` = in Live A, the level-3 folder; in Live B, `<work-root>/qa-t62-<runId>`; in Mock, `/qa/l3`
- `cmd1 = "echo qa-t62-one"` → expected output line `qa-t62-one`, exit code `0`
- `cmd2 = "pwd"` → expected output line = the real path of `cwdRun` (Mock: inject `/qa/l3`)
- `cmd3 = "ls"` → in Live B the folder is empty, so the output is empty and the exit code is `0`. In Live A, record the listing.
- `cmdLongName = "echo qa-t62-a-very-long-command-name-0123456789"` (49 chars) → its row shows only the first 28 chars: `echo qa-t62-a-very-long-com`
- `cmdFail = "ls qa-t62-does-not-exist"` → non-zero exit code (Live: `1` on macOS/BSD `ls`, `2` on GNU; record it). Mock: inject the line `ls: qa-t62-does-not-exist: No such file or directory` and `done` with `exit_code:1`.
- Runs-row locator: `page.locator('div:has(> b:text-is("Çalıştırmalar")) > div[style*="cursor: pointer"]')`
- Output header: `page.locator('div:has(> pre) > div > span').first()`. Output body: `page.locator('pre')` in the same card.

## Steps

### TC-01: Happy path: run `echo` and watch the output
1. Open the app and click **`Terminal`**. Assert: `h1` = `Terminal`.
2. Select `cwdRun` in `getByRole('combobox', { name: 'Çalışma klasörü' })`. Keep `Makine` = `yerel`.
3. Fill `getByRole('textbox', { name: 'komut (seçili klasörde sizin adınıza çalışır)' })` with `cmd1`.
4. Click **`Çalıştır`**.
5. Assert: exactly one `POST /api/exec`, body `{"command":"echo qa-t62-one","cwd":"<cwdRun>"}` (no `server_id` key), response 200 `{"status":"started","run_id":<id>}`.
6. Assert: the command input is now empty.
7. Assert: no `⚠` error box is visible.
8. Assert: a fresh `GET /api/runs` follows the POST, and a new top row appears in the runs list. Its text starts with `● ` (running) or `✔ ` (already finished), followed by `echo qa-t62-one`. `Henüz çalıştırma yok.` is gone.
9. Assert: the new row is selected (computed color equals the resolved `--info` color) and is the only row with that color.
10. Mock only: inject the line event `qa-t62-one`, then the done event.
11. Assert (within 10 s): the `<pre>` text is exactly `qa-t62-one`.
12. Assert: the header reads `echo qa-t62-one — finished (çıkış kodu 0)`.
13. Assert: after the next refresh, the row prefix is `✔ ` and `Durdur` is not rendered.

### TC-02: Second and third runs (`pwd`, `ls`)
1. Fill the input with `cmd2` and press **Enter** (not the button). Assert: one POST with `command: "pwd"`, the input clears, the new run is selected, the `<pre>` shows the real `cwdRun` path, and the header reads `pwd — finished (çıkış kodu 0)`.
2. Fill `cmd3` and click **`Çalıştır`**. Assert: the header reads `ls — finished (çıkış kodu 0)`. In Live B the `<pre>` is empty.
3. Assert: the runs list order is newest first: `ls`, `pwd`, `echo qa-t62-one`.

### TC-03: Select an earlier run to load its output
1. Click the `echo qa-t62-one` row.
2. Assert: it becomes the selected row (`--info` color), and the header reads `echo qa-t62-one — finished (çıkış kodu 0)`. The `<pre>` shows `qa-t62-one`. Output already in the store is reused, so **no** `GET /api/runs/{id}` is required.
3. Reload the page (store cleared), click `Terminal`, and click the `pwd` row.
4. Assert: exactly one `GET /api/runs/<pwd run id>` returns 200 with `output`, and the `<pre>` shows the `cwdRun` path.
5. Click the `pwd` row again. Assert: no second `GET /api/runs/<id>` (cached).

### TC-04: Non-zero exit and long command
1. Run `cmdFail`. Assert: the header reads `ls qa-t62-does-not-exist — finished (çıkış kodu <N>)` with N ≠ 0, the `<pre>` contains `qa-t62-does-not-exist`, and the row prefix becomes `✘ `.
2. Run `cmdLongName`. Assert: its row text is exactly `✔ echo qa-t62-a-very-long-com` (28-char cut). The header shows the full command.
3. Informational: the header status words `finished` / `running` are raw English backend values inside the Turkish UI. Record this under the same low-severity English-text finding as T63 TC-03.

### TC-05: Cleanup (Live B only)
1. `DELETE /api/roots?path=<url-encoded cwdRun>` → 200. Assert: `GET /api/roots` no longer lists it.
2. Remove `<work-root>/qa-t62-<runId>`.
3. Click `Ofis`, then `Terminal`. Assert: `cwdRun` is no longer in `Çalışma klasörü`.

## Assertions
- [ ] `Çalıştır` and Enter each send one `POST /api/exec {command, cwd}`.
- [ ] On success the input clears, the run is auto-selected, and the runs list refreshes.
- [ ] Live lines stream into the `<pre>`. The header shows `<command> — <status> (çıkış kodu N)`.
- [ ] Row prefixes `●`, `✔` and `✘` follow the status and exit code. Commands are cut to 28 chars in the list.
- [ ] Selecting an uncached run fetches `GET /api/runs/{id}` once. A cached run is not refetched.
- [ ] Live B: the level-3 grant is revoked and the folder removed at the end.
- [ ] Only `echo`, `pwd` and `ls` ran for real.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Page initial load with `cwdRun` selected
- Live output after `echo qa-t62-one` (header with exit code 0)
- Runs list with 3+ runs, earlier run re-selected
- Non-zero exit run (`✘` row)

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND (Live B) the throwaway grant is revoked. Record the execution mode (Live A, Live B or Mock) in the result.
