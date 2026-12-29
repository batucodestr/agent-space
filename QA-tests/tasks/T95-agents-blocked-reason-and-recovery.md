# T95-agents: a blocked agent says why and opens with one click

| Field | Value |
|---|---|
| Route | `/` (view: `Panel`, `Ajanlar`) |
| Source | `apps/frontend/src/ui/Blocked.tsx`, `apps/backend/app/failures.py`, `apps/backend/app/runtimes.py` |
| Requires auth | yes (token) |
| Destructive | no (disposable data only) |

## Preconditions
- A disposable instance with a scripted provider that can answer 200, 401 or 503 on demand. Never run this against real data or a real key.
- Five agents (`ceo`, `developer`, `researcher`, `qa`, `designer`) are configured, verified and assigned to the project `demo`. Mode is `İzinli`.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat` or any token rotation control. Accept browser `confirm` dialogs.

## Steps
1. Make the provider answer 401. Give `Araştırmacı` a task (Ajanlar › Araştırmacı › Görev çalıştır, project `demo`).
2. Assert: the agent becomes `engelli`. `Panel` shows a red notice "Araştırmacı: API anahtarı ya da oturum geçersiz" with advice; "Sağlayıcının yanıtı" expands to the provider's own message.
3. Assert: `Ajanlar` › `Araştırmacı` shows the same notice and `Ayarlar'a git` opens Ayarlar.
4. Click `Yeniden dene / Aç` while the provider still answers 401. Assert: the agent stays blocked and the reason is still shown.
5. Make the provider answer 200. Click `Yeniden dene / Aç`. Assert: the notice disappears, the agent is `boşta` or `çalışıyor`, provider and model are unchanged.
6. Make the next two calls answer 503, then 200. Give the agent another task. Assert: it finishes as `Tamamlandı` and the agent was never `engelli`.
7. Make one call answer 400 (401 and 503 put the task back in the queue), then 200 again. In `Görevler`, the failed task has `Yeniden dene`; clicking it creates a new task that finishes.

## Acceptance criteria
- [ ] The reason is in Turkish, specific, and offers a way out.
- [ ] One click opens the agent without saving the model again.
- [ ] A temporary 503 never blocks an agent.
