# T76-usage-budget-validation: Form validation — budget-limit (server error matrix, mocked PUT)

| Field | Value |
|---|---|
| Route | `/ (view: usage)` (single-page app, no URL routing) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (`save`, `Err` from `ui/kit.tsx`); messages from `apps/backend/app/usage.py` `set_budget` (lines 45-53) |
| Flow | Validation: block with both limits empty; token limit 0 / -5; USD -1; invalid mode; error then success transition |
| Requires auth | yes (TokenGate, token from `QA_TOKEN`) |
| Required role | anonymous |
| Destructive | no (`PUT /api/usage/budget` is intercepted by `page.route` and never reaches the server) |
| Estimated steps | 36 |

## Preconditions
- App running at `http://localhost:8799`.
- Environment variable `QA_TOKEN` holds a valid app token (never write the literal value anywhere).
- Token-gated single user ("anonymous").
- Isolated browser context per runner, closed in `finally`.
- Before navigating, register a PUT interceptor: `page.route(url => new URL(url).pathname === '/api/usage/budget', handler)`. The handler records `route.request().postDataJSON()` and fulfills the response from the matrix below. It MUST NOT call `route.continue()` / `route.fallback()` for any `mode: "block"` request — invalid block payloads must never reach the shared server (a regressed server could store them and block every runner).
- `GET /api/usage` uses the real backend (read-only) unless a step says otherwise. Because a successful mocked PUT triggers a real re-GET, after a mocked success the inputs revert to the real server values — this is expected in this task.
- Never mock any response with HTTP 401 (the app clears the token and reloads). Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `AI sağlayıcısı ekle`.

## Test data
- `startUrl = "http://localhost:8799/#token=" + process.env.QA_TOKEN`
- `sidebarButton = page.getByRole('button', { name: 'Kullanım ve Maliyet', exact: true })`
- Controls: `modeSelect` (`combobox` `Limit modu`), `tokInput` (`spinbutton` `Aylık token limiti`), `usdInput` (`spinbutton` `Aylık dolar limiti`), `saveBtn` (`button` `Kaydet`, exact)
- Server messages (verbatim from `usage.py`; mock response = HTTP 400, `{"detail": "<message>"}`):
  - `MSG_NO_LIMIT = "set a token or dollar limit, or choose 'off'"`
  - `MSG_TOKENS = "monthly_tokens must be a positive whole number"`
  - `MSG_USD = "monthly_usd cannot be negative"`
  - `MSG_MODE = "mode must be one of off, block"`
- Valid values: `validTokens = "100000"`, `validUsd = "10"`
- Invalid values: `zeroTokens = "0"`, `negTokens = "-5"`, `negUsd = "-1"`, `lettersTokens = "abc"`, `emptyRequired = ""`

## Steps

### TC-01: Happy path control — valid input is accepted (mocked success)
1. Navigate to `startUrl`; click `sidebarButton`; wait for `Bütçe limiti (aylık)`.
2. `modeSelect.selectOption('block')`; `tokInput.fill(validTokens)`; `usdInput.fill(validUsd)`.
3. Click `saveBtn`. Mock responds 200 with the request body echoed.
4. Assert: recorded body is `{"mode":"block","monthly_tokens":100000,"monthly_usd":10}`.
5. Assert: `Kaydedildi.` is visible, no `⚠` box. (Then the real re-GET restores the real values into the inputs.)

### TC-02: Form validation — `budget-limit`
For each row: reload the view (click another sidebar view, then `sidebarButton`) so `Kaydedildi.`/error state is reset, set the inputs, click `saveBtn`, and assert. The mock returns the listed response.

| # | mode | tokens | usd | Expected PUT body | Mock response | Expected visible result |
|---|---|---|---|---|---|---|
| V1 | `block` | `""` | `""` | `{"mode":"block","monthly_tokens":null,"monthly_usd":null}` | 400 `MSG_NO_LIMIT` | `⚠ set a token or dollar limit, or choose 'off'` |
| V2 | `block` | `"0"` | `""` | `{"mode":"block","monthly_tokens":0,"monthly_usd":null}` | 400 `MSG_TOKENS` | `⚠ monthly_tokens must be a positive whole number` |
| V3 | `block` | `"-5"` | `""` | `{"mode":"block","monthly_tokens":-5,"monthly_usd":null}` | 400 `MSG_TOKENS` | `⚠ monthly_tokens must be a positive whole number` |
| V4 | `block` | `"100000"` | `"-1"` | `{"mode":"block","monthly_tokens":100000,"monthly_usd":-1}` | 400 `MSG_USD` | `⚠ monthly_usd cannot be negative` |
| V5 | `off` | `"0"` | `""` | `{"mode":"off","monthly_tokens":0,"monthly_usd":null}` | 400 `MSG_TOKENS` | `⚠ monthly_tokens must be a positive whole number` (limits are validated even in off mode) |
| V6 | `off` | `""` | `"-1"` | `{"mode":"off","monthly_tokens":null,"monthly_usd":-1}` | 400 `MSG_USD` | `⚠ monthly_usd cannot be negative` |
| V7 | `block` | `"abc"` (typed via `pressSequentially`) | `""` | `{"mode":"block","monthly_tokens":null,"monthly_usd":null}` (letters leave the number input empty) | 400 `MSG_NO_LIMIT` | `tokInput` value is `''`; `⚠ set a token or dollar limit, or choose 'off'` |

For every error row additionally assert:
- `Kaydedildi.` is NOT visible.
- The error box is inside the `Bütçe limiti (aylık)` card, below the help text.
- The inputs keep the typed values (no re-GET after a failed PUT).
- Screenshot `usage-validation-V<n>.png`.

Summary per field:

| Field | Empty value error | Pattern / range violation | Max-length overflow |
|---|---|---|---|
| `Limit modu` | n/a (always one of 2 options) | server `MSG_MODE` for unknown mode (TC-04) | n/a |
| `Aylık token limiti` | allowed (`null`); with block + USD empty → `MSG_NO_LIMIT` | `0`, `-5` → `MSG_TOKENS`; `1.5` → see T77 KD-2 | n/a (no maxlength; JS number) |
| `Aylık dolar limiti` | allowed (`null`); with block + tokens empty → `MSG_NO_LIMIT` | `-1` → `MSG_USD`; `0.3` → see T75 KD-3 | n/a |

### TC-03: Error → success transition
1. Run V1 (error visible).
2. Without re-mounting, `tokInput.fill(validTokens)`; click `saveBtn`; mock responds 200 echo.
3. Assert: the `⚠` box disappears and `Kaydedildi.` is visible.
4. Then set `tokInput.fill('0')`, click `saveBtn` (mock 400 `MSG_TOKENS`). Assert: `Kaydedildi.` disappears and `⚠ monthly_tokens must be a positive whole number` is visible.

### TC-04: Negative & edge cases
- Unknown mode (API-level, mocked): in the page, run `fetch('/api/usage/budget', {method:'PUT', headers:{'content-type':'application/json','X-Agent-Space-Token': sessionStorage.getItem('as_token')}, body: JSON.stringify({mode:'ask'})})` — the interceptor returns 400 `MSG_MODE`; assert the interceptor recorded `{"mode":"ask"}`. (Documents that the UI cannot produce this value: `modeSelect` options are exactly `off`, `block`.)
- Server error with no JSON body (mock 500, body `"oops"`, `text/plain`): click `saveBtn` with valid data. Assert: `⚠ Internal Server Error` (falls back to `statusText`) is visible and `Kaydedildi.` is not.
- Network failure (mock `route.abort('failed')`): click `saveBtn`. Assert an error box starting with `⚠ ` is visible (e.g. `⚠ Failed to fetch`).
- Keyboard: focus `usdInput`, press `Enter`. Assert: NO PUT is sent (the controls are not inside a `<form>`; Enter does not submit). Record the result.

## Assertions
- [ ] Each matrix row sent exactly the listed PUT body and rendered the exact `⚠ <message>` text.
- [ ] `Kaydedildi.` never visible together with a `⚠` box.
- [ ] No `mode: "block"` request reached the real server (interceptor log shows every PUT fulfilled by the mock).
- [ ] Inputs keep their values after a failed save.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests except the deliberately mocked 400/500/aborted PUTs.

## Screenshots required
- Page initial load
- Each validation error state (`usage-validation-V1.png` .. `usage-validation-V7.png`)
- Final state after TC-03

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND the real budget is unchanged (optional final check: real `GET /api/usage` budget equals the value seen on first load).
