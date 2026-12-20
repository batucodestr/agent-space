import os
import stat
import sys
import time

import pytest
from conftest import db_url_of
from conftest import git, grant
from fake_llm import FakeLLM, an_text, an_tool, oa_text, oa_tool


@pytest.fixture()
def llm():
    made = []

    def make(**kw):
        s = FakeLLM(**kw)
        made.append(s)
        return s

    yield make
    for s in made:
        s.stop()


def setup_project(env, level=3, agent="developer", agent_level=3):
    grant(env, level)
    (env.root / "a.txt").write_text("hello from a\n")
    (env.root / ".env").write_text("SECRET=1")
    pid = env.c.post("/api/projects", json={"path": str(env.root), "name": "proj"}).json()["id"]
    env.c.put(f"/api/projects/{pid}/agents", json={"agent_ids": [agent]})
    if agent_level:
        env.c.put(f"/api/agents/{agent}/permission", json={"level": agent_level})
    return pid


def configure(env, llm_server, agent="developer", provider="openai_compat", key="sk-test", verify=True):
    r = env.c.put(f"/api/agents/{agent}/runtime", json=dict(provider=provider, model="m", base_url=llm_server.url, api_key=key))
    assert r.status_code == 200, r.text
    if verify:
        return env.c.post(f"/api/agents/{agent}/runtime/check").json()
    return r.json()


def wait_task(env, tid, timeout=10):
    end = time.time() + timeout
    while time.time() < end:
        t = env.c.get(f"/api/tasks/{tid}").json()
        if t["status"] != "running":
            return t
        time.sleep(0.05)
    raise AssertionError("task did not finish")


def statuses(env, agent):
    return [e["payload"]["status"] for e in reversed(env.c.get("/api/events?limit=500").json()) if e["type"] == "agent.status" and e["agent_id"] == agent]


def agent(env, aid):
    return [a for a in env.c.get("/api/agents").json() if a["id"] == aid][0]


def test_runtime_secret_never_returned_and_cleartext_http_refused(env, llm):
    s = llm()
    v = configure(env, s, verify=False)
    assert v["has_secret"] is True and "sk-test" not in str(v) and "sk-test" not in env.c.get("/api/agents/developer/runtime").text
    bad = env.c.put("/api/agents/developer/runtime", json=dict(provider="openai_compat", model="m", base_url="http://example.com/v1", api_key="k"))
    assert bad.status_code == 400 and "https" in bad.json()["detail"]
    assert env.c.put("/api/agents/developer/runtime", json=dict(provider="nope", model="m")).status_code == 400


def test_agent_stays_offline_until_runtime_verified_and_bad_key_fails(env, llm):
    s = llm(key="right")
    configure(env, s, key="wrong", verify=False)
    v = env.c.post("/api/agents/developer/runtime/check").json()
    assert v["verified"] is False and "rejected" in v["last_error"] and agent(env, "developer")["status"] == "offline"
    configure(env, s, key="right")
    assert agent(env, "developer")["status"] == "idle" and agent(env, "developer")["provider"] == "openai_compat"


def test_task_preconditions(env, llm):
    s = llm()
    pid = setup_project(env)
    r = env.c.post("/api/agents/developer/tasks", json={"prompt": "x", "project_id": pid})
    assert r.status_code == 409 and "runtime" in r.json()["detail"]  # offline
    configure(env, s)
    configure(env, s, agent="qa")
    assert env.c.post("/api/agents/qa/tasks", json={"prompt": "x", "project_id": pid}).status_code == 403  # verified, but not assigned to the project
    env.c.put(f"/api/projects/{pid}/agents", json={"agent_ids": ["developer", "qa"]})
    env.c.put("/api/agents/researcher/permission", json={"level": 1})
    assert env.c.post("/api/agents/researcher/tasks", json={"prompt": "x", "project_id": pid}).status_code == 403
    env.c.put(f"/api/projects/{pid}/agents", json={"agent_ids": ["developer", "researcher"]})
    assert env.c.post("/api/agents/researcher/tasks", json={"prompt": "x", "project_id": pid}).status_code == 409  # assigned but no runtime


def test_openai_tool_loop_real_permissions_and_status_flow(env, llm):
    s = llm(script=[oa_tool("list_dir", {"path": "."}), oa_tool("read_file", {"path": "a.txt"}, "c2"),
                    oa_tool("write_file", {"path": "a.txt", "content": "changed\n"}, "c3"),
                    oa_tool("run_command", {"command": "echo ran-by-agent"}, "c4"), oa_text("All done.")])
    pid = setup_project(env)
    configure(env, s)
    t = env.c.post("/api/agents/developer/tasks", json={"prompt": "inspect and fix a.txt", "project_id": pid}).json()
    assert agent(env, "developer")["status"] == "working"
    done = wait_task(env, t["id"])
    assert done["status"] == "done" and done["result"] == "All done."
    assert [x["tool"] for x in done["steps"]] == ["list_dir", "read_file", "write_file", "run_command"] and all(x["ok"] for x in done["steps"])
    # real effects: the edit is only a proposal, the command really ran
    assert (env.root / "a.txt").read_text() == "hello from a\n"
    pend = env.c.get("/api/changes?status=pending").json()
    assert len(pend) == 1 and pend[0]["actor"] == "agent:developer"
    assert any(r["command"] == "echo ran-by-agent" and r["exit_code"] == 0 for r in env.c.get("/api/runs").json())
    # the model really received tool output, with auth, and the tool schemas
    r2 = s.requests[1]["body"]["messages"]
    assert any(m.get("role") == "tool" and "a.txt" in m["content"] for m in r2)
    assert any(m.get("role") == "tool" and "hello from a" in m["content"] for m in s.requests[2]["body"]["messages"])
    assert s.requests[0]["headers"]["Authorization"] == "Bearer sk-test"
    assert {x["function"]["name"] for x in s.requests[0]["body"]["tools"]} == {"list_dir", "read_file", "search_files", "write_file", "run_command", "git_status", "send_message", "read_messages"}
    assert statuses(env, "developer")[-2:] == ["working", "idle"] and agent(env, "developer")["current_task"] is None
    types = [e["type"] for e in env.c.get("/api/events?limit=500").json()]
    assert {"task.created", "tool.executed", "task.completed"} <= set(types)
    assert "agent:developer" in [a["actor"] for a in env.c.get("/api/audit").json()]


def test_denials_are_fed_back_to_the_model_not_bypassed(env, llm):
    s = llm(script=[oa_tool("read_file", {"path": ".env"}), oa_tool("read_file", {"path": "../outside"}, "c2"),
                    oa_tool("run_command", {"command": "rm -rf a.txt"}, "c3"), oa_text("ok")])
    pid = setup_project(env)
    configure(env, s)
    done = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "try bad things", "project_id": pid}).json()["id"])
    assert done["status"] == "done"
    assert [x["ok"] for x in done["steps"]][:2] == [False, False] and "AccessDenied" in done["steps"][0]["output"]
    assert "SECRET" not in str(s.requests[1]["body"])
    assert "waiting for human approval" in done["steps"][2]["output"] and (env.root / "a.txt").exists()
    assert len(env.c.get("/api/approvals?status=pending").json()) == 1


def test_low_level_agent_gets_fewer_tools_and_cannot_call_hidden_ones(env, llm):
    s = llm(script=[oa_tool("run_command", {"command": "echo hi"}), oa_tool("write_file", {"path": "a.txt", "content": "x"}, "c2"), oa_text("fine")])
    pid = setup_project(env, agent_level=1)
    configure(env, s)
    done = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "go", "project_id": pid}).json()["id"])
    names = {x["function"]["name"] for x in s.requests[0]["body"]["tools"]}
    assert names == {"list_dir", "read_file", "search_files", "git_status", "send_message", "read_messages"}  # no delegate_task: developer is not a manager
    assert [x["ok"] for x in done["steps"]] == [False, False] and "not permitted" in done["steps"][0]["output"]
    assert env.c.get("/api/runs").json() == []


def test_agent_level_cannot_be_set_to_4(env):
    assert env.c.put("/api/agents/developer/permission", json={"level": 4}).status_code == 400
    assert env.c.put("/api/agents/developer/permission", json={"level": 3}).status_code == 200


def test_anthropic_protocol(env, llm):
    s = llm(script=[an_tool("read_file", {"path": "a.txt"}), an_tool("read_file", {"path": ".env"}, "tu2"), an_text("Report.")])
    pid = setup_project(env)
    configure(env, s, provider="anthropic")
    done = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "read it", "project_id": pid}).json()["id"])
    assert done["status"] == "done" and done["result"] == "Report."
    h = s.requests[0]
    assert h["path"] == "/v1/messages" and h["headers"]["x-api-key"] == "sk-test" and h["headers"]["anthropic-version"] == "2023-06-01"
    assert h["body"]["tools"][0]["input_schema"]["type"] == "object" and "tools" in h["body"] and h["body"]["system"]
    tr = s.requests[1]["body"]["messages"][-1]["content"][0]
    assert tr["type"] == "tool_result" and tr["tool_use_id"] == "tu1" and "hello from a" in tr["content"]
    tr2 = s.requests[2]["body"]["messages"][-1]["content"][0]
    assert tr2["is_error"] is True


def test_provider_failure_marks_task_failed_and_agent_blocked(env, llm):
    s = llm()
    pid = setup_project(env)
    configure(env, s)
    s.status = 500
    t = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "x", "project_id": pid}).json()["id"])
    assert t["status"] == "failed" and "HTTP 500" in t["error"]
    a = agent(env, "developer")
    assert a["status"] == "blocked" and "HTTP 500" in a["current_task"]


def test_cancel_running_task(env, llm):
    s = llm(script=[oa_text("late")], delay=3)
    pid = setup_project(env)
    configure(env, s)
    tid = env.c.post("/api/agents/developer/tasks", json={"prompt": "slow", "project_id": pid}).json()["id"]
    assert env.c.post("/api/agents/developer/tasks", json={"prompt": "again", "project_id": pid}).status_code == 409  # busy
    assert env.c.post(f"/api/tasks/{tid}/cancel").json()["status"] == "cancelled"
    assert agent(env, "developer")["status"] == "idle"


def test_step_limit_stops_runaway_loop(env, llm, monkeypatch):
    import app.runtimes as rt
    monkeypatch.setattr(rt, "MAX_STEPS", 3)
    s = llm(script=[oa_tool("list_dir", {"path": "."}, f"c{i}") for i in range(5)])
    pid = setup_project(env)
    configure(env, s)
    t = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "loop", "project_id": pid}).json()["id"])
    assert t["status"] == "failed" and "3 steps" in t["error"]


def make_cli(tmp, body):
    """A stand-in CLI agent written in Python (runs the same on every OS); on Windows behind a .cmd wrapper."""
    p = tmp / "fakecli.py"
    p.write_text(f"#!{sys.executable}\nimport os, sys\n" + body)
    p.chmod(p.stat().st_mode | stat.S_IEXEC)
    if os.name == "nt":
        w = tmp / "fakecli.cmd"
        w.write_text(f'@"{sys.executable}" "%~dp0fakecli.py" %*\r\n')
        return str(w)
    return str(p)


def test_cli_adapter_runs_in_project_dir_with_clean_env(env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "leak-me")
    monkeypatch.setenv("PASSTHRU_OK", "yes")
    cli = make_cli(env.tmp, 'open("cli_ran.txt", "w").write(os.getcwd() + "\\nkey=[%s] pass=[%s]\\n" % (os.environ.get("OPENAI_API_KEY", ""), os.environ.get("PASSTHRU_OK", "")))\nprint(("task: " + (sys.argv[1] if len(sys.argv) > 1 else sys.stdin.read()))[:60])\n')
    pid = setup_project(env)
    r = env.c.put("/api/agents/developer/runtime", json=dict(provider="cli", argv=[cli], env_passthrough=["PASSTHRU_OK"]))
    assert r.status_code == 200
    assert env.c.post("/api/agents/developer/runtime/check").json()["verified"] is True
    done = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "do it", "project_id": pid}).json()["id"])
    assert done["status"] == "done" and "task:" in done["result"]
    out = (env.root / "cli_ran.txt").read_text()
    assert str(env.root) in out and "key=[]" in out and "pass=[yes]" in out
    # a task text full of shell metacharacters reaches the CLI as text and runs nothing (cmd.exe batch re-parsing on Windows)
    evil = 'x" & echo pwned > pwned.txt & "'
    done = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": evil, "project_id": pid}).json()["id"])
    assert done["status"] == "done" and not (env.root / "pwned.txt").exists() and not (env.tmp / "pwned.txt").exists()


def test_cli_adapter_needs_execute_level_and_reports_failures(env):
    cli = make_cli(env.tmp, "print('boom'); sys.exit(3)\n")
    pid = setup_project(env, agent_level=2)
    env.c.put("/api/agents/developer/runtime", json=dict(provider="cli", argv=[cli]))
    env.c.post("/api/agents/developer/runtime/check")
    t = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "x", "project_id": pid}).json()["id"])
    assert t["status"] == "failed" and "level" in t["error"].lower()
    env.c.put("/api/agents/developer/permission", json={"level": 3})
    env.c.put("/api/agents/developer/runtime", json=dict(provider="cli", argv=[cli]))
    env.c.post("/api/agents/developer/runtime/check")
    t = wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "x", "project_id": pid}).json()["id"])
    assert t["status"] == "failed" and "exited with 3" in t["error"] and "boom" in t["error"]


def test_cli_missing_binary_fails_check_and_bad_config_refused(env):
    env.c.put("/api/agents/developer/runtime", json=dict(provider="cli", argv=["definitely-not-installed-xyz"]))
    v = env.c.post("/api/agents/developer/runtime/check").json()
    assert v["verified"] is False and "not installed" in v["last_error"] and agent(env, "developer")["status"] == "offline"
    assert env.c.put("/api/agents/developer/runtime", json=dict(provider="cli", argv=[])).status_code == 400
    assert env.c.put("/api/agents/developer/runtime", json=dict(provider="cli", argv=["x"], env_passthrough=["MY_SSH_AUTH"])).status_code == 400
    assert env.c.get("/api/runtimes").json()["cli_presets"]["claude_code"]["installed"] in (True, False)


def test_restart_marks_running_tasks_failed_and_restores_runtime_labels(env, llm):
    from sqlalchemy.orm import Session
    from app.core import Services
    from app.db import TaskRow
    s = llm(script=[oa_text("x")], delay=0.1)
    configure(env, s)
    with Session(env.svc.engine) as ses:
        ses.add(TaskRow(id="stale", agent_id="developer", prompt="p", status="running", steps=[], created=time.time()))
        ses.commit()
    svc2 = Services(env.svc.home, db_url=db_url_of(env.svc))
    assert svc2.runner.get("stale")["status"] == "failed" and "restart" in svc2.runner.get("stale")["error"]
    a = svc2.registry.get("developer")
    assert a.provider == "openai_compat" and a.status == "offline"  # honest: must be re-verified after restart


def test_events_for_the_office_are_emitted_for_agent_runs(env, llm):
    """Phase 6 contract: the office animates from these events, so they must carry agent_id / server_id / approval ids."""
    s = llm(script=[oa_tool("run_command", {"command": "echo hi"}), oa_tool("run_command", {"command": "rm -rf a.txt"}, "c2"), oa_text("done")])
    pid = setup_project(env)
    configure(env, s)
    wait_task(env, env.c.post("/api/agents/developer/tasks", json={"prompt": "go", "project_id": pid}).json()["id"])
    evs = list(reversed(env.c.get("/api/events?limit=500").json()))
    starts = [e for e in evs if e["type"] == "terminal.output" and e["payload"]["line"] is None and not e["payload"]["done"]]
    assert starts and starts[0]["agent_id"] == "developer" and starts[0]["payload"]["server_id"] is None
    assert [e["payload"]["tool"] for e in evs if e["type"] == "tool.executed"] == ["run_command", "run_command"]
    req = [e for e in evs if e["type"] == "approval.requested"]
    assert len(req) == 1 and req[0]["agent_id"] == "developer" and req[0]["payload"]["approval_id"]
    aid = req[0]["payload"]["approval_id"]
    env.c.post(f"/api/approvals/{aid}/reject")
    assert any(e["type"] == "approval.resolved" and e["payload"]["approval_id"] == aid for e in env.c.get("/api/events?limit=500").json())
