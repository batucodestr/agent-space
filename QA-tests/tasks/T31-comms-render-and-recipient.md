# T31-comms-render-and-recipient: Open İletişim, check the composer and list, and pick a recipient

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `comms`) |
| Source | `apps/frontend/src/ui/Comms.tsx` |
| Flow | Open Comms from the sidebar `İletişim`, see the intro, the composer and the list or empty state, and pick a recipient from `Alıcı` |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (read-only; `Gönder` is never clicked in this task) |
| Estimated steps | 22 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office (`h1` = `Ofis`). Reach this view with the sidebar button `İletişim` (`getByRole('button', { name: 'İletişim', exact: true })`). A reload returns to Office.
- The runner uses its own isolated browser context (viewport 1280x800). Other runners share the same backend, so the message list can change while this task runs.
- 14 seeded agents exist (`GET /api/agents` returns them). Messages may or may not exist.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token-rotation control. Never click `Gönder` in this task.

## Test data
- `recipientValid = "qa"` (option text `QA Mühendisi`)
- `recipientDefault = "developer"` (option text `Yazılım Geliştirici`)
- `expectedOptions` (value → text, in this order):
  `ceo` → `CEO / Orkestratör`, `project_manager` → `Proje Yöneticisi`, `developer` → `Yazılım Geliştirici`, `senior_developer` → `Kıdemli Geliştirici`, `researcher` → `Araştırmacı`, `designer` → `Tasarımcı`, `devops` → `DevOps Mühendisi`, `qa` → `QA Mühendisi`, `content_researcher` → `İçerik Araştırmacısı`, `content_strategist` → `İçerik Stratejisti`, `scriptwriter` → `Senaryo Yazarı`, `visual_director` → `Görsel Yönetmen`, `media_producer` → `Medya Yapımcısı`, `content_qa` → `İçerik Kalite Kontrol`
- `placeholder = "ajana mesaj (sonraki görevle birlikte iletilir)"`
- `intro = "Ajanlara kısa mesaj bırakın; mesaj ajanın bir sonraki görevinde kendisine iletilir. Ajanların birbirine ve size yazdıkları da burada görünür."`

## Steps

### TC-01: Happy path — Open İletişim and see the page
1. Open the entry URL. Assert: `h1` is `Ofis`.
2. Click the sidebar button `İletişim`.
3. Assert: topbar `h1` is `İletişim`. The subtitle `Sizinle ajanlar arasındaki mesajlar` is visible. The document title is `Agent Space`. The URL path is still `/` (no routing).
4. Assert: the intro paragraph text equals `intro`.
5. Assert: the `Canlı` badge is visible.
6. Assert: exactly one `GET /api/messages` is sent on mount, and it returns 200 with a JSON array.
7. Assert: the composer card holds, in one row, the combobox `Alıcı`, the text input with placeholder `placeholder`, and the button `Gönder`.
8. Assert: `Gönder` is disabled (the input is empty).
9. If the GET array is empty: assert `Henüz mesaj yok.` is visible and no message cards render. If it is not empty: assert `Henüz mesaj yok.` is absent and the number of message cards equals the array length.
10. For each rendered card, assert the meta line matches `<sender> → <recipient> · <time> · okundu|okunmadı`, where the id `user` renders as `siz` and other ids render as their agent name (for example `QA Mühendisi`). The second line is the message text.
11. Assert: cards are in the order the API returned them (newest first, since the backend sorts by `ts` descending). No client-side re-sort happens.
12. Assert: no card has any row action (no delete, edit or mark-read button).

### TC-02: Recipient select — options and default
1. Assert: `getByRole('combobox', { name: 'Alıcı' })` has exactly 14 options, and the values and texts match `expectedOptions` in order.
2. Assert: the selected value is `recipientDefault` and the visible text is `Yazılım Geliştirici`.
3. Select `recipientValid`. Assert: value is `qa` and the visible text is `QA Mühendisi`.
4. Select `ceo`. Assert: value is `ceo`. Then select `developer` again. Assert: value is `developer`.
5. Assert: changing the recipient sends no network request, and the text input keeps its value (type `x` first, change the recipient, assert the input is still `x`, then clear it).
6. Click sidebar `Ofis`, then sidebar `İletişim`. Assert: `Alıcı` is back to `developer` (component state resets on remount) and the input is empty.
7. There is no `user` / `siz` option. Assert: no option has value `user`.

### TC-03: Accessibility of the composer
1. Assert: the combobox accessible name is `Alıcı` (from `aria-label`).
2. **Known defect (a11y, low):** the `Alıcı` select has no visible label. It is only an `aria-label`. Record it as a known defect and do not fail the run.
3. Assert: the text input has no `aria-label`, no `aria-labelledby`, no associated `<label>`, and no `id`/`name`. Its accessible name comes only from the placeholder.
4. **Known defect (a11y, medium):** the message input is unlabeled. Its only name is the placeholder, which disappears once the user types. Record it as a known defect.
5. Tab from the `Alıcı` select. Assert: focus moves to the text input, and then to `Gönder` only when `Gönder` is enabled (a disabled button is skipped).

### TC-04: Hardcoded default recipient (robustness)
The recipient state starts as the hardcoded `useState("developer")`. It does not come from the agent list, and there is no `NoOpt` placeholder.
1. Read the source fact: `Comms.tsx` line 9 sets `useState("developer")`, and the `<select>` has no placeholder option. Record **known defect (robustness, low): hardcoded default recipient.**
2. Only if `window.__store` exists (DEV build): run `window.__store.setState({ agents: {} })` while on İletişim. Assert: the `Alıcı` select has 0 options and renders as a blank box with no placeholder text. Then, install a `page.route('**/api/messages', …)` that **fulfills** POST with `200 {}` and does not forward it. Type `QA T31 probe` and click `Gönder`. Assert: the captured POST body has `to: "developer"` even though no such option is shown. This confirms the defect. Reload the page afterwards to restore real agents.
3. If `window.__store` is not present (production build): mark step 2 as `skipped (no DEV store)`, and keep the known defect from step 1 based on the source.

## Assertions
- [ ] `h1` is `İletişim` after clicking the sidebar `İletişim` button, and the URL path stays `/`.
- [ ] Intro text, `Canlı` badge, composer row and `Gönder` (disabled) are visible.
- [ ] `GET /api/messages` returns 200 on mount.
- [ ] The empty state `Henüz mesaj yok.` shows exactly when the list is empty.
- [ ] Message cards show `siz` for the user and agent names for agents, plus `okundu` or `okunmadı`.
- [ ] `Alıcı` has 14 options in the listed order, and `developer` is the default.
- [ ] Known defects recorded: unlabeled message input, no visible label on `Alıcı`, hardcoded default recipient.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except where explicitly expected.

## Screenshots required
- Page initial load on İletişim (TC-01 step 7)
- `Alıcı` dropdown opened (TC-02 step 1)
- `Alıcı` set to `QA Mühendisi` (TC-02 step 3)
- Empty-agents select (TC-04 step 2, DEV only)

## Pass criteria
All TCs above pass AND no unexpected console/network errors. Known defects are reported but do not fail the run.
