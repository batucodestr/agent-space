# T28-approvals-integration-action: Destructive — Onayla ve gönder / Reddet (integration action, stubbed)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `approvals`) |
| Source | `apps/frontend/src/ui/Approvals.tsx` |
| Flow | Approve an outbound integration action (`Onayla ve gönder`, e.g. a Slack message) and reject another (`Reddet`); JSON args shown in `<pre>` |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (in production it sends to Slack/GitHub; here it is fully stubbed) |
| Estimated steps | 26 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Reach the view with the sidebar button `Onaylar`, using a role locator inside `nav[aria-label='Ana menü']`. While a badge is shown, the accessible name is `Onaylar <N>`, so use `getByRole('button', { name: /^Onaylar\s*\d*$/ })`. A reload returns to Office.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Onaylar` before each TC.
- **Stub contract (mandatory, install before the first `page.goto`):**
  - In-memory `inbox` in the runner, initialised from `seedInbox`. `page.route('**/api/inbox', …)` fulfills `200` JSON with the current `inbox` on every call.
  - `page.route(/\/api\/(approvals|changes|integration-actions)\/[^/]+\/(approve|reject|accept)$/, …)`: on `POST`, record the URL and `postData()`, remove the item with that id from `inbox`, and fulfill `200` `{"ok":true}`. Other methods use `route.fallback()`. **Never `continue()`.** Every id is a `qa-` fake.
  - Event injector: `page.routeWebSocket('**/ws', ws => { const server = ws.connectToServer(); })`. Keep `ws` so the runner can push `{ id: 'qa-ev-…', type: 'qa.noop', payload: {} }`.
- **Safety:** nothing may reach a real Slack/GitHub integration. Never approve a real integration action. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `intSlack = {"id":"qa-int-1","actor":"agent:developer","label":"Slack","action":"post_message","args":{"channel":"#qa-test","text":"QA T28 merhaba"}}`
- `intGithub = {"id":"qa-int-2","actor":"user","label":"GitHub","action":"create_issue","args":{"repo":"qa-org/qa-repo","title":"QA T28 issue","labels":["qa","test"]}}`
- `seedInbox = {"commands":[],"changes":[],"integrations":[intSlack, intGithub]}`
- `expectedPreSlack` (exact, 2-space indent):
  ```
  {
    "channel": "#qa-test",
    "text": "QA T28 merhaba"
  }
  ```
- `expectedPreGithub` = `JSON.stringify(intGithub.args, null, 2)` (labels array printed one item per line)
- `intEmptyArgs = {"id":"qa-int-empty","actor":"agent:qa","label":"Slack","action":"ping","args":{}}` → pre `{}` (edge)
- `intNullArgs = {"id":"qa-int-null","actor":"agent:qa","label":"Slack","action":"ping","args":null}` → pre `null` (edge)
- `intHugeArgs = {"id":"qa-int-huge","actor":"agent:qa","label":"Slack","action":"post_message","args":{"text": 3000 × "x" + "\n" repeated 40 times}}` (edge)
- `intHtml = {"id":"qa-int-html","actor":"agent:qa","label":"<b>Evil</b>","action":"post","args":{"text":"<img src=x onerror=alert(1)>"}}` (edge)
- Card locator: `page.locator('div:has(> b)').filter({ hasText: 'Entegrasyon: <label>' })`, with buttons scoped inside it.

## Steps

### TC-01: Render — integration action cards
1. Install the stub with `seedInbox`. Open the app with the token fragment. Assert: the `Onaylar` badge text is `2`.
2. Click **`Onaylar`**. Assert: `h2` = `Kararınızı bekleyenler (2)` and `Bekleyen bir şey yok.` is absent.
3. Assert: the cards are bold `Entegrasyon: Slack` and `Entegrasyon: GitHub`, in that order.
4. Slack card: meta span = `isteyen: developer · işlem: post_message`, and the `<pre>` text equals `expectedPreSlack` exactly (whitespace included).
5. GitHub card: meta span = `isteyen: siz · işlem: create_issue`, and the `<pre>` equals `expectedPreGithub`.
6. Assert: the `<pre>` has `white-space: pre-wrap`, `max-height: 220px`, `overflow: auto`, and uses the mono font.
7. Assert: the card border color resolves to `var(--accent-border)`.
8. Assert: each card has exactly two buttons, `Onayla ve gönder` (neutral `btn`) and `Reddet` (danger, `var(--err-bg)`).

### TC-02: Happy path — Approve and send the Slack action
1. Inside the `Entegrasyon: Slack` card, click **`Onayla ve gönder`**.
2. Assert: no dialog fires.
3. Assert: exactly one `POST /api/integration-actions/qa-int-1/approve`, with no body, fulfilled by the stub. A fresh `GET /api/inbox` follows.
4. Assert: the Slack card is gone, `h2` = `Kararınızı bekleyenler (1)`, the GitHub card remains, and there is no `⚠` banner.

### TC-03: Reject the GitHub action
1. Inside the `Entegrasyon: GitHub` card, click **`Reddet`**.
2. Assert: exactly one `POST /api/integration-actions/qa-int-2/reject` (no body), and no dialog.
3. Assert: `h2` = `Kararınızı bekleyenler (0)` and `Bekleyen bir şey yok.` is visible.
4. Inject a `qa.noop` event. Assert: the `Onaylar` badge disappears.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Onayla ve gönder` | click | `POST /api/integration-actions/{id}/approve`, refetch, card removed, count −1 |
| `Reddet` (Entegrasyon card) | click | `POST /api/integration-actions/{id}/reject`, refetch, card removed, count −1 |
| `Onayla ve gönder` / `Reddet` | click → cancel confirm | **n/a: no confirm step exists** (known defect, TC-06) |

### TC-05: Edge cases
1. Set `inbox.integrations = [intEmptyArgs, intNullArgs, intHugeArgs, intHtml]`, then navigate to `Görevler` and back to `Onaylar`.
2. `intEmptyArgs`: the `<pre>` text is `{}`. `intNullArgs`: the `<pre>` text is `null`. Neither crashes.
3. `intHugeArgs`: the `<pre>` is capped at 220px, scrolls internally, and the long string wraps (no horizontal page scroll).
4. `intHtml`: the bold text is literally `Entegrasyon: <b>Evil</b>`. The args JSON shows `<img src=x onerror=alert(1)>` as text. No `img` element is created and no dialog fires.
5. Clean up by setting `inbox.integrations = []`.

### TC-06: Known defects
- **No confirmation on approve/reject.** `Onayla ve gönder` sends a message or issue to an external system (Slack/GitHub) in a single click, and the send cannot be recalled. Expected: a confirm step. Mark **FAIL — known defect (no confirm on approve/reject)**.
- **No in-flight or disabled state.** Re-seed `intSlack`, refetch, then `dblclick()` `Onayla ve gönder`. If ≥ 2 `POST …/qa-int-1/approve` requests are recorded, mark **FAIL — known defect (double submit, no disabled state)**. A duplicate external message is possible.
- **Subtitle leaves out integration actions.** While integration cards are listed, the topbar `.sub` still reads `Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler`, with no mention of integration actions. Mark **FAIL — known defect (subtitle omits integration actions)**.
- **Ambiguous `Reddet` label.** This button shares the name `Reddet` with the command and file change reject buttons (no `aria-label` or test id). Mark **FAIL — known defect (three identical 'Reddet' labels)**.

## Assertions
- [ ] The integration card shows `Entegrasyon: {label}`, `isteyen: {who} · işlem: {action}`, and the args pretty-printed with 2-space JSON in a pre-wrap `<pre>` (max 220px).
- [ ] The card border is `var(--accent-border)`. `Reddet` is the danger style.
- [ ] Approve and reject each send one bodyless POST to `/api/integration-actions/{id}/approve|reject`, refetch, remove the card, and decrement the count.
- [ ] Empty/null args render without a crash. Untrusted text is escaped.
- [ ] Known defects recorded: no confirm, double submit, subtitle omission, identical `Reddet` labels.
- [ ] No integration request reached the real backend.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Onaylar with the Slack and GitHub cards (args JSON visible) and the topbar subtitle
- After `Onayla ve gönder`
- Empty state after `Reddet`
- Edge cards (empty/null args, scrolled huge args, escaped HTML)

## Pass criteria
All functional TCs pass (TC-06 known defects are reported, not blocking) AND no unexpected console/network errors AND no integration approve/reject reached the real backend.
