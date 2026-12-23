# T32-comms-composer-validation: Form validation — comms-compose (Gönder enable rules, Enter key, length, trimming)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `comms`) |
| Source | `apps/frontend/src/ui/Comms.tsx` (client), `apps/backend/app/comms.py` (server: `strip()`, empty check, `MAX_TEXT = 4000`) |
| Flow | Type a message and watch `Gönder` go from disabled to enabled. Clear the text or use whitespace only and it is disabled again. |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no. Every POST in this task is intercepted and fulfilled by a `page.route` mock, so nothing is stored. |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799`.
- Token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on Office. Click the sidebar button `İletişim` (`getByRole('button', { name: 'İletişim', exact: true })`). Assert: `h1` is `İletişim`. A reload returns to Office.
- The runner uses its own isolated browser context (viewport 1280x800).
- **Mock guard (required before any click on `Gönder` in this task):** install `page.route('**/api/messages', route => route.request().method() === 'POST' ? route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }) : route.continue())`, and record every intercepted POST body. If the guard is not active, do not click `Gönder`. Real sends belong only to T33.
- Never mock a `401`. `api.ts` clears the token and reloads on 401, which would end the session.
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token-rotation control.

## Test data
- `input` = `getByPlaceholder('ajana mesaj (sonraki görevle birlikte iletilir)')`
- `send` = `getByRole('button', { name: 'Gönder', exact: true })`
- `validText = "Merhaba, QA testi icin kisa not"`
- `singleChar = "x"`
- `emptyRequired = ""`
- `spacesOnly = "   "` (3 spaces)
- `tabOnly = "\t"`
- `newlineOnly = " \n "` (paste it with `fill`, since an `<input>` drops newlines. Expected: it becomes spaces only, so the button stays disabled)
- `padded = "  merhaba  "`
- `overLimit = 5000 × "a"` (server cap `MAX_TEXT = 4000`)
- `exactLimit = 4000 × "b"`
- `unicodeText = "Çalışma ğüşiöç 🚀 <b>bold</b>"`

## Steps

### TC-01: Happy path — Valid text enables Gönder and submits (mocked)
1. Install the mock guard. Assert: `input` is empty and `send` is disabled.
2. Fill `input` with `validText`. Assert: `send` is enabled, with computed `cursor: pointer` and `opacity: 1`.
3. Click **`Gönder`**.
4. Assert: exactly one POST to `/api/messages` was intercepted with body `{ "to": "developer", "text": "Merhaba, QA testi icin kisa not" }`.
5. Assert: `input` is now empty, `send` is disabled again, no `⚠` error box is shown, and a follow-up real `GET /api/messages` returns 200.

### TC-02: Form validation — `comms-compose` enable/disable matrix
There is no visible error message anywhere. The only validation signal is the disabled state of `Gönder` (`disabled={!text.trim()}`).

| Input value | `Gönder` state | Disabled style | Visible error |
|---|---|---|---|
| `emptyRequired` (on load) | disabled | `cursor: not-allowed`, `opacity: 0.45` | none |
| `spacesOnly` | disabled | same | none |
| `tabOnly` | disabled | same | none |
| `newlineOnly` | disabled | same | none |
| `singleChar` | enabled | `cursor: pointer`, `opacity: 1` | none |
| `padded` | enabled | `cursor: pointer`, `opacity: 1` | none |
| `validText`, then cleared to `""` | disabled again | `cursor: not-allowed`, `opacity: 0.45` | none |

For each row: fill `input` with the value, read `send.isDisabled()` and the computed `cursor`/`opacity`, and assert them. For the disabled rows, also `force`-click `send` and assert that no POST was intercepted.

### TC-03: Enter key does not send (known defect)
1. Fill `input` with `validText`. Press `Enter` in `input`.
2. Assert: no POST to `/api/messages` was intercepted, `input` still holds `validText`, and no error box appears.
3. **Known defect (UX, medium): pressing Enter does not send.** There is no `<form>` and no key handler. Only a click on `Gönder` sends. Record it as a known defect.
4. Clear `input`.

### TC-04: Untrimmed text is posted (known defect)
1. Fill `input` with `padded`. Click **`Gönder`** (mocked).
2. Assert: the intercepted body is `{ "to": "developer", "text": "  merhaba  " }`, with the spaces kept.
3. **Known defect (data, low): the client posts untrimmed text.** The server trims it (`comms.py` `text.strip()`, see T33 TC-01), so the stored text is clean, but the client and server rules differ. Record it as a known defect.

### TC-05: No client max length (known defect)
1. Assert: `input` has no `maxlength` attribute.
2. Fill `input` with `overLimit`. Assert: `input.value.length === 5000` and `send` is enabled.
3. Click **`Gönder`** (mocked). Assert: the intercepted body `text` has length 5000.
4. **Known defect (data, medium): there is no client max length, and the server silently cuts the text to 4000 characters** (`text[:MAX_TEXT]` in `comms.py`). There is no counter and no warning, so the user loses 1000 characters without noticing. Record it as a known defect. Do not send it for real.
5. Fill `exactLimit`, click **`Gönder`** (mocked), and assert the body `text` length is 4000.

### TC-06: Negative & edge cases (mocked)
- Unicode and markup: fill `unicodeText` and click **`Gönder`**. Assert: the body `text` equals `unicodeText` byte-for-byte. Then mock the next `GET /api/messages` to return `[{ "id": "qa-mock-1", "ts": <now seconds>, "sender": "user", "recipient": "developer", "text": "Çalışma ğüşiöç 🚀 <b>bold</b>", "read": false, "task_id": null }]`. Remount the view (sidebar `Ofis`, then `İletişim`). Assert: the card text shows the literal `<b>bold</b>` (escaped, not bold), and the meta line reads `siz → Yazılım Geliştirici · <time> · okunmadı`. Remove the GET mock afterwards.
- Double-click guard: fill `validText` and double-click `Gönder` quickly. Record how many POSTs were intercepted. **Expected: 1.** The button has no in-flight disabled state, so 2 is a defect (it would create duplicate messages for real). Record the count.
- Recipient carried in the body: select `qa`, fill `validText`, click **`Gönder`**. Assert: the body `to` is `"qa"`, and after success `Alıcı` is still `qa` (only the text is cleared).
- Remove the mock guard at the end (`page.unroute('**/api/messages')`).

## Assertions
- [ ] `Gönder` is disabled for empty or whitespace-only input and enabled for any non-whitespace character.
- [ ] Disabled style is `cursor: not-allowed` + `opacity: 0.45`. Enabled style is `cursor: pointer` + `opacity: 1`.
- [ ] A successful (mocked) submit clears the input, keeps the recipient, disables `Gönder` and reloads the list.
- [ ] Known defects recorded: Enter does not send, untrimmed text posted, no maxlength / silent 4000-char cut, and a double-click result if more than 1 POST.
- [ ] No real `POST /api/messages` reached the backend in this task.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except where explicitly expected.

## Screenshots required
- Disabled `Gönder` with whitespace-only input (TC-02)
- Enabled `Gönder` with `singleChar` (TC-02)
- Input after pressing Enter, text still present (TC-03)
- Input holding 5000 characters (TC-05)

## Pass criteria
All TCs above pass AND no unexpected console/network errors AND no real message was stored. Known defects are reported but do not fail the run.
