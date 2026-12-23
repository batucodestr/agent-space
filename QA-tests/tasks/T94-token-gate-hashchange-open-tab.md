# T94-token-gate: hashchange on an open tab. Fresh token handed to the gate or to the wrong-token shell (regression, 1.2.0)

| Field | Value |
|---|---|
| Route | `/` (open tab, only the fragment changes) |
| Source | `apps/frontend/src/App.tsx` (`window.addEventListener("hashchange", ...)`: if `location.hash.startsWith("#token=")`, run `takeTokenFromFragment()` then `location.reload()`) |
| Flow | hashchange to `#token=<valid token>` on an already open tab (gate or wrong-token shell) reloads into the unlocked app; a non-token hash keeps the gate state |
| Requires auth | no (the fragment provides the auth) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`.
- Anonymous visitor. Each TC runs in its **own fresh isolated browser context** (empty sessionStorage). Close the context after each TC. Never drive a shared page.
- `QA_TOKEN` env var is set and matches `/^[A-Za-z0-9_-]{20,}$/` (check without logging the value; otherwise report `blocked`). Set the hash by passing the token as an argument, for example `page.evaluate(t => { location.hash = '#token=' + t }, process.env.QA_TOKEN)`. **Never write a literal token.** Redact `#token=<redacted>` in every trace or log you keep.
- **Regression check:** in versions before 1.2.0, the desktop launcher could not hand a fresh token to a tab that was already open (only the fragment changed and nothing happened). TC-01 to TC-03 must pass. Any failure there is a **regression**, not a known defect.
- `page.route` is used **only** to hold back API responses so the wrong-token shell stays visible. Responses are passed on unchanged with `route.continue()` after the delay. **Never fulfill or mock a 401.** If the runner sandbox has no `setTimeout`, use `await page.waitForTimeout(4000)` inside the handler.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control. Click nothing in the app shell.

## Test data
- `devUrl = "http://localhost:8799/"`
- `validToken = process.env.QA_TOKEN` (runtime value only)
- `wrongToken = "wrong-token-value-1234567890"`
- `typedValue = "typed"` (typed into the gate, never submitted)
- `shortHash = "#token=short"`
- `nonTokenHash = "#foo"`
- Reload detector: `page.evaluate(() => { window.__qaMarker = 1 })`. After a full reload it is `undefined`.

## Steps

### TC-01: Happy path. A valid token handed to the open gate
1. Fresh context. Navigate to `devUrl`. Assert: `.gate-card` is visible and `as_token` is `null`.
2. Install the reload detector.
3. Set `location.hash = '#token=' + validToken` (with `page.evaluate`, token as an argument). Wait for the load event.
4. Assert: a full reload happened (`window.__qaMarker` is `undefined`).
5. Assert: `location.href === devUrl` and `location.hash === ""` (the fragment was removed before the reload).
6. Assert: `.shell` is visible, `.gate-card` is absent, heading level 1 is `Ofis`, and `as_token` equals `validToken` (compared inside the page).
7. Assert: `/api/inbox`, `/api/ai-providers`, `/api/servers`, `/api/approvals?status=pending`, `/api/runs` and `/api/system` all return 200. `/ws` opens. No console errors.
8. Screenshot `T94-hashchange-gate-unlocked.png`.

### TC-02: Regression. A valid token handed to the wrong-token shell before the 401 bounce
1. Fresh context. Before anything else, install `page.route('**/api/**', async r => { await page.waitForTimeout(4000); await r.continue(); })`. This holds API responses for 4 s and passes them on unchanged.
2. Navigate to `devUrl`. Fill `Erişim token'ı` with `wrongToken`. Click **`Kilidi aç`**.
3. Assert: after the reload, `.shell` is visible and `as_token === wrongToken`. `/api/inbox` is still pending, so the 401 bounce has not happened yet. A `/ws` 403 is expected here.
4. Run `page.unroute('**/api/**')` so the valid-token load is not held back. Install the reload detector.
5. Within the 4 s window, set `location.hash = '#token=' + validToken`. Wait for the load event.
6. Assert: a full reload happened. `location.href === devUrl` (the fragment is removed). `as_token` equals `validToken`, and the wrong token is gone.
7. Assert: `.shell` is visible, heading level 1 is `Ofis`, and **every** `/api/*` call after the reload returns 200. No 401 after the reload, and no bounce to the gate within 5000 ms.
8. Allowed console errors: only the `/ws` 403 from step 3 (before the hashchange). Held requests that were cut off by the reload may show as aborted. That is expected.
9. Screenshot `T94-hashchange-wrong-shell-recovered.png`.

### TC-03: Regression. A valid token handed to the gate after the wrong-token bounce
1. Fresh context, no route. Navigate to `devUrl`. Fill with `wrongToken` and click `Kilidi aç`.
2. Wait until the 401 bounce settles: `.gate-card` is visible and `as_token` is `null` (within 5000 ms).
3. Install the reload detector. Set `location.hash = '#token=' + validToken`.
4. Assert: a full reload happened, the URL is `devUrl`, `.shell` is visible, heading level 1 is `Ofis`, `as_token` equals `validToken`, and all `/api/*` calls after the reload return 200.

### TC-04: A non-token hash keeps the gate state without reloading
1. Fresh context. Navigate to `devUrl`. Type `typedValue` into `Erişim token'ı`. Assert: `Kilidi aç` is enabled.
2. Install the reload detector. Set `location.hash = nonTokenHash`. Wait 1000 ms.
3. Assert: `window.__qaMarker === 1` (no reload), the input value is still `typedValue`, `location.hash === "#foo"`, and `as_token` is `null`.
4. Clear the input. Do not submit `typedValue`.

### TC-05: Negative and edge cases
- Setting the same valid fragment twice: after TC-01 the hash is empty again, so setting `#token=<validToken>` once more fires hashchange again. Expect one more reload and the app is still unlocked. Run this once in the TC-01 context.
- Setting a hash on the unlocked shell to `#foo`: no reload, the shell stays, and the session is kept.
- Do not test `#token=<wrong 20+ char value>` through hashchange. It would add another wrong-token call to the shared backend, and T93 TC-05 already covers that load path.

### KD-01 (known defect, low): hashchange reloads for any `#token=` prefix and leaves malformed fragments in the URL
1. Fresh context. Navigate to `devUrl`. Type `typedValue` into the input. Install the reload detector.
2. Set `location.hash = shortHash`. Wait for the load event.
3. Current behavior (assert it to confirm the defect is still there): a full reload **does** happen (`window.__qaMarker` is `undefined`), because the listener only checks `startsWith('#token=')`. The typed value is lost (the input is empty). The gate is shown. `as_token` is `null`. `location.hash` is still `#token=short`.
4. Expected after a fix: a malformed `#token=` fragment does not cause a reload, or at least it is removed from the URL. The typed input is kept.
5. Reporting: `known defect KD-01 (still present)` or `KD-01 fixed`. If it is fixed, check again that TC-01 to TC-03 still pass, because the fix touches the same listener.
6. Screenshot `T94-hashchange-short-kd.png`.

## Assertions
- [ ] Gate plus valid `#token=` hashchange: reload, fragment removed, `.shell` visible, `as_token` = `validToken`, all `/api/*` 200.
- [ ] Wrong-token shell (401 held back) plus valid hashchange: the wrong token is replaced, the fragment is removed, all `/api/*` 200 after the reload, no bounce (regression 1.2.0).
- [ ] Gate after the wrong-token bounce plus valid hashchange: unlocks (regression 1.2.0).
- [ ] `#foo` on the gate: no reload, the typed value is kept.
- [ ] `#token=short`: reloads, the typed value is lost, the fragment stays (KD-01, current behavior).
- [ ] No 401 was mocked. `page.route` only delayed the responses and then continued them unchanged.
- [ ] No console errors apart from the expected wrong-token errors (`/ws` 403, `/api/inbox` 401) in TC-02 and TC-03 before the hashchange.
- [ ] No failed network requests after any valid-token reload.

## Screenshots required
- `T94-hashchange-gate-unlocked.png`
- `T94-hashchange-wrong-shell-recovered.png` (final state of the regression path)
- `T94-hashchange-short-kd.png` (known defect state)

## Pass criteria
TC-01 to TC-05 pass AND no unexpected console or network errors. A failure in TC-01 to TC-03 is reported as a **regression of the 1.2.0 fix**. KD-01 is reported separately as a known defect and does not fail the task.
