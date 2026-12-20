import types

import pytest
from conftest import db_url_of
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import Services
from app.main import create_app
from app.oshelp import describe_access, owner_only


def test_audit_chain_detects_edit_and_delete(env):
    for i in range(5):
        env.svc.audit.record("user", "x.test", f"t{i}", detail={"i": i, "nested": {"a": [1, 2]}})
    v = env.c.get("/api/audit/verify").json()
    assert v["ok"] is True and v["checked"] >= 5
    with Session(env.svc.engine) as s:  # an attacker with DB access rewrites history
        s.execute(text("update audit_log set outcome='ok', target='innocent' where target='t2'"))
        s.commit()
    v = env.c.get("/api/audit/verify").json()
    assert v["ok"] is False and v["broken_at"] is not None


def test_audit_chain_detects_deleted_row(env):
    for i in range(4):
        env.svc.audit.record("user", "x.test", f"d{i}")
    with Session(env.svc.engine) as s:
        s.execute(text("delete from audit_log where target='d1'"))
        s.commit()
    assert env.c.get("/api/audit/verify").json()["ok"] is False


def test_audit_chain_survives_restart(env):
    env.svc.audit.record("user", "a", "1")
    svc2 = Services(env.svc.home, db_url=db_url_of(env.svc))
    svc2.audit.record("user", "b", "2")
    assert svc2.audit.verify()["ok"] is True


def test_security_headers_and_no_store(env):
    r = env.c.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    assert "default-src 'self'" in r.headers["content-security-policy"] and "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert env.c.get("/api/agents").headers["cache-control"] == "no-store"


def test_bad_token_is_denied_audited_once_and_slowed(env):
    import time
    c = TestClient(env.app, headers={"X-Agent-Space-Token": "wrong"})
    t = time.time()
    for _ in range(3):
        assert c.get("/api/agents").status_code == 401
    assert time.time() - t >= 0.5  # 0.2 + 0.4 + 0.6 s of throttling
    fails = [a for a in env.c.get("/api/audit?limit=200").json() if a["action"] == "auth.failed"]
    assert len(fails) == 1 and fails[0]["outcome"] == "denied"
    assert "wrong" not in str(fails)  # never log the attempted token


def test_oversized_body_rejected(env):
    r = env.c.post("/api/messages", content=b"x" * (6 * 1024 * 1024), headers={"content-type": "application/json"})
    assert r.status_code == 413


def test_rotate_token_invalidates_the_old_one(env):
    old = env.svc.token
    new = env.c.post("/api/auth/rotate").json()["token"]
    assert new != old and (env.svc.home / "token").read_text() == new and owner_only(env.svc.home / "token")
    assert TestClient(env.app, headers={"X-Agent-Space-Token": old}).get("/api/agents").status_code == 401
    assert TestClient(env.app, headers={"X-Agent-Space-Token": new}).get("/api/agents").status_code == 200
    assert any(a["action"] == "auth.rotate_token" for a in TestClient(env.app, headers={"X-Agent-Space-Token": new}).get("/api/audit").json())


def test_websocket_rejects_foreign_origin_and_accepts_served_origin(env):
    from starlette.websockets import WebSocketDisconnect
    with pytest.raises(WebSocketDisconnect):
        with env.c.websocket_connect("/ws", headers={**{"origin": "http://evil.example"}, "sec-websocket-protocol": "agent-space, token." + env.svc.token}):
            pass
    with env.c.websocket_connect("/ws", headers={**{"origin": "http://127.0.0.1:8787"}, "sec-websocket-protocol": "agent-space, token." + env.svc.token}) as ws:
        assert ws.receive_json()["type"] == "snapshot"


def test_production_static_serving_keeps_api_protected(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html><body>agent space ui</body></html>")
    monkeypatch.setenv("AGENT_SPACE_STATIC", str(dist))
    svc = Services(tmp_path / "home", db_url=f"sqlite:///{tmp_path}/t.db")
    with TestClient(create_app(svc, extra_hosts={"testserver"})) as c:
        r = c.get("/")
        assert r.status_code == 200 and "agent space ui" in r.text
        assert r.headers["x-frame-options"] == "DENY" and "default-src 'self'" in r.headers["content-security-policy"]
        assert c.get("/api/agents").status_code == 401  # the UI is public to localhost, the API is not
        assert c.get("/api/agents", headers={"X-Agent-Space-Token": svc.token}).status_code == 200
        assert c.get("/../../etc/passwd").status_code in (404, 400)


def test_custom_agents_and_levels_survive_restart_but_status_does_not(env):
    r = env.c.post("/api/agents", json=dict(name="Analyst", role="analyst", department="research", id="analyst", system_instructions="analyse"))
    assert r.status_code == 201
    env.c.put("/api/agents/developer/permission", json={"level": 3})
    env.c.put("/api/agents/analyst/permission", json={"level": 2})
    svc2 = Services(env.svc.home, db_url=db_url_of(env.svc))
    a = svc2.registry.get("analyst")
    assert a is not None and a.permission_level == 2 and a.status == "offline" and a.system_instructions == "analyse"
    assert svc2.registry.get("developer").permission_level == 3 and svc2.registry.get("qa").permission_level == 1
    assert len([x for x in svc2.registry.list() if x.id == "ceo"]) == 1  # seeds are not duplicated


def test_docker_sandbox_argv_is_locked_down():
    from app.execution import docker_argv
    a = docker_argv("echo hi", "/p/x")
    assert a[:3] == ["docker", "run", "--rm"]
    for flag in ("--network", "--cap-drop", "--read-only", "--pids-limit", "--memory"):
        assert flag in a
    assert a[a.index("--network") + 1] == "none" and a[a.index("--cap-drop") + 1] == "ALL"
    assert "no-new-privileges" in a and a[a.index("--user") + 1] != "0:0"
    assert a[-3:] == ["bash", "-c", "echo hi"] and "/p/x:/work:rw" in a
    assert not any(x.startswith("--privileged") or x == "/var/run/docker.sock" for x in a)


def test_sandbox_never_silently_falls_back(env, monkeypatch):
    import asyncio
    monkeypatch.setenv("AGENT_SPACE_AGENT_SANDBOX", "docker")
    monkeypatch.setenv("PATH", "/nonexistent")
    with pytest.raises(FileNotFoundError):
        asyncio.run(env.svc.exec._start("echo hi", str(env.root), "agent:developer", 5))
