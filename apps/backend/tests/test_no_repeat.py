"""Item 1 of v1.5: nothing may open or start twice."""
import importlib.util
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parents[1] / "app"
LAUNCHER = Path(__file__).resolve().parents[3] / "packaging" / "launcher.py"


@pytest.fixture
def launcher(tmp_path, monkeypatch):
    spec = importlib.util.spec_from_file_location("as_launcher", LAUNCHER)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    monkeypatch.setenv("AGENT_SPACE_HOME", str(tmp_path))
    m.opened = []
    monkeypatch.setattr(m.webbrowser, "open", lambda url: m.opened.append(url))
    return m


def test_every_program_is_started_without_a_console_window():
    """On Windows each console program the windowless app starts would open its own window."""
    calls = 0
    for f in APP.glob("*.py"):
        src = f.read_text(encoding="utf-8")
        for m in re.finditer(r"(subprocess\.(run|Popen|call|check_output)|create_subprocess_(exec|shell))\(", src):
            depth, i = 1, m.end()
            while depth:
                depth += {"(": 1, ")": -1}.get(src[i], 0)
                i += 1
            assert "**NO_WINDOW" in src[m.start():i], f"{f.name}: {src[m.start():m.start() + 80]}"
            calls += 1
    assert calls >= 10


def test_only_one_copy_gets_the_port(launcher):
    a = launcher.claim_port(18791)
    try:
        assert a is not None and launcher.claim_port(18791) is None
    finally:
        a.close()
    b = launcher.claim_port(18791)
    assert b is not None
    b.close()


def test_repeated_starts_open_one_tab(launcher, tmp_path):
    (tmp_path / "token").write_text("t" * 30)
    assert launcher.open_ui(1) is True
    assert launcher.open_ui(1) is False and len(launcher.opened) == 1
    old = time.time() - 60
    os.utime(tmp_path / "desktop.opened", (old, old))
    assert launcher.open_ui(1) is True and len(launcher.opened) == 2  # the user comes back later: a tab is what they want


def test_a_restart_right_after_a_quit_shows_the_page_again(launcher, tmp_path, monkeypatch):
    (tmp_path / "desktop.opened").touch()  # the copy that was just closed had opened it
    monkeypatch.setenv("AGENT_SPACE_PORT", "18793")
    monkeypatch.setenv("AGENT_SPACE_STATIC", str(tmp_path / "missing"))
    monkeypatch.setenv("AGENT_SPACE_RENDER", "x")  # main() sets it; without this it would leak into later tests
    monkeypatch.setenv("AGENT_SPACE_DESKTOP", "")
    monkeypatch.setattr(launcher, "fail", lambda msg: sys.exit(1))  # stops main() before it loads the backend
    with pytest.raises(SystemExit):
        launcher.main()
    assert launcher.open_ui(1) is True


def test_a_second_copy_never_loads_the_backend(launcher, monkeypatch):
    s = launcher.claim_port(18792)
    monkeypatch.setenv("AGENT_SPACE_PORT", "18792")
    monkeypatch.setattr(launcher, "wait_running", lambda port, seconds=20: True)
    monkeypatch.setenv("AGENT_SPACE_STATIC", "x")
    monkeypatch.setenv("AGENT_SPACE_RENDER", "x")
    monkeypatch.setenv("AGENT_SPACE_DESKTOP", "")  # main() sets it: put it back afterwards
    try:
        monkeypatch.setitem(sys.modules, "uvicorn", None)  # importing it would raise
        launcher.main()
    finally:
        s.close()
    assert len(launcher.opened) == 1


def test_repeated_sign_in_clicks_start_one_login(monkeypatch):
    from app import claude_signin
    started = []

    class P:
        def __init__(self, *a, **k):
            started.append(a)

        def poll(self):
            return None

        def terminate(self):
            started.append("stopped")

    monkeypatch.setattr(claude_signin, "ant_path", lambda: "/x/ant")
    monkeypatch.setattr(claude_signin.subprocess, "Popen", P)
    monkeypatch.setitem(claude_signin._login, "proc", None)
    claude_signin.start_login()
    claude_signin.start_login()
    assert len(started) == 1
    claude_signin._login["ts"] -= 60
    claude_signin.start_login()
    assert started[1] == "stopped" and len(started) == 3


def test_tool_versions_are_not_looked_up_on_every_page_load(monkeypatch):
    from app import system
    n = []
    monkeypatch.setattr(system, "_tools", {"ts": 0.0, "found": {}})
    monkeypatch.setattr(system.shutil, "which", lambda c: "/bin/" + c)
    monkeypatch.setattr(system.subprocess, "run", lambda *a, **k: n.append(a) or subprocess.CompletedProcess(a, 0, "1.0", ""))
    system.detect_tools()
    first = len(n)
    system.detect_tools()
    assert first == len(system.TOOLS) and len(n) == first


def test_a_proposed_edit_is_an_approval_and_nothing_announces_file_changes(env, monkeypatch):
    from test_runtimes import setup_project
    setup_project(env)
    env.c.put("/api/agents/developer/permission", json={"level": 3})
    seen, publish = [], env.svc.bus.publish
    monkeypatch.setattr(env.svc.bus, "publish", lambda e: (seen.append(e), publish(e))[1])
    r = env.svc.files.write_file(str(env.root / "a.txt"), "x", actor="agent:developer")
    assert r["status"] == "pending"
    assert env.c.post(f"/api/changes/{r['change_id']}/reject").status_code == 200
    assert env.svc.files.write_file(str(env.root / "b.txt"), "y")["status"] == "applied"
    ours = [(e.type, e.agent_id, e.payload["change_id"]) for e in seen if "change_id" in e.payload]
    assert ours == [("approval.requested", "developer", r["change_id"]), ("approval.resolved", "developer", r["change_id"])]
    assert not [e for e in seen if e.type.startswith("file.")]


def test_live_connection_works_on_any_port_but_not_from_another_site(env):
    from starlette.websockets import WebSocketDisconnect
    protos = ["agent-space", f"token.{env.svc.token}"]
    with env.c.websocket_connect("/ws", subprotocols=protos, headers={"origin": "http://127.0.0.1:9123", "host": "127.0.0.1:9123"}) as ws:
        assert ws.receive_json()["type"] == "snapshot"
    for origin, host in (("https://evil.example", "127.0.0.1:9123"), ("http://127.0.0.1:1", "127.0.0.1:9123")):
        with pytest.raises(WebSocketDisconnect):
            with env.c.websocket_connect("/ws", subprotocols=protos, headers={"origin": origin, "host": host}) as ws:
                ws.receive_json()
