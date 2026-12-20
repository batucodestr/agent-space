"""BYOK providers. Uses the scripted local FakeLLM server in place of the real provider APIs: no real key or network is involved."""
import pytest
from conftest import grant
from fake_llm import FakeLLM, oa_text
from test_runtimes import llm, setup_project  # noqa: F401

from app import aiproviders


@pytest.fixture()
def fake(env, llm, monkeypatch):
    srv = llm(key="sk-user-secret-1234")
    monkeypatch.setitem(aiproviders.CATALOG["openai"], "base_url", srv.url)
    monkeypatch.setitem(aiproviders.CATALOG["gemini"], "base_url", srv.url)
    monkeypatch.setattr("app.runtimes.check_base_url", lambda u: u)
    return srv


def test_no_key_by_default_and_nothing_usable(env):
    r = env.c.get("/api/ai-providers").json()
    assert [p["id"] for p in r] == ["openai", "gemini", "anthropic", "openrouter", "claude_account"]
    assert all(not p["has_key"] and not p["verified"] for p in r)
    assert env.c.post("/api/ai-providers/openai/test").status_code == 200  # no key: reports the error, does not crash
    assert env.c.get("/api/ai-providers/openai/models").status_code == 502  # no key: refuses, never falls back to another key
    assert env.c.put("/api/agents/developer/ai", json=dict(provider_id="openai", model="m")).status_code == 409


def test_key_is_masked_encrypted_and_never_returned(env, fake):
    r = env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234")).json()
    assert r["has_key"] and r["masked_key"].endswith("1234") and "secret" not in str(r)
    assert "sk-user-secret-1234" not in env.c.get("/api/ai-providers").text
    # not in the database file, not in the audit log
    raw = (env.svc.home / "agentspace.db")
    for f in [raw, env.tmp / "t.db"]:
        if f.exists():
            assert b"sk-user-secret-1234" not in f.read_bytes()
    assert "sk-user-secret-1234" not in env.c.get("/api/audit").text if env.c.get("/api/audit").status_code == 200 else True
    assert env.c.put("/api/ai-providers/openai", json=dict(api_key="has space in it")).status_code in (400, 422)
    assert env.c.put("/api/ai-providers/nope", json=dict(api_key="sk-abcdefgh")).status_code == 404


def test_real_test_call_and_dynamic_models(env, fake):
    env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-wrong-key-0000"))
    t = env.c.post("/api/ai-providers/openai/test").json()
    assert not t["verified"] and "reddetti" in t["last_error"]
    env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234"))
    t = env.c.post("/api/ai-providers/openai/test").json()
    assert t["verified"] and t["last_error"] is None and t["models"] == 1
    assert env.c.get("/api/ai-providers/openai/models").json() == [{"id": "m", "name": "m"}]
    assert env.c.put("/api/ai-providers/openai", json=dict(default_model="m")).json()["default_model"] == "m"
    # a new key must be tested again
    assert env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234")).json()["verified"] is False


def test_agent_runs_through_user_key_with_temperature_and_usage(env, fake):
    pid = setup_project(env)
    env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234"))
    r = env.c.put("/api/agents/developer/ai", json=dict(provider_id="openai", model="m", temperature=0.3, system_instructions="Kısa yaz."))
    assert r.status_code == 200, r.text
    assert r.json()["config"]["provider_ref"] == "openai" and r.json()["has_secret"] is False  # the key is NOT copied into the agent
    assert env.c.post("/api/agents/developer/runtime/check").json()["verified"] is True
    resp = oa_text("tamam")
    resp["usage"] = {"prompt_tokens": 11, "completion_tokens": 5}
    fake.script = [resp]
    t = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="merhaba")).json()
    for _ in range(100):
        t = env.c.get(f"/api/tasks/{t['id']}").json()
        if t["status"] not in ("queued", "running"):
            break
        import time; time.sleep(0.1)
    assert t["status"] == "done", t
    req = fake.requests[-1]
    assert req["headers"]["Authorization"] == "Bearer sk-user-secret-1234" and req["body"]["temperature"] == 0.3
    assert "Kısa yaz." in req["body"]["messages"][0]["content"]
    assert t["usage"] == dict(provider="openai", model="m", input_tokens=11, output_tokens=5, cost_usd=None)


def test_deleting_key_clears_agents_and_blocks_runs(env, fake):
    pid = setup_project(env)
    env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234"))
    env.c.put("/api/agents/developer/ai", json=dict(provider_id="openai", model="m"))
    env.c.post("/api/agents/developer/runtime/check")
    d = env.c.delete("/api/ai-providers/openai").json()
    assert d == dict(ok=True, agents_cleared=1)
    assert env.c.get("/api/ai-providers").json()[0]["has_key"] is False
    assert env.c.get("/api/agents/developer/runtime").json()["provider"] is None
    assert [a for a in env.c.get("/api/agents").json() if a["id"] == "developer"][0]["status"] == "offline"
    n = len(fake.requests)
    t = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="x")).json()
    import time; time.sleep(0.5)
    assert env.c.get(f"/api/tasks/{t['id']}").json()["status"] == "queued"  # waits; never runs and never reaches any provider
    assert len(fake.requests) == n
    assert env.c.post("/api/agents/developer/runtime/check").json()["verified"] is False


def test_key_removed_behind_the_back_blocks_before_start(env, fake):
    pid = setup_project(env)
    env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234"))
    env.c.put("/api/agents/developer/ai", json=dict(provider_id="openai", model="m"))
    env.c.post("/api/agents/developer/runtime/check")
    from app.db import AIProviderRow
    from sqlalchemy.orm import Session
    with Session(env.svc.engine) as s:
        s.get(AIProviderRow, "openai").secret_id = None
        s.commit()
    r = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="x"))
    assert r.status_code == 409 and "API anahtarı yok" in r.text


def test_different_agents_different_providers(env, fake):
    env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234"))
    env.c.put("/api/ai-providers/gemini", json=dict(api_key="sk-user-secret-1234"))
    env.c.put("/api/agents/developer/ai", json=dict(provider_id="openai", model="a"))
    env.c.put("/api/agents/researcher/ai", json=dict(provider_id="gemini", model="b"))
    assert env.c.get("/api/agents/developer/runtime").json()["config"]["provider_ref"] == "openai"
    assert env.c.get("/api/agents/researcher/runtime").json()["config"]["provider_ref"] == "gemini"
    assert env.c.delete("/api/ai-providers/gemini").json()["agents_cleared"] == 1
    assert env.c.get("/api/agents/developer/runtime").json()["provider"] == "openai_compat"


def test_validation(env, fake):
    env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-user-secret-1234"))
    assert env.c.put("/api/agents/developer/ai", json=dict(provider_id="openai", model="m", temperature=5)).status_code in (400, 422)
    assert env.c.put("/api/agents/developer/ai", json=dict(provider_id="bogus", model="m")).status_code in (400, 422)
    assert env.c.put("/api/agents/developer/ai", json=dict(provider_id="openai", model=" ")).status_code in (400, 422)
