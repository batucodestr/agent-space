from __future__ import annotations

import difflib
import hashlib
import os
import time
import uuid
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .core import READ, WRITE, AccessDenied, Conflict, sensitive
from .db import ChangeRow
from .events import Event

MAX_READ = 2 * 1024 * 1024
SKIP = {"node_modules", ".git", ".venv", "venv", "__pycache__", "dist", "build", ".next", "target"}


def sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _change(r: ChangeRow, full: bool = False) -> dict:
    d = dict(id=r.id, ts=r.ts, path=r.path, actor=r.actor, status=r.status, diff=r.diff, before_sha=r.before_sha)
    if full:
        d["new_content"] = r.new_content
    return d


class Files:
    def __init__(self, svc) -> None:
        self.svc = svc

    def list_dir(self, path: str, actor: str = "user") -> list[dict]:
        real = self.svc.perms.resolve(path, READ, actor)
        if not real.is_dir():
            raise ValueError("not a directory")
        out = []
        for e in sorted(os.scandir(real), key=lambda e: (not e.is_dir(follow_symlinks=False), e.name.lower()))[:2000]:
            blocked = sensitive(Path(e.name)) is not None
            try:
                st = e.stat(follow_symlinks=False)
                out.append(dict(name=e.name, type="dir" if e.is_dir(follow_symlinks=False) else "file", size=None if blocked else st.st_size,
                                mtime=st.st_mtime, blocked=blocked, symlink=e.is_symlink()))
            except OSError:
                continue
        self.svc.audit.record(actor, "fs.list", real)
        return out

    def read_file(self, path: str, actor: str = "user") -> dict:
        real = self.svc.perms.resolve(path, READ, actor)
        if not real.is_file():
            raise FileNotFoundError(path)
        size = real.stat().st_size
        if size > MAX_READ:
            raise ValueError(f"file too large ({size} bytes, limit {MAX_READ})")
        raw = real.read_bytes()
        self.svc.audit.record(actor, "fs.read", real)
        if b"\0" in raw[:8192]:
            return dict(path=str(real), binary=True, size=size)
        text = raw.decode("utf-8", errors="replace")
        return dict(path=str(real), binary=False, size=size, content=text, sha=sha(text))

    def write_file(self, path: str, content: str, expected_sha: str | None = None, actor: str = "user") -> dict:
        real = self.svc.perms.resolve(path, WRITE, actor)
        if ".git" in real.parts:
            raise AccessDenied("writing inside .git is not allowed")
        if len(content.encode()) > MAX_READ:
            raise ValueError("içerik çok büyük")
        if real.is_dir():
            raise ValueError("path is a directory")
        before = real.read_bytes().decode("utf-8", errors="replace") if real.exists() else ""  # bytes: keep \r\n, same as read_file
        before_sha = sha(before)
        if expected_sha is not None and real.exists() and expected_sha != before_sha:
            raise Conflict("dosya, okunduktan sonra diskte değişti; yeniden açıp tekrar deneyin")
        diff = "".join(difflib.unified_diff(before.splitlines(True), content.splitlines(True), f"a/{real.name}", f"b/{real.name}"))
        cid = uuid.uuid4().hex[:12]
        agent = actor.startswith("agent:")
        # emptying a file is a deletion in all but name
        ask = agent and (not self.svc.autonomy.auto or self.svc.autonomy.asks(["delete"] if before and not content.strip() else []))
        row = ChangeRow(id=cid, ts=time.time(), path=str(real), actor=actor, before_sha=before_sha, new_content=content, diff=diff,
                        status="pending" if ask else "applied")
        with Session(self.svc.engine) as s:
            s.add(row)
            s.commit()
        if ask:  # a human reviews the diff first; in auto mode the change is applied and stays listed with its diff
            self.svc.audit.record(actor, "fs.propose", real, detail={"change": cid})
            self.svc.bus.publish(Event(type="file.changed", source=actor, agent_id=actor[6:], payload={"path": str(real), "status": "pending", "change_id": cid}))
            return dict(status="pending", change_id=cid, diff=diff)
        self._apply(real, content)
        self.svc.audit.record(actor, "fs.write", real, detail={"change": cid})
        self.svc.bus.publish(Event(type="file.changed", source=actor, agent_id=actor[6:] if agent else None, payload={"path": str(real), "status": "applied", "change_id": cid}))
        return dict(status="applied", change_id=cid, sha=sha(content), diff=diff)

    @staticmethod
    def _apply(real: Path, content: str) -> None:
        real.parent.mkdir(parents=True, exist_ok=True)
        tmp = real.with_name(f".{real.name}.agentspace-tmp")
        tmp.write_bytes(content.encode("utf-8"))  # exactly what was reviewed: no newline translation on Windows
        if real.exists():
            os.chmod(tmp, real.stat().st_mode & 0o777)
        os.replace(tmp, real)

    def changes(self, status: str | None = None) -> list[dict]:
        with Session(self.svc.engine) as s:
            q = select(ChangeRow).order_by(ChangeRow.ts.desc()).limit(200)
            if status:
                q = q.where(ChangeRow.status == status)
            return [_change(r) for r in s.scalars(q)]

    def resolve_change(self, cid: str, accept: bool) -> dict:
        with Session(self.svc.engine) as s:
            r = s.get(ChangeRow, cid)
            if not r or r.status != "pending":
                raise FileNotFoundError(cid)
            real = self.svc.perms.resolve(r.path, WRITE)  # human re-check: root may have been revoked
            if accept:
                cur = real.read_bytes().decode("utf-8", errors="replace") if real.exists() else ""
                if sha(cur) != r.before_sha:
                    raise Conflict("file changed since the agent proposed this edit; ask the agent to redo it")
                self._apply(real, r.new_content)
            r.status = "applied" if accept else "rejected"
            s.commit()
            out = _change(r)
        self.svc.audit.record("user", "fs.accept" if accept else "fs.reject", r.path, detail={"change": cid})
        self.svc.bus.publish(Event(type="file.changed", payload={"path": r.path, "status": out["status"], "change_id": cid}))
        return out

    def search(self, path: str, q: str, content: bool = False, actor: str = "user", limit: int = 200) -> list[dict]:
        base = self.svc.perms.resolve(path, READ, actor)
        ql, hits = q.lower(), []
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [d for d in dirnames if d not in SKIP and not sensitive(Path(d))]
            for fn in filenames:
                if sensitive(Path(fn)):
                    continue
                fp = Path(dirpath) / fn
                if ql in fn.lower():
                    hits.append({"path": str(fp), "kind": "name"})
                elif content:
                    try:
                        if fp.stat().st_size > 512 * 1024:
                            continue
                        for i, line in enumerate(fp.read_text(encoding="utf-8").splitlines(), 1):
                            if ql in line.lower():
                                hits.append({"path": str(fp), "kind": "content", "line": i, "text": line.strip()[:200]})
                                break
                    except (OSError, UnicodeDecodeError):
                        pass
                if len(hits) >= limit:
                    return hits
        return hits
