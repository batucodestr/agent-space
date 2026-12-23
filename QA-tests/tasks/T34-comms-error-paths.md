# T34-comms-error-paths: Failed POST/GET on /api/messages shows the ⚠ error box

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `comms`) |
| Source | `apps/frontend/src/ui/Comms.tsx`, `apps/frontend/src/api.ts`, `apps/frontend/src/ui/kit.tsx` (`Err`) |
| Flow | Error path: a failed POST or GET shows a `⚠ …` error box |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no. All failures are produced with `page.route` mocks or context offline emulation, so nothing is stored. |
| Estimated steps | 28 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Click the sidebar button `İletişim` (`getByRole('button', { name: 'İletişim', exact: true })`). Assert: `h1` is `İletişim`. A reload returns to Office.
- The runner uses its own isolated browser context (viewport 1280x800).
- **Every POST in this task must be fulfilled or aborted by a mock and never forwarded to the backend.** Real sends belong only to T33.
- **Never mock a `401`.** `api.ts` clears the token and reloads on 401.
- Never stop the backend. Use `page.route` or `context.setOffline(true)`.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token-rotation control.

## Test data
- `text = "QA T34 hata yolu"`
- `mock500 = { status: 500, contentType: 'application/json', body: '{"detail":"QA mock failure"}' }` → expected box `⚠ QA mock failure`
- `mock500NoJson = { status: 500, contentType: 'text/plain', body: 'oops' }` → expected box `⚠ Internal Server Error` (falls back to `statusText`)
- `mock400 = { status: 400, contentType: 'application/json', body: '{"detail":"unknown sender or recipient"}' }` (the backend `ValueError` text from `comms.py`) → `⚠ unknown sender or recipient`
- `mock400Empty = { status: 400, contentType: 'application/json', body: '{"detail":"empty message"}' }` → `⚠ empty message`
- `mock413 = { status: 413, contentType: 'application/json', body: '{"detail":"request body too large"}' }` → `⚠ request body too large`
- `errorBox` = the element whose text starts with `⚠ ` directly below the composer card

## Steps

### TC-01: Happy path — POST 500 shows the error and keeps the text
1. Install `page.route('**/api/messages', r => r.request().method() === 'POST' ? r.fulfill(mock500) : r.continue())`.
2. Fill the message input with `text`. Click **`Gönder`**.
3. Assert: `errorBox` is visible with text exactly `⚠ QA mock failure`, using the error colour (`var(--err)` on `var(--err-bg)`).
4. Assert: the input still holds `text`, `Gönder` is still enabled, and `Alıcı` is unchanged.
5. Assert: no extra `GET /api/messages` was sent after the failed POST (`load()` only runs on success).
6. Assert: the error box has no `role="alert"` and no `aria-live`. **Known defect (a11y, low): the error is not announced to screen readers.** Record it.

### TC-02: Error clears after a successful retry
1. Change the route so POST is fulfilled with `200 {}` (still mocked).
2. Click **`Gönder`** again.
3. Assert: `errorBox` disappears (`setErr(null)`), the input is empty, `Gönder` is disabled, and a real `GET /api/messages` returns 200.

### TC-03: Server error message variants (mocked POST)
| Mock | Expected box text | Input kept |
|---|---|---|
| `mock500NoJson` | `⚠ Internal Server Error` | yes |
| `mock400` | `⚠ unknown sender or recipient` | yes |
| `mock400Empty` | `⚠ empty message` | yes |
| `mock413` | `⚠ request body too large` | yes |
| `route.abort('failed')` | `⚠ ` followed by the browser fetch error (for example `Failed to fetch`). Record the exact text. | yes |

For each row: install the mock, fill `text`, click **`Gönder`**, assert the box text and that the input is kept, then remove the mock.

### TC-04: GET failure on mount
1. Click sidebar `Ofis`. Install `page.route('**/api/messages', r => r.request().method() === 'GET' ? r.fulfill(mock500) : r.continue())`.
2. Click sidebar `İletişim`.
3. Assert: `errorBox` shows `⚠ QA mock failure`, no message cards render, and `Henüz mesaj yok.` is visible (the list stays `[]`).
4. Assert: the composer still works. Typing `text` enables `Gönder`. Do not click it.
5. Remove the GET mock. Remount (sidebar `Ofis`, then `İletişim`). Assert: the box is gone (new component state) and the real list renders.

### TC-05: Stale GET error after recovery
1. Repeat TC-04 steps 1–3 so the box shows `⚠ QA mock failure`.
2. Remove the GET mock without remounting. Trigger a reload of the list with a new store event: in DEV, run `window.__store.setState(s => ({ events: [{ id: 'qa-ev-' + Date.now(), type: 'qa.probe', payload: {} }, ...s.events] }))`. This changes `events[0].id`, which re-runs `load()`. In a production build, wait for any real bus event (up to 60 s), or mark the step `skipped`.
3. Assert: a real `GET /api/messages` returns 200 and the list renders.
4. Record whether the `⚠ QA mock failure` box is still visible. **Expected per source: it stays**, because `load()` never calls `setErr(null)` on success. Record **known defect (UX, low): a stale GET error stays after a successful reload.**

### TC-06: Negative & edge cases
- Offline: `context.setOffline(true)`, fill `text`, click **`Gönder`**. Assert: the box shows `⚠ ` plus a network error, and the input is kept. `context.setOffline(false)`. No POST reached the backend.
- Slow POST: route POST to wait 3 s and then fulfill `200 {}`. Click **`Gönder`** once. Assert: during the wait, `Gönder` stays enabled with no spinner or "sending" state. Record **known defect (UX, low): no in-flight state**, which allows duplicate sends (see T32 TC-06).
- A long error detail (`detail` = 500 × `"e"`): assert the box wraps inside the page with no horizontal page scroll (`document.documentElement.scrollWidth <= innerWidth`).
- Remove all routes at the end (`page.unroute('**/api/messages')`).

## Assertions
- [ ] A failed POST shows `⚠ {detail}` (or `⚠ {statusText}` without JSON), keeps the input text and does not reload the list.
- [ ] A successful retry clears the error box and the input.
- [ ] A failed GET on mount shows the error box and the empty-state text.
- [ ] Known defects recorded: error box not announced (no `role="alert"`), stale GET error after recovery, no in-flight state.
- [ ] No real `POST /api/messages` reached the backend in this task.
- [ ] No console errors in DevTools at any step, other than the failed-resource lines the mocks cause on purpose.
- [ ] No failed network requests (no 4xx/5xx) except the mocked ones.

## Screenshots required
- POST 500 error box with the text kept (TC-01 step 3)
- GET-on-mount error state (TC-04 step 3)
- Stale error after recovery (TC-05 step 4)

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND no real message was stored. Known defects are reported but do not fail the run.
