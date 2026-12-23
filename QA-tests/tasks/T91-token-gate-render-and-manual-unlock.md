# T91-token-gate: Gate render, autofocus, empty input, and unlock by click and by Enter

| Field | Value |
|---|---|
| Route | `/` (token gate, rendered while sessionStorage `as_token` is missing or empty) |
| Source | `apps/frontend/src/App.tsx` (`TokenGate`), `apps/frontend/src/api.ts` (`getToken` / `setToken`) |
| Flow | Unlock by pasting a valid token and clicking `Kilidi aç`; unlock by pressing Enter; empty input is a no-op; reload keeps the session |
| Requires auth | no (this is the auth gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`.
- Anonymous visitor. The valid token comes from the `QA_TOKEN` environment variable. Read it at runtime and pass it as a variable (for example as an argument to `page.fill` or `page.evaluate`). **Never write a literal token** into the task, notes, logs, screenshots or the report. When you assert on the token, only compare it inside the page or check `length > 0`.
- Each TC runs in its **own fresh isolated browser context** (`browser.newContext()`), so sessionStorage and localStorage start empty. Close the context at the end of each TC. Never drive a shared page.
- Fresh localStorage means the UI language is Turkish (`as_lang` not set). Every expected string below is the Turkish one.
- Safety (all steps): never click `Kilitle (token'ı unut)`, never click `Agent Space'i kapat`, never rotate tokens. After the unlock this task only reads the app shell. It clicks nothing in it.
- Pre-check: `QA_TOKEN` is non-empty. If it is empty, stop and report `blocked: QA_TOKEN not set`.

## Test data
- `devUrl = "http://localhost:8799/"`
- `validToken = process.env.QA_TOKEN` (runtime value only)
- `emptyValue = ""`
- `oneChar = "x"` (used only to check that the button enables. Do not submit it.)
- `helpText = "Backend'in ilk çalıştırmada oluşturduğu erişim token'ını yapıştırın. Token ~/.agent-space/token dosyasında saklanır."`
- `noteText = "Token yalnızca bu tarayıcı sekmesinde tutulur (sessionStorage)."`
- `inputName = "Erişim token'ı"` (aria-label and placeholder)
- `unlockLabel = "Kilidi aç"`
- Reload detector: `await page.evaluate(() => { window.__qaMarker = 1 })`. After a full reload, `window.__qaMarker` is `undefined`. If it is still `1`, no reload happened.

## Steps

### TC-01: Gate render and autofocus
1. Create a fresh context and a page. Navigate to `devUrl`.
2. Assert: the document title is `Agent Space`.
3. Assert: `.gate > .gate-card` is visible. `.shell` is absent.
4. Assert: the brand `Agent Space` (box icon) is visible inside `.gate-card` and is not a link (no `<a>` ancestor).
5. Assert: the text `helpText` is visible.
6. Assert: a textbox with accessible name `inputName` is visible. It has `type="password"`, placeholder `inputName` and an empty value.
7. Assert: `document.activeElement` is that input (autofocus). Check it with `page.evaluate(() => document.activeElement?.getAttribute('aria-label'))`, which returns `inputName`.
8. Assert: the button `unlockLabel` is visible and **disabled**.
9. Assert: the text `noteText` is visible.
10. Assert: `sessionStorage.length === 0` and `sessionStorage.getItem('as_token') === null`.
11. Assert: no network request to `/api/*` was made and no WebSocket to `/ws` was opened while the gate is shown.
12. Screenshot `T91-gate-initial.png`.

### TC-02: Empty input. The button is disabled and Enter does nothing
1. Fresh context. Navigate to `devUrl`. Install the reload detector.
2. Click inside the input. Press `Enter`.
3. Wait 1000 ms. Assert: `window.__qaMarker === 1` (no reload), the URL is still `devUrl`, and sessionStorage is still empty.
4. Type `oneChar`. Assert: `Kilidi aç` is **enabled**.
5. Clear the input (select all, then Backspace). Assert: `Kilidi aç` is **disabled** again and the input value is `""`.
6. Press `Enter` again. Wait 1000 ms. Assert: `window.__qaMarker === 1` and `sessionStorage.getItem('as_token') === null`.
7. Assert: `Kilidi aç` `isDisabled()` returns `true`. Do not force-click it. Run `page.evaluate(() => document.querySelector('.gate-card button').click())` (a DOM click on a disabled button does nothing), wait 1000 ms, then assert `window.__qaMarker === 1` and sessionStorage is still empty.
8. Screenshot `T91-gate-empty-disabled.png`.

### TC-03: Happy path. Unlock by pasting the token and clicking `Kilidi aç`
1. Fresh context. Navigate to `devUrl`.
2. Fill the `inputName` textbox with `validToken`. This works like a paste. Use `page.fill`, not `type`, so the value never shows up in a keystroke log.
3. Assert: the input still has `type="password"`, so the value is masked. `Kilidi aç` is enabled.
4. Install the reload detector. Click **`Kilidi aç`**.
5. Wait for the load event. Assert: `window.__qaMarker` is `undefined` (a full reload happened).
6. Assert: `.shell` is visible and `.gate-card` is absent. Heading level 1 is `Ofis`.
7. Assert: `page.evaluate(t => sessionStorage.getItem('as_token') === t, validToken)` returns `true`.
8. Assert: the URL is `devUrl` with no hash.
9. Assert, from the network log: `GET /api/inbox`, `GET /api/ai-providers`, `GET /api/servers`, `GET /api/approvals?status=pending`, `GET /api/runs`, `GET /api/system` all return 200, and every request carries a non-empty `X-Agent-Space-Token` header (check `length > 0` only).
10. Assert: the WebSocket to `/ws` opens (no 403).
11. Assert: no console error during the unlock.
12. Screenshot `T91-unlocked-by-click.png`.

### TC-04: Happy path. Unlock by pressing Enter
1. Fresh context. Navigate to `devUrl`.
2. Fill the `inputName` textbox with `validToken`. Focus stays in the input.
3. Install the reload detector. Press **`Enter`**.
4. Assert: a full reload happened (`window.__qaMarker` is `undefined`), `.shell` is visible, `.gate-card` is absent, and heading level 1 is `Ofis`.
5. Assert: sessionStorage `as_token` equals `validToken` (compared inside the page).
6. Assert: all `/api/*` calls from TC-03 step 9 return 200. No console error.
7. Screenshot `T91-unlocked-by-enter.png`.

### TC-05: Token is trimmed on save
1. Fresh context. Navigate to `devUrl`.
2. Fill the input with `"  " + validToken + "  "` (two spaces before and after).
3. Click `Kilidi aç`.
4. Assert: `.shell` is visible. sessionStorage `as_token` equals `validToken` exactly, with no spaces (`setToken` trims). All `/api/*` calls return 200.

### TC-06: Reload keeps the session, and the session is per tab
1. Go on from the end of TC-03 (same context and page, unlocked), or unlock again in a fresh context.
2. Reload the page (`page.reload()`).
3. Assert: `.shell` is visible, `.gate-card` is absent, heading level 1 is `Ofis`, sessionStorage `as_token` is still equal to `validToken`, and all `/api/*` calls return 200.
4. Reload a second time. Assert: the same result (still unlocked).
5. In the **same context**, open a brand-new page with `context.newPage()`, not `window.open`, because `window.open` copies sessionStorage. Navigate it to `devUrl`.
6. Assert: the new page shows `.gate-card` with an empty input, and its `sessionStorage.getItem('as_token')` is `null`. sessionStorage belongs to one tab.
7. Assert: the first page is still unlocked after the second page was opened. Reload it and check that `.shell` is visible.
8. Close the context. Do **not** use `Kilitle (token'ı unut)` to clean up. Closing the context throws the session away.

### TC-07: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kilidi aç` (empty input) | click attempt / `isDisabled()` | disabled, no reload, sessionStorage empty |
| `Kilidi aç` (`oneChar` typed) | check state only | enabled (do not click it) |
| `Kilidi aç` (valid token) | click | full reload, `.shell` shown, `as_token` = valid token |
| Enter key (valid token) | keypress in the input | same result as clicking |
| Enter key (empty) | keypress in the input | no reload, sessionStorage empty |

### TC-08: Negative and edge cases
- Optional English check: in a fresh context, before navigation, run `context.addInitScript(() => localStorage.setItem('as_lang', 'en'))`. Navigate to `devUrl`. Assert: the help text is `Paste the access token the backend created on first start. It is stored in ~/.agent-space/token.`, the textbox name is `Access token`, the button is `Unlock` (disabled), and the note is `The token is kept only in this browser tab (sessionStorage).`
- Keyboard only: in a fresh context, after the page loads, do not click anything. Type straight away (autofocus). The typed characters go into the token input and `Kilidi aç` turns enabled. Clear the input afterwards. Do not submit it.
- Tab order: from the input, press `Tab`. With an empty input, the disabled button is skipped. With text in the input, the button gets focus.

### KD-01 (known defect, info): password field is not inside a form
- Current behavior (assert it to confirm the defect is still there): `page.evaluate(() => document.querySelector('input[type=password]').closest('form'))` returns `null`. Chrome logs the verbose DOM message `[DOM] Password field is not contained in a form`. There is no visible `<label>`, only `aria-label`. `autocomplete` is not set.
- Expected after a fix: the input is inside a `<form>` whose submit runs `go()`, and it has a fitting `autocomplete` attribute, so password managers can work with it.
- Reporting: if the current behavior is still seen, report it as `known defect KD-01 (still present)`, not as a new failure. If it is gone, report `KD-01 fixed` and check that click and Enter unlock (TC-03 and TC-04) still pass.

## Assertions
- [ ] Gate shows the brand `Agent Space`, `helpText`, the password textbox `Erişim token'ı`, the `Kilidi aç` button and `noteText`.
- [ ] The token input is focused on load and has `type=password`.
- [ ] `Kilidi aç` is disabled for `""` and enabled for any typed character.
- [ ] Enter on an empty input: no reload, sessionStorage empty.
- [ ] Click and Enter with `validToken`: full reload, `.shell` visible, `h1` = `Ofis`, `as_token` = `validToken`, URL = `devUrl`.
- [ ] Leading and trailing spaces are trimmed before storage.
- [ ] Reload keeps the session. A new page in the same context starts locked.
- [ ] No `/api/*` or `/ws` traffic while the gate is shown.
- [ ] No console errors at any step. Only the verbose DOM message from KD-01 is allowed.
- [ ] No failed network requests (no 4xx/5xx).
- [ ] The token value never shows up in logs, notes or screenshots.

## Screenshots required
- `T91-gate-initial.png` (page initial load)
- `T91-gate-empty-disabled.png` (empty or disabled state)
- `T91-unlocked-by-click.png` (final state after the happy path)
- `T91-unlocked-by-enter.png`

## Pass criteria
TC-01 to TC-08 pass AND no unexpected console or network errors. KD-01 is reported separately as a known defect and does not fail the task.
