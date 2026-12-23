# T27-approvals-file-change: Destructive — Kabul et / Reddet (agent file change, stubbed)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `approvals`) |
| Source | `apps/frontend/src/ui/Approvals.tsx` (+ `Diff` in `kit.tsx`) |
| Flow | Check the diff colouring of an agent file change, accept it (`Kabul et`), and reject a second one (`Reddet`) |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (in production it writes a file; here it is fully stubbed) |
| Estimated steps | 28 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Reach the view with the sidebar button `Onaylar`, using a role locator inside `nav[aria-label='Ana menü']`. While a badge is shown, the accessible name is `Onaylar <N>`, so use `getByRole('button', { name: /^Onaylar\s*\d*$/ })`. A reload returns to Office.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Onaylar` before each TC.
- **Stub contract (mandatory, install before the first `page.goto`):**
  - In-memory `inbox` in the runner, initialised from `seedInbox`. `page.route('**/api/inbox', …)` fulfills `200` JSON with the current `inbox` on every call.
  - `page.route(/\/api\/(approvals|changes|integration-actions)\/[^/]+\/(approve|reject|accept)$/, …)`: on `POST`, record the URL and `postData()`, remove the item with that id from `inbox`, and fulfill `200` `{"ok":true}`. Other methods use `route.fallback()`. **Never `continue()`.** Every id is a `qa-` fake.
  - Event injector: `page.routeWebSocket('**/ws', ws => { const server = ws.connectToServer(); })`. Keep `ws` so the runner can push `{ id: 'qa-ev-…', type: 'qa.noop', payload: {} }`.
- **Safety:** never accept or reject a real file change. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `chgA = {"id":"qa-chg-1","actor":"agent:developer","path":"src/qa_sample.py","diff":"@@ -1,3 +1,3 @@\n-old_value = 1\n+new_value = 2\n unchanged_line = 3\n\n"}`
- `chgB = {"id":"qa-chg-2","actor":"user","path":"docs/QA_NOTES.md","diff":"@@ -0,0 +1 @@\n+QA T27 note"}`
- `seedInbox = {"commands":[],"changes":[chgA, chgB],"integrations":[]}`
- Expected Diff lines for `chgA` (in order): `@@ -1,3 +1,3 @@` → `var(--text-2)`; `-old_value = 1` → `var(--err)`; `+new_value = 2` → `var(--ok)`; ` unchanged_line = 3` → no color; an empty line rendered as a single space → no color; a trailing empty line rendered as a single space → no color.
- `chgHeader = {"id":"qa-chg-hdr","actor":"agent:qa","path":"a.txt","diff":"--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-a\n+b"}` (edge)
- `chgHuge = {"id":"qa-chg-huge","actor":"agent:qa","path":"big.txt","diff": 300 lines of "+line N"}` (edge)
- `chgLongPath = {"id":"qa-chg-path","actor":"agent:qa","path":"src/" + 300 × "d" + "/file.ts","diff":"+x"}` (edge)
- `chgHtml = {"id":"qa-chg-html","actor":"agent:qa","path":"<script>x</script>.html","diff":"+<img src=x onerror=alert(1)>"}` (edge)
- Card locator: `page.locator('div:has(> b)').filter({ hasText: '<path>' })`, with buttons scoped inside it.

## Steps

### TC-01: Render — file change cards and diff colouring
1. Install the stub with `seedInbox`. Open the app with the token fragment.
2. Assert: the `Onaylar` sidebar badge text is `2`.
3. Click **`Onaylar`**. Assert: `h2` = `Kararınızı bekleyenler (2)` and `Bekleyen bir şey yok.` is absent.
4. Assert: two cards with `<b>Dosya değişikliği</b>` are shown, `chgA` first.
5. `chgA` card: meta span = `öneren: developer`, and the mono line = `src/qa_sample.py`.
6. `chgB` card: meta span = `öneren: siz`, and the mono line = `docs/QA_NOTES.md`.
7. Assert: the card border uses the default `1px solid var(--border)` (not warn/accent).
8. In the `chgA` Diff `<pre>`, assert there is one child `div` per line in the order given in `Test data`, and each line's inline `style.color` matches (`var(--text-2)`, `var(--err)`, `var(--ok)`, none, none, none). Empty lines contain exactly one space (`" "`).
9. Assert: the Diff `<pre>` has `max-height: 260px` and `overflow: auto`.
10. Assert: each card has exactly two buttons, `Kabul et` (neutral `btn`) and `Reddet` (danger, background `var(--err-bg)`), in a row with `margin-top: 8px`.

### TC-02: Happy path — Accept `chgA`
1. Inside the `src/qa_sample.py` card, click **`Kabul et`**.
2. Assert: no dialog fires (a `page.on('dialog')` listener stays silent).
3. Assert: exactly one `POST /api/changes/qa-chg-1/accept` was recorded, with no body, fulfilled by the stub. A fresh `GET /api/inbox` follows.
4. Assert: the `src/qa_sample.py` card is gone, `h2` = `Kararınızı bekleyenler (1)`, `chgB` remains, and there is no `⚠` banner.

### TC-03: Reject `chgB`
1. Inside the `docs/QA_NOTES.md` card, click **`Reddet`**.
2. Assert: exactly one `POST /api/changes/qa-chg-2/reject` (no body), and no dialog.
3. Assert: `h2` = `Kararınızı bekleyenler (0)` and `Bekleyen bir şey yok.` is visible.
4. Inject a `qa.noop` event. Assert: the `Onaylar` badge disappears.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kabul et` | click | `POST /api/changes/{id}/accept`, refetch, card removed, count −1 |
| `Reddet` (Dosya değişikliği card) | click | `POST /api/changes/{id}/reject`, refetch, card removed, count −1 |
| `Kabul et` / `Reddet` | click → cancel confirm | **n/a: no confirm step exists** (known defect, TC-06) |

### TC-05: Edge cases
1. Set `inbox.changes = [chgHeader, chgHuge, chgLongPath, chgHtml]`, then navigate to `Görevler` and back to `Onaylar`.
2. `chgHeader`: the line `--- a/a.txt` is coloured `var(--err)` and `+++ b/a.txt` is coloured `var(--ok)`, because the prefix check does not treat file headers specially. Record this as an observation: headers look like content changes.
3. `chgHuge`: the Diff `<pre>` is capped at 260px tall and scrolls internally (`scrollHeight > clientHeight`). The card does not grow past it.
4. `chgLongPath`: the path wraps (`overflow-wrap: anywhere`) and the page has no horizontal scroll.
5. `chgHtml`: the path and diff render as literal text. No `script`/`img` element is created and no dialog fires.
6. Clean up by setting `inbox.changes = []`.

### TC-06: Known defects
- **No confirmation on accept/reject.** `Kabul et` writes the file in a single click, and `Reddet` discards the agent's work just as fast. Expected: a confirm step. Mark **FAIL — known defect (no confirm on approve/reject)**.
- **No in-flight or disabled state.** Re-seed `chgA`, refetch, then `dblclick()` `Kabul et`. If ≥ 2 `POST …/qa-chg-1/accept` requests are recorded, mark **FAIL — known defect (double submit, no disabled state)**.
- **Ambiguous `Reddet` label.** This `Reddet` is indistinguishable by role and name from the command and integration `Reddet` buttons (no `aria-label` such as `Dosya değişikliğini reddet`). Mark **FAIL — known defect (three identical 'Reddet' labels)**.

## Assertions
- [ ] The file change card shows `<b>Dosya değişikliği</b>`, `öneren: {who}`, and the path in mono.
- [ ] Diff colouring: `+` → `var(--ok)`, `-` → `var(--err)`, `@@` → `var(--text-2)`, others uncoloured. Empty lines render as a single space.
- [ ] The Diff is capped at 260px and scrolls.
- [ ] Accept and reject each send one bodyless POST to `/api/changes/{id}/accept|reject`, refetch, remove the card, and decrement the count.
- [ ] Untrusted path/diff text is escaped.
- [ ] Known defects recorded: no confirm, double submit, identical `Reddet` labels.
- [ ] No accept/reject request reached the real backend.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Onaylar with both file change cards (diff colours visible)
- After `Kabul et`
- Empty state after `Reddet`
- Edge cards (header lines coloured, scrolled huge diff, long path)

## Pass criteria
All functional TCs pass (TC-06 known defects are reported, not blocking) AND no unexpected console/network errors AND no accept/reject request reached the real backend.
