# T55-integrations-render-tabs-search: Integrations view: render, hero stats, category tabs and live search

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `integrations`) |
| Source | `apps/frontend/src/ui/Integrations.tsx` |
| Flow | Open Entegrasyonlar from the sidebar, see 16 cards and the hero stats, filter by category tab, live-search by name/description (AND with the tab) |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (read-only; the only stubs are GET delays/errors) |
| Estimated steps | 34 |

## Preconditions
- App running at `<devUrl>` (default `http://localhost:8799`).
- Token gate: open `<devUrl>/#token=${QA_TOKEN}`. The token comes from the `QA_TOKEN` environment variable; never write a literal token. The app lands on **Ofis**. Reach this view by clicking `getByRole('button', { name: 'Entegrasyonlar', exact: true })` inside `nav[aria-label='Ana menü']`. The URL stays `<devUrl>/`. A reload returns to Ofis, so after any reload click `Entegrasyonlar` again.
- The runner uses its own isolated browser context (Chromium). Before each TC, check that the topbar `h1` reads `Entegrasyonlar`.
- Baseline data: `GET /api/integrations` returns 16 integrations. Record `baseConnected` = the number of cards whose chip is not `Bağla` (expected `0` on a clean install). The literal counts below assume `baseConnected = 0`. If it is not 0, replace `0` with `baseConnected` in the count assertions and skip TC-03 step 2's "0 cards" check.
- `GET /api/integration-actions` returns `[]` (no actions panel).
- **Safety:** this task makes no writes. Never click `Kaydet`, `Kaydet ve test et`, `Bağlantıyı kaldır`, `Kilitle (token'ı unut)`, `Agent Space'i kapat` or token rotation.

## Test data
- Card locator: `cardByLabel(L) = page.locator('main button.integ-card').filter({ has: page.locator('b', { hasText: new RegExp('^' + escapeRe(L) + '$') }) })`
- Tab locator: `tab(T) = page.locator('.tabs button', { hasText: T })`
- Search box: `search = page.getByRole('textbox', { name: 'Entegrasyon ara' })`
- Card label sets:
  - `all16 = [Slack, Discord, Microsoft Teams, Telegram, ntfy (anlık bildirim), E-posta (SMTP), GitHub, GitLab, Linear, Jira, Notion, Tavily web araması, Brave Search, Web sayfası okuyucu, Giden webhook, Gelen webhook (görev tetikleyici)]` (API order)
  - `messaging = [Slack, Discord, Microsoft Teams, Telegram, ntfy (anlık bildirim), E-posta (SMTP)]`
  - `dev = [GitHub, GitLab, Linear, Jira]`
  - `knowledge = [Notion]`
  - `searchCat = [Tavily web araması, Brave Search, Web sayfası okuyucu]`
  - `automation = [Giden webhook, Gelen webhook (görev tetikleyici)]`
- Search queries and the label sets they return:
  - `"slack"` → `[Slack]`
  - `"GITHUB"` → `[GitHub]`
  - `"TELEGRAM"` → `[Telegram]`
  - `"arama"` → `[Tavily web araması, Brave Search]`
  - `"webhook"` → `[Slack, Discord, Microsoft Teams, Giden webhook, Gelen webhook (görev tetikleyici)]` (match in the description)
  - `"e-posta"` → `[E-posta (SMTP)]`
  - `noMatch = "zzzz"` → `[]`
  - `leadingSpaces = "  slack"` → expected `[Slack]`, observed `[]` (known defect)
  - `turkishI = "gİthub"` (U+0130 LATIN CAPITAL LETTER I WITH DOT ABOVE) → expected `[GitHub]`, observed `[]` (known defect)
  - Geliştirme tab + `"issue"` → `[GitHub, GitLab, Linear, Jira]`
  - `htmlProbe = "<img src=x onerror=alert(1)>"` → `[]`, no dialog fires
  - `regexProbe = ".*"` → `[]` (literal substring match, not regex)

## Steps

### TC-01: Happy path: open the view and check the initial render
1. Open `<devUrl>/#token=${QA_TOKEN}`. Assert: Ofis is shown.
2. Click the **`Entegrasyonlar`** sidebar button. Assert: topbar `h1` = `Entegrasyonlar` and the subtitle reads `Slack, GitHub, Notion, Telegram, web araması ve daha fazlası: ajanlarınıza yeni yetenekler`. The URL is still `<devUrl>/` (no hash/path change apart from the token fragment handling).
3. Assert: `p.intro` starts with `Ajanlarınızı kullandığınız servislere bağlayın:` and contains `dışarıya bir şey gönderen işlemler varsayılan olarak sizin onayınızı bekler.`
4. Assert the hero stats (`.integ-hero > div`):
   - div 1 `.big` text = `0/16`, caption `bağlı entegrasyon`
   - div 2 `.big` text = `0`, caption `onay bekleyen işlem`
   - div 3 `.big` text = `0`, caption `çalışan işlem (son 100)`
   - div 4 holds the search input with placeholder `Ara: slack, github, arama…` and an empty value.
5. Assert: there are exactly 7 tab buttons in `.tabs`, in this order: `Tümü`, `Bağlı (0)`, `Mesajlaşma ve bildirim`, `Geliştirme`, `Bilgi ve proje yönetimi`, `Web ve arama`, `Otomasyon`. Only `Tümü` has class `on`.
6. Assert: exactly 16 `main button.integ-card`, with `<b>` labels equal to `all16` in order. No `.integ-card.skeleton` remains.
7. Assert: every card has chip text `Bağla`, has no class `is-on`, and its footer has no `ajan erişimi` and no `önce` text.
8. Assert the card footers: GitHub `4 yetenek`, Notion `3 yetenek`, GitLab/Linear/Jira `2 yetenek`, Slack `1 yetenek`, Gelen webhook (görev tetikleyici) `Gelen istek → orkestratör`.
9. Assert the category subtitles (`.muted.small` under `<b>`): Slack `Mesajlaşma ve bildirim`, GitHub `Geliştirme`, Notion `Bilgi ve proje yönetimi`, Brave Search `Web ve arama`, Giden webhook `Otomasyon`.
10. Assert the logo initials (`.integ-logo`): Slack `S`, Microsoft Teams `MT`, E-posta (SMTP) `ES`, ntfy (anlık bildirim) `NA`, Gelen webhook (görev tetikleyici) `GW`, Web sayfası okuyucu `WS`.
11. Assert: there is no `section.panel` with `h3` `Entegrasyon işlemleri`, and no `⚠` error box.
12. Assert: the network log has `GET /api/integrations`, `GET /api/projects` and `GET /api/integration-actions`, all `200`. No non-GET request goes to `/api/integrations*`.
13. Screenshot: initial load.

### TC-02: Category tabs
For each row, click the tab and assert the visible card labels (order kept) and that only the clicked tab has class `on`:

| Tab clicked | Visible card labels | Count |
|---|---|---|
| `Mesajlaşma ve bildirim` | `messaging` | 6 |
| `Geliştirme` | `dev` | 4 |
| `Bilgi ve proje yönetimi` | `knowledge` | 1 |
| `Web ve arama` | `searchCat` | 3 |
| `Otomasyon` | `automation` | 2 |
| `Bağlı (0)` | none | 0 |
| `Tümü` | `all16` | 16 |

1. After `Bağlı (0)`: the grid `.integ-grid` is present and empty, and the hero still reads `0/16`.
2. Keyboard: focus `Geliştirme` with Tab and press Enter. Assert it becomes `on` and 4 cards show (native button activation).
3. Screenshot: the `Geliştirme` tab active.

### TC-03: Live search (case-insensitive, AND with the tab)
1. With `Tümü` active, for each query in `Test data` (slack, GITHUB, TELEGRAM, arama, webhook, e-posta, zzzz): `search.fill(q)` and assert the visible labels equal the listed set. Filtering is live, so assert without pressing Enter and with no new network request.
2. `search.fill('zzzz')`. Assert: 0 cards, and the hero stays `0/16` (the hero counts the whole list, not the filtered one).
3. `search.fill('')`. Assert: 16 cards are back.
4. Click `Geliştirme`, then `search.fill('issue')`. Assert: `[GitHub, GitLab, Linear, Jira]`.
5. With `issue` still typed, click `Bilgi ve proje yönetimi`. Assert: the query stays `issue` in the box, and the visible set is the Notion card only if its description contains `issue`, otherwise empty. Record which one.
6. Click `Tümü` with the query `slack`. Assert: `[Slack]`. The query persists across tab switches.
7. Type `slack` one character at a time (`pressSequentially`). Assert: after `s` the set has ≥ 1 card, and after the full word it is `[Slack]`.
8. `search.fill(htmlProbe)`. Assert: 0 cards, no dialog, no new `img` element in `main`.
9. `search.fill(regexProbe)`. Assert: 0 cards (substring match, not regex).
10. `search.fill('')`. Screenshot: search result for `webhook`.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Entegrasyonlar` (sidebar) | click | view renders, `h1` `Entegrasyonlar` |
| `Tümü` | click | 16 cards, `Tümü.on` |
| `Bağlı (0)` | click | 0 cards, no empty-state text (known defect, TC-06) |
| each category tab (×5) | click | the card set from TC-02 |
| any card | click | opens the editor (covered in T56). Here only assert that `[role=dialog]` appears, then press Escape |

### TC-05: Negative and edge cases (GET stubs only)
1. **Loading state.** Install `page.route('**/api/integrations', r => r.request().method() === 'GET' ? setTimeout(() => r.fallback(), 2000) : r.fallback())`. Reload, then open Entegrasyonlar. Within the delay, assert: the hero div 1 reads `0/–`, 6 `.integ-card.skeleton` placeholders render, and the tabs show only `Tümü` and `Bağlı (0)` (no category tabs yet). After the delay: 16 real cards and 0 skeletons. Remove the route.
2. **Load error.** Install a route that fulfills `GET /api/integrations` with status `500`, JSON `{"detail":"QA: liste yüklenemedi"}`. Reload, open the view. Assert: an error box with text `⚠ QA: liste yüklenemedi` is visible and no real card renders. Record whether the 6 skeletons stay on screen next to the error. If they do, mark **FAIL: observation (skeletons persist after load error)**. Remove the route.
3. **Reload returns to Office.** Reload the page. Assert: Ofis is shown, not Entegrasyonlar. Click `Entegrasyonlar`. Assert: the search box is empty and `Tümü` is active again (state does not persist).
4. **Narrow viewport.** `setViewportSize({ width: 390, height: 844 })`. Assert: the cards stay inside the viewport (`document.documentElement.scrollWidth <= 390`), the search box is reachable, and the tabs wrap or scroll without overlapping. Restore the viewport.

### TC-06: Known defects (report, not blocking)
- **Search is not trimmed.** `search.fill('  slack')`. Expected `[Slack]`. Observed: 0 cards. Mark **FAIL: known defect (untrimmed search query)**.
- **Non-Turkish-locale lowercase.** `search.fill('gİthub')`. Expected `[GitHub]` for a Turkish UI. Observed: 0 cards, because `toLowerCase()` turns `İ` into `i̇` (i + U+0307). Also try `GİTHUB`: it also returns 0. Mark **FAIL: known defect (search not using toLocaleLowerCase('tr'))**.
- **No empty state.** With `zzzz` typed, and separately on the `Bağlı (0)` tab, assert: `.integ-grid` has no child and no text such as `Sonuç yok` / `Henüz bağlı entegrasyon yok` exists. Expected: an explanatory empty-state message. Mark **FAIL: known defect (no empty state)**. Screenshot both.
- **Tabs have no ARIA state.** Assert: the `.tabs` container has no `role="tablist"`, the buttons have no `role="tab"` and no `aria-selected`/`aria-pressed`, and the active state is only class `on`. Mark **FAIL: known defect (tabs without role/aria state)**.

## Assertions
- [ ] Hero shows `0/16` `bağlı entegrasyon`, `0` `onay bekleyen işlem`, `0` `çalışan işlem (son 100)`, and `0/–` while loading.
- [ ] 16 cards in API order, each with chip `Bağla`, correct footer (`<n> yetenek` / `Gelen istek → orkestratör`), category subtitle and initials.
- [ ] Seven tabs in order. Each filters to the documented set. `on` moves to the clicked tab.
- [ ] Search is a live, case-insensitive substring match on label+desc, ANDed with the tab, and kept across tab switches.
- [ ] The `Entegrasyon işlemleri` panel is absent when there are no actions.
- [ ] Known defects recorded: untrimmed query, Turkish `İ`, no empty state, tabs without ARIA.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the stubbed 500 in TC-05.2.
- [ ] No non-GET request to `/api/integrations*` or `/api/integration-actions*`.

## Screenshots required
- Page initial load (Tümü, 16 cards, hero)
- `Geliştirme` tab active
- Search `webhook` result
- Empty grid for `zzzz` and for `Bağlı (0)`
- Loading skeletons (TC-05.1) and load error (TC-05.2)

## Pass criteria
All functional TCs (TC-01 to TC-05) pass AND no unexpected console/network errors. TC-06 known defects are reported, not blocking.
