# T97-agents: one model for many agents, provider marks

| Field | Value |
|---|---|
| Route | `/` (view: Ajanlar, Ayarlar, Kullanım ve Maliyet) |
| Source | `apps/frontend/src/ui/BulkAI.tsx`, `apps/frontend/src/ui/ProviderLogo.tsx` |
| Requires auth | yes (token) |
| Destructive | no (disposable data only) |

## Preconditions
- A disposable instance with a scripted provider that can answer 200, 401 or 503 on demand. Never run this against real data or a real key.
- Five agents (`ceo`, `developer`, `researcher`, `qa`, `designer`) are configured, verified and assigned to the project `demo`. Mode is `İzinli`.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat` or any token rotation control. Accept browser `confirm` dialogs.

## Steps
1. Open `Ajanlar` › `Modeli toplu uygula`. Assert: the save button is disabled until provider and model are chosen; providers without a key cannot be chosen.
2. Choose OpenAI and a model, `Seçtiklerim`, tick `Proje Yöneticisi` and `Kıdemli Geliştirici`, press `Kaydet ve doğrula (2 ajan)`. Assert: a row per agent reads `doğrulandı`; both cards in the list now show OpenAI and the model.
3. Make the provider answer 401 and repeat for `DevOps Mühendisi`. Assert: its row says why it failed; the two earlier agents are not listed and keep their model.
4. Assert: provider marks are visible in Ayarlar › AI Sağlayıcıları (OpenAI shows the letters `AI`), Ajanlar and Kullanım; no request leaves the app's own host.
5. Assert: the Agent Space logo is shown in the sidebar and the tab icon loads. At 390 px no screen scrolls sideways.

## Acceptance criteria
- [ ] Per-agent results; one failure does not stop or hide the others.
- [ ] The list is up to date without a reload.
- [ ] No logo is loaded from the internet.
