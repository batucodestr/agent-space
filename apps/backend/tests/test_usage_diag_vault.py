"""Usage report and budget, diagnostics, OS vault migration, and the WebSocket token never being in a URL.
The vault tests use an in-memory keyring backend: they never touch the real Keychain/Credential Manager/Secret Service."""
import time

import keyring
import pytest
from keyring.backend import KeyringBackend
from test_aiproviders import fake  # noqa: F401
from test_runtimes import llm, setup_project  # noqa: F401
from fake_llm import oa_text

from app.core import Services
from app.oshelp import describe_access, owner_only


class MemoryVault(KeyringBackend):
    priority = 10

    def __init__(self):
        super().__init__()
        self.d = {}

    def get_password(self, service, username):
        return self.d.get((service, username))

    def set_password(self, service, username, password):
        self.d[(service, username)] = password

    def delete_password(self, service, username):
        self.d.pop((service, username), None)


@pytest.fixture()
def vault():
    old = keyring.get_keyring()
    v = MemoryVault()
    keyring.set_keyring(v)
    yield v
    keyring.set_keyring(old)


def run_task(env, pid, tokens=(11, 5)):
    resp = oa_text("tamam")
    resp["usage"] = {"prompt_tokens": tokens[0], "completion_tokens": tokens[1]}
    env.fake.script = [resp]
    r = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="merhaba"))
    if r.status_code != 201:
        return r
    t = r.json()
    for _ in range(100):
        t = env.c.get(f"/api/tasks/{t['id']}").json()
        if t["status"] not in ("queued", "running"):
            break
        time.sleep(0.05)
    return t


def test_usage_report_and_budget_blocks_new_tasks(env, fake):
    env.fake = fake
    pid = setup_project(env)
    env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234"))
    env.c.put("/api/agents/developer/ai", json=dict(provider_id="openai", model="m"))
    assert env.c.post("/api/agents/developer/runtime/check").json()["verified"] is True
    u = env.c.get("/api/usage").json()
    assert u["month"]["tokens"] == 0 and u["budget"]["mode"] == "off" and u["tasks"] == []
    assert run_task(env, pid)["status"] == "done"
    u = env.c.get("/api/usage").json()
    assert u["month"] == dict(tokens=16, cost_usd=0.0)
    assert u["by_agent"][0]["key"] == "developer" and u["by_provider"][0] == dict(key="openai", tasks=1, input_tokens=11, output_tokens=5, cost_usd=None)
    assert u["by_model"][0]["key"] == "m" and len(u["by_day"]) == 1 and len(u["by_month"]) == 1 and u["tasks"][0]["title"] == "merhaba"
    put = lambda **b: env.c.put("/api/usage/budget", json=b)  # noqa: E731
    assert put(mode="nope").status_code == 400 and put(mode="block").status_code == 400 and put(mode="block", monthly_tokens=0).status_code == 400
    assert put(mode="block", monthly_tokens=16).status_code == 200
    assert owner_only(env.svc.home / "budget.json"), describe_access(env.svc.home / "budget.json")
    r = run_task(env, pid)  # 16 used of 16: the next task is refused before it is created
    assert r.status_code == 409 and "limit" in r.json()["detail"]
    assert len(env.c.get("/api/tasks").json()) == 1
    assert put(mode="off").status_code == 200 and run_task(env, pid)["status"] == "done"


def test_diagnostics_are_read_only_and_complete(env):
    before = sorted(p.name for p in env.svc.home.iterdir())
    d = env.c.get("/api/diagnostics").json()
    names = {x["name"] for x in d}
    for n in ("Python", "Node.js", "FFmpeg", "Veritabanı", "API portu", "WebSocket", "AI sağlayıcıları", "Ajan çalışma ortamı",
              "Uzak sunucular (SSH/VPS)", "Anahtar kasası", "Dosya izinleri", "Disk alanı"):
        assert n in names, n
    assert all(x["status"] in ("ok", "warn", "err", "info") for x in d)
    assert [x for x in d if x["name"] == "Veritabanı"][0]["status"] == "ok"
    perm = [x for x in d if x["name"] == "Dosya izinleri"][0]
    assert perm["status"] == "ok", perm["detail"] + " | " + " ; ".join(f"{n}: {describe_access(env.svc.home / n)}" for n in ("", "token", "secret.key", "agentspace.db") if (env.svc.home / n).exists())
    assert sorted(p.name for p in env.svc.home.iterdir()) == before  # nothing written
    assert env.svc.token not in str(d)


def test_vault_migration_round_trip_keeps_secrets(env, vault):
    sid = env.svc.secrets.put({"password": "pw-1"})
    info = env.c.get("/api/secrets/backend").json()
    assert info["backend"] == "file" and info["os_available"] is True
    r = env.c.post("/api/secrets/migrate", json={"target": "os"}).json()
    assert r["backend"] == "os" and r["file_backup_present"] is True
    assert not (env.svc.home / "secret.key").exists() and len(vault.d) == 1
    # a fresh process (new Services) reads the key from the vault and still opens the old secret
    s2 = Services(env.svc.home, db_url=env.svc.engine.url.render_as_string(hide_password=False))
    assert s2.secrets.backend == "os" and s2.secrets.get(sid) == {"password": "pw-1"}
    assert env.c.delete("/api/secrets/file-backup").json()["file_backup_present"] is False
    r = env.c.post("/api/secrets/migrate", json={"target": "file"}).json()
    assert r["backend"] == "file" and owner_only(env.svc.home / "secret.key") and vault.d == {}
    assert env.svc.secrets.get(sid) == {"password": "pw-1"}


def test_vault_missing_key_fails_loudly_no_silent_fallback(env, vault):
    env.c.post("/api/secrets/migrate", json={"target": "os"})
    vault.d.clear()  # e.g. the user wiped the keychain entry
    with pytest.raises(RuntimeError, match="kasasında bekleniyordu"):
        Services(env.svc.home, db_url=env.svc.engine.url.render_as_string(hide_password=False))
    assert not (env.svc.home / "secret.key").exists()  # no new, empty key was silently created


def test_vault_unavailable_is_reported_and_nothing_moves(env):
    from keyring.backends import fail
    old = keyring.get_keyring()
    keyring.set_keyring(fail.Keyring())
    try:
        assert env.c.get("/api/secrets/backend").json()["os_available"] is False
        r = env.c.post("/api/secrets/migrate", json={"target": "os"})
        assert r.status_code == 409 and (env.svc.home / "secret.key").exists()
        assert env.c.delete("/api/secrets/file-backup").status_code == 409
    finally:
        keyring.set_keyring(old)


def test_websocket_token_only_in_header(env):
    from starlette.websockets import WebSocketDisconnect
    with pytest.raises(WebSocketDisconnect):  # the old ?token= URL form is no longer accepted, so it cannot leak into access logs
        with env.c.websocket_connect(f"/ws?token={env.svc.token}") as ws:
            ws.receive_json()
    with env.c.websocket_connect("/ws", subprotocols=["agent-space", f"token.{env.svc.token}"]) as ws:
        assert ws.receive_json()["type"] == "snapshot" and ws.accepted_subprotocol == "agent-space"


def test_sqlite_database_is_owner_only(env):
    import os
    if os.name != "posix" or env.svc.engine.url.get_backend_name() != "sqlite":
        pytest.skip("POSIX + SQLite only")
    from pathlib import Path
    db = Path(env.svc.engine.url.database)
    os.chmod(db, 0o644)
    Services(env.svc.home, db_url=env.svc.engine.url.render_as_string(hide_password=False))  # a restart tightens it again
    assert owner_only(db), describe_access(db)


def test_desktop_quit_only_in_packaged_app(env, monkeypatch):
    monkeypatch.delenv("AGENT_SPACE_DESKTOP", raising=False)
    assert env.c.post("/api/desktop/quit").status_code == 404  # a source install cannot be stopped through the API
    assert env.c.get("/api/system").json()["desktop"] is False
    env.c.headers.pop("X-Agent-Space-Token")
    assert env.c.post("/api/desktop/quit").status_code == 401
