# T11-dashboard-agent-panel: Agent row opens the AgentPanel on Office; read-only content and input validation

| Field | Value |
|---|---|
| Route | `/` (no URL routing; starts on view `dashboard`, ends on view `office` with `aside.agent-panel`) |
| Source | `apps/frontend/src/ui/Dashboard.tsx`, `apps/frontend/src/ui/AgentPanel.tsx` |
| Flow | Click an agent row → Ofis + AgentPanel; `Kapat`; project prefill; no-project warning; disabled `Görevi kuyruğa ekle` / `Gönder` for empty input |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (nothing is submitted; inputs are discarded) |
| Estimated steps | 26 |

## Preconditions
- App running at `http://localhost:8799/`.
- Token from the `QA_TOKEN` environment variable. Never write a literal token.
- The runner uses its **own isolated browser context**.
- Seed: at least one agent that belongs to a project (`agentWithProject`), and at least one agent with no project (`agentNoProject`). Find them at runtime from `GET /api/projects` (`agent_ids`) and `GET /api/agents`. At analysis time these were `Yazılım Geliştirici` (has a project) and `QA Mühendisi` (no project). If no agent fits a role, SKIP the TCs that need it and record why.
- SAFETY: this task **never** clicks `Görevi kuyruğa ekle` or `Gönder` while they are enabled, and never presses Enter in `Mesaj gönder` with non-blank text. The real submit is covered only in T12. Never click `Çalışma ortamı ve yetkiler…` except in TC-05, where it only navigates. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `agentWithProject` = the display name of an agent listed in some project's `agent_ids` (resolved at runtime)
- `agentNoProject` = the display name of an agent in no project's `agent_ids` (resolved at runtime)
- `emptyPrompt = ""`
- `blankPrompt = "   "` (3 spaces)
- `tabNewlinePrompt = "\t\n  \n"`
- `validPromptTyped = "QA-{runId} taslak: bu metin gönderilmeyecek"` (typed only to check the enabled state, then cleared, never submitted)
- `emptyMsg = ""`, `blankMsg = "   "`, `validMsgTyped = "QA-{runId} taslak mesaj"` (never sent)

## Steps

### TC-01: Happy path: open an agent from Panel
1. Open `startUrl`, click `Panel`. Assert: h1 `Panel`.
2. In `section.panel` with h3 `Ajanlar`, click the `button.feed-item` whose bold text equals `agentWithProject`.
3. Assert: h1 is `Ofis` and an `aside.agent-panel` with `aria-label="Ajan {agentWithProject}"` is visible.
4. Assert the header: a 56×60 canvas avatar, h3 `{agentWithProject}`, a line `{department label} · {role}` (department label from {`Yönetim`, `Yazılım`, `Araştırma`, `Tasarım / İçerik`, `Operasyon`, `Kalite (QA)`}), and a status chip whose text is the `ST` label of the agent status (for example `çevrimdışı`), with ` · onay bekliyor` added only when the agent has pending approvals.
5. Assert the `Genel bakış` section (`h4`) key/value rows:
   - `Mevcut görev` → the agent's `current_task`, or `—`
   - `Yetki` → `Seviye {permission_level} / 4`
   - `Çalışma ortamı` → `ayarlanmamış` when the provider is unconfigured or empty, else `{provider}` plus ` / {model}` when a model is set
   - `Yetenekler` → skills joined with `, `, or `—`
6. Assert the `Atanan görevler` section: after a short `.skeleton`, it shows either `Bu ajan için henüz görev yok.` or up to 5 `.task-mini` items (status chip, title or the first 44 characters of the prompt, `{n} araç çağrısı`). A `Tüm görevler` button appears only when there are more than 5 tasks (cross-check `GET /api/tasks?agent_id={id}`).
7. Assert the `Kayıtlar` section: either `Bu oturumda bu ajandan olay yok.` or at most 14 feed items.
8. Assert the `Eylemler` section: the `Proje` select (`aria-label="Proje"`) lists exactly the projects whose `agent_ids` include this agent, and **the first one is selected**. A textarea with placeholder `{agentWithProject} için görev…` is shown, and the button `Görevi kuyruğa ekle` is **disabled**.
9. Click `Kapat` (`button.close-x`, `aria-label="Kapat"`). Assert: `aside.agent-panel` is removed from the DOM, and h1 stays `Ofis`.

### TC-02: Form validation: AgentPanel `Eylemler` inputs (no submit)
Reopen `agentWithProject` from Panel as in TC-01 steps 1 and 2.

| Field | Value typed | `Görevi kuyruğa ekle` | `Gönder` |
|---|---|---|---|
| task textarea | `emptyPrompt` | disabled | n/a |
| task textarea | `blankPrompt` | disabled | n/a |
| task textarea | `tabNewlinePrompt` | disabled | n/a |
| task textarea | `validPromptTyped` | **enabled** (then clear the field → disabled again; do NOT click) | n/a |
| `Mesaj gönder` input | `emptyMsg` | n/a | disabled |
| `Mesaj gönder` input | `blankMsg` | n/a | disabled; pressing Enter sends no `POST /api/messages` |
| `Mesaj gönder` input | `validMsgTyped` | n/a | **enabled** (then clear → disabled; do NOT click, do NOT press Enter) |

For each row, also assert that no `POST /api/tasks` and no `POST /api/messages` request was made (watch the network log for this context). Disabled buttons have `opacity: 0.45` and the `not-allowed` cursor.

### TC-03: Agent with no project
1. Click `Panel`, then click the row for `agentNoProject`. Assert: `aside[aria-label="Ajan {agentNoProject}"]` is open on `Ofis`.
2. Assert: `Eylemler` shows the warning text `Henüz bir projeye atanmamış, bu yüzden görev alamaz. Projeler ekranından atayın.` in the warn colour, and **no** `Proje` select, **no** task textarea and **no** `Görevi kuyruğa ekle` button exist.
3. Assert: the `Mesaj gönder` input and the `Gönder` button are still present (messaging does not need a project). `Gönder` is disabled while the input is empty.
4. Click `Kapat`. Assert: the panel is removed.

### TC-04: Switching agents resets the panel state
1. Open `agentWithProject`. Type `validPromptTyped` into the textarea (do not submit).
2. Click `Panel`, then click `agentNoProject`. Assert: the panel now shows `agentNoProject`, the `Atanan görevler` skeleton re-appears briefly, and no success or error message from the previous agent is shown.
3. Click `Panel`, then click `agentWithProject` again. Assert: the `Proje` select is back on its first option. Record whether the textarea still holds `validPromptTyped` (the prompt state is not reset by source). If it still has text, clear it, then assert `Görevi kuyruğa ekle` is disabled.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| agent row (any) on Panel | click | h1 `Ofis`, `aside[aria-label="Ajan {name}"]` open |
| `Kapat` | click | panel unmounts, view stays `Ofis` |
| `Tüm görevler` (only when the agent has more than 5 tasks) | click | h1 `Görevler` |
| `Çalışma ortamı ve yetkiler…` | click | h1 `Ajanlar` (navigation only; change nothing there) |
| `Görevi kuyruğa ekle` | NOT clicked here | disabled for blank input (TC-02); real submit in T12 |
| `Gönder` | NOT clicked | disabled for blank input; real send is out of scope (a sent message cannot be cleaned up) |

### TC-06: Negative & edge cases
- Click every agent row in turn (all agents listed). For each, assert the aside's `aria-label` equals `Ajan {row name}`, then click `Kapat`. Any mismatch is a FAIL.
- Rows whose agent has a `current_task`: assert the Panel row shows ` · ` plus at most 56 characters of it, and the AgentPanel `Mevcut görev` shows the full text.
- An offline agent's avatar renders dimmed (canvas drawn with `dim`). Compare against a non-offline agent when one exists, else record n/a.
- Width 1000×800 (at most 1100px): assert the panel is overlaid (`position: absolute`, right edge) and does not push the office canvas. Width 390×844: assert the panel width is at most 92vw.
- Reload with the panel open. Assert: it lands on `Ofis` with no panel open (the selection is not persisted).

## Assertions
- [ ] Agent row click → h1 `Ofis` + `aside[aria-label="Ajan {name}"]`.
- [ ] Header, `Genel bakış`, `Atanan görevler`, `Kayıtlar`, `Eylemler` render per the rules above.
- [ ] `Proje` select prefilled with the agent's first project.
- [ ] No-project agent shows the exact warning and no task form.
- [ ] `Görevi kuyruğa ekle` and `Gönder` disabled for `""`, `"   "`, whitespace/newlines.
- [ ] Zero `POST /api/tasks` and zero `POST /api/messages` requests during this task.
- [ ] `Kapat` removes `aside.agent-panel` from the DOM.
- [ ] No console errors at any step.
- [ ] No failed network requests (4xx/5xx).

## Screenshots required
- Panel initial load
- AgentPanel for `agentWithProject` (full panel)
- AgentPanel for `agentNoProject` showing the warning
- Disabled-button states for `blankPrompt` and `blankMsg`
- Office after `Kapat`

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND no task or message was created.
