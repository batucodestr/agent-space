"""Item 8 of v1.5: agents must not stay blocked because of a passing problem, and must recover without saving the model again."""
import time

import pytest
from conftest import db_url_of
from fake_llm import oa_text, oa_tool
from test_runtimes import agent, configure, llm, setup_project, statuses, wait_task  # noqa: F401
from test_tasks_comms import wait_for

from app import runtimes as rt
from app.failures import classify


def queue(env, pid, prompt="x", aid="developer"):
    r = env.c.post("/api/tasks", json=dict(agent_id=aid, project_id=pid, prompt=prompt))
    assert r.status_code == 201, r.text
    return r.json()["id"]


def task(env, tid):
    return env.c.get(f"/api/tasks/{tid}").json()


@pytest.mark.parametrize("status,body,kind", [
    (503, "The model is overloaded due to high demand", "transient"), (429, "Rate limit reached", "transient"), (529, "overloaded_error", "transient"), (500, "", "transient"),
    (429, "You exceeded your current quota, please check your plan and billing details. Please retry in 20s", "transient"),  # Gemini's per-minute limit
    (429, '{"error":{"code":"insufficient_quota"}}', "credit"), (400, "Your credit balance is too low to access the Anthropic API", "credit"), (402, "", "credit"),
    (401, "", "auth"), (403, "", "auth"), (400, "API key not valid. Please pass a valid API key.", "auth"),
    (404, "", "model"), (400, "foo/bar is not a valid model ID", "model"), (400, "The model `x` does not exist", "model"),
    (400, "messages: too long", "request"), (403, "Your input was flagged by moderation", "request"),
])
def test_classify(status, body, kind):
    assert classify(status, body) == kind


@pytest.mark.parametrize("provider", ["openai_compat", "anthropic"])
def test_503_is_retried_and_the_task_succeeds(env, llm, provider):
    from fake_llm import an_text
    s = llm(script=[oa_text("made it") if provider == "openai_compat" else an_text("made it")], fail_first=[503, 429])
    pid = setup_project(env)
    configure(env, s, provider=provider)
    t = wait_task(env, queue(env, pid))
    assert t["status"] == "done" and t["result"] == "made it" and len(s.requests) == 3
    assert "blocked" not in statuses(env, "developer") and agent(env, "developer")["status"] == "idle"
    retries = [e["payload"]["retry"] for e in env.c.get("/api/events?limit=500").json() if e["type"] == "task.progress" and e["payload"].get("retry")]
    assert len(retries) == 2  # the user can see that it is waiting, not stuck


def test_lasting_outage_requeues_the_task_and_never_blocks_the_agent(env, llm, monkeypatch):
    monkeypatch.setattr(rt, "REQUEUE_DELAYS", (0.3, 0.3))
    s = llm(status=503, script=[oa_text("after the outage")])
    pid = setup_project(env)
    configure(env, s)
    tid = queue(env, pid)
    t = wait_for(lambda: (x := task(env, tid))["status"] == "queued" and x["error"] and x)
    assert "HTTP 503" in t["error"] and agent(env, "developer")["status"] == "idle" and len(s.requests) == 3
    s.status = 200
    wait_for(lambda: task(env, tid)["status"] == "done")
    assert task(env, tid)["result"] == "after the outage" and task(env, tid)["error"] is None
    assert "blocked" not in statuses(env, "developer")


def test_outage_that_outlasts_every_round_fails_the_task_but_not_the_agent(env, llm, monkeypatch):
    monkeypatch.setattr(rt, "REQUEUE_DELAYS", (0.05,))
    s = llm(status=500)
    pid = setup_project(env)
    configure(env, s)
    tid = queue(env, pid)
    wait_for(lambda: task(env, tid)["status"] == "failed")
    assert "HTTP 500" in task(env, tid)["error"] and len(s.requests) == 6 and agent(env, "developer")["status"] == "idle"


def test_transient_failure_after_real_work_is_not_repeated(env, llm):
    """Steps already ran (a command, a message...): running the task again from the start could do them twice."""
    s = llm(script=[oa_tool("run_command", {"command": "echo once"})])
    pid = setup_project(env)
    configure(env, s)
    s.script.append(lambda body: setattr(s, "status", 503) or oa_tool("list_dir", {"path": "."}, "c2"))
    t = wait_task(env, queue(env, pid))
    assert t["status"] == "failed" and len(t["steps"]) == 2 and agent(env, "developer")["status"] == "idle"
    assert len(env.c.get("/api/runs").json()) == 1


@pytest.mark.parametrize("status,error,kind", [(401, "bad key", "auth"), (400, "Your credit balance is too low", "credit"), (404, "model not found", "model")])
def test_permanent_error_blocks_with_a_reason_and_keeps_the_task(env, llm, status, error, kind):
    s = llm(script=[oa_text("one"), oa_text("two")])
    pid = setup_project(env)
    configure(env, s)
    s.status, s.error, s.delay = status, error, 0.4  # both are queued before the first answer
    a, b = queue(env, pid, "a"), queue(env, pid, "b")
    wait_for(lambda: agent(env, "developer")["status"] == "blocked")
    v = agent(env, "developer")
    assert v["block_kind"] == kind and error in v["block_reason"] and len(s.requests) == 1  # no pointless retries
    assert [task(env, x)["status"] for x in (a, b)] == ["queued", "queued"]  # nothing is lost
    ev = [e for e in env.c.get("/api/events?limit=500").json() if e["type"] == "agent.status"][-1]
    assert ev["payload"]["block_kind"] == kind
    # one click, without saving the model again: both queued tasks then run by themselves
    s.status = 200
    r = env.c.post("/api/agents/developer/unblock")
    assert r.status_code == 200 and r.json()["agent"]["status"] in ("idle", "working") and r.json()["agent"]["block_reason"] is None
    wait_for(lambda: task(env, b)["status"] == "done")
    assert task(env, a)["result"] == "one" and task(env, b)["result"] == "two"


def test_unblock_reports_that_the_problem_is_still_there(env, llm):
    s = llm()
    pid = setup_project(env)
    configure(env, s)
    s.key = "rotated"
    queue(env, pid)
    wait_for(lambda: agent(env, "developer")["status"] == "blocked")
    r = env.c.post("/api/agents/developer/unblock").json()
    assert r["agent"]["status"] == "blocked" and r["agent"]["block_kind"] == "auth"
    assert env.c.post("/api/agents/nobody/unblock").status_code == 404
    assert env.c.post("/api/agents/qa/unblock").status_code == 409  # nothing configured: there is nothing to retry


def test_blocked_agent_recovers_by_itself(env, llm):
    s = llm(script=[oa_text("recovered")])
    pid = setup_project(env)
    configure(env, s)
    s.key = "expired"
    tid = queue(env, pid)
    wait_for(lambda: agent(env, "developer")["status"] == "blocked")
    env.svc.runner.block["developer"]["next"] = 0  # the back-off has passed
    env.c.portal.call(env.svc.runner.recover)
    assert agent(env, "developer")["status"] == "blocked"  # still wrong: stays blocked
    s.key = "sk-test"
    env.svc.runner.block["developer"]["next"] = 0
    env.c.portal.call(env.svc.runner.recover)
    wait_for(lambda: task(env, tid)["status"] == "done")


def test_automatic_looks_get_rarer_when_the_free_check_cannot_see_the_problem(env, llm):
    """Without credit the model list still answers: the agent must not be opened and blocked again every 30 seconds."""
    s = llm(status=402, script=[oa_text("paid")])
    pid = setup_project(env)
    configure(env, s)
    tid = queue(env, pid)
    pauses = []
    for n in range(1, 4):
        wait_for(lambda: agent(env, "developer")["status"] == "blocked" and len(s.requests) == n)
        pauses.append(round(env.svc.runner.block["developer"]["next"] - time.time(), -1))
        env.svc.runner.block["developer"]["next"] = 0
        env.c.portal.call(env.svc.runner.recover)
    assert pauses == [30, 60, 300]
    wait_for(lambda: agent(env, "developer")["status"] == "blocked" and len(s.requests) == 4)
    s.status = 200
    env.c.post("/api/agents/developer/unblock")
    wait_for(lambda: task(env, tid)["status"] == "done")
    assert "developer" not in env.svc.runner._tries  # it works again: start from the short pauses next time


def test_new_task_gives_a_blocked_agent_another_try(env, llm):
    s = llm(script=[oa_text("one"), oa_text("two")])
    pid = setup_project(env)
    configure(env, s)
    s.status = 402
    a = queue(env, pid)
    wait_for(lambda: agent(env, "developer")["status"] == "blocked")
    s.status = 200  # credit was added
    b = queue(env, pid)
    wait_for(lambda: task(env, b)["status"] == "done")
    assert task(env, a)["status"] == "done"


def test_verified_agents_come_back_after_a_restart_and_resume_their_queue(env, llm):
    from fastapi.testclient import TestClient
    from app.core import Services
    from app.main import create_app
    s = llm(script=[oa_text("resumed")])
    pid = setup_project(env)
    configure(env, s)
    s.status = 402
    tid = queue(env, pid)
    wait_for(lambda: agent(env, "developer")["status"] == "blocked")
    s.status = 200
    configure(env, s, agent="qa", verify=False)  # saved but never verified: must not come online by itself
    svc2 = Services(env.svc.home, db_url=db_url_of(env.svc))
    with TestClient(create_app(svc2, extra_hosts={"testserver"}), headers={"X-Agent-Space-Token": svc2.token}) as c2:
        wait_for(lambda: c2.get(f"/api/tasks/{tid}").json()["status"] == "done")
        st = {a["id"]: a["status"] for a in c2.get("/api/agents").json()}
        assert st["developer"] == "idle" and st["qa"] == "offline"


def test_network_blip_during_a_check_does_not_take_a_working_agent_offline(env, llm):
    s = llm()
    configure(env, s)
    s.get_status = 503
    v = env.c.post("/api/agents/developer/runtime/check").json()
    assert v["verified"] is True and "503" in v["last_error"] and agent(env, "developer")["status"] == "idle"


def test_failing_tasks_do_not_block_until_three_in_a_row(env, llm, monkeypatch):
    monkeypatch.setattr(rt, "MAX_STEPS", 1)
    s = llm(script=[oa_tool("list_dir", {"path": "."}, f"c{i}") for i in range(4)], delay=0.3)
    pid = setup_project(env)
    configure(env, s)
    ids = [queue(env, pid, str(i)) for i in range(4)]
    wait_for(lambda: agent(env, "developer")["status"] == "blocked")
    assert [task(env, i)["status"] for i in ids] == ["failed", "failed", "failed", "queued"]  # a broken setup cannot burn the whole queue
    assert agent(env, "developer")["block_kind"] == "repeated"


def test_retry_a_failed_task(env, llm, monkeypatch):
    monkeypatch.setattr(rt, "MAX_STEPS", 1)
    s = llm(script=[oa_tool("list_dir", {"path": "."}), oa_text("second time lucky")])
    pid = setup_project(env)
    configure(env, s)
    t = wait_task(env, queue(env, pid, "do it"))
    assert t["status"] == "failed"
    n = env.c.post(f"/api/tasks/{t['id']}/retry").json()
    assert n["id"] != t["id"] and wait_task(env, n["id"])["result"] == "second time lucky"
    assert env.c.post(f"/api/tasks/{n['id']}/retry").status_code == 409  # it is done
    assert env.c.post("/api/tasks/nope/retry").status_code == 404


def test_parameters_a_model_refuses_are_dropped_instead_of_blocking(env, llm):
    s = llm(script=[oa_text("ok")])
    pid = setup_project(env)
    configure(env, s)
    from sqlalchemy.orm import Session
    from app.db import AgentRuntimeRow
    with Session(env.svc.engine) as ses:
        r = ses.get(AgentRuntimeRow, "developer")
        r.config = {**r.config, "max_tokens": 50, "temperature": 0.2}
        ses.commit()
    s.fail_first, s.error = [400, 400], "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens'. 'temperature' does not support 0.2"
    t = wait_task(env, queue(env, pid))
    assert t["status"] == "done", t
    assert s.requests[-1]["body"]["max_completion_tokens"] == 50 and "max_tokens" not in s.requests[-1]["body"] and "temperature" not in s.requests[-1]["body"]
