# T77-usage-known-defects: Bütçe limiti — known-defect regression checks (KD-1, KD-2, KD-4, KD-5, KD-6, KD-7)

| Field | Value |
|---|---|
| Route | `/ (view: usage)` (single-page app, no URL routing) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (inputs outside `<form>`, `save`, `saved` flag); `apps/frontend/src/api.ts` (`new Error(j?.detail ?? r.statusText)`); `apps/frontend/src/ui/kit.tsx` (`Err`); `apps/backend/app/usage.py` (`set_budget`, `enforce`); `apps/backend/app/main.py` (`BudgetIn.monthly_tokens: int | None`) |
| Flow | Known defects found during analysis, turned into reproducible checks |
| Requires auth | yes (TokenGate, token from `QA_TOKEN`) |
| Required role | anonymous |
| Destructive | yes, limited (TC-02 and TC-07 send real PUTs with `mode = "off"` only; original budget is recorded and restored exactly) |
| Estimated steps | 38 |

## How to record known defects
Every TC here is marked **[KNOWN DEFECT KD-n]**. For each, the runner records one of:
- `reproduced` — the "Defective (current) behavior" was observed. This does NOT fail the task.
- `fixed` — the "Expected (fixed) behavior" was observed. Report it so the defect can be closed and the check promoted to a normal assertion.
- `changed` — neither; record exact observed text/screenshot. This FAILS the task (behavior drifted without a known fix).
KD-3 (USD step 0.5 vs server accepting 0.3) is covered in T75 TC-05.

## Preconditions
- App running at `http://localhost:8799`.
- Environment variable `QA_TOKEN` holds a valid app token (never write the literal value anywhere).
- Token-gated single user ("anonymous").
- Isolated browser context per runner, closed in `finally`.
- Setup S-1 (before any step): `original = (await (await page.request.get('http://localhost:8799/api/usage', { headers: { 'X-Agent-Space-Token': process.env.QA_TOKEN } })).json()).budget`. Abort as `blocked` if this fails.
- Real (un-mocked) PUTs are allowed ONLY in TC-02 and TC-07 and ONLY with `mode = "off"`. Every other PUT is fulfilled by a `page.route` mock on `pathname === '/api/usage/budget'`; the handler MUST NOT forward any `mode: "block"` request to the server.
- NEVER save `mode = block` for real, and never `mode = block` + `monthly_usd = 0` (it blocks every new task at once).
- Never mock with HTTP 401. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `AI sağlayıcısı ekle`.

## Test data
- `startUrl = "http://localhost:8799/#token=" + process.env.QA_TOKEN`
- `sidebarButton = page.getByRole('button', { name: 'Kullanım ve Maliyet', exact: true })`
- `apiHeaders = { 'X-Agent-Space-Token': process.env.QA_TOKEN, 'content-type': 'application/json' }`
- Controls: `modeSelect` (`combobox` `Limit modu`), `tokInput` (`spinbutton` `Aylık token limiti`), `usdInput` (`spinbutton` `Aylık dolar limiti`), `saveBtn` (`button` `Kaydet`, exact)
- `fractionalTokens = "1.5"`, `zeroTokens = "0"`, `negTokens = "-5"`, `zeroUsd = "0"`, `validTokens = "100000"`
- `pydantic422Body` (mock for TC-02 fallback): `{"detail":[{"type":"int_from_float","loc":["body","monthly_tokens"],"msg":"Input should be a valid integer, got a number with a fractional part","input":1.5}]}`

## Steps

### TC-01: [KNOWN DEFECT KD-1] Native min/step are not enforced (no `<form>`)
1. Navigate to `startUrl`; click `sidebarButton`. Register the PUT mock (responds 400 `{"detail":"monthly_tokens must be a positive whole number"}`) and record bodies.
2. `modeSelect.selectOption('block')`; `tokInput.fill('0')`.
3. Assert (native): `tokInput.evaluate(e => e.validity.rangeUnderflow)` is `true`; record `validationMessage` (Turkish browser locale: `Değer 1 veya daha büyük olmalıdır.`).
4. Assert: `tokInput.evaluate(e => e.closest('form'))` is `null`.
5. Click `saveBtn`.
6. Defective (current) behavior: no native validation bubble appears and a PUT with `"monthly_tokens":0` is sent; the only feedback is the server `⚠` box.
7. Expected (fixed) behavior: the client blocks the save (no PUT) and shows an inline message for `Aylık token limiti`.
8. Repeat steps 2-7 with `negTokens` (`-5`) and with `usdInput.fill('-1')` (rangeUnderflow, `Değer 0 veya daha büyük olmalıdır.`). Record each.

### TC-02: [KNOWN DEFECT KD-2] Fractional token limit shows `⚠ [object Object]`
1. Remove the PUT mock (`page.unroute`). Real server, harmless mode: `modeSelect.selectOption('off')`; `tokInput.fill('1.5')`; `usdInput.fill('')`.
2. Assert (native): `tokInput.evaluate(e => e.validity.stepMismatch)` is `true` (message mentions `1 ve 2`).
3. Click `saveBtn`. Record the PUT body (`{"mode":"off","monthly_tokens":1.5,"monthly_usd":null}`) and response status.
4. Defective (current) behavior: response 422 with an array `detail`; the UI shows exactly `⚠ [object Object]`.
5. Expected (fixed) behavior: a readable message (e.g. the pydantic `msg` or the app's `monthly_tokens must be a positive whole number`) and no `[object Object]` anywhere on the page.
6. If the real server unexpectedly returns 200 (stored 1.5 with mode off), record `changed`, and the Cleanup step restores the budget.
7. Mock variant (deterministic UI part): re-register the PUT mock fulfilling 422 `pydantic422Body`, click `saveBtn`, assert the same text as step 4/5. Screenshot `usage-kd2-object-object.png`.

### TC-03: [KNOWN DEFECT KD-4] `block` + `monthly_usd = 0` is accepted and blocks every new task
Mock only — this payload must NEVER reach the real server.
1. Register the PUT mock: for body `{"mode":"block","monthly_tokens":null,"monthly_usd":0}` respond 200 with the echoed body (mirrors real `set_budget`, which accepts it: `0 < 0` is false). Also mock the follow-up `GET /api/usage` to return the stored budget so the UI shows it.
2. `modeSelect.selectOption('block')`; `tokInput.fill('')`; `usdInput.fill('0')`. Click `saveBtn`.
3. Assert: recorded body is exactly `{"mode":"block","monthly_tokens":null,"monthly_usd":0}`.
4. Defective (current) behavior: `Kaydedildi.` is visible with no warning; nothing tells the user that every new task is now refused (`enforce()` raises because `cost_usd >= 0`).
5. Expected (fixed) behavior: the save is rejected or the UI shows an explicit warning/confirmation that a 0 USD limit blocks all new tasks.
6. Reference only (do not execute against the shared server): backend unit test `apps/backend/tests/test_usage_diag_vault.py` is the place to prove the server side.

### TC-04: [KNOWN DEFECT KD-5] Save errors are not announced (no `role=alert` / `aria-live`)
1. PUT mock responds 400 `{"detail":"set a token or dollar limit, or choose 'off'"}`. Set `block`, both limits empty, click `saveBtn`.
2. Locate the box: `page.getByText("⚠ set a token or dollar limit, or choose 'off'")`.
3. Defective (current) behavior: `page.getByRole('alert')` has count 0 for this message; the box has no `role` and no `aria-live` attribute, and no ancestor up to the budget card has `aria-live`.
4. Expected (fixed) behavior: the box (or a live region containing it) has `role="alert"` or `aria-live="assertive|polite"`.
5. Also record whether `Kaydedildi.` sits in a live region (expected: `role="status"`).

### TC-05: [KNOWN DEFECT KD-6] No busy/disabled state on `Kaydet` (double submit)
1. PUT mock waits 1500 ms then responds 200 echo (mode `block` payload stays mocked).
2. Set `block`, `tokInput.fill(validTokens)`. Click `saveBtn` twice within 200 ms (`await saveBtn.click(); await saveBtn.click();`).
3. During the 1500 ms delay assert the button state: record `isDisabled()`, `aria-busy`, and label text.
4. Defective (current) behavior: `Kaydet` stays enabled with unchanged label, and the interceptor records 2 PUT requests.
5. Expected (fixed) behavior: the button is disabled (or `aria-busy="true"`) while the request is in flight and exactly 1 PUT is recorded.

### TC-06: [KNOWN DEFECT KD-7] Sticky `Kaydedildi.` after later edits
1. PUT mock responds 200 echo; mock the follow-up GET to return the saved budget. Set `block`, `tokInput.fill(validTokens)`, click `saveBtn`. Assert `Kaydedildi.` visible.
2. Without saving, change `tokInput.fill('200000')` and `modeSelect.selectOption('off')`.
3. Defective (current) behavior: `Kaydedildi.` is still visible although the form now holds unsaved changes.
4. Expected (fixed) behavior: `Kaydedildi.` disappears (or turns into an "unsaved changes" hint) as soon as any control changes.
5. Navigate to another sidebar view and back. Assert: `Kaydedildi.` is gone after re-mount (state is local) — record.

### TC-07: KD-1 real-server confirmation (harmless mode)
1. Remove all PUT mocks. `modeSelect.selectOption('off')`; `tokInput.fill('0')`; `usdInput.fill('')`. Click `saveBtn`.
2. Assert: the real server returns 400 and the UI shows `⚠ monthly_tokens must be a positive whole number` (server-side validation works even though the client sent the invalid value). Record as supporting evidence for KD-1.

### Cleanup C-1 (always, in `finally`)
1. `await page.request.put('http://localhost:8799/api/usage/budget', { headers: apiHeaders, data: original })`; assert 200.
2. Re-GET and assert the budget deep-equals `original`. On mismatch: retry once, then mark `FAILED — BUDGET NOT RESTORED` and report `original` vs current to the orchestrator.
3. Close the browser context.

## Assertions
- [ ] Each KD-1, KD-2, KD-4, KD-5, KD-6, KD-7 outcome is recorded as `reproduced` / `fixed` / `changed`, with a screenshot.
- [ ] No `mode: "block"` request reached the real server.
- [ ] Budget equals `original` after Cleanup.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests except the expected 400/422 PUTs listed in TC-01, TC-02, TC-04, TC-07.

## Screenshots required
- Page initial load
- `usage-kd1-native-invalid.png`, `usage-kd2-object-object.png`, `usage-kd4-block-usd0.png`, `usage-kd5-error-box.png`, `usage-kd6-double-submit.png`, `usage-kd7-sticky-saved.png`

## Pass criteria
No KD check ends as `changed`, Cleanup verified the budget equals `original`, AND no unexpected console/network errors. `reproduced` outcomes are reported as known defects, not failures.
