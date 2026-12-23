# T01-office-load-and-hud: Unlock with token, land on Office, read the HUD and the office scene

| Field | Value |
|---|---|
| Route | `/` (view `office`, no URL routing) |
| Source | `apps/frontend/src/office/PixelOffice.tsx` |
| Flow | Open the app with #token and land on the Office view; read the HUD chips; scene renders rooms and agents |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no |
| Estimated steps | 22 |

## Preconditions
- App running at `http://localhost:8799`.
- Token holder (role `anonymous`). The token comes from the `QA_TOKEN` environment variable. Never write a literal token into notes, screenshots or logs.
- The runner uses its **own isolated browser context** (for example `browser.newContext({ viewport: { width: 1440, height: 900 } })`). Never reuse a shared page: parallel runners clicking the sidebar make `h1` flip between views and break every assertion here.
- Seed state: 14 agents (all offline), 1 project `hesapmakinesi` with `ceo` as a member, 0 servers, 0 pending approvals, no AI provider set up.
- Safety (all steps): never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, any token rotation control, or anything paid or external, including `AI sağlayıcısı ekle`. This task makes **no** changes.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"` (put in the value of the env var at runtime)
- `expectedUrlAfterUnlock = "http://localhost:8799/"`
- `expectedAgentIds = [ceo, project_manager, developer, senior_developer, researcher, designer, devops, qa, content_researcher, content_strategist, scriptwriter, visual_director, media_producer, content_qa]`
- `expectedRoomLabels = [Yazılım, Araştırma, Tasarım, Kalite Laboratuvarı, Komuta Merkezi, Operasyon, Sunucu Odası, Toplantı Odası, Dinlenme Alanı]`
- `badTokenUrl = "http://localhost:8799/#token=qa-invalid-token"` (edge case only)

## Steps

### TC-01: Happy path: unlock and land on Office
1. Create a fresh isolated browser context (viewport 1440x900) and open a new page.
2. Navigate to `startUrl`.
3. Assert: the URL becomes `expectedUrlAfterUnlock` (the hash has been removed).
4. Assert: `sessionStorage.getItem('as_token')` is non-empty. Do not log its value. Only check `length > 0`.
5. Assert: heading level 1 is `Ofis`, and the subtitle `Ajanlarınızın canlı çalışma görünümü; görevi buradaki sohbetten yazın` is visible.
6. Assert: the status chip `Canlı` is visible.
7. Assert: the navigation landmark `Ana menü` is visible and contains a button with exact name `Ofis`.
8. Assert: the AI-provider status banner starting with `Agent Space'i kullanmak için kendi AI sağlayıcınızı bağlayın` is visible together with the button `AI sağlayıcısı ekle`. **Do not click it.**
9. Assert, from the network log: `GET /api/inbox`, `GET /api/ai-providers`, `GET /api/servers`, `GET /api/approvals?status=pending`, `GET /api/runs`, `GET /api/system` all return 200, and a WebSocket to `/ws` opens (101).

### TC-02: HUD chips
1. Inside `.office-hud`, assert the chips read exactly `14 ajan`, `0 çalışıyor`, `0 bağlı sunucu`.
2. Assert: the `0 çalışıyor` chip does **not** have class `ok` and has no pulsing dot.
3. Assert: no chip with text matching `/onay bekliyor$/` (class `chip warn`) exists while there are 0 pending approvals.
4. Wait 21 s. Assert: at least one more `GET /api/servers` request was made (20 s poll) and `0 bağlı sunucu` is unchanged.

### TC-03: Office scene
1. Assert: exactly 9 room-label overlays are visible, with text equal to `expectedRoomLabels` (order does not matter).
2. Assert: the starfield `canvas.space` has `aria-hidden="true"`.
3. Evaluate on the main office canvas: `canvas.__hits.map(h => h.id)`. Assert: 14 entries whose set equals `expectedAgentIds`.
4. Assert: 14 `div.tag` name tags exist, one per agent display name (`CEO / Orkestratör`, `Proje Yöneticisi`, `Yazılım Geliştirici`, `Kıdemli Geliştirici`, `Araştırmacı`, `Tasarımcı`, `DevOps Mühendisi`, `QA Mühendisi`, `İçerik Araştırmacısı`, `İçerik Stratejisti`, `Senaryo Yazarı`, `Görsel Yönetmen`, `Medya Yapımcısı`, `İçerik Kalite Kontrol`). With no selection, hover or work, every tag has class `quiet` and none has class `sel`.
5. Assert: the empty-state text `Henüz ajan yok. Backend gönderdiği anda burada görünürler.` is **not** shown.
6. Assert: region `Ofis sohbeti` is visible with the input `Görev yazın` and a disabled `Gönder` button.

### TC-04: Persistence and navigation
1. Reload the page (no hash).
2. Assert: still unlocked (no token gate), `h1` is `Ofis`, HUD still shows `14 ajan`.
3. Click sidebar button `getByRole('button', { name: 'Görevler', exact: true })`. Assert: `h1` is `Görevler`.
4. Click sidebar button `getByRole('button', { name: 'Ofis', exact: true })`. Assert: `h1` is `Ofis` and the canvas and HUD render again (TC-02 step 1 values).
5. From `Görevler`, reload the page. Assert: the app comes back on `Ofis` (views have no URL and a reload resets to Office).

### TC-05: Negative and edge cases
- Open a **second, new** isolated context and navigate to `http://localhost:8799/` with no hash. Assert: the token gate is shown and the Office HUD (`14 ajan`) is **not** rendered. Close the context.
- Open a new isolated context and navigate to `badTokenUrl`. Assert: the office data does not load (token gate or an authorization error is shown; `/api/*` calls return 401/403, which is expected here) and no HUD with `14 ajan` appears. Close the context.
- Narrow the viewport to 900x700. Assert: the canvas re-fits (its CSS width changes) and the HUD chips stay visible without overlapping the `Ofis sohbeti` region.

## Assertions
- [ ] URL hash is stripped after unlock; `as_token` exists in sessionStorage.
- [ ] `h1` = `Ofis` in a fresh context and after reload.
- [ ] HUD = `14 ajan`, `0 çalışıyor`, `0 bağlı sunucu`; no `onay bekliyor` chip.
- [ ] 9 room labels; 14 `__hits` entries matching the agent ids; 14 quiet tags.
- [ ] `/api/servers` polled every 20 s.
- [ ] No console errors in DevTools at any step.
- [ ] No failed network requests (no 4xx/5xx), except the expected auth failures in TC-05.

## Screenshots required
- Page initial load (1440x900) after unlock
- HUD close-up
- Token gate in the no-hash context
- Office after returning from `Görevler`

## Pass criteria
All TCs above pass AND no unexpected console/network errors.
