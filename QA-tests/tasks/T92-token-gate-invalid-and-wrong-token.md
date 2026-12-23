# T92-token-gate: Form validation. Whitespace and wrong token (401 bounce)

| Field | Value |
|---|---|
| Route | `/` (token gate) |
| Source | `apps/frontend/src/App.tsx` (`TokenGate`), `apps/frontend/src/api.ts` (`setToken` trims; `api()` calls `clearToken()` and `location.reload()` on any 401) |
| Flow | Form validation for the token gate: empty, whitespace-only and wrong token, by click and by Enter |
| Requires auth | no (this is the auth gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799`.
- Anonymous visitor. Each TC runs in its **own fresh isolated browser context** (empty sessionStorage and localStorage, so the UI is Turkish). Close the context after each TC. Never drive a shared page.
- `QA_TOKEN` env var is set. It is only used in TC-04 to check that recovery works. Never write a literal token anywhere.
- Rules from the source: the client only checks for a **non-empty raw value** (`disabled={!t}`). There is no trim check, no length check and no format check, and no error text appears anywhere on the gate. Only the server checks the token: the first `GET /api/inbox` returns 401 for a wrong token.
- Do **not** mock the 401 with `page.route`. The real backend returns it. Keep wrong-token submits to the ones listed here (one per TC), so the shared backend gets as little auth noise as possible.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control. Click nothing in the app shell while it flashes.

## Test data
- `devUrl = "http://localhost:8799/"`
- `emptyRequired = ""`
- `whitespaceOnly = "   "` (3 spaces)
- `wrongToken = "wrong-token-value-1234567890"`
- `validToken = process.env.QA_TOKEN` (runtime value only, TC-04)
- Reload detector: `page.evaluate(() => { window.__qaMarker = 1 })`. After a full reload it is `undefined`.
- Expected console errors **for wrong-token runs only**: `WebSocket connection to 'ws://localhost:8799/ws' failed: ... Unexpected response code: 403` and `Failed to load resource: the server responded with a status of 401 (Unauthorized)`.

## Steps

### TC-01: Validation matrix
For each input, fill the `Erişim token'ı` textbox, then submit it (click **`Kilidi aç`** if it is enabled, or press Enter). Check the result:

| Input | `Kilidi aç` state | Reload? | sessionStorage after settle | Visible feedback (current) |
|---|---|---|---|---|
| `emptyRequired` | disabled | no (Enter is a no-op) | `{}` | none |
| `whitespaceOnly` | **enabled** (KD-02) | yes, once | `as_token === ""` | none, the gate comes back empty |
| `wrongToken` (click) | enabled | yes, twice (submit, then the 401 bounce) | no `as_token` key | none (KD-01) |
| `wrongToken` (Enter) | enabled | yes, twice | no `as_token` key | none (KD-01) |

The gate has no max length and no pattern rule, so those columns are `n/a`. Screenshot each row's final state: `T92-empty.png`, `T92-whitespace.png`, `T92-wrong-click.png`, `T92-wrong-enter.png`.

### TC-02: Whitespace-only input
1. Fresh context. Navigate to `devUrl`.
2. Fill the input with `whitespaceOnly`. Assert: `Kilidi aç` is **enabled**.
3. Install the reload detector. Click `Kilidi aç`.
4. Assert: a full reload happened (`window.__qaMarker` is `undefined`).
5. Assert: `.gate-card` is visible, the input is empty, and `Kilidi aç` is disabled. `.shell` is absent.
6. Assert: `sessionStorage.getItem('as_token') === ""` (the key exists with an empty string, because `setToken` trimmed it).
7. Assert: no `/api/*` request and no `/ws` connection was made (an empty token counts as not signed in).
8. Assert: there is no error message on the gate.

### TC-03: Wrong token. The shell flashes, then the 401 bounce brings back the gate
1. Fresh context. Navigate to `devUrl`. Start recording network traffic and console messages.
2. Fill the input with `wrongToken`. Install the reload detector. Click **`Kilidi aç`**.
3. Assert: after the first reload, sessionStorage `as_token === wrongToken` for a short time, and `.shell` (sidebar with `Ofis`, `Panel`, `Ajanlar`, `Görevler`, `Onaylar`, ...) renders briefly. This was about 1.6 s in the analysis run. Record the time `.shell` was visible. Do not click anything in it.
4. Assert, from the network log: the WebSocket handshake to `/ws` is rejected with 403, and `GET /api/inbox` returns **401**.
5. Assert: within 5000 ms of the click, the page reloads again. `.gate-card` is visible with an empty input, `.shell` is absent, `sessionStorage.getItem('as_token') === null`, and the URL is still `devUrl`.
6. Assert: after the second reload, no more `/api/*` or `/ws` requests are made (no reload loop). Wait 3000 ms and check that the request count stays the same.
7. Assert: the only console errors are the two expected wrong-token errors from `Test data`.
8. Do it again in a new fresh context, but press **Enter** in the input instead of clicking. Assert the same steps 3 to 7.

### TC-04: Recovery after a wrong token
1. Go on in the context from TC-03, which is back on the gate after the bounce.
2. Fill the input with `validToken` (`page.fill`). Click `Kilidi aç`.
3. Assert: `.shell` is visible, heading level 1 is `Ofis`, and all `/api/*` calls (`/api/inbox`, `/api/ai-providers`, `/api/servers`, `/api/approvals?status=pending`, `/api/runs`, `/api/system`) return 200.
4. Assert: sessionStorage `as_token` equals `validToken` (compared inside the page). No new console errors after this unlock.

### TC-05: Negative and edge cases
- Single character `"x"`: the button enables. Do **not** submit it. Submitting it would be one more wrong-token call, and TC-03 already covers that path.
- Token with spaces inside, for example `"wrong token"`: not submitted. The client does not check it either, so the result would be the same as TC-03.
- Leading and trailing spaces around a wrong token: covered by the trim rule (T91 TC-05 shows trimming with the valid token).

### KD-01 (known defect, low): no "invalid token" feedback after the 401 bounce
- Current behavior (assert it to confirm the defect is still there): after TC-03 settles, the gate shows **no** error text. Check that the `.gate-card` text is exactly the brand, the help text, the empty input, `Kilidi aç` and the sessionStorage note, and that there is no `⚠` element and no element with `role="alert"`. The user only sees the app flash for about 1.6 s and then the empty gate.
- Expected after a fix: the gate shows a clear invalid-token message (for example `⚠ ...`), ideally without flashing the full shell first.
- Reporting: `known defect KD-01 (still present)` or `KD-01 fixed`.

### KD-02 (known defect, low): whitespace-only input enables the button and stores an empty token
- Current behavior (assert it): TC-02 steps 2, 4 and 6. The button is enabled for `"   "`, a full reload runs for nothing, and `as_token` is stored as `""`.
- Expected after a fix: `Kilidi aç` stays disabled (and Enter does nothing) when `value.trim() === ""`. Nothing is written to sessionStorage.
- Reporting: `known defect KD-02 (still present)` or `KD-02 fixed`.

### KD-03 (known defect, info): the shell renders with a token nobody has checked
- Current behavior (assert it): TC-03 step 3. `.shell` is visible and the WS handshake is tried (403) **before** `/api/inbox` returns 401.
- Expected after a fix: the token is checked (for example with a cheap authenticated call) before the shell mounts, or the gate shows a loading state.
- Reporting: `known defect KD-03 (still present)` or `KD-03 fixed`.

## Assertions
- [ ] Empty input: the button is disabled, Enter does nothing, sessionStorage is `{}`.
- [ ] Whitespace-only: the button is enabled, one reload, `as_token === ""`, the gate is back, no API traffic (KD-02).
- [ ] Wrong token (click and Enter): WS 403, `GET /api/inbox` 401, the token is cleared, the gate is back within 5 s, no reload loop.
- [ ] No feedback message after the bounce (KD-01).
- [ ] Recovery with the valid token after a bounce works and all `/api/*` calls return 200.
- [ ] No console errors apart from the two expected wrong-token errors in TC-03.
- [ ] No failed network requests except the expected `/ws` 403 and `/api/inbox` 401 in TC-03.

## Screenshots required
- `T92-empty.png`, `T92-whitespace.png`, `T92-wrong-click.png`, `T92-wrong-enter.png` (each validation state)
- `T92-wrong-shell-flash.png` (taken while `.shell` is briefly visible in TC-03, if the timing allows it)
- `T92-recovered.png` (final state after TC-04)

## Pass criteria
TC-01 to TC-05 pass AND no unexpected console or network errors. KD-01, KD-02 and KD-03 are reported separately as known defects and do not fail the task.
