# T04-office-zoom-and-pan: Zoom with +/−/wheel, fit to window, pan by dragging

| Field | Value |
|---|---|
| Route | `/` (view `office`, no URL routing) |
| Source | `apps/frontend/src/office/PixelOffice.tsx` |
| Flow | Zoom in/out with the +/− buttons and the mouse wheel; Pencereye sığdır restores the fit and resets pan; pan the office by dragging on the canvas |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 28 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token).
- Token holder (role `anonymous`). The runner uses its **own isolated browser context** with viewport **1440x900** and `deviceScaleFactor: 1`. The expected widths below assume dpr = 1; at other dpr values, compare ratios instead.
- No AgentPanel open at the start.
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, or anything paid or external. This task makes **no** changes.

## Test data
- `canvasWidth()` = the CSS width (`getBoundingClientRect().width`) of the main office canvas (the one with `__hits`, not `canvas.space`)
- `canvasLeft()` = the `left` of that canvas's bounding rect
- `fitWidth = 701` (at 1440x900, dpr 1); `zoomStep1 = 1153`; `zoomStep2 = 1605`; `minWidth = 452`; `maxWidth = 4520` (10 × 452)
- Locators: zoom in `getByTitle('Yakınlaştır')` (or `getByRole('button', { name: '+' })`), zoom out `getByTitle('Uzaklaştır')` (or name `−`, U+2212), fit `getByRole('button', { name: 'Pencereye sığdır' })`
- `dragDx = 80` px, `dragDy = 0`
- Tolerance for widths: ±2 px

## Steps

### TC-01: Happy path: zoom in, zoom out, fit
1. Open the start URL. Assert: `h1` is `Ofis`; `canvasWidth()` = `fitWidth`.
2. Click `Yakınlaştır` (+). Assert: `canvasWidth()` = `zoomStep1`.
3. Click `Yakınlaştır` again. Assert: `canvasWidth()` = `zoomStep2`.
4. Assert: room labels and agent tags scale with the canvas: the distance between the `Yazılım` and `Dinlenme Alanı` labels grows in proportion to the width (ratio within ±3 %).
5. Click `Pencereye sığdır`. Assert: `canvasWidth()` = `fitWidth` and the canvas is centred horizontally in `.office` (|left gap − right gap| ≤ 2 px).
6. Click `Uzaklaştır` (−). Assert: `canvasWidth()` = `minWidth`.
7. Click `Uzaklaştır` again. Assert: `canvasWidth()` stays `minWidth` (lower clamp).
8. Click `Pencereye sığdır`. Assert: `canvasWidth()` = `fitWidth`.

### TC-02: Mouse wheel zoom and the upper clamp
1. Move the mouse over the centre of `.office` and send one wheel event with `deltaY = -100`. Assert: `canvasWidth()` = `zoomStep1` and the page itself did not scroll (`window.scrollY` unchanged).
2. Send one wheel event with `deltaY = +100`. Assert: `canvasWidth()` = `fitWidth` (701 → 1153 → 701 can land on a rounded value; accept ±2 px).
3. Send 12 wheel events with `deltaY = -100`. Assert: `canvasWidth()` = `maxWidth` (upper clamp 10×).
4. Click `Yakınlaştır`. Assert: `canvasWidth()` stays `maxWidth`.
5. Move the mouse over the HUD chip `14 ajan` and send `deltaY = +100`. Assert: the canvas zooms out one step (the wheel handler is on the whole `.office`, including the HUD and starfield).
6. Click `Pencereye sığdır`. Assert: `canvasWidth()` = `fitWidth`.

### TC-03: Pan by dragging
1. Click `Yakınlaştır` once (width `zoomStep1`). Record `L0 = canvasLeft()`.
2. Press the mouse on an empty-canvas point (> 30 art px from every `__hits` entry), move by `dragDx` in 8 steps, release.
3. Assert: `canvasLeft()` > `L0`, moved in the drag direction. Record the actual delta (the code adds the pointer delta; expected ≈ 80 px ± 2).
4. Assert: no AgentPanel opened and the canvas cursor is `grab` after release.
5. Open the CEO panel (click its `__hits` point), then drag on the canvas by `dragDx`. Assert: the aside `Ajan CEO / Orkestratör` **stays open** after the drag. Close it with `Kapat`.
6. Press the mouse on the starfield **outside** the canvas rect (inside `.office`, for example 10 px from its top-right corner) and drag by `dragDx`. Assert: `canvasLeft()` is unchanged (pan handlers live only on the canvas).
7. Click `Pencereye sığdır`. Assert: `canvasWidth()` = `fitWidth` and pan is reset: the canvas is centred again (same check as TC-01 step 5).

### TC-04: Auto-fit vs manual zoom on resize
1. With the fit state, resize the viewport to 1200x800. Assert: `canvasWidth()` changes (auto-fit follows the resize) and the canvas stays centred.
2. Click `Yakınlaştır` (manual mode). Record the width `Wm`. Resize to 1440x900. Assert: `canvasWidth()` stays `Wm` (manual zoom turns auto-fit off).
3. Click `Pencereye sığdır`. Assert: `canvasWidth()` = `fitWidth` (auto-fit back on). Resize to 1200x800 and back to 1440x900. Assert: the width follows each resize and ends at `fitWidth`.

### TC-05: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `+` (title `Yakınlaştır`) | click | width +452 px per step at dpr 1, max `maxWidth` |
| `−` (title `Uzaklaştır`) | click | width −452 px per step, min `minWidth` |
| `Pencereye sığdır` | click | width `fitWidth`, pan reset, auto-fit on |

### TC-06: Accessibility checks (expected behaviour, currently failing)
Record each failure as **KNOWN DEFECT**. These count as expected failures and do not block the run.
- `getByRole('button', { name: 'Yakınlaştır' })` resolves to the zoom-in button. **KNOWN DEFECT: the accessible name is `+`; `Yakınlaştır` is only a `title`. Expected: an `aria-label="Yakınlaştır"`.**
- `getByRole('button', { name: 'Uzaklaştır' })` resolves to the zoom-out button. **KNOWN DEFECT: the accessible name is `−` (U+2212); `Uzaklaştır` is only a `title`.**
- Passing check (must pass): `getByRole('button', { name: 'Pencereye sığdır' })` resolves to exactly one button.
- Keyboard zoom and pan: focus the office (Tab) and press `+`, `-` and the arrow keys. Expected: the zoom or pan changes. **KNOWN DEFECT: the canvas is not focusable and there are no keyboard handlers; only the three tool buttons can be reached by Tab.**
- Tab to each tool button and press Enter. Assert (must pass): each one performs its click action (TC-05 results).

## Assertions
- [ ] Widths: fit 701, +1 step 1153, +2 steps 1605, min 452, max 4520 (dpr 1, 1440x900).
- [ ] Wheel zooms by one step per event and does not scroll the page.
- [ ] Drag on canvas pans and does not select or deselect; drag on starfield does not pan.
- [ ] `Pencereye sığdır` restores the fit, re-centres and turns auto-fit back on.
- [ ] Known defects recorded: zoom buttons' accessible names, no keyboard zoom or pan.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Page initial load (fit)
- Zoomed in two steps
- Minimum zoom
- Panned state
- Accessibility tree snippet for the three tool buttons

## Pass criteria
All TCs above pass (TC-06 failures recorded as known defects) AND no unexpected console/network errors.
