# T15-agents-new-agent-validation: Form validation — `new-agent` (no submit)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view = `agents`, reached via sidebar **Ajanlar**) |
| Source | `apps/frontend/src/ui/Agents.tsx` (component `NewAgent`) |
| Flow | Validation of the "Yeni ajan" form and cancelling with `Vazgeç` |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 22 |

## Preconditions
- App running at `http://localhost:8799` (`<devUrl>`).
- anonymous token holder: token comes from the `QA_TOKEN` environment variable. Never write a literal token anywhere.
- The runner uses its **own isolated browser context**; never share a browser with another runner.
- Seed data: the 14 seeded agents exist.
- **This task must not create an agent.** `Oluştur` is only inspected for its enabled/disabled state and is NEVER clicked unless a network route for `POST **/api/agents` is active and fulfilling a mock (TC-04). If interception is unavailable, skip every step that clicks `Oluştur`.
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `emptyRequired = ""`
- `whitespaceName = "   "` (3 spaces)
- `tabNewlineName = "\t \n"` (typed via keyboard: Tab is not usable inside an input, so set via `fill`)
- `validName = "QA Taslak Ajan"`
- `draftRole = "QA Taslak Rol"`
- `draftDept = "research"` (label `Araştırma`)
- `draftInstr = "Taslak talimat — kaydedilmeyecek."`
- `longName = 300 × "a"` (no `maxLength` exists in source)
- `unicodeName = "Çağrı Şüheda İğde ÖÜ <b>x</b>"`

## Steps

### TC-01: Happy path — fill the form and verify Oluştur enables (no submit)
1. Open `startUrl` in a fresh isolated context. Assert h1 `Ofis`. Click sidebar button `Ajanlar` (exact name). Assert h1 `Ajanlar`.
2. Click **`+ Yeni ajan oluştur`**. Assert: the `Yeni ajan` card is shown, `Oluştur` is disabled, `Departman` = `Yazılım`.
3. Fill `Ajan adı` = `validName`, `Rol` = `draftRole`, `Departman` = `Araştırma`, `Talimatlar` = `draftInstr`.
4. Assert: `Oluştur` is enabled. Do NOT click it.
5. Assert: `Departman` offers exactly these options in order: `Yönetim`, `Yazılım`, `Araştırma`, `Tasarım / İçerik`, `Kalite (QA)`, `Operasyon`.

### TC-02: Form validation — `new-agent`
The form has no visible error text; the only validation is `Oluştur` disabled while `Ajan adı`.trim() is empty. For each row, set the field, then assert the state of `Oluştur` and that no error text appears.

| Field | Empty value error | Pattern violation | Max-length overflow |
|---|---|---|---|
| `Ajan adı` | `emptyRequired` -> `Oluştur` disabled, no error text | `whitespaceName` -> `Oluştur` disabled; `tabNewlineName` -> disabled | `longName` (300 chars) -> accepted in the field, `Oluştur` enabled (no limit in source) |
| `Rol` | `""` with `validName` -> `Oluştur` enabled (optional) | n/a | n/a |
| `Departman` | cannot be empty (always one of 6 options) | n/a | n/a |
| `Talimatlar` | `""` with `validName` -> `Oluştur` enabled (optional) | n/a | n/a |

Extra checks:
1. Set `Ajan adı` = `unicodeName`. Assert: text renders literally (no HTML interpretation), `Oluştur` enabled.
2. Set `Ajan adı` = `validName`, focus it and press `Enter`. Assert: no `POST /api/agents` is sent and the form stays open (Enter does not submit; there is no `<form>`).
3. Clear `Ajan adı`. Assert: `Oluştur` returns to disabled.
4. Screenshot: disabled `Oluştur` with whitespace name.

### TC-03: Vazgeç behaviour — **known defect KD-AG-02 (draft survives cancel)**
1. With the form open, fill `Ajan adı` = `validName`, `Rol` = `draftRole`, `Departman` = `Araştırma`, `Talimatlar` = `draftInstr`.
2. Click **`Vazgeç`**. Assert: the form closes, `+ Yeni ajan oluştur` is visible, no network request to `/api/agents` was made, the agent card count is unchanged.
3. Click **`+ Yeni ajan oluştur`** again.
4. Expected behaviour: the form opens empty (`Ajan adı`, `Rol`, `Talimatlar` empty, `Departman` = `Yazılım`), because cancelling discards the draft.
5. Currently observed (known defect KD-AG-02): the form reopens with `validName`, `draftRole`, `Araştırma`, `draftInstr` still filled and `Oluştur` enabled. Record as FAIL (known defect KD-AG-02) with a screenshot; report to the GitHub issue tracker if not filed. Do not block.
6. Clear all fields, set `Departman` back to `Yazılım`, click `Vazgeç`.
7. Navigate away (sidebar `Ofis`) and back (`Ajanlar`), click `+ Yeni ajan oluştur`. Assert: the form is empty (unmounting the view clears the draft). Click `Vazgeç`.

### TC-04: Server-side rejection (mocked, nothing reaches the server)
1. Register a network route for `POST **/api/agents` that fulfils status 422 with body `{"detail": "name: geçersiz"}`. Confirm it is active; otherwise SKIP this TC.
2. Open the form, fill `Ajan adı` = `longName`, click `Oluştur`.
3. Assert: `⚠ name: geçersiz` renders below the buttons inside the `Yeni ajan` card; form stays open with the value intact; card count unchanged.
4. Remove the route. Clear the field. Click `Vazgeç`.
5. Reopen the form. Assert: the previous error box is gone OR still visible — record which (the error state is not cleared by `Vazgeç`; if still visible, record as part of KD-AG-02). Clear and close.

### TC-05: Negative & edge cases
- Keyboard-only: Tab from `+ Yeni ajan oluştur` through `Ajan adı`, `Rol`, `Departman`, `Talimatlar`, `Oluştur`, `Vazgeç`. Assert each receives focus in this order and that `Oluştur` is skipped while disabled.
- Accessible names: assert `Ajan adı`, `Rol`, `Departman`, `Talimatlar` are exposed as accessible names (aria-label) in the accessibility tree.

## Assertions
- [ ] `Oluştur` disabled for `""`, `"   "`, whitespace/newline-only names.
- [ ] `Oluştur` enabled for any non-whitespace name, with `Rol`/`Talimatlar` empty.
- [ ] No visible validation message exists for the empty name (button-disable only) — recorded.
- [ ] `Enter` in `Ajan adı` does not submit.
- [ ] 300-character name accepted client-side.
- [ ] KD-AG-02 result recorded (draft and error survive `Vazgeç` + reopen).
- [ ] Mocked 422 shows `⚠ name: geçersiz`.
- [ ] No `POST /api/agents` reached the real server during this task.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the mocked 422.

## Screenshots required
- Form opened (initial)
- Whitespace name with `Oluştur` disabled
- Reopened form showing the leftover draft (KD-AG-02)
- Mocked error state

## Pass criteria
All TCs above pass (KD-AG-02 recorded as a known-defect FAIL, not a blocker) AND no unexpected console/network errors AND no agent was created.
