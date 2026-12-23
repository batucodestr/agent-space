# T37-content-tabs-and-render: İçerik Stüdyosu renders, tab switching, a11y and responsive layout

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `content`, sidebar `İçerik Stüdyosu`) |
| Source | `apps/frontend/src/ui/Content.tsx` |
| Flow | Switch between the three tabs (İçerik görevleri / Onay kuyruğu / Ayarlar ve kullanım), confirm each panel renders, and check the narrow-width layout |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 34 |

## Preconditions
- App running at `<devUrl>` (default `http://localhost:8799`).
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Reach the view by clicking the sidebar button `İçerik Stüdyosu` (exact-name role locator `getByRole('button', { name: 'İçerik Stüdyosu', exact: true })`, inside `nav[aria-label='Ana menü']`, group `Üretim`). A reload returns to Office, so after any reload click `İçerik Stüdyosu` again.
- The runner uses its own isolated browser context. Other runners share the same backend, so counts (tasks, pending assets) can be non-zero. Assert on structure, not on exact counts, unless a step mocks the data.
- This task is read-only. It creates nothing and saves nothing. On the settings tab it clicks only `Yeniden kontrol et` (GET-only). Never click `Kaydet` here.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token-rotation control.
- Start with the viewport at 1280×800.

## Test data
- `wide = 1280×800`, `mid = 700×900`, `narrow = 375×800`
- `accentBg = rgb(46, 37, 22)` (active tab, `var(--accent-bg)`), `idleBg = rgb(42, 52, 66)` (inactive tab). If the theme values differ, compare active against inactive instead of using literals.
- `forcedError`: the mocked response `500 {"detail":"QA forced error"}` for `GET /api/content/tasks` (TC-03 only)

## Steps

### TC-01: Happy path — open the view and see the default tab
1. Open the entry URL. Assert: the Office view loads.
2. Click sidebar **`İçerik Stüdyosu`**.
3. Assert: topbar `h1` is `İçerik Stüdyosu`, the subtitle reads `Senaryo, görsel, ses ve video üretimi`, and the badge `Canlı` is visible.
4. Assert: the intro paragraph (`.intro`) starts with `Kısa video/Reels içeriğini adım adım üretin` and contains `buradan hiçbir şey otomatik yayınlanmaz`.
5. Assert: `h2` reads `Batu Codes İçerik Stüdyosu`.
6. Assert: three buttons are in one row in this order: `İçerik görevleri`, `Onay kuyruğu`, `Ayarlar ve kullanım`.
7. Assert: `İçerik görevleri` has background `accentBg`, and the other two have `idleBg`.
8. Assert: the card `Yeni içerik görevi` is visible with `input[aria-label='Başlık']` (empty, placeholder `Başlık`), `textarea[aria-label='Konu']` (placeholder `Konu / notlar`), `select[aria-label='Biçim']` (selected text `Instagram Reel (vertical short video)`, 5 options) and `input[aria-label='Dil']` (value `Turkish`).
9. Assert: `Görev oluştur` is disabled.
10. Assert: the right column reads `Bir içerik görevi oluşturun ya da seçin.`
11. Assert: on load, `GET /api/content/formats` and `GET /api/content/tasks` both return 200.

### TC-02: Tab switching renders each panel
1. Click **`Onay kuyruğu`**.
2. Assert: `Onay kuyruğu` has `accentBg`, and the others have `idleBg`.
3. Assert: a bold heading matches `/^Waiting for your decision \(\d+\)$/` and the text `Buradan hiçbir şey yayınlanmaz. Onaylamak yalnızca varlığı sonraki adımlar için hazır işaretler.` is visible.
4. Assert: `GET /api/content/assets?review=pending` returns 200. The number in the heading equals the length of the response array.
5. Assert: the `Yeni içerik görevi` card is not in the DOM.
6. Click **`Ayarlar ve kullanım`**.
7. Assert: `GET /api/content/config`, `GET /api/content/status` and `GET /api/content/usage` each return 200.
8. Assert: the cards `Görsel motoru (ComfyUI)`, `Ses ve video (Piper + FFmpeg)` and `Ölçülen kullanım (bu makine)` are visible. Buttons `Kaydet` and `Yeniden kontrol et` are present (do not click `Kaydet`).
9. Click **`İçerik görevleri`**. Assert: the new-task card is back, the title input is empty (state reset on remount), and the right column again shows `Bir içerik görevi oluşturun ya da seçin.`
10. Type `QA T37 draft` into `Başlık`, switch to `Onay kuyruğu`, then back to `İçerik görevleri`. Assert: `Başlık` is empty again. This is expected: tab panels unmount and their form state is not kept. Record it as an observation, not a defect.
11. Click sidebar `Ofis`, then `İçerik Stüdyosu`. Assert: the active tab is `İçerik görevleri` again (not persisted).
12. Reload the page. Assert: it lands on Office. Click `İçerik Stüdyosu`. Assert: `h1` is `İçerik Stüdyosu` and the default tab is active.

### TC-03: Error banner is cleared when switching tabs
1. Register `page.route` for `GET /api/content/tasks` (exact pathname, no query) to fulfill `forcedError`. Then click `Ofis` and `İçerik Stüdyosu` to remount the view.
2. Assert: an error banner `⚠ …` appears above the tab panel and contains `QA forced error` (or the status text the `api` helper produces for a 500).
3. Click **`Onay kuyruğu`**. Assert: the banner is gone (`setErr(null)` on tab click).
4. Unroute the mock. Click **`İçerik görevleri`**. Assert: no banner and the task list loads (200).

### TC-04: Accessibility of tabs and list (known defects)
1. On the default tab, query `getByRole('tab')`. **Known defect (A11y):** the count is 0. The three tab buttons have no `role="tab"`, no `role="tablist"` container, and no `aria-selected` / `aria-pressed`. The active state is visual only (background colour). Record it and continue. Expected: `role="tablist"` with three `role="tab"` elements, and `aria-selected="true"` only on the active one.
2. Assert: the active tab cannot be identified from the accessibility tree. `getByRole('button', { name: 'İçerik görevleri', pressed: true })` matches nothing. Record it under the same defect.
3. Press `Tab` from the `Görev oluştur` area through the page. Assert: every focusable control shows a visible focus ring.
4. If at least one content task exists in the list (from any runner), press `Tab` repeatedly through the left column. **Known defect (A11y):** task list cards are clickable `div`s with no role and no `tabindex`, so they never receive focus and cannot be opened with `Enter` / `Space`. Expected: a `button` or `role="button"` with `tabindex="0"`. If the list is empty, mark this step `blocked (no tasks)` and point to T38 TC-04, which covers it with a created task.

### TC-05: Mixed-language UI strings (known defect)
Record each English string seen in the otherwise Turkish UI as **Known defect (i18n)**:
| Location | Observed English text |
|---|---|
| Onay kuyruğu heading | `Waiting for your decision (N)` |
| Biçim options | `Instagram Reel (vertical short video)`, `Instagram carousel (4:5 slides)`, `Instagram Story`, `YouTube Short`, `LinkedIn post` |
| Settings, ComfyUI status | `reachable · N checkpoint(s) installed` / `not reachable: …`, Checkpoint option `— choose —` |
| Settings, numeric labels | `steps`, `cfg`, `sampler`, `timeout s` |
| Settings, Piper label | `Piper command, one argument per line (must contain {model} and {out}; the text is sent on stdin)` |
| Settings, usage card | `Images generated: …`, `Videos rendered: …`, `External API spend: $…`, `Median time per image: …`, `no measurement yet` |
| Task list meta (when a task exists) | `script: yes` / `script: no` |
1. Visit each tab and assert that each listed string is present as written (exact text, except the numbers).

### TC-06: Responsive layout
1. On `İçerik görevleri` at `wide`, assert: `.split-2` has computed `grid-template-columns` of two tracks, the first `300px`.
2. Resize to `mid`. Assert: `.split-2` has a single track (e.g. `656px`). The new-task card's bounding box `y + height` is ≤ the `y` of the `Bir içerik görevi oluşturun ya da seçin.` element (stacked, card first).
3. Assert at `mid`: the sidebar is off-canvas (transform `translateX(-100%)` or the bounding box outside the viewport), a button with `aria-label='Menüyü aç'` is visible, and the topbar subtitle is hidden.
4. Assert at `mid`: the three tab buttons sit on one row (same `y`).
5. Resize to `narrow`. Assert: `document.documentElement.scrollWidth` ≤ 375 (no horizontal overflow) and `.split-2` has one track.
6. At `narrow`, check the tab row: if the last tab (`Ayarlar ve kullanım`) has its right edge > 375 or is clipped, record **Defect (layout risk):** the tab container has no `flex-wrap`. Otherwise record pass.
7. At `narrow`, click `Menüyü aç`. Assert: the sidebar slides in and `İçerik Stüdyosu` is visible in it. Close it without clicking any lock or shutdown control.
8. At `narrow`, open `Ayarlar ve kullanım`. Assert: no horizontal overflow (`scrollWidth` ≤ 375). The row of `steps / cfg / sampler / timeout s` has no flex-wrap, so it is at risk: record overflow as a defect if found.
9. Restore the viewport to `wide`.

## Assertions
- [ ] `h1` is `İçerik Stüdyosu`, `h2` is `Batu Codes İçerik Stüdyosu`, and the intro paragraph is present.
- [ ] Default tab `İçerik görevleri` is active (accent background) on every mount.
- [ ] Each tab renders its own panel, and each panel's GETs return 200.
- [ ] Switching tabs clears the error banner.
- [ ] Known defect recorded: tabs lack `role=tab` / `aria-selected`.
- [ ] Known defect recorded: task list items are non-focusable clickable divs.
- [ ] Known defect recorded: English strings in the Turkish UI (list in TC-05).
- [ ] Under 820px the layout is one column with the form above the detail, and there is no horizontal overflow at 375px.
- [ ] No console errors in DevTools at any step, except the error caused by the TC-03 mock. Also check the app-load console for `404 … /src/store.ts`: if present, record it as **Defect (console):** a dev module path is requested and fails during load.
- [ ] No failed network requests (no 4xx/5xx) except the mocked 500 in TC-03.

## Screenshots required
- Page initial load at `wide` (TC-01)
- Each tab panel (TC-02 steps 1, 6, 9)
- Error banner state (TC-03 step 2)
- `mid` and `narrow` layouts (TC-06 steps 2, 5), plus the open drawer (TC-06 step 7)

## Pass criteria
All TCs above pass (known defects are recorded, not counted as unexpected failures) AND no unexpected console/network errors.
