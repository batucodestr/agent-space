# T66-terminal-responsive-and-a11y: Responsive layout (1280 / 800 / 375) and keyboard / screen-reader access

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `terminal`) |
| Source | `apps/frontend/src/ui/Terminal.tsx`, `apps/frontend/src/ui/Shell.tsx` (`Menüyü aç`), `.split-2` rules in the app stylesheet |
| Flow | Responsive: at 820px or less the two columns stack and the sidebar becomes off-canvas. Accessibility of the input, run rows and errors. |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token). The app lands on Office. Click `getByRole('navigation', { name: 'Ana menü' }).getByRole('button', { name: 'Terminal', exact: true })`. A reload returns to Office. The runner uses its own isolated browser context.
- **Stub (for deterministic rows and output; no real command runs):**
  - `GET /api/runs` → `[{"id":"qa-r1","command":"echo qa-t66-one","cwd":"/qa/l3","actor":"user","server_id":null,"status":"finished","exit_code":0,"started":2},{"id":"qa-r2","command":"ls qa-t66-missing","cwd":"/qa/l3","actor":"user","server_id":null,"status":"finished","exit_code":1,"started":1}]`
  - `GET /api/runs/qa-r1` → that run plus `"output": [40 lines "qa-t66 line 01" … "qa-t66 line 40"]`. `GET /api/runs/qa-r2` → that run plus `"output":["ls: qa-t66-missing: No such file or directory"]`.
  - `GET /api/approvals?status=pending` → `[]`. `GET /api/roots` → `[{"path":"/qa/l3","level":3}]`. `GET /api/projects` → `[]`.
  - `POST /api/exec` → `403 {"detail":"bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)"}` (used only to raise the error box). **Always fulfill.**
- **Safety:** never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.

## Test data
- Viewports: `wide = 1280×800`, `narrow = 800×900`, `mobile = 375×740`
- `cmdInput = getByRole('textbox', { name: 'komut (seçili klasörde sizin adınıza çalışır)' })`
- `runsCard = page.locator('div:has(> b:text-is("Çalıştırmalar"))')`, `runRows = runsCard.locator('> div[style*="cursor: pointer"]')`
- `outputCard = page.locator('div:has(> pre)')`
- `minOutputHeight = 150` px (acceptable minimum for a live output pane on mobile)

## Steps

### TC-01: Happy path: wide layout (1280)
1. Set viewport `wide`. Open the app and click **`Terminal`**.
2. Assert: `getComputedStyle(.split-2).gridTemplateColumns` starts with `260px ` (observed `260px 756px`). The runs card is to the left of the controls (`runsCard.boundingBox().x` < `cmdInput.boundingBox().x`).
3. Assert: the `Menüyü aç` button is not visible and the sidebar `nav[aria-label='Ana menü']` is visible in-flow.
4. Click the `echo qa-t66-one` row. Assert: `GET /api/runs/qa-r1` fires, the header reads `echo qa-t66-one — finished (çıkış kodu 0)`, and the `<pre>` shows 40 lines, scrollable inside the card (`pre.scrollHeight > pre.clientHeight` or the card is tall enough to show all).
5. Assert: no horizontal page scroll (`document.scrollingElement.scrollWidth <= innerWidth`).

### TC-02: Narrow layout (800)
1. Set viewport `narrow`, reload, and click `Terminal` via the menu (step 3).
2. Assert: `.split-2` computes to a single column (one track, about 776px) and `runsCard` sits **above** the controls (`runsCard.y + runsCard.height <= cmdInput.y`).
3. Assert: the sidebar is off-canvas. Click `getByRole('button', { name: 'Menüyü aç' })`. Assert: `.sidebar.open` and `.scrim.open` are present. Click `Terminal`. Assert: the sidebar closes and `h1` = `Terminal`.
4. Assert: no horizontal page scroll (`scrollWidth` = 800).

### TC-03: Mobile layout (375)
1. Set viewport `mobile`, reload, open the menu and click `Terminal`.
2. Assert: single column (about 351px). `Makine` and `Çalışma klasörü` share one row (same `y` ±4px). `cmdInput` and `Çalıştır` share the next row. No horizontal page scroll.
3. Assert: every interactive control (`Makine`, `Çalışma klasörü`, `cmdInput`, `Çalıştır`) is fully inside the viewport width.
4. Select `echo qa-t66-one`. Measure `outputCard.boundingBox().height`.
5. **Expected:** height ≥ `minOutputHeight`, with at least 5 output lines visible without scrolling the page. **Observed (analysis):** about 55px tall, because the page column has `overflow: hidden` and the runs card plus controls take the space. If the height is below `minOutputHeight`, mark **FAIL: known defect (live output pane is tiny at 375px)**.
6. Assert: the output remains reachable. Either `pre` scrolls internally or the page scrolls. If neither lets the user reach line 40, escalate to **FAIL: blocking (output unreachable on mobile)**.

### TC-04: Accessibility: command input label. Currently FAILS.
1. At `wide`, inspect `cmdInput`. Assert: it has an associated `<label>`, an `aria-label` or an `aria-labelledby`.
2. Observed: none. Its accessible name comes only from the placeholder, which disappears once the user types. Mark **FAIL: known defect (a11y: unlabeled command input)**.
3. Assert (passes today): `Makine` and `Çalışma klasörü` selects have `aria-label`s that match their names.

### TC-05: Accessibility: run rows keyboard reachability. Currently FAILS.
1. Focus `cmdInput`, then press **Shift+Tab** / **Tab** repeatedly through the whole view (max 30 presses), recording `document.activeElement` each time.
2. **Expected:** each run row (`echo qa-t66-one`, `ls qa-t66-missing`) receives focus, or a button inside it does. **Enter** or **Space** on a focused row selects it (header updates).
3. Observed: rows are plain `div`s with `onClick` only, with no `role`, no `tabIndex` and no key handler. They never receive focus. Mark **FAIL: known defect (a11y: run rows not keyboard reachable)**.
4. Assert: the rows are not exposed as buttons or options (`getByRole('button', { name: /echo qa-t66-one/ })` count = 0). This confirms the defect.
5. Assert (passes today): Tab order reaches `Makine` → `Çalışma klasörü` → `cmdInput` → `Çalıştır` in that order.

### TC-06: Accessibility: error announcement. Currently FAILS.
1. Fill `echo qa-t66-err`, click **`Çalıştır`** (stubbed 403).
2. Assert: the `⚠ bu klasörün izin seviyesi 2; bu işlem için 3. seviye gerekli (Ayarlar › İzin verilen klasörler)` box is visible at all three viewports without horizontal overflow (the text wraps).
3. Assert: the box (or an ancestor) has `role="alert"` or `aria-live`. Observed: neither. Mark **FAIL: known defect (a11y: Err has no role=alert)**. Use the same defect id as T63 TC-03 step 10.
4. Assert: `getByRole('alert')` count = 0 today (evidence).

### TC-07: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Menüyü aç` (≤ 820px) | click | `.sidebar.open` and `.scrim.open` |
| scrim | click | sidebar closes |
| run row | click | selects the run, `GET /api/runs/{id}` once |
| run row | Tab + Enter | expected: selects (FAILS today) |

## Assertions
- [ ] 1280: two columns (`260px` + rest). 800 and 375: one column with the runs card above the controls.
- [ ] No horizontal overflow at any width. The sidebar is off-canvas at ≤ 820px and opens with `Menüyü aç`.
- [ ] Known defects recorded: tiny output pane at 375px, unlabeled command input, run rows not keyboard reachable, `Err` without `role="alert"`.
- [ ] No stubbed request reached the real backend.
- [ ] No console errors in DevTools at any step, except the stubbed exec 403 resource error.
- [ ] No failed network requests (no 4xx/5xx) except the stubbed exec 403.

## Screenshots required
- 1280 with `echo qa-t66-one` selected
- 800 stacked layout and the open off-canvas sidebar
- 375 layout with the output card height visible (defect evidence)
- Error box at 375

## Pass criteria
TC-01, TC-02, TC-03 steps 1–4 and 6, TC-04 step 3, TC-05 step 5, and TC-06 step 2 pass AND no unexpected console/network errors. TC-03 step 5, TC-04 steps 1–2, TC-05 steps 2–4 and TC-06 steps 3–4 are expected to FAIL (known defects) and are reported, not blocking.
