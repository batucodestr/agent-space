"""Item 2 of v1.5: one provider and model for several agents."""
from fake_llm import oa_text
from test_runtimes import agent, llm, setup_project, wait_task  # noqa: F401

from app import aiproviders


def bulk(env, **k):
    return env.c.put("/api/agents/ai/bulk", json=dict(dict(provider_id="openai", model="gpt-x"), **k))


def ready(env, llm, monkeypatch, **k):
    s = llm(**k)
    s.key = "sk-test-1234567890"
    monkeypatch.setitem(aiproviders.CATALOG["openai"], "base_url", s.url)
    assert env.c.put("/api/ai-providers/openai", json=dict(api_key="sk-test-1234567890")).status_code == 200
    return s


def test_all_agents_at_once(env, llm, monkeypatch):
    ready(env, llm, monkeypatch)
    r = bulk(env, temperature=0.3, max_tokens=900)
    assert r.status_code == 200, r.text
    n = len(env.c.get("/api/agents").json())
    assert r.json()["verified"] == n and r.json()["failed"] == 0 and len(r.json()["results"]) == n
    assert {(a["status"], a["model"], a["provider"]) for a in env.c.get("/api/agents").json()} == {("idle", "gpt-x", "openai")}
    c = env.c.get("/api/agents/qa/runtime").json()["config"]
    assert c["temperature"] == 0.3 and c["max_tokens"] == 900


def test_one_failure_does_not_stop_the_others_and_unselected_agents_are_untouched(env, llm, monkeypatch):
    ready(env, llm, monkeypatch)
    r = bulk(env, agent_ids=["developer", "ghost", "qa", "qa"]).json()
    assert [(x["agent_id"], x["verified"]) for x in r["results"]] == [("developer", True), ("ghost", False), ("qa", True)]
    assert "ajan yok" in r["results"][1]["error"] and agent(env, "designer")["provider"] == "unconfigured"


def test_a_working_agent_is_skipped_with_a_reason(env, llm, monkeypatch):
    s = ready(env, llm, monkeypatch, script=[oa_text("ok")], delay=1.0)
    pid = setup_project(env)
    bulk(env, agent_ids=["developer"])
    tid = env.c.post("/api/agents/developer/tasks", json=dict(prompt="x", project_id=pid)).json()["id"]
    r = {x["agent_id"]: x for x in bulk(env, agent_ids=["developer", "qa"], model="gpt-y").json()["results"]}
    assert r["qa"]["verified"] and not r["developer"]["saved"] and "çalışıyor" in r["developer"]["error"]
    assert wait_task(env, tid)["status"] == "done" and s.requests


def test_wrong_key_is_reported_per_agent(env, llm, monkeypatch):
    s = ready(env, llm, monkeypatch)
    s.key = "another"
    r = bulk(env, agent_ids=["developer", "qa"]).json()
    assert r["failed"] == 2 and all(x["saved"] and "401" in x["error"] for x in r["results"])


def test_no_key_and_empty_selection(env):
    r = bulk(env, agent_ids=["developer"]).json()
    assert "anahtarınızı ekleyin" in r["results"][0]["error"]
    assert bulk(env, agent_ids=[]).json() == dict(results=[], verified=0, failed=0)


def test_screens_learn_the_new_model_from_the_live_event(env, llm, monkeypatch):
    ready(env, llm, monkeypatch)
    seen, publish = [], env.svc.bus.publish
    monkeypatch.setattr(env.svc.bus, "publish", lambda e: (seen.append(e), publish(e))[1])
    assert bulk(env, agent_ids=["qa"]).json()["verified"] == 1
    last = [e for e in seen if e.type == "agent.status" and e.agent_id == "qa"][-1]
    assert (last.payload["provider"], last.payload["model"], last.payload["status"]) == ("openai", "gpt-x", "idle")
