# T85-diagnostics-open-and-read-checklist: Open Sistem Tanılama, auto-run and read the 14-check list

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `diagnostics`) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (export `Diagnostics`) |
| Flow | Navigate from Ofis via sidebar; auto-run on mount; read each check's name, status badge, detail and optional Öneri hint; responsive layout |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`.
- Open `http://localhost:8799/#token=${QA_TOKEN}`. The token comes from the `QA_TOKEN` environment variable. Never write a literal token into the task, the log or a screenshot name.
- Signed in through the token gate as `anonymous` (no user account). The app lands on the **Ofis** view.
- Each runner uses its own isolated browser context. A page reload returns to Ofis, so after any reload click the sidebar button again.
- **Safety:** never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control. The global onboarding banner button `AI sağlayıcısı ekle` is out of scope. Do not click it.
- `GET /api/diagnostics` is read-only, so the real endpoint may be called freely in this task.
- **Machine-independence rule:** detail text holds versions, paths, the port, the free-disk size and the live WebSocket count. Never assert exact detail text, versions, paths, ports, hostnames or counts inside details. Assert check names, status labels from the map, and structure only.

## Test data
- `navButton = getByRole('button', { name: 'Sistem Tanılama', exact: true })` (inside nav `Ana menü`)
- `rerunButton = getByRole('button', { name: /Tanılamayı yeniden çalıştır|Kontrol ediliyor/ })`
- `card` locator = `main div:has(> div > b + span)`. Inside a card: name = `div > b`, status = `div > b + span`, detail = second child `div`, fix = `div:has(> code)`.
- `expectedNames` (exact order, 14 entries): `Python`, `Node.js`, `FFmpeg`, `Git`, `SSH istemcisi`, `Veritabanı`, `API portu`, `WebSocket`, `AI sağlayıcıları`, `Ajan çalışma ortamı`, `Uzak sunucular (SSH/VPS)`, `Anahtar kasası`, `Dosya izinleri`, `Disk alanı`
- `statusMap` = `ok → "✔ Tamam"`, `warn → "⚠ Dikkat"`, `err → "✘ Sorun"`, `info → "• Bilgi"`
- `introPrefix = "Sistem tanılama yalnızca okur"`
- `fullIntro = "Sistem tanılama yalnızca okur; bilgisayarınızda hiçbir şeyi değiştirmez. Sorun bulursa nasıl çözeceğinizi önerir, uygulamak size kalmıştır."`
- `delayMs = 1500` (artificial `/api/diagnostics` delay used for the loading check)
- `mobileViewport = 375 × 812`, `tabletViewport = 768 × 1024`

## Steps

### TC-01: Happy path: navigate from Ofis to Sistem Tanılama
1. Open `http://localhost:8799/#token=${QA_TOKEN}`.
2. Assert: the Ofis view is shown, and `navButton` does not have `aria-current="page"`.
3. Before clicking, register `page.waitForResponse(r => r.url().endsWith('/api/diagnostics') && r.request().method() === 'GET')` and keep the promise as `diagResp`.
4. Click `navButton`.
5. Assert: `navButton` has `aria-current="page"`.
6. Assert: the `h1` text is exactly `Sistem Tanılama`. The subtitle `Python, veritabanı, izinler ve bağlantı kontrolü` is visible.
7. Assert: the page URL path is still `/` (no route change). The document title is `Agent Space`.
8. Assert: the intro paragraph text equals `fullIntro` and starts with `introPrefix`.
9. Await `diagResp`. Assert: status `200`, and the body is a JSON array of 14 objects. Each object has the keys `name`, `status`, `detail`, `fix`.
10. Assert: `rerunButton` has the text `Tanılamayı yeniden çalıştır` and is enabled.
11. Screenshot `T85-initial-load`.

### TC-02: Auto-run on mount shows the loading state (delayed route)
1. Reload the page (it returns to Ofis).
2. Install `page.route('**/api/diagnostics', async route => { await page.waitForTimeout(1500); await route.continue(); })`. Use `page.waitForTimeout` inside the handler, not `setTimeout`.
3. Click `navButton`.
4. Within 300 ms, assert: `rerunButton` has the text `Kontrol ediliyor…` and is disabled.
5. Assert at the same moment: the `card` count is `0`.
6. Screenshot `T85-loading-state`.
7. Wait for the response. Assert: `rerunButton` has the text `Tanılamayı yeniden çalıştır` and is enabled, and the `card` count is `14`.
8. Run `page.unroute('**/api/diagnostics')`.

### TC-03: Checklist structure (one card per check)
Use the `diagResp` JSON from TC-01 (or capture a new one with a re-run) as `apiItems`.
1. Assert: the `card` count is exactly `14`.
2. Assert: the card names, read in DOM order, equal `expectedNames` exactly (same order, same spelling, including Turkish characters).
3. For every card, assert that the status span text is one of the 4 `statusMap` labels.
4. For every card, assert that its status label equals `statusMap[apiItems[i].status]`, where `apiItems[i].name === cardName`.
5. For every card, assert that the status span has an inline `color` style of `var(--ok)`, `var(--warn)`, `var(--err)` or `var(--text-3)`, matching its status.
6. For every card, assert that the detail div text is non-empty after trimming. Do not compare the text itself.
7. For every card whose API item has a non-null, non-empty `fix`, assert that the card contains the text `Öneri:` followed by a `<code>` element whose text equals `apiItems[i].fix`.
8. For every card whose API item has `fix === null`, assert that the card does not contain `Öneri:` and has no `<code>`.
9. Assert: every card with the label `⚠ Dikkat` has an `Öneri:` line. This holds for the current backend, where every warn item carries a fix. If a warn card has no fix, record the card name and fail this step.
10. Assert: the per-status counts in the DOM equal the per-status counts in `apiItems`. Compare the two against each other, never against fixed numbers.
11. Screenshot `T85-checklist`.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Sistem Tanılama` (sidebar) | click from Ofis | the view opens, `aria-current="page"` is set, and `h1` reads `Sistem Tanılama` |
| `Sistem Tanılama` (sidebar) | click again while already on the view | the view stays open, no error appears, and the button keeps `aria-current="page"` |
| `Tanılamayı yeniden çalıştır` | click | see T86 (loading label, one GET, 14 cards) |
| `Menüyü aç` | click at 375 px width | the off-canvas sidebar drawer opens and `navButton` is visible inside it |
| `Kilitle (token'ı unut)` | **never click** | n/a (safety) |
| `AI sağlayıcısı ekle` | not clicked (global banner, out of scope) | n/a |

### TC-05: Responsive layout
1. Set the viewport to `375 × 812` and reload. On Ofis, click `Menüyü aç`. Assert: the drawer opens and `navButton` is visible. Click `navButton`.
2. Assert: `h1` reads `Sistem Tanılama`, and `rerunButton` is visible in the viewport after scrolling to the top.
3. Wait until the `card` count is `14`.
4. Assert: `document.documentElement.scrollWidth <= document.documentElement.clientWidth` (no horizontal overflow).
5. Assert: every card's bounding-box right edge is `<= 375`. Long detail text and `<code>` fix text wrap and do not overflow.
6. Assert: `Menüyü aç` is visible and the sidebar is not shown inline.
7. Screenshot `T85-mobile-375`.
8. Set the viewport to `768 × 1024`, reopen the view if needed, and repeat step 4. Screenshot `T85-tablet-768`.
9. Restore the default desktop viewport.

### TC-06: Negative and edge cases
- Reload while on Sistem Tanılama. Assert: the app returns to Ofis (no URL routing). Click `navButton` again. Assert: 14 cards render again.
- Navigate away (click the sidebar `Ayarlar`, read-only, then click nothing inside it) and come back with `navButton`. Assert: a new `GET /api/diagnostics` is sent on remount and 14 cards render.

## Assertions
- [ ] `navButton` gets `aria-current="page"`, `h1` = `Sistem Tanılama`, and the URL path stays `/`.
- [ ] The intro starts with `Sistem tanılama yalnızca okur`.
- [ ] During the pending auto-run, the button reads `Kontrol ediliyor…`, is disabled, and 0 cards render.
- [ ] After the load, the button reads `Tanılamayı yeniden çalıştır`, is enabled, and exactly 14 cards render in `expectedNames` order.
- [ ] Every status label comes from the map and matches the API item's `status`.
- [ ] Every non-empty detail is present. `Öneri:` + `<code>` appears exactly when `fix` is non-null.
- [ ] No horizontal overflow at 375 px or 768 px.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) at any step.

## Screenshots required
- `T85-initial-load`
- `T85-loading-state`
- `T85-checklist`
- `T85-mobile-375`, `T85-tablet-768`

## Pass criteria
All TCs above pass AND no unexpected console/network errors.
