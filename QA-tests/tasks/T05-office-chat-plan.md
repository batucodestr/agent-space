# T05-office-chat-plan: Office chat: routing mode, example chips, send a task, read and close plan cards

| Field | Value |
|---|---|
| Route | `/` (view `office`, no URL routing) |
| Source | `apps/frontend/src/office/OfficeChat.tsx` (router: `apps/backend/app/dispatch.py`) |
| Flow | Switch routing mode (persists); click an example chip; type a task and send it (button or Enter) to get a plan card; Vazgeç; Orkestratöre ver; folder plan; collapse/reopen chat |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (`POST /api/dispatch/plan` only plans; `Onayla ve başlat` is never clicked here) |
| Estimated steps | 40 |

## Preconditions
- App running at `http://localhost:8799`. Open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` env var; never write a literal token).
- Token holder (role `anonymous`). The runner uses its **own fresh isolated browser context** (viewport 1440x900), so `localStorage.as_chat_mode` starts unset and the chat has 0 messages.
- Seed state: 1 project `hesapmakinesi` (member `ceo`); no folder named `deneme` exists under `<work-root>` (the backend's authorized work root). If `<work-root>/deneme` exists, TC-05 expects `deneme (klasör bulundu)` instead of `deneme (yeni klasör)`.
- Safety: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, token rotation, or anything paid or external. **Never click `Onayla ve başlat` or `Bu projede başlat` in this task** (T06 covers them with throwaway data). Close every plan card with `Vazgeç`.

## Test data
- `chips = ["deneme klasörüne python ile basit bir hesap makinesi yaz", "Rakiplerimizi araştır ve rapor hazırla", "Backend'deki hataları incele", "Instagram için içerik üret"]`
- `orchText = "Rakiplerimizi araştır ve rapor hazırla"`
- `directText = "Instagram için içerik üret"`
- `folderText = "deneme klasörüne python ile basit bir hesap makinesi yaz"`
- `ambiguousText = "qwzx"`
- `tooShortText = "ab"` (passes the client check but is rejected by the server: fewer than 3 characters)
- `whitespace = "   "`, `empty = ""`
- Locators: chat region `getByRole('region', { name: 'Ofis sohbeti' })`; input `getByRole('textbox', { name: 'Görev yazın' })`; send `region.getByRole('button', { name: 'Gönder' })` (always scope to the region; the AgentPanel also has a `Gönder`)
- Plan card = `.chat-msg.plan` (newest = last)

## Steps

### TC-01: Happy path: orchestrator plan from typed text
1. Open the start URL. Assert: `h1` is `Ofis`; the region `Ofis sohbeti` shows the header `Ofis sohbeti — görevi doğal dille yazın`.
2. Assert: group `Yönlendirme` contains `Orkestratör üzerinden` (class `on`) and `Doğrudan uzman` (no `on`); the hint contains `orkestratöre gider; o işi parçalayıp ilgili ajanlara dağıtır`; 4 chip buttons with the `chips` texts are visible.
3. Assert: `Gönder` is disabled and the input placeholder is `Örn. deneme klasörüne python ile hesap makinesi yaz…`.
4. Fill the input with `orchText`. Assert: `Gönder` is enabled.
5. Click `Gönder`.
6. Assert: `POST /api/dispatch/plan` returns 200 with request body `{text: orchText, mode: "orchestrator"}`; the response contains `router: "rule-based keywords (not an LLM)"`.
7. Assert: the input is cleared; a user bubble `.chat-msg.me` with text `orchText` appears; the hint and all 4 chips are gone.
8. Assert, on the newest plan card: badge `Orkestratör`; bold label `Araştırma`; `· Yönetim`; flow `CEO / Orkestratör` `→` `Araştırmacı`; row `Proje` = `hesapmakinesi`; no `Klasör` row.
9. Assert: the card notes (`.sub.warn`) include a line starting `Görevler orkestratör üzerinden dağıtılıyor: görev CEO / Orkestratör ajanına gidiyor` and a line containing `ajanının doğrulanmış bir çalışma ortamı yok`.
10. Assert: the buttons are exactly `Onayla ve başlat` and `Vazgeç`, with **no** `Orkestratöre ver`.
11. Assert: the footer `Yönlendirme anahtar kelime kurallarıyla yapılır (yapay zekâ modeli değildir); işi asıl yapan ajanlar sizin bağladığınız modelle çalışır.` is present.
12. Click `Vazgeç`. Assert: the card gets class `dim`, shows `Kapatıldı.`, and has no action buttons; no network request was sent by this click.

### TC-02: Form validation: `office-chat-input`
| Input | Action | Expected |
|---|---|---|
| `""` | inspect | `Gönder` disabled |
| `"   "` | inspect | `Gönder` disabled |
| `"   "` | press Enter | no `POST /api/dispatch/plan`; message count unchanged |
| `"  qwzx  "` | press Enter | request body `text` is `"qwzx"` (trimmed); user bubble shows `qwzx` |
| `"ab"` | click `Gönder` | `POST /api/dispatch/plan` returns 4xx (expected); an error bubble `.chat-msg.err` with text starting `Yönlendirme başarısız:` appears; `Gönder` becomes usable again |

Close any plan card created here with `Vazgeç`.

### TC-03: Routing mode and persistence
1. Click `Doğrudan uzman`. Assert: it has class `on`, `Orkestratör üzerinden` does not; `localStorage.as_chat_mode === "direct"`.
2. Reload the page. Assert: still unlocked, `h1` `Ofis`; `Doğrudan uzman` has class `on`; the chat has **0** messages again (messages are in memory only); the hint reads `Görev türüne göre doğru uzmana gider (belirsizse orkestratöre)`.
3. Hover each mode button. Assert the titles: `Her görev önce CEO / Orkestratöre gider; o işi bölüp ekibe dağıtır` and `Türü net görevler doğrudan uzman ajana gider; belirsiz olanlar yine orkestratöre`.

### TC-04: Example chip, direct plan, and hand-off to the orchestrator
1. (Mode `Doğrudan uzman`, 0 messages.) Click chip `Instagram için içerik üret`. Assert: the input value equals `directText`, `Gönder` is enabled, and **no** request was sent.
2. Press Enter in the input. Assert: request body `{text: directText, mode: "direct"}`.
3. Assert, on the newest card: badge `Uzman`; label `İçerik üretimi`; `· Tasarım / İçerik`; flow node `Senaryo Yazarı` with no `→`; `Proje` = `hesapmakinesi`; buttons `Onayla ve başlat`, `Orkestratöre ver`, `Vazgeç`.
4. Click `Orkestratöre ver`. Assert: `POST /api/dispatch/plan` with `{text: directText, mode: "orchestrator"}` returns 200; the previous card becomes `dim` with `Kapatıldı.`; a new card is appended with badge `Orkestratör` and flow starting `CEO / Orkestratör →`, and it has no `Orkestratöre ver`.
5. Click `Vazgeç` on the new card. Assert: `Kapatıldı.`.
6. Ambiguous (still in direct mode): send `ambiguousText`. Assert: badge `Orkestratör`; label `Genel görev — Orkestratör`; flow `CEO / Orkestratör → Yazılım Geliştirici, Araştırmacı, Tasarımcı, QA Mühendisi, DevOps Mühendisi`; a note starting `Görev türü net değil:`. Click `Vazgeç`.
7. Click `Orkestratör üzerinden` to restore the default. Assert: `localStorage.as_chat_mode === "orchestrator"`.

### TC-05: Folder target plan (no folder is created)
1. Send `folderText` (mode orchestrator).
2. Assert: label `Yazılım geliştirme`; flow `CEO / Orkestratör → Yazılım Geliştirici`; `Proje` = `deneme (yeni klasör)`; a `Klasör` row whose path ends with `/deneme` (check only the suffix; never write the absolute path into the report).
3. Assert: a note matching `/^'deneme' klasörü yok; oluşturulacak: .+ — onaylayınca proje olarak eklenir\.$/`.
4. Assert: the response `folder.exists === false` and `project_id === null`.
5. Click `Vazgeç`. Send `folderText` once more. Assert: `folder.exists` is still `false` (planning does not create the folder). Click `Vazgeç`.

### TC-06: Collapse and reopen the chat
1. Click `region.getByRole('button', { name: 'Küçült' })`. Assert: region `Ofis sohbeti` is gone; `button.chat-fab` with text `Ofis sohbeti` is visible.
2. Click `getByRole('button', { name: 'Ofis sohbeti' })`. Assert: the region is back, and all earlier messages and plan cards (with their `Kapatıldı.` state) are still there.
3. Navigate to sidebar `Görevler` (exact name) and back to `Ofis`. Assert: the messages are still there (in-memory store survives view changes).

### TC-07: Negative and edge cases
- Server error: intercept `POST /api/dispatch/plan` with HTTP 500 body `{"detail":"qa-forced-error"}`. Send `orchText`. Assert: an error bubble `.chat-msg.err` starting `Yönlendirme başarısız:`; no plan card added; `Gönder` re-enabled after typing. (The 500 is expected.)
- Busy state: intercept the plan route with a 2 s delay. Send `orchText`, then immediately type `x`. Assert: `Gönder` stays disabled until the response arrives; pressing Enter during the delay sends no second request.
- Replan failure: intercept so the second plan call (from `Orkestratöre ver`) returns 500. Assert: an error bubble appears and the original direct card stays **open** (not `Kapatıldı.`).

### TC-08: Accessibility checks (expected behaviour, currently failing)
Record each failure as **KNOWN DEFECT**. These count as expected failures and do not block the run.
- The selected routing mode exposes its state: the selected button has `aria-pressed="true"` (or the group is a radiogroup with `aria-checked`). **KNOWN DEFECT: the state is only the CSS class `on`.**
- The collapsed chat FAB has an explicit accessible name. Passing check (must pass): `getByRole('button', { name: 'Ofis sohbeti' })` resolves through its text content. Note as a minor issue: it has no `aria-label`.
- After `Küçült`, focus moves to the FAB, and after reopening it moves to `Görev yazın`. Record the actual focus target; a failure is a minor defect.
- New plan cards are announced (a live region). **Expected: `role="log"` or `aria-live` on the chat body; record as defect if absent.**

## Assertions
- [ ] Default mode orchestrator; `Doğrudan uzman` persists across reload via `as_chat_mode`; messages do not.
- [ ] Chips fill the input without sending; hint and chips disappear after the first message.
- [ ] Whitespace input blocked on button and Enter; text trimmed in the request.
- [ ] Orchestrator, direct, ambiguous and folder plan cards match TC-01/04/05.
- [ ] `Vazgeç` and replan produce `Kapatıldı.` with class `dim` and no buttons.
- [ ] Footer disclaimer on every plan card.
- [ ] `Onayla ve başlat` never clicked; no `POST /api/dispatch/run` request in this task.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the `ab` 4xx and the forced 500s.

## Screenshots required
- Chat initial state (hint + chips)
- Orchestrator plan card (open)
- Cancelled card (`Kapatıldı.`)
- Direct card before and after `Orkestratöre ver`
- Folder plan card
- Error bubble for `ab` and for the forced 500
- Collapsed FAB

## Pass criteria
All TCs above pass (TC-08 failures recorded as known defects) AND no `POST /api/dispatch/run` was made AND no unexpected console/network errors.
