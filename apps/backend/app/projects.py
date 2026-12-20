from __future__ import annotations

import os
import time
import uuid
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .core import READ, AccessDenied, Conflict, sensitive
from .db import ProjectRow

SKIP_DIRS = {"node_modules", ".venv", "venv", "__pycache__", ".cache", "dist", "build", "target", "Pods", ".next"}


def _d(r: ProjectRow) -> dict:
    return dict(id=r.id, name=r.name, path=r.path, server_id=r.server_id, agent_ids=list(r.agent_ids or []), config=dict(r.config or {}), created=r.created)


class Projects:
    def __init__(self, svc) -> None:
        self.svc = svc

    def list(self) -> list[dict]:
        with Session(self.svc.engine) as s:
            return [_d(r) for r in s.scalars(select(ProjectRow).order_by(ProjectRow.name))]

    def get(self, pid: str) -> dict | None:
        with Session(self.svc.engine) as s:
            r = s.get(ProjectRow, pid)
            return _d(r) if r else None

    def for_path(self, real: Path) -> dict | None:
        best = None
        for p in self.list():
            if p["server_id"] is not None:
                continue
            pp = Path(p["path"])
            if real == pp or pp in real.parents:
                if best is None or len(pp.parts) > len(Path(best["path"]).parts):
                    best = p
        return best

    def for_remote_path(self, server_id: str, real: str) -> dict | None:
        best = None
        for p in self.list():
            if p["server_id"] != server_id:
                continue
            if real == p["path"] or real.startswith(p["path"].rstrip("/") + "/"):
                if best is None or len(p["path"]) > len(best["path"]):
                    best = p
        return best

    def add(self, path: str, name: str | None = None, config: dict | None = None) -> dict:
        real = self.svc.perms.resolve(path, READ)
        if not real.is_dir():
            raise ValueError("project path must be a directory")
        return self.insert(str(real), name or real.name, config, None)

    def insert(self, real: str, name: str, config: dict | None, server_id: str | None) -> dict:
        with Session(self.svc.engine) as s:
            if s.scalar(select(ProjectRow).where(ProjectRow.path == real, ProjectRow.server_id == server_id)):
                raise Conflict("project already registered")
            row = ProjectRow(id=uuid.uuid4().hex[:10], name=name, path=real, server_id=server_id, agent_ids=[], config=config or {}, created=time.time())
            s.add(row)
            s.commit()
            out = _d(row)
        self.svc.audit.record("user", "project.add", real, detail={"server": server_id})
        self.svc.bus.publish(__import__("app.events", fromlist=["Event"]).Event(type="project.event", payload={"action": "added", "project": out}))
        return out

    def remove(self, pid: str) -> bool:
        with Session(self.svc.engine) as s:
            r = s.get(ProjectRow, pid)
            if not r:
                return False
            s.delete(r)
            s.commit()
        self.svc.audit.record("user", "project.remove", pid)
        return True

    def set_agents(self, pid: str, agent_ids: list[str]) -> dict:
        for a in agent_ids:
            if self.svc.registry.get(a) is None:
                raise ValueError(f"unknown agent {a}")
        with Session(self.svc.engine) as s:
            r = s.get(ProjectRow, pid)
            if not r:
                raise FileNotFoundError(pid)
            r.agent_ids = sorted(set(agent_ids))
            s.commit()
            out = _d(r)
        self.svc.audit.record("user", "project.assign", pid, detail={"agents": agent_ids})
        return out

    def discover(self, max_depth: int = 4, limit: int = 200) -> list[dict]:
        """Find git repositories under authorized roots only."""
        found, known = [], {p["path"] for p in self.list()}
        for root, _ in self.svc.perms.roots():
            base = len(root.parts)
            for dirpath, dirnames, filenames in os.walk(root):
                dp = Path(dirpath)
                if len(dp.parts) - base >= max_depth:
                    dirnames[:] = []
                if ".git" in dirnames or ".git" in filenames:
                    found.append({"path": str(dp), "name": dp.name, "registered": str(dp) in known})
                    dirnames[:] = []
                    continue
                dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not sensitive(Path(d))]
                if len(found) >= limit:
                    return found
        return found
