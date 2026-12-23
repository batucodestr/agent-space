# T08-dashboard-stat-grid-layout: The stat table stays one clean panel at every width (no grey blocks in empty cells)

| Field | Value |
|---|---|
| Route | `/` (no URL routing, view `dashboard`, reached through the sidebar button `Panel`) |
| Source | `apps/frontend/src/ui/Dashboard.tsx`, `apps/frontend/src/styles.css` (`.stat-grid`, `.stat`) |
| Flow | Stat-table layout across viewport widths |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (read-only) |
| Estimated steps | 16 |

## Preconditions
- App running at `http://localhost:8799/`.
- Token from the `QA_TOKEN` environment variable. Never write a literal token.
- The runner uses its **own isolated browser context**. Resize only this context's viewport.
- All 6 stat values are loaded (no `.skeleton` inside `.stat-grid`) before any visual check.
- SAFETY: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control. This task makes no changes.

## Background (from source)
- `.stat-grid` is `display:grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr))`, has background `var(--surface)` (`#1a222d`, i.e. `rgb(26, 34, 45)`), a 1px `var(--border)` outline, a `var(--radius)` (10px) corner radius, and `overflow: clip`.
- Each `.stat` cell draws its own right and bottom divider with `box-shadow: 1px 0 0 var(--border), 0 1px 0 var(--border)` on the same `var(--surface)` background.
- So, by design, an unfilled grid area (the empty tracks of the last row) must show **plain panel**: the same `rgb(26, 34, 45)` as the cells, with no grey fill (`--surface-2` `#212a37`, `--surface-3` `#2a3442`, `--border` `#263040`) and no divider lines of its own.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `panelBg = "rgb(26, 34, 45)"`
- `forbiddenFills = ["rgb(33, 42, 55)", "rgb(42, 52, 66)", "rgb(38, 48, 64)"]` (surface-2, surface-3, border)
- Viewport matrix. Expected column counts are derived from `floor(gridInnerWidth / 160)`, with sidebar 228px and dash padding 22px when wider than 820px, or no sidebar and 14px padding at 820px or less. **The authority is the measured track count** (step 3), not this column:

| Viewport (W×H) | Expected columns | Expected empty cells |
|---|---|---|
| 1000×800 | 4 | 2 (row 2) |
| 1150×800 | 5 | 4 (row 2) |
| 1280×800 | 6 | 0 |
| 1440×900 | 7 | 1 (row 1, right end) |
| 1680×1000 | 8 | 2 (row 1, right end) |
| 768×1024 | 4 | 2 (row 2) |
| 600×900 | 3 | 0 |
| 390×844 | 2 | 0 |

## Steps

### TC-01: Happy path: measure the grid and check the empty cells at each width
For **each** viewport in the matrix:
1. Set the viewport size. At 820px wide or less the sidebar is off-canvas. To reach Panel, click `Menüyü aç` first, then `Panel`. At wider sizes, click `Panel` directly (exact-name role locator). Assert: h1 is `Panel`.
2. Wait until `.stat-grid` contains no `.skeleton`. Move the mouse to a neutral spot outside the grid (for example the h1) so that no `button.stat:hover` background is active.
3. Read `getComputedStyle(.stat-grid).gridTemplateColumns`. The number of space-separated track sizes = `cols`. Record it. Compute `empty = cols >= 6 ? cols - 6 : (cols * ceil(6 / cols)) - 6`.
4. Assert: exactly 6 `button.stat` exist, all inside the grid's bounding box, and no stat cell overflows horizontally (each `scrollWidth <= clientWidth + 1`).
5. If `empty == 0`: assert the 6 cells exactly tile the grid (the union of their rects equals the grid's inner rect, ±1px). Go to the next viewport.
6. If `empty > 0`: for each empty track position (the grid area right of the last cell in the final row), take the centre point of that area:
   - Assert: `document.elementFromPoint(x, y)` is the `.stat-grid` element itself, not a `.stat` and not any other overlay.
   - Assert: the pixel colour at that point in a screenshot equals `panelBg` (tolerance ±2 per channel), and is **not** any of `forbiddenFills`.
   - Assert: a horizontal pixel line through that centre, across the whole empty area, contains only `panelBg` except for the 1px divider directly adjacent to the last filled cell (the filled cell's own right shadow). No other divider or grey block appears inside the empty area.
7. Assert: the grid's outer border is a continuous 1px line with rounded 10px corners on all four corners (no square corner from a cell shadow poking through, thanks to `overflow: clip`).
8. Take a screenshot of `.stat-grid` named `stat-grid-<W>x<H>.png`.

### TC-02: Hover does not leak into empty cells
1. At 1000×800 (2 empty cells in row 2), hover the last filled cell (`Bağlı sunucu`). Assert: only that cell turns `--surface-2` (`rgb(33, 42, 55)`), and the empty area next to it stays `panelBg`.
2. Hover the empty area itself. Assert: no colour change and the cursor is not `pointer` (it is the grid, not a button).

### TC-03: Live resize
1. Start at 1280×800 (0 empty). Resize step by step to 1150, then 1000, then 1440 without reloading.
2. After each resize, repeat TC-01 steps 3 to 6. Assert: the layout reflows with no stale grey cell left behind and no horizontal scrollbar on `.dash`.

### TC-04: Negative & edge cases
- Skeleton state: route `/api/tasks` and `/api/servers` with a 3 s delay in this context only. At 1000×800, open Panel. Assert: while the 70×34 `.skeleton` blocks are visible *inside* their cells, the empty cells of row 2 are still `panelBg` (skeletons must never be placed in empty tracks). Remove the routes.
- Long values: if any stat value has 4 or more digits, assert it does not overflow its 160px-min cell (TC-01 step 4).
- Zoom 200% (or `deviceScaleFactor: 2` with the same CSS width): repeat at 1000×800 and assert the same empty-cell result.

## Assertions
- [ ] The measured `cols` and `empty` are recorded for every viewport in the matrix.
- [ ] Every empty grid cell is plain panel `rgb(26, 34, 45)`: no `--surface-2`, `--surface-3` or `--border` fill, no own divider lines.
- [ ] Filled cells tile cleanly when `empty == 0`.
- [ ] Rounded outer border intact at every width.
- [ ] Hover affects only real stat buttons.
- [ ] No console errors at any step.
- [ ] No failed network requests (4xx/5xx), except stubs added on purpose in TC-04.

## Screenshots required
- `stat-grid-<W>x<H>.png` for every viewport in the matrix
- Hover state at 1000×800
- Skeleton state at 1000×800

## Pass criteria
All TCs above pass AND no unexpected console/network errors. Any grey block or stray divider inside an empty stat cell at any width is a FAIL (attach the screenshot and the measured `cols`).
