# T10-dashboard-system-health-and-events: System health panel, live events feed and the backend-disconnect state

| Field | Value |
|---|---|
| Route | `/` (no URL routing, view `dashboard`, reached through the sidebar button `Panel`) |
| Source | `apps/frontend/src/ui/Dashboard.tsx`, `apps/frontend/src/ui/describe.ts` |
| Flow | System health (connection chip, host line, meters, audit chain, tool chips); Son etkinlikler feed; backend disconnect |
| Requires auth | yes (token gate) |
| Required role | anonymous |
| Destructive | no (read-only; all fault injection is client-side in this runner's own context) |
| Estimated steps | 30 |

## Preconditions
- App running at `http://localhost:8799/`.
- Token from the `QA_TOKEN` environment variable. Never write a literal token.
- The runner uses its **own isolated browser context**. All route stubs, offline emulation and store injection apply **only to that context**.
- **Never stop, restart or kill the shared backend** to simulate a disconnect. Other runners depend on it.
- Store injection (`window.__store`) is only available in DEV builds. When it is absent, the TCs that depend on it are SKIPPED with reason "no DEV store". They do not fail.
- SAFETY: never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or any token rotation control.

## Test data
- `startUrl = "http://localhost:8799/#token=${QA_TOKEN}"`
- `hostLinePattern = /^.+ · .+ .+ · .+ · \d+ çekirdek$/`. Compare the line field by field against `GET /api/system` → `info.hostname`, `info.os`, `info.os_version`, `info.arch`, `info.cpu_count`. **Do not copy the real host values into the report.** Write `<hostname> · <os> <os_version> · <arch> · <n> çekirdek` instead.
- Meter injection set (via `window.__store.setState({ metrics: {...} })`). Bar colour: `> 85` err, `> 65` warn, else ok:

| Field | Injected value | Text | Bar colour |
|---|---|---|---|
| `cpu_percent` | `86` | `86%` | `var(--err)` |
| `mem_percent` | `66` | `66%` | `var(--warn)` |
| `disk_percent` | `65` | `65%` | `var(--ok)` |
| `cpu_percent` | `85` | `85%` | `var(--warn)` (85 is not > 85) |
| `mem_percent` | `0` | `0%` | `var(--ok)`, width `0%` |
| `disk_percent` | `100` | `100%` | `var(--err)`, width `100%` |
| all | `metrics = null` | `—` | width `0%` |
| `cpu_percent` | `12.6` | `13%` (toFixed(0)) | ok |

- Audit stubs for `GET /api/audit/verify`: `okBody = {"ok": true, "checked": 7}` → chip `doğrulandı · 7 kayıt` (class `ok`); `badBody = {"ok": false, "checked": 7}` → chip `ZİNCİR BOZUK` (class `err`).
- Fake events for feed injection (client-only): `ev(i) = { id: "qa-ev-{runId}-{i}", ts: <now - i seconds>, type: "task.created", agent_id: null, payload: { title: "QA feed {i}" } }`, plus one undescribable event `{ id: "qa-ev-{runId}-x", ts: <now>, type: "qa.unknown", payload: {} }`.

## Steps

### TC-01: Happy path: Sistem sağlığı panel renders real data
1. Open `startUrl`, click `Panel`. Assert: h1 is `Panel`.
2. In `section.panel` with h3 `Sistem sağlığı`: assert the header chip reads `backend çevrimiçi` with class `chip ok`.
3. Assert: the host line is present, matches `hostLinePattern`, and each field equals the corresponding `/api/system` `info` field.
4. Assert: three meters labelled `CPU`, `Bellek`, `Disk`. Each shows an integer `N%` (0 to 100) or `—`. Each bar's inline `width` equals the shown N% (or `0%` for `—`), and its colour follows the threshold rule.
5. Wait 10 s. Assert: at least one meter value or bar width updates live (via `server.metrics` WS events) with no page reload. If nothing changes in 10 s, record "no metric change observed". That is not a failure.
6. Assert: the row `Denetim kaydı bütünlüğü` shows a chip `doğrulandı · {checked} kayıt` with class `ok`, where `{checked}` equals the `checked` field of the page's own `/api/audit/verify` response.
7. Assert: there is one tool chip per key of `/api/system` `tools`. Installed tools show `✓ <name>` with class `chip ok`, and uninstalled tools show `✕ <name>` with class `chip` only (no `ok`). Each chip's `title` attribute equals `tools[name].version` when it is non-null, and is absent when the version is null.

### TC-02: Meter thresholds (DEV store injection)
1. If `window.__store` is undefined, mark this TC SKIPPED ("no DEV store") and continue with TC-03.
2. For each row of the meter injection set, run `window.__store.setState({ metrics: <value> })` and read the meter **in the same tick** (live WS metrics overwrite it within seconds; on a mismatch, retry the inject and read once).
3. Assert: the text and the bar `background` and `width` match the table.

### TC-03: Audit chain chip states (route stubs, this context only)
1. Stub `/api/audit/verify` → `okBody`. Navigate away (`Ofis`) and back (`Panel`) so Dashboard remounts. Assert: chip `doğrulandı · 7 kayıt`, class `ok`.
2. Stub → `badBody`. Remount. Assert: chip `ZİNCİR BOZUK`, class `err`.
3. Stub with a 3 s delay. Remount. Assert: a 90×20 `.skeleton` shows in that row until the response arrives, then the chip appears.
4. Stub → HTTP 500. Remount. Assert (per source, the error is swallowed): the skeleton stays and no chip appears even after 5 s. Record this as an observation, "audit verify failure leaves a permanent skeleton, no error shown", for product review.
5. Remove all stubs.

### TC-04: Son etkinlikler feed
1. In `section.panel` with h3 `Son etkinlikler`, assert: the header chip reads `canlı` with a `.dot.ok.pulse` while connected.
2. When the store has no describable events: assert the empty state `Henüz etkinlik yok. Ajanlar yalnızca gerçek bir çalışma ortamı görev çalıştırdığında durum değiştirir.`
3. Passive live check: when real events arrive during the run (other runners produce them), assert each new `.feed-item` has `<time>` text matching `/^\d+ (sn|dk|sa)$/`, a `●` coloured by tone, and a text. The newest item is first.
4. Injection (DEV store only, else SKIPPED): prepend 45 `ev(i)` items plus the `qa.unknown` event to `events`. Assert:
   - The feed shows exactly **40** items.
   - The first item reads `Görev kuyruğa alındı: QA feed 0` and has tone `info` (`var(--info)`).
   - No item for `qa.unknown` is rendered (undescribable events are filtered out).
   - When the store is restored to its original `events` array, the feed returns to its previous state.
5. Assert: the feed container scrolls (`max-height: 340px`) and does not stretch the panel when it holds 40 items.

### TC-05: Backend disconnect (client-side only)
1. Preferred: `context.setOffline(true)`. Wait up to 15 s for the WebSocket to drop.
2. If the chip has not changed after 15 s (Chromium can keep an existing WebSocket open under offline emulation), use the fallback: `window.__store.setState({ connected: false })`. If neither works, mark this TC SKIPPED with the reason.
3. Assert while disconnected:
   - `Sistem sağlığı` chip reads `backend çevrimdışı` with class `chip err`.
   - The `canlı` chip dot in `Son etkinlikler` has class `dot err` (no `pulse`, no `ok`).
   - The topbar chip reads `Çevrimdışı`, and the sidebar footer reads `Backend yeniden bağlanıyor…`.
   - Stat cells and panels still render their last values (no crash, no blank view).
4. Restore: `context.setOffline(false)` (or `setState({ connected: true })` for the fallback). Assert: within 15 s the chips return to `backend çevrimiçi` / `canlı` with `dot ok pulse`, and the topbar chip reads `Canlı`.

### TC-06: Negative & edge cases
- `/api/system` stubbed to return `tools: {}`: remount. Assert: no tool-chip row is rendered (not an empty box).
- When `system` is not loaded yet (stub `/api/system` with a 5 s delay **before** the first load in a fresh context): assert the host line is absent rather than showing `undefined`.
- A tool whose `version` is null: assert the chip has no `title` attribute.

## Assertions
- [ ] Connection chip, host line, 3 meters, audit chip and tool chips render from real data.
- [ ] Meter text, width and colour follow `>85 err / >65 warn / else ok`, and `—` when missing.
- [ ] Audit chip states `doğrulandı · N kayıt` / `ZİNCİR BOZUK` / skeleton.
- [ ] Feed is capped at 40 items, newest first, with undescribable events filtered out, and the empty-state text is exact.
- [ ] Disconnect shows `backend çevrimdışı`, a `dot err` on `canlı`, and recovery returns to the online state.
- [ ] No machine-specific values (hostnames, paths, IPs, OS versions, usernames) written into the report.
- [ ] No console errors at any step (except the WebSocket error expected during TC-05).
- [ ] No failed network requests (4xx/5xx), except the stubs added on purpose.

## Screenshots required
- Panel initial load (system health panel in view; crop or blur the host line before saving)
- Meter states at 86 / 66 / 65
- Audit `ZİNCİR BOZUK` and skeleton states
- Feed with 40 injected items
- Disconnected state and recovered state

## Pass criteria
All TCs above pass (SKIPPED allowed only where the task says so) AND no unexpected console/network errors.
