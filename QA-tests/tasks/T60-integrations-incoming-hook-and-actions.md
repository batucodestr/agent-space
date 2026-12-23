# T60-integrations-incoming-hook-and-actions: Gelen webhook URL (copy/rotate) and the Entegrasyon işlemleri panel (approve/reject), all stubbed

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `integrations`) |
| Source | `apps/frontend/src/ui/Integrations.tsx` (`Editor` trigger block + `rotate`; `Integrations` actions panel + `act`) |
| Flow | (a) A stub-connected Gelen webhook shows its hook URL as a curl line. `Adresi kopyala` copies it, and `Yeni adres üret` rotates it (stubbed POST). (b) A stubbed actions history renders pending/done/failed/rejected/running rows. `Onayla`/`Reddet` on pending rows send stubbed approve/reject POSTs and update the chips and hero counts |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (rotate/approve/reject are destructive in production, but here every write is fulfilled by `page.route`; nothing reaches the backend or an external service) |
| Estimated steps | 38 |

## Preconditions
- App running at `<devUrl>` (default `http://localhost:8799`).
- Token gate: open `<devUrl>/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on **Ofis**. Click `getByRole('button', { name: 'Entegrasyonlar', exact: true })` in `nav[aria-label='Ana menü']`. A reload returns to Ofis. The runner uses its own isolated browser context (Chromium), created with `permissions: ['clipboard-read', 'clipboard-write']`.
- ≥ 1 project exists. Record `firstProject = { id, name }` from the real `GET /api/projects` (observed name `hesapmakinesi`).
- `origin` = `new URL(page.url()).origin` (the app origin, `<devUrl>` without a trailing slash).
- **Stub contract (install before `page.goto`):**
  - `overrides.incoming = { connected: true, enabled: true, verified: false, last_error: null, last_tested: null, hook_path: hookPath1, fields: <real incoming fields with project_id value = firstProject.id> }`
  - `GET /api/integrations`: `r.fetch()` the real list, merge `overrides[i.id]`, and fulfill (read-only passthrough).
  - `POST /api/integrations/incoming/rotate`: record it in `writes`. In the success mode, set `overrides.incoming.hook_path = hookPath2` and fulfill `200` with the merged incoming object. In the `rotateFail` mode, fulfill `500 {"detail":"QA: adres üretilemedi"}`.
  - `GET /api/integration-actions`: fulfill `200` with the runner array `actions` (initially `seedActions`).
  - `POST /api/integration-actions/{id}/approve|reject`: record it in `writes`. In the success mode, set that action's `status` to `done` (approve, `result: "QA: gönderildi"`) or `rejected` (reject) and fulfill `200 {"ok":true}`. In the `actFail` mode, fulfill `500 {"detail":"QA: işlem onaylanamadı"}`.
  - Every other non-GET to `/api/integrations*` or `/api/integration-actions*` → `r.abort('failed')` + push to `leaks`. **Never `continue()`/`fetch()` a write.** All ids are `qa-` fakes.
- **Safety:** never click `Bağlantıyı kaldır` → accept, `Kaydet`, `Kaydet ve test et`, `Kilitle (token'ı unut)`, `Agent Space'i kapat` or token rotation. The hook URLs below are fake and are never called.

## Test data
- `hookPath1 = "/api/hooks/qa-fake-hook-0001"`, `hookPath2 = "/api/hooks/qa-fake-hook-0002"`
- `expectedCurl(p) = "curl -X POST " + origin + p + " -H 'content-type: application/json' -d '{\"text\":\"Rakipleri araştır ve rapor yaz\"}'"`
- `hookNote = "Adres gizli bir anahtar içerir; yalnızca bu bilgisayardan (127.0.0.1) erişilebilir. Görev seçtiğiniz projede orkestratöre gider."`
- `t = nowSec()` at stub install time:
- `seedActions`:
  1. `{"id":"qa-act-1","status":"pending","label":"Slack","action":"send_message","actor":"agent:developer","ts":t-30,"args":{"channel":"#qa","text":"QA T60"},"result":null}`
  2. `{"id":"qa-act-2","status":"done","label":"GitHub","action":"list_issues","actor":"agent:researcher","ts":t-300,"args":{},"result":"3 issue bulundu"}`
  3. `{"id":"qa-act-3","status":"failed","label":"Notion","action":"create_page","actor":"agent:writer","ts":t-7200,"args":{},"result":"QA: 403 erişim yok"}`
  4. `{"id":"qa-act-4","status":"rejected","label":"Telegram","action":"send_message","actor":"user","ts":t-90,"args":{},"result":null}`
  5. `{"id":"qa-act-5","status":"running","label":"Tavily web araması","action":"web_search","actor":"agent:researcher","ts":t-5,"args":{},"result":null}`
  6. `{"id":"qa-act-6","status":"pending","label":"GitHub","action":"create_issue","actor":"agent:developer","ts":t-60,"args":{"repo":"qa-org/qa-repo","title":"QA T60 issue"},"result":null}`
- `longResult = 200 × "r"` (edge), `htmlLabel = "<b>QA</b>"` (edge), `unknownStatus = "weird"` (edge)
- Row locator: `row(id-ish) = page.locator('.act-table .act-row').filter({ hasText: '<label>' }).filter({ hasText: '<action>' })`

## Steps

### TC-01: Happy path: incoming webhook hook URL, copy and rotate
1. Navigate to Entegrasyonlar. Assert: the `Gelen webhook (görev tetikleyici)` card is `is-on`, with chip `Test edilmedi`, footer `Gelen istek → orkestratör`, and **no** `ajan erişimi` text (trigger). Hero div 1 = `1/16`.
2. Click the card. Assert: dialog `Gelen webhook (görev tetikleyici) ayarları`, and the project select value = `firstProject.id` (shows `firstProject.name`).
3. Assert: the `Tetikleyici adresi` block shows `code.hook` with text exactly `expectedCurl(hookPath1)`, the buttons `Adresi kopyala` and `Yeni adres üret`, and the note `hookNote`. `Kaydedince adres oluşur.` is absent. `Bağlantıyı kaldır` is in the footer. There is no `Ajan erişimi` control.
4. Click **`Adresi kopyala`**. Assert: `await page.evaluate(() => navigator.clipboard.readText())` equals `origin + hookPath1`. No network request is sent.
5. Click **`Yeni adres üret`**. Assert: no confirm dialog fires, exactly one `POST /api/integrations/incoming/rotate` (no body) is recorded, then a `GET /api/integrations` refetch.
6. Assert: the dialog stays open, and `code.hook` now equals `expectedCurl(hookPath2)`.
7. Click `Adresi kopyala` again. Assert: the clipboard = `origin + hookPath2`.
8. Escape. Assert: focus returns to the card. Screenshot: the hook block before and after rotation.

### TC-02: Actions history panel render
1. With `actions = seedActions`, reload and open Entegrasyonlar.
2. Assert: `section.panel` with `h3` `Entegrasyon işlemleri` and subtitle `ajanların istediği son işlemler` is rendered below the grid, with 6 `.act-row`s in seed order.
3. Assert the hero: div 2 (`onay bekleyen işlem`) = `2`, div 3 (`çalışan işlem (son 100)`) = `1`.
4. Assert, per row:

| Row | Dot class | `<b>` | `.mono` | Actor · ago | Middle column | Right side |
|---|---|---|---|---|---|---|
| qa-act-1 | `st-pending` | `Slack` | `send_message` | `developer · <n> sn önce` | `{"channel":"#qa","text":"QA T60"}` | buttons `Onayla`, `Reddet` |
| qa-act-2 | `st-done` | `GitHub` | `list_issues` | `researcher · 5 dk önce` | `3 issue bulundu` | chip `Çalıştı` (class `ok`) |
| qa-act-3 | `st-failed` | `Notion` | `create_page` | `writer · 2 sa önce` | `QA: 403 erişim yok` | chip `Başarısız` (class `err`) |
| qa-act-4 | `st-rejected` | `Telegram` | `send_message` | `user · 1 dk önce` | empty | chip `Reddedildi` |
| qa-act-5 | `st-running` | `Tavily web araması` | `web_search` | `researcher · <n> sn önce` | empty | chip `Çalışıyor` |
| qa-act-6 | `st-pending` | `GitHub` | `create_issue` | `developer · 1 dk önce` | `{"repo":"qa-org/qa-repo","title":"QA T60 issue"}` | buttons `Onayla`, `Reddet` |

5. Screenshot: the actions panel.

### TC-03: Approve and reject pending actions
1. In row qa-act-1, click **`Onayla`**. Assert: no confirm dialog fires and exactly one `POST /api/integration-actions/qa-act-1/approve` with no body is recorded. Then `GET /api/integrations`, `/api/projects` and `/api/integration-actions` are refetched.
2. Assert: row qa-act-1 now shows chip `Çalıştı` (class `ok`), dot `st-done` and middle text `QA: gönderildi`, with no buttons. Hero: pending `1`, done `2`.
3. In row qa-act-6, click **`Reddet`**. Assert: exactly one `POST /api/integration-actions/qa-act-6/reject`.
4. Assert: row qa-act-6 shows chip `Reddedildi` with no buttons. Hero: pending `0`, done `2`.
5. Screenshot: after approve/reject.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Adresi kopyala` | click | clipboard = `origin + hook_path`, no request |
| `Yeni adres üret` | click | stubbed `POST …/incoming/rotate`, curl line updates, modal open |
| `Onayla` (row) | click | stubbed `POST …/{id}/approve`, full reload, chip `Çalıştı`, pending −1 |
| `Reddet` (row) | click | stubbed `POST …/{id}/reject`, full reload, chip `Reddedildi`, pending −1 |
| `Bağlantıyı kaldır` (incoming) | click → cancel confirm | message `Gelen webhook (görev tetikleyici) bağlantısı ve kayıtlı anahtarı silinsin mi?`, dismissed, no DELETE |
| `Bağlantıyı kaldır` (incoming) | click → confirm proceed | **not executed** (accept only allowed for `web`, T59) |

### TC-05: Negative and edge cases
- **Rotate fails.** Switch to `rotateFail` mode and click `Yeni adres üret`. Assert: `⚠ QA: adres üretilemedi` appears inside the modal, and `code.hook` is unchanged.
- **Approve fails.** Reset `actions = seedActions`, switch to `actFail` mode, reload, and click `Onayla` on qa-act-1. Assert: the page-level error box `⚠ QA: işlem onaylanamadı` appears above the grid, and the row still shows `Onayla`/`Reddet`.
- **Double click on Onayla.** With success mode, `dblclick()` `Onayla` on a pending row. Record the number of approve POSTs. If ≥ 2, mark **FAIL: defect (no in-flight disabled state on row actions)**.
- **Truncation.** Set qa-act-2's `result = longResult`, then refetch (navigate to another view and back). Assert: the middle column text is exactly 90 characters and its `title` attribute holds the full 200-character value. For a pending row with large args, the text is `JSON.stringify(args).slice(0, 90)`.
- **Row limit.** Set `actions` to 35 done rows (`qa-act-b01`…`qa-act-b35`). Assert: exactly 30 `.act-row`s render, and hero `çalışan işlem` = `35` (counts all, not the 30 shown).
- **Escaping.** Add a row with `label = htmlLabel`. Assert: the `<b>` text is literally `<b>QA</b>` (no nested `b`).
- **Unknown status.** Add a row with `status = unknownStatus`. Assert: the chip text is `weird`, the dot class is `st-weird`, and nothing crashes.
- **Empty list.** Set `actions = []` and refetch. Assert: the `Entegrasyon işlemleri` panel is not rendered, and hero pending/done are `0`/`0`.
- **Incoming not yet saved.** Remove `overrides.incoming` and refetch. Assert: the editor shows `Kaydedince adres oluşur.`, with no `code.hook` and no copy/rotate buttons.

### TC-06: Known defects and observations (report, not blocking)
- **Rotate has no confirmation.** `Yeni adres üret` invalidates the old hook URL in one click (TC-01 step 5: no dialog). Record as **observation (destructive rotate without confirm)**.
- **Copy has no feedback.** `Adresi kopyala` shows no "Kopyalandı" message. Record as an observation.
- **Actions table is not semantic.** `.act-table` is a set of divs with no `role="table"`/`row`/`columnheader` and no column headers. Record as an a11y observation.
- **Ambiguous `Onayla` label.** The row button `Onayla` shares its accessible name with the `Ajan erişimi` segment `Onayla` in the editor. Assert: with the editor closed, `getByRole('button', { name: 'Onayla', exact: true })` resolves to the row buttons only. Record as an observation.
- **Modal focus trap / scroll lock** also apply to this editor. They are covered in T56 TC-06.

## Assertions
- [ ] The trigger card shows `Gelen istek → orkestratör` and no policy footer. The editor shows the exact curl line, the note, and copy/rotate.
- [ ] The clipboard equals `origin + hook_path` before and after rotation. Rotate updates the curl line in place.
- [ ] The actions panel renders only when actions exist, shows ≤ 30 rows, and uses the correct dot class, chip text/class, actor without `agent:`, ago, and 90-character truncation with the full title.
- [ ] Hero pending/done counts follow `actions` (whole list).
- [ ] Approve/reject send one bodyless POST each, reload, and update the chip and counts. Errors show `⚠ <detail>`.
- [ ] Untrusted text is escaped. An unknown status does not crash the view.
- [ ] `leaks` is empty, and no rotate/approve/reject reached the real backend.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the stubbed failures in TC-05.

## Screenshots required
- Incoming webhook editor with the hook block (hookPath1) and after rotation (hookPath2)
- Actions panel with all six statuses
- State after approve and reject
- Each error state (rotate fail inside the modal, approve fail on the page)
- Final state with `actions = []` (panel hidden)

## Pass criteria
All functional TCs (TC-01 to TC-05) pass AND no write reached the backend (`leaks` empty) AND no unexpected console/network errors. TC-06 items are reported, not blocking.
