# T03-office-agent-panel-actions: AgentPanel actions: queue a throwaway task and send a message (MUTATING)

| Field | Value |
|---|---|
| Route | `/` (view `office`, no URL routing) |
| Source | `apps/frontend/src/ui/AgentPanel.tsx` |
| Flow | For an agent with a project, compose and queue a task; send a direct message to an agent |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (MUTATING: creates a task and a message; the task is cleaned up) |
| Estimated steps | 26 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token).
- Token holder (role `anonymous`). The runner uses its **own isolated browser context** (viewport 1440x900).
- Seed state: project `hesapmakinesi` with `ceo` as a member.
- **Safety gate, checked first. Abort the whole task if any check fails:** the CEO AgentPanel shows `Çalışma ortamı` = `ayarlanmamış`, and the AI-provider banner `Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın…` is visible. Together these mean a queued task cannot start and cannot spend money. If a runtime is set up, mark the task `skipped (unsafe: runtime configured)`.
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `AI sağlayıcısı ekle`, or anything paid or external. Mutate only the throwaway data defined below, and remove it in TC-03.
- TC-02 (message) has no UI cleanup path. Run it **only** when the env var `QA_DISPOSABLE_BACKEND=1` is set (a throwaway backend that is reset after the run). Otherwise record TC-02 as `skipped (no cleanup path)`.

## Test data
- `runId` = a fresh lowercase alphanumeric id per run, 8 chars (for example from `Date.now().toString(36)`)
- `agent = "ceo"` (panel `Ajan CEO / Orkestratör`); click it with the `canvas.__hits` method from T02 (`(r.left + h.x*k, r.top + (h.y-10)*k)`, `k = r.width / canvas.width`)
- `project = "hesapmakinesi"`
- `throwawayPrompt = "QA-{runId} geçici görev, iptal edilecek"` (under 44 chars, so it is not truncated in the panel)
- `throwawayMessage = "QA-{runId} test mesajı, yanıt gerekmez"`
- `whitespace = "   "`

## Steps

### TC-01: Happy path: queue a throwaway task (MUTATING)
1. Open the start URL. Assert: `h1` is `Ofis`.
2. Click the `ceo` point. Assert: aside `Ajan CEO / Orkestratör` is visible. Run the safety gate (Preconditions).
3. In the aside, assert select `Proje` = `hesapmakinesi`.
4. Fill the textarea (placeholder `CEO / Orkestratör için görev…`) with `throwawayPrompt`. Assert: `Görevi kuyruğa ekle` is enabled.
5. **MUTATING:** click `Görevi kuyruğa ekle` (scoped to the aside).
6. Assert: `POST /api/tasks` returns 2xx with body `{agent_id: "ceo", project_id: <hesapmakinesi id>, prompt: throwawayPrompt}`.
7. Assert: the green text `Görev kuyruğa eklendi.` appears in the aside, the textarea is cleared, and `Görevi kuyruğa ekle` is disabled again.
8. Assert: within 2 s (after the event-driven refetch of `GET /api/tasks?agent_id=ceo`) `Atanan görevler` shows a row titled `throwawayPrompt` with status `queued`.
9. Close the panel with `Kapat`, reopen CEO. Assert: the row is still present (persisted on the server).

### TC-02: Send a direct message (MUTATING, conditional on `QA_DISPOSABLE_BACKEND=1`)
1. With aside `Ajan CEO / Orkestratör` open, type `whitespace` in `Mesaj gönder` and press Enter. Assert: no `POST /api/messages` was sent and the aside `Gönder` is disabled.
2. Clear the input and type `throwawayMessage`. Assert: the aside `Gönder` is enabled.
3. **MUTATING:** press Enter in the input.
4. Assert: `POST /api/messages` returns 2xx with body `{to: "ceo", text: throwawayMessage}`; the text `Mesaj gönderildi.` appears; the input is cleared; `Gönder` is disabled.
5. Assert: `Kayıtlar` shows a new entry for this message, or still shows `Bu oturumda bu ajandan olay yok.` if the backend does not emit an event for messages. Record which one happened.
6. Assert: any earlier `Görev kuyruğa eklendi.` text has been replaced by `Mesaj gönderildi.` (one feedback line at a time).

### TC-03: Cleanup: cancel the throwaway task (MUTATING, mandatory if TC-01 created a task)
1. Click sidebar `getByRole('button', { name: 'Görevler', exact: true })`. Assert: `h1` is `Görevler`.
2. In the `Kuyrukta (n)` column, find the card whose title is exactly `throwawayPrompt`. Only that card may be touched.
3. **MUTATING:** click `İptal et` inside that card.
4. Assert: `POST /api/tasks/<id>/cancel` returns 2xx; the card moves to the `Başarısız / iptal` column; the `Kuyrukta` count drops by 1.
5. Click sidebar `Ofis` (exact name). Open CEO. Assert: the row for `throwawayPrompt` shows status `cancelled`.
6. If cleanup fails, record the task id and the title `throwawayPrompt` in the run report as leftover data.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Görevi kuyruğa ekle` | click with valid prompt | `Görev kuyruğa eklendi.`, row added (TC-01) |
| `Gönder` (aside) | click/Enter with valid text | `Mesaj gönderildi.` (TC-02) |
| `Tüm görevler` | click (only if CEO now has > 5 tasks) | `h1` becomes `Görevler`; otherwise assert the button is absent |
| `Çalışma ortamı ve yetkiler…` | click | `h1` becomes `Ajanlar`; return via sidebar `Ofis` |
| `İptal et` (Görevler, throwaway card only) | click | card moves to `Başarısız / iptal` (TC-03) |

### TC-05: Negative and edge cases
- Network error: in a route-intercepted context, make `POST /api/tasks` fail with HTTP 500 and body `{"detail":"qa-forced-error"}`, then submit `throwawayPrompt`. Assert: the `Err` component in the aside shows an error message, `Görev kuyruğa eklendi.` is not shown, and the textarea keeps its text. (No server data is created. The 500 is expected here.)
- Same with `POST /api/messages` forced to 500. Assert: an error is shown, `Mesaj gönderildi.` is not shown, and the input keeps its text.
- Double-click `Görevi kuyruğa ekle` quickly with a valid prompt (only in the intercepted context, with the route replying 200 `{}`). Record how many `POST /api/tasks` were sent. **Expected: 1.** The button has no busy guard, so 2 requests means a defect; record it.

## Assertions
- [ ] Safety gate passed before any mutation.
- [ ] `POST /api/tasks` 2xx, `Görev kuyruğa eklendi.`, textarea cleared, row visible after reopen.
- [ ] (conditional) `POST /api/messages` 2xx, `Mesaj gönderildi.`, input cleared.
- [ ] Throwaway task cancelled; no leftover `queued` task named `QA-{runId}…`.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the forced 500s in TC-05.

## Screenshots required
- AgentPanel with the filled prompt before submit
- `Görev kuyruğa eklendi.` state with the new row
- `Mesaj gönderildi.` state (if TC-02 ran)
- Görevler view after cancelling the throwaway task
- Each forced-error state

## Pass criteria
All TCs above pass (TC-02 may be `skipped (no cleanup path)`) AND cleanup in TC-03 succeeded AND no unexpected console/network errors.
