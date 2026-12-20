import pytest
from fastapi.testclient import TestClient

from app.core import Services
from app.main import create_app
from app.oshelp import describe_access, owner_only


def test_health_open_but_api_needs_token(env):
    anon = TestClient(env.app)
    assert anon.get("/api/health").json() == {"status": "ok"}
    assert anon.get("/api/agents").status_code == 401
    assert env.c.get("/api/agents").status_code == 200


def test_host_header_rebinding_blocked(env):
    r = TestClient(env.app).get("/api/health", headers={"host": "evil.example"})
    assert r.status_code == 403


def test_seed_agents_are_offline_and_not_admin(env):
    agents = env.c.get("/api/agents").json()
    assert {a["role"] for a in agents} >= {"ceo", "developer", "qa", "devops"}
    assert all(a["status"] == "offline" and a["permission_level"] < 4 for a in agents)


def test_system_endpoint_reports_real_data(env):
    d = env.c.get("/api/system").json()
    assert d["info"]["os"] and "git" in d["tools"] and 0 <= d["metrics"]["mem_percent"] <= 100 and "docker" in d


def test_custom_agent_creation_and_privilege_guard(env):
    ok = env.c.post("/api/agents", json={"name": "X", "role": "x", "department": "research", "id": "x1", "status": "working", "current_task": "fake"})
    assert ok.status_code == 201 and ok.json()["status"] == "offline" and ok.json()["current_task"] is None
    assert env.c.post("/api/agents", json={"name": "Y", "role": "y", "department": "research", "permission_level": 4}).status_code == 403


def test_no_public_status_mutator(env):
    assert env.c.post("/api/agents/developer/status", json={"status": "working"}).status_code in (404, 405)


def test_ws_requires_token_and_streams_status(env):
    h = {"origin": "http://localhost:5173"}
    with pytest.raises(Exception):
        with env.c.websocket_connect("/ws", headers={**h, "sec-websocket-protocol": "agent-space, token.bad"}) as ws:
            ws.receive_json()
    with env.c.websocket_connect("/ws", headers={**h, "sec-websocket-protocol": "agent-space, token." + env.svc.token}) as ws:
        assert ws.receive_json()["type"] == "snapshot"
        env.svc.registry.set_status("developer", "working", "unit-test task")
        while (ev := ws.receive_json())["type"] != "agent.status":
            pass
        assert ev["agent_id"] == "developer" and ev["payload"]["status"] == "working"


def test_ws_rejects_foreign_origin(env):
    with pytest.raises(Exception):
        with env.c.websocket_connect("/ws", headers={**{"origin": "http://evil.example"}, "sec-websocket-protocol": "agent-space, token." + env.svc.token}) as ws:
            ws.receive_json()


def test_token_persisted_with_private_mode(env):
    f = env.svc.home / "token"
    assert f.read_text() == env.svc.token
    assert owner_only(f), describe_access(f)
    assert Services(env.svc.home, db_url=f"sqlite:///{env.tmp}/t2.db").token == env.svc.token
