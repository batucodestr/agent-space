# Architecture (Phase 1-2)

Modular monolith. `apps/backend` (FastAPI) owns all state; `apps/frontend` (Vite + React + R3F) only renders
state derived from backend snapshots and WebSocket events (`/ws`). No endpoint can set an agent's status:
only runtimes/orchestrator call `AgentRegistry.set_status`, so the office cannot show fake activity.
New agents start `offline` with no runtime ("provider: unconfigured") until an adapter is attached (Phase 5).

Security so far: loopback-only CORS and WS origin check, privilege guard (levels 3-4 cannot be self-granted).
Auth, RBAC, encrypted secrets, audit log, approvals: Phase 8 (design stays as in the project brief).

References: see NOTICE.md (Hermes3D = MIT design reference; clawd-on-desk = AGPL, ideas only).
