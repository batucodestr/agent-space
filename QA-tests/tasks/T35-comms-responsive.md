# T35-comms-responsive: Narrow widths — composer wrap, sidebar drawer, placeholder cut-off

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `comms`) |
| Source | `apps/frontend/src/ui/Comms.tsx` (card `flex-wrap`, gap 6, `maxWidth: 760`; input `flex: 1 1 200px`, `minWidth: 0`) |
| Flow | Narrow width: open and close the sidebar with `Menüyü aç`; the composer wraps without horizontal scroll |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (read-only; `Gönder` is never clicked) |
| Estimated steps | 22 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Reach the view with the sidebar button `İletişim` (`getByRole('button', { name: 'İletişim', exact: true })`). At narrow widths, open the drawer with `Menüyü aç` first. A reload returns to Office.
- The runner uses its own isolated browser context and sets the viewport for each TC.
- The global AI-provider banner (`AI sağlayıcısı ekle`) may be visible and push the composer down. Never click it.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token-rotation control. Never click `Gönder`.

## Test data
- Viewports: `desktop = 1280x800`, `tablet = 768x1024`, `mobile = 375x812`
- `placeholder = "ajana mesaj (sonraki görevle birlikte iletilir)"`
- `longText = 300 × "uzun"` (typed only, never sent)

## Steps

### TC-01: Happy path — Desktop 1280x800 layout
1. Set the viewport to `desktop`. Open the entry URL and click sidebar `İletişim`. Assert: `h1` is `İletişim`.
2. Assert: the sidebar is visible (x = 0, width 228) and `Menüyü aç` is not visible.
3. Assert: `Alıcı`, the input and `Gönder` share one row (same top y within 2 px), in that order from left to right. The composer card is ≤ 760 px wide.
4. Assert: the full placeholder text fits. The input `scrollWidth <= clientWidth` while empty, and a screenshot shows the whole string.
5. Assert: `document.documentElement.scrollWidth <= 1280` (no horizontal scroll).

### TC-02: Tablet 768x1024 — drawer and one-row composer
1. Set the viewport to `tablet` and reload, then reach İletişim through the drawer: click `Menüyü aç`, then click `İletişim`.
2. Assert: before opening, the sidebar is off-canvas (x = -228) and `Menüyü aç` is visible.
3. After clicking `Menüyü aç`: the drawer is at x = 0, width 228, and contains `İletişim`. After clicking `İletişim`: `h1` is `İletişim`. Record whether the drawer closes by itself. If it does not, press `Escape` and assert that it closes.
4. Assert: `Alıcı`, the input and `Gönder` are on one row, and `scrollWidth <= 768`.

### TC-03: Mobile 375x812 — wrap and placeholder cut-off
1. Set the viewport to `mobile` and reload. Reach İletişim through `Menüyü aç` → `İletişim`.
2. Assert: `Menüyü aç` is visible, the sidebar is off-canvas, and `document.documentElement.scrollWidth === 375`.
3. Assert: the composer wraps. `Alıcı` is on row 1, and the input plus `Gönder` are on row 2 (same top y as each other, larger than the select's top y). `Gönder` stays fully inside the viewport (right edge ≤ 375).
4. Assert: the input is about 219 px wide and `Gönder` about 72 px wide (±10 px).
5. Assert: the placeholder is visually cut off (`ajana mesaj (sonraki görevle birlik…` with no ellipsis). Measure it: create a canvas with the input font, check that `measureText(placeholder).width` > input content width, and take a screenshot.
6. **Known defect (UX/a11y, low): at 375px the placeholder is cut off.** Since the placeholder is also the input's only accessible name (see T31 TC-03), the hint "sonraki görevle birlikte iletilir" is lost. Record it.
7. Type `longText` into the input. Assert: the input scrolls internally, the page does not scroll horizontally (`scrollWidth === 375`), and `Gönder` stays visible and enabled. Clear the input.
8. If messages exist, assert each card wraps its text inside the viewport (no card wider than the page column).

### TC-04: Drawer behaviour on mobile
1. At `mobile`, click `Menüyü aç`. Assert: the drawer opens (x = 0) above the content.
2. Press `Escape`. Assert: the drawer closes (x = -228) and `h1` is still `İletişim`.
3. Reopen it and click `İletişim` again. Assert: the view stays on İletişim and the composer state resets (the input is empty).

### TC-05: Negative & edge cases
- Rotate: change from `mobile` to `812x375` (landscape). Assert: there is no horizontal scroll and the composer rearranges without overlap.
- 320 px: set `320x640`. Assert: `scrollWidth <= 320`, `Gönder` fully visible, and the input not narrower than 100 px. If any element overflows, record it as a defect with a screenshot.
- Simulated 200% zoom: set the viewport to `640x400` (1280x800 at 200%). Assert: there is no horizontal scroll, the composer wraps without overlap, and `Gönder` is fully visible.

## Assertions
- [ ] No horizontal page scroll at 1280, 768, 375 and 320 px.
- [ ] One-row composer at 1280 and 768. At 375, `Alıcı` sits on row 1 and the input plus `Gönder` on row 2.
- [ ] `Menüyü aç` is visible only at narrow widths and opens and closes the drawer. `Escape` closes it.
- [ ] Known defect recorded: placeholder cut off at 375px.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except where explicitly expected.

## Screenshots required
- Desktop 1280 composer row (TC-01)
- Tablet drawer open (TC-02 step 3)
- Mobile 375 wrapped composer with the cut-off placeholder (TC-03 step 5)
- Mobile drawer open (TC-04 step 1)

## Pass criteria
All TCs above pass AND no unexpected console/network errors. Known defects are reported but do not fail the run.
