# T19-tasks-render-and-navigation: Görevler view renders, defaults and form-state reset

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `tasks`) |
| Source | `apps/frontend/src/ui/Tasks.tsx` |
| Flow | Navigate Office -> Görevler, check intro, form defaults, board columns; form state resets after leaving the view |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 22 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: the runner opens `http://localhost:8799/#token=${QA_TOKEN}`, with the token taken from the `QA_TOKEN` environment variable. Never write a literal token into notes, logs or screenshots' file names.
- Each runner uses its **own isolated browser context** (no shared Playwright MCP tab). During analysis a shared browser switched this view to Onaylar without any action from the runner. Before every step that touches the page, re-assert the topbar `h1` reads `Görevler`. If it does not, record the interference and click `Görevler` again.
- ≥ 1 project registered (live: `hesapmakinesi`) with agents `ceo` and `developer` assigned.
- Agents are offline (no task will start running).
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token-rotation control.
- This task makes no changes. It does not click `Görevi kuyruğa ekle` or `İptal et`.

## Test data
- `entryUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `sidebarLocator = nav[aria-label='Ana menü'] >> role=button[name="Görevler" exact]`
- `expectedIntro = "Ajanlara verilen işlerin takip edildiği yer. Buradan elle görev açabilir ya da Ofis ekranındaki sohbete doğal dille yazabilirsiniz. Bir görevin başlaması için ajanın bir projeye atanmış ve çalışma ortamının doğrulanmış olması gerekir."`
- `draftTitle = "QA T19 taslak başlık"`
- `draftPrompt = "QA T19 taslak istem — gönderilmeyecek"`
- `draftAgent = "developer"` (option text `Yazılım Geliştirici`)

## Steps

### TC-01: Happy path — reach Görevler from Office
1. Open `entryUrl`.
2. Assert: the URL hash no longer contains `token=` (the app moves the token to sessionStorage and clears the fragment).
3. Assert: the Office view is shown (topbar `h1` is not `Görevler`).
4. Click the sidebar button `Görevler` using an exact-name role locator (`getByRole('button', { name: 'Görevler', exact: true })` inside `nav[aria-label='Ana menü']`). Do not use a loose `has-text` locator: one once landed on Onaylar.
5. Assert: topbar `h1` text is exactly `Görevler`.
6. Assert: the intro paragraph (`p.intro`) text equals `expectedIntro`.
7. Assert: network shows `GET /api/projects` 200 and `GET /api/tasks` 200 after the click.

### TC-02: `Yeni görev` card structure and defaults
1. Assert: a bold heading `Yeni görev` is visible.
2. Assert: `select[aria-label='Proje']` is visible. Its selected option text is the first project returned by `GET /api/projects` (live: `hesapmakinesi`).
3. Assert: `select[aria-label='Ajan']` is visible. It has exactly the options `CEO / Orkestratör` (value `ceo`) and `Yazılım Geliştirici` (value `developer`), in the order of the project's `agent_ids`. The selected value is the first one (live: `ceo`).
4. Assert: `input[placeholder='başlık (isteğe bağlı)']` is visible and empty.
5. Assert: `textarea[placeholder='Ajan ne yapsın?']` is visible and empty.
6. Assert: the button `Görevi kuyruğa ekle` is visible and **disabled**. Computed style: `cursor: not-allowed`, opacity about `0.45`.
7. Assert: the helper text `ajanın doğrulanmış çalışma ortamı olup boştayken başlar` is visible next to the button.
8. Assert: no warning hint `Bu projeye henüz ajan atanmamış (Projeler ekranından atayın).` is shown, because the default project has agents.
9. Assert: no error box (element starting with `⚠`) is shown under the form.

### TC-03: Board columns and counts
1. Assert: four column headers in this order: `Kuyrukta (n)`, `Çalışıyor (n)`, `Tamamlandı (n)`, `Başarısız / iptal (n)`.
2. For each column, count the task cards under the header. Assert: the count equals `n` in that header.
3. Cross-check against the `GET /api/tasks` response. `Kuyrukta` = count of `status == "queued"`, `Çalışıyor` = `running`, `Tamamlandı` = `done`, `Başarısız / iptal` = `failed` + `cancelled`.
4. Assert: an empty column shows only its header with `(0)` and no other copy. This is the current behaviour, not a defect.
5. Assert: `İptal et` buttons appear only on cards in `Kuyrukta` or `Çalışıyor`. There are none in `Tamamlandı` or `Başarısız / iptal`.
6. For each card, assert its left border is 3px solid in the status colour: queued `var(--text-2)`, running `var(--info)`, done `var(--ok)`, failed `var(--err)`, cancelled `var(--text-3)`.
7. Assert: each card meta line matches `<agent name> · oluşturan: <siz|agent id> · <N> araç çağrısı`, optionally followed by ` · ↳ <parent title>`.

### TC-04: Form state resets after leaving the view and returning
1. Select `draftAgent` in `select[aria-label='Ajan']`. Fill the title input with `draftTitle` and the prompt textarea with `draftPrompt`.
2. Assert: `Görevi kuyruğa ekle` is enabled. Do **not** click it.
3. Click the sidebar button `Ofis` (exact name). Assert: `h1` is not `Görevler`.
4. Click the sidebar button `Görevler` (exact name). Assert: `h1` is `Görevler`.
5. Assert: the title input and the prompt textarea are empty. The Ajan select is back to the first agent (`ceo`). `Görevi kuyruğa ekle` is disabled.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| Sidebar `Görevler` | click | `h1` = `Görevler`. `GET /api/projects` and `GET /api/tasks` are fired. |
| Sidebar `Ofis` | click | leaves the view. Returning remounts it with an empty form. |
| `Görevi kuyruğa ekle` | inspect only (disabled on load) | `disabled` attribute present, `cursor: not-allowed` |

### TC-06: Negative & edge cases
- Reload the page while on Görevler. Assert: the app returns to Office (no URL routing), and the token stays in sessionStorage, so no token prompt is shown.
- Open `http://localhost:8799/` in a fresh isolated context with no `#token=` fragment. Assert: the token gate is shown, and no `/api/tasks` request succeeds.
- **Console check (known issue):** analysis recorded `Failed to load resource: 404 for http://localhost:8799/src/store.ts`. This came from a dev-only import by another client on a shared browser. In an isolated context, assert this 404 does **not** appear. If it does, record it as a defect with the initiator stack.

## Assertions
- [ ] Topbar `h1` equals `Görevler` after the sidebar click.
- [ ] Intro paragraph text equals `expectedIntro`.
- [ ] `Yeni görev` card shows the Proje and Ajan selects, the title input, the prompt textarea and the `Görevi kuyruğa ekle` button.
- [ ] Proje defaults to the first project (`hesapmakinesi`). Ajan options are `CEO / Orkestratör`, `Yazılım Geliştirici`.
- [ ] `Görevi kuyruğa ekle` is disabled on load.
- [ ] 4 column headers are present, and the counts match the cards and the `/api/tasks` statuses.
- [ ] `İptal et` appears only on queued/running cards.
- [ ] Form fields are cleared after leaving and re-entering the view.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except where explicitly expected.

## Screenshots required
- Page initial load (Office, after the token is consumed)
- Görevler view initial render (full page)
- Form filled before navigating away (TC-04 step 2)
- Form after returning (TC-04 step 5)

## Pass criteria
All TCs above pass AND no unexpected console/network errors.
