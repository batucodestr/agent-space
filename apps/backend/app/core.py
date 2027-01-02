"""Service container, audit log and the path/permission gate.

Every filesystem or execution operation resolves its path through Permissions.resolve().
"""
from __future__ import annotations

import hashlib
import json
import os
import secrets
import subprocess
import threading
import time
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .agents import AgentRegistry
from .db import AgentRow, AuditRow, Base, RootRow, make_engine
from .events import EventBus
from .oshelp import make_private, owner_only, restrict_to_owner

READ, WRITE, EXECUTE, ADMIN = 1, 2, 3, 4


class AccessDenied(Exception):
    pass


class Conflict(Exception):
    pass


# Never readable/writable even inside an authorized root.
SENSITIVE_DIRS = {".ssh", ".gnupg", ".aws", ".kube", ".docker", ".azure", ".password-store", "keychains",
                  "1password", ".tor", ".mozilla"}
SENSITIVE_NAMES = {"id_rsa", "id_dsa", "id_ecdsa", "id_ed25519", ".netrc", ".npmrc", ".pypirc", ".git-credentials",
                   "credentials", "credentials.json", "secrets.json", "login data", "cookies", "known_hosts"}
SENSITIVE_SUFFIX = (".pem", ".key", ".p12", ".pfx", ".kdbx", ".ppk")
TEMPLATE_SUFFIX = (".example", ".sample", ".template", ".dist")


def sensitive(rel: Path) -> str | None:
    for part in rel.parts:
        low = part.lower()
        if low in SENSITIVE_DIRS:
            return f"'{part}' is a protected credentials location"
        if low in SENSITIVE_NAMES or low.endswith(SENSITIVE_SUFFIX):
            return f"'{part}' looks like a secret/credential file"
        if (low == ".env" or low.startswith(".env.")) and not low.endswith(TEMPLATE_SUFFIX):
            return f"'{part}' is an environment secrets file"
    return None


def _row_hash(prev: str, ts: float, actor: str, action: str, target: str, outcome: str, detail: dict) -> str:
    body = json.dumps([prev, repr(float(ts)), actor, action, target, outcome, detail], sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(body.encode()).hexdigest()


class Audit:
    """Append-only log with a hash chain: each row commits to the previous one, so editing or deleting a row in the database
    is detectable with verify(). (It proves tampering after the fact; someone with full write access to the DB *and* the code could re-chain.)"""

    def __init__(self, svc: "Services") -> None:
        self.svc = svc
        self._lock = threading.Lock()

    def record(self, actor: str, action: str, target, outcome: str = "ok", detail: dict | None = None) -> None:
        with self._lock, Session(self.svc.engine) as s:
            prev = s.scalar(select(AuditRow.hash).order_by(AuditRow.id.desc()).limit(1)) or ""
            ts, detail = time.time(), json.loads(json.dumps(detail or {}, default=str))
            s.add(AuditRow(ts=ts, actor=actor, action=action, target=str(target), outcome=outcome, detail=detail, prev_hash=prev,
                           hash=_row_hash(prev, ts, actor, action, str(target), outcome, detail)))
            s.commit()

    def verify(self) -> dict:
        prev, n = "", 0
        with Session(self.svc.engine) as s:
            for r in s.scalars(select(AuditRow).order_by(AuditRow.id)):
                if r.prev_hash != prev or r.hash != _row_hash(prev, r.ts, r.actor, r.action, r.target, r.outcome, r.detail or {}):
                    return dict(ok=False, checked=n, broken_at=r.id)
                prev, n = r.hash, n + 1
        return dict(ok=True, checked=n, broken_at=None)

    def recent(self, limit: int = 100) -> list[dict]:
        with Session(self.svc.engine) as s:
            rows = s.scalars(select(AuditRow).order_by(AuditRow.id.desc()).limit(limit)).all()
            return [dict(id=r.id, ts=r.ts, actor=r.actor, action=r.action, target=r.target, outcome=r.outcome, detail=r.detail) for r in rows]


class Permissions:
    def __init__(self, svc: "Services") -> None:
        self.svc = svc

    def roots(self) -> list[tuple[Path, int]]:
        with Session(self.svc.engine) as s:
            return [(Path(r.path), r.level) for r in s.scalars(select(RootRow))]

    def add_root(self, path: str, level: int) -> dict:
        p = Path(path).expanduser()
        if not p.is_absolute():
            raise ValueError("tam (mutlak) bir yol gerekli")
        real = Path(os.path.realpath(p))
        if not real.is_dir():
            raise ValueError("not an existing directory")
        if level not in (READ, WRITE, EXECUTE):
            raise ValueError("a directory can be granted level 1-3; level 4 is never granted to directories")
        if real == Path(real.anchor) or real == Path.home().resolve():
            raise AccessDenied("refusing filesystem root / home directory: authorize a specific project folder")
        if sensitive(Path(*real.parts[1:])):
            raise AccessDenied(sensitive(Path(*real.parts[1:])) or "protected")
        with Session(self.svc.engine) as s:
            row = s.get(RootRow, str(real))
            if row:
                row.level = level
            else:
                s.add(RootRow(path=str(real), level=level))
            s.commit()
        self.svc.audit.record("user", "root.grant", real, detail={"level": level})
        return {"path": str(real), "level": level}

    def remove_root(self, path: str) -> bool:
        real = os.path.realpath(Path(path).expanduser())
        with Session(self.svc.engine) as s:
            row = s.get(RootRow, real)
            if not row:
                return False
            s.delete(row)
            s.commit()
        self.svc.audit.record("user", "root.revoke", real)
        return True

    def _root_for(self, real: Path) -> tuple[Path, int] | None:
        best = None
        for r, lvl in self.roots():
            if real == r or r in real.parents:
                if best is None or len(r.parts) > len(best[0].parts):
                    best = (r, lvl)
        return best

    def resolve(self, path: str, needed: int, actor: str = "user") -> Path:
        p = Path(path).expanduser()
        if not p.is_absolute():
            raise ValueError("tam (mutlak) bir yol gerekli")
        real = Path(os.path.realpath(p))  # follows symlinks: escapes are caught here
        root = self._root_for(real)
        if root is None:
            raise AccessDenied("bu yol izin verilen klasörlerin dışında")
        rpath, lvl = root
        why = sensitive(real.relative_to(rpath))
        if why:
            raise AccessDenied(why)
        if lvl < needed:
            raise AccessDenied(f"bu klasörün izin seviyesi {lvl}; bu işlem için {needed}. seviye gerekli (Ayarlar › İzin verilen klasörler)")
        if actor.startswith("agent:"):
            agent = self.svc.registry.get(actor[6:])
            if agent is None or agent.permission_level < needed:
                raise AccessDenied("agent permission level too low")
            proj = self.svc.projects.for_path(real)
            if proj is None or agent.id not in proj["agent_ids"]:
                raise AccessDenied("agent is not assigned to the project that owns this path")
        return real


class Services:
    def __init__(self, home: Path, db_url: str | None = None) -> None:
        self.home = Path(home)
        self.home.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.bus = EventBus()
        self.registry = AgentRegistry(self.bus)
        self.registry.seed_defaults()
        self.engine = make_engine(db_url or os.environ.get("DATABASE_URL") or f"sqlite:///{self.home / 'agentspace.db'}")
        Base.metadata.create_all(self.engine)
        self.token = self._load_token()
        self.private_error = self._make_private()
        self._load_agents()
        # late imports avoid cycles
        from .execution import Executor
        from .files import Files
        from .gitops import Git
        from .projects import Projects
        from .remote import Remote
        from .secrets_store import SecretStore
        self.audit = Audit(self)
        self.secrets = SecretStore(self)
        from .aiproviders import AIProviders
        self.aiproviders = AIProviders(self)
        self.perms = Permissions(self)
        from .autonomy import Autonomy
        self.autonomy = Autonomy(self)
        self.projects = Projects(self)
        self.files = Files(self)
        self.git = Git(self)
        self.exec = Executor(self)
        self.remote = Remote(self)
        from .runtimes import Runner
        from .comms import Comms
        self.comms = Comms(self)
        self.runner = Runner(self)
        from .content import Content
        self.content = Content(self)
        from .usage import Usage
        self.usage = Usage(self)
        from .integrations import Integrations
        self.integrations = Integrations(self)
        from .flows import Flows
        from .studio import Studio
        from .studio_render import StudioRender
        self.studio = Studio(self)
        self.flows = Flows(self)
        self.studio_render = StudioRender(self)

    def persist_agent(self, agent, custom: bool) -> None:
        keep = agent.model_dump(include={"id", "name", "role", "department", "system_instructions", "skills", "tools", "permission_level"})
        with Session(self.engine) as s:
            row = s.get(AgentRow, agent.id)
            if row is None:
                s.add(AgentRow(id=agent.id, data=keep, custom=int(custom)))
            else:
                row.data = keep
            s.commit()

    def _load_agents(self) -> None:
        from .agents import AgentConfig
        with Session(self.engine) as s:
            for r in s.scalars(select(AgentRow)):
                cur = self.registry.get(r.id)
                if cur is not None:  # seeded agent: only the human-set permission level is restored
                    cur.permission_level = r.data.get("permission_level", cur.permission_level)
                elif r.custom:
                    self.registry.create(AgentConfig(**{**r.data, "status": "offline"}))

    def _make_private(self) -> str | None:
        """Data folder and its secrets (token, master key, database with the audit log) are owner-only. POSIX: mode
        bits. Windows: the folder gets an inheritable ACL for the current user only, so every file created in it later
        (budget, key backups) is owner-only too. Returns None, or why it could not be done (shown by diagnostics)."""
        files = [self.home / "token", self.home / "secret.key"]
        if self.engine.url.get_backend_name() == "sqlite" and self.engine.url.database:
            db = Path(self.engine.url.database)
            files += [db, db.with_name(db.name + "-wal"), db.with_name(db.name + "-shm")]
        try:
            if os.name == "nt":
                restrict_to_owner(self.home)
            for f in files:
                if f.exists() and not owner_only(f):
                    restrict_to_owner(f)
        except (OSError, subprocess.SubprocessError) as e:
            return f"{type(e).__name__}: {e}"[:300]
        return None

    def rotate_token(self) -> str:
        tok = secrets.token_urlsafe(32)
        f = self.home / "token"
        tmp = self.home / "token.new"
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as fh:
            fh.write(tok)
        os.replace(tmp, f)
        make_private(f)
        self.token = tok
        self.audit.record("user", "auth.rotate_token", "token")
        return tok

    def _load_token(self) -> str:
        f = self.home / "token"
        if f.exists():
            return f.read_text().strip()
        tok = secrets.token_urlsafe(32)
        fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as fh:
            fh.write(tok)
        make_private(f)
        return tok
