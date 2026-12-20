# Phase 3 - local control service

**Gate:** every file/exec/git call goes through `Permissions.resolve(path, needed_level, actor)`: realpath (symlink escapes
blocked) -> must sit inside an authorized root -> credentials locations denied (.ssh, .aws, .env, keys...) -> root level >= needed
-> for `agent:<id>` actors also: agent level >= needed AND agent assigned to the owning project.
Levels: 1 READ, 2 WRITE, 3 EXECUTE. Level 4 is never granted to a directory. `/` and the home directory cannot be authorized.

**Access:** loopback only; Host-header allowlist (DNS rebinding); per-install random token required for every `/api` call and `/ws`
(file mode 0600); CORS and WS origin restricted to the dev UI.

**Writes:** humans write directly (optimistic sha check, unified diff recorded). Agents never write directly: their edits are stored
as pending changes and applied only after a human accepts the diff (rejected if the file changed in the meantime).

**Execution:** needs root level 3, cwd confined to a root, secrets stripped from the child environment, process group kill, timeout,
output streamed as `terminal.output` events. A heuristic classifier (rm, sudo, package installs, systemctl, destructive git/docker/DB,
curl|sh, command substitution, deploy...) routes risky commands to an approval queue; only the token holder can approve and an approval
cannot be replayed. **Commands run as your OS user and are not sandboxed**; the classifier is not a security proof. Real isolation
(containers / low-privilege accounts) is planned for Phase 8.

**Git:** hardened invocation (no fsmonitor, no hooks, no ext transports) so a hostile repo config cannot execute code.

**Persistence:** SQLAlchemy (SQLite default, PostgreSQL via `DATABASE_URL`): roots, projects, audit log, approvals, file changes.
Agents and the event history are still in memory (Phase 5/7).
