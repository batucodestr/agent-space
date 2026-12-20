"""Keyless Claude account sign-in through the `ant` CLI (a fake CLI here; the real one is never touched by tests)."""
import stat
import sys

from fake_llm import an_text
from test_runtimes import llm, wait_task, setup_project  # noqa: F401

TOKEN = "sk-ant-oat01-FAKE-TOKEN-1234567890"


def fake_ant(tmp_path, signed_in=True):
    """A stand-in `ant` written in Python so it runs on every OS (a .cmd wrapper on Windows, a shebang elsewhere)."""
    script = tmp_path / "fake_ant.py"
    script.write_text(
        "import sys\n"
        "cmd = ' '.join(sys.argv[1:3])\n"
        "if cmd == 'auth print-credentials':\n"
        + (f"    print('{TOKEN}'); sys.exit(0)\n" if signed_in else "    print('not signed in', file=sys.stderr); sys.exit(1)\n") +
        "if cmd == 'auth status':\n    print('  (active) * Workspace    wrkspc_01X (Default)'); sys.exit(0)\n"
        "if cmd == 'auth login':\n    sys.exit(0)\n"
        "sys.exit(2)\n")
    if sys.platform == "win32":
        p = tmp_path / "ant.cmd"
        p.write_text(f'@"{sys.executable}" "{script}" %*\r\n')
    else:
        p = tmp_path / "ant"
        p.write_text(f"#!{sys.executable}\n" + script.read_text())
        p.chmod(p.stat().st_mode | stat.S_IEXEC)
    return str(p)


def use(monkeypatch, path, srv=None):
    from app import aiproviders, claude_signin
    monkeypatch.setattr(claude_signin, "ant_path", lambda: path)
    claude_signin.forget()
    if srv is not None:
        monkeypatch.setitem(aiproviders.CATALOG["claude_account"], "base_url", srv.url)
        monkeypatch.setattr("app.runtimes.check_base_url", lambda u: u)


def test_status_when_cli_missing(env):
    s = env.c.get("/api/claude-signin/status").json()
    assert s == {"installed": False, "signed_in": False, "workspace": None, "install": s["install"]} and "brew" in s["install"]
    assert env.c.post("/api/claude-signin/login").status_code == 409
    p = [x for x in env.c.get("/api/ai-providers").json() if x["id"] == "claude_account"][0]
    assert p["signin"] and not p["has_key"]
    assert env.c.put("/api/ai-providers/claude_account", json={"api_key": "sk-something-long"}).status_code == 400  # never takes a key


def test_signed_out_then_signed_in(env, tmp_path, monkeypatch):
    use(monkeypatch, fake_ant(tmp_path, signed_in=False))
    s = env.c.get("/api/claude-signin/status").json()
    assert s["installed"] and not s["signed_in"]
    assert env.c.post("/api/claude-signin/login").json() == {"started": True}
    use(monkeypatch, fake_ant(tmp_path, signed_in=True))
    s = env.c.get("/api/claude-signin/status").json()
    assert s["signed_in"] and s["workspace"] == "wrkspc_01X (Default)"
    assert TOKEN not in env.c.get("/api/ai-providers").text  # the token is never sent to the UI


def test_agent_runs_with_bearer_token_no_api_key(env, tmp_path, monkeypatch, llm):
    srv = llm(key=TOKEN, script=[an_text("merhaba")])
    use(monkeypatch, fake_ant(tmp_path), srv)
    t = env.c.post("/api/ai-providers/claude_account/test").json()
    assert t["verified"] and t["has_key"] and t["models"] == 1
    pid = setup_project(env)
    r = env.c.put("/api/agents/developer/ai", json=dict(provider_id="claude_account", model="m"))
    assert r.status_code == 200, r.text
    assert env.c.post("/api/agents/developer/runtime/check").json()["verified"]
    task = env.c.post("/api/tasks", json=dict(agent_id="developer", project_id=pid, prompt="selam")).json()
    done = wait_task(env, task["id"])
    assert done["status"] == "done" and done["result"] == "merhaba"
    sent = srv.requests[-1]["headers"]
    assert sent.get("Authorization") == f"Bearer {TOKEN}" and "x-api-key" not in {k.lower() for k in sent}


def test_bundled_ant_used_when_none_installed(tmp_path, monkeypatch):
    """The desktop package ships ant under <bundle>/ant/; it is used when the user has no ant of their own on PATH."""
    from app import claude_signin
    name = "ant.exe" if sys.platform == "win32" else "ant"
    (tmp_path / "ant").mkdir()
    (tmp_path / "ant" / name).write_text("x")
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    assert claude_signin.bundled_ant() == str(tmp_path / "ant" / name)
    monkeypatch.delattr(sys, "_MEIPASS")
    assert claude_signin.bundled_ant() is None
