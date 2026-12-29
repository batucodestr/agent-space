"""SSH/SFTP remote server management.

Security model (mirrors the local one):
- credentials are encrypted at rest and never returned by any endpoint;
- host keys are pinned by explicit user confirmation (TOFU with a shown fingerprint); a changed key refuses to connect;
- ~/.ssh/config is NOT read when connecting (no ProxyCommand/LocalCommand injection) and the ssh agent is used only if auth_type=agent;
- every remote path must live under a per-server authorized root; effective level = min(root level, server max_level);
- symlinks are resolved on the remote side before the containment check; credentials locations stay blocked;
- root logins require an explicit flag; level 4 is never granted.
"""
from __future__ import annotations

import asyncio
import hmac
import json
import os
import posixpath
import re
import shlex
import stat as statmod
import subprocess
import time
import uuid
from pathlib import Path

import asyncssh
from sqlalchemy import select
from sqlalchemy.orm import Session

from .core import EXECUTE, READ, WRITE, AccessDenied, Conflict, sensitive
from .db import ChangeRow, RemoteRootRow, ServerRow
from .events import Event
from .files import MAX_READ, sha
from .oshelp import NO_WINDOW
from .gitops import BASE as GIT_BASE, BRANCH_FMT, LOG_FMT, MAX_DIFF, parse_branches, parse_log, parse_status

FORBIDDEN_ROOTS = {"/", "/home", "/root", "/etc", "/usr", "/var", "/bin", "/sbin", "/boot", "/dev", "/proc", "/sys", "/lib", "/opt", "/tmp", "/srv", "/mnt"}


class HostKeyUnknown(Exception):
    def __init__(self, fp: str) -> None:
        super().__init__("server host key is not trusted yet: verify the fingerprint, then trust it")
        self.fingerprint = fp


class HostKeyChanged(Exception):
    def __init__(self, old: str, new: str) -> None:
        super().__init__("SERVER HOST KEY CHANGED: refusing to connect (possible man-in-the-middle). Re-trust only if you changed the server.")
        self.old, self.new = old, new


class RemoteError(Exception):
    """Connection/authentication problem (maps to 502, never 401 so the UI does not mistake it for a bad API token)."""


class _Client(asyncssh.SSHClient):
    def __init__(self, pinned: str | None) -> None:
        self.pinned, self.seen = pinned, None

    def validate_host_public_key(self, host, addr, port, key) -> bool:
        self.seen = key.get_fingerprint()
        return self.pinned is not None and hmac.compare_digest(self.seen, self.pinned)


def _d(r: ServerRow) -> dict:
    return dict(id=r.id, name=r.name, host=r.host, port=r.port, username=r.username, auth_type=r.auth_type, key_path=r.key_path,
                has_secret=bool(r.secret_id), pinned_fp=r.pinned_fp, max_level=r.max_level, allow_root=bool(r.allow_root), status=r.status,
                last_check=r.last_check, last_error=r.last_error, info=dict(r.info or {}), created=r.created)


METRICS_CMD = (  # POSIX sh; Linux first, with macOS/BSD fallbacks (sysctl, vm_stat) so a Mac host also reports real numbers
    'echo "HOST=$(hostname)"; echo "KERNEL=$(uname -sr)"; '
    '([ -r /etc/os-release ] && . /etc/os-release; echo "OS=${PRETTY_NAME:-$(sw_vers -productName 2>/dev/null) $(sw_vers -productVersion 2>/dev/null)}"); '
    'echo "NPROC=$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 1)"; '
    'echo "LOAD=$(cut -d" " -f1 /proc/loadavg 2>/dev/null || sysctl -n vm.loadavg 2>/dev/null | awk \'{print $2}\')"; '
    "if command -v free >/dev/null 2>&1; then free -b | awk '/Mem:/{print \"MEM_TOTAL=\"$2; print \"MEM_USED=\"$3}'; "
    "elif command -v vm_stat >/dev/null 2>&1; then echo \"MEM_TOTAL=$(sysctl -n hw.memsize)\"; "
    "vm_stat | awk '/page size of/{ps=$8} /Pages active/{a=$3} /Pages wired/{w=$4} /occupied by compressor/{c=$5} "
    "END{gsub(/\\./,\"\",a); gsub(/\\./,\"\",w); gsub(/\\./,\"\",c); printf \"MEM_USED=%.0f\\n\", (a+w+c)*ps}'; fi; "
    "df -P / 2>/dev/null | awk 'NR==2{print \"DISK_PCT=\"$5}'; "
    'echo "IP=$(hostname -I 2>/dev/null | cut -d" " -f1)"'
)


def parse_metrics(out: str) -> dict:
    kv = dict(l.split("=", 1) for l in out.splitlines() if "=" in l)
    nproc = int(kv.get("NPROC") or 1)
    load = float(kv["LOAD"]) if kv.get("LOAD") else None
    mt, mu = int(kv.get("MEM_TOTAL") or 0), int(kv.get("MEM_USED") or 0)
    return dict(hostname=kv.get("HOST"), os=kv.get("OS"), kernel=kv.get("KERNEL"), ip=kv.get("IP") or None, cpu_count=nproc,
                load1=load, cpu_percent=None if load is None else min(100.0, round(load / nproc * 100, 1)), cpu_basis="loadavg",
                mem_total=mt, mem_used=mu, mem_percent=round(mu / mt * 100, 1) if mt else None,
                disk_percent=float(kv["DISK_PCT"].rstrip("%")) if kv.get("DISK_PCT") else None)


def parse_ssh_config(text: str) -> list[dict]:
    hosts, cur = [], None
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        m = re.match(r"(\w+)\s*[= ]\s*(.+)", line)
        if not m:
            continue
        k, v = m.group(1).lower(), m.group(2).strip()
        if k == "host":
            cur = None
            names = [h for h in v.split() if not re.search(r"[*?!]", h)]
            if names:
                cur = {"alias": names[0], "host": names[0], "user": None, "port": 22, "identity_file": None}
                hosts.append(cur)
        elif cur is not None:
            if k == "hostname":
                cur["host"] = v
            elif k == "user":
                cur["user"] = v
            elif k == "port" and v.isdigit():
                cur["port"] = int(v)
            elif k == "identityfile":
                cur["identity_file"] = v
    return hosts


def parse_tailscale(js: dict) -> list[dict]:
    peers = []
    for p in (js.get("Peer") or {}).values():
        peers.append(dict(name=(p.get("DNSName") or p.get("HostName") or "").rstrip("."), host_name=p.get("HostName"), ips=p.get("TailscaleIPs") or [],
                          os=p.get("OS"), online=bool(p.get("Online"))))
    return sorted(peers, key=lambda x: (not x["online"], x["name"]))


class Remote:
    def __init__(self, svc) -> None:
        self.svc = svc
        self._conns: dict[str, asyncssh.SSHClientConnection] = {}
        self._locks: dict[str, asyncio.Lock] = {}

    # ---------------------------------------------------------------- servers CRUD
    def _row(self, s: Session, sid: str) -> ServerRow:
        r = s.get(ServerRow, sid)
        if not r:
            raise FileNotFoundError(f"server {sid}")
        return r

    def list(self) -> list[dict]:
        with Session(self.svc.engine) as s:
            rows = [_d(r) for r in s.scalars(select(ServerRow).order_by(ServerRow.name))]
        runs = self.svc.exec.runs.values()
        for r in rows:
            projs = [p for p in self.svc.projects.list() if p["server_id"] == r["id"]]
            ids = {a for p in projs for a in p["agent_ids"]}
            r["projects"] = len(projs)
            r["agents"] = sum(1 for a in ids if (ag := self.svc.registry.get(a)) and ag.status != "offline")
            r["terminal_sessions"] = sum(1 for x in runs if x.get("server_id") == r["id"] and x["status"] == "running")
        return rows

    def get(self, sid: str) -> dict:
        with Session(self.svc.engine) as s:
            return _d(self._row(s, sid))

    def create(self, name: str, host: str, username: str, auth_type: str, port: int = 22, key_path: str | None = None, password: str | None = None,
               private_key: str | None = None, passphrase: str | None = None, max_level: int = 1, allow_root: bool = False) -> dict:
        if auth_type not in ("password", "key", "agent"):
            raise ValueError("auth_type must be password, key or agent")
        if max_level not in (1, 2, 3):
            raise ValueError("max_level must be 1-3 (level 4 is never granted)")
        if username == "root" and not allow_root:
            raise ValueError("use a dedicated low-privilege account; set allow_root=true only if you really need root")
        if not re.fullmatch(r"[A-Za-z0-9._:-]+", host) or not (1 <= port <= 65535):
            raise ValueError("invalid host or port")
        if auth_type == "password" and not password:
            raise ValueError("password required")
        if auth_type == "key":
            if key_path:
                if not Path(key_path).expanduser().is_file():
                    raise ValueError("key_path does not exist on this machine")
            elif private_key:
                try:
                    asyncssh.import_private_key(private_key, passphrase)
                except Exception as e:
                    raise ValueError(f"cannot load private key: {e}")
            else:
                raise ValueError("key_path or private_key required")
        secret = {k: v for k, v in dict(password=password, private_key=private_key, passphrase=passphrase).items() if v}
        sid_secret = self.svc.secrets.put(secret) if secret else None
        with Session(self.svc.engine) as s:
            if s.scalar(select(ServerRow).where(ServerRow.name == name)):
                raise Conflict("a server with this name exists")
            row = ServerRow(id=uuid.uuid4().hex[:10], name=name, host=host, port=port, username=username, auth_type=auth_type,
                            key_path=str(Path(key_path).expanduser()) if key_path else None, secret_id=sid_secret, max_level=max_level,
                            allow_root=int(allow_root), created=time.time(), info={})
            s.add(row)
            s.commit()
            out = _d(row)
        self.svc.audit.record("user", "server.add", f"{username}@{host}:{port}", detail={"auth": auth_type, "max_level": max_level})
        return out

    def update(self, sid: str, max_level: int | None = None, name: str | None = None) -> dict:
        with Session(self.svc.engine) as s:
            r = self._row(s, sid)
            if max_level is not None:
                if max_level not in (1, 2, 3):
                    raise ValueError("max_level must be 1-3")
                r.max_level = max_level
            if name:
                r.name = name
            s.commit()
            out = _d(r)
        self.svc.audit.record("user", "server.update", sid, detail={"max_level": max_level})
        return out

    async def delete(self, sid: str) -> None:
        with Session(self.svc.engine) as s:
            r = self._row(s, sid)
            secret = r.secret_id
            s.delete(r)
            for rr in s.scalars(select(RemoteRootRow).where(RemoteRootRow.server_id == sid)):
                s.delete(rr)
            s.commit()
        self.svc.secrets.delete(secret)
        conn = self._conns.pop(sid, None)
        if conn:
            conn.close()
        self.svc.audit.record("user", "server.delete", sid)

    # ---------------------------------------------------------------- connection / host keys
    def _options(self, r: ServerRow, client: _Client) -> dict:
        sec = self.svc.secrets.get(r.secret_id)
        o: dict = dict(host=r.host, port=r.port, username=r.username, known_hosts=(), client_factory=lambda: client, config=[],
                       connect_timeout=10, keepalive_interval=30, agent_path=None, agent_forwarding=False)
        if r.auth_type == "password":
            o.update(password=sec.get("password"), client_keys=None, preferred_auth="password")
        elif r.auth_type == "key":
            key = asyncssh.import_private_key(sec["private_key"], sec.get("passphrase")) if sec.get("private_key") else \
                asyncssh.read_private_key(r.key_path, sec.get("passphrase"))
            o.update(client_keys=[key], preferred_auth="publickey", password=None)
        else:  # agent
            o.pop("agent_path")
            o.update(client_keys=None, preferred_auth="publickey", password=None)
        return o

    async def _open(self, r: ServerRow, pinned: str | None) -> asyncssh.SSHClientConnection:
        client = _Client(pinned)
        try:
            return await asyncssh.connect(**self._options(r, client))
        except asyncssh.HostKeyNotVerifiable:
            if client.seen and pinned:
                raise HostKeyChanged(pinned, client.seen)
            if client.seen:
                raise HostKeyUnknown(client.seen)
            raise RemoteError("host key could not be verified")
        except asyncssh.PermissionDenied:
            raise RemoteError("authentication failed (check username and credentials)")
        except (OSError, asyncssh.Error, asyncio.TimeoutError) as e:
            raise RemoteError(f"cannot connect: {e or type(e).__name__}")

    async def probe(self, sid: str) -> str:
        """Fetch the server's host key fingerprint without authenticating (no credentials are sent)."""
        with Session(self.svc.engine) as s:
            r = self._row(s, sid)
            host, port = r.host, r.port
        client = _Client(None)
        try:
            await asyncssh.connect(host, port, known_hosts=(), client_factory=lambda: client, config=[], connect_timeout=10,
                                   username="probe", client_keys=None, password=None, agent_path=None, preferred_auth="none")
        except Exception:
            pass
        if not client.seen:
            raise RemoteError("could not reach the server to read its host key")
        return client.seen

    async def trust(self, sid: str, fingerprint: str) -> dict:
        fresh = await self.probe(sid)
        if not hmac.compare_digest(fresh, fingerprint):
            raise ValueError("fingerprint does not match what the server presents now; verify it again")
        with Session(self.svc.engine) as s:
            r = self._row(s, sid)
            old, r.pinned_fp = r.pinned_fp, fresh
            s.commit()
            out = _d(r)
        self._conns.pop(sid, None)
        self.svc.audit.record("user", "server.trust", sid, detail={"fingerprint": fresh, "replaced": old})
        return out

    async def conn(self, sid: str) -> asyncssh.SSHClientConnection:
        lock = self._locks.setdefault(sid, asyncio.Lock())
        async with lock:
            c = self._conns.get(sid)
            if c is not None and not c.is_closed():
                return c
            with Session(self.svc.engine) as s:
                r = self._row(s, sid)
                pinned = r.pinned_fp
                s.expunge(r)
            if not pinned:
                raise HostKeyUnknown(await self.probe(sid))
            try:
                c = await self._open(r, pinned)
            except (RemoteError, HostKeyChanged) as e:
                self._set_status(sid, "error", str(e))
                raise
            self._conns[sid] = c
            return c

    def _set_status(self, sid: str, status: str, err: str | None = None, info: dict | None = None) -> None:
        with Session(self.svc.engine) as s:
            r = s.get(ServerRow, sid)
            if r:
                r.status, r.last_error, r.last_check = status, err, time.time()
                if info:
                    r.info = info
                s.commit()

    async def check(self, sid: str) -> dict:
        try:
            c = await self.conn(sid)
            res = await asyncio.wait_for(c.run(METRICS_CMD, check=False), 20)
        except (HostKeyUnknown,):
            raise
        except (RemoteError, HostKeyChanged, asyncio.TimeoutError, OSError, asyncssh.Error) as e:
            self._conns.pop(sid, None)
            self._set_status(sid, "offline" if isinstance(e, (asyncio.TimeoutError, OSError)) else "error", str(e) or type(e).__name__)
            raise RemoteError(str(e) or "connection failed") if not isinstance(e, (RemoteError, HostKeyChanged)) else e
        info = parse_metrics(res.stdout or "")
        self._set_status(sid, "online", None, info)
        self.svc.bus.publish(Event(type="server.metrics", source=f"server:{sid}", payload=dict(server_id=sid, **info)))
        self.svc.audit.record("user", "server.check", sid, detail={"hostname": info.get("hostname")})
        return self.get(sid)

    async def fixed(self, sid: str, command: str, timeout: float = 30) -> str:
        """Run an internally built, read-only command (never user-supplied text)."""
        c = await self.conn(sid)
        res = await asyncio.wait_for(c.run(command, check=False), timeout)
        if res.exit_status != 0:
            raise ValueError((res.stderr or res.stdout or f"exit {res.exit_status}").strip()[:500])
        return res.stdout or ""

    # ---------------------------------------------------------------- remote roots / authorization
    def roots(self, sid: str) -> list[dict]:
        with Session(self.svc.engine) as s:
            self._row(s, sid)
            return [dict(path=r.path, level=r.level) for r in s.scalars(select(RemoteRootRow).where(RemoteRootRow.server_id == sid))]

    async def add_root(self, sid: str, path: str, level: int) -> dict:
        srv = self.get(sid)
        if level not in (1, 2, 3):
            raise ValueError("level must be 1-3")
        p = posixpath.normpath(path)
        if not p.startswith("/") or ".." in path.split("/"):
            raise ValueError("absolute path without '..' required")
        if p in FORBIDDEN_ROOTS or p == f"/home/{srv['username']}" or p.rstrip("/") in ("/home/" + srv["username"],):
            raise AccessDenied("refusing a system directory or the whole home directory: authorize a specific project folder")
        if sensitive(Path(*Path(p).parts[1:])):
            raise AccessDenied("protected credentials location")
        c = await self.conn(sid)
        async with c.start_sftp_client() as sftp:
            if not await sftp.isdir(p):
                raise ValueError("not an existing directory on the server")
            real = await sftp.realpath(p)
        real = real.decode() if isinstance(real, bytes) else real
        if real in FORBIDDEN_ROOTS:
            raise AccessDenied("path resolves to a system directory")
        with Session(self.svc.engine) as s:
            row = s.get(RemoteRootRow, (sid, real))
            if row:
                row.level = level
            else:
                s.add(RemoteRootRow(server_id=sid, path=real, level=level))
            s.commit()
        self.svc.audit.record("user", "remote_root.grant", f"{sid}:{real}", detail={"level": level})
        return dict(path=real, level=level)

    def remove_root(self, sid: str, path: str) -> bool:
        with Session(self.svc.engine) as s:
            row = s.get(RemoteRootRow, (sid, posixpath.normpath(path)))
            if not row:
                return False
            s.delete(row)
            s.commit()
        self.svc.audit.record("user", "remote_root.revoke", f"{sid}:{path}")
        return True

    @staticmethod
    def _within(p: str, root: str) -> bool:
        return p == root or p.startswith(root.rstrip("/") + "/")

    async def resolve(self, sid: str, path: str, needed: int, actor: str = "user") -> str:
        srv = self.get(sid)
        if ".." in path.split("/"):
            raise ValueError("'..' is not allowed")
        p = posixpath.normpath(path)
        if not p.startswith("/"):
            raise ValueError("tam (mutlak) bir yol gerekli")
        roots = self.roots(sid)
        if not any(self._within(p, r["path"]) for r in roots):
            raise AccessDenied("bu yol, bu sunucuda izin verilen klasörlerin dışında")
        c = await self.conn(sid)
        async with c.start_sftp_client() as sftp:
            try:
                real = await sftp.realpath(p)
            except (asyncssh.SFTPError, OSError):
                parent = await sftp.realpath(posixpath.dirname(p))  # non-existing target: its parent must resolve
                real = posixpath.join(parent.decode() if isinstance(parent, bytes) else parent, posixpath.basename(p))
        real = real.decode() if isinstance(real, bytes) else real
        best = None
        for r in roots:
            if self._within(real, r["path"]) and (best is None or len(r["path"]) > len(best["path"])):
                best = r
        if best is None:
            raise AccessDenied("path resolves (via symlink) outside the authorized directories")
        why = sensitive(Path(posixpath.relpath(real, best["path"])))
        if why:
            raise AccessDenied(why)
        lvl = min(best["level"], srv["max_level"])
        if lvl < needed:
            raise AccessDenied(f"effective level here is {lvl} (directory {best['level']}, server cap {srv['max_level']}); the operation needs {needed}")
        if actor.startswith("agent:"):
            agent = self.svc.registry.get(actor[6:])
            if agent is None or agent.permission_level < needed:
                raise AccessDenied("agent permission level too low")
            proj = self.svc.projects.for_remote_path(sid, real)
            if proj is None or agent.id not in proj["agent_ids"]:
                raise AccessDenied("agent is not assigned to the project that owns this path")
        return real

    # ---------------------------------------------------------------- files (SFTP)
    async def list_dir(self, sid: str, path: str, actor: str = "user") -> list[dict]:
        real = await self.resolve(sid, path, READ, actor)
        c = await self.conn(sid)
        async with c.start_sftp_client() as sftp:
            if not await sftp.isdir(real):
                raise ValueError("not a directory")
            names = await sftp.readdir(real)
        out = []
        for n in names:
            fn = n.filename.decode() if isinstance(n.filename, bytes) else n.filename
            if fn in (".", ".."):
                continue
            a, blocked = n.attrs, sensitive(Path(fn)) is not None
            is_dir = a.permissions is not None and statmod.S_ISDIR(a.permissions)
            out.append(dict(name=fn, type="dir" if is_dir else "file", size=None if blocked else a.size, mtime=a.mtime, blocked=blocked,
                            symlink=a.permissions is not None and statmod.S_ISLNK(a.permissions)))
        out.sort(key=lambda e: (e["type"] != "dir", e["name"].lower()))
        self.svc.audit.record(actor, "ssh.fs.list", f"{sid}:{real}")
        return out[:2000]

    async def read_file(self, sid: str, path: str, actor: str = "user") -> dict:
        real = await self.resolve(sid, path, READ, actor)
        c = await self.conn(sid)
        async with c.start_sftp_client() as sftp:
            st = await sftp.stat(real)
            if st.permissions is not None and statmod.S_ISDIR(st.permissions):
                raise FileNotFoundError(path)
            if (st.size or 0) > MAX_READ:
                raise ValueError(f"file too large ({st.size} bytes, limit {MAX_READ})")
            async with sftp.open(real, "rb") as f:
                raw = await f.read()
        self.svc.audit.record(actor, "ssh.fs.read", f"{sid}:{real}")
        if b"\0" in raw[:8192]:
            return dict(path=real, binary=True, size=len(raw))
        text = raw.decode("utf-8", errors="replace")
        return dict(path=real, binary=False, size=len(raw), content=text, sha=sha(text))

    async def _apply(self, sid: str, real: str, content: str) -> None:
        c = await self.conn(sid)
        tmp = posixpath.join(posixpath.dirname(real), f".{posixpath.basename(real)}.agentspace-tmp")
        async with c.start_sftp_client() as sftp:
            existing = None
            try:
                existing = (await sftp.stat(real)).permissions
            except (asyncssh.SFTPError, OSError):
                pass
            async with sftp.open(tmp, "wb") as f:
                await f.write(content.encode())
            if existing is not None:
                await sftp.chmod(tmp, statmod.S_IMODE(existing))
            try:
                await sftp.posix_rename(tmp, real)
            except (asyncssh.SFTPError, OSError):
                try:
                    await sftp.remove(real)
                except (asyncssh.SFTPError, OSError):
                    pass
                await sftp.rename(tmp, real)

    async def write_file(self, sid: str, path: str, content: str, expected_sha: str | None = None, actor: str = "user") -> dict:
        import difflib
        real = await self.resolve(sid, path, WRITE, actor)
        if ".git" in real.split("/"):
            raise AccessDenied("writing inside .git is not allowed")
        if len(content.encode()) > MAX_READ:
            raise ValueError("içerik çok büyük")
        try:
            cur = await self.read_file(sid, real, actor)
            if cur.get("binary"):
                raise ValueError("refusing to overwrite a binary file")
            before, exists = cur["content"], True
        except FileNotFoundError:
            before, exists = "", False
        except (asyncssh.SFTPError, OSError):
            before, exists = "", False
        before_sha = sha(before)
        if expected_sha is not None and exists and expected_sha != before_sha:
            raise Conflict("file changed on the server since it was read")
        name = posixpath.basename(real)
        diff = "".join(difflib.unified_diff(before.splitlines(True), content.splitlines(True), f"a/{name}", f"b/{name}"))
        cid, agent = uuid.uuid4().hex[:12], actor.startswith("agent:")
        ask = agent and (not self.svc.autonomy.auto or self.svc.autonomy.asks(["delete"] if before and not content.strip() else []))
        with Session(self.svc.engine) as s:
            s.add(ChangeRow(id=cid, ts=time.time(), path=f"ssh://{sid}{real}", actor=actor, before_sha=before_sha, new_content=content, diff=diff,
                            status="pending" if ask else "applied"))
            s.commit()
        if ask:
            self.svc.audit.record(actor, "ssh.fs.propose", f"{sid}:{real}", detail={"change": cid})
            self.svc.bus.publish(Event(type="file.changed", source=actor, agent_id=actor[6:], payload=dict(path=real, server_id=sid, status="pending", change_id=cid)))
            return dict(status="pending", change_id=cid, diff=diff)
        await self._apply(sid, real, content)
        self.svc.audit.record(actor, "ssh.fs.write", f"{sid}:{real}", detail={"change": cid})
        self.svc.bus.publish(Event(type="file.changed", source=actor, agent_id=actor[6:] if agent else None, payload=dict(path=real, server_id=sid, status="applied", change_id=cid)))
        return dict(status="applied", change_id=cid, sha=sha(content), diff=diff)

    async def resolve_change(self, cid: str, accept: bool) -> dict:
        with Session(self.svc.engine) as s:
            r = s.get(ChangeRow, cid)
            if not r or r.status != "pending" or not r.path.startswith("ssh://"):
                raise FileNotFoundError(cid)
            sid, _, rest = r.path[len("ssh://"):].partition("/")
            real = "/" + rest
            before_sha, content = r.before_sha, r.new_content
        if accept:
            real = await self.resolve(sid, real, WRITE)
            try:
                cur = (await self.read_file(sid, real))["content"]
            except FileNotFoundError:
                cur = ""
            if sha(cur) != before_sha:
                raise Conflict("file changed since the agent proposed this edit; ask the agent to redo it")
            await self._apply(sid, real, content)
        with Session(self.svc.engine) as s:
            r = s.get(ChangeRow, cid)
            r.status = "applied" if accept else "rejected"
            s.commit()
            out = dict(id=r.id, ts=r.ts, path=r.path, actor=r.actor, status=r.status, diff=r.diff, before_sha=r.before_sha)
        self.svc.audit.record("user", "ssh.fs.accept" if accept else "ssh.fs.reject", f"{sid}:{real}", detail={"change": cid})
        self.svc.bus.publish(Event(type="file.changed", payload=dict(path=real, server_id=sid, status=out["status"], change_id=cid)))
        return out

    async def search(self, sid: str, path: str, q: str, actor: str = "user") -> list[dict]:
        real = await self.resolve(sid, path, READ, actor)
        cmd = (f"find {shlex.quote(real)} -maxdepth 8 \\( -name node_modules -o -name .git -o -name .venv -o -name .ssh -o -name '.env*' \\) -prune "
               f"-o -iname {shlex.quote('*' + q + '*')} -print 2>/dev/null | head -200")
        out = await self.fixed(sid, cmd)
        return [{"path": l, "kind": "name"} for l in out.splitlines() if l]

    # ---------------------------------------------------------------- git / projects / docker over SSH
    async def _git(self, sid: str, real: str, args: list[str]) -> str:
        cmd = " ".join(shlex.quote(a) for a in [*GIT_BASE, "-C", real, *args])
        return await self.fixed(sid, f"GIT_TERMINAL_PROMPT=0 GIT_OPTIONAL_LOCKS=0 {cmd}")

    async def git_status(self, sid: str, path: str, actor="user") -> dict:
        return parse_status(await self._git(sid, await self.resolve(sid, path, READ, actor), ["status", "--porcelain=v2", "-b"]))

    async def git_log(self, sid: str, path: str, n: int = 30, actor="user") -> list[dict]:
        return parse_log(await self._git(sid, await self.resolve(sid, path, READ, actor), ["log", f"-n{max(1, min(n, 200))}", LOG_FMT]))

    async def git_diff(self, sid: str, path: str, file: str | None = None, staged: bool = False, actor="user") -> str:
        real = await self.resolve(sid, path, READ, actor)
        args = ["diff"] + (["--cached"] if staged else [])
        if file:
            args += ["--", await self.resolve(sid, posixpath.join(real, file), READ, actor)]
        return (await self._git(sid, real, args))[:MAX_DIFF]

    async def git_branches(self, sid: str, path: str, actor="user") -> list[dict]:
        return parse_branches(await self._git(sid, await self.resolve(sid, path, READ, actor), ["branch", BRANCH_FMT]))

    async def git_create_branch(self, sid: str, path: str, name: str, actor="user") -> dict:
        real = await self.resolve(sid, path, WRITE, actor)
        if name.startswith("-") or not name.strip():
            raise ValueError("invalid branch name")
        await self._git(sid, real, ["check-ref-format", "--branch", name])
        await self._git(sid, real, ["switch", "-c", name])
        self.svc.audit.record(actor, "ssh.git.branch", f"{sid}:{real}", detail={"name": name})
        return {"branch": name}

    async def discover(self, sid: str) -> list[dict]:
        known = {p["path"] for p in self.svc.projects.list() if p["server_id"] == sid}
        found: list[dict] = []
        for root in self.roots(sid):
            cmd = (f"find {shlex.quote(root['path'])} -maxdepth 4 \\( -name node_modules -o -name .venv -o -name venv -o -name __pycache__ \\) -prune "
                   f"-o -name .git -prune -print 2>/dev/null | head -200")
            for line in (await self.fixed(sid, cmd)).splitlines():
                d = posixpath.dirname(line.rstrip("/"))
                if d and all(f["path"] != d for f in found):
                    found.append(dict(path=d, name=posixpath.basename(d), registered=d in known))
        return found

    async def add_project(self, sid: str, path: str, name: str | None = None) -> dict:
        real = await self.resolve(sid, path, READ)
        return self.svc.projects.insert(real, name or posixpath.basename(real), None, sid)

    async def docker_ps(self, sid: str) -> list[dict]:
        out = await self.fixed(sid, "docker ps -a --format '{{json .}}'")
        rows = []
        for l in out.splitlines():
            try:
                j = json.loads(l)
                rows.append(dict(id=j.get("ID"), name=j.get("Names"), image=j.get("Image"), state=j.get("State"), status=j.get("Status"), ports=j.get("Ports")))
            except ValueError:
                pass
        return rows

    # ---------------------------------------------------------------- remote command execution
    async def start_run(self, command: str, cwd: str, actor: str, timeout: float | None, sid: str, approval_id: str | None) -> dict:
        ex = self.svc.exec
        conn = await self.conn(sid)
        wrapped = f"bash -c {shlex.quote(f'cd {shlex.quote(cwd)} && {command}')}"
        proc = await conn.create_process(wrapped, stderr=asyncssh.STDOUT, encoding=None)
        run = ex.new_run(command, cwd, actor, approval_id, server_id=sid)
        self.svc.audit.record(actor, "ssh.exec.start", command, detail={"server": sid, "cwd": cwd, "run": run["id"]})

        async def kill() -> None:
            proc.terminate()
            proc.close()

        ex.remote_kill[run["id"]] = kill

        async def pump() -> None:
            async def read() -> None:
                buf = b""
                while chunk := await proc.stdout.read(4096):
                    buf += chunk
                    *lines, buf = buf.split(b"\n")
                    for ln in lines:
                        ex.emit(run, ln.decode(errors="replace")[:4000])
                if buf:
                    ex.emit(run, buf.decode(errors="replace")[:4000])
            try:
                await asyncio.wait_for(read(), timeout)
                await proc.wait(check=False)
            except asyncio.TimeoutError:
                run["status"] = "timeout"
                proc.close()
            except (asyncssh.Error, OSError):
                if not run.get("killed"):
                    run["status"] = "error"
            ex.remote_kill.pop(run["id"], None)
            ex.finalize(run, proc.exit_status)

        asyncio.create_task(pump())
        return dict(status="started", run_id=run["id"])

    # ---------------------------------------------------------------- discovery helpers (read-only, on explicit request)
    @staticmethod
    def ssh_config_hosts() -> list[dict]:
        f = Path.home() / ".ssh" / "config"
        return parse_ssh_config(f.read_text()) if f.is_file() else []

    @staticmethod
    def tailscale_peers() -> dict:
        try:
            r = subprocess.run(["tailscale", "status", "--json"], capture_output=True, text=True, timeout=8, **NO_WINDOW)
        except (FileNotFoundError, subprocess.TimeoutExpired):
            return {"available": False, "peers": []}
        if r.returncode != 0:
            return {"available": True, "running": False, "peers": [], "error": (r.stderr or r.stdout).strip()[:200]}
        return {"available": True, "running": True, "peers": parse_tailscale(json.loads(r.stdout))}
