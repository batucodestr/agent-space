# T14-agents-create-agent: Create a throwaway agent with the "Yeni ajan" form

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view = `agents`, reached via sidebar **Ajanlar**) |
| Source | `apps/frontend/src/ui/Agents.tsx` (component `NewAgent`) |
| Flow | Create a new agent: `+ Yeni ajan oluştur`, fill Ad/Rol/Departman/Talimatlar, `Oluştur`; new agent appears, is auto-selected, S1, offline |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (but **leaves data behind**: there is no delete-agent UI) |
| Estimated steps | 24 |

## Preconditions
- App running at `http://localhost:8799` (`<devUrl>`).
- anonymous token holder: token comes from the `QA_TOKEN` environment variable. Never write a literal token anywhere.
- The runner uses its **own isolated browser context**; never share a browser with another runner (a parallel `#token=` open reloads shared tabs back to Ofis).
- Seed data: the 14 seeded agents exist.
- **Data left behind:** this is the only task allowed to create an agent. It creates exactly ONE agent named `QA Geçici Ajan <timestamp>`. The agent cannot be deleted from the UI; record its name and id in the run report so it can be cleaned up out of band. Do not re-run TC-01 within the same run; do not create any additional agent.
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control. Never click `Kaydet ve doğrula`, `Doğrula (gerçek çağrı)`, `Ortamı kaydet`, `Başlat`. Do not change `Yetki seviyesi` of the new agent.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `timestamp = <UTC time of the run, format YYYYMMDD-HHMMSS>` (generated once at run start)
- `name = "QA Geçici Ajan <timestamp>"` (e.g. `QA Geçici Ajan 20261223-101500`)
- `role = "QA Geçici Rol"`
- `department = "qa"` (option label `Kalite (QA)`)
- `instr = "QA otomasyonu tarafından oluşturuldu; silinebilir."`
- Mocked error body (TC-03 only): `{"detail": "QA zorunlu hata"}` with HTTP 500

## Steps

### TC-01: Happy path — create a throwaway agent (LEAVES DATA BEHIND)
1. Open `startUrl` in a fresh isolated context. Assert h1 `Ofis`.
2. Click sidebar button with exact name `Ajanlar`. Assert h1 `Ajanlar`.
3. Record the current number of agent cards as `countBefore`.
4. Click **`+ Yeni ajan oluştur`**.
5. Assert: a card titled `Yeni ajan` replaces the button and contains: textbox `Ajan adı` (placeholder `Ad (ör. Mobil Geliştirici)`), textbox `Rol` (placeholder `Rol (isteğe bağlı)`), select `Departman` showing `Yazılım`, textarea `Talimatlar` (placeholder `Bu ajan ne yapar, nelere dikkat eder? (isteğe bağlı)`), help text `Yeni ajan 1. seviye (yalnızca okuma) yetkisiyle başlar ve çevrimdışıdır; runtime'ı ayarlanınca çalışır.`, button `Oluştur` (disabled) and button `Vazgeç` (enabled).
6. If any field is not empty (draft left over, see KD-AG-02), clear it first.
7. Fill:
   - `Ajan adı` -> `name`
   - `Rol` -> `role`
   - `Departman` -> select option `Kalite (QA)`
   - `Talimatlar` -> `instr`
8. Assert: `Oluştur` is enabled.
9. Click **`Oluştur`**.
10. Assert network: exactly one `POST /api/agents` with JSON body `{name: <name>, role: "QA Geçici Rol", department: "qa", system_instructions: <instr>}` returned 2xx. Record the returned `id` as `newId`.
11. Assert: the `Yeni ajan` form closes and the `+ Yeni ajan oluştur` button is back.
12. Assert (within 5 s): a card with text `<name>` appears in the list; card count is `countBefore + 1`; its meta line reads `çevrimdışı · S1 · ayarlanmamış`.
13. Assert: the new card has border `var(--accent-border)` (auto-selected) and the detail header shows `<name>` and `● çevrimdışı`.
14. Assert in the detail: `Yetki seviyesi` = `1 okuma`; AI status `Bu ajan için sağlayıcı seçilmedi: ajan çevrimdışı kalır.`; runtime status `ayarlanmamış: ajan çevrimdışı kalır`; `Sistem istemi` textarea contains `instr`.
15. Assert in `Görev çalıştır`: select `Proje` shows `Atanmış proje yok`, warning `önce bu ajanı bir projeye atayın (Projeler ekranı)` is visible, and `Başlat` is disabled.
16. Assert: `Görevler` shows `Henüz görev yok.`
17. Click **`+ Yeni ajan oluştur`** again. Assert: all fields are reset (`Ajan adı`, `Rol`, `Talimatlar` empty; `Departman` = `Yazılım`) — successful create resets the draft. Click `Vazgeç`.
18. Persistence: reload the page. Assert h1 `Ofis`. Click `Ajanlar`. Assert: the card `<name>` is still present with `S1 · ayarlanmamış`.
19. Screenshot: final state with the new agent selected.
20. Write `name` and `newId` into the run report under "Data left behind".

### TC-02: Optional fields — role fallback (verified from the request, no extra agent)
- Not executed as a second create (only one throwaway agent per run). Source rule recorded for reviewers: when `Rol` is empty the request sends `role = name.trim()`. Leading/trailing spaces in `Ajan adı` and `Rol` are trimmed before POST. Verify the trimming part on the TC-01 request body: `name` has no surrounding whitespace.

### TC-03: Create failure renders the error slot (mocked, no data created)
1. Register a network route for `POST **/api/agents` that fulfils status 500 with body `{"detail": "QA zorunlu hata"}`. Confirm the handler is active before continuing; if the runner cannot intercept requests, SKIP this TC (never let it reach the server).
2. Click `+ Yeni ajan oluştur`, fill `Ajan adı` = `QA Mock Ajan <timestamp>`, click `Oluştur`.
3. Assert: an error box `⚠ QA zorunlu hata` is shown below the buttons inside the `Yeni ajan` card; the form stays open with the typed name intact; no new card appears.
4. Remove the route. Clear `Ajan adı`. Click `Vazgeç`.
5. Assert: card count is still `countBefore + 1` (only the TC-01 agent).

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `+ Yeni ajan oluştur` | click | inline `Yeni ajan` form replaces the button |
| `Oluştur` (empty name) | inspect | disabled |
| `Oluştur` (valid data) | click | POST 2xx, form closes and resets, new agent selected |
| `Vazgeç` | click | form closes (draft behaviour covered in T15) |

### TC-05: Negative & edge cases
- Double-click guard: not tested (would risk a second agent). Record as not covered.
- A 401 from `POST /api/agents` clears the token and reloads to the TokenGate (source behaviour); not executed.

## Assertions
- [ ] `Yeni ajan` form shows all four fields, help text, `Oluştur` disabled, `Vazgeç` enabled.
- [ ] `POST /api/agents` body matches the test data (trimmed name, department `qa`).
- [ ] Form closes and resets after a successful create.
- [ ] New card `QA Geçici Ajan <timestamp>` appears with `çevrimdışı · S1 · ayarlanmamış` and is auto-selected.
- [ ] New agent detail: `1 okuma`, no provider, `Atanmış proje yok`, `Henüz görev yok.`
- [ ] New agent survives a reload.
- [ ] Mocked 500 shows `⚠ QA zorunlu hata` inside the form.
- [ ] Name and id of the leftover agent recorded in the run report.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the mocked 500 in TC-03.

## Screenshots required
- Ajanlar initial load
- `Yeni ajan` form filled, before `Oluştur`
- New agent selected after create
- Mocked error state `⚠ QA zorunlu hata`

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND exactly one throwaway agent was created and recorded.
