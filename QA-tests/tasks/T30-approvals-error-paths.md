# T30-approvals-error-paths: Error paths — failed approve/reject, sticky error banner, 401 to the token gate (stubbed)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `approvals`) |
| Source | `apps/frontend/src/ui/Approvals.tsx` (+ `Err` in `kit.tsx`, `api()` in `api.ts`) |
| Flow | An approve/reject returning non-2xx shows the `⚠` banner with the backend detail while the list reloads; a failed inbox load leaves a sticky banner; a 401 clears the token and returns to the TokenGate |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (every write is stubbed; TC-05 only clears the token in this isolated context's `sessionStorage`) |
| Estimated steps | 32 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Reach the view with the sidebar button `Onaylar`, using a role locator inside `nav[aria-label='Ana menü']`. While a badge is shown, the accessible name is `Onaylar <N>`, so use `getByRole('button', { name: /^Onaylar\s*\d*$/ })`. A reload returns to Office.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Onaylar` before each TC.
- **Stub contract (mandatory, install before the first `page.goto`):**
  - In-memory `inbox`, plus a switch `inboxMode` ∈ `ok | fail500 | fail401`. `page.route('**/api/inbox', …)`: `ok` → `200` with the current `inbox`, `fail500` → `500` `{"detail":"QA T30 inbox hatası"}`, `fail401` → `401` `{"detail":"QA T30 yetkisiz"}`. Count every call as `inboxGets`. The badge also calls it on each event, so compare deltas only around actions where no event was injected.
  - Write stub: `page.route(/\/api\/(approvals|changes|integration-actions)\/[^/]+\/(approve|reject|accept)$/, …)` with a per-test response table (default `200` `{"ok":true}` and remove the item). On `POST`, always `fulfill`; other methods use `route.fallback()`. **Never `continue()`.** Every id is a `qa-` fake.
  - Event injector: `page.routeWebSocket('**/ws', ws => { const server = ws.connectToServer(); })`. Keep `ws` so the runner can push `{ id: 'qa-ev-t30-<n>', type: 'qa.noop', payload: {} }`.
- **Safety:** never act on real pending items. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation. TC-05's 401 is simulated by the stub and does not rotate or invalidate the real token.

## Test data
- `cmd1 = {"id":"qa-cmd-1","actor":"agent:developer","kind":"local","reasons":["rm -rf"],"cwd":"/qa/work","command":"rm -rf qa-t30"}`
- `chg1 = {"id":"qa-chg-1","actor":"agent:developer","path":"src/qa_t30.py","diff":"+x = 1"}`
- `int1 = {"id":"qa-int-1","actor":"agent:developer","label":"Slack","action":"post_message","args":{"text":"QA T30"}}`
- `seed = {"commands":[cmd1],"changes":[chg1],"integrations":[int1]}`
- `approveConflict = 409 {"detail":"QA T30 onay reddedildi"}` → banner `⚠ QA T30 onay reddedildi`
- `acceptGone = 404 {"detail":"QA T30 değişiklik bulunamadı"}` → banner `⚠ QA T30 değişiklik bulunamadı`
- `rejectNoJson = 500` with body `oops` (text/plain) → banner `⚠ Internal Server Error` (falls back to `statusText`)
- `inboxFail = 500 {"detail":"QA T30 inbox hatası"}` → banner `⚠ QA T30 inbox hatası`

## Steps

### TC-01: Happy path — A failed approve shows the backend detail and reloads the list
1. Install the stubs with `inbox = seed` and `inboxMode = ok`. Configure `POST …/approvals/qa-cmd-1/approve` → `approveConflict` (item **not** removed). Open the app and click **`Onaylar`**. Assert: `h2` `(3)`.
2. Note `inboxGets` = g0. In the `rm -rf qa-t30` card, click **`Onayla ve çalıştır`**.
3. Assert: a banner directly under the `h2` reads exactly `⚠ QA T30 onay reddedildi`, styled with color `var(--err)`, background `var(--err-bg)`, `1px solid var(--err-border)` and an 8px radius.
4. Assert: `inboxGets` = g0 + 1 (the list reloads even on failure), the `rm -rf qa-t30` card is still shown, and `h2` is still `(3)`.

### TC-02: A successful action clears the banner
1. With the banner from TC-01 visible, click **`Onayla ve gönder`** in the `Entegrasyon: Slack` card (stub `200`, item removed).
2. Assert: the banner is gone, `h2` = `(2)`, and the Slack card is removed.

### TC-03: Failed accept and failed reject (detail and statusText fallback)
1. Configure `POST …/changes/qa-chg-1/accept` → `acceptGone`. Click **`Kabul et`** in the `src/qa_t30.py` card. Assert: the banner reads `⚠ QA T30 değişiklik bulunamadı` and the card remains.
2. Configure `POST …/approvals/qa-cmd-1/reject` → `rejectNoJson`. Click **`Reddet`** in the `rm -rf qa-t30` card. Assert: the banner now reads `⚠ Internal Server Error` (replacing the previous message, not stacking). If it reads only `⚠ ` with no text (empty statusText), mark **FAIL — empty error message**.
3. Assert: only one `⚠` banner exists on the page at any time.
4. Reset the write stub to default `200`. Click **`Reddet`** in the `src/qa_t30.py` card, then **`Reddet`** in the `rm -rf qa-t30` card. Assert: the banner clears after the first success, `h2` `(0)`, and `Bekleyen bir şey yok.` is visible.

### TC-04: Sticky error banner after a failed inbox load
1. Click `Görevler`. Set `inbox = {"commands":[cmd1],"changes":[],"integrations":[]}` and `inboxMode = fail500`. Click **`Onaylar`** (remount → load).
2. Assert: the banner shows `⚠ QA T30 inbox hatası`. **At the same time**, `h2` = `Kararınızı bekleyenler (0)` and `Bekleyen bir şey yok.` is visible, so the page claims "nothing pending" while it actually failed to load. Record it as an observation (misleading empty state on load failure).
3. Set `inboxMode = ok` and inject an event (the page refetches successfully).
4. Assert: the `rm -rf qa-t30` card now renders and `h2` = `(1)`, **but the `⚠ QA T30 inbox hatası` banner is still visible**. `load()` never clears `err`.
5. Mark **FAIL — known defect (sticky error banner: a successful reload does not clear a load error)**.
6. Click **`Reddet`** in the card (stub `200`). Assert: the banner is cleared only now. Navigating away and back also clears it (the state is component-local). Verify both.

### TC-05: 401 from `/api/inbox` returns to the TokenGate (run last, in a dedicated throwaway context)
0. Run this TC in a **separate, freshly created** browser context that nothing else shares, and only after TC-01 to TC-04 and TC-07 are done. Close that context afterwards. If the orchestrator's policy forbids mocking a 401, skip this TC and mark it **SKIPPED (401 mocking disallowed)**.
1. On Onaylar, set `inboxMode = fail401`. Click `Görevler`, then **`Onaylar`** to trigger `GET /api/inbox`.
2. Assert: the page reloads (a `window.__qaMarker` set beforehand is gone) and the TokenGate renders (password input + unlock button). The Onaylar view and sidebar are not shown.
3. Assert: `sessionStorage.getItem('as_token')` is `null` in this context.
4. Assert: the real token is not affected. Set `inboxMode = ok`, open `http://localhost:8799/#token=${QA_TOKEN}` again, and the app reaches Office.
5. Do not use `Kilitle (token'ı unut)` for any part of this TC.

### TC-06: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Onayla ve çalıştır` | click with a 409 | `⚠ <detail>`, list reloaded, card kept |
| `Kabul et` | click with a 404 | `⚠ <detail>`, card kept |
| `Reddet` (Komut) | click with a non-JSON 500 | `⚠ Internal Server Error` (statusText fallback) |
| `Onayla ve gönder` | click with a 200 | banner cleared, card removed |
| any approve/reject | click → cancel confirm | **n/a: no confirm step exists** (known defect) |

### TC-07: Known defects and edge cases
- **Sticky error banner.** See TC-04. Mark **FAIL — known defect (sticky error banner)**.
- **No confirmation on approve/reject.** Even after an error, retrying is one click with no confirm. Mark **FAIL — known defect (no confirm on approve/reject)**.
- **Error not tied to its card.** The banner sits under the `h2` and does not say which card failed. With three `Reddet` buttons (identical labels), the user cannot tell which item the error refers to. Mark **FAIL — known defect (three identical 'Reddet' labels)** as a contributing factor. Record the rest as an observation.
- **Offline backend.** Make the write stub `route.abort('failed')`. Click `Kabul et` on a re-seeded `chg1`. Assert a `⚠` banner with the browser's fetch error text (e.g. `Failed to fetch`) appears and the card remains.
- **Subtitle.** In every state above, `.sub` reads `Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler` although an integration card was present. Mark **FAIL — known defect (subtitle omits integration actions)**.

## Assertions
- [ ] A failed POST shows `⚠ {backend detail}` (or `⚠ {statusText}` without JSON) and still refetches `/api/inbox`.
- [ ] Only one banner at a time. The next successful action clears it.
- [ ] A failed load shows the banner but also the misleading empty state (observation).
- [ ] A successful reload does not clear a load error (known defect).
- [ ] A 401 clears `sessionStorage['as_token']` and reloads to the TokenGate. Re-entering with `${QA_TOKEN}` works.
- [ ] Known defects recorded: sticky banner, no confirm, identical `Reddet` labels, subtitle omission.
- [ ] No approve/reject request reached the real backend.
- [ ] No console errors in DevTools at any step (except the network-error logs for the intercepted failures).
- [ ] No failed network requests (no 4xx/5xx) except the intercepted 409/404/500/401 and the aborted request.

## Screenshots required
- `⚠ QA T30 onay reddedildi` banner with the card still present
- `⚠ Internal Server Error` banner
- Load-failure banner together with `Bekleyen bir şey yok.`
- Sticky banner above a successfully loaded card (TC-04 step 4)
- TokenGate after the 401

## Pass criteria
All functional TCs pass (TC-07 known defects are reported, not blocking) AND no unexpected console/network errors AND no approve/reject request reached the real backend.
