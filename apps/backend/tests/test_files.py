import os

from conftest import grant
from pathlib import Path


def test_outside_roots_denied_until_granted(env):
    (env.root / "a.txt").write_text("hi")
    assert env.c.get("/api/fs/read", params={"path": str(env.root / "a.txt")}).status_code == 403
    grant(env, 1)
    r = env.c.get("/api/fs/read", params={"path": str(env.root / "a.txt")})
    assert r.status_code == 200 and r.json()["content"] == "hi"


def test_refuses_root_and_home_and_level4(env):
    assert env.c.post("/api/roots", json={"path": Path(env.root).anchor, "level": 1}).status_code == 403
    assert env.c.post("/api/roots", json={"path": os.path.expanduser("~"), "level": 1}).status_code == 403
    assert env.c.post("/api/roots", json={"path": str(env.root), "level": 4}).status_code == 400


def test_traversal_and_symlink_escape_blocked(env):
    grant(env, 2)
    outside = env.tmp / "outside.txt"
    outside.write_text("secret")
    os.symlink(outside, env.root / "link.txt")
    assert env.c.get("/api/fs/read", params={"path": str(env.root / "link.txt")}).status_code == 403
    assert env.c.get("/api/fs/read", params={"path": str(env.root / ".." / "outside.txt")}).status_code == 403
    assert env.c.put("/api/fs/write", json={"path": str(env.root / "link.txt"), "content": "x"}).status_code == 403
    assert outside.read_text() == "secret"


def test_sensitive_files_blocked_but_templates_allowed(env):
    grant(env, 2)
    (env.root / ".env").write_text("K=1")
    (env.root / ".env.example").write_text("K=")
    (env.root / ".ssh").mkdir()
    (env.root / ".ssh" / "config").write_text("x")
    assert env.c.get("/api/fs/read", params={"path": str(env.root / ".env")}).status_code == 403
    assert env.c.get("/api/fs/read", params={"path": str(env.root / ".env.example")}).status_code == 200
    assert env.c.get("/api/fs/read", params={"path": str(env.root / ".ssh" / "config")}).status_code == 403
    names = {e["name"]: e for e in env.c.get("/api/fs/list", params={"path": str(env.root)}).json()}
    assert names[".env"]["blocked"] and names[".env"]["size"] is None


def test_write_needs_level2_and_tracks_diff_and_conflict(env):
    f = env.root / "a.txt"
    f.write_text("one\n")
    grant(env, 1)
    assert env.c.put("/api/fs/write", json={"path": str(f), "content": "x"}).status_code == 403
    grant(env, 2)
    cur = env.c.get("/api/fs/read", params={"path": str(f)}).json()
    w = env.c.put("/api/fs/write", json={"path": str(f), "content": "two\n", "expected_sha": cur["sha"]})
    assert w.status_code == 200 and w.json()["status"] == "applied" and "+two" in w.json()["diff"] and f.read_text() == "two\n"
    stale = env.c.put("/api/fs/write", json={"path": str(f), "content": "three\n", "expected_sha": cur["sha"]})
    assert stale.status_code == 409 and f.read_text() == "two\n"
    assert any(c["status"] == "applied" for c in env.c.get("/api/changes").json())


def test_cannot_write_into_dot_git(env):
    grant(env, 2)
    (env.root / ".git").mkdir()
    assert env.c.put("/api/fs/write", json={"path": str(env.root / ".git" / "config"), "content": "x"}).status_code == 403


def test_binary_and_search(env):
    grant(env, 1)
    (env.root / "b.bin").write_bytes(b"\0\1\2")
    (env.root / "n.py").write_text("def hello():\n    return 1\n")
    assert env.c.get("/api/fs/read", params={"path": str(env.root / "b.bin")}).json()["binary"] is True
    hits = env.c.get("/api/fs/search", params={"path": str(env.root), "q": "hello", "content": True}).json()
    assert hits and hits[0]["line"] == 1


def test_agent_edits_are_pending_until_human_accepts_and_need_assignment(env):
    from app.core import AccessDenied
    import pytest
    grant(env, 2)
    f = env.root / "code.py"
    f.write_text("a = 1\n")
    proj = env.c.post("/api/projects", json={"path": str(env.root)}).json()
    with pytest.raises(AccessDenied):  # developer (level 2) is not assigned to the project
        env.svc.files.write_file(str(f), "a = 2\n", actor="agent:developer")
    env.c.put(f"/api/projects/{proj['id']}/agents", json={"agent_ids": ["developer"]})
    with pytest.raises(AccessDenied):  # qa is still unassigned
        env.svc.files.read_file(str(f), actor="agent:qa")
    r = env.svc.files.write_file(str(f), "a = 2\n", actor="agent:developer")
    assert r["status"] == "pending" and f.read_text() == "a = 1\n"
    acc = env.c.post(f"/api/changes/{r['change_id']}/accept")
    assert acc.status_code == 200 and f.read_text() == "a = 2\n"
    r2 = env.svc.files.write_file(str(f), "a = 3\n", actor="agent:developer")
    assert env.c.post(f"/api/changes/{r2['change_id']}/reject").json()["status"] == "rejected" and f.read_text() == "a = 2\n"
    with pytest.raises(AccessDenied):  # researcher has level 1: cannot write even if assigned
        env.c.put(f"/api/projects/{proj['id']}/agents", json={"agent_ids": ["developer", "researcher"]})
        env.svc.files.write_file(str(f), "x", actor="agent:researcher")


def test_stale_agent_change_cannot_be_accepted(env):
    grant(env, 2)
    f = env.root / "c.txt"
    f.write_text("1")
    p = env.c.post("/api/projects", json={"path": str(env.root)}).json()
    env.c.put(f"/api/projects/{p['id']}/agents", json={"agent_ids": ["developer"]})
    r = env.svc.files.write_file(str(f), "2", actor="agent:developer")
    f.write_text("human edit")
    assert env.c.post(f"/api/changes/{r['change_id']}/accept").status_code == 409 and f.read_text() == "human edit"


def test_audit_records_actions(env):
    grant(env, 1)
    (env.root / "x").write_text("1")
    env.c.get("/api/fs/read", params={"path": str(env.root / "x")})
    actions = [a["action"] for a in env.c.get("/api/audit").json()]
    assert "fs.read" in actions and "root.grant" in actions


def test_crlf_file_round_trips_without_false_conflict(env):
    # regression: read hashed the raw bytes, write hashed newline-translated text -> every CRLF file looked "changed"
    f = env.root / "win.txt"
    f.write_bytes(b"one\r\ntwo\r\n")
    grant(env, 2)
    cur = env.c.get("/api/fs/read", params={"path": str(f)}).json()
    w = env.c.put("/api/fs/write", json={"path": str(f), "content": cur["content"] + "three\r\n", "expected_sha": cur["sha"]})
    assert w.status_code == 200, w.text
    assert f.read_bytes() == b"one\r\ntwo\r\nthree\r\n"  # written exactly as reviewed, no newline translation
