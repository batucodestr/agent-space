# T13-agents-list-and-selection: Ajanlar view — agent list, empty state and selecting an agent

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view = `agents`, reached via sidebar **Ajanlar**) |
| Source | `apps/frontend/src/ui/Agents.tsx` |
| Flow | Navigate to Ajanlar; select an agent from the list; detail pane loads and card is highlighted |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 26 |

## Preconditions
- App running at `http://localhost:8799` (`<devUrl>`).
- anonymous token holder: the access token is read from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or reports.
- The runner uses its **own isolated browser context** (fresh context, empty `sessionStorage`). Never share a browser or tab with another runner: a second runner opening `#token=` triggers `hashchange` -> `location.reload()` in every tab of the shared context, and the view jumps back to Ofis.
- Seed data: the 14 seeded agents exist (list below). The list can hold more cards if T14 has run (throwaway `QA Geçici Ajan <timestamp>` agents); extra cards are not a failure.
- Seeded agents `CEO / Orkestratör` and `Yazılım Geliştirici` are assigned to project `hesapmakinesi`; `CEO / Orkestratör` has at least 1 task (status `cancelled`).
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control. Never click `Kaydet ve doğrula`, `Doğrula (gerçek çağrı)`, `Ortamı kaydet`, `Başlat`, `İptal et`, `Oluştur`. Do not change `Yetki seviyesi` in this task.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"` (substitute from the environment at run time)
- `seededAgents = ["CEO / Orkestratör", "Proje Yöneticisi", "Yazılım Geliştirici", "Kıdemli Geliştirici", "Araştırmacı", "Tasarımcı", "DevOps Mühendisi", "QA Mühendisi", "İçerik Araştırmacısı", "İçerik Stratejisti", "Senaryo Yazarı", "Görsel Yönetmen", "Medya Yapımcısı", "İçerik Kalite Kontrol"]`
- `agentA = "Yazılım Geliştirici"` (expected card meta `çevrimdışı · S2 · ayarlanmamış`)
- `agentB = "CEO / Orkestratör"` (expected card meta `çevrimdışı · S1 · ayarlanmamış`)
- Note: the S-levels are the seeded values; if another task left a level changed, record the observed value and flag it.

## Steps

### TC-01: Happy path — open the Ajanlar view
1. Open `startUrl` in a fresh isolated browser context.
2. Assert: the URL hash no longer contains `token=` (it is stripped via `replaceState`), and the page h1 is `Ofis`.
3. In navigation `Ana menü`, click the button with exact accessible name `Ajanlar` (`getByRole('button', { name: 'Ajanlar', exact: true })`).
4. Assert: h1 is `Ajanlar`; subtitle `Ajan rolleri, çalışma ortamları ve yetki seviyeleri` is visible.
5. Assert: intro paragraph starting `Ajanlar, görevleri yapan yapay zekâ çalışanlarınızdır.` is visible.
6. Assert: button `+ Yeni ajan oluştur` is visible at the top of the left column.
7. Assert: each name in `seededAgents` is visible as a card in the left column (≥ 14 cards in total).
8. Assert: each seeded card shows a status dot `●` and a meta line in the form `<status> · S<level> · <provider>`; with the seeded data every meta line reads `çevrimdışı · S<n> · ayarlanmamış`.
9. Assert: if no agent was preselected, the right pane shows exactly `Soldan bir ajan seçin.` (If the store already had a selection, the detail of that agent is shown instead; record which.)
10. Screenshot: initial load.

### TC-02: Select an agent — detail pane loads, card highlighted
1. Click the card for `agentA` (`Yazılım Geliştirici`).
2. Assert: the `agentA` card border colour equals the computed value of `var(--accent-border)`; every other card border equals `var(--border)`.
3. Assert: detail header shows bold `Yazılım Geliştirici` followed by `● çevrimdışı`.
4. Assert: header row shows label `Yetki seviyesi`, a select with accessible name `Yetki seviyesi` whose selected option is `2 yazma (öneri olarak)`, and helper text `yönetici (4) seviyesi asla verilmez`.
5. Assert: section `AI modeli (kendi sağlayıcı anahtarınızla)` is visible with status line `Bu ajan için sağlayıcı seçilmedi: ajan çevrimdışı kalır.`
6. Assert: section `Gelişmiş: özel çalışma ortamı (Ollama, LM Studio, CLI…)` is visible with status line `ayarlanmamış: ajan çevrimdışı kalır`.
7. Assert: section `Görev çalıştır` is visible; select `Proje` has `hesapmakinesi` selected.
8. Assert: heading `Görevler` is visible followed by `Henüz görev yok.`
9. Assert network: `GET /api/agents/developer/runtime`, `GET /api/runtimes`, `GET /api/projects`, `GET /api/tasks?agent_id=developer` each returned 200.
10. Screenshot: detail of `agentA`.

### TC-03: Switch selection to another agent
1. Click the card for `agentB` (`CEO / Orkestratör`).
2. Assert: `agentB` card border is `var(--accent-border)`; the `agentA` card border reverted to `var(--border)` (only one highlighted card).
3. Assert: detail header shows `CEO / Orkestratör` and `● çevrimdışı`; `Yetki seviyesi` shows `1 okuma`.
4. Assert: textarea `Sistem istemi` contains the CEO's system instructions (seed text `Breaks down instructions, delegates, tracks progress.` or its current value) — not the developer's text.
5. Assert: `Görevler` lists at least one row starting with `cancelled · hesapmakinesi klasörüne python ile basit bir hesap makinesi yaz` and ending `· 0 araç çağrısı`.
6. Click the card for `agentB` again. Assert: it stays selected (clicking a selected card does not deselect).

### TC-04: Button coverage (read-only)
| Button | Action taken | Expected result |
|---|---|---|
| Sidebar `Ajanlar` | click | h1 `Ajanlar`, agent list visible |
| Sidebar `Ofis` | click, then click `Ajanlar` again | view switches to `Ofis` and back; agent list re-renders |
| Agent card (any) | click | card highlighted, detail pane shows that agent |
| `+ Yeni ajan oluştur` | not clicked here (covered by T14/T15) | — |
| `AI sağlayıcısı ekle` (status banner) | not clicked (navigates away; out of scope) | — |

### TC-05: Negative & edge cases
- **Known defect KD-AG-01 — cards are not keyboard-reachable.**
  1. Click on the page body above the list, then press `Tab` repeatedly (up to 40 times) and record the focused element each time.
  2. Expected behaviour: each agent card receives keyboard focus (e.g. `role="button"` or `option`, `tabIndex=0`) and `Enter`/`Space` selects it.
  3. Currently observed: cards are plain `div`s with `onClick` only (no role, `tabIndex` -1); focus skips from `+ Yeni ajan oluştur` straight to controls in the detail pane or beyond, and no card can be selected by keyboard.
  4. Record as FAIL (known defect KD-AG-01, a11y). Report it to the GitHub issue tracker if not already filed. Do not block the rest of the task.
- **Reload loses the view.** Press browser reload. Assert: the app returns to h1 `Ofis` (view is not persisted) and no TokenGate is shown (token stays in `sessionStorage`). Click `Ajanlar` again. Assert: agent list renders. This is the documented current behaviour; note it but do not fail.
- **Accessible name of cards.** Using the accessibility tree, assert each card's text includes the agent name. Record that cards expose no role (part of KD-AG-01).

## Assertions
- [ ] h1 `Ajanlar` and subtitle `Ajan rolleri, çalışma ortamları ve yetki seviyeleri` render after clicking sidebar `Ajanlar`.
- [ ] All 14 seeded agent cards render with `<status> · S<level> · <provider>` meta lines.
- [ ] Empty detail shows `Soldan bir ajan seçin.` when nothing is selected.
- [ ] Exactly one card carries the `var(--accent-border)` border after a selection.
- [ ] Detail shows name, status, `Yetki seviyesi`, AI model, runtime, `Görev çalıştır` and `Görevler` sections.
- [ ] Switching agents updates the header, permission level, `Sistem istemi` and task list.
- [ ] KD-AG-01 result recorded (keyboard reachability of cards).
- [ ] Reload returns to `Ofis` without the TokenGate.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) at any step.

## Screenshots required
- Page initial load (Ajanlar, nothing selected)
- Detail of `Yazılım Geliştirici`
- Detail of `CEO / Orkestratör` with the task list
- Focus position at the end of the Tab sweep (KD-AG-01)

## Pass criteria
All TCs above pass (KD-AG-01 recorded as a known-defect FAIL, not a blocker) AND no unexpected console/network errors.
