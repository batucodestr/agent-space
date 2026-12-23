# T84-settings-security-vault-audit: Güvenlik, Anahtar kasası and Denetim kaydı — audit chain verify, token-rotation and vault confirms on the dismiss path only, audit log refresh defect

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `settings`, reached through the sidebar button `Ayarlar`) |
| Source | `apps/frontend/src/ui/Settings.tsx` (Güvenlik lines 22-30, Denetim kaydı lines 49-53); `apps/frontend/src/ui/Vault.tsx` (`VaultCard`); `apps/frontend/src/i18n/tr.ts` (`vault.*`); backend `apps/backend/app/core.py` `Audit.verify` |
| Flow | Verify the audit chain (green `✔ N kayıt zincirli, değişiklik izi yok`); dismiss the token-rotation confirm (no `POST /api/auth/rotate`); vault detail and migrate confirm dismissed (no `POST /api/secrets/migrate`); audit log format and refresh behavior |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (every destructive confirm is dismissed and its endpoint is blocked by an abort route) |
| Estimated steps | 46 |

## Preconditions
- App running at `http://localhost:8799`.
- Sign in through the token gate: open `http://localhost:8799/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). Lands on Office. Reach this view with `getByRole('button', { name: 'Ayarlar', exact: true })`. A reload returns to Office.
- The runner uses its own isolated browser context. The backend is shared; other runners write audit rows concurrently, so counts are compared with `≥`, never `=`, across time.
- **Safety (STRICT):**
  - `Erişim token'ını yenile` is tested **only** on the confirm-dismiss path. Rotating the token locks every other runner out. Before the first navigation install `page.route('**/api/auth/rotate', r => { hits.rotate++; r.abort(); })` as a safety net, and register the dialog handler (`d.dismiss()`) **before** each click. Never accept that confirm.
  - Vault: never accept a migrate or delete-backup confirm. Install `page.route('**/api/secrets/migrate', r => { hits.migrate++; r.abort(); })` and `page.route('**/api/secrets/file-backup', r => r.request().method() === 'GET' ? r.fallback() : (hits.backup++, r.abort()))` before the first navigation.
  - Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, `Claude ile giriş yap`, `İzin ver`, `İzni kaldır`, any `Seviye` select, `Kaydet`, `Anahtarı sil`.
  - At the end assert `hits.rotate === 0`, `hits.migrate === 0`, `hits.backup === 0`, and `sessionStorage.as_token` equals the value captured at sign-in.
- Mocked vault states take effect on mount: after changing a route switch views (`Ofis` → `Ayarlar`).
- `<work-root>` = the path text of the existing root row in `İzin verilen klasörler` (used only for a read-only `fs.list` in TC-05).

## Test data
- `runId` = short unique id (≤ 8 chars).
- `tokenBefore = sessionStorage.as_token` captured after sign-in (never printed or written to the report).
- Rotate confirm text (exact): `Erişim token'ı yenilensin mi? Eskisi hemen geçersiz olur.`
- Vault confirm texts (exact):
  - `confirmToOs = "Ana anahtar işletim sistemi kasasına taşınsın mı? Önce kasaya yazılıp geri okunur ve tüm gizli bilgiler onunla açılarak doğrulanır; doğrulama başarısız olursa hiçbir şey değişmez."`
  - `confirmToFile = "Ana anahtar yeniden dosyaya (secret.key) yazılsın ve kasadaki kayıt silinsin mi?"`
  - `confirmDelete = "Kurtarma kopyası kalıcı olarak silinsin mi? Bundan sonra anahtar yalnızca işletim sistemi kasasında olur; kasa silinirse kayıtlı gizli bilgiler açılamaz. Bu işlem geri alınamaz."`
- Mocks:
  - `verifyBroken = { ok: false, checked: 41, broken_at: 42 }`
  - `verifyError = HTTP 500 { detail: "qa mocked verify failure" }`
  - `vaultUnavailable = { backend: "file", os_available: false, os_backend: "qa: no keyring", detail: "qa-detail-file", file_backup_present: false }`
  - `vaultOsWithBackup = { backend: "os", os_available: true, os_backend: "qa-keyring", detail: "qa-detail-os", file_backup_present: true }`
  - `vaultOsNoBackup = { ...vaultOsWithBackup, file_backup_present: false }`
  - `vaultError = HTTP 500 { detail: "qa mocked vault failure" }`

## Steps

### TC-01: Happy path — Verify the audit chain
1. Install the safety routes. Sign in through the token gate; capture `tokenBefore`. Click sidebar `Ayarlar`.
2. Assert: the `Güvenlik` card shows `Denetim kaydı bütünlüğünü doğrula` and `Erişim token'ını yenile` (danger style); no result text yet.
3. Record requests. Click **`Denetim kaydı bütünlüğünü doğrula`**.
4. Assert: exactly one `GET /api/audit/verify` → 200 with `{ ok: true, checked: N, broken_at: null }`; no non-GET request.
5. Assert: a span next to the button reads exactly `✔ N kayıt zincirli, değişiklik izi yok` (same `N` as the response, matching `/^✔ \d+ kayıt zincirli, değişiklik izi yok$/`) with computed color equal to `var(--ok)`.
6. Assert: `N` ≥ the number of lines in the `Denetim kaydı` list (the list shows at most 60 recent rows; `N` counts the whole chain).
7. Click the verify button again. Assert: a second GET 200 and the new `N2 ≥ N`.
8. Take screenshot `T84-{runId}-verify-ok.png`.

### TC-02: Destructive — `Erişim token'ını yenile` (confirm dismiss path only)
1. Register `page.once('dialog', d => { msg = d.message(); type = d.type(); d.dismiss(); })`.
2. Click **`Erişim token'ını yenile`**.
3. Assert: `type === 'confirm'`; `msg` equals the rotate confirm text exactly.
4. Assert: no `POST /api/auth/rotate` was sent (`hits.rotate === 0` and no such request in the log); the text `Yeni token bu sekmede ve ~/.agent-space/token dosyasında saklandı. Açık diğer sekmelerde yeniden girilmelidir.` is not shown; `sessionStorage.as_token === tokenBefore`.
5. Assert the session still works: click `Denetim kaydı bütünlüğünü doğrula` → 200 (no 401, no token gate).
6. Repeat steps 1-4 once more (double check). The confirm-accept path is **out of scope** and must not be executed.

### TC-03: Vault — current backend and migrate confirm dismissed
1. Assert: the `Anahtar kasası` card shows the intro starting `API anahtarları ve SSH parolaları veritabanında şifrelidir.` and a line starting `Şu an: ` followed by the live `detail` from `GET /api/secrets/backend` (observed: file backend, contains `secret.key` and `0600`; do not record the machine path).
2. Assert (live `backend: "file"`, `os_available: true`): button `Ana anahtarı işletim sistemi kasasına taşı` is enabled; no `İşletim sistemi kasası kullanılamıyor:` warning; no `Dosyaya geri taşı` or `Kurtarma kopyasını sil` button. If the live backend is `os`, run the same dismiss check on `Dosyaya geri taşı` instead and record it.
3. Register `page.once('dialog', d => { msg = d.message(); d.dismiss(); })`. Click **`Ana anahtarı işletim sistemi kasasına taşı`**.
4. Assert: `msg === confirmToOs`; no `POST /api/secrets/migrate` (`hits.migrate === 0`); the `Şu an: …` line is unchanged; the button is enabled again (not busy); no `⚠` box.
5. Take screenshot `T84-{runId}-vault.png`.

### TC-04: Vault — mocked states (confirm dismiss only)
| Mock on `GET **/api/secrets/backend` | Assert after remount (`Ofis` → `Ayarlar`) | Dismiss check |
|---|---|---|
| `vaultUnavailable` | `Şu an: qa-detail-file`; warning `İşletim sistemi kasası kullanılamıyor: qa: no keyring. Anahtar dosyada kalır; sessizce başka bir yere taşınmaz.` (color `var(--warn)`); `Ana anahtarı işletim sistemi kasasına taşı` **disabled** | none (button disabled) |
| `vaultOsWithBackup` | `Şu an: qa-detail-os`; button `Dosyaya geri taşı`; text `Eski anahtar dosyasının bir kopyası kurtarma için duruyor (secret.key.pre-os-vault). Agent Space'in yeniden başlatıldıktan sonra sorunsuz açıldığını gördüyseniz silebilirsiniz.`; danger button `Kurtarma kopyasını sil`; no `Ana anahtarı işletim sistemi kasasına taşı` | click `Dosyaya geri taşı` → dismiss, message `confirmToFile`, `hits.migrate === 0`; click `Kurtarma kopyasını sil` → dismiss, message `confirmDelete`, `hits.backup === 0` |
| `vaultOsNoBackup` | `Dosyaya geri taşı` visible; no backup text, no `Kurtarma kopyasını sil` | none |
| `vaultError` | only the title `Anahtar kasası` and `⚠ qa mocked vault failure`; no buttons | none |

Remove the vault mock afterwards and remount; assert the live state from TC-03 is back.

### TC-05: Denetim kaydı — format, size, and refresh behavior (KD-5)
1. Assert: the list container has computed `max-height: 320px` and `overflow: auto`; it holds between 1 and 60 child lines.
2. Assert: every line matches `/^\S.* \[[^\]]+\] \S+ .* → \S+$/` (time from `toLocaleTimeString`, `[actor]`, `action`, target, `→ outcome`), and the target part is at most 90 characters. Lines with `[unknown] auth.failed … → denied` are allowed.
3. Assert: when the list overflows (scrollHeight > 320), it scrolls (`scrollTop` changes after `mouse.wheel`).
4. **KD-5 (known defect) audit log not refreshing after verify:** note the first line `top0`. Write one audit row through a read-only call: `page.evaluate` a `fetch('/api/fs/list?path=' + encodeURIComponent('<work-root>'), { headers: { 'X-Agent-Space-Token': sessionStorage.getItem('as_token') } })` → 200 (audited as `fs.list`). Click `Denetim kaydı bütünlüğünü doğrula`.
5. Assert current behavior: the verify `N` increased by ≥ 1 versus the last value, but **no** `GET /api/audit` request was sent after the click and no new `[user] fs.list <work-root>` line appeared at the top (the first line is still `top0`). Record **KNOWN DEFECT KD-5** (expected: verifying, or any audited action on this view, refreshes the list). If the list did refresh, record **FIXED**.
6. Click `Ofis`, then `Ayarlar`. Assert: a line containing `fs.list` and `<work-root>` with `→ ok` is now in the list (refresh happens only on remount or after a roots action).
7. Take screenshot `T84-{runId}-audit.png`.

### TC-06: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Denetim kaydı bütünlüğünü doğrula` | click | `GET /api/audit/verify` 200, green `✔ N kayıt zincirli, değişiklik izi yok` |
| `Erişim token'ını yenile` | click → dismiss confirm | no `POST /api/auth/rotate`, token unchanged |
| `Erişim token'ını yenile` | click → accept confirm | **never executed** (locks out other runners) |
| `Ana anahtarı işletim sistemi kasasına taşı` | click → dismiss confirm | no `POST /api/secrets/migrate` |
| `Dosyaya geri taşı` (mocked os) | click → dismiss | no migrate request |
| `Kurtarma kopyasını sil` (mocked) | click → dismiss | no `DELETE /api/secrets/file-backup` |

### TC-07: Negative & edge cases
- Broken chain (mocked): `page.route('**/api/audit/verify', r => r.fulfill({ json: verifyBroken }))`, click verify. Assert: the span reads exactly `✘ zincir 42. kayıtta bozuk` with color `var(--err)`. Remove the route, click again: back to `✔ … kayıt zincirli, değişiklik izi yok`.
- Verify request fails (mocked): `verifyError`. Click verify. Assert: no new result span text from this click (the previous result stays), and `⚠ qa mocked verify failure` appears — record **where** it renders: the error shares the folders card state, so it is expected inside `İzin verilen klasörler`, not in `Güvenlik` (observation: misplaced error). Remove the route.
- Dismissing the rotate confirm with no dialog handler registered must never happen: if the runner's framework accepts dialogs by default, stop and record **BLOCKED (dialog handler missing)** before clicking.
- Never mock 401 on any endpoint (the app clears the token and reloads).

## Assertions
- [ ] Verify shows `✔ N kayıt zincirli, değişiklik izi yok` in `var(--ok)` with `N` from the response; mocked broken chain shows `✘ zincir 42. kayıtta bozuk` in `var(--err)`.
- [ ] Rotate confirm text is exact; dismissing sends no `POST /api/auth/rotate`; `as_token` unchanged; no new-token notice.
- [ ] Vault shows `Şu an: <detail>`; migrate / to-file / delete-backup confirms dismissed send no request; unavailable state disables the migrate button and shows the warning.
- [ ] Audit list: ≤ 60 lines, `max-height: 320px`, scrollable, line format `time [actor] action target → outcome`, target ≤ 90 chars.
- [ ] KD-5 reproduced (no audit refresh after verify) or reported FIXED.
- [ ] `hits.rotate === 0`, `hits.migrate === 0`, `hits.backup === 0`.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the deliberately mocked 500 responses.

## Screenshots required
- `T84-{runId}-verify-ok.png` — green verify result
- `T84-{runId}-verify-broken.png` — mocked broken chain
- `T84-{runId}-vault.png` — live vault card
- `T84-{runId}-vault-os-backup.png` — mocked os backend with backup
- `T84-{runId}-audit.png` — audit list after remount

## Pass criteria
All TCs above pass (KD-5 counts as reproduced, not as a new failure) AND no unexpected console/network errors AND no rotate, migrate or delete-backup request was sent AND the token is unchanged.
