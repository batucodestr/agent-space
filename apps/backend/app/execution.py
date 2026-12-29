"""Command execution with approval gating. Commands run as the current OS user (NOT sandboxed);
the real boundaries are: root level >= 3, cwd confined to an authorized root, sanitized env, approval for risky
commands, full audit. The danger classifier is a heuristic, not a security proof."""
from __future__ import annotations

import asyncio
import os
import shutil
import re
import sys
import time
import uuid
from collections import deque

from sqlalchemy import select
from sqlalchemy.orm import Session

from .oshelp import NO_WINDOW, kill_tree
from .core import EXECUTE
from .db import ApprovalRow
from .events import Event

_GIT = r"\bgit\s+(?:-\S+\s+(?:[^-\s]\S*\s+)??)*"  # options may stand before the verb: git -C repo push
# (pattern, reason shown to the user, kind: see autonomy.py)
DANGEROUS: list[tuple[str, str, str]] = [
    (r"(^|[^\w.-])rm(\s|$)", "deletes files/directories", "delete"), (r"\brmdir\b|\bunlink\b|\bshred\b", "deletes files/directories", "delete"),
    (r"\bfind\b.*(-delete|-exec\s+rm)", "deletes files/directories", "delete"),
    (r"\bchmod\b.*\s-\w*R|\bchown\b.*\s-\w*R|\bchmod\s+-R|\bchown\s+-R", "recursive permission change", "system"),
    (r"\bsudo\b|\bsu\s|\bdoas\b", "privilege escalation", "credentials"),
    (r"\b(apt|apt-get|yum|dnf|apk|pacman|zypper|brew|port|snap)\s+(install|remove|purge|upgrade|update|uninstall)", "installs/removes system packages", "system"),
    (r"\b(npm|pnpm|yarn|pip3?|gem|cargo)\b.*\s(-g|--global)\b", "global package install", "system"),
    (r"\b(systemctl|service|launchctl|initctl)\b", "service/system configuration", "system"), (r"\b(shutdown|reboot|halt|poweroff)\b", "restarts the machine", "system"),
    (r"\bmkfs|\bdd\s+if=|>\s*/dev/(sd|nvme|disk)|\bfdisk\b|\bdiskutil\b", "disk-level operation", "delete"),
    (r"\bdrop\s+(database|table|schema)\b|\btruncate\s+table\b|\bdelete\s+from\b|\bdropdb\b", "destructive database operation", "delete"),
    (_GIT + r"(push\b.*(--force|-f\b|--delete|\s\+\S)|reset\s.*--hard|clean\s.*-\w*f|branch\s+-D|restore\b|checkout\s+(.*\s)?(--\s|\.(\s|$)|-f\b)|stash\s+(drop|clear))",
     "destructive git operation", "delete"),
    (r"\bdocker\s+(rm|rmi|kill|stop|system\s+prune|volume\s+rm|compose\s+down)|\bkubectl\s+(delete|apply|scale|rollout)", "container/cluster change", "delete"),
    (r"\b(curl|wget)\b.*\|\s*(sh|bash|zsh|python3?)\b", "pipes remote content into a shell", "system"),
    (r"\beval\b|\$\(|`|\bexec\s", "dynamic command construction", "system"), (r"\b(pkill|killall|kill\s+-9)\b", "kills processes", "system"),
    (r"\bterraform\s+(apply|destroy)|\bdeploy\b|\bansible-playbook\b", "deployment/infrastructure change", "publish"),
    (r"/etc/|~/\.ssh|\.ssh/|/\.aws|\.agent-space\b|id_rsa|\.env\b", "touches system config or credentials", "credentials"),
]
# Asked for agents only: people type these in the terminal themselves.
AGENT_DANGEROUS: list[tuple[str, str, str]] = [
    (r"(^|[\s;&|(])(del|erase|rd)\s|\bremove-item\b|\bfs\.rm|\brmtree\b|\bos\.(remove|unlink)\b|\btruncate\s+-s", "deletes files/directories", "delete"),
    (_GIT + r"push\b|\bgh\s+(release|pr|issue|repo|gist|workflow)\s+(create|edit|merge|delete|run|comment|close)", "publishes to a remote repository", "publish"),
    (r"\b(npm|pnpm|yarn|cargo|poetry|uv|gem)\s+(publish|push)\b|\btwine\s+upload\b|\bdocker\s+push\b", "publishes a package or image", "publish"),
    (r"\b(vercel|netlify|firebase|wrangler|flyctl|fly|heroku|surge)\b", "publishes to a hosting service", "publish"),
    (r"\bcurl\b.*\s(-X\s*(POST|PUT|PATCH|DELETE)|--request|-d\b|--data|-F\b|--form|-T\b|--upload-file|--json)|\bwget\b.*--(post|method)|\b(scp|rsync|sftp)\b.*\S:",
     "sends data to another machine", "publish"),
    (r"\b(aws|gcloud|az|doctl|hcloud|linode-cli|oci)\s+\S", "may use a paid cloud service", "paid"), (r"\bterraform\s+apply\b|\bstripe\b|\bpulumi\s+up\b", "may cost money", "paid"),
]
_DANGEROUS = [(re.compile(p, re.I), why, kind) for p, why, kind in DANGEROUS]
_AGENT_DANGEROUS = [(re.compile(p, re.I), why, kind) for p, why, kind in AGENT_DANGEROUS]
SECRET_ENV = re.compile(r"(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)", re.I)


def docker_argv(command: str, cwd: str, image: str | None = None) -> list[str]:
    """Experimental, opt-in (AGENT_SPACE_AGENT_SANDBOX=docker): wrap an AGENT's command in a locked-down container.
    Only the project directory is mounted (read-write: agents with level 3 may execute there); no network, no
    capabilities, non-root, resource limits. Only this argv construction is unit-tested - it was never run against a
    real Docker daemon in the authoring environment."""
    return ["docker", "run", "--rm", "-i", "--network", "none", "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges", "--pids-limit", "256", "--memory", "1g", "--cpus", "2",
            "--read-only", "--tmpfs", "/tmp:rw,size=256m", "--user", "10001:10001",
            "-v", f"{cwd}:/work:rw", "-w", "/work",
            image or os.environ.get("AGENT_SPACE_SANDBOX_IMAGE", "python:3.13-slim"), "bash", "-c", command]


def risks(cmd: str, agent: bool = False) -> list[tuple[str, str]]:
    """[(reason, kind)] of what looks risky in a command. A heuristic, not a sandbox: see the module docstring."""
    seen: dict[str, str] = {}
    for rx, why, kind in _DANGEROUS + (_AGENT_DANGEROUS if agent else []):
        if rx.search(cmd):
            seen.setdefault(why, kind)
    return list(seen.items())


def classify(cmd: str) -> list[str]:
    return [why for why, _ in risks(cmd)]


def clean_env() -> dict:
    env = {k: v for k, v in os.environ.items() if not SECRET_ENV.search(k) and not k.startswith(("AGENT_SPACE", "GIT_CONFIG_"))}
    env["GIT_TERMINAL_PROMPT"] = "0"
    return env


def _approval(r: ApprovalRow) -> dict:
    return dict(id=r.id, ts=r.ts, actor=r.actor, kind=r.kind, command=r.command, cwd=r.cwd, reasons=r.reasons, status=r.status,
                resolved_ts=r.resolved_ts, run_id=r.run_id)


class Executor:
    def __init__(self, svc) -> None:
        self.svc = svc
        self.runs: dict[str, dict] = {}
        self._procs: dict[str, asyncio.subprocess.Process] = {}
        self.remote_kill: dict[str, object] = {}
        self._pending: dict[str, dict] = {}
        self._reports: set[asyncio.Task] = set()
        # approvals only live in memory while pending: anything left over from a previous process can no longer be executed
        with Session(svc.engine) as s:
            for r in s.scalars(select(ApprovalRow).where(ApprovalRow.status == "pending")):
                r.status, r.resolved_ts = "expired", time.time()
            s.commit()

    # ---- submission -------------------------------------------------------------------
    async def submit(self, command: str, cwd: str, actor: str = "user", timeout: float | None = 600, server_id: str | None = None) -> dict:
        if server_id:
            real = await self.svc.remote.resolve(server_id, cwd, EXECUTE, actor)
        else:
            lp = self.svc.perms.resolve(cwd, EXECUTE, actor)
            if not lp.is_dir():
                raise ValueError("cwd must be a directory")
            real = str(lp)
        if not command.strip():
            raise ValueError("empty command")
        agent = actor.startswith("agent:")
        found = risks(command, agent)
        reasons = [why for why, _ in found]
        if reasons and agent and not self.svc.autonomy.asks(kind for _, kind in found):
            self.svc.audit.record(actor, "exec.auto_approved", command, detail={"cwd": real, "reasons": reasons, "server": server_id})
            reasons = []
        if reasons:
            aid = uuid.uuid4().hex[:12]
            with Session(self.svc.engine) as s:
                s.add(ApprovalRow(id=aid, ts=time.time(), actor=actor, kind=f"remote:{server_id}" if server_id else "command", command=command,
                                  cwd=real, reasons=reasons, status="pending"))
                s.commit()
            self._pending[aid] = dict(command=command, cwd=real, actor=actor, timeout=timeout, server_id=server_id)
            self.svc.audit.record(actor, "exec.approval_requested", command, "pending", {"cwd": real, "reasons": reasons, "server": server_id})
            self.svc.bus.publish(Event(type="approval.requested", source=actor, agent_id=actor[6:] if actor.startswith("agent:") else None,
                                       payload=dict(approval_id=aid, command=command, cwd=real, reasons=reasons, server_id=server_id)))
            return dict(status="pending_approval", approval_id=aid, reasons=reasons)
        return await self._start_any(command, real, actor, timeout, server_id)

    async def _start_any(self, command, cwd, actor, timeout, server_id, approval_id=None) -> dict:
        if server_id:
            return await self.svc.remote.start_run(command, cwd, actor, timeout, server_id, approval_id)
        return await self._start(command, cwd, actor, timeout, approval_id)

    def approvals(self, status: str | None = None) -> list[dict]:
        with Session(self.svc.engine) as s:
            q = select(ApprovalRow).order_by(ApprovalRow.ts.desc()).limit(200)
            if status:
                q = q.where(ApprovalRow.status == status)
            return [_approval(r) for r in s.scalars(q)]

    async def resolve_approval(self, aid: str, approve: bool) -> dict:
        with Session(self.svc.engine) as s:
            r = s.get(ApprovalRow, aid)
            if not r or r.status != "pending":
                raise FileNotFoundError(aid)
            r.status, r.resolved_ts = ("approved" if approve else "rejected"), time.time()
            s.commit()
            cmd, cwd, actor = r.command, r.cwd, r.actor
        job = self._pending.pop(aid, None)
        self.svc.audit.record("user", "exec.approve" if approve else "exec.reject", cmd, detail={"approval": aid})
        self.svc.bus.publish(Event(type="approval.resolved", payload=dict(approval_id=aid, approved=approve)))
        run = None
        if approve and job:
            sid = job.get("server_id")  # re-check authorization now: the root may have been revoked while waiting
            if sid:
                await self.svc.remote.resolve(sid, cwd, EXECUTE, actor)
            else:
                self.svc.perms.resolve(cwd, EXECUTE, actor)
            run = await self._start_any(cmd, cwd, actor, job["timeout"], sid, aid)
            with Session(self.svc.engine) as s:
                s.get(ApprovalRow, aid).run_id = run["run_id"]
                s.commit()
        if actor.startswith("agent:") and self.svc.registry.get(actor[6:]):
            self._reports.add(t := asyncio.create_task(self._report(actor[6:], cmd, run["run_id"] if run else None)))
            t.add_done_callback(self._reports.discard)
        with Session(self.svc.engine) as s:
            return {**_approval(s.get(ApprovalRow, aid)), "run": run}

    async def _report(self, agent_id: str, command: str, rid: str | None) -> None:
        """The agent moved on while its command waited for a human: tell it how that ended (it reads this with its next task)."""
        while rid and (v := self.view(rid, 60)) and v["status"] == "running":
            await asyncio.sleep(0.2)
        text = (f"The user approved your command `{command[:300]}`: exit_code={v['exit_code']} status={v['status']}\n" + "\n".join(v["output"])[-1500:]
                if rid and v else f"The user rejected your command `{command[:300]}`. It did not run.")
        self.svc.comms.send("user", agent_id, text)

    # ---- run bookkeeping shared by local and remote runs --------------------------------
    def new_run(self, command: str, cwd: str, actor: str, approval_id: str | None, server_id: str | None = None) -> dict:
        rid = uuid.uuid4().hex[:12]
        run = dict(id=rid, command=command, cwd=cwd, actor=actor, server_id=server_id, status="running", exit_code=None, started=time.time(),
                   finished=None, approval_id=approval_id, output=deque(maxlen=2000))
        self.runs[rid] = run
        self.emit(run, None)  # announces the start (no line yet), so the office can show who is running what
        return run

    BURST = 100  # per second per run; beyond that, lines are batched into one event (the full output is always kept in the run buffer)

    def _publish(self, run: dict, line: str | None, done: bool = False) -> None:
        agent = run["actor"][6:] if run["actor"].startswith("agent:") else None
        self.svc.bus.publish(Event(type="terminal.output", source=run["actor"], agent_id=agent,
                                   payload=dict(run_id=run["id"], line=line, done=done, exit_code=run["exit_code"], status=run["status"], server_id=run["server_id"])))

    def _flush(self, run: dict) -> None:
        run["_timer"] = None
        pend = run.pop("_pend", None)
        if pend:
            self._publish(run, "\n".join(pend))

    def emit(self, run: dict, line: str | None, done: bool = False) -> None:
        if line is not None:
            run["output"].append(line)
        if line is not None and not done:
            now = time.monotonic()
            win = run.setdefault("_win", [now, 0])
            if now - win[0] > 1.0:
                win[0], win[1] = now, 0
            win[1] += 1
            if win[1] > self.BURST or run.get("_pend"):
                run.setdefault("_pend", []).append(line)
                if not run.get("_timer"):
                    try:
                        run["_timer"] = asyncio.get_running_loop().call_later(0.05, self._flush, run)
                    except RuntimeError:
                        self._flush(run)
                return
        if done or line is None:
            if run.get("_timer"):
                run["_timer"].cancel()
            self._flush(run)  # keep ordering: pending batch first
        self._publish(run, line, done)

    def finalize(self, run: dict, exit_code: int | None) -> None:
        if run["status"] == "running":
            run["status"] = "killed" if run.get("killed") else "finished"
        run["exit_code"], run["finished"] = exit_code, time.time()
        self.svc.audit.record(run["actor"], "exec.end", run["command"], run["status"], {"run": run["id"], "exit_code": exit_code, "server": run["server_id"]})
        self.emit(run, None, done=True)

    # ---- local running ----------------------------------------------------------------------
    async def _start(self, command: str, cwd: str, actor: str, timeout: float | None, approval_id: str | None = None) -> dict:
        shell = ["cmd", "/c", command] if sys.platform == "win32" else ["bash", "-c", command]
        if actor.startswith("agent:") and os.environ.get("AGENT_SPACE_AGENT_SANDBOX") == "docker":
            if not shutil.which("docker"):  # explicit: never silently unsandboxed (CreateProcess would also search System32)
                raise FileNotFoundError("AGENT_SPACE_AGENT_SANDBOX=docker but docker was not found on PATH")
            shell = docker_argv(command, cwd)
        proc = await asyncio.create_subprocess_exec(*shell, cwd=cwd, env=clean_env(), stdin=asyncio.subprocess.DEVNULL,
                                                    stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
                                                    start_new_session=sys.platform != "win32", **NO_WINDOW)
        run = self.new_run(command, cwd, actor, approval_id)
        self._procs[run["id"]] = proc
        self.svc.audit.record(actor, "exec.start", command, detail={"cwd": cwd, "run": run["id"], "pid": proc.pid})
        asyncio.create_task(self._pump(run, proc, timeout))
        return dict(status="started", run_id=run["id"])

    async def _pump(self, run: dict, proc, timeout: float | None) -> None:
        async def read() -> None:
            buf = b""
            while chunk := await proc.stdout.read(4096):
                buf += chunk
                *lines, buf = buf.split(b"\n")
                for ln in lines:
                    self.emit(run, ln.rstrip(b"\r").decode(errors="replace")[:4000])  # Windows tools end lines with \r\n
            if buf:
                self.emit(run, buf.rstrip(b"\r").decode(errors="replace")[:4000])

        try:
            await asyncio.wait_for(read(), timeout)
            await proc.wait()
        except asyncio.TimeoutError:
            self._kill(proc, hard=True)
            await proc.wait()
            run["status"] = "timeout"
        self._procs.pop(run["id"], None)
        self.finalize(run, proc.returncode)

    @staticmethod
    def _kill(proc, hard: bool = False) -> None:
        kill_tree(proc, hard)  # whole tree: on Windows killing cmd.exe alone leaves its children running

    async def kill(self, rid: str) -> bool:
        run = self.runs.get(rid)
        if rid in self.remote_kill:
            run["killed"] = True
            self.svc.audit.record("user", "exec.kill", run["command"], detail={"run": rid})
            await self.remote_kill[rid]()
            return True
        proc = self._procs.get(rid)
        if not proc:
            return False
        run["killed"] = True
        self._kill(proc)
        self.svc.audit.record("user", "exec.kill", run["command"], detail={"run": rid})
        try:
            await asyncio.wait_for(proc.wait(), 3)
        except asyncio.TimeoutError:
            self._kill(proc, hard=True)
        return True

    def view(self, rid: str, tail: int = 500) -> dict | None:
        r = self.runs.get(rid)
        return None if r is None else {**{k: v for k, v in r.items() if k != "output" and not k.startswith("_")}, "output": list(r["output"])[-tail:]}

    def list(self) -> list[dict]:
        return [{k: v for k, v in r.items() if k != "output" and not k.startswith("_")} for r in sorted(self.runs.values(), key=lambda r: -r["started"])]
