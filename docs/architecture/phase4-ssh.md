# Phase 4 — SSH/SFTP remote servers

## Trust model
| Concern | Decision |
|---|---|
| Credentials | Fernet-encrypted in the `secrets` table; master key `~/.agent-space/secret.key` (0600). Write-only: no endpoint returns them. |
| Host keys | Trust-on-first-use **with a shown fingerprint**: `probe` reads the key without sending credentials, the user compares it and calls `trust`. A different key later => connection refused (HTTP 409). |
| Client config | `~/.ssh/config` is *not* applied when connecting (no ProxyCommand/LocalCommand surprises). ssh-agent only when `auth_type=agent`. Hosts in `~/.ssh/config` / Tailscale peers are only *suggestions* the user clicks. |
| Accounts | `root` refused unless `allow_root`. Level 4 never exists for remote. |
| Paths | Per-server authorized roots; `..` rejected; the path is `realpath`ed over SFTP and re-checked (symlink escape); credential locations (`.ssh`, `.env`, keys…) blocked; `/`, `/home`, `/etc`, the whole home etc. cannot be roots. |
| Levels | effective = min(root level, server `max_level`). Agents additionally need to be assigned to the project owning the path. |
| Writes | Humans write directly (atomic temp+rename, sha conflict check). Agent writes become pending changes (`ssh://<server>/<path>`), re-validated on accept. |
| Execution | Same approval classifier as local; `kind=remote:<id>` approvals; cwd confined to an authorized root; needs level 3; streamed over `terminal.output`; kill/timeout supported. Commands run as the remote account — keep it low-privilege. |
| Errors | Auth/connectivity => 502 (never 401, which the UI treats as a bad API token); unknown host key => 428; changed => 409. |

## Not verified
Tested against an in-process asyncssh server (password and key auth, SFTP, exec) and a real browser — **not** against OpenSSH, Tailscale or a real VPS. CPU% is derived from load average (`cpu_basis: loadavg`), not sampled usage. Docker listing needs docker access for the remote account. Connection pooling has keepalive but no auto-reconnect backoff yet.
