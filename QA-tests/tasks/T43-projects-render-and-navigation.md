# T43-projects-render-and-navigation: Projeler view renders, read-only card checks, empty state, responsive layout

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `projects`) |
| Source | `apps/frontend/src/ui/Projects.tsx` |
| Flow | Navigate Office -> Projeler (desktop sidebar and mobile drawer); verify the static layout, the existing `hesapmakinesi` card, the empty state, and narrow-viewport wrapping |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 34 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The token moves to sessionStorage key `as_token` and the hash is removed from the URL. The app lands on Office. Click the sidebar button `Projeler` (exact-name role locator: `getByRole('button', { name: 'Projeler', exact: true })`). A reload returns to Office, so after every reload click `Projeler` again.
- The runner uses its own isolated browser context.
- Seed: project `hesapmakinesi` is registered (a non-git folder under the authorized work root). Its checked agents are `CEO / Orkestratör (S1)` and `Yazılım Geliştirici (S2)`.
- **Read-only task.** It must not add or remove projects and must not toggle any checkbox. The empty-state check uses a network intercept only.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation. Never click `Kaldır` on any card in this task.

## Test data
- `viewportDesktop = 1280 × 800`
- `viewportTablet = 768 × 1024`
- `viewportMobile = 375 × 812`
- `viewportNarrow = 320 × 640`
- `introText` starts with `Proje, ajanların üzerinde çalışabileceği bir klasördür (genelde bir git deposu).`
- `placeholder = "/tam/klasör/yolu (izin verilmiş bir klasörün içinde)"`
- `agentCaption = "Bu projede çalışmasına izin verilen ajanlar (diğerleri reddedilir):"`
- `emptyText = "Henüz proje yok. Ayarlar'dan bir klasöre izin verin, sonra proje bulun veya ekleyin."`
- `typedProbe = "relative/enter-probe"` (typed only, never submitted with Ekle)
- 14 expected checkbox names: `CEO / Orkestratör (S1)`, `Proje Yöneticisi (S1)`, `Yazılım Geliştirici (S2)`, `Kıdemli Geliştirici (S2)`, `Araştırmacı (S1)`, `Tasarımcı (S1)`, `DevOps Mühendisi (S1)`, `QA Mühendisi (S1)`, `İçerik Araştırmacısı (S1)`, `İçerik Stratejisti (S1)`, `Senaryo Yazarı (S1)`, `Görsel Yönetmen (S1)`, `Medya Yapımcısı (S1)`, `İçerik Kalite Kontrol (S1)`

## Steps

### TC-01: Happy path — Reach Projeler from Office (desktop)
1. Set viewport `viewportDesktop`. Open `http://localhost:8799/#token=${QA_TOKEN}`.
2. Assert: the Office view is shown and the URL no longer contains `#token=`.
3. Click the sidebar button **`Projeler`**.
4. Assert: the top bar heading reads `Projeler`.
5. Assert: `GET /api/projects` returns 200, and one `GET /api/git/status?path=...` request is sent per listed project.
6. Assert: the paragraph `.intro` starts with `introText` and mentions `Ayarlar`.
7. Assert: a card with the bold text `Proje ekle` contains, in this order: a textbox with placeholder `placeholder`, a button **`Ekle`**, and a button **`Git depolarını bul`**, all on one row.
8. Assert: no `⚠` error box is visible.

### TC-02: Existing project card — `hesapmakinesi` (read-only)
1. Locate the project card whose bold name is exactly `hesapmakinesi`.
2. Assert: the card shows a `Kaldır` button at the top right. Do NOT click it.
3. Assert: under the name, a monospace line shows the full absolute path of the folder, which ends with `/hesapmakinesi`. Record its parent folder as `<work-root>` for other tasks. Do not write it into any file.
4. Assert: the card contains no line starting with `⎇` (the folder is not a git repo).
5. Assert: the caption `agentCaption` is visible.
6. Assert: the card contains exactly 14 checkboxes, each wrapped in a `<label>` whose accessible names match the 14 expected names (in any order).
7. Assert: exactly `CEO / Orkestratör (S1)` and `Yazılım Geliştirici (S2)` are checked. All 12 others are unchecked.
8. Assert: if other project cards exist (for example from parallel runners), the cards are sorted by name in ascending order.

### TC-03: Path input behaviour without submitting
1. Click the path textbox and type `typedProbe`.
2. Press **Enter**.
3. Assert: no `POST /api/projects` request is sent, no error box appears, and the textbox still contains `typedProbe` (there is no `<form>`, so Enter does nothing).
4. Clear the textbox. Assert: it is empty and the placeholder is visible again.

### TC-04: Empty state (intercept only)
1. Install a network intercept on `GET **/api/projects` (exact path, not `/discover`) that responds `200` with body `[]`.
2. Reload, then click **`Projeler`**.
3. Assert: no project card is rendered and the grey text `emptyText` is visible below the `Proje ekle` card.
4. Assert: no `GET /api/git/status` request is sent.
5. Remove the intercept. Reload, then click **`Projeler`**. Assert: the `hesapmakinesi` card is back.

### TC-05: Mobile navigation and narrow layout
1. Set viewport `viewportTablet`. Reload. Assert: the sidebar is hidden (off-canvas). Open the hamburger in the top bar, then click **`Projeler`** in the drawer.
2. Assert: the drawer closes, the heading reads `Projeler`, and `document.documentElement.scrollWidth` equals `768`.
3. Set viewport `viewportMobile`. Assert: the textbox and `Ekle` are on row 1, and `Git depolarını bul` wraps to row 2.
4. Assert: `document.documentElement.scrollWidth` equals `375`. The `hesapmakinesi` path element's bounding box stays inside its card's box. The path wraps onto several lines (breaks can fall mid-word).
5. Set viewport `viewportNarrow`. Assert: `document.documentElement.scrollWidth` equals `320`. The `Kaldır` button's right edge is ≤ 320 and lies inside the card. All 14 checkbox labels wrap inside the card.
6. Restore `viewportDesktop`.

### TC-06: Known defects & observations
- **Placeholder-only accessible name.** The path textbox has no `<label>`, `aria-label` or `aria-labelledby`. Its accessible name comes only from the placeholder. Expected: a persistent label such as `Klasör yolu`. Mark **FAIL — known defect (a11y: placeholder-only label on path input)**.
- **Console noise for a non-git project.** `GET /api/git/status` for `hesapmakinesi` returns 400, and the console logs `Failed to load resource: the server responded with a status of 400 (Bad Request)`. The UI correctly shows no git line and no hint. Expected: no failed request for non-git folders, or a quiet `git deposu değil` hint. Mark **FAIL — known defect (git-status 400 console error for non-git folder)**.
- **Placeholder truncated.** At 375px and 320px the placeholder text is cut off inside the input. Record this as an observation with a screenshot.
- `Proje ekle` is a `<b>`, not a heading, and the controls are not inside a `<form>`. Record this as an observation (heading navigation skips the section).

## Assertions
- [ ] `Projeler` is reachable from the sidebar (desktop) and from the hamburger drawer (≤ 768px).
- [ ] Intro, the `Proje ekle` card, the textbox with the exact placeholder, `Ekle` and `Git depolarını bul` are rendered.
- [ ] The `hesapmakinesi` card shows its name, full path, `Kaldır`, the caption and 14 checkboxes, with only CEO and Yazılım Geliştirici checked.
- [ ] A non-git project shows no `⎇` line.
- [ ] Enter in the path textbox sends no request.
- [ ] The empty state text renders when the list is `[]`.
- [ ] No horizontal overflow at 768, 375 and 320px. Long paths wrap inside the card.
- [ ] Known defects recorded: placeholder-only label; git-status 400 console error.
- [ ] No console errors in DevTools at any step, except the known git-status 400.
- [ ] No failed network requests (no 4xx/5xx), except `GET /api/git/status` 400 for non-git projects.

## Screenshots required
- Projeler initial load at 1280px
- `hesapmakinesi` card close-up showing the checked boxes
- Empty state (TC-04)
- Open hamburger drawer at 768px
- 375px and 320px layouts (path wrap, truncated placeholder)

## Pass criteria
All functional TCs (TC-01 to TC-05) pass AND no unexpected console/network errors AND no project or checkbox state was changed. TC-06 known defects are reported, not blocking.
