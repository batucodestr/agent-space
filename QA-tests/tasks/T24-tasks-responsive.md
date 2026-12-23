# T24-tasks-responsive: Board and form layout at 1280 / 768 / 375 px

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `tasks`) |
| Source | `apps/frontend/src/ui/Tasks.tsx` |
| Flow | The board reflows to 3 columns at 768px and 1 column at 375px with no horizontal overflow |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 21 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Click the sidebar button `Görevler` (exact-name role locator in `nav[aria-label='Ana menü']`). A reload returns to Office. At narrow widths the sidebar is off-canvas: open it with the hamburger `.menu-btn` first.
- The runner uses its own isolated browser context. Re-assert topbar `h1` = `Görevler` after every viewport change.
- Resize with the viewport API (e.g. `page.setViewportSize`), not by reloading. A reload returns to Office.
- Board grid: `grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))`, gap 12px.
- Read-only task: never click `Görevi kuyruğa ekle` or `İptal et`. Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- `wide = 1280 × 800`
- `tablet = 768 × 1024`
- `mobile = 375 × 812`
- `overflowProbe = document.documentElement.scrollWidth <= window.innerWidth && document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth`
- `trackCount = getComputedStyle(<board grid>).gridTemplateColumns.split(' ').length`, where the board grid is the element containing the `Kuyrukta (` header

## Steps

### TC-01: Happy path — wide layout (1280px)
1. Set the viewport to `wide`. Navigate to Görevler.
2. Assert: `trackCount == 4`. All four headers (`Kuyrukta`, `Çalışıyor`, `Tamamlandı`, `Başarısız / iptal`) sit on one row (equal `top` offsets). Each column is about 243px wide.
3. Assert: the `Yeni görev` card is at most 760px wide. Proje, Ajan and the title input sit on one row.
4. Assert: `overflowProbe` is true (scrollWidth 1280).

### TC-02: Tablet layout (768px)
1. Set the viewport to `tablet`.
2. Assert: `trackCount == 3`, with columns of about 233px. `Başarısız / iptal` wraps to a second row: its header `top` is greater than the `Kuyrukta` header `top`.
3. Assert: the hamburger `.menu-btn` is visible.
4. Assert: `overflowProbe` is true (scrollWidth 768).

### TC-03: Mobile layout (375px)
1. Set the viewport to `mobile`.
2. Assert: `trackCount == 1`, with a column of about 331px. The four headers stack vertically in source order.
3. Assert: the sidebar is off-canvas (its bounding box is fully left of x=0, about `translateX(-228px)`), and `.menu-btn` is visible.
4. Assert: the Proje/Ajan selects (min-width 180px) wrap onto their own lines and none is clipped. The title input and the prompt textarea are full card width (about 297px).
5. Assert: `Görevi kuyruğa ekle` and its helper text are fully visible. The helper may wrap.
6. Assert: `overflowProbe` is true (document and main scrollWidth 375). Scan all elements: none has `getBoundingClientRect().right > innerWidth`.
7. Expand a card in `Başarısız / iptal` (any existing card). Assert: the prompt and error text wrap inside the card, and `overflowProbe` is still true. Collapse it again.
8. Open the sidebar with `.menu-btn`, then click `Görevler` (exact name). Assert: the view stays on Görevler and the sidebar closes or can be dismissed.

### TC-04: Keyboard and a11y checks at mobile width (known defects)
- Tab through the page at 375px. Assert (current): task card headers are not focusable. Mark **FAIL — known defect (card expand not keyboard-reachable)**.
- Assert (current): the title input and the prompt textarea have no visible label or `aria-label`. The placeholder disappears once text is typed, leaving the field unlabeled on the small screen. Mark **FAIL — known defect (placeholder-only labels)**.
- If a cancelled card is expanded, the English `başlamadan iptal edildi` is visible. Mark **FAIL — known defect (i18n)**.

### TC-05: Negative & edge cases
- Resize from `mobile` back to `wide` without a reload. Assert: `trackCount` returns to 4, and the form values typed before resizing (if any) are kept.
- 320px width (smallest common phone): set 320 × 640. Assert: `overflowProbe` is still true. If it is false, record the overflowing elements as a defect.

## Assertions
- [ ] 1280px: 4 columns on one row, no horizontal overflow.
- [ ] 768px: 3 columns, and the 4th column wraps to a second row, no overflow. The hamburger is visible.
- [ ] 375px: 1 column stacked, sidebar off-canvas, selects wrap, inputs full width, no element past the viewport.
- [ ] An expanded card does not cause overflow at 375px.
- [ ] Known defects recorded: card expand not keyboard-reachable; placeholder-only labels; English `başlamadan iptal edildi`.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except where explicitly expected.

## Screenshots required
- Full page at 1280px
- Full page at 768px (showing the wrapped 4th column)
- Full page at 375px
- Expanded card at 375px
- 320px (if the overflow check fails)

## Pass criteria
All functional TCs pass (TC-04 known defects are reported, not blocking) AND no unexpected console/network errors.
