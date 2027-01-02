from __future__ import annotations

import asyncio
import hmac
import re
import time
import os
from contextlib import asynccontextmanager
from pathlib import Path

import psutil
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from typing import Literal

from pydantic import BaseModel

from . import dispatch, studio_api, system
from .agents import SEED, AgentConfig
from .core import READ, WRITE, AccessDenied, Conflict, Services
from .projects import SKIP_DIRS
from .events import Event
from .remote import HostKeyChanged, HostKeyUnknown, RemoteError
import asyncssh

VERSION = "1.5.0"
DEV_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]"}
MAX_BODY = 5 * 1024 * 1024
SEC_HEADERS = {
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "Cross-Origin-Opener-Policy": "same-origin",
    "Content-Security-Policy": ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; "
                                "connect-src 'self' data: blob: ws://127.0.0.1:* ws://localhost:* wss://127.0.0.1:* wss://localhost:*; worker-src 'self' blob:; "
                                "frame-ancestors 'none'; base-uri 'none'; form-action 'self'"),
}


class RootIn(BaseModel):
    path: str
    level: int


class ProjectIn(BaseModel):
    path: str
    name: str | None = None
    config: dict = {}


class AgentsIn(BaseModel):
    agent_ids: list[str]


class WriteIn(BaseModel):
    path: str
    content: str
    expected_sha: str | None = None


class ExecIn(BaseModel):
    command: str
    cwd: str
    timeout: float | None = 600
    server_id: str | None = None


class ServerIn(BaseModel):
    name: str
    host: str
    username: str
    auth_type: str
    port: int = 22
    key_path: str | None = None
    password: str | None = None
    private_key: str | None = None
    passphrase: str | None = None
    max_level: int = 1
    allow_root: bool = False


class ServerUpdate(BaseModel):
    name: str | None = None
    max_level: int | None = None


class RuntimeIn(BaseModel):
    provider: str
    model: str | None = None
    base_url: str | None = None
    api_key: str | None = None
    argv: list[str] | None = None
    prompt_mode: str = "arg"
    env_passthrough: list[str] | None = None
    preset: str | None = None


class TaskIn(BaseModel):
    prompt: str
    project_id: str


class QueueIn(BaseModel):
    agent_id: str
    project_id: str
    prompt: str
    title: str | None = None


class AIKeyIn(BaseModel):
    api_key: str | None = None
    default_model: str | None = None


class AgentAIIn(BaseModel):
    provider_id: str
    model: str
    temperature: float | None = None
    max_tokens: int | None = None
    system_instructions: str | None = None


class AgentAIBulkIn(BaseModel):
    provider_id: str
    model: str
    temperature: float | None = None
    max_tokens: int | None = None
    agent_ids: list[str] | None = None  # None = every agent


class DispatchIn(BaseModel):
    text: str
    project_id: str | None = None
    mode: Literal["auto", "direct", "orchestrator"] = "auto"


class IntegrationIn(BaseModel):
    values: dict = {}
    policy: Literal["off", "ask", "auto"] | None = None
    enabled: bool | None = None


class HookIn(BaseModel):
    text: str
    title: str | None = None
    mode: Literal["auto", "direct", "orchestrator"] = "orchestrator"


class DispatchRunIn(BaseModel):
    text: str
    agent_id: str
    project_id: str | None = None
    folder_path: str | None = None  # a folder named in the chat: registered as a project (created first if it does not exist)
    assign: list[str] = []
    title: str | None = None


class MessageIn(BaseModel):
    to: str
    text: str


class LevelIn(BaseModel):
    level: int


class TrustIn(BaseModel):
    fingerprint: str


class RootPathIn(BaseModel):
    path: str
    level: int


class ProjectPathIn(BaseModel):
    path: str
    name: str | None = None


class BranchIn(BaseModel):
    path: str
    name: str


class BudgetIn(BaseModel):
    mode: str
    monthly_tokens: int | None = None
    monthly_usd: float | None = None


class AutonomyIn(BaseModel):
    mode: Literal["ask", "auto"]
    guards: dict[str, bool] | None = None


class VaultIn(BaseModel):
    target: Literal["os", "file"]


def create_app(svc: Services | None = None, extra_hosts: set[str] | None = None) -> FastAPI:
    svc = svc or Services(Path(os.environ.get("AGENT_SPACE_HOME", Path.home() / ".agent-space")))
    hosts = LOCAL_HOSTS | (extra_hosts or set())
    port = os.environ.get("AGENT_SPACE_PORT", "8787")
    origins = set(DEV_ORIGINS) | {f"http://127.0.0.1:{port}", f"http://localhost:{port}"} | {o for o in os.environ.get("AGENT_SPACE_ORIGINS", "").split(",") if o}
    fails = {"n": 0, "window": 0.0, "logged": 0.0}

    async def metrics_loop() -> None:
        while True:
            await asyncio.sleep(3)
            svc.bus.publish(Event(type="server.metrics", source="local", payload=system.metrics()))

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        import sys
        if sys.stdout.isatty():  # never write the token into a redirected log file (server.log); the 0600 token file is the source of truth
            print(f"\n  Agent Space access token (paste into the UI): {svc.token}\n  stored in {svc.home / 'token'}\n", flush=True)
        else:
            print(f"\n  Agent Space is running. Access token: {svc.home / 'token'} (not printed because output is redirected)\n", flush=True)
        loops = [asyncio.create_task(metrics_loop()), asyncio.create_task(svc.runner.recovery_loop())]
        yield
        for t in loops:
            t.cancel()

    app = FastAPI(title="Agent Space", version=VERSION, lifespan=lifespan)
    app.state.svc = svc

    @app.middleware("http")
    async def guard(request: Request, call_next):
        host = (request.headers.get("host") or "").rsplit(":", 1)[0] if not (request.headers.get("host") or "").startswith("[") else "[::1]"
        if host not in hosts:  # DNS-rebinding defence
            return JSONResponse({"detail": "bad host"}, status_code=403)
        p = request.url.path
        if int(request.headers.get("content-length") or 0) > MAX_BODY and not studio_api.streams_body(request.method, p):  # those count bytes themselves
            return JSONResponse({"detail": "request body too large"}, status_code=413)
        if p.startswith("/api/") and p != "/api/health" and request.method != "OPTIONS":
            if not hmac.compare_digest(request.headers.get("x-agent-space-token", ""), svc.token):
                now = time.time()
                if now - fails["window"] > 60:
                    fails.update(n=0, window=now)
                fails["n"] += 1
                if now - fails["logged"] > 30:  # one audit line per 30 s, so brute-forcing cannot flood the log
                    fails["logged"] = now
                    svc.audit.record("unknown", "auth.failed", p, "denied", {"failures_this_minute": fails["n"], "client": request.client.host if request.client else None})
                await asyncio.sleep(min(2.0, 0.2 * fails["n"]))  # slows guessing down; real users with a good token never wait
                return JSONResponse({"detail": "missing or invalid token"}, status_code=401, headers=SEC_HEADERS)
        resp = await call_next(request)
        for k, v in SEC_HEADERS.items():
            resp.headers.setdefault(k, v)
        if p.startswith("/api/"):
            resp.headers.setdefault("Cache-Control", "no-store")
        return resp

    app.add_middleware(CORSMiddleware, allow_origins=sorted(origins), allow_methods=["*"], allow_headers=["*"])

    @app.exception_handler(AccessDenied)
    async def _denied(_, e):
        return JSONResponse({"detail": str(e)}, status_code=403)

    @app.exception_handler(Conflict)
    async def _conflict(_, e):
        return JSONResponse({"detail": str(e)}, status_code=409)

    @app.exception_handler(FileNotFoundError)
    async def _nf(_, e):
        return JSONResponse({"detail": f"not found: {e}"}, status_code=404)

    @app.exception_handler(HostKeyUnknown)
    async def _hku(_, e):
        return JSONResponse({"detail": str(e), "code": "host_key_unknown", "fingerprint": e.fingerprint}, status_code=428)

    @app.exception_handler(HostKeyChanged)
    async def _hkc(_, e):
        return JSONResponse({"detail": str(e), "code": "host_key_changed", "old": e.old, "new": e.new}, status_code=409)

    @app.exception_handler(RemoteError)
    async def _remote(_, e):
        return JSONResponse({"detail": str(e), "code": "remote_error"}, status_code=502)

    @app.exception_handler(asyncssh.SFTPNoSuchFile)
    async def _sftp_nf(_, e):
        return JSONResponse({"detail": "not found on server"}, status_code=404)

    @app.exception_handler(asyncssh.Error)
    async def _ssh(_, e):
        return JSONResponse({"detail": f"ssh error: {e}"}, status_code=502)

    @app.exception_handler(ValueError)
    async def _bad(_, e):
        return JSONResponse({"detail": str(e)}, status_code=400)

    # ---- core ---------------------------------------------------------------------
    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    @app.get("/api/system")
    def system_endpoint() -> dict:
        return {"info": system.system_info(), "tools": system.detect_tools(), "metrics": system.metrics(), "docker": system.docker_info(),
                "desktop": os.environ.get("AGENT_SPACE_DESKTOP") == "1", "version": app.version}

    @app.post("/api/desktop/quit")
    async def desktop_quit() -> dict:
        """Packaged app only: stop the local server (there is no terminal to press Ctrl+C in)."""
        quit_fn = getattr(app.state, "quit", None)
        if os.environ.get("AGENT_SPACE_DESKTOP") != "1" or quit_fn is None:
            raise HTTPException(404, "only available in the packaged desktop app")
        svc.audit.record("user", "desktop.quit", None)
        asyncio.get_running_loop().call_later(0.3, quit_fn)
        return {"stopping": True}

    @app.get("/api/agents")
    def list_agents() -> list[AgentConfig]:
        return svc.registry.list()

    @app.post("/api/agents", status_code=201)
    def create_agent(cfg: AgentConfig) -> AgentConfig:
        if cfg.permission_level > 2:
            raise HTTPException(403, "levels 3-4 require an explicit grant")
        cfg.status, cfg.current_task, cfg.block_kind, cfg.block_reason = "offline", None, None, None
        try:
            created = svc.registry.create(cfg)
        except ValueError as e:
            raise HTTPException(409, str(e))
        svc.persist_agent(created, custom=True)
        return created

    @app.put("/api/agents/{aid}/permission")
    def set_level(aid: str, b: LevelIn) -> AgentConfig:
        """Only a human (token holder) can change this; 4 (admin) can never be granted."""
        a = svc.registry.get(aid)
        if a is None:
            raise FileNotFoundError(aid)
        if b.level not in (1, 2, 3):
            raise ValueError("level must be 1-3; admin (4) is never granted")
        a.permission_level = b.level  # type: ignore[assignment]
        svc.persist_agent(a, custom=aid not in {s[1] for s in SEED})
        svc.audit.record("user", "agent.permission", aid, detail={"level": b.level})
        return a

    @app.get("/api/runtimes")
    def runtimes() -> dict:
        return svc.runner.available()

    @app.get("/api/agents/{aid}/runtime")
    def get_runtime(aid: str) -> dict:
        return svc.runner.view(aid)

    @app.put("/api/agents/{aid}/runtime")
    def put_runtime(aid: str, b: RuntimeIn) -> dict:
        return svc.runner.configure(aid, **b.model_dump())

    @app.post("/api/agents/{aid}/runtime/check")
    async def check_runtime(aid: str) -> dict:
        return await svc.runner.verify(aid)

    @app.post("/api/agents/{aid}/unblock")
    async def unblock_agent(aid: str) -> dict:
        return await svc.runner.unblock(aid)

    @app.post("/api/agents/{aid}/tasks", status_code=201)
    async def start_task(aid: str, b: TaskIn) -> dict:
        return await svc.runner.start(aid, b.prompt, b.project_id)

    @app.post("/api/tasks", status_code=201)
    async def queue_task(b: QueueIn) -> dict:  # async: the runner starts asyncio tasks
        return svc.runner.queue(b.agent_id, b.prompt, b.project_id, b.title)

    @app.post("/api/tasks/{tid}/retry", status_code=201)
    async def retry_task(tid: str) -> dict:
        return svc.runner.retry(tid)

    # ---- BYOK AI providers --------------------------------------------------------------
    @app.get("/api/ai-providers")
    def ai_providers() -> list[dict]:
        return svc.aiproviders.list()

    @app.put("/api/ai-providers/{pid}")
    def ai_provider_save(pid: str, b: AIKeyIn) -> dict:
        return svc.aiproviders.save(pid, b.api_key, b.default_model)

    @app.delete("/api/ai-providers/{pid}")
    def ai_provider_delete(pid: str) -> dict:
        return svc.aiproviders.delete(pid)

    @app.post("/api/ai-providers/{pid}/test")
    async def ai_provider_test(pid: str) -> dict:
        out = await svc.aiproviders.test(pid)
        return dict(out, agents_recovered=await svc.runner.recover_provider(pid) if out["verified"] else 0)

    @app.get("/api/claude-signin/status")
    def claude_signin_status() -> dict:
        from . import claude_signin
        return claude_signin.status()

    @app.post("/api/claude-signin/login")
    def claude_signin_login() -> dict:
        from . import claude_signin
        try:
            out = claude_signin.start_login()
        except FileNotFoundError:
            raise HTTPException(409, "ant CLI kurulu değil: önce kurun (brew install anthropics/tap/ant)")
        svc.audit.record("user", "claude_signin.login_started", "ant")
        return out

    @app.get("/api/ai-providers/{pid}/models")
    async def ai_provider_models(pid: str) -> list[dict]:
        from .aiproviders import ProviderError
        try:
            return await svc.aiproviders.fetch_models(pid)
        except ProviderError as e:
            raise HTTPException(502, str(e))

    @app.put("/api/agents/{aid}/ai")
    def agent_ai(aid: str, b: AgentAIIn) -> dict:
        return svc.runner.configure_ai(aid, b.provider_id, b.model, b.temperature, b.max_tokens, b.system_instructions)

    @app.put("/api/agents/ai/bulk")
    async def agents_ai_bulk(b: AgentAIBulkIn) -> dict:
        res = await svc.runner.configure_many(b.agent_ids, b.provider_id, b.model, b.temperature, b.max_tokens)
        return dict(results=res, verified=sum(r["verified"] for r in res), failed=sum(not r["verified"] for r in res))

    # ---- usage, budget, diagnostics, secret vault ---------------------------------------
    @app.get("/api/usage")
    def usage_report() -> dict:
        return svc.usage.report()

    @app.put("/api/usage/budget")
    def usage_budget(b: BudgetIn) -> dict:
        return svc.usage.set_budget(b.mode, b.monthly_tokens, b.monthly_usd)

    @app.get("/api/autonomy")
    def autonomy_get() -> dict:
        return svc.autonomy.get()

    @app.put("/api/autonomy")
    def autonomy_set(b: AutonomyIn) -> dict:
        return svc.autonomy.set(b.mode, b.guards)

    @app.get("/api/diagnostics")
    async def diagnostics_endpoint() -> list[dict]:
        from . import diagnostics
        return await diagnostics.run(svc)

    @app.get("/api/secrets/backend")
    def secrets_backend() -> dict:
        return svc.secrets.backend_info()

    @app.post("/api/secrets/migrate")
    def secrets_migrate(b: VaultIn) -> dict:
        from .secrets_store import VaultError
        try:
            return svc.secrets.migrate_to_os() if b.target == "os" else svc.secrets.migrate_to_file()
        except VaultError as e:
            raise HTTPException(409, str(e))

    @app.delete("/api/secrets/file-backup")
    def secrets_delete_backup() -> dict:
        from .secrets_store import VaultError
        try:
            return svc.secrets.delete_file_backup()
        except VaultError as e:
            raise HTTPException(409, str(e))

    @app.post("/api/dispatch/plan")
    def dispatch_plan(b: DispatchIn) -> dict:
        """Plan only (category, department, agent, project). Nothing is created; the UI asks the user, then calls POST /api/tasks."""
        return dispatch.plan(b.text, svc.registry.list(), svc.projects.list(), svc.runner.view, b.project_id, b.mode, _find_folder)

    def _find_folder(name: str) -> dict | None:
        """A folder the user named in the chat, searched only inside authorized roots (2 levels deep). If it does not exist,
        propose creating it in the first root that grants write access."""
        if not re.fullmatch(r"[\w.\-]{2,64}", name) or name in (".", ".."):
            return None
        roots = svc.perms.roots()
        for root, _ in roots:
            if root.name.lower() == name.lower():
                return dict(path=str(root), exists=True)
            try:
                subdirs = [d for d in sorted(root.iterdir()) if d.is_dir() and not d.name.startswith(".") and d.name not in SKIP_DIRS][:300]
            except OSError:
                subdirs = []
            for cand in [root / name, *(d / name for d in subdirs)]:
                try:
                    if cand.is_dir():
                        return dict(path=str(cand), exists=True)
                except OSError:
                    continue
        writable = [r for r, lvl in roots if lvl >= WRITE]
        return dict(path=str(writable[0] / name), exists=False) if writable else None

    @app.post("/api/dispatch/chat")
    async def dispatch_chat(b: DispatchIn) -> dict:
        """A message in the office chat. Ask mode: returns the plan for the user to confirm. Auto mode: a plan that needs no choice from
        the user starts right away and its task comes back too."""
        p = dispatch_plan(b)
        if not svc.autonomy.auto or not p.get("ok"):
            return dict(plan=p, task=None)
        folder = p.get("folder")
        out = _run_plan(DispatchRunIn(text=p["text"], title=p["title"], agent_id=p["agent_id"], project_id=p["project_id"],
                                      folder_path=folder["path"] if folder and not p["project_id"] else None, assign=p["assign"]))
        return dict(plan=dict(p, notes=[n for n in p["notes"] if "naylayınca" not in n]), task=out["task"])

    @app.post("/api/dispatch/run", status_code=201)
    async def dispatch_run(b: DispatchRunIn) -> dict:
        """The user confirmed a plan in the office chat: register the named folder as a project if needed, assign the agent
        (and the orchestrator's team) to it, then queue the task through the normal runner (permissions/approvals unchanged)."""
        return _run_plan(b)

    def _run_plan(b: DispatchRunIn) -> dict:
        project = svc.projects.get(b.project_id) if b.project_id else None
        if b.project_id and project is None:
            raise FileNotFoundError(b.project_id)
        if project is None:
            if not b.folder_path:
                raise ValueError("choose a project or name a folder")
            p = Path(b.folder_path)
            if not p.exists():
                parent = svc.perms.resolve(str(p.parent), WRITE)
                if not re.fullmatch(r"[\w.\-]{2,64}", p.name):
                    raise ValueError("invalid folder name")
                (parent / p.name).mkdir()
                svc.audit.record("user", "fs.mkdir", str(parent / p.name), detail={"via": "office_chat"})
            real = svc.perms.resolve(str(p), READ)
            project = next((x for x in svc.projects.list() if x["server_id"] is None and Path(x["path"]) == real), None) or svc.projects.add(str(real))
        want = [a for a in dict.fromkeys([b.agent_id, *b.assign]) if svc.registry.get(a)]
        if any(a not in project["agent_ids"] for a in want):
            project = svc.projects.set_agents(project["id"], [*project["agent_ids"], *want])
        task = svc.runner.queue(b.agent_id, b.text, project["id"], b.title)
        return dict(task=task, project=project)

    @app.get("/api/tasks")
    def list_tasks(agent_id: str | None = None, status: str | None = None, parent_id: str | None = None) -> list[dict]:
        return svc.runner.list(agent_id, status, parent_id)

    @app.get("/api/messages")
    def messages(agent_id: str | None = None) -> list[dict]:
        return svc.comms.list(agent_id)

    @app.post("/api/messages", status_code=201)
    def send_message(b: MessageIn) -> dict:
        return svc.comms.send("user", b.to, b.text)

    @app.get("/api/inbox")
    def approvals_inbox() -> dict:
        """Everything waiting for a human decision, in one place."""
        return {"commands": svc.exec.approvals("pending"), "changes": svc.files.changes("pending"),
                "integrations": svc.integrations.actions("pending")}

    # ---- integrations ---------------------------------------------------------------------
    @app.get("/api/integrations")
    def integrations_list() -> list[dict]:
        return svc.integrations.list()

    @app.put("/api/integrations/{iid}")
    def integrations_save(iid: str, b: IntegrationIn) -> dict:
        return svc.integrations.save(iid, b.values, b.policy, b.enabled)

    @app.delete("/api/integrations/{iid}")
    def integrations_delete(iid: str) -> dict:
        return svc.integrations.delete(iid)

    @app.post("/api/integrations/{iid}/test")
    async def integrations_test(iid: str) -> dict:
        return await svc.integrations.test(iid)

    @app.post("/api/integrations/{iid}/rotate")
    def integrations_rotate(iid: str) -> dict:
        return svc.integrations.rotate_hook(iid)

    @app.get("/api/integration-actions")
    def integration_actions(status: str | None = None) -> list[dict]:
        return svc.integrations.actions(status)

    @app.post("/api/integration-actions/{aid}/approve")
    async def integration_approve(aid: str) -> dict:
        return await svc.integrations.resolve(aid, True)

    @app.post("/api/integration-actions/{aid}/reject")
    async def integration_reject(aid: str) -> dict:
        return await svc.integrations.resolve(aid, False)

    @app.post("/hooks/{token}", status_code=201)
    async def incoming_hook(token: str, b: HookIn) -> dict:
        """Incoming webhook (not under /api: it carries its own secret in the path instead of the UI token). The request becomes an
        office-chat task for the orchestrator in the project chosen for the trigger. Only reachable on this machine (127.0.0.1)."""
        target = svc.integrations.hook_target(token)
        if target is None:
            svc.audit.record("unknown", "hook.denied", "/hooks/…", "denied")
            raise HTTPException(404, "unknown hook")
        pid = target.get("project_id")
        if not pid or svc.projects.get(pid) is None:
            raise HTTPException(409, "the trigger has no valid project: choose one in Integrations")
        p = dispatch.plan(b.text, svc.registry.list(), svc.projects.list(), svc.runner.view, pid, b.mode, None)
        if not p.get("agent_id"):
            raise HTTPException(409, p.get("message", "no agent for this task"))
        svc.audit.record("hook", "hook.task", pid, detail={"agent": p["agent_id"]})
        out = _run_plan(DispatchRunIn(text=b.text, agent_id=p["agent_id"], project_id=pid, assign=p.get("assign") or [], title=b.title))
        return dict(task_id=out["task"]["id"], agent_id=p["agent_id"], team=p.get("team"), status=out["task"]["status"])

    @app.get("/api/tasks/{tid}")
    def get_task(tid: str) -> dict:
        t = svc.runner.get(tid)
        if t is None:
            raise FileNotFoundError(tid)
        return t

    @app.post("/api/tasks/{tid}/cancel")
    async def cancel_task(tid: str) -> dict:
        if not await svc.runner.cancel(tid):
            raise FileNotFoundError(tid)
        return svc.runner.get(tid)

    @app.get("/api/events")
    def recent_events(limit: int = 100) -> list[Event]:
        return svc.bus.recent(min(limit, 500))

    @app.get("/api/audit/verify")
    def audit_verify() -> dict:
        return svc.audit.verify()

    @app.post("/api/auth/rotate")
    def rotate() -> dict:
        """Issues a new token; the old one stops working immediately (the UI must store the new one)."""
        return {"token": svc.rotate_token()}

    @app.get("/api/audit")
    def audit(limit: int = 100) -> list[dict]:
        return svc.audit.recent(min(limit, 500))

    # ---- authorization roots ---------------------------------------------------------
    @app.get("/api/roots")
    def roots() -> list[dict]:
        return [{"path": str(p), "level": l} for p, l in svc.perms.roots()]

    @app.post("/api/roots", status_code=201)
    def add_root(b: RootIn) -> dict:
        return svc.perms.add_root(b.path, b.level)

    @app.delete("/api/roots")
    def del_root(path: str) -> dict:
        if not svc.perms.remove_root(path):
            raise FileNotFoundError(path)
        return {"ok": True}

    # ---- files -------------------------------------------------------------------------
    @app.get("/api/fs/list")
    def fs_list(path: str) -> list[dict]:
        return svc.files.list_dir(path)

    @app.get("/api/fs/read")
    def fs_read(path: str) -> dict:
        return svc.files.read_file(path)

    @app.put("/api/fs/write")
    def fs_write(b: WriteIn) -> dict:
        return svc.files.write_file(b.path, b.content, b.expected_sha)

    @app.get("/api/fs/search")
    def fs_search(path: str, q: str, content: bool = False) -> list[dict]:
        return svc.files.search(path, q, content)

    @app.get("/api/changes")
    def changes(status: str | None = None) -> list[dict]:
        return svc.files.changes(status)

    def _is_remote_change(cid: str) -> bool:
        return any(c["id"] == cid and c["path"].startswith("ssh://") for c in svc.files.changes("pending"))

    @app.post("/api/changes/{cid}/accept")
    async def accept(cid: str) -> dict:
        return await svc.remote.resolve_change(cid, True) if _is_remote_change(cid) else svc.files.resolve_change(cid, True)

    @app.post("/api/changes/{cid}/reject")
    async def reject(cid: str) -> dict:
        return await svc.remote.resolve_change(cid, False) if _is_remote_change(cid) else svc.files.resolve_change(cid, False)

    # ---- projects -----------------------------------------------------------------------
    @app.get("/api/projects")
    def projects() -> list[dict]:
        return svc.projects.list()

    @app.get("/api/projects/discover")
    def discover() -> list[dict]:
        return svc.projects.discover()

    @app.post("/api/projects", status_code=201)
    def add_project(b: ProjectIn) -> dict:
        return svc.projects.add(b.path, b.name, b.config)

    @app.delete("/api/projects/{pid}")
    def del_project(pid: str) -> dict:
        if not svc.projects.remove(pid):
            raise FileNotFoundError(pid)
        return {"ok": True}

    @app.put("/api/projects/{pid}/agents")
    def assign(pid: str, b: AgentsIn) -> dict:
        return svc.projects.set_agents(pid, b.agent_ids)

    # ---- git ----------------------------------------------------------------------------
    @app.get("/api/git/status")
    def git_status(path: str) -> dict:
        return svc.git.status(path)

    @app.get("/api/git/log")
    def git_log(path: str, n: int = 30) -> list[dict]:
        return svc.git.log(path, n)

    @app.get("/api/git/diff")
    def git_diff(path: str, file: str | None = None, staged: bool = False) -> dict:
        return {"diff": svc.git.diff(path, file, staged)}

    @app.get("/api/git/branches")
    def git_branches(path: str) -> list[dict]:
        return svc.git.branches(path)

    @app.post("/api/git/branch", status_code=201)
    def git_branch(b: BranchIn) -> dict:
        return svc.git.create_branch(b.path, b.name)

    # ---- execution ----------------------------------------------------------------------
    @app.post("/api/exec")
    async def run(b: ExecIn) -> JSONResponse:
        res = await svc.exec.submit(b.command, b.cwd, "user", b.timeout, b.server_id)
        return JSONResponse(res, status_code=202 if res["status"] == "pending_approval" else 201)

    @app.get("/api/runs")
    def runs() -> list[dict]:
        return svc.exec.list()

    @app.get("/api/runs/{rid}")
    def get_run(rid: str) -> dict:
        v = svc.exec.view(rid)
        if v is None:
            raise FileNotFoundError(rid)
        return v

    @app.post("/api/runs/{rid}/kill")
    async def kill(rid: str) -> dict:
        if not await svc.exec.kill(rid):
            raise FileNotFoundError(rid)
        return {"ok": True}

    @app.get("/api/approvals")
    def approvals(status: str | None = None) -> list[dict]:
        return svc.exec.approvals(status)

    @app.post("/api/approvals/{aid}/approve")
    async def approve(aid: str) -> dict:
        return await svc.exec.resolve_approval(aid, True)

    @app.post("/api/approvals/{aid}/reject")
    async def reject_approval(aid: str) -> dict:
        return await svc.exec.resolve_approval(aid, False)

    @app.get("/api/processes")
    def processes() -> list[dict]:
        out = []
        for p in psutil.process_iter(["pid", "name", "cpu_percent", "memory_percent", "status"]):
            out.append(p.info)
        return sorted(out, key=lambda x: -(x["memory_percent"] or 0))[:150]

    # ---- remote servers (SSH/SFTP) -------------------------------------------------------
    R = svc.remote

    @app.get("/api/servers")
    def servers() -> list[dict]:
        return R.list()

    @app.post("/api/servers", status_code=201)
    def add_server(b: ServerIn) -> dict:
        return R.create(**b.model_dump())

    @app.get("/api/servers/{sid}")
    def get_server(sid: str) -> dict:
        return R.get(sid)

    @app.put("/api/servers/{sid}")
    def upd_server(sid: str, b: ServerUpdate) -> dict:
        return R.update(sid, b.max_level, b.name)

    @app.delete("/api/servers/{sid}")
    async def del_server(sid: str) -> dict:
        await R.delete(sid)
        return {"ok": True}

    @app.post("/api/servers/{sid}/probe")
    async def probe(sid: str) -> dict:
        return {"fingerprint": await R.probe(sid)}

    @app.post("/api/servers/{sid}/trust")
    async def trust(sid: str, b: TrustIn) -> dict:
        return await R.trust(sid, b.fingerprint)

    @app.post("/api/servers/{sid}/check")
    async def check(sid: str) -> dict:
        return await R.check(sid)

    @app.get("/api/servers/{sid}/roots")
    def s_roots(sid: str) -> list[dict]:
        return R.roots(sid)

    @app.post("/api/servers/{sid}/roots", status_code=201)
    async def s_add_root(sid: str, b: RootPathIn) -> dict:
        return await R.add_root(sid, b.path, b.level)

    @app.delete("/api/servers/{sid}/roots")
    def s_del_root(sid: str, path: str) -> dict:
        if not R.remove_root(sid, path):
            raise FileNotFoundError(path)
        return {"ok": True}

    @app.get("/api/servers/{sid}/fs/list")
    async def s_list(sid: str, path: str) -> list[dict]:
        return await R.list_dir(sid, path)

    @app.get("/api/servers/{sid}/fs/read")
    async def s_read(sid: str, path: str) -> dict:
        return await R.read_file(sid, path)

    @app.put("/api/servers/{sid}/fs/write")
    async def s_write(sid: str, b: WriteIn) -> dict:
        return await R.write_file(sid, b.path, b.content, b.expected_sha)

    @app.get("/api/servers/{sid}/fs/search")
    async def s_search(sid: str, path: str, q: str) -> list[dict]:
        return await R.search(sid, path, q)

    @app.get("/api/servers/{sid}/git/status")
    async def s_gs(sid: str, path: str) -> dict:
        return await R.git_status(sid, path)

    @app.get("/api/servers/{sid}/git/log")
    async def s_gl(sid: str, path: str, n: int = 30) -> list[dict]:
        return await R.git_log(sid, path, n)

    @app.get("/api/servers/{sid}/git/diff")
    async def s_gd(sid: str, path: str, file: str | None = None, staged: bool = False) -> dict:
        return {"diff": await R.git_diff(sid, path, file, staged)}

    @app.get("/api/servers/{sid}/git/branches")
    async def s_gb(sid: str, path: str) -> list[dict]:
        return await R.git_branches(sid, path)

    @app.post("/api/servers/{sid}/git/branch", status_code=201)
    async def s_gcb(sid: str, b: BranchIn) -> dict:
        return await R.git_create_branch(sid, b.path, b.name)

    @app.get("/api/servers/{sid}/projects/discover")
    async def s_disc(sid: str) -> list[dict]:
        return await R.discover(sid)

    @app.post("/api/servers/{sid}/projects", status_code=201)
    async def s_addp(sid: str, b: ProjectPathIn) -> dict:
        return await R.add_project(sid, b.path, b.name)

    @app.get("/api/servers/{sid}/docker")
    async def s_docker(sid: str) -> list[dict]:
        return await R.docker_ps(sid)

    @app.get("/api/discovery/tailscale")
    def d_ts() -> dict:
        return R.tailscale_peers()

    @app.get("/api/discovery/ssh-config")
    def d_cfg() -> list[dict]:
        return R.ssh_config_hosts()

    # ---- websocket ----------------------------------------------------------------------
    @app.websocket("/ws")
    async def ws(socket: WebSocket) -> None:
        # The token travels in the Sec-WebSocket-Protocol header ("agent-space", "token.<token>"), never in the URL:
        # URLs end up in access logs, headers do not.
        origin = socket.headers.get("origin")
        protos = [x.strip() for x in (socket.headers.get("sec-websocket-protocol") or "").split(",")]
        given = next((x[6:] for x in protos if x.startswith("token.")), "")
        # the page we served ourselves is always welcome, whatever port the server was started on (uvicorn --port N without the variable)
        own = f"http://{socket.headers.get('host')}" if (socket.headers.get("host") or "").rsplit(":", 1)[0] in LOCAL_HOSTS else None
        if (origin and origin != own and origin not in origins) or not hmac.compare_digest(given, svc.token):
            await socket.close(code=4403)
            return
        await socket.accept(subprotocol="agent-space")
        q = svc.bus.subscribe()
        try:
            await socket.send_json({"type": "snapshot", "agents": [a.model_dump() for a in svc.registry.list()]})
            while True:
                ev = await q.get()
                if ev is None:  # we could not keep up: ask the client to reconnect and resync
                    await socket.close(code=4408)
                    return
                await socket.send_json(ev.model_dump())
        except (WebSocketDisconnect, RuntimeError):
            pass
        finally:
            svc.bus.unsubscribe(q)

    from . import content_api
    content_api.register(app, svc)
    studio_api.register(app, svc)

    static = Path(os.environ.get("AGENT_SPACE_STATIC") or Path(__file__).resolve().parents[2] / "frontend" / "dist")
    if static.is_dir() and (static / "index.html").is_file():  # production: one process serves API + UI on 127.0.0.1
        from fastapi.staticfiles import StaticFiles
        app.mount("/", StaticFiles(directory=static, html=True), name="ui")

    return app
