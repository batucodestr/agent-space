---
name: project-view-routing
description: agent-space frontend has no URL router; screens are zustand "view" ids behind a single TokenGate — how to enumerate and auth-model them
metadata:
  type: project
---

agent-space UI (apps/frontend, Vite + React 19) has no URL router: every screen is a zustand `view` id from the NAV array in src/ui/Shell.tsx, rendered by `view === "..."` in src/App.tsx. Auto-detection reports "plain" (HTML), which is wrong.

**Why:** The coordinator corrected the framework on 2026-12-23. The only auth is TokenGate (App.tsx): token arrives via `/#token=...`, gets stored in sessionStorage `as_token`, and is sent as header `X-Agent-Space-Token`. The app is single-user with no roles.

**How to apply:** Model each view as path "/" plus a `view` field. Set requiresAuth true, rolesAllowed [], guards ["TokenGate"], and add one token-gate record. Take the Turkish sidebar labels from the `nav.<id>` keys in src/i18n/tr.ts (on mobile the menu button has aria-label "Menüyü aç"). Collect httpMethods by grepping api()/post() calls in each view's component. Settings also pulls in AIProviders.tsx and Vault.tsx. The Files view uses a `base` prefix (/api or /api/servers/{sid}).
