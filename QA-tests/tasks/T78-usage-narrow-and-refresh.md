# T78-usage-narrow-and-refresh: Kullanım ve Maliyet — 375 px layout and live auto-refresh on new events

| Field | Value |
|---|---|
| Route | `/ (view: usage)` (single-page app, no URL routing) |
| Source | `apps/frontend/src/ui/UsageDiag.tsx` (`useEffect(() => load(), [last])` with `last = events[0]?.id`); `apps/frontend/src/store.ts` (`connect`, `applyMessage`) |
| Flow | Narrow width 375 px: budget controls wrap, no horizontal scroll, sidebar behind 'Menüyü aç'; Auto-refresh: the view reloads /api/usage when a new event arrives |
| Requires auth | yes (TokenGate, token from `QA_TOKEN`) |
| Required role | anonymous |
| Destructive | no (GET mocked or read-only; `Kaydet` is never clicked) |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799`.
- Environment variable `QA_TOKEN` holds a valid app token (never write the literal value anywhere).
- Token-gated single user ("anonymous").
- Isolated browser context per runner, closed in `finally`.
- `GET /api/usage` mocked with `page.route(url => new URL(url).pathname === '/api/usage', ...)` where stated.
- Playwright >= 1.48 for `page.routeWebSocket` (TC-03). If unavailable, mark TC-03 `not-run`.
- Do NOT click `Kaydet`. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, `AI sağlayıcısı ekle`. When the off-canvas menu is open, click only `Kullanım ve Maliyet`.

## Test data
- `startUrl = "http://localhost:8799/#token=" + process.env.QA_TOKEN`
- `sidebarButton = page.getByRole('button', { name: 'Kullanım ve Maliyet', exact: true })`
- `menuButton = page.getByRole('button', { name: 'Menüyü aç' })`
- `narrowViewport = { width: 375, height: 812 }`, `wideViewport = { width: 1280, height: 900 }`
- `wideFixture`: the `populatedFixture` from T74 with these overrides so 5-column tables are as wide as possible:
  - `by_model = [{"key":"qa-provider/qa-very-long-model-name-for-overflow-check-2026-12","tasks":123456,"input_tokens":987654321,"output_tokens":123456789,"cost_usd":null}]`
  - `by_agent[0].key = "qa-agent-with-a-very-long-identifier-0123456789"`
- `fakeEvent = {"id":"qa-evt-1","type":"qa.usage.refresh","ts":0,"agent_id":null,"payload":{}}`, `fakeEvent2` = same with `"id":"qa-evt-2"`

## Steps

### TC-01: Happy path — narrow layout, empty state
1. New isolated context with `viewport = narrowViewport`. Mock GET with the T73 `emptyUsageFixture`.
2. Navigate to `startUrl`. Assert: `menuButton` is visible; the sidebar nav (`navigation` `Ana menü`) is off-canvas (bounding box `x + width <= 0`).
3. Click `menuButton`. Assert: the sidebar slides in and `sidebarButton` is visible. Click `sidebarButton`.
4. Assert: h1 `Kullanım ve Maliyet` is visible; the subheading `Token tüketimi, sağlayıcı bazında kullanım ve bütçe limiti` is hidden; the sidebar is closed again (or record if it stays open).
5. Assert: `document.documentElement.scrollWidth === 375`.
6. Assert: bounding boxes of `Limit modu`, `Aylık token limiti`, `Aylık dolar limiti` and `Kaydet` each satisfy `x >= 0` and `x + width <= 375`; the controls wrap onto more than one row (the `Kaydet` box `y` is greater than the `Limit modu` box `y`).
7. Assert: help text `Limit dolduğunda yeni görevler başlamaz; çalışan görev kesilmez.` is fully visible (no clipping: element `scrollWidth <= clientWidth`).
8. Screenshot `usage-375-empty.png`.

### TC-02: Narrow layout with populated wide tables (overflow risk)
1. Same context, re-mock GET with `wideFixture`; re-mount the view (open menu, another view, then `sidebarButton` again).
2. Measure `document.documentElement.scrollWidth`, and for each `<table>` its `getBoundingClientRect().right`.
3. Expected: `document.documentElement.scrollWidth === 375` and every table's right edge `<= 375` OR the table sits inside a horizontally scrollable wrapper (`overflow-x: auto`) whose right edge is `<= 375`.
4. Risk note (from analysis, unverified with data): the tables have no overflow wrapper. If the page scrolls horizontally, record it as a defect with the measured `scrollWidth` and screenshot `usage-375-tables-overflow.png`.
5. Assert: `Son görevler` rows wrap (flex-wrap) and stay within 375 px.
6. Screenshot `usage-375-populated.png`.

### TC-03: Auto-refresh — a new bus event triggers `GET /api/usage`
1. New isolated context (`wideViewport`). Before navigating, register `page.routeWebSocket(/\/ws$/, ws => { ws.connectToServer(); store ws })` (default forwarding keeps the real snapshot flowing).
2. Register a GET counter on `GET /api/usage` (mock with `emptyUsageFixture` for the first response, `wideFixture` for every later response).
3. Navigate, click `sidebarButton`. Wait for `Bu ay`. Record `count0` (expected 1 after mount; if a real event arrived meanwhile it may be higher — record the value and wait 2 s for it to settle).
4. `ws.send(JSON.stringify(fakeEvent))`.
5. Assert: within 3 s the count is `count0 + 1` and the view now shows the `wideFixture` data (`Henüz kayıt yok.` gone, `Model bazında` shows `qa-provider/qa-very-long-model-name-for-overflow-check-2026-12`).
6. `ws.send(JSON.stringify(fakeEvent))` again (same id). Assert: the count does NOT increase within 3 s (dependency is the id of `events[0]`; duplicate id → no reload). Record the result.
7. `ws.send(JSON.stringify(fakeEvent2))`. Assert: count increases by exactly 1.
8. Assert: no `Yükleniyor…` flash replaces the content during the refresh (the previous data stays until the new response arrives).

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Menüyü aç` (375 px) | click | off-canvas sidebar opens, `Kullanım ve Maliyet` reachable |
| `Kullanım ve Maliyet` (in opened menu) | click | usage view shown, h1 visible |
| `Kaydet`, `Kilitle (token'ı unut)`, `Agent Space'i kapat` | NOT clicked | — |

### TC-05: Negative & edge cases
- Resize from 375 to 1280 while on the view (`page.setViewportSize(wideViewport)`). Assert: `Menüyü aç` is hidden, sidebar is visible in-flow, subheading is visible, view content unchanged (no extra `GET /api/usage`).
- 320 px width (`{ width: 320, height: 640 }`): assert `document.documentElement.scrollWidth <= 320` and `Kaydet` is within the viewport; record any overflow as a defect.
- WebSocket closed by the server (`ws.close()` on the routed socket): assert the view keeps the last data, shows no `⚠` box, and no console error is thrown; after reconnect (store backs off from 1 s), the view still works.

## Assertions
- [ ] At 375 px: no horizontal scroll in the empty state; all budget controls inside the viewport and wrapped.
- [ ] At 375 px with populated tables: no page-level horizontal scroll (or a defect is recorded with measurements).
- [ ] Sidebar hidden behind `Menüyü aç` at 375 px; visible in-flow at 1280 px.
- [ ] A new event id triggers exactly one extra `GET /api/usage`; a duplicate id triggers none.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) at any step.

## Screenshots required
- `usage-375-empty.png` (initial load, narrow)
- Off-canvas menu opened (`usage-375-menu-open.png`)
- `usage-375-populated.png` (and `usage-375-tables-overflow.png` if overflow)
- After auto-refresh (`usage-refreshed.png`)

## Pass criteria
All TCs above pass AND no unexpected console/network errors. A measured table overflow at 375 px is reported as a defect (task status `failed` with the measurement), not silently accepted.
