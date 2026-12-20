"""Integrations: write-only secrets, real calls against a local fake service, agent tools gated by policy, approvals, incoming webhook,
and the office chat's one-step "register folder + assign + queue" flow."""
from pathlib import Path
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from conftest import grant
from fake_llm import oa_text, oa_tool
from test_runtimes import configure, llm, setup_project, wait_task  # noqa: F401


@pytest.fixture()
def hook_server():
    got = []

    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            got.append(dict(path=self.path, headers=dict(self.headers), body=json.loads(self.rfile.read(int(self.headers["Content-Length"])) or b"{}")))
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok": true}')

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield type("S", (), {"url": f"http://127.0.0.1:{srv.server_port}/hook", "got": got})
    srv.shutdown()


def test_catalog_and_secrets_are_write_only(env, hook_server):
    items = {i["id"]: i for i in env.c.get("/api/integrations").json()}
    assert {"slack", "github", "notion", "telegram", "tavily", "webhook", "incoming", "email", "jira", "linear"} <= set(items)
    assert not items["github"]["connected"]
    r = env.c.put("/api/integrations/webhook", json={"values": {"url": hook_server.url, "header": "X-Secret: s3cr3t-value"}})
    assert r.status_code == 200, r.text
    v = r.json()
    assert v["connected"] and v["policy"] == "ask" and "s3cr3t" not in r.text and hook_server.url not in r.text
    assert "s3cr3t" not in env.c.get("/api/integrations").text
    # cleartext http to a remote host is refused, required fields are enforced
    assert env.c.put("/api/integrations/slack", json={"values": {"webhook_url": "http://example.com/x"}}).status_code == 400
    assert env.c.put("/api/integrations/github", json={"values": {}}).status_code == 400


def test_real_test_call_hits_the_service(env, hook_server):
    env.c.put("/api/integrations/webhook", json={"values": {"url": hook_server.url, "header": "X-Secret: abc123"}})
    t = env.c.post("/api/integrations/webhook/test").json()
    assert t["verified"] and hook_server.got[0]["body"]["event"] == "agent_space.test" and hook_server.got[0]["headers"]["X-Secret"] == "abc123"
    env.c.put("/api/integrations/webhook", json={"values": {"url": "http://127.0.0.1:1/nothing"}})
    t = env.c.post("/api/integrations/webhook/test").json()
    assert not t["verified"] and t["last_error"]


def test_agent_tool_waits_for_approval_then_runs(env, llm, hook_server):
    pid = setup_project(env)
    env.c.put("/api/integrations/webhook", json={"values": {"url": hook_server.url}})
    s = llm(script=[oa_tool("webhook__send_event", {"event": "report.ready", "data": {"n": 1}}), oa_text("asked")])
    configure(env, s)
    t = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="send it")).json()
    t = wait_task(env, t["id"])
    assert t["status"] == "done" and not hook_server.got  # nothing sent without a human
    tools = [x["function"]["name"] for x in next(q["body"] for q in s.requests if "tools" in q["body"])["tools"]]
    assert "webhook__send_event" in tools
    pend = env.c.get("/api/inbox").json()["integrations"]
    assert len(pend) == 1 and pend[0]["action"] == "send_event"
    r = env.c.post(f"/api/integration-actions/{pend[0]['id']}/approve")
    assert r.status_code == 200, r.text
    r = r.json()
    assert r["status"] == "done" and hook_server.got[0]["body"]["event"] == "report.ready"
    msgs = env.c.get("/api/messages", params={"agent_id": "developer"}).json()
    assert any("approved" in m["text"] for m in msgs)


def test_policy_off_hides_tools_and_auto_runs(env, llm, hook_server):
    pid = setup_project(env)
    env.c.put("/api/integrations/webhook", json={"values": {"url": hook_server.url}, "policy": "off"})
    s = llm(script=[oa_text("a"), oa_tool("webhook__send_event", {"event": "x"}), oa_text("b")])
    configure(env, s)
    wait_task(env, env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="p")).json()["id"])
    assert "webhook__send_event" not in [x["function"]["name"] for x in [q["body"] for q in s.requests if "tools" in q["body"]][-1]["tools"]]
    env.c.put("/api/integrations/webhook", json={"values": {}, "policy": "auto"})
    wait_task(env, env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="p2")).json()["id"])
    assert hook_server.got and hook_server.got[0]["body"]["event"] == "x"


def test_incoming_hook_creates_orchestrator_task(env):
    grant(env, 2)
    pid = env.c.post("/api/projects", json={"path": str(env.root), "name": "proj"}).json()["id"]
    v = env.c.put("/api/integrations/incoming", json={"values": {"project_id": pid}}).json()
    assert v["hook_path"].startswith("/hooks/")
    assert env.c.post("/hooks/wrong-token", json={"text": "x"}).status_code == 404
    r = env.c.post(v["hook_path"], json={"text": "Rapor hazırla ve takıma dağıt"}, headers={"X-Agent-Space-Token": ""})
    assert r.status_code == 201, r.text
    assert r.json()["agent_id"] == "ceo"
    proj = env.c.get("/api/projects").json()[0]
    assert "ceo" in proj["agent_ids"] and len(proj["agent_ids"]) > 1  # the orchestrator got its team
    assert env.c.get(f"/api/tasks/{r.json()['task_id']}").json()["agent_id"] == "ceo"


def test_chat_names_a_folder_that_is_created_and_registered(env):
    grant(env, 2)
    text = "Ben deneme klasörü içine bir python ile basit hesap makinesi istiyorum"
    p = env.c.post("/api/dispatch/plan", json={"text": text, "mode": "orchestrator"}).json()
    assert p["ok"] and p["agent_id"] == "ceo" and p["folder"]["name"] == "deneme" and not p["folder"]["exists"]
    assert p["folder"]["path"] == str((env.root / "deneme").resolve())
    r = env.c.post("/api/dispatch/run", json={"text": text, "agent_id": p["agent_id"], "folder_path": p["folder"]["path"], "assign": p["assign"]})
    assert r.status_code == 201, r.text
    out = r.json()
    assert (env.root / "deneme").is_dir() and out["project"]["name"] == "deneme"
    assert set(out["project"]["agent_ids"]) == {"ceo", "developer"} and out["task"]["agent_id"] == "ceo"
    # second time: the folder exists and is a project, the plan selects it
    p2 = env.c.post("/api/dispatch/plan", json={"text": text, "mode": "orchestrator"}).json()
    assert p2["project_id"] == out["project"]["id"] and p2["assign"] == [] and p2["folder"] is None


def test_chat_finds_existing_nested_folder(env):
    grant(env, 1)
    (env.root / "isler" / "deneme").mkdir(parents=True)
    p = env.c.post("/api/dispatch/plan", json={"text": "deneme klasörüne bir python betiği yaz", "mode": "direct"}).json()
    assert p["agent_id"] == "developer" and p["folder"]["exists"] and Path(p["folder"]["path"]).parts[-2:] == ("isler", "deneme")
