# T16-agents-permission-level: Destructive — `Yetki seviyesi` change (auto-save, no confirm) and restore

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view = `agents`, reached via sidebar **Ajanlar**) |
| Source | `apps/frontend/src/ui/Agents.tsx` (component `Detail`, select `Yetki seviyesi`) |
| Flow | Change permission level via the `Yetki seviyesi` select (persists immediately, no confirm), then restore |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (security-relevant mutation; MUST be restored) |
| Estimated steps | 26 |

## Preconditions
- App running at `http://localhost:8799` (`<devUrl>`).
- anonymous token holder: token comes from the `QA_TOKEN` environment variable. Never write a literal token anywhere.
- The runner uses its **own isolated browser context**; never share a browser with another runner.
- Target agent: seeded `Senaryo Yazarı` (expected seeded level S1, offline, no runtime). It is not used by any other Ajanlar task, so parallel runs do not collide. Before changing anything, record its current level as `originalLevel`; if it is not 1, use the observed value as `originalLevel`.
- **Restore rule:** whatever happens, the last action of this task (including on failure/abort) is to set `Senaryo Yazarı` back to `originalLevel` and confirm it after a reload. Record the final level in the run report.
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `Kaydet ve doğrula`, `Doğrula (gerçek çağrı)`, `Ortamı kaydet`, `Başlat`. Never change the level of any agent other than `Senaryo Yazarı`.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `target = "Senaryo Yazarı"`
- `originalLevel = 1` (verify at run time)
- `level2Label = "2 yazma (öneri olarak)"`, `level3Label = "3 çalıştırma"`, `level1Label = "1 okuma"`
- Mocked error body (TC-04): HTTP 500 `{"detail": "QA zorunlu hata"}`

## Steps

### TC-01: Happy path — raise level to 2 and verify persistence
1. Open `startUrl` in a fresh isolated context. Assert h1 `Ofis`. Click sidebar `Ajanlar` (exact name). Assert h1 `Ajanlar`.
2. Click the card `Senaryo Yazarı`. Assert: detail header shows `Senaryo Yazarı`, card meta reads `çevrimdışı · S1 · ayarlanmamış`, `Yetki seviyesi` = `1 okuma`.
3. Assert: `Yetki seviyesi` offers exactly 3 options: `1 okuma`, `2 yazma (öneri olarak)`, `3 çalıştırma` (no level 4), and helper text `yönetici (4) seviyesi asla verilmez` is visible.
4. Select `2 yazma (öneri olarak)`.
5. Assert network: exactly one `PUT /api/agents/<id>/permission` with body `{"level": 2}` returned 2xx; no confirmation dialog appeared.
6. Assert (within 5 s): select shows `2 yazma (öneri olarak)`; card meta reads `çevrimdışı · S2 · ayarlanmamış`.
7. Reload. Assert h1 `Ofis`. Click `Ajanlar`, click `Senaryo Yazarı`. Assert: level is still `2 yazma (öneri olarak)` and card shows `S2`.

### TC-02: Raise to 3 (execute) — no confirmation
1. Select `3 çalıştırma`.
2. Assert: `PUT .../permission` body `{"level": 3}` 2xx; card meta shows `S3`.
3. **Known defect KD-AG-05 — no confirmation for privilege escalation.** Expected behaviour: raising an agent to level 3 (execute) asks for confirmation before saving. Currently observed: it saves immediately on change with no dialog. Record as FAIL (known defect KD-AG-05, product/security). Do not block.

### TC-03: Restore — back to `originalLevel`
1. Select `1 okuma` (or the label for `originalLevel`).
2. Assert: `PUT .../permission` body `{"level": 1}` 2xx; card meta shows `S1`; select shows `1 okuma`.
3. Reload, click `Ajanlar`, click `Senaryo Yazarı`. Assert: level `1 okuma`, card `S1`.
4. Record "Senaryo Yazarı restored to S1" in the run report.

### TC-04: Button coverage — destructive select paths
| Control | Action taken | Expected result |
|---|---|---|
| `Yetki seviyesi` | open the dropdown, press `Escape` (cancel) | no request sent, level unchanged |
| `Yetki seviyesi` | choose the currently selected option again | no visible change; if a PUT is sent it returns 2xx and the level is unchanged |
| `Yetki seviyesi` | choose `2 yazma (öneri olarak)` (proceed) | PUT 2xx, card `S2` (TC-01) |
| `Yetki seviyesi` | choose `1 okuma` (restore) | PUT 2xx, card `S1` (TC-03) |

### TC-05: Negative & edge cases
- **Save failure (mocked).**
  1. Register a route for `PUT **/api/agents/*/permission` fulfilling 500 `{"detail": "QA zorunlu hata"}`. Confirm it is active; otherwise SKIP.
  2. Select `2 yazma (öneri olarak)`.
  3. Assert: an error box `⚠ QA zorunlu hata` appears in the `Görev çalıştır` card (the detail's shared error slot); the select reverts to / stays at `1 okuma` (it is bound to the stored level); the card still shows `S1`.
  4. Record that the error appears far from the control (in the task card) as a UX observation.
  5. Remove the route. Reload, reopen `Senaryo Yazarı`, assert level `1 okuma`.
- **Level 4 via DOM is impossible from the UI.** Assert the select has no `value="4"` option. Do not tamper with the DOM to send level 4.
- **Keyboard:** focus `Yetki seviyesi` with Tab and use arrow keys. Record whether arrow keys fire a PUT on each step without opening the list (browser-dependent; each fired PUT is a real save — if this happens, immediately restore to `originalLevel`).

## Assertions
- [ ] Only levels 1–3 are offered; helper text `yönetici (4) seviyesi asla verilmez` is visible.
- [ ] Changing the level sends `PUT /api/agents/<id>/permission` with the numeric level and no confirm.
- [ ] Card meta `S<n>` updates and persists across reload.
- [ ] KD-AG-05 recorded (no confirmation when raising to level 3).
- [ ] Mocked failure shows `⚠ QA zorunlu hata` and does not change the stored level.
- [ ] `Senaryo Yazarı` ends the task at `originalLevel` (verified after reload).
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the mocked 500.

## Screenshots required
- Detail of `Senaryo Yazarı` at S1 (before)
- Level 2 after reload
- Level 3 (no confirm dialog)
- Mocked error state
- Final restored state at S1

## Pass criteria
All TCs above pass (KD-AG-05 recorded as a known-defect FAIL, not a blocker) AND no unexpected console/network errors AND `Senaryo Yazarı` is back at `originalLevel`.
