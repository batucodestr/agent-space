# T75-usage-budget-save: Bütçe limiti — real save (block + token limit, block + USD only, off + cleared) with exact restore

| Field | Value |
|---|---|
| Route | `/ (view: usage)` (single-page app, no URL routing) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (`save`, `load`); backend `apps/backend/app/usage.py` (`set_budget`), `apps/backend/app/main.py` (`PUT /api/usage/budget`) |
| Flow | Set budget: mode=block plus a token limit, Kaydet, see 'Kaydedildi.' and the reloaded values persist; mode=block plus a USD limit only; clear both limits and set mode=off |
| Requires auth | yes (TokenGate, token from `QA_TOKEN`) |
| Required role | anonymous |
| Destructive | yes (writes the shared `budget.json`; MUST be restored exactly) |
| Estimated steps | 40 |

## Preconditions
- App running at `http://localhost:8799`.
- Environment variable `QA_TOKEN` holds a valid app token (never write the literal value anywhere).
- Token-gated single user ("anonymous").
- Isolated browser context per runner, closed in `finally`.
- The budget is SHARED state with every other runner and with the running app. Rules for this task:
  1. Record the original budget BEFORE the first save (Setup step S-1). If the recording fails, abort the task (status `blocked`) without clicking `Kaydet`.
  2. Every real save that uses `mode = block` uses only the huge, never-reachable limits from `Test data` so no other runner's task start is blocked while the value is live.
  3. The Cleanup step runs in a `finally` block, even when an assertion fails, and is verified by a GET.
  4. NEVER leave `mode = block` saved. NEVER save `mode = block` with `monthly_usd = 0` or any small limit (with block, `monthly_usd = 0` blocks every new task immediately because `cost_usd >= 0`).
  5. Keep the window between the first save and Cleanup as short as possible; no waits longer than needed.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `AI sağlayıcısı ekle`.

## Test data
- `startUrl = "http://localhost:8799/#token=" + process.env.QA_TOKEN`
- `sidebarButton = page.getByRole('button', { name: 'Kullanım ve Maliyet', exact: true })`
- `apiHeaders = { 'X-Agent-Space-Token': process.env.QA_TOKEN, 'content-type': 'application/json' }`
- Controls: `modeSelect = getByRole('combobox', { name: 'Limit modu' })`, `tokInput = getByRole('spinbutton', { name: 'Aylık token limiti' })`, `usdInput = getByRole('spinbutton', { name: 'Aylık dolar limiti' })`, `saveBtn = getByRole('button', { name: 'Kaydet', exact: true })`
- Case A (block + tokens): `mode = "block"` (option text `Limit dolunca yeni görevi engelle`), `monthly_tokens = "999999999"`, `monthly_usd = ""`
- Case B (block + USD only): `mode = "block"`, `monthly_tokens = ""`, `monthly_usd = "1000000"`
- Case C (off + cleared): `mode = "off"` (option text `Limit yok`), `monthly_tokens = ""`, `monthly_usd = ""`
- `original` = the `budget` object recorded in S-1 (e.g. `{"mode":"off","monthly_tokens":null,"monthly_usd":null}`)

## Steps

### Setup S-1: Record the original budget
1. `const r = await page.request.get('http://localhost:8799/api/usage', { headers: apiHeaders })`. Assert status 200.
2. `original = (await r.json()).budget` — store it verbatim in the run log (it contains no secrets).
3. Assert: `original.mode` is `off` or `block`. If `original.mode === 'block'`, note it in the run log; restore must re-write it exactly.

### TC-01: Happy path — block with a token limit (Case A)
1. Attach a request listener recording every `PUT /api/usage/budget` body (`request.postDataJSON()`) and response status.
2. Navigate to `startUrl`; click `sidebarButton`; wait for `Bütçe limiti (aylık)`.
3. `modeSelect.selectOption('block')`; `tokInput.fill('999999999')`; `usdInput.fill('')`.
4. Click `saveBtn`.
5. Assert: exactly one PUT was sent with body `{"mode":"block","monthly_tokens":999999999,"monthly_usd":null}` and it returned 200 with the same JSON.
6. Assert: a follow-up `GET /api/usage` was sent after the PUT.
7. Assert: text `Kaydedildi.` is visible; no `⚠` error box is visible.
8. Assert: after the reload, `modeSelect` = `block`, `tokInput` = `999999999`, `usdInput` = `''`.
9. Screenshot `usage-save-block-tokens.png`.
10. Persistence: navigate to another sidebar view and back to `Kullanım ve Maliyet`. Assert the same three values. Then `page.reload()` (lands on Office), click `sidebarButton`, assert the same three values.

### TC-02: Happy path — block with a USD limit only (Case B)
1. `tokInput.fill('')`; `usdInput.fill('1000000')`; mode stays `block`.
2. Click `saveBtn`.
3. Assert: PUT body `{"mode":"block","monthly_tokens":null,"monthly_usd":1000000}`, status 200.
4. Assert: `Kaydedildi.` visible, no `⚠` box; after reload `tokInput` = `''`, `usdInput` = `1000000`, mode `block`.

### TC-03: Happy path — clear both limits and set off (Case C)
1. `modeSelect.selectOption('off')`; `tokInput.fill('')`; `usdInput.fill('')`.
2. Click `saveBtn`.
3. Assert: PUT body is exactly `{"mode":"off","monthly_tokens":null,"monthly_usd":null}`, status 200.
4. Assert: `Kaydedildi.` visible; `modeSelect` = `off`, both spinbuttons empty after the reload.

### TC-04: Off with limits kept (allowed combination)
1. `modeSelect.selectOption('off')`; `tokInput.fill('500')`; `usdInput.fill('')`. Click `saveBtn`.
2. Assert: PUT body `{"mode":"off","monthly_tokens":500,"monthly_usd":null}`, 200; after reload mode `off`, `tokInput` = `500` (limits are stored but not enforced in off mode).

### TC-05: Known defect check KD-3 against the real server — USD step 0.5 vs server accepting 0.3
Marked **[KNOWN DEFECT KD-3]**. Record `reproduced` / `fixed`; a reproduction does NOT fail this task.
1. `modeSelect.selectOption('off')`; `tokInput.fill('')`; `usdInput.fill('0.3')` (mode `off` makes this harmless).
2. Assert (native): `await usdInput.evaluate(e => e.validity.stepMismatch)` is `true` and `validationMessage` mentions `0 ve 0,5` (browser-locale dependent; record the exact text).
3. Click `saveBtn`.
4. Defective (current) behavior: PUT body `{"mode":"off","monthly_tokens":null,"monthly_usd":0.3}` returns 200, `Kaydedildi.` is visible and after reload `usdInput` = `0.3` — the UI declares 0.3 invalid but the server stores it.
5. Expected (fixed) behavior: client and server agree (either `step` allows 0.01 increments, or the save is rejected with a visible message).

### TC-06: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kaydet` | click with Case A data | PUT 200, `Kaydedildi.`, values persist |
| `Kaydet` | click with Case C data | PUT body all-null off, `Kaydedildi.` |
| `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation | NEVER clicked | — |

### Cleanup C-1 (always, in `finally`)
1. `await page.request.put('http://localhost:8799/api/usage/budget', { headers: apiHeaders, data: original })`. Assert status 200.
2. `const after = (await (await page.request.get('http://localhost:8799/api/usage', { headers: apiHeaders })).json()).budget`.
3. Assert: `after` deep-equals `original` (same `mode`, `monthly_tokens`, `monthly_usd`, including `null`s and numeric types).
4. If the PUT or the equality fails: retry once; if still failing, mark the task `FAILED — BUDGET NOT RESTORED`, write `original` and `after` to the run log, and flag it to the orchestrator as a blocker (other runners may be affected).
5. Note: if no budget file existed originally, the server reported `off/null/null`; restoring writes a file with the same values, which is functionally identical. Record this in the run log.
6. Close the browser context.

## Assertions
- [ ] Original budget recorded before the first save and restored exactly (verified by GET) after the last.
- [ ] `mode=block` was only ever saved with `monthly_tokens = 999999999` or `monthly_usd = 1000000`, and is never left saved.
- [ ] Each PUT body matches the UI values (`''` → `null`, numbers as JSON numbers).
- [ ] `Kaydedildi.` after every successful save, no `⚠` box; values survive re-mount and reload.
- [ ] KD-3 outcome recorded.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) at any step.

## Screenshots required
- Page initial load (`usage-save-initial.png`)
- `usage-save-block-tokens.png`
- After Case C (`usage-save-off-cleared.png`)
- KD-3 state (`usage-kd3-usd-0.3.png`)

## Pass criteria
All TCs above pass (KD-3 is recorded, not failed) AND no unexpected console/network errors AND Cleanup C-1 verified that the budget equals `original`.
