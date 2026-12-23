# T56-integrations-editor-modal-keyboard: Modal: integration-editor (variants, policy control, close paths, keyboard)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `integrations`) |
| Source | `apps/frontend/src/ui/Integrations.tsx` (`Editor` component) |
| Flow | Open the editor for Slack, E-posta (SMTP), Gelen webhook, Web sayfası okuyucu, GitHub and Telegram. Check the fields, docs link and `Ajan erişimi` segmented control. Close with Kapat, Escape and a scrim click. Check focus in, focus return and reset on reopen |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (nothing is saved; a write-blocking route guards every non-GET) |
| Estimated steps | 48 |

## Preconditions
- App running at `<devUrl>` (default `http://localhost:8799`).
- Token gate: open `<devUrl>/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on **Ofis**. Click `getByRole('button', { name: 'Entegrasyonlar', exact: true })` in `nav[aria-label='Ana menü']`. A reload returns to Ofis.
- The runner uses its own isolated browser context (Chromium. In WebKit a mouse click does not focus a `<button>`, so focus-return checks after a click are Chromium-only).
- No integration is connected (all chips `Bağla`). ≥ 1 project exists. Record `firstProjectName` = the first project name from `GET /api/projects` (observed: `hesapmakinesi`).
- **Write guard (install before `page.goto`):** `page.route(/\/api\/integrations\/[^/]+(\/.*)?$/, r => r.request().method() === 'GET' ? r.fallback() : (leaks.push(r.request().url()), r.abort('failed')))`. At the end, `leaks` must be empty. This task never clicks `Kaydet`, `Kaydet ve test et`, `Bağlantıyı kaldır` or `Yeni adres üret`.
- **Safety:** never click `Kilitle (token'ı unut)`, `Agent Space'i kapat` or token rotation. Never type a real credential. The values below are fake.

## Test data
- `dialog = page.getByRole('dialog', { name: '<label> ayarları' })` (also `[aria-modal="true"]`)
- `card(L)`: as in T55 (`main button.integ-card` filtered by exact `<b>` label)
- `fakeSlackUrl = "https://hooks.slack.com/services/TQA000/BQA000/qa-fake-not-real"`
- `fakeHost = "smtp.qa.example.test"`, `fakeUser = "qa-test@example.test"`, `fakeSender = "qa-test@example.test"`, `fakeAllowed = "a@example.test, b@example.test"`
- `fakeGithubToken = "github_pat_QA_FAKE_000"`, `fakeRepo = "qa-org/qa-repo"`
- `fakeBotToken = "123456:QA-fake-token"`, `fakeChatId = "@qa_test_channel"`
- Policy hints (exact):
  - `Onayla` → `Ajanlar okuyabilir; dışarıya gönderen her işlem sizin onayınızı bekler.`
  - `Otomatik` → `Ajanlar tüm işlemleri onaysız çalıştırır. Yalnızca güvendiğiniz servisler için.`
  - `Kapalı` → `Ajanlar bu entegrasyonu görmez.`
- Docs link `Anahtar/URL nasıl alınır?` href per card:

| Card | href |
|---|---|
| Slack | `https://api.slack.com/messaging/webhooks` |
| Discord | `https://support.discord.com/hc/en-us/articles/228383668` |
| Microsoft Teams | `https://learn.microsoft.com/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook` |
| Telegram | `https://core.telegram.org/bots#how-do-i-create-a-bot` |
| ntfy (anlık bildirim) | `https://docs.ntfy.sh/publish/` |
| E-posta (SMTP) | `https://support.google.com/mail/answer/185833` |
| GitHub | `https://github.com/settings/personal-access-tokens` |
| GitLab | `https://docs.gitlab.com/user/profile/personal_access_tokens/` |
| Linear | `https://linear.app/settings/account/security` |
| Jira | `https://id.atlassian.com/manage-profile/security/api-tokens` |
| Notion | `https://www.notion.so/profile/integrations` |
| Tavily web araması | `https://app.tavily.com/home` |
| Brave Search | `https://api-dashboard.search.brave.com/` |
| Web sayfası okuyucu, Giden webhook, Gelen webhook (görev tetikleyici) | no link |

## Steps

### TC-01: Happy path: open the Slack editor, type, cancel
1. Navigate to Entegrasyonlar. Click card **`Slack`**.
2. Assert: `getByRole('dialog', { name: 'Slack ayarları' })` is visible with `aria-modal="true"`. The header has the logo `S`, `h3` `Slack`, the description, and a close button with accessible name `Kapat`.
3. Assert: `document.activeElement` is the `input[type=password]` labelled `Incoming Webhook URL`. It has `autocomplete="off"`, placeholder `https://hooks.slack.com/services/…` and an empty value.
4. Assert: the label has no `(isteğe bağlı)` suffix (required field). The link `Anahtar/URL nasıl alınır?` has the Slack href, `target="_blank"` and `rel="noreferrer"`.
5. Assert: the `Ajan erişimi` block shows the buttons `Onayla`, `Otomatik`, `Kapalı`. Only `Onayla` has class `on`, the hint equals the `Onayla` hint, and the action chips are exactly `yazar · send_message` (class `warn`).
6. Assert: the text `ℹ Test, kanala kısa bir deneme mesajı gönderir.` is visible. The footer has `Kaydet` and `Kaydet ve test et`, both enabled, and no `Bağlantıyı kaldır`.
7. Type `fakeSlackUrl` into the field. Assert: the input stays `type=password` (masked) and no error renders.
8. Click `Otomatik`. Assert: `on` moves to `Otomatik` and the hint changes at once to the `Otomatik` hint. No network request is sent.
9. Press **Escape**. Assert: the dialog is gone and `document.activeElement` is the Slack card. `leaks` is empty.
10. Click the Slack card again. Assert: the field is empty and `Onayla` is `on` again (state resets on reopen, nothing was persisted).
11. Screenshot: Slack modal opened.

### TC-02: Modal variants
1. **E-posta (SMTP).** Open it. Assert: initial focus is on the `SMTP sunucusu` input (placeholder `smtp.gmail.com`). The fields in order are `SMTP sunucusu`, `Port` (value prefilled `587`), `Kullanıcı adı`, `Şifre / uygulama şifresi` (`type=password`), `Gönderen adresi` (placeholder `ben@ornek.com`), and `İzinli alıcılar (virgülle, boş = yalnızca gönderen)` followed by `<em> (isteğe bağlı)</em>`. Only the last field has the optional suffix. Fill `fakeHost`, `fakeUser`, the password `qa-fake-pass`, `fakeSender` and `fakeAllowed`. Assert: test note `ℹ Test mesaj göndermez; SMTP oturumu açıp kapatır.` and chip `yazar · send_email`. Click `Kapat`. Assert: the dialog closes and focus is on the E-posta card. Reopen. Assert: all fields are empty again except `Port` = `587`. Close.
2. **Gelen webhook (görev tetikleyici).** Open it. Assert: initial focus is the `select` (combobox) labelled `Görevin çalışacağı proje`. Its options are `Proje seçin` (value `""`, disabled, selected) and then one option per project, the first being `firstProjectName`. The `Tetikleyici adresi` block shows `Kaydedince adres oluşur.`. There is no `Ajan erişimi` control, no docs link, no `code.hook`, no `Adresi kopyala` and no `Yeni adres üret`. The footer has `Kaydet` and `Kaydet ve test et`. Select `firstProjectName`. Assert: the select value is that project's id. Close with Escape, reopen, and assert the selection is back to `Proje seçin`.
3. **Web sayfası okuyucu.** Open it. Assert: there are no input/select elements, no docs link, and initial focus is the `Onayla` segmented button. Chip `okur · fetch_url` has class `info`. Close.
4. **GitHub.** Open it. Assert: `Personal access token` (password, placeholder `github_pat_…`, required) and `Varsayılan depo` + ` (isteğe bağlı)` (text, placeholder `kullanici/depo`). The chips are `okur · list_issues`, `okur · list_pull_requests` (class `info`), `yazar · create_issue`, `yazar · comment` (class `warn`). There is no `ℹ` test note. Each chip has a `title` tooltip (non-empty). Fill `fakeGithubToken` and `fakeRepo`. Close.
5. **Telegram.** Open it. Assert: `Bot token (BotFather)` (password, placeholder `123456:ABC…`) and `Chat ID` (text, placeholder `ör. 123456789 veya @kanal`), both without a suffix. Test note `ℹ Test mesaj göndermez; botun kimliğini doğrular (getMe).`. Fill `fakeBotToken` and `fakeChatId`. Close.
6. **GitLab.** Open it. Assert: the `Sunucu` input is prefilled with `https://gitlab.com` and `Varsayılan proje` has the suffix ` (isteğe bağlı)`. Close.
7. **Docs links.** For each of the 16 cards, open it, assert the docs link per the `Test data` table (present with the exact href, or absent), and close with Escape. Do not click the link.
8. Screenshot: each variant (E-posta, Gelen webhook, Web sayfası okuyucu, GitHub).

### TC-03: Policy segmented control
1. Open `Notion`. Click `Kapalı` → `on` is on `Kapalı`, hint is the `Kapalı` hint. Click `Otomatik` → `Otomatik` hint. Click `Onayla` → `Onayla` hint. Exactly one segment has `on` at a time.
2. Assert: no network request was sent during the clicks (the policy is sent only on save).
3. Leave `Kapalı` selected and close with Escape. Reopen Notion. Assert: `Onayla` is `on` (resets to the saved policy `ask`).
4. Assert: the Gelen webhook editor has no `.seg` (re-checked from TC-02.2).

### TC-04: Close paths and keyboard
1. **Kapat.** Open Slack, click `Kapat`. Assert: the dialog closes and focus is on the Slack card.
2. **Scrim click.** Open Slack, then `page.locator('.modal-scrim').click({ position: { x: 5, y: 5 } })`. Assert: the dialog closes and focus is on the Slack card.
3. **Click inside does not close.** Open Slack, click the `h3` and the hint text. Assert: the dialog stays open. Close.
4. **Escape from any element.** Open E-posta, Tab to `Gönderen adresi`, press Escape. Assert: it closes and focus is on the E-posta card.
5. **Enter opens.** Focus the GitHub card (Tab or `card('GitHub').focus()`), press **Enter**. Assert: `GitHub ayarları` opens with focus on the `Personal access token` input. Escape. Assert: focus is back on the GitHub card.
6. **Space opens.** With the GitHub card focused, press **Space**. Assert: the dialog opens. Escape.
7. **Tab order (Slack).** Open Slack. From the initial password input, press Tab repeatedly and record `activeElement` each time. Expected order: password input → `Anahtar/URL nasıl alınır?` → `Onayla` → `Otomatik` → `Kapalı` → `Kaydet` → `Kaydet ve test et`.
8. **Shift+Tab.** From the password input, press Shift+Tab. Assert: focus is on `Kapat`.
9. **Escape while typing does not save.** Type `fakeSlackUrl`, press Escape. Assert: `leaks` is empty and no PUT was sent.
10. Screenshot: focus ring on the first field after opening.

### TC-05: Negative and edge cases
- **Rapid open/close.** Open and Escape the Slack card 10 times. Assert: there is never more than one `[role=dialog]` and no console error. The final state is closed with focus on the card.
- **Switching cards.** Open Slack, Escape, open Discord. Assert: the dialog name is `Discord ayarları` and the field `Webhook URL` is empty (no Slack value carried over).
- **Long input.** In `Varsayılan depo` (GitHub), type 2000 × `a`. Assert: the input accepts it (no `maxLength`), the modal does not grow wider than the viewport, and nothing is sent. Record as an observation.
- **Paste HTML.** Paste `<img src=x onerror=alert(1)>` into Chat ID (Telegram). Assert: no dialog fires and the value is shown as plain text.
- **Narrow viewport (390 × 844).** Open E-posta. Assert: the dialog fits the viewport width and the footer buttons are reachable by scrolling inside the modal.

### TC-06: Known defects (report, not blocking)
- **No focus trap.** Open Slack, Tab past `Kaydet ve test et`. Assert expected: focus wraps to `Kapat` or the first field. Observed: focus leaves the dialog (to `body` or the sidebar `Ofis`), so `dialog.evaluate(d => d.contains(document.activeElement))` is `false`. Also Shift+Tab from `Kapat`: focus reaches a card behind the scrim. Mark **FAIL: known defect (no focus trap despite aria-modal=true)**. Screenshot the focus outside the dialog.
- **No body scroll lock.** With the dialog open, assert `getComputedStyle(document.body).overflow` is not `hidden`, and `page.mouse.wheel(0, 600)` over the scrim scrolls the page behind. Mark **FAIL: known defect (no body scroll lock)**.
- **Segmented control without ARIA.** Assert: the `.seg` has no `role="radiogroup"`/`group`, its buttons have no `aria-pressed`/`aria-checked`/`role="radio"`, and the selected state is only class `on`. Mark **FAIL: known defect (segmented control without aria state)**.
- **Required fields not exposed.** In Slack/E-posta, assert: no input has the `required` attribute or `aria-required="true"`. Required-ness shows only through the missing `(isteğe bağlı)` suffix. Mark **FAIL: known defect (no client-side required marking/validation)** (validation is covered in T58).
- **Test button on trigger (info).** The Gelen webhook editor shows `Kaydet ve test et` with no `ℹ` test note. Record as an observation.

## Assertions
- [ ] Each card opens `role=dialog` `aria-modal=true` named `<label> ayarları`.
- [ ] Initial focus: Slack password input, E-posta `SMTP sunucusu`, Gelen webhook select, Web sayfası okuyucu `Onayla`, GitHub token input.
- [ ] Escape, `Kapat` and a scrim click each close the dialog and return focus to the opening card. A click inside does not close.
- [ ] Enter and Space on a focused card open the editor.
- [ ] Secret fields are `type=password`, `autocomplete=off` and empty. Port is prefilled `587`. GitLab `Sunucu` is prefilled `https://gitlab.com`. Optional fields show `(isteğe bağlı)`.
- [ ] The docs link matches the per-card href, with `target=_blank` and `rel=noreferrer`. It is absent for web, webhook and incoming.
- [ ] Segmented clicks move `on` and swap the hint text at once. The choice resets on reopen.
- [ ] Typed values reset on reopen.
- [ ] Known defects recorded: no focus trap, no scroll lock, segmented control without ARIA, no required marking.
- [ ] `leaks` is empty (no write request left the page).
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx).

## Screenshots required
- Each modal variant opened (Slack, E-posta, Gelen webhook, Web sayfası okuyucu, GitHub, Telegram)
- Policy set to `Otomatik` and to `Kapalı` (hint visible)
- Focus outside the dialog after Tab (focus-trap defect)
- Final state after the happy path (dialog closed, focus ring on the Slack card)

## Pass criteria
All functional TCs (TC-01 to TC-05) pass AND `leaks` is empty AND no unexpected console/network errors. TC-06 known defects are reported, not blocking.
