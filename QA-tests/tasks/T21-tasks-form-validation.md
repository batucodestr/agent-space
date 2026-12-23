# T21-tasks-form-validation: Form validation — new-task

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `tasks`) |
| Source | `apps/frontend/src/ui/Tasks.tsx` |
| Flow | Button enablement rules, agent/project switching, submit error path, label accessibility |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (the error path is intercepted, so nothing is created) |
| Estimated steps | 28 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Click the sidebar button `Görevler` (exact-name role locator in `nav[aria-label='Ana menü']`). A reload returns to Office.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Görevler` before each TC.
- ≥ 1 project (live: `hesapmakinesi`) with agents `ceo` and `developer`. TC-04 also needs a second project with no agents. If none exists, mark TC-04 steps 4–7 `skipped (no seed)`. Do not create or modify projects from this task.
- The form is a `<div>` card, not a `<form>`. The only submit path is clicking `Görevi kuyruğa ekle`. The client rule is `disabled = !aid || !prompt.trim()`. There are no visible client error messages, and validation is expressed only through the disabled state.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.
- If any step in this task really creates a task (an interception failure), cancel it with its `İptal et` before finishing.

## Test data
- `validPrompt = "QA T21 README dosyasını özetle"`
- `validTitle = "QA T21 README özeti"`
- `emptyRequired = ""`
- `whitespacePrompt = "   "`
- `newlinePrompt = "\n\n\t"`
- `longPrompt = 5000 × "a"` (there is no client max-length; this checks the UI stays usable)
- `forcedErrorDetail = "QA T21 zorlanmış hata"`

## Steps

### TC-01: Happy path — valid prompt enables the button
1. Navigate to Görevler. Assert: `Görevi kuyruğa ekle` is disabled.
2. Leave Ajan at its default (`ceo`). Fill the prompt with `validPrompt`.
3. Assert: `Görevi kuyruğa ekle` is enabled (no `disabled` attribute, `cursor: pointer`). Do not click it here. Submitting is covered by T20.

### TC-02: Form validation — `new-task`
For each row, start from a freshly mounted view (`Ofis` → `Görevler`), apply the inputs, and assert the button state. No error text is rendered for any of these. The disabled state is the only signal.

| Field | Input | Other fields | Expected `Görevi kuyruğa ekle` |
|---|---|---|---|
| prompt | `emptyRequired` | title empty | disabled |
| prompt | `whitespacePrompt` | title empty | disabled |
| prompt | `newlinePrompt` | title empty | disabled |
| title | `validTitle` | prompt empty | disabled (a title alone never enables) |
| title + prompt | `validTitle` + `whitespacePrompt` | — | disabled |
| prompt | `validPrompt` | title empty | enabled |
| prompt | `validPrompt`, then clear back to `""` | — | enabled, then disabled again |
| prompt | `longPrompt` | — | enabled. The textarea grows or scrolls, with no horizontal page overflow. |
| agent | empty (project with no agents, TC-04) | prompt `validPrompt` | disabled |

Max-length overflow: n/a. There is no client `maxLength` on the title or the prompt.

### TC-03: Enter does not submit
1. Fill the prompt with `validPrompt`. Focus the title input and press `Enter`.
2. Assert: no `POST /api/tasks` is sent.
3. Focus the textarea and press `Enter`. Assert: a newline is inserted and no POST is sent.

### TC-04: Agent and project switching
1. In `select[aria-label='Ajan']`, select `developer`. Assert: the selected text is `Yazılım Geliştirici`.
2. Select `ceo`. Assert: the selected text is `CEO / Orkestratör`.
3. With Ajan = `developer`, re-select the same project in Proje. Assert: Ajan stays `developer`.
4. *(Seed-dependent.)* Select the project that has no agents.
5. Assert: the Ajan select shows the disabled placeholder option `Bu projede ajan yok`.
6. Assert: the warn-coloured hint `Bu projeye henüz ajan atanmamış (Projeler ekranından atayın).` is visible (colour `var(--warn)`, 12px).
7. Fill the prompt with `validPrompt`. Assert: `Görevi kuyruğa ekle` stays disabled.
8. Select `hesapmakinesi` again. Assert: Ajan resets to that project's first agent (`ceo`), the hint disappears, and the button is enabled.
- *(Seed-dependent.)* If no project exists at all, Proje shows `Proje yok — önce Projeler ekranından ekleyin` and the button is disabled. Verify this only on an empty instance. Otherwise mark it `skipped`.

### TC-05: Submit error path — backend rejects
1. Install a network intercept on `POST **/api/tasks` (exact path, not `/cancel`) that responds `400` with JSON `{"detail": "QA T21 zorlanmış hata"}` and does not reach the backend.
2. Fill the title with `validTitle` and the prompt with `validPrompt`. Click **`Görevi kuyruğa ekle`**.
3. Assert: an error box appears under the form with text `⚠ QA T21 zorlanmış hata`, colour `var(--err)`, background `var(--err-bg)`.
4. Assert: the prompt and title are **not** cleared (they are only cleared on success). The board counts are unchanged.
5. Change the intercept to respond `500` with a non-JSON body. Click again. Assert: the error box shows `⚠ Internal Server Error` (it falls back to `statusText`).
6. Remove the intercept. Confirm via `GET /api/tasks` that no task with `QA T21` in its title exists. If one does, cancel it with `İptal et`.
- Do not simulate 401. A 401 clears the token and reloads the app.

### TC-06: Known defect — placeholder used as the only label
1. Assert (accessibility tree): `select[aria-label='Proje']` has the accessible name `Proje`, and `select[aria-label='Ajan']` has `Ajan`.
2. Check the title input and the prompt textarea: no `<label>`, no `aria-label`, no `aria-labelledby`. Their accessible name comes only from the placeholder.
3. **Expected (a11y):** each field has a persistent visible label or `aria-label`. **Actual:** placeholder only. Mark this check **FAIL — known defect (placeholder-only labels)**. It must not block the rest of the task.

## Assertions
- [ ] The button is disabled for empty, whitespace-only and newline-only prompts, and for a title alone.
- [ ] The button is enabled only when the prompt is non-blank and an agent is selected.
- [ ] Enter does not submit.
- [ ] A project with no agents shows `Bu projede ajan yok` and the warn hint, and the button stays disabled.
- [ ] Changing the project resets the agent to that project's first agent.
- [ ] A backend rejection renders `⚠ <detail>` under the form and keeps the inputs.
- [ ] Known defect recorded: the title and prompt fields have placeholder-only labels.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the intercepted ones in TC-05.

## Screenshots required
- Button disabled with a whitespace-only prompt
- Button disabled with a title only
- No-agent project state with the warn hint (if seeded)
- Error box after the intercepted 400 (TC-05 step 3)

## Pass criteria
All TCs above pass (TC-06 is reported as a known defect) AND no unexpected console/network errors AND no task with `QA T21` is left queued.
