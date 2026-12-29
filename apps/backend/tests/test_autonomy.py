"""Item 6 of v1.5: the two working modes, the guarded actions, and the whole chain chat -> task -> agent -> hand-off -> result."""
import json

import pytest
from conftest import grant
from fake_llm import oa_text, oa_tool
from test_recovery import queue, task
from test_runtimes import agent, configure, llm, setup_project, wait_task  # noqa: F401
from test_tasks_comms import assign, tasks, wait_for

from app.execution import classify, risks


def auto(env, **guards):
    r = env.c.put("/api/autonomy", json=dict(mode="auto", guards=guards or None))
    assert r.status_code == 200, r.text
    return r.json()


def test_default_is_ask_and_changes_are_audited_and_kept(env):
    d = env.c.get("/api/autonomy").json()
    assert d == dict(mode="ask", guards=dict(delete=True, publish=True, paid=True, system=True))
    v = auto(env, paid=False)
    assert v["mode"] == "auto" and v["guards"] == dict(delete=True, publish=True, paid=False, system=True)
    a = [x for x in env.c.get("/api/audit").json() if x["action"] == "autonomy.change"]
    assert len(a) == 1 and a[0]["actor"] == "user" and a[0]["detail"]["before"]["mode"] == "ask" and a[0]["detail"]["after"]["guards"]["paid"] is False
    assert any(e["type"] == "autonomy.changed" for e in env.c.get("/api/events").json())
    auto(env)  # nothing changed: no second line
    assert len([x for x in env.c.get("/api/audit").json() if x["action"] == "autonomy.change"]) == 1
    from app.autonomy import Autonomy
    assert Autonomy(env.svc).get() == v  # survives a restart
    assert env.c.put("/api/autonomy", json=dict(mode="yolo")).status_code == 422
    assert env.c.put("/api/autonomy", json=dict(mode="auto", guards=dict(credentials=False))).status_code == 400
    env.svc.autonomy.path.write_text("[broken")
    assert Autonomy(env.svc).get()["mode"] == "ask"  # unreadable settings fall back to the careful side


@pytest.mark.parametrize("cmd,kind", [
    ("rm -rf build", "delete"), ("git push origin main", "publish"), ("npm publish", "publish"), ("docker push me/app", "publish"), ("gh release create v1", "publish"),
    ("curl -X POST https://x.test -d @a", "publish"), ("aws ec2 run-instances", "paid"), ("brew install jq", "system"), ("sudo ls", "credentials"), ("cat .env", "credentials"),
    ("python -c 'import shutil; shutil.rmtree(\"x\")'", "delete"),
    # other spellings of the same thing
    ("/bin/rm -rf build", "delete"), ('bash -c "rm -rf build"', "delete"), ("ls | xargs rm", "delete"), ("git -C repo reset --hard", "delete"), ("git -c a.b=c clean -xfd", "delete"),
    ("git restore .", "delete"), ("git checkout -- a.py", "delete"), ("git checkout .", "delete"), ("git stash drop", "delete"), ("git push origin +main", "delete"),
    ("git -C repo push", "publish"), ("git --no-pager -C repo push", "publish"),
    ("cat ~/.agent-space/token", "credentials"),  # with it an agent could switch its own guards off
])
def test_risk_kinds(cmd, kind):
    assert kind in {k for _, k in risks(cmd, agent=True)}


def test_ordinary_commands_are_not_risky():
    for cmd in ("ls -la", "python main.py", "npm test", "git status", "git commit -m x", "curl https://example.com", "pytest -q", "mkdir out", "git checkout -b new", "git checkout main", "git -C repo status", "git log -p", "docker run --rm x", "echo farm x", "curl -fsSL https://example.com"):
        assert risks(cmd, agent=True) == [], cmd
    assert classify("git push origin main") == []  # a person typing it in the terminal is not asked, as before


SCRIPT = [oa_tool("write_file", {"path": "a.txt", "content": "new\n"}), oa_tool("run_command", {"command": "pkill nothing-has-this-name; echo ran"}, "c2"),
          oa_tool("run_command", {"command": "rm -f a.txt"}, "c3"), oa_text("done")]


def test_ask_mode_waits_exactly_as_before(env, llm):
    s = llm(script=list(SCRIPT))
    pid = setup_project(env)
    configure(env, s)
    t = wait_task(env, queue(env, pid))
    box = env.c.get("/api/inbox").json()
    assert t["status"] == "done" and len(box["commands"]) == 2 and len(box["changes"]) == 1 and (env.root / "a.txt").read_text() == "hello from a\n"


def test_auto_mode_works_through_but_guards_deletion(env, llm):
    s = llm(script=list(SCRIPT))
    pid = setup_project(env)
    configure(env, s)
    auto(env, system=False)
    t = wait_task(env, queue(env, pid))
    assert t["status"] == "done" and (env.root / "a.txt").read_text() == "new\n"
    box = env.c.get("/api/inbox").json()
    assert [c["command"] for c in box["commands"]] == ["rm -f a.txt"] and box["changes"] == []
    assert env.c.get("/api/changes?status=applied").json()[0]["actor"] == "agent:developer"  # still listed, with its diff
    assert "exec.auto_approved" in {x["action"] for x in env.c.get("/api/audit").json()}
    assert "saved at once" in str(s.requests[0]["body"]["tools"]).lower()


def test_guard_can_be_switched_off_but_credentials_always_ask(env, llm):
    s = llm(script=[oa_tool("run_command", {"command": "rm -f a.txt"}), oa_tool("run_command", {"command": "cat .env"}, "c2"), oa_text("done")])
    pid = setup_project(env)
    configure(env, s)
    auto(env, delete=False, system=False, publish=False, paid=False)
    wait_task(env, queue(env, pid))
    assert not (env.root / "a.txt").exists()
    assert [c["command"] for c in env.c.get("/api/inbox").json()["commands"]] == ["cat .env"]


def test_auto_mode_keeps_the_hard_limits(env, llm):
    s = llm(script=[oa_tool("write_file", {"path": "../outside.txt", "content": "x"}), oa_tool("write_file", {"path": ".env", "content": "x"}, "c2"),
                    oa_tool("write_file", {"path": "a.txt", "content": ""}, "c3"), oa_text("done")])
    pid = setup_project(env)
    configure(env, s)
    auto(env)
    t = wait_task(env, queue(env, pid))
    assert [x["ok"] for x in t["steps"]] == [False, False, True] and (env.root / ".env").read_text() == "SECRET=1" and not (env.tmp / "outside.txt").exists()
    assert (env.root / "a.txt").read_text() == "hello from a\n" and len(env.c.get("/api/inbox").json()["changes"]) == 1  # emptying a file = deleting it


def test_integration_writes_follow_the_publish_guard(env, monkeypatch):
    sent = []

    async def fake_run(iid, action, a, cfg, sec):
        sent.append((iid, action))
        return "ok"

    monkeypatch.setattr(env.svc.integrations, "run", fake_run)
    r = env.c.put("/api/integrations/ntfy", json=dict(values=dict(topic_url="https://ntfy.sh/demo-topic-1"), enabled=True, policy="ask"))
    assert r.status_code == 200, r.text
    call = lambda: env.c.portal.call(env.svc.integrations.agent_call, "ntfy__notify", dict(message="hi"), "agent:developer", None)  # noqa: E731
    call()
    auto(env)
    call()
    assert sent == [] and len(env.c.get("/api/inbox").json()["integrations"]) == 2
    auto(env, publish=False)
    call()
    assert sent == [("ntfy", "notify")]


def test_agent_learns_how_an_approved_command_ended(env, llm):
    s = llm(script=[oa_tool("run_command", {"command": "rm -v a.txt && echo cleaned"}), oa_text("waiting"), oa_text("saw it")])
    pid = setup_project(env)
    configure(env, s)
    wait_task(env, queue(env, pid))
    aid = env.c.get("/api/inbox").json()["commands"][0]["id"]
    assert env.c.post(f"/api/approvals/{aid}/approve").status_code == 200
    m = wait_for(lambda: [x for x in env.c.get("/api/messages?agent_id=developer").json() if "approved" in x["text"]])[0]
    assert "exit_code=0" in m["text"] and "cleaned" in m["text"]
    wait_task(env, queue(env, pid, "go on"))
    assert "cleaned" in s.requests[-1]["body"]["messages"][1]["content"]


def team(env, llm, boss_script, dev_script):
    boss, dev = llm(script=boss_script), llm(script=dev_script)
    pid = setup_project(env, agent="ceo", agent_level=1)
    assign(env, pid, ["ceo", "developer", "qa"])
    env.c.put("/api/agents/developer/permission", json={"level": 3})
    configure(env, boss, agent="ceo")
    configure(env, dev, agent="developer")
    return pid, boss, dev


def test_chat_in_auto_mode_runs_the_whole_chain_and_returns_one_result(env, llm):
    pid, boss, dev = team(env, llm,
                          [oa_tool("delegate_task", dict(agent_id="qa", prompt="Test it")), oa_tool("delegate_task", dict(agent_id="developer", prompt="Write calc.py", title="Kod"), "c2"),
                           oa_text("Dağıttım."), oa_text("Hepsi hazır: calc.py yazıldı.")],
                          [oa_tool("write_file", {"path": "calc.py", "content": "print(1+1)\n"}), oa_tool("run_command", {"command": "python3 calc.py || python calc.py"}, "c2"), oa_text("Yazdım, çıktı 2.")])
    auto(env)
    r = env.c.post("/api/dispatch/chat", json=dict(text="python ile hesap makinesi yaz", mode="orchestrator", project_id=pid)).json()
    root = r["task"]["id"]
    assert r["plan"]["agent_id"] == "ceo"
    final = wait_for(lambda: [t for t in tasks(env, parent_id=root) if t["created_by"] == "system" and t["status"] == "done"], 20)[0]
    assert final["result"] == "Hepsi hazır: calc.py yazıldı." and final["title"].startswith("Sonuç:")
    assert (env.root / "calc.py").read_text() == "print(1+1)\n" and env.c.get("/api/inbox").json() == dict(commands=[], changes=[], integrations=[])
    assert "no AI model configured" in task(env, root)["steps"][0]["output"]  # qa has no model: the orchestrator is told instead of waiting forever
    assert "CANNOT WORK" in boss.requests[0]["body"]["messages"][0]["content"]
    assert "Yazdım, çıktı 2." in boss.requests[-1]["body"]["messages"][1]["content"]
    assert len([t for t in tasks(env, parent_id=root)]) == 2 and {agent(env, a)["status"] for a in ("ceo", "developer")} == {"idle"}


def test_cancelling_the_last_open_subtask_still_brings_the_result(env, llm):
    pid, boss, dev = team(env, llm, [oa_tool("delegate_task", dict(agent_id="developer", prompt="x")), oa_text("Dağıttım."), oa_text("Geliştirici yapamadı.")], [])
    dev.status = 401  # the sub-task waits for a key that never comes
    auto(env)
    root = queue(env, pid, "yap", "ceo")
    sub = wait_for(lambda: [t for t in tasks(env, parent_id=root) if t["status"] == "queued" and t["error"]])[0]
    wait_for(lambda: task(env, root)["status"] == "done")
    assert env.c.post(f"/api/tasks/{sub['id']}/cancel").status_code == 200
    final = wait_for(lambda: [t for t in tasks(env, parent_id=root) if t["created_by"] == "system" and t["status"] == "done"])[0]
    assert final["result"] == "Geliştirici yapamadı." and "cancelled" in boss.requests[-1]["body"]["messages"][1]["content"]


def test_chat_in_ask_mode_only_plans(env, llm):
    pid, boss, dev = team(env, llm, [oa_tool("delegate_task", dict(agent_id="developer", prompt="x")), oa_text("ok")], [oa_text("bitti")])
    r = env.c.post("/api/dispatch/chat", json=dict(text="python ile hesap makinesi yaz", mode="orchestrator")).json()
    assert r["task"] is None and r["plan"]["ok"] and tasks(env) == []
    p = r["plan"]
    root = env.c.post("/api/dispatch/run", json=dict(text=p["text"], agent_id=p["agent_id"], project_id=p["project_id"], assign=p["assign"])).json()["task"]["id"]
    sub = wait_for(lambda: [t for t in tasks(env, parent_id=root) if t["status"] == "done"])
    assert sub[0]["result"] == "bitti" and len(tasks(env)) == 2  # no follow-up work the user did not ask for


def test_chat_in_auto_mode_creates_the_named_folder_and_assigns_the_team(env, llm):
    s = llm(script=[oa_text("tamam")])
    grant(env, 3)
    configure(env, s, agent="ceo")
    auto(env)
    r = env.c.post("/api/dispatch/chat", json=dict(text="deneme klasörüne python ile hesap makinesi yaz", mode="orchestrator")).json()
    assert r["task"], r
    assert (env.root / "deneme").is_dir() and wait_task(env, r["task"]["id"])["status"] in ("done", "queued")
    proj = env.c.get("/api/projects").json()[0]
    assert "ceo" in proj["agent_ids"] and "developer" in proj["agent_ids"]


def test_chat_in_auto_mode_still_asks_when_a_project_is_missing(env):
    auto(env)
    r = env.c.post("/api/dispatch/chat", json=dict(text="python ile hesap makinesi yaz")).json()
    assert r["task"] is None and r["plan"]["reason"] == "no_project"


def test_settings_file_holds_only_the_settings(env):
    auto(env)
    assert set(json.loads(env.svc.autonomy.path.read_text())) == {"mode", "guards"}
