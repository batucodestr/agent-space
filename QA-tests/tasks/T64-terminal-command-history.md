# T64-terminal-command-history: Recall earlier commands with ArrowUp / ArrowDown

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `terminal`) |
| Source | `apps/frontend/src/ui/Terminal.tsx` (lines 11, 17, 45: `hist`, `hi`, `onKeyDown`) |
| Flow | Recall earlier commands with ArrowUp and ArrowDown |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token). The app lands on Office. Click `getByRole('navigation', { name: 'Ana menü' }).getByRole('button', { name: 'Terminal', exact: true })`. A reload returns to Office. The runner uses its own isolated browser context.
- **Stub (mandatory for this task):** `page.route('**/api/exec', …)` records each `postDataJSON()` and fulfills 200 `{"status":"started","run_id":"qa-run-t64-<n>"}`. **Never `continue()`.** `GET /api/runs` → `[]` and `GET /api/approvals?status=pending` → `[]`. History is filled by run attempts, so no real command ever runs. (History is pushed even on a failed attempt, so a stubbed 403 would also work, but the 200 stub clears the input after each run, as a real success does.)
- If `Çalışma klasörü` has no option, also stub `GET /api/roots` → `[{"path":"/qa/l3","level":3}]` and `GET /api/projects` → `[]`.
- **Safety:** never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `c1 = "echo qa-h1"`, `c2 = "echo qa-h2"`, `c3 = "echo qa-h3"` (submitted in this order, so newest first is `c3, c2, c1`)
- `cmdInput = getByRole('textbox', { name: 'komut (seçili klasörde sizin adınıza çalışır)' })`
- Key presses use `cmdInput.press('ArrowUp' | 'ArrowDown')` and are followed by reading `inputValue()`.

## Steps

### TC-01: Happy path: recall older and newer entries
1. Open the app and click **`Terminal`**.
2. Fill `c1` and press **Enter**. Then run `c2` and `c3` the same way. After each, assert: one stubbed POST with that `command`, and the input is empty.
3. Press **ArrowUp**. Assert: input = `echo qa-h3`.
4. Press **ArrowUp**. Assert: input = `echo qa-h2`.
5. Press **ArrowUp**. Assert: input = `echo qa-h1`.
6. Press **ArrowUp** again (oldest reached). Assert: input stays `echo qa-h1` (clamped).
7. Press **ArrowDown**. Assert: input = `echo qa-h2`.
8. Press **ArrowDown**. Assert: input = `echo qa-h3`.
9. Press **ArrowDown** (past the newest). Assert: input = `""`.
10. Press **ArrowUp**. Assert: input = `echo qa-h3`. Single-step overshoot works because `hi` is back at -1.
11. Recall `c2` (ArrowUp once more), then press **Enter**. Assert: a POST with `command: "echo qa-h2"`, then the input clears. Press **ArrowUp**. Assert: input = `echo qa-h2` (newest entry is the re-run; duplicates are kept).

### TC-02: ArrowDown pressed more than once past the newest entry. Currently FAILS.
1. Starting from TC-01's end, clear the input and run `c3` again (this resets `hi` to -1).
2. Press **ArrowDown** once with the input empty (already at "newest + 1"). Assert: input = `""`.
3. Press **ArrowDown** again. Assert: input = `""`.
4. Press **ArrowUp**. **Expected:** input = `echo qa-h3` (the newest entry). **Observed (analysis):** input stays `""`. ArrowDown drove `hi` to -3, so ArrowUp computes `min(hi+1, len-1) = -2`, `hist[-2]` is `undefined`, and `hi` is never updated.
5. Press **ArrowUp** two more times. Assert: input = `echo qa-h3`, then `echo qa-h2`. Observed: still `""` both times. Recall is stuck until the next run resets `hi`.
6. If step 4 or 5 leaves the input empty, mark **FAIL: known defect (history index goes negative on ArrowDown past the newest entry; ArrowUp recalls nothing; Terminal.tsx line 45)**.
7. Minimal repro (record it in the report): fresh view, run `c1`, press **ArrowDown** once (`hi` = -2), press **ArrowUp**. Expected `echo qa-h1`, observed `""`.
8. Recovery check: run any command (for example `c1`). Then press **ArrowUp**. Assert: input = `echo qa-h1` (the run resets `hi` to -1, so history works again).

### TC-03: Edge cases
- No history: on a fresh mount (click `Ofis`, then `Terminal`), press **ArrowUp** and **ArrowDown**. Assert: input stays `""` and no error.
- History is per mount: after TC-01, click `Ofis`, then `Terminal`, and press **ArrowUp**. Assert: input = `""` (history was lost on view change; documented behavior, informational).
- Typed text is overwritten: type `echo qa-draft` (do not run), then press **ArrowUp**. Assert: input = newest history entry and the draft is gone. Record whether the draft can be recovered with ArrowDown (expected per source: no, ArrowDown past the newest gives `""`). Informational UX note.
- Whitespace is never stored: fill `"   "`, press **Enter** (no POST), then press **ArrowUp**. Assert: it recalls the last real command, not spaces.
- Failed attempts are stored: with the exec stub switched to 403 `{"detail":"bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)"}`, run `echo qa-h-fail`. Assert: the input keeps the text. Clear it, press **ArrowUp**. Assert: `echo qa-h-fail`.

### TC-04: Button coverage
| Button / key | Action taken | Expected result |
|---|---|---|
| Enter in `komut` | press | runs the command (same as `Çalıştır`) |
| ArrowUp | press | older entry, clamped at the oldest |
| ArrowDown | press | newer entry; `""` past the newest; never breaks later ArrowUp (FAILS today, TC-02) |

## Assertions
- [ ] ArrowUp walks newest → oldest and clamps at the oldest entry.
- [ ] ArrowDown walks back and clears the input past the newest.
- [ ] ArrowUp still recalls the newest entry after any number of extra ArrowDown presses (currently FAILS, known defect).
- [ ] A new run resets the history index.
- [ ] Whitespace never enters history, and failed attempts do.
- [ ] Every POST was fulfilled by the stub (no real command executed).
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the stubbed 403 in TC-03.

## Screenshots required
- Input after recalling `echo qa-h1` (oldest)
- Stuck state: empty input after ArrowDown ×2 then ArrowUp (TC-02 step 4)
- Recovery after the next run

## Pass criteria
TC-01, TC-02 step 8, and TC-03 pass AND no unexpected console/network errors. TC-02 steps 4–7 are expected to FAIL until the history-index bug is fixed. Report them as **FAIL: known defect**.
