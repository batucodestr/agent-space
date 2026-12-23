# T07-dashboard-overview-live-stats: Panel renders and the six stat cells show live backend numbers

| Field | Value |
|---|---|
| Route | `/` (no URL routing, view `dashboard`, reached through the sidebar button `Panel`) |
| Source | `apps/frontend/src/ui/Dashboard.tsx` |
| Flow | Open Panel from the sidebar and check that all 6 stat cells show live numbers (skeletons first, then values) |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (read-only) |
| Estimated steps | 22 |

## Preconditions
- App running at `http://localhost:8799/`.
- Token holder: the access token comes from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or logs.
- The runner uses its **own isolated browser context** (new context, empty sessionStorage). Other runners drive other contexts at the same time.
- Seed data: at least 1 agent (14 seeded at analysis time). Counts can change while the test runs because other runners use the same backend, so always compare UI values against API responses fetched **at the same moment**, not against fixed numbers.
- SAFETY: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token rotation control, or `AI sağlayıcısı ekle`. This task makes no changes.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"` (substitute from the environment at runtime)
- `navButton = role=button, name="Panel", exact=true` inside `nav[aria-label="Ana menü"]`
- `expectedH1 = "Panel"`
- `expectedSubtitle = "Ajan, görev, onay ve sistem sağlığının özeti"`
- `introPrefix = "Şirketinizin anlık özeti:"`
- `statLabels = ["Toplam ajan", "Aktif ajan", "Çalışan görev", "Tamamlanan görev", "Bekleyen onay", "Bağlı sunucu"]` (this order, left to right, top to bottom)
- API cross-check sources (call with the same token, e.g. `Authorization` header as the app sends it, or read the responses the page itself fetched): `GET /api/tasks`, `GET /api/servers`, `GET /api/inbox`

## Steps

### TC-01: Happy path: open Panel and see live figures
1. Open `startUrl`. Assert: the token gate is passed, the URL hash is stripped (the address becomes `http://localhost:8799/`), and h1 is `Ofis`. A `net::ERR_ABORTED` on the initial navigate is expected because of the hash redirect. Ignore it.
2. Click the sidebar button `Panel` (exact-name role locator).
3. Assert: h1 is `Panel`, the subtitle under it is `Ajan, görev, onay ve sistem sağlığının özeti`, and the `Panel` nav button has `aria-current="page"`.
4. Assert: the intro paragraph starts with `Şirketinizin anlık özeti:` and contains `Tüm sayılar canlı backend verisidir.`
5. Assert: `.stat-grid` contains exactly 6 `button.stat` elements, and their `.label` texts equal `statLabels` in order.
6. Loading state: right after step 2 (before `/api/tasks` and `/api/servers` resolve, about 300 ms), `Çalışan görev`, `Tamamlanan görev` and `Bağlı sunucu` show a `.skeleton` placeholder instead of a `.value`. If the responses are too fast to see this, record "skeleton not observed (fast response)". That does not count as a failure.
7. Wait up to 5 s. Assert: every one of the 6 cells shows a `.value` that is a non-negative integer, and no `.skeleton` is left inside `.stat-grid`.
8. Before each of the following assertions, re-check that h1 is still `Panel`. If it is not (another runner's context leaked, or the view changed by itself), click `Panel` again and record that it happened.

### TC-02: Stat values match their sources
Fetch `GET /api/tasks`, `GET /api/servers` and `GET /api/inbox` in the same second as reading the UI. Count the agent rows in the `Ajanlar` panel (`section.panel` with h3 `Ajanlar`, `button.feed-item`).

| Cell | Value must equal | Hint must read |
|---|---|---|
| `Toplam ajan` | number of agent rows in the `Ajanlar` panel | `{n} çevrimdışı`, where n = rows whose status text starts with `çevrimdışı` |
| `Aktif ajan` | rows whose status text starts with `çalışıyor` | `{n} engelli`, where n = rows whose status text starts with `engelli` |
| `Çalışan görev` | tasks with `status == "running"` | `{n} kuyrukta`, where n = tasks with `status == "queued"` |
| `Tamamlanan görev` | tasks with `status == "done"` | `{n} başarısız/iptal`, where n = `failed` + `cancelled` tasks |
| `Bekleyen onay` | `commands.length + changes.length + (integrations?.length ?? 0)` from `/api/inbox` | `bekleyen yok` when the value is 0, else `sizi bekliyor` |
| `Bağlı sunucu` | servers with `status == "online"` | `{servers.length} tanımlı` |

If the backend data changes between the API call and the UI read (a new event arrives), repeat the read once. A mismatch that persists after 2 reads is a FAIL.

### TC-03: Panels are present with the correct headings
1. Assert: 4 `section.panel` elements with h3 texts `Son etkinlikler`, `Sistem sağlığı`, `Ajanlar`, `Sunucular`.
2. Assert: the `Ajanlar` panel header has a chip button `yönet`, and so does the `Sunucular` panel header.
3. Assert: each agent row has a coloured `●`, a bold name, and a grey status text from {`çevrimdışı`, `boşta`, `çalışıyor`, `engelli`, `bekliyor`}. When the agent has a current task, it is followed by ` · ` and at most 56 characters of the task.
4. Assert (when `/api/servers` returns `[]`): the `Sunucular` panel shows `Bağlı uzak sunucu yok. Sunucular ekranından (SSH/VPS) ekleyin.` When servers exist, each row shows a dot, a bold name, the host in monospace, and the status text or `bilinmiyor`.
5. Assert (when there are no agents): the `Ajanlar` panel shows `Henüz ajan yok.` (only applicable on an empty seed; otherwise record n/a).

### TC-04: Button coverage (read-only)
| Button | Action taken | Expected result |
|---|---|---|
| `AI sağlayıcısı ekle` (shell banner, `role=status`) | none, presence only | When shown, the banner text starts with `Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın`. Do not click it. |
| `Kilitle (token'ı unut)` | NEVER click | n/a |
| `Agent Space'i kapat` | NEVER click | n/a |

Navigation buttons on this view are covered in T09, and agent rows in T11.

### TC-05: Negative & edge cases
- Reload the page (F5) while on Panel. Assert: the app stays signed in (the token is kept in sessionStorage for this tab) and lands on `Ofis` (h1 `Ofis`), **not** on Panel. Click `Panel` again. Assert: h1 is `Panel` and the stat values render again.
- In a **fresh** isolated context, open `http://localhost:8799/` with no `#token=`. Assert: the token gate is shown (input with placeholder `Erişim token'ı`, button `Kilidi aç`) and no Panel content is reachable. Close that context without typing anything.
- Slow API: throttle `/api/tasks` with a route delay of 3 s in this context only. Click `Panel`. Assert: `Çalışan görev` and `Tamamlanan görev` show `.skeleton` and their hint is blank (a single space), and after the delay they show integers with hints. Remove the route afterwards.
- `/api/tasks` failure: in this context only, fulfil `/api/tasks` with HTTP 500. Click `Panel`. Assert: `Çalışan görev` and `Tamamlanan görev` show `0` (the source falls back to `[]`), hints show `0 kuyrukta` and `0 başarısız/iptal`, and the page does not crash. Remove the route afterwards.

## Assertions
- [ ] h1 is `Panel` and the subtitle is `Ajan, görev, onay ve sistem sağlığının özeti` after clicking nav `Panel`.
- [ ] 6 stat cells in the specified label order.
- [ ] Skeletons are replaced by integers within 5 s.
- [ ] Every value/hint pair matches its API source (TC-02 table).
- [ ] The 4 panels and both `yönet` chips are present.
- [ ] A reload returns to `Ofis`.
- [ ] No console errors at any step (the verbose `[DOM] Password field is not contained in a form` message is known and allowed).
- [ ] No failed network requests (4xx/5xx), except the routes this task stubs on purpose in TC-05 and the expected `ERR_ABORTED` on the initial hash navigation.

## Screenshots required
- Office after the token gate is passed (initial load)
- Panel while skeletons are visible (if caught)
- Panel fully loaded
- Panel with `/api/tasks` stubbed to 500
- Token gate in the fresh no-token context

## Pass criteria
All TCs above pass AND no unexpected console/network errors.
