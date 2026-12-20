import os
import sqlite3

import pytest
from conftest import add_server, git, grant, remote_root, wait_run
from app.oshelp import describe_access, owner_only

# The test SSH server serves this machine's own filesystem and runs commands with its shell. On Windows that is NTFS
# and cmd.exe, which a real VPS never is: remote paths are POSIX by design (remote.py uses posixpath).
REMOTE_IS_POSIX = pytest.mark.skipif(os.name == "nt", reason="test SSH server would serve Windows paths; real servers are POSIX")


@pytest.mark.skipif(bool(os.environ.get("TEST_DATABASE_URL")), reason="reads the SQLite file directly")
def test_secrets_encrypted_and_never_returned(env, sshd):
    sid = add_server(env, sshd, trust=False)
    body = env.c.get(f"/api/servers/{sid}").text + env.c.get("/api/servers").text
    assert sshd.PASSWORD not in body and "password" not in env.c.get(f"/api/servers/{sid}").json()
    db = sqlite3.connect(str(env.tmp / "t.db"))
    blob = " ".join(str(r) for t in ("secrets", "servers", "audit_log") for r in db.execute(f"select * from {t}"))
    assert sshd.PASSWORD not in blob
    assert owner_only(env.svc.home / "secret.key"), describe_access(env.svc.home / "secret.key")
    assert env.svc.secrets.get(env.c.get(f"/api/servers/{sid}").json() and env.svc.remote.get(sid) and
                               __import__("sqlalchemy.orm", fromlist=["Session"]).Session(env.svc.engine).get(__import__("app.db", fromlist=["ServerRow"]).ServerRow, sid).secret_id)["password"] == sshd.PASSWORD


def test_root_login_and_bad_input_refused(env, sshd):
    base = dict(name="x", host="127.0.0.1", port=sshd.port, auth_type="password", password="p")
    assert env.c.post("/api/servers", json={**base, "username": "root"}).status_code == 400
    assert env.c.post("/api/servers", json={**base, "username": "u", "host": "a b;rm"}).status_code == 400
    assert env.c.post("/api/servers", json={**base, "username": "u", "max_level": 4}).status_code == 400
    assert env.c.post("/api/servers", json={**base, "username": "u", "auth_type": "key"}).status_code == 400


def test_host_key_must_be_trusted_and_changes_refused(env, sshd):
    sid = add_server(env, sshd, trust=False)
    r = env.c.post(f"/api/servers/{sid}/check")
    assert r.status_code == 428 and r.json()["fingerprint"] == sshd.fp
    assert env.c.post(f"/api/servers/{sid}/trust", json={"fingerprint": "SHA256:wrong"}).status_code == 400
    assert env.c.post(f"/api/servers/{sid}/trust", json={"fingerprint": sshd.fp}).status_code == 200
    assert env.c.post(f"/api/servers/{sid}/check").status_code == 200
    # a different key shows up for the same host -> refuse
    from sqlalchemy.orm import Session
    from app.db import ServerRow
    with Session(env.svc.engine) as s:
        s.get(ServerRow, sid).pinned_fp = "SHA256:" + "A" * 43
        s.commit()
    env.svc.remote._conns.clear()
    r = env.c.post(f"/api/servers/{sid}/check")
    assert r.status_code == 409 and r.json()["code"] == "host_key_changed"


@REMOTE_IS_POSIX
def test_check_reports_real_metrics_and_status(env, sshd):
    sid = add_server(env, sshd)
    s = env.c.post(f"/api/servers/{sid}/check").json()
    assert s["status"] == "online" and s["info"]["hostname"] and s["info"]["cpu_count"] >= 1
    assert 0 <= s["info"]["mem_percent"] <= 100 and 0 <= s["info"]["disk_percent"] <= 100 and s["info"]["cpu_basis"] == "loadavg"
    row = [x for x in env.c.get("/api/servers").json() if x["id"] == sid][0]
    assert row["status"] == "online" and row["terminal_sessions"] == 0


def test_wrong_password_is_502_not_401(env, sshd):
    sid = add_server(env, sshd, password="nope")
    r = env.c.post(f"/api/servers/{sid}/check")
    assert r.status_code == 502 and "authentication" in r.json()["detail"]
    assert [x for x in env.c.get("/api/servers").json() if x["id"] == sid][0]["status"] == "error"


def test_unreachable_server_marked_offline(env, sshd):
    sid = add_server(env, sshd)
    sshd.stop()
    env.svc.remote._conns.clear()
    import time; time.sleep(0.3)
    assert env.c.post(f"/api/servers/{sid}/check").status_code == 502


def test_key_auth_via_path_and_pasted_key(env, sshd):
    a = add_server(env, sshd, auth="key", name="k1", key_path=str(sshd.key_file))
    b = add_server(env, sshd, auth="key", name="k2", private_key=sshd.client_key_pem)
    assert env.c.post(f"/api/servers/{a}/check").json()["status"] == "online"
    assert env.c.post(f"/api/servers/{b}/check").json()["status"] == "online"
    assert "BEGIN" not in env.c.get(f"/api/servers/{b}").text


@REMOTE_IS_POSIX
def test_remote_paths_confined_by_roots_levels_and_server_cap(env, sshd):
    sid = add_server(env, sshd, max_level=1)
    work = env.root
    (work / "a.txt").write_text("hello")
    assert env.c.get(f"/api/servers/{sid}/fs/read", params={"path": str(work / "a.txt")}).status_code == 403  # no root yet
    assert env.c.post(f"/api/servers/{sid}/roots", json={"path": "/", "level": 1}).status_code == 403
    assert env.c.post(f"/api/servers/{sid}/roots", json={"path": "/home/tester", "level": 1}).status_code == 403
    remote_root(env, sid, work, level=3)
    ok = env.c.get(f"/api/servers/{sid}/fs/read", params={"path": str(work / "a.txt")})
    assert ok.status_code == 200 and ok.json()["content"] == "hello"
    w = env.c.put(f"/api/servers/{sid}/fs/write", json={"path": str(work / "a.txt"), "content": "x"})
    assert w.status_code == 403 and "server cap 1" in w.json()["detail"]  # server cap wins over root level
    env.c.put(f"/api/servers/{sid}", json={"max_level": 2})
    assert env.c.put(f"/api/servers/{sid}/fs/write", json={"path": str(work / "a.txt"), "content": "x"}).status_code == 200
    assert env.c.get(f"/api/servers/{sid}/fs/read", params={"path": str(work / ".." / "x")}).status_code == 400
    assert env.c.get(f"/api/servers/{sid}/fs/read", params={"path": "/etc/passwd"}).status_code == 403


@REMOTE_IS_POSIX
def test_remote_symlink_escape_and_secrets_blocked(env, sshd):
    sid = add_server(env, sshd)
    work = env.root
    outside = env.tmp / "outside.txt"
    outside.write_text("secret")
    os.symlink(outside, work / "link")
    (work / ".env").write_text("K=1")
    (work / ".ssh").mkdir()
    (work / ".ssh" / "id_rsa").write_text("k")
    remote_root(env, sid, work)
    for p in ("link", ".env", ".ssh/id_rsa"):
        assert env.c.get(f"/api/servers/{sid}/fs/read", params={"path": str(work / p)}).status_code == 403, p
    names = {e["name"]: e for e in env.c.get(f"/api/servers/{sid}/fs/list", params={"path": str(work)}).json()}
    assert names[".env"]["blocked"] is True and names[".env"]["size"] is None
    assert outside.read_text() == "secret"


@REMOTE_IS_POSIX
def test_remote_sftp_list_read_write_conflict_binary(env, sshd):
    sid = add_server(env, sshd)
    w = env.root
    (w / "sub").mkdir()
    (w / "f.py").write_text("one\n")
    (w / "b.bin").write_bytes(b"\0\1")
    remote_root(env, sid, w)
    lst = env.c.get(f"/api/servers/{sid}/fs/list", params={"path": str(w)}).json()
    assert lst[0]["name"] == "sub" and lst[0]["type"] == "dir" and {e["name"] for e in lst} == {"sub", "f.py", "b.bin"}
    cur = env.c.get(f"/api/servers/{sid}/fs/read", params={"path": str(w / "f.py")}).json()
    r = env.c.put(f"/api/servers/{sid}/fs/write", json={"path": str(w / "f.py"), "content": "two\n", "expected_sha": cur["sha"]})
    assert r.status_code == 200 and "+two" in r.json()["diff"] and (w / "f.py").read_text() == "two\n"
    assert env.c.put(f"/api/servers/{sid}/fs/write", json={"path": str(w / "f.py"), "content": "x", "expected_sha": cur["sha"]}).status_code == 409
    assert env.c.put(f"/api/servers/{sid}/fs/write", json={"path": str(w / "new.txt"), "content": "n"}).status_code == 200 and (w / "new.txt").read_text() == "n"
    assert env.c.get(f"/api/servers/{sid}/fs/read", params={"path": str(w / "b.bin")}).json()["binary"] is True
    assert not list(w.glob(".*agentspace-tmp"))
    hits = env.c.get(f"/api/servers/{sid}/fs/search", params={"path": str(w), "q": "f.p"}).json()
    assert hits and hits[0]["path"].endswith("f.py")
    assert env.c.get(f"/api/servers/{sid}/fs/search", params={"path": str(w), "q": "x'; touch /tmp/pwn_search; '"}).status_code == 200
    assert not os.path.exists("/tmp/pwn_search")


@REMOTE_IS_POSIX
def test_remote_agent_edits_pending_until_accepted(env, sshd):
    from app.core import AccessDenied
    import asyncio
    sid = add_server(env, sshd)
    w = env.root
    (w / "c.py").write_text("a = 1\n")
    remote_root(env, sid, w)
    proj = env.c.post(f"/api/servers/{sid}/projects", json={"path": str(w)}).json()
    assert proj["server_id"] == sid
    loop = env.svc.remote  # call the service from the app's own loop through the portal
    call = lambda coro_fn, *a, **k: env.c.portal.call(lambda: coro_fn(*a, **k))
    with pytest.raises(AccessDenied):
        call(loop.write_file, sid, str(w / "c.py"), "a = 2\n", None, "agent:developer")
    env.c.put(f"/api/projects/{proj['id']}/agents", json={"agent_ids": ["developer"]})
    r = call(loop.write_file, sid, str(w / "c.py"), "a = 2\n", None, "agent:developer")
    assert r["status"] == "pending" and (w / "c.py").read_text() == "a = 1\n"
    assert env.c.post(f"/api/changes/{r['change_id']}/accept").status_code == 200 and (w / "c.py").read_text() == "a = 2\n"
    r2 = call(loop.write_file, sid, str(w / "c.py"), "a = 3\n", None, "agent:developer")
    (w / "c.py").write_text("human\n")
    assert env.c.post(f"/api/changes/{r2['change_id']}/accept").status_code == 409 and (w / "c.py").read_text() == "human\n"


@REMOTE_IS_POSIX
def test_remote_git_discovery_and_branching(env, sshd):
    sid = add_server(env, sshd)
    d = env.root / "repo"
    d.mkdir()
    git(d, "init", "-q", "-b", "main")
    (d / "a.txt").write_text("one\n")
    git(d, "add", "."), git(d, "commit", "-qm", "init")
    (d / "a.txt").write_text("one\ntwo\n")
    remote_root(env, sid, env.root, level=2)
    found = env.c.get(f"/api/servers/{sid}/projects/discover").json()
    assert [f["path"] for f in found] == [str(d)]
    assert env.c.post(f"/api/servers/{sid}/projects", json={"path": str(d), "name": "repo"}).status_code == 201
    assert env.c.get(f"/api/servers/{sid}/projects/discover").json()[0]["registered"] is True
    st = env.c.get(f"/api/servers/{sid}/git/status", params={"path": str(d)}).json()
    assert st["branch"] == "main" and st["files"][0]["path"] == "a.txt"
    assert "+two" in env.c.get(f"/api/servers/{sid}/git/diff", params={"path": str(d), "file": "a.txt"}).json()["diff"]
    assert env.c.get(f"/api/servers/{sid}/git/log", params={"path": str(d)}).json()[0]["subject"] == "init"
    assert env.c.post(f"/api/servers/{sid}/git/branch", json={"path": str(d), "name": "feat/x"}).status_code == 201
    assert {b["name"]: b["current"] for b in env.c.get(f"/api/servers/{sid}/git/branches", params={"path": str(d)}).json()} == {"main": False, "feat/x": True}
    assert env.c.post(f"/api/servers/{sid}/git/branch", json={"path": str(d), "name": "-x"}).status_code == 400


@REMOTE_IS_POSIX
def test_remote_exec_streams_and_requires_level3_and_approval(env, sshd):
    sid = add_server(env, sshd)
    w = env.root
    remote_root(env, sid, w, level=3)
    r = env.c.post("/api/exec", json={"command": "echo remote-hi; pwd; exit 4", "cwd": str(w), "server_id": sid})
    assert r.status_code == 201
    v = wait_run(env, r.json()["run_id"])
    assert v["output"] == ["remote-hi", str(w)] and v["exit_code"] == 4 and v["server_id"] == sid
    victim = w / "victim"
    victim.mkdir()
    p = env.c.post("/api/exec", json={"command": "rm -rf victim", "cwd": str(w), "server_id": sid})
    assert p.status_code == 202 and victim.exists()
    a = env.c.post(f"/api/approvals/{p.json()['approval_id']}/approve").json()
    wait_run(env, a["run"]["run_id"])
    assert not victim.exists()
    env.c.put(f"/api/servers/{sid}", json={"max_level": 2})
    assert env.c.post("/api/exec", json={"command": "echo x", "cwd": str(w), "server_id": sid}).status_code == 403


@REMOTE_IS_POSIX
def test_remote_kill_and_timeout(env, sshd):
    sid = add_server(env, sshd)
    remote_root(env, sid, env.root)
    rid = env.c.post("/api/exec", json={"command": "sleep 5", "cwd": str(env.root), "server_id": sid}).json()["run_id"]
    assert env.c.post(f"/api/runs/{rid}/kill").status_code == 200
    assert wait_run(env, rid)["status"] == "killed"
    rid2 = env.c.post("/api/exec", json={"command": "sleep 5", "cwd": str(env.root), "server_id": sid, "timeout": 0.4}).json()["run_id"]
    assert wait_run(env, rid2)["status"] == "timeout"


@REMOTE_IS_POSIX
def test_cwd_outside_remote_root_denied_and_local_unaffected(env, sshd):
    sid = add_server(env, sshd)
    remote_root(env, sid, env.root)
    assert env.c.post("/api/exec", json={"command": "echo x", "cwd": "/tmp", "server_id": sid}).status_code == 403
    grant(env, 3)
    assert env.c.post("/api/exec", json={"command": "echo x", "cwd": str(env.root)}).status_code == 201


@REMOTE_IS_POSIX
def test_remote_activity_is_audited(env, sshd):
    sid = add_server(env, sshd)
    remote_root(env, sid, env.root)
    (env.root / "x").write_text("1")
    env.c.get(f"/api/servers/{sid}/fs/read", params={"path": str(env.root / "x")})
    acts = [a["action"] for a in env.c.get("/api/audit").json()]
    assert {"server.add", "server.trust", "remote_root.grant", "ssh.fs.read"} <= set(acts)


def test_delete_server_removes_secret(env, sshd):
    from sqlalchemy.orm import Session
    from app.db import SecretRow
    sid = add_server(env, sshd)
    assert env.c.delete(f"/api/servers/{sid}").status_code == 200
    with Session(env.svc.engine) as s:
        assert s.query(SecretRow).count() == 0
    assert env.c.get(f"/api/servers/{sid}").status_code == 404


def test_parsers_and_discovery_helpers():
    from app.remote import parse_metrics, parse_ssh_config, parse_tailscale
    m = parse_metrics("HOST=h\nOS=Ubuntu 24.04\nNPROC=4\nLOAD=2.0\nMEM_TOTAL=1000\nMEM_USED=250\nDISK_PCT=42%\nIP=10.0.0.5\nKERNEL=Linux 6")
    assert m["cpu_percent"] == 50.0 and m["mem_percent"] == 25.0 and m["disk_percent"] == 42.0 and m["ip"] == "10.0.0.5"
    cfg = parse_ssh_config("Host prod\n  HostName 1.2.3.4\n  User deploy\n  Port 2222\n  IdentityFile ~/.ssh/prod # c\nHost *\n  ForwardAgent yes\nHost a b\n  HostName x\n")
    assert cfg[0] == {"alias": "prod", "host": "1.2.3.4", "user": "deploy", "port": 2222, "identity_file": "~/.ssh/prod"} and len(cfg) == 2
    ts = parse_tailscale({"Peer": {"k1": {"DNSName": "vps.tail1.ts.net.", "HostName": "vps", "TailscaleIPs": ["100.64.0.2"], "OS": "linux", "Online": True},
                                  "k2": {"HostName": "old", "Online": False}}})
    assert ts[0]["name"] == "vps.tail1.ts.net" and ts[0]["online"] and ts[1]["online"] is False


@REMOTE_IS_POSIX
def test_remote_run_announces_server_id_to_the_office(env, sshd):
    sid = add_server(env, sshd)
    remote_root(env, sid, env.root)
    rid = env.c.post("/api/exec", json={"command": "sleep 0.3; echo x", "cwd": str(env.root), "server_id": sid}).json()["run_id"]
    start = [e for e in env.c.get("/api/events?limit=500").json() if e["type"] == "terminal.output" and e["payload"]["run_id"] == rid][-1]
    assert start["payload"]["server_id"] == sid and start["payload"]["done"] is False
    wait_run(env, rid)
