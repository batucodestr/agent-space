import time

from conftest import grant
from fake_llm import oa_text, oa_tool
from test_runtimes import agent, configure, llm, setup_project, wait_task  # noqa: F401


def assign(env, pid, ids):
    assert env.c.put(f"/api/projects/{pid}/agents", json={"agent_ids": ids}).status_code == 200


def wait_for(fn, timeout=10):
    end = time.time() + timeout
    while time.time() < end:
        v = fn()
        if v:
            return v
        time.sleep(0.05)
    raise AssertionError("condition not reached")


def tasks(env, **q):
    return env.c.get("/api/tasks", params=q).json()


def test_queue_runs_in_order_and_cancel_queued(env, llm):
    s = llm(script=[oa_text("one"), oa_text("two")], delay=0.4)
    pid = setup_project(env)
    configure(env, s)
    t1 = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="first")).json()
    t2 = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="second", title="Second one")).json()
    t3 = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="third")).json()
    assert env.c.get(f"/api/tasks/{t1['id']}").json()["status"] == "running" and t2["status"] == "queued" and t2["title"] == "Second one"
    assert env.c.post(f"/api/tasks/{t3['id']}/cancel").json()["status"] == "cancelled"
    wait_for(lambda: env.c.get(f"/api/tasks/{t2['id']}").json()["status"] == "done")
    assert env.c.get(f"/api/tasks/{t1['id']}").json()["result"] == "one" and env.c.get(f"/api/tasks/{t2['id']}").json()["result"] == "two"
    assert env.c.get(f"/api/tasks/{t3['id']}").json()["status"] == "cancelled" and len(s.requests) == 2
    assert agent(env, "developer")["status"] == "idle"


def test_queue_waits_for_verified_runtime_then_starts(env, llm):
    s = llm(script=[oa_text("late start")])
    pid = setup_project(env)
    configure(env, s, verify=False)
    t = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="wait for me")).json()
    assert t["status"] == "queued" and agent(env, "developer")["status"] == "offline"
    env.c.post("/api/agents/developer/runtime/check")
    assert wait_task(env, t["id"])["result"] == "late start"


def test_failed_task_does_not_start_the_rest_of_the_queue(env, llm):
    s = llm(status=500)
    pid = setup_project(env)
    configure(env, s)
    a = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="a")).json()
    b = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="b")).json()
    assert wait_task(env, a["id"])["status"] == "failed"
    time.sleep(0.3)
    assert env.c.get(f"/api/tasks/{b['id']}").json()["status"] == "queued" and agent(env, "developer")["status"] == "blocked"


def test_manager_delegates_to_assigned_agent_and_messages_flow(env, llm):
    # one scripted model per agent: a shared script made this test order-dependent (the child could consume the manager's reply)
    s = llm(script=[oa_tool("delegate_task", {"agent_id": "developer", "prompt": "Implement the thing", "title": "Implement"}), oa_text("Delegated.")])
    s_dev = llm(script=[oa_tool("read_messages", {}), oa_tool("send_message", {"to": "project_manager", "text": "Starting now"}, "c2"), oa_text("Dev done")])
    pid = setup_project(env, agent="project_manager", agent_level=1)
    assign(env, pid, ["project_manager", "developer"])
    configure(env, s, agent="project_manager")
    configure(env, s_dev, agent="developer")
    root = env.c.post("/api/agents/project_manager/tasks", json=dict(prompt="Plan and delegate", project_id=pid)).json()
    assert wait_task(env, root["id"])["status"] == "done"
    child = wait_for(lambda: [t for t in tasks(env, parent_id=root["id"])][0])
    assert child["agent_id"] == "developer" and child["created_by"] == "agent:project_manager" and child["title"] == "Implement"
    done = wait_task(env, child["id"])
    assert done["status"] == "done" and done["result"] == "Dev done"
    # the developer really saw the delegation message in its task prompt and via read_messages
    dev_first = [r for r in s_dev.requests if "Implement the thing" in str(r["body"]["messages"][1])][0]
    assert "I delegated a task to you" in dev_first["body"]["messages"][1]["content"]
    msgs = env.c.get("/api/messages").json()
    assert {(m["sender"], m["recipient"]) for m in msgs} == {("project_manager", "developer"), ("developer", "project_manager")}
    ev = [e for e in env.c.get("/api/events?limit=500").json() if e["type"] == "agent.message"]
    assert {(e["payload"]["from"], e["payload"]["to"]) for e in ev} == {("project_manager", "developer"), ("developer", "project_manager")}
    assert [m for m in env.c.get("/api/messages?agent_id=developer").json() if m["read"] is False and m["recipient"] == "developer"] == []


def test_non_manager_has_no_delegate_tool_and_limits_hold(env, llm):
    s = llm(script=[oa_tool("delegate_task", {"agent_id": "qa", "prompt": "x"}), oa_tool("send_message", {"to": "qa", "text": "hi"}, "c2"), oa_text("ok")])
    pid = setup_project(env)
    configure(env, s)
    done = wait_task(env, env.c.post("/api/agents/developer/tasks", json=dict(prompt="try", project_id=pid)).json()["id"])
    assert "not permitted" in done["steps"][0]["output"]
    assert "AccessDenied" in done["steps"][1]["output"] and "assigned to this project" in done["steps"][1]["output"]  # qa is not in the project
    # limits
    assign(env, pid, ["developer", "project_manager", "qa"])
    r = env.svc.runner
    root = r.queue("developer", "root", pid)
    t = root
    for _ in range(3):
        t = r.delegate("project_manager", "qa", "deeper", pid, None, t["id"])
    import pytest
    with pytest.raises(ValueError, match="depth"):
        r.delegate("project_manager", "qa", "too deep", pid, None, t["id"])
    for _ in range(4):  # the depth chain above already created the root's first child
        r.delegate("project_manager", "qa", "sibling", pid, None, root["id"])
    with pytest.raises(ValueError, match="at most 5"):
        r.delegate("project_manager", "qa", "sixth", pid, None, root["id"])
    with pytest.raises(ValueError):
        r.delegate("qa", "qa", "self", pid, None, None)


def test_user_messages_agents_and_validation(env):
    assert env.c.post("/api/messages", json=dict(to="developer", text="Please review PR 4")).status_code == 201
    assert env.c.post("/api/messages", json=dict(to="nobody", text="x")).status_code == 400
    assert env.c.post("/api/messages", json=dict(to="developer", text="  ")).status_code == 400
    assert env.svc.comms.inbox("developer")[0]["text"] == "Please review PR 4"
    assert env.svc.comms.inbox("developer") == []  # marked read
    ev = [e for e in env.c.get("/api/events").json() if e["type"] == "agent.message"][-1]
    assert ev["payload"]["from"] is None and ev["payload"]["to"] == "developer"


def test_inbox_aggregates_waiting_decisions(env, llm):
    s = llm(script=[oa_tool("run_command", {"command": "rm -rf a.txt"}), oa_tool("write_file", {"path": "a.txt", "content": "z"}, "c2"), oa_text("ok")])
    pid = setup_project(env)
    configure(env, s)
    wait_task(env, env.c.post("/api/agents/developer/tasks", json=dict(prompt="go", project_id=pid)).json()["id"])
    box = env.c.get("/api/inbox").json()
    assert len(box["commands"]) == 1 and box["commands"][0]["actor"] == "agent:developer" and len(box["changes"]) == 1


def test_task_progress_events(env, llm):
    s = llm(script=[oa_tool("list_dir", {"path": "."}), oa_text("ok")])
    pid = setup_project(env)
    configure(env, s)
    t = wait_task(env, env.c.post("/api/agents/developer/tasks", json=dict(prompt="go", project_id=pid)).json()["id"])
    prog = [e for e in env.c.get("/api/events?limit=500").json() if e["type"] == "task.progress" and e["payload"]["task_id"] == t["id"]]
    assert prog and prog[-1]["payload"]["steps"] == 1
