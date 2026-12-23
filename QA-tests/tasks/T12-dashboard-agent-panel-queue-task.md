# T12-dashboard-agent-panel-queue-task: Queue a throwaway task from the AgentPanel, see it on Panel, then cancel it

| Field | Value |
|---|---|
| Route | `/` (no URL routing; Panel → agent row → Ofis + AgentPanel → Görevler → Panel) |
| Source | `apps/frontend/src/ui/AgentPanel.tsx`, `apps/frontend/src/ui/Dashboard.tsx`, `apps/frontend/src/ui/Tasks.tsx` |
| Flow | AgentPanel `Görevi kuyruğa ekle` real submit + Panel stat update + cleanup by cancel |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no. **MUTATING**: creates exactly one throwaway task and cancels it. Nothing pre-existing is touched. |
| Estimated steps | 24 |

## Preconditions
- App running at `http://localhost:8799/`.
- Token from the `QA_TOKEN` environment variable. Never write a literal token.
- The runner uses its **own isolated browser context**.
- Target agent (`targetAgent`): an agent that (a) is in at least one project (`GET /api/projects` `agent_ids`), (b) has status `offline`, and (c) shows `Çalışma ortamı` = `ayarlanmamış` in its AgentPanel. With no verified runtime the backend keeps the task `queued` and **never runs it**. At analysis time `Yazılım Geliştirici` matched. **If no agent meets all three conditions, SKIP the whole task** ("no safe unconfigured agent"). Never queue a task for an agent with a configured runtime.
- MUTATION SCOPE (clearly marked): this task makes exactly one `POST /api/tasks` and one `POST /api/tasks/{id}/cancel`, on its own task only. It never sends a message (`Gönder`), because messages cannot be cleaned up. It never cancels a task it did not create.
- Known residue: the backend has no task-delete endpoint, so the throwaway task stays in history with status `cancelled` (the `Tamamlanan görev` hint `başarısız/iptal` rises by 1). This is accepted. Record the task id in the report so it can be identified later.
- SAFETY: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `runId` = a unique run identifier (for example a timestamp plus a random suffix) supplied by the runner
- `throwawayPrompt = "QA-{runId} throwaway: do nothing, this task will be cancelled immediately"`
- `projectChoice` = the option preselected in the `Proje` select (the agent's first project; do not change it)
- `stubFailBody = HTTP 500 {"detail": "QA stubbed failure"}` (for TC-02, applied with a route stub in this context only)

## Steps

### TC-01: Happy path: queue the throwaway task and see it reflected [MUTATING]
1. Open `startUrl`, click `Panel`. Assert: h1 `Panel`. Record the baseline from `GET /api/tasks`: `q0` = number of `queued` tasks, `c0` = number of `failed` + `cancelled` tasks.
2. In panel `Ajanlar`, click the row for `targetAgent`. Assert: h1 `Ofis`, and `aside[aria-label="Ajan {targetAgent}"]` is visible.
3. Re-check the safety precondition in the panel: `Çalışma ortamı` reads `ayarlanmamış`, and the status chip reads `çevrimdışı`. If not, stop, click `Kapat`, and mark the task SKIPPED.
4. Assert: the `Proje` select has `projectChoice` selected. Fill the textarea (placeholder `{targetAgent} için görev…`) with `throwawayPrompt`.
5. Assert: `Görevi kuyruğa ekle` is enabled. Click **`Görevi kuyruğa ekle`**.
6. Assert:
   - Exactly one `POST /api/tasks` with body `{agent_id: <targetAgent id>, project_id: <projectChoice id>, prompt: throwawayPrompt}`, responding 2xx. Record the returned `id` as `qaTaskId` and assert its `status` is `queued`.
   - The success text `Görev kuyruğa eklendi.` appears in the `--ok` colour under the inputs.
   - The textarea is cleared, and `Görevi kuyruğa ekle` is disabled again.
7. Within 2 s, `Atanan görevler` lists a `.task-mini` with a status chip `queued` and bold text equal to the first 44 characters of `throwawayPrompt`.
8. Click `Kapat`. Click `Panel`. Assert: h1 `Panel`, and the `Çalışan görev` hint reads `{q} kuyrukta`, where `q` = the queued count from `GET /api/tasks` fetched now. Also assert the response still contains `qaTaskId` with status `queued`. (Do not assert `q == q0 + 1`, because other runners can change the queue at the same time.)
9. Son etkinlikler: assert that a feed item `Görev kuyruğa alındı` (optionally with `: {title}`) appeared within 5 s, tone `info`. If no `task.created` event is broadcast, record "no feed event observed".
10. Persistence: reload. Assert: it lands on `Ofis`. Click `Panel`. `GET /api/tasks` still contains `qaTaskId` with status `queued`.

### TC-02: Submit failure renders an error and keeps the input (stubbed, non-mutating)
1. In this context only, route `POST /api/tasks` → `stubFailBody`.
2. Open `targetAgent` from Panel, type `throwawayPrompt`, and click `Görevi kuyruğa ekle`.
3. Assert: the `Err` component shows an error message (record the exact text), the success text `Görev kuyruğa eklendi.` is **not** shown, the textarea still contains `throwawayPrompt`, and no new task appears in a real `GET /api/tasks` (fetched without the stub).
4. Remove the stub. Clear the textarea. Click `Kapat`.

### TC-03: Cleanup: cancel the throwaway task [MUTATING, required]
1. Click sidebar `Görevler`. Assert: h1 `Görevler`.
2. In column `Kuyrukta (N)`, find the card whose bold title equals the first 50 characters of `throwawayPrompt` and whose subline contains `{targetAgent}` and `oluşturan: siz`. There must be exactly one such card. If there are 0 or more than 1, stop and use the API fallback in step 4 with `qaTaskId`.
3. Click **`İptal et`** on **that card only**. Assert: a `POST /api/tasks/{qaTaskId}/cancel` responds 2xx, the card moves to column `Başarısız / iptal (N)`, and the `Kuyrukta` count drops by the one card.
4. API fallback (only if step 2 or 3 failed): `POST /api/tasks/{qaTaskId}/cancel` with the same token. Assert that the response has `status: "cancelled"`.
5. Click `Panel`. Assert: `GET /api/tasks` shows `qaTaskId` with status `cancelled`, and the `Tamamlanan görev` hint `{n} başarısız/iptal` equals the current failed + cancelled count (it includes `qaTaskId`).
6. Cleanup MUST run even when an earlier step failed. Run it in a finally/teardown block whenever `qaTaskId` was recorded.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Görevi kuyruğa ekle` (valid prompt, preselected project) | click | `Görev kuyruğa eklendi.`, textarea cleared, task `queued` |
| `Görevi kuyruğa ekle` (stubbed 500) | click | error shown, prompt kept, no task created |
| `Görevi kuyruğa ekle` (blank prompt) | not clickable | disabled (also covered in T11) |
| `İptal et` on the throwaway card | click | task → `cancelled` |
| `İptal et` on any other card | NEVER click | n/a |
| `Gönder` | NEVER click in this task | n/a (no cleanup possible for messages) |

### TC-05: Negative & edge cases
- Double click `Görevi kuyruğa ekle` quickly with a valid prompt. Record how many `POST /api/tasks` requests fire. **Cancel every task created** (each will carry `throwawayPrompt`; collect all ids from the responses). More than one task created by a double click is a FINDING (no in-flight guard).
- Press Enter inside the textarea with a valid prompt. Assert: it inserts a newline and does **not** submit (no `POST /api/tasks`).
- A prompt longer than 44 characters: assert `Atanan görevler` truncates the bold text to 44 characters, and the Görevler card truncates it to 50 characters.

## Assertions
- [ ] Exactly one throwaway task created in the happy path (plus any created on purpose in TC-05), each recorded by id.
- [ ] Success text `Görev kuyruğa eklendi.` shown, textarea cleared, button disabled again.
- [ ] Task visible as `queued` in `Atanan görevler` and in `/api/tasks`, and the Panel `kuyrukta` hint matches the live count.
- [ ] A stubbed failure shows an error and keeps the prompt.
- [ ] Every task created by this run ends in status `cancelled` (verify with `GET /api/tasks/{id}`).
- [ ] No message sent, and no pre-existing task touched.
- [ ] No console errors at any step.
- [ ] No failed network requests (4xx/5xx), except the stubbed 500 in TC-02.

## Screenshots required
- Panel initial load (baseline)
- AgentPanel with `throwawayPrompt` filled, before submit
- AgentPanel showing `Görev kuyruğa eklendi.` and the queued task-mini
- AgentPanel error state (TC-02)
- Görevler with the throwaway card in `Kuyrukta`, and then in `Başarısız / iptal`
- Panel final state after cleanup

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND every task this run created is `cancelled` at the end.
