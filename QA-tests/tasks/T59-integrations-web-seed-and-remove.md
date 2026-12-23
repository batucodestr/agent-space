# T59-integrations-web-seed-and-remove: Destructive: Bağlantıyı kaldır (real keyless 'web' seed, then removal)

| Field | Value |
|---|---|
| Route | `/` (SPA, no URL routing; view `integrations`) |
| Source | `apps/frontend/src/ui/Integrations.tsx` (`Editor.save`, `Editor.remove`) |
| Flow | Really connect the keyless `Web sayfası okuyucu` once with `Kaydet` (policy `Kapalı`), check that it persists across a reload, then remove it with `Bağlantıyı kaldır`: dismiss the confirm (no change), then accept it (DELETE, back to `Bağla`) |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | yes (real PUT + DELETE on `/api/integrations/web` only; the integration is keyless and saved with policy `off`, so agents never see it during the test) |
| Estimated steps | 30 |

## Preconditions
- App running at `<devUrl>` (default `http://localhost:8799`).
- Token gate: open `<devUrl>/#token=${QA_TOKEN}` (token from the `QA_TOKEN` environment variable; never write a literal token). The app lands on **Ofis**. Click `getByRole('button', { name: 'Entegrasyonlar', exact: true })` in `nav[aria-label='Ana menü']`. A reload returns to Ofis. The runner uses its own isolated browser context (Chromium).
- **Pre-check (gate):** the `Web sayfası okuyucu` card chip must be `Bağla` (not connected). If it is already connected, it belongs to the user: mark the task **BLOCKED (web already connected)** and touch nothing.
- Record `baseConnected` = the connected count from hero div 1 (the number before `/`), and `baseTotal` = the number after `/` (expected `16`).
- **Write allow-list (install before `page.goto`):** `page.route(/\/api\/integrations\/[^/]+(\/.*)?$/, r => { const m = r.request().method(); const u = new URL(r.request().url()).pathname; if (m === 'GET') return r.fallback(); if ((m === 'PUT' || m === 'DELETE') && u === '/api/integrations/web') { writes.push({ m, u, body: r.request().postData() }); return r.fallback(); } leaks.push(m + ' ' + u); return r.abort('failed'); })`. Only `PUT` and `DELETE` on `web` may reach the backend. `POST /api/integrations/web/test` is **blocked** (a real test would fetch an external URL).
- **Dialog handler:** `page.on('dialog', d => { dialogs.push({ type: d.type(), message: d.message() }); if (d.message() === 'Web sayfası okuyucu bağlantısı ve kayıtlı anahtarı silinsin mi?' && acceptNext) d.accept(); else d.dismiss(); })`. Any other dialog is dismissed and fails the task.
- **Cleanup guarantee:** wrap the run in `try … finally`. In `finally`, if `seededByThisRun === true` and the web card chip is not `Bağla`, run TC-03 steps 1–4 (accept path) to remove it. Never remove any other integration.
- **Safety:** never click `Kaydet ve test et` for web (blocked anyway), never accept `Bağlantıyı kaldır` for anything other than web, and never click `Kilitle (token'ı unut)`, `Agent Space'i kapat` or token rotation.

## Test data
- Integration: `id = "web"`, label `Web sayfası okuyucu` (keyless, no fields)
- Policy for the seed: `Kapalı` (`off`)
- Expected PUT body (deep-equal): `{"values":{},"policy":"off","enabled":true}`
- Exact confirm message: `Web sayfası okuyucu bağlantısı ve kayıtlı anahtarı silinsin mi?`
- Run flags: `seededByThisRun = false`, `acceptNext = false`

## Steps

### TC-01: Happy path: seed the keyless web integration
1. Navigate to Entegrasyonlar. Run the pre-check. Assert: hero = `<baseConnected>/<baseTotal>` and the tab `Bağlı (<baseConnected>)`.
2. Click card **`Web sayfası okuyucu`**. Assert: dialog `Web sayfası okuyucu ayarları`, no input fields, focus on `Onayla`, and no `Bağlantıyı kaldır` in the footer.
3. Click **`Kapalı`**. Assert: hint `Ajanlar bu entegrasyonu görmez.`
4. Click **`Kaydet`**. Set `seededByThisRun = true` immediately after the click.
5. Assert: exactly one `PUT /api/integrations/web` with a body deep-equal to the expected body, and the response is `200`. No `POST …/test`. `leaks` is empty.
6. Assert: the dialog closes and focus is on the Web sayfası okuyucu card.
7. Assert: the card has class `is-on`, and its chip is `Test edilmedi` (class `warn`). If the chip is `Bağlı`, record it as an observation (the backend auto-verified a keyless integration). The footer reads `1 yetenek` + `· ajan erişimi: Kapalı`.
8. Assert: hero = `<baseConnected+1>/<baseTotal>`, tab `Bağlı (<baseConnected+1>)`. Click that tab and assert the web card is listed. Click `Tümü`.
9. Screenshot: web connected.

### TC-02: Persistence across a reload
1. Reload. Assert: Ofis is shown. Click `Entegrasyonlar`.
2. Assert: the web card is still `is-on` with footer `· ajan erişimi: Kapalı`, and the hero is `<baseConnected+1>/<baseTotal>`.
3. Open the web card. Assert: `Kapalı` is `on` (the saved policy is loaded), the hint is `Ajanlar bu entegrasyonu görmez.`, and the footer shows **`Bağlantıyı kaldır`** (class `danger-txt`), then `Kaydet`, then `Kaydet ve test et`. Initial focus is still `Onayla` (the first non-close button in DOM order).

### TC-03: Destructive: Bağlantıyı kaldır
**Cancel path**
1. With `acceptNext = false`, click **`Bağlantıyı kaldır`**.
2. Assert: one dialog was recorded, `type = "confirm"`, `message` exactly `Web sayfası okuyucu bağlantısı ve kayıtlı anahtarı silinsin mi?`. It was dismissed.
3. Assert: no `DELETE` in `writes`, the editor is still open, `Bağlantıyı kaldır` is enabled, and after Escape the card is still `is-on` and the hero is unchanged.

**Confirm path**
4. Reopen the web card. Set `acceptNext = true`. Click **`Bağlantıyı kaldır`**.
5. Assert: the confirm was accepted, and exactly one `DELETE /api/integrations/web` with response `200` is recorded.
6. Assert: the dialog closes, focus is on the web card, the card chip is `Bağla`, there is no `is-on`, and the footer is `1 yetenek` only (no `ajan erişimi`).
7. Assert: hero = `<baseConnected>/<baseTotal>`, tab `Bağlı (<baseConnected>)`. Set `seededByThisRun = false`, `acceptNext = false`.
8. Reload, then open Entegrasyonlar. Assert: web is still `Bağla` (the removal persisted).
9. Screenshot: final state after removal.

### TC-04: Button coverage
| Button | Action taken | Expected result |
|---|---|---|
| `Kapalı` (seg) | click | `on` + `Kapalı` hint, no request |
| `Kaydet` | click | real PUT `{values:{}, policy:"off", enabled:true}`, modal closes, card `is-on`, hero +1 |
| `Bağlantıyı kaldır` | click → cancel confirm | no DELETE, no state change |
| `Bağlantıyı kaldır` | click → confirm proceed | real DELETE, modal closes, chip `Bağla`, hero −1 |
| `Kaydet ve test et` | not clicked | blocked by the allow-list (would trigger a real external fetch) |

### TC-05: Negative and edge cases
- **Delete fails (stubbed). Run this between the TC-03 cancel path (step 3) and the confirm path (step 4)**, so web is saved only once. Add a higher-priority route (registered last) that fulfills `DELETE /api/integrations/web` with `500 {"detail":"QA: silinemedi"}` without reaching the backend. Open web, set `acceptNext = true`, and click `Bağlantıyı kaldır`. Assert: the modal stays open with `⚠ QA: silinemedi`, the buttons re-enable, and after Escape the card is still `is-on` and the hero is unchanged. Then `page.unroute` that stub, set `acceptNext = false`, and continue with TC-03 step 4 (the real DELETE).
- **Busy state.** For the real DELETE in TC-03 step 4, register the allow-list fallback with a 500 ms delay before `r.fallback()`. During the delay, assert that `Bağlantıyı kaldır`, `Kaydet` and `Kaydet ve test et` are `disabled`.
- **No undo.** After removal, no toast or undo affordance exists. Record as an observation.

### TC-06: Known defects (report, not blocking)
- **Native confirm instead of an in-app dialog.** The destructive confirm is `window.confirm`. It cannot be styled, is not localised in its buttons (OK/Cancel from the browser), and gives no keyboard focus management inside the app. Record as an observation (UX).
- **Focus trap / scroll lock** also apply to this editor. They are covered in T56 TC-06 and not repeated here.

## Assertions
- [ ] The pre-check gate is respected (a pre-existing web connection is never touched).
- [ ] Exactly one real PUT on web (body `{values:{}, policy:"off", enabled:true}`) and one real DELETE on web. No other write reached the backend (`leaks` empty).
- [ ] The connected state persists across a reload. The removal persists across a reload.
- [ ] The confirm message is exact. Dismiss sends nothing. Accept sends DELETE.
- [ ] Hero and `Bağlı (n)` go +1 after the seed and back to the baseline after removal.
- [ ] Final state: web chip `Bağla`, hero `<baseConnected>/<baseTotal>` (cleanup verified even on failure).
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx) except the stubbed 500 in TC-05.

## Screenshots required
- Page initial load (web `Bağla`)
- Web modal with `Kapalı` selected
- Web connected card + hero
- Web modal after the reload showing `Bağlantıyı kaldır`
- Final state after removal

## Pass criteria
All functional TCs (TC-01 to TC-05) pass AND the web integration is back to `Bağla` at the end (cleanup done) AND no write other than PUT/DELETE on `web` reached the backend AND no unexpected console/network errors.
