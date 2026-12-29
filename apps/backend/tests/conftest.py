import os
import subprocess
import time
import types

import pytest
from fastapi.testclient import TestClient

from app.core import Services
from app.main import create_app


TEST_DB = os.environ.get("TEST_DATABASE_URL")  # e.g. postgresql+psycopg://user:pw@localhost:5432/agentspace_test (scripts/verify-postgres.sh)


def db_url_of(svc):
    return svc.engine.url.render_as_string(hide_password=False)


@pytest.fixture(autouse=True)
def _no_real_claude_signin(monkeypatch):
    """Never touch a real `ant` sign-in on the developer's machine; tests that need one install a fake CLI."""
    from app import claude_signin
    monkeypatch.setattr(claude_signin, "ant_path", lambda: None)
    claude_signin.forget()


@pytest.fixture(autouse=True)
def _fast_retries(monkeypatch):
    """Same number of attempts as in production, without the waiting."""
    from app import runtimes
    monkeypatch.setattr(runtimes, "RETRY_DELAYS", tuple(0.01 for _ in runtimes.RETRY_DELAYS))


@pytest.fixture()
def env(tmp_path):
    home, root = tmp_path / "home", tmp_path / "work"
    root.mkdir()
    if TEST_DB:  # same suite, real PostgreSQL: start every test from an empty schema
        from sqlalchemy import create_engine
        from app.db import Base
        e = create_engine(TEST_DB)
        Base.metadata.drop_all(e)
        e.dispose()
    svc = Services(home, db_url=TEST_DB or f"sqlite:///{tmp_path}/t.db")
    app = create_app(svc, extra_hosts={"testserver"})
    with TestClient(app, headers={"X-Agent-Space-Token": svc.token}) as c:
        yield types.SimpleNamespace(c=c, svc=svc, root=root, tmp=tmp_path, app=app)


def grant(env, level, path=None):
    r = env.c.post("/api/roots", json={"path": str(path or env.root), "level": level})
    assert r.status_code == 201, r.text
    return r.json()


def wait_run(env, rid, timeout=10):
    end = time.time() + timeout
    while time.time() < end:
        v = env.c.get(f"/api/runs/{rid}").json()
        if v["status"] != "running":
            return v
        time.sleep(0.05)
    raise AssertionError("run did not finish")


def git(cwd, *args):
    e = {**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"}
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, env=e)


# ---------------------------------------------------------------- real SSH/SFTP test server (no production credentials involved)
import asyncio
import threading

import asyncssh


class SSHDThread:
    PASSWORD = "pw-test-123"
    USER = "tester"

    def __init__(self, tmp):
        self.loop = asyncio.new_event_loop()
        self.host_key = asyncssh.generate_private_key("ssh-ed25519")
        self.fp = self.host_key.convert_to_public().get_fingerprint()
        self.client_key = asyncssh.generate_private_key("ssh-ed25519")
        self.client_key_pem = self.client_key.export_private_key().decode()
        self.key_file = tmp / "id_test"
        self.key_file.write_bytes(self.client_key.export_private_key())
        self.key_file.chmod(0o600)
        self.authorized = tmp / "authorized_keys"
        self.authorized.write_bytes(self.client_key.export_public_key())
        self.server, self.port = None, None
        ready = threading.Event()

        def run():
            asyncio.set_event_loop(self.loop)
            self.loop.run_until_complete(self._start())
            ready.set()
            self.loop.run_forever()

        self.thread = threading.Thread(target=run, daemon=True)
        self.thread.start()
        ready.wait(10)

    async def _start(self):
        outer = self

        class S(asyncssh.SSHServer):
            def password_auth_supported(self):
                return True

            def validate_password(self, username, password):
                return username == outer.USER and password == outer.PASSWORD

        async def handle(process):
            p = await asyncio.create_subprocess_exec("bash", "-c", process.command, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
            out, _ = await p.communicate()
            process.stdout.write(out.decode())
            process.exit(p.returncode)

        self.server = await asyncssh.listen("127.0.0.1", 0, server_factory=S, server_host_keys=[self.host_key], process_factory=handle,
                                            sftp_factory=True, authorized_client_keys=str(self.authorized), allow_scp=False)
        self.port = self.server.sockets[0].getsockname()[1]

    def stop(self):
        self.loop.call_soon_threadsafe(self.server.close)
        self.loop.call_soon_threadsafe(self.loop.stop)


@pytest.fixture()
def sshd(tmp_path):
    d = SSHDThread(tmp_path)
    yield d
    d.stop()


def add_server(env, sshd, auth="password", trust=True, max_level=3, **extra):
    body = dict(name=extra.pop("name", "srv"), host="127.0.0.1", port=sshd.port, username=sshd.USER, auth_type=auth, max_level=max_level)
    if auth == "password":
        body["password"] = extra.pop("password", sshd.PASSWORD)
    elif auth == "key":
        body.update(extra)
    r = env.c.post("/api/servers", json=body)
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    if trust:
        fp = env.c.post(f"/api/servers/{sid}/probe").json()["fingerprint"]
        assert env.c.post(f"/api/servers/{sid}/trust", json={"fingerprint": fp}).status_code == 200
    return sid


def remote_root(env, sid, path, level=3):
    r = env.c.post(f"/api/servers/{sid}/roots", json={"path": str(path), "level": level})
    assert r.status_code == 201, r.text
    return r.json()
