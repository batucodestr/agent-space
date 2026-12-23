---
name: agent-space-qa-conventions
description: Agent Space QA task conventions - token gate start URL, no URL routing, safety no-click list, mutation/cleanup limits (tasks cancel-only, messages uncleanable)
metadata:
  type: project
---

Agent Space QA tasks: start at `http://localhost:8799/#token=${QA_TOKEN}` (never a literal token), land on Ofis, reach views through the sidebar exact-name buttons; a reload returns to Ofis (token kept in sessionStorage). Each runner gets its own isolated browser context, and runners work in parallel on one shared backend. Numbering is assigned by the orchestrator per view (for example dashboard = T07-T12). Do not scan for the next free number.

**Why:** the orchestrator runs several authors and runners at once, so the backend is shared and file numbers would collide.

**How to apply:**
- Never click `Kilitle (token'ı unut)`, `Agent Space'i kapat`, or token rotation.
- Never stop the backend to test a disconnect. Use context offline emulation or the DEV `window.__store`.
- Tasks have only cancel (no delete), so a throwaway task leaves a `cancelled` row. Queue only for an offline agent with an `ayarlanmamış` runtime.
- Messages (`POST /api/messages`) cannot be cleaned up (there is no delete). The orchestrator allows one real send per run (T33). It must go to an offline agent, carry the runId in its text, and be reported as data left behind. All other comms POSTs use `page.route` mocks.
- Never mock a 401. `api.ts` clears the token and reloads on 401. Error boxes everywhere are the `Err` component, which shows `⚠ {detail ?? statusText}`.
- Never write machine-specific values (host, OS version, paths).
- Onaylar (approvals, T25-T30): never act on real pending items. Real approvals run commands, write files, or send to Slack/GitHub. Stub `GET /api/inbox` plus the approve/reject/accept POSTs with `page.route`, using `qa-`-prefixed fake ids and fulfill only. Use `page.routeWebSocket` to inject harmless `qa.noop` events, because the list and the badge refetch only on new `events[0].id`. T30 TC-05 mocks a 401 only in a throwaway context, and the runner skips it if the 401 rule applies.
- Projects: the seed project `hesapmakinesi` (non-git, agents CEO + Yazılım Geliştirici) must never be removed. Throwaway folders go under `<work-root>/qa-{runId}`, where `<work-root>` is derived at runtime as the parent of the hesapmakinesi path. `Kaldır` has no confirm, so every task carries a double-verified "Safe Kaldır procedure".
- App-wide error UI is `⚠ ` + the server `detail` (English), via kit `Err`. Only a successful mutation clears it.
- İçerik Stüdyosu (content, T37-T42): script draft, image generation and video render are paid or heavy, so test them only with page.route mocks. Content tasks can be created but have no delete UI. Config `Kaydet` is mock-only unless the exact previous values are restored (shared config). Asset review uses fully mocked `qa-{runId}-` assets.
- Error banner text convention across views: `⚠ <message>`, cleared by setErr(null) on success or tab switch.
- Files view (T49-T54): seed scratch files only under `<work-root>/hesapmakinesi/qa-{runId}/` with `PUT /api/fs/write` (it creates parent dirs). A binary file can be seeded with JSON content `"QA\u0000BIN\u0001\u0002"` (8 bytes, NUL makes it binary). There is no delete endpoint, so cleanup is an on-disk rm, and the applied change and audit rows stay behind. Kabul et / Reddet only through `page.route` mocks installed before Dosyalar mounts.
- The Bekleyen onay count comes from `/api/inbox` (commands + changes + integrations), not from pendingApprovals.
- Known-defect tasks (for example T87, diagnostics) grade each TC as `KNOWN-DEFECT reproduced` or `FIXED`. Neither fails the task. Any third outcome is a FAIL. Crash defects are triggered by mocked 200 bodies, followed by unroute + reload.
- Token gate (T91-T94): no error text exists on the gate at all. A wrong token gives WS 403 plus a real `/api/inbox` 401 bounce (never mocked). To keep the wrong-token shell visible, delay `/api/**` with page.route and `continue()`. Detect reloads with a `window.__qaMarker`. Fragment regex `^#token=([A-Za-z0-9_-]{20,})$`. Known defects are written as `KD-xx` blocks (current behavior asserted, expected after the fix, reported apart from failures).
- Integrations: writes to external services go through page.route stubs only (never continue()). The keyless `web` integration may be really saved once (T59) and must be removed in cleanup.
- Shared server state (e.g. budget): record original via page.request + `X-Agent-Space-Token` header, restore exactly in finally, verify with GET. Never leave budget mode=block saved; use unreachable limits for real block saves; invalid block payloads only via page.route mocks.
- Servers view: use only the fake host 192.0.2.10. Probe/check/trust/roots go through page.route mocks. Real ~/.ssh/config and Tailscale output are asserted structurally only, never recorded.
