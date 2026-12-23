# T02-office-agent-panel: Select an agent, inspect AgentPanel, validate its inputs, close it

| Field | Value |
|---|---|
| Route | `/` (view `office`, no URL routing) |
| Source | `apps/frontend/src/ui/AgentPanel.tsx` (opened from `apps/frontend/src/office/PixelOffice.tsx`) |
| Flow | Select an agent by clicking its character, which opens AgentPanel; inspect its sections; close it with Kapat or by clicking empty canvas |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token).
- Token holder (role `anonymous`). The runner uses its **own isolated browser context** (viewport 1440x900).
- Seed state: project `hesapmakinesi` has `ceo` as a member; `content_qa` belongs to no project; all agents offline, runtime `ayarlanmamış`; `ceo` has ≥ 1 task (seed: 1 cancelled task `hesapmakinesi klasörüne python ile basit bir hesap makinesi`).
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, or anything paid or external. This task is **read-only**: it never clicks `Görevi kuyruğa ekle` or the panel's `Gönder` (T03 covers those).

## Test data
- How to click an agent (canvas only, mouse only): read `const hits = canvas.__hits` on the main office canvas, `const r = canvas.getBoundingClientRect()`, `const k = r.width / canvas.width`. For the hit `h` with the wanted `id`, click the client point `(r.left + h.x*k, r.top + (h.y-10)*k)`.
- Empty-canvas point: an art-pixel point inside the canvas whose distance to every hit `(x, y-10)` is > 30 art px. Convert it the same way.
- `agentWithProject = "ceo"` → panel label `Ajan CEO / Orkestratör`, textarea placeholder `CEO / Orkestratör için görev…`
- `agentWithoutProject = "content_qa"` → panel label `Ajan İçerik Kalite Kontrol`
- `validPrompt = "README dosyasını özetle"`, `whitespacePrompt = "   "`, `emptyValue = ""`
- `validMessage = "test"`, `whitespaceMessage = "   "`

## Steps

### TC-01: Happy path: open the CEO panel and read it
1. Open the start URL. Assert: `h1` is `Ofis`.
2. Hover the `ceo` point. Assert: the canvas cursor style is `pointer`. Hover the empty-canvas point. Assert: the cursor is `grab`.
3. Click the `ceo` point.
4. Assert: `getByRole('complementary', { name: 'Ajan CEO / Orkestratör' })` is visible; the `div.tag` for CEO / Orkestratör has class `sel`.
5. Assert: the header shows h3 `CEO / Orkestratör`, the line `Yönetim · <role id>`, and a status chip `çevrimdışı` (no ` · onay bekliyor` suffix).
6. Assert: h4 headings appear in this order: `Genel bakış`, `Atanan görevler`, `Kayıtlar`, `Eylemler`.
7. Assert: `Genel bakış` lists `Mevcut görev`, `Yetki` with value matching `/^Seviye [0-4] \/ 4$/`, `Çalışma ortamı` with value `ayarlanmamış`, and `Yetenekler`.
8. Assert: `GET /api/projects` and (after ~250 ms) `GET /api/tasks?agent_id=ceo` return 200; the skeleton in `Atanan görevler` is replaced by at most 5 task rows. The seed row shows the status `cancelled`, the title `hesapmakinesi klasörüne python ile basit bir hesap makinesi`, and a line matching `/^\d+ araç çağrısı/`. The button `Tüm görevler` is absent (≤ 5 tasks).
9. Assert: `Kayıtlar` shows either event rows or `Bu oturumda bu ajandan olay yok.`.
10. Assert: `Eylemler` contains select `Proje` with option `hesapmakinesi` selected, a textarea with placeholder `CEO / Orkestratör için görev…`, a **disabled** `Görevi kuyruğa ekle`, an input with placeholder `Mesaj gönder`, a **disabled** `Gönder` inside the aside, and the button `Çalışma ortamı ve yetkiler…`.
11. Assert: while the panel is open, the zoom tools and region `Ofis sohbeti` are still visible and clickable (the panel is non-modal), and the office reflows to the left of the panel.

### TC-02: Form validation: `agent-panel-assign-task` and `agent-panel-message` (no submit)
Scope every locator to the aside `Ajan CEO / Orkestratör`. Two `Gönder` buttons exist on the page: the panel one and the chat one.

| Field | Value typed | Button checked | Expected state |
|---|---|---|---|
| textarea `CEO / Orkestratör için görev…` | `""` | `Görevi kuyruğa ekle` | disabled |
| textarea | `"   "` | `Görevi kuyruğa ekle` | disabled |
| textarea | `"README dosyasını özetle"` | `Görevi kuyruğa ekle` | enabled (do **not** click) |
| input `Mesaj gönder` | `""` | `Gönder` (aside) | disabled |
| input `Mesaj gönder` | `"   "` | `Gönder` (aside) | disabled; pressing Enter sends **no** `POST /api/messages` |
| input `Mesaj gönder` | `"test"` | `Gönder` (aside) | enabled (do **not** click, do **not** press Enter) |

After the table, clear both fields back to `""` and assert both buttons are disabled again. Assert: no `POST /api/tasks` or `POST /api/messages` request was made at any point.

### TC-03: Agent with no project (`content_qa`)
1. Click the `content_qa` point (switching straight from CEO without closing).
2. Assert: the aside is now `Ajan İçerik Kalite Kontrol`; the CEO tag lost `sel` and the content_qa tag has `sel`.
3. Assert: `Eylemler` shows `Henüz bir projeye atanmamış, bu yüzden görev alamaz. Projeler ekranından atayın.`; no `Proje` select, no task textarea and no `Görevi kuyruğa ekle` are present; the `Mesaj gönder` row is still present.

### TC-04: Closing the panel
| Action | Expected result |
|---|---|
| Click `getByRole('button', { name: 'Kapat' })` inside the aside | the aside is removed; no tag has class `sel` |
| Reopen CEO, then click the empty-canvas point (no drag) | the aside is removed |
| Reopen CEO, then drag on the canvas by +80 px horizontally | the aside **stays open** (a drag does not deselect) |
| Reopen CEO, then press `Escape` | **Expected: the aside closes. KNOWN DEFECT: currently the aside stays open.** Record it as fail-known-defect, then close with `Kapat`. |

### TC-05: Accessibility and keyboard checks (expected behaviour, currently failing)
Record each as **KNOWN DEFECT** if it fails. These count as expected failures and do not block the run.
- Keyboard selection: press Tab repeatedly from the page top through the office area. Expected: the office canvas (or each agent) is reachable by focus and has a role and an accessible name, so an agent can be opened with Enter or Space. **KNOWN DEFECT: the canvas has no tabindex, role or aria-label, so agents can only be selected with a mouse.**
- `Escape` closes AgentPanel and returns focus to the trigger. **KNOWN DEFECT** (see TC-04).
- The task textarea has an accessible name (label or aria-label). **KNOWN DEFECT: it has a placeholder only.**
- The `Mesaj gönder` input has an accessible name. **KNOWN DEFECT: it has a placeholder only.** `getByRole('textbox', { name: 'Mesaj gönder' })` may match only through the placeholder fallback; also check that `getByLabel('Mesaj gönder')` finds nothing, and record that.
- Passing checks (these must pass): the aside has role `complementary` and name `Ajan <agent name>`; `Kapat` has aria-label `Kapat`; select `Proje` has aria-label `Proje`.

### TC-06: Negative and edge cases
- Rapidly click `ceo`, `developer`, `ceo` within 300 ms. Assert: the final aside is `Ajan CEO / Orkestratör` and its `Atanan görevler` shows CEO's tasks, not the developer's (no stale data from a debounced request).
- Open the CEO panel, click `Çalışma ortamı ve yetkiler…`. Assert: `h1` becomes `Ajanlar`. Click sidebar `Ofis` (exact name). Assert: `h1` is `Ofis`.
- Reload with the CEO panel open. Assert: after the reload no aside is open (selection is not persisted).

## Assertions
- [ ] Clicking a hit point opens `complementary` `Ajan <name>` and marks that tag `sel`.
- [ ] Four sections in order; values as in TC-01.
- [ ] `Görevi kuyruğa ekle` and the aside `Gönder` follow the trimmed-non-empty rule; no mutating request is sent.
- [ ] `content_qa` shows the no-project message and no assign form.
- [ ] `Kapat` and empty-canvas click close the panel; drag does not.
- [ ] Known defects recorded: Escape does not close, no keyboard access to agents, unlabeled textarea and message input.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Office before selection
- AgentPanel for CEO / Orkestratör (full)
- Validation states: both buttons disabled with whitespace, enabled with valid text
- AgentPanel for İçerik Kalite Kontrol (no-project message)
- Panel still open after Escape (known defect evidence)

## Pass criteria
All TCs above pass (with TC-04 Escape row and TC-05 failures recorded as known defects) AND no unexpected console/network errors.
