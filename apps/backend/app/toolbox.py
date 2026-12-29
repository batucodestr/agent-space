"""Tools an agent may call. Every tool goes through the same permission layer a human request would, with actor `agent:<id>`:
level checks, authorized roots, project assignment, sensitive-path denylist, pending-change review and the command approval queue.
A denial is returned to the model as text (so it can adapt); it is never bypassed."""
from __future__ import annotations

import asyncio
import json
import posixpath
from pathlib import Path

from .core import AccessDenied, Conflict
from .integrations import tool_name_is_integration

MAX_OUT = 20_000

SPECS = [
    dict(name="list_dir", description="List a directory inside the project (path relative to the project root, '.' for the root).",
         parameters={"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}),
    dict(name="read_file", description="Read a text file inside the project.",
         parameters={"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}),
    dict(name="search_files", description="Find files by (part of) name inside a project directory.",
         parameters={"type": "object", "properties": {"path": {"type": "string"}, "query": {"type": "string"}}, "required": ["path", "query"]}),
    dict(name="write_file", description="Propose new full content for a file. This does NOT change the file: a human must accept the proposal.",
         parameters={"type": "object", "properties": {"path": {"type": "string"}, "content": {"type": "string"}}, "required": ["path", "content"]}),
    dict(name="run_command", description="Run a shell command in a project directory (needs execute permission; risky commands wait for human approval).",
         parameters={"type": "object", "properties": {"command": {"type": "string"}, "cwd": {"type": "string"}}, "required": ["command"]}),
    dict(name="git_status", description="Show git status of the project.", parameters={"type": "object", "properties": {}}),
]


DELEGATION = [
    dict(name="delegate_task", description="Create a task for another agent of this project (it is queued and runs when that agent is free). Use for work that fits their role.",
         parameters={"type": "object", "properties": {"agent_id": {"type": "string"}, "prompt": {"type": "string"}, "title": {"type": "string"}}, "required": ["agent_id", "prompt"]}),
]
MESSAGING = [
    dict(name="send_message", description="Send a short message to another agent of this project, or to 'user' (the human).",
         parameters={"type": "object", "properties": {"to": {"type": "string"}, "text": {"type": "string"}}, "required": ["to", "text"]}),
    dict(name="read_messages", description="Read your unread messages.", parameters={"type": "object", "properties": {}}),
]
MANAGER_ROLES = {"ceo", "project_manager"}


def _clip(text: str) -> str:
    return text if len(text) <= MAX_OUT else text[:MAX_OUT] + f"\n…[truncated {len(text) - MAX_OUT} chars]"


class ToolBox:
    def __init__(self, svc, agent, project: dict) -> None:
        self.svc, self.agent, self.project = svc, agent, project
        self.actor = f"agent:{agent.id}"
        self.sid = project.get("server_id")
        self.task_id: str | None = None  # set by the runner

    def specs(self) -> list[dict]:
        names = set(self.agent.tools) or {s["name"] for s in SPECS}
        lvl = self.agent.permission_level
        out = []
        for s in SPECS:
            if s["name"] not in names:
                continue
            if s["name"] == "write_file" and lvl < 2:
                continue
            if s["name"] == "run_command" and lvl < 3:
                continue
            if s["name"] == "write_file" and self.svc.autonomy.auto:
                s = dict(s, description="Write the full content of a file. It is saved at once and recorded with its diff.")
            out.append(s)
        out += MESSAGING
        if self.agent.role in MANAGER_ROLES or "delegate_task" in self.agent.tools:
            out += DELEGATION
        integ = getattr(self.svc, "integrations", None)
        if integ is not None:
            out += integ.tool_specs()  # only integrations the user connected and allowed for agents
        return out

    def _abs(self, rel: str | None) -> str:
        rel = (rel or ".").strip() or "."
        root = self.project["path"]
        if self.sid:
            p = posixpath.normpath(posixpath.join(root, rel))
        else:
            p = str((Path(root) / rel))
        return p

    async def call(self, name: str, args: dict) -> tuple[str, bool]:
        """Returns (text for the model, ok)."""
        try:
            if tool_name_is_integration(name):
                if name not in {s["name"] for s in self.specs()}:
                    return f"ERROR: integration tool '{name}' is not enabled", False
                return _clip(await self.svc.integrations.agent_call(name, args, self.actor, self.task_id)), True
            fn = getattr(self, f"_t_{name}", None)
            if fn is None or name not in {s["name"] for s in self.specs()}:
                return f"ERROR: unknown or not permitted tool '{name}'", False
            return _clip(await fn(**args)), True
        except (AccessDenied, Conflict, ValueError, FileNotFoundError, NotADirectoryError, TypeError, KeyError) as e:
            return f"ERROR: {type(e).__name__}: {e}", False

    async def _t_list_dir(self, path: str = ".") -> str:
        p = self._abs(path)
        ents = await self.svc.remote.list_dir(self.sid, p, self.actor) if self.sid else self.svc.files.list_dir(p, self.actor)
        return "\n".join(f"{'d' if e['type'] == 'dir' else '-'} {e['name']}" + (" (blocked)" if e.get("blocked") else "") for e in ents) or "(empty)"

    async def _t_read_file(self, path: str) -> str:
        p = self._abs(path)
        f = await self.svc.remote.read_file(self.sid, p, self.actor) if self.sid else self.svc.files.read_file(p, self.actor)
        return "(binary file)" if f.get("binary") else f["content"]

    async def _t_search_files(self, path: str, query: str) -> str:
        p = self._abs(path)
        hits = await self.svc.remote.search(self.sid, p, query, self.actor) if self.sid else self.svc.files.search(p, query, False, self.actor)
        return "\n".join(h["path"] for h in hits) or "(no matches)"

    async def _t_write_file(self, path: str, content: str) -> str:
        p = self._abs(path)
        r = await self.svc.remote.write_file(self.sid, p, content, None, self.actor) if self.sid else self.svc.files.write_file(p, content, None, self.actor)
        if r["status"] == "applied":
            return f"Saved {path}."
        return f"Proposal {r.get('change_id')} recorded as {r['status']}; the file is unchanged until a human accepts it."

    async def _t_run_command(self, command: str, cwd: str = ".") -> str:
        res = await self.svc.exec.submit(command, self._abs(cwd), self.actor, 300, self.sid)
        if res["status"] == "pending_approval":
            return f"Command NOT run: waiting for human approval ({', '.join(res['reasons'])}). Approval id {res['approval_id']}. Continue with other work."
        rid = res["run_id"]
        for _ in range(600):  # up to ~5 min, bounded by the command timeout too
            v = self.svc.exec.view(rid, 200)
            if v["status"] != "running":
                return f"exit_code={v['exit_code']} status={v['status']}\n" + "\n".join(v["output"])
            await asyncio.sleep(0.5)
        await self.svc.exec.kill(rid)
        return "ERROR: command exceeded the wait limit and was killed"

    async def _t_delegate_task(self, agent_id: str, prompt: str, title: str | None = None) -> str:
        a = self.svc.registry.get(agent_id)
        if a is not None and agent_id in self.project["agent_ids"] and a.provider == "unconfigured":  # it would wait in that queue forever
            raise ValueError(f"{agent_id} has no AI model configured, so it cannot work. Pick another teammate or do this part yourself, and tell the user")
        t = self.svc.runner.delegate(self.agent.id, agent_id, prompt, self.project["id"], title, self.task_id)
        return f"Task {t['id']} queued for {agent_id}."

    async def _t_send_message(self, to: str, text: str) -> str:
        if to != "user" and to not in self.project["agent_ids"]:
            raise AccessDenied("you can only message agents assigned to this project, or 'user'")
        m = self.svc.comms.send(self.agent.id, to, text, self.task_id)
        return f"Message {m['id']} sent to {to}."

    async def _t_read_messages(self) -> str:
        msgs = self.svc.comms.inbox(self.agent.id)
        return "\n".join(f"[{m['sender']}] {m['text']}" for m in msgs) or "(no new messages)"

    async def _t_git_status(self) -> str:
        if self.sid:
            return json.dumps(await self.svc.remote.git_status(self.sid, self.project["path"], self.actor))
        return json.dumps(self.svc.git.status(self.project["path"], self.actor)) if hasattr(self.svc, "git") else "git unavailable"
