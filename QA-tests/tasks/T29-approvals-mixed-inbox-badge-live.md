# T29-approvals-mixed-inbox-badge-live: Mixed inbox — render order, counts, sidebar badge and live updates (stubbed)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `approvals`) |
| Source | `apps/frontend/src/ui/Approvals.tsx` (+ `useWaiting`/Sidebar in `Shell.tsx`, `events` in `store.ts`) |
| Flow | The sidebar badge shows the right total when any of the three kinds is pending and disappears after the last one is resolved; render order; a live WebSocket event reloads list and badge; the three `Reddet` buttons are disambiguated |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (stubbed: approve/reject requests never reach the backend) |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Reach the view with the sidebar button `Onaylar`, using a role locator inside `nav[aria-label='Ana menü']`. While a badge is shown, the accessible name is `Onaylar <N>`, so use `getByRole('button', { name: /^Onaylar\s*\d*$/ })`. A reload returns to Office.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Onaylar` before each TC.
- **Stub contract (mandatory, install before the first `page.goto`):**
  - In-memory `inbox` in the runner. `page.route('**/api/inbox', …)` fulfills `200` JSON with the current `inbox` on every call and counts the calls (`inboxGets`).
  - `page.route(/\/api\/(approvals|changes|integration-actions)\/[^/]+\/(approve|reject|accept)$/, …)`: on `POST`, record the URL, remove the item with that id from `inbox`, and fulfill `200` `{"ok":true}`. Other methods use `route.fallback()`. **Never `continue()`.** Every id is a `qa-` fake.
  - Event injector: `page.routeWebSocket('**/ws', ws => { const server = ws.connectToServer(); })`. Keep `ws`. `inject(n)` = `ws.send(JSON.stringify({ id: 'qa-ev-t29-' + n, type: 'qa.noop', payload: {} }))`. Each new `events[0].id` triggers a refetch by the page **and** by the badge.
- **Safety:** never act on real pending items. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `int1 = {"id":"qa-int-1","actor":"agent:developer","label":"Slack","action":"post_message","args":{"channel":"#qa-test","text":"QA T29"}}`
- `cmd1 = {"id":"qa-cmd-1","actor":"agent:developer","kind":"local","reasons":["rm -rf"],"cwd":"/qa/work","command":"rm -rf qa-build"}`
- `chg1 = {"id":"qa-chg-1","actor":"agent:developer","path":"src/qa_t29.py","diff":"@@ -1 +1 @@\n-a = 1\n+a = 2"}`
- `cmd2 = {"id":"qa-cmd-2","actor":"user","kind":"remote:qa-srv1","reasons":["network"],"cwd":"/srv","command":"curl qa.invalid"}` (live-added)
- `seedEmpty = {"commands":[],"changes":[],"integrations":[]}`
- `seedMixed = {"commands":[cmd1],"changes":[chg1],"integrations":[int1]}`

## Steps

### TC-01: Badge per kind (each kind alone counts)
1. Install the stub with `inbox = seedEmpty` and open the app. Assert: no `span.nav-badge` on `Onaylar`.
2. Set `inbox = {"commands":[cmd1],"changes":[],"integrations":[]}` and `inject(1)`. Assert: the badge text is `1`, still on Office.
3. Set `inbox = {"commands":[],"changes":[chg1],"integrations":[]}` and `inject(2)`. Assert: the badge is `1`.
4. Set `inbox = {"commands":[],"changes":[],"integrations":[int1]}` and `inject(3)`. Assert: the badge is `1` (integrations are counted, even though the `useWaiting` doc comment says "commands + file edits").
5. Set `inbox = seedMixed` and `inject(4)`. Assert: the badge is `3`, and its style is a pill with background `var(--warn)` and bold 11px text.

### TC-02: Happy path — Render order and totals with all three kinds
1. Click **`Onaylar`** (the accessible name is now `Onaylar 3` or `Onaylar3`, which the regex locator matches).
2. Assert: `h1` = `Onaylar` and `h2` = `Kararınızı bekleyenler (3)`.
3. Assert: the DOM order of the cards is `Entegrasyon: Slack` → `Komut` → `Dosya değişikliği` (integrations first, then commands, then changes).
4. Assert: `Bekleyen bir şey yok.` is absent, and there is no `⚠` banner.
5. Assert: the page has exactly 3 buttons named `Reddet`, one inside each card.

### TC-03: Disambiguating the three `Reddet` buttons
1. Assert: `page.getByRole('button', { name: 'Reddet' })` resolves to **3** elements (a strict-mode violation if clicked unscoped).
2. Assert: none of the three has an `aria-label`, `aria-describedby`, `title` or `data-testid` that names its card. Record the result.
3. Click `Reddet` scoped inside the `Dosya değişikliği` card (`page.locator('div:has(> b)').filter({ hasText: 'src/qa_t29.py' }).getByRole('button', { name: 'Reddet' })`).
4. Assert: exactly one POST was recorded and it is `POST /api/changes/qa-chg-1/reject`. No `/api/approvals/…` or `/api/integration-actions/…` request was sent.
5. Assert: `h2` = `Kararınızı bekleyenler (2)`, the Slack and Komut cards remain, and the order is unchanged.

### TC-04: Live update without a reload
1. Note `inboxGets` = g0. In the runner, set `inbox.commands = [cmd1, cmd2]` (the backend "receives" a new request). Do not reload.
2. Assert: before any event, the page still shows `(2)`. Nothing polls.
3. `inject(5)`.
4. Assert: `inboxGets` ≥ g0 + 2 (one from the page, one from the badge), `h2` = `Kararınızı bekleyenler (3)`, a new Komut card shows `isteyen: siz · sunucu qa-srv1 · işaretlenme nedeni: network` and `/srv $ curl qa.invalid`, and the badge is `3`.
5. Assert: the page did not reload (a `window.__qaMarker` set before step 1 still exists) and `h1` is still `Onaylar`.

### TC-05: Resolve everything — the badge disappears
1. Click `Onayla ve gönder` in the Slack card. Assert: `POST /api/integration-actions/qa-int-1/approve`, and `h2` `(2)`.
2. Click `Onayla ve çalıştır` in the `rm -rf qa-build` card. Assert: `POST /api/approvals/qa-cmd-1/approve`, and `h2` `(1)`.
3. Click `Reddet` in the `curl qa.invalid` card. Assert: `POST /api/approvals/qa-cmd-2/reject`, `h2` `(0)`, and `Bekleyen bir şey yok.` is visible.
4. Assert, observation: the badge still shows its last fetched value, because `useWaiting` does not refetch after the page's own actions. Record the value.
5. `inject(6)`. Assert: `span.nav-badge` is gone and the accessible name is exactly `Onaylar`.

### TC-06: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Onaylar` (sidebar, with badge) | click | opens the view. The accessible name includes the count |
| `Reddet` (unscoped role locator) | locate | 3 matches (ambiguous). Only card-scoped clicks are valid |
| `Reddet` scoped to each card | click | hits the endpoint for that card's kind only |
| `Onayla ve gönder` / `Onayla ve çalıştır` / `Kabul et` | click → cancel confirm | **n/a: no confirm step exists** (known defect) |

### TC-07: Known defects
- **Three identical `Reddet` labels.** Command, file change and integration cards each render a button named exactly `Reddet`, with no `aria-label` or test id. Screen-reader users hear three identical "Reddet" buttons with no context, and automation must scope by DOM. Expected: distinct accessible names (e.g. `Komutu reddet`, `Dosya değişikliğini reddet`, `Entegrasyon işlemini reddet`). Mark **FAIL — known defect (three identical 'Reddet' labels)**.
- **No confirmation on approve/reject.** Every action in TC-05 fired immediately with no dialog. Mark **FAIL — known defect (no confirm on approve/reject)**.
- **Subtitle leaves out integration actions.** With an integration card listed and counted in the badge, the `.sub` reads `Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler`. Mark **FAIL — known defect (subtitle omits integration actions)**.
- Observation, not a failure: the badge lags after in-page actions until the next WebSocket event (TC-05 step 4). Against a real backend the approve/reject emits an event, so it self-corrects.

## Assertions
- [ ] The badge counts commands + changes + integrations, and is hidden at 0.
- [ ] Render order: integrations → commands → changes.
- [ ] `h2` total equals the sum of the three lists at each step.
- [ ] A WebSocket event refetches `/api/inbox` for both the page and the badge, without a reload.
- [ ] A card-scoped `Reddet` hits only its own endpoint.
- [ ] The badge disappears after the last item is resolved and an event arrives.
- [ ] Known defects recorded: identical `Reddet` labels, no confirm, subtitle omission.
- [ ] No approve/reject request reached the real backend.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Office sidebar with badge `3`
- Onaylar with all three card types (order visible)
- After the live-added command appears (badge `3`)
- Empty state with the stale badge (TC-05 step 4), then after the badge clears

## Pass criteria
All functional TCs pass (TC-07 known defects are reported, not blocking) AND no unexpected console/network errors AND no approve/reject request reached the real backend.
