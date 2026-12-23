# T93-token-gate: Desktop launcher deep link `/#token=...`. Auto unlock, fragment removed, malformed fragments

| Field | Value |
|---|---|
| Route | `/#token=<token>` |
| Source | `apps/frontend/src/App.tsx` (`takeTokenFromFragment`, regex `^#token=([A-Za-z0-9_-]{20,})$`, `history.replaceState(null, "", location.pathname + location.search)`) |
| Flow | Deep link `/#token=<valid token>` unlocks on its own and removes the fragment from the URL and history; a malformed `#token=` fragment is ignored |
| Requires auth | no (the fragment provides the auth) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 32 |

## Preconditions
- App running at `http://localhost:8799`.
- Anonymous visitor. Each TC runs in its **own fresh isolated browser context** (empty sessionStorage). Close the context after each TC. Never drive a shared page.
- `QA_TOKEN` env var is set. Build the deep link at runtime: `` deepLink = `http://localhost:8799/#token=${process.env.QA_TOKEN}` ``. **Never write a literal token.** A page.goto URL with the token in it can end up in traces, HAR files and runner logs. Redact it as `#token=<redacted>` before you save or report anything.
- Pre-check (no logging of the value): `/^[A-Za-z0-9_-]{20,}$/.test(process.env.QA_TOKEN)` is `true`. If it is `false`, the deep link cannot work by design. Stop and report `blocked: QA_TOKEN does not match the fragment regex`.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control. Click nothing in the app shell.

## Test data
- `devUrl = "http://localhost:8799/"`
- `deepLink = devUrl + "#token=" + QA_TOKEN` (runtime value)
- `deepLinkWithQuery = "http://localhost:8799/?x=1#token=" + QA_TOKEN`
- `shortFragmentUrl = "http://localhost:8799/#token=short"` (5 chars, under 20)
- `nineteenCharsUrl = "http://localhost:8799/#token=abcdefghijklmnopqrs"` (19 chars, one under the limit)
- `badCharFragmentUrl = "http://localhost:8799/?x=1#token=abc$defghijklmnopqrstuvwxyz"` (invalid char `$`)
- `syntaxOkWrongUrl = "http://localhost:8799/#token=qaqaqaqaqaqaqaqaqaqa"` (exactly 20 allowed chars, not a real token)
- `emptyFragmentUrl = "http://localhost:8799/#token="`

## Steps

### TC-01: Happy path. The deep link unlocks and removes the fragment
1. Fresh context, new page. Navigate to `deepLink`. Wait for the load event.
2. Assert: `location.hash === ""` and `location.href === devUrl`.
3. Assert: `.shell` is visible, `.gate-card` is absent, and heading level 1 is `Ofis`. The gate is never shown: put a `MutationObserver` or `page.waitForSelector('.gate-card', { state: 'attached', timeout: 1500 })` in place and expect it to time out, because the token is written before the first render.
4. Assert: `page.evaluate(t => sessionStorage.getItem('as_token') === t, QA_TOKEN)` is `true`.
5. Assert, from the network log: `GET /api/inbox`, `/api/ai-providers`, `/api/servers`, `/api/approvals?status=pending`, `/api/runs` and `/api/system` all return 200. The WebSocket `/ws` opens. No console errors or warnings.
6. Assert: no request sent to the server has the token in its URL (fragments never leave the browser). Search the request URLs for the token value inside the runner, then report only `true` or `false`.
7. Screenshot `T93-deeplink-unlocked.png`.

### TC-02: History. The fragment entry is replaced, not added
1. Baseline: fresh context A, new page, navigate to `devUrl` (no fragment). Read `baseline = history.length`. Close A.
2. Fresh context B, new page, navigate to `deepLink`. Read `afterDeepLink = history.length`.
3. Assert: `afterDeepLink === baseline` (`replaceState` swapped the entry). In the analysis run both values were `2`, with `about:blank` plus the app.
4. Run `page.goBack()`. Assert: the page you land on is **not** an `http://localhost:8799/` URL that contains `#token=`. It is `about:blank` or the browser's start entry.
5. Run `page.goForward()`. Assert: the URL is `devUrl` with an empty hash, and `.shell` is visible (the session survived).
6. Reload. Assert: still unlocked, the URL is still `devUrl`, and sessionStorage `as_token` is still the valid token.

### TC-03: The query string is kept and only the fragment is removed
1. Fresh context. Navigate to `deepLinkWithQuery`.
2. Assert: `location.href === "http://localhost:8799/?x=1"`, `location.hash === ""`, `.shell` is visible, and `as_token` equals `QA_TOKEN`.

### TC-04: Malformed fragments are ignored
For each URL below: fresh context, navigate, wait 1500 ms, then assert:

| URL | Gate shown | `as_token` | `/api/*` traffic | URL after load (current) |
|---|---|---|---|---|
| `shortFragmentUrl` | yes, empty input, `Kilidi aç` disabled | `null` | none | still ends with `#token=short` (KD-01) |
| `nineteenCharsUrl` | yes | `null` | none | still ends with `#token=abcdefghijklmnopqrs` (KD-01) |
| `badCharFragmentUrl` | yes | `null` | none | still `?x=1#token=abc$defghijklmnopqrstuvwxyz` (KD-01) |
| `emptyFragmentUrl` | yes | `null` | none | still ends with `#token=` (KD-01) |

Screenshot `T93-malformed-short.png` and `T93-malformed-badchar.png`.

### TC-05: A fragment that passes the regex but holds a wrong token
1. Fresh context. Navigate to `syntaxOkWrongUrl`.
2. Assert: the fragment is removed right away (`location.href === devUrl`), because the regex matched, and `.shell` renders briefly.
3. Assert: `/ws` returns 403 and `GET /api/inbox` returns 401. Within 5000 ms the page reloads into the gate. `as_token` is `null`. The URL is `devUrl` (the wrong value is not put back in the URL).
4. Expected console errors here only: the WS 403 error and the 401 resource error. This is the only wrong-token call in this task. Do not repeat it.

### TC-06: Negative and edge cases
- Upper-case key `#TOKEN=<QA_TOKEN>`: does not match (the regex is case-sensitive). The gate is shown, nothing is stored, and the fragment stays. Run it in a fresh context and record the result. The same leftover-fragment rule as KD-01 applies.
- Token plus a trailing extra parameter, `#token=<QA_TOKEN>&x=1`: does not match (`$` anchor and the `&` char). The gate is shown and nothing is stored. Record the result. The leftover fragment is part of KD-01.
- Never paste the deep link into a shared session's address bar. Use only fresh contexts.

### KD-01 (known defect, low): malformed `#token=` fragments stay in the URL
- Current behavior (assert it to confirm the defect is still there): in TC-04 (and in the TC-06 rows), `location.hash` still holds the rejected `#token=...` value after load, so it stays in the address bar and in history. `history.replaceState` only runs when the regex matches.
- Expected after a fix: any fragment that starts with `#token=` is removed from the URL, valid or not. Only a valid one is stored.
- Reporting: `known defect KD-01 (still present)` or `KD-01 fixed`. If it is fixed, also check again that TC-01 to TC-03 still pass.

## Assertions
- [ ] `deepLink`: `location.hash === ""`, URL = `devUrl`, `.shell` visible, `.gate-card` never attached, `as_token` = `QA_TOKEN`.
- [ ] `history.length` after the deep link equals the no-fragment baseline. Back never shows a `#token=` URL.
- [ ] The query string is kept when the fragment is removed.
- [ ] Fragments that are under 20 chars, contain invalid chars or are empty are not taken: gate shown, nothing stored, no `/api/*` traffic.
- [ ] Malformed fragments stay in the URL (KD-01, current behavior).
- [ ] A 20-char fragment that passes the regex but is wrong is taken, removed from the URL, then bounced by the 401.
- [ ] The token value never shows up in any server request URL, log, trace or screenshot.
- [ ] No console errors except the expected ones in TC-05.
- [ ] No failed network requests except the expected `/ws` 403 and `/api/inbox` 401 in TC-05.

## Screenshots required
- `T93-deeplink-unlocked.png` (final state after the happy path)
- `T93-malformed-short.png`, `T93-malformed-badchar.png` (gate state for rejected fragments)

## Pass criteria
TC-01 to TC-06 pass AND no unexpected console or network errors. KD-01 is reported separately as a known defect and does not fail the task.
