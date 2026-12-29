# T09-dashboard-card-navigation: Stat cells and "yönet" chips open the right screens

| Field | Value |
|---|---|
| Route | `/` (no URL routing, view `dashboard`, reached through the sidebar button `Panel`) |
| Source | `apps/frontend/src/ui/Dashboard.tsx` |
| Flow | Click each stat cell and each `yönet` chip and check the destination view |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (read-only navigation) |
| Estimated steps | 20 |

## Preconditions
- App running at `http://localhost:8799/`.
- Token from the `QA_TOKEN` environment variable. Never write a literal token.
- The runner uses its **own isolated browser context**.
- SAFETY: on the destination screens, **do not click anything** except the sidebar `Panel` button to come back. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- Navigation map (source: `setView(...)` in `Dashboard.tsx`, titles from `i18n/tr.ts`):

| Trigger | Destination h1 | Destination subtitle | Sidebar button with `aria-current="page"` |
|---|---|---|---|
| stat `Toplam ajan` | `Ajanlar` | `Ajan rolleri, çalışma ortamları ve yetki seviyeleri` | `Ajanlar` |
| stat `Aktif ajan` | `Ofis` | `Ajanlarınızın canlı çalışma görünümü; görevi buradaki sohbetten yazın` | `Ofis` |
| stat `Çalışan görev` | `Görevler` | `Görev kuyruğu, ilerleme ve sonuçlar` | `Görevler` |
| stat `Tamamlanan görev` | `Görevler` | `Görev kuyruğu, ilerleme ve sonuçlar` | `Görevler` |
| stat `Bekleyen onay` | `Onaylar` | `Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler` | `Onaylar` |
| stat `Bağlı sunucu` | `Sunucular` | `SSH ve VPS bağlantıları` | `Sunucular` |
| `yönet` in panel `Ajanlar` | `Ajanlar` | as above | `Ajanlar` |
| `yönet` in panel `Sunucular` | `Sunucular` | as above | `Sunucular` |

## Steps

### TC-01: Happy path: each stat cell opens its screen
For each of the 6 stat rows in the navigation map:
1. Click sidebar `Panel` (exact-name role locator). Assert: h1 is `Panel`.
2. Click the `button.stat` whose `.label` text equals the trigger label. Locate it by label text, not by index.
3. Assert: within 1 s, h1 equals the destination h1, the `.sub` subtitle equals the destination subtitle, and the matching sidebar button has `aria-current="page"`. The `Panel` sidebar button no longer has `aria-current`.
4. Assert: the URL is still `http://localhost:8799/` (no hash, no path change, because there is no URL routing).
5. Take a screenshot of the destination.

### TC-02: Happy path: "yönet" chips
1. Click `Panel`. In the `section.panel` whose h3 is `Ajanlar`, click the chip button `yönet`. Assert: h1 is `Ajanlar`.
2. Click `Panel`. In the `section.panel` whose h3 is `Sunucular`, click the chip button `yönet`. Assert: h1 is `Sunucular`.
3. Assert: both `yönet` chips show `cursor: pointer`, and are reachable with Tab and activatable with Enter (repeat step 1 using the keyboard: focus the chip, press Enter, assert h1 is `Ajanlar`).

### TC-03: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Toplam ajan` | click | h1 `Ajanlar` |
| `Aktif ajan` | click | h1 `Ofis` |
| `Çalışan görev` | click | h1 `Görevler` |
| `Tamamlanan görev` | click | h1 `Görevler` |
| `Bekleyen onay` | click | h1 `Onaylar` |
| `Bağlı sunucu` | click | h1 `Sunucular` |
| `yönet` (Ajanlar panel) | click | h1 `Ajanlar` |
| `yönet` (Sunucular panel) | click | h1 `Sunucular` |
| any stat cell | keyboard Tab to focus, then press Space | same destination as a click; a visible `:focus-visible` outline (2px accent) is drawn before activation |

### TC-04: Negative & edge cases
- Rapid double click on `Çalışan görev`. Assert: it ends on `Görevler`, with one view and no error.
- Click `Panel`, then click `Aktif ajan`. Assert: h1 `Ofis`, and no `aside.agent-panel` is open (stat navigation does not select an agent).
- After any navigation, reload. Assert: it lands on `Ofis` (the store default), not on the last view.
- View drift guard: if at any assertion h1 is a view that was not just triggered, retry the step once after clicking `Panel`. Report the drift as a finding if it happens twice in a row in this isolated context.
- Mobile width 390×844: open the menu with `Menüyü aç`, click `Panel`, click `Bekleyen onay`. Assert: h1 `Onaylar`, and the off-canvas sidebar is closed (the `.sidebar` has no `open` class).

## Assertions
- [ ] All 8 triggers land on the mapped h1 and subtitle.
- [ ] `aria-current="page"` moves to the matching sidebar button.
- [ ] The URL never changes.
- [ ] Keyboard activation works for stat cells and chips.
- [ ] A reload lands on `Ofis`.
- [ ] No console errors at any step.
- [ ] No failed network requests (4xx/5xx), on Panel or on the destinations.

## Screenshots required
- Panel initial load
- Each destination screen (6 distinct: Ajanlar, Ofis, Görevler, Onaylar, Sunucular, plus Görevler reached from `Tamamlanan görev`)
- Mobile `Onaylar` after navigation

## Pass criteria
All TCs above pass AND no unexpected console/network errors.
