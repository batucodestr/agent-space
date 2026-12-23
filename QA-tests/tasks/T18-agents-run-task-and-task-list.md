# T18-agents-run-task-and-task-list: "Görev çalıştır" form (mocked launch) and the Görevler task list

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view = `agents`, reached via sidebar **Ajanlar**) |
| Source | `apps/frontend/src/ui/Agents.tsx` (component `Detail`: "Görev çalıştır" card and "Görevler" list) |
| Flow | Run a task: pick a project, enter a prompt, `Başlat`; task appears in `Görevler`; expand/collapse a task row |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (`İptal et` is destructive but only appears for a running task; not exercised) |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799` (`<devUrl>`).
- anonymous token holder: token comes from the `QA_TOKEN` environment variable. Never write a literal token anywhere.
- The runner uses its **own isolated browser context**; never share a browser with another runner.
- Seed data: `Yazılım Geliştirici` and `CEO / Orkestratör` are assigned to project `hesapmakinesi`; `CEO / Orkestratör` has ≥ 1 task with status `cancelled` and prompt `hesapmakinesi klasörüne python ile basit bir hesap makinesi yaz`; `Görsel Yönetmen` has no assigned project (if it has one, use any other seeded card whose `Proje` select shows `Atanmış proje yok`, excluding agents used by T16/T17: `Senaryo Yazarı`, `Araştırmacı`, `Tasarımcı`).
- **No real task may be started.** `Başlat` is only clicked while a network route for `POST **/api/agents/*/tasks` is active and fulfilling a mock. Without interception, skip every step that clicks `Başlat`. `İptal et` is never clicked.
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `Kaydet ve doğrula`, `Doğrula (gerçek çağrı)`, `Ortamı kaydet`. Do not change `Yetki seviyesi`.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `agentWithProject = "Yazılım Geliştirici"`, `agentWithTasks = "CEO / Orkestratör"`, `agentNoProject = "Görsel Yönetmen"`
- `project = "hesapmakinesi"`
- `prompt = "README dosyasını özetle (QA mock)"`
- `whitespacePrompt = "   "`, `newlinePrompt = "\n\n"`
- `longPrompt = 2000 × "x"`
- Mock success: `POST **/api/agents/*/tasks` -> 200 `{"id": "qa-mock-task", "status": "queued"}`
- Mock failure: `POST **/api/agents/*/tasks` -> 409 `{"detail": "ajan çevrimdışı"}`

## Steps

### TC-01: Happy path — launch a task (mocked) for an agent with a project
1. Open `startUrl` in a fresh isolated context. Assert h1 `Ofis`. Click sidebar `Ajanlar` (exact name). Click card `Yazılım Geliştirici`.
2. Assert: card `Görev çalıştır` shows select `Proje` with `hesapmakinesi` selected (remote projects would carry ` (uzak)`), a textarea with placeholder `Bu ajan ne yapsın?`, and `Başlat` disabled. `İptal et` is not present (agent is offline).
3. Register the mock-success route for `POST **/api/agents/*/tasks` and confirm it is active.
4. Fill the textarea with `prompt`. Assert: `Başlat` is enabled.
5. Click **`Başlat`**.
6. Assert network: one `POST /api/agents/developer/tasks` (intercepted) with body `{"prompt": "README dosyasını özetle (QA mock)", "project_id": "<id of hesapmakinesi>"}`; it was fulfilled by the mock, not the server.
7. Assert: the textarea is cleared, `Başlat` is disabled again, no error box is shown, and a `GET /api/tasks?agent_id=developer` refetch fired.
8. Assert: `Görevler` still shows `Henüz görev yok.` (the mock created nothing on the server). Note: on a real launch the new row would appear at the top as `queued · README dosyasını özetle… · 0 araç çağrısı`; that path is intentionally not executed.
9. Remove the route.

### TC-02: Form validation — `agent-run-task`
No visible error text exists; validation is `Başlat` disabled while `!pid || !prompt.trim()`.

| Field | Empty value error | Pattern violation | Max-length overflow |
|---|---|---|---|
| prompt (`Bu ajan ne yapsın?`) | `""` -> `Başlat` disabled, no message | `whitespacePrompt`, `newlinePrompt` -> `Başlat` disabled | `longPrompt` (2000 chars) -> accepted, `Başlat` enabled (no limit in source) |
| `Proje` | agent with no project -> option `Atanmış proje yok` (disabled), warning `önce bu ajanı bir projeye atayın (Projeler ekranı)`, `Başlat` disabled even with a valid prompt | n/a | n/a |

Steps for the `Proje` row: click `Görsel Yönetmen`; assert `Atanmış proje yok`, the warning, and with `prompt` typed `Başlat` stays disabled.

### TC-03: Launch failure (mocked)
1. Click `Yazılım Geliştirici`. Register the mock-failure route (409 `{"detail": "ajan çevrimdışı"}`), confirm it is active.
2. Fill the prompt with `prompt`, click `Başlat`.
3. Assert: `⚠ ajan çevrimdışı` renders below the buttons in `Görev çalıştır`; the prompt text is kept; no task row is added.
4. Remove the route. Clear the prompt.

### TC-04: Task list — expand and collapse a row
1. Click card `CEO / Orkestratör`.
2. Assert: `Görevler` shows a row `cancelled · hesapmakinesi klasörüne python ile basit bir hesap makinesi yaz · 0 araç çağrısı`; status word `cancelled` is rendered in the info colour (`var(--info)`).
3. Click the row. Assert: an expanded monospace block appears containing `başlamadan iptal edildi` (error text, `var(--err)` colour); no `✔`/`✘` step lines (0 tool calls).
4. Click the row again. Assert: the expanded block disappears.
5. If more rows exist, expand row 2, then row 1: assert only one row is expanded at a time.
6. Keyboard: Tab through the page. Record whether a task row can receive focus and toggle with `Enter` (it is a clickable `div`; expected behaviour: keyboard-operable; currently not — record under KD-AG-01, a11y).

### TC-05: Negative & edge cases — **known defect KD-AG-04 (prompt carries over between agents)**
1. Click `Yazılım Geliştirici`, type `prompt` in the prompt textarea (do not click `Başlat`).
2. Click `Görsel Yönetmen`.
3. Expected behaviour: the prompt textarea is empty for the newly selected agent.
4. Currently observed / source-derived (known defect KD-AG-04): the textarea still contains `prompt` (only `Proje` is reset, to `Atanmış proje yok`).
5. Click `CEO / Orkestratör`. Assert/record: the prompt is still filled and `Başlat` is ENABLED with project `hesapmakinesi` — the text written for another agent can be launched on this one. Do NOT click `Başlat`. Record as FAIL (known defect KD-AG-04). Report to the GitHub issue tracker if not filed.
6. Clear the prompt.
- **İptal et (destructive) — not executable here.** Expected behaviour: `İptal et` appears only when the agent status is `çalışıyor` and the newest task is `running`; it sends `POST /api/tasks/<id>/cancel` with **no confirmation** (observation KD-AG-07). Assert: it is absent for every seeded offline agent checked in this task.
- **Live refresh.** While `CEO / Orkestratör` is selected, leave the page for 30 s. Assert: `GET /api/tasks?agent_id=ceo` refetches when new bus events arrive and the list does not flicker or duplicate rows.

## Assertions
- [ ] `Başlat` disabled for empty / whitespace prompts and for agents without a project.
- [ ] `Atanmış proje yok` and `önce bu ajanı bir projeye atayın (Projeler ekranı)` render for an agent with no project.
- [ ] Mocked launch: request body `{prompt, project_id}`, prompt cleared, tasks refetched.
- [ ] Mocked failure: `⚠ ajan çevrimdışı` renders and the prompt is kept.
- [ ] Task row toggles its details on click; `başlamadan iptal edildi` is visible when expanded.
- [ ] KD-AG-04 recorded for the prompt textarea.
- [ ] `İptal et` absent for offline agents.
- [ ] No un-mocked `POST /api/agents/*/tasks` and no `POST /api/tasks/*/cancel` reached the server.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the mocked 409.

## Screenshots required
- `Görev çalıştır` with project selected and prompt filled
- Agent without project (warning visible)
- Mocked failure state
- Expanded CEO task row
- `CEO / Orkestratör` showing the carried-over prompt with `Başlat` enabled (KD-AG-04)

## Pass criteria
All TCs above pass (KD-AG-04 and the a11y note recorded as known-defect FAILs, not blockers) AND no unexpected console/network errors AND no real task was started or cancelled.
