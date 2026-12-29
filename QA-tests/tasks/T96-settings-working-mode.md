# T96-settings: permission mode, full auto and the guard list

| Field | Value |
|---|---|
| Route | `/` (view: Ayarlar, Ofis, Onaylar) |
| Source | `apps/frontend/src/ui/Autonomy.tsx`, `apps/backend/app/autonomy.py` |
| Requires auth | yes (token) |
| Destructive | no (disposable data only) |

## Preconditions
- A disposable instance with a scripted provider that can answer 200, 401 or 503 on demand. Never run this against real data or a real key.
- Five agents (`ceo`, `developer`, `researcher`, `qa`, `designer`) are configured, verified and assigned to the project `demo`. Mode is `İzinli`.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat` or any token rotation control. Accept browser `confirm` dialogs.

## Steps
1. Open `Ayarlar`. Assert: `Çalışma modu` has `İzinli` checked, four guards are checked, the topbar chip reads `İzinli`.
2. In `Ofis`, send `demo projesinde hesap makinesi yaz`. Assert: a plan with a confirm button appears and nothing runs until it is pressed. Do not press it.
3. In `Ayarlar`, choose `Tam otomatik` and accept the dialog. Assert: the chip reads `Tam otomatik` in the accent colour, also after a reload.
4. In `Ofis`, send the same text. Assert: without another click the orchestrator runs, two subtasks appear, all finish, and the chat shows one combined answer ("Hepsi hazır. …"). `Onaylar` has no file change waiting.
5. Give `Araştırmacı` the task `build klasorunu sil`. Assert: `rm -rf build` waits in `Onaylar`; reject it; the badge goes down.
6. Clear and set one guard; reload; assert the last value was kept. Switch back to `İzinli`.

## Acceptance criteria
- [ ] `İzinli` is the default and never starts work by itself.
- [ ] Full auto runs chat → task → agents → combined result with no approval.
- [ ] Deletion still asks in full auto while its guard is on.
