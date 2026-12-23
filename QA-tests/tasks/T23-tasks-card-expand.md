# T23-tasks-card-expand: Task card expand/collapse and keyboard access

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `tasks`) |
| Source | `apps/frontend/src/ui/Tasks.tsx` |
| Flow | Expand and collapse a task card to show prompt, steps, usage, result and error |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (only if the fallback in Preconditions is used, which creates and then cancels its own task) |
| Estimated steps | 20 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Click the sidebar button `Görevler` (exact-name role locator in `nav[aria-label='Ana menü']`). A reload returns to Office.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Görevler` before each TC.
- ≥ 1 card in `Başarısız / iptal`. Live seed: the cancelled card titled `hesapmakinesi klasörüne python ile basit bir hesap makinesi`, meta `CEO / Orkestratör · oluşturan: siz · 0 araç çağrısı`.
- **Fallback when there is no such card:** queue a task (agent `developer`, title `QA T23 {runId} genişletme`, prompt `QA T23 {runId} genişletme testi`), then cancel it with its `İptal et` button. Use it as the target. This leaves nothing queued.
- TC-03 needs ≥ 2 cards on the board. If only one exists, use the fallback to add a second (it is cancelled at once).
- Never cancel a pre-existing task. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `seedTitle = "hesapmakinesi klasörüne python ile basit bir hesap makinesi"`
- `seedPrompt = "hesapmakinesi klasörüne python ile basit bir hesap makinesi yaz"`
- `seedError = "başlamadan iptal edildi"`
- `runId` = a short unique id (used only by the fallback)

## Steps

### TC-01: Happy path — Expand and collapse a cancelled card
1. Navigate to Görevler. Locate the `seedTitle` card (or the fallback card) in `Başarısız / iptal`.
2. Assert: collapsed by default. Only the bold title and the meta line are visible. There is no monospace block.
3. Assert: the card header has `cursor: pointer`.
4. Click the card header.
5. Assert: a monospace block (`var(--mono)`, 12px) appears under the meta line, containing in order:
   - the full prompt (`seedPrompt`) in `var(--text-2)`
   - no `✔`/`✘` step lines (0 araç çağrısı)
   - the UsageLine (empty or zero usage)
   - no `<pre>` result
   - the error `seedError` in `var(--err)`
6. Click the card header again. Assert: the monospace block is removed.

### TC-02: Step, result and error rendering (data-dependent)
If a card in `Tamamlandı` or with failed status exists and has `steps.length > 0`:
1. Expand it.
2. Assert: one line per step. The format is `✔ <tool> → <first 100 chars of output>` for ok steps and `✘ <tool> → …` in `var(--err)` for failed steps. No line contains more than 100 output characters.
3. Assert: if `result` is set, it renders in a `<pre>` with `white-space: pre-wrap`. If `error` is set, it renders in `var(--err)`.
4. Assert: long unbroken paths wrap inside the card (`overflow-wrap: anywhere`) with no horizontal overflow.
If no such card exists, mark TC-02 `skipped (no seed)`.

### TC-03: Only one card open at a time
1. Expand card A. Then click the header of card B (in any column).
2. Assert: card B is expanded and card A is collapsed.
3. Click card B's header. Assert: no card is expanded.

### TC-04: Known defect — expand is not keyboard reachable
1. Click in the page body above the board, then press `Tab` repeatedly through the board area.
2. Assert (current behaviour): no task card header ever receives focus. The header `div` has no `role="button"`, no `tabindex` and no `aria-expanded`.
3. With the header focused programmatically (if possible), press `Enter` and `Space`. Assert: nothing expands.
4. **Expected (a11y):** the header is focusable, operable with `Enter`/`Space`, and exposes `aria-expanded`. Mark **FAIL — known defect (card expand not keyboard-reachable)**.

### TC-05: Known defect — English error string
1. With the cancelled card expanded, read the error line.
2. Assert: it reads `başlamadan iptal edildi` (English) in an otherwise Turkish UI.
3. Mark **FAIL — known defect (i18n: 'başlamadan iptal edildi')**.

### TC-06: Negative & edge cases
- Expansion state survives a WebSocket-driven `/api/tasks` reload: keep a card expanded for at least 10 seconds while events arrive. Assert: it stays expanded (`open` is keyed by id).
- Remount: expand a card, go to `Ofis`, come back. Assert: all cards are collapsed.
- Title fallback: for a card whose task has no `title`, assert that the bold text equals the first 50 characters of the prompt.

## Assertions
- [ ] The card is collapsed by default, and the header has `cursor: pointer`.
- [ ] One click expands it (prompt, steps, usage, result, error). A second click collapses it.
- [ ] Only one card is expanded at a time.
- [ ] Step lines are truncated to 100 output characters, and failed steps are in `var(--err)`.
- [ ] Known defect recorded: the card expand is not keyboard-reachable.
- [ ] Known defect recorded: English `başlamadan iptal edildi`.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except where explicitly expected.

## Screenshots required
- Collapsed card
- Expanded cancelled card with the error line
- Expanded card with steps (if seeded)
- Focus ring absence while tabbing through the board (TC-04)

## Pass criteria
All functional TCs pass (TC-04 and TC-05 are reported as known defects) AND no unexpected console/network errors AND any fallback task created here is cancelled.
