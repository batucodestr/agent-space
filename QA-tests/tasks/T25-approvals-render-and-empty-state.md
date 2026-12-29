# T25-approvals-render-and-empty-state: Onaylar — navigation, header and empty state

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `approvals`) |
| Source | `apps/frontend/src/ui/Approvals.tsx` (+ `Shell.tsx` Sidebar/Topbar, `kit.tsx`) |
| Flow | Navigate from Office to Onaylar via the sidebar; header and active nav state update; empty state when nothing is pending |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 22 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Reach this view by clicking the sidebar button `Onaylar` with an exact-name role locator: `page.getByRole('navigation', { name: 'Ana menü' }).getByRole('button', { name: 'Onaylar', exact: true })`. Do not use `button:has-text("Onaylar")`; during analysis a text selector once landed on Görevler. A reload returns to Office.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Onaylar` before each TC.
- TC-01 to TC-03 run against the real backend, which normally has nothing pending (`GET /api/inbox` → `{"commands":[],"changes":[],"integrations":[]}`). If the real inbox is **not** empty, do not touch any card. Mark TC-01 to TC-03 as blocked, take a screenshot, and continue with TC-04, which is stubbed.
- **Safety:** this task never clicks an approve or reject button. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `expectedTitle = "Onaylar"`
- `expectedSub = "Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler"`
- `expectedIntroStart = "Ajanlar riskli bir komut çalıştırmak, bir dosyayı değiştirmek ya da bir entegrasyon üzerinden dışarıya bir şey göndermek (Slack mesajı, GitHub issue…) istediğinde önce buraya düşer."`
- `expectedIntroEnd = "Hiçbir şey siz onaylamadan çalışmaz. Komutu ve farkı okuyup onaylayın ya da reddedin."`
- `expectedH2Empty = "Kararınızı bekleyenler (0)"`
- `expectedEmpty = "Bekleyen bir şey yok."`
- `stubNoIntegrationsKey = {"commands":[],"changes":[]}` (TC-04: the `integrations` key is missing)

## Steps

### TC-01: Happy path — Open Onaylar from Office
1. Open `http://localhost:8799/#token=${QA_TOKEN}`.
2. Assert: the TokenGate is not shown, the Office view is rendered, and `location.hash` is empty (the token was moved to `sessionStorage['as_token']`).
3. Click the sidebar button **`Onaylar`** (exact-name role locator).
4. Assert: topbar `h1` is exactly `Onaylar` and the `.sub` under it is exactly `expectedSub`.
5. Assert: the status chip reads `Canlı`.
6. Assert: the `Onaylar` sidebar button has class `nav-item active` and `aria-current="page"`. No other `nav-item` has `aria-current`.
7. Assert: `p.intro` starts with `expectedIntroStart` and ends with `expectedIntroEnd`.
8. Assert: an `h2` reads exactly `expectedH2Empty`.
9. Assert: `Bekleyen bir şey yok.` is visible, and its computed color resolves to `var(--text-3)`.
10. Assert: no card (`div:has(> b)` containing `Komut`, `Dosya değişikliği` or `Entegrasyon:`) is rendered, and there is no `Onayla ve çalıştır`, `Kabul et`, `Onayla ve gönder` or `Reddet` button.
11. Assert: no `⚠` error banner is rendered.
12. Assert: the network log shows `GET /api/inbox` → 200 (called at least once by the page and once by the sidebar badge) and every request carries the `X-Agent-Space-Token` header.

### TC-02: Sidebar badge absent at zero
1. Assert: the `Onaylar` button contains **no** `span.nav-badge`.
2. Assert: the button's accessible name is exactly `Onaylar` (no trailing count).

### TC-03: Navigation away and back; reload behavior
1. Click the sidebar button **`Görevler`**. Assert: `h1` = `Görevler` and `Onaylar` no longer has `aria-current`.
2. Click **`Onaylar`** again. Assert: `h1` = `Onaylar`, and a fresh `GET /api/inbox` is sent (the view remounts).
3. Reload the page. Assert: the app returns to the **Office** view (no URL routing) and the token gate is not shown (the token persists in `sessionStorage`).
4. Click **`Onaylar`**. Assert: the header and empty state match TC-01 steps 4–9.

### TC-04: Edge — Response without an `integrations` key (stubbed)
1. In a fresh isolated context, **before** opening the app, install `page.route('**/api/inbox', …)`. It fulfills `200` with `stubNoIntegrationsKey` (content-type `application/json`) and never calls `route.continue()`.
2. Open the app with the token fragment and click **`Onaylar`**.
3. Assert: there is no crash or blank page. `h2` = `Kararınızı bekleyenler (0)`, `Bekleyen bir şey yok.` is visible, and no `span.nav-badge` is shown.
4. Assert: no console error (`Cannot read properties of undefined`).

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Onaylar` (sidebar) | click | view switches, `h1` = `Onaylar`, `aria-current="page"` |
| `Görevler` (sidebar) | click | leaves Onaylar. Returning remounts the view and refetches `/api/inbox` |
| Approve/reject buttons | look for them | not rendered while the inbox is empty |

### TC-06: Known defects
- **Subtitle leaves out integration actions.** The topbar subtitle is `Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler`, but the page (intro, list, h2 count) and the sidebar badge also include integration actions (Slack/GitHub sends). Expected: the subtitle mentions integration actions too (e.g. `…komutlar, dosya değişiklikleri ve entegrasyon işlemleri`). Assert the current text equals `expectedSub` and mark **FAIL — known defect (subtitle omits integration actions)**.

## Assertions
- [ ] `h1` = `Onaylar`, `.sub` = `Sizin kararınızı bekleyen komutlar, dosya değişiklikleri ve gönderimler`, chip `Canlı`.
- [ ] The sidebar `Onaylar` button is `nav-item active` with `aria-current="page"`.
- [ ] Intro paragraph text matches the source exactly.
- [ ] `h2` = `Kararınızı bekleyenler (0)` and `Bekleyen bir şey yok.` is visible.
- [ ] No `span.nav-badge` on `Onaylar` at zero.
- [ ] A reload returns to Office. Going back to Onaylar refetches `/api/inbox`.
- [ ] A missing `integrations` key is treated as `[]`.
- [ ] Known defect recorded: the subtitle omits integration actions.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Page initial load (Onaylar, empty state)
- Sidebar showing the active `Onaylar` without a badge
- Office view after the reload
- Empty state rendered from the stub without an `integrations` key

## Pass criteria
All functional TCs pass (TC-06 known defects are reported, not blocking) AND no unexpected console/network errors.
