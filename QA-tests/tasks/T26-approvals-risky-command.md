# T26-approvals-risky-command: Destructive — Onayla ve çalıştır / Reddet (risky command, stubbed)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `approvals`) |
| Source | `apps/frontend/src/ui/Approvals.tsx` |
| Flow | Approve a risky command (`Onayla ve çalıştır`) and reject one (`Reddet` in the Komut card), including the remote-server card |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (in production it runs a shell command; here it is fully stubbed) |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Reach the view with the sidebar button `Onaylar`, using a role locator inside `nav[aria-label='Ana menü']`. While a badge is shown, the accessible name becomes `Onaylar <N>`, so use `getByRole('button', { name: /^Onaylar\s*\d*$/ })`. A reload returns to Office.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Onaylar` before each TC.
- **Stub contract (mandatory, install before the first `page.goto`):**
  - Keep an in-memory `inbox` object in the runner, initialised from `Test data → seedInbox`.
  - `page.route('**/api/inbox', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(inbox) }))`. It serves the current `inbox` on every call, because real WebSocket events can trigger extra refetches at any time.
  - `page.route(/\/api\/(approvals|changes|integration-actions)\/[^/]+\/(approve|reject|accept)$/, …)`: for `POST`, record the URL and `postData()`, remove the item with that id from `inbox`, and fulfill `200` `{"ok":true}`. For any other method, `route.fallback()`.
  - Handlers **must always `fulfill`** and never `continue()` approve/reject/accept requests. Every id is a `qa-`-prefixed fake, so even an accidental pass-through hits a nonexistent id (404) and never acts on a real item.
  - Event injector: `page.routeWebSocket('**/ws', ws => { const server = ws.connectToServer(); /* keep ws for injection */ })`. Real messages pass through both ways, and the runner can call `ws.send(JSON.stringify({ id: 'qa-ev-…', type: 'qa.noop', payload: {} }))` to push a harmless event. Any new `events[0].id` makes both the page and the badge refetch `/api/inbox`.
  - The sidebar badge (`useWaiting`) fetches `/api/inbox` only on mount and on each new WebSocket event, so the stub must be active before the app loads.
- **Safety:** never approve or reject a real pending item. If the real backend shows pending items when the stub is removed, leave them alone. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `cmdLocal = {"id":"qa-cmd-local-1","actor":"agent:developer","kind":"local","reasons":["rm -rf","sudo"],"cwd":"/qa/work","command":"rm -rf build && sudo true"}`
- `cmdRemote = {"id":"qa-cmd-remote-1","actor":"user","kind":"remote:qa-srv1","reasons":["network"],"cwd":"/srv/qa-app","command":"systemctl restart qa-app"}`
- `seedInbox = {"commands":[cmdLocal, cmdRemote],"changes":[],"integrations":[]}`
- `expectedMetaLocal = "isteyen: developer · işaretlenme nedeni: rm -rf, sudo"`
- `expectedMetaRemote = "isteyen: siz · sunucu qa-srv1 · işaretlenme nedeni: network"`
- `expectedMonoLocal = "/qa/work $ rm -rf build && sudo true"`
- `expectedMonoRemote = "/srv/qa-app $ systemctl restart qa-app"`
- `cmdNoReasons = {"id":"qa-cmd-empty-1","actor":"agent:qa","kind":"local","reasons":[],"cwd":"/qa","command":"echo QA"}` (edge)
- `cmdLong = {"id":"qa-cmd-long-1","actor":"agent:qa","kind":"local","reasons":["long"],"cwd":"/qa","command":"echo " + 400 × "a"}` (edge)
- `cmdHtml = {"id":"qa-cmd-html-1","actor":"agent:qa","kind":"local","reasons":["<b>x</b>"],"cwd":"/qa","command":"echo <img src=x onerror=alert(1)>"}` (edge)
- Card locator: `page.locator('div:has(> b)').filter({ hasText: '<unique command text>' })`, with buttons scoped inside it.

## Steps

### TC-01: Render — two risky command cards
1. Install the stub with `seedInbox`. Open the app with the token fragment.
2. Assert, still on Office: the sidebar `Onaylar` button shows `span.nav-badge` with text `2`.
3. Click **`Onaylar`**. Assert: `h1` = `Onaylar` and `h2` = `Kararınızı bekleyenler (2)`.
4. Assert: `Bekleyen bir şey yok.` is **not** present.
5. Assert: two cards with `<b>Komut</b>` are rendered, the local one first (source order).
6. Local card: assert the meta span text is `expectedMetaLocal` and the mono line is `expectedMonoLocal`.
7. Remote card: assert the meta span text is `expectedMetaRemote` (includes ` · sunucu qa-srv1`; the `user` actor shows as `siz`) and the mono line is `expectedMonoRemote`.
8. Assert: each card's border color resolves to `var(--warn-border)`.
9. Assert: each card has exactly two buttons, `Onayla ve çalıştır` (neutral `btn` style) and `Reddet` (danger style, background `var(--err-bg)`).

### TC-02: Happy path — Approve the local command
1. Inside the `rm -rf build` card, click **`Onayla ve çalıştır`**.
2. Assert: **no** confirmation dialog, `confirm()` prompt or undo affordance appears (attach a `page.on('dialog')` listener and assert it never fires).
3. Assert: exactly one `POST /api/approvals/qa-cmd-local-1/approve` was recorded, with `postData()` === `null` (no body), and it was fulfilled by the stub.
4. Assert: a fresh `GET /api/inbox` follows the POST.
5. Assert: the `rm -rf build` card is gone, `h2` = `Kararınızı bekleyenler (1)`, and the remote card is still shown.
6. Assert: no `⚠` banner.

### TC-03: Reject the remote command
1. Inside the `systemctl restart qa-app` card, click **`Reddet`** (scoped to that card).
2. Assert: no dialog, and exactly one `POST /api/approvals/qa-cmd-remote-1/reject` (no body).
3. Assert: the card is gone, `h2` = `Kararınızı bekleyenler (0)`, and `Bekleyen bir şey yok.` is visible.

### TC-04: Sidebar badge after resolving
1. Assert: right after TC-03, the badge can still show the old count. `useWaiting` refetches only on a new WebSocket event, and the stubbed POST emits none. Record the observed value.
2. Trigger a refetch: use the event injector to send `{"id":"qa-ev-t26-1","type":"qa.noop","payload":{}}` to the page.
3. Assert: `span.nav-badge` disappears from `Onaylar` and the button's accessible name returns to `Onaylar`.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Onayla ve çalıştır` | click | `POST /api/approvals/{id}/approve`, inbox reloads, card removed, count −1 |
| `Reddet` (Komut card) | click | `POST /api/approvals/{id}/reject`, inbox reloads, card removed, count −1 |
| `Onayla ve çalıştır` / `Reddet` | click → cancel confirm | **n/a: no confirm step exists** (known defect, TC-07) |
| `Onayla ve çalıştır` | double-click on a fresh `cmdLocal` | see TC-07 |

### TC-06: Edge cases
1. Reset `inbox.commands = [cmdNoReasons, cmdLong, cmdHtml]`, then trigger a refetch (navigate to `Görevler` and back to `Onaylar`).
2. `cmdNoReasons`: assert the meta text is exactly `isteyen: qa · işaretlenme nedeni: ` (empty reasons) and the card renders without a crash.
3. `cmdLong`: assert the mono line wraps (`overflow-wrap: anywhere`). The page has no horizontal scrollbar: `document.scrollingElement.scrollWidth <= clientWidth`, and the same holds for the page container.
4. `cmdHtml`: assert the literal text `echo <img src=x onerror=alert(1)>` and `<b>x</b>` render as text. No `img` element is created inside the card and no `dialog` fires (React escaping).
5. Clean up by setting `inbox.commands = []`.

### TC-07: Known defects
- **No confirmation on approve/reject.** `Onayla ve çalıştır` runs a shell command (here `rm -rf build`) on a single click, and `Reddet` is equally immediate. Expected: a confirm step that shows the command. Mark **FAIL — known defect (no confirm on approve/reject)**.
- **No in-flight or disabled state.** Seed `cmdLocal` again, refetch, then `dblclick()` on `Onayla ve çalıştır`. Assert the number of recorded `POST …/qa-cmd-local-1/approve` requests. If it is ≥ 2, mark **FAIL — known defect (double submit, no disabled state)**.
- **Ambiguous `Reddet` label.** The Komut card's reject button has the same accessible name as the reject buttons in the other card types (no `aria-label` or test id), so `getByRole('button', { name: 'Reddet' })` is not unique once mixed items are pending (see T29). Record it as **FAIL — known defect (three identical 'Reddet' labels)**.

## Assertions
- [ ] Command card shows `<b>Komut</b>`, `isteyen: {who}`, the optional ` · sunucu {server}`, `işaretlenme nedeni: {reasons, comma-joined}`, and `{cwd} $ {command}` in mono.
- [ ] `user` → `siz`. `agent:developer` → `developer`.
- [ ] The card border is `var(--warn-border)` and `Reddet` uses the danger style.
- [ ] Approve and reject each send one bodyless POST to the right URL, then refetch `/api/inbox`. The card disappears and the h2 count decrements.
- [ ] The empty state returns after the last card is resolved.
- [ ] The badge clears after the next event.
- [ ] Untrusted command text is escaped.
- [ ] Known defects recorded: no confirm, double submit, identical `Reddet` labels.
- [ ] No approve/reject request reached the real backend.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Office sidebar with badge `2`
- Onaylar with both command cards
- State immediately after `Onayla ve çalıştır` (no dialog)
- Empty state after `Reddet`
- Edge-case cards (empty reasons, long command, HTML text)

## Pass criteria
All functional TCs pass (TC-07 known defects are reported, not blocking) AND no unexpected console/network errors AND no approve/reject request reached the real backend.
