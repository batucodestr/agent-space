# Phase 8 - security, tests, performance, deployment

## Implemented (and how it was verified)
| Area | What | Verified by |
|---|---|---|
| Audit | hash-chained audit log, `GET /api/audit/verify` detects edit/delete | tests/test_hardening.py (edit, delete, restart) |
| Auth | per-install token, failure throttling, one audit line / 30 s (token never logged), `POST /api/auth/rotate` | test_hardening.py |
| HTTP | CSP, nosniff, X-Frame-Options DENY, no-referrer, COOP, `no-store` on /api, 5 MB body cap | test_hardening.py + real Chrome (CSP active, no violations) |
| WS | origin allowlist, close 4408 on slow consumer so the client resyncs | test_git_projects_exec.py + hardening |
| Performance | output flood batched beyond 100 events/s/run; full output still in run buffer | 200k lines in ~0.11 s; flood test |
| Persistence | custom agents + permission levels survive restart (status never persisted) | test_hardening.py |
| UI | 3D office mounted once and hidden (fixes React `removeChild` errors on view switch), favicon | Playwright nav stress: 0 page errors |
| Deploy | `scripts/start.sh` (single process serves API + built UI), Dockerfile, compose (postgres, optional backend profile), launchd/systemd examples | static serving tested; Docker files NOT built |
| PostgreSQL | whole suite runs against `TEST_DATABASE_URL` (`scripts/verify-postgres.sh`) | NOT run (no PostgreSQL here) |
| Sandbox | opt-in `AGENT_SPACE_AGENT_SANDBOX=docker` wraps *agent* commands in a locked-down container; never falls back silently | only argv construction unit-tested |
| Dependencies | `pip-audit`, `pnpm audit --prod`: no known vulnerabilities (at run time) | run once |

## Known limitations (honest list)
- Local commands run as your OS user, **not sandboxed**, unless you enable the experimental Docker sandbox.
- PostgreSQL, Docker (compose, Dockerfile, sandbox), real Anthropic/OpenAI/Ollama/Claude Code runtimes, real OpenSSH/Tailscale were never exercised here.
- Redis is not used (removed from compose). Event history and live run buffers are in memory.
- Not built: interactive PTY terminal with tabs, syntax-highlighted editor, global natural-language command bar, Analytics/History/Permissions screens, themes, token streaming, task dependencies/priorities, obstacle-aware walking.

## Production start
`scripts/start.sh` -> http://127.0.0.1:8787 (bind stays on loopback). Token is in `~/.agent-space/token`.
