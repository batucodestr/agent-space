from __future__ import annotations

import os
import subprocess
from pathlib import Path

from .core import READ, WRITE
from .oshelp import NO_WINDOW

# Hardened invocation: a malicious repo config must not be able to run code (fsmonitor, hooks, ext transports).
BASE = ["git", "-c", "core.fsmonitor=false", "-c", "core.pager=cat", "-c", "core.hooksPath=/dev/null", "-c", "protocol.ext.allow=never"]
MAX_DIFF = 200_000


def parse_status(out: str) -> dict:
    res: dict = {"branch": None, "ahead": 0, "behind": 0, "files": []}
    for line in out.splitlines():
        if line.startswith("# branch.head"):
            res["branch"] = line.split(" ", 2)[2]
        elif line.startswith("# branch.ab"):
            _, _, a, b = line.split()
            res["ahead"], res["behind"] = int(a[1:]), abs(int(b))
        elif line.startswith("1 "):
            f = line.split(" ", 8)
            res["files"].append({"xy": f[1], "path": f[8]})
        elif line.startswith("2 "):
            f = line.split(" ", 9)
            res["files"].append({"xy": f[1], "path": f[9].split("\t")[0]})
        elif line.startswith("u "):
            f = line.split(" ", 10)
            res["files"].append({"xy": f[1], "path": f[10]})
        elif line.startswith("? "):
            res["files"].append({"xy": "??", "path": line[2:]})
    res["clean"] = not res["files"]
    return res


def parse_log(out: str) -> list[dict]:
    rows = []
    for line in out.splitlines():
        h, a, t, s = line.split("\x1f", 3)
        rows.append({"hash": h, "author": a, "ts": int(t), "subject": s})
    return rows


def parse_branches(out: str) -> list[dict]:
    return [{"name": n, "current": h == "*"} for n, h in (l.split("\t") for l in out.splitlines() if l)]


LOG_FMT = "--format=%H%x1f%an%x1f%at%x1f%s"
BRANCH_FMT = "--format=%(refname:short)\t%(HEAD)"


class Git:
    def __init__(self, svc) -> None:
        self.svc = svc

    def _run(self, real: Path, args: list[str], check: bool = True) -> str:
        env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_OPTIONAL_LOCKS": "0"}
        r = subprocess.run([*BASE, "-C", str(real), *args], capture_output=True, text=True, timeout=30, env=env, **NO_WINDOW)
        if check and r.returncode != 0:
            raise ValueError(r.stderr.strip() or f"git exited {r.returncode}")
        return r.stdout

    def _repo(self, path: str, needed: int, actor: str) -> Path:
        real = self.svc.perms.resolve(path, needed, actor)
        if not real.is_dir():
            raise ValueError("not a directory")
        return real

    def status(self, path: str, actor: str = "user") -> dict:
        real = self._repo(path, READ, actor)
        return parse_status(self._run(real, ["status", "--porcelain=v2", "-b"]))

    def log(self, path: str, n: int = 30, actor: str = "user") -> list[dict]:
        real = self._repo(path, READ, actor)
        out = self._run(real, ["log", f"-n{max(1, min(n, 200))}", "--format=%H%x1f%an%x1f%at%x1f%s"], check=False)
        return parse_log(out)

    def diff(self, path: str, file: str | None = None, staged: bool = False, actor: str = "user") -> str:
        real = self._repo(path, READ, actor)
        args = ["diff"] + (["--cached"] if staged else [])
        if file:
            f = self.svc.perms.resolve(str(real / file), READ, actor)
            args += ["--", str(f)]
        return self._run(real, args)[:MAX_DIFF]

    def branches(self, path: str, actor: str = "user") -> list[dict]:
        real = self._repo(path, READ, actor)
        out = self._run(real, ["branch", "--format=%(refname:short)\t%(HEAD)"], check=False)
        return parse_branches(out)

    def create_branch(self, path: str, name: str, actor: str = "user") -> dict:
        real = self._repo(path, WRITE, actor)
        if name.startswith("-") or not name.strip():
            raise ValueError("invalid branch name")
        self._run(real, ["check-ref-format", "--branch", name])
        self._run(real, ["switch", "-c", name])
        self.svc.audit.record(actor, "git.branch", real, detail={"name": name})
        return {"branch": name}
